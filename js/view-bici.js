// Semana, Calendario y Bici.
import * as L from './logic.js';
import { state, save, today, h, forecast, searchPlace, download, fmtDay, newId, toast, BILBAO } from './core.js';
import * as strava from './strava.js';
import { sessions } from './view-sesiones.js';
import { carnet } from './view-carnet.js';

let render = () => {};
export const setRender = (f) => { render = f; };
const change = () => { save(); render(); };
const day = (d) => (state.days[d] ||= {});
// Un día de guardia no puede tener salida apuntada.
const setGuard = (d, on) => { day(d).g = on; if (on) delete state.picks[d]; };
const hhmm = (n) => `${n}:00`;
export const placeFor = (d) => state.days[d]?.place || state.place;

/** Buscador de pueblo; onPick recibe el lugar elegido. */
export function placePicker(onPick, id) {
  const results = h('ul', { class: 'results', 'aria-live': 'polite' });
  const input = h('input', { type: 'search', id, placeholder: 'Por ejemplo, Getxo…', autocomplete: 'off' });
  return h('form', {
    class: 'picker',
    onsubmit: async (e) => {
      e.preventDefault();
      if (input.value.trim().length < 2) return;
      results.replaceChildren(h('li', null, 'Buscando…'));
      try {
        const found = await searchPlace(input.value.trim());
        results.replaceChildren(...(found.length ? found.map((p) => h('li', null,
          h('button', { type: 'button', class: 'row', onclick: () => onPick({ name: p.name, lat: p.lat, lon: p.lon }) }, p.name, h('small', null, p.detail))))
          : [h('li', null, 'No encuentro ese sitio.')]));
      } catch { results.replaceChildren(h('li', null, 'Sin conexión: no puedo buscar ahora.')); }
    },
  }, h('label', { for: id }, 'Buscar sitio'), h('div', { class: 'line' }, input, h('button', null, 'Buscar')), results);
}

/* ---------- Semana ---------- */
let elsewhere = false;
/** Desde dónde sale; es el mismo sitio habitual que se cambia en Ajustes. */
function fromPicker() {
  const go = (p) => { elsewhere = false; state.place = p; change(); };
  const here = state.place.name !== BILBAO.name;
  const select = h('select', {
    id: 'from', 'data-k': 'from',
    onchange: (e) => {
      if (e.target.value === 'bilbao') return go(BILBAO);
      elsewhere = e.target.value === 'otro';
      render();
    },
  }, h('option', { value: 'bilbao' }, BILBAO.name), here && h('option', { value: 'aqui' }, state.place.name), h('option', { value: 'otro' }, 'Otro lugar…'));
  select.value = elsewhere ? 'otro' : here ? 'aqui' : 'bilbao';
  return [h('label', { for: 'from' }, 'Sales desde'), select, elsewhere && placePicker(go, 'from-search')];
}

function calendarButton(d, slot) {
  return h('button', {
    class: 'ghost', 'data-k': `ics-${d}`,
    onclick: () => download(`bici-${d}.ics`, 'text/calendar', L.ics({ date: d, ...slot, title: `Bici desde ${placeFor(d).name}` })),
  }, 'Avisarme en el calendario');
}

function hourSelect(label, value, id) {
  const sel = h('select', { id }, Array.from({ length: 17 }, (_, i) => h('option', { value: i + 6 }, hhmm(i + 6))));
  sel.value = value;
  return [h('label', { for: id }, label), sel];
}

