// «Dime qué apunto»: habla o escribe, revisa la lista y confirma. Nada se guarda antes.
import { organise } from './dictate.js';
import { transcribe, audioMime } from './cocina.js';
import { state, save, h, toast, today, newId } from './core.js';
import { addToList } from './view-compra.js';
import { send, KEY, SENDERS } from './view-pide.js';

let render = () => {};
export const setRender = (f) => { render = f; };

let recorder = null;
let busy = false;
let heard = '';

/** Si se va de la pantalla mientras graba, se suelta el micrófono y no se envía nada. */
export function cancel() {
  if (!recorder) return;
  recorder.onstop = null;
  recorder.stream.getTracks().forEach((t) => t.stop());
  if (recorder.state !== 'inactive') recorder.stop();
  recorder = null;
}

async function work(source) {
  busy = true;
  render();
  try {
    const said = typeof source === 'string' ? source : await transcribe(source, state.ia);
    heard = said;
    const found = await organise(said, state.ia, { today: today(), hours: state.hours });
    if (!found.length) throw new Error('No he sacado nada que apuntar. Prueba a decirlo de otra forma.');
    state.pending = [...(state.pending || []), ...found];
    state.said = '';
    save();
  } catch (e) {
    toast(e.message);
    // Lo entendido no se pierde: queda en el cuadro para reintentar.
    if (heard) { state.said = heard; save(); }
  }
  busy = false;
  render();
}

async function talk() {
  if (recorder) return recorder.stop();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return toast('Da permiso al micrófono para hablar, o escríbelo.'); }
  const chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const mine = recorder;
  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    const type = audioMime('', mine.mimeType) || 'audio/webm';
    heard = '';
    work(new Blob(chunks, { type }));
  };
  recorder.start();
  // shortcut: tope de 90 s por grabación; si se le queda corto, subirlo.
  setTimeout(() => { if (recorder === mine) mine.stop(); }, 90000);
  render();
}

/* ---------- Guardar ---------- */
const day = (d) => (state.days[d] ||= {});

async function confirmAll() {
  const list = state.pending || [];
  const left = [];
  let saved = 0;
  // Las guardias primero: una salida no cabe en un día de guardia.
  for (const x of [...list].sort((a, b) => (b.tipo === 'guardia') - (a.tipo === 'guardia'))) {
    const texto = x.texto.trim();
    if (['compra', 'casa', 'mensaje'].includes(x.tipo) && !texto) continue;
    if (['guardia', 'ocupado', 'salida'].includes(x.tipo) && !x.fecha) { left.push(x); continue; }
    if (x.tipo === 'compra') { if (!addToList(texto)) { left.push(x); continue; } }
    else if (x.tipo === 'casa') state.tasks.push({ id: newId(), name: texto, everyDays: Number(x.cada) || null, everyKm: null, lastDate: null, lastKm: null });
    else if (x.tipo === 'guardia') { day(x.fecha).g = true; delete state.picks[x.fecha]; }
    else if (x.tipo === 'ocupado') day(x.fecha).busy = [...new Set([...(day(x.fecha).busy || []), ...(x.franja ? [x.franja] : ['m', 't', 'n'])])];
    else if (x.tipo === 'salida') {
      if (state.days[x.fecha]?.g || !(x.hasta > x.desde)) { left.push(x); continue; }
      state.picks[x.fecha] = { from: x.desde, to: x.hasta };
      delete day(x.fecha).skip;
    } else {
      try { await send(KEY, { email: state.email || SENDERS[0], subject: 'Sugerencia desde JI.app', message: texto }); }
      catch { left.push(x); continue; }
    }
    saved++;
  }
  state.pending = left;
  if (!left.length) heard = '';
  save();
  toast(left.length ? `Apuntado: ${saved}. Quedan ${left.length} sin apuntar: revísalas.` : `Apuntado: ${saved}.`);
  render();
}

/* ---------- La lista ---------- */
const TITLES = { compra: 'Compra', casa: 'Casa', guardia: 'Guardias', ocupado: 'Días ocupados', salida: 'Salidas en bici', mensaje: 'Para tu hijo' };

