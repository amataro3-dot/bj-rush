// BJ RUSH 盤面づくりとルール(画面に関係しない部分。node でも動く)
// - 盤面は番号(例 N-48213・NS-48213・HL-00012)から毎回同じものを作る
// - 作るときに「この順番でバスを出せば解ける」順番を決めて、それに合わせて乗客の列を作る(だから必ず解ける)
// - ゲームの進み方(タップ・待ち場所・乗る・詰み)も、ここの関数で決める

export const COLORS = ['red', 'blue', 'yellow', 'green', 'pink', 'purple', 'orange', 'teal'];
export const SLOTS = 5;                       // 待ち場所の数
export const LEN_OF = { 4: 2, 6: 3, 10: 4 };  // 定員 → 長さ(マス)
// むずかしさ: 色の数・同時に待たせるバスの数(大きいほど、列の色がまざる)
export const DIFF = { E: { nc: 4, K: 2 }, N: { nc: 6, K: 3 }, H: { nc: 8, K: 4 } };
// 長さ: [バスの台数, 駐車場の横, 縦]
export const SIZE = {
  E: { S: [7, 5, 6], M: [12, 6, 7], L: [18, 6, 10] },
  N: { S: [11, 6, 7], M: [18, 7, 9], L: [27, 8, 12] },
  H: { S: [16, 6, 10], M: [26, 8, 12], L: [39, 9, 16] },
};