function dayCard(d, fc, n) {
  const info = state.days[d] || {};
  const kind = L.dayKind(state.days, d);
  const slots = fc && !info.skip ? L.slotsFor(d, state.days, fc.data, { hours: state.hours }) : [];
  const pick = state.picks[d];
  const best = slots[0];
  const rides = strava.connected() ? (state.strava.activities || []).filter((a) => L.isRide(a) && a.start_date_local.startsWith(d)) : [];
  const card = h('article', { class: `day ${kind} ${pick ? 'picked' : ''}` },
    h('h3', null, n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : fmtDay(d, { weekday: 'long', day: 'numeric' })));
  const add = (...x) => card.append(...x.filter(Boolean));

  if (rides.length) add(h('p', { class: 'done' }, `Ya saliste: ${Math.round(rides.reduce((a, r) => a + r.distance, 0) / 1000)} km`));
  if (kind === 'guardia') {
    // Es la pestaña del tiempo: también los días de guardia dicen qué hará.
    const day = (key) => (fc?.data.hourly.time || []).flatMap((t, i) => (t.startsWith(d) && t.slice(11, 13) >= '09' && t.slice(11, 13) <= '19' ? [fc.data.hourly[key][i] || 0] : []));
    const temp = day('temperature_2m');
    const rain = day('precipitation').reduce((a, v) => a + v, 0);
    add(h('p', { class: 'muted' }, 'Guardia'), temp.length > 0 && h('p', { class: 'why' }, `${Math.round(Math.min(...temp))}° a ${Math.round(Math.max(...temp))}°, ${rain >= 0.2 ? `lluvia (${rain.toFixed(1)} mm)` : 'sin lluvia'}`));
    return card;
  }
  if (kind === 'saliente') {
    add(h('div', { class: 'ask' }, h('p', null, info.direct == null ? 'Sales de guardia. ¿Sales directo en bici?' : info.direct ? 'Sales de guardia y vas directo.' : 'Sales de guardia: mejor por la tarde.'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Salir directo' },
        [[true, 'Sí'], [false, 'No']].map(([v, t]) => h('button', { 'aria-pressed': String(info.direct === v), 'data-k': `dir-${d}-${v}`, onclick: () => { day(d).direct = v; change(); } }, t)))));
  }

  // Qué llevar: para la salida apuntada o, si no, para el mejor hueco.
  const ride = pick || (!info.skip && best);
  const need = ride && L.fuel(state.me.weight, ride.to - ride.from, ride.temp ?? slots.find((s) => s.from === ride.from)?.temp);
  const carry = need && h('p', { class: 'why' }, `Lleva ${String(need.water).replace('.', ',')} l de agua`, need.kcal && `. Gastarás unas ${need.kcal} kcal`, '.');
  if (pick) {
    const now = slots.find((s) => s.from === pick.from);
    add(h('p', { class: 'verdict' }, `Apuntado de ${hhmm(pick.from)} a ${hhmm(pick.to)}`),
      now && h('p', { class: 'why' }, `${L.label(now.score)}: ${now.why}`),
      carry,
      h('div', { class: 'actions' }, calendarButton(d, pick), h('button', { class: 'ghost', 'data-k': `pick-${d}`, onclick: () => { delete state.picks[d]; change(); } }, 'Quitar')));
    return card;
  }
  if (info.skip) {
    add(h('p', { class: 'muted' }, 'Este día no sales.'), h('button', { class: 'ghost', 'data-k': `skip-${d}`, onclick: () => { delete day(d).skip; change(); } }, 'Deshacer'));
    return card;
  }
  if (!fc) add(h('p', { class: 'muted' }, 'Sin previsión: revisa la conexión.'));
  else if (!best) add(h('p', { class: 'muted' }, 'No queda hueco con luz para una salida entera.'));
  else {
    add(h('p', { class: `verdict q${best.score >= 65 ? 'ok' : best.score >= 45 ? 'mid' : 'no'}` }, `${L.label(best.score)}, de ${hhmm(best.from)} a ${hhmm(best.to)}`),
      h('p', { class: 'why' }, best.why),
      carry,
      h('div', { class: 'actions' },
        h('button', { class: 'primary', 'data-k': `pick-${d}`, onclick: () => { state.picks[d] = { from: best.from, to: best.to }; change(); } }, 'Me lo apunto'),
        h('button', { class: 'ghost', 'data-k': `skip-${d}`, onclick: () => { day(d).skip = true; change(); } }, 'Este día no')));
  }

  const id = `alt-${d}`;
  const from = hourSelect('Desde', best?.from ?? 10, `${id}-a`);
  const to = hourSelect('Hasta', best?.to ?? 13, `${id}-b`);
  add(h('details', null, h('summary', null, 'Otra hora u otro sitio'),
    slots.slice(1, 4).map((s) => h('button', { class: 'row', onclick: () => { state.picks[d] = { from: s.from, to: s.to }; change(); } }, `${hhmm(s.from)} a ${hhmm(s.to)}`, h('small', null, `${L.label(s.score)}: ${s.why}`))),
    h('div', { class: 'line wrap' }, from, to, h('button', {
      onclick: () => {
        const a = Number(from[1].value), b = Number(to[1].value);
        if (b <= a) return toast('La hora de fin tiene que ser posterior.');
        state.picks[d] = { from: a, to: b }; change();
      },
    }, 'Apuntar')),
    h('p', null, `Salida desde ${placeFor(d).name}`, info.place && h('button', { class: 'ghost', onclick: () => { delete day(d).place; change(); } }, `Volver a ${state.place.name}`)),
    placePicker((p) => { day(d).place = p; change(); }, `${id}-p`)));
  return card;
}

