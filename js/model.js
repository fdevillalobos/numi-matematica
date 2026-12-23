// Modelo de la alumna: resume la historia de cada nivel en un estado y un perfil legible.
// Módulo puro: sin DOM y sin reloj propio (`hoy` se puede pasar).
// El estado se saca de la historia (previos y después el registro). El guardado sólo pesa
// si el registro no se puede leer (`aplicarPausa`) o si la historia quedó más corta que lo
// que el guardado ya sabía.

import { OPS, SKILL, SKILLS, WORLDS, todayKey } from './engine.js';

const PAUSA = 21;        // más de 21 días de calendario sin practicar un nivel
const PARA_SALIR = 3;    // primeros intentos para salir de `oxidado`
const VENTANA = 12;      // sola, conAyuda y mediana
const PARA_DECIDIR = 5;  // con menos primeros intentos la historia no alcanza
const PARA_FIRME = 10;
export const SOLA_FIRME = 0.85;
const VENTANA_ERRORES = 20;
const VENTANA_DIFICULTAD = 10;
const VECES_DIFICULTAD = 3;
export const COPIADO = 5;  // con la ayuda de nivel 5 vio la respuesta (D-23)
const NUNCA_DIFICULTAD = ['otro', 'lectura'];
const TOPE_PERFIL = 1500;
const TOPE_MS_RESPUESTA = 2 * 60 * 1000;

// ---------- Días de calendario ----------
// Se numeran en UTC a partir de la fecha local: así el cambio de hora no corre nada.
const numeroDeDia = (anio, mes, dia) => Date.UTC(anio, mes - 1, dia) / 86400000;

function diaDeClave(clave) {
  if (typeof clave !== 'string') return null;
  const [a, m, d] = clave.split('-').map(Number);
  const n = numeroDeDia(a, m, d);
  return Number.isFinite(n) ? n : null;
}

function diaDeTs(ts) {
  if (!Number.isFinite(ts)) return null;
  const f = new Date(ts);
  const n = numeroDeDia(f.getFullYear(), f.getMonth() + 1, f.getDate());
  return Number.isFinite(n) ? n : null;
}

const claveDeDia = (n) => (n === null ? null : new Date(n * 86400000).toISOString().slice(0, 10));
const diaDeHoy = (hoy) => diaDeClave(todayKey(hoy));

// ---------- La pausa ----------
// Más de 21 días de calendario entre dos días. Sin alguno de los dos no se sabe: no hay pausa.
const hayPausa = (desde, hasta) => desde !== null && hasta !== null && hasta - desde > PAUSA;
// Sólo lo que sabía (firme o practicando) se oxida.
const seOxida = (estado, desde, hasta) => (estado === 'firme' || estado === 'practicando') && hayPausa(desde, hasta);
// Un estado guardado que se conserva: sólo le puede pasar la pausa.
const conPausa = (estado, ultima, hoy) => (seOxida(estado, ultima, hoy) ? 'oxidado' : estado);
// La misma cuenta para el repaso: ¿hay pausa entre dos días 'AAAA-MM-DD'?
export const hayPausaEntre = (desde, hasta) => hayPausa(diaDeClave(desde), diaDeClave(hasta));
// ¿El repaso dio el nivel por firme y todavía no pasó una pausa desde ese día?
const confirmadoVigente = (confirmado, hoy) => confirmado !== null && !hayPausa(confirmado, hoy);
const masNuevo = (a, b) => (a === null || (b !== null && b > a) ? b : a);
const YA_PRACTICADO = ['aprendiendo', 'practicando', 'firme', 'oxidado'];

// ---------- Historia de un nivel ----------
// given '' es "no respondió" (un globo que se escapó): sólo cuenta como día de práctica.
// Primer intento es el que dice algo de lo que sabe.
export const esPrimero = (i) => (i.try ?? 1) === 1 && i.given !== '';
const esSola = (i) => i.ok === true && !(i.hints > 0);

const delRegistro = (intentos) => (intentos || []).filter((i) => i && Object.hasOwn(SKILL, i.skill));

function porNivel(intentos) {
  const grupos = new Map();
  for (const i of delRegistro(intentos)) {
    if (!grupos.has(i.skill)) grupos.set(i.skill, []);
    grupos.get(i.skill).push(i);
  }
  return grupos;
}

