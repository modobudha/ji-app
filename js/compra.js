// Lógica pura de la compra: entender un dictado y aprender el recorrido.
// El orden de partida es una suposición: el real se aprende al ir tachando en la tienda.
export const SECTIONS = {
  fruta: 'Fruta y verdura', pan: 'Panadería', carne: 'Carne', charcu: 'Charcutería y quesos', pesca: 'Pescado',
  despensa: 'Pasta, arroz y conservas', aceite: 'Aceite, salsas y especias', desayuno: 'Desayuno y dulces',
  aperitivo: 'Aperitivos', bebidas: 'Bebidas', lacteos: 'Leche, huevos y yogures', congelados: 'Congelados',
  limpieza: 'Limpieza', higiene: 'Higiene', otros: 'Otros',
};

const WORDS = {
  fruta: 'plátano,manzana,pera,naranja,mandarina,limón,kiwi,fresa,uva,melón,sandía,piña,aguacate,tomate,lechuga,ensalada,cebolla,cebolleta,ajo,patata,zanahoria,pimiento,pimiento verde,pimiento rojo,calabacín,berenjena,pepino,puerro,champiñón,seta,espinaca,brócoli,coliflor,calabaza,perejil,fruta,verdura',
  pan: 'pan,barra de pan,pan de molde,pan integral,pan rallado,croissant,bollo,magdalena,pan de hamburguesa,picos,colines,masa de hojaldre',
  carne: 'pollo,pechuga de pollo,muslo de pollo,carne picada,ternera,filete,cerdo,lomo,costilla,hamburguesa,salchicha,pavo,conejo,albóndiga',
  charcu: 'jamón,jamón york,jamón serrano,chorizo,salchichón,pavo en lonchas,fuet,queso,queso rallado,queso en lonchas,queso fresco,queso de untar,mozzarella,paté,bacon',
  pesca: 'merluza,salmón,bacalao,gamba,langostino,anchoa,boquerón,mejillón,calamar,pescado,surimi',
  despensa: 'arroz,pasta,macarrón,espagueti,fideo,lenteja,garbanzo,alubia,harina,atún,sardina,maíz,tomate frito,tomate triturado,caldo,caldo de pollo,sopa,puré,conserva,espárrago,levadura',
  aceite: 'aceite,aceite de oliva,aceite de girasol,vinagre,sal,pimienta,pimentón,orégano,canela,azafrán,mayonesa,ketchup,mostaza,salsa,soja',
  desayuno: 'café,cápsulas de café,cacao,colacao,té,manzanilla,infusión,azúcar,edulcorante,miel,mermelada,galleta,cereales,avena,chocolate,crema de cacao,helado de barra,leche condensada',
  aperitivo: 'patatas fritas,aceituna,frutos secos,nuez,almendra,cacahuete,pipa,palomitas,pepinillo',
  bebidas: 'agua,cerveza,cerveza sin alcohol,vino,vino tinto,vino blanco,sidra,refresco,coca cola,tónica,zumo,bebida isotónica,gaseosa',
  lacteos: 'leche,leche de avena,bebida de soja,huevo,yogur,yogur griego,mantequilla,margarina,nata,nata para montar,flan,natillas,cuajada,arroz con leche,kéfir',
  congelados: 'helado,pizza,croqueta,guisante,verdura congelada,patatas congeladas,hielo,san jacobo',
  limpieza: 'detergente,suavizante,lavavajillas,pastillas de lavavajillas,lejía,limpiacristales,friegasuelos,estropajo,bayeta,bolsas de basura,papel de cocina,papel de aluminio,film,servilletas,amoniaco',
  higiene: 'papel higiénico,champú,gel,desodorante,pasta de dientes,cepillo de dientes,maquinilla,espuma de afeitar,crema,pañuelos,tiritas,jabón de manos,colonia',
};

