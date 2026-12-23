// Cocina: llega un audio (o su texto) y salen qué descongelar, qué echar y los pasos.
import { audioMime, fromText, understand, MAX_AUDIO } from './cocina.js';
import { state, save, h, toast, say, today, fmtDay, newId } from './core.js';

let render = () => {};
export const setRender = (f) => { render = f; };

// Lo pendiente se guarda hasta que salga bien, para poder reintentar. Sin prefijo aita-: sw.js borra esos.
const BOX = 'compartido';
const SLOT = './pendiente';
// Sin https (probando por la wifi) no hay caches: entonces se guarda solo mientras la app siga abierta.
let memory = null;
const stored = 'caches' in window;
const pending = async () => (stored ? (await (await caches.open(BOX)).match(SLOT)) || null : memory?.clone() || null);
const keep = async (body, type) => {
  const res = new Response(body, { headers: { 'content-type': type } });
  if (stored) await (await caches.open(BOX)).put(SLOT, res); else memory = res;
};
const drop = async () => { if (stored) await (await caches.open(BOX)).delete(SLOT); else memory = null; };

let busy = false;
// Lo que llega desde "Compartir" se procesa solo, sin más toques.
let auto = false;
export const arrived = () => { auto = true; };
let audioUrl = null;

async function cook(source) {
  if (busy) return;
  busy = true;
  render();
  try {
    const plan = state.ia ? await understand(source, state.ia) : fromText(source);
    state.cocina.plans.unshift({ ...plan, id: newId(), date: today(), ia: Boolean(state.ia), done: [] });
    state.cocina.plans.length = Math.min(state.cocina.plans.length, 10);
    save();
    await drop();
    toast('Listo.');
  } catch (e) { toast(e.message); }
  busy = false;
  render();
}

async function inbox() {
  const res = await pending();
  if (!res) {
    const file = h('input', {
      id: 'aud', type: 'file', accept: 'audio/*,.opus,.ogg,.m4a', class: 'sr',
      onchange: async () => {
        const f = file.files[0];
        const mime = f && audioMime(f.name, f.type);
        if (!mime) return toast('Eso no parece un audio.');
        await keep(f, mime);
        render();
      },
    });
    const text = h('textarea', { id: 'said', rows: 4, placeholder: 'Por ejemplo: saca el pollo del congelador…' });
    return [
      h('p', null, 'En WhatsApp, mantén pulsado su audio, toca Compartir y elige J.bizi.'),
      h('label', { class: 'button primary wide', for: 'aud' }, 'Elegir un audio'), file,
      h('form', { onsubmit: async (e) => { e.preventDefault(); if (!text.value.trim()) return; await keep(text.value, 'text/plain;charset=utf-8'); render(); } },
        h('label', { for: 'said' }, 'O pega aquí el mensaje'), text, h('button', null, 'Usar este texto')),
    ];
  }
  const type = res.headers.get('content-type') || '';
  const isText = type.startsWith('text/');
  const blob = await res.blob();
  const content = isText ? await blob.text() : null;
  const mime = isText ? null : audioMime('', type);
  const bad = !isText && (!mime ? 'Eso no parece un audio.' : blob.size > MAX_AUDIO && 'El audio es demasiado largo.');
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = isText ? null : URL.createObjectURL(blob);
  const needsKey = !isText && !state.ia;
  const source = () => (isText ? content : new Blob([blob], { type: mime }));
  if (auto) {
    auto = false;
    if (!bad && !needsKey) setTimeout(() => cook(source()));
  }
  return [h('section', { class: 'panel' },
    h('h3', null, isText ? 'Mensaje preparado' : 'Audio preparado'),
    isText ? h('p', { class: 'pre' }, content) : h('audio', { controls: true, src: audioUrl }),
    bad && h('p', { class: 'notice' }, bad),
    needsKey && h('form', { onsubmit: (e) => { e.preventDefault(); const t = e.target.elements.said.value.trim(); if (t) cook(t); } },
      h('label', { for: 'heard' }, 'Escucha y escribe o dicta lo que dice'),
      h('textarea', { id: 'heard', name: 'said', rows: 4 }),
      h('button', { class: 'primary', disabled: busy }, 'Sacar los pasos')),
    state.ia && h('p', { class: 'muted' }, 'Se enviará a Groq para entenderlo.'),
    busy && h('p', { role: 'status' }, 'Entendiendo… puede tardar un poco.'),
    h('div', { class: 'actions' },
      !bad && !needsKey && h('button', { class: 'primary', disabled: busy, onclick: () => cook(source()) }, 'Sacar los pasos'),
      h('button', { class: 'ghost', disabled: busy, onclick: async () => { await drop(); render(); } }, 'Descartar')))];
}

