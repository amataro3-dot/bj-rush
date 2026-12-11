// BJ RUSH ゲーム画面(ひとり練習・対戦・観戦で同じものを使う)
import { SLOTS, newState, depart, boardOne, isDone, isStuck, blockerOf, usableFree, packState, unpackState, cellsOf } from './board.js?v=4';
import { DEFS, bus, person, openBus, badge, star, cone, colOf } from './draw.js?v=4';
import { T } from './i18n.js?v=4';

export const BUMP_WAIT = 1000;   // ぶつかったら止まる
export const STUCK_WAIT = 5000;  // 詰んだら待つ
const BOARD_STEP = 130;          // 1人が列を出る間かく
const WALK_MS = 420;             // 1人がバスまで歩く時間
const JAM_WARN = 3000;           // じゃまが来る前のお知らせ
export const JAM_EVERY = 3;      // 満員で出発したバスが何台で、じゃまが1つ飛ぶか
const JAM_POP = 1400;            // じゃまが来たときの大きなお知らせ
const JAM_SENT = 1800;           // じゃまを飛ばしたときのお知らせ
export const JAM_KINDS = ['shuffle', 'cone', 'dark', 'police'];
export const JAM_ICON = { shuffle: '🔀', cone: '🚧', dark: '🌙', police: '👮' };
const JAM_TIME = { cone: 10000, dark: 5000, police: 5000 };
const JAM_NAME = { shuffle: () => T('列のシャッフル'), cone: () => T('工事中のコーン'), dark: () => T('夜の停電'), police: () => T('交通整理') };
const DIFF_NAME = { E: 'かんたん', N: 'ふつう', H: 'むずかしい' };
export const diffName = d => T(DIFF_NAME[d]);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const fmtTime = fmt;

