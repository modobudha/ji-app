// Strava: la app la crea él en su cuenta; ID y secreto viven solo en su móvil.
import { state, save } from './core.js';

const here = () => location.origin + location.pathname;
const API = 'https://www.strava.com/api/v3';

export const connected = () => Boolean(state.strava?.refresh);

export function authorize(id, secret) {
  const nonce = crypto.randomUUID();
  state.strava = { id, secret, nonce };
  save();
  location.href = 'https://www.strava.com/oauth/authorize?' + new URLSearchParams({
    client_id: id, redirect_uri: here(), response_type: 'code', approval_prompt: 'auto',
    scope: 'read,activity:read_all,activity:write,profile:read_all', state: nonce,
  });
}

async function token(params) {
  const s = state.strava;
  const r = await fetch(`${API}/oauth/token`, {
    method: 'POST', body: new URLSearchParams({ client_id: s.id, client_secret: s.secret, ...params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Strava no ha aceptado la conexión (${r.status}). Revisa el ID y el secreto.`);
  const t = await r.json();
  Object.assign(s, { access: t.access_token, refresh: t.refresh_token, exp: t.expires_at });
  save();
}

/** Completa la conexión a partir de la dirección de vuelta (automática o pegada a mano). */
export async function finish(address) {
  const q = new URL(address, here()).searchParams;
  if (!q.get('code')) throw new Error(q.get('error') ? 'No se ha autorizado en Strava.' : 'Esa dirección no lleva el código de Strava.');
  if (!state.strava?.nonce || q.get('state') !== state.strava.nonce) throw new Error('La respuesta no corresponde a este móvil. Vuelve a pulsar Conectar.');
  await token({ grant_type: 'authorization_code', code: q.get('code') });
  delete state.strava.nonce;
  // En Strava puede desmarcar permisos: se apunta si dejó subir.
  state.strava.write = (q.get('scope') || '').includes('activity:write');
  save();
  await sync(true);
}

async function get(path) {
  if (state.strava.exp * 1000 < Date.now() + 6e4) await token({ grant_type: 'refresh_token', refresh_token: state.strava.refresh });
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${state.strava.access}` }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Strava ha respondido con un error (${r.status}).`);
  return r.json();
}

/** Crea en Strava una actividad apuntada a mano. */
export async function upload(s) {
  if (!state.strava.write) throw new Error('No diste permiso para subir. En Ajustes, desconecta Strava y vuelve a conectarlo.');
  const body = new URLSearchParams({ name: s.name, sport_type: s.type, start_date_local: `${s.date}T${s.time}:00`, elapsed_time: s.minutes * 60 });
  if (s.km) body.set('distance', Math.round(s.km * 1000));
  if (state.strava.exp * 1000 < Date.now() + 6e4) await token({ grant_type: 'refresh_token', refresh_token: state.strava.refresh });
  let r;
  try {
    r = await fetch(`${API}/activities`, { method: 'POST', headers: { Authorization: `Bearer ${state.strava.access}` }, body, signal: AbortSignal.timeout(20000) });
  } catch { throw new Error('No sé si ha llegado a Strava: míralo allí antes de volver a subirla.'); }
  if (r.status === 409) throw new Error('Strava dice que ya la tiene.');
  if (!r.ok) throw new Error(`Strava no la ha aceptado (${r.status}). Sigue guardada en la app.`);
}

/** Trae salidas de los últimos 60 días y los km de las bicis. Como mucho una vez por hora. */
export async function sync(force = false) {
  if (!connected() || (!force && Date.now() - (state.strava.at || 0) < 36e5)) return false;
  const after = Math.floor(Date.now() / 1000) - 60 * 86400;
  const [athlete, activities] = await Promise.all([get('/athlete'), get(`/athlete/activities?per_page=200&after=${after}`)]);
  state.strava.activities = activities.map(({ sport_type, type, start_date_local, distance, total_elevation_gain }) =>
    ({ sport_type, type, start_date_local, distance, total_elevation_gain }));
  const bikes = athlete.bikes || [];
  // shortcut: suma todas las bicis; si usa dos a la vez, separar revisiones por bici.
  state.strava.km = bikes.length ? Math.round(bikes.reduce((a, b) => a + b.distance, 0) / 1000) : null;
  // Totales del carnet; si fallan, lo demás sirve igual.
  const totals = await get(`/athletes/${athlete.id}/stats`).catch(() => null);
  if (totals?.all_ride_totals) {
    state.strava.year = Math.round(totals.ytd_ride_totals.distance / 1000);
    state.strava.total = Math.round(totals.all_ride_totals.distance / 1000);
  }
  state.strava.at = Date.now();
  save();
  return true;
}

export function disconnect() {
  state.strava = null;
  save();
}
