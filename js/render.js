// 케이크 렌더러: 작업대, 평가, 파티, 저장 이미지가 모두 이 함수를 사용합니다.
import { D, IMG, byId, itemById } from './state.js';
import { shade, seeded, lum } from './util.js';

export const OUT = '#6b4f3f';
export const CW = 600, CH = 560;
const K = 0.42; // 위에서 내려다보는 각도(세로 압축)
const RAINBOW = ['#F9B4C4', '#FFD1A6', '#FFF0A6', '#C8EFB8', '#B8DDF7', '#D5C6F5'];

// ---------- 케이크 모양 (위에서 본 다각형, -1..1) ----------
const polyCache = {};
function circle(cx, cz, r, n = 90) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } return p; }
export function shapePolys(shape) {
  if (polyCache[shape]) return polyCache[shape];
  let polys;
  if (shape === 'heart') {
    const p = []; for (let i = 0; i < 120; i++) { const t = i / 120 * Math.PI * 2; const x = 16 * Math.sin(t) ** 3; const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); p.push([x / 16.5, -(y + 2.5) / 15]); }
    polys = [p];
  } else if (shape === 'square') {
    const p = [], n = 6; for (let i = 0; i < 120; i++) { const t = i / 120 * Math.PI * 2; const c = Math.cos(t), s = Math.sin(t); p.push([Math.sign(c) * Math.abs(c) ** (2 / n) * 0.88, Math.sign(s) * Math.abs(s) ** (2 / n) * 0.88]); }
    polys = [p];
  } else if (shape === 'star') {
    const p = []; for (let i = 0; i < 150; i++) { const t = i / 150 * Math.PI * 2; const f = Math.cos(5 * (t + Math.PI / 2)); const r = 0.52 + 0.48 * Math.pow((f + 1) / 2, 1.5); p.push([Math.cos(t) * r, Math.sin(t) * r]); }
    polys = [p];
  } else if (shape === 'face') {
    polys = [circle(0, 0.12, 0.8), circle(-0.6, -0.56, 0.3, 50), circle(0.6, -0.56, 0.3, 50)];
  } else polys = [circle(0, 0, 1)];
  return (polyCache[shape] = polys);
}

export function geom(cake) {
  const sz = (byId(D.cake.sizes, cake.size) || { scale: 1 }).scale;
  const n = cake.tiers || 1;
  const R0 = [165, 172, 176][n - 1] * sz;
  const hh = [108, 86, 72][n - 1] * Math.min(1.08, sz);
  const ratios = [1, 0.7, 0.48];
  const tiers = []; let bottom = 452;
  for (let i = 0; i < n; i++) {
    const R = R0 * ratios[i], h = hh * (i ? 0.92 : 1);
    const t = { cx: 300, botY: bottom, topY: bottom - h, R, h, i };
    tiers.push(t); bottom = t.topY + (i < n - 1 ? 0 : 0);
  }
  return { tiers, top: tiers[n - 1], R0, k: K };
}

