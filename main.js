// BJ RUSH 画面の切りかえ・ひとり練習・対戦(ルーム)
import { parseCode, randCode, normCode, makeBoard } from './board.js?v=4';
import { thumbSvg } from './draw.js?v=4';
import { createGame, diffName, fmtTime, JAM_KINDS } from './game.js?v=4';
import { T, LANG, setLang, applyStatic } from './i18n.js?v=4';

const $ = id => document.getElementById(id);
const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } } };
const GONE_WAIT = 60000;   // 接続が切れた人を待つ時間(全ゲーム共通)
const END_WAIT = 60000;    // 1位がクリアしてから終わるまで
const MAX = 8, MAX_ALL = 16, SAVE_MAX = 4;
const LEN_NAME = { S: '短い', M: 'ふつう', L: '長い' };
const lenName = l => T(LEN_NAME[l]);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const boardLabel = code => { const p = parseCode(code); return p ? diffName(p.d) + (p.l === 'M' ? '' : '・' + lenName(p.l)) : ''; };

function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }
function copy(text) {
  const ok = () => toast(T('コピーしました'));
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, () => prompt(T('コピーしてください'), text));
  else prompt(T('コピーしてください'), text);
}
function show(id) { ['home', 'room', 'gscr'].forEach(k => $(k).hidden = k !== id); if (id !== 'play') scrollTo(0, 0); }
function seg(el, items, cur, onPick, dis) {
  el.innerHTML = items.map(([k, label, off]) => `<button data-k="${k}" class="${k === cur ? 'on' : ''}"${dis || off ? ' disabled' : ''}>${esc(label)}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) onPick(b.dataset.k); };
}
const DIFFS = () => [['E', T('かんたん')], ['N', T('ふつう')], ['H', T('むずかしい')]];
const LENS = () => [['S', T('短い')], ['M', T('ふつう')], ['L', T('長い')]];

// ---- 保存した盤面(このスマホだけ) ----
function saved() { try { const a = JSON.parse(LS.get('bj_saved') || '[]'); return Array.isArray(a) ? a.filter(c => normCode(c)).slice(0, SAVE_MAX) : []; } catch (e) { return []; } }
function setSaved(a) { LS.set('bj_saved', JSON.stringify(a.slice(0, SAVE_MAX))); }
function saveCode(code) {
  const a = saved(); if (a.includes(code)) return 'have';
  if (a.length >= SAVE_MAX) return 'full';
  a.push(code); setSaved(a); return 'ok';
}
function svCard(code, extra = '', cls = '', top = '') {
  let th = ''; try { th = thumbSvg(makeBoard(code)); } catch (e) { }
  return `<div class="sv ${cls}" data-code="${esc(code)}">${top}${th}<b>${esc(code)}</b>${extra}</div>`;
}
function saveBtn(el, code) {
  const a = saved(), have = a.includes(code);
  el.innerHTML = have ? `✓ ${esc(T('保存しています'))}<span>${esc(T('保存した盤面 {n}/{m}', { n: a.length, m: SAVE_MAX }))}</span>`
    : a.length >= SAVE_MAX ? `⭐ ${esc(T('この盤面を保存'))}<span>${esc(T('いっぱいです。ホームの × で消してから'))}</span>`
      : `⭐ ${esc(T('この盤面を保存'))}<span>${esc(T('保存した盤面 {n}/{m}', { n: a.length, m: SAVE_MAX }))}</span>`;
  el.disabled = have || a.length >= SAVE_MAX;
  el.onclick = () => { const r = saveCode(code); toast(r === 'ok' ? T('保存しました') : r === 'full' ? T('いっぱいです。ホームの × で消してから') : T('保存しています')); saveBtn(el, code); };
}

// ---- ホーム ----
const sel = { d: LS.get('bj_d') || 'N', l: LS.get('bj_l') || 'M' };
function myName() { return ($('nm').value || '').trim().slice(0, 10); }
function renderHome() {
  $('langs').innerHTML = [['ja', '日本語'], ['en', 'English'], ['ko', '한국어']].map(([k, n]) => k === LANG ? `<b>${n}</b>` : `<a data-l="${k}">${n}</a>`).join(' · ');
  seg($('sd'), DIFFS(), sel.d, k => { sel.d = k; LS.set('bj_d', k); renderHome(); });
  seg($('sl'), LENS(), sel.l, k => { sel.l = k; LS.set('bj_l', k); renderHome(); });
  const a = saved();
  $('svl').textContent = '⭐ ' + T('保存した盤面({n}/{m})', { n: a.length, m: SAVE_MAX });
  let h = a.map(c => svCard(c, `<small>${esc(boardLabel(c))}</small><button class="x" data-del="${esc(c)}" aria-label="×">×</button>`)).join('');
  for (let i = a.length; i < SAVE_MAX; i++) h += `<div class="sv empty">${esc(T('空き'))}</div>`;
  $('sv').innerHTML = h;
}
$('langs').onclick = e => { const l = e.target.dataset?.l; if (l) setLang(l); };
$('sv').onclick = e => {
  const d = e.target.closest('[data-del]');
  if (d) { e.stopPropagation(); if (confirm(T('{code} を消しますか？', { code: d.dataset.del }))) { setSaved(saved().filter(c => c !== d.dataset.del)); renderHome(); } return; }
  const c = e.target.closest('.sv[data-code]'); if (c) startSolo(c.dataset.code);
};
$('nm').addEventListener('input', () => LS.set('bj_name', myName()));
$('play').onclick = () => {
  const v = $('scode').value.trim(); let code;
  if (v) { code = normCode(v); if (!code) { toast(T('番号が正しくありません(例 N-48213)')); return; } const p = parseCode(code); sel.d = p.d; sel.l = p.l; LS.set('bj_d', p.d); LS.set('bj_l', p.l); renderHome(); }
  else code = randCode(sel.d, sel.l);
  startSolo(code);
};

// ---- ゲーム(共通) ----
let game = null;      // 遊んでいる(または見ている)ゲーム
let cur = null;       // { mode:'solo'|'race'|'watch', code, ... }
const svg = $('gsv');
function stopGame() { if (game) { game.destroy(); game = null; } $('pause').hidden = true; }

// ---- ひとり練習 ----
function startSolo(code) {
  stopGame(); $('result').hidden = true;
  const B = makeBoard(code);
  cur = { mode: 'solo', code };
  show('gscr');
  game = createGame(svg, {
    B, mode: 'solo', now: () => Date.now(), startAt: Date.now() + 3000,
    onPause: () => openPause(),
    onEvent: (type, d) => { if (type === 'done') setTimeout(() => soloResult(d), 700); },
  });
  BackGuard.set('game', quitSolo);
}
function quitSolo() { stopGame(); $('result').hidden = true; cur = null; show('home'); renderHome(); BackGuard.set('home'); }
function soloResult(d) {
  if (!cur || cur.mode !== 'solo') return;
  $('rnote').textContent = T('ひとりで練習') + ' ・ ' + boardLabel(cur.code);
  $('rbody').innerHTML = `<div class="solo"><div><small>${esc(T('タイム'))}</small><b>${fmtTime(d.done)}</b></div><div><small>💥 ${esc(T('ぶつかった'))}</small><b>${d.bump}</b></div><div><small>🔁 ${esc(T('詰んだ'))}</small><b>${d.dead}</b></div></div>`;
  $('rescode').textContent = cur.code; $('rescopy').onclick = () => copy(cur.code); saveBtn($('ressave'), cur.code);
  $('rbtns').innerHTML = `<button class="btn red" id="ra">${esc(T('▶ もう一回(同じ盤面)'))}</button><button class="btn wh" id="rn">${esc(T('🎲 新しい盤面'))}</button><button class="btn out" id="rb">${esc(T('もどる'))}</button>`;
  $('ra').onclick = () => startSolo(cur.code);
  $('rn').onclick = () => { const p = parseCode(cur.code); startSolo(randCode(p.d, p.l)); };
  $('rb').onclick = quitSolo;
  $('result').hidden = false;
  BackGuard.set('game', quitSolo);
}

// ---- 一時停止 ----
function openPause() {
  if (!cur) return;
  const m = cur.mode;
  $('ptitle').textContent = m === 'watch' ? T('メニュー') : T('一時停止');
  $('pnote').textContent = m === 'race' ? T('対戦中は、タイムは止まりません') : m === 'solo' ? T('タイムは止まっています') : T('観戦中');
  const code = game?.B.code || cur.code;
  $('pcode').textContent = code; $('pcopy').onclick = () => copy(code);
  saveBtn($('psave'), code);
  $('pgo').textContent = m === 'watch' ? T('とじる') : T('▶ つづける');
  $('pout').textContent = m === 'watch' ? T('ルームを出る') : T('退出');
  if (m === 'solo') game?.pause(true);
  $('pause').hidden = false;
}
$('pgo').onclick = () => { $('pause').hidden = true; if (cur?.mode === 'solo') game?.pause(false); };
$('pout').onclick = () => {
  $('pause').hidden = true;
  if (cur?.mode === 'solo') quitSolo();
  else if (cur?.mode === 'race') quitRace();
  else leaveRoom();
};

// ================= 対戦 =================
let net = null, uid = null, rid = null, room = null, unsubs = [], leaving = false, roomTimer = 0;
const goneSince = {};
let gid = null;            // いまのゲームの id
let watchUid = null;       // 観戦している人
let myQuit = false;
let progTimer = 0, progPend = null;

async function ensureNet() {
  if (!net) { net = await import('./net.js?v=4'); }
  if (!uid) uid = await net.login();
}
function needName() { const n = myName(); if (!n) { toast(T('なまえを入れてください')); $('nm').focus(); return null; } LS.set('bj_name', n); return n; }

async function createRoom() {
  const name = needName(); if (!name) return;
  try {
    await ensureNet();
    for (let i = 0; i < 20; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const s = await net.get(net.R(code)); if (s.exists()) continue;
      await net.set(net.R(code), { created: net.serverNow(), host: uid, set: { d: sel.d, l: sel.l, mode: 'race', jam: 0, pick: 'new', code: '' } });
      return enterRoom(code, name);
    }
    toast(T('ルームが作れませんでした'));
  } catch (e) { console.error(e); toast(T('つながりません。タブを閉じて開き直してください')); }
}
async function joinRoom(code, auto) {
  const name = auto ? (LS.get('bj_name') || '') : needName(); if (!name) return;
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 4) { if (!auto) toast(T('ルーム番号は4けたです')); return; }
  try {
    await ensureNet();
    const s = await net.get(net.R(code));
    if (!s.exists()) { if (auto) LS.del('bj_room'); else toast(T('そのルームはありません')); return; }
    const v = s.val(); const pl = v.players || {};
    if (Object.keys(pl).length >= MAX_ALL && !pl[uid]) { toast(T('ルームがいっぱいです')); return; }
    enterRoom(code, name);
  } catch (e) { console.error(e); if (!auto) toast(T('つながりません。タブを閉じて開き直してください')); }
}
async function presence() {
  const pl = room?.players || {};
  const players = Object.values(pl).filter(p => !p.watch).length;
  const mine = pl[uid];
  const watch = mine ? !!mine.watch : players >= MAX;
  const pr = net.R(`${rid}/players/${uid}`);
  await net.set(pr, { name: myName() || LS.get('bj_name') || '?', t: mine?.t || net.serverNow(), watch: watch ? 1 : 0 });
  net.onDisconnect(pr).remove();
}
async function enterRoom(code, name) {
  rid = code; leaving = false; myQuit = false; gid = null; room = null;
  $('nm').value = name;
  LS.set('bj_room', code); LS.set('bj_last', code); $('rid').value = code;
  const s = await net.get(net.R(code)); room = s.val();
  await presence();
  unsubs.push(net.onValue(net.R(code), snap => { room = snap.val(); onRoom(); }));
  unsubs.push(net.onChildAdded(net.R(`${code}/jams/${uid}`), snap => { const v = snap.val(); net.remove(snap.ref); if (v && v.gid === gid && cur?.mode === 'race' && game) game.jam(v.k, v.from); }));
  clearInterval(roomTimer); roomTimer = setInterval(roomTick, 1000);
}
async function leaveRoom() {
  if (!rid) return;
  leaving = true; const code = rid;
  unsubs.forEach(f => { try { f(); } catch (e) { } }); unsubs = []; clearInterval(roomTimer);
  stopGame(); $('result').hidden = true;
  try {
    const others = Object.entries(room?.players || {}).filter(([u]) => u !== uid).sort((a, b) => a[1].t - b[1].t);
    if (!others.length) await net.remove(net.R(code));
    else {
      const up = { [`players/${uid}`]: null, [`recs/${uid}`]: null };
      if (room?.host === uid) up.host = (others.find(([, p]) => !p.watch) || others[0])[0];
      await net.update(net.R(code), up);
    }
    net.onDisconnect(net.R(`${code}/players/${uid}`)).cancel();
  } catch (e) { console.warn(e); }
  LS.del('bj_room'); rid = null; room = null; cur = null; gid = null;
  show('home'); renderHome(); BackGuard.set('home');
}
$('mk').onclick = createRoom;
$('jn').onclick = () => joinRoom($('rid').value);
$('out').onclick = leaveRoom;
$('rcopy').onclick = () => copy(rid);

const isHost = () => room?.host === uid;
const present = () => Object.entries(room?.players || {}).map(([u, p]) => ({ uid: u, ...p })).sort((a, b) => (a.t || 0) - (b.t || 0));

function onRoom() {
  if (leaving) return;
  if (!room) { stopGame(); LS.del('bj_room'); toast(T('ルームがなくなりました')); rid = null; cur = null; show('home'); renderHome(); BackGuard.set('home'); return; }
  if (!room.players?.[uid]) { presence().catch(() => { }); return; }
  const gm = room.game;
  if (gm && !gm.over) inGame(gm);
  else if (gm && gm.over) { endGameView(); raceResult(); }
  else { endGameView(); $('result').hidden = true; renderRoom(); show('room'); BackGuard.set('room', leaveRoom); }
}
function roomTick() {
  if (!room || !rid) return;
  const now = net.serverNow(), pl = room.players || {};
  Object.keys(goneSince).forEach(u => { if (pl[u]) delete goneSince[u]; });
  const need = new Set([room.host, ...Object.keys(room.game?.players || {})]);
  need.forEach(u => { if (u && !pl[u] && !goneSince[u]) goneSince[u] = now; });
  // 管理者が60秒もどらなければ、いちばん前からいる人が管理者に
  if (room.host && !pl[room.host] && now - goneSince[room.host] > GONE_WAIT) {
    const first = present().find(p => !p.watch) || present()[0];
    if (first?.uid === uid) net.runTransaction(net.R(`${rid}/host`), c => c === room.host ? uid : c).catch(() => { });
  }
  // ゲームの終わり: 1位から60秒、または全員が終わった
  const gm = room.game;
  if (gm && !gm.over) {
    const rows = rankRows();
    const allEnd = rows.length && rows.every(r => r.done || r.quit || r.gone);
    if ((gm.endAt && now >= gm.endAt) || allEnd) net.update(net.R(`${rid}/game`), { over: 1 }).catch(() => { });
    if (game) game.refresh();
  }
  if (!room.game && !$('room').hidden) renderMembers();
}

// ---- ルームの画面 ----
function renderMembers() {
  const ps = present(), pl = ps.filter(p => !p.watch), wl = ps.filter(p => p.watch);
  $('mcount').textContent = '👥 ' + T('メンバー({n}/{m})', { n: pl.length, m: MAX });
  let h = pl.slice(0, MAX).map(p => `<div class="m${p.uid === uid ? ' me' : ''}">${p.uid === room.host ? '👑' : ''}${esc(p.name)}</div>`).join('');
  for (let i = pl.length; i < MAX; i++) h += `<div class="m no">${esc(T('あき'))}</div>`;
  $('mem').innerHTML = h;
  $('wlist').textContent = wl.length ? '👁 ' + T('観戦') + ': ' + wl.map(p => (p.uid === room.host ? '👑' : '') + p.name).join('・') : '';
  const meW = !!room.players?.[uid]?.watch;
  $('wtog').textContent = meW ? T('🎮 遊ぶ側にもどる') : T('👁 見るだけ(観戦)にする');
  $('wtog').disabled = meW && pl.length >= MAX;
}
$('wtog').onclick = () => { const meW = !!room?.players?.[uid]?.watch; net.update(net.R(`${rid}/players/${uid}`), { watch: meW ? 0 : 1 }); };
function recMap() {
  const m = new Map(); const pl = room.players || {};
  for (const [u, r] of Object.entries(room.recs || {})) {
    if (!pl[u]) continue;
    for (const c of Object.keys(r.list || {})) { if (!normCode(c)) continue; if (!m.has(c)) m.set(c, []); m.get(c).push(pl[u].name || r.name || '?'); }
  }
  return m;
}
function renderRoom() {
  const host = isHost(), s = room.set || {};
  $('rcode').textContent = rid;
  renderMembers();
  const put = v => net.update(net.R(`${rid}/set`), v);
  seg($('rd'), DIFFS(), s.d, k => put({ d: k, pick: 'new', code: '' }), !host);
  seg($('rl'), LENS(), s.l, k => put({ l: k, pick: 'new', code: '' }), !host);
  seg($('rm'), [['race', T('1ステージ早解き')], ['multi', T('〇ステージ戦'), 1], ['ta', T('タイムアタック'), 1]], s.mode || 'race', () => { }, !host);
  seg($('rj'), [['0', T('なし')], ['1', T('あり')]], s.jam ? '1' : '0', k => put({ jam: +k }), !host);
  const pk = s.pick || 'new';
  $('rp').innerHTML = [['new', T('🎲 新しい盤面')], ['num', T('🔢 番号を入れる')], ['rec', T('💡 おすすめから')]].map(([k, l]) => `<button data-k="${k}" class="${k === pk ? 'on' : ''}"${host ? '' : ' disabled'}>${esc(l)}</button>`).join('');
  $('rp').onclick = e => { const b = e.target.closest('button'); if (!b || !host) return; const k = b.dataset.k; put(k === 'new' ? { pick: 'new', code: '' } : { pick: k, code: k === pk ? s.code || '' : '' }); };
  $('rnumw').hidden = !(host && pk === 'num');
  if (pk === 'num' && s.code && document.activeElement !== $('rnum')) $('rnum').value = s.code;
  const rm = recMap();
  $('recl').textContent = '💡 ' + T('みんなのおすすめ({n})', { n: rm.size });
  $('rec').innerHTML = rm.size ? [...rm].map(([c, names]) => { const on = (pk === 'rec' || pk === 'num') && s.code === c; return svCard(c, `<span class="who">${esc(names.join('・'))}</span>`, on ? 'sel' : '', on ? '<span class="ok">✓</span>' : ''); }).join('')
    : `<span class="none">${esc(T('まだありません。下の保存した盤面を押すと出せます'))}</span>`;
  $('rec').onclick = e => { const c = e.target.closest('.sv[data-code]'); if (!c || !host) return; const p = parseCode(c.dataset.code); put({ pick: 'rec', code: c.dataset.code, d: p.d, l: p.l }); };
  // スタート
  const players = present().filter(p => !p.watch).length;
  const fixed = pk !== 'new' && s.code;
  $('go').hidden = !host; $('gowait').hidden = host;
  $('go').textContent = T('▶ スタート') + (fixed ? `(${s.code})` : '');
  $('go').disabled = !players || (pk !== 'new' && !s.code);
  // 自分の保存した盤面
  const mine = room.recs?.[uid]?.list || {};
  const a = saved();
  let h = a.map(c => svCard(c, `<small>${esc(boardLabel(c))}</small>`, mine[c] ? 'up' : '', mine[c] ? `<span class="tag">${esc(T('おすすめ中'))}</span>` : '')).join('');
  for (let i = a.length; i < SAVE_MAX; i++) h += `<div class="sv empty">${esc(T('空き'))}</div>`;
  $('rsv').innerHTML = h;
}
$('rsv').onclick = e => {
  const c = e.target.closest('.sv[data-code]'); if (!c || !rid) return;
  const code = c.dataset.code, on = room.recs?.[uid]?.list?.[code];
  net.update(net.R(`${rid}/recs/${uid}`), { name: myName(), [`list/${code}`]: on ? null : 1 });
};
$('rnumok').onclick = () => { const c = normCode($('rnum').value); if (!c) { toast(T('番号が正しくありません(例 N-48213)')); return; } const p = parseCode(c); net.update(net.R(`${rid}/set`), { pick: 'num', code: c, d: p.d, l: p.l }); };
$('go').onclick = () => startRace();

async function startRace(sameCode) {
  if (!isHost()) return;
  const s = room.set || {};
  const code = sameCode || ((s.pick === 'new' || !s.code) ? randCode(s.d || 'N', s.l || 'M') : s.code);
  const ps = {}; present().filter(p => !p.watch).slice(0, MAX).forEach(p => ps[p.uid] = p.name);
  if (!Object.keys(ps).length) { toast(T('遊ぶ人がいません')); return; }
  await net.update(net.R(rid), { game: { id: String(net.serverNow()), code, startAt: net.serverNow() + 3500, jam: s.jam ? 1 : 0, players: ps, endAt: 0, over: 0 }, prog: null, jams: null });
}

// ---- 対戦中 ----
function rankRows() {
  const gm = room?.game; if (!gm) return [];
  const pl = room.players || {}, pr = room.prog || {}, now = net.serverNow();
  const rows = Object.entries(gm.players || {}).map(([u, name]) => {
    const p = pr[u] || {};
    const gone = !pl[u] && goneSince[u] && now - goneSince[u] > GONE_WAIT;
    return { uid: u, name, n: p.n || 0, tot: p.tot || 0, done: p.done || 0, bump: p.bump || 0, dead: p.dead || 0, quit: !!p.quit && !p.done, gone: !!gone && !p.done, stuck: p.stuck || 0 };
  });
  const out = r => r.quit || r.gone;
  rows.sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || (a.done && b.done ? a.done - b.done : 0) || (out(a) ? 1 : 0) - (out(b) ? 1 : 0) || b.n - a.n || a.name.localeCompare(b.name));
  rows.forEach((r, i) => r.rank = i + 1);
  return rows;
}
function panel() {
  const rows = rankRows();
  return rows.map(r => ({ ...r, me: r.uid === uid, watching: cur?.mode === 'watch' && r.uid === watchUid, stuck: r.stuck && !r.done ? r.stuck : 0 }));
}
function iPlay() { const gm = room?.game; return gm && gm.players?.[uid] && !myQuit && !room.prog?.[uid]?.quit; }
function inGame(gm) {
  if (gm.id !== gid) {
    gid = gm.id; myQuit = false; watchUid = null; stopGame(); $('result').hidden = true;
    const p = room.prog?.[uid];
    if (iPlay() && !p?.done) startRaceGame(gm, p); else startWatch(gm);
  }
  if (cur?.mode === 'watch') {
    if (!watchUid || !gm.players?.[watchUid]) { const r = rankRows().find(r => r.uid !== uid && !r.done) || rankRows().find(r => r.uid !== uid) || rankRows()[0]; watchUid = r?.uid || null; }
    game?.setWatch(room.prog?.[watchUid]);
  }
  game?.setEnd(gm.endAt || 0); game?.refresh();
}
function startRaceGame(gm, prev) {
  const B = makeBoard(gm.code);
  cur = { mode: 'race', code: gm.code };
  show('gscr');
  game = createGame(svg, {
    B, mode: 'race', now: () => net.serverNow(), startAt: gm.startAt, panel,
    onPick: u => { const me = room.prog?.[uid]; if (me?.done) { watchUid = u; stopGame(); startWatch(room.game); } },
    onPause: () => openPause(),
    onEvent: raceEvent,
    jam: () => !!room?.game?.jam,
    onJam: sendJam,
  });
  if (prev) { game._S.bump = prev.bump || 0; game._S.dead = prev.dead || 0; }
  BackGuard.set('game', quitRace);
  writeProg(game.status(), true);
}
function startWatch(gm) {
  const B = makeBoard(gm.code);
  cur = { mode: 'watch', code: gm.code };
  show('gscr');
  game = createGame(svg, {
    B, mode: 'watch', now: () => net.serverNow(), startAt: gm.startAt, panel,
    onPick: u => { watchUid = u; game?.setWatch(room.prog?.[u]); game?.refresh(); },
    onPause: () => openPause(),
    watchName: () => room?.game?.players?.[watchUid] || '',
  });
  if (!watchUid) { const r = rankRows().find(r => r.uid !== uid && !r.done) || rankRows()[0]; watchUid = r?.uid || null; }
  game.setWatch(room.prog?.[watchUid]); game.setEnd(gm.endAt || 0);
  BackGuard.set('room', leaveRoom);
}
function writeProg(d, now) {
  progPend = d;
  if (progTimer && !now) return;
  const go = () => { progTimer = 0; if (!progPend || !rid || !gid) return; const v = { ...progPend, name: myName(), at: net.serverNow() }; progPend = null; net.set(net.R(`${rid}/prog/${uid}`), v).catch(() => { }); };
  if (now) { clearTimeout(progTimer); go(); } else progTimer = setTimeout(go, 250);
}
function raceEvent(type, d) {
  if (type === 'state') writeProg(d);
  else if (type === 'stuck') writeProg(d, true);
  else if (type === 'done') {
    writeProg(d, true);
    net.runTransaction(net.R(`${rid}/game/endAt`), c => c || net.serverNow() + END_WAIT).catch(() => { });
    toast(T('クリア! {t}　名前を押すと観戦できます', { t: fmtTime(d.done) }), 4000);
  }
}
// じゃまを1つ飛ばす(満員の出発 3台ごとに、game.js からよばれる)。飛ばしたら {k, to}、相手がいなければ null
function sendJam() {
  if (!room?.game?.jam) return null;
  const act = rankRows().filter(r => !r.done && !r.quit && !r.gone);
  const i = act.findIndex(r => r.uid === uid); if (i < 0) return null;
  const tg = i > 0 ? act[i - 1] : act[1]; if (!tg) return null;
  const k = JAM_KINDS[Math.floor(Math.random() * JAM_KINDS.length)];
  net.set(net.R(`${rid}/jams/${tg.uid}/${net.serverNow()}_${uid.slice(0, 6)}`), { k, from: myName(), gid }).catch(() => { });
  return { k, to: tg.name };
}
function quitRace() {
  myQuit = true;
  const s = game?.status() || {};
  net.update(net.R(`${rid}/prog/${uid}`), { ...s, st: s.st || null, quit: 1, name: myName(), at: net.serverNow() }).catch(() => { });
  stopGame(); if (room?.game) startWatch(room.game);
}
function endGameView() { if (cur && cur.mode !== 'solo') { stopGame(); cur = null; } }

// ---- 対戦の結果 ----
function raceResult() {
  const gm = room.game; const rows = rankRows();
  $('rnote').textContent = boardLabel(gm.code) + (gm.jam ? ' ・ ' + T('じゃまあり') : '') + ' ・ ' + T('1位がクリアしてから60秒で終了');
  let h = `<table class="res"><tr><th>${esc(T('順位'))}</th><th style="text-align:left">${esc(T('名前'))}</th><th>${esc(T('タイム'))}</th><th>${esc(T('ぶつかった'))}</th><th>${esc(T('詰んだ'))}</th></tr>`;
  rows.forEach(r => {
    const c1 = r.rank === 1 ? ' class="r1"' : '';
    const tm = r.done ? `<td class="t">${fmtTime(r.done)}</td>` : `<td class="t late">${r.n}/${r.tot || makeBoard(gm.code).total}<small>${esc(r.quit ? T('退出') : r.gone ? T('切断') : T('時間切れ'))}</small></td>`;
    h += `<tr${r.uid === uid ? ' class="me"' : ''}><td${c1}>${esc(T('{n}位', { n: r.rank }))}</td><td class="n${r.rank === 1 ? ' r1' : ''}">${esc(r.name)}${r.uid === room.host ? ' 👑' : ''}</td>${tm}<td class="c">${r.bump}</td><td class="c">${r.dead}</td></tr>`;
  });
  $('rbody').innerHTML = h + '</table>';
  $('rescode').textContent = gm.code; $('rescopy').onclick = () => copy(gm.code); saveBtn($('ressave'), gm.code);
  $('rbtns').innerHTML = isHost() ? `<button class="btn red" id="ra">${esc(T('▶ もう一回(同じ盤面)'))}</button><button class="btn out" id="rb">${esc(T('ルームに戻る'))}</button>`
    : `<p class="wait" style="margin:12px 0 0">${esc(T('管理者を待っています'))}</p>`;
  if (isHost()) { $('ra').onclick = () => startRace(gm.code); $('rb').onclick = () => net.update(net.R(rid), { game: null, prog: null, jams: null }); }
  renderRoom(); show('room'); $('result').hidden = false;
  BackGuard.set('room', leaveRoom);
}

// ---- はじめ ----
applyStatic();
$('nm').value = LS.get('bj_name') || '';
$('nm').placeholder = T('なまえ');
$('rid').value = LS.get('bj_last') || '';
renderHome();
BackGuard.set('home');
const back = LS.get('bj_room');
if (back && LS.get('bj_name')) joinRoom(back, true);
// テスト用
window.__bj = { startSolo, get game() { return game; } };
