// Casa (tareas, recetas, fotos), Salsa y Ajustes.
import { checkBackup } from './logic.js';
import { state, save, replaceState, photos, shrink, h, toast, download, newId, today, BILBAO } from './core.js';
import { periodic, placePicker } from './view-bici.js';
import * as strava from './strava.js';
import * as salsa from './salsa.js';
import { sessions } from './view-sesiones.js';

let render = () => {};
export const setRender = (f) => { render = f; };
const change = () => { save(); render(); };

async function addPhoto(file, extra = {}) {
  const p = { id: newId(), data: await shrink(file), caption: '', date: today(), album: true, ...extra };
  await photos.put(p);
  return p;
}

/* ---------- Recetas ---------- */
let editing = null;

function recipeForm(r) {
  const f = {
    name: h('input', { id: 'r-name', required: true, value: r.name, maxlength: 80 }),
    ingredients: h('textarea', { id: 'r-ing', rows: 6, value: r.ingredients }),
    steps: h('textarea', { id: 'r-steps', rows: 8, value: r.steps }),
    file: h('input', { id: 'r-photo', type: 'file', accept: 'image/*' }),
  };
  return h('form', {
    class: 'panel',
    onsubmit: async (e) => {
      e.preventDefault();
      try {
        Object.assign(r, { name: f.name.value.trim(), ingredients: f.ingredients.value, steps: f.steps.value, example: false });
        if (f.file.files[0]) {
          if (r.photo) await photos.del(r.photo);
          r.photo = (await addPhoto(f.file.files[0], { album: false })).id;
        }
        if (!state.recipes.includes(r)) state.recipes.unshift(r);
        editing = null;
        change();
      } catch { toast('No he podido leer esa foto.'); }
    },
  }, h('label', { for: 'r-name' }, 'Nombre'), f.name, h('label', { for: 'r-ing' }, 'Ingredientes'), f.ingredients,
  h('label', { for: 'r-steps' }, 'Pasos'), f.steps, h('label', { for: 'r-photo' }, 'Foto'), f.file,
  h('div', { class: 'actions' }, h('button', { class: 'primary' }, 'Guardar receta'),
    h('button', { type: 'button', class: 'ghost', onclick: () => { editing = null; render(); } }, 'Cancelar')));
}

async function recetas() {
  const list = await Promise.all(state.recipes.map(async (r) => {
    if (editing === r.id) return recipeForm(r);
    const img = r.photo && await photos.get(r.photo);
    return h('details', { class: 'panel' }, h('summary', null, r.name, r.example && h('small', null, ' (de ejemplo)')),
      img && h('img', { src: img.data, alt: r.name }),
      h('h4', null, 'Ingredientes'), h('p', { class: 'pre' }, r.ingredients),
      h('h4', null, 'Pasos'), h('p', { class: 'pre' }, r.steps),
      h('div', { class: 'actions' }, h('button', { onclick: () => { editing = r.id; render(); } }, 'Editar'),
        h('button', { class: 'ghost', onclick: async () => { if (!confirm(`¿Borrar la receta "${r.name}"?`)) return; if (r.photo) await photos.del(r.photo); state.recipes.splice(state.recipes.indexOf(r), 1); change(); } }, 'Borrar')));
  }));
  return [
    editing === 'new' ? recipeForm({ id: newId(), name: '', ingredients: '', steps: '', photo: null })
      : h('button', { class: 'primary wide', onclick: () => { editing = 'new'; render(); } }, 'Apuntar una receta'),
    list,
  ];
}

/* ---------- Fotos ---------- */
async function album() {
  const all = (await photos.all()).filter((p) => p.album).sort((a, b) => b.id.localeCompare(a.id));
  const input = h('input', {
    id: 'ph', type: 'file', accept: 'image/*', multiple: true, class: 'sr',
    onchange: async () => {
      let bad = 0;
      for (const file of input.files) await addPhoto(file).catch(() => bad++);
      if (bad) toast(`${bad} ${bad === 1 ? 'foto no se ha' : 'fotos no se han'} podido guardar.`);
      render();
    },
  });
  return [
    h('label', { class: 'button primary wide', for: 'ph' }, 'Añadir fotos'), input,
    all.length === 0 && h('p', { class: 'muted' }, 'Aquí puedes guardar rutas, obras en casa, postres o bailes. Se quedan en este móvil.'),
    h('div', { class: 'album' }, all.map((p) => h('figure', null,
      h('img', { src: p.data, alt: p.caption || `Foto del ${p.date}`, loading: 'lazy' }),
      h('input', { 'aria-label': 'Pie de foto', placeholder: 'Escribe algo…', value: p.caption, maxlength: 120, onchange: (e) => { p.caption = e.target.value; photos.put(p); } }),
      h('button', { class: 'ghost', onclick: async () => { if (confirm('¿Borrar esta foto de la app?')) { await photos.del(p.id); render(); } } }, 'Borrar')))),
  ];
}

