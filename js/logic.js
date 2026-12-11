// 주문 생성·판정, 평가 점수, 칭호 미션
import { D, G, byId, itemById } from './state.js';
import { pick, rand } from './util.js';
import { stats } from './store.js';

const fname = id => byId(D.cake.flavors, id).name;
const cname = id => byId(D.cake.creams, id).name;
const iname = id => itemById(id).name;

export function makeOrder() {
  const P = D.orders.patterns;
  const pats = [];
  while (pats.length < 2) { const p = pick(P); if (!pats.includes(p)) pats.push(p); }
  const flavors = ['vanilla', 'choco', 'strawberry', 'blueberry', 'matcha'];
  const creams = ['white', 'strawberry', 'choco', 'sky', 'pink', 'purple', 'mint', 'yellow'];
  const v = {
    flavor: pick(flavors), cream: pick(creams), fruit: pick(D.orders.fruits), n: 3 + Math.floor(rand(0, 4)),
    deco: pick(D.orders.decos), tiers: pick([2, 3]), text: pick(D.orders.texts), drip: pick(['choco', 'berry']), shape: pick(['heart', 'star', 'square'])
  };
  // 두 패턴이 서로 다른 값을 요구하면 충돌하므로 공통 값 하나로 맞춤
  const conds = []; const texts = [];
  for (const p of pats) {
    let t = p.text
      .replace('{flavor}', fname(v.flavor)).replace('{cream}', cname(v.cream))
      .replace('{fruit}', iname(v.fruit)).replace('{deco}', iname(v.deco)).replace('{tiers}', v.tiers).replace('{text}', v.text)
      .replace('{drip}', byId(D.cake.drips, v.drip).name).replace('{shape}', byId(D.cake.shapes, v.shape).name).replace(/\{n\}/g, v.n);
    texts.push(t);
    for (const c of p.conds) {
      let cond;
      if (c === 'flavor') cond = { type: 'flavor', value: v.flavor, label: fname(v.flavor) + ' 시트' };
      else if (c === 'cream') cond = { type: 'cream', value: v.cream, label: cname(v.cream) };
      else if (c === 'fruitCount') cond = { type: 'count', item: v.fruit, n: v.n, label: `${iname(v.fruit)} ${v.n}개 이상` };
      else if (c.startsWith('item:')) { const id = c.slice(5); cond = { type: 'item', item: id, label: iname(id) + ' 장식' }; }
      else if (c.startsWith('shape:')) { const id = c.slice(6); cond = { type: 'shape', value: id, label: byId(D.cake.shapes, id).name + ' 케이크' }; }
      else if (c === 'shape') cond = { type: 'shape', value: v.shape, label: byId(D.cake.shapes, v.shape).name + ' 케이크' };
      else if (c === 'tiers') cond = { type: 'tiers', value: v.tiers, label: v.tiers + '단 케이크' };
      else if (c === 'candles') cond = { type: 'candles', n: v.n, label: `초 ${v.n}개 이상` };
      else if (c === 'text') cond = { type: 'text', value: v.text, label: `"${v.text}" 레터링` };
      else if (c === 'drip') cond = { type: 'drip', value: v.drip, label: byId(D.cake.drips, v.drip).name };
      else if (c.startsWith('tag:')) { const tg = c.slice(4); cond = { type: 'tag', value: tg, label: '쮸제비 장식' }; }
      else if (c === 'deco') cond = { type: 'item', item: v.deco, label: iname(v.deco) + ' 장식' };
      if (cond && !conds.some(x => x.label === cond.label)) {
        // 같은 종류(예: 모양 두 개)가 충돌하면 앞의 것만 사용
        if (['flavor', 'shape', 'tiers', 'cream', 'drip'].includes(cond.type) && conds.some(x => x.type === cond.type)) continue;
        conds.push(cond);
      }
    }
  }
  return { text: texts.join(' '), conds, lines: texts };
}

export function checkOrder(st) {
  if (!G.order) return [];
  const c = st.cake, objs = st.objects;
  return G.order.conds.map(k => {
    let ok = false;
    if (k.type === 'flavor') ok = c.flavor === k.value;
    if (k.type === 'cream') ok = c.creamTop === k.value || c.creamSide === k.value;
    if (k.type === 'count') ok = objs.filter(o => o.type === 'img' && o.key === k.item).length >= k.n;
    if (k.type === 'item') ok = objs.some(o => o.type === 'img' && o.key === k.item);
    if (k.type === 'shape') ok = c.shape === k.value;
    if (k.type === 'tiers') ok = c.tiers === k.value;
    if (k.type === 'candles') ok = objs.filter(o => o.type === 'candle').length >= k.n;
    if (k.type === 'text') ok = objs.some(o => o.type === 'text' && o.text.replace(/\s/g, '').toUpperCase().includes(k.value.replace(/\s/g, '').toUpperCase()));
    if (k.type === 'drip') ok = c.drip === k.value;
    if (k.type === 'tag') ok = objs.some(o => o.type === 'img' && (itemById(o.key)?.tags || []).includes(k.value));
    return { ...k, ok };
  });
}

