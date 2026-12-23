// Salir en bici: la app lanza Strava, que graba con la pantalla apagada. Aquí no se graba nada.
import { h } from './core.js';
import * as strava from './strava.js';

let render = () => {};
export const setRender = (f) => { render = f; };

/**
 * Enlaces internos de Strava: no son oficiales, hay que probarlos en el móvil real.
 * En Android, "intent" abre la tienda si Strava no está instalada.
 */
export function stravaLink(path, agent) {
  if (!/android/i.test(agent)) return `strava://${path}`;
  const store = encodeURIComponent('https://play.google.com/store/apps/details?id=com.strava');
  return `intent://${path}#Intent;scheme=strava;package=com.strava;S.browser_fallback_url=${store};end`;
}

// Al volver de Strava se piden las salidas nuevas sin esperar la hora.
let gone = false;
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.hidden || !gone) return;
  gone = false;
  if (strava.connected()) strava.sync(true).then(render, () => {});
});

const launch = (path, text, cls) => h('a', { class: `button ${cls} wide`, href: stravaLink(path, navigator.userAgent), onclick: () => { gone = true; } }, text);

export function grabar() {
  return [
    h('h2', null, 'Salir en bici'),
    launch('record', 'Grabar con Strava', 'primary go'),
    h('p', { class: 'muted' }, 'Se abre la pantalla de grabar: pulsa allí empezar. Graba Strava, aunque bloquees el móvil. Usa el deporte y los ajustes que dejaste puestos la última vez: para carretera o monte, cámbialo allí junto al botón de empezar.'),
    h('p', null, h('a', { href: '#bici' }, 'Ver mis salidas y kilómetros')),
  ];
}