// Los `previos` (de antes del registro) son primeros intentos sin ayuda y sin etiquetas.
function historia(guardado, intentos) {
  const previos = (guardado?.previos || []).map((p) => (
    { ok: p.ok, ms: p.t, dia: diaDeClave(p.dia), primero: true }
  ));
  const registro = intentos.map((i) => (
    { ok: i.ok, ms: i.ms, hints: i.hints, tags: i.tags, dia: diaDeTs(i.ts), primero: esPrimero(i) }
  ));
  return previos.concat(registro);
}

const fraccion = (xs, cumple) => (xs.length ? xs.filter(cumple).length / xs.length : 0);

// `reiniciado`: ya se descartaron los intentos de antes de una pausa; no vuelve a `nuevo`.
function estadoDe(cuentan, reiniciado) {
  if (!reiniciado && cuentan.length < PARA_DECIDIR) return 'nuevo';
  const sola = fraccion(cuentan.slice(-VENTANA), esSola);
  if (sola < 0.6) return 'aprendiendo';
  return sola >= SOLA_FIRME && cuentan.length >= PARA_FIRME ? 'firme' : 'practicando';
}

// Recorre la historia en orden aplicando las reglas. `confirmado` es el día en que el
// repaso dio el nivel por firme: ahí la historia vuelve a empezar (D-24).
function recorrer(eventos, ultimaGuardada, confirmado, hoy) {
  let cuentan = [];       // primeros intentos que valen para este nivel
  let reiniciado = false;
  let oxido = null;       // { antes, nuevos } mientras está oxidado
  let estado = 'nuevo';
  let anterior = null;    // día del último intento visto
  let ultima = null;

  // Estando `oxidado`, otra pausa no reinicia nada: `seOxida` ya da falso.
  const revisarPausa = (desde, hasta) => {
    if (!seOxida(estado, desde, hasta)) return;
    oxido = { antes: estado, nuevos: [] };
    estado = 'oxidado';
  };

  // Recién confirmado vale como un `firme` sin historia, hasta que deja de ser firme.
  let tolerancia = false;
  let porConfirmar = confirmado;
  const confirmar = () => {
    cuentan = [];
    oxido = null;
    reiniciado = true;
    tolerancia = true;
    estado = 'firme';
    anterior = porConfirmar;
    porConfirmar = null;
  };

  const segunCuentan = () => {
    const normal = estadoDe(cuentan, reiniciado);
    if (!tolerancia) return normal;
    if (cuentan.length < PARA_DECIDIR) return 'firme';
    const sigue = normal === 'firme'
      || (cuentan.length < PARA_FIRME && fraccion(cuentan, esSola) >= SOLA_FIRME);
    tolerancia = sigue;
    return sigue ? 'firme' : normal;
  };

  for (const e of eventos) {
    // Cuentan los días posteriores: lo de ese día queda del lado de antes.
    if (porConfirmar !== null && e.dia !== null && e.dia > porConfirmar) confirmar();
    if (e.dia !== null) {
      revisarPausa(anterior, e.dia);
      anterior = e.dia;
      if (ultima === null || e.dia > ultima) ultima = e.dia;
    }
    if (!e.primero) continue;
    cuentan.push(e);
    if (!oxido) {
      estado = segunCuentan();
      continue;
    }
    oxido.nuevos.push(e);
    if (oxido.nuevos.length < PARA_SALIR) continue;
    if (oxido.nuevos.every(esSola)) {
      estado = oxido.antes;
    } else {
      cuentan = oxido.nuevos;
      reiniciado = true;
      tolerancia = false;
      estado = estadoDe(cuentan, reiniciado);
    }
    oxido = null;
  }

  // Un día guardado posterior al último intento es práctica de la que no se sabe nada:
  // puede abrir una pausa, pero no taparla ni cerrarla.
  if (porConfirmar !== null && (ultimaGuardada === null || porConfirmar < ultimaGuardada)) confirmar();
  if (ultimaGuardada !== null && (ultima === null || ultimaGuardada > ultima)) {
    revisarPausa(masNuevo(ultima, confirmado), ultimaGuardada);
    ultima = ultimaGuardada;
  }
  if (porConfirmar !== null) confirmar();
  const referencia = masNuevo(ultima, confirmado); // desde cuándo corre la pausa
  revisarPausa(referencia, diaDeHoy(hoy));

  return { estado, cuentan, ultima, referencia };
}