/* ---------- Casa ---------- */
let tab = 'tareas';
export const openTab = (t) => { tab = t; };
export async function casa() {
  const tabs = [['tareas', 'Tareas'], ['recetas', 'Recetas'], ['fotos', 'Fotos']];
  const body = tab === 'recetas' ? await recetas() : tab === 'fotos' ? await album()
    : periodic(state.tasks, null, { byKm: false, empty: 'Apunta lo que se te suele pasar: cada cuántos días y listo.' });
  return [
    h('h2', null, 'Casa'),
    h('div', { class: 'seg tabs', role: 'group', 'aria-label': 'Apartado' },
      tabs.map(([k, t]) => h('button', { 'aria-pressed': String(tab === k), 'data-k': `t-${k}`, onclick: () => { tab = k; editing = null; render(); } }, t))),
    h('p', { class: 'lead' }, 'Tareas, recetas y fotos de casa.'),
    body,
  ];
}

/* ---------- Salsa ---------- */
export function salsaView() {
  const cfg = salsa.config();
  const figures = salsa.figureList();
  const bachata = state.dance === 'bachata';
  const bpm = h('input', { id: 'bpm', type: 'range', min: bachata ? 100 : 120, max: bachata ? 160 : 210, step: 5, value: cfg.bpm, oninput: () => { cfg.bpm = Number(bpm.value); out.textContent = `${bpm.value} pulsos por minuto`; save(); } });
  const out = h('output', { for: 'bpm' }, `${cfg.bpm} pulsos por minuto`);
  const every = h('select', { id: 'fig-every', onchange: (e) => { cfg.every = Number(e.target.value); save(); } },
    [[2, 'Cada 2 ochos'], [4, 'Cada 4 ochos'], [8, 'Cada 8 ochos'], [0, 'No cantar figuras']].map(([v, t]) => h('option', { value: v }, t)));
  every.value = cfg.every;
  const name = h('input', { id: 'fig-name', required: true, maxlength: 60 });
  return [
    h('h2', null, 'Baile'),
    h('div', { class: 'seg tabs', role: 'group', 'aria-label': 'Baile' },
      [['salsa', 'Salsa'], ['bachata', 'Bachata']].map(([k, t]) => h('button', { 'aria-pressed': String(state.dance === k), 'data-k': `d-${k}`, onclick: () => { salsa.stop(); state.dance = k; change(); } }, t))),
    h('section', { class: 'panel stage' },
      h('p', { id: 'beat', class: 'beat', 'aria-hidden': 'true' }, '1'),
      h('p', { id: 'figure', class: 'figure', 'aria-live': 'polite' }, salsa.playing() ? 'Escucha…' : 'Pulsa Empezar'),
      h('button', { class: 'primary wide', id: 'play', onclick: () => { salsa.playing() ? salsa.stop() : salsa.start(); render(); } }, salsa.playing() ? 'Parar' : 'Empezar'),
      h('label', { for: 'bpm' }, 'Velocidad'), bpm, out,
      h('label', { for: 'fig-every' }, 'Figuras'), every),
    h('h3', null, 'Vuestras figuras'),
    h('p', { class: 'muted' }, 'Las que vienen son nombres habituales: cambiadlas por las de vuestras clases. Solo canta las marcadas.'),
    h('ul', { class: 'list' }, figures.map((f) => h('li', null, h('details', null,
      h('summary', null, f.name, !f.on && h('small', null, ' (no se canta)')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.on, 'data-k': `f-${f.id}`, onchange: (e) => { f.on = e.target.checked; change(); } }), 'Cantarla'),
      h('label', { for: `n-${f.id}` }, 'Cómo se hace'),
      h('textarea', { id: `n-${f.id}`, rows: 3, value: f.notes, onchange: (e) => { f.notes = e.target.value; save(); } }),
      h('label', { for: `l-${f.id}` }, 'Enlace a un vídeo'),
      h('input', { id: `l-${f.id}`, type: 'url', value: f.link, onchange: (e) => { f.link = e.target.value.trim(); change(); } }),
      /^https?:\/\//.test(f.link) && h('p', null, h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver vídeo')),
      h('button', { class: 'ghost', onclick: () => { if (confirm(`¿Borrar "${f.name}"?`)) { figures.splice(figures.indexOf(f), 1); change(); } } }, 'Borrar'))))),
    h('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); figures.push({ id: newId(), name: name.value.trim(), on: true, notes: '', link: '' }); change(); } },
      h('label', { for: 'fig-name' }, 'Nueva figura'), name, h('button', null, 'Añadir')),
    sessions('Dance'),
  ];
}

