// Repaso de vuelta (spec 02): cuándo se ofrece, cómo se mide cada parada del pasaporte
// y qué le deja al estado. Módulo puro: sin DOM. El reloj se inyecta (`ahora`) y el azar
// es el del motor (`setRandom`).

import { SKILL, SKILLS, azar, makeProblem, nextSkill, shuffle, skillState, skillsOf, todayKey } from './engine.js';
import { hayPausaEntre } from './model.js';
import { ejemploParecido } from './pistas.js';

const MINUTO = 60000;
export const LIMITE_MS = 12 * MINUTO;      // pasado esto no se empieza otra parada
export const TOPE_MS = 15 * MINUTO;        // pasado esto se corta también a mitad de parada
export const PARADAS_POR_SESION = 3;
const HISTORIAL_MAXIMO = 10;
const DE_ARRANQUE = 3;
const DE_NIVEL_SEGURO = 2;    // tras una parada sin aciertos
const SIN_ACIERTOS_SEGUIDAS = 2; // cierran la sesión
const PARA_MEDIR = 3;
const SOLAS_REPASITO = 2;
const TABLAS_FACILES = [2, 5, 10];
const TABLAS_DEL_3_AL_9 = ['mul3', 'mul4', 'mul5', 'mul6', 'mul7', 'mul8'];

const familia = (id) => SKILLS.filter((s) => s.familia === id).map((s) => s.id);
const parada = (id, op, nombre, niveles = familia(id)) => ({ id, op, nombre, niveles });

// En el orden en que se recorren; los niveles, del más fácil al más difícil.
export const PARADAS = [
  parada('suma-chica', 'add', 'Sumas chicas'),
  parada('suma-dos-cifras', 'add', 'Sumas de dos cifras'),
  parada('suma-llevando', 'add', 'Sumas llevando'),
  parada('suma-tres-cifras', 'add', 'Sumas de tres cifras'),
  parada('resta-chica', 'sub', 'Restas chicas'),
  parada('resta-dos-cifras', 'sub', 'Restas de dos cifras'),
  parada('resta-prestando', 'sub', 'Restas pidiendo prestado'),
  parada('tablas-faciles', 'mul', 'Tablas del 2, 5 y 10', ['mul1', 'mul2']),
  parada('tablas-3-9', 'mul', 'Tablas del 3 al 9', [...TABLAS_DEL_3_AL_9, 'mul9']),
  parada('mult-una-cifra', 'mul', 'Multiplicar por una cifra'),
];
const PARADA = Object.fromEntries(PARADAS.map((p) => [p.id, p]));

// ---------- Cuándo se ofrece (R-01, R-07) ----------
// Cuentan los días de `daily` y los de sesiones de repaso: jugar sólo el repaso es actividad,
// lo anote o no la pantalla en `daily`.
const ultimoDiaJugado = (state) => {
  const { actual, historial = [] } = state.repaso || {};
  return [
    ...Object.entries(state.daily || {}).filter(([, d]) => d?.ms > 0 || d?.problems > 0).map(([dia]) => dia),
    ...(actual?.sesiones || []),
    ...(historial.at(-1)?.sesiones || []),
  ].sort().at(-1) ?? null;
};

const sinResultados = (repaso) => !Object.keys(repaso.paradas).length;

/**
 * 'sin-terminar': hay un repaso a medias (va destacado en el inicio).
 * 'ofrecer': volvió después de una pausa (más de 21 días sin jugar), aunque haya dejado
 *            un repaso a medias: lo medido hace tanto ya no dice qué recuerda.
 * null: no corresponde.
 */
export function situacionRepaso(state, hoy = new Date()) {
  const actual = state.repaso?.actual;
  const pendiente = Boolean(actual && !actual.fin);
  const jugado = ultimoDiaJugado(state);
  if (hayPausaEntre(jugado, todayKey(hoy))) {
    // El que se armó durante esta misma pausa y todavía no empezó sigue siendo el de ahora.
    return pendiente && sinResultados(actual) && actual.inicio > jugado ? 'sin-terminar' : 'ofrecer';
  }
  return pendiente ? 'sin-terminar' : null;
}

