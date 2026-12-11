// 배경 테마, 사진 프레임, 기념사진 합성
import { D, IMG, G, byId } from './state.js';
import { OUT, sceneCanvas } from './render.js';
import { shade } from './util.js';

export function theme(id) { return byId(D.themes.themes, id || G.theme) || D.themes.themes[0]; }

function heart(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * 0.8); x.bezierCurveTo(cx - s * 1.3, cy, cx - s * 0.6, cy - s, cx, cy - s * 0.35); x.bezierCurveTo(cx + s * 0.6, cy - s, cx + s * 1.3, cy, cx, cy + s * 0.8); x.fill(); }
function star(x, cx, cy, R) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? R * 0.45 : R; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fill(); }

export function paintTheme(x, w, hh, t, opt = {}) {
  const sc = w / 1024;
  const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, t.wall); g.addColorStop(1, t.wall2);
  x.fillStyle = g; x.fillRect(0, 0, w, hh);
  // 벽 패턴
  const step = 64 * sc;
  for (let j = 0, y = 70 * sc; y < hh; y += step, j++) for (let i = 0, xx = (j % 2) * step / 2; xx < w + step; xx += step, i++) {
    const cx = xx, cy = y;
    if (t.pattern === 'dots') { x.fillStyle = shade(t.wall2, -0.06); x.beginPath(); x.arc(cx, cy, 4 * sc, 0, 7); x.fill(); }
    if (t.pattern === 'hearts') { x.fillStyle = 'rgba(245,163,183,.35)'; heart(x, cx, cy, 8 * sc); }
    if (t.pattern === 'snow') { x.fillStyle = 'rgba(160,200,230,.45)'; x.beginPath(); x.arc(cx, cy, 3.5 * sc, 0, 7); x.fill(); if ((i + j) % 3 === 0) { x.strokeStyle = 'rgba(160,200,230,.5)'; x.lineWidth = 2 * sc; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; x.beginPath(); x.moveTo(cx - Math.cos(a) * 9 * sc, cy - Math.sin(a) * 9 * sc); x.lineTo(cx + Math.cos(a) * 9 * sc, cy + Math.sin(a) * 9 * sc); x.stroke(); } } }
    if (t.pattern === 'stars') { x.fillStyle = (i * 7 + j * 3) % 4 ? 'rgba(255,255,255,.55)' : '#FFE27A'; star(x, cx + ((i * 13) % 20) * sc, cy, ((i + j) % 3 + 2) * 2.2 * sc); }
    if (t.pattern === 'clouds') { if ((i + j) % 2 === 0) { x.fillStyle = 'rgba(232,116,106,.18)'; x.beginPath(); x.arc(cx, cy, 8 * sc, 0, 7); x.arc(cx + 9 * sc, cy - 4 * sc, 8 * sc, 0, 7); x.arc(cx + 18 * sc, cy, 7 * sc, 0, 7); x.fill(); } }
    if (t.pattern === 'birthday') { if ((i + j) % 3 === 0) { x.fillStyle = 'rgba(140,150,220,.3)'; x.font = `${15 * sc}px Jua, sans-serif`; x.textAlign = 'center'; x.fillText('12.12', cx, cy); } else { x.fillStyle = 'rgba(187,221,245,.7)'; heart(x, cx, cy, 6 * sc); } }
  }
  if (opt.shelf) drawShelves(x, w, hh, t, sc);
  // 테이블보 (체크무늬)
  if (opt.cloth !== false) {
    const ty = hh * (opt.clothY || 0.74);
    x.fillStyle = t.cloth2; x.fillRect(0, ty, w, hh - ty);
    const cs = 26 * sc; x.fillStyle = t.cloth1; x.globalAlpha = 0.45;
    for (let xx = 0; xx < w; xx += cs * 2) x.fillRect(xx, ty, cs, hh - ty);
    for (let y = ty; y < hh; y += cs * 2) x.fillRect(0, y, w, cs);
    x.globalAlpha = 1;
    x.fillStyle = shade(t.cloth1, -0.1); x.fillRect(0, ty - 5 * sc, w, 8 * sc);
    x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(0, ty - 5 * sc, w, 2 * sc);
  }
  // 어닝(차양)
  if (opt.awning !== false) {
    const ah = 54 * sc, sw = w / 14;
    for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? t.awning2 : t.awning1; x.fillRect(i * sw, 0, sw, ah); }
    for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? t.awning2 : t.awning1; x.beginPath(); x.arc(i * sw + sw / 2, ah, sw / 2, 0, Math.PI); x.fill(); x.strokeStyle = shade(t.awning1, -0.25); x.lineWidth = 2.5 * sc; x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 0, w, 10 * sc);
  }
}
function drawShelves(x, w, hh, t, sc) {
  for (const [sx, sy] of [[20, 150], [20, 290], [800, 150], [800, 290]]) {
    const X = sx * sc, Y = sy * sc, W = 200 * sc;
    for (let k = 0; k < 3; k++) { // 작은 케이크
      const cx = X + 35 * sc + k * 65 * sc, cy = Y - 4 * sc, r = 24 * sc;
      x.fillStyle = OUT; x.beginPath(); x.ellipse(cx, cy, r + 2.5 * sc, r * 0.45 + 2.5 * sc, 0, 0, 7); x.fill(); x.fillRect(cx - r - 2.5 * sc, cy - 28 * sc, r * 2 + 5 * sc, 28 * sc);
      x.beginPath(); x.ellipse(cx, cy - 28 * sc, r + 2.5 * sc, r * 0.45 + 2.5 * sc, 0, 0, 7); x.fill();
      const side = ['#FFFDF8', '#F5C5D2', '#BBDDF5'][(k + sy) % 3];
      x.fillStyle = shade(side, -0.08); x.beginPath(); x.ellipse(cx, cy, r, r * 0.45, 0, 0, 7); x.fill(); x.fillRect(cx - r, cy - 28 * sc, r * 2, 28 * sc);
      x.fillStyle = side; x.beginPath(); x.ellipse(cx, cy - 28 * sc, r, r * 0.45, 0, 0, 7); x.fill();
      x.fillStyle = '#F2495C'; for (const d of [-12, 0, 12]) { x.beginPath(); x.arc(cx + d * sc, cy - 32 * sc, 5 * sc, 0, 7); x.fill(); }
    }
    x.fillStyle = t.shelf; x.fillRect(X, Y, W, 14 * sc); x.fillStyle = shade(t.shelf, -0.2); x.fillRect(X, Y + 14 * sc, W, 6 * sc);
  }
}

