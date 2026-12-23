// Banco de pistas y festejos (spec 03, "Escalera de ayudas" y "Banco de mensajes").
// Módulo puro (sin DOM). Todo lo que hay acá se graba con la voz de Numi: al tocar un
// texto, correr `node tools/voz/corpus.mjs`.
//
// Cada entrada es { familia, etiqueta, nivel, variantes }. Una variante es un texto con
// huecos, o { si, texto } cuando sólo vale si se cumple una CONDICION (por ejemplo, que
// la cuenta esté en columna). Una variante tampoco vale si le falta el dato de un hueco
// o si, ya completada, diría la respuesta.
//
// En los niveles 1, 3, 4 y 5 la etiqueta es '*'. En el 2 es la etiqueta de diagnose, 'otro'
// o 'sin-responder' (pidió ayuda sin haber respondido).
import { SKILL, makeProblem } from './engine.js';
import { diagnose, detalle } from './diagnose.js';
import { words } from './voice.js';
import { compute, enColumna, OBJETIVOS } from './cuentas.js';
import * as dibujos from './visuals.js';
import { PRAISE, PRAISE_PROCESO, COMBO_PRAISE } from './data.js';

const si = (cond, texto) => ({ si: cond, texto });

// ---------- Orden de la multiplicación (D-17) ----------
// a × b son a filas de b, a grupos de b, a veces b. TODO texto que nombre filas, grupos
// o veces está en este bloque y en ningún otro lado: si en la escuela lo leen al revés,
// se cambia sólo acá.
const ORDEN = {
  idea: ['Multiplicar es juntar grupos iguales. ¿Cuántos grupos hay?'],
  deUno: [ // tabla del 1
    si('unGrupo', 'Hay 1 solo grupo. ¿Cuántos tiene adentro?'),
    si('deAUno', 'Cada grupo tiene 1 solo. ¿Cuántos grupos hay?'),
  ],
  alLado: [ // según cuál de los dos números quedó corrido
    si('corridoPrimero', 'Estás al lado. ¿Cuántas veces hay que sumar el {b}?'),
    si('corridoPrimero', 'Fijate bien cuántos grupos pide esta cuenta.'),
    si('corridoSegundo', 'Estás al lado. Fijate bien cuántos hay en cada grupo.'),
  ],
  sentido: ['Un número dice cuántos grupos hay. El otro, cuántos hay en cada uno.'],
  conIguales: [si('iguales', 'Un número dice cuántos grupos hay. El otro, cuántos hay en cada uno.')],
  enNotas: [si('dibujable', 'Pensá en grupos iguales. Dibujalos en las notas.')],
  porFila: [
    'Mirá el dibujo. ¿Cuántos puntitos hay en cada fila?',
    si('unaFila', 'Hay una sola fila. Contá sus puntitos.'),
    si('unaFila', 'Mirá la fila del dibujo. ¿Cuántos puntitos tiene?'),
    si('deAUno', 'Cada fila tiene un solo puntito. ¿Cuántas filas hay?'),
  ],
  contar: [ // sin dibujo
    si('veces', 'Contá de {b} en {b}, {a} veces.'),
    si('veces', 'Son {a} veces {b}. Andá sumando de a {b}.'),
  ],
  historia: [ // problema con historia: se ven las cajitas
    si('historia', 'En la historia hay {a} cajitas con {b} cada una.'),
    si('historia', 'Mirá las cajitas. Contá lo que hay en todas.'),
  ],
  dibujo: [ // nivel 3: arreglo de puntos
    si('puntosMul', 'Mirá el dibujo: {a} filas de {b}. Contá de a {b}.'),
    si('puntosMul', 'Acá hay filas de {b} puntitos. Sumalas una por una.'),
    si('puntosMul', 'Cada fila tiene {b}. Andá sumando fila por fila con el dedo.'),
  ],
  puntosColumna: [ // nivel 3 en columna: las filas de una sola columna
    si(['conClave', 'mulPuntos'], 'Son {chico} filas de {digito}. ¿Cuántas {clave} juntás?'),
    si(['conClave', 'mulPuntos'], 'Mirá las filas del dibujo: es {chico} por {digito}, en las {clave}.'),
  ],
  columna: [ // dos cifras por una: se da vuelta la cuenta
    si('mulColumna', '{grande} por {chico} es lo mismo que {chico} veces {grande}.'),
    si('mulColumna', 'Pensalo como {chico} filas de {grande}. Empezá por las unidades.'),
  ],
};

// ---------- Condiciones ----------
const CONDICIONES = {
  col: (c) => c.col,
  acostada: (c) => !c.col && !c.historia,
  signo: (c) => !c.historia,
  historia: (c) => c.historia,
  veces: (c) => !c.historia && c.a >= 2,
  puntos: (c) => c.dibujo === 'puntos',
  puntosMul: (c) => c.dibujo === 'puntos' && c.a >= 2,
  columnaDibujo: (c) => c.dibujo === 'columna',
  pasaDiez: (c) => c.dibujo === 'puntos' && c.a + c.b > 10,
  mulColumna: (c) => c.col && c.op === 'mul',
  llevaU: (c) => c.col && c.origen === 0 && c.su >= 10,
  pideU: (c) => c.origen === 0 && c.u1 < c.u2,
  pideUcol: (c) => c.col && c.origen === 0 && c.u1 < c.u2,
  prestaD: (c) => c.col && c.origen === 0 && c.u1 < c.u2 && c.a < 100,
  llevaMul: (c) => c.origen === 0 && c.prod >= 10,
  sinColumna: (c) => !c.col,
  faltaSinColumna: (c) => !c.col && c.signo === 'falta',
  sobraSinColumna: (c) => !c.col && c.signo === 'sobra',
  conUnidades: (c) => c.col && c.u1 > 0 && c.u2 > 0,
  distintos: (c) => c.a !== c.b,
  dosCifras: (c) => c.answer < 100,
  tresCifras: (c) => c.answer >= 100,
  pideConDecena: (c) => c.origen === 0 && c.u1 < c.u2 && c.d1 >= 1,
  prestaAlLado: (c) => c.prestaAlLado,
  juntarSirve: (c) => !c.dioProducto,
  dioProducto: (c) => c.dioProducto,
  unaFila: (c) => c.a === 1,
  iguales: (c) => c.a === c.b,
  conClave: (c) => c.conClave,
  sinClave: (c) => c.dibujo === 'columna' && !c.conClave,
  llevaCol: (c) => c.ca + c.cb >= 10,
  noLlevaCol: (c) => c.ca + c.cb < 10,
  pideDecena: (c) => c.ca < c.cb && c.kc === 0 && c.d1 > 0,
  pideConCero: (c) => c.ca < c.cb && c.kc === 0 && c.d1 === 0,
  pideCentena: (c) => c.ca < c.cb && c.kc === 1,
  noPide: (c) => c.op !== 'sub' || c.ca >= c.cb,
  hayTachados: (c) => c.cb > 0,
  daDiez: (c) => c.answer === 10,
  noPrestaCol: (c) => c.ca >= c.cb,
  mulPuntos: (c) => c.digito > 0,
  mulCero: (c) => c.digito === 0,
  // Se pasó o se quedó por un grupo entero, o por uno más en cada grupo.
  corridoPrimero: (c) => c.corrido === c.b && c.a !== c.b,
  corridoSegundo: (c) => c.corrido === c.a && c.a !== c.b,
  dibujable: (c) => c.answer <= 30, // no se mandan a dibujar 100 puntitos
  repartible: (c) => c.a <= 30,
  muchoParaRepartir: (c) => c.a > 30,
  unGrupo: (c) => c.a === 1 && c.b !== 1,
  deAUno: (c) => c.b === 1 && c.a !== 1,
  menos: (c) => c.pasado === false && c.b !== 1,
  mas: (c) => c.pasado === true,
  filaPrevia: (c) => !c.historia && c.a >= 3 && c.b >= 2,
};

