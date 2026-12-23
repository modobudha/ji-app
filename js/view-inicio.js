// Portada: la semana como el perfil de una etapa y una puerta a cada apartado.
import * as L from './logic.js';
import { state, today, h, forecast, photos, shrink, toast, fmtDay, newId } from './core.js';
import { placeFor } from './view-bici.js';
import { profileSvg } from './profile.js';
import { openTab } from './view-casa.js';

let render = () => {};
export const setRender = (f) => { render = f; };

const COVER = 'portada';

/** El cielo de un día según la previsión de 9 a 19. */
function weather(fc, date, score) {
  if (!fc) return 'nubes';
  const hours = (key) => fc.data.hourly.time.flatMap((t, i) => (t.startsWith(date) && t.slice(11, 13) >= '09' && t.slice(11, 13) <= '19' ? [fc.data.hourly[key][i] || 0] : []));
  if (hours('precipitation').reduce((a, v) => a + v, 0) >= 1 || Math.max(0, ...hours('precipitation_probability')) >= 60) return 'lluvia';
  return score < 65 ? 'nubes' : 'sol';
}

/** Pinta en cuanto llega el tiempo, sin retrasar los botones. */
async function fill(box, head, sky, where) {
  const dates = Array.from({ length: 7 }, (_, i) => L.addDays(today(), i));
  const days = await Promise.all(dates.map(async (d) => {
    const kind = L.dayKind(state.days, d);
    const skip = state.days[d]?.skip;
    const fc = kind === 'guardia' || skip ? null : await forecast(placeFor(d));
    const pick = state.picks[d];
    const best = fc && L.slotsFor(d, state.days, fc.data, { hours: state.hours })[0];
    const score = best?.score ?? (pick ? 70 : 0);
    const what = kind === 'guardia' ? 'guardia' : pick ? 'salida apuntada' : best ? L.label(best.score) : 'sin hueco';
    return {
      d, kind, pick, best, score, skip, noData: kind !== 'guardia' && !skip && !fc,
      sky: fc && weather(fc, d, score), letter: fmtDay(d, { weekday: 'narrow' }), label: `${fmtDay(d)}: ${what}`,
    };
  }));
  const [now] = days;
  // En guardia el dibujo es un casco, no el cielo. Si hoy no se ha pedido la previsión (no sale), se pide aquí.
  const scene = now.kind === 'guardia' ? 'guardia' : now.sky || weather(await forecast(placeFor(now.d)), now.d, now.score);
  // Como <img> se queda quieto y <object> no pasa por el service worker (sin red no saldría).
  sky.replaceChildren(h('iframe', { src: `art/cielo-${scene}.svg`, 'aria-hidden': 'true', tabindex: -1 }));
  where.hidden = scene === 'guardia';
  head.textContent = now.kind === 'guardia' ? 'Hoy, guardia'
    : now.pick ? `Hoy sales a las ${now.pick.from}:00`
      : now.best ? `Hoy, ${L.label(now.best.score).toLowerCase()}: ${now.best.from}:00 a ${now.best.to}:00`
        : now.skip ? 'Hoy no sales'
          : now.noData ? 'Sin previsión del tiempo'
            : 'Hoy no queda hueco';
  box.innerHTML = profileSvg(days);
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
    photo && h('button', { class: 'ghost wide', onclick: async () => { if (confirm('¿Quitar la foto de la portada?')) { await photos.del(COVER); render(); } } }, 'Quitar la foto'),
  ];
}

const door = (href, name, note, cls, tab) => h('a', { href, class: `door ${cls}`, onclick: tab && (() => openTab(tab)) }, h('strong', null, name), h('span', null, note), h('i', { class: `ic ic-${cls.slice(2)}`, 'aria-hidden': 'true' }));

export async function inicio() {
  const head = h('h2', null, 'Mirando el tiempo…');
  const box = h('div', { class: 'profile' });
  const sky = h('div', { class: 'sky' });
  const where = h('span', { class: 'where' }, `Tiempo en ${placeFor(today()).name}`);
  fill(box, head, sky, where).catch(() => { head.textContent = 'No he podido mirar el tiempo'; });
  const [img, change, input, remove] = await cover();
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
    change, input, remove,
  ];
}
