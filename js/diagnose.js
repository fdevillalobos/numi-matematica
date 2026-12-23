// Diagnóstico de errores: dado un problema y una respuesta, dice qué pudo haber pasado.
// Módulo puro (sin DOM ni estado) para poder testearlo con Node.
//
// Cada error de procedimiento se simula columna por columna: se hace la cuenta como
// la haría alguien con esa idea equivocada. `candidatos` junta todo lo que daría
// cada error en ese problema, y de ahí salen las dos funciones: diagnose (qué
// errores dan lo que respondió) y erroresTipicos (qué daría cada error).
//
// Cuando varios patrones explican la misma respuesta, se devuelven todos en el
// orden de PRIORIDAD, que es el de la spec 01 ("Orden de prioridad"): primero el
// error de procedimiento (dice algo concreto de cómo pensó), después el desliz
// genérico. Casos que se cruzan:
//   - olvidarse de llevar es 10 menos:   sin-llevar antes que decena
//   - no descontar es 10 más:            sin-descontar antes que decena
//   - restar al revés puede dar 2 más:   resta-al-reves antes que conteo
//   - 2 + 3 → 6 (¿contó o multiplicó?):  conteo antes que otra-operacion
//   - 8 + 5 → 3 (¿restó o corrió?):      otra-operacion antes que decena
//   - 9 × 6 → 45:                        vecino-de-tabla antes que invertido
//   - 6 × 7 → 24:                        otra-tabla antes que invertido
//
// Para no hablarle de algo que no hizo:
//   - conteo no va si contando no se puede llegar ahí: una suma que da menos que
//     el sumando más grande (5 + 1 → 4) o una resta que da más que a (5 − 1 → 6).
//   - sin-llevar y llevar-escrito se buscan si algún sumando es de dos cifras o
//     más, también con la cuenta en horizontal (15 + 8 → 13).
//   - resta-al-reves, si a es mayor que 10, también en horizontal (15 − 7 → 12).
//     Con a = 10 no: 10 − 4 → 14 es haber sumado. La variante "puso 0" sólo vale en
//     columna y si la respuesta no es ya conteo.
//   - sin-descontar y hecho-en-columna (en sumas y restas), sólo si la app muestra
//     la cuenta en columna.
//   - cifra-en-decenas no va si el número de una cifra es 1.
//   - otra-tabla es sólo de la tabla de uno de los dos números (no la del 1, ni
//     responder uno de los dos), y no se agrega si ya es otra-operacion.
//   - hecho-en-columna no se agrega si ya la explica un error de procedimiento.

import { OBJETIVOS, compute, enColumna } from './cuentas.js';

export const PRIORIDAD = [
  'lectura',
  'resto',
  'sin-llevar', 'resta-al-reves', 'sin-descontar', 'llevar-escrito', 'cifra-en-decenas',
  'mult-sin-llevar', 'llevo-antes', 'decena-sin-multiplicar', 'cero-de-decenas',
  'conteo',
  'otra-operacion', 'vecino-de-tabla',
  'decena',
  'otra-tabla',
  'invertido',
  'hecho-en-columna',
  'otro',
];

export const DE_PROCEDIMIENTO = [
  'sin-llevar', 'resta-al-reves', 'sin-descontar', 'llevar-escrito', 'cifra-en-decenas',
  'mult-sin-llevar', 'llevo-antes', 'decena-sin-multiplicar', 'cero-de-decenas',
];

// ---------- Columnas ----------
// Las cifras van de las unidades hacia la izquierda: 47 -> [7, 4].
const cifras = (n) => String(n).split('').reverse().map(Number);

// Todas las formas de elegir al menos un elemento (olvidarse una vez, dos, todas).
function subconjuntos(xs) {
  let todos = [[]];
  for (const x of xs) todos = todos.concat(todos.map((s) => [...s, x]));
  return todos.slice(1).map((s) => new Set(s));
}

// Columnas que no son la última (ahí escribir las dos cifras es lo correcto).
const columnasInternas = (n) => Array.from({ length: n - 1 }, (_, i) => i);
// Columnas que pueden recibir algo de la anterior.
const columnasQueReciben = (n) => Array.from({ length: n - 1 }, (_, i) => i + 1);

