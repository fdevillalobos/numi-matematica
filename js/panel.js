// "Cómo va {nombre}", dentro de Para grandes (spec 07, G-01 y G-02). Sólo presentación:
// los datos salen de panel-datos.js y las frases de informe.js. Es para adultos.
import { datosDelPanel } from './panel-datos.js';
import { registro } from './log.js';
import {
  fortalezas, dificultades, nombreError, resumenRepaso, ESTADOS, EXPLICACIONES,
  cuantasSolas, cuantasConAyuda, DADO_POR_SABIDO, SIN_REGISTRO, SIN_REGISTRO_TARJETA,
} from './informe.js';
import { modal, esc } from './ui.js';
import { sfx } from './sound.js';

const SIN_PRESENTAR = 'todavía no se la presentamos';
const SIN_DETALLE = 'Ya lo jugó, pero no quedó el detalle de esas cuentas.';
const SIN_JUGAR = 'Todavía no lo jugó acá.';
const ORDEN = ['firme', 'practicando', 'aprendiendo', 'oxidado', 'nuevo'];


function fecha(x) {
  if (!x) return '';
  const d = typeof x === 'string' ? new Date(`${x}T12:00:00`) : new Date(x);
  const otroAnio = d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(otroAnio ? { year: 'numeric' } : {}) });
}

const lista = (items, vacio) => (items.length ? `<ul class="pn-lista">${items.map((t) => `<li>${t}</li>`).join('')}</ul>` : `<p class="pn-nada">${vacio}</p>`);

function fortalezasHtml(d, opciones) {
  if (!d.hayRegistro) return `<p class="pn-nada">${SIN_REGISTRO_TARJETA}</p>`;
  return lista(fortalezas(d.perfil, opciones).map(esc), '');
}

function dificultadesHtml(d, opciones) {
  if (!d.hayRegistro) return `<p class="pn-nada">${SIN_REGISTRO_TARJETA}</p>`;
  const filas = dificultades(d.perfil, opciones);
  // Sin dificultades hay una sola frase (no alcanza la práctica, o nada se repite).
  if (!d.perfil.dificultades.length) return `<p class="pn-nada">${esc(filas[0].completa)}</p>`;
  return lista(filas.map((x) => `${x.texto ? `<b>${esc(x.texto)}</b>` : ''}
    ${x.ejemplo ? `<span class="pn-ejemplo">${esc(x.ejemplo)}</span>` : ''}
    ${x.veces ? `<small>${esc(x.veces)}</small>` : ''}`), '');
}

function mapaHtml(d) {
  return d.mundos.map((m) => `<div class="pn-mundo">
    <h3>${m.emoji} ${esc(m.nombre)}</h3>
    ${m.niveles.map((n) => `<button class="pn-nivel" data-id="${n.id}">
      <b>${esc(n.nombre)}</b>
      ${n.sinPresentar ? `<span class="pn-sin">${SIN_PRESENTAR}</span>`
    : `<span class="pn-estado pn-${n.estado}">${esc(ESTADOS[n.estado])}</span><small>${fecha(n.ultima)}</small>`}
    </button>`).join('')}
  </div>`).join('');
}

const cuerpoDeRepaso = (r, nombre) => lista(resumenRepaso(r.repaso, { actual: r.actual, nombre }).map(esc), '');

function repasosHtml(d, nombre) {
  if (!d.repasos.length) return '<p class="pn-nada">Todavía no hubo ningún repaso.</p>';
  return d.repasos.map((r, i) => `<details class="pn-repaso" ${i === 0 ? 'open' : ''}>
    <summary><b>Repaso del ${fecha(r.inicio)}</b><span>${r.fin ? `terminado el ${fecha(r.fin)}` : r.abandonado ? 'quedó sin terminar' : `${r.medidas} de ${r.total} paradas`}</span></summary>
    ${cuerpoDeRepaso(r, nombre)}</details>`).join('');
}

