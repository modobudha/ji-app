// Sugerencias para su hijo: se envían desde la app, sin abrir su correo.
import { state, save, h, toast } from './core.js';

// Clave de web3forms.com ligada al correo que recibe. Está pensada para ir en la web.
export const KEY = '26bc7ff9-ba87-4223-bb80-70119df9cbe1';
// Su correo, puesto de antemano para que no tenga que escribir nada.
export const SENDERS = ['josuiturregui'].map((x) => [x, 'gmail.com'].join('@'));
let busy = false;
let other = false;

export async function send(key, { email, subject, message }) {
  // Como formulario, no como JSON: así el navegador no hace la consulta previa, que el servicio rechaza.
  const body = new FormData();
  for (const [k, x] of Object.entries({ access_key: key, from_name: 'J.bizi', email, subject, message })) if (x) body.append(k, x);
  const r = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { accept: 'application/json' },
    body,
    signal: AbortSignal.timeout(20000),
  });
  if (!(await r.json()).success) throw new Error(r.status);
}

export function pide() {
  const d = (state.draft ||= { subject: '', message: '' });
  // Se guarda lo escrito: si falla el envío o sale de la app, no se pierde.
  const field = (tag, id, props, get, set) => h(tag, { id, ...props, value: get, oninput: (e) => { set(e.target.value); save(); } });
  const from = state.email || SENDERS[0];
  const mail = field('input', 'm-from', { type: 'email', required: true, autocomplete: 'email' }, SENDERS.includes(from) ? '' : from, (v) => { state.email = v; });
  const box = h('div', null, h('label', { for: 'm-from' }, 'Otro correo'), mail);
  const pick = h('select', {
    id: 'm-who',
    onchange: (e) => {
      other = !e.target.value;
      state.email = e.target.value;
      save();
      box.hidden = mail.disabled = !other;
      if (other) { mail.value = ''; mail.focus(); }
    },
  }, SENDERS.map((x) => h('option', { value: x }, x)), h('option', { value: '' }, 'Otro correo…'));
  const custom = other || !SENDERS.includes(from);
  pick.value = custom ? '' : from;
  box.hidden = mail.disabled = !custom;
  const subject = field('input', 'm-subject', { required: true, maxlength: 120 }, d.subject, (v) => { d.subject = v; });
  const message = field('textarea', 'm-body', { required: true, rows: 8, maxlength: 5000 }, d.message, (v) => { d.message = v; });
  const button = h('button', { class: 'primary wide', disabled: busy }, 'Enviar');
  return [
    h('h2', null, 'Pídele a tu hijo'),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        busy = button.disabled = true;
        try {
          await send(KEY, { email: state.email || SENDERS[0], ...d });
          Object.assign(d, { subject: '', message: '' });
          subject.value = message.value = '';
          save();
          toast('Enviado. Ya lo tiene.');
        } catch { toast('No se ha enviado. Lo dejo escrito para reintentar.'); }
        busy = button.disabled = false;
      },
    },
    h('label', { for: 'm-who' }, 'Desde tu correo'), pick, box,
    h('label', { for: 'm-subject' }, 'Asunto'), subject,
    h('label', { for: 'm-body' }, 'Qué quieres cambiar o proponer'), message,
    button),
  ];
}
