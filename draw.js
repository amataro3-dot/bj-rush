// BJ RUSH の絵(SVG の文字を作る)。見本(muddys-notes の bj-rush/mock/common.js)と同じ描き方
import { COLORS } from './board.js?v=4';

// [ふつう, 暗い, 明るい]
export const PAL = {
  red: ['#e5483b', '#a92c22', '#ff7d70'], blue: ['#2f7de1', '#1c4f99', '#6aa7f2'], yellow: ['#f4c430', '#b8901a', '#ffe07a'],
  green: ['#3dbb5c', '#24803c', '#77dd8f'], pink: ['#ff5fa8', '#c23a7c', '#ff9cc9'], purple: ['#8e5bd8', '#5d3797', '#b994ee'],
  orange: ['#ff8a2a', '#b85a12', '#ffb36e'], teal: ['#1fc7b6', '#12857a', '#6fe3d7'],
};
export const colOf = i => PAL[COLORS[i]];

export const DEFS = `<defs>
<filter id="glowP" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="glowC" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="asph"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .2  0 0 0 0 .22  0 0 0 .35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<radialGradient id="lamp" cx="50%" cy="0%" r="90%"><stop offset="0" stop-color="#ffb060" stop-opacity=".28"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>`;

const f1 = v => Math.round(v * 10) / 10;

// 前を上にしたときの屋根の形(W=幅, L=長さ)。前は大きく丸く、うしろは少し丸く
function roofPath(W, L) {
  const f = Math.min(W * 0.46, L * 0.32), r = Math.min(W * 0.26, L * 0.2);
  return `M${f1(f)},0 H${f1(W - f)} Q${f1(W)},0 ${f1(W)},${f1(f)} V${f1(L - r)} Q${f1(W)},${f1(L)} ${f1(W - r)},${f1(L)} H${f1(r)} Q0,${f1(L)} 0,${f1(L - r)} V${f1(f)} Q0,0 ${f1(f)},0Z`;
}

