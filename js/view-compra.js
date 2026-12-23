// Lista de la compra: dictar, resolver dudas con foto y recorrer la tienda en orden.
import { SECTIONS, parse, key, lookup, learnRoute } from './compra.js';
import { state, save, h, toast, say, newId } from './core.js';

let render = () => {};
export const setRender = (f) => { render = f; };
const change = () => { save(); render(); };
const shop = () => {
  const s = state.shop;
  s.route = [...s.route.filter((x) => SECTIONS[x]), ...Object.keys(SECTIONS).filter((x) => !s.route.includes(x))];
  s.store ||= STORES[0];
  s.stores ||= [];
  s.routes ||= {};
  return s;
};

/** Cada tienda guarda su recorrido; `route` es siempre el de la elegida. */
function useStore(name) {
  const s = shop();
  s.routes[s.store] = s.route;
  s.store = name;
  s.route = s.routes[name] || [];
  s.trip = [];
  adding = false;
  change();
}

let adding = false;
function storePicker(s) {
  const select = h('select', {
    id: 'store', 'data-k': 'store',
    onchange: (e) => { if (e.target.value) return useStore(e.target.value); adding = true; render(); },
  }, [...STORES, ...s.stores].map((n) => h('option', { value: n }, n)), h('option', { value: '' }, 'Añadir otro…'));
  select.value = adding ? '' : s.store;
  const name = h('input', { id: 'new-store', required: true, maxlength: 60 });
  return [h('label', { for: 'store' }, 'Dónde compras'), select,
    adding && h('form', {
      class: 'line',
      onsubmit: (e) => {
        e.preventDefault();
        const n = name.value.trim();
        if (!n) return;
        adding = false;
        if (![...STORES, ...s.stores].includes(n)) s.stores.push(n);
        useStore(n);
      },
    }, h('label', { for: 'new-store' }, 'Nombre'), name, h('button', null, 'Guardar'))];
}

// Supermercados del centro (Indautxu y alrededores); el primero es el habitual.
const STORES = ['Mercadona San Mamés', 'Mercadona Rodríguez Arias', 'Eroski City Plaza Indautxu',
  'Eroski City Licenciado Poza', 'Eroski City María Díaz de Haro', 'BM Licenciado Poza', 'BM Rodríguez Arias',
  'BM Gordóniz', 'Eroski City Autonomía', 'Lidl María Díaz de Haro', 'PrimaPrix Rodríguez Arias', 'Veritas Urkijo'];
let listening = null;
let guiding = false;
const PHOTOS = 'https://images.openfoodfacts.org/';
const photo = (url, alt) => (url?.startsWith(PHOTOS) ? h('img', { src: url, alt, width: 64, height: 64, class: 'thumb' }) : null);

/** Lo recuerda para entenderlo (y colocarlo bien) la próxima vez. */
function remember(item) {
  const k = key(item.name);
  const old = shop().known[k];
  shop().known[k] = { name: item.name, section: item.section, img: item.img || old?.img, n: (old?.n || 0) + 1 };
}

/** Apunta en la lista sin avisar ni repintar; devuelve lo apuntado. */
export function addToList(text) {
  const found = parse(text, shop().known);
  for (const f of found) {
    const same = shop().list.find((x) => !x.done && key(x.name) === key(f.name));
    if (same) same.qty = f.qty || same.qty;
    else shop().list.push({ id: newId(), ...f, done: false });
    if (!f.unsure) remember(f);
  }
  return found.length;
}

function add(text) {
  const before = shop().list.length;
  if (!addToList(text)) return toast('No he entendido ningún producto.');
  const found = parse(text, shop().known);
  const unsure = shop().list.slice(before).filter((x) => x.unsure).length;
  toast(`Apuntado: ${found.length}.${unsure ? ` Con duda: ${unsure}.` : ''}`);
  change();
}