// ---------- Nivel 3 en columna (A-01) ----------
// El dibujo resalta una columna y la muestra con puntitos. La frase habla de esa columna
// y nunca dice cuánto da.
const enColumnaDibujada = (conds, texto) => si(['conClave', ...conds], texto);
const SIN_CLAVE = [ // el número que falta: la columna va sin resaltar
  si('sinClave', 'Mirá el dibujo con calma, una columna por vez.'),
  si('sinClave', 'Seguí el dibujo de a una parte por vez.'),
];
const COMUNES = [ // no valen en una resta que pide
  enColumnaDibujada(['noPide'], 'Mirá la columna marcada. Abajo están sus puntitos.'),
  enColumnaDibujada(['noPide'], 'En el dibujo están las {clave}. Miralas con calma.'),
  ...SIN_CLAVE,
];
const COLUMNA_SUMA = [
  enColumnaDibujada(['llevaCol'], 'Estas son las {clave}: {ca} y {cb}. ¿Se llena un cuadro de diez?'),
  enColumnaDibujada(['llevaCol'], 'Se llenó un cuadro de diez. ¿A dónde van esos diez?'),
  enColumnaDibujada(['noLlevaCol'], 'Estas son las {clave}: {ca} y {cb}. ¿Cuántas juntás?'),
  enColumnaDibujada(['noLlevaCol'], 'Contá los puntitos: son las {clave} de los dos números.'),
  ...COMUNES,
];
// En el dibujo de una resta que pide hay siempre un cuadro lleno (arriba más diez) y se
// tachan los últimos puntitos: el cuadro lleno cuenta como la decena que se pidió.
const COLUMNA_RESTA = [
  // Piden las unidades y hay decenas (52 − 38).
  enColumnaDibujada(['pideDecena'], 'Pedimos una decena: ahora hay {arriba} unidades. Tachamos {cb}. ¿Cuántas quedan?'),
  enColumnaDibujada(['pideDecena'], 'El cuadro lleno es la decena que pedimos. ¿Cuántas unidades quedan sin tachar?'),
  enColumnaDibujada(['pideDecena'], 'Con la decena que pedimos hay {arriba} unidades. Contá las que quedan sin tachar.'),
  // Piden las decenas (528 − 374).
  enColumnaDibujada(['pideCentena'], 'Pedimos una centena: ahora hay {arriba} decenas. Tachamos {cb}. ¿Cuántas quedan?'),
  enColumnaDibujada(['pideCentena'], 'El cuadro lleno es la centena que pedimos: son diez decenas. ¿Cuántas quedan sin tachar?'),
  enColumnaDibujada(['pideCentena'], 'Con la centena que pedimos hay {arriba} decenas. Contá las que quedan sin tachar.'),
  // Si la cuenta entera da 10 (202 − 192), las tres de arriba lo dirían.
  enColumnaDibujada(['pideCentena', 'daDiez'], 'El cuadro lleno es la centena que pedimos. ¿Cuántas quedan sin tachar?'),
  enColumnaDibujada(['pideCentena', 'daDiez'], 'Pedimos una centena. Contá las decenas que quedan sin tachar.'),
  // Piden las unidades y hay 0 decenas (503 − 128).
  enColumnaDibujada(['pideConCero'], 'Las decenas están en 0, así que pedimos en las centenas. Ahora hay {arriba} unidades. ¿Cuántas quedan?'),
  enColumnaDibujada(['pideConCero'], 'Una centena se cambió por 10 decenas. Una de esas pasó a las unidades: ahora hay {arriba}.'),
  enColumnaDibujada(['pideConCero'], 'El cuadro lleno es la decena que llegó desde las centenas. ¿Cuántas unidades quedan sin tachar?'),
  // No piden.
  enColumnaDibujada(['noPrestaCol'], 'Estas son las {clave}: a {ca} le sacás {cb}. Contá las que quedan.'),
  enColumnaDibujada(['noPrestaCol', 'hayTachados'], 'Mirá los puntitos de las {clave}. Los tachados ya se fueron.'),
  ...COMUNES,
];
const COLUMNA_MULT = [
  ...ORDEN.puntosColumna,
  enColumnaDibujada(['mulCero'], 'La columna de las {clave} no tiene puntitos. ¿Qué escribís ahí?'),
  ...COMUNES,
];

const BANCO = [];
const entrada = (familia, etiqueta, nivel, variantes) => BANCO.push({ familia, etiqueta, nivel, variantes });

// ---------- Textos que comparten varias familias ----------
const INVERTIDO = [
  'Mirá tu número cifra por cifra. ¿Cuál va en las decenas?',
  si('dosCifras', 'Las decenas van a la izquierda. Las unidades van a la derecha.'),
  si('tresCifras', 'Las unidades van al final, a la derecha.'),
  'Leé despacito tu número. ¿Las cifras quedaron en su lugar?',
  'Fijate qué cifra va primero y cuál va después.',
];
const SIGNO_SUMA = [
  si('signo', 'Mirá el signo del medio. ¿Qué pide hacer?'),
  si(['signo', 'juntarSirve'], 'Ese signo es un más. ¿Las cosas se juntan o se sacan?'),
  si(['signo', 'juntarSirve'], 'Fijate en el signo. Con {a} y {b}, ¿juntamos o sacamos?'),
  si(['signo', 'dioProducto'], 'Fijate en el signo. ¿Es un más o un por?'),
  si(['historia', 'juntarSirve'], 'Leé la historia otra vez. ¿Llegan cosas o se van?'),
  si(['historia', 'juntarSirve'], 'Imaginate la historia. Al final, ¿hay más cosas o menos?'),
  si(['historia', 'dioProducto'], 'Leé la historia otra vez. ¿Qué dos cantidades se juntan?'),
  si(['historia', 'dioProducto'], 'Imaginate la historia. ¿Cuánto hay primero y cuánto se suma?'),
  si('juntarSirve', 'Pensá qué pasa con los números: ¿se juntan o se sacan?'),
  'Antes de contar, fijate qué pide la cuenta.',
];
const SIGNO_RESTA = [
  si('signo', 'Mirá el signo del medio. ¿Qué pide hacer?'),
  si('signo', 'Ese signo es un menos. ¿Las cosas se juntan o se sacan?'),
  si('signo', 'Fijate en el signo. A {a}, ¿le agregamos o le sacamos {b}?'),
  si('historia', 'Leé la historia otra vez. ¿Llegan cosas o se van?'),
  si('historia', 'Imaginate la historia. Al final, ¿hay más cosas o menos?'),
  'Pensá qué pasa con los números: ¿se juntan o se sacan?',
  'Antes de contar, fijate qué pide la cuenta.',
];
const DECENA = [
  'Las unidades quedaron muy bien. Ahora mirá las decenas.',
  'La última cifra está muy bien. Revisá las decenas.',
  'Las unidades están muy bien. ¿Cuántas decenas son en total?',
  si('col', 'Volvé a la columna de las decenas y contalas despacito.'),
];
const CIFRA_SUMA = [
  'El {chico} son unidades sueltas. ¿Con qué cifra del {grande} van?',
  '¿El {chico} vale decenas o unidades? Juntalo con las que son iguales.',
  'Unidades con unidades. ¿Dónde va el {chico}?',
  'Fijate en qué lugar sumás el número más chico.',
];
const CIFRA_RESTA = [
  'El {chico} son unidades sueltas. ¿De qué cifra del {grande} las sacás?',
  '¿El {chico} vale decenas o unidades? Sacalo de las que son iguales.',
  'Unidades con unidades. ¿De dónde sacás el {chico}?',
  'Fijate en qué lugar restás el número más chico.',
];
const HECHO = [
  si('col', 'Los pasos van muy bien. Revisá la cuenta de las {columna}.'),
  si('col', 'Mirá otra vez las {columna}. Contá despacito.'),
  'Repasá las cuentas una por una, empezando por las unidades.',
  si('col', 'Tu forma de hacerlo está muy bien. Revisá cada columna.'),
  'Vas muy bien. Volvé a contar cada parte.',
];
const SIN_LLEVAR = [
  si('llevaU', '{u1} más {u2} pasa de 9. ¿Sumaste la decena que armaste?'),
  si('llevaU', '{u1} más {u2} es {su}. Escribís {ru}. ¿Y la decena?'),
  'Las {columna} pasan de 9. ¿A dónde va lo que te llevás?',
  'Mirá las {columna} otra vez. ¿Se armó un grupo de diez?',
  'Cuando una columna pasa de 9, la de la izquierda recibe una más.',
];
const LLEVAR_ESCRITO = [
  'Debajo de cada columna va una sola cifra.',
  si('llevaU', '{u1} más {u2} es {su}. ¿Qué cifra queda abajo y cuál te llevás?'),
  'Las {columna} pasan de 9. ¿Qué escribís y qué te llevás?',
  'Si una columna pasa de 9, una parte va a la de la izquierda.',
];
const CONTEO_SUMA = [
  si('sinColumna', 'Estás muy cerca. Contá otra vez, de a uno.'),
  si('faltaSinColumna', 'Tu número quedó un poquito antes. Contá otra vez con los dedos.'),
  si('sobraSinColumna', 'Tu número se pasó un poquito. Contá otra vez con los dedos.'),
  si('acostada', 'Empezá en {grande} y seguí contando {chico} más.'),
  si('sinColumna', 'Contá con los dedos, de a uno, sin apuro.'),
  si('col', 'Estás muy cerca. Mirá otra vez las unidades.'),
  si('col', 'Contá otra vez las unidades, despacito.'),
  si('conUnidades', '¿Cuánto es {u1} más {u2}? Contalo con los dedos.'),
  si('col', 'Volvé a las unidades y contalas una vez más.'),
];
const CONTEO_RESTA = [
  si('sinColumna', 'Estás muy cerca. Contá otra vez, de a uno.'),
  si('acostada', 'Contá {b} para atrás. El primero que decís es {am}.'),
  si('acostada', 'Levantá {b} dedos. Bajalos de a uno mientras contás para atrás.'),
  si('sinColumna', 'Contá para atrás con los dedos, sin apuro.'),
  si('col', 'Estás muy cerca. Mirá otra vez las unidades.'),
  si('col', 'Contá otra vez las unidades, para atrás y despacito.'),
  si('col', 'Volvé a las unidades. ¿Cuántas quedan después de sacar?'),
  si('sinColumna', 'Dibujá puntitos y tachá los que se van.'),
  si('sinColumna', 'Volvé a sacar, tachando puntitos en las notas.'),
];
const AL_REVES = [
  si('pideUcol', 'Arriba hay {u1} unidades y querés sacar {u2}. ¿Alcanzan?'),
  si('pideConDecena', 'Con {u1} unidades, ¿podés sacar {u2}? Pensá en pedir una decena.'),
  si('col', 'En cada columna, al de arriba le sacás el de abajo.'),
  si('col', 'Mirá las {columna}. ¿Arriba alcanza para sacar lo de abajo?'),
  si('col', 'Fijate en cada columna si arriba alcanza. Si hace falta, pedí prestado.'),
  si('pideConDecena', 'Si las unidades sueltas quedan cortas, hay una decena para desarmar.'),
  'Fijate bien a qué número le estás sacando.',
];
const EMPEZAR_COL = [
  si('col', 'Empezá por la columna de la derecha, la de las unidades.'),
  'Hacé una columna por vez, sin apuro.',
];