// Arma un pasaporte nuevo (motivo: 'pausa' | 'pedido') y pasa el anterior al historial.
// Uno que la pausa reemplaza sin ninguna parada con resultado se descarta.
export function crearRepaso(state, motivo, hoy = new Date()) {
  const { actual, historial = [] } = state.repaso || {};
  const anteriores = actual ? [...historial, actual] : historial;
  const numero = Math.max(0, ...anteriores.map((r) => Number(String(r.id).slice(1)) || 0)) + 1;
  const descartar = motivo === 'pausa' && actual && sinResultados(actual);
  state.repaso = {
    actual: { id: `r${numero}`, inicio: todayKey(hoy), motivo, paradas: {}, sesiones: [], fin: null },
    historial: (descartar ? historial : anteriores).slice(-HISTORIAL_MAXIMO),
  };
  return state.repaso.actual;
}

// Al abrir la app: si volvió de una pausa, crea el repaso. Devuelve la situación.
export function alAbrir(state, hoy = new Date()) {
  const situacion = situacionRepaso(state, hoy);
  if (situacion === 'ofrecer') crearRepaso(state, 'pausa', hoy);
  return situacion;
}

// ---------- El pasaporte (R-04) ----------
export const viajeCompleto = (repaso) => Boolean(repaso) && PARADAS.every((p) => repaso.paradas[p.id]);

/**
 * aspecto: 'sello' | 'practicando' | 'proxima' | 'en-curso' | 'pendiente'.
 * enCurso: la parada que se está midiendo ahora (sesion.actual().parada).
 */
export function pasaporte(state, enCurso = null) {
  const repaso = state.repaso?.actual;
  return {
    completo: viajeCompleto(repaso),
    paradas: PARADAS.map(({ id, op, nombre }) => {
      const hecha = repaso?.paradas[id];
      return { id, op, nombre, aspecto: hecha?.resultado ?? (id === enCurso ? 'en-curso' : 'pendiente'), fecha: hecha?.fecha ?? null };
    }),
  };
}

// ---------- Lo que deja en el estado (R-06) ----------
// Qué quedó cada nivel de una parada ya medida, incluidos los que se dan por sabidos.
function nivelesResueltos(paradaId, niveles) {
  if (paradaId === 'tablas-3-9') {
    const todasFirmes = TABLAS_DEL_3_AL_9.every((id) => niveles[id] === 'firme');
    return todasFirmes ? { ...niveles, mul9: 'firme' } : { ...niveles };
  }
  // Por debajo del último que se preguntó, se saben.
  const todos = PARADA[paradaId].niveles;
  const masBajo = Math.max(0, todos.findIndex((id) => niveles[id]));
  return { ...Object.fromEntries(todos.slice(0, masBajo).map((id) => [id, 'firme'])), ...niveles };
}

// Abre, marca y confirma. Nunca cierra nada ni toca estrellas, coronas o stickers.
export function aplicarParada(state, paradaId, niveles, hoy = new Date()) {
  const dia = todayKey(hoy);
  const resueltos = Object.entries(nivelesResueltos(paradaId, niveles));
  const lista = skillsOf(PARADA[paradaId].op).map((s) => s.id);

  // Frontera: el siguiente al más alto que le salió, y todo lo que queda abajo.
  const salieron = resueltos.filter(([, r]) => r !== 'aprender').map(([id]) => lista.indexOf(id));
  if (salieron.length) {
    for (const id of lista.slice(0, Math.max(...salieron) + 2)) skillState(state, id).unlocked = true;
  }

  // "¡Todas las tablas!" sólo se sabe con las 6.
  if (paradaId === 'tablas-3-9' && !resueltos.some(([id]) => id === 'mul9')) skillState(state, 'mul9').placed = false;

  for (const [id, resultado] of resueltos) {
    const st = skillState(state, id);
    if (resultado === 'firme') {
      st.unlocked = true;
      st.placed = true;
      st.confirmado = dia; // para el modelo, el nivel vuelve a empezar en `firme` (D-24)
      st.estado = 'firme';
    } else if (resultado === 'oxidado') {
      st.unlocked = true;
      st.placed = false;
    } else {
      st.placed = false;
      const siguiente = nextSkill(id);
      if (siguiente && !skillState(state, siguiente.id).unlocked) st.good = 0; // vuelve a pedir sus lecciones
    }
  }
}