// Junta lo que se escribió en cada columna (unidades primero) en un número.
const escrito = (partes) => Number(partes.slice().reverse().join(''));

// Suma en columna con las variantes: olvidar la que se lleva o escribir las dos cifras.
// Los simuladores anotan en `en` las columnas donde el error cambió algo.
function sumar(a, b, { olvida = new Set(), entera = new Set(), en = [] } = {}) {
  const x = cifras(a), y = cifras(b);
  const n = Math.max(x.length, y.length);
  const partes = [];
  let llevo = 0;
  for (let i = 0; i < n; i++) {
    const s = (x[i] || 0) + (y[i] || 0) + (olvida.has(i) ? 0 : llevo);
    if ((olvida.has(i) && llevo) || (entera.has(i) && s >= 10)) en.push(i);
    if (i === n - 1 || entera.has(i)) { partes.push(s); llevo = 0; }
    else { partes.push(s % 10); llevo = Math.floor(s / 10); }
  }
  return escrito(partes);
}

// Resta en columna. alReves: en esas columnas, si no alcanza, resta el chico del
// grande. cero: en esas, si no alcanza, pone 0. sinDescontar: en esas no descuenta
// lo que la anterior pidió. NaN si en una columna no entraría una sola cifra
// (0 que ya prestó, menos 9): eso nadie lo escribe.
function restar(a, b, { alReves = new Set(), cero = new Set(), sinDescontar = new Set(), en = [] } = {}) {
  const x = cifras(a), y = cifras(b);
  const partes = [];
  let pedi = 0;
  for (let i = 0; i < x.length; i++) {
    const d = x[i] - (sinDescontar.has(i) ? 0 : pedi) - (y[i] || 0);
    if ((sinDescontar.has(i) && pedi) || (d < 0 && (alReves.has(i) || cero.has(i)))) en.push(i);
    if (d >= 0) { partes.push(d); pedi = 0; }
    else if (alReves.has(i)) { if (d < -9) return NaN; partes.push(-d); pedi = 0; }
    else if (cero.has(i)) { partes.push(0); pedi = 0; }
    else { partes.push(d + 10); pedi = 1; }
  }
  return escrito(partes);
}

// Multiplicación de un número por una sola cifra, con las variantes de error.
// cambio: { i, valor } pone otro resultado en una columna (un hecho mal recordado).
function multiplicar(m, d, { olvida = new Set(), entera = new Set(), antes = new Set(), cambio, en = [] } = {}) {
  const x = cifras(m);
  const partes = [];
  let llevo = 0;
  for (let i = 0; i < x.length; i++) {
    let p = antes.has(i) ? (x[i] + llevo) * d : x[i] * d + (olvida.has(i) ? 0 : llevo);
    if (cambio && cambio.i === i) p = cambio.valor;
    if (((olvida.has(i) || antes.has(i)) && llevo) || (entera.has(i) && p >= 10)) en.push(i);
    if (i === x.length - 1 || entera.has(i)) { partes.push(p); llevo = 0; }
    else { partes.push(p % 10); llevo = Math.floor(p / 10); }
  }
  return escrito(partes);
}

// Resultados de una fila con un solo hecho equivocado, en una sola columna:
// el producto de al lado (una vez más o menos en la tabla), el resultado de la
// columna por 1 de más o de menos, o 0 × d = d si la cifra es 0.
function filasConUnHechoMal(m, d) {
  const x = cifras(m);
  const salidas = []; // [resultado, columna del hecho]
  let llevo = 0;
  x.forEach((c, i) => {
    const p = c * d + llevo;
    const vecinos = c === 0 ? [d + llevo] : [[c - 1, d], [c + 1, d], [c, d - 1], [c, d + 1]]
      .filter(([u, v]) => u >= 1 && u <= 10 && v >= 1 && v <= 10)
      .map(([u, v]) => u * v + llevo);
    for (const valor of [...vecinos, p - 1, p + 1]) {
      if (valor >= 0) salidas.push([multiplicar(m, d, { cambio: { i, valor } }), i]);
    }
    llevo = Math.floor(p / 10);
  });
  return salidas.filter(([v]) => v !== m * d);
}