// 駐車場のバス1台。x,y,w,h は屋根の位置(画面上)。dir は前の向き。ext は横の面の厚さ
export function bus(x, y, w, h, ci, dir, ext = 8) {
  const [a, d] = colOf(ci); let s = '';
  const vert = (dir === 'up' || dir === 'down'); const W = vert ? w : h, L = vert ? h : w;
  const rot = { up: 0, right: 90, down: 180, left: 270 }[dir];
  const T = (dx, dy) => `translate(${f1(x + w / 2 + dx)},${f1(y + h / 2 + dy)}) rotate(${rot}) translate(${f1(-W / 2)},${f1(-L / 2)})`;
  const P = roofPath(W, L);
  s += `<path d="${P}" transform="${T(3, ext + 4)}" fill="rgba(0,0,0,.38)"/>`;
  const step = Math.max(1.5, ext / 6);
  for (let k = ext; k > 0; k -= step) s += `<path d="${P}" transform="${T(0, k)}" fill="${d}"/>`;
  const by = y + h, fy = by + 1;
  if (!vert) {
    const f = Math.min(W * 0.46, L * 0.32); const x0 = x + (dir === 'left' ? f + 2 : 6), x1 = x + w - (dir === 'right' ? f + 2 : 6);
    const n = Math.max(1, Math.floor((x1 - x0) / 10)); const gw = (x1 - x0) / n;
    for (let i = 0; i < n; i++) s += `<rect x="${f1(x0 + i * gw + 1)}" y="${f1(fy)}" width="${f1(gw - 2.5)}" height="${f1(Math.max(1, ext - 3.5))}" rx="1.5" fill="#cfe9ff" opacity=".8"/>`;
    const hx = dir === 'right' ? x + w - 4 : x + 4; s += `<circle cx="${f1(hx)}" cy="${f1(by + ext / 2 - 1)}" r="2.1" fill="#fff4b0"/>`;
  } else if (dir === 'down') {
    s += `<rect x="${f1(x + W * 0.2)}" y="${f1(fy)}" width="${f1(W * 0.6)}" height="${f1(Math.max(1, ext - 3.5))}" rx="2" fill="#1d2a3a"/>`;
    s += `<circle cx="${f1(x + W * 0.11)}" cy="${f1(by + ext / 2)}" r="2.1" fill="#fff4b0"/><circle cx="${f1(x + W * 0.89)}" cy="${f1(by + ext / 2)}" r="2.1" fill="#fff4b0"/>`;
  } else {
    s += `<rect x="${f1(x + W * 0.08)}" y="${f1(by + ext / 2 - 1.5)}" width="4" height="3" rx="1" fill="#ff5a4a"/><rect x="${f1(x + W * 0.92 - 4)}" y="${f1(by + ext / 2 - 1.5)}" width="4" height="3" rx="1" fill="#ff5a4a"/>`;
  }
  let r = `<path d="${P}" fill="${a}"/><path d="${P}" fill="none" stroke="${d}" stroke-width="1"/>`;
  const wsH = Math.max(6, Math.min(10, L * 0.14));
  r += `<rect x="1.3" y="${f1(wsH + 5)}" width="2.6" height="${f1(Math.max(1, L - wsH - 12))}" rx="1.3" fill="#cfe9ff" opacity=".75"/><rect x="${f1(W - 3.9)}" y="${f1(wsH + 5)}" width="2.6" height="${f1(Math.max(1, L - wsH - 12))}" rx="1.3" fill="#cfe9ff" opacity=".75"/>`;
  r += `<rect x="${f1(W * 0.3)}" y="${f1(wsH + 4)}" width="${f1(W * 0.4)}" height="${f1(Math.max(1, L - wsH - 10))}" rx="${f1(W * 0.2)}" fill="url(#gloss)"/>`;
  const f = Math.min(W * 0.46, L * 0.32);
  r += `<path d="M${f1(W * 0.14)},${f1(wsH + 2)} Q${f1(W * 0.12)},2.2 ${f1(f)},2.2 H${f1(W - f)} Q${f1(W * 0.88)},2.2 ${f1(W * 0.86)},${f1(wsH + 2)} Q${f1(W / 2)},${f1(wsH - 1)} ${f1(W * 0.14)},${f1(wsH + 2)}Z" fill="#1d2a3a"/>`;
  r += `<path d="M${f1(W * 0.3)},4.5 Q${f1(W * 0.42)},3.8 ${f1(W * 0.5)},4" stroke="#fff" stroke-opacity=".5" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  r += `<circle cx="${f1(W * 0.16)}" cy="1.6" r="1.7" fill="#fff4b0"/><circle cx="${f1(W * 0.84)}" cy="1.6" r="1.7" fill="#fff4b0"/>`;
  // 屋根の矢印: 大きく太い白い矢印に黒いふち(どの色のバスでも見える)。長さは屋根の約半分
  const aL = Math.min(L * 0.5, W * 1.1), aW = Math.min(W * 0.62, aL * 0.9), hL = aL * 0.48, sW = aW * 0.4;
  const ay = wsH + 2 + (L - wsH - 2) / 2;
  r += `<path d="M0,${f1(-aL / 2)} L${f1(aW / 2)},${f1(-aL / 2 + hL)} L${f1(sW / 2)},${f1(-aL / 2 + hL)} L${f1(sW / 2)},${f1(aL / 2)} L${f1(-sW / 2)},${f1(aL / 2)} L${f1(-sW / 2)},${f1(-aL / 2 + hL)} L${f1(-aW / 2)},${f1(-aL / 2 + hL)}Z" transform="translate(${f1(W / 2)},${f1(ay)})" fill="#fff" stroke="#000" stroke-opacity=".45" stroke-width="1.2" stroke-linejoin="round"/>`;
  s += `<g transform="${T(0, 0)}">${r}</g>`;
  return s;
}

// 乗客(コマのような人)
export function person(x, y, ci, sc = 1, shadow = true) {
  const [a, d] = colOf(ci);
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${sc})">${shadow ? '<ellipse cx="0" cy="12.5" rx="7" ry="2.3" fill="rgba(0,0,0,.35)"/>' : ''}<path d="M-6.4,12 Q-7,5 -3.2,1.2 Q0,-.6 3.2,1.2 Q7,5 6.4,12 Q0,14.2 -6.4,12Z" fill="${a}" stroke="${d}" stroke-width=".9"/><circle cx="0" cy="-3.2" r="4.9" fill="${a}" stroke="${d}" stroke-width=".9"/><ellipse cx="-1.8" cy="-4.8" rx="1.8" ry="1.3" fill="#fff" opacity=".45"/><path d="M-4.2,9 Q-4.6,5 -2.2,2.6" stroke="#fff" stroke-opacity=".35" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>`;
}

