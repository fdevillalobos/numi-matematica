// El premio de completar el pasaporte (spec 02, R-04): un sticker especial y una medalla,
// una sola vez. Módulo puro: sin DOM.
import { viajeCompleto } from './repaso.js';

export const STICKER_VIAJE = 's_pasaporte';
export const MEDALLA_VIAJE = 'lista2';

// El viaje completo que se festeja: el de ahora o, si ya lo reemplazó otro antes de que
// viera la fiesta, el último completo del historial.
export const viajeHecho = (state) =>
  [...(state.repaso?.historial || []), state.repaso?.actual].findLast(viajeCompleto) || null;

// Entrega lo que todavía no tenga y dice qué es nuevo. Sin el viaje completo no da nada.
export function premiarViaje(state, ahora = Date.now()) {
  if (!viajeHecho(state)) return { sticker: false, medalla: false };
  const nuevo = { sticker: !state.stickers[STICKER_VIAJE], medalla: !state.badges[MEDALLA_VIAJE] };
  if (nuevo.sticker) state.stickers[STICKER_VIAJE] = 1;
  if (nuevo.medalla) state.badges[MEDALLA_VIAJE] = ahora;
  return nuevo;
}

// La app se cerró entre la última parada y la fiesta: hay que hacerla todavía.
export const faltaFiesta = (state) => Boolean(viajeHecho(state)) && !state.stickers[STICKER_VIAJE];