// ---------- Problemas ----------
const alguno = (xs) => shuffle(xs)[0];
const rango = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
const nivelDeTabla = (t) => (t === 5 ? 'mul2' : 'mul1');

// Una cuenta y su operación: 3 + 5 no le saca el 5 × 3 a las tablas.
const clave = (op, a, b) => `${op}:${a},${b}`;
// La cuenta y, si da lo mismo, dada vuelta.
const clavesDe = ({ op, a, b }) => (op === 'add' || op === 'mul' ? [clave(op, a, b), clave(op, b, a)] : [clave(op, a, b)]);

// No repite cuentas dentro de una parada (usadas), mientras haya con qué.
function sinRepetir(usadas, armar) {
  let par, propia;
  for (let i = 0; i < 200; i++) {
    par = armar();
    propia = clave(SKILL[par[0]].op, par[1], par[2]);
    if (!usadas.has(propia)) break;
  }
  usadas.add(propia);
  return makeProblem(...par, 'input');
}

const delNivel = (usadas, id) => sinRepetir(usadas, () => [id, ...SKILL[id].gen()]);

// Un hecho de la tabla del t, con el otro número en `otros`; la tabla puede ir primera o segunda.
function hecho(usadas, id, t, otros) {
  return sinRepetir(usadas, () => {
    const x = alguno(otros);
    const [a, b] = alguno([[t, x], [x, t]]);
    return usadas.has(clave('mul', b, a)) ? [id, b, a] : [id, a, b];
  });
}

// ---------- La sesión ----------
/**
 * Una sesión de repaso. La pantalla la maneja así:
 *   actual()              en qué fase está y qué mostrar
 *   responder(ok, hints)  en 'arranque', 'medicion' y 'sola'
 *   seguir()              en 'ejemplo' y 'fin-parada'
 * La vista 'fin-parada' trae `ultima: true` si la sesión cierra después de esa parada.
 * Con `ultima: false` todavía puede cerrar, si al tocar ya pasaron los 12 minutos.
 * Escribe en state.repaso y en los niveles al cerrar cada parada (hay que guardar ahí).
 * Una parada a medias no se guarda.
 */
export class Sesion {
  constructor(state, { ahora = Date.now } = {}) {
    if (!state.repaso?.actual) throw new Error('No hay un repaso para jugar');
    this.state = state;
    this.ahora = ahora;
    this.inicio = ahora();
    this.cerradas = []; // [{ parada, resultado }] de esta sesión
    this.sinAciertos = 0; // paradas seguidas sin ninguno, en esta sesión
    this.resolverProximas();
    if (viajeCompleto(this.repaso)) this.terminar('completo');
    else this.arrancar();
  }

  get repaso() { return this.state.repaso.actual; }
  get hoy() { return new Date(this.ahora()); }
  get pasados() { return this.ahora() - this.inicio; }

  actual() { return this.vista; }

  responder(ok, hints = 0) {
    const { bloque } = this;
    if (!bloque || this.vista.fase === 'ejemplo') return this.vista; // un toque de más no rompe nada
    const dia = todayKey(this.hoy);
    if (!this.repaso.sesiones.includes(dia)) this.repaso.sesiones.push(dia);
    if (ok && bloque.paradaId) this.aciertos++; // los del arranque no son de ninguna parada
    bloque.respuestas.push({ problema: this.vista.problema, ok: Boolean(ok), sola: Boolean(ok) && !(hints > 0) });
    if (bloque.respuestas.length < bloque.problemas.length) this.mostrar(this.vista.fase);
    else {
      this.bloque = null;
      bloque.alTerminar(bloque.respuestas);
    }
    return this.cortarSiEsTarde();
  }