// 乗り場の、屋根のないバス(上から席が見える)。ななめに止める
export function openBus(X, Y, W, L, ci, cap, n, ext = 11, ang = -20, sy = .8) {
  const [a, d] = colOf(ci); let s = ''; const P = roofPath(W, L);
  const cx = X + W / 2, cy = Y + L * sy / 2;
  const T = (dx, dy) => `translate(${f1(cx + dx)},${f1(cy + dy)}) scale(1,${sy}) rotate(${ang}) translate(${f1(-W / 2)},${f1(-L / 2)})`;
  s += `<path d="${P}" transform="${T(4, ext + 5)}" fill="rgba(0,0,0,.4)"/>`;
  for (let k = ext; k > 0; k -= 1.5) s += `<path d="${P}" transform="${T(0, k)}" fill="${d}"/>`;
  let g = `<path d="${P}" fill="${a}" stroke="${d}"/>`;
  const f = Math.min(W * 0.46, L * 0.32);
  g += `<path d="M${f1(W * 0.14)},11 Q${f1(W * 0.12)},2.2 ${f1(f)},2.2 H${f1(W - f)} Q${f1(W * 0.88)},2.2 ${f1(W * 0.86)},11 Q${f1(W / 2)},8 ${f1(W * 0.14)},11Z" fill="#1d2a3a"/>`;
  g += `<circle cx="${f1(W * 0.16)}" cy="1.6" r="1.7" fill="#fff4b0"/><circle cx="${f1(W * 0.84)}" cy="1.6" r="1.7" fill="#fff4b0"/>`;
  const iy = 13, ih = L - iy - 4; g += `<rect x="4" y="${iy}" width="${f1(W - 8)}" height="${f1(ih)}" rx="5" fill="#4a3a30"/>`;
  const rows = cap / 2, sh = ih / rows;
  for (let k = 0; k < cap; k++) {
    const col = k % 2, row = Math.floor(k / 2); const sx = 4 + col * (W - 8) / 2 + 2, syy = iy + row * sh + 1.5, sw = (W - 8) / 2 - 4, sH = sh - 3;
    g += `<rect x="${f1(sx)}" y="${f1(syy)}" width="${f1(sw)}" height="${f1(sH)}" rx="2.5" fill="#e9d6b0"/><rect x="${f1(sx)}" y="${f1(syy + sH - 3)}" width="${f1(sw)}" height="3" rx="1.5" fill="#c9b08a"/>`;
  }
  s += `<g transform="${T(0, 0)}">${g}</g>`;
  const rad = ang * Math.PI / 180;
  for (let k = 0; k < n; k++) {
    const col = k % 2, row = Math.floor(k / 2); const lx = 4 + col * (W - 8) / 2 + (W - 8) / 4 - W / 2, ly = iy + row * sh + sh / 2 - L / 2;
    const px = cx + lx * Math.cos(rad) - ly * Math.sin(rad), py = cy + (lx * Math.sin(rad) + ly * Math.cos(rad)) * sy;
    s += person(px, py - 4, ci, Math.min(0.62, sh / 22), false);
  }
  return s;
}
export function badge(x, y, n, cap, ci) {
  return `<rect x="${f1(x - 18)}" y="${f1(y)}" width="36" height="16" rx="8" fill="#1f2633" stroke="${colOf(ci)[0]}" stroke-width="1.5"/><text x="${f1(x)}" y="${f1(y + 12)}" font-size="10.5" fill="#fff" text-anchor="middle">${n}/${cap}</text>`;
}

// 小さな盤面の絵(保存した盤面・おすすめ用)。B は makeBoard の結果
export function thumbSvg(B, w = 56, h = 64) {
  const cw = w / B.C, rh = h / B.R;
  let s = `<svg width="${w}" height="${h}" viewBox="-3 -3 ${w + 6} ${h + 6}" aria-hidden="true"><rect x="-3" y="-3" width="${w + 6}" height="${h + 6}" rx="6" fill="#26282e"/>`;
  B.buses.forEach(b => {
    const bw = b.hz ? b.len * cw : cw, bh = b.hz ? rh : b.len * rh; const bx = b.c * cw + .6, by = b.r * rh + .6; const rr = f1(Math.min(bw, bh) * 0.35);
    s += `<rect x="${f1(bx)}" y="${f1(by + 1)}" width="${f1(bw - 1.2)}" height="${f1(bh - 1.2)}" rx="${rr}" fill="${colOf(b.col)[1]}"/><rect x="${f1(bx)}" y="${f1(by)}" width="${f1(bw - 1.2)}" height="${f1(bh - 1.2)}" rx="${rr}" fill="${colOf(b.col)[0]}"/>`;
  });
  return s + '</svg>';
}

// 星マーク(ぶつかったとき)
export function star(x, y) { return `<g transform="translate(${f1(x)},${f1(y)})"><path d="M0,-11 L3,-4 L10,-6 L5,0 L11,5 L3,4 L1,11 L-2,4 L-10,6 L-5,0 L-11,-5 L-3,-4Z" fill="#ffd36b" stroke="#b8432a" stroke-width="1.2"/></g>`; }
// 工事中のコーン
export function cone(x, y, s = 1) {
  return `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})"><ellipse cx="0" cy="20" rx="17" ry="5" fill="rgba(0,0,0,.4)"/><rect x="-15" y="14" width="30" height="7" rx="2" fill="#2b2b2b"/><path d="M-11,15 L-3,-22 Q0,-26 3,-22 L11,15Z" fill="#ff7a1a"/><path d="M-8.2,2 L8.2,2 L9.4,8 L-9.4,8Z" fill="#fff"/><path d="M-5.6,-10 L5.6,-10 L6.6,-5 L-6.6,-5Z" fill="#fff"/></g>`;
}
