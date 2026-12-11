// 사운드: data/sounds.json에 파일 경로가 있으면 그 파일을, 없으면 내장 8비트 신시사이저를 사용합니다.
import { D } from './state.js';
let ac = null, master = null, bgmGain = null, bgmTimer = null, bgmOn = true, sfxOn = true, started = false, bgmAudio = null;
try { const s = JSON.parse(localStorage.getItem('jjz_sound') || '{}'); if (s.bgm === false) bgmOn = false; if (s.sfx === false) sfxOn = false; } catch (e) { }
const save = () => { try { localStorage.setItem('jjz_sound', JSON.stringify({ bgm: bgmOn, sfx: sfxOn })); } catch (e) { } };
function ctx() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(f, t0, dur, type = 'square', vol = 0.15, dest, slide) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(t0, dur, vol = 0.2, hp = 800) {
  const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = ac.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(master); s.start(t0);
}
const N = n => 440 * Math.pow(2, (n - 69) / 12);
const SFX = {
  click: t => tone(880, t, 0.06, 'square', 0.08),
  pick: t => { tone(660, t, 0.07, 'square', 0.09); tone(990, t + 0.05, 0.08, 'square', 0.08); },
  place: t => tone(520, t, 0.12, 'triangle', 0.25, null, 260),
  pipe: t => tone(400 + Math.random() * 200, t, 0.06, 'sine', 0.12, null, 300),
  ding: t => { [N(84), N(88), N(91), N(96)].forEach((f, i) => tone(f, t + i * 0.09, 0.6, 'triangle', 0.18)); },
  result: t => { [72, 76, 79, 84, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.11, 0.25, 'square', 0.1)); tone(N(88), t + 0.7, 0.6, 'square', 0.12); },
  mission: t => { [84, 88, 91, 96, 100].forEach((n, i) => tone(N(n), t + i * 0.06, 0.2, 'square', 0.07)); },
  blow: t => noise(t, 0.35, 0.25, 1500),
  pop: t => { noise(t, 0.12, 0.25, 2500); tone(1200, t, 0.1, 'square', 0.05, null, 300); },
  oops: t => { tone(330, t, 0.15, 'square', 0.1, null, 220); },
  birthday: t => { const m = [[67,.75],[67,.25],[69,1],[67,1],[72,1],[71,2],[67,.75],[67,.25],[69,1],[67,1],[74,1],[72,2]]; let x = t; for (const [n, d] of m) { tone(N(n), x, d * 0.3, 'square', 0.08); tone(N(n - 12), x, d * 0.3, 'triangle', 0.08); x += d * 0.32; } },
  mix: t => tone(200 + Math.random() * 80, t, 0.05, 'triangle', 0.08)
};
const fileCache = {};
export function sfx(name) {
  if (!sfxOn) return;
  const file = D.sounds && D.sounds[name];
  if (file) { try { const a = fileCache[name] || (fileCache[name] = new Audio(file)); a.currentTime = 0; a.play().catch(() => { }); } catch (e) { } return; }
  if (!ctx() || !SFX[name]) return; SFX[name](ac.currentTime + 0.01);
}
// 배경음악: 직접 작곡한 짧은 반복 멜로디 (C장조, 120bpm)
const MEL = [76, 79, 84, 79, 81, 79, 76, 72, 74, 76, 77, 74, 72, 0, 67, 0, 76, 79, 84, 86, 88, 86, 84, 81, 79, 81, 79, 76, 72, 0, 0, 0];
const BASS = [48, 55, 52, 55, 53, 57, 55, 59, 48, 55, 52, 55, 53, 55, 48, 43];
let step = 0, nextT = 0;
function schedule() {
  const spb = 0.25; // 8분음표
  while (nextT < ac.currentTime + 0.3) {
    const m = MEL[step % MEL.length]; if (m) tone(N(m), nextT, spb * 0.9, 'square', 0.045, bgmGain);
    if (step % 2 === 0) { const b = BASS[(step / 2) % BASS.length]; tone(N(b), nextT, spb * 1.6, 'triangle', 0.12, bgmGain); }
    if (step % 4 === 2) tone(N(96), nextT, 0.03, 'square', 0.015, bgmGain);
    nextT += spb; step++;
  }
}
export function startBgm() {
  started = true; if (!bgmOn) return;
  if (D.sounds && D.sounds.bgm) { if (!bgmAudio) { bgmAudio = new Audio(D.sounds.bgm); bgmAudio.loop = true; bgmAudio.volume = 0.5; } bgmAudio.play().catch(() => { }); return; }
  if (!ctx() || bgmTimer) return;
  bgmGain = ac.createGain(); bgmGain.gain.value = 0.6; bgmGain.connect(master);
  nextT = ac.currentTime + 0.1; bgmTimer = setInterval(schedule, 100);
}
export function stopBgm() { if (bgmAudio) bgmAudio.pause(); if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; if (bgmGain) { bgmGain.gain.setTargetAtTime(0, ac.currentTime, 0.05); bgmGain = null; } } }
export function setBgm(v) { bgmOn = v; save(); if (v && started) startBgm(); else stopBgm(); }
export function setSfx(v) { sfxOn = v; save(); }
export const soundState = () => ({ bgm: bgmOn, sfx: sfxOn });
export function unlock() { ctx(); }
