// El camino de un problema (spec 03: "Escalera de ayudas" y "Segunda oportunidad",
// decisiones D-16 y D-23): qué pasa con cada respuesta, cuándo hay ayuda, cuándo Numi
// la ofrece y cuándo pregunta lo que leyó. Módulo puro: la pantalla sólo obedece.
//
// kind: el modo de juego ('lesson', 'smart', 'table', 'speed', 'boss', 'jump',
// 'placement' o 'repaso', la medición del repaso).
// fase: 'primero' (primer intento), 'segundo', 'gemelo' o 'revancha'.

import { diagnose } from './diagnose.js';
import { SKILL } from './engine.js';
import { ejemploParecido } from './pistas.js';

export const NIVEL_MAXIMO = 5;
export const MAX_REVANCHAS = 3;

const CON_SEGUNDA = ['lesson', 'smart', 'table']; // segunda oportunidad, gemelo y revancha
const CON_AYUDA = [...CON_SEGUNDA, 'repaso'];

export const tieneAyuda = (kind) => CON_AYUDA.includes(kind);

/** Cada toque sube un escalón; al llegar a 5 sigue en 5. */
export const subirAyuda = (nivel) => Math.min(NIVEL_MAXIMO, nivel + 1);

/** La pista automática de la segunda oportunidad es la de nivel 2 del banco. */
export const nivelTrasElError = (nivel) => Math.max(nivel, 2);

/** La etiqueta principal del error: elige la pista y el festejo del segundo intento. */
export function etiquetaDe(problema, respuesta) {
  if (problema.format === 'choice' && problema.etiquetas) return problema.etiquetas[String(respuesta)] ?? 'otro';
  return diagnose(problema, { given: String(respuesta) })[0] ?? 'otro';
}

// La ⭐ de un acierto. ayuda 3 o más: ninguna, ni la de la racha.
function estrellas(kind, { ayuda, racha, aciertos }) {
  if (kind === 'placement' || kind === 'repaso') return 0;
  // En la carrera hay muchas respuestas: 1 ⭐ cada 2.
  if (kind === 'speed') return aciertos % 2 === 0 ? 1 : 0;
  if (ayuda >= 3) return 0;
  return 1 + (racha >= 5 ? 1 : 0);
}

/**
 * responder(hechos) -> qué hacer con una respuesta.
 * hechos: { kind, fase, ok, ayuda (0 a 5), racha (seguidas antes de ésta),
 *           revanchas (ya agregadas), copiadas (de ésas, las copiadas que todavía no
 *           volvieron), aciertos (antes de éste) }
 * Con ayuda 5 vio la respuesta: lo que escriba es copiado. No es acierto en ningún lado
 * ni mueve la racha; en la lección queda en el total (D-23, spec 03).
 * Devuelve:
 *   registro      { hints, revancha, gemelo, segunda } para anotar()
 *   recordAnswer  si se llama (como mucho una vez por problema: con el primer intento)
 *   dia           si no se llama, qué pasarle a sumarAlDia(): { problema, acierto };
 *                 null si ya lo suma recordAnswer (o en el desafío inicial)
 *   estrellas     ⭐ que gana
 *   cuenta        si suma a los aciertos de la lección (estrellas de la lección)
 *   festejoComun  si al acertar va el festejo de siempre (no el que nombra lo que
 *                 corrigió ni el del gemelo)
 *   racha         cómo queda la racha
 *   revancha      si el problema vuelve al final
 *   desplaza      si para eso le saca el lugar al último copiado
 *   gemelo        si después de la explicación viene un problema gemelo
 *   sigue         'festejo' | 'segunda' | 'explicacion' | 'avanzar' (repaso) |
 *                 'mostrar' (carrera) | 'seguir' (desafío inicial) | 'fin-salto'
 */
