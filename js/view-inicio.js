// Portada: la semana como el perfil de una etapa y una puerta a cada apartado.
import * as L from './logic.js';
import { state, today, h, forecast, photos, shrink, toast, fmtDay, newId } from './core.js';
import { placeFor } from './view-bici.js';
import { openTab } from './view-casa.js';

let render = () => {};
export const setRender = (f) => { render = f; };

const COVER = 'portada';

/** Pinta en cuanto llega el tiempo, sin retrasar los botones. */
async function fill(box, head, sky, where) {
  const dates = Array.from({ length: 7 }, (_, i) => L.addDays(today(), i));
  const days = await Promise.all(dates.map(async (d) => {
    const kind = L.dayKind(state.days, d);
    const fc = kind === 'guardia' || state.days[d]?.skip ? null : await forecast(placeFor(d));
    const pick = state.picks[d];
    const best = fc && L.slotsFor(d, state.days, fc.data, { hours: state.hours })[0];
    return { d, kind, pick, best, skip: state.days[d]?.skip, noData: kind !== 'guardia' && !state.days[d]?.skip && !fc };
  }));
  const [now] = days;
  // La escena de arriba según el día: casco si hay guardia; si no, lo que diga el cielo de 9 a 19.
  let scene = 'sol';
  if (now.kind === 'guardia') scene = 'guardia';
  else {
    const fc = await forecast(placeFor(now.d));
    const hours = (key) => (fc?.data.hourly.time || []).flatMap((t, i) => (t.startsWith(now.d) && t.slice(11, 13) >= '09' && t.slice(11, 13) <= '19' ? [fc.data.hourly[key][i] || 0] : []));
    if (!fc || hours('precipitation').reduce((a, v) => a + v, 0) >= 1 || Math.max(0, ...hours('precipitation_probability')) >= 60) scene = fc ? 'lluvia' : 'nubes';
    else if ((now.best?.score ?? 0) < 65) scene = 'nubes';
  }
  sky.src = `art/cielo-${scene}.svg`;
  // En guardia el dibujo es un casco, no el cielo.
  where.hidden = scene === 'guardia';
  head.textContent = now.kind === 'guardia' ? 'Hoy, guardia'
    : now.pick ? `Hoy sales a las ${now.pick.from}:00`
      : now.best ? `Hoy, ${L.label(now.best.score).toLowerCase()}: ${now.best.from}:00 a ${now.best.to}:00`
        : now.skip ? 'Hoy no sales'
          : now.noData ? 'Sin previsión del tiempo'
            : 'Hoy no queda hueco';
  box.replaceChildren(...days.map((x) => {
    const score = x.best?.score ?? (x.pick ? 70 : 0);
    const what = x.kind === 'guardia' ? 'guardia' : x.best ? L.label(x.best.score) : x.pick ? 'apuntado' : 'sin hueco';
    // Por la CSP no vale el atributo style: la altura se pone desde JS.
    const peak = h('i');
    peak.style.height = `${Math.max(8, score)}%`;
    return h('li', { class: `${x.kind === 'guardia' ? 'g' : score >= 65 ? 'ok' : score >= 45 ? 'mid' : 'low'}${x.pick ? ' picked' : ''}`, 'aria-label': `${fmtDay(x.d)}: ${what}` },
      peak,
      h('span', { 'aria-hidden': 'true' }, fmtDay(x.d, { weekday: 'narrow' })));
  }));
}

async function cover() {
  const photo = await photos.get(COVER);
  const input = h('input', {
    id: 'cover', type: 'file', accept: 'image/*', class: 'sr',
    onchange: async () => {
      try { await photos.put({ id: COVER, data: await shrink(input.files[0]), caption: '', date: today(), album: false, v: newId() }); render(); }
      catch { toast('No he podido usar esa foto.'); }
    },
  });
  return [
    photo && h('img', { class: 'cover', src: photo.data, alt: 'Foto de portada' }),
    h('label', { class: 'button ghost wide', for: 'cover' }, photo ? 'Cambiar la foto' : 'Poner una foto aquí'), input,
  ];
}

const door = (href, name, note, cls, tab) => h('a', { href, class: `door ${cls}`, onclick: tab && (() => openTab(tab)) }, h('strong', null, name), h('span', null, note), h('i', { class: `ic ic-${cls.slice(2)}`, 'aria-hidden': 'true' }));

export async function inicio() {
  const head = h('h2', null, 'Mirando el tiempo…');
  const box = h('ul', { class: 'profile' });
  const sky = h('img', { class: 'sky', alt: '', width: 360, height: 140, src: 'art/cielo-nubes.svg' });
  const where = h('span', { class: 'where' }, `Tiempo en ${placeFor(today()).name}`);
  fill(box, head, sky, where).catch(() => { head.textContent = 'No he podido mirar el tiempo'; });
  const [img, change, input] = await cover();
  return [
    h('div', { class: 'skybox' }, sky, where),
    img,
    h('a', { href: '#semana', class: 'stage-link' }, h('p', { class: 'ask-today' }, '¿Quieres salir hoy en bici?'), head, box),
    h('nav', { class: 'doors', 'aria-label': 'Apartados' },
      door('#grabar', 'Salir en bici', 'Abre Strava y graba', 'd-semana'),
      door('#semana', 'El tiempo', 'Cuándo salir', 'd-tiempo'),
      door('#calendario', 'Guardias', 'Y tus planes', 'd-calendario'),
      door('#bici', 'La bici', 'Carnet y revisiones', 'd-bici'),
      door('#compra', 'Compra', 'Dicta la lista', 'd-compra'),
      door('#cocina', 'Cocina', 'El audio de ama', 'd-cocina'),
      door('#salsa', 'Baile', 'Salsa y bachata', 'd-baile'),
      door('#casa', 'Casa', 'Tareas, recetas y fotos', 'd-casa', 'tareas'),
      door('#pide', 'Pídele a tu hijo', 'Cambios e ideas', 'd-pide')),
    change, input,
  ];
}
