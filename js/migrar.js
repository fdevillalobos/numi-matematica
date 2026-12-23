// Migraciones del estado guardado. Módulo puro: recibe un estado y devuelve otro.

import { actualizarModelo } from './model.js';

export const VERSION_ESTADO = 2;

// Último día con problemas resueltos ('YYYY-MM-DD') o null.
// app.track crea días con problems: 0 (p. ej. si sólo jugó a los globos): no cuentan.
function ultimaActividad(daily) {
  const dias = Object.keys(daily || {}).filter((d) => daily[d]?.problems > 0).sort();
  return dias.length ? dias[dias.length - 1] : null;
}

// v2: cada nivel suma `previos` ([{ ok, t, dia }]), `ultima` y `estado` para el
// modelo de la alumna, y el estado suma `ideas` (lecciones de idea completadas) y `repaso`.
function v1aV2(estado, hoy) {
  const ultima = ultimaActividad(estado.daily);
  for (const st of Object.values(estado.skills || {})) {
    if (!st) continue;
    const dia = st.attempts > 0 ? ultima : null;
    // Con su día: cuando vuelva a jugar, `ultima` pasa a hoy y si no se perdería la pausa.
    st.previos = (st.recent || []).map((r) => ({ ...r, dia }));
    st.ultima = dia;
    st.estado = 'nuevo';
  }
  // Se calcula ya, con los previos: si el registro nunca se puede leer, este es el que queda.
  actualizarModelo({ skills: estado.skills || {} }, [], hoy);
  estado.ideas = {};
  estado.repaso = { actual: null, historial: [] };
  estado.version = 2;
  return estado;
}

// PASOS[n] lleva un estado de la versión n a la n + 1.
const PASOS = { 1: v1aV2 };

// Devuelve el estado en la versión actual sin tocar el que recibe.
// Sin `version` se trata como v1. Uno más nuevo que la app vuelve igual.
export function migrar(estado, hoy = new Date()) {
  let e = structuredClone(estado);
  for (let v = e.version ?? 1; v < VERSION_ESTADO; v++) e = PASOS[v](e, hoy);
  return e;
}
