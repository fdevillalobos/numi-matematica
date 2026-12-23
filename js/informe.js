// Las frases de "Cómo va {nombre}", para los grandes (spec 07, G-01 y G-02).
// Módulo puro: sin DOM. No va al corpus de voz: no lo dice Numi.
//
// Los datos los junta panel-datos.js; acá sólo se ponen en palabras. Todo se puede llamar
// con el perfil (o el repaso) solo; lo que además pide `state` o `intentos` es opcional.
import { SKILL, SKILLS, WORLDS, ideaPendiente } from './engine.js';
import { OBJETIVOS } from './cuentas.js';
import { dificultadesActivas, esPrimero, modeloDeNivel, hayPausaEntre, SOLA_FIRME, COPIADO } from './model.js';
import { PARADAS } from './repaso.js';

export const SIN_DATOS = 'Todavía no hay suficiente práctica para saberlo.';
const PARA_AFIRMAR = 10; // primeros intentos recientes para decir que nada se repite
const PARA_CONTAR = 10;  // primeros intentos de un nivel para decir cómo le sale (PARA_FIRME de model.js)
const SIN_TEMA_FIRME = 'Con un poco más de práctica, acá van a aparecer los temas que mejor le salen.';

// ---------- Temas ----------
// [cómo se nombra cada nivel, ¿es plural?]
const TEMAS = {
  add1: ['las sumas hasta 5', true],
  add2: ['las sumas hasta 10', true],
  add3: ['las sumas hasta 20', true],
  add4: ['las sumas con decenas y unidades', true],
  add5: ['las sumas de dos cifras sin llevar', true],
  add5c: ['las sumas llevando con un número de una cifra', true],
  add6: ['las sumas de dos cifras llevando', true],
  add6b: ['las sumas llevando con cifras más grandes', true],
  add6c: ['las sumas llevando que pasan de 100', true],
  add7: ['las sumas de tres cifras', true],
  sub1: ['las restas hasta 5', true],
  sub2: ['las restas hasta 10', true],
  sub3: ['las restas hasta 20', true],
  sub4: ['las restas de un número de dos cifras menos uno de una', true],
  sub5: ['las restas de dos cifras sin pedir prestado', true],
  sub6: ['las restas de dos cifras pidiendo prestado', true],
  sub7: ['las restas de tres cifras', true],
  mul1: ['las tablas del 1, del 2 y del 10', true],
  mul2: ['la tabla del 5', false],
  mul3: ['la tabla del 3', false],
  mul4: ['la tabla del 4', false],
  mul5: ['la tabla del 6', false],
  mul6: ['la tabla del 7', false],
  mul7: ['la tabla del 8', false],
  mul8: ['la tabla del 9', false],
  mul9: ['las tablas mezcladas', true],
  mul10: ['las multiplicaciones de dos cifras por una', true],
  div1: ['las divisiones por 2, 5 y 10', true],
  div2: ['las divisiones por 3 y 4', true],
  div3: ['las divisiones por 6, 7, 8 y 9', true],
  div4: ['las divisiones mezcladas', true],
};
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);

// El perfil nombra los niveles como model.js: "Sumas: Dos cifras llevando".
const POR_NOMBRE = Object.fromEntries(SKILLS.map((s) => [`${WORLDS.find((w) => w.id === s.op).short}: ${s.name}`, s.id]));

// ---------- Fortalezas ----------
// Un nivel puede ser `firme` sin ninguna cuenta anotada (dado por sabido con `placed`, o
// progreso de antes del registro). "casi siempre" y "con rapidez" piden datos atrás.
const dadas = (id) => {
  const [tema, plural] = TEMAS[id];
  return `${mayuscula(tema)} ${plural ? 'se dan por sabidas' : 'se da por sabida'}.`;
};
// null: no va en "Lo que le sale muy bien", porque las cuentas anotadas la desmienten o
// porque la app todavía no le presentó la idea.
function fortaleza(id, { state, intentos, hoy }) {
  const [tema, plural] = TEMAS[id];
  if (state && ideaPendiente(state, id)) return null;
  if (!state || !intentos) return dadas(id);
  const veces = (state.skills[id]?.previos?.length || 0) + intentos.filter((i) => i.skill === id && esPrimero(i)).length;
  if (!veces) return `${dadas(id)} Todavía no hay cuentas recientes.`;
  const { sola, mediana } = modeloDeNivel(state, id, intentos, hoy);
  if (sola < SOLA_FIRME) return null;
  if (veces < PARA_CONTAR) return `${dadas(id)} Todavía hay pocas cuentas para saber más.`;
  const rapido = SKILL[id].tipo === 'hecho' && mediana !== null && mediana <= OBJETIVOS[id];
  return `${mayuscula(tema)} ${plural ? 'le salen' : 'le sale'} ${rapido ? 'con rapidez y ' : ''}casi siempre sin ayuda.`;
}

