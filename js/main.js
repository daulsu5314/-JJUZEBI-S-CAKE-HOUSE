// 부팅: 데이터(JSON) → 이미지 미리 불러오기 → 폰트 → 게임 시작
import { D, IMG } from './state.js';
import { $, loadJSON, loadImage } from './util.js';
import { initGame } from './game.js';

const FILES = ['cake', 'toppings', 'ingredients', 'character', 'dialogues', 'themes', 'frames', 'pack', 'orders', 'missions', 'sounds'];
async function boot() {
  const bar = $('#loadBar'), txt = $('#loadTxt');
  try {
    let n = 0;
    await Promise.all(FILES.map(async f => { D[f] = await loadJSON(`data/${f}.json`); bar.style.width = (++n / FILES.length * 30) + '%'; }));
    const srcs = new Set();
    for (const c of D.toppings.categories) for (const it of c.items) srcs.add(it.src);
    for (const it of D.ingredients.items) srcs.add(it.src);
    for (const e of Object.values(D.character.expressions)) for (const k of ['src', 'body', 'tail', 'blink']) if (e[k]) srcs.add(e[k]);
    for (const s of D.pack.stickers) if (s.src) srcs.add(s.src);
    ['assets/characters/head.png', 'assets/ui/whisk.svg', 'assets/ui/chef_hat.svg', 'assets/decorations/ribbon.svg'].forEach(s => srcs.add(s));
    const list = [...srcs]; let m = 0; txt.textContent = '케이크 재료를 꺼내는 중…';
    await Promise.all(list.map(async s => { IMG[s] = await loadImage(s); bar.style.width = (30 + ++m / list.length * 60) + '%'; }));
    txt.textContent = '오븐을 데우는 중…';
    try { await Promise.race([Promise.all(['Jua', 'Gaegu', 'Yeon Sung', 'Do Hyeon', 'Hi Melody'].map(f => document.fonts.load(`40px "${f}"`, '쮸제비 HAPPY 12'))), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
    bar.style.width = '100%';
    initGame();
    setTimeout(() => $('#loading').classList.add('done'), 200);
  } catch (e) {
    console.error(e);
    txt.textContent = '불러오기에 실패했어요. 로컬 서버로 실행해 주세요 (README 참고).';
  }
}
boot();
