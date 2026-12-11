// 화면 흐름: 메인 → 모드 → (주문서) → 반죽 → 오븐 → 꾸미기 → 포장 → 평가 → 생일파티 → 기념사진
import { D, IMG, G, W, byId, itemById, newCake } from './state.js';
import { $, $$, h, clamp, rand, pick, toast, esc, today } from './util.js';
import { CW, CH, OUT, drawCake, drawStrokes, drawObj, sceneCanvas, candleTips, geom } from './render.js';
import { sfx, startBgm, setBgm, setSfx, soundState, unlock } from './audio.js';
import { session, stats, prefs, gallery } from './store.js';
import { makeChar } from './char.js';
import { initEditor, openEditor, stopEditor, setCat, renderPanel, autosave, editorState } from './editor.js';
import { makeOrder, checkOrder, evaluate, analyze, updateMissions } from './logic.js';
import { themeURL, composePhoto, paintTheme, theme } from './paint.js';

const C = {}; // 캐릭터들
let current = 'title', lastInput = Date.now();
const P = prefs.get(); G.theme = P.theme || 'sky'; G.frame = P.frame || 'sky'; G.nickname = P.nickname || '';

// ---------- 레이아웃 ----------
export function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const portrait = vw / vh < 0.82;
  const was = document.body.classList.contains('portrait');
  document.body.classList.toggle('portrait', portrait);
  const SW = portrait ? 540 : 1024, SH = portrait ? 960 : 768, pad = portrait ? 0 : 16;
  const s = Math.min((vw - pad) / SW, (vh - pad) / SH);
  $('#stage').style.transform = `translate(-50%,-50%) scale(${s})`;
  if (was !== portrait || !$('#stage').style.getPropertyValue('--bg')) applyTheme();
  if (was !== portrait && current === 'work') renderPanel();
  if (current === 'party') sizeParty();
}
function stageSize() { return document.body.classList.contains('portrait') ? [540, 960] : [1024, 768]; }
export function applyTheme() {
  const [w, hh] = stageSize();
  $('#stage').style.setProperty('--bg', `url(${themeURL(G.theme, w, hh, { clothY: document.body.classList.contains('portrait') ? 0.8 : 0.74 })})`);
  $('#title').style.background = `url(${themeURL(G.theme, w, hh, { shelf: !document.body.classList.contains('portrait'), clothY: document.body.classList.contains('portrait') ? 0.68 : 0.72 })}) center/100% 100%`;
}
function setTheme(id) { G.theme = id; prefs.set({ theme: id }); applyTheme(); }

// ---------- 화면 전환 ----------
const enter = {};
export function show(id) {
  if (current === 'work' && id !== 'work') stopEditor();
  if (current === 'party') partyStop();
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  current = id;
  $('#btnHome').hidden = id === 'title';
  enter[id] && enter[id]();
}

// ---------- 모달 ----------
export function modal(title, body, buttons = [{ label: '닫기' }]) {
  $('#mTitle').textContent = title; const b = $('#mBody'); b.innerHTML = ''; b.append(body); b.scrollTop = 0;
  const bt = $('#mBtns'); bt.innerHTML = '';
  for (const x of buttons) bt.append(h('button', { class: 'btn' + (x.ghost ? ' ghost' : '') + (x.small ? ' small' : ''), type: 'button', onclick: () => { sfx('click'); if (!x.keep) closeModal(); x.fn && x.fn(); } }, x.label));
  $('#modal').hidden = false;
}
export function closeModal() { $('#modal').hidden = true; }
function confirmBox(msg, ok, fn) { modal('확인', h('p', { style: 'text-align:center;font-size:21px;margin:10px 0' }, msg), [{ label: '취소', ghost: true }, { label: ok, fn }]); }

// ---------- 칭호 팝업 ----------
let uq = [], ub = false;
function showUnlocks(list) { uq.push(...list.filter(Boolean)); if (!ub) nextUnlock(); }
function nextUnlock() {
  const t = uq.shift(); if (!t) { ub = false; return; } ub = true;
  $('#unlockName').textContent = t.name; $('#unlock').classList.add('on'); sfx('mission');
  setTimeout(() => { $('#unlock').classList.remove('on'); setTimeout(nextUnlock, 450); }, 2300);
}