  seguir() {
    const { fase } = this.vista;
    if (fase === 'ejemplo') {
      this.mostrar('sola');
      return this.cortarSiEsTarde();
    }
    if (fase === 'fin-parada') {
      // Lo que ya se anunció con `ultima` se cumple.
      const motivo = this.corte || this.motivoDeCierre();
      if (motivo) this.terminar(motivo);
      else if (this.sinAciertos) this.levantar();
      else this.medirSiguiente();
    }
    return this.vista;
  }

  // Por qué no se empieza otra parada; null si la sesión sigue.
  motivoDeCierre() {
    if (viajeCompleto(this.repaso)) return 'completo';
    if (this.sinAciertos >= SIN_ACIERTOS_SEGUIDAS) return 'sin-aciertos';
    if (this.cerradas.length >= PARADAS_POR_SESION) return 'paradas';
    return this.pasados >= LIMITE_MS ? 'tiempo' : null;
  }

  // A mitad de parada sólo se corta si la sesión ya cerró alguna: así siempre avanza.
  cortarSiEsTarde() {
    if (this.bloque && this.cerradas.length && this.pasados >= TOPE_MS) this.terminar('tiempo');
    return this.vista;
  }

  terminar(motivo) {
    this.bloque = null;
    this.vista = { fase: 'fin-sesion', motivo, paradas: this.cerradas, completo: viajeCompleto(this.repaso) };
  }

  // Un bloque de problemas; al contestar el último se decide qué sigue.
  preguntar(fase, paradaId, problemas, alTerminar) {
    this.bloque = { paradaId, problemas, respuestas: [], alTerminar };
    this.mostrar(fase);
  }

  mostrar(fase) {
    const { paradaId, problemas, respuestas } = this.bloque;
    const problema = problemas[respuestas.length];
    this.vista = { fase, parada: paradaId, nivel: problema.skill, problema, n: respuestas.length + 1, total: problemas.length };
  }

  // El nivel más alto que quedó firme en este repaso, mirando primero las paradas con sello.
  nivelSeguro() {
    const hechas = PARADAS.filter((p) => this.repaso.paradas[p.id]);
    const conSello = (p) => this.repaso.paradas[p.id].resultado === 'sello';
    for (const p of [...hechas.filter(conSello), ...hechas.filter((x) => !conSello(x))]) {
      const quedo = nivelesResueltos(p.id, this.repaso.paradas[p.id].niveles);
      const firme = p.niveles.findLast((id) => quedo[id] === 'firme');
      if (firme) return firme;
    }
    return SKILLS[0].id;
  }

  // Empieza con 3 que casi seguro le salen.
  arrancar() {
    const nivel = this.nivelSeguro();
    const usadas = new Set();
    const problemas = Array.from({ length: DE_ARRANQUE }, () => delNivel(usadas, nivel));
    this.yaHizo = usadas;
    this.preguntar('arranque', null, problemas, () => this.medirSiguiente());
  }

  // Después de una parada sin aciertos, 2 que ya sabe. No son una parada.
  levantar() {
    const conSello = PARADAS.find((p) => this.repaso.paradas[p.id]?.resultado === 'sello');
    const nivel = conSello ? conSello.niveles[0] : SKILLS[0].id;
    const problemas = Array.from({ length: DE_NIVEL_SEGURO }, () => delNivel(this.yaHizo, nivel));
    this.preguntar('arranque', null, problemas, () => {
      if (this.pasados >= LIMITE_MS) this.terminar('tiempo');
      else this.medirSiguiente();
    });
  }

  medirSiguiente() {
    this.aciertos = 0;
    const p = PARADAS.find((x) => !this.repaso.paradas[x.id]);
    this.usadas = new Set(this.yaHizo);
    if (p.id === 'tablas-faciles') this.medirTablasFaciles();
    else if (p.id === 'tablas-3-9') this.medirTablas();
    else this.medirNivel(p, p.niveles.length - 1, {});
  }