// ---------- Sumas chicas ----------
entrada('suma-chica', '*', 1, [
  si('distintos', '¿Cuál de los dos números es más grande? Podés arrancar por ahí.'),
  'Sumar es juntar. ¿Qué dos grupos vas a juntar?',
  '¿Con qué podés contar: con los dedos o con dibujitos?',
  si('acostada', '¿Cuánto tenés si juntás {a} con {b}? Pensá cómo contarlo.'),
  si('historia', '¿Qué cosas vas a juntar? Pensá cómo contarlas.'),
  '¿Te ayuda contar con los dedos?',
]);
entrada('suma-chica', 'sin-responder', 2, [
  si('distintos', 'Arrancá en el número más grande y seguí contando.'),
  si('acostada', 'Guardá el {grande} en la cabeza y contá {chico} más.'),
  si('acostada', 'Levantá {chico} dedos. Seguí contando desde {grande}.'),
  'Si te ayuda, dibujá puntitos en las notas y contalos.',
  si('historia', 'Mirá los dibujitos de la historia y contalos todos.'),
  'Juntá todo y contalo despacito.',
]);
entrada('suma-chica', 'otro', 2, [
  'Probemos de otra forma. Contá con los dedos, de a uno.',
  'Juntá los dos grupos y contá todo despacito.',
  si('distintos', 'Empezá por el número más grande y seguí contando.'),
  'Dibujá un puntito por cada uno en las notas y contalos.',
]);
entrada('suma-chica', 'conteo', 2, CONTEO_SUMA);
entrada('suma-chica', 'otra-operacion', 2, SIGNO_SUMA);
entrada('suma-chica', 'decena', 2, DECENA);
entrada('suma-chica', 'cifra-en-decenas', 2, CIFRA_SUMA);
entrada('suma-chica', 'invertido', 2, INVERTIDO);
entrada('suma-chica', '*', 3, [
  si('puntos', 'Mirá los puntitos. Contalos todos, tocando uno por uno.'),
  si('puntos', 'Los puntitos de un color son {a}. Seguí contando los otros.'),
  si('pasaDiez', 'Un cuadro ya tiene diez puntitos. ¿Cuántos hay en el otro?'),
  ...COLUMNA_SUMA,
  si('puntos', 'Mirá el dibujo con calma y contá de a uno.'),
]);

// ---------- Sumas de dos cifras sin llevar ----------
entrada('suma-dos-cifras', '*', 1, [
  '¿Cuántas decenas y cuántas unidades tiene cada número?',
  '¿Qué podés sumar primero: las unidades o las decenas?',
  si('col', '¿Por qué columna conviene empezar?'),
  '¿Qué juntás con las unidades? ¿Y con las decenas?',
]);
entrada('suma-dos-cifras', 'sin-responder', 2, [
  'Juntá unidades con unidades y decenas con decenas.',
  si('col', 'Empezá por la derecha: {u1} más {u2}.'),
  si('col', 'Primero las unidades. Después las decenas, en su columna.'),
  si('acostada', 'Arrancá en {grande} y seguí contando {chico} más.'),
  'Primero mirá las unidades de cada número.',
  'Sumá una parte por vez, sin apuro.',
]);
entrada('suma-dos-cifras', 'otro', 2, [
  'Probá de a partes: primero las unidades, después las decenas.',
  'Volvé a mirar los dos números. Unidades con unidades.',
  'Hacé una raya por cada decena y un puntito por cada unidad.',
  'Contá despacito cada parte y después juntalas.',
]);
entrada('suma-dos-cifras', 'conteo', 2, CONTEO_SUMA);
entrada('suma-dos-cifras', 'otra-operacion', 2, SIGNO_SUMA);
entrada('suma-dos-cifras', 'decena', 2, DECENA);
entrada('suma-dos-cifras', 'cifra-en-decenas', 2, CIFRA_SUMA);
entrada('suma-dos-cifras', 'hecho-en-columna', 2, HECHO);
entrada('suma-dos-cifras', 'invertido', 2, INVERTIDO);
entrada('suma-dos-cifras', '*', 3, COLUMNA_SUMA);

// ---------- Sumas llevando ----------
entrada('suma-llevando', '*', 1, [
  '¿Por dónde empezamos una cuenta en columna?',
  '¿Qué hacés cuando juntás diez unidades o más?',
  'Mirá las unidades. ¿Te parece que pasan de 9?',
  '¿Qué columna conviene sumar primero?',
]);
entrada('suma-llevando', 'sin-responder', 2, [
  si('llevaU', 'Mirá las unidades: {u1} más {u2} pasa de 9. ¿Qué hacés?'),
  si('llevaU', 'Empezá por {u1} más {u2}. ¿Cuánto escribís y cuánto te llevás?'),
  'Empezá por las unidades. Si pasan de 9, te llevás una decena.',
  'Arriba de las decenas podés anotar lo que te llevás.',
]);
entrada('suma-llevando', 'otro', 2, [
  'Volvé a empezar por las unidades, sin apuro.',
  'Sumá una columna por vez. Anotá arriba lo que te llevás.',
  'Revisá columna por columna, de derecha a izquierda.',
  si('llevaU', 'Arrancá de nuevo con {u1} más {u2}.'),
]);
entrada('suma-llevando', 'sin-llevar', 2, SIN_LLEVAR);
entrada('suma-llevando', 'llevar-escrito', 2, LLEVAR_ESCRITO);
entrada('suma-llevando', 'cifra-en-decenas', 2, CIFRA_SUMA);
entrada('suma-llevando', 'conteo', 2, CONTEO_SUMA);
entrada('suma-llevando', 'otra-operacion', 2, SIGNO_SUMA);
entrada('suma-llevando', 'decena', 2, DECENA);
entrada('suma-llevando', 'hecho-en-columna', 2, HECHO);
entrada('suma-llevando', 'invertido', 2, INVERTIDO);
entrada('suma-llevando', '*', 3, COLUMNA_SUMA);