// El detalle de un nivel, al tocarlo.
function verNivel(d, id) {
  const mundo = d.mundos.find((m) => m.niveles.some((n) => n.id === id));
  const n = mundo.niveles.find((x) => x.id === id);
  // Sin cuentas anotadas: o nunca lo jugó (y puede estar dado por sabido), o sí y no quedó el detalle.
  const sinDetalle = n.jugado ? SIN_DETALLE : n.estado === 'firme' ? DADO_POR_SABIDO : SIN_JUGAR;
  let cuerpo;
  if (n.sinPresentar) cuerpo = `<p>Esta ${SIN_PRESENTAR}.</p>`;
  else if (!d.hayRegistro) cuerpo = `<p>${SIN_REGISTRO_TARJETA}</p>`;
  else if (!n.detalle) cuerpo = `<p>${sinDetalle}</p>`;
  else {
    const t = n.detalle;
    const errores = `<h3>Errores más frecuentes</h3>${lista(t.errores.map(([e, veces]) => `${esc(nombreError(e, n.id))} <small>${veces} ${veces === 1 ? 'vez' : 'veces'}</small>`), 'Ninguno en las últimas cuentas.')}`;
    const cifra = (frase) => frase.split(' · ').map((x, i) => (i ? `<span>${x}</span>` : `<b>${x}</b>`)).join('');
    cuerpo = `<div class="pn-cifras">
      <div>${cifra(cuantasSolas(t.sola, t.de))}</div>
      <div>${cifra(cuantasConAyuda(t.conAyuda, t.de))}</div>
      ${n.tipo === 'hecho' ? `<div><b>${t.mediana === null ? '—' : `${t.mediana.toLocaleString('es-AR')} s`}</b><span>tiempo mediano</span></div>` : ''}
    </div>${errores}`;
  }
  modal(`<div class="pn-detalle"><h2>${esc(n.nombre)}</h2>
    <p class="small">${mundo.emoji} ${esc(mundo.nombre)}${n.sinPresentar ? '' : ` · ${esc(ESTADOS[n.estado])}${n.ultima ? ` · última práctica: ${fecha(n.ultima)}` : ''}`}</p>
    ${n.sinPresentar || (d.hayRegistro && !n.detalle && !n.jugado && n.estado !== 'nuevo') ? '' // "casi siempre le sale" no va si acá no jugó
    : `<p>${esc(EXPLICACIONES[n.estado])}</p>`}
    ${cuerpo}</div>`);
}

export function pantallaPanel(app) {
  const { state, root } = app;
  const titulo = `Cómo va ${esc(state.profile?.name || '')}`;
  root.innerHTML = `<div class="screen panel-grandes">
    <header class="topbar"><button class="btn-round js-back" aria-label="Volver">←</button><h1 class="top-title">${titulo}</h1><span class="pn-hueco"></span></header>
    <div class="js-cuerpo"></div></div>`;
  root.querySelector('.js-back').addEventListener('click', () => { sfx('tap'); app.back(); });
  let viva = true;
  app.onLeave(() => { viva = false; });

  registro.leer().catch(() => null).then((intentos) => {
    if (!viva) return;
    const d = datosDelPanel(state, intentos);
    const cuerpo = root.querySelector('.js-cuerpo');
    const nombre = state.profile?.name;
    const opciones = { state, intentos, nombre };
    cuerpo.innerHTML = `
      ${d.hayRegistro ? '' : `<p class="panel pn-aviso">${SIN_REGISTRO}</p>`}
      <div class="pn-dos">
        <section class="panel"><h2>Lo que le sale muy bien</h2>${fortalezasHtml(d, opciones)}</section>
        <section class="panel"><h2>Donde le cuesta</h2>${dificultadesHtml(d, opciones)}</section>
      </div>
      <section class="panel"><h2>Mapa de temas</h2>
        <p class="pn-leyenda">${ORDEN.map((e) => `<span class="pn-estado pn-${e}">${esc(ESTADOS[e])}: ${d.mundos.flatMap((m) => m.niveles).filter((n) => !n.sinPresentar && n.estado === e).length}</span>`).join('')}
          <small>Tocá un tema para ver el detalle.</small></p>
        <details class="pn-que"><summary>Qué quiere decir cada estado</summary>
          <dl class="pn-dl">${ORDEN.map((e) => `<dt>${esc(ESTADOS[e])}</dt><dd>${esc(EXPLICACIONES[e])}</dd>`).join('')}</dl></details>
        <div class="pn-mapa">${mapaHtml(d)}</div></section>
      <section class="panel"><h2>Repasos</h2>${repasosHtml(d, nombre)}</section>`;
    cuerpo.querySelector('.pn-mapa').addEventListener('click', (e) => {
      const b = e.target.closest('.pn-nivel');
      if (b) { sfx('tap'); verNivel(d, b.dataset.id); }
    });
  });
}
