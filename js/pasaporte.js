// El pasaporte de segundo grado (spec 02): la invitación al volver, el pasaporte con sus
// sellos, la fiesta final y el botón de Para grandes. Sólo presentación: las reglas están
// en repaso.js y premio.js.
import { pasaporte, crearRepaso, situacionRepaso } from './repaso.js';
import { premiarViaje, STICKER_VIAJE, MEDALLA_VIAJE, faltaFiesta, viajeHecho } from './premio.js';
import { WORLDS } from './engine.js';
import { STICKERS, BADGES } from './data.js';
import { mascot, bubble, modal, esc } from './ui.js';
import { sfx, say, unlock as unlockAudio } from './sound.js';
import { confetti, bigCelebration } from './fx.js';

const SIGNO = { add: '+', sub: '−', mul: '×' };
const GRUPO = { add: 'Sumas', sub: 'Restas', mul: 'Multiplicar' };
const color = (op) => WORLDS.find((w) => w.id === op);
const quieta = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- dibujos ----------
// El paisaje de cada parada: lo que se ve en su sello.
const PAISAJE = {
  'suma-chica': '<path d="M50 92V52" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><path d="M50 62C22 66 12 46 14 30c22-2 38 10 36 32zM50 52C48 28 64 12 88 14c2 22-12 40-38 38z"/>',
  'suma-dos-cifras': '<path d="M46 8v58H12zM56 22l30 44H56z"/><path d="M6 72h88L76 92H24z"/>',
  'suma-llevando': '<path d="M50 4c24 0 40 17 40 37 0 17-18 30-30 39H40C28 71 10 58 10 41 10 21 26 4 50 4z"/><rect x="38" y="84" width="24" height="14" rx="4"/>',
  'suma-tres-cifras': '<path d="M4 92l34-56 14 22 12-18 32 52z"/><path d="M36 36V4l26 9-20 10v13z"/>',
  'resta-chica': '<circle cx="50" cy="34" r="30"/><circle cx="28" cy="50" r="20"/><circle cx="72" cy="50" r="20"/><rect x="43" y="56" width="14" height="40" rx="5"/>',
  'resta-dos-cifras': '<path d="M50 8L96 90H64L50 62 36 90H4z"/><rect x="2" y="90" width="96" height="7" rx="3"/>',
  'resta-prestando': '<path d="M36 34h28l9 62H27z"/><rect x="34" y="16" width="32" height="16" rx="3"/><path d="M30 17L50 2l20 15zM28 24L2 14v22zM72 24l26-10v22z"/>',
  'tablas-faciles': '<path d="M50 2c18 14 22 36 18 62H32C28 38 32 16 50 2zM32 44L14 68v14l18-10zM68 44l18 24v14L68 72zM40 70h20l-10 28z"/>',
  'tablas-3-9': '<circle cx="50" cy="50" r="28"/><ellipse cx="50" cy="52" rx="47" ry="14" fill="none" stroke="currentColor" stroke-width="7" transform="rotate(-18 50 52)"/>',
  'mult-una-cifra': '<path d="M10 94V30h14v12h10V30h10v20h12V30h10v12h10V30h14v64H60V74c0-14-20-14-20 0v20z"/><path d="M48 28V2l22 8-18 8v10z"/>',
};

const ESTRELLA = 'M0-12L3.5-3.700 12-3.700 5.2 2.2 7.4 11 0 6 -7.4 11 -5.2 2.2 -12-3.700 -3.500-3.700z';

// Borde ondulado, como el de un sello de correo.
const festoneado = (fill) => `<g fill="${fill}"><circle cx="60" cy="60" r="51"/>${Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2;
  return `<circle cx="${(60 + 51 * Math.cos(a)).toFixed(1)}" cy="${(60 + 51 * Math.sin(a)).toFixed(1)}" r="7"/>`;
}).join('')}</g>`;

const paisaje = (id, x, y, lado, tinta) => `<svg x="${x}" y="${y}" width="${lado}" height="${lado}" viewBox="0 0 100 100" fill="currentColor" style="color:${tinta}">${PAISAJE[id]}</svg>`;

