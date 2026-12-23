// Lógica pura: sin DOM ni red, se prueba con node --test.
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);

export const BUSY = { m: [7, 14], t: [14, 20], n: [20, 24] };

export function score({ prob, mm, gust, temp, wet }) {
  let s = 100 - prob * 0.45 - mm * 18 - Math.max(0, gust - 30) * 1.4
    - Math.max(0, 9 - temp) * 3 - Math.max(0, temp - 27) * 5 - (wet ? 8 : 0);
  return Math.max(0, Math.min(100, Math.round(s)));
}

export const label = (s) => (s >= 80 ? 'Muy bueno' : s >= 65 ? 'Bueno' : s >= 45 ? 'Regular' : 'Mejor no');

export function why({ prob, mm, gust, temp, wet }) {
  const rain = mm >= 0.5 ? `lluvia (${mm.toFixed(1)} mm)` : prob >= 40 ? `puede llover (${Math.round(prob)} %)` : 'seco';
  const wind = gust >= 50 ? 'mucho viento' : gust >= 30 ? 'algo de viento' : 'poco viento';
  return [`${Math.round(temp)}°`, rain, `${wind} (rachas ${Math.round(gust)} km/h)`, wet ? 'suelo mojado' : null]
    .filter(Boolean).join(', ');
}

/** Qué clase de día es: guardia, saliente (el siguiente a una guardia) o libre. */
export function dayKind(days, date) {
  if (days[date]?.g) return 'guardia';
  return days[addDays(date, -1)]?.g ? 'saliente' : 'libre';
}

/** Huecos con luz para un día, del mejor al peor. */
export function slotsFor(date, days, fc, { hours = 3, now = new Date() } = {}) {
  const kind = dayKind(days, date);
  if (kind === 'guardia' || !fc || date < iso(now)) return [];
  const di = fc.daily.time.indexOf(date);
  if (di < 0) return [];
  const clock = (s) => Number(s.slice(11, 13)) + Number(s.slice(14, 16)) / 60;
  let first = Math.ceil(clock(fc.daily.sunrise[di]) - 0.25);
  const last = Math.floor(clock(fc.daily.sunset[di]) + 0.25);
  // De guardia se sale sobre las 8; si no sale directo, mejor por la tarde.
  if (kind === 'saliente') first = Math.max(first, days[date]?.direct === false ? 13 : 9);
  if (date === iso(now)) first = Math.max(first, now.getHours() + 1);
  const busy = (days[date]?.busy || []).map((k) => BUSY[k]).filter(Boolean);
  const h = fc.hourly;
  // Si la salida entera no cabe en la luz que queda, se propone una más corta (mínimo 2 h).
  let out = [];
  for (let len = hours; !out.length && len >= Math.min(2, hours); len--) out = windows(date, h, busy, first, last, len);
  return out.sort((a, b) => b.score - a.score || a.from - b.from);
}

function windows(date, h, busy, first, last, hours) {
  const out = [];
  for (let from = first; from + hours <= last; from++) {
    const to = from + hours;
    if (busy.some(([a, b]) => from < b && to > a)) continue;
    const i = h.time.indexOf(`${date}T${pad(from)}:00`);
    if (i < 0 || i + hours > h.time.length) continue;
    const win = (k) => h[k].slice(i, i + hours).map((v) => v ?? 0);
    const before = h.precipitation.slice(Math.max(0, i - 6), i).reduce((a, v) => a + (v ?? 0), 0);
    const m = {
      prob: Math.max(...win('precipitation_probability')),
      mm: win('precipitation').reduce((a, v) => a + v, 0),
      gust: Math.max(...win('wind_gusts_10m')),
      temp: win('temperature_2m').reduce((a, v) => a + v, 0) / hours,
      wet: before > 1,
    };
    out.push({ from, to, score: score(m), why: why(m), temp: m.temp });
  }
  return out;
}

/** Estado de una revisión o tarea periódica. */
export function due(item, today, km) {
  if (!item.lastDate) return { state: 'nueva', text: 'Sin apuntar todavía', rank: 1 };
  const parts = [];
  let left = Infinity;
  if (item.everyDays) {
    const d = item.everyDays - daysBetween(item.lastDate, today);
    left = Math.min(left, d / item.everyDays);
    parts.push(d > 0 ? `en ${d} ${d === 1 ? 'día' : 'días'}` : d === 0 ? 'hoy' : `hace ${-d} ${d === -1 ? 'día' : 'días'}`);
  }
  if (item.everyKm && km != null && item.lastKm != null) {
    const k = Math.round(item.everyKm - (km - item.lastKm));
    left = Math.min(left, k / item.everyKm);
    parts.push(k > 0 ? `en ${k} km` : `${-k} km pasado`);
  }
  const state = left <= 0 ? 'toca' : left <= 0.15 ? 'pronto' : 'bien';
  return { state, text: parts.join(' o ') || 'Sin plazo', rank: state === 'toca' ? 0 : state === 'pronto' ? 2 : 3 };
}

export function ics({ date, from, to, title, stamp = new Date() }) {
  const t = (h) => `${date.replaceAll('-', '')}T${pad(h)}0000`;
  const utc = stamp.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const esc = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//aita//bici//ES', 'BEGIN:VEVENT',
    `UID:${date}-${from}@aita-bici`, `DTSTAMP:${utc}`, `DTSTART:${t(from)}`, `DTEND:${t(to)}`,
    `SUMMARY:${esc(title)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`,
    'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

export const isRide = (a) => /Ride/.test(a.sport_type || a.type || '');

/** Totales de bici de los 7 días que terminan hoy, y de los 7 anteriores. */
export function rideSummary(activities, today) {
  const sum = (from, to) => activities
    .filter((a) => isRide(a) && a.start_date_local.slice(0, 10) >= from && a.start_date_local.slice(0, 10) <= to)
    .reduce((t, a) => ({ n: t.n + 1, km: t.km + a.distance / 1000, up: t.up + (a.total_elevation_gain || 0) }), { n: 0, km: 0, up: 0 });
  return { week: sum(addDays(today, -6), today), prev: sum(addDays(today, -13), addDays(today, -7)) };
}

const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** Valida una copia de seguridad antes de sustituir los datos del móvil. */
export function checkBackup(b) {
  if (!obj(b) || b.app !== 'aita-bici' || !obj(b.state)) throw new Error('Este archivo no es una copia de la app.');
  const s = b.state;
  if (!obj(s.days) || !Array.isArray(s.bike) || !Array.isArray(s.tasks) || !Array.isArray(s.recipes) || !Array.isArray(s.figures)) {
    throw new Error('La copia está incompleta.');
  }
  const photos = Array.isArray(b.photos) ? b.photos : [];
  if (photos.some((p) => !obj(p) || typeof p.id !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(p.data))) {
    throw new Error('Alguna foto de la copia está dañada.');
  }
  return { state: s, photos };
}

/** Orientativo: unas 8 MET pedaleando y medio litro de agua por hora, tres cuartos si aprieta el calor. */
export const fuel = (kg, hours, temp) => ({
  water: Math.round(hours * (temp >= 24 ? 0.75 : 0.5) * 4) / 4,
  kcal: kg > 0 ? Math.round((8 * kg * hours) / 50) * 50 : null,
});