  // 3 de 3 sola: firme. 2 o más bien pero no así: repasito. 0 o 1: se baja un nivel.
  medirNivel(p, k, niveles) {
    const nivel = p.niveles[k];
    const bajo = k < p.niveles.length - 1; // si hubo que bajar, no hay sello
    const problemas = Array.from({ length: PARA_MEDIR }, () => this.problemaDe(p, nivel));
    this.preguntar('medicion', p.id, problemas, (r) => {
      if (r.every((x) => x.sola)) {
        this.cerrar(p.id, bajo ? 'practicando' : 'sello', { ...niveles, [nivel]: 'firme' });
      } else if (r.filter((x) => x.ok).length >= 2) {
        const costo = r.find((x) => !x.sola).problema;
        const otra = () => this.problemaDe(p, nivel);
        const repasito = new Set(clavesDe(costo));
        const ejemplo = this.parecida([costo], repasito, otra);
        // Una, al menos, con su misma dificultad.
        const solas = [this.parecida([costo, ejemplo], repasito, otra), this.distinta(repasito, otra)];
        this.repasito(p.id, ejemplo, solas, (salio) => {
          this.cerrar(p.id, salio && !bajo ? 'sello' : 'practicando', { ...niveles, [nivel]: salio ? 'oxidado' : 'aprender' });
        });
      } else if (k > 0) {
        this.medirNivel(p, k - 1, { ...niveles, [nivel]: 'aprender' });
      } else {
        this.cerrar(p.id, 'practicando', { ...niveles, [nivel]: 'aprender' });
      }
    });
  }

  // "Multiplicar por una cifra" usa sólo tablas firmes: mide la cuenta, no la tabla.
  problemaDe(p, nivel) {
    if (p.id !== 'mult-una-cifra') return delNivel(this.usadas, nivel);
    const medidas = this.repaso.paradas['tablas-3-9']?.niveles || {};
    const firmes = [2, 5, ...TABLAS_DEL_3_AL_9.filter((id) => medidas[id] === 'firme').map((id) => SKILL[id].tables[0])];
    return sinRepetir(this.usadas, () => [nivel, alguno(rango(11, 49)), alguno(firmes)]);
  }

  // Otra cuenta con la misma dificultad (lleva, pide o pasa de diez) que la que le costó.
  // Si no queda ninguna sin hacer, se repite una: antes que dar una que no lo es. Nunca
  // la que le costó ni otra del mismo repasito, tampoco dadas vuelta (`repasito`).
  // `bases`: la que le costó y el ejemplo. ejemploParecido busca cerca de la que le dan:
  // si cerca de la primera no queda, se busca cerca de la segunda.
  parecida(bases, repasito, otra) {
    const medidas = this.repaso.paradas['tablas-3-9']?.niveles || {};
    const sinTabla = (p) => p.skill === 'mul10' && ![2, 5].includes(p.b)
      && !TABLAS_DEL_3_AL_9.some((id) => medidas[id] === 'firme' && SKILL[id].tables[0] === p.b);
    let hecha = null;
    for (const base of bases) {
      for (let i = 0; i < 100; i++) {
        const p = ejemploParecido(base, { rand: azar });
        if (sinTabla(p) || clavesDe(p).some((c) => repasito.has(c))) continue;
        if (clavesDe(p).some((c) => this.usadas.has(c))) hecha = p;
        else return this.paraElRepasito(p, repasito);
      }
    }
    return hecha ? this.paraElRepasito(hecha, repasito) : this.distinta(repasito, otra);
  }

  // Una cualquiera de `armar` que no sea ninguna de las del repasito.
  distinta(repasito, armar) {
    let p = armar();
    for (let i = 0; i < 100 && clavesDe(p).some((c) => repasito.has(c)); i++) p = armar();
    return this.paraElRepasito(p, repasito);
  }

  paraElRepasito(p, repasito) {
    for (const c of clavesDe(p)) repasito.add(c);
    this.usadas.add(clave(p.op, p.a, p.b));
    return p;
  }

  // Ejemplo resuelto y después las dos sola.
  repasito(paradaId, ejemplo, solas, alSalir) {
    this.bloque = { paradaId, problemas: solas, respuestas: [], alTerminar: (r) => alSalir(r.every((x) => x.sola)) };
    this.vista = { fase: 'ejemplo', parada: paradaId, nivel: ejemplo.skill, problema: ejemplo };
  }