const DIBUJO = {
  sello: ({ id, op }) => `${festoneado(color(op).color)}
    <circle cx="60" cy="60" r="44" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="7 6"/>
    ${paisaje(id, 33, 24, 54, '#fff')}
    <text x="60" y="100" text-anchor="middle" font-size="26" font-weight="900" fill="#fff">${SIGNO[op]}</text>
    <path d="${ESTRELLA}" transform="translate(99 20) scale(1.45)" fill="#FFC93C" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`,
  // Numi anota en su cuaderno: se está aprendiendo, y es un premio tanto como el sello.
  practicando: () => `${festoneado('#FFC93C')}
    <circle cx="60" cy="60" r="46" fill="#FFF6DC"/>
    ${mascot('happy', 80).replace('<svg ', '<svg x="20" y="8" ')}
    <g transform="rotate(-5 60 90)"><rect x="34" y="74" width="50" height="34" rx="5" fill="#fff" stroke="#FF5D8F" stroke-width="4"/>
      <path d="M46 84h30M46 92h30M46 100h20" stroke="#B9AEDD" stroke-width="3" stroke-linecap="round"/>
      <path d="M40 80v22" stroke="#FF5D8F" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"/></g>
    <g transform="rotate(38 92 86)"><rect x="87" y="66" width="11" height="34" rx="2" fill="#3B9EFF"/><path d="M87 100h11l-5.5 12z" fill="#FFE3CC"/><path d="M90 106l2.5 6 2.5-6z" fill="#2B2150"/></g>`,
  // Un avioncito de papel que sale de viaje.
  proxima: () => `<circle cx="60" cy="60" r="55" fill="#E4F3FF"/>
    <circle cx="60" cy="60" r="55" fill="none" stroke="#8CC8FF" stroke-width="4" stroke-dasharray="2 10" stroke-linecap="round"/>
    <path d="M20 92q22 8 30-8t-6-20q-8 4 2 12" fill="none" stroke="#6FB4F5" stroke-width="3.5" stroke-dasharray="3 7" stroke-linecap="round"/>
    <path d="M50 54l52-28-18 54-12-18z" fill="#fff" stroke="#3B9EFF" stroke-width="4" stroke-linejoin="round"/>
    <path d="M72 62l30-36" stroke="#3B9EFF" stroke-width="4" stroke-linecap="round"/>
    <path d="${ESTRELLA}" transform="translate(30 36) scale(.9)" fill="#FFC93C"/>
    <path d="${ESTRELLA}" transform="translate(88 96) scale(.6)" fill="#FFC93C"/>`,
  // El lugar del sello, con su paisaje en color suave: lo que todavía hay para visitar.
  pendiente: ({ id, op }) => `<circle cx="60" cy="60" r="53" fill="#fff" stroke="${color(op).color}" stroke-opacity=".55" stroke-width="4" stroke-dasharray="10 9" stroke-linecap="round"/>
    <g opacity=".5">${paisaje(id, 29, 29, 62, color(op).color)}</g>`,
  'en-curso': ({ id, op }) => `<circle cx="60" cy="60" r="53" fill="${color(op).soft}" stroke="${color(op).color}" stroke-width="6" stroke-dasharray="12 9" stroke-linecap="round"/>
    ${paisaje(id, 31, 31, 58, color(op).dark)}`,
};

const ROTULO = {
  sello: '¡Sello!',
  practicando: 'La estamos practicando',
  proxima: 'Próxima aventura',
  'en-curso': 'Vamos acá',
  pendiente: '',
};

const dibujo = (p) => `<svg class="pp-dibujo" viewBox="-4 -4 128 128" aria-hidden="true">${DIBUJO[p.aspecto](p)}</svg>`;

// ---------- el pasaporte ----------
// nuevas: ids de las paradas cuyo resultado se acaba de conseguir (entran con animación).
export function pasaporteHtml(paradas, { nuevas = [] } = {}) {
  return `<section class="pasaporte">
    <h2 class="pp-titulo">El pasaporte de segundo grado</h2>
    ${Object.entries(GRUPO).map(([op, nombre]) => `<div class="pp-grupo" style="--c:${color(op).color};--cd:${color(op).dark};--cs:${color(op).soft}">
      <h3>${nombre}</h3>
      <ul>${paradas.filter((p) => p.op === op).map((p) => {
        const orden = nuevas.indexOf(p.id);
        return `<li data-parada="${p.id}" class="pp-parada pp-${p.aspecto} ${orden >= 0 ? 'pp-nueva' : ''}" style="--espera:${0.5 + orden * 0.6}s">
          ${dibujo(p)}<b>${esc(p.nombre)}</b><small>${ROTULO[p.aspecto]}</small></li>`;
      }).join('')}</ul></div>`).join('')}
  </section>`;
}

