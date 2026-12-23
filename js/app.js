import { state, save, h, toast } from './core.js';
import * as bici from './view-bici.js';
import * as casa from './view-casa.js';
import * as compra from './view-compra.js';
import * as cocina from './view-cocina.js';
import * as portada from './view-inicio.js';
import * as strava from './strava.js';
import * as grabar from './view-grabar.js';
import * as carnet from './view-carnet.js';
import * as sesiones from './view-sesiones.js';
import * as salsa from './salsa.js';
import * as guide from './guide.js';
import * as apunta from './view-apunta.js';
import { pide } from './view-pide.js';
import { cocina as kitchen } from './view-cocina.js';

const views = {
  inicio: portada.inicio, grabar: grabar.grabar, semana: bici.semana, calendario: bici.calendario, bici: bici.bici,
  compra: compra.compra, casa: casa.casa, salsa: casa.salsaView, ajustes: casa.ajustes, pide, cocina: kitchen, apunta: apunta.apunta,
};
// Una frase bajo el título de cada apartado.
const LEADS = {
  apunta: 'Di todo de una vez: compra, tareas, guardias, planes o salidas.',
  cocina: 'Pasa el audio de ama a pasos para cocinar.',
  pide: 'Escribe qué falla o qué quieres añadir, y le llega a su correo.',
  grabar: 'Aquí empiezas tu salida; Strava la graba.',
  semana: 'Mira qué días y a qué horas conviene salir.',
  calendario: 'Apunta tus guardias y planes para ver cuándo estás libre.',
  bici: 'Tus kilómetros, salidas y revisiones.',
  compra: 'Dicta o escribe la lista y táchala en la tienda.',
  salsa: 'Salsa y bachata para practicar.',
};
const main = document.getElementById('main');
let turn = 0;
let shown = '';

const route = () => (views[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio');

async function render() {
  const name = route();
  const mine = ++turn;
  document.body.dataset.view = name;
  if (name !== 'apunta') apunta.cancel();
  if (name !== 'salsa' && salsa.playing()) salsa.stop();
  document.querySelectorAll('body > nav a, header a').forEach((a) => a.hash === `#${name}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (name !== shown) main.replaceChildren(h('p', { class: 'muted' }, 'Cargando…'));
  let nodes;
  try { nodes = await views[name](); }
  catch (e) { console.error(e); nodes = [h('p', { class: 'notice' }, 'Algo ha fallado al abrir esta pantalla. Cierra la app y vuelve a entrar.')]; }
  if (mine !== turn) return;
  const key = document.activeElement?.dataset?.k;
  const open = name === shown ? [...main.querySelectorAll('details')].map((d) => d.open) : [];
  // Ilustración del apartado, con su color.
  const art = !['inicio', 'ajustes', 'pide', 'apunta'].includes(name) && h('div', { class: `art art-${name}`, 'aria-hidden': 'true' }, h('i'));
  main.replaceChildren(...[art, ...nodes].flat(Infinity).filter(Boolean));
  if (LEADS[name]) main.querySelector('h2')?.after(h('p', { class: 'lead' }, LEADS[name]));
  main.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
  if (key) main.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  const entered = name !== shown;
  if (entered) { window.scrollTo(0, 0); shown = name; }
  dispatchEvent(new Event('rendered'));
  // La guía va después de la felicitación.
  if (entered && state.welcomed) guide.firstTime(name);
}

// El enlace de salto no debe cambiar de pantalla.
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
bici.setRender(render);
casa.setRender(render);
compra.setRender(render);
cocina.setRender(render);
portada.setRender(render);
sesiones.setRender(render);
grabar.setRender(render);
apunta.setRender(render);
carnet.setRender(render);
window.addEventListener('hashchange', render);
document.getElementById('help').addEventListener('click', () => guide.help(route()));

function welcome() {
  if (state.welcomed) return;
  const d = document.getElementById('welcome');
  d.addEventListener('close', () => { state.welcomed = true; save(); guide.firstTime(route()); });
  d.showModal();
}

async function boot() {
  const q = new URLSearchParams(location.search);
  if (q.has('code') || q.has('error')) {
    try {
      await strava.finish(location.href);
      toast('Strava conectado.');
      history.replaceState(null, '', `${location.pathname}#bici`);
    } catch (e) {
      // Se conserva la dirección: en iPhone hay que copiarla y pegarla en la app instalada.
      toast(e.message);
      location.hash = '#ajustes';
    }
  }
  // Llega desde "Compartir" en WhatsApp.
  if (q.has('compartido')) {
    cocina.arrived();
    // Ya sabe compartir: que la ayuda no tape los pasos.
    (state.seen ||= {}).cocina = true;
    history.replaceState(null, '', `${location.pathname}#cocina`);
  }
  await render();
  welcome();
  strava.sync().then((updated) => updated && render(), (e) => toast(e.message));
  if ('serviceWorker' in navigator) {
    // Una versión nueva entra sola: se busca al volver a la app y se recarga al activarse.
    const had = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); }, { once: true });
    navigator.serviceWorker.register('sw.js').then((reg) => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
  }
  navigator.storage?.persist?.();
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && ['inicio', 'semana'].includes(route())) render(); });
boot();