const bgCache = {};
export function themeURL(id, w, h, opt = {}) {
  const key = [id, w, h, JSON.stringify(opt)].join('|');
  if (bgCache[key]) return bgCache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paintTheme(c.getContext('2d'), w, h, theme(id), opt);
  return (bgCache[key] = c.toDataURL('image/jpeg', 0.9));
}

// ---------- 사진 프레임 ----------
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
function drawFrame(x, W, H, id, t) {
  const pad = 46;
  if (id === 'polaroid') { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); return { x: pad, y: pad, w: W - pad * 2, h: H - pad * 2 - 170, bottom: H - 170 }; }
  if (id === 'check') {
    x.fillStyle = '#E5F3FC'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(126,180,228,.45)'; const c = 36;
    for (let i = 0; i < W; i += c * 2) x.fillRect(i, 0, c, H); for (let j = 0; j < H; j += c * 2) x.fillRect(0, j, W, c);
    return { x: 60, y: 60, w: W - 120, h: H - 260, bottom: H - 200 };
  }
  if (id === 'ribbon') { x.fillStyle = '#F5C5D2'; x.fillRect(0, 0, W, H); return { x: 56, y: 110, w: W - 112, h: H - 330, bottom: H - 220, ribbon: true }; }
  if (id === 'party') { x.fillStyle = '#D8D5F3'; x.fillRect(0, 0, W, H); return { x: 56, y: 130, w: W - 112, h: H - 340, bottom: H - 210, party: true }; }
  if (id === 'retro') {
    x.fillStyle = '#C9C6E8'; x.fillRect(0, 0, W, H); roundRect(x, 30, 30, W - 60, H - 60, 50); x.fillStyle = '#E9E6F7'; x.fill(); x.lineWidth = 8; x.strokeStyle = OUT; x.stroke();
    return { x: 80, y: 120, w: W - 160, h: H - 380, bottom: H - 250, retro: true };
  }
  x.fillStyle = '#BBDDF5'; x.fillRect(0, 0, W, H);
  return { x: 50, y: 50, w: W - 100, h: H - 260, bottom: H - 210, sky: true };
}
export function composePhoto(st, opts = {}) {
  const Wd = 1080, Hd = 1350;
  const c = document.createElement('canvas'); c.width = Wd; c.height = Hd; const x = c.getContext('2d');
  const t = theme(opts.theme);
  const f = drawFrame(x, Wd, Hd, opts.frame || 'sky', t);
  // 사진 영역
  x.save(); roundRect(x, f.x, f.y, f.w, f.h, opts.frame === 'polaroid' ? 4 : 30); x.clip();
  x.translate(f.x, f.y); paintTheme(x, f.w, f.h, t, { clothY: 0.6 });
  // 케이크
  const cake = sceneCanvas(st, 1000, 940, { t: 0.4 });
  const cw = f.w * 1.08, chh = cw * 0.94;
  x.drawImage(cake, f.w - cw + f.w * 0.12, f.h - chh + 30, cw, chh);
  // 쮸제비
  const im = IMG[opts.charSrc || D.character.expressions.party.src];
  if (im) { const iw = f.w * 0.44, ih = iw * im.height / im.width; x.drawImage(im, 0, f.h - ih - 6, iw, ih); }
  // 상단 문구
  x.textAlign = 'center'; x.lineJoin = 'round';
  const ty = f.h * 0.17;
  x.font = '78px Jua, sans-serif'; x.lineWidth = 16; x.strokeStyle = '#fff'; x.strokeText('HAPPY JJUZEBI DAY!', f.w / 2, ty);
  x.fillStyle = '#5E8FC4'; x.fillText('HAPPY JJUZEBI DAY!', f.w / 2, ty);
  x.font = '46px Jua, sans-serif'; x.lineWidth = 10; x.strokeText('2026.12.12', f.w / 2, ty + 64); x.fillStyle = '#E8738F'; x.fillText('2026.12.12', f.w / 2, ty + 64);
  x.restore();
  x.lineWidth = f.retro ? 0 : 8; if (!f.retro && opts.frame !== 'polaroid') { roundRect(x, f.x, f.y, f.w, f.h, 30); x.strokeStyle = '#fff'; x.stroke(); }
  if (opts.frame === 'polaroid') { x.strokeStyle = '#eee'; x.lineWidth = 2; x.strokeRect(f.x, f.y, f.w, f.h); }
  // 장식
  if (f.ribbon) { const ri = IMG['assets/decorations/ribbon.svg']; if (ri) { x.drawImage(ri, Wd / 2 - 110, 0, 220, 220); x.drawImage(ri, 0, Hd - 200, 160, 160); x.drawImage(ri, Wd - 160, Hd - 200, 160, 160); } }
  if (f.party) { const cols = ['#F5A3B7', '#BBDDF5', '#FFE58A', '#BDEBDD', '#fff']; for (let i = 0; i < 12; i++) { x.fillStyle = cols[i % 5]; x.beginPath(); const X = 40 + i * (Wd - 80) / 11; x.moveTo(X - 36, 20); x.lineTo(X + 36, 20); x.lineTo(X, 100); x.closePath(); x.fill(); x.strokeStyle = OUT; x.lineWidth = 3; x.stroke(); } x.beginPath(); x.moveTo(0, 20); x.lineTo(Wd, 20); x.stroke(); for (let i = 0; i < 40; i++) { x.fillStyle = cols[i % 5]; x.fillRect((i * 263) % Wd, f.bottom + 30 + (i * 97) % 160, 14, 8); } }
  if (f.retro) { x.fillStyle = OUT; x.font = '34px Jua, sans-serif'; x.textAlign = 'left'; x.fillText('PLAYER 1', 90, 96); x.textAlign = 'right'; x.fillText('HI-SCORE 1212', Wd - 90, 96); for (const [cx, cy, col] of [[Wd - 150, Hd - 140, '#F5A3B7'], [Wd - 230, Hd - 100, '#BBDDF5']]) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, 30, 0, 7); x.fill(); x.stroke(); } x.fillStyle = OUT; x.fillRect(110, Hd - 150, 90, 28); x.fillRect(141, Hd - 181, 28, 90); }
  // 하단 텍스트
  const ink = opts.frame === 'retro' || opts.frame === 'polaroid' || opts.frame === 'check' ? OUT : '#fff';
  const sub = opts.frame === 'retro' || opts.frame === 'polaroid' || opts.frame === 'check' ? '#7AA7CF' : OUT;
  x.textAlign = 'center';
  const by = f.bottom + (opts.frame === 'polaroid' ? 58 : 66);
  x.font = '52px Jua, sans-serif'; x.lineWidth = 10; x.strokeStyle = ink === '#fff' ? OUT : '#fff'; x.strokeText('쮸제비의 케이크 하우스', Wd / 2, by); x.fillStyle = ink; x.fillText('쮸제비의 케이크 하우스', Wd / 2, by);
  x.font = '34px Jua, sans-serif'; x.fillStyle = sub;
  const nick = (opts.nickname || '').trim();
  x.fillText(nick ? `만든 사람  ${nick}` : 'JJUZEBI\'S CAKE HOUSE', Wd / 2, by + 52);
  x.font = '28px Jua, sans-serif'; x.fillText('쮸제비의 생일을 함께 축하해 줘서 고마워!', Wd / 2, by + 96);
  return c;
}
export const FRAMES = () => D.frames.frames;
