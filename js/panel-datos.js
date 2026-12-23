// Los datos de "Cómo va {nombre}" (spec 07, G-01 y G-02). Módulo puro: sin DOM.
// Sólo ordena lo que ya saben el modelo de la alumna y el repaso; las frases van aparte.
import { SKILL, SKILLS, WORLDS, OPS, skillsOf, ideaPendiente } from './engine.js';
import { modeloDeNivel, perfil, dificultadesActivas, esPrimero } from './model.js';
import { PARADAS } from './repaso.js';

// "5 de 9 · le salieron sola": cuántas de las últimas cuentas, las que cuentan para el
// nivel (primer intento). Doce, como la ventana del modelo (model.js).
const ULTIMAS = 12;
function cuentasDe(previos, primeros) {
  const ultimas = [...previos, ...primeros].slice(-ULTIMAS);
  return {
    de: ultimas.length,
    sola: ultimas.filter((i) => i.ok === true && !(i.hints > 0)).length,
    conAyuda: ultimas.filter((i) => i.hints > 0).length,
  };
}

// Un nivel del mapa. `intentos` null: el registro no se pudo leer y queda lo guardado.
function datosDeNivel(state, s, intentos, hoy) {
  const guardado = state.skills[s.id];
  const base = {
    id: s.id, nombre: s.name, tipo: s.tipo, sinPresentar: ideaPendiente(state, s.id),
    estado: guardado?.estado || 'nuevo', ultima: guardado?.ultima || null, detalle: null,
    jugado: guardado?.attempts > 0, // aunque de esas cuentas no quede detalle
  };
  if (!intentos) return base;
  const m = modeloDeNivel(state, s.id, intentos, hoy);
  // Sin ningún primer intento no hay proporciones que mostrar: no es un 0 %.
  const cuentas = cuentasDe(guardado?.previos || [], intentos.filter((i) => i.skill === s.id && esPrimero(i)));
  return {
    ...base,
    estado: m.estado,
    ultima: m.ultima,
    detalle: cuentas.de === 0 ? null : {
      ...cuentas,
      mediana: s.tipo === 'hecho' ? m.mediana : null, // en los procedimientos el tiempo no dice nada
      errores: Object.entries(m.errores).sort((a, b) => b[1] - a[1]).slice(0, 3),
    },
  };
}

const ejemplo = (i) => ({ a: i.a, b: i.b, signo: OPS[SKILL[i.skill].op].sym, respondio: String(i.given).slice(0, 8), ts: i.ts });

// Los repasos con alguna parada hecha, del más nuevo al más viejo, con los niveles
// juntados por cómo quedaron. `abandonado`: ya lo reemplazó otro y no se terminó.
function datosDeRepasos(state) {
  const { actual, historial = [] } = state.repaso || {};
  const hechas = (r) => Object.values(r.paradas).filter((p) => p?.resultado).length;
  return [...historial, ...(actual ? [actual] : [])].reverse().filter((r) => hechas(r) > 0).map((r) => {
    const niveles = { firme: [], oxidado: [], aprender: [] };
    for (const p of PARADAS) {
      for (const [id, resultado] of Object.entries(r.paradas[p.id]?.niveles || {})) niveles[resultado]?.push(id);
    }
    return {
      repaso: r,
      inicio: r.inicio,
      fin: r.fin,
      actual: r === actual,
      abandonado: !r.fin && r !== actual,
      medidas: hechas(r),
      total: PARADAS.length,
      niveles,
      proximas: PARADAS.filter((p) => r.paradas[p.id]?.resultado === 'proxima').map((p) => p.nombre),
    };
  });
}

export function datosDelPanel(state, intentos, hoy = new Date()) {
  const lista = intentos?.filter((i) => Object.hasOwn(SKILL, i.skill)) ?? null;
  return {
    hayRegistro: Boolean(lista),
    perfil: lista ? perfil(state, lista, hoy) : null,
    dificultades: lista ? dificultadesActivas(lista, hoy).slice(0, 3).map((d) => ({
      familia: d.familia, etiqueta: d.etiqueta, veces: d.veces, ejemplo: ejemplo(d.ejemplo),
    })) : [],
    mundos: WORLDS.map((w) => ({
      id: w.id, nombre: w.short, emoji: w.emoji, niveles: skillsOf(w.id).map((s) => datosDeNivel(state, s, lista, hoy)),
    })),
    repasos: datosDeRepasos(state),
    total: SKILLS.length,
  };
}