  medirTablasFaciles() {
    const de = (t) => hecho(this.usadas, nivelDeTabla(t), t, rango(2, 9));
    const tablas = shuffle(TABLAS_FACILES);
    const cerrar = (resultado, quedo) => this.cerrar('tablas-faciles', resultado, { mul1: quedo, mul2: quedo });
    this.preguntar('medicion', 'tablas-faciles', tablas.map(de), (r) => {
      if (r.every((x) => x.sola)) return cerrar('sello', 'firme');
      if (r.filter((x) => x.ok).length < 2) return cerrar('practicando', 'aprender');
      // Repasito: primero las tablas que le costaron.
      const costaron = tablas.filter((_, i) => !r[i].sola);
      const elegidas = [...costaron, ...tablas.filter((t) => !costaron.includes(t))].slice(0, SOLAS_REPASITO);
      const costo = r.find((x) => !x.sola).problema;
      const otra = () => de(elegidas[0]);
      const repasito = new Set(clavesDe(costo));
      const ejemplo = this.parecida([costo], repasito, otra);
      const solas = [this.parecida([costo, ejemplo], repasito, otra), this.distinta(repasito, () => de(elegidas[1]))];
      return this.repasito('tablas-faciles', ejemplo, solas, (salio) => (
        salio ? cerrar('sello', 'firme') : cerrar('practicando', 'aprender')
      ));
    });
  }

  // 2 hechos por tabla, mezclados. Se preguntan todas y no hay repasito.
  medirTablas() {
    const problemas = shuffle(TABLAS_DEL_3_AL_9.flatMap((id) => {
      const [t] = SKILL[id].tables;
      return [hecho(this.usadas, id, t, rango(2, 5)), hecho(this.usadas, id, t, rango(6, 9))];
    }));
    this.preguntar('medicion', 'tablas-3-9', problemas, (r) => {
      const niveles = Object.fromEntries(TABLAS_DEL_3_AL_9.map((id) => [
        id, r.filter((x) => x.problema.skill === id).every((x) => x.sola) ? 'firme' : 'aprender',
      ]));
      const todas = Object.values(niveles).every((x) => x === 'firme');
      this.cerrar('tablas-3-9', todas ? 'sello' : 'practicando', niveles);
    });
  }

  anotarParada(id, resultado, niveles) {
    this.repaso.paradas[id] = { resultado, niveles, fecha: todayKey(this.hoy) };
    if (viajeCompleto(this.repaso)) this.repaso.fin = todayKey(this.hoy);
  }

  // Deja como próximas aventuras las paradas que ya se sabe que no se van a preguntar.
  resolverProximas() {
    const nuevas = [];
    const proxima = (id) => { this.anotarParada(id, 'proxima', {}); nuevas.push(id); };
    const frenadas = new Set(); // operaciones donde no se sigue subiendo
    for (const p of PARADAS) {
      const hecha = this.repaso.paradas[p.id];
      if (hecha) {
        // En las tablas cada una se sabe por separado: sin sello en "del 3 al 9" se sigue.
        if (hecha.resultado !== 'sello' && p.id !== 'tablas-3-9') frenadas.add(p.op);
      } else if (frenadas.has(p.op)) proxima(p.id);
    }
    const falta = PARADAS.find((p) => !this.repaso.paradas[p.id]);
    // Con "abrir todos los niveles" en el mapa se ve abierto: se pregunta.
    const abierto = this.state.settings?.unlockAll || skillState(this.state, 'mul10').unlocked;
    if (falta?.id === 'mult-una-cifra' && !abierto) proxima(falta.id);
    return nuevas;
  }

  cerrar(id, resultado, niveles) {
    this.anotarParada(id, resultado, niveles);
    this.sinAciertos = this.aciertos ? 0 : this.sinAciertos + 1;
    aplicarParada(this.state, id, niveles, this.hoy);
    this.cerradas.push({ parada: id, resultado });
    const proximas = this.resolverProximas();
    this.corte = this.motivoDeCierre();
    this.vista = {
      fase: 'fin-parada', parada: id, resultado, niveles, proximas,
      completo: viajeCompleto(this.repaso), ultima: Boolean(this.corte),
    };
  }
}
