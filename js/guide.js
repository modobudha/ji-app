// Guía de la app: bocadillos que señalan cada botón, la primera vez y cuando toque el «?».
import { state, save, h } from './core.js';

// Cada paso: [elemento que señala (o null), título, texto]
const TOUR = [
  ['.skybox', 'El dibujo de arriba', 'Cambia con el tiempo de hoy: sol, nubes o lluvia. Los días de guardia sale tu casco.'],
  ['.stage-link', 'Tu semana', 'Si hoy puedes salir y a qué hora. Cada monte es un día: cuanto más alto, mejor. El casco es guardia y la bandera, una salida apuntada. Tócalo para ver el detalle.'],
  ['.d-semana', 'Salir en bici', 'Abre Strava para grabar tu salida.'],
  ['.d-tiempo', 'El tiempo', 'Qué días y a qué horas conviene salir.'],
  ['.d-calendario', 'Guardias', 'Empieza por aquí: con tus guardias la app sabe cuándo estás libre.'],
  ['.d-bici', 'La bici', 'Tu carnet, tus salidas y las revisiones.'],
  ['.d-compra', 'Compra', 'La lista, dictada o escrita.'],
  ['.d-cocina', 'Cocina', 'El audio de ama convertido en pasos.'],
  ['.d-baile', 'Baile', 'Para practicar salsa y bachata.'],
  ['.d-casa', 'Casa', 'Tareas, recetas y fotos.'],
  ['.d-pide', 'Pídele a tu hijo', 'Si algo falla o quieres un cambio, escríbelo aquí.'],
  ['#talk', 'Dime qué apunto', 'Toca y di de una vez la compra, tareas, guardias o planes. Lo revisas y confirmas.'],
  ['header a[href="#ajustes"]', 'Ajustes', 'Desde dónde sales, cuánto dura tu salida, Strava y la copia de tus datos.'],
  ['#help', 'Si te pierdes', 'Toca el interrogante cuando quieras. Dentro de cada apartado hay botones abajo para saltar de uno a otro.'],
];

export const HELP = {
  apunta: ['Dime qué apunto', [
    ['.big-mic', 'Toca, di todo seguido y toca «He terminado».'],
    ['#say', 'O escríbelo, si prefieres.'],
    [null, 'Sale la lista por apartados. Corrígela o quita lo que sobre, y toca «Confirmar». Antes no se guarda nada.'],
  ]],
  grabar: ['Salir en bici', [
    ['#main .go', 'Toca aquí y se abre Strava. Allí pulsa empezar; puedes bloquear el móvil.'],
    ['#main a[href="#bici"]', 'Al volver, aquí ves tus salidas si has conectado Strava.'],
  ]],
  semana: ['El tiempo', [
    ['#from', 'Elige desde dónde sales: Bilbao u otro sitio.'],
    ['.day', 'Cada tarjeta es un día, con la mejor hora. «Me lo apunto» guarda la salida y «Este día no» la descarta.'],
    ['.day details summary', 'Para poner otra hora u otro sitio.'],
  ]],
  calendario: ['Guardias', [
    ['[data-k="paint"]', 'Toca aquí y después cada día que tengas guardia. Termina con «Hecho».'],
    ['.cell.today', 'Sin ese modo, toca un día para ver sus opciones.'],
    ['#main .panel', 'Aquí marcas guardia o si estás ocupado, y puedes repetir una guardia cada tantos días.'],
  ]],
  bici: ['La bici', [
    ['.carnet', 'Tu carnet. Debajo, en «Editar mis datos», pon peso y altura.'],
    ['.due button', 'Toca «Hecho» cuando hagas una revisión. Puedes añadir las tuyas.'],
  ]],
  compra: ['La compra', [
    ['#store', 'Elige en qué supermercado compras.'],
    ['[data-k="mic"]', 'Toca y di lo que falta.'],
    ['#buy', 'O escríbelo y pulsa «Apuntar».'],
    [null, 'En la tienda ve tachando: así aprende el orden de los pasillos. Al acabar, «Terminar la compra».'],
  ]],
  cocina: ['Cocina', [
    [null, '1. Entra en WhatsApp y mantén pulsado el audio de ama.'],
    [null, '2. Toca Compartir y elige J.bizi. Si no la ves, busca en «Más».'],
    [null, '3. Los pasos salen solos. Para guardar la receta, «Guardar en Recetas».'],
    ['label[for="aud"]', 'También puedes elegir aquí un audio guardado.'],
  ]],
  casa: ['Casa', [
    ['[data-k="t-tareas"]', 'Apunta cada cuántos días toca algo y marca «Hecho».'],
    ['[data-k="t-recetas"]', 'Tus recetas y las que guardes desde Cocina.'],
    ['[data-k="t-fotos"]', 'Fotos de rutas, obras, postres o bailes.'],
  ]],
  salsa: ['Baile', [
    ['#main .tabs', 'Elige salsa o bachata.'],
    ['#play', 'Cuenta los tiempos y canta figuras.'],
    ['#bpm', 'Aquí cambias la velocidad.'],
    ['#fig-name', 'Pon los nombres de vuestras figuras.'],
  ]],
  pide: ['Pídele a tu hijo', [
    ['#m-subject', 'Pon un asunto.'],
    ['#m-body', 'Cuenta qué falla o qué quieres añadir.'],
    ['#main form .primary', 'Toca «Enviar». Sale desde la app, sin abrir tu correo.'],
  ]],
  ajustes: ['Ajustes', [
    ['#hours', 'Cuánto suele durar tu salida.'],
    ['#main details summary', 'Aquí se conecta Strava y, debajo, la clave para entender los audios.'],
    ['label[for="imp"]', 'Antes de cambiar de móvil guarda una copia; en el nuevo, recupérala aquí.'],
  ]],
};