// En sumas y restas, un hecho mal en una columna que no sea la de las unidades:
// 1 o 2 de más o de menos. En las unidades eso ya es 'conteo'.
function unHechoMalSumaResta(op, a, b) {
  const x = cifras(a), y = cifras(b);
  const n = Math.max(x.length, y.length);
  const salidas = [];
  let acarreo = 0;
  for (let i = 0; i < n; i++) {
    const u = x[i] || 0, v = y[i] || 0;
    const r = op === 'add' ? u + v + acarreo : u - acarreo - v;
    const hayCuenta = acarreo > 0 || (i < x.length && i < y.length);
    if (i > 0 && hayCuenta) {
      const bien = op === 'add' ? r : (r + 10) % 10;
      for (const delta of [-2, -1, 1, 2]) {
        const mal = bien + delta;
        if (mal >= 0 && mal <= (op === 'add' ? 19 : 9)) salidas.push([compute(op, a, b) + delta * 10 ** i, i]);
      }
    }
    acarreo = op === 'add' ? Math.floor(r / 10) : Number(r < 0);
  }
  return salidas;
}

// ---------- Qué daría cada error ----------
// Las cifras dadas vuelta, o null si no cambia nada o quedaría con un 0 adelante.
function darVuelta(n) {
  const e = String(n), v = [...e].reverse().join('');
  return e.length > 1 && v !== e && v[0] !== '0' ? Number(v) : null;
}

function deSumaResta(problema, c, anotar) {
  const { op, a, b } = problema;
  const n = Math.max(String(a).length, String(b).length);
  const suma = op === 'add';

  // Prueba una variante de la cuenta y anota el resultado con sus columnas.
  const probar = (cuenta, variante, etiqueta) => {
    const en = [];
    anotar(cuenta(a, b, { ...variante, en }), etiqueta, { en });
  };

  // Contando hacia adelante no se baja del sumando más grande; hacia atrás no se pasa de a.
  for (const d of [-2, -1, 1, 2]) if (suma ? c + d >= Math.max(a, b) : c + d <= a) anotar(c + d, 'conteo');
  anotar(c - 10, 'decena');
  anotar(c + 10, 'decena');
  if (suma) { anotar(Math.abs(a - b), 'otra-operacion'); anotar(a * b, 'otra-operacion'); }
  else anotar(a + b, 'otra-operacion');

  // Con un número de una cifra: lo sumó o restó en las decenas, solo o además.
  const cifra = Math.min(a, b), otro = Math.max(a, b);
  if (cifra >= 2 && cifra <= 9 && otro >= 10 && (suma || b === cifra)) {
    const signo = suma ? 1 : -1;
    anotar(otro + signo * cifra * 10, 'cifra-en-decenas', { en: [1] });
    anotar(c + signo * cifra * 10, 'cifra-en-decenas', { en: [1] });
  }

  if (suma && Math.max(a, b) >= 10) {
    for (const olvida of subconjuntos(columnasQueReciben(n))) probar(sumar, { olvida }, 'sin-llevar');
    for (const entera of subconjuntos(columnasInternas(n))) probar(sumar, { entera }, 'llevar-escrito');
  }
  const todas = Array.from({ length: n }, (_, i) => i);
  if (!suma && a > 10 && a >= b) {
    for (const alReves of subconjuntos(todas)) probar(restar, { alReves }, 'resta-al-reves');
  }

  if (!enColumna(problema)) return;
  if (!suma && a >= b) {
    // "Puso 0" en una o más columnas; en las otras pudo pedir o restar al revés.
    for (const cero of subconjuntos(todas)) {
      for (const alReves of [new Set(), ...subconjuntos(todas.filter((i) => !cero.has(i)))]) {
        const en = [];
        const v = restar(a, b, { alReves, cero, en });
        if (v !== restar(a, b, { alReves })) anotar(v, 'resta-al-reves', { salvoSi: 'conteo', en });
      }
    }
    for (const sinDescontar of subconjuntos(columnasQueReciben(n))) probar(restar, { sinDescontar }, 'sin-descontar');
  }
  if (c >= 0) for (const [v, i] of unHechoMalSumaResta(op, a, b)) anotar(v, 'hecho-en-columna', { en: [i] });
}

