// Carnet de ciclista: foto, medidas y los kilómetros de Strava.
import { state, today, h, photos, shrink, toast } from './core.js';
import { mePanel } from './view-casa.js';
import * as strava from './strava.js';

let render = () => {};
export const setRender = (f) => { render = f; };

export async function carnet() {
  const photo = await photos.get('carnet');
  const input = h('input', {
    id: 'face', type: 'file', accept: 'image/*', class: 'sr',
    onchange: async () => {
      try { await photos.put({ id: 'carnet', data: await shrink(input.files[0]), caption: '', date: today(), album: false }); render(); }
      catch { toast('No he podido usar esa foto.'); }
    },
  });
  const s = strava.connected() ? state.strava : null;
  const n = (v, unit) => (v == null ? '–' : `${String(v).replace('.', ',')}${unit}`);
  const data = [['Peso', n(state.me.weight, ' kg')], ['Altura', n(state.me.height, ' cm')], ['Edad', n(state.me.age, '')], ['Bici', n(state.me.bikeKg, ' kg')],
    ['Km este año', n(s?.year, '')], ['Km en total', n(s?.total, '')]];
  return [
    h('section', { class: 'carnet', 'aria-label': 'Carnet de ciclista' },
      h('div', { class: 'who' }, photo ? h('img', { src: photo.data, alt: 'Tu foto' }) : h('span', { class: 'face' }),
        h('div', null, h('h3', null, 'Carnet de ciclista'), h('label', { class: 'button', for: 'face' }, photo ? 'Cambiar foto' : 'Poner foto'), input)),
      h('dl', null, data.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))))),
    h('details', null, h('summary', null, 'Editar mis datos'), mePanel()),
  ];
}