export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const box = h('dialog', { class: 'bubble', 'aria-labelledby': 'g-title' });
let lit = null;
const light = (el) => { lit?.classList.remove('lit'); lit = el || null; lit?.classList.add('lit'); };
box.addEventListener('close', () => { light(null); window.scrollTo(0, 0); });
const close = () => box.close();

/** Coloca el bocadillo junto al elemento, con la flecha apuntándole. */
function place() {
  let r = lit?.getBoundingClientRect();
  const gap = 16;
  const { offsetWidth: w, offsetHeight: high } = box;
  // Si no cabe ni encima ni debajo, se sube lo señalado (bajo la cabecera) para dejar sitio.
  if (r && r.top < high + gap + 8 && r.bottom + gap + high + 8 > innerHeight) {
    scrollBy(0, r.top - (document.querySelector('header')?.offsetHeight || 0) - 8);
    r = lit.getBoundingClientRect();
  }
  const left = (document.documentElement.clientWidth - w) / 2;
  box.classList.remove('below', 'above');
  let top = (innerHeight - high) / 2;
  if (r) {
    const below = r.top + r.height / 2 < innerHeight / 2;
    const wanted = below ? r.bottom + gap : r.top - high - gap;
    top = Math.max(8, Math.min(wanted, innerHeight - high - 8));
    if (top === wanted) box.classList.add(below ? 'below' : 'above');
    box.style.setProperty('--arrow', `${Math.max(20, Math.min(r.left + r.width / 2 - left, w - 20))}px`);
  }
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

function show(title, body, buttons, target) {
  if (!box.isConnected) document.body.append(box);
  const el = target && document.querySelector(target);
  light(el?.getClientRects().length ? el : null);
  lit?.scrollIntoView({ block: 'center' });
  box.replaceChildren(h('h2', { id: 'g-title' }, title), ...body, h('div', { class: 'actions' }, buttons));
  if (!box.open) box.showModal();
  place();
  box.querySelector('.primary')?.focus({ preventScroll: true });
}

function walk(steps, i) {
  const [target, title, text] = steps[i];
  const last = i === steps.length - 1;
  show(title, [h('p', null, text), h('p', { class: 'muted' }, `${i + 1} de ${steps.length}`)], [
    h('button', { class: 'primary', onclick: () => (last ? close() : walk(steps, i + 1)) }, last ? 'Entendido' : 'Siguiente'),
    !last && h('button', { class: 'ghost', onclick: close }, 'Saltar'),
  ], target);
}

export function tour() {
  state.tour = true;
  save();
  walk(TOUR, 0);
}

export function explain(view) {
  const [title, steps] = HELP[view];
  (state.seen ||= {})[view] = true;
  save();
  walk(steps.map(([target, text]) => [target, title, text]), 0);
}

/** El «?»: en la portada se elige qué explicar; dentro, se explica ese apartado. */
export function help(view) {
  if (HELP[view]) return explain(view);
  show('¿Qué te explico?', [h('div', { class: 'choices' },
    h('button', { class: 'primary wide', onclick: tour }, 'Toda la app'),
    Object.entries(HELP).map(([k, [title]]) => h('button', {
      class: 'wide',
      onclick: () => { close(); addEventListener('rendered', () => explain(k), { once: true }); location.hash = k; },
    }, title)))], h('button', { class: 'ghost', onclick: close }, 'Cerrar'));
}

/** Sola, solo en la app instalada y solo la primera vez. */
export function firstTime(view) {
  if (!installed() || document.querySelector('dialog[open]')) return;
  if (view === 'inicio') { if (!state.tour) tour(); } else if (HELP[view] && !state.seen?.[view]) explain(view);
}

addEventListener('hashchange', () => { if (box.open) close(); });
