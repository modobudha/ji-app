// Sesiones apuntadas a mano; a Strava solo suben si él lo pide y confirma.
import { state, save, h, toast, today, newId, fmtDay } from './core.js';
import * as strava from './strava.js';

let render = () => {};
export const setRender = (f) => { render = f; };

const TYPES = { Ride: 'Bici de carretera', MountainBikeRide: 'Bici de monte', Dance: 'Baile', Walk: 'Caminata', Workout: 'Otro ejercicio' };
const busy = new Set();

async function upload(s) {
  if (busy.has(s.id)) return;
  if (!confirm(`Esto se va a SUBIR A STRAVA y lo verá quien vea tus actividades allí:\n\n${s.name}, ${fmtDay(s.date)}, ${s.minutes} min${s.km ? `, ${s.km} km` : ''}\n\nSi tu ciclocomputador ya la grabó, saldrá repetida. ¿Subirla?`)) return;
  busy.add(s.id);
  render();
  try {
    await strava.upload(s);
    s.up = true;
    save();
    toast('Subida a Strava.');
    await strava.sync(true).catch(() => {});
  } catch (e) { toast(e.message); }
  busy.delete(s.id);
  render();
}

export function sessions(first) {
  const type = h('select', { id: 'ss-type' }, Object.entries(TYPES).map(([v, t]) => h('option', { value: v }, t)));
  type.value = first;
  const date = h('input', { id: 'ss-date', type: 'date', required: true, max: today(), value: today() });
  const time = h('input', { id: 'ss-time', type: 'time', required: true, value: first === 'Dance' ? '21:00' : '10:00' });
  const minutes = h('input', { id: 'ss-min', type: 'number', required: true, min: 1, max: 1440, inputmode: 'numeric' });
  const km = h('input', { id: 'ss-km', type: 'number', min: 0, max: 500, step: 'any', inputmode: 'decimal' });
  const name = h('input', { id: 'ss-name', maxlength: 80, placeholder: 'Por ejemplo, Vuelta por Getxo…' });
  const connected = strava.connected();
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const s = { id: newId(), type: type.value, name: name.value.trim() || TYPES[type.value], date: date.value, time: time.value, minutes: Number(minutes.value), km: Number(km.value) || 0, up: false };
      state.sessions.unshift(s);
      state.sessions.length = Math.min(state.sessions.length, 100);
      save();
      if (e.submitter?.value === 'strava') return upload(s).then(render);
      toast('Guardada solo en la app.');
      render();
    },
  },
  h('label', { for: 'ss-type' }, 'Actividad'), type, h('label', { for: 'ss-date' }, 'Día'), date, h('label', { for: 'ss-time' }, 'Hora de inicio'), time,
  h('label', { for: 'ss-min' }, 'Cuántos minutos'), minutes, h('label', { for: 'ss-km' }, 'Kilómetros (si los sabes)'), km,
  h('label', { for: 'ss-name' }, 'Nombre (si quieres)'), name,
  h('p', { class: 'notice' }, connected ? 'Si eliges "Guardar y subir", esta sesión se publicará en tu Strava.' : 'Strava no está conectado: se guardará solo en la app.'),
  h('div', { class: 'actions' }, h('button', { class: connected ? '' : 'primary', value: 'app' }, 'Guardar solo en la app'),
    connected && h('button', { class: 'primary', value: 'strava' }, 'Guardar y subir a Strava')));

  const mine = state.sessions.slice(0, 5);
  return [
    h('h3', { class: 'split' }, 'Mis sesiones'),
    h('details', { class: 'panel' }, h('summary', null, 'Apuntar una sesión'), form),
    h('ul', { class: 'list sessions' }, mine.map((s) => h('li', null,
      h('div', null, h('strong', null, s.name),
        h('small', null, `${fmtDay(s.date)} · ${s.minutes} min${s.km ? ` · ${s.km} km` : ''}`),
        h('small', { class: s.up ? 'done' : '' }, s.up ? 'En Strava' : 'Solo en la app')),
      !s.up && connected && h('button', { disabled: busy.has(s.id), onclick: () => upload(s) }, busy.has(s.id) ? 'Subiendo…' : 'Subir a Strava'),
      h('button', {
        class: 'ghost', 'aria-label': `Borrar ${s.name}`,
        onclick: () => { if (confirm(s.up ? 'Se borra de la app, pero seguirá en Strava. ¿Borrar?' : '¿Borrar esta sesión?')) { state.sessions.splice(state.sessions.indexOf(s), 1); save(); render(); } },
      }, '✕')))),
  ];
}
