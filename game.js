// BJ RUSH ゲーム画面(ひとり練習・対戦・観戦で同じものを使う)
import { SLOTS, newState, depart, boardOne, isDone, isStuck, blockerOf, usableFree, packState, unpackState, cellsOf } from './board.js?v=1';
import { DEFS, bus, person, openBus, badge, star, cone, colOf } from './draw.js?v=1';
import { T } from './i18n.js?v=1';

export const BUMP_WAIT = 1000;   // ぶつかったら止まる
export const STUCK_WAIT = 5000;  // 詰んだら待つ
const BOARD_STEP = 95;           // 1人乗る時間
const JAM_WARN = 3000;           // じゃまが来る前のお知らせ
export const JAM_KINDS = ['shuffle', 'cone', 'dark', 'police'];
export const JAM_ICON = { shuffle: '🔀', cone: '🚧', dark: '🌙', police: '👮' };
const JAM_TIME = { cone: 10000, dark: 5000, police: 5000 };
const DIFF_NAME = { E: 'かんたん', N: 'ふつう', H: 'むずかしい' };
export const diffName = d => T(DIFF_NAME[d]);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const fmtTime = fmt;

// o: { B, mode:'solo'|'race'|'watch', now():ms, startAt, panel():[{uid,name,n,tot,me,done,dead,stuck,watching,gone}],
//      onPick(uid), onPause(), onEvent(type,data), watchName }
export function createGame(svg, o) {
  const B = o.B;
  let st = newState(B);
  const S = { bump: 0, dead: 0, doneMs: 0, paused: 0, pausedTotal: 0, frozen: 0, stuckUntil: 0, arriving: 0, endAt: 0, dark: 0, lock: -1, lockUntil: 0, coneUntil: 0, conePend: 0, warn: [], hits: [], stopped: false };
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
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  // ---- 描く ----
  const g = {};
  function build() {
    layout();
    const { H, stopY, stopH, roadY, roadH, LX, LY, LW, LH, CW, RH } = L;
    let s = DEFS;
    s += `<text x="16" y="33" font-size="25" font-weight="800" fill="#fff2f8" filter="url(#glowP)">BJ RUSH</text><text x="16" y="33" font-size="25" font-weight="800" fill="#fff2f8">BJ RUSH</text>`;
    const chip = (x, w, t) => `<rect x="${x}" y="16" width="${w}" height="22" rx="11" fill="rgba(20,10,5,.6)" stroke="#ffb84d" stroke-opacity=".7"/><text x="${x + w / 2}" y="31.5" font-size="12" fill="#f6e7d3" text-anchor="middle">${t}</text>`;
    const dn = diffName(B.d); const dw = Math.max(44, dn.length * (/[a-z]/i.test(dn) ? 7.5 : 12.5) + 14);
    s += chip(146, dw, esc(dn)) + chip(150 + dw, 92, esc(B.code));
    s += `<g id="gTime"></g>`;
    s += `<g id="gProg"></g>`;
    // 乗り場
    s += `<rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="#2a2c33"/><rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="#000" filter="url(#asph)"/><rect x="12" y="${stopY}" width="366" height="${stopH}" rx="12" fill="url(#lamp)"/>`;
    s += `<rect x="12" y="${stopY}" width="366" height="52" rx="12" fill="#6f6257"/><rect x="12" y="${stopY + 40}" width="366" height="12" fill="#6f6257"/><rect x="12" y="${stopY + 50}" width="366" height="4" fill="#d9cbb4"/>`;
    s += `<text x="16" y="${stopY + 12}" font-size="9" fill="#eaffff" filter="url(#glowC)">BUS STOP</text>`;
    s += `<g id="gQueue"></g><g id="gSlots"></g>`;
    // 道路と駐車場
    s += `<rect x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#33353c"/><rect x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#000" filter="url(#asph)"/>`;
    s += `<rect x="16" y="${roadY + 8}" width="358" height="${roadH - 16}" rx="11" fill="none" stroke="#e9d27a" stroke-width="1.5" stroke-dasharray="8 7" opacity=".6"/>`;
    s += `<path d="M195,${roadY + 2} v-8 m-6,5 l6,-7 l6,7" stroke="#e9d27a" stroke-width="2" fill="none" opacity=".7"/>`;
    const lt = LY - L.ext - 6, lh = LH + L.ext + 10;
    s += `<rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="#26282e"/><rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="#000" filter="url(#asph)"/><rect x="${LX - 4}" y="${lt}" width="${LW + 8}" height="${lh}" rx="8" fill="url(#lamp)"/>`;
    for (let i = 0; i <= B.C; i++) s += `<line x1="${LX + i * CW}" y1="${LY}" x2="${LX + i * CW}" y2="${LY + LH}" stroke="#fff" stroke-opacity=".09"/>`;
    for (let j = 0; j <= B.R; j++) s += `<line x1="${LX}" y1="${LY + j * RH}" x2="${LX + LW}" y2="${LY + j * RH}" stroke="#fff" stroke-opacity=".09"/>`;
    s += `<g filter="url(#glowC)"><rect x="${360}" y="${roadY - 3}" width="20" height="20" rx="4" fill="none" stroke="#4ff0ff" stroke-width="1.6"/><text x="370" y="${roadY + 12}" font-size="14" font-weight="800" fill="#eaffff" text-anchor="middle">P</text></g>`;
    s += `<g id="gBuses"></g><g id="gFx"></g>`;
    s += `<mask id="dkm"><rect x="0" y="0" width="390" height="${H}" fill="#fff"/><circle id="dkc" cx="-200" cy="-200" r="58" fill="#000"/></mask>`;
    s += `<rect id="gDark" x="8" y="${roadY}" width="374" height="${roadH}" rx="16" fill="#05040a" opacity=".94" mask="url(#dkm)" style="display:none;pointer-events:none"/>`;
    s += `<g id="gWarn"></g><g id="gOver"></g>`;
    // いちばん下
    const by = H - 38;
    s += `<g id="gPause" style="cursor:pointer"><rect x="12" y="${by}" width="44" height="30" rx="10" fill="#fff" stroke="#efcdb5" stroke-width="2"/><rect x="27" y="${by + 9}" width="4.5" height="12" rx="1.5" fill="#b8432a"/><rect x="36.5" y="${by + 9}" width="4.5" height="12" rx="1.5" fill="#b8432a"/></g>`;
    if (o.mode === 'watch') {
      s += `<rect x="62" y="${by - 2}" width="316" height="34" rx="12" fill="rgba(15,8,4,.7)" stroke="rgba(79,240,255,.55)"/><text x="72" y="${by + 13}" font-size="12.5" fill="#eaffff" id="gWatchTxt"></text><text x="72" y="${by + 27}" font-size="9.5" fill="#c9b8a2">${esc(T('上の名前を押すと切りかわる'))}</text>`;
    } else {
      s += `<text x="378" y="${by + 19}" font-size="11.5" fill="#f6e7d3" text-anchor="end">${esc(T('バスをタップ → 向いている方へ出発'))}</text>`;
    }
    svg.innerHTML = s;
    ['gTime', 'gProg', 'gQueue', 'gSlots', 'gBuses', 'gFx', 'gDark', 'gWarn', 'gOver', 'gWatchTxt', 'dkc'].forEach(k => g[k] = svg.querySelector('#' + k));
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

  function drawStop() {
    const { stopY, stopH } = L;
    // 列: 左が先頭。右のはしで上に折れる
    const rest = st.queue.length - st.q;
    let q = '';
    const pos = []; for (let i = 0; i < 17; i++) pos.push([30 + i * 17.5, stopY + 30]); for (let j = 1; j <= 4; j++) pos.push([30 + 16 * 17.5 + 3, stopY + 30 - j * 10]);
    const n = Math.min(pos.length, rest);
    const order = [...Array(n).keys()].sort((i, j) => pos[i][1] - pos[j][1]);
    q += `<clipPath id="walk"><rect x="12" y="${stopY}" width="366" height="60" rx="12"/></clipPath><g clip-path="url(#walk)">`;
    order.forEach(i => q += person(pos[i][0], pos[i][1], st.queue[st.q + i], i === 0 ? 1.12 : 1));
    q += '</g>';
    q += `<rect x="${30 + 16 * 17.5 + 12}" y="${stopY + 24}" width="52" height="16" rx="8" fill="rgba(15,8,4,.7)"/><text x="${30 + 16 * 17.5 + 38}" y="${stopY + 36}" font-size="9.5" fill="#f6e7d3" text-anchor="middle">${esc(T('あと{n}人', { n: rest }))}</text>`;
    g.gQueue.innerHTML = q;
    // 待ち場所
    const bayY = stopY + 62, bayH = stopH - 72, bayW = 64, gap = 7.5, bx0 = 16, sl = 18 * bayH / 128, sc = bayH / 128;
    let s = '';
    for (let i = 0; i < SLOTS; i++) {
      const x = bx0 + i * (bayW + gap);
      s += `<path d="M${x},${bayY} L${x + sl},${bayY + bayH - 14} M${x + bayW - 6},${bayY} L${x + bayW + sl - 6},${bayY + bayH - 14}" stroke="#ffd36b" stroke-width="2" opacity=".75" stroke-linecap="round"/>`;
      const sb = st.slots[i];
      if (st.cone === i) { s += cone(x + bayW / 2 + 6, bayY + bayH / 2 - 10, sc); const left = Math.ceil((S.coneUntil - now()) / 1000); if (left > 0) s += `<text x="${x + bayW / 2 + 6}" y="${bayY + bayH - 2}" font-size="11" fill="#ffb84d" text-anchor="middle">${left}</text>`; continue; }
      if (!sb || (S.arrivingSlots && S.arrivingSlots.has(i))) { s += `<text x="${x + bayW / 2 + 6}" y="${bayY + bayH / 2}" font-size="12" fill="#ffd36b" opacity=".55" text-anchor="middle">${esc(T('空き'))}</text>`; continue; }
      const b = B.buses[sb.id];
      const len = { 4: 62, 6: 84, 10: 116 }[b.cap] * sc; const bw = 42 * Math.min(1, sc * 1.1); const top = bayY + (bayH - 14 - len * .8) / 2 - 6;
      s += openBus(x + (bayW - bw) / 2 + 6, top, bw, len, b.col, b.cap, sb.n);
      s += badge(x + bayW / 2, bayY + bayH - 8, sb.n, b.cap, b.col);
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
    if (o.mode === 'watch' && g.gWatchTxt) { const s = '👁 ' + T('{name} の盤面を見ています', { name: o.watchName?.() || '' }); if (g.gWatchTxt.textContent !== s) g.gWatchTxt.textContent = s; }
  }

  // ---- 動き ----
  function anim(ms, step, done) {
    const t0 = performance.now();
    const f = t => { const k = Math.min(1, (t - t0) / ms); step(k); if (k < 1 && !S.stopped) requestAnimationFrame(f); else done?.(); };
    requestAnimationFrame(f);
  }
  const vec = d => ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]);
  function shake(id) {
    const el = busEls.get(id); if (!el) return;
    anim(240, k => el.setAttribute('transform', `translate(${Math.sin(k * Math.PI * 4) * 3},0)`), () => el.removeAttribute('transform'));
  }
  function tap(id) {
    const t = now();
    if (o.mode === 'watch' || S.stopped || S.paused || S.doneMs || t < o.startAt || S.stuckUntil > t || S.frozen > t) return;
    if (!st.lot[id]) return;
    if (S.lock === id && S.lockUntil > t) { shake(id); return; }
    const b = B.buses[id]; const [dx, dy] = vec(b.dir);
    const blk = blockerOf(B, st.lot, id);
    const el = busEls.get(id);
    if (blk) {
      S.bump++; S.frozen = t + BUMP_WAIT;
      const dist = blk.steps * (dx ? L.CW : L.RH) + (dx ? L.CW : L.RH) * .22;
      const r = busRect(b);
      const sx = dx > 0 ? r.x + r.w + dist : dx < 0 ? r.x - dist : r.x + r.w / 2;
      const sy = dy > 0 ? r.y + r.h + dist : dy < 0 ? r.y - dist : r.y + r.h / 2;
      anim(330, k => { const m = k < .45 ? k / .45 : 1 - (k - .45) / .55; el?.setAttribute('transform', `translate(${dx * dist * m},${dy * dist * m})`); if (k > .42 && k < .5 && !el?._st) { el._st = 1; const s = document.createElementNS('http://www.w3.org/2000/svg', 'g'); s.innerHTML = star(sx, sy + (dy ? 0 : L.ext / 2)); g.gBuses.appendChild(s); setTimeout(() => s.remove(), 600); } }, () => { el?.removeAttribute('transform'); if (el) el._st = 0; });
      changed();
      return;
    }
    if (usableFree(st) < 0) { shake(id); return; }
    const slot = depart(B, st, id);
    S.arriving++; (S.arrivingSlots ||= new Set()).add(slot);
    const dist = (dx ? (dx > 0 ? B.C - b.c : b.c + b.len) * L.CW : (dy > 0 ? B.R - b.r : b.r + b.len) * L.RH) + L.CW;
    if (el) el.parentNode.appendChild(el);
    anim(Math.min(520, 160 + dist * 1.2), k => { const e = k * k; el?.setAttribute('transform', `translate(${dx * dist * e},${dy * dist * e})`); el?.setAttribute('opacity', String(1 - Math.max(0, k - .7) / .3)); }, () => {
      el?.remove(); busEls.delete(id); S.arriving--; S.arrivingSlots.delete(slot); drawStop(); changed();
    });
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
    st = newState(B); S.arriving = 0; S.arrivingSlots = new Set(); S.cone = -1; S.coneUntil = 0; S.conePend = 0; S.lock = -1;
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
    if (S.arriving) return;
    if (t - lastStep >= BOARD_STEP) {
      const r = boardOne(B, st);
      if (r) {
        lastStep = t; drawStop(); changed();
        if (r.full) o.onEvent?.('full', r);
        if (isDone(st)) { S.doneMs = Math.max(1, elapsed()); drawTime(); changed(); o.onEvent?.('done', status()); }
        return;
      }
    }
    if (isStuck(B, st)) { S.dead++; S.stuckUntil = t + STUCK_WAIT; S._lastStuckSec = -1; changed(); o.onEvent?.('stuck', status()); }
  }
  const timer = setInterval(tick, 40);

  // ---- じゃま ----
  function putCone() {
    const free = []; for (let i = 0; i < SLOTS; i++) if (!st.slots[i] && st.cone !== i && !(S.arrivingSlots && S.arrivingSlots.has(i))) free.push(i);
    if (!free.length) { S.conePend = 1; return; }
    st.cone = free[free.length - 1]; S.coneUntil = now() + JAM_TIME.cone; drawStop(); changed();
  }
  function applyJam(kind) {
    if (S.doneMs || S.stopped) return;
    const t = now();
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
    jam(kind, from) { const at = now() + JAM_WARN; S.warn.push({ kind, from, at }); setTimeout(() => { S.warn = S.warn.filter(x => x.at !== at); applyJam(kind); }, JAM_WARN); },
    pause(on) { if (o.mode !== 'solo') return; if (on && !S.paused) S.paused = now(); else if (!on && S.paused) { S.pausedTotal += now() - S.paused; S.paused = 0; } },
    setEnd(at) { S.endAt = at || 0; },
    setWatch(p) { if (o.mode !== 'watch') return; const s2 = unpackState(B, p?.st); const same = s2.lot.join('') === st.lot.join(''); st = s2; S.doneMs = p?.done || 0; if (!same) drawBuses(); drawStop(); },
    refresh() { drawProg(); },
    elapsed,
    destroy() { S.stopped = true; clearInterval(timer); removeEventListener('resize', onResize); svg.removeEventListener('pointerdown', onDown); svg.removeEventListener('pointermove', onMove); svg.innerHTML = ''; },
    // テスト用
    _tap: tap, _st: () => st, _S: S,
  };
}