export function responder({ kind, fase = 'primero', ok, ayuda = 0, racha = 0, revanchas = 0, copiadas = 0, aciertos = 0 }) {
  const primero = fase === 'primero';
  const gemelo = fase === 'gemelo';
  const copiado = ayuda >= NIVEL_MAXIMO;
  const nueva = copiado ? racha : ok ? racha + 1 : 0;
  // El desafío inicial mide por su cuenta. El repaso sí cuenta: además marca el día
  // con actividad (spec 02, "Qué se guarda").
  const llama = primero && kind !== 'placement' && !copiado;
  const vuelve = (!ok || copiado) && primero && CON_SEGUNDA.includes(kind);
  const hayLugar = revanchas < MAX_REVANCHAS;
  // Los errados tienen prioridad: con los tres lugares ocupados, sacan a un copiado (D-23).
  const desplaza = vuelve && !hayLugar && !copiado && copiadas > 0;
  const entero = primero || fase === 'revancha'; // la segunda y el gemelo son del mismo problema
  const r = {
    registro: { hints: ayuda, revancha: fase === 'revancha', gemelo, segunda: fase === 'segundo' },
    recordAnswer: llama,
    dia: llama || kind === 'placement' ? null : { problema: entero, acierto: ok && entero && !copiado },
    estrellas: 0,
    cuenta: ok && primero && !copiado,
    festejoComun: ok && !gemelo && (fase !== 'segundo' || copiado),
    racha: nueva,
    // Lo que erró y lo que copió vuelven al final: ahí se ve si le quedó.
    revancha: vuelve && (hayLugar || desplaza),
    desplaza,
    gemelo: !ok && fase === 'segundo' && !copiado,
    sigue: 'festejo',
  };
  if (ok) r.estrellas = estrellas(kind, { ayuda, racha: nueva, aciertos: aciertos + 1 });

  // Corregirse gana su ⭐, pero la racha empieza de nuevo en el problema siguiente.
  if (fase === 'segundo' && ok) Object.assign(r, { estrellas: ayuda >= 3 ? 0 : 1, racha: copiado ? racha : 0 });
  // El gemelo no cuenta para nada, ni a favor ni en contra.
  if (gemelo) Object.assign(r, { estrellas: 0, racha });

  if (!ok) {
    if (kind === 'speed') r.sigue = 'mostrar';
    else if (kind === 'placement') r.sigue = 'seguir';
    else if (kind === 'jump') r.sigue = 'fin-salto';
    else if (kind === 'repaso') r.sigue = 'avanzar';
    else if (primero && CON_SEGUNDA.includes(kind)) r.sigue = 'segunda';
    else r.sigue = 'explicacion';
  }
  return r;
}

/** Pone la revancha al final de la lista; si desplaza, antes sale el último copiado. */
export function encolarRevancha(cola, problema, { copiado = false, desplaza = false } = {}) {
  if (desplaza) cola.splice(cola.findLastIndex((p) => p._copiado), 1);
  problema._retry = true;
  problema._copiado = copiado;
  cola.push(problema);
}

/**
 * La marca del problema en la barra de arriba, cuando ya no le quedan intentos:
 * 'ok' le salió de una, 'corr' la corrigió ella, 'vuelve' el resto (también si vio
 * la respuesta con la ayuda 5).
 */
export function marcaDe({ ok, fase = 'primero', ayuda = 0 }) {
  if (!ok || ayuda >= NIVEL_MAXIMO) return 'vuelve';
  return fase === 'segundo' ? 'corr' : 'ok';
}

// ---------- Numi ofrece ayuda (A-02) ----------
export const msParaOfrecer = (problema) => (problema.target ?? SKILL[problema.skill].target) * 3 * 1000;

/** Una vez por problema, si no escribió nada ni pidió ayuda. Nunca en la medición del repaso. */
export const correspondeOfrecer = ({ kind, ayuda = 0, ofrecida = false, escribio = false }) =>
  CON_SEGUNDA.includes(kind) && !ofrecida && !escribio && ayuda === 0;

// ---------- "Yo leí 87" (A-04, D-16) ----------
const CONFUSIONES = ['17', '49', '38', '06', '56'];

/** ¿Lo leído está a una sola cifra de la correcta, por una confusión típica de lectura? */
export function puedeSerMalaLectura(leido, correcta) {
  const a = String(leido), b = String(correcta);
  if (a.length !== b.length) return false;
  const distintas = [...a].map((c, i) => [c, b[i]]).filter(([x, y]) => x !== y);
  return distintas.length === 1 && CONFUSIONES.includes(distintas[0].sort().join(''));
}

export const preguntarLectura = ({ kind, conLapiz, yaPregunto, leido, correcta }) =>
  tieneAyuda(kind) && conLapiz && !yaPregunto && puedeSerMalaLectura(leido, correcta);

/** ¿La escritura que dijo que no era sirve como muestra de su letra, con las cifras nuevas? */
export const guardarPrimeraLetra = ({ nueva, correcta, primera }) =>
  Number(nueva) === correcta && String(nueva).length === String(primera).length;

// ---------- Problema gemelo (D-23) ----------
/**
 * Mismo nivel, otros números, siempre para escribir (nunca de opciones). `evitar` es
 * el ejemplo que ya vio con la ayuda, para no repetirlo.
 */
export function crearGemelo(problema, { evitar, rand = Math.random } = {}) {
  let p = ejemploParecido(problema, { rand });
  for (let i = 0; i < 8 && evitar && p.a === evitar.a && p.b === evitar.b; i++) p = ejemploParecido(problema, { rand });
  p.format = problema.format === 'draw' ? 'draw' : 'input';
  return p;
}
