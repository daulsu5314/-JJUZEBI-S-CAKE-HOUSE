// 케이크 꾸미기 작업대: 캔버스 조작(선택·이동·크기·회전·반전·복제·레이어), 짤주머니, 손글씨, 실행 취소
import { D, IMG, G, W, byId, itemById, newCake } from './state.js';
import { $, $$, h, clamp, rand, pick, toast, esc } from './util.js';
import { CW, CH, OUT, drawCake, drawStrokes, drawObj, objBox, geom, drawPipe, drawCandle, sceneCanvas } from './render.js';
import { sfx } from './audio.js';
import { session } from './store.js';

const E = {
  cat: 'sheet', sel: null, hist: [], redo: [], creamTarget: 'all',
  pipe: { shape: 'basic', color: '#FFFDF8', size: 30 },
  text: { font: 'Jua', color: '#7AB4E4', size: 40 },
  draw: { on: false, w: 6, erase: false, c: '#7AB4E4' },
  sub: {}, page: {}, running: false, hooks: {}
};
let cv, ctx, dpr = 1, scale = 1, cakeLayer, cakeKey = '', strokeLayer, strokeKey = '', wipe = null, prevLayer = null;
const st = () => W.st;
const uid = () => Math.floor(Date.now() % 1e9 + Math.random() * 1e6);

export function initEditor(hooks) {
  E.hooks = hooks;
  cv = $('#cv'); ctx = cv.getContext('2d');
  cakeLayer = document.createElement('canvas'); strokeLayer = document.createElement('canvas'); prevLayer = document.createElement('canvas');
  new ResizeObserver(resize).observe(cv);
  bindCanvas(); bindUI();
}
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(2.5, (window.devicePixelRatio || 1));
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * CH / CW * dpr);
  scale = cv.width / CW; cakeKey = ''; strokeKey = '';
}
function layerCtx(c) { c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0); return x; }

// ---------- 히스토리 ----------
const snap = () => JSON.stringify(st());
export function resetHistory() { E.hist = [snap()]; E.redo = []; updateButtons(); }
export function commit(silent) {
  const s = snap(); if (E.hist[E.hist.length - 1] === s) return;
  E.hist.push(s); if (E.hist.length > 60) E.hist.shift(); E.redo = [];
  G.actions++; autosave(); updateButtons(); checkEvents(); updateOrder();
  if (!silent) refreshPanelState();
}
function restore(s) { W.st = JSON.parse(s); if (E.sel && !st().objects.find(o => o.id === E.sel)) E.sel = null; autosave(); updateButtons(); renderPanel(); updateOrder(); }
function undo() { if (E.hist.length < 2) return; E.redo.push(E.hist.pop()); restore(E.hist[E.hist.length - 1]); sfx('click'); }
function redo() { if (!E.redo.length) return; const s = E.redo.pop(); E.hist.push(s); restore(s); sfx('click'); }
export function autosave() { session.save({ screen: 'work', st: st(), G: { mode: G.mode, order: G.order, baked: G.baked, theme: G.theme, actions: G.actions, editingId: G.editingId, flags: G.flags } }); }
function updateButtons() {
  $('#bUndo').disabled = E.hist.length < 2; $('#bRedo').disabled = !E.redo.length;
  $('#bDel').disabled = !E.sel;
  const tools = $('#seltools'); const o = selObj();
  tools.classList.toggle('on', !!o);
  if (o) { $('#stLit').style.display = o.type === 'candle' ? '' : 'none'; $('#stLit').textContent = o.lit ? '불 끄기' : '불 켜기'; $('#stEdit').style.display = o.type === 'text' ? '' : 'none'; }
}
const selObj = () => st().objects.find(o => o.id === E.sel);

// ---------- 열기 ----------
export function openEditor() {
  E.sel = null; E.draw.on = false;
  if (!E.running) { E.running = true; requestAnimationFrame(loop); }
  setCat(G.mode === 'order' && !G.editingId ? 'sheet' : E.cat || 'sheet');
  resetHistory(); updateOrder(); resize();
  $('#orderNote').style.display = G.mode === 'order' && G.order ? '' : 'none';
}
export function stopEditor() { E.running = false; }