const MODIFIERS = new Set(('desnatada semidesnatada entera integral integrales sin lactosa gluten azucar azucarado natural naturales ' +
  'light zero grande grandes pequeño pequeños maduro maduros verde verdes rojo rojos blanco tinto fresco fresca frescos ' +
  'griego de del con la el los las').split(' '));
const NUMBERS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, media: '½', medio: '½' };
const UNITS = new Set('kilo kilos gramo gramos litro litros paquete paquetes bote botes lata latas botella botellas caja cajas bolsa bolsas docena docenas brick bricks pack packs bandeja bandejas'.split(' '));
const SPLIT = new Set(['y', 'e', 'tambien', 'ademas', 'luego', 'mas', 'coma', ',']);
const CONNECT = new Set(['de', 'del', 'con', 'sin', 'la', 'el', 'los', 'las']);

export const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
/** Clave que iguala singular y plural: "yogures" = "yogur", "tomates" = "tomate". */
export const key = (s) => plain(s).split(/\s+/).map((w) => (w.length > 3 ? w.replace(/(es|s)$/, '').replace(/e$/, '') : w)).join(' ');

const BASE = new Map();
for (const [section, list] of Object.entries(WORDS)) for (const name of list.split(',')) BASE.set(key(name), { name, section });

export function lookup(name, known = {}) {
  const k = key(name);
  if (known[k]) return known[k];
  if (BASE.has(k)) return BASE.get(k);
  // "leche desnatada" es de la sección de "leche".
  const words = k.split(' ');
  for (let n = words.length - 1; n > 0; n--) {
    const base = BASE.get(words.slice(0, n).join(' '));
    if (base) return { name, section: base.section };
  }
  return null;
}

/** "dos de yogures leche desnatada y pan" → [{name, qty, section, unsure}] */
export function parse(text, known = {}) {
  const words = text.replace(/[.;\n]/g, ' , ').replace(/,/g, ' , ').split(/\s+/).filter(Boolean);
  const out = [];
  let qty = [], unknown = [];
  const flush = () => {
    while (unknown.length && CONNECT.has(plain(unknown.at(-1)))) unknown.pop();
    if (unknown.length) {
      const name = unknown.join(' ');
      out.push({ name, qty: qty.join(' '), section: 'otros', unsure: true });
      qty = [];
    }
    unknown = [];
  };
  for (let i = 0; i < words.length;) {
    const w = plain(words[i]);
    if (SPLIT.has(w)) { flush(); i++; continue; }
    let found = null, len = 0;
    for (let n = Math.min(4, words.length - i); n > 0 && !found; n--) {
      const k = key(words.slice(i, i + n).join(' '));
      found = known[k] || BASE.get(k) || null;
      len = n;
    }
    if (found) {
      flush();
      let name = found.name;
      i += len;
      const extra = [];
      while (i < words.length && MODIFIERS.has(plain(words[i]))) extra.push(words[i++]);
      while (extra.length && CONNECT.has(plain(extra.at(-1)))) { extra.pop(); i--; }
      if (extra.length) name = `${name} ${extra.join(' ')}`;
      out.push({ name, qty: qty.join(' '), section: found.section, unsure: false, img: found.img });
      qty = [];
    } else if (NUMBERS[w] !== undefined || /^\d+$/.test(w) || UNITS.has(w)) {
      flush();
      qty.push(NUMBERS[w] !== undefined ? String(NUMBERS[w]) : words[i]);
      i++;
    } else if (qty.length && !unknown.length && CONNECT.has(w)) {
      i++; // "kilo de …"
    } else {
      unknown.push(words[i]);
      i++;
    }
  }
  flush();
  return out;
}

/** Recoloca las secciones visitadas según el orden en que se han ido tachando; las demás no se mueven. */
export function learnRoute(route, ticked) {
  const seen = [...new Set(ticked)].filter((s) => route.includes(s));
  if (seen.length < 2) return route;
  const slots = route.map((s, i) => (seen.includes(s) ? i : -1)).filter((i) => i >= 0);
  const next = [...route];
  slots.forEach((slot, n) => { next[slot] = seen[n]; });
  return next;
}