// ---------- Sumas de tres cifras ----------
entrada('suma-tres-cifras', '*', 1, [
  '¿Por qué columna empezamos?',
  'Son números grandes. ¿Qué parte vas a sumar primero?',
  '¿Qué hacés si una columna pasa de 9?',
  'Unidades, decenas y centenas. ¿Cuál va primero?',
]);
entrada('suma-tres-cifras', 'sin-responder', 2, [
  'Empezá por las unidades. Después decenas y centenas.',
  si('llevaU', '{u1} más {u2} pasa de 9. ¿Qué hacés con la decena?'),
  'Sumá una columna por vez. Si pasa de 9, te llevás una.',
  'Arriba de cada columna podés anotar lo que te llevás.',
]);
entrada('suma-tres-cifras', 'otro', 2, [
  'Volvé a las unidades y andá columna por columna.',
  'Revisá cada columna, sin apuro. Anotá lo que te llevás.',
  'Fijate que cada cifra quede abajo de su columna.',
  ...EMPEZAR_COL,
]);
entrada('suma-tres-cifras', 'sin-llevar', 2, SIN_LLEVAR);
entrada('suma-tres-cifras', 'llevar-escrito', 2, LLEVAR_ESCRITO);
entrada('suma-tres-cifras', 'conteo', 2, CONTEO_SUMA);
entrada('suma-tres-cifras', 'otra-operacion', 2, SIGNO_SUMA);
entrada('suma-tres-cifras', 'decena', 2, DECENA);
entrada('suma-tres-cifras', 'hecho-en-columna', 2, HECHO);
entrada('suma-tres-cifras', 'invertido', 2, INVERTIDO);
entrada('suma-tres-cifras', '*', 3, COLUMNA_SUMA);

// ---------- Restas chicas ----------
entrada('resta-chica', '*', 1, [
  '¿Qué número tenés al principio? ¿Cuánto hay que sacar?',
  'Restar es sacar. ¿De dónde vas a sacar?',
  '¿Cómo podés contar para atrás?',
  si('historia', 'En la historia, ¿qué se va y qué queda?'),
]);
entrada('resta-chica', 'sin-responder', 2, [
  si('acostada', 'Empezá en {a} y contá {b} para atrás.'),
  si('acostada', 'Pensá cuánto le falta a {b} para llegar a {a}.'),
  si('historia', 'Contá los dibujitos que quedan sin tachar.'),
  'Contá para atrás con los dedos, de a uno.',
  'Dibujá puntitos en las notas y tachá los que sacás.',
  'Pensá qué se va y qué queda.',
  'Mirá cuánto hay al principio y cuánto sacás.',
]);
entrada('resta-chica', 'otro', 2, [
  'Probemos de otra forma. Dibujá puntitos y tachá.',
  'Volvé a contar para atrás, despacito.',
  'Fijate cuánto hay al principio y cuánto se va.',
  si('acostada', 'Contá desde {b} hasta llegar a {a}. ¿Cuántos saltos hiciste?'),
]);
entrada('resta-chica', 'conteo', 2, CONTEO_RESTA);
entrada('resta-chica', 'otra-operacion', 2, SIGNO_RESTA);
entrada('resta-chica', 'decena', 2, DECENA);
entrada('resta-chica', 'invertido', 2, INVERTIDO);
entrada('resta-chica', 'resta-al-reves', 2, [
  si('pideU', 'Tenés {u1} unidades sueltas. ¿Alcanzan para sacar {u2}?'),
  si('acostada', 'Al {a} le sacás {b}. Empezá a contar en {a}.'),
  si(['acostada', 'pideConDecena'], 'Primero bajá hasta diez. Después sacá lo que falta.'),
  si('pideConDecena', 'Si se terminan las unidades sueltas, seguí sacando de la decena.'),
  'Fijate cuál es el número al que le sacás.',
]);
entrada('resta-chica', '*', 3, [
  si('puntos', 'Mirá los puntitos. Los tachados se fueron. Contá los otros.'),
  si('puntos', 'Tocá uno por uno los puntitos que quedaron sin tachar.'),
  si('puntos', 'El dibujo tacha {b}. ¿Cuántos quedan sin tachar?'),
  'Mirá el dibujo y contá lo que queda, de a uno.',
  si('puntos', 'Mirá el dibujo. Los tachados ya se fueron.'),
  si('puntos', 'Señalá con el dedo los puntitos sin tachar.'),
]);

// ---------- Restas de dos cifras sin pedir ----------
entrada('resta-dos-cifras', '*', 1, [
  '¿Cuántas decenas y unidades hay que sacar?',
  '¿Qué conviene restar primero?',
  si('col', '¿Por qué columna vas a empezar?'),
  '¿Qué sacás de las unidades? ¿Y de las decenas?',
]);
entrada('resta-dos-cifras', 'sin-responder', 2, [
  'Sacá unidades de las unidades y decenas de las decenas.',
  si('col', 'Empezá por la derecha: a {u1} sacale {u2}.'),
  si('col', 'Primero las unidades. Después las decenas, en su columna.'),
  si('acostada', 'Arrancá en {a} y andá sacando de a partes.'),
]);
entrada('resta-dos-cifras', 'otro', 2, [
  'Probá de a partes: primero unidades, después decenas.',
  'Volvé a mirar: al número de arriba le sacás el otro.',
  'Hacé una raya por cada decena y un puntito por cada unidad. Después tachá.',
  'Hacé cada parte despacito y después juntalas.',
]);
entrada('resta-dos-cifras', 'conteo', 2, CONTEO_RESTA);
entrada('resta-dos-cifras', 'otra-operacion', 2, SIGNO_RESTA);
entrada('resta-dos-cifras', 'decena', 2, DECENA);
entrada('resta-dos-cifras', 'cifra-en-decenas', 2, CIFRA_RESTA);
entrada('resta-dos-cifras', 'hecho-en-columna', 2, HECHO);
entrada('resta-dos-cifras', 'invertido', 2, INVERTIDO);
entrada('resta-dos-cifras', '*', 3, COLUMNA_RESTA);

// ---------- Restas pidiendo prestado ----------
entrada('resta-prestando', '*', 1, [
  '¿Por dónde empezamos una cuenta en columna?',
  'Mirá las unidades. ¿Arriba alcanza para sacar?',
  '¿Qué hacés cuando arriba hay menos que abajo?',
  si('prestaAlLado', '¿A quién le podés pedir prestado?'),
]);
entrada('resta-prestando', 'sin-responder', 2, [
  si('pideUcol', 'Al {u1} le querés sacar {u2}. ¿Alcanza o pedís prestado?'),
  'Empezá por las unidades. Si hace falta, pedí prestado a la columna de al lado.',
  'Antes de restar cada columna, fijate si arriba alcanza.',
  si('pideU', 'Cuando pedís prestado, una decena se vuelve diez unidades.'),
  'La columna que presta se queda con una menos.',
]);
entrada('resta-prestando', 'otro', 2, [
  'Volvé a empezar por las unidades, sin apuro.',
  'Revisá cada columna: ¿alcanzó o pediste prestado?',
  'Andá de derecha a izquierda, una columna por vez.',
  'Anotá en las notas cuánto queda después de prestar.',
]);
entrada('resta-prestando', 'resta-al-reves', 2, AL_REVES);
entrada('resta-prestando', 'sin-descontar', 2, [
  si('prestaD', 'Las {d1} decenas prestaron una. ¿Cuántas quedaron?'),
  si('prestaD', 'Arriba había {d1} decenas y pediste una. Contá las que quedan.'),
  'La columna que prestó se queda con una menos.',
  'Cuando pedís prestado, acordate de descontarlo.',
  'Revisá la columna que te prestó. ¿Cuánto le quedó?',
]);
entrada('resta-prestando', 'conteo', 2, CONTEO_RESTA);
entrada('resta-prestando', 'otra-operacion', 2, SIGNO_RESTA);
entrada('resta-prestando', 'decena', 2, DECENA);
entrada('resta-prestando', 'hecho-en-columna', 2, HECHO);
entrada('resta-prestando', 'invertido', 2, INVERTIDO);
entrada('resta-prestando', '*', 3, COLUMNA_RESTA);