/* ---------- Ajustes ---------- */
function stravaPanel() {
  if (strava.connected()) {
    return h('section', { class: 'panel' }, h('h3', null, 'Strava'), h('p', null, 'Conectado.'),
      h('button', { class: 'ghost', onclick: () => { if (confirm('¿Desconectar Strava de esta app?')) { strava.disconnect(); render(); } } }, 'Desconectar'));
  }
  const id = h('input', { id: 's-id', inputmode: 'numeric', required: true, value: state.strava?.id || '', autocomplete: 'off' });
  const secret = h('input', { id: 's-secret', type: 'password', required: true, value: state.strava?.secret || '', autocomplete: 'off' });
  const back = h('input', { id: 's-back', type: 'url', autocomplete: 'off' });
  const returned = new URLSearchParams(location.search).has('code') && h('div', { class: 'notice' },
    h('p', null, 'Si tienes la app instalada, copia esta dirección y pégala allí, en "Si no vuelve sola a la app".'),
    h('input', { readonly: true, value: location.href, 'aria-label': 'Dirección de vuelta de Strava' }),
    h('button', { type: 'button', onclick: () => navigator.clipboard.writeText(location.href).then(() => toast('Copiada.'), () => toast('Mantén pulsada la dirección para copiarla.')) }, 'Copiar dirección'));
  return h('section', { class: 'panel' }, h('h3', null, 'Conectar Strava'), returned,
    h('p', null, 'Se hace una sola vez y necesita tu suscripción. La app lee tus salidas y solo sube algo cuando tú lo confirmas.'),
    h('ol', null,
      h('li', null, 'Entra en ', h('a', { href: 'https://www.strava.com/settings/api', target: '_blank', rel: 'noopener' }, 'strava.com/settings/api'), ' y crea una aplicación.'),
      h('li', null, 'En "Authorization Callback Domain" pon: ', h('code', null, location.hostname)),
      h('li', null, 'Copia aquí el Client ID y el Client Secret.')),
    h('form', { onsubmit: (e) => { e.preventDefault(); strava.authorize(id.value.trim(), secret.value.trim()); } },
      h('label', { for: 's-id' }, 'Client ID'), id, h('label', { for: 's-secret' }, 'Client Secret'), secret,
      h('button', { class: 'primary' }, 'Conectar')),
    h('details', null, h('summary', null, 'Si no vuelve sola a la app'),
      h('form', { onsubmit: async (e) => { e.preventDefault(); try { await strava.finish(back.value.trim()); toast('Strava conectado.'); render(); } catch (err) { toast(err.message); } } },
        h('label', { for: 's-back' }, 'Pega la dirección a la que te ha llevado'), back, h('button', null, 'Terminar conexión'))));
}

function iaPanel() {
  const key = h('input', { id: 'g-key', type: 'password', required: true, autocomplete: 'off' });
  return h('section', { class: 'panel' }, h('h3', null, 'Cocina: entender audios (opcional)'),
    state.ia
      ? [h('p', null, 'Clave guardada en este móvil.'), h('button', { class: 'ghost', onclick: () => { if (confirm('¿Quitar la clave de IA?')) { state.ia = null; change(); } } }, 'Quitar la clave')]
      : [h('p', null, 'Opcional y gratis: con una clave de Groq la app entiende el audio y ordena la receta. El audio se envía a Groq. Sin clave se pega o dicta el texto.'),
        h('p', null, h('a', { href: 'https://console.groq.com/keys', target: '_blank', rel: 'noopener' }, 'Crear la clave gratis en Groq')),
        h('form', { onsubmit: (e) => { e.preventDefault(); state.ia = key.value.trim(); change(); toast('Clave guardada.'); } },
          h('label', { for: 'g-key' }, 'Clave'), key, h('button', { class: 'primary' }, 'Guardar clave'))]);
}