function mediana(xs) {
  if (!xs.length) return null;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// La etiqueta principal y, además, `apurada`. Las otras explican el mismo error.
function etiquetasQueCuentan(i) {
  if (i.ok === true || i.hints >= COPIADO || !i.tags?.length) return [];
  const [principal] = i.tags;
  return principal !== 'apurada' && i.tags.includes('apurada') ? [principal, 'apurada'] : [principal];
}

function contarErrores(intentos) {
  const errores = {};
  for (const i of intentos) {
    for (const t of etiquetasQueCuentan(i)) errores[t] = (errores[t] || 0) + 1;
  }
  return errores;
}

// Si el registro se lee pero le faltan intentos, la falta no baja lo ya guardado.
// `primeros` es cuántos primeros intentos hay en toda la historia. Da lo mismo aplicarlo
// sobre su propio resultado.
function segunGuardado(guardado, { calculado, primeros, sola, ultima, confirmado, hoy }) {
  if (!YA_PRACTICADO.includes(guardado)) return calculado;
  if (confirmado !== null) {
    // Manda la confirmación. Lo guardado sólo pesa si al registro le faltan intentos
    // y por eso parece haber una pausa que no hubo.
    const falta = primeros < PARA_DECIDIR && calculado === 'oxidado' && (guardado === 'firme' || guardado === 'practicando');
    return falta ? conPausa(guardado, ultima, hoy) : calculado;
  }
  if (primeros < PARA_DECIDIR) return conPausa(guardado, ultima, hoy);
  // Los 10 intentos se piden para llegar a `firme`, no para seguir siéndolo.
  const sigueFirme = guardado === 'firme' && calculado === 'practicando' && primeros < PARA_FIRME && sola >= SOLA_FIRME;
  return sigueFirme ? 'firme' : calculado;
}

function modelo(guardado, intentos, hoy) {
  const eventos = historia(guardado, intentos);
  const confirmado = diaDeClave(guardado?.confirmado);
  const guardada = diaDeClave(guardado?.ultima);
  const conConfirmado = recorrer(eventos, guardada, confirmado, hoy);
  const { estado: calculado, ultima, referencia } = conConfirmado;
  // La confirmación cambia sólo el estado: lo demás sale de la historia sin ella.
  const { cuentan } = confirmado === null ? conConfirmado : recorrer(eventos, guardada, null, hoy);
  const ventana = cuentan.slice(-VENTANA);
  const med = mediana(ventana.filter((i) => i.ok === true && Number.isFinite(i.ms)).map((i) => i.ms));
  const sola = fraccion(ventana, esSola);
  const primeros = eventos.filter((e) => e.primero).length;
  return {
    estado: segunGuardado(guardado?.estado, { calculado, primeros, sola, ultima: referencia, confirmado, hoy: diaDeHoy(hoy) }),
    sola,
    conAyuda: fraccion(ventana, (i) => i.hints > 0),
    mediana: med === null ? null : Math.round(med / 100) / 10,
    ultima: claveDeDia(ultima),
    errores: contarErrores(cuentan.slice(-VENTANA_ERRORES)),
  };
}

export function modeloDeNivel(state, skillId, intentos, hoy = new Date()) {
  return modelo(state.skills[skillId], delRegistro(intentos).filter((i) => i.skill === skillId), hoy);
}

// Guarda el estado de cada nivel que ya está en `state.skills`. No toca otra cosa.
export function actualizarModelo(state, intentos, hoy = new Date()) {
  const grupos = porNivel(intentos);
  for (const [id, st] of Object.entries(state.skills)) {
    if (st && Object.hasOwn(SKILL, id)) st.estado = modelo(st, grupos.get(id) || [], hoy).estado;
  }
}

// Para cuando el registro no se puede leer: se conserva el estado guardado y sólo se le
// aplica la pausa. No se recalcula nada más.
export function aplicarPausa(state, hoy = new Date()) {
  const fin = diaDeHoy(hoy);
  for (const st of Object.values(state.skills)) {
    if (!st) continue;
    const confirmado = diaDeClave(st.confirmado);
    st.estado = st.estado === 'oxidado' && confirmadoVigente(confirmado, fin)
      ? 'firme'
      : conPausa(st.estado, masNuevo(diaDeClave(st.ultima), confirmado), fin);
  }
}

// ---------- Dificultades activas ----------
// 3 o más de los últimos 10 primeros intentos de una familia con la misma etiqueta.
// Sólo entran intentos de ahora: los que no quedaron una pausa atrás.
// Ordenadas por cantidad y, si empatan, la del ejemplo más reciente primero.
export function dificultadesActivas(intentos, hoy = new Date()) {
  const fin = diaDeHoy(hoy);
  const familias = new Map();
  for (const i of delRegistro(intentos)) {
    const dia = diaDeTs(i.ts);
    // Errado con la respuesta a la vista: tampoco ocupa lugar en la ventana.
    if (!esPrimero(i) || (i.ok !== true && i.hints >= COPIADO) || dia === null || hayPausa(dia, fin)) continue;
    const { familia } = SKILL[i.skill];
    if (!familias.has(familia)) familias.set(familia, []);
    familias.get(familia).push(i);
  }
  const lista = [];
  for (const [familia, todos] of familias) {
    const ultimos = todos.slice(-VENTANA_DIFICULTAD);
    for (const [etiqueta, veces] of Object.entries(contarErrores(ultimos))) {
      if (veces < VECES_DIFICULTAD || NUNCA_DIFICULTAD.includes(etiqueta)) continue;
      const ejemplo = ultimos.findLast((i) => etiquetasQueCuentan(i).includes(etiqueta));
      lista.push({ familia, etiqueta, veces, ejemplo });
    }
  }
  return lista.sort((x, y) => y.veces - x.veces || (y.ejemplo.ts || 0) - (x.ejemplo.ts || 0));
}

// ---------- Perfil ----------
// "Tres cifras" existe en sumas y en restas: se nombra con su mundo.
const nombre = (s) => `${WORLDS.find((w) => w.id === s.op).short}: ${s.name}`;

const textoEjemplo = (i) => `${i.a} ${OPS[SKILL[i.skill].op].sym} ${i.b}, respondió ${String(i.given ?? '').slice(0, 8)}`;

function minutosDeLaSemana(intentos, hoy) {
  const fin = diaDeHoy(hoy);
  let ms = 0;
  for (const i of delRegistro(intentos)) {
    const dia = diaDeTs(i.ts);
    if (dia !== null && dia > fin - 7 && dia <= fin && i.ms > 0) ms += Math.min(i.ms, TOPE_MS_RESPUESTA);
  }
  return Math.round(ms / 60000);
}

// Resumen para el tutor y el panel: menos de 1.500 caracteres de JSON.
// fortalezas: niveles firmes, primero los que más hace sola, después los practicados
// hace menos y después los más avanzados. oxidados: los practicados hace menos primero;
// si no entran todos, `masOxidados` dice cuántos quedaron afuera.
export function perfil(state, intentos, hoy = new Date()) {
  const grupos = porNivel(intentos);
  const niveles = SKILLS.map((s, orden) => ({ s, orden, ...modelo(state.skills[s.id], grupos.get(s.id) || [], hoy) }));
  const recientes = (x, y) => (y.ultima || '').localeCompare(x.ultima || '');

  const resumen = {
    fortalezas: niveles.filter((n) => n.estado === 'firme')
      .sort((x, y) => y.sola - x.sola || recientes(x, y) || y.orden - x.orden)
      .slice(0, 3).map((n) => nombre(n.s)),
    dificultades: dificultadesActivas(intentos, hoy).slice(0, 3).map((d) => (
      { familia: d.familia, etiqueta: d.etiqueta, ejemplo: textoEjemplo(d.ejemplo) }
    )),
    oxidados: niveles.filter((n) => n.estado === 'oxidado').sort(recientes).map((n) => nombre(n.s)),
    minutosSemana: minutosDeLaSemana(intentos, hoy),
  };
  while (JSON.stringify(resumen).length >= TOPE_PERFIL && resumen.oxidados.length) {
    resumen.oxidados.pop();
    resumen.masOxidados = (resumen.masOxidados || 0) + 1;
  }
  return resumen;
}