function deMultiplicacion(a, b, c, anotar) {
  anotar(a + b, 'otra-operacion');
  anotar(Math.abs(a - b), 'otra-operacion');

  const mayor = Math.max(a, b), menor = Math.min(a, b);

  if (mayor <= 10) { // tabla
    const vecinos = [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]]
      .filter(([x, y]) => x >= 1 && y >= 1)
      .map(([x, y]) => x * y);
    for (const v of vecinos) anotar(v, 'vecino-de-tabla');
    for (const tabla of [a, b]) {
      if (tabla === 1) continue;
      for (let k = 1; k <= 10; k++) {
        const v = tabla * k;
        if (v !== a && v !== b && !vecinos.includes(v)) anotar(v, 'otra-tabla');
      }
    }
  } else if (menor <= 9) { // en columna, por una cifra
    const n = String(mayor).length;
    const probar = (variante, etiqueta) => {
      const en = [];
      anotar(multiplicar(mayor, menor, { ...variante, en }), etiqueta, { en });
    };
    for (const s of subconjuntos(columnasQueReciben(n))) {
      probar({ olvida: s }, 'mult-sin-llevar');
      probar({ antes: s }, 'llevo-antes');
    }
    for (const entera of subconjuntos(columnasInternas(n))) probar({ entera }, 'llevar-escrito');

    // Multiplica las unidades y baja las demás cifras, sumando o no lo que se llevaba.
    const unidades = (mayor % 10) * menor;
    const resto = Math.floor(mayor / 10);
    for (const r of [resto, resto + Math.floor(unidades / 10)]) anotar(r * 10 + (unidades % 10), 'decena-sin-multiplicar', { en: [1] });

    for (const [v, i] of filasConUnHechoMal(mayor, menor)) anotar(v, 'hecho-en-columna', { en: [i] });
  } else { // dos cifras o más por dos cifras: el mayor va arriba, un renglón por cada cifra del otro
    const abajo = cifras(menor);
    anotar(abajo.reduce((t, d) => t + mayor * d, 0), 'cero-de-decenas', { en: [1] });
    abajo.forEach((d, i) => {
      // Sin columna: con dos renglones, "columna" no alcanza para decir dónde fue.
      for (const [fila] of filasConUnHechoMal(mayor, d)) anotar(c - mayor * d * 10 ** i + fila * 10 ** i, 'hecho-en-columna');
    });
  }
}

// División exacta. Con resto, los errores se miran aparte (ver diagnose).
function deDivision(a, b, q, anotar) {
  if (q <= 10) { anotar(q - 1, 'vecino-de-tabla'); anotar(q + 1, 'vecino-de-tabla'); }
  for (const v of [a - b, a + b, a * b]) anotar(v, 'otra-operacion');
}

// El número que falta (a + ☐ = c): la respuesta esperada es b.
function deFaltante(op, a, b, anotar) {
  if (op === 'add' || op === 'sub') {
    for (const d of [-2, -1, 1, 2]) anotar(b + d, 'conteo');
    anotar(b - 10, 'decena');
    anotar(b + 10, 'decena');
    if (op === 'add') anotar(a + compute(op, a, b), 'otra-operacion');
  } else {
    anotar(b - 1, 'vecino-de-tabla');
    anotar(b + 1, 'vecino-de-tabla');
  }
}

