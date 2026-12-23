import { initSkills, normalizeUnlocks } from './engine.js';
import { migrar, VERSION_ESTADO } from './migrar.js';
import { podar } from './log.js';

const KEY = 'numi-math-v1';
const KEY_COPIA = 'numi-math-v1-backup'; // el texto v1 tal cual, antes de migrar
const KEY_ROTO = 'numi-math-roto'; // un guardado que no se pudo leer, para recuperarlo

export function defaultState() {
  const s = {
    version: VERSION_ESTADO,
    profile: null, // { name, avatar }
    settings: { sound: true, voice: true, voiceURI: '', dailyGoal: 20, unlockAll: false, pencil: true, inkEngine: 'apple' },
    stars: 0,
    xp: 0,
    skills: {},
    facts: {},
    daily: {},
    streak: { current: 0, best: 0, lastDay: null },
    badges: {},
    stickers: {},
    records: {},
    totals: { problems: 0, correct: 0, lessons: 0, perfect: 0, bestCombo: 0, packs: 0 },
    placementDone: false,
    ink: [],
    inkLog: [], // muestras de letra etiquetadas, para mejorar el reconocedor
    owned: {},
    outfit: {},
    lastChest: null,
    bosses: {},
    repaso: { actual: null, historial: [] }, // spec 02
    ideas: {}, // lecciones de idea completadas: { 'id-del-guion': 'AAAA-MM-DD' }
    createdAt: Date.now(),
  };
  initSkills(s);
  return s;
}

function merge(base, saved) {
  for (const k of Object.keys(saved)) {
    if (saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k]) && base[k] && typeof base[k] === 'object') {
      base[k] = merge(base[k], saved[k]);
    } else {
      base[k] = saved[k];
    }
  }
  return base;
}

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// De un guardado ya parseado al estado que usa la app.
function preparar(guardado) {
  const s = merge(defaultState(), migrar(guardado));
  if (s.profile?.name === 'Isabela') s.profile.name = 'Isabella';
  normalizeUnlocks(s);
  return s;
}

// Copia de seguridad antes de migrar. No se pisa, y si no entra se sigue igual.
function copiarV1(texto) {
  try {
    if (localStorage.getItem(KEY_COPIA) === null) localStorage.setItem(KEY_COPIA, texto);
  } catch (e) {
    console.warn('No se pudo hacer la copia del progreso anterior', e);
  }
}

// Aparta un guardado ilegible para que el próximo save() no lo pise.
function apartarRoto(texto) {
  let clave = KEY_ROTO;
  try {
    // No perder uno anterior distinto (roto, roto-2, roto-3…) ni repetir el mismo.
    for (let n = 2, previo; (previo = localStorage.getItem(clave)) !== null; n++) {
      if (previo === texto) return;
      clave = `${KEY_ROTO}-${n}`;
    }
    localStorage.setItem(clave, texto);
  } catch (e) {
    // Sin lugar para dos copias: se muda el texto en vez de duplicarlo.
    try {
      localStorage.removeItem(KEY);
      localStorage.setItem(clave, texto);
    } catch (e2) {
      try { localStorage.setItem(KEY, texto); } catch (e3) { /* nada */ }
      console.warn('No se pudo apartar el progreso ilegible', e2);
    }
  }
}

export function load() {
  let texto = null;
  try {
    texto = localStorage.getItem(KEY);
    if (texto) {
      const guardado = JSON.parse(texto);
      if (!esObjeto(guardado)) throw new Error('El guardado no es un estado');
      if ((guardado.version ?? 1) < VERSION_ESTADO) copiarV1(texto);
      return preparar(guardado);
    }
  } catch (e) {
    console.warn('No se pudo leer el progreso', e);
    if (texto) apartarRoto(texto);
  }
  return defaultState();
}

const sinEspacio = (e) => e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e?.code === 22;

// Si no hay lugar, el progreso nuevo vale más que la copia de seguridad.
function escribir(texto) {
  try {
    localStorage.setItem(KEY, texto);
  } catch (e) {
    const copia = sinEspacio(e) ? localStorage.getItem(KEY_COPIA) : null;
    if (copia === null) throw e;
    localStorage.removeItem(KEY_COPIA);
    try {
      localStorage.setItem(KEY, texto);
    } catch (e2) {
      localStorage.setItem(KEY_COPIA, copia); // no alcanzó igual: la copia vuelve
      throw e2;
    }
  }
}

export function save(state) {
  try {
    const { _lastPair, ...rest } = state;
    escribir(JSON.stringify(rest));
  } catch (e) {
    console.warn('No se pudo guardar el progreso', e);
  }
}

export function reset() {
  try { localStorage.removeItem(KEY); } catch (e) { /* nada */ }
  return defaultState();
}

// La copia de Para grandes: el progreso y, al lado, el registro de intentos.
// Sin sangría: con 10.000 intentos el archivo crece mucho.
export function exportJson(state, intentos) {
  const { _lastPair, intentos: _, ...progreso } = state;
  return JSON.stringify(intentos ? { ...progreso, intentos: podar(intentos) } : progreso);
}

// Tira si el archivo no es un progreso de Numi (p. ej. las muestras de letra),
// para no reemplazar lo que hay por un estado en blanco.
// El registro viaja aparte: nunca entra al estado (ni a localStorage).
export function leerCopia(text) {
  const guardado = JSON.parse(text);
  if (!esObjeto(guardado) || !esObjeto(guardado.skills)) throw new Error('No es un progreso de Numi');
  const { intentos, ...progreso } = guardado;
  return {
    state: preparar(progreso),
    intentos: Array.isArray(intentos) ? intentos.filter((i) => esObjeto(i) && Number.isFinite(i.ts)) : [],
  };
}

export const importJson = (text) => leerCopia(text).state;
