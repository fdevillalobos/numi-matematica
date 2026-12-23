// Motor de matemática: niveles, generación de problemas, dominio y adaptación.
// Módulo puro (sin DOM) para poder testearlo con Node.

import { OBJETIVOS, compute } from './cuentas.js';
import { DE_PROCEDIMIENTO, erroresTipicos } from './diagnose.js';

export { compute };

let rand = Math.random;
export function setRandom(fn) { rand = fn; }
export const azar = () => rand(); // para módulos que reciben el azar como parámetro

const rnd = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const OPS = {
  add: { sym: '+', word: 'más' },
  sub: { sym: '−', word: 'menos' },
  mul: { sym: '×', word: 'por' },
  div: { sym: '÷', word: 'dividido' },
};

export const WORLDS = [
  { id: 'add', name: 'Isla de las Sumas', short: 'Sumas', emoji: '🏝️', color: '#FF8A3D', dark: '#D9631A', soft: '#FFE3CC' },
  { id: 'sub', name: 'Bosque de las Restas', short: 'Restas', emoji: '🌳', color: '#2EC27E', dark: '#1E9A60', soft: '#D3F5E3' },
  { id: 'mul', name: 'Galaxia de las Multiplicaciones', short: 'Multiplicar', emoji: '🚀', color: '#8B5CF6', dark: '#6A3FD6', soft: '#E9E0FF' },
  { id: 'div', name: 'Castillo de las Divisiones', short: 'Dividir', emoji: '🏰', color: '#3B9EFF', dark: '#1F7AD6', soft: '#D9ECFF' },
];

const digits = (n) => ({ t: Math.floor(n / 10) % 10, u: n % 10 });

// Cada nivel: id, mundo, nombre y generador -> [a, b]. Los segundos objetivo
// (fluidez, `target`) están en cuentas.js.
// familia: niveles donde el mismo error significa lo mismo. tipo: 'hecho' (se sabe de
// memoria) o 'procedimiento' (en columna o en pasos). idea: lección que lo presenta.
const tableGen = (tables) => () => {
  const t = pick(tables);
  const x = rnd(1, 10);
  return chance(0.3) ? [x, t] : [t, x];
};
const divGen = (divisors) => () => {
  const d = pick(divisors);
  const q = rnd(1, 10);
  return [d * q, d];
};