// Map de resultado equivocado -> etiquetas que lo explican. Si se pasa `donde`, se
// llena con resultado -> etiqueta -> primera columna equivocada de cada explicación.
function candidatos(problema, donde) {
  const { op, a, b, format } = problema;
  const faltante = format === 'missing';
  const esperado = faltante ? b : op === 'div' ? Math.floor(a / b) : compute(op, a, b);
  const mapa = new Map();
  const anotar = (v, etiqueta, { salvoSi, en } = {}) => {
    if (!Number.isInteger(v) || v < 0 || v === esperado) return;
    if (donde && en?.length) {
      if (!donde.has(v)) donde.set(v, new Map());
      if (!donde.get(v).has(etiqueta)) donde.get(v).set(etiqueta, new Set());
      donde.get(v).get(etiqueta).add(Math.min(...en));
    }
    if (!mapa.has(v)) mapa.set(v, new Set());
    if (!mapa.get(v).has(salvoSi)) mapa.get(v).add(etiqueta);
  };
  if (faltante) deFaltante(op, a, b, anotar);
  else if (op === 'add' || op === 'sub') deSumaResta(problema, esperado, anotar);
  else if (op === 'mul') deMultiplicacion(a, b, esperado, anotar);
  else if (op === 'div' && b > 0) deDivision(a, b, esperado, anotar);
  const vuelta = darVuelta(esperado);
  if (vuelta !== null) anotar(vuelta, 'invertido');
  return mapa;
}

// Saca las etiquetas que sobran y las deja en el orden de prioridad.
function ordenar(etiquetas) {
  const s = new Set(etiquetas);
  if (DE_PROCEDIMIENTO.some((t) => s.has(t))) s.delete('hecho-en-columna');
  if (s.has('otra-operacion')) s.delete('otra-tabla');
  if (!s.size) s.add('otro');
  return PRIORIDAD.filter((t) => s.has(t));
}

// ---------- Lectura de la respuesta ----------
const entero = (v) => {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v < 1e7 ? v : null;
  if (typeof v === 'string' && /^\s*\d{1,6}\s*$/.test(v)) return Number(v);
  return null;
};

// Devuelve { cociente, resto } (resto null si no lo dio) o null si no es un número.
function leer(given) {
  if (given && typeof given === 'object') {
    const cociente = entero(given.cociente), resto = entero(given.resto);
    return cociente === null || resto === null ? null : { cociente, resto };
  }
  const conResto = typeof given === 'string' && /^\s*(\d{1,6})\s*r\s*(\d{1,6})\s*$/i.exec(given);
  if (conResto) return { cociente: Number(conResto[1]), resto: Number(conResto[2]) };
  const n = entero(given);
  return n === null ? null : { cociente: n, resto: null };
}

/**
 * ¿Respondió en menos de un tercio del tiempo objetivo? Va aparte de diagnose: la
 * etiqueta 'apurada' la agrega quien registra el intento errado, al final de tags.
 * El objetivo (en segundos) es problema.target o el del nivel; sin datos, false.
 */
export function esApurada(problema, ms) {
  const target = problema.target ?? OBJETIVOS[problema.skill];
  return Number.isFinite(ms) && ms >= 0 && Number.isFinite(target) && ms < (target * 1000) / 3;
}

/**
 * diagnose(problema, respuesta) -> string[] de más a menos probable.
 * problema: { op, a, b, format?, skill?, target? }
 * respuesta: texto, número, { cociente, resto } o { given, misread }
 * Correcta: [] (aunque venga con misread). Lectura equivocada: ['lectura'].
 * Sin patrón: ['otro'].
 */
export function diagnose(problema, respuesta) {
  const envuelta = respuesta !== null && typeof respuesta === 'object' && !('cociente' in respuesta);
  const { given, misread } = envuelta ? respuesta : { given: respuesta };
  const leido = leer(given);
  if (!leido) return [misread ? 'lectura' : 'otro'];

  const { op, a, b, format } = problema;
  const n = leido.cociente;

  if (op === 'div' && format !== 'missing') {
    const q = Math.floor(a / b), r = a - q * b;
    const sobra = leido.resto ?? 0; // no decir el resto es lo mismo que decir que sobra 0
    if (n === q && sobra === r) return [];
    if (misread) return ['lectura'];
    if (!(b > 0)) return ['otro'];
    if (sobra >= b || n === q) return ['resto'];
    const etiquetas = new Set(candidatos(problema).get(n));
    if (sobra) etiquetas.delete('otra-operacion');
    return ordenar(etiquetas);
  }

  const esperado = format === 'missing' ? b : compute(op, a, b);
  const conResto = leido.resto !== null;
  if (!conResto && n === esperado) return [];
  if (misread) return ['lectura'];
  return ordenar(conResto ? [] : candidatos(problema).get(n));
}