// ---------- Tablas ----------
entrada('tablas', '*', 1, [
  '¿Conocés alguna cuenta de la tabla que esté cerquita?',
  '¿Qué número vas a sumar varias veces?',
  ...ORDEN.idea,
  si(['signo', 'distintos'], '¿Qué tabla te sirve: la del {a} o la del {b}?'),
]);
entrada('tablas', 'sin-responder', 2, [
  ...ORDEN.contar,
  ...ORDEN.historia,
  ...ORDEN.deUno,
  si('filaPrevia', 'Pensá {am} por {b} y sumá un {b} más.'),
  'Arrancá en una cuenta que ya sabés y sumá de a poco.',
  ...ORDEN.enNotas,
  ...ORDEN.sentido,
]);
entrada('tablas', 'otro', 2, [
  ...ORDEN.contar,
  ...ORDEN.historia,
  ...ORDEN.deUno,
  'Probemos de otra forma. Sumá el mismo número varias veces.',
  'Recorré la tabla desde el principio, sin apuro.',
  ...ORDEN.enNotas,
]);
entrada('tablas', 'vecino-de-tabla', 2, [
  si('menos', 'Estás muy cerca. Todavía falta sumar un {k}.'),
  si('mas', 'Estás muy cerca. Hay un {k} de más.'),
  'Tu número es {x} por {y}. ¿Es la cuenta que te piden?',
  si('filaPrevia', 'Pensá cuánto es {am} por {b} y sumale un {b} más.'),
  ...ORDEN.alLado,
  ...ORDEN.conIguales, // con 7 × 7 no se sabe cuál de los dos quedó corrido
  ...ORDEN.deUno,
  'Mirá otra vez los dos números de la cuenta.',
]);
entrada('tablas', 'otra-tabla', 2, [
  'Tu número está en la tabla, en otro lugar. Contá los saltos otra vez.',
  si('signo', 'Recorré la tabla del {b} de a poco, sin saltearte ninguno.'),
  si('filaPrevia', 'Arrancá en {am} por {b} y sumá un {b}.'),
  'Empezá en una cuenta de esa tabla que sepas de memoria.',
  si('signo', 'Fijate bien los dos números: {a} y {b}.'),
  'Buscá en la tabla empezando desde el principio.',
]);
entrada('tablas', 'otra-operacion', 2, [
  si('signo', 'Mirá el signo del medio. Ese signo es un por.'),
  si('signo', '{a} por {b} quiere decir grupos iguales, todos juntos.'),
  si('signo', 'Fijate en el signo. ¿Es un por o un más?'),
  ...ORDEN.historia,
  si('historia', 'Leé la historia otra vez. Las cajitas tienen todas lo mismo.'),
  'Multiplicar es sumar el mismo número varias veces.',
]);
entrada('tablas', 'invertido', 2, INVERTIDO);
entrada('tablas', '*', 3, [
  ...ORDEN.dibujo,
  ...ORDEN.porFila,
]);

// ---------- Dos cifras por una ----------
entrada('mult-una-cifra', '*', 1, [
  '¿Por dónde empezamos esta cuenta en columna?',
  'El número de abajo, ¿a cuáles de arriba multiplica?',
  '¿Qué tabla vas a usar acá?',
  '¿Qué hacés si una cuenta pasa de 9?',
]);
entrada('mult-una-cifra', 'sin-responder', 2, [
  'Empezá por las unidades: {chico} por {u}.',
  'Primero {chico} por las unidades. Después {chico} por las decenas.',
  ...ORDEN.columna,
  'Si una cuenta pasa de 9, guardá lo que te llevás.',
]);
entrada('mult-una-cifra', 'otro', 2, [
  'Volvé a las unidades: {chico} por {u}.',
  'Primero las unidades, después las decenas, y ahí sumá lo que llevás.',
  ...ORDEN.columna,
  'Hacé una columna por vez, sin apuro.',
]);
entrada('mult-una-cifra', 'mult-sin-llevar', 2, [
  si('llevaMul', '{chico} por {u} es {prod}. ¿Qué pasa con lo que te llevás?'),
  'Después de multiplicar las decenas, sumá lo que te llevaste.',
  'Arriba podés anotar lo que te llevás. Después se suma.',
  'Revisá las decenas: ¿sumaste lo que venía de las unidades?',
]);
entrada('mult-una-cifra', 'llevo-antes', 2, [
  'Primero va la tabla. Después sumás lo que te llevaste.',
  'En las decenas, arrancá con {chico} por {d}.',
  'Lo que te llevás espera arriba hasta que termines la tabla.',
  'Primero multiplicá y recién después sumá.',
]);
entrada('mult-una-cifra', 'decena-sin-multiplicar', 2, [
  'El {chico} también multiplica a las decenas.',
  '¿Ya hiciste {chico} por {d}?',
  'El número de abajo visita todas las cifras de arriba.',
  'Fijate en las decenas. También van con la tabla del {chico}.',
]);
entrada('mult-una-cifra', 'llevar-escrito', 2, [
  'Debajo de las unidades va una sola cifra.',
  si('llevaMul', '{chico} por {u} es {prod}. ¿Qué cifra queda abajo?'),
  'Si la cuenta pasa de 9, escribís una cifra y te llevás la otra.',
  'Una parte se escribe abajo. La otra se guarda arriba.',
]);
entrada('mult-una-cifra', 'hecho-en-columna', 2, [
  'Los pasos van muy bien. Repasá la tabla en las {columna}.',
  'Repasá la tabla del {chico}, despacito.',
  'Tu forma de hacerlo está muy bien. Revisá cada cuenta de la tabla.',
  'Contá otra vez de {chico} en {chico}.',
]);
entrada('mult-una-cifra', 'otra-operacion', 2, [
  'Mirá el signo del medio. Ese signo es un por.',
  '{grande} por {chico} quiere decir grupos iguales, todos juntos.',
  'Fijate en el signo. ¿Es un por o un más?',
  'Multiplicar es sumar el mismo número varias veces.',
]);
entrada('mult-una-cifra', 'invertido', 2, INVERTIDO);
entrada('mult-una-cifra', '*', 3, COLUMNA_MULT);

// ---------- División (en M1 sólo lo genérico) ----------
entrada('division', '*', 1, [
  '¿Qué quiere decir repartir en partes iguales?',
  '¿Qué tabla te puede ayudar acá?',
  '¿Cuánto hay para repartir y entre cuántos?',
]);
const DIVISION_2 = [
  'Pensá qué número por {b} llega a {a}.',
  'Contá de {b} en {b} hasta llegar a {a}.',
  'Repartí de a uno, en partes iguales, hasta terminar.',
  'Usá la tabla del {b} para ayudarte.',
  si('repartible', 'Dibujá {b} grupos y repartí de a uno.'),
  si('muchoParaRepartir', '¿Qué tabla te puede ayudar?'),
  'Fijate cuánto hay para repartir y entre cuántos.',
];
entrada('division', 'sin-responder', 2, DIVISION_2);
entrada('division', 'otro', 2, DIVISION_2);
entrada('division', '*', 3, [
  'Mirá el dibujo y contá de a saltos.',
  'En el dibujo, contá cuántos saltos hacés para llegar.',
  'En el dibujo, cada salto es igual. Miralos en orden.',
]);

// ---------- Ejemplo parecido (nivel 4) ----------
const SIMBOLO = { add: 'más', sub: 'menos', mul: 'por', div: 'dividido por' };
for (const [op, familias] of Object.entries({
  add: ['suma-chica', 'suma-dos-cifras', 'suma-llevando', 'suma-tres-cifras'],
  sub: ['resta-chica', 'resta-dos-cifras', 'resta-prestando'],
  mul: ['tablas', 'mult-una-cifra'],
  div: ['division'],
})) {
  const s = SIMBOLO[op];
  for (const familia of familias) {
    entrada(familia, '*', 4, [
      `Mirá cómo resuelvo {ea} ${s} {eb}. Después probás la tuya.`,
      `Te muestro una parecida: {ea} ${s} {eb}.`,
      `Miremos juntas {ea} ${s} {eb}. Fijate en cada paso.`,
      'Te muestro una cuenta parecida. Después seguís vos sola.',
      'Mirá este ejemplo paso a paso. Después volvés a tu cuenta.',
    ]);
  }
}

// ---------- La resolvemos juntas (nivel 5) ----------
// Acompaña la explicación paso a paso de su propia cuenta; el resultado lo escribe ella.
for (const familia of new Set(BANCO.map((e) => e.familia))) {
  entrada(familia, '*', 5, [
    'Vamos juntas, paso a paso. Al final, escribís vos el resultado.',
    'La resolvemos juntas. Mirá cada paso y después anotá el resultado.',
    'Te acompaño en cada paso. El resultado lo ponés vos.',
    'Miremos juntas cómo se hace. Después te toca escribirlo.',
  ]);
}

// ---------- Problema gemelo (D-23) ----------
const GEMELO = {
  presentar: [
    'Ahora probá una parecida. Usá lo que vimos recién.',
    'Acá va otra como esa. Ya sabés por dónde empezar.',
    '¿Probamos lo que vimos con otros números?',
    'Te dejo una prima de esa cuenta. A ver cómo la pensás.',
  ],
  acierto: [
    '¡Eso! Usaste lo que vimos recién.',
    '¡Muy bien! Seguiste los pasos en una cuenta nueva.',
    '¡Qué bien que miraste el paso a paso y lo probaste!',
    '¡Te animaste con otra y te salió!',
  ],
};