// Marca "vamos acá" en la que sigue, cuando el viaje ya empezó.
function conSiguiente(state) {
  const empezado = state.repaso.actual.sesiones.length > 0;
  const sigue = empezado ? pasaporte(state).paradas.find((p) => p.aspecto === 'pendiente')?.id : null;
  return pasaporte(state, sigue).paradas;
}

// Numi con su globo; tocándola vuelve a decirlo.
const numiDice = (texto, mood = 'happy') => `<div class="pp-numi">
  <button class="pp-repetir js-repetir" aria-label="Escuchar otra vez">${mascot(mood, 150, 'bob')}<span>🔊</span></button>
  ${bubble(texto, 'bubble-left big')}</div>`;

function hablar(root, frase) {
  root.querySelector('.js-repetir').addEventListener('click', () => { unlockAudio(); say(frase); });
  say(frase);
}

// ---------- la invitación (R-01) ----------
export function pantallaInvitacion(app) {
  const { state, root } = app;
  // Completó un viaje y no llegó a ver la fiesta: primero la fiesta.
  if (faltaFiesta(state)) return app.go('fiestaResult', {}, { push: false });
  if (situacionRepaso(state) !== 'sin-terminar') return app.go('home', {}, { push: false });
  const nombre = state.profile.name;
  const empezado = state.repaso.actual.sesiones.length > 0;
  const [linea1, linea2] = empezado
    ? [`¡Hola, ${nombre}!`, '¿Seguimos el viaje? Te esperan más paradas.']
    : [`¡Hola, ${nombre}! ¡Qué lindo verte!`, '¿Hacemos un viaje con números y juntamos sellos?'];
  root.innerHTML = `<div class="screen repaso">
    ${numiDice(`${esc(linea1)}<br>${linea2}`)}
    ${pasaporteHtml(conSiguiente(state))}
    <div class="pp-botones">
      <button class="btn btn-soft js-despues">Después</button>
      <button class="btn btn-big btn-go js-empezar">${empezado ? '¡Seguir el viaje!' : '¡Empezar el viaje!'} ✈️</button>
    </div></div>`;
  hablar(root, `${linea1} ${linea2}`);
  root.querySelector('.js-empezar').addEventListener('click', () => { unlockAudio(); sfx('whoosh'); app.go('play', { kind: 'repaso' }); });
  root.querySelector('.js-despues').addEventListener('click', () => { sfx('tap'); app.go('home', {}, { push: false }); });
}

// La tarjeta destacada del inicio, mientras el viaje no esté completo.
export function tarjetaRepaso(state) {
  return `<section class="pp-tarjeta">
    <div class="pp-mini">${conSiguiente(state).map((p) => `<span class="pp-${p.aspecto}">${dibujo(p)}</span>`).join('')}</div>
    <div class="pp-tarjeta-pie"><h2>El pasaporte de segundo grado</h2>
      <button class="btn btn-big btn-go js-repaso">${state.repaso.actual.sesiones.length ? '¡Seguir!' : '¡Viajar!'} ✈️</button></div>
  </section>`;
}

// ---------- al terminar una parada o una sesión ----------
// Lo que dice Numi. `hechas` son las paradas que acaban de cerrarse: [{ parada, resultado }].
function mensaje({ hechas, motivo, completo, nombre }) {
  if (completo) return ['¡Pasaporte completo!', `¡Ya sabemos por dónde seguir, ${nombre}!`];
  if (motivo) return [`¡Qué lindo viaje, ${nombre}!`, 'La próxima seguimos.'];
  if (hechas.at(-1)?.resultado === 'sello') return ['¡Sello nuevo!', '¡Va para tu pasaporte!'];
  return ['¡Otra parada recorrida!', 'Esta la vamos a practicar más estos días.'];
}

/**
 * Se llega con app.go('pasaporteResult', datos):
 *   al terminar una parada   { parada, resultado, proximas, completo, ultima, seguir }
 *   al terminar la sesión    { motivo, paradas: [{ parada, resultado }], completo }
 * `seguir` es lo que hace el botón para volver a la sesión (sin él, va al inicio).
 */