function trace(ctx, poly, cx, cy, R) { poly.forEach(([x, z], i) => { const X = cx + x * R, Y = cy + z * R * K; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); }
function path(ctx, polys, cx, cy, R) { ctx.beginPath(); for (const p of polys) trace(ctx, p, cx, cy, R); }

export function creamInfo(v) {
  if (!v) return null;
  if (v[0] === '#') return { color: v, custom: true };
  const c = byId(D.cake.creams, v); if (!c || c.id === 'none') return null; return c;
}
function flavorInfo(id) { return byId(D.cake.flavors, id) || D.cake.flavors[0]; }

const gradCache = new Map();
function sideGrad(ctx, color, t) {
  const key = color + '|' + t.cx + '|' + t.R;
  let g = gradCache.get(key); if (g && g.ctx === ctx) return g.g;
  const gr = ctx.createLinearGradient(t.cx - t.R, 0, t.cx + t.R, 0);
  gr.addColorStop(0, shade(color, -0.16)); gr.addColorStop(0.3, color); gr.addColorStop(0.55, shade(color, 0.12)); gr.addColorStop(1, shade(color, -0.22));
  if (gradCache.size > 200) gradCache.clear();
  gradCache.set(key, { g: gr, ctx }); return gr;
}

// ---------- 케이크 본체 ----------
export function drawCake(ctx, cake, opts = {}) {
  const g = geom(cake); const polys = shapePolys(cake.shape);
  const fl = flavorInfo(cake.flavor);
  const top = creamInfo(cake.creamTop), side = creamInfo(cake.creamSide);
  drawDoily(ctx, g);
  for (const t of g.tiers) {
    const sideColor = f => {
      if (!side) { // 크림 없음: 시트 단면
        if ((f > 0.3 && f < 0.37) || (f > 0.64 && f < 0.71)) return '#FFF8EC';
        if (fl.rainbow) return RAINBOW[Math.min(5, Math.floor(f * 6))];
        return fl.color;
      }
      if (cake.twoTone && f < 0.5) return top && !top.rainbow ? top.color : '#FFFDF8';
      if (side.rainbow) return RAINBOW[Math.min(5, Math.floor(f * 6))];
      return side.color;
    };
    // 1) 외곽선
    ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 7;
    for (let d = t.h; d >= 0; d -= 3) { path(ctx, polys, t.cx, t.topY + d, t.R); ctx.stroke(); }
    path(ctx, polys, t.cx, t.topY, t.R); ctx.stroke();
    // 2) 옆면
    for (let d = t.h; d >= 0; d -= 1.5) { path(ctx, polys, t.cx, t.topY + d, t.R); ctx.fillStyle = sideGrad(ctx, sideColor(d / t.h), t); ctx.fill(); }
    // 3) 윗면
    path(ctx, polys, t.cx, t.topY, t.R);
    if (!top) {
      ctx.fillStyle = fl.rainbow ? '#F7D6E6' : shade(fl.color, 0.08); ctx.fill();
      const r = seeded(7 + t.i); ctx.save(); ctx.clip();
      ctx.fillStyle = fl.speck || shade(fl.color, -0.18);
      for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.arc(t.cx + (r() * 2 - 1) * t.R, t.topY + (r() * 2 - 1) * t.R * K, 1.6 + r() * 1.6, 0, 7); ctx.fill(); }
      ctx.restore();
    } else if (top.rainbow) {
      ctx.save(); ctx.clip(); ctx.translate(t.cx, t.topY); ctx.scale(1, K);
      for (let i = 5; i >= 0; i--) { ctx.beginPath(); ctx.arc(0, 0, t.R * (i + 1) / 6 * 1.1, 0, 7); ctx.fillStyle = RAINBOW[i]; ctx.fill(); }
      ctx.restore();
    } else {
      const gr = ctx.createLinearGradient(0, t.topY - t.R * K, 0, t.topY + t.R * K);
      gr.addColorStop(0, shade(top.color, 0.18)); gr.addColorStop(1, top.color);
      ctx.fillStyle = gr; ctx.fill();
    }
    // 윗면 테두리 선 + 하이라이트
    if (polys.length === 1) { path(ctx, polys, t.cx, t.topY, t.R); ctx.strokeStyle = 'rgba(107,79,63,.35)'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(t.cx - t.R * 0.35, t.topY - t.R * K * 0.35, t.R * 0.28, t.R * K * 0.16, -0.15, 0, 7); ctx.fill(); ctx.restore();
    if (cake.drip && cake.drip !== 'none') drawDrip(ctx, t, polys, cake.drip);
    if (cake.border) drawBorder(ctx, t, polys, top ? (top.rainbow ? '#FFFDF8' : top.color) : '#FFFDF8', false);
    if (cake.bottomBorder || (cake.border && g.tiers.length > 1)) drawBorder(ctx, t, polys, side ? (side.rainbow ? '#FFFDF8' : side.color) : '#FFFDF8', true);
  }
  return g;
}

function frontRanges(poly) { // 앞쪽(아래 방향) 가장자리 점 인덱스 묶음
  const n = poly.length, front = poly.map((p, i) => { const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n]; const nx = (b[1] - a[1]), nz = -(b[0] - a[0]); return nz > 0.02; });
  // 다각형 방향 보정(시계/반시계)
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const f = area > 0 ? front : front.map((v, i) => { const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n]; return -(b[0] - a[0]) < -0.02; });
  const i0 = f.indexOf(false); if (i0 < 0) return [poly.map((_, i) => i)];
  const ranges = []; let cur = null;
  for (let k = 1; k <= n; k++) { const i = (i0 + k) % n; if (f[i]) (cur = cur || []).push(i); else if (cur) { ranges.push(cur); cur = null; } }
  if (cur) ranges.push(cur);
  return ranges;
}