// ---------- 그리기 ----------
function loop(t) {
  if (!E.running) return;
  requestAnimationFrame(loop);
  if (!cv.width) { resize(); if (!cv.width) return; }
  const s = st(), key = JSON.stringify(s.cake) + cv.width;
  if (key !== cakeKey) {
    if (cakeKey && E.cat === 'cream' && !wipe) { const p = layerCtx(prevLayer); p.setTransform(1, 0, 0, 1, 0, 0); p.drawImage(cakeLayer, 0, 0); wipe = { t0: t }; }
    const c = layerCtx(cakeLayer); drawCake(c, s.cake); cakeKey = key;
  }
  const sk = s.strokes.length + ':' + (s.strokes.length ? s.strokes[s.strokes.length - 1].p.length : 0) + ':' + cv.width;
  if (sk !== strokeKey) { const c = layerCtx(strokeLayer); drawStrokes(c, s.strokes); strokeKey = sk; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(cakeLayer, 0, 0);
  if (wipe) { // 크림 바르기 애니메이션
    const f = clamp((t - wipe.t0) / 520, 0, 1), x = f * cv.width;
    ctx.save(); ctx.beginPath(); ctx.rect(x, 0, cv.width - x, cv.height); ctx.clip(); ctx.drawImage(prevLayer, 0, 0); ctx.restore();
    ctx.setTransform(scale, 0, 0, scale, 0, 0); drawSpatula(x / scale, 300 + Math.sin(f * 12) * 40);
    if (f >= 1) wipe = null;
  }
  ctx.drawImage(strokeLayer, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const ts = t / 1000;
  for (const o of s.objects) drawObj(ctx, o, ts);
  const o = selObj(); if (o) drawSelection(o);
  if (E.ghost) { ctx.globalAlpha = 0.5; drawObj(ctx, E.ghost, ts); ctx.globalAlpha = 1; }
}
function drawSpatula(x, y) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.5);
  ctx.fillStyle = '#E8EEF4'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-10, -90, 20, 110, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F5C5D2'; ctx.beginPath(); ctx.roundRect(-8, 20, 16, 60, 6); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function corners(o) {
  const b = objBox(o, ctx), s = o.s || 1, c = Math.cos(o.r || 0), sn = Math.sin(o.r || 0);
  const pts = [[-b.w / 2, -b.h / 2 + b.oy], [b.w / 2, -b.h / 2 + b.oy], [b.w / 2, b.h / 2 + b.oy], [-b.w / 2, b.h / 2 + b.oy]];
  return pts.map(([x, y]) => [o.x + (x * s * c - y * s * sn), o.y + (x * s * sn + y * s * c)]);
}
const HR = () => (document.body.classList.contains('portrait') ? 20 : 15);
function drawSelection(o) {
  const p = corners(o);
  ctx.save(); ctx.setLineDash([7, 5]); ctx.strokeStyle = '#5FA3DB'; ctx.lineWidth = 2.5;
  ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  const r = HR() * 0.8;
  // 오른쪽 아래: 크기/회전 핸들
  const [rx, ry] = p[2]; ctx.fillStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeStyle = '#5FA3DB';
  ctx.beginPath(); ctx.arc(rx, ry, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(rx, ry, r * 0.5, -2.6, 1.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(rx + r * 0.2, ry + r * 0.6); ctx.lineTo(rx + r * 0.05, ry + r * 0.25); ctx.stroke();
  // 오른쪽 위: 삭제 핸들
  const [dx, dy] = p[1]; ctx.fillStyle = '#F28DAA'; ctx.strokeStyle = '#fff';
  ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(dx - r * 0.38, dy - r * 0.38); ctx.lineTo(dx + r * 0.38, dy + r * 0.38); ctx.moveTo(dx + r * 0.38, dy - r * 0.38); ctx.lineTo(dx - r * 0.38, dy + r * 0.38); ctx.stroke();
  ctx.restore();
}

// ---------- 포인터 ----------
function toLocal(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * CW, (e.clientY - r.top) / r.height * CH]; }
function hit(o, x, y) {
  const b = objBox(o, ctx), s = o.s || 1, c = Math.cos(-(o.r || 0)), sn = Math.sin(-(o.r || 0));
  const dx = x - o.x, dy = y - o.y; const lx = (dx * c - dy * sn) / s, ly = (dx * sn + dy * c) / s - b.oy;
  const pad = 6 / s; return Math.abs(lx) <= b.w / 2 + pad && Math.abs(ly) <= b.h / 2 + pad;
}
const ptrs = new Map(); let drag = null;
function bindCanvas() {
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const [x, y] = toLocal(e); ptrs.set(e.pointerId, [x, y]);
    if (ptrs.size === 2) { startPinch(); return; }
    const mode = canvasMode();
    if (mode === 'pipe') { addPipe(x, y); drag = { kind: 'pipe', last: [x, y] }; return; }
    if (mode === 'draw') { st().strokes.push({ c: E.draw.c, w: E.draw.w, erase: E.draw.erase, p: [[x, y]] }); drag = { kind: 'draw' }; return; }
    const o = selObj();
    if (o) {
      const p = corners(o), R = HR() + 4;
      if (Math.hypot(x - p[1][0], y - p[1][1]) < R) { deleteSel(); return; }
      if (Math.hypot(x - p[2][0], y - p[2][1]) < R) { drag = { kind: 'xform', o, a0: Math.atan2(y - o.y, x - o.x), d0: Math.hypot(x - o.x, y - o.y), r0: o.r || 0, s0: o.s || 1 }; return; }
    }
    const objs = st().objects;
    for (let i = objs.length - 1; i >= 0; i--) if (hit(objs[i], x, y)) { select(objs[i].id); drag = { kind: 'move', o: objs[i], dx: x - objs[i].x, dy: y - objs[i].y, moved: false }; sfx('click'); return; }
    select(null);
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const [x, y] = toLocal(e); ptrs.set(e.pointerId, [x, y]);
    if (drag && drag.kind === 'pinch') { doPinch(); return; }
    if (!drag) return;
    if (drag.kind === 'move') { drag.o.x = clamp(x - drag.dx, 0, CW); drag.o.y = clamp(y - drag.dy, 0, CH); drag.moved = true; }
    else if (drag.kind === 'xform') { const o = drag.o; o.r = drag.r0 + Math.atan2(y - o.y, x - o.x) - drag.a0; o.s = clamp(drag.s0 * Math.hypot(x - o.x, y - o.y) / Math.max(10, drag.d0), 0.25, 5); }
    else if (drag.kind === 'pipe') { const sp = Math.max(8, E.pipe.size * 0.55); const [lx, ly] = drag.last; const d = Math.hypot(x - lx, y - ly); if (d >= sp) { const n = Math.floor(d / sp); for (let i = 1; i <= n; i++) addPipe(lx + (x - lx) * i * sp / d, ly + (y - ly) * i * sp / d, true); drag.last = [lx + (x - lx) * n * sp / d, ly + (y - ly) * n * sp / d]; } }
    else if (drag.kind === 'draw') { const s = st().strokes; s[s.length - 1].p.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]); }
  });
  const end = e => {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    if (drag.kind === 'pinch') { if (ptrs.size === 0) { drag = null; commit(true); } return; }
    if (drag.kind === 'move' && !drag.moved) { drag = null; return; }
    if (drag.kind === 'move' || drag.kind === 'xform' || drag.kind === 'pipe' || drag.kind === 'draw') commit(true);
    if (drag.kind === 'move' || drag.kind === 'xform') sfx('place');
    drag = null;
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { const o = selObj(); if (!o) return; e.preventDefault(); if (e.shiftKey) o.r = (o.r || 0) + Math.sign(e.deltaY) * 0.1; else o.s = clamp((o.s || 1) * (e.deltaY < 0 ? 1.08 : 0.93), 0.25, 5); clearTimeout(E.wt); E.wt = setTimeout(() => commit(true), 300); }, { passive: false });
  window.addEventListener('keydown', e => {
    if (!$('#work').classList.contains('active') || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && E.sel) { e.preventDefault(); deleteSel(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });
}
function startPinch() {
  const o = selObj(); if (!o) { drag = null; return; }
  const [a, b] = [...ptrs.values()];
  drag = { kind: 'pinch', o, d0: Math.hypot(b[0] - a[0], b[1] - a[1]), a0: Math.atan2(b[1] - a[1], b[0] - a[0]), s0: o.s || 1, r0: o.r || 0 };
}
function doPinch() {
  const [a, b] = [...ptrs.values()]; if (!b) return; const o = drag.o;
  o.s = clamp(drag.s0 * Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(10, drag.d0), 0.25, 5);
  o.r = drag.r0 + Math.atan2(b[1] - a[1], b[0] - a[0]) - drag.a0;
}
function canvasMode() { if (E.cat === 'piping') return 'pipe'; if (E.cat === 'letter' && E.draw.on) return 'draw'; return 'select'; }
function select(id) { E.sel = id; updateButtons(); if (E.cat === 'letter') renderPanel(); }

// ---------- 오브젝트 조작 ----------
function defaultPos(type) {
  const g = geom(st().cake), t = g.top, a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 0.55;
  return [t.cx + Math.cos(a) * t.R * r, t.topY + Math.sin(a) * t.R * 0.42 * r - (type === 'candle' ? 40 : type === 'text' ? -10 : 8)];
}
export function addObj(o, x, y) {
  if (x == null) [x, y] = defaultPos(o.type);
  const obj = { id: uid(), x, y, s: 1, r: 0, flip: false, ...o };
  st().objects.push(obj); E.sel = obj.id; sfx('place'); commit(); updateButtons();
  return obj;
}
function addPipe(x, y, cont) {
  st().objects.push({ id: uid(), type: 'pipe', x, y, s: 1, r: 0, flip: false, shape: E.pipe.shape, color: E.pipe.color, size: E.pipe.size });
  sfx('pipe'); if (!cont) E.sel = null;
}
function deleteSel() { const o = selObj(); if (!o) return; st().objects = st().objects.filter(x => x !== o); E.sel = null; sfx('pop'); commit(); }
function tool(act) {
  const o = selObj(); if (!o) return; const L = st().objects, i = L.indexOf(o);
  if (act === 'big') o.s = clamp((o.s || 1) * 1.15, 0.25, 5);
  if (act === 'small') o.s = clamp((o.s || 1) / 1.15, 0.25, 5);
  if (act === 'rl') o.r = (o.r || 0) - Math.PI / 12;
  if (act === 'rr') o.r = (o.r || 0) + Math.PI / 12;
  if (act === 'flip') o.flip = !o.flip;
  if (act === 'dup') { const c = { ...o, id: uid(), x: o.x + 18, y: o.y + 12 }; L.push(c); E.sel = c.id; }
  if (act === 'front' && i < L.length - 1) { L.splice(i, 1); L.splice(i + 1, 0, o); }
  if (act === 'back' && i > 0) { L.splice(i, 1); L.splice(i - 1, 0, o); }
  if (act === 'top') { L.splice(i, 1); L.push(o); }
  if (act === 'lit') o.lit = !o.lit;
  if (act === 'edit') { setCat('letter'); setTimeout(() => { const inp = $('#txtIn'); if (inp) { inp.value = o.text; inp.focus(); } }, 50); return; }
  if (act === 'del') return deleteSel();
  sfx('click'); commit();
}

// ---------- UI 바인딩 ----------
function bindUI() {
  $$('.wcats [data-cat]').forEach(b => b.addEventListener('click', () => { sfx('pick'); setCat(b.dataset.cat); }));
  $$('#seltools [data-t]').forEach(b => b.addEventListener('click', () => tool(b.dataset.t)));
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo; $('#bDel').onclick = deleteSel;
  $('#bReset').onclick = () => E.hooks.confirm('케이크를 처음부터 다시 꾸밀까요?', '초기화', () => {
    const keep = G.mode === 'order' ? st().cake.flavor : null;
    W.st = newCake(); if (keep) W.st.cake.flavor = keep; E.sel = null; commit(); renderPanel(); sfx('pop');
  });
  $('#bDone').onclick = () => { sfx('click'); E.sel = null; updateButtons(); E.hooks.finish(); };
  $('#orderNote').addEventListener('click', () => $('#orderNote').classList.toggle('mini'));
}
export function setCat(c) {
  E.cat = c; $$('.wcats [data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === c));
  if (c !== 'letter') E.draw.on = false;
  cv.dataset.mode = c === 'piping' ? 'pipe' : '';
  renderPanel();
}

// ---------- 오른쪽 패널 ----------
const thumbCache = {};
function thumb(key, w, hgt, fn) {
  if (!thumbCache[key]) { const c = document.createElement('canvas'); c.width = w * 2; c.height = hgt * 2; const x = c.getContext('2d'); x.scale(2, 2); fn(x); thumbCache[key] = c.toDataURL(); }
  return h('img', { src: thumbCache[key], alt: '', draggable: 'false' });
}
function cakeThumb(cfg, key) {
  return thumb('cake:' + key, 90, 76, x => { const s = Math.min(90 / CW, 76 / CH) * 1.25; x.translate(45 - 300 * s, 76 - 520 * s); x.scale(s, s); drawCake(x, { ...newCake().cake, border: false, ...cfg }); });
}
function chip(label, on, fn, extra = {}) { return h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', onclick: () => { sfx('pick'); fn(); }, ...extra }, label); }
function tile(img, label, on, fn, extra) {
  const b = h('button', { class: 'tile' + (on ? ' on' : ''), type: 'button', title: label, ...(extra || {}) }, img, h('span', {}, label));
  if (fn) b.addEventListener('click', () => { sfx('pick'); fn(); });
  return b;
}
function section(title, ...kids) { return h('div', { class: 'psec' }, h('div', { class: 'pst' }, title), ...kids); }
function setCake(patch) { Object.assign(st().cake, patch); commit(); }
function refreshPanelState() { if (['sheet', 'cream', 'piping', 'theme', 'candle'].includes(E.cat)) renderPanel(); }

const TITLES = { sheet: '케이크 시트를 골라요!', cream: '크림을 발라요!', piping: '짤주머니로 짜요!', topping: '토핑으로 꾸며요!', deco: '장식을 올려요!', candle: '생일 초를 꽂아요!', letter: '레터링을 써요!', theme: '배경 테마를 골라요!' };
export function renderPanel() {
  const body = $('#pbody'); body.innerHTML = ''; body.scrollTop = 0;
  $('#wstep').textContent = TITLES[E.cat];
  const cats = ['sheet', 'cream', 'piping', 'topping', 'deco', 'candle', 'letter', 'theme'];
  $('#wdots').innerHTML = cats.map(c => `<i class="${c === E.cat ? 'on' : ''}"></i>`).join('');
  const c = st().cake;
  if (E.cat === 'sheet') {
    body.append(
      section('케이크 모양', h('div', { class: 'grid g3' }, D.cake.shapes.map(s => tile(cakeThumb({ shape: s.id, creamTop: 'white', creamSide: 'white' }, 's' + s.id), s.name, c.shape === s.id, () => setCake({ shape: s.id }))))),
      section('케이크 단수', h('div', { class: 'row' }, D.cake.tiers.map(t => chip(t.name, c.tiers === t.id, () => setCake({ tiers: t.id }))))),
      section('케이크 크기', h('div', { class: 'row' }, D.cake.sizes.map(t => chip(t.name, c.size === t.id, () => setCake({ size: t.id }))))),
      section('시트 맛', h('div', { class: 'grid g4' }, D.cake.flavors.map(f => tile(cakeThumb({ flavor: f.id, creamTop: 'none', creamSide: 'none' }, 'f' + f.id), f.name, c.flavor === f.id, () => setCake({ flavor: f.id, creamTop: c.creamTop, creamSide: c.creamSide }))))),
      h('p', { class: 'hint' }, '시트 맛은 크림을 "크림 없음"으로 하면 단면이 보여요.')
    );
  }
  if (E.cat === 'cream') {
    const apply = v => { const p = {}; if (E.creamTarget !== 'side') p.creamTop = v; if (E.creamTarget !== 'top') p.creamSide = v; setCake(p); };
    const curV = E.creamTarget === 'side' ? c.creamSide : c.creamTop;
    const sw = cr => { const s = h('i', { class: 'sw' + (cr.rainbow ? ' rb' : '') + (cr.id === 'none' ? ' none' : '') }); if (cr.color && !cr.rainbow) s.style.background = cr.color; return s; };
    const picker = h('input', { type: 'color', value: curV && curV[0] === '#' ? curV : '#BBDDF5', class: 'cpick', 'aria-label': '사용자 지정 크림 색' });
    picker.addEventListener('change', () => apply(picker.value));
    body.append(
      section('바를 곳', h('div', { class: 'row' }, [['all', '전체'], ['top', '윗면'], ['side', '옆면']].map(([k, n]) => chip(n, E.creamTarget === k, () => { E.creamTarget = k; renderPanel(); })))),
      section('크림 종류', h('div', { class: 'grid g4 creams' }, D.cake.creams.map(cr => tile(sw(cr), cr.name.replace(' 크림', ''), curV === cr.id, () => apply(cr.id))))),
      section('내 마음대로 색', h('label', { class: 'row' }, picker, h('span', { class: 'hint' }, '색을 고르면 바로 발라져요'))),
      section('크림 장식', h('div', { class: 'row wrap' },
        chip('투톤 크림', c.twoTone, () => setCake({ twoTone: !c.twoTone })),
        chip('윗면 동글 테두리', c.border, () => setCake({ border: !c.border })),
        chip('아래 동글 테두리', c.bottomBorder, () => setCake({ bottomBorder: !c.bottomBorder })))),
      section('드립', h('div', { class: 'row wrap' }, D.cake.drips.map(d => chip(d.name, (c.drip || 'none') === d.id, () => setCake({ drip: d.id })))))
    );
  }
  if (E.cat === 'piping') {
    const cp = h('input', { type: 'color', value: E.pipe.color, class: 'cpick', 'aria-label': '크림 색' });
    cp.addEventListener('input', () => { E.pipe.color = cp.value; });
    const size = h('input', { type: 'range', min: 14, max: 64, value: E.pipe.size, 'aria-label': '크림 크기' });
    size.addEventListener('input', () => { E.pipe.size = +size.value; });
    body.append(
      h('p', { class: 'hint strong' }, '케이크를 톡 누르면 하나, 쭉 드래그하면 줄줄이 짜져요.'),
      section('깍지 모양', h('div', { class: 'grid g4' }, D.cake.piping.map(p => tile(thumb('pipe' + p.id, 60, 50, x => drawPipe(x, p.id, '#FFFDF8', 38, 30, 26)), p.name.replace(' 모양', ''), E.pipe.shape === p.id, () => { E.pipe.shape = p.id; renderPanel(); })))),
      section('크림 색', h('div', { class: 'row wrap' }, D.cake.palette.map(col => { const b = h('button', { class: 'dot' + (E.pipe.color.toLowerCase() === col.toLowerCase() ? ' on' : ''), type: 'button', 'aria-label': col, style: `background:${col}` }); b.onclick = () => { E.pipe.color = col; sfx('pick'); renderPanel(); }; return b; }), cp)),
      section('크기', size)
    );
  }
  if (E.cat === 'topping' || E.cat === 'deco') {
    const cats = D.toppings.categories.filter(x => x.panel === E.cat);
    const sub = E.sub[E.cat] && cats.find(x => x.id === E.sub[E.cat]) ? E.sub[E.cat] : cats[0].id; E.sub[E.cat] = sub;
    const catObj = cats.find(x => x.id === sub);
    const per = document.body.classList.contains('portrait') ? 10 : 9;
    const pages = Math.max(1, Math.ceil(catObj.items.length / per));
    const pg = clamp(E.page[sub] || 0, 0, pages - 1);
    const items = catObj.items.slice(pg * per, pg * per + per);
    const grid = h('div', { class: 'grid items' }, items.map(it => {
      const b = tile(h('img', { src: it.src, alt: '', draggable: 'false' }), it.name, false, null);
      paletteDrag(b, () => ({ type: 'img', key: it.id }));
      return b;
    }));
    body.append(
      h('div', { class: 'row subtabs' }, cats.map(x => chip(x.name, x.id === sub, () => { E.sub[E.cat] = x.id; renderPanel(); }))),
      grid,
      pages > 1 ? h('div', { class: 'pager' },
        h('button', { class: 'pg', type: 'button', disabled: pg === 0, onclick: () => { E.page[sub] = pg - 1; sfx('click'); renderPanel(); }, 'aria-label': '이전 페이지' }, '◀'),
        h('span', {}, `${pg + 1} / ${pages}`),
        h('button', { class: 'pg', type: 'button', disabled: pg >= pages - 1, onclick: () => { E.page[sub] = pg + 1; sfx('click'); renderPanel(); }, 'aria-label': '다음 페이지' }, '▶')) : null,
      h('p', { class: 'hint' }, '누르면 케이크 위에 올라가요. 끌어다 원하는 곳에 놓을 수도 있어요.'),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => E.hooks.confirm('올린 토핑과 장식을 모두 지울까요?', '전체 삭제', () => { st().objects = st().objects.filter(o => o.type !== 'img'); E.sel = null; commit(); sfx('pop'); }) }, '토핑 전체 삭제')
    );
  }
  if (E.cat === 'candle') {
    body.append(
      h('div', { class: 'grid items candles' }, D.cake.candles.map(cd => {
        const b = tile(thumb('cd' + cd.id, 60, 70, x => { x.translate(30, 44); const sc = cd.id === '1212' ? 0.42 : 0.5; x.scale(sc, sc); drawCandle(x, { kind: cd.id, digit: cd.digit, lit: true, id: 3 }, 0.3); }), cd.name.replace('숫자 ', ''), false, null);
        paletteDrag(b, () => ({ type: 'candle', kind: cd.id, digit: cd.digit, lit: true }));
        return b;
      })),
      h('div', { class: 'row' },
        chip('모두 불 켜기', false, () => { st().objects.forEach(o => { if (o.type === 'candle') o.lit = true; }); commit(); }),
        chip('모두 끄기', false, () => { st().objects.forEach(o => { if (o.type === 'candle') o.lit = false; }); commit(); })),
      h('p', { class: 'hint' }, '숫자 초로 1 2 1 2 를 나란히 놓아 보세요.')
    );
  }
  if (E.cat === 'letter') renderLetter(body);
  if (E.cat === 'theme') {
    body.append(h('div', { class: 'grid g2' }, D.themes.themes.map(t => {
      const sw = h('i', { class: 'theme-sw', style: `background:repeating-linear-gradient(90deg,${t.awning1} 0 12px,${t.awning2} 12px 24px) top/100% 34% no-repeat, linear-gradient(${t.wall},${t.wall2}) center/100% 40% no-repeat, repeating-conic-gradient(${t.cloth1} 0 25%, ${t.cloth2} 0 50%) bottom/12px 12px` });
      return tile(sw, t.name, G.theme === t.id, () => { E.hooks.setTheme(t.id); autosave(); renderPanel(); });
    })), h('p', { class: 'hint' }, '테마는 작업대와 기념사진 배경에 함께 적용돼요.'));
  }
}
function renderLetter(body) {
  const o = selObj(); const cur = o && o.type === 'text' ? o : null; const T = cur || E.text;
  const setT = (k, v) => { E.text[k] = v; if (cur) { cur[k] = v; commit(true); } };
  const inp = h('input', { id: 'txtIn', type: 'text', maxlength: 40, placeholder: '쓰고 싶은 문구', value: cur ? cur.text : '', 'aria-label': '레터링 문구' });
  const addBtn = h('button', { class: 'btn small', type: 'button' }, cur ? '문구 바꾸기' : '문구 추가');
  addBtn.onclick = () => { const v = inp.value.trim(); if (!v) { toast('문구를 입력해 주세요'); return; } if (cur) { cur.text = v; commit(true); sfx('pick'); } else addObj({ type: 'text', text: v, font: E.text.font, color: E.text.color, size: E.text.size }); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') addBtn.click(); });
  const size = h('input', { type: 'range', min: 16, max: 90, value: T.size, 'aria-label': '글자 크기' });
  size.addEventListener('input', () => { E.text.size = +size.value; if (cur) cur.size = +size.value; });
  size.addEventListener('change', () => cur && commit(true));
  const pen = h('input', { type: 'range', min: 2, max: 24, value: E.draw.w, 'aria-label': '펜 두께' });
  pen.addEventListener('input', () => E.draw.w = +pen.value);
  const colors = ['#7AB4E4', '#F28DAA', '#725C4D', '#FFFFFF', '#B79CE8', '#E8405E', '#5CBF8A', '#F5B72E'];
  body.append(
    section('기본 문구', h('div', { class: 'row wrap' }, D.cake.letterPresets.map(p => chip(p, false, () => addObj({ type: 'text', text: p, font: E.text.font, color: E.text.color, size: p.length > 10 ? Math.min(E.text.size, 30) : E.text.size }))))),
    section(cur ? '선택한 문구 수정' : '직접 쓰기', h('div', { class: 'row' }, inp, addBtn)),
    section('글씨체', h('div', { class: 'row wrap' }, D.cake.fonts.map(f => chip(h('span', { style: `font-family:'${f.id}'` }, f.name), T.font === f.id, () => { setT('font', f.id); renderPanel(); })))),
    section('글자 색 · 크기', h('div', { class: 'row wrap' }, colors.map(col => { const b = h('button', { class: 'dot' + (T.color === col ? ' on' : ''), type: 'button', 'aria-label': col, style: `background:${col}` }); b.onclick = () => { setT('color', col); E.draw.c = col; sfx('pick'); renderPanel(); }; return b; })), size),
    section('손글씨', h('div', { class: 'row wrap' },
      chip(E.draw.on ? '손글씨 그리는 중' : '손글씨 그리기', E.draw.on, () => { E.draw.on = !E.draw.on; E.draw.erase = false; E.sel = null; updateButtons(); renderPanel(); }),
      chip('지우개', E.draw.on && E.draw.erase, () => { E.draw.on = true; E.draw.erase = !E.draw.erase; renderPanel(); }),
      chip('손글씨 모두 지우기', false, () => { st().strokes = []; commit(true); })),
      h('label', { class: 'row' }, h('span', { class: 'hint' }, '펜 두께'), pen)),
    h('p', { class: 'hint' }, E.draw.on ? '케이크 위에 손가락이나 마우스로 써 보세요. 위의 색이 펜 색이 돼요.' : '문구를 누르면 선택돼요. 끌어서 옮기고, 모서리 손잡이로 돌리거나 키울 수 있어요.')
  );
}

// 팔레트 → 캔버스 드래그 또는 탭
function paletteDrag(btn, make) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY; let ghost = null;
    const mv = ev => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) { ghost = btn.querySelector('img').cloneNode(); ghost.className = 'drag-ghost'; document.body.append(ghost); }
      if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; }
    };
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (ghost) {
        ghost.remove(); const r = cv.getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) { const [x, y] = toLocal(ev); addObj(make(), x, y); }
      } else if (ev.type === 'pointerup') addObj(make());
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
}

// ---------- 주문서 ----------
export function updateOrder() {
  const n = $('#orderNote'); if (!(G.mode === 'order' && G.order)) { n.style.display = 'none'; return; }
  n.style.display = '';
  const res = E.hooks.checkOrder(st());
  n.innerHTML = `<b>쮸제비의 주문서</b><p>${esc(G.order.text)}</p><ul>${res.map(r => `<li class="${r.ok ? 'ok' : ''}">${esc(r.label)}</li>`).join('')}</ul>`;
}

// ---------- 히든 이벤트 / 반응 ----------
function checkEvents() { E.hooks.react && E.hooks.react(st()); }
export const editorState = E;
