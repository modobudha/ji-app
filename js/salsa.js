// Salsa: pasos 1-2-3 / 5-6-7. Bachata: 1-2-3 y toque / 5-6-7 y toque. Canta la figura siguiente en el 5, para prepararla.
import { state } from './core.js';

let ctx, timer, next, beat, phrase, lock;
export const config = () => state[state.dance];
export const figureList = () => (state.dance === 'bachata' ? state.figuresBachata : state.figures);
export const playing = () => Boolean(timer);

function click(at, freq) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.5, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + 0.08);
}

function say(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-ES';
  u.rate = 1.15;
  speechSynthesis.speak(u);
}

function tick() {
  while (next < ctx.currentTime + 0.12) {
    const n = beat % 8; // 0..7
    const rest = n === 3 || n === 7;
    const bachata = state.dance === 'bachata';
    // En salsa el 4 y el 8 son pausa; en bachata son el toque de cadera y suenan distinto.
    if (!rest || bachata) click(next, rest ? 500 : n === 0 ? 1320 : 880);
    const callNow = n === 4 && config().every > 0 && phrase % config().every === config().every - 1;
    const figures = figureList().filter((f) => f.on);
    const figure = callNow && figures.length ? figures[Math.floor(Math.random() * figures.length)].name : null;
    setTimeout(() => {
      if (!timer) return;
      const el = document.getElementById('beat');
      if (el) el.textContent = rest && !bachata ? '·' : String(n + 1);
      if (figure) {
        say(figure);
        const f = document.getElementById('figure');
        if (f) f.textContent = figure;
      }
    }, Math.max(0, (next - ctx.currentTime) * 1000));
    if (n === 7) phrase++;
    beat++;
    next += 60 / config().bpm;
  }
}

export function start() {
  ctx ||= new AudioContext();
  ctx.resume();
  say('Vamos'); // iPhone solo deja hablar si la primera frase sale de un toque
  beat = 0;
  phrase = 0;
  next = ctx.currentTime + 0.2;
  timer = setInterval(tick, 25);
  navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {});
}

export function stop() {
  clearInterval(timer);
  timer = null;
  lock?.release().catch(() => {});
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
