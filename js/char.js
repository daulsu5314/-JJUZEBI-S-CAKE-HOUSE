// 쮸제비 캐릭터: 표정 교체, 눈 깜빡임, 고개 갸웃, 말풍선
import { D } from './state.js';
import { h } from './util.js';

export function makeChar(host, opts = {}) {
  const tail = h('img', { class: 'jc-tail', alt: '', draggable: 'false' });
  const body = h('img', { class: 'jc-body', alt: '쮸제비', draggable: 'false' });
  const inner = h('div', { class: 'jc-inner' }, tail, body);
  const bubble = h('div', { class: 'bubble' + (opts.bubbleLeft ? ' left' : '') });
  const root = h('div', { class: 'jchar' }, inner, bubble);
  host.append(root);
  const E = D.character.expressions;
  let cur = null, blinkT = null, revertT = null, sayT = null;
  function set(name, ms) {
    const e = E[name] || E.idle; cur = name;
    clearTimeout(revertT);
    root.dataset.expr = name;
    if (name === 'idle' && e.body && e.tail) {
      tail.src = e.tail; body.src = e.body; tail.style.display = '';
      tail.style.transformOrigin = `${e.tailPivot[0] * 100}% ${e.tailPivot[1] * 100}%`;
    } else { tail.style.display = 'none'; body.src = e.src; }
    if (ms) revertT = setTimeout(() => set('idle'), ms);
  }
  function blinkLoop() {
    clearTimeout(blinkT);
    blinkT = setTimeout(() => {
      const e = E.idle;
      if (cur === 'idle' && e.blink && document.body.contains(root)) { body.src = e.blink; setTimeout(() => { if (cur === 'idle') body.src = e.body || e.src; }, 140); }
      blinkLoop();
    }, 2200 + Math.random() * 3000);
  }
  function anim(n, ms = 900) { inner.classList.remove(n); void inner.offsetWidth; inner.classList.add(n); setTimeout(() => inner.classList.remove(n), ms); }
  function say(text, ms = 2600) {
    clearTimeout(sayT); bubble.textContent = text; bubble.classList.add('on');
    if (ms) sayT = setTimeout(() => bubble.classList.remove('on'), ms);
  }
  function hush() { bubble.classList.remove('on'); }
  set(opts.expr || 'idle'); blinkLoop();
  return { root, set, anim, say, hush, get expr() { return cur; } };
}
