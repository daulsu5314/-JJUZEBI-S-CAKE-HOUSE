// 공유 상태: 데이터(D), 이미지 캐시(IMG), 게임 진행 상태(G)
export const D = {};
export const IMG = {};
export const G = {
  mode: 'free',        // 'free' | 'order'
  order: null,         // 주문 모드의 주문서
  baked: null,         // 굽기 결과 { temp, quality }
  pack: null,          // 포장 정보
  nickname: '',
  theme: 'sky',
  frame: 'sky',
  result: null,        // 평가 결과
  flags: {},           // 히든 이벤트 플래그
  actions: 0,          // 정성 점수용 편집 횟수
  editingId: null      // 도감에서 수정 중인 케이크 id
};

export function newCake() {
  return {
    cake: { shape: 'round', tiers: 1, size: 'm', flavor: 'vanilla', creamTop: 'white', creamSide: 'white', twoTone: false, drip: 'none', border: false, bottomBorder: false },
    objects: [],
    strokes: []
  };
}
export const W = { st: newCake() }; // 현재 작업 중인 케이크

export function byId(list, id) { return list.find(x => x.id === id); }
let _items = null, _map = null;
export function allItems() {
  if (_items) return _items;
  _items = []; _map = {};
  for (const c of D.toppings.categories) for (const it of c.items) { const x = { ...it, cat: c.id, tags: it.tags || [] }; _items.push(x); _map[x.id] = x; }
  return _items;
}
export function itemById(id) { allItems(); return _map[id]; }
