// Datos en el móvil, fotos (IndexedDB), tiempo y ayudas de interfaz.
import { iso } from './logic.js';

const KEY = 'aita-bici';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const newId = uid;
export const today = () => iso(new Date());
export const BILBAO = { name: 'Bilbao', lat: 43.263, lon: -2.935 };

const item = (name, everyDays, everyKm) => ({ id: uid(), name, everyDays, everyKm, lastDate: null, lastKm: null });

function defaults() {
  return {
    welcomed: false,
    place: BILBAO,
    hours: 3,
    me: {},
    sessions: [],
    days: {},
    picks: {},
    km: null,
    bike: [
      item('Presión de las ruedas', 7, null),
      item('Limpiar y engrasar la cadena', 21, 300),
      item('Desgaste de la cadena', 90, 1000),
      item('Pastillas o zapatas de freno', 90, 1500),
      item('Cubiertas: cortes y desgaste', 60, null),
      item('Revisión a fondo', 365, 5000),
    ],
    tasks: [],
    recipes: [
      { id: uid(), name: 'Bizcocho de yogur', example: true, photo: null,
        ingredients: '1 yogur natural (el vaso sirve de medida)\n3 huevos\n2 vasos de azúcar\n3 vasos de harina\n1 vaso de aceite suave\n1 sobre de levadura\nRalladura de 1 limón',
        steps: '1. Horno a 180 °C.\n2. Batir huevos y azúcar.\n3. Añadir yogur, aceite y ralladura.\n4. Incorporar harina y levadura tamizadas.\n5. Hornear 35–40 min. Pinchar para comprobar.' },
      { id: uid(), name: 'Arroz con leche', example: true, photo: null,
        ingredients: '1 l de leche entera\n100 g de arroz redondo\n100 g de azúcar\n1 rama de canela\nPiel de 1 limón\nCanela en polvo',
        steps: '1. Calentar la leche con la canela y el limón.\n2. Añadir el arroz y cocer a fuego bajo 40 min, removiendo.\n3. Añadir el azúcar y cocer 5 min más.\n4. Enfriar y espolvorear canela.' },
      { id: uid(), name: 'Tarta de queso al horno', example: true, photo: null,
        ingredients: '600 g de queso crema\n4 huevos\n200 g de azúcar\n300 ml de nata para montar\n1 cucharada de harina',
        steps: '1. Horno a 210 °C y molde con papel.\n2. Mezclar el queso con el azúcar.\n3. Añadir los huevos de uno en uno.\n4. Añadir nata y harina sin batir de más.\n5. Hornear 40–45 min: el centro debe temblar.\n6. Enfriar antes de desmoldar.' },
    ],
    figures: ['Dile que no', 'Enchufla', 'Vacílala', 'Exhíbela', 'Setenta', 'Sombrero', 'Adiós', 'Dame']
      .map((name) => ({ id: uid(), name, on: true, notes: '', link: '' })),
    salsa: { bpm: 160, every: 4 },
    dance: 'salsa',
    bachata: { bpm: 125, every: 4 },
    figuresBachata: ['Vuelta a la derecha', 'Vuelta a la izquierda', 'Paseo', 'Cambio de manos', 'Ola', 'Sombrero', 'Media vuelta', 'Abrazo']
      .map((name) => ({ id: uid(), name, on: true, notes: '', link: '' })),
    shop: { list: [], known: {}, route: [], trip: [] },
    cocina: { plans: [] },
    strava: null,
    ia: null,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaults(), ...JSON.parse(raw) } : defaults();
  } catch {
    // No se pisa lo que hubiera: se guarda aparte para poder recuperarlo.
    localStorage.setItem(`${KEY}-roto`, localStorage.getItem(KEY) || '');
    return defaults();
  }
}

export const state = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('No se ha podido guardar: el móvil no tiene espacio.'); }
}
export function replaceState(next) {
  Object.assign(state, defaults(), next, { strava: state.strava, ia: state.ia });
  save();
}

/* ---------- Fotos en IndexedDB ---------- */
let dbp;
const db = () => (dbp ||= new Promise((ok, ko) => {
  const r = indexedDB.open(KEY, 2);
  r.onupgradeneeded = () => {
    for (const s of ['photos']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
}));
async function tx(mode, fn) {
  const t = (await db()).transaction('photos', mode);
  const req = fn(t.objectStore('photos'));
  return new Promise((ok, ko) => { t.oncomplete = () => ok(req?.result); t.onerror = t.onabort = () => ko(t.error); });
}
export const photos = {
  all: () => tx('readonly', (s) => s.getAll()),
  get: (id) => tx('readonly', (s) => s.get(id)),
  put: (p) => tx('readwrite', (s) => s.put(p)),
  del: (id) => tx('readwrite', (s) => s.delete(id)),
  clear: () => tx('readwrite', (s) => s.clear()),
};

/** Reduce la foto a 1600 px para no llenar el móvil. */
export async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/* ---------- Tiempo (Open-Meteo) ---------- */
const WKEY = `${KEY}-tiempo`;
const cache = (() => { try { return JSON.parse(localStorage.getItem(WKEY)) || {}; } catch { return {}; } })();
const pkey = (p) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;

export async function forecast(place) {
  const k = pkey(place);
  const hit = cache[k];
  if (hit && Date.now() - hit.at < 36e5) return hit;
  const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: place.lat, longitude: place.lon, timezone: 'auto', forecast_days: 14, past_days: 1,
    hourly: 'temperature_2m,precipitation_probability,precipitation,wind_gusts_10m',
    daily: 'sunrise,sunset',
  });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    cache[k] = { at: Date.now(), data };
    for (const old of Object.keys(cache)) if (Date.now() - cache[old].at > 3 * 864e5) delete cache[old];
    try { localStorage.setItem(WKEY, JSON.stringify(cache)); } catch { /* la caché es prescindible */ }
    return cache[k];
  } catch {
    return hit ? { ...hit, stale: true } : null;
  }
}

export async function searchPlace(name) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name, count: 6, language: 'es' }),
    { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(r.status);
  return ((await r.json()).results || []).map((p) => ({
    name: p.name, detail: [p.admin1, p.country].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude,
  }));
}

/* ---------- Interfaz ---------- */
/** h('button', {class:'x', onclick}, 'texto') — el texto nunca se interpreta como HTML. */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'select' && props?.value != null) queueMicrotask(() => { el.value = props.value; });
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.classList.remove('on'), 3500);
}

export function say(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-ES';
  speechSynthesis.speak(u);
}

export function download(name, type, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const fmtDay = (s, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Intl.DateTimeFormat('es-ES', opts).format(new Date(y, m - 1, d));
  return t[0].toUpperCase() + t.slice(1);
};