function drawDrip(ctx, t, polys, id) {
  const info = byId(D.cake.drips, id); if (!info) return;
  const r = seeded(31 + t.i * 7);
  const segs = [];
  for (const rg of frontRanges(polys[0])) segs.push(rg.map(i => [t.cx + polys[0][i][0] * t.R, t.topY + polys[0][i][1] * t.R * K + 2]));
  const drops = [];
  for (const s of segs) for (let i = 2; i < s.length - 2; i += 3) if (r() > 0.35) drops.push([s[i][0], s[i][1], 10 + r() * Math.min(34, t.h * 0.45)]);
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? info.color : OUT; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of segs) { ctx.lineWidth = pass ? 10 : 14; ctx.beginPath(); s.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
    for (const [x, y, L] of drops) { ctx.lineWidth = pass ? 8 : 12; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + L); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y + L, pass ? 5.5 : 7.5, 0, 7); ctx.fillStyle = pass ? info.color : OUT; ctx.fill(); }
  }
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (const [x, y, L] of drops) { ctx.beginPath(); ctx.ellipse(x - 1.5, y + L - 1.5, 1.6, 2.2, 0, 0, 7); ctx.fill(); }
}

function perimeterPoints(poly, cx, cy, R, spacing) {
  const pts = []; let acc = 0; const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const ax = cx + a[0] * R, ay = cy + a[1] * R * K, bx = cx + b[0] * R, by = cy + b[1] * R * K;
    const L = Math.hypot(bx - ax, (by - ay) / K * 0.75 + 0); // 원근 보정
    let s = spacing - acc;
    while (s <= L) { const f = s / L; pts.push([ax + (bx - ax) * f, ay + (by - ay) * f, a[1] + (b[1] - a[1]) * f]); s += spacing; }
    acc = (acc + L) % spacing;
  }
  return pts;
}
function drawBorder(ctx, t, polys, color, bottom) {
  const sp = Math.max(18, t.R * 0.16);
  let pts = [];
  for (const p of (polys.length > 1 ? [polys[0]] : polys)) pts.push(...perimeterPoints(p, t.cx, bottom ? t.botY : t.topY, t.R, sp));
  if (bottom) pts = pts.filter(p => p[2] > -0.1);
  pts.sort((a, b) => a[1] - b[1]);
  const r = Math.max(8, t.R * 0.075);
  for (const [x, y] of pts) drawPipe(ctx, 'round', color, r * 2.2, x, y - r * 0.35);
}