export function analyze(st) {
  const objs = st.objects, imgs = objs.filter(o => o.type === 'img');
  const tags = imgs.flatMap(o => itemById(o.key)?.tags || []);
  const kinds = new Set(objs.map(o => o.type === 'img' ? o.key : o.type === 'pipe' ? 'pipe:' + o.shape : o.type));
  const candles = objs.filter(o => o.type === 'candle');
  const digits = candles.filter(o => o.kind && o.kind[0] === 'n').sort((a, b) => a.x - b.x).map(o => o.digit).join('');
  const texts = objs.filter(o => o.type === 'text').map(o => o.text);
  const jjzKinds = new Set(imgs.filter(o => (itemById(o.key)?.tags || []).includes('jjuzebi')).map(o => o.key));
  const allJjuzebi = jjzKinds.size >= 3;
  return {
    count: objs.length, imgs: imgs.length, kinds: kinds.size, candles: candles.length,
    pipes: objs.filter(o => o.type === 'pipe').length, texts, strokes: st.strokes.length,
    berry: imgs.filter(o => o.key === 'strawberry').length,
    jjuzebi: tags.includes('jjuzebi'),
    n1212: digits.includes('1212') || candles.some(o => o.kind === '1212'),
    birthdayText: texts.some(t => /HAPPY|생일|12\.?12|BIRTHDAY|축하/i.test(t)),
    face: st.cake.shape === 'face', allJjuzebi,
    choco: st.cake.flavor === 'choco' && (st.cake.creamTop === 'choco' || st.cake.creamSide === 'choco' || st.cake.drip === 'choco'),
    blue: ['sky', 'blueberry'].includes(st.cake.creamTop) || ['sky', 'blueberry'].includes(st.cake.creamSide)
  };
}

export function evaluate(st) {
  const a = analyze(st);
  const cl = (v) => Math.max(0, Math.min(100, Math.round(v)));
  let order, orderLabel;
  if (G.mode === 'order' && G.order) {
    const r = checkOrder(st); order = cl(r.filter(x => x.ok).length / r.length * 100); orderLabel = '주문 일치도';
  } else {
    order = cl(55 + (a.blue ? 15 : 0) + Math.min(15, a.berry * 3) + (a.jjuzebi ? 10 : 0) + (st.objects.some(o => o.type === 'img' && o.key === 'ribbon') ? 8 : 0) + (a.birthdayText ? 7 : 0));
    orderLabel = '취향 일치도';
  }
  const crowd = a.count < 6 ? a.count * 3.5 : a.count <= 40 ? 21 : Math.max(0, 21 - (a.count - 40));
  const design = cl(38 + Math.min(26, a.kinds * 3) + crowd + (a.pipes ? 7 : 0) + (st.cake.border || st.cake.drip !== 'none' ? 8 : 0));
  const effort = cl(35 + Math.min(32, G.actions * 1.4) + (a.texts.length || a.strokes ? 14 : 0) + (G.baked ? (G.baked.quality === 'perfect' ? 18 : 10) : 8) + (G.pack ? 6 : 0));
  const moved = cl(25 + (a.candles ? 22 : 0) + (a.birthdayText ? 25 : 0) + (a.jjuzebi ? 15 : 0) + (a.n1212 ? 15 : 0) + (G.pack ? 10 : 0) + (G.pack && G.pack.card ? 8 : 0));
  const total = G.mode === 'order' ? Math.round(order * 0.4 + design * 0.2 + effort * 0.2 + moved * 0.2) : Math.round(order * 0.15 + design * 0.3 + effort * 0.25 + moved * 0.3);
  const grade = total >= 88 ? 'S' : total >= 74 ? 'A' : total >= 56 ? 'B' : 'C';
  // 대사
  const L = D.dialogues; let line;
  if (a.allJjuzebi) line = L.allJjuzebi;
  else if (a.face && a.jjuzebi) line = L.face;
  else if (a.n1212) line = L.n1212;
  else if (a.count > 45) line = L.many;
  else line = pick(L[grade]);
  return { scores: [[orderLabel, order], ['디자인', design], ['정성', effort], ['생일 감동도', moved]], total, grade, title: L.grades[grade], line, taste: taste(st, a), a };
}

function taste(st, a) {
  const fl = byId(D.cake.flavors, st.cake.flavor).name;
  const fruits = [...new Set(st.objects.filter(o => o.type === 'img' && (itemById(o.key)?.tags || []).includes('fruit')).map(o => itemById(o.key).name))];
  if (a.count > 45) return `${fl} 맛 사이로 토핑 맛이 와르르… 입이 바쁘다.`;
  if (fruits.length >= 3) return `${fl} 시트에 ${fruits.slice(0, 3).join(', ')}! 과일 가게 맛이 난다.`;
  if (fruits.length) return `${fl} 시트와 ${fruits[0]}의 상큼한 조화.`;
  if (st.cake.drip === 'choco' || st.cake.flavor === 'choco') return '진~한 초콜릿 맛. 쮸제비 꼬리가 살랑.';
  if (st.cake.creamTop === 'none') return `크림 없이 담백한 ${fl} 맛. 의외로 깔끔하다.`;
  return `부드러운 크림과 ${fl} 시트. 기본에 충실한 맛.`;
}

// 칭호 미션
export function updateMissions(ev) {
  const s = stats.get(), a = ev.a; s.titles = s.titles.filter(id => D.missions.titles.some(t => t.id === id)); const before = new Set(s.titles);
  if (ev.counted) { s.made++; s.berry += a.berry; }
  if (G.mode === 'order' && ev.grade === 'S') s.orderS = true;
  if (a.choco) s.choco = true;
  if (ev.party) s.party = true;
  const t = new Set(s.titles);
  if (s.made >= 1) t.add('first'); if (s.orderS) t.add('master'); if (s.berry >= 20) t.add('berry');
  if (s.choco) t.add('choco'); if (s.made >= 5) t.add('regular'); if (s.party) t.add('party');
  if (['first', 'master', 'berry', 'choco', 'regular', 'party'].every(x => t.has(x))) t.add('legend');
  s.titles = [...t]; stats.set(s);
  return s.titles.filter(x => !before.has(x)).map(id => byId(D.missions.titles, id));
}