// ---------- 효과(꽃가루 터짐) ----------
function burst(host, x, y, n = 26) {
  const cols = ['#F5A3B7', '#BBDDF5', '#FFE58A', '#BDEBDD', '#D8C5F3', '#fff'];
  for (let i = 0; i < n; i++) {
    const d = h('i', { class: 'fx', style: `left:${x}px;top:${y}px;width:${rand(6, 12)}px;height:${rand(5, 9)}px;background:${pick(cols)};border-radius:2px` });
    host.append(d);
    const a = rand(0, Math.PI * 2), r = rand(60, 180);
    d.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r + 80}px) rotate(${rand(-400, 400)}deg)`, opacity: 0 }], { duration: rand(800, 1400), easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => d.remove();
  }
}

// ---------- 메인 화면 ----------
let titleRaf = 0, taps = [], titleSt = null;
function titleCakeState() {
  const st = newCake(); st.cake.creamTop = 'white'; st.cake.creamSide = 'white'; st.cake.border = true;
  const g = geom(st.cake), t = g.top;
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; st.objects.push({ id: i + 1, type: 'img', key: 'strawberry', x: t.cx + Math.cos(a) * t.R * 0.68, y: t.topY + Math.sin(a) * t.R * 0.42 * 0.68 - 10, s: 1, r: 0 }); }
  st.objects.sort((a, b) => a.y - b.y);
  st.objects.push({ id: 99, type: 'candle', kind: 'sky', x: t.cx, y: t.topY - 40, s: 1.1, r: 0, lit: true });
  return st;
}
enter.title = () => {
  const s = session.load(); $('#mResume').hidden = !(s && s.screen === 'work' && s.st);
  titleSt = titleSt || titleCakeState();
  const cv = $('#titleCake'), x = cv.getContext('2d');
  cancelAnimationFrame(titleRaf);
  const loop = t => {
    if (current !== 'title') return;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
    const sc = cv.width / CW; x.setTransform(sc, 0, 0, sc, 0, 0); drawCake(x, titleSt.cake); for (const o of titleSt.objects) drawObj(x, o, t / 1000);
    titleRaf = requestAnimationFrame(loop);
  };
  titleRaf = requestAnimationFrame(loop);
  C.title.set('idle');
};
function titleTap() {
  const now = Date.now(); if (taps.length && now - taps[taps.length - 1] > 1500) taps = []; taps.push(now);
  if (wakeIfSleeping(C.title)) return;
  if (taps.length >= 10) { taps = []; C.title.set('happy', 2600); C.title.anim('clap'); C.title.say(pick(D.character.lines.touch10)); sfx('mission'); burst($('#title'), 180, 420); return; }
  sfx('click'); C.title.anim(pick(['tilt', 'jump'])); C.title.say(pick(D.character.lines.touch));
  if (Math.random() < 0.3) C.title.set(pick(['surprised', 'wave']), 1400);
}

// ---------- 잠들기 (방치) ----------
function wakeIfSleeping(ch) { if (ch && ch.expr === 'sleeping') { ch.set('idle'); ch.say(pick(D.character.lines.wake), 1800); return true; } return false; }
function idleTick() {
  const ch = { title: C.title, work: C.work, batter: C.batter, oven: C.oven }[current];
  if (!ch || $('#modal').hidden === false) return;
  if (Date.now() - lastInput > 30000 && ch.expr !== 'sleeping') { ch.set('sleeping'); ch.say(D.character.lines.sleep[0], 0); }
}

// ---------- 모드 ----------
function resetRun(mode) {
  G.mode = mode; G.order = null; G.baked = null; G.pack = null; G.actions = 0; G.flags = {}; G.editingId = null; G.savedId = null; G.result = null;
  W.st = newCake();
}
enter.mode = () => { };

// ---------- 주문서 ----------
function newOrder() {
  G.order = makeOrder();
  $('#orderText').textContent = G.order.text;
  $('#orderList').innerHTML = G.order.conds.map(c => `<li>${esc(c.label)}</li>`).join('');
  C.order.set('chef_cake'); C.order.anim('jump'); C.order.say('이렇게 만들어 줘.', 2400);
}
enter.orderScr = () => { if (!G.order) newOrder(); };

// ---------- STEP 1 반죽 ----------
const B = { added: [], mix: 0, items: [], drag: null, ang: 0, ptr: null, raf: 0 };
function batterFlavor() { const f = B.added.map(id => byId(D.ingredients.items, id)).find(i => i.flavor); return f ? f.flavor : 'vanilla'; }
function batterColor() {
  const fl = B.added.map(id => byId(D.ingredients.items, id)).filter(i => i.color);
  return fl.length ? fl[0].color : '#F6DFA0';
}
enter.batter = () => {
  B.added = []; B.mix = 0; B.items = [];
  const shelf = $('#ingr'); shelf.innerHTML = '';
  for (const it of D.ingredients.items) {
    const b = h('button', { class: 'ingr', type: 'button', 'data-id': it.id }, h('img', { src: it.src, alt: '' }), it.name);
    b.addEventListener('pointerdown', e => ingrDown(e, it, b));
    shelf.append(b);
  }
  updateRecipe(); C.batter.set('idle');
  C.batter.say(G.order && G.order.conds.find(c => c.type === 'flavor') ? `${byId(D.cake.flavors, G.order.conds.find(c => c.type === 'flavor').value).name} 시트로 부탁해.` : '밀가루, 계란, 설탕은 꼭!', 3000);
  cancelAnimationFrame(B.raf); B.raf = requestAnimationFrame(bowlLoop);
};
function ingrDown(e, it, btn) {
  e.preventDefault(); const sx = e.clientX, sy = e.clientY; let ghost = null;
  const mv = ev => { if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) { ghost = btn.querySelector('img').cloneNode(); ghost.className = 'drag-ghost'; document.body.append(ghost); } if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; } };
  const up = ev => {
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
    if (ghost) { ghost.remove(); const r = $('#bowlCv').getBoundingClientRect(); if (ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom) addIngr(it, btn); }
    else addIngr(it, btn);
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
}
function addIngr(it, btn) {
  if (B.added.includes(it.id)) { toast(`${it.name}은(는) 이미 넣었어요`); return; }
  if (B.mix >= 100) { toast('반죽이 이미 완성됐어요'); return; }
  B.added.push(it.id); btn.classList.add('used'); sfx('pick');
  B.items.push({ id: it.id, x: rand(-90, 90), y: -260, ty: rand(-20, 30), vy: 0, r: rand(-0.6, 0.6) });
  if (B.mix > 0) B.mix = Math.max(0, B.mix - 15);
  updateRecipe();
  if (it.flavor) C.batter.say(`${it.name} 맛이구나.`, 1600);
}
function updateRecipe() {
  const req = D.ingredients.required, has = id => B.added.includes(id);
  const flavor = batterFlavor(); const want = G.order && G.order.conds.find(c => c.type === 'flavor');
  const rows = req.map(id => `<li class="${has(id) ? 'ok' : ''}">${esc(byId(D.ingredients.items, id).name)}</li>`);
  rows.push(`<li class="${['milk', 'butter'].some(has) ? 'ok' : ''}">우유 또는 버터 (선택)</li>`);
  rows.push(`<li class="${want ? (flavor === want.value ? 'ok' : '') : (flavor !== 'vanilla' ? 'ok' : '')}">맛 재료: ${esc(byId(D.cake.flavors, flavor).name)}${want ? ` (주문: ${esc(byId(D.cake.flavors, want.value).name)})` : ''}</li>`);
  rows.push(`<li class="${B.mix >= 100 ? 'ok' : ''}">거품기로 잘 섞기</li>`);
  $('#recipeList').innerHTML = rows.join('');
  $('#mixBar').style.width = B.mix + '%'; $('#mixLabel').textContent = B.mix >= 100 ? '반죽 완성!' : `섞기 ${Math.floor(B.mix)}%`;
  $('#batterNext').disabled = B.mix < 100;
  const ready = req.every(has);
  $('#bowlTip').textContent = B.mix >= 100 ? '반죽 완성! 오븐으로 가요' : ready ? '볼 안을 빙글빙글 문지르거나 톡톡 눌러 섞어요' : '재료를 눌러서 볼에 넣어요';
}
function mixBy(v) {
  if (!D.ingredients.required.every(id => B.added.includes(id))) { if (!B.warned) { toast('밀가루, 계란, 설탕을 먼저 넣어 주세요'); B.warned = true; setTimeout(() => B.warned = false, 2000); } return; }
  if (B.mix >= 100) return;
  B.mix = Math.min(100, B.mix + v); B.ang += v * 0.12;
  if (Math.random() < 0.3) sfx('mix');
  if (B.mix >= 100) { sfx('ding'); C.batter.set('happy', 2000); C.batter.say('…좋은 반죽이다.', 2000); burst($('#batter'), 512, 380, 20); }
  updateRecipe();
}
function bindBowl() {
  const cv = $('#bowlCv'); let last = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 520, (e.clientY - r.top) / r.height * 420]; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); last = pos(e); B.ptr = last; mixBy(3); });
  cv.addEventListener('pointermove', e => { const p = pos(e); B.ptr = p; if (!last) return; const d = Math.hypot(p[0] - last[0], p[1] - last[1]); if (d > 4) { mixBy(d / 28); last = p; } });
  const up = () => { last = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!last) B.ptr = null; });
}
function bowlLoop(t) {
  if (current !== 'batter') return;
  B.raf = requestAnimationFrame(bowlLoop);
  const cv = $('#bowlCv'), x = cv.getContext('2d'); x.clearRect(0, 0, 520, 420);
  const cx = 260, cy = 190;
  // 볼 뒤쪽
  x.lineWidth = 6; x.strokeStyle = OUT; x.fillStyle = '#E5F3FC';
  x.beginPath(); x.ellipse(cx, cy, 210, 62, 0, 0, 7); x.fill(); x.stroke();
  // 내용물
  const n = B.added.length;
  if (n) {
    const f = B.mix / 100, base = '#FFF3D6', col = batterColor();
    x.save(); x.beginPath(); x.ellipse(cx, cy + 6, 186, 48, 0, 0, 7); x.clip();
    x.fillStyle = f > 0.05 ? col : base; x.globalAlpha = 0.35 + 0.65 * f; x.fillRect(0, 0, 520, 420); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 5;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(cx, cy + 6, 40 + i * 36, 10 + i * 9, 0, B.ang + i, B.ang + i + 2.2); x.stroke(); }
    x.restore();
  }
  for (const it of B.items) {
    if (it.y < it.ty) { it.vy += 1.4; it.y = Math.min(it.ty, it.y + it.vy); if (it.y === it.ty) sfx('place'); }
    const im = IMG[byId(D.ingredients.items, it.id).src]; if (!im) continue;
    const a = 1 - B.mix / 100; if (a <= 0) continue;
    x.save(); x.globalAlpha = Math.min(1, a * 1.4); x.translate(cx + it.x * (1 - B.mix / 140) + Math.cos(B.ang + it.r * 5) * B.mix * 0.3, cy + it.y); x.rotate(it.r + B.ang * 0.5); x.drawImage(im, -34, -34, 68, 68); x.restore();
  }
  // 볼 앞쪽
  x.fillStyle = '#BBDDF5'; x.strokeStyle = OUT; x.lineWidth = 6;
  x.beginPath(); x.moveTo(cx - 210, cy); x.bezierCurveTo(cx - 200, cy + 190, cx + 200, cy + 190, cx + 210, cy); x.bezierCurveTo(cx + 190, cy + 70, cx - 190, cy + 70, cx - 210, cy); x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - 160, cy + 80); x.quadraticCurveTo(cx - 110, cy + 130, cx - 50, cy + 140); x.stroke();
  x.fillStyle = '#F5C5D2'; x.beginPath(); x.ellipse(cx, cy + 112, 26, 12, 0, 0, 7); x.fill();
  // 거품기
  const im = IMG['assets/ui/whisk.svg'];
  if (im && B.ptr && D.ingredients.required.every(id => B.added.includes(id)) && B.mix < 100) {
    x.save(); x.translate(B.ptr[0], B.ptr[1]); x.rotate(Math.sin(t / 90) * 0.25 + 0.3); x.drawImage(im, -50, -130, 100, 130); x.restore();
  }
}

// ---------- STEP 2 굽기 ----------
const O = { open: false, panIn: false, temp: 170, baking: false, done: false, timer: 0 };
enter.oven = () => {
  Object.assign(O, { open: false, panIn: false, temp: 170, baking: false, done: false });
  $('#ovenDoor').classList.remove('open'); $('#ovenPan').className = 'pan'; $('#counterPan').classList.remove('gone'); $('#counterPan').classList.remove('hint');
  $('#ovenGlow').classList.remove('on'); $('#ovenLamp').classList.remove('on'); $('#bakeBar').style.width = '0';
  $('#ovenNext').hidden = true; $('#bakeStart').hidden = false;
  const col = byId(D.cake.flavors, W.st.cake.flavor).color;
  $('#oven').style.setProperty('--batter', col); $('#oven').style.setProperty('--baked', col);
  renderTemps(); ovenUpdate(); C.oven.set('idle');
};
function renderTemps() { $('#tempBtns').innerHTML = ''; for (const t of [160, 170, 180]) $('#tempBtns').append(h('button', { class: 'tbtn' + (O.temp === t ? ' on' : ''), type: 'button', disabled: O.baking || O.done, onclick: () => { O.temp = t; sfx('click'); $('#tempShow').textContent = t + '℃'; renderTemps(); } }, t + '℃')); $('#tempShow').textContent = O.temp + '℃'; }
function ovenUpdate() {
  let m;
  if (O.done) m = O.open ? '노릇노릇! 케이크를 꺼내 꾸미러 가요' : '다 구워졌어요! 오븐 문을 열어요';
  else if (O.baking) m = '굽는 중… 고소한 냄새';
  else if (!O.panIn) m = O.open ? '반죽 팬을 눌러서 오븐에 넣어요' : '오븐 문을 눌러서 열어요';
  else m = O.open ? '오븐 문을 닫아요' : '온도를 고르고 굽기 시작!';
  $('#ovenMsg').textContent = m;
  $('#bakeStart').disabled = !(O.panIn && !O.open && !O.baking && !O.done);
  $('#counterPan').classList.toggle('hint', O.open && !O.panIn);
  if (O.done && O.open) { $('#ovenNext').hidden = false; $('#bakeStart').hidden = true; }
}
function bindOven() {
  $('#ovenDoor').onclick = () => { if (O.baking) { toast('굽는 중에는 열 수 없어요'); return; } O.open = !O.open; $('#ovenDoor').classList.toggle('open', O.open); sfx('click'); ovenUpdate(); };
  const putPan = () => { if (O.panIn) return; if (!O.open) { toast('오븐 문을 먼저 열어 주세요'); sfx('oops'); return; } O.panIn = true; $('#counterPan').classList.add('gone'); $('#ovenPan').classList.add('in'); sfx('place'); ovenUpdate(); };
  $('#counterPan').onclick = putPan; $('#counterPan').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') putPan(); };
  $('#bakeStart').onclick = () => {
    O.baking = true; sfx('click'); renderTemps(); ovenUpdate();
    $('#ovenLamp').classList.add('on'); $('#ovenGlow').classList.add('on'); $('#ovenPan').classList.add('rise');
    C.oven.say('…기다리는 중.', 2000); C.oven.anim('tilt');
    const dur = 6000, t0 = performance.now();
    const tick = () => {
      const f = clamp((performance.now() - t0) / dur, 0, 1); $('#bakeBar').style.width = f * 100 + '%';
      if (f < 1 && current === 'oven') { O.timer = requestAnimationFrame(tick); return; }
      if (current !== 'oven') return;
      O.baking = false; O.done = true; sfx('ding');
      G.baked = { temp: O.temp, quality: O.temp === 170 ? 'perfect' : O.temp === 160 ? 'soft' : 'golden' };
      $('#ovenLamp').classList.remove('on'); $('#ovenGlow').classList.remove('on'); $('#ovenPan').classList.add('done');
      const col = byId(D.cake.flavors, W.st.cake.flavor).color; $('#oven').style.setProperty('--baked', O.temp === 180 ? shadeHex(col, -0.12) : col);
      C.oven.set('happy', 2200); C.oven.say(G.baked.quality === 'perfect' ? '완벽하게 구워졌어!' : G.baked.quality === 'soft' ? '조금 촉촉하네. 괜찮아.' : '노릇노릇 바삭!', 2600);
      ovenUpdate();
    };
    O.timer = requestAnimationFrame(tick);
  };
  $('#ovenNext').onclick = () => { sfx('click'); show('work'); };
}
function shadeHex(c, a) { const n = parseInt(c.slice(1), 16); const f = v => Math.max(0, Math.round(v * (1 + a))); return '#' + [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); }

// ---------- 작업대 ----------
let lastCount = 0;
enter.work = () => { lastCount = W.st.objects.length; openEditor(); C.work.set('idle'); setTimeout(() => C.work.say(G.mode === 'order' ? '주문서 잘 봐.' : '마음대로 꾸며 봐.', 2200), 300); };
function react(st) {
  const a = analyze(st), F = G.flags, ch = C.work;
  if (a.count > 45 && !F.many) { F.many = true; ch.set('surprised', 2600); ch.anim('shake'); ch.say(pick(D.character.lines.many)); sfx('oops'); }
  else if (a.n1212 && !F.n1212) { F.n1212 = true; ch.set('happy', 2600); ch.anim('clap'); ch.say(D.character.lines.n1212[0]); sfx('mission'); burst($('.wcanvas'), $('.wcanvas').offsetWidth / 2, 150, 44); }
  else if (a.face && a.jjuzebi && !F.face) { F.face = true; ch.set('surprised', 2200); ch.say(D.character.lines.faceDeco[0]); }
  else if (st.objects.length > lastCount && Math.random() < 0.18 && !(ch.expr === 'sleeping')) { ch.anim('tilt'); ch.say(pick(D.character.lines.place), 1600); }
  lastCount = st.objects.length;
}
function askFinish() {
  if (!W.st.objects.length && W.st.cake.creamTop === 'white' && !W.st.strokes.length) {
    confirmBox('아직 아무것도 올리지 않았어요. 그대로 완성할까요?', '완성하기', askPack); return;
  }
  askPack();
}
function askPack() {
  modal('케이크 완성!', h('p', { style: 'text-align:center;font-size:21px;margin:10px 0' }, '쮸제비에게 주기 전에 예쁘게 포장할까요?'), [{ label: '바로 선물하기', ghost: true, fn: () => { G.pack = null; show('eval'); } }, { label: '포장하기', fn: () => show('pack') }]);
}

// ---------- STEP 9 포장 ----------
const PK = { box: 0, ribbon: 'blue', sticker: 'heart', card: '', nick: '' };
enter.pack = () => {
  PK.nick = G.nickname; const o = $('#packOpts'); o.innerHTML = '';
  const sec = (t, ...k) => h('div', { class: 'psec' }, h('div', { class: 'pst' }, t), ...k);
  const re = () => { drawPack(); $('#cardPreview').textContent = PK.card ? PK.card + (PK.nick ? `\n— ${PK.nick}` : '') : ''; };
  const boxes = h('div', { class: 'row wrap' }, D.pack.boxes.map((c, i) => { const b = h('button', { class: 'dot' + (PK.box === i ? ' on' : ''), type: 'button', 'aria-label': '상자 색 ' + (i + 1), style: `background:${c};width:38px;height:38px` }); b.onclick = () => { PK.box = i; sfx('pick'); $$('.dot', boxes).forEach((d, j) => d.classList.toggle('on', j === i)); re(); }; return b; }));
  const ribbons = h('div', { class: 'row wrap' }, D.pack.ribbons.map(r => { const b = h('button', { class: 'chip' + (PK.ribbon === r.id ? ' on' : ''), type: 'button' }, r.name); b.onclick = () => { PK.ribbon = r.id; sfx('pick'); $$('.chip', ribbons).forEach(c => c.classList.toggle('on', c === b)); re(); }; return b; }));
  const stick = h('div', { class: 'grid g3' }, D.pack.stickers.map(s => { const b = h('button', { class: 'tile' + (PK.sticker === s.id ? ' on' : ''), type: 'button' }, s.src ? h('img', { src: s.src, alt: '' }) : h('i', { class: 'sw none' }), h('span', {}, s.name)); b.onclick = () => { PK.sticker = s.id; sfx('pick'); $$('.tile', stick).forEach(c => c.classList.toggle('on', c === b)); re(); }; return b; }));
  const card = h('textarea', { rows: 3, maxlength: 80, placeholder: '쮸제비에게 생일 카드를 써 주세요' }); card.value = PK.card; card.addEventListener('input', () => { PK.card = card.value; re(); });
  const nick = h('input', { type: 'text', maxlength: 14, placeholder: '보내는 사람 닉네임' }); nick.value = PK.nick; nick.addEventListener('input', () => { PK.nick = nick.value; re(); });
  o.append(sec('상자 색', boxes), sec('포장 리본', ribbons), sec('스티커', stick), sec('생일 카드', card), sec('보내는 사람', nick));
  re();
};
function drawPack() {
  const cv = $('#packCv'), x = cv.getContext('2d'); x.clearRect(0, 0, 640, 600);
  const col = D.pack.boxes[PK.box], rib = byId(D.pack.ribbons, PK.ribbon);
  const bx = 70, by = 150, bw = 500, bh = 420;
  x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = OUT;
  x.fillStyle = col; x.beginPath(); x.roundRect(bx, by, bw, bh, 18); x.fill(); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(bx + 30, by + 30, bw - 60, bh - 60);
  x.drawImage(sceneCanvas(W.st, 600, 560), bx + 20, by - 40, bw - 40, (bw - 40) * 560 / 600);
  // 투명 창 + 테두리
  x.fillStyle = 'rgba(220,240,255,.18)'; x.fillRect(bx + 30, by + 30, bw - 60, bh - 60);
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 10; for (const d of [60, 130]) { x.beginPath(); x.moveTo(bx + d, by + 40); x.lineTo(bx + d + 70, by + 40 + 100); x.stroke(); }
  x.fillStyle = col; x.strokeStyle = OUT; x.lineWidth = 6;
  x.beginPath(); x.rect(bx, by, bw, bh); x.rect(bx + 30, by + bh - 30, bw - 60, -(bh - 60)); x.fill('evenodd');
  x.beginPath(); x.roundRect(bx, by, bw, bh, 18); x.stroke(); x.strokeRect(bx + 30, by + 30, bw - 60, bh - 60);
  // 리본
  const rc = rib.color, rs = rib.id === 'lace' ? '#E2C9A8' : OUT;
  x.fillStyle = rc; x.strokeStyle = rs; x.lineWidth = 4;
  x.fillRect(bx + bw / 2 - 18, by, 36, bh); x.strokeRect(bx + bw / 2 - 18, by, 36, bh);
  x.fillRect(bx, by + bh * 0.62 - 18, bw, 36); x.strokeRect(bx, by + bh * 0.62 - 18, bw, 36);
  if (rib.id === 'lace') { x.fillStyle = '#F5C5D2'; for (let i = 0; i < 20; i++) { x.beginPath(); x.arc(bx + 12 + i * 25, by + bh * 0.62, 4, 0, 7); x.fill(); } }
  // 리본 매듭
  const kx = bx + bw / 2, ky = by - 6; x.fillStyle = rc; x.strokeStyle = rs; x.lineWidth = 5;
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(kx, ky); x.bezierCurveTo(kx + s * 60, ky - 80, kx + s * 130, ky - 30, kx + s * 100, ky + 20); x.bezierCurveTo(kx + s * 70, ky + 40, kx + s * 30, ky + 10, kx, ky); x.fill(); x.stroke(); }
  for (const s of [-1, 1]) { x.beginPath(); x.moveTo(kx, ky); x.lineTo(kx + s * 50, ky + 80); x.lineTo(kx + s * 20, ky + 70); x.closePath(); x.fill(); x.stroke(); }
  x.beginPath(); x.ellipse(kx, ky, 22, 18, 0, 0, 7); x.fill(); x.stroke();
  // 스티커
  const st = byId(D.pack.stickers, PK.sticker);
  if (st && st.src && IMG[st.src]) { x.save(); x.translate(bx + bw - 60, by + bh - 70); x.rotate(0.2); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fill(); x.strokeStyle = '#E2C9A8'; x.lineWidth = 4; x.stroke(); x.drawImage(IMG[st.src], -38, -38, 76, 76); x.restore(); }
}
function finishPack() { G.pack = { box: D.pack.boxes[PK.box], ribbon: PK.ribbon, sticker: PK.sticker, card: PK.card.trim(), nick: PK.nick.trim() }; if (PK.nick.trim()) { G.nickname = PK.nick.trim(); prefs.set({ nickname: G.nickname }); } show('eval'); }

// ---------- 평가 ----------
let evalTimers = [];
enter.eval = async () => {
  evalTimers.forEach(clearTimeout); evalTimers = [];
  const ev = evaluate(W.st); G.result = ev;
  const cv = $('#evalCv'), x = cv.getContext('2d');
  $('#stamp').classList.remove('on'); $('#scoreBox').innerHTML = '';
  const drawCakeNow = () => { x.clearRect(0, 0, 600, 560); x.drawImage(sceneCanvas(W.st, 600, 560, { t: 0.5 }), 0, 0); };
  const ch = C.eval; ch.set('idle');
  const T = (ms, f) => evalTimers.push(setTimeout(f, ms));
  let t = 0;
  if (G.pack) {
    x.clearRect(0, 0, 600, 560); x.drawImage($('#packCv'), 0, 0, 600, 562);
    ch.set('surprised'); ch.say('…선물이야?', 1500); t = 1500;
    T(t, () => { sfx('pop'); burst($('.evalcake'), 235, 200); drawCakeNow(); });
    if (G.pack.card) { t += 600; T(t, () => { ch.set('idle'); ch.say(`카드도 있네.\n"${G.pack.card.slice(0, 28)}${G.pack.card.length > 28 ? '…' : ''}"`, 2400); }); t += 2500; }
  } else drawCakeNow();
  T(t, () => { ch.set('idle'); ch.anim('tilt'); ch.say('흠…', 1200); });
  t += 1300;
  T(t, () => { ch.set('eating'); ch.anim('chew', 1800); ch.say(ev.taste, 2000); });
  t += 2000;
  T(t, () => {
    const box = $('#scoreBox');
    box.append(h('div', { class: 'gradeline' }, `${ev.grade}등급 · ${ev.title}`));
    ev.scores.forEach(([n, v], i) => {
      const bar = h('i'); box.append(h('div', { class: 'sline' }, h('span', {}, n), h('div', { class: 'gauge' }, bar), h('em', {}, String(v))));
      setTimeout(() => { bar.style.transition = 'width .6s'; bar.style.width = v + '%'; sfx('pick'); }, 150 + i * 280);
    });
    box.append(h('div', { class: 'taste' }, '맛 평가: ' + ev.taste));
  });
  t += 1400;
  T(t, () => {
    $('#stamp').innerHTML = `<div><b>${ev.grade}</b><small>${esc(ev.title)}</small></div>`; $('#stamp').classList.add('on'); sfx('result');
    const ex = ev.grade === 'S' || ev.grade === 'A' ? 'happy' : ev.grade === 'B' ? 'idle' : 'disappointed';
    ch.set(ex); ch.anim(ev.grade === 'C' ? 'shake' : 'clap'); ch.say(ev.line, 0);
    if (ev.grade !== 'C') burst($('.evalcake'), 235, 160, 36);
  });
  // 도감 저장 + 미션
  const thumb = sceneCanvas(W.st, 300, 280).toDataURL('image/png');
  const isNew = !G.savedId && !G.editingId;
  const id = G.savedId || G.editingId || ('c' + Date.now());
  G.savedId = id;
  const fl = byId(D.cake.flavors, W.st.cake.flavor).name, sh = byId(D.cake.shapes, W.st.cake.shape).name;
  const main = [...new Set(W.st.objects.filter(o => o.type === 'img').map(o => itemById(o.key)?.name).filter(Boolean))].slice(0, 5);
  const old = (await gallery.all()).find(c => c.id === id);
  await gallery.put({ id, name: old?.name || `${fl} ${sh.replace(' 모양', '')} 케이크`, time: old?.time || Date.now(), date: old?.date || today(), st: W.st, grade: ev.grade, score: ev.total, flavor: fl, shape: sh, main, mode: G.mode, thumb });
  session.clear();
  T(t + 600, () => showUnlocks(updateMissions({ ...ev, counted: isNew })));
};

// ---------- 생일파티 ----------
const PT = { st: null, raf: 0, dark: 0, phase: 'dim', parts: [], t0: 0, view: null, group: false };
function sizeParty() { const cv = $('#partyCv'); const [w, hh] = stageSize(); const d = Math.min(2, window.devicePixelRatio || 1); cv.width = w * d; cv.height = hh * d; PT.d = d; PT.bg = null; }
enter.party = () => {
  sizeParty();
  PT.st = JSON.parse(JSON.stringify(W.st));
  let cands = PT.st.objects.filter(o => o.type === 'candle');
  if (!cands.length) { const t = geom(PT.st.cake).top; [-0.3, 0, 0.3].forEach((f, i) => PT.st.objects.push({ id: 900 + i, type: 'candle', kind: 'basic', x: t.cx + f * t.R, y: t.topY - 40 - (i === 1 ? 6 : 0), s: 1, r: 0 })); cands = PT.st.objects.filter(o => o.type === 'candle'); }
  cands.forEach(o => o.lit = false);
  PT.phase = 'dim'; PT.dark = 0; PT.parts = []; PT.t0 = performance.now(); PT.lit = 0;
  PT.group = G.result && G.result.a.allJjuzebi;
  $('#partyTop').classList.remove('on'); $('#partyThanks').classList.remove('on'); $('#partyBtns').classList.remove('on');
  $('#partyMsg').style.opacity = 1; $('#partyMsg').textContent = '불을 끌게요…';
  C.party.set('idle'); C.party.hush(); $('#partyChar').classList.add('dim');
  $$('.gfig').forEach(e => e.remove());
  cancelAnimationFrame(PT.raf); PT.raf = requestAnimationFrame(partyLoop);
};
function partyStop() { cancelAnimationFrame(PT.raf); }
function partyView() {
  const [w, hh] = stageSize(), portrait = w < hh;
  const s = portrait ? 0.92 : 0.98; const ox = (w - CW * s) / 2 + (portrait ? 0 : 70), oy = portrait ? hh - CH * s - 250 : hh - CH * s - 90;
  return { s, ox, oy, w, hh };
}
function partyLoop(t) {
  if (current !== 'party') return;
  PT.raf = requestAnimationFrame(partyLoop);
  const cv = $('#partyCv'), x = cv.getContext('2d'), v = partyView(); PT.view = v;
  const el = (t - PT.t0) / 1000;
  if (PT.phase === 'dim') { PT.dark = Math.min(0.72, el / 1.2 * 0.72); if (el > 1.3) { PT.phase = 'light'; PT.t1 = t; } }
  if (PT.phase === 'light') {
    const cands = PT.st.objects.filter(o => o.type === 'candle'); const k = Math.floor((t - PT.t1) / 280);
    while (PT.lit < Math.min(k, cands.length)) { cands[PT.lit].lit = true; PT.lit++; sfx('pick'); }
    if (PT.lit >= cands.length) { PT.phase = 'blow'; $('#partyMsg').textContent = '촛불을 눌러서 꺼 주세요!'; C.party.say('소원 빌고… 불어 줘.', 2400); }
  }
  if (PT.phase === 'party') PT.dark = Math.max(0, PT.dark - 0.02);
  x.setTransform(PT.d, 0, 0, PT.d, 0, 0);
  if (!PT.bg) { const c = document.createElement('canvas'); c.width = v.w * PT.d; c.height = v.hh * PT.d; const bx = c.getContext('2d'); bx.scale(PT.d, PT.d); paintTheme(bx, v.w, v.hh, theme(), { clothY: v.w < v.hh ? 0.62 : 0.66 }); PT.bg = c; }
  x.drawImage(PT.bg, 0, 0, v.w, v.hh);
  // 파티 가랜드
  const cols = ['#F5A3B7', '#BBDDF5', '#FFE58A', '#BDEBDD', '#D8C5F3'];
  x.strokeStyle = OUT; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, 62); x.quadraticCurveTo(v.w / 2, 110, v.w, 62); x.stroke();
  for (let i = 0; i < 14; i++) { const f = (i + 0.5) / 14, X = f * v.w, Y = 62 + Math.sin(f * Math.PI) * 24; x.fillStyle = cols[i % 5]; x.beginPath(); x.moveTo(X - 18, Y); x.lineTo(X + 18, Y); x.lineTo(X, Y + 34); x.closePath(); x.fill(); x.stroke(); }
  x.save(); x.translate(v.ox, v.oy); x.scale(v.s, v.s);
  drawCake(x, PT.st.cake); drawStrokes(x, PT.st.strokes); for (const o of PT.st.objects) drawObj(x, o, t / 1000);
  x.restore();
  if (PT.dark > 0) {
    x.fillStyle = `rgba(20,16,40,${PT.dark})`; x.fillRect(0, 0, v.w, v.hh);
    // 촛불 빛 다시 밝히기
    x.save(); x.globalCompositeOperation = 'lighter';
    for (const o of PT.st.objects) if (o.type === 'candle' && o.lit) for (const [lx, ly] of candleTips(o)) {
      const [px, py] = localToScreen(o, lx, ly, v);
      const g = x.createRadialGradient(px, py, 4, px, py, 120); g.addColorStop(0, `rgba(255,190,110,${0.5 * PT.dark})`); g.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 120, 0, 7); x.fill();
    }
    x.restore();
    x.save(); x.translate(v.ox, v.oy); x.scale(v.s, v.s); for (const o of PT.st.objects) if (o.type === 'candle' && o.lit) drawObj(x, o, t / 1000); x.restore();
  }
  // 파티클
  for (const p of PT.parts) {
    p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
    x.save(); x.globalAlpha = Math.max(0, Math.min(1, p.life)); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c;
    if (p.kind === 'smoke') { x.beginPath(); x.arc(0, 0, p.r, 0, 7); x.fill(); p.r += 0.3; } else if (p.kind === 'spark') { x.beginPath(); x.arc(0, 0, p.r, 0, 7); x.fill(); } else x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    x.restore();
  }
  PT.parts = PT.parts.filter(p => p.life > 0 && p.y < v.hh + 40);
  if (PT.phase === 'party' && Math.random() < 0.06) firework(rand(v.w * 0.15, v.w * 0.85), rand(120, v.hh * 0.4));
  if (PT.phase === 'party' && Math.random() < 0.5) confetti(1, -10);
}
function localToScreen(o, lx, ly, v) {
  const s = o.s || 1, c = Math.cos(o.r || 0), sn = Math.sin(o.r || 0); const fx = o.flip ? -1 : 1;
  const X = o.x + (lx * fx * s * c - ly * s * sn), Y = o.y + (lx * fx * s * sn + ly * s * c);
  return [v.ox + X * v.s, v.oy + Y * v.s];
}
function confetti(n, y0) { const v = PT.view; const cols = ['#F5A3B7', '#BBDDF5', '#FFE58A', '#BDEBDD', '#D8C5F3', '#fff']; for (let i = 0; i < n; i++) PT.parts.push({ x: rand(0, v.w), y: y0 ?? rand(-40, 0), vx: rand(-1, 1), vy: rand(1, 3), g: 0.03, rot: rand(0, 6), vr: rand(-0.2, 0.2), w: rand(6, 12), h: rand(4, 8), c: pick(cols), life: 4, decay: 0.006 }); }
function firework(cx, cy) { const c = pick(['#FFE58A', '#F5A3B7', '#BBDDF5', '#BDEBDD', '#fff']); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, sp = rand(2, 4.5); PT.parts.push({ kind: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.05, rot: 0, vr: 0, r: 2.6, c, life: 1, decay: 0.016 }); } sfx('pop'); }
function bindParty() {
  $('#partyCv').addEventListener('pointerdown', e => {
    if (PT.phase !== 'blow') return;
    const r = e.currentTarget.getBoundingClientRect(), v = PT.view; const px = (e.clientX - r.left) / r.width * v.w, py = (e.clientY - r.top) / r.height * v.hh;
    let hitAny = false;
    for (const o of PT.st.objects) if (o.type === 'candle' && o.lit) for (const [lx, ly] of candleTips(o)) {
      const [sx, sy] = localToScreen(o, lx, ly, v);
      if (Math.hypot(px - sx, py - sy) < 46) { o.lit = false; hitAny = true; for (let i = 0; i < 8; i++) PT.parts.push({ kind: 'smoke', x: sx, y: sy, vx: rand(-0.4, 0.4), vy: rand(-1.5, -0.6), g: -0.005, rot: 0, vr: 0, r: rand(3, 6), c: 'rgba(230,230,240,.7)', life: 1, decay: 0.02 }); break; }
    }
    if (!hitAny) return;
    sfx('blow');
    if (!PT.st.objects.some(o => o.type === 'candle' && o.lit)) partyFinale();
  });
  $('#partyPhoto').onclick = () => { sfx('click'); show('photo'); };
}
function partyFinale() {
  PT.phase = 'party'; $('#partyMsg').style.opacity = 0; $('#partyChar').classList.remove('dim');
  setTimeout(() => { sfx('birthday'); confetti(140); for (let i = 0; i < 3; i++) setTimeout(() => firework(rand(PT.view.w * 0.2, PT.view.w * 0.8), rand(130, 300)), i * 350); }, 300);
  $('#partyTop').classList.add('on');
  C.party.set('happy'); C.party.anim('clap');
  setTimeout(() => { C.party.set('party'); C.party.anim('jump'); C.party.say(D.dialogues.thanks, 0); $('#partyThanks').classList.add('on'); }, 1600);
  setTimeout(() => $('#partyBtns').classList.add('on'), 2600);
  if (PT.group) groupParty();
  showUnlocks(updateMissions({ ...(G.result || { a: analyze(W.st), grade: 'C' }), counted: false, party: true }));
}
function groupParty() {
  const E = D.character.expressions, figs = ['wave', 'happy', 'eating', 'surprised'].map(k => E[k] && E[k].src).filter(Boolean);
  const host = $('#party'); const [w, hh] = stageSize(), pt = w < hh;
  figs.forEach((src, i) => {
    const im = h('img', { class: 'gfig fx', src, alt: '', style: `width:${pt ? 96 : 120}px;${pt ? 'left' : 'right'}:${(pt ? 230 : 30) + (pt ? i % 2 : i) * (pt ? 150 : 128)}px;bottom:${pt ? 112 : 104}px;z-index:5` });
    host.append(im);
    im.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-22px)' }, { transform: 'translateY(0)' }], { duration: 600, delay: i * 90, iterations: Infinity });
  });
  C.party.say(D.dialogues.allJjuzebi, 2600);
}

// ---------- 기념사진 ----------
let photoCanvas = null, photoT = 0;
enter.photo = () => {
  $('#nickIn').value = G.nickname || (G.pack && G.pack.nick) || '';
  const fb = $('#frameBtns'); fb.innerHTML = '';
  for (const f of D.frames.frames) fb.append(h('button', { class: 'chip' + (G.frame === f.id ? ' on' : ''), type: 'button', onclick: e => { G.frame = f.id; prefs.set({ frame: f.id }); sfx('pick'); $$('.chip', fb).forEach(c => c.classList.toggle('on', c === e.currentTarget)); renderPhoto(); } }, f.name));
  renderPhoto();
};
function renderPhoto() {
  photoCanvas = composePhoto(W.st, { frame: G.frame, theme: G.theme, nickname: $('#nickIn').value });
  $('#photoImg').src = photoCanvas.toDataURL('image/png');
}
let DL = null; // claude.ai 아티팩트 안에서만 쓰이는 저장 기능 (없으면 일반 다운로드)
try { if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { DL = d; }).catch(() => { }); } catch (e) { }
async function savePNG(canvas, name) {
  const filename = name || `jjuzebi-cake-${today().replace(/\./g, '')}.png`;
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (DL) {
    try { await DL.save({ filename, data: blob }); toast('이미지를 저장했어요!'); }
    catch (e) { toast(e && e.code === 'declined' ? '저장을 취소했어요' : '사진을 길게 누르거나 우클릭해서 저장해 주세요', 2600); }
    return;
  }
  try {
    const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('이미지를 저장했어요! 안 되면 사진을 길게 눌러 저장해 주세요', 2600);
  } catch (e) { toast('사진을 길게 누르거나 우클릭해서 저장해 주세요', 2600); }
}
async function sharePhoto() {
  const text = '쮸제비의 생일 케이크를 만들었어요! #HAPPYJJUZEBIDAY #쮸제비의케이크하우스';
  try {
    const blob = await new Promise(r => photoCanvas.toBlob(r, 'image/png'));
    const file = new File([blob], 'jjuzebi-cake.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: '쮸제비의 케이크 하우스', text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + location.href.split('#')[0]); toast('공유 문구를 복사했어요. 이미지도 저장할게요!', 2400); } catch (e) { toast('이미지를 저장해서 공유해 주세요', 2200); }
  savePNG(photoCanvas);
}

// ---------- 도감 / 칭호 / 방법 / 설정 ----------
async function openGallery() {
  const list = await gallery.all();
  if (!list.length) { modal('케이크 도감', h('p', { style: 'text-align:center' }, '아직 완성한 케이크가 없어요.', h('br'), '첫 케이크를 만들면 여기에 자동으로 저장돼요!')); return; }
  const grid = h('div', { class: 'gal' }, list.map(c => h('button', { class: 'gcard', type: 'button', onclick: () => galleryDetail(c) }, h('img', { src: c.thumb, alt: '' }), h('div', { class: 'gn' }, c.name), h('div', {}, h('span', { class: 'gg' }, c.grade + '등급'), ' · ', c.date))));
  modal(`케이크 도감 (${list.length})`, grid);
}
function galleryDetail(c) {
  const dl = h('dl', {}, h('dt', {}, '이름'), h('dd', {}, c.name), h('dt', {}, '제작 날짜'), h('dd', {}, c.date), h('dt', {}, '시트'), h('dd', {}, `${c.flavor} · ${c.shape}`), h('dt', {}, '평가 등급'), h('dd', {}, `${c.grade}등급 (${c.score}점)`), h('dt', {}, '주요 재료'), h('dd', {}, c.main.length ? c.main.join(', ') : '없음'));
  modal(c.name, h('div', { class: 'gdetail' }, h('img', { src: c.thumb, alt: '' }), dl), [
    { label: '삭제', ghost: true, small: true, fn: () => confirmBox('이 케이크를 도감에서 지울까요?', '삭제', async () => { await gallery.del(c.id); toast('삭제했어요'); openGallery(); }) },
    { label: '이미지 저장', ghost: true, small: true, keep: true, fn: () => savePNG(composePhoto(c.st, { frame: G.frame, theme: G.theme, nickname: G.nickname }), `jjuzebi-${c.id}.png`) },
    { label: '수정하기', small: true, fn: () => { resetRun('free'); W.st = JSON.parse(JSON.stringify(c.st)); G.editingId = c.id; show('work'); } },
    { label: '닫기', small: true, fn: openGallery }
  ]);
}
function openTitles() {
  const s = stats.get(); s.titles = s.titles.filter(id => D.missions.titles.some(t => t.id === id));
  const grid = h('div', { class: 'titles' }, D.missions.titles.map(t => h('div', { class: 'tcard' + (s.titles.includes(t.id) ? ' on' : '') }, h('div', { class: 'medal' }, '★'), h('div', {}, h('div', { class: 'tn' }, t.name), h('div', { class: 'td' }, t.desc)))));
  modal(`칭호 & 미션 (${s.titles.length}/${D.missions.titles.length})`, h('div', {}, h('p', { class: 'hint', style: 'text-align:center;margin-bottom:10px;font-size:16px' }, `만든 케이크 ${s.made}개 · 사용한 딸기 ${s.berry}개`), grid));
}
function openHow() {
  const steps = [
    ['게임 시작', '을 누르고 자유 꾸미기 또는 쮸제비의 주문을 골라요.'], ['반죽', ': 재료를 눌러 볼에 넣고, 볼을 빙글빙글 문질러 섞어요.'],
    ['오븐', ': 문을 열어 팬을 넣고, 문을 닫고 온도를 골라 구워요. (170℃가 딱 좋아요)'],
    ['꾸미기', ': 왼쪽 메뉴에서 시트·크림·짤주머니·토핑·장식·초·레터링을 골라 케이크를 꾸며요.'],
    ['토핑 조작', ': 누르면 선택돼요. 끌어서 이동, 오른쪽 아래 손잡이로 크기·회전, 오른쪽 위 X로 삭제. 아래 버튼으로 반전·복제·앞뒤 순서를 바꿔요. 모바일은 두 손가락으로 키우고 돌릴 수 있어요.'],
    ['짤주머니', ': 깍지를 고르고 케이크를 톡 누르거나 쭉 드래그해요.'],
    ['완성하기', '를 누르면 포장(선택) 후 쮸제비가 평가해요. 점수가 낮아도 실패는 없어요!'],
    ['생일파티', ': 촛불을 눌러서 모두 끄면 파티가 시작되고 기념사진을 저장할 수 있어요.'],
    ['작업 중인 케이크', '는 자동 저장돼요. 새로고침해도 메인 화면의 "이어서 만들기"로 돌아올 수 있어요.']
  ];
  modal('게임 방법', h('ol', { class: 'how' }, steps.map(([b, t]) => h('li', {}, h('b', {}, b), t))), [{ label: '알겠어!' }]);
}
function openSettings() {
  const s = soundState(), p = prefs.get();
  const tg = (label, on, fn) => { const b = h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button' }, on ? '켜짐' : '꺼짐'); b.onclick = () => { const v = !b.classList.contains('on'); b.classList.toggle('on', v); b.textContent = v ? '켜짐' : '꺼짐'; sfx('click'); fn(v); }; return h('div', { class: 'setrow' }, h('span', {}, label), b); };
  const themes = h('div', { class: 'row wrap' }, D.themes.themes.map(t => { const b = h('button', { class: 'chip' + (G.theme === t.id ? ' on' : ''), type: 'button' }, t.name); b.onclick = () => { setTheme(t.id); sfx('pick'); $$('.chip', themes).forEach(c => c.classList.toggle('on', c === b)); }; return b; }));
  const nick = h('input', { type: 'text', maxlength: 14, placeholder: '닉네임', value: G.nickname, style: 'border:3px solid #E7CFAE;border-radius:12px;padding:6px 10px;width:180px' });
  nick.addEventListener('change', () => { G.nickname = nick.value.trim(); prefs.set({ nickname: G.nickname }); });
  modal('설정', h('div', {},
    tg('배경음악', s.bgm, v => { setBgm(v); syncSound(); }), tg('효과음', s.sfx, v => { setSfx(v); syncSound(); }),
    ...Object.entries(D.character.accessories || {}).map(([id, a]) => tg('쮸제비 ' + a.name, accOn(id), v => { prefs.set({ acc: { ...(prefs.get().acc || {}), [id]: v } }); applyAcc(); })),
    h('div', { class: 'setrow' }, h('span', {}, '닉네임'), nick),
    h('div', { class: 'setrow', style: 'display:block' }, h('div', { style: 'margin-bottom:6px' }, '배경 테마'), themes),
    h('div', { class: 'setrow' }, h('span', {}, '저장 데이터'), h('button', { class: 'btn small ghost', type: 'button', onclick: () => confirmBox('도감, 칭호, 작업 중인 케이크를 모두 지울까요?', '모두 지우기', async () => { for (const c of await gallery.all()) await gallery.del(c.id); stats.set({ made: 0, berry: 0, titles: [] }); session.clear(); enter.title(); toast('초기화했어요'); }) }, '모두 지우기'))
  ));
}
const accOn = (id) => { const p = prefs.get().acc || {}; const a = (D.character.accessories || {})[id]; return id in p ? p[id] : !!(a && a.default); };
function applyAcc() { $$('.acc[data-acc]').forEach(e => e.classList.toggle('on', accOn(e.dataset.acc))); }
function syncSound() { const s = soundState(); $('#btnBgm').classList.toggle('off', !s.bgm); $('#btnSfx').classList.toggle('off', !s.sfx); }

// ---------- 초기화 ----------
export function initGame() {
  C.title = makeChar($('#titleChar')); C.order = makeChar($('#orderChar'), { expr: 'chef_cake' });
  C.batter = makeChar($('#batterChar')); C.oven = makeChar($('#ovenChar')); C.work = makeChar($('#workChar'));
  C.eval = makeChar($('#evalChar')); C.party = makeChar($('#partyChar'));
  const ACC = D.character.accessories || {};
  for (const k of ['title', 'batter', 'oven', 'work']) {
    const inner = C[k].root.querySelector('.jc-inner');
    for (const [id, a] of Object.entries(ACC)) inner.append(h('img', { class: 'acc acc-' + id, 'data-acc': id, src: a.src, alt: '', style: `left:${a.left}%;top:${a.top}%;width:${a.width}%;${a.rot ? `transform:rotate(${a.rot}deg)` : ''};z-index:${id === 'apron' ? 2 : 3}` }));
  }
  applyAcc();
  $('#titleChar').addEventListener('click', titleTap);
  for (const k of ['work', 'batter', 'oven']) $('#' + k + 'Char').addEventListener('click', () => { if (wakeIfSleeping(C[k])) return; C[k].anim('tilt'); C[k].say(pick(D.character.lines.touch), 1800); sfx('click'); });
  // 메뉴
  $('#mStart').onclick = () => { unlock(); startBgm(); sfx('click'); show('mode'); };
  $('#mResume').onclick = () => {
    unlock(); startBgm(); const s = session.load(); if (!s) return;
    W.st = s.st; Object.assign(G, s.G || {}); G.savedId = null; show('work'); toast('만들던 케이크를 불러왔어요');
  };
  $('#mGallery').onclick = () => { unlock(); sfx('click'); openGallery(); };
  $('#mTitles').onclick = () => { unlock(); sfx('click'); openTitles(); };
  $('#mHow').onclick = () => { unlock(); sfx('click'); openHow(); };
  $('#mSet').onclick = () => { unlock(); sfx('click'); openSettings(); };
  $$('[data-go]').forEach(b => b.addEventListener('click', () => { sfx('click'); show(b.dataset.go); }));
  $('#goFree').onclick = () => { sfx('click'); resetRun('free'); if ($('#freeBake').checked) show('batter'); else show('work'); };
  $('#goOrder').onclick = () => { sfx('click'); resetRun('order'); newOrder(); show('orderScr'); };
  $('#orderAgain').onclick = () => { sfx('click'); newOrder(); };
  $('#orderGo').onclick = () => { sfx('click'); show('batter'); };
  // 반죽
  bindBowl();
  $('#batterReset').onclick = () => { sfx('click'); enter.batter(); };
  $('#batterNext').onclick = () => { sfx('click'); W.st.cake.flavor = batterFlavor(); show('oven'); };
  bindOven();
  // 작업대
  initEditor({ finish: askFinish, confirm: confirmBox, setTheme, checkOrder, react });
  // 포장 / 평가 / 파티 / 사진
  $('#packSkip').onclick = () => { sfx('click'); G.pack = null; show('eval'); };
  $('#packDone').onclick = () => { sfx('click'); finishPack(); };
  $('#evalBack').onclick = () => { sfx('click'); show('work'); };
  $('#evalParty').onclick = () => { sfx('click'); show('party'); };
  bindParty();
  let nt; $('#nickIn').addEventListener('input', () => { clearTimeout(nt); nt = setTimeout(() => { G.nickname = $('#nickIn').value.trim(); prefs.set({ nickname: G.nickname }); renderPhoto(); }, 350); });
  $('#photoSave').onclick = () => { sfx('click'); savePNG(photoCanvas); };
  $('#photoShare').onclick = () => { sfx('click'); sharePhoto(); };
  $('#photoAgain').onclick = () => { sfx('click'); show('mode'); };
  $('#photoHome').onclick = () => { sfx('click'); show('title'); };
  // 처음으로 (어느 단계에서든)
  $('#btnHome').onclick = () => {
    sfx('click');
    if (current === 'photo' || current === 'mode') { show('title'); return; }
    const msg = current === 'work' ? '처음 화면으로 갈까요? 꾸미던 케이크는 저장돼서 "이어서 만들기"로 돌아올 수 있어요.' : current === 'party' || current === 'eval' ? '처음 화면으로 갈까요? 완성한 케이크는 도감에 저장돼 있어요.' : '처음 화면으로 갈까요? 지금 단계의 진행 상황은 사라져요.';
    confirmBox(msg, '처음으로', () => { if (current === 'work') autosave(); show('title'); });
  };
  // 사운드
  $('#btnBgm').onclick = () => { unlock(); const v = !soundState().bgm; setBgm(v); if (v) startBgm(); syncSound(); };
  $('#btnSfx').onclick = () => { unlock(); setSfx(!soundState().sfx); syncSound(); sfx('click'); };
  syncSound();
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  // 방치 감지
  const poke = () => { lastInput = Date.now(); };
  window.addEventListener('pointerdown', poke, true); window.addEventListener('keydown', poke, true);
  setInterval(idleTick, 1000);
  window.addEventListener('resize', layout); layout();
  show('title');
}