function drawDoily(ctx, g) {
  const t = g.tiers[0]; const rx = g.R0 * 1.3, ry = rx * K, cx = t.cx, cy = t.botY + 4;
  ctx.save();
  // 그림자
  ctx.fillStyle = 'rgba(114,92,77,.15)'; ctx.beginPath(); ctx.ellipse(cx, cy + 8, rx * 1.02, ry * 1.05, 0, 0, 7); ctx.fill();
  const n = 34, sc = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; sc.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  ctx.fillStyle = OUT; for (const [x, y] of sc) { ctx.beginPath(); ctx.ellipse(x, y, rx * 0.105, ry * 0.2, 0, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(cx, cy, rx + 1, ry + 1, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; for (const [x, y] of sc) { ctx.beginPath(); ctx.ellipse(x, y, rx * 0.105 - 2.5, ry * 0.2 - 2, 0, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(cx, cy, rx - 1.5, ry - 1.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#DCEBF7';
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) { const a = (i + ring * 0.5) / n * Math.PI * 2; const f = ring ? 0.82 : 0.95; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f, 3, 1.8, 0, 0, 7); ctx.fill(); }
  ctx.restore();
}

// ---------- 짤주머니 크림 ----------
export function drawPipe(ctx, shape, color, size, x = 0, y = 0) {
  const s = size / 2, dk = shade(color, lum(color) > 0.5 ? -0.22 : 0.25), lw = Math.max(1.6, size * 0.07);
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const fillOut = () => { ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke(); };
  if (shape === 'round') {
    ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.82, 0, 0, 7); fillOut();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.3, s * 0.28, s * 0.16, -0.5, 0, 7); ctx.fill();
  } else if (shape === 'basic') {
    for (const [yy, rr] of [[s * 0.35, 1], [-s * 0.1, 0.74], [-s * 0.5, 0.46]]) { ctx.beginPath(); ctx.ellipse(0, yy, s * rr, s * rr * 0.5, 0, 0, 7); fillOut(); }
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.6); ctx.quadraticCurveTo(0, -s * 1.15, s * 0.12, -s * 0.95); ctx.quadraticCurveTo(s * 0.2, -s * 0.7, s * 0.2, -s * 0.6); fillOut();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(-s * 0.2, s * 0.25, s * 0.4, s * 0.18, 0, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
  } else if (shape === 'star') {
    ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? s * 0.6 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85); } ctx.closePath(); fillOut();
    ctx.strokeStyle = dk; ctx.lineWidth = lw * 0.8; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 - Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.2, Math.sin(a) * s * 0.17); ctx.lineTo(Math.cos(a) * s * 0.85, Math.sin(a) * s * 0.72); ctx.stroke(); }
  } else if (shape === 'wave') {
    ctx.beginPath(); ctx.moveTo(-s, s * 0.3); ctx.quadraticCurveTo(-s * 0.9, -s * 0.9, 0, -s * 0.8); ctx.quadraticCurveTo(s * 1.1, -s * 0.6, s, s * 0.1); ctx.quadraticCurveTo(s * 0.4, s * 0.9, -s, s * 0.3); fillOut();
    ctx.strokeStyle = dk; ctx.lineWidth = lw * 0.8; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.7 + i * s * 0.1, s * 0.25); ctx.quadraticCurveTo(-s * 0.5 + i * s * 0.35, -s * 0.2, -s * 0.3 + i * s * 0.32, -s * 0.6); ctx.stroke(); }
  } else if (shape === 'rose') {
    ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.85, 0, 0, 7); fillOut();
    ctx.strokeStyle = dk; ctx.lineWidth = lw; ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.15) { const r = s * 0.85 * (1 - a / (Math.PI * 5.4)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85); }
    ctx.stroke();
  } else if (shape === 'heart') {
    ctx.beginPath(); ctx.moveTo(0, s * 0.85); ctx.bezierCurveTo(-s * 1.3, 0, -s * 0.7, -s * 1.1, 0, -s * 0.4); ctx.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.3, 0, 0, s * 0.85); fillOut();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-s * 0.45, -s * 0.35, s * 0.2, s * 0.12, -0.6, 0, 7); ctx.fill();
  } else if (shape === 'ribbon') {
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(sg * s * 0.6, -s * 0.9, sg * s * 1.2, -s * 0.4, sg * s * 0.9, s * 0.1); ctx.bezierCurveTo(sg * s * 0.7, s * 0.4, sg * s * 0.3, s * 0.2, 0, 0); fillOut(); }
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sg * s * 0.5, s * 0.9); ctx.lineTo(sg * s * 0.2, s * 0.8); ctx.closePath(); fillOut(); }
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.2, 0, 0, 7); fillOut();
  } else if (shape === 'lace') {
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ctx.beginPath(); ctx.ellipse(Math.cos(a) * s * 0.75, Math.sin(a) * s * 0.62, s * 0.24, s * 0.2, 0, 0, 7); fillOut(); }
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3, s * 0.25, 0, 0, 7); fillOut();
  }
  ctx.restore();
}