/**
 * fortalezas(perfil, { state, intentos, hoy }) -> de 1 a 3 frases.
 * Sin state e intentos no se sabe qué hay detrás: sólo dice que se dan por sabidas.
 */
export function fortalezas(perfil, opciones = {}) {
  const frases = (perfil?.fortalezas || []).map((n) => POR_NOMBRE[n]).filter(Boolean).slice(0, 3)
    .map((id) => fortaleza(id, opciones)).filter(Boolean);
  if (frases.length) return frases;
  const { intentos, hoy = new Date() } = opciones;
  return [intentos && recientes(intentos, hoy).length >= PARA_AFIRMAR ? SIN_TEMA_FIRME : SIN_DATOS];
}

// ---------- Dificultades ----------
const CONTEXTO = {
  'suma-chica': 'En las sumas chicas',
  'suma-dos-cifras': 'En las sumas de dos cifras',
  'suma-llevando': 'En las sumas llevando',
  'suma-tres-cifras': 'En las sumas de tres cifras',
  'resta-chica': 'En las restas chicas',
  'resta-dos-cifras': 'En las restas de dos cifras',
  'resta-prestando': 'En las restas pidiendo prestado',
  tablas: 'En las tablas',
  'mult-una-cifra': 'En las multiplicaciones de dos cifras por una',
  division: 'En las divisiones',
};
const operacionDe = (familia) => (familia.startsWith('suma') ? 'add' : familia.startsWith('resta') ? 'sub' : familia === 'division' ? 'div' : 'mul');
// Primero lo propio de la familia; después, lo de la operación.
const segun = (textos, etiqueta, familia) => {
  const t = textos[`${etiqueta}|${familia}`] ?? textos[etiqueta];
  return typeof t === 'object' ? t[operacionDe(familia)] : t;
};

// Qué pasa, por etiqueta. Un texto, o uno por operación cuando cambia el sentido.
const QUE_PASA = {
  'sin-llevar': 'a veces arma una decena y después no la suma en la columna siguiente',
  'resta-al-reves': 'a veces le cuesta pedir cuando no alcanza: resta el número más chico del más grande o pone un 0',
  'resta-al-reves|resta-chica': 'cuando las unidades no alcanzan, a veces resta el número más chico del más grande o pone un 0',
  'sin-descontar': 'a veces pide prestada una decena y después no la descuenta',
  'llevar-escrito': 'a veces anota las dos cifras en una columna, en lugar de llevarse una',
  'cifra-en-decenas': {
    add: 'con un número de una cifra, a veces lo suma en las decenas',
    sub: 'con un número de una cifra, a veces lo resta de las decenas',
  },
  'mult-sin-llevar': 'a veces multiplica bien las unidades y después no suma lo que se llevaba',
  'llevo-antes': 'a veces suma lo que se llevaba antes de multiplicar',
  'decena-sin-multiplicar': 'a veces multiplica las unidades y copia las decenas sin multiplicarlas',
  'cero-de-decenas': 'a veces falta el cero al multiplicar por las decenas',
  conteo: 'a veces el resultado le queda 1 o 2 más arriba o más abajo',
  'otra-operacion': {
    add: 'a veces hace otra cuenta, como restar, en lugar de sumar',
    sub: 'a veces suma en lugar de restar',
    mul: 'a veces suma o resta en lugar de multiplicar',
    div: 'a veces hace otra cuenta en lugar de dividir',
  },
  'vecino-de-tabla': {
    mul: 'a veces responde el resultado de la cuenta de al lado en la tabla',
    div: 'a veces responde un número al lado del correcto',
  },
  decena: 'a veces le queda una decena de más o de menos',
  'otra-tabla': 'a veces responde otro resultado de la misma tabla',
  invertido: 'a veces cambia de lugar las cifras del resultado, como 58 en lugar de 85',
  'hecho-en-columna': {
    add: 'sigue bien los pasos, y a veces se le escapa una suma en una de las columnas',
    sub: 'sigue bien los pasos, y a veces se le escapa una resta en una de las columnas',
    mul: 'sigue bien los pasos, y a veces se le escapa una tabla en una de las columnas',
  },
  resto: 'a veces reparte bien y lo que falla es cuánto sobra',
  apurada: 'a veces responde muy rápido, y en esas cuentas el resultado no coincide',
};