function dictate() {
  if (listening) return listening.stop();
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return toast('Este móvil no dicta desde la app: usa el micrófono del teclado.');
  const r = new Speech();
  r.lang = 'es-ES';
  r.continuous = true;
  const heard = [];
  r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) heard.push(e.results[i][0].transcript); };
  r.onerror = (e) => toast(e.error === 'not-allowed' ? 'Da permiso al micrófono para dictar.' : 'No te he podido oír. Prueba con el micrófono del teclado.');
  r.onend = () => { listening = null; if (heard.length) add(heard.join(' , ')); else render(); };
  listening = r;
  r.start();
  render();
}

/* ---------- Dudas: fotos de Open Food Facts ---------- */
async function search(name) {
  const hacendado = shop().store.startsWith('Mercadona');
  const get = async (q) => {
    const r = await fetch('https://search.openfoodfacts.org/search?' + new URLSearchParams({
      q, page_size: 40, fields: 'product_name,brands,image_front_small_url,countries_tags',
    }), { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    return ((await r.json()).hits || [])
      .filter((p) => p.product_name && p.image_front_small_url)
      .map((p) => ({ ...p, brands: [p.brands].flat().filter(Boolean).join(', ').replace(/\b[a-z]{2}:/g, '') }));
  };
  // El buscador no entiende signos; y primero van las marcas de Mercadona.
  const q = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const mine = (p) => /hacendado|mercadona|deliplus|bosque verde/i.test(p.brands);
  let found = await get(hacendado ? `${q} hacendado` : q);
  if (hacendado && !found.some(mine)) found = [...found, ...await get(q)];
  // Primero marca de Mercadona y, a igualdad, lo que se vende en España.
  const rank = (p) => 2 * (hacendado && mine(p)) + Boolean(p.countries_tags?.includes('en:spain'));
  return found.sort((a, b) => rank(b) - rank(a)).slice(0, 6);
}

function doubt(item) {
  const box = h('div', { class: 'choices', 'aria-live': 'polite' });
  const find = async () => {
    box.replaceChildren(h('p', null, 'Buscando fotos…'));
    try {
      const found = await search(item.name);
      box.replaceChildren(...(found.length ? found.map((p) => h('button', {
        class: 'choice',
        onclick: () => {
          const spoken = item.name;
          item.name = p.product_name;
          item.img = p.image_front_small_url;
          item.unsure = false;
          item.section = lookup(spoken, shop().known)?.section || lookup(p.product_name)?.section || 'otros';
          remember(item);
          // La próxima vez, con decirlo como lo ha dicho ya sabrá cuál es.
          shop().known[key(spoken)] = { name: item.name, section: item.section, img: item.img, n: 0 };
          change();
        },
      }, photo(p.image_front_small_url, ''), h('span', null, p.product_name, h('small', null, p.brands || '')))) : [h('p', null, 'No encuentro fotos de eso. Puedes elegir solo la sección.')]));
    } catch { box.replaceChildren(h('p', null, 'No he podido buscar. Prueba en un minuto o elige la sección.')); }
  };
  const select = h('select', {
    'aria-label': `Sección de ${item.name}`,
    onchange: (e) => { item.section = e.target.value; item.unsure = false; remember(item); change(); },
  }, h('option', { value: '' }, 'Está en…'), Object.entries(SECTIONS).map(([v, t]) => h('option', { value: v }, t)));
  return h('div', { class: 'doubt' }, h('p', null, '¿Qué es exactamente?'), h('button', { onclick: find }, 'Ver fotos'), select, box);
}

/* ---------- Recorrido ---------- */
const pending = () => shop().route.flatMap((s) => shop().list.filter((x) => !x.done && x.section === s));
function announce() {
  const next = pending()[0];
  say(next ? `${SECTIONS[next.section]}. ${next.qty} ${next.name}` : 'Ya está todo.');
}

function row(item) {
  return h('li', { class: item.done ? 'bought' : '' },
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: item.done, 'data-k': `s-${item.id}`,
        onchange: (e) => {
          item.done = e.target.checked;
          if (item.done) shop().trip.push(item.section);
          save(); render();
          if (guiding && item.done) announce();
        },
      }),
      photo(item.img, ''),
      h('span', null, item.qty && h('strong', null, `${item.qty} `), item.name)),
    h('button', { class: 'ghost', 'aria-label': `Quitar ${item.name}`, onclick: () => { shop().list.splice(shop().list.indexOf(item), 1); change(); } }, '✕'),
    item.unsure && doubt(item));
}