// Los dos números del hecho de al lado que da n, o null si no hay uno solo (en 6 × 6,
// 30 es tanto 5 × 6 como 6 × 5).
function hechoVecino({ op, a, b }, n) {
  if (op === 'div') return [b, n];
  const pares = [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]].filter(([x, y]) => x >= 1 && y >= 1 && x * y === n);
  return pares.length === 1 ? pares[0] : null;
}

// La primera columna equivocada, sólo si todas las explicaciones coinciden. Cuando hay
// errores de procedimiento cuentan todos los que explican la respuesta: en 52 − 37 → 25
// pudo restar al revés (unidades) o no descontar (decenas), y no se sabe cuál.
function columnaDe(problema, n, tags, etiqueta) {
  const donde = new Map();
  candidatos(problema, donde);
  const cuentan = DE_PROCEDIMIENTO.includes(etiqueta) ? tags.filter((t) => DE_PROCEDIMIENTO.includes(t)) : [etiqueta];
  const columnas = new Set(cuentan.flatMap((t) => [...(donde.get(n)?.get(t) ?? [])]));
  return columnas.size === 1 ? [...columnas][0] : null;
}

/**
 * detalle(problema, respuesta, etiqueta) -> { columna?, signo?, vecino? }: dónde y
 * para qué lado fue el error, para elegir la pista. No diagnostica ni guarda nada:
 * se recalcula del intento. Sólo trae lo que se sabe sin dudas; si la etiqueta no
 * explica la respuesta, {}.
 *   columna  0 = unidades. La primera columna donde hay que mirar (errores de
 *            procedimiento y hecho-en-columna); en cifra-en-decenas, donde sumó la cifra.
 *            La cifra que escribió ahí puede coincidir con la buena.
 *   signo    'sobra' | 'falta' (conteo y decena).
 *   vecino   [x, y], el hecho que respondió, en el orden de a × b (vecino-de-tabla).
 *            En una división, [divisor, lo que respondió].
 */
export function detalle(problema, respuesta, etiqueta) {
  const envuelta = respuesta !== null && typeof respuesta === 'object' && !('cociente' in respuesta);
  const given = envuelta ? respuesta.given : respuesta; // misread no cambia la cuenta
  const tags = diagnose(problema, given);
  const leido = leer(given);
  if (!leido || !tags.includes(etiqueta)) return {};

  const { op, a, b, format } = problema;
  const n = leido.cociente;

  if (etiqueta === 'conteo' || etiqueta === 'decena') {
    const esperado = format === 'missing' ? b : compute(op, a, b);
    return { signo: n > esperado ? 'sobra' : 'falta' };
  }
  if (format === 'missing') return {};
  if (etiqueta === 'vecino-de-tabla') {
    const vecino = hechoVecino(problema, n);
    return vecino ? { vecino } : {};
  }
  const columna = columnaDe(problema, n, tags, etiqueta);
  return columna === null ? {} : { columna };
}

/**
 * erroresTipicos(problema) -> [{ valor, etiqueta }]: lo que daría cada error que
 * aplica a ese problema, sin la respuesta correcta, sin repetidos ni negativos. Si
 * un valor sale de varios patrones, queda la etiqueta de mayor prioridad. Van de la
 * etiqueta más probable a la menos. 'lectura' no aplica.
 * En una división con resto (todavía no hay niveles) devuelve [].
 */
export function erroresTipicos(problema) {
  const { op, a, b, format } = problema;
  if (op === 'div' && format !== 'missing' && a % b !== 0) return [];
  return [...candidatos(problema)]
    .filter(([, etiquetas]) => etiquetas.size)
    .map(([valor, etiquetas]) => ({ valor, etiqueta: ordenar(etiquetas)[0] }))
    .sort((x, y) => PRIORIDAD.indexOf(x.etiqueta) - PRIORIDAD.indexOf(y.etiqueta) || x.valor - y.valor);
}