// ---------- Festejos del segundo intento (A-03, A-11) ----------
const FESTEJOS = {
  'sin-llevar': ['¡Eso! Sumaste lo que te llevabas.', '¡Te salió! Revisaste lo que te llevabas.', '¡Muy bien! Lo que te llevabas llegó a su columna.'],
  'llevar-escrito': ['¡Eso! Pusiste una sola cifra en cada columna.', '¡Muy bien! Escribiste una parte y te llevaste la otra.', '¡Qué bien que acomodaste cada cifra en su lugar!'],
  'resta-al-reves': ['¡Eso! Te fijaste si arriba alcanzaba.', '¡Muy bien! Le sacaste al número que tocaba.', '¡Qué bien que miraste cuánto había antes de sacar!'],
  'sin-descontar': ['¡Eso! Te acordaste de la columna que prestó.', '¡Muy bien! Descontaste lo que pediste.', '¡Qué bien que volviste a mirar la columna que prestó!'],
  'cifra-en-decenas': ['¡Eso! Juntaste unidades con unidades.', '¡Muy bien! Pusiste cada número en su lugar.', '¡Qué bien que miraste dónde van las unidades!'],
  conteo: ['¡Eso! Ahora la cuenta da justo.', '¡Muy bien! Volviste a contar y te salió.', '¡Qué bien que volviste a contar!'],
  decena: ['¡Eso! Revisaste las decenas.', '¡Muy bien! Acomodaste las decenas.', '¡Qué bien que volviste a mirar las decenas!'],
  'otra-operacion': ['¡Eso! Miraste bien qué pedía la cuenta.', '¡Muy bien! Te fijaste qué había que hacer.', '¡Qué bien que volviste a leer la cuenta!'],
  'vecino-de-tabla': ['¡Eso! Revisaste y ajustaste la cuenta.', '¡Muy bien! Revisaste cuántas veces iba el número.', '¡Qué bien que volviste a contar en la tabla!'],
  'otra-tabla': ['¡Eso! Encontraste el número en la tabla.', '¡Muy bien! Buscaste otra vez en la tabla.', '¡Qué bien que volviste a pensar la tabla!'],
  invertido: ['¡Eso! Acomodaste las cifras.', '¡Muy bien! Cada cifra quedó en su lugar.', '¡Qué bien que leíste tu número otra vez!'],
  'hecho-en-columna': ['¡Eso! Repasaste esa columna.', '¡Muy bien! Revisaste las cuentas una por una.', '¡Qué bien que volviste a mirar cada paso!'],
  'mult-sin-llevar': ['¡Eso! Sumaste lo que te llevabas.', '¡Muy bien! Guardaste lo que te llevabas y lo sumaste.', '¡Qué bien que revisaste lo que te llevabas!'],
  'llevo-antes': ['¡Eso! Primero la tabla y después la suma.', '¡Muy bien! Hiciste los pasos en orden.', '¡Qué bien que ordenaste los pasos!'],
  'decena-sin-multiplicar': ['¡Eso! Multiplicaste todas las cifras.', '¡Muy bien! Las decenas también pasaron por la tabla.', '¡Qué bien que revisaste las decenas!'],
  otro: ['¡Probaste otra vez y te salió!', '¡Muy bien! Volviste a mirar y lo lograste.', '¡Seguiste intentando y llegaste!', '¡Qué bien que te animaste a probar de nuevo!'],
};

// ---------- Al seguir en la medición del repaso (spec 02) ----------
// Se dice después de una respuesta equivocada. No da a entender que acertó ni promete
// verla enseguida.
const MEDICION = [
  'Esta queda para seguir pensando. La anoto en mi cuaderno.',
  'Esta todavía está en camino. ¡Gracias por animarte!',
  'Esta queda para seguir pensando. Así sé mejor cómo ayudarte.',
  'Probaste, y eso vale mucho. Esta todavía está en camino.',
];

// Lo que se dice en la sesión del repaso, fuera de las preguntas.
export const REPASITO = {
  titulo: '¡Hagamos un repasito!',
  explicacion: 'Te muestro una cuenta. Después hacés dos vos.',
  dos: 'Ahora te tocan dos a vos.',
};
export const SALIR_DEL_REPASO = {
  conHechas: 'La próxima vez, esta parada empieza de nuevo. Las que ya hiciste quedan en tu pasaporte.',
  sinHechas: 'La próxima vez, esta parada empieza de nuevo.',
};

export { BANCO, FESTEJOS, GEMELO, MEDICION };

// ---------- Contexto de un problema ----------
const COLUMNAS = ['unidades', 'decenas', 'centenas'];
const cifra = (n, i) => Math.floor(n / 10 ** i) % 10;

function aNumero(respuesta) {
  const v = respuesta && typeof respuesta === 'object' ? respuesta.given ?? respuesta.cociente : respuesta;
  return v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
}

const familiaDe = (p) => SKILL[p.skill]?.familia ?? { add: 'suma-llevando', sub: 'resta-prestando', mul: 'tablas', div: 'division' }[p.op];

// La primera columna donde hay que llevar (suma) o pedir (resta).
function primeraColumna(op, a, b) {
  for (let i = 0; i < 3; i++) {
    if (op === 'add' && cifra(a, i) + cifra(b, i) >= 10) return i;
    if (op === 'sub' && cifra(a, i) < cifra(b, i)) return i;
  }
  return 0;
}

function contexto(p, respuesta, etiqueta, ejemplo) {
  const { a, b, op } = p;
  const familia = familiaDe(p);
  const historia = Boolean(p.story);
  const chico = Math.min(a, b), grande = Math.max(a, b);
  const col = !historia && enColumna(p);
  // El mismo dibujo que arma la ayuda (visuals.js).
  const dibujo = (op === 'add' && !enColumna(p) && grande <= 10) || (op === 'sub' && !enColumna(p) && a <= 20)
    || (op === 'mul' && grande <= 10) ? 'puntos' : 'columna';

  const dado = aNumero(respuesta);
  const det = dado === null ? {} : detalle(p, dado, etiqueta);

  // origen: la columna que pasa de 9 (o donde no alcanza). detalle da la columna donde
  // hay que mirar, que para algunas etiquetas es la que recibe lo que se lleva.
  const recibe = ['sin-llevar', 'sin-descontar', 'mult-sin-llevar'].includes(etiqueta);
  let origen = primeraColumna(op, a, b);
  if (det.columna !== undefined) origen = Math.max(0, det.columna - (recibe ? 1 : 0));
  const columna = ['sin-llevar', 'llevar-escrito', 'resta-al-reves', 'sin-responder'].includes(etiqueta) ? origen : det.columna;

  const c = {
    a, b, op, familia, historia, col, dibujo, origen, chico, grande,
    u1: cifra(a, 0), u2: cifra(b, 0), d1: cifra(a, 1), d2: cifra(b, 1),
    u: cifra(grande, 0), d: cifra(grande, 1), am: a - 1,
    answer: p.answer,
    dioProducto: op === 'add' && dado === a * b,
    corrido: op === 'mul' && dado !== null ? Math.abs(dado - a * b) : undefined,
    // Hay que pedir y la columna de al lado tiene para prestar.
    prestaAlLado: op === 'sub' && cifra(a, origen) < cifra(b, origen) && cifra(a, origen + 1) !== 0,
    signo: det.signo,
    columna: COLUMNAS[columna],
    ea: ejemplo?.a, eb: ejemplo?.b,
  };
  // La columna que resalta el dibujo del nivel 3: la misma cuenta que usa visuals.js.
  const cc = dibujos.columnaClave(p);
  if (cc) {
    Object.assign(c, {
      conClave: true, kc: cc.i, clave: cc.nombre, ca: cc.arriba, cb: cc.abajo, arriba: cc.hay, digito: cc.arriba,
      // Lo que da esa columna: ninguna frase del nivel 3 lo dice.
      daColumna: { add: cc.arriba + cc.abajo, sub: cc.hay - cc.abajo, mul: cc.arriba * cc.abajo }[op],
    });
  }
  c.su = c.u1 + c.u2;
  c.ru = c.su % 10;
  c.prod = c.u * chico;
  if (det.vecino) {
    [c.x, c.y] = det.vecino;
    const k = Math.abs(c.x * c.y - a * b);
    if (k === a || k === b) { c.k = k; c.pasado = c.x * c.y > a * b; }
  }
  return c;
}

// ---------- Elegir y completar ----------
const HUECO = /\{(\w+)\}/g;
const normal = (v) => (typeof v === 'string' ? { texto: v } : v);
const completar = (texto, c) => texto.replace(HUECO, (_, k) => c[k]);

/** ¿El texto dice este número, en cifras o en palabras? */
export function diceNumero(texto, n) {
  const t = String(texto).toLowerCase();
  if ((t.match(/\d+/g) || []).some((d) => Number(d) === n)) return true;
  return new RegExp(`(?<![\\p{L}])${words(n)}(?![\\p{L}])`, 'u').test(t);
}