// ---------- 생일 초 ----------
const CANDLE_COLORS = ['#BBDDF5', '#F5C5D2', '#D8C5F3', '#FFE58A', '#BDEBDD'];
export function candleBox(o) {
  const k = o.kind;
  if (k === '1212') return { w: 120, h: 120, oy: -10 };
  if (k && k[0] === 'n') return { w: 56, h: 120, oy: -10 };
  if (k === 'heart' || k === 'star' || k === 'jjuzebi') return { w: 62, h: 116, oy: -14 };
  return { w: 30, h: 116, oy: -14 };
}
function flame(ctx, x, y, t, seed, sc = 1) {
  const f = 1 + Math.sin(t * 11 + seed) * 0.08 + Math.sin(t * 23 + seed * 2) * 0.05, sway = Math.sin(t * 7 + seed) * 2;
  ctx.save(); ctx.translate(x, y);
  const gl = ctx.createRadialGradient(0, -12 * sc, 2, 0, -12 * sc, 34 * sc); gl.addColorStop(0, 'rgba(255,220,120,.55)'); gl.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -12 * sc, 34 * sc, 0, 7); ctx.fill();
  ctx.scale(sc * (2 - f), sc * f);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-9, -4, -8, -16, sway, -28); ctx.bezierCurveTo(8, -16, 9, -4, 0, 0);
  const g = ctx.createLinearGradient(0, -28, 0, 0); g.addColorStop(0, '#FFE680'); g.addColorStop(0.6, '#FFB347'); g.addColorStop(1, '#FF8A3D');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(200,100,40,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#FFF8D8'; ctx.beginPath(); ctx.ellipse(0, -7, 3, 5, 0, 0, 7); ctx.fill();
  ctx.restore();
}
function wick(ctx, x, y) { ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 9); ctx.stroke(); }
export function drawCandle(ctx, o, t) {
  const k = o.kind; ctx.lineJoin = 'round';
  const stroke = (lw = 3.2) => { ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke(); };
  let tips = [[0, -40]];
  if (k && (k[0] === 'n' || k === '1212')) {
    const txt = k === '1212' ? '1212' : o.digit || k.slice(1);
    const fs = k === '1212' ? 56 : 84;
    ctx.font = `${fs}px Jua, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const col = k === '1212' ? '#BBDDF5' : CANDLE_COLORS[(+txt) % CANDLE_COLORS.length];
    ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.strokeText(txt, 0, 8);
    ctx.fillStyle = col; ctx.fillText(txt, 0, 8);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.strokeText(txt, -2, 5);
    const tw = ctx.measureText(txt).width;
    tips = k === '1212' ? [[-tw * 0.3, -18], [tw * 0.3, -18]] : [[0, -26]];
    if (k === '1212') { ctx.font = '15px Jua, sans-serif'; ctx.fillStyle = OUT; ctx.fillText('HAPPY', 0, 46); }
  } else if (k === 'heart') {
    ctx.beginPath(); ctx.moveTo(0, 38); ctx.bezierCurveTo(-46, 6, -26, -34, 0, -14); ctx.bezierCurveTo(26, -34, 46, 6, 0, 38); ctx.fillStyle = '#F5A3B7'; ctx.fill(); stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-14, -8, 6, 3.5, -0.6, 0, 7); ctx.fill(); tips = [[0, -20]];
  } else if (k === 'star') {
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 15 : 34; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 8); } ctx.closePath(); ctx.fillStyle = '#FFE074'; ctx.fill(); stroke(); tips = [[0, -26]];
  } else if (k === 'jjuzebi') {
    ctx.beginPath(); ctx.roundRect(-11, -2, 22, 42, 5); ctx.fillStyle = '#fff'; ctx.fill(); stroke();
    const im = IMG['assets/characters/head.png'];
    if (im) ctx.drawImage(im, -32, -40, 64, 64 * im.height / im.width);
    tips = [[0, -38]];
  } else {
    const colors = { basic: ['#FFFFFF', '#F5A3B7'], ribbon: ['#BBDDF5', '#FFFFFF'], sky: ['#BBDDF5', '#FFFFFF'], rainbow: null }[k] || ['#fff', '#F5A3B7'];
    ctx.beginPath(); ctx.roundRect(-9, -40, 18, 80, 5);
    if (k === 'rainbow') { const g = ctx.createLinearGradient(0, -40, 0, 40); RAINBOW.forEach((c, i) => { g.addColorStop(i / 6, c); g.addColorStop((i + 1) / 6 - 0.001, c); }); ctx.fillStyle = g; } else ctx.fillStyle = colors[0];
    ctx.fill();
    if (colors) { ctx.save(); ctx.clip(); ctx.strokeStyle = colors[1]; ctx.lineWidth = 6; for (let y = -50; y < 50; y += 16) { ctx.beginPath(); ctx.moveTo(-12, y + 8); ctx.lineTo(12, y - 4); ctx.stroke(); } ctx.restore(); }
    ctx.beginPath(); ctx.roundRect(-9, -40, 18, 80, 5); stroke();
    if (k === 'ribbon') drawPipe(ctx, 'ribbon', '#8FC3EE', 30, 0, 4);
  }
  for (const [x, y] of tips) { wick(ctx, x, y); if (o.lit) flame(ctx, x, y - 8, t, (o.id || 1) + x); }
  if (k === '1212' || (k && k[0] === 'n')) return;
}
export function candleTips(o) { // 파티 화면에서 촛불 위치 판정용 (로컬 좌표)
  const k = o.kind;
  if (k === '1212') return [[-36, -34], [36, -34]];
  if (k && k[0] === 'n') return [[0, -42]];
  if (k === 'heart') return [[0, -36]]; if (k === 'star') return [[0, -42]]; if (k === 'jjuzebi') return [[0, -54]];
  return [[0, -56]];
}

// ---------- 오브젝트 ----------
export function objBox(o, ctx) {
  if (o.type === 'img') { const it = itemById(o.key); const im = it && IMG[it.src]; const base = it ? it.size : 50; const asp = im ? im.height / im.width : 1; return { w: base, h: base * asp, oy: 0 }; }
  if (o.type === 'pipe') return { w: o.size, h: o.size * 0.9, oy: 0 };
  if (o.type === 'candle') return candleBox(o);
  if (o.type === 'text') { const m = measureText(o, ctx); return { w: m.w + 16, h: m.h + 10, oy: 0 }; }
  return { w: 40, h: 40, oy: 0 };
}
let mctx;
function measureText(o, ctx) {
  ctx = ctx || mctx || (mctx = document.createElement('canvas').getContext('2d'));
  ctx.save(); ctx.font = `${o.size}px "${o.font}", Jua, sans-serif`;
  const lines = String(o.text).split('\n'); const w = Math.max(...lines.map(l => ctx.measureText(l).width), 10); ctx.restore();
  return { w, h: lines.length * o.size * 1.1, lines };
}
export function drawObj(ctx, o, t = 0) {
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.r || 0); ctx.scale((o.flip ? -1 : 1) * (o.s || 1), o.s || 1);
  if (o.type === 'img') {
    const it = itemById(o.key); const im = it && IMG[it.src];
    if (im) { const b = objBox(o); ctx.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h); }
    else { ctx.fillStyle = '#ddd'; ctx.fillRect(-20, -20, 40, 40); }
  } else if (o.type === 'pipe') drawPipe(ctx, o.shape, o.color, o.size);
  else if (o.type === 'candle') drawCandle(ctx, o, t);
  else if (o.type === 'text') {
    if (o.flip) ctx.scale(-1, 1);
    const m = measureText(o, ctx);
    ctx.font = `${o.size}px "${o.font}", Jua, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    m.lines.forEach((l, i) => {
      const y = (i - (m.lines.length - 1) / 2) * o.size * 1.1;
      ctx.lineWidth = Math.max(3, o.size * 0.24); ctx.strokeStyle = lum(o.color) > 0.8 ? OUT : '#FFFFFF'; ctx.strokeText(l, 0, y);
      ctx.fillStyle = o.color; ctx.fillText(l, 0, y);
    });
  }
  ctx.restore();
}