export async function semana() {
  const t = today();
  const dates = Array.from({ length: 10 }, (_, i) => L.addDays(t, i));
  const byPlace = new Map();
  await Promise.all(dates.map(async (d) => { const p = placeFor(d); const k = `${p.lat},${p.lon}`; if (!byPlace.has(k)) byPlace.set(k, forecast(p)); await byPlace.get(k); }));
  const fcs = await Promise.all(dates.map((d) => byPlace.get(`${placeFor(d).lat},${placeFor(d).lon}`)));
  const stale = fcs.find((f) => f?.stale);
  const noGuards = !Object.entries(state.days).some(([d, v]) => v.g && d >= t);
  return [
    h('h2', null, 'El tiempo'),
    fromPicker(),
    h('p', { class: 'muted' }, `Salidas de ${state.hours} h.`),
    noGuards && h('p', { class: 'notice' }, 'Primero marca tus guardias. ', h('a', { href: '#calendario' }, 'Ir al calendario')),
    stale && h('p', { class: 'notice' }, `Sin conexión: previsión del ${new Date(stale.at).toLocaleString('es-ES')}.`),
    dates.slice(0, 5).map((d, i) => dayCard(d, fcs[i], i)),
    h('h3', { class: 'split' }, 'Más adelante'),
    h('p', { class: 'muted' }, 'A partir de aquí la previsión es orientativa: míralo otra vez más cerca.'),
    dates.slice(5).map((d, i) => dayCard(d, fcs[i + 5], i + 5)),
    h('p', { class: 'credit' }, 'Datos del tiempo: ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com')),
  ];
}

/* ---------- Calendario ---------- */
let month = today().slice(0, 7);
let selected = today();
let paint = false;