export function pantallaPasaporte(app, { parada, resultado, paradas, proximas = [], motivo, completo, ultima, seguir } = {}) {
  const { state, root } = app;
  if (!state.repaso?.actual) return app.go('home', {}, { push: false });
  const hechas = paradas || (parada ? [{ parada, resultado }] : []);
  const todas = pasaporte(state).paradas;
  const [titulo, texto] = mensaje({ hechas, motivo, completo, nombre: state.profile.name });
  const sellos = hechas.filter((h) => h.resultado === 'sello').length;
  root.innerHTML = `<div class="screen repaso">
    ${numiDice(`<b>${esc(titulo)}</b><br>${esc(texto)}`, sellos || completo || motivo ? 'party' : 'happy')}
    ${pasaporteHtml(todas, { nuevas: [...hechas.map((h) => h.parada), ...proximas] })}
    <div class="pp-botones">
      <button class="btn btn-big btn-go js-seguir">${completo ? '¡A la fiesta! 🎉' : motivo || ultima || !seguir ? '¡Listo!' : 'Seguir el viaje ✈️'}</button>
    </div></div>`;
  hablar(root, `${titulo.replace(/[¡!]/g, '')}. ${texto}`);
  // El golpe de cada sello, cuando cae.
  hechas.forEach((h, i) => {
    const t = setTimeout(() => {
      sfx(h.resultado === 'sello' ? 'fanfare' : 'star');
      const r = root.querySelector(`[data-parada="${h.parada}"] .pp-dibujo`)?.getBoundingClientRect();
      if (r && !quieta()) confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 40, spread: 0.7 });
    }, 900 + i * 600);
    app.onLeave(() => clearTimeout(t));
  });
  root.querySelector('.js-seguir').addEventListener('click', () => {
    sfx('tap');
    if (completo) app.go('fiestaResult', {}, { push: false });
    else if (seguir && !motivo) seguir();
    else app.go('home', {}, { push: false });
  });
}

// ---------- la fiesta (R-04) ----------
export function pantallaFiesta(app) {
  const { state, root } = app;
  const viaje = viajeHecho(state);
  if (!viaje) return app.go('home', {}, { push: false });
  premiarViaje(state);
  app.save();
  const sticker = STICKERS.find((s) => s.id === STICKER_VIAJE);
  const medalla = BADGES.find((b) => b.id === MEDALLA_VIAJE);
  const nombre = state.profile.name;
  const frase = `¡Llegaste, ${nombre}! ¡Completaste todo el viaje!`;
  root.innerHTML = `<div class="screen repaso fiesta">
    ${numiDice(`<b>${esc(`¡Llegaste, ${nombre}!`)}</b><br>¡Completaste todo el viaje!`, 'party')}
    <div class="pp-premios">
      <div class="pp-premio pp-premio-sticker"><span>${sticker.emoji}</span><b>${esc(sticker.name)}</b><small>Sticker especial</small></div>
      <div class="pp-premio pp-premio-medalla"><span>${medalla.emoji}</span><b>${esc(medalla.name)}</b><small>Medalla</small></div>
    </div>
    ${pasaporteHtml(pasaporte({ repaso: { actual: viaje } }).paradas)}
    <div class="pp-botones"><button class="btn btn-big btn-go js-listo">¡Yupi! 🎉</button></div>
  </div>`;
  hablar(root, frase);
  const t = setTimeout(() => { sfx('fanfare'); if (!quieta()) bigCelebration(); }, 400);
  app.onLeave(() => clearTimeout(t));
  // Si volvió de otra pausa hay un viaje nuevo: la invitación, y sin viaje, el inicio.
  root.querySelector('.js-listo').addEventListener('click', () => { sfx('tap'); app.go('repaso', {}, { push: false }); });
}

// ---------- Para grandes (R-07) ----------
export function pedirRepaso(app) {
  const empezar = () => {
    crearRepaso(app.state, 'pedido');
    app.save();
    app.go('repaso');
  };
  sfx('tap');
  if (situacionRepaso(app.state) !== 'sin-terminar') return empezar();
  const m = modal(`<div class="center"><h2>Hay un repaso sin terminar</h2>
    <p>Si empezás uno nuevo, el pasaporte arranca en blanco. El anterior queda guardado. No se pierden estrellas ni stickers.</p>
    <div class="row"><button class="btn btn-go" data-close>Seguir con ese</button><button class="btn btn-soft js-nuevo">Empezar uno nuevo</button></div></div>`);
  m.el.querySelector('.js-nuevo').addEventListener('click', () => { m.close(); empezar(); });
}