function finish() {
  const s = shop();
  s.route = learnRoute(s.route, s.trip);
  s.list = s.list.filter((x) => !x.done);
  s.trip = [];
  guiding = false;
  toast('Compra terminada. He apuntado el orden en que has pasado.');
  change();
}

const move = (i, d) => { const r = shop().route; [r[i], r[i + d]] = [r[i + d], r[i]]; change(); };

export function compra() {
  const s = shop();
  const input = h('textarea', { id: 'buy', rows: 2, placeholder: 'Por ejemplo: leche, dos de yogures y pan…' });
  const inList = new Set(s.list.map((x) => key(x.name)));
  const usual = Object.values(s.known).filter((k) => k.n > 0 && !inList.has(key(k.name))).sort((a, b) => b.n - a.n).slice(0, 10);
  const groups = s.route.map((id) => [id, s.list.filter((x) => x.section === id)]).filter(([, l]) => l.length);
  const done = s.list.filter((x) => x.done).length;
  return [
    h('h2', null, 'La compra'),
    storePicker(s),
    h('button', { class: 'primary wide', 'data-k': 'mic', onclick: dictate }, listening ? 'He terminado de dictar' : 'Dictar la compra'),
    h('form', { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) add(input.value); } },
      h('label', { for: 'buy' }, 'O escríbelo'), input, h('button', null, 'Apuntar')),
    usual.length > 0 && h('details', null, h('summary', null, 'Lo de siempre'),
      h('div', { class: 'actions' }, usual.map((k) => h('button', { onclick: () => add(k.name) }, k.name)))),
    s.list.length === 0 ? h('p', { class: 'muted' }, 'La lista está vacía.') : [
      h('p', null, `${done} de ${s.list.length} en el carro.`),
      h('button', {
        class: 'wide', 'aria-pressed': String(guiding), 'data-k': 'guide',
        onclick: () => { guiding = !guiding; if (guiding) announce(); else window.speechSynthesis?.cancel(); render(); },
      }, guiding ? 'Callar' : 'Estoy en la tienda: ve diciéndome'),
      groups.map(([id, items]) => [h('h3', { class: 'split' }, SECTIONS[id]), h('ul', { class: 'list' }, items.sort((a, b) => a.done - b.done).map(row))]),
      done > 0 && h('button', { class: 'primary wide', onclick: finish }, 'Terminar la compra'),
    ],
    h('details', null, h('summary', null, 'Orden de la tienda'),
      h('p', { class: 'muted' }, `${s.store}: de entrada es una suposición. Se ajusta solo al tachar en la tienda, o muévelo tú.`),
      h('ol', { class: 'route' }, s.route.map((id, i) => h('li', null, h('span', null, SECTIONS[id]),
        h('button', { 'aria-label': `Subir ${SECTIONS[id]}`, disabled: i === 0, 'data-k': `up-${id}`, onclick: () => move(i, -1) }, '↑'),
        h('button', { 'aria-label': `Bajar ${SECTIONS[id]}`, disabled: i === s.route.length - 1, 'data-k': `dn-${id}`, onclick: () => move(i, 1) }, '↓'))))),
    h('p', { class: 'credit' }, 'Fotos de productos: ', h('a', { href: 'https://es.openfoodfacts.org/', target: '_blank', rel: 'noopener' }, 'Open Food Facts'), ' (CC BY-SA).'),
  ];
}