/** Qué pasa, en una frase. null si no hay nada que explicar (`otro`, `lectura`). */
export function quePasa(familia, etiqueta) {
  const que = segun(QUE_PASA, etiqueta, familia);
  return que && CONTEXTO[familia] ? `${CONTEXTO[familia]}, ${que}.` : null;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// 'el 5 de enero', con el año si no es el de hoy.
function elDia(ts, hoy) {
  const d = new Date(ts ?? NaN);
  if (Number.isNaN(d.getTime())) return null;
  const anio = d.getFullYear() !== hoy.getFullYear() ? ` de ${d.getFullYear()}` : '';
  return `el ${d.getDate()} de ${MESES[d.getMonth()]}${anio}`;
}

const diaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Los primeros intentos que mira `dificultadesActivas`: los que no quedaron una pausa atrás
// ni erró copiando la respuesta (D-23).
const recientes = (intentos, hoy) => intentos.filter((i) => SKILL[i.skill] && esPrimero(i) && Number.isFinite(i.ts)
  && !(i.ok !== true && i.hints >= COPIADO)
  && !hayPausaEntre(diaLocal(new Date(i.ts)), diaLocal(hoy)));
const DE_DIFICULTAD = 10; // VENTANA_DIFICULTAD de model.js
const cuantas = (intentos, hoy, familia) => Math.min(DE_DIFICULTAD,
  recientes(intentos, hoy).filter((i) => SKILL[i.skill].familia === familia).length);

const fila = (texto, ejemplo = null, veces = null) => (
  { texto, ejemplo, veces, completa: [texto, ejemplo, veces].filter(Boolean).join(' ') }
);

/**
 * dificultades(perfil, { intentos, hoy, nombre }) -> de 1 a 3 filas
 * { texto, ejemplo, veces, completa }, en el orden de perfil.dificultades.
 * texto: qué pasa. ejemplo y veces: frases aparte (null si falta el dato; la fecha y
 * las veces necesitan `intentos`). completa: todo junto, para el informe.
 */
export function dificultades(perfil, { intentos, hoy = new Date(), nombre } = {}) {
  const activas = intentos ? dificultadesActivas(intentos, hoy) : [];
  const filas = (perfil?.dificultades || []).slice(0, 3).map((d) => {
    const a = activas.find((x) => x.familia === d.familia && x.etiqueta === d.etiqueta);
    const dia = a ? elDia(a.ejemplo.ts, hoy) : null;
    return fila(
      quePasa(d.familia, d.etiqueta),
      d.ejemplo ? `Por ejemplo: ${d.ejemplo}${dia ? `, ${dia}` : ''}.` : null,
      a ? `Pasó en ${a.veces} de las últimas ${cuantas(intentos, hoy, d.familia)} cuentas de ese tema.` : null,
    );
  });
  if (filas.length) return filas;
  const ultimas = intentos ? recientes(intentos, hoy) : [];
  if (ultimas.length >= PARA_AFIRMAR) {
    const de = nombre?.trim() ? ` de ${nombre.trim()}` : '';
    return [fila(ultimas.some((i) => i.ok !== true)
      ? `Algunas cuentas recientes${de} no le salieron. No hay una dificultad que se repita.`
      : `En las cuentas recientes${de} no aparece ninguna dificultad que se repita.`)];
  }
  return [fila(SIN_DATOS)];
}

// ---------- Errores de un nivel (G-02) ----------
const NOMBRES = {
  'sin-llevar': 'No suma lo que se lleva',
  'resta-al-reves': 'Le cuesta pedir cuando no alcanza',
  'resta-al-reves|resta-chica': 'Resta el más chico del más grande',
  'sin-descontar': 'No descuenta la decena que pidió',
  'llevar-escrito': 'Anota dos cifras en una columna',
  'cifra-en-decenas': { add: 'Suma las unidades en las decenas', sub: 'Resta las unidades de las decenas' },
  'mult-sin-llevar': 'No suma lo que se lleva',
  'llevo-antes': 'Suma lo que se lleva antes de multiplicar',
  'decena-sin-multiplicar': 'No multiplica las decenas',
  'cero-de-decenas': 'Falta el cero de las decenas',
  conteo: 'Se pasa o le falta por 1 o 2',
  'otra-operacion': 'Hace otra operación',
  'vecino-de-tabla': { mul: 'Responde la cuenta de al lado en la tabla', div: 'Responde un número al lado' },
  decena: 'Una decena de más o de menos',
  'otra-tabla': 'Responde otro número de la tabla',
  invertido: 'Cambia cifras de lugar',
  'hecho-en-columna': 'Se le escapa una cuenta en una columna',
  resto: 'Le cuesta el resto',
  apurada: 'Respuestas muy rápidas',
  lectura: 'La app leyó mal el número escrito',
  otro: 'Otros',
};

/** nombreError(etiqueta, nivelId) -> nombre corto para la lista del detalle de un nivel. */
export const nombreError = (etiqueta, nivelId) => (
  segun(NOMBRES, etiqueta, SKILL[nivelId]?.familia ?? '') ?? NOMBRES.otro
);

// ---------- Estados (G-02) ----------
export const ESTADOS = {
  nuevo: 'Sin datos todavía',
  aprendiendo: 'Aprendiendo',
  practicando: 'En práctica',
  firme: 'Lo sabe bien',
  oxidado: 'Para refrescar',
};
export const EXPLICACIONES = {
  nuevo: 'Hay poca práctica o ninguna para decir cómo va.',
  aprendiendo: 'Está aprendiéndolo. Todavía no le sale siempre sin ayuda.',
  practicando: 'Muchas veces le sale sin ayuda. Con más práctica se asienta.',
  firme: 'Se da por sabido, por lo que resolvió acá o por lo que ya sabía.',
  oxidado: 'Ya le salía, y pasó más de tres semanas sin practicarlo. Unas pocas cuentas muestran cuánto recuerda.',
};

// ---------- Detalle de un nivel ----------
/** En lugar de "Lo sabe bien" más "Todavía no lo jugó acá", que se contradicen. */
export const DADO_POR_SABIDO = 'Se da por sabido por lo que mostró en otros temas o pruebas de la app. Todavía no lo practicó acá.';
/** Cantidades en lugar de porcentajes: "5 de 9 · le salieron sola". */
export const cuantasSolas = (n, total) => `${n} de ${total} · ${n === 1 ? 'le salió' : 'le salieron'} sola`;
export const cuantasConAyuda = (n, total) => `${n} de ${total} · pidió ayuda`;

// ---------- Sin registro ----------
export const SIN_REGISTRO = 'No se pudo leer el detalle de las últimas cuentas. Las estrellas y los niveles siguen guardados.';
export const SIN_REGISTRO_TARJETA = 'Por ahora no se puede mostrar.';

// ---------- Repasos (spec 02) ----------
const enLista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
// Si algún tema ya trae comas o una "y", se separan con punto y coma.
const temas = (xs) => (xs.length > 1 && xs.some((x) => /,| y /.test(x)) ? xs.join('; ') : enLista(xs));
const sinArticulo = (id) => TEMAS[id][0].replace(/^las? /, '');
const TABLA_DE = { mul3: 3, mul4: 4, mul5: 6, mul6: 7, mul7: 8, mul8: 9 };
const tablas = (ids) => {
  const t = ids.filter((id) => TABLA_DE[id]).map((id) => TABLA_DE[id]);
  if (!t.length) return null;
  return t.length === 1 ? `la tabla del ${t[0]}` : `las tablas del ${enLista(t)}`;
};

// Lo que el repaso preguntó más lo que dio por sabido sin preguntar: lo de abajo del
// primer nivel preguntado (la misma regla que repaso.js).
function resueltos(paradaId, niveles) {
  const todos = PARADAS.find((p) => p.id === paradaId).niveles;
  const masBajo = todos.findIndex((id) => niveles[id]);
  if (masBajo <= 0 || paradaId === 'tablas-3-9') return niveles;
  return { ...Object.fromEntries(todos.slice(0, masBajo).map((id) => [id, 'firme'])), ...niveles };
}

/**
 * resumenRepaso(repaso, { actual, nombre }) -> de 2 a 4 frases sobre un pasaporte.
 * actual: true si es state.repaso.actual, false si es del historial; sin el dato no se
 * dice si sigue abierto. Las fechas no van: las pone la pantalla. Sin repaso, [].
 */
export function resumenRepaso(repaso, { actual, nombre } = {}) {
  if (!repaso) return [];
  const paradas = repaso.paradas || {};
  const sigue = !repaso.fin && actual === true;
  const abandonado = !repaso.fin && actual === false;
  if (!Object.keys(paradas).length) {
    if (abandonado) return ['Ese repaso quedó sin terminar.', 'No llegó a tener ninguna parada hecha.'];
    return ['Este repaso todavía no tiene ninguna parada hecha.', 'El resultado aparece a medida que se juegan las paradas.'];
  }

  const firmes = [], repasados = [], aprender = [], proximas = [];
  for (const { id, nombre: parada } of PARADAS) {
    const hecha = paradas[id];
    if (!hecha) continue;
    const tema = parada.toLowerCase();
    const niveles = resueltos(id, hecha.niveles || {});
    const con = (r) => SKILLS.map((x) => x.id).filter((n) => niveles[n] === r); // del más fácil al más difícil
    if (hecha.resultado === 'proxima') { proximas.push(tema); continue; }
    if (id === 'tablas-3-9') {
      if (hecha.resultado === 'sello') firmes.push(tema);
      else if (tablas(con('firme'))) firmes.push(tablas(con('firme')));
      if (tablas(con('aprender'))) aprender.push(tablas(con('aprender')));
      continue;
    }
    // Con niveles que quedaron distinto se nombra cada nivel; si no, la parada entera.
    const mezcla = new Set(Object.values(niveles)).size > 1;
    const poner = (lista, ids) => { if (ids.length) lista.push(...(mezcla ? ids.map(sinArticulo) : [tema])); };
    if (!Object.keys(niveles).length && hecha.resultado === 'sello') firmes.push(tema);
    poner(firmes, con('firme'));
    poner(repasados, con('oxidado'));
    poner(aprender, con('aprender'));
  }

  let cual = 'En este repaso';
  if (sigue) cual = 'En este repaso, hasta ahora,';
  else if (repaso.fin || abandonado) cual = 'En ese repaso';
  const frases = [];
  if (firmes.length) frases.push(`${cual} le salió bien: ${temas(firmes)}.`);
  else if (!repasados.length) frases.push('Este repaso mostró por dónde seguir.');
  if (repasados.length) frases.push(`Hizo un repaso corto y le salió: ${temas(repasados)}.`);
  if (aprender.length) frases.push(`Para aprender o volver a practicar: ${temas(aprender)}.`);
  if (proximas.length) frases.push(`Más adelante vienen: ${temas(proximas)}.`);
  if (abandonado && frases.length < 4) frases.push('Ese repaso quedó sin terminar.');
  if (frases.length < 2) {
    const quien = nombre?.trim() ? `${nombre.trim()} completó` : 'Completó';
    if (repaso.fin) frases.push(`${quien} todas las paradas del pasaporte.`);
    else frases.push(sigue ? 'Faltan paradas por hacer.' : 'El pasaporte no está completo.');
  }
  return frases;
}