const ultimas = new Map();
let ultimaDicha;
/** Borra la memoria de la última variante dicha (para los tests). */
export const olvidar = () => { ultimas.clear(); ultimaDicha = undefined; };

function sortear(clave, textos, rand) {
  // Ni la última que se dijo (hay listas compartidas) ni la última de esta clave.
  const otras = textos.filter((t) => t !== ultimaDicha);
  const nuevas = otras.filter((t) => t !== ultimas.get(clave));
  const lista = [nuevas, otras, textos].find((l) => l.length);
  const texto = lista[Math.min(lista.length - 1, Math.floor(rand() * lista.length))];
  ultimas.set(clave, texto);
  ultimaDicha = texto;
  return texto;
}

const buscar = (familia, etiqueta, nivel) => BANCO.find((e) => e.familia === familia && e.etiqueta === etiqueta && e.nivel === nivel);

// "1 unidades", "1 dedos": esa variante no sirve para este problema.
const PLURAL_CON_UNO = /(?<!\d)1 (unidades|decenas|dedos|cajitas|puntitos|filas|grupos)/;

/** Las variantes de una entrada que valen para este problema, ya completadas. */
export function variantesPara(problema, nivel, { respuesta, etiqueta, ejemplo } = {}) {
  const n = Math.min(5, Math.max(1, nivel));
  const familia = familiaDe(problema);
  let tag = '*';
  if (n === 2) {
    const dado = respuesta !== undefined && respuesta !== null && respuesta !== '';
    tag = etiqueta || (dado ? diagnose(problema, respuesta)[0] || 'otro' : 'sin-responder');
    if (!buscar(familia, tag, 2)) tag = 'otro';
  }
  const c = contexto(problema, respuesta, tag, ejemplo);
  const validas = (e) => e.variantes.map(normal)
    .filter((v) => [v.si || []].flat().every((k) => CONDICIONES[k](c)))
    .filter((v) => [...v.texto.matchAll(HUECO)].every(([, k]) => c[k] !== undefined))
    .map((v) => completar(v.texto, c))
    .filter((t) => !diceNumero(t, problema.answer) && !PLURAL_CON_UNO.test(t)
      && !(n === 3 && c.conClave && diceNumero(t, c.daColumna)));

  let textos = validas(buscar(familia, tag, n));
  if (!textos.length && n === 2) { tag = 'otro'; textos = validas(buscar(familia, tag, 2)); }
  return { clave: `${familia}|${tag}|${n}`, textos };
}

/**
 * pista(problema, nivel, opciones) -> texto listo para mostrar y decir.
 * nivel: 1 a 5 (el 5 acompaña la explicación de su propia cuenta).
 * opciones: { respuesta, etiqueta, ejemplo, rand }. Sin respuesta ni etiqueta, el
 * nivel 2 es el de "pidió ayuda sin responder". `ejemplo` es lo que devolvió
 * ejemploParecido: sin él, el texto del nivel 4 no nombra números.
 */
export function pista(problema, nivel = 1, opciones = {}) {
  const { clave, textos } = variantesPara(problema, nivel, opciones);
  return sortear(clave, textos, opciones.rand || Math.random);
}

/** festejo(problema, etiqueta, { rand }) -> texto para un acierto en el segundo intento. */
export function festejo(problema, etiqueta, { rand = Math.random } = {}) {
  const tag = FESTEJOS[etiqueta] ? etiqueta : 'otro';
  return sortear(`festejo|${tag}`, FESTEJOS[tag], rand);
}

/** Lo que dice Numi al presentar el problema gemelo. */
export const presentarGemelo = ({ rand = Math.random } = {}) => sortear('gemelo|presentar', GEMELO.presentar, rand);
/** Festejo de proceso si acierta el gemelo. */
export const festejoGemelo = ({ rand = Math.random } = {}) => sortear('gemelo|acierto', GEMELO.acierto, rand);

/** Lo que dice Numi en la medición del repaso antes de seguir; no repite la anterior. */
export const alSeguir = ({ rand = Math.random } = {}) => sortear('repaso|seguir', MEDICION, rand);

// ---------- Elogio según lo que pasó (A-11) ----------
/**
 * elogio(problema, hechos, { rand }) -> texto para un acierto.
 * hechos: { segundoIntento, etiqueta, revancha, ayuda, ms, racha }. `ayuda` es el
 * nivel usado (0 si no pidió) y `etiqueta`, la del primer intento. Sólo elige la
 * frase: no toca estrellas ni estado. Para el gemelo está festejoGemelo.
 */
export function elogio(problema, { segundoIntento = false, etiqueta, revancha = false, ayuda = 0, ms, racha = 0 } = {}, { rand = Math.random } = {}) {
  const proceso = (motivo) => sortear(`proceso|${motivo}`, PRAISE_PROCESO[motivo], rand);
  if (ayuda >= 5) return proceso('ayuda5'); // vio la respuesta, en cualquier intento
  if (segundoIntento) return festejo(problema, etiqueta, { rand });
  if (revancha) return proceso('revancha');
  if (ayuda >= 3) return proceso('ayuda3');
  if (ayuda > 0) return proceso('ayuda');
  const objetivo = problema.target ?? OBJETIVOS[problema.skill];
  if (ms > 2000 * objetivo) return proceso('tardo');
  if (racha >= 5 && racha % 5 === 0) return sortear('racha', COMBO_PRAISE, rand);
  return sortear('elogio', PRAISE, rand);
}

// ---------- Cuenta parecida (nivel 4 y gemelo) ----------
const largo = (n) => String(n).length;

const rango = (desde, hasta) => Array.from({ length: Math.max(0, hasta - desde + 1) }, (_, i) => desde + i);

// En qué columnas se lleva o se pide, de unidades a centenas. La parecida usa las mismas.
function columnas(op, a, b) {
  const marcas = [];
  let resto = 0;
  for (let i = 0; i < 3; i++) {
    const otra = op === 'mul' ? b : cifra(b, i);
    if (op === 'add') resto = Number(cifra(a, i) + otra + resto >= 10);
    else if (op === 'sub') resto = Number(cifra(a, i) - otra - resto < 0);
    else resto = Math.floor((cifra(a, i) * otra + resto) / 10);
    marcas.push(resto > 0);
  }
  return marcas.join();
}

// Qué cuentas tiene cada nivel: las mismas reglas que sus generadores (engine.js).
const u = (n) => n % 10, d = (n) => Math.floor(n / 10);
const dos = (n) => n >= 10 && n <= 99;
const una = (n) => n >= 1 && n <= 9;
export const DEL_NIVEL = {
  add1: (a, b) => a >= 1 && b >= 1 && a + b <= 5,
  add2: (a, b) => a >= 1 && b >= 1 && a + b >= 5 && a + b <= 10,
  add3: (a, b) => (una(a) && una(b) && a >= 2 && b >= 2 && a + b >= 11) || (a >= 11 && a <= 18 && b >= 1 && u(a) + b <= 9),
  add4: (a, b) => (u(a) === 0 && u(b) === 0 && a >= 10 && b >= 10 && a + b <= 90) || (a >= 11 && a <= 88 && b >= 1 && u(a) + b <= 9),
  add5: (a, b) => dos(a) && dos(b) && d(a) + d(b) <= 9 && u(a) + u(b) <= 9,
  add5c: (a, b) => dos(a) && a <= 89 && u(a) >= 2 && una(b) && u(a) + b >= 10,
  add6: (a, b) => dos(a) && dos(b) && d(a) + d(b) <= 8 && u(a) >= 1 && u(b) >= 1 && u(a) + u(b) >= 10,
  add6b: (a, b) => dos(a) && dos(b) && d(a) + d(b) <= 8 && u(a) >= 3 && u(b) >= 3 && u(a) + u(b) >= 12,
  add6c: (a, b) => dos(a) && dos(b) && d(a) >= 2 && u(a) >= 1 && u(b) >= 1 && u(a) + u(b) >= 10 && d(a) + d(b) + 1 >= 10 && d(a) + d(b) + 1 <= 19,
  add7: (a, b) => a >= 100 && a <= 799 && b >= 100 && a + b <= 999,
  sub1: (a, b) => a >= 2 && a <= 5 && b >= 1 && b < a,
  sub2: (a, b) => a >= 5 && a <= 10 && b >= 1 && b < a,
  sub3: (a, b) => (a >= 11 && a <= 18 && b > u(a) && b <= 9) || (a >= 12 && a <= 19 && b >= 1 && b <= u(a)),
  sub4: (a, b) => a >= 21 && a <= 99 && b >= 1 && b <= u(a),
  sub5: (a, b) => dos(a) && dos(b) && d(b) < d(a) && u(b) <= u(a),
  sub6: (a, b) => dos(a) && dos(b) && d(b) < d(a) && u(b) > u(a),
  sub7: (a, b) => a >= 200 && a <= 999 && b >= 100 && b < a,
  mul10: (a, b) => a >= 11 && a <= 49 && b >= 2 && b <= 9,
};