export function calendario() {
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const count = new Date(y, m, 0).getDate();
  const blank = (L.fromIso(first).getDay() + 6) % 7;
  const go = (year, mon) => { month = L.iso(new Date(year, mon, 1)).slice(0, 7); selected = `${month}-01`; render(); };
  const move = (n) => go(y, m - 1 + n);
  const now = Number(today().slice(0, 4));
  const monthSel = h('select', { id: 'cal-month', 'aria-label': 'Mes', 'data-k': 'cal-month', onchange: (e) => go(y, Number(e.target.value)) },
    Array.from({ length: 12 }, (_, i) => h('option', { value: i }, fmtDay(`2000-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }))));
  const yearSel = h('select', { id: 'cal-year', 'aria-label': 'Año', 'data-k': 'cal-year', onchange: (e) => go(Number(e.target.value), m - 1) },
    Array.from({ length: Math.max(now + 5, y + 1) - Math.min(now - 2, y) }, (_, i) => Math.min(now - 2, y) + i).map((n) => h('option', { value: n }, String(n))));
  monthSel.value = m - 1;
  yearSel.value = y;
  const cells = [
    ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => h('span', { class: 'dow', 'aria-hidden': 'true' }, x)),
    Array.from({ length: blank }, () => h('span')),
    Array.from({ length: count }, (_, i) => {
      const d = L.addDays(first, i);
      const v = state.days[d] || {};
      const busy = v.busy?.length;
      return h('button', {
        class: ['cell', v.g && 'g', busy && 'busy', state.picks[d] && 'ride', d === today() && 'today', d === selected && !paint && 'sel'].filter(Boolean).join(' '),
        'data-k': `c-${d}`, 'aria-pressed': paint ? String(Boolean(v.g)) : null,
        'aria-label': `${fmtDay(d)}${v.g ? ', guardia' : ''}${busy ? ', ocupado' : ''}${state.picks[d] ? ', bici apuntada' : ''}`,
        onclick: () => { selected = d; if (paint) setGuard(d, !v.g); change(); },
      }, String(i + 1), h('small', { 'aria-hidden': 'true' }, v.g ? 'Guardia' : busy ? 'Plan' : state.picks[d] ? 'Bici' : ''));
    }),
  ];

  const v = state.days[selected] || {};
  const toggle = (on, text, k, fn) => h('button', { 'aria-pressed': String(Boolean(on)), 'data-k': k, onclick: () => { fn(); change(); } }, text);
  const every = h('select', { id: 'every' }, [3, 4, 5, 6, 7, 8].map((n) => h('option', { value: n }, `${n} días`)));
  every.value = 4;

  return [
    h('h2', null, 'Calendario'),
    h('div', { class: 'month' },
      h('button', { class: 'ghost', 'aria-label': 'Mes anterior', onclick: () => move(-1) }, '‹'),
      monthSel, yearSel,
      h('button', { class: 'ghost', 'aria-label': 'Mes siguiente', onclick: () => move(1) }, '›')),
    h('button', { class: paint ? 'primary wide' : 'wide', 'aria-pressed': String(paint), 'data-k': 'paint', onclick: () => { paint = !paint; render(); } },
      paint ? 'Hecho' : 'Activar guardias a mano'),
    paint && h('p', { class: 'muted' }, 'Toca cada día que tengas guardia.'),
    h('div', { class: 'grid' }, cells),
    !paint && h('section', { class: 'panel' },
      h('h3', null, fmtDay(selected)),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Guardia' }, toggle(v.g, 'Tengo guardia', 'g', () => { setGuard(selected, !v.g); })),
      h('p', null, 'Estoy ocupado (clase, baile, recados):'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Ocupado' },
        [['m', 'Mañana'], ['t', 'Tarde'], ['n', 'Noche']].map(([k, t]) => toggle(v.busy?.includes(k), t, `b-${k}`, () => {
          const set = new Set(v.busy || []);
          set.has(k) ? set.delete(k) : set.add(k);
          day(selected).busy = [...set];
        }))),
      h('details', null, h('summary', null, 'Repetir esta guardia'),
        h('p', { class: 'muted' }, 'Marca una guardia cada tantos días desde esta fecha, durante dos meses. Luego cambia las que hagan falta.'),
        h('div', { class: 'line' }, h('label', { for: 'every' }, 'Cada'), every, h('button', {
          onclick: () => { for (let i = 0; i <= 62; i += Number(every.value)) setGuard(L.addDays(selected, i), true); toast('Guardias marcadas.'); change(); },
        }, 'Marcar')))),
  ];
}

/* ---------- Listas "cada X" (revisiones y tareas) ---------- */
export function periodic(list, km, { byKm, empty }) {
  const t = today();
  const sorted = list.map((it) => ({ it, d: L.due(it, t, km) })).sort((a, b) => a.d.rank - b.d.rank);
  const name = h('input', { id: 'p-name', required: true, maxlength: 80 });
  const days = h('input', { id: 'p-days', type: 'number', min: 1, inputmode: 'numeric' });
  const kms = h('input', { id: 'p-km', type: 'number', min: 1, inputmode: 'numeric' });
  return [
    sorted.length === 0 && h('p', { class: 'muted' }, empty),
    h('ul', { class: 'list' }, sorted.map(({ it, d }) => h('li', { class: `due ${d.state}` },
      h('div', null, h('strong', null, it.name),
        !it.everyDays && !it.everyKm ? h('small', null, 'Una sola vez') : [h('small', null, d.state === 'nueva' ? d.text : `${d.state === 'toca' ? 'Toca ya' : d.state === 'pronto' ? 'Pronto' : 'Bien'}: ${d.text}`),
        h('small', { class: 'muted' }, ['Cada', [it.everyDays && `${it.everyDays} días`, byKm && it.everyKm && `${it.everyKm} km`].filter(Boolean).join(' o ')].join(' '))]),
      h('button', { 'data-k': `ok-${it.id}`, onclick: () => {
        // Lo de una sola vez se quita al hacerlo.
        if (!it.everyDays && !it.everyKm) list.splice(list.indexOf(it), 1); else { it.lastDate = t; it.lastKm = km; }
        change(); toast(`${it.name}: hecho.`);
      } }, 'Hecho'),
      h('button', {
        class: 'ghost', 'aria-label': `Borrar ${it.name}`,
        onclick: () => { if (confirm(`¿Borrar "${it.name}"?`)) { list.splice(list.indexOf(it), 1); change(); } },
      }, '✕')))),
    h('details', null, h('summary', null, 'Añadir'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          if (!days.value && !kms.value) return toast('Pon cada cuántos días (o km).');
          list.push({ id: newId(), name: name.value.trim(), everyDays: Number(days.value) || null, everyKm: Number(kms.value) || null, lastDate: null, lastKm: null });
          change();
        },
      }, h('label', { for: 'p-name' }, 'Qué'), name, h('label', { for: 'p-days' }, 'Cada cuántos días'), days,
      byKm && [h('label', { for: 'p-km' }, 'o cada cuántos km'), kms], h('button', { class: 'primary' }, 'Guardar'))),
  ];
}

/* ---------- Bici ---------- */
export async function bici() {
  const s = strava.connected() ? state.strava : null;
  const km = s?.km ?? state.km;
  const manual = h('input', { id: 'km', type: 'number', min: 0, inputmode: 'numeric', value: state.km ?? '' });
  let summary = null;
  if (s) {
    const { week, prev } = L.rideSummary(s.activities || [], today());
    const line = (x) => `${x.n} ${x.n === 1 ? 'salida' : 'salidas'}, ${Math.round(x.km)} km y ${Math.round(x.up)} m de desnivel`;
    summary = h('section', { class: 'panel' }, h('h3', null, 'Tus últimos 7 días'),
      h('p', { class: 'big' }, `${Math.round(week.km)} km`), h('p', null, line(week)), h('p', { class: 'muted' }, `La semana anterior: ${line(prev)}.`),
      h('button', { class: 'ghost', onclick: async () => { try { await strava.sync(true); render(); toast('Actualizado.'); } catch (e) { toast(e.message); } } }, 'Actualizar de Strava'));
  }
  return [
    h('h2', null, 'La bici'),
    await carnet(),
    summary || h('p', { class: 'notice' }, 'Conecta Strava para ver aquí tu resumen semanal. ', h('a', { href: '#ajustes' }, 'Ir a ajustes')),
    sessions('Ride'),
    h('h3', { class: 'split' }, 'Revisiones'),
    h('p', { class: 'muted' }, 'Los plazos son orientativos: cámbialos a tu gusto borrando y añadiendo.'),
    s?.km != null ? h('p', null, `Tus bicis suman ${s.km} km según Strava.`)
      : h('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); state.km = manual.value === '' ? null : Number(manual.value); change(); toast('Kilómetros guardados.'); } },
        h('label', { for: 'km' }, 'Km de la bici'), manual, h('button', null, 'Guardar')),
    periodic(state.bike, km, { byKm: true, empty: 'No hay revisiones. Añade la primera.' }),
  ];
}

export { BILBAO };