export function mePanel() {
  const field = (key, label, min, max) => {
    const input = h('input', {
      id: `me-${key}`, type: 'number', min, max, inputmode: 'decimal', step: 'any', value: state.me[key] ?? '',
      onchange: () => {
        if (!input.checkValidity()) return toast(`${label}: entre ${min} y ${max}.`);
        state.me[key] = input.value ? Number(input.value) : null;
        save();
        toast('Guardado.');
      },
    });
    return [h('label', { for: `me-${key}` }, label), input];
  };
  return h('section', { class: 'panel' }, h('h3', null, 'Tus datos'),
    h('p', { class: 'muted' }, 'Se quedan en este móvil. Con el peso se calcula cuánto gastas en cada salida.'),
    field('weight', 'Peso (kg)', 35, 200), field('height', 'Altura (cm)', 120, 220), field('age', 'Edad', 10, 100), field('bikeKg', 'Peso de la bici (kg)', 5, 30));
}

async function exportBackup() {
  const { strava: _, ia: __, ...rest } = state;
  download(`copia-aita-${today()}.json`, 'application/json', JSON.stringify({ app: 'aita-bici', v: 1, state: rest, photos: await photos.all() }));
}

const fold = (title, panel, open) => h('details', { open }, h('summary', null, title), panel);

export function ajustes() {
  const file = h('input', {
    id: 'imp', type: 'file', accept: 'application/json,.json', class: 'sr',
    onchange: async () => {
      try {
        const { state: next, photos: list } = checkBackup(JSON.parse(await file.files[0].text()));
        if (!confirm('Se sustituirán los datos de este móvil por los de la copia. ¿Seguir?')) return;
        await photos.clear();
        for (const p of list) await photos.put(p);
        replaceState(next);
        toast('Copia recuperada.');
        location.hash = '#semana';
      } catch (e) { toast(e instanceof SyntaxError ? 'El archivo está dañado.' : e.message); }
    },
  });
  const hours = h('select', { id: 'hours', onchange: (e) => { state.hours = Number(e.target.value); change(); } },
    [1, 2, 3, 4, 5, 6].map((n) => h('option', { value: n }, `${n} h`)));
  hours.value = state.hours;
  return [
    h('h2', null, 'Ajustes'),
    h('section', { class: 'panel' }, h('h3', null, 'Tus salidas'),
      h('label', { for: 'hours' }, 'Cuánto suele durar una salida'), hours,
      h('p', null, `Sales normalmente desde ${state.place.name}.`, state.place.name !== BILBAO.name && h('button', { class: 'ghost', onclick: () => { state.place = BILBAO; change(); } }, 'Volver a Bilbao')),
      placePicker((p) => { state.place = p; change(); toast(`Salida habitual: ${p.name}.`); }, 'home')),
    h('a', { class: 'button wide', href: '#pide' }, 'Pídele a tu hijo'),
    fold('Strava', stravaPanel(), new URLSearchParams(location.search).has('code')),
    fold('Audios de Cocina (opcional)', iaPanel()),
    h('p', null, 'Tu peso y altura se cambian en ', h('a', { href: '#bici' }, 'tu carnet'), '.'),
    h('section', { class: 'panel' }, h('h3', null, 'Cambiar de móvil'),
      h('p', null, 'Guarda una copia y recupérala en el móvil nuevo. Strava y la clave de IA hay que ponerlos otra vez.'),
      h('div', { class: 'actions' }, h('button', { onclick: exportBackup }, 'Guardar copia'), h('label', { class: 'button', for: 'imp' }, 'Recuperar copia'), file)),
    !matchMedia('(display-mode: standalone)').matches && h('section', { class: 'panel' }, h('h3', null, 'Instalar en el móvil'),
      h('p', null, 'Android (Chrome): menú de tres puntos, "Añadir a pantalla de inicio".'),
      h('p', null, 'iPhone (Safari): botón de compartir, "Añadir a pantalla de inicio". Instálala primero y recupera la copia desde el icono.')),
  ];
}