export const SKILLS = [
  // Sumas
  { id: 'add1', op: 'add', familia: 'suma-chica', tipo: 'hecho', name: 'Sumas hasta 5', gen: () => { const a = rnd(1, 4); return [a, rnd(1, 5 - a)]; } },
  { id: 'add2', op: 'add', familia: 'suma-chica', tipo: 'hecho', name: 'Sumas hasta 10', gen: () => { let a, b; do { a = rnd(1, 9); b = rnd(1, 10 - a); } while (a + b < 5); return [a, b]; } },
  { id: 'add3', op: 'add', familia: 'suma-chica', tipo: 'hecho', name: 'Sumas hasta 20', gen: () => {
    if (chance(0.7)) { let a, b; do { a = rnd(2, 9); b = rnd(2, 9); } while (a + b < 11); return [a, b]; }
    const a = rnd(11, 18); return [a, rnd(1, 9 - (a % 10))];
  } },
  { id: 'add4', op: 'add', familia: 'suma-dos-cifras', tipo: 'procedimiento', name: 'Decenas y unidades', gen: () => {
    if (chance(0.3)) { const a = rnd(1, 8); return [a * 10, rnd(1, 9 - a) * 10]; }
    let a; do { a = rnd(11, 88); } while (a % 10 === 9); return [a, rnd(1, 9 - (a % 10))];
  } },
  { id: 'add5', op: 'add', familia: 'suma-dos-cifras', tipo: 'procedimiento', name: 'Dos cifras sin llevar', gen: () => {
    const t1 = rnd(1, 8), t2 = rnd(1, 9 - t1), u1 = rnd(0, 9), u2 = rnd(0, 9 - u1);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  // Llevando: muchos pasitos y mucha práctica en cada uno (need = lecciones con 2⭐ para avanzar).
  { id: 'add5c', op: 'add', familia: 'suma-llevando', tipo: 'procedimiento', name: 'Llevando con una cifra', need: 4, gen: () => {
    const t1 = rnd(1, 8), u1 = rnd(2, 9); return [t1 * 10 + u1, rnd(10 - u1, 9)];
  } },
  { id: 'add6', op: 'add', familia: 'suma-llevando', tipo: 'procedimiento', name: 'Dos cifras llevando', need: 4, gen: () => {
    const t1 = rnd(1, 7), t2 = rnd(1, 8 - t1); let u1, u2; do { u1 = rnd(1, 9); u2 = rnd(1, 9); } while (u1 + u2 < 10);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  { id: 'add6b', op: 'add', familia: 'suma-llevando', tipo: 'procedimiento', name: 'Llevando: ¡más práctica!', need: 4, gen: () => {
    const t1 = rnd(1, 7), t2 = rnd(1, 8 - t1); let u1, u2; do { u1 = rnd(3, 9); u2 = rnd(3, 9); } while (u1 + u2 < 12);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  { id: 'add6c', op: 'add', familia: 'suma-llevando', tipo: 'procedimiento', name: 'Llevando y pasando el 100', need: 3, gen: () => {
    let t1, t2, u1, u2;
    do { t1 = rnd(2, 9); t2 = rnd(1, 9); u1 = rnd(1, 9); u2 = rnd(1, 9); } while (u1 + u2 < 10 || t1 + t2 + 1 < 10 || t1 + t2 + 1 > 19);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  { id: 'add7', op: 'add', familia: 'suma-tres-cifras', tipo: 'procedimiento', name: 'Tres cifras', gen: () => { const a = rnd(100, 799); return [a, rnd(100, 999 - a)]; } },
  // Restas
  { id: 'sub1', op: 'sub', familia: 'resta-chica', tipo: 'hecho', name: 'Restas hasta 5', gen: () => { const a = rnd(2, 5); return [a, rnd(1, a - 1)]; } },
  { id: 'sub2', op: 'sub', familia: 'resta-chica', tipo: 'hecho', name: 'Restas hasta 10', gen: () => { const a = rnd(5, 10); return [a, rnd(1, a - 1)]; } },
  { id: 'sub3', op: 'sub', familia: 'resta-chica', tipo: 'hecho', name: 'Restas hasta 20', gen: () => {
    if (chance(0.7)) { const a = rnd(11, 18); return [a, rnd((a % 10) + 1, 9)]; }
    let a; do { a = rnd(12, 19); } while (a % 10 === 0); return [a, rnd(1, a % 10)];
  } },
  { id: 'sub4', op: 'sub', familia: 'resta-dos-cifras', tipo: 'procedimiento', name: 'Dos cifras menos una', gen: () => {
    let a; do { a = rnd(21, 99); } while (a % 10 === 0); return [a, rnd(1, a % 10)];
  } },
  { id: 'sub5', op: 'sub', familia: 'resta-dos-cifras', tipo: 'procedimiento', name: 'Dos cifras sin pedir', gen: () => {
    const t1 = rnd(2, 9), t2 = rnd(1, t1 - 1), u1 = rnd(0, 9), u2 = rnd(0, u1);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  { id: 'sub6', op: 'sub', familia: 'resta-prestando', tipo: 'procedimiento', name: 'Pidiendo prestado', gen: () => {
    const t1 = rnd(2, 9), t2 = rnd(1, t1 - 1), u1 = rnd(0, 8), u2 = rnd(u1 + 1, 9);
    return [t1 * 10 + u1, t2 * 10 + u2];
  } },
  { id: 'sub7', op: 'sub', familia: 'resta-prestando', tipo: 'procedimiento', name: 'Tres cifras', gen: () => { const a = rnd(200, 999); return [a, rnd(100, a - 1)]; } },
  // Multiplicaciones
  { id: 'mul1', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tablas del 1, 2 y 10', tables: [1, 2, 10] },
  { id: 'mul2', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 5', tables: [5] },
  { id: 'mul3', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 3', tables: [3] },
  { id: 'mul4', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 4', tables: [4] },
  { id: 'mul5', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 6', tables: [6] },
  { id: 'mul6', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 7', tables: [7] },
  { id: 'mul7', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 8', tables: [8] },
  { id: 'mul8', op: 'mul', familia: 'tablas', tipo: 'hecho', name: 'Tabla del 9', tables: [9] },
  { id: 'mul9', op: 'mul', familia: 'tablas', tipo: 'hecho', name: '¡Todas las tablas!', tables: [2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { id: 'mul10', op: 'mul', familia: 'mult-una-cifra', tipo: 'procedimiento', name: 'Grandes por una cifra', gen: () => [rnd(11, 49), rnd(2, 9)] },
  // Divisiones
  { id: 'div1', op: 'div', familia: 'division', tipo: 'hecho', idea: 'idea-repartir', name: 'Dividir por 2, 5 y 10', divisors: [2, 5, 10] },
  { id: 'div2', op: 'div', familia: 'division', tipo: 'hecho', idea: 'idea-repartir', name: 'Dividir por 3 y 4', divisors: [3, 4] },
  { id: 'div3', op: 'div', familia: 'division', tipo: 'hecho', idea: 'idea-repartir', name: 'Dividir por 6, 7, 8 y 9', divisors: [6, 7, 8, 9] },
  { id: 'div4', op: 'div', familia: 'division', tipo: 'hecho', idea: 'idea-repartir', name: '¡Todas las divisiones!', divisors: [2, 3, 4, 5, 6, 7, 8, 9, 10] },
];
for (const s of SKILLS) {
  s.target = OBJETIVOS[s.id];
  if (s.tables) s.gen = tableGen(s.tables);
  if (s.divisors) s.gen = divGen(s.divisors);
}
export const SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const skillsOf = (op) => SKILLS.filter((s) => s.op === op);
export const worldOf = (skillId) => WORLDS.find((w) => w.id === SKILL[skillId].op);
export function nextSkill(skillId) {
  const list = skillsOf(SKILL[skillId].op);
  const i = list.findIndex((s) => s.id === skillId);
  return list[i + 1] || null;
}

// ---------- Idea pendiente ----------
// Un nivel con idea pendiente es uno que la app no le pone adelante por su cuenta.
// Lo que ella elige en el mapa no pasa por acá.
export function ideaPendiente(state, skillId) {
  const { idea } = SKILL[skillId];
  return Boolean(idea) && !state.ideas?.[idea];
}
const disponible = (state, skillId) => Boolean(state.skills[skillId]?.unlocked) && !ideaPendiente(state, skillId);
// Con reloj (globos y carrera) sólo entran hechos (M-10).
const conRelojSirve = (state, s) => s.tipo === 'hecho' && disponible(state, s.id);
// ¿La operación tiene algún nivel disponible (abierto y sin idea pendiente)?
export const opDisponible = (state, op) => skillsOf(op).some((s) => disponible(state, s.id));
// ¿La operación se ofrece en la carrera? Necesita algún hecho disponible.
export const opEnCarrera = (state, op) => skillsOf(op).some((s) => conRelojSirve(state, s));

// Clave de "hecho" para tablas/divisiones (repaso espaciado) o null.
export function factKey(op, a, b) {
  if (op === 'mul' && a <= 10 && b <= 10) return `m${Math.min(a, b)}x${Math.max(a, b)}`;
  if (op === 'div') return `d${a}/${b}`;
  if ((op === 'add' || op === 'sub') && a <= 20 && b <= 20) return `${op === 'add' ? 'a' : 's'}${a}${op === 'add' ? '+' : '-'}${b}`;
  return null;
}

let pid = 0;
export function makeProblem(skillId, a, b, format = 'input') {
  const s = SKILL[skillId];
  const c = compute(s.op, a, b);
  const p = { id: ++pid, skill: skillId, op: s.op, a, b, c, format, answer: format === 'missing' ? b : c, factKey: factKey(s.op, a, b) };
  if (format === 'choice') Object.assign(p, makeChoices(p)); // choices y etiquetas
  return p;
}

// Elige el formato según qué tan nuevo es el nivel para la nena.
// "El número que falta" (3 + ☐ = 5) por ahora no se usa: Isa está en primer grado
// y eso viene mucho más adelante. makeProblem(…, 'missing') sigue funcionando.
export function pickFormat(stat) {
  const n = stat ? stat.attempts : 0;
  const r = rand();
  if (n < 6) return r < 0.5 ? 'choice' : 'input';
  return r < (n < 25 ? 0.3 : 0.2) ? 'choice' : 'input';
}

// ---------- Opciones ----------
// Qué opciones ve se decide todo en este bloque (spec 01, "Opciones con los errores
// típicos"). Las equivocadas salen de erroresTipicos: primero un error de
// procedimiento, si lo hay; después una de cada etiqueta, al azar; y si no
// alcanzan, valores cercanos como relleno ('otro').

// En estas familias equivocarse por 1 o 2 es el error real. En las demás, un valor
// cercano sólo entra como relleno.
const CONTEO_ES_ERROR = ['suma-chica', 'resta-chica'];
const largo = (n) => String(n).length;

// El 0 sólo es creíble en una resta que da 1.
const ceroVale = (p) => p.op === 'sub' && p.answer === 1;

// Errores de la lista que no se ofrecen: porque ninguna nena respondería eso o
// porque confunden más de lo que informan (revisión de la pedagoga).
function descartada(p, { valor, etiqueta }) {
  const { op, a, b, answer } = p;
  if (largo(valor) > largo(answer) + 1) return true; // 1786 en 47 + 38
  if (valor === 0 && !ceroVale(p)) return true;
  switch (etiqueta) {
    case 'otra-operacion':
      if (op === 'add') return valor === a * b && Math.max(a, b) > 10; // 376 en 47 + 8
      return op === 'mul' && valor !== a + b; // el × se confunde con el +, no con el −
    case 'decena': return a < 10 && b < 10; // 13 en 5 − 2
    case 'conteo': return !CONTEO_ES_ERROR.includes(SKILL[p.skill].familia);
    case 'invertido': return valor >= answer * 2 || valor * 2 <= answer; // 31 en 5 + 8
    case 'otra-tabla': // hasta 3 pasos en la tabla: 80 en 2 × 10 no
      return ![[a, b], [b, a]].some(([t, k]) => valor % t === 0 && Math.abs(valor / t - k) <= 3);
    default: return false;
  }
}

// Que el lugar no delate la correcta (M-09): se arman juegos con 0, 1, 2 y 3
// equivocadas menores que ella (0: es la menor de las cuatro; 3: la mayor) y se
// sortea el puesto. Cada punta que se pueda armar sale al menos en EXTREMO de los
// problemas, aunque para eso entre un relleno o quede afuera un error típico; si no,
// gana el juego que tiene un error de procedimiento y más errores distintos.
const PUESTOS = [0, 1, 2, 3];
const EXTREMO = 0.22; // la spec pide 0,15; el resto es margen
const INTENTOS = 12; // juegos al azar por puesto
const LEJOS = 100; // hasta dónde se busca un relleno

const calidad = (juego) => {
  const tags = Object.values(juego);
  return (tags.some((t) => DE_PROCEDIMIENTO.includes(t)) ? 10 : 0) + new Set(tags.filter((t) => t !== 'otro')).size;
};

// Devuelve { choices: las cuatro, mezcladas; etiquetas: { [valor equivocado]: etiqueta } }.
export function makeChoices(p) {
  const errores = erroresOfrecibles(p);
  const puestos = [];
  for (const menores of PUESTOS) {
    const juegos = Array.from({ length: INTENTOS }, () => elegirEquivocadas(p, errores, menores)).filter(Boolean);
    if (!juegos.length) continue; // de ese lado no hay valores posibles
    const tope = Math.max(...juegos.map(calidad));
    puestos.push({ menores, tope, juegos: juegos.filter((j) => calidad(j) === tope) });
  }
  const mejor = Math.max(...puestos.map((x) => x.tope));
  const nMejores = puestos.filter((x) => x.tope === mejor).length;
  for (const x of puestos) x.peso = x.tope === mejor ? 1 / nMejores : 0;
  // Las puntas suben hasta EXTREMO y los demás puestos se reparten lo que queda.
  const fijos = puestos.filter((x) => (x.menores === 0 || x.menores === 3) && x.peso < EXTREMO);
  const otros = puestos.filter((x) => !fijos.includes(x));
  const suma = otros.reduce((t, x) => t + x.peso, 0);
  for (const x of fijos) x.peso = EXTREMO;
  for (const x of otros) x.peso *= (1 - EXTREMO * fijos.length) / suma;

  const etiquetas = pick(weightedPick(puestos.filter((x) => x.peso > 0), (x) => x.peso).juegos);
  return { choices: shuffle([p.answer, ...Object.keys(etiquetas).map(Number)]), etiquetas };
}

// Los errores que se pueden ofrecer, agrupados por etiqueta, y los valores que un
// relleno no puede usar: todo error de la lista, salvo el conteo que en esta familia
// no cuenta como error.
function erroresOfrecibles(p) {
  const lista = erroresTipicos(p);
  const porEtiqueta = new Map();
  for (const e of lista) {
    if (descartada(p, e)) continue;
    if (!porEtiqueta.has(e.etiqueta)) porEtiqueta.set(e.etiqueta, []);
    porEtiqueta.get(e.etiqueta).push(e.valor);
  }
  return { porEtiqueta, reservados: new Set(lista.filter((e) => e.etiqueta !== 'conteo').map((e) => e.valor)) };
}

// Un juego de tres equivocadas con `menores` de ellas por debajo de la correcta, o
// null si no se puede.
function elegirEquivocadas(p, { porEtiqueta, reservados }, menores) {
  const ans = p.answer;
  const etiquetas = {};
  const elegidas = () => Object.keys(etiquetas).map(Number);
  // Como mucho una opción con otra cantidad de cifras que la correcta, o dos si la
  // correcta tiene una sola (23 − 15: el 12 y el 18 son los dos errores típicos). En
  // la división no: con dos números grandes la correcta queda siempre entre las menores.
  const deOtroLargo = largo(ans) === 1 && p.op !== 'div' ? 2 : 1;
  // En una suma alguna equivocada supera al sumando más grande, para que la correcta
  // no sea la única creíble.
  const creible = (v) => p.op !== 'add' || v > Math.max(p.a, p.b);
  const entra = (v) => v !== ans && !(v in etiquetas)
    && elegidas().filter((x) => (x < ans) === (v < ans)).length < (v < ans ? menores : 3 - menores)
    && (creible(v) || elegidas().length < 2 || elegidas().some(creible))
    && (largo(v) === largo(ans) || elegidas().filter((x) => largo(x) !== largo(ans)).length < deOtroLargo);

  const orden = shuffle([...porEtiqueta.keys()]);
  const primero = orden.findIndex((t) => DE_PROCEDIMIENTO.includes(t));
  if (primero > 0) orden.unshift(...orden.splice(primero, 1));

  // Una por etiqueta en cada vuelta: no se repite mientras quede otra sin usar. Desde
  // la segunda vuelta el conteo va primero: ahí es el error más común.
  let puso = true;
  while (puso && elegidas().length < 3) {
    puso = false;
    for (const etiqueta of orden) {
      if (elegidas().length === 3) break;
      const valor = shuffle(porEtiqueta.get(etiqueta)).find(entra);
      if (valor !== undefined) { etiquetas[valor] = etiqueta; puso = true; }
    }
    orden.sort((x, y) => (y === 'conteo') - (x === 'conteo'));
  }

  // Relleno: lo más cercano que no sea un error de la lista.
  const piso = ceroVale(p) ? 0 : 1;
  for (let d = 1; elegidas().length < 3 && d <= LEJOS; d++) {
    for (const v of shuffle([ans - d, ans + d])) {
      if (elegidas().length < 3 && v >= piso && !reservados.has(v) && entra(v)) etiquetas[v] = 'otro';
    }
  }
  return elegidas().length === 3 ? etiquetas : null;
}

// ---------- Estado por nivel ----------
export function newSkillState() {
  return {
    unlocked: false, stars: 0, attempts: 0, correct: 0, recent: [], mastery: 0, crowned: false, lessons: 0, placed: false,
    previos: [], ultima: null, estado: 'nuevo',
  };
}
export function skillState(state, id) {
  if (!state.skills[id]) state.skills[id] = newSkillState();
  return state.skills[id];
}
export function initSkills(state) {
  for (const w of WORLDS) skillState(state, skillsOf(w.id)[0].id).unlocked = true;
}

const median = (xs) => {
  if (!xs.length) return Infinity;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Dominio 0..100. En los hechos: 70% precisión reciente + 30% velocidad respecto del
// objetivo. En los procedimientos la velocidad no cuenta: sólo precisión.
export function computeMastery(stat, skill) {
  const recent = stat.recent.slice(-12);
  if (!recent.length) return 0;
  const acc = recent.filter((r) => r.ok).length / recent.length;
  const confidence = Math.min(1, recent.length / 10);
  if (skill.tipo === 'procedimiento') return Math.round(100 * acc * confidence);
  const med = median(recent.filter((r) => r.ok).map((r) => r.t));
  const speed = Number.isFinite(med) ? Math.min(1, (skill.target * 1000) / med) : 0;
  return Math.round(100 * (0.7 * acc + 0.3 * speed) * confidence);
}

// ---------- Hechos (repaso espaciado tipo Leitner) ----------
export function factState(state, key) {
  if (!state.facts[key]) state.facts[key] = { box: 0, seen: 0, correct: 0, last: 0 };
  return state.facts[key];
}

function weightedPick(items, weightFn) {
  const ws = items.map(weightFn);
  const total = ws.reduce((x, y) => x + y, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

// Para tablas y divisiones, favorece los hechos que más le cuestan.
function genWeighted(state, skill) {
  if (!skill.tables && !skill.divisors) return skill.gen();
  const pairs = [];
  for (const t of skill.tables || skill.divisors) for (let x = 1; x <= 10; x++) pairs.push([t, x]);
  const [t, x] = weightedPick(pairs, ([t, x]) => {
    const key = skill.tables ? factKey('mul', t, x) : factKey('div', t * x, t);
    const f = state.facts[key];
    if (!f) return 3;
    return [6, 4, 2.5, 1.5, 1, 0.6][Math.min(5, f.box)];
  });
  if (skill.tables) return chance(0.3) ? [x, t] : [t, x];
  return [t * x, t];
}

export function generate(state, skillId, format) {
  const skill = SKILL[skillId];
  const stat = skillState(state, skillId);
  let a, b;
  for (let i = 0; i < 6; i++) {
    [a, b] = genWeighted(state, skill);
    const key = `${a},${b}`;
    if (key !== state._lastPair) { state._lastPair = key; break; }
  }
  return makeProblem(skillId, a, b, format || pickFormat(stat));
}

export function buildLesson(state, skillId, n = 10) {
  const list = [];
  let guard = 0;
  while (list.length < n && guard++ < 200) {
    const p = generate(state, skillId);
    if (list.some((q) => q.a === p.a && q.b === p.b)) continue;
    list.push(p);
  }
  return list;
}

export function frontier(state, op) {
  const list = skillsOf(op);
  let last = list[0];
  for (const s of list) if (skillState(state, s.id).unlocked) last = s;
  return last;
}

// ---------- Lo que dejó el repaso (spec 02) ----------
// Se lee de state.repaso sin importar repaso.js, que importa este módulo.
const DIAS_CON_PRIORIDAD = 14; // días 0 a 13 desde la fecha de la parada
const diasEntre = (desde, hasta) => (Date.parse(hasta) - Date.parse(desde)) / 86400000; // claves 'AAAA-MM-DD'

// Los de la familia que quedan por debajo de todos los preguntados. En las tablas no hay:
// cada parada anota todas las suyas.
function porDebajo(ids) {
  const { familia } = SKILL[ids[0]];
  if (familia === 'tablas') return [];
  const lista = SKILLS.filter((s) => s.familia === familia).map((s) => s.id);
  return lista.slice(0, Math.min(...ids.map((id) => lista.indexOf(id))));
}

// Niveles oxidados o para aprender en una parada reciente, del repaso de ahora o del
// historial. De cada nivel vale su última medición, incluida la de darlo por sabido sin
// preguntarlo (los de la misma familia por debajo del último preguntado).
function nivelesDelRepaso(state, hoy) {
  const { actual, historial = [] } = state.repaso || {};
  const ultima = {};
  for (const repaso of actual ? [...historial, actual] : historial) {
    for (const { niveles, fecha } of Object.values(repaso.paradas || {})) {
      const preguntados = Object.entries(niveles || {});
      const sabidos = preguntados.length ? porDebajo(preguntados.map(([id]) => id)) : [];
      for (const [id, resultado] of [...sabidos.map((id) => [id, 'firme']), ...preguntados]) {
        if (!ultima[id] || fecha >= ultima[id].fecha) ultima[id] = { resultado, fecha };
      }
    }
  }
  const dia = todayKey(hoy);
  return new Set(Object.keys(ultima).filter((id) => {
    const { resultado, fecha } = ultima[id];
    const dias = diasEntre(fecha, dia);
    return resultado !== 'firme' && dias >= 0 && dias < DIAS_CON_PRIORIDAD;
  }));
}

// Práctica mágica: mezcla el nivel actual de cada mundo con repasos. Los globos usan
// la misma mezcla con `soloHechos`: ahí el nivel actual es el último hecho.
export function smartSkill(state, focusOp, { soloHechos = false, hoy = new Date() } = {}) {
  const libres = SKILLS.filter((s) => (soloHechos ? conRelojSirve(state, s) : disponible(state, s.id)));
  if (!libres.length) return SKILLS[0].id; // no pasa en la app: initSkills abre add1
  const actual = Object.fromEntries(libres.map((s) => [s.op, s.id])); // el último de cada mundo
  const delRepaso = nivelesDelRepaso(state, hoy);
  const cands = [];
  for (const s of libres) {
    const st = skillState(state, s.id);
    const isFront = actual[s.op] === s.id;
    let w = isFront ? 4 : st.placed ? 0.2 : st.mastery < 80 ? 1.5 : 0.4;
    if (s.op === 'mul') w *= 2; // ¡a Isabella le encanta multiplicar!
    if (focusOp && s.op === focusOp) w *= 3;
    if (delRepaso.has(s.id)) w *= 3;
    cands.push({ s, w });
  }
  return weightedPick(cands, (c) => c.w).s.id;
}

export function buildSmart(state, n = 10, focusOp) {
  return Array.from({ length: n }, () => generate(state, smartSkill(state, focusOp)));
}

// Problemas para la carrera contrarreloj de una operación: sólo hechos (M-10). El
// jefe no tiene reloj y la llama con `conReloj: false`: usa todos los disponibles.
// Si la operación no tiene ninguno (las pantallas no la ofrecen: opEnCarrera y
// opDisponible), da uno de otra: nunca se rompe ni muestra una idea pendiente.
export function speedSkill(state, op, { conReloj = true } = {}) {
  const sirve = (s) => (conReloj ? conRelojSirve(state, s) : disponible(state, s.id));
  const all = skillsOf(op).filter(sirve);
  if (!all.length) {
    const otra = WORLDS.find((w) => skillsOf(w.id).some(sirve));
    return otra ? speedSkill(state, otra.id, { conReloj }) : SKILLS[0].id;
  }
  // Se prefieren las cuentas de respuesta rápida, si las hay.
  const fast = all.filter((s) => s.target <= 6);
  const list = fast.length ? fast : all;
  const front = list[list.length - 1];
  return (chance(0.5) ? front : pick(list)).id;
}

// ---------- Registro de respuestas ----------
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function recordAnswer(state, p, ok, ms, { hinted = false } = {}) {
  const events = [];
  const skill = SKILL[p.skill];
  const st = skillState(state, p.skill);
  st.attempts++;
  if (ok) st.correct++;
  st.recent.push({ ok, t: Math.round(ms) });
  if (st.recent.length > 20) st.recent.shift();
  const before = st.mastery;
  st.mastery = computeMastery(st, skill);

  if (p.factKey) {
    const f = factState(state, p.factKey);
    f.seen++;
    f.last = Date.now();
    if (ok) {
      f.correct++;
      if (!hinted && ms < skill.target * 2000) f.box = Math.min(5, f.box + 1);
    } else {
      f.box = Math.max(0, f.box - 2);
    }
  }

  sumarAlDia(state, p, ms, { problema: true, acierto: ok });

  if (!st.crowned && st.mastery >= 90 && st.recent.length >= 10) {
    st.crowned = true;
    events.push({ type: 'crown', skill: p.skill });
  }
  // No se abre el siguiente nivel desde acá: se avanza terminando lecciones del nivel
  // (ver finishLesson), para que practique bastante antes de pasar.
  if (before < st.mastery) events.push({ type: 'mastery', skill: p.skill, value: st.mastery });
  return events;
}

/**
 * Lo que un paso suma al día, sin tocar dominio, corona ni caja (D-23): el tiempo, la
 * racha de días y `ultima` siempre; el problema y el acierto, si se piden. Es para los
 * pasos que no llaman a `recordAnswer`.
 */
export function sumarAlDia(state, p, ms, { problema = false, acierto = false } = {}) {
  const day = todayKey();
  skillState(state, p.skill).ultima = day; // respaldo del modelo si no hay registro de intentos
  const d = (state.daily[day] ||= { problems: 0, correct: 0, ms: 0 });
  if (problema) {
    d.problems++;
    state.totals.problems++;
  }
  if (acierto) {
    d.correct++;
    state.totals.correct++;
  }
  d.ms += ms;
  updateStreak(state, day);
}

// La meta del día: al llegar se anota con sus +10 ⭐, una sola vez. Dice si se cumplió recién.
export function cumplirMeta(state) {
  const d = state.daily[todayKey()];
  if (!d || d.goalDone || d.problems < state.settings.dailyGoal) return false;
  d.goalDone = true;
  state.stars += 10;
  return true;
}

// Un globo que se escapó no es una respuesta equivocada (D-19, D-23): no toca el
// dominio, los intentos ni la caja del hecho, ni suma a los problemas. Sólo al día.
export function registrarEscape(state, p, ms) {
  sumarAlDia(state, p, ms);
}

export function updateStreak(state, day) {
  const s = state.streak;
  if (s.lastDay === day) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  s.current = s.lastDay === todayKey(y) ? s.current + 1 : 1;
  s.best = Math.max(s.best, s.current);
  s.lastDay = day;
}

export function lessonStars(correct, total) {
  const r = correct / total;
  if (r >= 0.9) return 3;
  if (r >= 0.7) return 2;
  if (r >= 0.5) return 1;
  return 0;
}

// Cierra una lección de un nivel: estrellas y desbloqueo del siguiente.
// Lecciones con 2⭐ o más que pide cada nivel antes de abrir el siguiente.
export const lessonsNeeded = (skillId) => SKILL[skillId].need ?? 2;

export function finishLesson(state, skillId, correct, total) {
  const events = [];
  const st = skillState(state, skillId);
  const stars = lessonStars(correct, total);
  st.lessons++;
  if (stars >= 2) st.good = (st.good || 0) + 1;
  if (stars > st.stars) st.stars = stars;
  const need = lessonsNeeded(skillId);
  const nx = nextSkill(skillId);
  if (nx && (st.good || 0) >= need && !skillState(state, nx.id).unlocked) {
    skillState(state, nx.id).unlocked = true;
    events.push({ type: 'unlock', skill: nx.id });
  }
  return { stars, events, good: st.good || 0, need };
}

// Si se agregan niveles nuevos en el medio de un mundo, los que quedan antes
// del nivel actual se abren (para no dejar huecos cerrados en el mapa).
export function normalizeUnlocks(state) {
  for (const w of WORLDS) {
    const list = skillsOf(w.id);
    let last = -1;
    list.forEach((s, i) => { if (state.skills[s.id]?.unlocked) last = i; });
    for (let i = 0; i < last; i++) skillState(state, list[i].id).unlocked = true;
  }
}

// ---------- Desafío inicial (ubicación) ----------
const LADDERS = {
  add: ['add2', 'add3', 'add6', 'add7'],
  sub: ['sub2', 'sub3', 'sub6', 'sub7'],
  mul: ['mul1', 'mul2', 'mul3', 'mul9'],
  div: ['div1', 'div4'],
};

export class Placement {
  constructor(state) {
    this.state = state;
    this.ops = ['add', 'sub', 'mul', 'div'];
    this.opIndex = 0;
    this.rung = 0;
    this.inRung = 0;
    this.okInRung = 0;
    this.passed = { add: -1, sub: -1, mul: -1, div: -1 };
    this.count = 0;
    this.done = false;
    this.saltear();
  }
  get op() { return this.ops[this.opIndex]; }
  current() {
    if (this.done) return null;
    const skillId = LADDERS[this.op][this.rung];
    let a, b;
    do { [a, b] = SKILL[skillId].gen(); } while (`${a},${b}` === this.last);
    this.last = `${a},${b}`;
    this.count++;
    return makeProblem(skillId, a, b, 'input');
  }
  answer(p, ok, ms) {
    const slow = ms > SKILL[p.skill].target * 3000;
    this.inRung++;
    if (ok && !slow) this.okInRung++;
    if (!ok || slow) return this.nextOp();
    if (this.inRung >= 2) {
      this.passed[this.op] = this.rung;
      this.rung++;
      this.inRung = 0;
      this.okInRung = 0;
      if (this.rung >= LADDERS[this.op].length) this.nextOp();
    }
  }
  nextOp() {
    this.rung = 0;
    this.inRung = 0;
    this.okInRung = 0;
    this.opIndex++;
    this.saltear();
  }
  // Saltea las operaciones que todavía no corresponden.
  saltear() {
    while (this.opIndex < this.ops.length) {
      const op = this.op;
      if (ideaPendiente(this.state, LADDERS[op][0])) { this.opIndex++; continue; }
      if (op === 'sub' && this.passed.add < 0) { this.opIndex++; continue; }
      if (op === 'div' && this.passed.mul < 1) { this.opIndex++; continue; }
      break;
    }
    if (this.opIndex >= this.ops.length) this.done = true;
  }
  // Aplica el resultado: abre los niveles aprobados y el siguiente.
  apply() {
    const result = {};
    for (const op of Object.keys(LADDERS)) {
      const r = this.passed[op];
      if (r < 0) continue;
      const top = LADDERS[op][r];
      const list = skillsOf(op);
      const idx = list.findIndex((s) => s.id === top);
      for (let i = 0; i <= Math.min(idx + 1, list.length - 1); i++) {
        const st = skillState(this.state, list[i].id);
        st.unlocked = true;
        if (i <= idx) st.placed = true;
      }
      result[op] = list[Math.min(idx + 1, list.length - 1)].id;
    }
    return result;
  }
}

// ---------- Nivel de jugadora (XP) ----------
export const xpForLevel = (lvl) => 100 + (lvl - 1) * 40;
export function levelFromXp(xp) {
  let lvl = 1;
  let rest = xp;
  while (rest >= xpForLevel(lvl)) { rest -= xpForLevel(lvl); lvl++; }
  return { level: lvl, into: rest, need: xpForLevel(lvl) };
}

export function isWorldComplete(state, op) {
  return skillsOf(op).every((s) => skillState(state, s.id).stars >= 2 || skillState(state, s.id).crowned);
}