const dominios = new Map();
/** Las cuentas de un nivel de sumas, restas o mult10 (de tres cifras, una muestra). */
function dominio(skill) {
  if (!dominios.has(skill)) {
    const vale = DEL_NIVEL[skill];
    let pares;
    if (skill === 'add7' || skill === 'sub7') {
      let s = 1; // azar propio: no toca el del motor
      const n = () => 100 + Math.floor(((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 900);
      pares = Array.from({ length: 20000 }, () => [n(), n()]);
    } else pares = rango(1, 99).flatMap((x) => rango(1, 99).map((y) => [x, y]));
    dominios.set(skill, pares.filter(([x, y]) => vale(x, y)));
  }
  return dominios.get(skill);
}

// Lo que hace difícil una cuenta: cifras, en qué columnas se lleva o se pide, ceros.
function forma(op, a, b) {
  const c = compute(op, a, b);
  const marcas = [];
  let resto = 0;
  if (op === 'mul') {
    const g = Math.max(a, b), ch = Math.min(a, b);
    for (let i = 0; i < largo(g); i++) {
      resto = Math.floor((cifra(g, i) * ch + resto) / 10);
      marcas.push(resto > 0, cifra(g, i) === 0);
    }
    return `${largo(g)},${largo(c)},${marcas}`;
  }
  for (let i = 0; i < largo(Math.max(a, b)); i++) {
    const r = op === 'add' ? cifra(a, i) + cifra(b, i) + resto : cifra(a, i) - cifra(b, i) - resto;
    resto = op === 'add' ? Number(r >= 10) : Number(r < 0);
    marcas.push(resto, op === 'sub' && cifra(a, i) === 0);
  }
  if (op === 'add') marcas.push(c > 10);
  const redondo = a % 10 === 0 && b % 10 === 0;
  return `${largo(a)},${largo(b)},${largo(c)},${redondo},${marcas}`;
}

function candidatas(p, rand) {
  const { op, a, b } = p;
  const skill = SKILL[p.skill];
  const entero = ([min, max]) => min + Math.floor(rand() * (max - min + 1));
  // En tablas y divisiones no puede salir una mucho más difícil que la suya (A-01):
  // un 1 o un 10 se conserva; si no, el número que cambia queda en su mitad.
  const especial = (n) => n === 1 || n === 10;
  const mitad = (n) => (n <= 5 ? rango(2, 5) : rango(6, 9));
  if (skill?.tables) {
    if (especial(a) || especial(b)) {
      return [rango(2, 9).map((x) => (especial(a) ? [a, x] : [x, b]))];
    }
    const t = skill.tables.includes(b) ? b : a;
    const x = t === b ? a : b;
    const misma = mitad(x).map((y) => (t === b ? [y, t] : [t, y]));
    const otras = skill.tables.filter((u) => !especial(u)).flatMap((u) => mitad(x).map((y) => [y, u]));
    return [misma, otras];
  }
  // En división se conserva el divisor (también si es 10) y el cociente queda en su mitad.
  // Un cociente 1 o 10 no se puede conservar: la parecida daría lo mismo que la suya.
  if (op === 'div') return [mitad(a / b).map((q) => [q * b, b])];
  // En columna: las mismas columnas que la suya, y nada que el nivel no haga.
  const todas = dominio(p.skill);
  const igual = todas.filter(([x, y]) => columnas(op, x, y) === columnas(op, a, b));
  const calcada = igual.filter(([x, y]) => forma(op, x, y) === forma(op, a, b));
  const pareja = igual.filter(([x, y]) => largo(x) === largo(a) && largo(y) === largo(b));
  // En las sumas y restas más chicas no hay columnas: 6 + 4 no tiene otra cuenta que dé 10.
  return ['add1', 'add2', 'sub1', 'sub2'].includes(p.skill) ? [calcada, pareja, igual, todas] : [calcada, pareja, igual];
}

// ¿La explicación de ese ejemplo (dibujo, serie y truco) nombra la respuesta de ella?
const nombra = (skill, [a, b], respuesta) => dibujos.explain(makeProblem(skill, a, b, 'input')).html
  .replace(/<[^>]*>/g, ' ').match(/\d+/g).includes(String(respuesta));

// El ejemplo del nivel 4 en tablas (spec 03): el número que cambia es menor que el de ella,
// en su mitad o, si no hay, el inmediato anterior; así la serie no llega a su respuesta.
// El 1 o el 10 se conservan (el 1 primero, si están los dos). Si el anterior también la
// nombra (el truco del 9 dice "10 × 10 = 100"), se sigue bajando.
function ejemploDeTabla(problema, rand) {
  const { a, b, answer, skill } = problema;
  const { tables } = SKILL[skill];
  const queda = [1, 10].find((n) => a === n || b === n) ?? (tables.includes(b) ? b : a);
  const cambia = b === queda ? 0 : 1; // cuál de los dos factores (6 × 6 → 5 × 6)
  const x = [a, b][cambia];
  const armar = (y) => (cambia ? [a, y] : [y, b]);
  const sirven = (ys) => ys.map(armar).filter((par) => !nombra(skill, par, answer));
  const mismaMitad = x === 10 ? rango(6, 9) : rango(x <= 5 ? 2 : 6, x - 1);
  let lista = sirven(mismaMitad);
  for (let y = x - 1; !lista.length && y >= 1; y--) lista = sirven([y]);
  // 1 × 1 no tiene ninguno menor, y su respuesta es el 1 que se conserva.
  const [p, q] = lista.length ? lista[Math.min(lista.length - 1, Math.floor(rand() * lista.length))] : [1, 2];
  return makeProblem(skill, p, q, 'input');
}

/**
 * ejemploParecido(problema, { rand, nivel4 }) -> problema nuevo del mismo nivel y tipo de
 * dificultad, con otro resultado. Ninguno de sus números es la respuesta del problema
 * (si se puede), y el resultado nunca lo es. `nivel4`: es el ejemplo resuelto que se le
 * muestra antes de contestar; en tablas, además, no puede nombrar su respuesta.
 */
export function ejemploParecido(problema, { rand = Math.random, nivel4 = false } = {}) {
  const { op, a, b, answer } = problema;
  if (nivel4 && SKILL[problema.skill].tables) return ejemploDeTabla(problema, rand);
  const c = compute(op, a, b);
  const otra = ([x, y]) => !(x === a && y === b) && !(x === b && y === a)
    && compute(op, x, y) !== answer && compute(op, x, y) !== c;
  const listas = candidatas(problema, rand).map((l) => l.filter(otra));
  const limpias = listas.map((l) => l.filter(([x, y]) => x !== answer && y !== answer));
  // En columna, de un tamaño parecido al suyo: cada número con las decenas (o centenas) a
  // no más de una de distancia. Más lejos, sólo si no hay otra.
  const cerca = (n, suyo) => {
    const paso = suyo >= 100 ? 100 : 10;
    return Math.abs(Math.floor(n / paso) - Math.floor(suyo / paso));
  };
  const enColumnas = DEL_NIVEL[problema.skill];
  const radios = enColumnas ? [1, 2, 3, Infinity] : [Infinity];
  const aRadio = (grupo) => radios
    .flatMap((r) => grupo.map((l) => (r === Infinity ? l : l.filter(([x, y]) => cerca(x, a) <= r && cerca(y, b) <= r))))
    .find((l) => l.length);
  const lista = aRadio(limpias) || aRadio(listas);
  const [x, y] = lista[Math.min(lista.length - 1, Math.floor(rand() * lista.length))];
  return makeProblem(problema.skill, x, y, 'input');
}

// ---------- Para el corpus de voz ----------
/**
 * Todas las frases del banco, para grabar. Los huecos de números se llenan con un
 * número cualquiera (la voz los dice aparte) y {columna}, con cada una de sus palabras.
 */
export function frasesDelBanco() {
  const textos = [...BANCO.flatMap((e) => e.variantes.map((v) => normal(v).texto)), ...Object.values(FESTEJOS).flat(), ...Object.values(GEMELO).flat(), ...MEDICION, ...Object.values(REPASITO), ...Object.values(SALIR_DEL_REPASO)];
  return textos.flatMap((t) => (/\{(columna|clave)\}/.test(t) ? COLUMNAS : ['']).map((col) => t.replace(HUECO, (_, k) => (k === 'columna' || k === 'clave' ? col : '7'))));
}