// ---------- 손글씨 레이어 ----------
export function drawStrokes(ctx, strokes) {
  if (!strokes || !strokes.length) return;
  const c = document.createElement('canvas'); c.width = ctx.canvas.width; c.height = ctx.canvas.height;
  const x = c.getContext('2d'); x.setTransform(ctx.getTransform()); x.lineCap = 'round'; x.lineJoin = 'round';
  for (const s of strokes) {
    x.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    x.strokeStyle = s.c; x.lineWidth = s.w; x.beginPath();
    s.p.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py));
    if (s.p.length === 1) x.lineTo(s.p[0][0] + 0.1, s.p[0][1]);
    x.stroke();
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, 0, 0); ctx.restore();
}

// 전체 장면(케이크 + 손글씨 + 오브젝트)
export function drawScene(ctx, st, t = 0, opts = {}) {
  const g = drawCake(ctx, st.cake);
  drawStrokes(ctx, st.strokes);
  for (const o of st.objects) if (!opts.skip || !opts.skip(o)) drawObj(ctx, o, t);
  return g;
}

// 케이크를 지정 크기의 캔버스로 (썸네일/사진용)
export function sceneCanvas(st, w, h, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const s = Math.min(w / CW, h / CH) * (opts.zoom || 1);
  ctx.setTransform(s, 0, 0, s, (w - CW * s) / 2, (h - CH * s) / 2 + (opts.dy || 0) * s);
  drawScene(ctx, st, opts.t || 0);
  return c;
}