function row(x, i) {
  const field = (label, props, key, num) => h(props.rows ? 'textarea' : 'input', {
    ...props, 'aria-label': label, 'data-k': `p-${i}-${key}`, value: x[key],
    oninput: (e) => { x[key] = num ? Number(e.target.value) : e.target.value; save(); },
  });
  const pick = (label, key, options) => {
    const el = h('select', { 'aria-label': label, onchange: (e) => { x[key] = e.target.value; save(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
    el.value = x[key];
    return el;
  };
  const body = {
    compra: () => [field('Producto', {}, 'texto')],
    casa: () => [field('Tarea', {}, 'texto'), h('label', null, 'Repetir cada (días, 0 = una vez)', field('Cada cuántos días', { type: 'number', min: 0 }, 'cada', true))],
    guardia: () => [field('Día', { type: 'date' }, 'fecha')],
    ocupado: () => [field('Día', { type: 'date' }, 'fecha'), pick('Cuándo', 'franja', [['', 'Todo el día'], ['m', 'Mañana'], ['t', 'Tarde'], ['n', 'Noche']]), x.texto && h('small', null, x.texto)],
    salida: () => [field('Día', { type: 'date' }, 'fecha'), h('div', { class: 'line' }, h('label', null, 'Desde', field('Desde', { type: 'number', min: 5, max: 22 }, 'desde', true)), h('label', null, 'Hasta', field('Hasta', { type: 'number', min: 6, max: 23 }, 'hasta', true))),
      (state.days[x.fecha]?.g || state.pending.some((y) => y.tipo === 'guardia' && y.fecha === x.fecha)) && h('p', { class: 'notice' }, 'Ese día tienes guardia: no se puede apuntar salida.')],
    mensaje: () => [field('Mensaje', { rows: 3 }, 'texto')],
  }[x.tipo]();
  return h('li', { class: 'draft' }, h('div', null, body),
    h('button', { class: 'ghost', 'aria-label': 'Quitar', onclick: () => { state.pending.splice(state.pending.indexOf(x), 1); save(); render(); } }, '✕'));
}

export function apunta() {
  const list = state.pending || [];
  if (!state.ia) {
    return [h('h2', null, 'Dime qué apunto'), h('p', { class: 'notice' }, 'Para esto falta la clave de Groq. ', h('a', { href: '#ajustes' }, 'Ponerla en Ajustes'))];
  }
  const written = h('textarea', { id: 'say', rows: 3, value: state.said || '', placeholder: 'Por ejemplo: leche y huevos, colgar el cuadro y el viernes tengo guardia', oninput: (e) => { state.said = e.target.value; save(); } });
  return [
    h('h2', null, 'Dime qué apunto'),
    h('button', { class: 'primary wide big-mic', 'data-k': 'talk', disabled: busy, onclick: talk }, recorder ? 'He terminado' : 'Empezar a hablar'),
    recorder && h('p', { role: 'status' }, 'Te escucho…'),
    busy && h('p', { role: 'status' }, 'Apuntando lo que has dicho… un momento.'),
    !recorder && h('form', { onsubmit: (e) => { e.preventDefault(); const t = written.value.trim(); if (t && !busy) { heard = ''; work(t); } } },
      h('label', { for: 'say' }, 'O escríbelo'), written, h('button', { disabled: busy }, 'Preparar la lista')),
    list.length > 0 && [
      h('h3', { class: 'split' }, 'Revisa antes de confirmar'),
      heard && h('p', { class: 'muted' }, `Has dicho: «${heard}»`),
      Object.entries(TITLES).map(([tipo, title]) => {
        const mine = list.map((x, i) => [x, i]).filter(([x]) => x.tipo === tipo);
        return mine.length > 0 && [h('h3', null, title), h('ul', { class: 'list' }, mine.map(([x, i]) => row(x, i)))];
      }),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', disabled: busy, onclick: async (e) => { e.target.disabled = true; await confirmAll(); } }, 'Confirmar'),
        h('button', { class: 'ghost', onclick: () => { state.pending = []; heard = ''; save(); render(); } }, 'Descartar todo')),
    ],
  ];
}