// o: { B, mode:'solo'|'race'|'watch', now():ms, startAt, panel():[{uid,name,n,tot,me,done,dead,stuck,watching,gone}],
//      onPick(uid), onPause(), onEvent(type,data), watchName,
//      jam():じゃまありか, onJam():飛ばしたじゃま {k, to} か null }
export function createGame(svg, o) {
  const B = o.B;
  let st = newState(B);
  const S = { gen: 0, walk: {}, pend: new Map(), bump: 0, dead: 0, doneMs: 0, paused: 0, pausedTotal: 0, frozen: 0, stuckUntil: 0, arriving: 0, endAt: 0, dark: 0, lock: -1, lockUntil: 0, coneUntil: 0, conePend: 0, warn: [], hits: [], stopped: false, jamN: 0, sent: null, pop: null };
  let L = null; // 位置
  const now = () => o.now();
  const elapsed = () => o.mode === 'solo' ? (S.paused || now()) - o.startAt - S.pausedTotal : now() - o.startAt;

  function layout() {
    const vw = innerWidth || 390, vh = innerHeight || 844;
    const W = 390, H = Math.max(620, Math.min(1100, W * vh / vw));
    const rows = o.mode === 'solo' ? 0 : Math.ceil(Math.max(1, (o.panel?.() || []).length) / 2);
    const ph = o.mode === 'solo' ? 30 : Math.max(1, rows) * 22 + 10;
    const stopY = 48 + ph + 8, stopH = H < 760 ? 172 : 200;
    const roadY = stopY + stopH + 6, roadH = H - 46 - roadY;
    const ext0 = .27;
    const availW = 334, availH = roadH - 40;
    const CW = Math.min(availW / B.C, availH / (B.R * .68 + ext0), 56);
    const ext = Math.max(5, CW * ext0);
    const RH = Math.max(CW * .68, Math.min(CW * .86, (availH - ext - 10) / B.R));   // 縦に余裕があれば、つぶし方を弱く
    const LW = CW * B.C, LH = RH * B.R;
    const LX = 195 - LW / 2, LY = roadY + 20 + ext + (availH - LH - ext) / 2;
    L = { W, H, ph, stopY, stopH, roadY, roadH, CW, RH, ext, LW, LH, LX, LY, rows };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); bg.setAttribute('viewBox', `0 0 ${W} ${H}`); qrow?.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  // ---- 描く ----
  // 3つの層: bg(背景。1回だけ描く)・svg(バス・乗り場など。変わったときだけ描く)・fly(動いているバス。GPU で動かす)
  const NS = 'http://www.w3.org/2000/svg';
  const host = svg.parentNode;
  const bg = host.querySelector('svg.bg') || host.insertBefore(Object.assign(document.createElementNS(NS, 'svg'), {}), svg);
  bg.setAttribute('class', 'bg'); bg.setAttribute('preserveAspectRatio', svg.getAttribute('preserveAspectRatio') || 'xMidYMin meet');
  const qrow = host.querySelector('svg.qrow') || host.insertBefore(document.createElementNS(NS, 'svg'), svg);
  qrow.setAttribute('class', 'qrow'); qrow.setAttribute('preserveAspectRatio', bg.getAttribute('preserveAspectRatio'));
  const fly = host.querySelector('div.fly') || host.appendChild(Object.assign(document.createElement('div'), { className: 'fly' }));
  const g = {};
  function build() {
    layout();
    const { H, stopY, stopH, roadY, roadH, LX, LY, LW, LH, CW, RH } = L;
    let s = '', bs = DEFS;
    s += `<text x="16" y="33" font-size="25" font-weight="800" fill="#fff2f8" filter="url(#glowP)">BJ RUSH</text><text x="16" y="33" font-size="25" font-weight="800" fill="#fff2f8">BJ RUSH</text>`;
    const chip = (x, w, t) => `<rect x="${x}" y="16" width="${w}" height="22" rx="11" fill="rgba(20,10,5,.6)" stroke="#ffb84d" stroke-opacity=".7"/><text x="${x + w / 2}" y="31.5" font-size="12" fill="#f6e7d3" text-anchor="middle">${t}</text>`;
    const dn = diffName(B.d); const dw = Math.max(44, dn.length * (/[a-z]/i.test(dn) ? 7.5 : 12.5) + 14);
    s += chip(146, dw, esc(dn)) + chip(150 + dw, 92, esc(B.code));
    bs += s; s = '';
    s += `<g id="gTime"></g>`;
    s += `<g id="gProg"></g>`;
    // 乗り場(背景)
    bs += `<rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="#2a2c33"/><rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="#000" filter="url(#asph)"/><rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="url(#lamp)"/>`;
    bs += `<rect x="12" y="${stopY}" width="366" height="52" rx="12" fill="#6f6257"/><rect x="12" y="${stopY + 40}" width="366" height="12" fill="#6f6257"/><rect x="12" y="${stopY + 50}" width="366" height="4" fill="#d9cbb4"/>`;
    bs += `<text x="16" y="${stopY + 12}" font-size="9" fill="#eaffff" filter="url(#glowC)">BUS STOP</text>`;
    s += `<g id="gQueue"></g><g id="gSlots"></g>`;
    // 道路と駐車場(背景)
    let t = '';
    t += `<rect x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#33353c"/><rect x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#000" filter="url(#asph)"/>`;
    t += `<rect x="16" y="${roadY + 8}" width="358" height="${roadH - 16}" rx="11" fill="none" stroke="#e9d27a" stroke-width="1.5" stroke-dasharray="8 7" opacity=".6"/>`;
    t += `<path d="M195,${roadY + 2} v-8 m-6,5 l6,-7 l6,7" stroke="#e9d27a" stroke-width="2" fill="none" opacity=".7"/>`;
    const lt = LY - L.ext - 6, lh = LH + L.ext + 10;
    t += `<rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="#26282e"/><rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="#000" filter="url(#asph)"/><rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="url(#lamp)"/>`;
    for (let i = 0; i <= B.C; i++) t += `<line x1="${LX + i * CW}" y1="${LY}" x2="${LX + i * CW}" y2="${LY + LH}" stroke="#fff" stroke-opacity=".09"/>`;
    for (let j = 0; j <= B.R; j++) t += `<line x1="${LX}" y1="${LY + j * RH}" x2="${LX + LW}" y2="${LY + j * RH}" stroke="#fff" stroke-opacity=".09"/>`;
    t += `<g filter="url(#glowC)"><rect x="${360}" y="${roadY - 3}" width="20" height="20" rx="4" fill="none" stroke="#4ff0ff" stroke-width="1.6"/><text x="370" y="${roadY + 12}" font-size="14" font-weight="800" fill="#eaffff" text-anchor="middle">P</text></g>`;
    bs += t;
    s += `<g id="gBuses"></g><g id="gFx"></g><g id="gMove"></g>`;
    s += `<mask id="dkm"><rect x="0" y="0" width="390" height="${H}" fill="#fff"/><circle id="dkc" cx="-200" cy="-200" r="58" fill="#000"/></mask>`;
    s += `<rect id="gDark" x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#05040a" opacity=".94" mask="url(#dkm)" style="display:none;pointer-events:none"/>`;
    s += `<g id="gWarn"></g><g id="gOver"></g><g id="gJam" style="pointer-events:none"></g>`;
    // いちばん下
    const by = H - 38;
    s += `<g id="gPause" style="cursor:pointer"><rect x="12" y="${by}" width="44" height="30" rx="10" fill="#fff" stroke="#efcdb5" stroke-width="2"/><rect x="27" y="${by + 9}" width="4.5" height="12" rx="1.5" fill="#b8432a"/><rect x="36.5" y="${by + 9}" width="4.5" height="12" rx="1.5" fill="#b8432a"/></g>`;
    if (o.mode === 'watch') {
      s += `<rect x="62" y="${by - 2}" width="316" height="34" rx="12" fill="rgba(15,8,4,.7)" stroke="rgba(79,240,255,.55)"/><text x="72" y="${by + 13}" font-size="12.5" fill="#eaffff" id="gWatchTxt"></text><text x="72" y="${by + 27}" font-size="9.5" fill="#c9b8a2">${esc(T('上の名前を押すと切りかわる'))}</text>`;
    } else {
      const mt = jamOn();
      s += `<text x="378" y="${by + 19}" font-size="${mt ? 10.5 : 11.5}" fill="#f6e7d3" text-anchor="end">${esc(T('バスをタップ → 向いている方へ出発'))}</text>`;
      if (mt) s += `<g id="gMeter"></g>`;
    }
    bg.innerHTML = bs; svg.innerHTML = s; fly.innerHTML = ''; qrow.innerHTML = '';
    ['gTime', 'gProg', 'gQueue', 'gSlots', 'gBuses', 'gFx', 'gMove', 'gDark', 'gWarn', 'gOver', 'gJam', 'gMeter', 'gWatchTxt', 'dkc'].forEach(k => g[k] = svg.querySelector('#' + k));
    const pb = svg.querySelector('#gPause'); if (pb) pb.addEventListener('pointerdown', e => { e.preventDefault(); o.onPause?.(); });
    drawBuses(); drawStop(); drawProg(); drawTime(); drawFx();
  }

  // 駐車場のバス(1台ずつ <g>。動かすときは transform)
  const busEls = new Map();
  function busRect(b) {
    const P = Math.max(2, L.CW * .07);
    const w = b.hz ? b.len * L.CW : L.CW, h = b.hz ? L.RH : b.len * L.RH;
    return { x: L.LX + b.c * L.CW + P, y: L.LY + b.r * L.RH + P - L.ext, w: w - 2 * P, h: h - 2 * P };
  }
  function drawBuses() {
    busEls.clear();
    const list = B.buses.filter(b => st.lot[b.id]).sort((a, b) => (a.r + (a.hz ? 1 : a.len)) - (b.r + (b.hz ? 1 : b.len)));
    let s = '';
    for (const b of list) {
      const r = busRect(b);
      s += `<g data-id="${b.id}">${bus(r.x, r.y, r.w, r.h, b.col, b.dir, L.ext)}<rect x="${r.x - 2}" y="${r.y - 2}" width="${r.w + 4}" height="${r.h + L.ext + 4}" fill="transparent"/></g>`;
    }
    g.gBuses.innerHTML = s;
    g.gBuses.querySelectorAll('g[data-id]').forEach(el => busEls.set(+el.dataset.id, el));
  }

  // 待ち場所 i に止まるバス(定員 cap)の位置。X,top は屋根のないバスの左上、cx,cy はまんなか
  function slotGeom(i, cap) {
    const { stopY, stopH } = L;
    const bayY = stopY + 62, bayH = stopH - 72, bayW = 64, gap = 7.5, bx0 = 16, sl = 18 * bayH / 128, sc = bayH / 128;
    const x = bx0 + i * (bayW + gap);
    const len = { 4: 62, 6: 84, 10: 116 }[cap] * sc, bw = 42 * Math.min(1, sc * 1.1);
    const X = x + (bayW - bw) / 2 + 6, top = bayY + (bayH - 14 - len * .8) / 2 - 6;
    return { bayY, bayH, bayW, sl, sc, x, len, bw, X, top, cx: X + bw / 2, cy: top + len * .8 / 2 };
  }
  const queuePos = () => { const p = []; for (let i = 0; i < 17; i++) p.push([30 + i * 17.5, L.stopY + 30]); for (let j = 1; j <= 4; j++) p.push([30 + 16 * 17.5 + 3, L.stopY + 30 - j * 10]); return p; };
  function drawStop(shift) {
    const { stopY, stopH } = L;
    // 列: 左が先頭。右のはしで上に折れる。横の列は qrow の層(1歩つめる動きを GPU で)
    const rest = st.queue.length - st.q;
    let q = '', row = '';
    const pos = queuePos();
    const n = Math.min(pos.length, rest);
    const order = [...Array(n).keys()].sort((i, j) => pos[i][1] - pos[j][1]);
    row += `<clipPath id="walkRow"><rect x="12" y="${stopY}" width="${30 + 16 * 17.5 + 2}" height="60" rx="12"/></clipPath><g clip-path="url(#walkRow)">`;
    q += `<clipPath id="walk"><rect x="12" y="${stopY}" width="366" height="60" rx="12"/></clipPath><g clip-path="url(#walk)">`;
    order.forEach(i => { const h = person(pos[i][0], pos[i][1], st.queue[st.q + i], i === 0 ? 1.12 : 1); if (i < 16) row += h; else q += h; });
    row += '</g>'; q += '</g>';
    qrow.innerHTML = row;
    if (shift && qrow.animate) { const k = scr().k; qrow.animate([{ transform: `translateX(${(17.5 * k).toFixed(1)}px)` }, { transform: 'translateX(0)' }], { duration: Math.min(BOARD_STEP - 10, 120), easing: 'ease-out' }); }
    q += `<rect x="${30 + 16 * 17.5 + 12}" y="${stopY + 24}" width="52" height="16" rx="8" fill="rgba(15,8,4,.7)"/><text x="${30 + 16 * 17.5 + 38}" y="${stopY + 36}" font-size="9.5" fill="#f6e7d3" text-anchor="middle">${esc(T('あと{n}人', { n: rest }))}</text>`;
    g.gQueue.innerHTML = q;
    // 待ち場所
    const { bayY, bayH, bayW, sl, sc } = slotGeom(0, 4);
    let s = '';
    for (let i = 0; i < SLOTS; i++) {
      const x = slotGeom(i, 4).x;
      s += `<path d="M${x},${bayY} L${x + sl},${bayY + bayH - 14} M${x + bayW - 6},${bayY} L${x + bayW + sl - 6},${bayY + bayH - 14}" stroke="#ffd36b" stroke-width="2" opacity=".75" stroke-linecap="round"/>`;
      const sb = st.slots[i];
      if (st.cone === i) { s += cone(x + bayW / 2 + 6, bayY + bayH / 2 - 10, sc); const left = Math.ceil((S.coneUntil - now()) / 1000); if (left > 0) s += `<text x="${x + bayW / 2 + 6}" y="${bayY + bayH - 2}" font-size="11" fill="#ffb84d" text-anchor="middle">${left}</text>`; continue; }
      const pd = S.pend.get(i);
      if (pd) {   // 満員になって、最後の人がすわるのを待っているバス
        const b = B.buses[pd.id], q = slotGeom(i, b.cap), nn = b.cap - (S.walk[i] || 0);
        s += openBus(q.X, q.top, q.bw, q.len, b.col, b.cap, nn) + badge(x + bayW / 2, bayY + bayH - 8, nn, b.cap, b.col);
        continue;
      }
      if (!sb || (S.arrivingSlots && S.arrivingSlots.has(i))) { s += `<text x="${x + bayW / 2 + 6}" y="${bayY + bayH / 2}" font-size="12" fill="#ffd36b" opacity=".55" text-anchor="middle">${esc(T('空き'))}</text>`; continue; }
      const b = B.buses[sb.id];
      const q = slotGeom(i, b.cap);
      const nn = sb.n - (S.walk[i] || 0);   // 歩いている人は、まだすわっていない
      s += openBus(q.X, q.top, q.bw, q.len, b.col, b.cap, nn);
      s += badge(x + bayW / 2, bayY + bayH - 8, nn, b.cap, b.col);
    }
    g.gSlots.innerHTML = s;
  }

  // みんなの進み具合(対戦・観戦)。ひとりのときは自分の数
  let lastProg = '';
  function drawProg() {
    let s = '';
    if (o.mode === 'solo') {
      s += `<rect x="12" y="48" width="366" height="${L.ph}" rx="12" fill="rgba(15,8,4,.62)" stroke="rgba(255,184,77,.35)"/>`;
      s += `<text x="24" y="68" font-size="12" fill="#f6e7d3">${esc(T('乗せた人'))} <tspan font-weight="800" fill="#fff">${st.boarded}</tspan><tspan fill="#a8977f" font-size="10">/${B.total}</tspan>　💥 ${S.bump}　🔁 ${S.dead}</text>`;
      const bx = 230, bw = 136; s += `<rect x="${bx}" y="59" width="${bw}" height="8" rx="4" fill="rgba(255,255,255,.14)"/><rect x="${bx}" y="59" width="${bw * st.boarded / B.total}" height="8" rx="4" fill="#ff4fa3"/>`;
    } else {
      const ps = o.panel?.() || [];
      const rows = Math.ceil(Math.max(1, ps.length) / 2);
      if (rows !== L.rows) { layout(); build(); return; }
      s += `<rect x="12" y="48" width="366" height="${L.ph}" rx="12" fill="rgba(15,8,4,.62)" stroke="rgba(255,184,77,.35)"/>`;
      S.hits = [];
      ps.forEach((p, i) => {
        const cx = i % 2, cy = Math.floor(i / 2); const x = 22 + cx * 180, y = 56 + cy * 22;
        if (p.me) s += `<rect x="${x - 6}" y="${y - 2}" width="176" height="20" rx="6" fill="rgba(255,79,163,.18)" stroke="#ff4fa3" stroke-opacity=".8"/>`;
        if (p.watching) s += `<rect x="${x - 6}" y="${y - 2}" width="176" height="20" rx="6" fill="rgba(79,240,255,.16)" stroke="#4ff0ff" stroke-width="1.6"/>`;
        const op = p.gone ? ' opacity=".45"' : '';
        s += `<g${op}><text x="${x}" y="${y + 12}" font-size="11" fill="${p.rank === 1 ? '#ffd36b' : '#c9b8a2'}">${esc(T('{n}位', { n: p.rank }))}</text><text x="${x + 26}" y="${y + 12}" font-size="12" fill="${p.me ? '#fff' : '#f6e7d3'}">${esc(String(p.name).slice(0, 5))}</text>`;
        const bx = x + 68, bw = 60, tot = p.tot || B.total;
        s += `<rect x="${bx}" y="${y + 4}" width="${bw}" height="8" rx="4" fill="rgba(255,255,255,.14)"/>`;
        if (p.done) s += `<rect x="${bx}" y="${y + 4}" width="${bw}" height="8" rx="4" fill="#ffd36b"/><text x="${bx + bw + 4}" y="${y + 12}" font-size="9.5" fill="#ffd36b">✓ ${fmt(p.done)}</text>`;
        else {
          s += `<rect x="${bx}" y="${y + 4}" width="${bw * Math.min(1, (p.n || 0) / tot)}" height="8" rx="4" fill="${p.me ? '#ff4fa3' : '#4ff0ff'}"/>`;
          if (p.gone) s += `<text x="${bx + bw + 4}" y="${y + 12}" font-size="9.5" fill="#a8977f">${esc(T('切断'))}</text>`;
          else if (p.quit) s += `<text x="${bx + bw + 4}" y="${y + 12}" font-size="9.5" fill="#a8977f">${esc(T('退出'))}</text>`;
          else if (p.stuck) s += `<text x="${bx + bw + 4}" y="${y + 12}" font-size="9.5" fill="#ff7a6b">${esc(T('やり直し {n}', { n: p.stuck }))}</text>`;
          else s += `<text x="${bx + bw + 5}" y="${y + 12}" font-size="10.5" fill="#f6e7d3">${p.n || 0}<tspan fill="#a8977f" font-size="9">/${tot}</tspan></text>`;
        }
        s += '</g>';
        S.hits.push({ x: x - 6, y: y - 2, w: 176, h: 20, uid: p.uid });
      });
      if (!ps.length) s += `<text x="195" y="68" font-size="11" fill="#c9b8a2" text-anchor="middle">…</text>`;
    }
    if (s === lastProg) return;
    lastProg = s; g.gProg.innerHTML = s;
  }

  function drawTime() {
    let s;
    const t = elapsed();
    if (S.endAt && (o.mode === 'watch' || S.doneMs || now() < S.endAt)) {
      const left = S.endAt - now();
      s = `<text x="374" y="11" font-size="9.5" fill="#ffc2de" text-anchor="end">${esc(T('のこり'))}</text><text x="374" y="33" font-size="22" font-weight="800" fill="#fff2f8" text-anchor="end" filter="url(#glowP)">${fmt(left + 999)}</text><text x="374" y="33" font-size="22" font-weight="800" fill="#fff2f8" text-anchor="end">${fmt(left + 999)}</text>`;
    } else {
      const v = S.doneMs || (t < 0 ? 0 : t);
      s = `<text x="374" y="33" font-size="22" font-weight="800" fill="#eaffff" text-anchor="end" filter="url(#glowC)">${fmt(v)}</text>`;
    }
    if (g.gTime._s !== s) { g.gTime.innerHTML = s; g.gTime._s = s; }
  }

  // じゃまのお知らせ・止まっている・詰み・カウントダウン
  function drawFx() {
    const t = now(); let w = '';
    S.warn = S.warn.filter(x => x.at > t - 400);
    S.warn.forEach((x, i) => {
      const left = Math.max(0, Math.ceil((x.at - t) / 1000));
      const y = L.roadY + 26 + i * 28;
      w += `<g transform="translate(195,${y})"><rect x="-110" y="-12" width="220" height="24" rx="12" fill="rgba(40,8,20,.9)" stroke="#ff4fa3"/><text x="0" y="5" font-size="13" fill="#fff2f8" text-anchor="middle">${JAM_ICON[x.kind]} ${esc(x.from ? T('{name} から', { name: x.from }) : '')} ${left > 0 ? esc(T('{n}秒後', { n: left })) : ''}</text></g>`;
    });
    if (g.gWarn._s !== w) { g.gWarn.innerHTML = w; g.gWarn._s = w; }
    // 停電
    const dk = S.dark > t; g.gDark.style.display = dk ? '' : 'none';
    // 交通整理
    let fx = '';
    if (S.lock >= 0 && S.lockUntil > t && st.lot[S.lock]) {
      const r = busRect(B.buses[S.lock]);
      fx += `<g transform="translate(${r.x + r.w / 2},${r.y + r.h / 2})"><circle r="14" fill="#1d3a8a" stroke="#fff" stroke-width="2"/><text y="6" font-size="16" text-anchor="middle">👮</text></g>`;
    }
    if (g.gFx._s !== fx) { g.gFx.innerHTML = fx; g.gFx._s = fx; }
    // まんなかの大きな字
    let ov = '';
    if (o.mode !== 'watch' && t < o.startAt) {
      ov = `<rect x="0" y="0" width="390" height="${L.H}" fill="rgba(10,5,2,.5)"/><text x="195" y="${L.H / 2}" font-size="80" font-weight="800" fill="#fff2f8" text-anchor="middle" filter="url(#glowP)">${Math.ceil((o.startAt - t) / 1000)}</text>`;
    } else if (S.stuckUntil > t) {
      const left = Math.ceil((S.stuckUntil - t) / 1000);
      ov = `<rect x="8" y="${L.roadY}" width="374" height="${L.roadH}" rx="16" fill="rgba(10,5,2,.72)"/><text x="195" y="${L.roadY + L.roadH / 2 - 10}" font-size="34" font-weight="800" fill="#ff7a6b" text-anchor="middle">${esc(T('詰み!'))}</text><text x="195" y="${L.roadY + L.roadH / 2 + 26}" font-size="15" fill="#f6e7d3" text-anchor="middle">${esc(T('{n}秒後に最初から', { n: left }))}</text>`;
    } else if (S.frozen > t) {
      ov = `<rect x="8" y="${L.roadY}" width="374" height="${L.roadH}" rx="16" fill="rgba(10,5,2,.18)"/>`;
    }
    if (g.gOver._s !== ov) { g.gOver.innerHTML = ov; g.gOver._s = ov; }
    drawJam(t);
    if (o.mode === 'watch' && g.gWatchTxt) { const s = '👁 ' + T('{name} の盤面を見ています', { name: o.watchName?.() || '' }); if (g.gWatchTxt.textContent !== s) g.gWatchTxt.textContent = s; }
  }

  // じゃま: 下のメーター(あと何台で飛ぶか)・飛ばしたとき・来たときの大きなお知らせ
  function jamOn() { return o.mode === 'race' && !!o.jam?.(); }
  function drawJam(t) {
    if (g.gMeter) {
      const by = L.H - 38, x = 66, lb = T('じゃま');
      let m = `<rect x="${x - 4}" y="${by}" width="${S.sent && S.sent.until > t ? 112 : lb.length * (/[a-z]/i.test(lb) ? 6.6 : 11) + 18 + JAM_EVERY * 14}" height="30" rx="10" fill="rgba(40,8,20,.85)" stroke="#ff4fa3" stroke-opacity=".8"/>`;
      if (S.sent && S.sent.until > t) {
        const k = (t - S.sent.at) / 1000, blink = Math.floor(k * 5) % 2 ? .75 : 1;
        m += `<text x="${x + 4}" y="${by + 20}" font-size="12" fill="#fff2f8" opacity="${blink}" filter="url(#glowP)">${JAM_ICON[S.sent.kind]} → ${esc(String(S.sent.to).slice(0, 5))}</text><text x="${x + 4}" y="${by + 20}" font-size="12" fill="#fff2f8" opacity="${blink}">${JAM_ICON[S.sent.kind]} → ${esc(String(S.sent.to).slice(0, 5))}</text>`;
      } else {
        const lw = lb.length * (/[a-z]/i.test(lb) ? 6.6 : 11);
        m += `<text x="${x + 4}" y="${by + 19.5}" font-size="11" fill="#ffc2de">${esc(lb)}</text>`;
        for (let i = 0; i < JAM_EVERY; i++) {
          const cx = x + 4 + lw + 10 + i * 14, on = i < S.jamN;
          m += `<circle cx="${cx}" cy="${by + 15}" r="5" fill="${on ? '#ff4fa3' : 'none'}" stroke="${on ? '#ffd0e6' : '#8a5a70'}" stroke-width="1.5"${on ? ' filter="url(#glowP)"' : ''}/>`;
        }
      }
      if (g.gMeter._s !== m) { g.gMeter.innerHTML = m; g.gMeter._s = m; }
    }
    // 来たとき: 駐車場のまんなかに大きく
    let p = '';
    if (S.pop && t - S.pop.at < JAM_POP) {
      const cy = L.roadY + L.roadH / 2, nm = JAM_NAME[S.pop.kind]();
      p = `<g class="jampop" data-at="${S.pop.at}"><rect x="8" y="${cy - 62}" width="374" height="124" fill="rgba(40,8,20,.88)"/><rect x="8" y="${cy - 62}" width="374" height="3" fill="#ff4fa3" filter="url(#glowP)"/><rect x="8" y="${cy + 59}" width="374" height="3" fill="#ff4fa3" filter="url(#glowP)"/>`
        + `<text x="195" y="${cy - 8}" font-size="46" text-anchor="middle">${JAM_ICON[S.pop.kind]}</text>`
        + `<text x="195" y="${cy + 30}" font-size="26" font-weight="800" fill="#fff2f8" text-anchor="middle" filter="url(#glowP)">${esc(nm)}!</text><text x="195" y="${cy + 30}" font-size="26" font-weight="800" fill="#fff2f8" text-anchor="middle">${esc(nm)}!</text>`
        + (S.pop.from ? `<text x="195" y="${cy + 50}" font-size="12.5" fill="#ffc2de" text-anchor="middle">${esc(T('{name} から', { name: S.pop.from }))}</text>` : '') + `</g>`;
    }
    if (g.gJam._s !== p) { g.gJam.innerHTML = p; g.gJam._s = p; }
  }

  // ---- 動き ----
  function anim(ms, step, done) {
    const t0 = performance.now();
    const f = t => { const k = Math.min(1, (t - t0) / ms); step(k); if (k < 1 && !S.stopped) requestAnimationFrame(f); else done?.(); };
    requestAnimationFrame(f);
  }
  const vec = d => ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]);
  const ease = k => k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);          // ゆっくり出て、ゆっくり止まる
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const MOVE_MS = 1100;   // 駐車場から待ち場所まで
  const LEAVE_MS = 700;   // 満員で出ていく
  // 角を丸くした折れ線(+ 最後に乗り場へ入る曲線)
  function roundPath(pts, r, tail) {
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
      const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by); if (l1 < .5 || l2 < .5) continue;
      const rr = Math.min(r, l1 / 2, l2 / 2);
      d += ` L${(bx - (bx - ax) / l1 * rr).toFixed(1)},${(by - (by - ay) / l1 * rr).toFixed(1)} Q${bx.toFixed(1)},${by.toFixed(1)} ${(bx + (cx - bx) / l2 * rr).toFixed(1)},${(by + (cy - by) / l2 * rr).toFixed(1)}`;
    }
    const e = pts[pts.length - 1]; d += ` L${e[0].toFixed(1)},${e[1].toFixed(1)}`;
    return d + (tail || '');
  }
  // 駐車場のバスの位置から、まわりの道路を通って、待ち場所 slot までの道すじ
  function routeTo(b, slot) {
    const r = busRect(b), [dx, dy] = vec(b.dir);
    const c0 = [r.x + r.w / 2, r.y + r.h / 2];
    const { LX, LY, LW, LH, roadY, roadH, ext } = L;
    const xl0 = (16 + LX - 4) / 2, xr0 = (374 + LX + LW + 4) / 2, yt = (roadY + 8 + LY - ext - 6) / 2, yb = (roadY + roadH - 8 + LY + LH + 4) / 2;
    const q0 = slotGeom(slot, b.cap);
    const xl = Math.max(xl0, 10 + q0.bw * .45), xr = Math.min(xr0, 380 - q0.bw * .45);   // 画面の外にはみ出さない
    const s0 = dy < 0 ? [c0[0], yt] : dy > 0 ? [c0[0], yb] : dx < 0 ? [xl, c0[1]] : [xr, c0[1]];
    const pts = [c0, s0];
    const left = dx < 0 || (dy > 0 && c0[0] < 195);
    if (dy > 0) pts.push(left ? [xl, yb] : [xr, yb]);
    if (dy >= 0 || dx) pts.push(left ? [xl, yt] : [xr, yt]);
    if (Math.abs(pts[pts.length - 1][0] - 195) > 2) pts.push([195, yt]);
    pts.push([195, roadY - 4]);
    const q = slotGeom(slot, b.cap);
    const tail = ` C195,${(roadY - 34).toFixed(1)} ${q.cx.toFixed(1)},${(q.cy + 46).toFixed(1)} ${q.cx.toFixed(1)},${q.cy.toFixed(1)}`;
    return { d: roundPath(pts, 18, tail), q, r };
  }
  // 画面の大きさ(svg の1 = 画面の何px か)と、svg の位置 → 画面の位置
  function scr() { const m = svg.getScreenCTM(), hb = host.getBoundingClientRect(); return { k: m ? m.a : 1, x: (x) => (m ? m.a * x + m.e : x) - hb.left, y: (y) => (m ? m.d * y + m.f : y) - hb.top }; }
  // 動かす絵を、fly の層に小さな svg として作る。w,h は svg の単位。まんなかが (0,0)
  function flyItem(inner, w, h) {
    const k = scr().k;
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', `${-w / 2} ${-h / 2} ${w} ${h}`);
    el.style.width = (w * k) + 'px'; el.style.height = (h * k) + 'px';
    el.innerHTML = inner; fly.appendChild(el);
    return { el, w: w * k, h: h * k };
  }
  // 画面の位置 (X,Y) にまんなかを置く transform
  const at = (it, X, Y, rest = '') => `translate(${(X - it.w / 2).toFixed(1)}px,${(Y - it.h / 2).toFixed(1)}px)${rest}`;
  // 動かす。終わったら done(終わりの合図が来なくても、時間がたてば必ず1回だけよぶ)
  function play(el, frames, ms, done) {
    let fin = false; const end = () => { if (fin) return; fin = true; done?.(); };
    setTimeout(end, ms + 250);
    if (!el.animate) { el.style.transform = frames[frames.length - 1].transform || ''; return; }
    const a = el.animate(frames, { duration: ms, easing: 'linear', fill: 'forwards' });
    a.onfinish = end; a.oncancel = end;
    return a;
  }
  // 出発: ゆっくり動き出して、道路を走り、待ち場所でゆっくり止まる
  function driveToSlot(b, slot, el, gen) {
    const { d, q, r } = routeTo(b, slot);
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('fill', 'none');
    g.gMove.appendChild(path);
    const total = path.getTotalLength();
    const S2 = scr();
    const pad = 12, it = flyItem(bus(-q.bw / 2, -q.len / 2, q.bw, q.len, b.col, 'up', 4), q.bw + pad * 2, q.len + pad * 2);
    const w0 = b.hz ? r.h : r.w, l0 = b.hz ? r.w : r.h;
    const N = 48, frames = []; let last = null;
    for (let i = 0; i <= N; i++) {
      const k = i / N, e = ease(k), len = total * e;
      const p = path.getPointAtLength(len), p2 = path.getPointAtLength(Math.min(total, len + 1.5)), p1 = path.getPointAtLength(Math.max(0, len - 1.5));
      let a = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI + 90;
      if (last != null) { while (a - last > 180) a -= 360; while (a - last < -180) a += 360; }
      last = a;
      const f = clamp01((k - .75) / .25);           // 最後に、止めるときの向き(ななめ)にする
      const sw = (w0 + (q.bw - w0) * clamp01(k * 2.5)) / q.bw, sl = (l0 + (q.len - l0) * clamp01(k * 2.5)) / q.len;
      frames.push({ transform: at(it, S2.x(p.x), S2.y(p.y), ` scale(1,${(1 - .2 * f).toFixed(3)}) rotate(${(a - 20 * f).toFixed(1)}deg) scale(${sw.toFixed(3)},${sl.toFixed(3)})`) });
    }
    path.remove();
    it.el.style.transform = frames[0].transform;
    el?.remove(); busEls.delete(b.id);
    play(it.el, frames, MOVE_MS, () => {
      if (gen !== S.gen || S.stopped) { it.el.remove(); return; }
      S.arriving--; S.arrivingSlots.delete(slot); drawStop(); changed();
      play(it.el, [{ opacity: 1 }, { opacity: 0 }], 140, () => it.el.remove());
    });
  }
  // 席の位置(draw.js の openBus と同じ計算)。[x, y, 大きさ]
  function seatPos(slot, cap, k) {
    const q = slotGeom(slot, cap), W = q.bw, Lb = q.len, iy = 13, ih = Lb - iy - 4, sh = ih / (cap / 2);
    const col = k % 2, row = Math.floor(k / 2); const lx = 4 + col * (W - 8) / 2 + (W - 8) / 4 - W / 2, ly = iy + row * sh + sh / 2 - Lb / 2;
    const rad = -20 * Math.PI / 180;
    return [q.cx + lx * Math.cos(rad) - ly * Math.sin(rad), q.cy + (lx * Math.sin(rad) + ly * Math.cos(rad)) * .8 - 4, Math.min(.62, sh / 22)];
  }
  // 列の先頭の人が、ぴょこぴょこ跳ねながらバスまで歩いて、席にすわる
  function walkTo(slot, id, seat, col, full) {
    const b = B.buses[id], gen = S.gen;
    S.walk[slot] = (S.walk[slot] || 0) + 1;
    if (full) S.pend.set(slot, { id });
    const S2 = scr(), [x0, y0] = queuePos()[0], [x1, y1, s1] = seatPos(slot, b.cap, seat);
    const it = flyItem(person(0, 0, col, 1, true), 24, 34);
    const N = 22, frames = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, e = ease(k);
      const hop = Math.abs(Math.sin(k * Math.PI * 3)) * 7 * (1 - k * .4);
      const sc = 1.12 + (s1 - 1.12) * clamp01((k - .7) / .3);
      frames.push({ transform: at(it, S2.x(x0 + (x1 - x0) * e), S2.y(y0 + (y1 - y0) * e - hop), ` scale(${sc.toFixed(3)})`) });
    }
    it.el.style.transform = frames[0].transform;
    play(it.el, frames, WALK_MS, () => {
      it.el.remove();
      if (gen !== S.gen || S.stopped) return;
      S.walk[slot] = Math.max(0, (S.walk[slot] || 0) - 1);
      const pd = S.pend.get(slot);
      if (pd && !S.walk[slot]) { S.pend.delete(slot); leaveSlot(slot, pd.id); }
      drawStop();
    });
  }
  // 満員: 待ち場所から、前に向かって走って出ていく
  function leaveSlot(slot, id) {
    const b = B.buses[id], q = slotGeom(slot, b.cap), S2 = scr();
    const W = q.bw * 1.6 + 30, H = q.len + 40;
    const it = flyItem(openBus(-q.bw / 2, -q.len * .4, q.bw, q.len, b.col, b.cap, b.cap), W, H);
    const ang = -20 * Math.PI / 180, ux = Math.sin(ang), uy = -Math.cos(ang) * .8;   // バスの前の向き(ななめ上)
    const dist = L.stopH * .75, X0 = S2.x(q.cx), Y0 = S2.y(q.cy);
    const frames = []; const N = 24;
    for (let i = 0; i <= N; i++) { const k = i / N, e = k * k * k; frames.push({ transform: at(it, X0 + ux * dist * e * S2.k, Y0 + uy * dist * e * S2.k), opacity: String(1 - clamp01((k - .45) / .55)) }); }
    it.el.style.transform = frames[0].transform;
    play(it.el, frames, LEAVE_MS, () => it.el.remove());
  }
  // 駐車場のバスを fly の層にうつす(動かすあいだ、もとの絵はかくす)
  function lift(el, b) {
    const r = busRect(b), pad = 14, cx = r.x + r.w / 2, cy = r.y + (r.h + L.ext) / 2;
    const W = r.w + pad * 2, H = r.h + L.ext + pad * 2;
    const it = flyItem(`<g transform="translate(${-cx},${-cy})">${el.innerHTML}</g>`, W, H);
    const S2 = scr(); it.X = S2.x(cx); it.Y = S2.y(cy); it.k = S2.k;
    it.el.style.transform = at(it, it.X, it.Y);
    el.style.visibility = 'hidden';
    return it;
  }
  // ゆれる(待ち場所がいっぱい・交通整理のとき)
  function shake(id) {
    const el = busEls.get(id); if (!el || el.style.visibility === 'hidden') return;
    const it = lift(el, B.buses[id]);
    const frames = []; for (let i = 0; i <= 16; i++) frames.push({ transform: at(it, it.X + Math.sin(i / 16 * Math.PI * 4) * 3 * it.k * (1 - i / 16), it.Y) });
    play(it.el, frames, 260, () => { it.el.remove(); if (el.isConnected) el.style.visibility = ''; });
  }
  // ぶつかる: 前に進んで、コツンと当たって、少しはね返ってもどる
  function bumpAnim(b, el, blk) {
    if (!el) return;
    const [dx, dy] = vec(b.dir);
    const cell = dx ? L.CW : L.RH;
    const dist = blk.steps * cell + cell * .18;
    const r = busRect(b);
    const sx = dx > 0 ? r.x + r.w + dist : dx < 0 ? r.x - dist : r.x + r.w / 2;
    const sy = dy > 0 ? r.y + r.h + dist : dy < 0 ? r.y - dist : r.y + r.h / 2;
    const go = Math.min(260, 110 + dist * 1.4), back = 340, all = go + back;
    const it = lift(el, b), gen = S.gen;
    const frames = [];
    const N = 36;
    for (let i = 0; i <= N; i++) {
      const tm = all * i / N; let pos;
      if (tm <= go) { const k = tm / go; pos = dist * k * k; }
      else { const k = (tm - go) / back, c = 1.7, k1 = k - 1, m = 1 + (c + 1) * k1 * k1 * k1 + c * k1 * k1; pos = dist * (1 - m); }
      frames.push({ transform: at(it, it.X + dx * pos * it.k, it.Y + dy * pos * it.k), offset: i / N });
    }
    play(it.el, frames, all, () => { it.el.remove(); if (el.isConnected) el.style.visibility = ''; });
    setTimeout(() => {
      if (gen !== S.gen || S.stopped) return;
      const s = document.createElementNS(NS, 'g'); s.innerHTML = star(sx, sy + (dy ? 0 : L.ext / 2)); g.gFx.appendChild(s); setTimeout(() => s.remove(), 600);
      const other = busEls.get(blk.id);
      if (other && other.style.visibility !== 'hidden') {
        const ob = lift(other, B.buses[blk.id]);
        play(ob.el, [0, .5, 1].map(f => ({ transform: at(ob, ob.X + dx * 3 * ob.k * Math.sin(f * Math.PI), ob.Y + dy * 3 * ob.k * Math.sin(f * Math.PI)) })), 200, () => { ob.el.remove(); if (other.isConnected) other.style.visibility = ''; });
      }
    }, go);
  }
  function tap(id) {
    const t = now();
    if (o.mode === 'watch' || S.stopped || S.paused || S.doneMs || t < o.startAt || S.stuckUntil > t || S.frozen > t) return;
    if (!st.lot[id]) return;
    if (S.lock === id && S.lockUntil > t) { shake(id); return; }
    const b = B.buses[id];
    const blk = blockerOf(B, st.lot, id);
    const el = busEls.get(id);
    if (blk) {
      S.bump++; S.frozen = t + BUMP_WAIT;
      bumpAnim(b, el, blk);
      changed();
      return;
    }
    if (usableFree(st) < 0) { shake(id); return; }
    const slot = depart(B, st, id);
    S.arriving++; (S.arrivingSlots ||= new Set()).add(slot);
    driveToSlot(b, slot, el, S.gen);
    drawStop(); changed();
  }
  // ふれたところ(停電のとき明るくする・バスのタップ)
  function toSvg(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : p; }
  function onDown(e) {
    const p = toSvg(e);
    if (S.dark > now()) { g.dkc.setAttribute('cx', p.x); g.dkc.setAttribute('cy', p.y); }
    const h = S.hits.find(h => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h);
    if (h && o.onPick) { o.onPick(h.uid); return; }
    const el = e.target.closest?.('g[data-id]');
    if (el) { e.preventDefault(); tap(+el.dataset.id); }
  }
  function onMove(e) { if (S.dark > now()) { const p = toSvg(e); g.dkc.setAttribute('cx', p.x); g.dkc.setAttribute('cy', p.y); } }
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);

  function changed() { drawProg(); o.onEvent?.('state', status()); }
  function status() { return { n: st.boarded, tot: B.total, bump: S.bump, dead: S.dead, done: S.doneMs, stuck: S.stuckUntil > now() ? Math.ceil((S.stuckUntil - now()) / 1000) : 0, st: packState(st) }; }

  function reset() {
    st = newState(B); S.gen++; S.walk = {}; S.pend = new Map(); S.arriving = 0; S.arrivingSlots = new Set(); S.cone = -1; S.coneUntil = 0; S.conePend = 0; S.lock = -1;
    if (g.gMove) g.gMove.innerHTML = '';
    fly.innerHTML = '';
    drawBuses(); drawStop(); changed();
  }

  // 1人ずつ乗せる・詰み・クリア
  let lastStep = 0;
  function tick() {
    if (S.stopped) return;
    const t = now();
    drawTime(); drawFx();
    if (o.mode === 'watch') return;
    if (S.coneUntil && t > S.coneUntil) { S.coneUntil = 0; st.cone = -1; drawStop(); changed(); }
    if (S.conePend && usableFree(st) >= 0) { S.conePend = 0; putCone(); }
    if (S.lockUntil && t > S.lockUntil) { S.lock = -1; S.lockUntil = 0; }
    if (S.paused || S.doneMs || t < o.startAt) return;
    if (S.stuckUntil) { if (t >= S.stuckUntil) { S.stuckUntil = 0; reset(); } else if (Math.floor((S.stuckUntil - t) / 1000) !== S._lastStuckSec) { S._lastStuckSec = Math.floor((S.stuckUntil - t) / 1000); changed(); } return; }
    if (t - lastStep >= BOARD_STEP && st.q < st.queue.length) {
      // 先頭の人が乗るバス(同じ色なら先に来たバス)が、まだ走ってくるところなら待つ
      const col = st.queue[st.q]; let best = -1;
      st.slots.forEach((x, i) => { if (x && B.buses[x.id].col === col && (best < 0 || x.t < st.slots[best].t)) best = i; });
      const r = best >= 0 && !(S.arrivingSlots && S.arrivingSlots.has(best)) ? boardOne(B, st) : null;
      if (r) {
        lastStep = t;
        const seat = r.full ? B.buses[r.id].cap - 1 : st.slots[r.slot].n - 1;
        walkTo(r.slot, r.id, seat, col, r.full);
        drawStop(true); changed();
        if (r.full) { o.onEvent?.('full', r); countJam(t); }
        if (isDone(st)) { S.doneMs = Math.max(1, elapsed()); drawTime(); changed(); o.onEvent?.('done', status()); }
        return;
      }
    }
    if (S.arriving) return;
    if (isStuck(B, st)) { S.dead++; S.stuckUntil = t + STUCK_WAIT; S._lastStuckSec = -1; changed(); o.onEvent?.('stuck', status()); }
  }
  const timer = setInterval(tick, 40);

  // ---- じゃま ----
  // 満員で出発したバスを数えて、JAM_EVERY 台ごとに1つ飛ばす(詰んで最初からになっても、数はそのまま)
  function countJam(t) {
    if (!jamOn()) return;
    S.jamN++;
    if (S.jamN < JAM_EVERY) return;
    S.jamN = 0;
    const r = o.onJam?.();
    if (r) S.sent = { kind: r.k, to: r.to, at: t, until: t + JAM_SENT };
  }
  function putCone() {
    const free = []; for (let i = 0; i < SLOTS; i++) if (!st.slots[i] && st.cone !== i && !S.pend.has(i) && !(S.arrivingSlots && S.arrivingSlots.has(i))) free.push(i);
    if (!free.length) { S.conePend = 1; return; }
    st.cone = free[free.length - 1]; S.coneUntil = now() + JAM_TIME.cone; drawStop(); changed();
  }
  function applyJam(kind, from) {
    if (S.doneMs || S.stopped) return;
    const t = now();
    S.pop = { kind, from, at: t };
    if (kind === 'shuffle') {
      const a = st.queue.slice(st.q, st.q + 6);
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      a.forEach((c, i) => st.queue[st.q + i] = c); drawStop(); changed();
    } else if (kind === 'cone') { if (st.cone < 0) putCone(); else S.coneUntil = Math.max(S.coneUntil, t + JAM_TIME.cone); }
    else if (kind === 'dark') { S.dark = t + JAM_TIME.dark; g.dkc.setAttribute('cx', -200); }
    else if (kind === 'police') {
      const gg = B.buses.filter(b => st.lot[b.id]); if (!gg.length) return;
      const free = gg.filter(b => !blockerOf(B, st.lot, b.id)); const pick = (free.length ? free : gg)[Math.floor(Math.random() * (free.length ? free.length : gg.length))];
      S.lock = pick.id; S.lockUntil = t + JAM_TIME.police;
    }
  }

  function onResize() { build(); }
  addEventListener('resize', onResize);
  build();

  return {
    get B() { return B; },
    status,
    jam(kind, from) { const at = now() + JAM_WARN; S.warn.push({ kind, from, at }); setTimeout(() => { S.warn = S.warn.filter(x => x.at !== at); applyJam(kind, from); }, JAM_WARN); },
    pause(on) { if (o.mode !== 'solo') return; if (on && !S.paused) S.paused = now(); else if (!on && S.paused) { S.pausedTotal += now() - S.paused; S.paused = 0; } },
    setEnd(at) { S.endAt = at || 0; },
    setWatch(p) { if (o.mode !== 'watch') return; const s2 = unpackState(B, p?.st); const same = s2.lot.join('') === st.lot.join(''); st = s2; S.doneMs = p?.done || 0; if (!same) drawBuses(); drawStop(); },
    refresh() { drawProg(); },
    elapsed,
    destroy() { S.stopped = true; clearInterval(timer); removeEventListener('resize', onResize); svg.removeEventListener('pointerdown', onDown); svg.removeEventListener('pointermove', onMove); svg.innerHTML = ''; bg.innerHTML = ''; fly.innerHTML = ''; qrow.innerHTML = ''; },
    // テスト用
    _tap: tap, _st: () => st, _S: S,
  };
}