const bullets = (title, items, cls) => items.length > 0 && h('section', { class: cls || 'panel' }, h('h3', null, title), h('ul', null, items.map((x) => h('li', null, x))));

/** Copia la comida a Casa → Recetas, que no se borra sola. */
function keepRecipe(p) {
  const recipe = {
    id: newId(), name: p.plato, photo: null,
    ingredients: p.ingredientes.map((i) => `${i.cantidad} ${i.nombre}`.trim()).join('\n'),
    steps: [
      ...p.descongelar.map((x) => `Descongelar: ${x}`),
      ...p.pasos.map((x, i) => `${i + 1}. ${x}`),
      ...p.para_luego.map((x) => `Para más tarde: ${x}`),
      ...p.no_echar.map((x) => `Ojo: ${x}`),
    ].join('\n'),
  };
  state.recipes.unshift(recipe);
  p.saved = recipe.id;
  save();
  toast('Guardada en Casa, en Recetas.');
  render();
}

function plan(p) {
  const next = p.pasos.findIndex((_, i) => !p.done.includes(i));
  const where = (d) => (d === 'no lo ha dicho' ? '' : ` · ${d}`);
  return [
    h('h3', { class: 'split' }, p.plato),
    h('p', { class: 'muted' }, fmtDay(p.date)),
    !p.ia && h('p', { class: 'notice' }, 'Sin IA: he separado las frases y destacado lo que parece importante. Compruébalo leyendo el mensaje.'),
    bullets('Primero: descongelar', p.descongelar, 'notice'),
    bullets(p.ia ? 'No echar' : 'Ojo, lee bien esto', p.no_echar, 'panel due toca'),
    bullets(p.ia ? 'Ingredientes' : 'Ingredientes que he reconocido', p.ingredientes.map((i) => `${i.cantidad} ${i.nombre}${where(i.donde)}`.trim())),
    bullets('Para más tarde', p.para_luego),
    p.pasos.length > 0 && h('section', { class: 'panel' }, h('h3', null, 'Pasos'),
      p.pasos.map((s, i) => h('label', { class: `check${p.done.includes(i) ? ' bought' : ''}` },
        h('input', {
          type: 'checkbox', checked: p.done.includes(i), 'data-k': `p-${p.id}-${i}`,
          onchange: (e) => { p.done = e.target.checked ? [...p.done, i] : p.done.filter((x) => x !== i); save(); render(); },
        }), h('span', null, `${i + 1}. ${s}`))),
      h('button', { class: 'wide', onclick: () => say(next < 0 ? 'Ya está todo hecho.' : p.pasos[next]) }, 'Léeme el siguiente paso')),
    state.recipes.some((r) => r.id === p.saved)
      ? h('p', { class: 'muted' }, 'Guardada en Casa, en Recetas.')
      : h('button', { class: 'wide', onclick: () => keepRecipe(p) }, 'Guardar en Recetas'),
    bullets('Pregúntale a ama', p.preguntar),
    bullets('Consejos (esto no lo ha dicho ella)', p.consejos),
    p.transcripcion && h('details', null, h('summary', null, 'Lo que ha dicho'), h('p', { class: 'pre' }, p.transcripcion)),
  ];
}

export async function cocina() {
  const [last, ...older] = state.cocina.plans;
  return [
    h('h2', null, 'Cocina'),
    await inbox(),
    last && plan(last),
    older.length > 0 && h('details', null, h('summary', null, 'Comidas anteriores'),
      h('div', { class: 'actions' }, older.map((p) => h('button', {
        onclick: () => { state.cocina.plans = [p, ...state.cocina.plans.filter((x) => x !== p)]; save(); render(); },
      }, `${p.plato} (${fmtDay(p.date, { day: 'numeric', month: 'short' })})`)))),
  ];
}