// 番号を読む。だめなら null
export function parseCode(s) {
  s = String(s || '').trim().toUpperCase().replace(/[‐－ー—―−]/g, '-').replace(/[０-９Ａ-Ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '');
  const m = s.match(/^([ENH])([SML]?)-?(\d{1,5})$/);
  if (!m) return null;
  return { d: m[1], l: m[2] || 'M', n: +m[3] };
}
export function makeCode(d, l, n) { return d + (l === 'M' ? '' : l) + '-' + String(n).padStart(5, '0'); }
export function randCode(d, l) { return makeCode(d, l, Math.floor(Math.random() * 100000)); }
export function normCode(s) { const p = parseCode(s); return p ? makeCode(p.d, p.l, p.n) : null; }

function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// バスの前のマスから、駐車場の外までのマス
export function pathCells(b, C, R) {
  const out = [];
  if (b.dir === 'up') for (let r = b.r - 1; r >= 0; r--) out.push([r, b.c]);
  else if (b.dir === 'down') for (let r = b.r + b.len; r < R; r++) out.push([r, b.c]);
  else if (b.dir === 'left') for (let c = b.c - 1; c >= 0; c--) out.push([b.r, c]);
  else for (let c = b.c + b.len; c < C; c++) out.push([b.r, c]);
  return out;
}
export function cellsOf(b) { const o = []; for (let k = 0; k < b.len; k++) o.push(b.hz ? [b.r, b.c + k] : [b.r + k, b.c]); return o; }

// どのマスに、どのバスがいるか(いなければ -1)
export function occGrid(B, lot) {
  const g = Array.from({ length: B.R }, () => Array(B.C).fill(-1));
  B.buses.forEach(b => { if (lot[b.id]) cellsOf(b).forEach(([r, c]) => g[r][c] = b.id); });
  return g;
}
// 出られるか。ふさいでいるバスと、何マス進めるか
export function blockerOf(B, lot, id, g) {
  g = g || occGrid(B, lot);
  const p = pathCells(B.buses[id], B.C, B.R);
  for (let i = 0; i < p.length; i++) { const o = g[p[i][0]][p[i][1]]; if (o >= 0) return { id: o, steps: i }; }
  return null;
}

function tryBoard(rand, nb, C, R, nc, K) {
  const pick = a => a[Math.floor(rand() * a.length)];
  const g = Array.from({ length: R }, () => Array(C).fill(-1));
  const buses = [];
  let fails = 0;
  while (buses.length < nb && fails < 4000) {
    const x = rand(); const cap = x < .4 ? 4 : x < .86 ? 6 : 10; const len = LEN_OF[cap];
    const hz = rand() < .45; const r = Math.floor(rand() * (hz ? R : R - len + 1)), c = Math.floor(rand() * (hz ? C - len + 1 : C));
    const b = { id: buses.length, r, c, len, hz, cap };
    if (r < 0 || c < 0 || !cellsOf(b).every(([a, d]) => g[a][d] < 0)) { fails++; continue; }
    cellsOf(b).forEach(([a, d]) => g[a][d] = b.id); buses.push(b);
  }
  if (buses.length < nb) return null;
  buses.forEach(b => b.dir = b.hz ? (rand() < .5 ? 'left' : 'right') : (rand() < .5 ? 'up' : 'down'));
  const flip = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const B = { buses, C, R };
  // 全部のバスが、いつかは出られるか(出せるものから出していくだけでわかる)
  const stuck = () => { const lot = buses.map(() => 1); let moved = true; while (moved) { moved = false; const gg = occGrid(B, lot); for (const b of buses) if (lot[b.id] && !blockerOf(B, lot, b.id, gg)) { lot[b.id] = 0; moved = true; } } return buses.filter(b => lot[b.id]); };
  for (let t = 0; ; t++) { const s = stuck(); if (!s.length) break; if (t > 80) return null; const b = pick(s); b.dir = flip[b.dir]; }
  // 色: どの色も1台はある
  const ids = buses.map(b => b.id).sort(() => rand() - .5);
  ids.forEach((id, i) => buses[id].col = i < nc ? i : Math.floor(rand() * nc));
  // 解ける順番(出せるバスからランダム)
  const lot = buses.map(() => 1), seq = [];
  while (seq.length < nb) { const gg = occGrid(B, lot); const free = buses.filter(b => lot[b.id] && !blockerOf(B, lot, b.id, gg)); const b = pick(free); lot[b.id] = 0; seq.push(b.id); }
  // 乗客の列: 待ち場所に K 台まで並べて、その色をまぜる(ルールと同じく、同じ色なら先に来たバスから埋まる)
  const queue = []; const act = []; let si = 0;
  while (si < nb || act.length) {
    while (act.length < K && si < nb) act.push({ id: seq[si++], n: 0 });
    const col = buses[pick(act).id].col;
    let k = 1 + Math.floor(rand() * 3);
    while (k-- > 0) {
      const e = act.find(a => buses[a.id].col === col); if (!e) break;
      queue.push(col); e.n++;
      if (e.n === buses[e.id].cap) { act.splice(act.indexOf(e), 1); break; }
    }
  }
  const res = { buses, C, R, queue, seq };
  return checkSeq(res, K) ? res : null;
}

// 番号から盤面を作る
const cache = new Map();
export function makeBoard(code) {
  const p = parseCode(code); if (!p) return null;
  const key = makeCode(p.d, p.l, p.n);
  if (cache.has(key)) return cache.get(key);
  const [nb, C, R] = SIZE[p.d][p.l]; const { nc, K } = DIFF[p.d];
  const rand = rng(hash(key));
  for (let at = 0; at < 400; at++) {
    const b = tryBoard(rand, nb, C, R, nc, K);
    if (b) { const B = { ...b, code: key, d: p.d, l: p.l, nc, K, total: b.queue.length }; cache.set(key, B); return B; }
  }
  throw new Error('盤面が作れません ' + key);
}

// ---- ゲームの進み方 ----
// 状態: lot(駐車場にいるか 1/0)・slots(待ち場所 {id,n,t} か null)・q(列の、次に乗る人の番号)・queue(列。じゃまで入れかわる)
export function newState(B) {
  return { lot: B.buses.map(() => 1), slots: Array(SLOTS).fill(null), q: 0, queue: B.queue.slice(), arr: 0, boarded: 0, cone: -1 };
}
export function usableFree(st) { for (let i = 0; i < SLOTS; i++) if (!st.slots[i] && st.cone !== i) return i; return -1; }
// バスを出す(出られることは先に確かめておく)。入った待ち場所の番号
export function depart(B, st, id) {
  const i = usableFree(st); if (i < 0) return -1;
  st.lot[id] = 0; st.slots[i] = { id, n: 0, t: st.arr++ };
  return i;
}
// 列の先頭の人を1人乗せる。乗れなければ null。乗ったら {slot, full}
export function boardOne(B, st) {
  if (st.q >= st.queue.length) return null;
  const col = st.queue[st.q]; let best = -1;
  st.slots.forEach((s, i) => { if (s && B.buses[s.id].col === col && (best < 0 || s.t < st.slots[best].t)) best = i; });
  if (best < 0) return null;
  const s = st.slots[best]; s.n++; st.q++; st.boarded++;
  const full = s.n >= B.buses[s.id].cap;
  if (full) st.slots[best] = null;
  return { slot: best, id: s.id, full };
}
export function isDone(st) { return st.q >= st.queue.length; }
// 詰み: 使える待ち場所がぜんぶ埋まっていて、先頭の人が乗れるバスがない
export function isStuck(B, st) {
  if (isDone(st) || usableFree(st) >= 0) return false;
  const col = st.queue[st.q];
  return !st.slots.some(s => s && B.buses[s.id].col === col);
}

// 作った順番で、本当に解けるか(ルールどおりに動かして確かめる)
export function checkSeq(B, K) {
  const st = newState(B); let si = 0;
  for (let guard = 0; guard < 100000; guard++) {
    while (si < B.seq.length && st.slots.filter(Boolean).length < K) {
      const id = B.seq[si];
      if (blockerOf(B, st.lot, id)) return false;
      if (depart(B, st, id) < 0) return false;
      si++;
    }
    if (isDone(st)) return si === B.seq.length && st.slots.every(s => !s);
    if (!boardOne(B, st)) return false;
  }
  return false;
}

// 盤面の状態を、短い文字にする(観戦用)。lot は 0/1 の文字、slots は "id.n" を , でつなぐ
export function packState(st) {
  return {
    lot: st.lot.join(''), sl: st.slots.map(s => s ? s.id + '.' + s.n + '.' + s.t : '').join(','),
    q: st.q, qs: st.queue.slice(st.q, st.q + 30).join(''), cone: st.cone,
  };
}
export function unpackState(B, p) {
  if (!p) return newState(B);
  const st = newState(B);
  st.lot = String(p.lot || '').split('').map(Number); if (st.lot.length !== B.buses.length) st.lot = B.buses.map(() => 1);
  st.slots = String(p.sl ?? '').split(',').slice(0, SLOTS).map(x => { if (!x) return null; const [id, n, t] = x.split('.').map(Number); return { id, n, t }; });
  while (st.slots.length < SLOTS) st.slots.push(null);
  st.q = p.q || 0; st.boarded = st.q; st.cone = p.cone ?? -1;
  const qs = String(p.qs || '').split('').map(Number);
  st.queue = B.queue.slice(); qs.forEach((c, i) => { if (st.q + i < st.queue.length) st.queue[st.q + i] = c; });
  return st;
}
