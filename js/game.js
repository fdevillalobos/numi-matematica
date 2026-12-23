// Pantalla de juego: lecciones, práctica mágica, tablas, carrera, desafío inicial, prueba
// de salto y repaso de vuelta.
import {
  SKILL, SKILLS, OPS, WORLDS, buildLesson, buildSmart, generate, makeProblem, pickFormat, recordAnswer,
  finishLesson, Placement, speedSkill, skillState, shuffle, skillsOf, sumarAlDia,
} from './engine.js';
import { explain, dibujoAyuda, speakProblem } from './visuals.js';
import { pista, ejemploParecido, presentarGemelo, festejoGemelo, elogio, alSeguir, REPASITO, SALIR_DEL_REPASO } from './pistas.js';
import {
  tieneAyuda, subirAyuda, nivelTrasElError, etiquetaDe, responder, msParaOfrecer, correspondeOfrecer,
  preguntarLectura, guardarPrimeraLetra, crearGemelo, marcaDe, encolarRevancha, NIVEL_MAXIMO,
} from './camino.js';
import { enColumna } from './cuentas.js';
import { Sesion, PARADAS } from './repaso.js';
import { sfx, say } from './sound.js';
import { confetti, flyStar } from './fx.js';
import { mascot, modal, esc, retenerAvisos, soltarAvisos } from './ui.js';
import { OOPS } from './data.js';
import { anotar, nuevaSesion } from './log.js';
import { inkPad, segmentTo, setPersonalTemplates, logSample, compact, notesLayer } from './ink.js';

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const SPEED_SECONDS = 60;
const BOSS_HP = 10;
// Lo que dice Numi al abrir el repasito; el resto de REPASITO.explicacion sólo se lee.
export const REPASITO_AL_ABRIR = `${REPASITO.titulo} ${REPASITO.explicacion.split('. ')[0]}.`;
const PAUSA_REPASITO = 1000;
// Un doble toque en ✓ no puede contestar "¿Es lo que escribiste?": ese rato no se escucha.
const TOQUE_DOBLE = 600;
export const BOSSES = { add: ['🦀', 'Cangrejo Sumador'], sub: ['🦉', 'Búho Restón'], mul: ['👾', 'Marciano Multiplicón'], div: ['🐉', 'Dragón Divisor'] };

function skillForTable(n) {
  return SKILLS.find((s) => s.tables && s.tables.length <= 3 && s.tables.includes(n))?.id || 'mul9';
}

// El pasaporte entre una parada y otra, y al terminar la sesión (spec 02). La sesión es
// siempre la misma: "Seguir el viaje" la retoma donde estaba.
function alPasaporte(app, sesion, vista) {
  if (vista.fase === 'fin-sesion') {
    const { motivo, paradas, completo } = vista;
    app.go('pasaporteResult', { motivo, paradas, completo });
    return;
  }
  const { parada, resultado, proximas, completo, ultima } = vista;
  app.go('pasaporteResult', {
    parada, resultado, proximas, completo, ultima,
    seguir: () => {
      const sigue = sesion.seguir();
      if (sigue.fase === 'fin-sesion') alPasaporte(app, sesion, sigue);
      else app.go('play', { kind: 'repaso', sesion });
    },
  });
}

export function playScreen(app, session) {
  const { state } = app;
  const kind = session.kind;
  // Repaso: la cola la maneja la sesión (repaso.js). Acá sólo se muestra lo que pide.
  let sesion = null;
  let vista = null; // lo que la sesión pide ahora
  let contestada = false; // ya se respondió el problema en pantalla
  if (kind === 'repaso') {
    if (!state.repaso?.actual) return app.go('home', {}, { push: false });
    sesion = session.sesion || new Sesion(state);
    app.save(); // al armarse puede dejar paradas como próximas aventuras
    if (sesion.actual().fase === 'fin-sesion') {
      app.refrescarModelo();
      return alPasaporte(app, sesion, sesion.actual());
    }
  }
  const ses = nuevaSesion(); // para el registro de intentos
  let queue = [];
  let placement = null;
  if (kind === 'lesson') queue = buildLesson(state, session.skill, 10);
  else if (kind === 'smart') queue = buildSmart(state, 10, session.focus);
  else if (kind === 'table') {
    const sk = skillForTable(session.table);
    queue = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map((x) => {
      const swap = Math.random() < 0.3;
      return makeProblem(sk, swap ? x : session.table, swap ? session.table : x, pickFormat(skillState(state, sk), 'mul'));
    });
  } else if (kind === 'jump') queue = buildLesson(state, session.skill, 5).map((p) => makeProblem(p.skill, p.a, p.b, 'input'));
  else if (kind === 'placement') placement = new Placement(state);
  else if (kind === 'boss') queue = Array.from({ length: BOSS_HP + 2 }, () => generate(state, speedSkill(state, session.op, { conReloj: false })));

  const mainCount = queue.length;
  const op = kind === 'speed' || kind === 'boss' ? session.op : kind === 'lesson' || kind === 'jump' ? SKILL[session.skill].op : kind === 'table' ? 'mul' : null;
  const world = WORLDS.find((w) => w.id === op);

  let idx = 0;
  let current = null;
  let input = '';
  let shownAt = 0;
  // Lo que va pasando con el problema en pantalla (las reglas están en camino.js).
  let fase = 'primero'; // 'primero' | 'segundo' | 'gemelo' | 'revancha'
  let ayuda = 0; // escalón más alto usado
  let primera = null; // { respuesta, etiqueta } del primer intento errado
  let ejemplo = null; // la cuenta parecida del escalón 4
  let fijado = ''; // texto del globo que tiene que quedar a la vista
  let sucio = false; // el globo habla de este problema: se limpia en el siguiente
  let ofrecida = false;
  let escribio = false;
  let ofertaTimer = null;
  let preguntoLectura = false;
  let lectura = null; // { value, ms } mientras Numi pregunta lo que leyó
  let misread = false;
  let primeraLetra = null; // trazos de la escritura que dijo que no era
  let combo = 0;
  let bestCombo = 0;
  let firstTryCorrect = 0;
  let answered = 0;
  let correctCount = 0;
  let earned = 0;
  let locked = false;
  let retries = 0;
  const events = [];
  let speedEnd = 0;
  let speedTimer = null;
  let pad = null;
  let bossHp = BOSS_HP;
  let dead = false; // la pantalla ya se cerró
  let cartelSalir = false; // "¿Querés salir?" abierto: nada avanza ni se abre por detrás
  const pencilOn = state.settings.pencil !== false && kind !== 'speed' && kind !== 'placement';
  setPersonalTemplates(state.ink);

  const root = app.root;
  root.innerHTML = `
  <div class="screen play ${world ? `theme-${world.id}` : 'theme-magic'}">
    <header class="play-top">
      <button class="btn-round js-quit" aria-label="Salir">✕</button>
      <div class="play-progress js-progress"></div>
      <div class="combo js-combo"></div>
      <div class="pill pill-stars js-stars">⭐ <b>${state.stars}</b></div>
    </header>
    <main class="play-main">
      <section class="play-left">
        <div class="play-mascot">
          <div class="js-mascot">${mascot('happy', 130)}</div>
          ${kind === 'boss' ? `<div class="boss"><span class="boss-emoji js-boss">${BOSSES[session.op][0]}</span><div class="boss-hp"><i class="js-hp" style="width:100%"></i></div><b>${BOSSES[session.op][1]}</b></div>` : ''}
          <div class="bubble js-bubble">${kind === 'placement' ? '¡Veamos cuánto sabés!' : kind === 'speed' ? '¡Lo más rápido que puedas!' : kind === 'boss' ? '¡Cada respuesta bien le saca vida!' : '¡Vamos!'}</div>
        </div>
        <div class="problem-card js-card"><div class="problem js-problem"></div>
          <div class="play-tools">
            ${tieneAyuda(kind) ? `<button class="tool js-hint">💡 Ayuda <span class="escalones" aria-hidden="true">${'<i></i>'.repeat(NIVEL_MAXIMO)}</span></button>` : ''}
            ${pencilOn ? '<button class="tool js-mode" aria-label="Cambiar forma de responder">✏️ Lápiz</button>' : ''}
            <button class="tool js-notes-clear" hidden aria-label="Borrar notas">🧽 Notas</button>
            <button class="tool js-say" aria-label="Escuchar">🔊</button>
          </div>
          <span class="notes-hint">✏️ Podés anotar acá</span>
        </div>
        <div class="play-label">${esc(labelFor())}</div>
      </section>
      <section class="play-right js-input"></section>
    </main>
  </div>`;

  const $ = (s) => root.querySelector(s);
  const card = $('.js-card');
  // Hoja borrador sobre la cuenta: anota lo que se lleva, cuentas parciales, lo que quiera.
  const notes = notesLayer(card, {
    onChange: (n) => {
      const b = root.querySelector('.js-notes-clear');
      if (b) b.hidden = !n;
      card.classList.toggle('noted', n > 0);
      if (n > 0) escribiendo();
    },
  });

  function labelFor() {
    if (kind === 'repaso') {
      const parada = PARADAS.find((p) => p.id === vista?.parada);
      return `✈️ ${parada ? parada.nombre : 'El pasaporte de segundo grado'}`;
    }
    if (kind === 'lesson' || kind === 'jump') return `${world.emoji} ${SKILL[session.skill].name}${kind === 'jump' ? ' · Prueba de salto' : ''}`;
    if (kind === 'smart') return '✨ Práctica mágica';
    if (kind === 'table') return `🔢 Tabla del ${session.table}`;
    if (kind === 'boss') return `⚔️ ¡Batalla contra el ${BOSSES[session.op][1]}!`;
    if (kind === 'speed') return `⏱️ Carrera de ${world.short}`;
    return '🧭 Desafío inicial';
  }

  // fijar: la pista que queda a la vista (tocando a Numi o el globo, la repite).
  function setMascot(mood, text, { fijar = '', delProblema = !!fijar } = {}) {
    $('.js-mascot').innerHTML = mascot(mood, 130, 'pop-in');
    if (text) {
      fijado = fijar;
      sucio = delProblema;
      const b = $('.js-bubble');
      b.innerHTML = text;
      b.classList.toggle('pista', !!fijar);
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    }
  }

  function fijarPista(texto) {
    setMascot('think', esc(texto), { fijar: texto });
    say(texto);
  }

  function renderEscalones() {
    root.querySelectorAll('.escalones i').forEach((e, i) => e.classList.toggle('on', i < ayuda));
  }

  // ---- Numi ofrece ayuda (sin ventana: un botón en su globo) ----
  function programarOferta(ms = msParaOfrecer(current)) {
    clearTimeout(ofertaTimer);
    if (!correspondeOfrecer({ kind, ayuda, ofrecida, escribio })) return;
    ofertaTimer = setTimeout(ofrecer, ms);
  }

  function ofrecer() {
    if (dead || !correspondeOfrecer({ kind, ayuda, ofrecida, escribio })) return;
    if (locked || document.querySelector('.modal-wrap')) return programarOferta(5000);
    ofrecida = true;
    sfx('pop');
    setMascot('happy', '¿Querés una pista?<button class="btn btn-go ofrece js-si-pista">💡 Sí</button>', { delProblema: true });
    say('¿Querés una pista?');
  }

  // Empezó a escribir (respuesta o notas): está trabajando.
  function escribiendo() {
    escribio = true;
    clearTimeout(ofertaTimer);
    if (!locked) card.classList.remove('bad');
  }

  function renderProgress() {
    const el = $('.js-progress');
    if (kind === 'repaso') { // los que ya pasaron se ven todos igual, hayan salido o no
      const { n, total } = vista || {};
      el.innerHTML = total ? `<div class="segments">${Array.from({ length: total }, (_, i) => `<span class="seg ${i < n - 1 || (i === n - 1 && contestada) ? 'hecho' : i === n - 1 ? 'now' : ''}"></span>`).join('')}</div>` : '';
      return;
    }
    if (kind === 'speed') {
      const left = Math.max(0, speedEnd - Date.now());
      el.innerHTML = `<div class="timer"><div class="timer-fill" style="width:${(left / (SPEED_SECONDS * 1000)) * 100}%"></div><span>${Math.ceil(left / 1000)} s · ${correctCount} ✔︎</span></div>`;
      return;
    }
    if (kind === 'placement') {
      el.innerHTML = `<div class="bar"><div class="bar-fill" style="width:${Math.min(100, placement.count * 5)}%"></div></div>`;
      return;
    }
    el.innerHTML = `<div class="segments">${queue.map((p, i) => `<span class="seg ${i < idx ? p._marca : i === idx ? 'now' : ''} ${p._retry ? 'retry' : ''}"></span>`).join('')}</div>`;
  }

  function renderCombo() {
    $('.js-combo').innerHTML = combo >= 2 ? `<span class="combo-badge ${combo >= 5 ? 'hot' : ''}">🔥 ${combo}</span>` : '';
  }

  // Lo que lee Scribble puede venir con letras parecidas a números.
  function toDigits(text) {
    const map = { o: '0', O: '0', D: '0', l: '1', I: '1', i: '1', '|': '1', '!': '1', z: '2', Z: '2', s: '5', S: '5', b: '6', G: '6', T: '7', B: '8', g: '9', q: '9' };
    return [...String(text)].map((c) => map[c] ?? c).join('').replace(/\D/g, '');
  }

  // Problemas con historia y dibujitos (solo con números chicos).
  const ITEMS = [['🍎', 'manzana', 'manzanas', 'f'], ['🍓', 'frutilla', 'frutillas', 'f'], ['🧁', 'cupcake', 'cupcakes', 'm'], ['🎈', 'globo', 'globos', 'm'],
    ['🐟', 'pececito', 'pececitos', 'm'], ['🍪', 'galletita', 'galletitas', 'f'], ['🌸', 'flor', 'flores', 'f'], ['⭐', 'estrella', 'estrellas', 'f']];
  const FRIENDS = ['Numi', 'Sofi', 'Tomi', 'la abuela', 'Mati', 'Lola'];
  // "1 pececito", "3 pececitos": con 1 va en singular.
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function storyHtml(p, box) {
    if (!p._story) {
      const [emoji, one, many, g] = pickOne(ITEMS);
      p._story = { emoji, one, many, g, who: pickOne([state.profile?.name, ...FRIENDS].filter(Boolean)) };
    }
    const { emoji, one, many, who, g } = p._story;
    const word = many;
    const it = (n) => count(n, one, many);
    const cuantas = g === 'f' ? 'Cuántas' : 'Cuántos';
    const rep = (n, cls = '') => `<span class="st-row ${cls}">${emoji.repeat(n)}</span>`;
    let text = '';
    let pic = '';
    if (p.op === 'add') { text = `${esc(who)} tiene ${it(p.a)} y le regalan ${p.b} más. ¿${cuantas} tiene ahora?`; pic = rep(p.a) + '<b>+</b>' + rep(p.b); }
    else if (p.op === 'sub') { text = `Había ${it(p.a)} y ${esc(who)} se llevó ${p.b}. ¿${cuantas} quedan?`; pic = `<span class="st-row">${emoji.repeat(p.a - p.b)}<s>${emoji.repeat(p.b)}</s></span>`; }
    else if (p.op === 'mul') { text = `Hay ${count(p.a, 'cajita', 'cajitas')} con ${it(p.b)} ${p.a === 1 ? 'adentro' : 'cada una'}. ¿${cuantas} ${word} hay en total?`; pic = Array.from({ length: p.a }, () => `<span class="st-box">${emoji.repeat(p.b)}</span>`).join(''); }
    else {
      text = p.b === 1 ? `${esc(who)} le da ${it(p.a)} a 1 amigo. ¿${cuantas} le tocan?` : `${esc(who)} reparte ${it(p.a)} entre ${p.b} amigos, todos iguales. ¿${cuantas} le tocan a cada uno?`;
      pic = rep(p.a);
    }
    p._storyText = text;
    const dibujos = { add: p.a + p.b, mul: p.a * p.b }[p.op] ?? p.a;
    return `<div class="story"><p class="story-text">${text}</p><div class="story-pic ${dibujos > 20 ? 'muchos' : ''}">${pic}</div><div class="story-ans">${box}</div></div>`;
  }

  // Cuenta en columna, cifra por cifra. En sumas y multiplicaciones hay cajitas
  // punteadas arriba de las decenas/centenas para anotar lo que se lleva.
  function columnHtml(p, top, bottom, sym, box) {
    const T = String(top), B = String(bottom);
    const n = Math.max(T.length, B.length, String(p.c).length);
    const carries = p.op === 'add' || p.op === 'mul';
    const cell = (v, cls = '') => `<span class="vc ${cls}">${v}</span>`;
    const row = (str, first = '') => cell(first, first ? 'vc-op' : '') + Array.from({ length: n }, (_, k) => {
      const ch = str[str.length - n + k];
      return cell(ch ?? '');
    }).join('');
    let html = `<div class="vgrid" style="--n:${n}">`;
    // fila de "me llevo": cajita sobre cada columna menos las unidades
    html += cell('') + Array.from({ length: n }, (_, k) => (carries && k < n - 1 ? cell('', 'vc-carry') : cell(''))).join('');
    html += row(T);
    html += row(B, `<i>${sym}</i>`);
    html += '<hr class="vc-line">';
    html += `<div class="vc-ans">${box}</div>`;
    return html + '</div>';
  }

  function problemHtml(p) {
    const s = OPS[p.op].sym;
    const box = p.format === 'choice' ? '<span class="answer-box q">?</span>' : `<span class="answer-box js-answer ${input ? 'filled' : ''}">${input || '&nbsp;'}</span>`;
    if (p.story) return storyHtml(p, box);
    if (enColumna(p)) {
      const [top, bottom] = p.op === 'mul' ? [Math.max(p.a, p.b), Math.min(p.a, p.b)] : [p.a, p.b];
      return columnHtml(p, top, bottom, s, box);
    }
    const len = String(p.a).length + String(p.b).length + String(p.c).length;
    const size = len > 7 ? 'sm' : len > 5 ? 'md' : 'lg';
    if (p.format === 'missing') return `<div class="horizontal ${size}"><span>${p.a}</span><i>${s}</i>${box}<i>=</i><span>${p.c}</span></div>`;
    return `<div class="horizontal ${size}"><span>${p.a}</span><i>${s}</i><span>${p.b}</span><i>=</i>${box}</div>`;
  }

  function updateModeBtn() {
    const b = root.querySelector('.js-mode');
    if (!b) return;
    b.hidden = current.format === 'choice' || current.format === 'missing';
    b.textContent = current.format === 'draw' ? '🔢 Teclado' : '✏️ Lápiz';
  }

  function renderInput() {
    const el = $('.js-input');
    pad?.destroy();
    pad = null;
    if (current.format === 'draw' && state.settings.inkEngine !== 'numi') {
      // Escritura de Apple (Scribble): iPadOS convierte lo que escribe con el lápiz en números.
      el.innerHTML = `<div class="ink"><div class="scribble-wrap"><input class="scribble js-scribble" type="text" inputmode="numeric" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Escribí la respuesta con el lápiz">
          <span class="ink-hint">✏️ Escribí la respuesta acá</span></div>
        <div class="ink-btns"><button class="key key-del js-ink-clear" aria-label="Borrar">🧽</button><button class="key key-ok js-ink-ok" aria-label="Listo">✓</button></div></div>`;
      const field = el.querySelector('.js-scribble');
      const sync = () => {
        if (field.value) escribiendo();
        input = toDigits(field.value).slice(0, 4);
        field.closest('.scribble-wrap').classList.toggle('used', !!field.value);
        updateAnswer();
      };
      field.addEventListener('input', sync);
      field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sync(); if (input) check(input); } });
      el.querySelector('.js-ink-clear').addEventListener('click', () => { sfx('pop'); field.value = ''; sync(); });
      el.querySelector('.js-ink-ok').addEventListener('click', () => {
        sync();
        if (input) { field.blur(); check(input); }
        else { const w = el.querySelector('.scribble-wrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); }
      });
      return;
    }
    if (current.format === 'draw') {
      el.innerHTML = `<div class="ink"><div class="js-pad"></div>
        <div class="ink-btns"><button class="key key-del js-ink-clear" aria-label="Borrar">🧽</button><button class="key key-ok js-ink-ok" aria-label="Listo">✓</button></div></div>`;
      pad = inkPad(el.querySelector('.js-pad'), { expected: String(current.answer).length, onChange: (t) => { input = t.slice(0, 4); updateAnswer(); } });
      el.querySelector('.js-ink-clear').addEventListener('click', () => { sfx('pop'); pad.clear(); });
      el.querySelector('.js-ink-ok').addEventListener('click', () => {
        input = pad.flush().slice(0, 4);
        if (input) check(input);
        else { const pd = el.querySelector('.ink-pad'); pd.classList.remove('shake'); void pd.offsetWidth; pd.classList.add('shake'); }
      });
      return;
    }
    if (current.format === 'choice') {
      el.innerHTML = `<div class="choices">${current.choices.map((v, i) => `<button class="choice c${i}" data-v="${v}" style="--d:${i * 70}ms">${v}</button>`).join('')}</div>`;
    } else {
      el.innerHTML = `<div class="keypad">${[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => `<button class="key" data-k="${n}">${n}</button>`).join('')}
        <button class="key key-del" data-k="del" aria-label="Borrar">⌫</button><button class="key" data-k="0">0</button>
        <button class="key key-ok" data-k="ok" aria-label="Listo">✓</button></div>`;
    }
  }

  function updateAnswer() {
    const a = root.querySelector('.js-answer');
    if (a) { a.innerHTML = input || '&nbsp;'; a.classList.toggle('filled', !!input); fitProblem(); }
  }

  // Con el cartel de salir abierto, lo que iba a pasar solo espera a que decida.
  function aguardar(seguir) {
    if (!cartelSalir) return false;
    setTimeout(seguir, 300);
    return true;
  }

  function next() {
    if (dead || aguardar(next)) return;
    if (kind === 'repaso') { siguienteDelRepaso(); return; }
    if (kind === 'placement') {
      current = placement.current();
      if (!current) return finish();
    } else if (kind === 'speed') {
      if (Date.now() >= speedEnd) return finish();
      current = generate(state, speedSkill(state, op), 'input');
    } else {
      if (idx >= queue.length) return finish();
      current = queue[idx];
    }
    presentar(current._retry ? 'revancha' : 'primero');
  }

  function siguienteDelRepaso() {
    vista = sesion.actual();
    contestada = false;
    if (vista.fase === 'fin-parada' || vista.fase === 'fin-sesion') {
      cleanup();
      alPasaporte(app, sesion, vista);
      return;
    }
    const op = PARADAS.find((p) => p.id === vista.parada)?.op;
    $('.play').className = `screen play ${op ? `theme-${op}` : 'theme-magic'}`;
    $('.play-label').textContent = labelFor();
    if (vista.fase === 'ejemplo') { mostrarEjemplo(vista.problema); return; }
    current = vista.problema;
    current._storyChecked = true; // se mide la cuenta, sin sumarle la lectura de una historia
    presentar('primero');
  }

  // El repasito (R-03): la cuenta resuelta paso a paso y después vienen las dos sola.
  function mostrarEjemplo(p) {
    locked = true;
    current = null;
    clearTimeout(ofertaTimer);
    $('.js-progress').innerHTML = '';
    // Detrás de la explicación no queda la cuenta anterior.
    notes.clear();
    pad?.destroy();
    pad = null;
    $('.js-problem').innerHTML = '';
    $('.js-input').innerHTML = '';
    setMascot('happy', '¡Vamos!');
    quitarAntes();
    card.classList.remove('good', 'bad', 'shake', 'respondida');
    const ex = explain(p);
    // Primero la presentación, un segundo de silencio y la cuenta explicada. Si ya cerró
    // la ventana, la explicación no suena.
    let abierto = true;
    let pausa = null;
    say(REPASITO_AL_ABRIR).then((entera) => {
      if (entera && abierto && !dead) pausa = setTimeout(() => { if (abierto && !dead) say(ex.explicacion); }, PAUSA_REPASITO);
    });
    modal(`<div class="explain">
        <div class="explain-head">${mascot('happy', 90)}<h2>${REPASITO.titulo}</h2></div>
        <p class="explain-intro">${REPASITO.explicacion}</p>
        ${ex.html}
        <button class="btn btn-big btn-go" data-close>¡A probar! ✏️</button>
      </div>`, { cls: 'modal-explain', dismissable: false, onClose: () => {
      abierto = false;
      clearTimeout(pausa);
      if (dead) return;
      sesion.seguir();
      next();
      if (dead || !current) return;
      setMascot('happy', REPASITO.dos, { delProblema: true });
      say(REPASITO.dos);
    } });
  }

  // Sin cruz, sin sacudón y sin la respuesta: se anota en la sesión y se sigue.
  function responderRepaso(p, value, ok, ms) {
    const quedo = sesion.responder(ok, ayuda);
    contestada = true;
    renderProgress();
    app.revisarMeta(); // acierte o no: premia haber practicado. El cartel espera al pasaporte.
    app.save();
    // Al cerrar una parada cambian los niveles: el estado de cada uno se recalcula.
    if (quedo.fase === 'fin-parada' || quedo.fase === 'fin-sesion') app.refrescarModelo();
    if (ok) {
      learnInk(p);
      marcarAcierto(p);
      sfx('correct');
      festejar(ayuda >= NIVEL_MAXIMO ? 8 : 26);
      setMascot('party', elogio(p, { ayuda, ms, racha: 0 }), { delProblema: true });
      setTimeout(next, 1100);
      return;
    }
    // Lo que puso queda en gris: ni amarillo, ni tachado.
    card.classList.add('respondida');
    root.querySelectorAll('.choice').forEach((b) => { if (Number(b.dataset.v) === Number(value)) b.classList.add('elegida'); });
    const texto = alSeguir(); // la frase amable del repaso (spec 02)
    setMascot('happy', esc(texto), { delProblema: true });
    say(texto);
    setTimeout(next, 2200);
  }

  // Pone en pantalla `current`, empezando de cero.
  function presentar(nuevaFase) {
    locked = false;
    input = '';
    fase = nuevaFase;
    ayuda = 0;
    primera = null;
    ejemplo = null;
    ofrecida = false;
    escribio = false;
    preguntoLectura = false;
    lectura = null;
    misread = false;
    primeraLetra = null;
    if (pencilOn && !current._fmt) {
      current._fmt = true;
      if (current.format === 'input' && Math.random() < 0.4) current.format = 'draw';
    }
    if (current._storyChecked === undefined && kind !== 'speed' && kind !== 'placement' && kind !== 'boss') {
      current._storyChecked = true;
      if (daParaHistoria(current) && Math.random() < 0.18) current.story = true;
    }
    if (sucio) setMascot('happy', '¡Vamos!');
    notes.clear();
    quitarAntes();
    $('.js-problem').innerHTML = problemHtml(current);
    fitProblem();
    card.classList.remove('good', 'bad', 'shake', 'respondida');
    card.classList.remove('enter');
    void card.offsetWidth;
    card.classList.add('enter');
    renderInput();
    updateModeBtn();
    renderProgress();
    renderEscalones();
    shownAt = performance.now();
    programarOferta();
  }

  const daParaHistoria = (p) => p.format !== 'missing' && p.a <= 10 && p.b <= 10 && p.c <= 40 && p.c > 0;

  // Achica la letra si el problema no entra en la tarjeta.
  function fitProblem() {
    const inner = $('.js-problem').firstElementChild;
    if (!inner || inner.classList.contains('story')) return;
    inner.style.fontSize = '';
    const max = card.clientWidth - 50;
    let fs = parseFloat(getComputedStyle(inner).fontSize);
    while (inner.scrollWidth > max && fs > 40) {
      fs -= 6;
      inner.style.fontSize = `${fs}px`;
    }
  }

  function check(value) {
    if (locked || !current) return;
    if (value === '' || value === undefined) return;
    locked = true;
    clearTimeout(ofertaTimer);
    const ms = performance.now() - shownAt;
    const conLapiz = current.format === 'draw';
    if (preguntarLectura({ kind, conLapiz, yaPregunto: preguntoLectura, leido: Number(value), correcta: current.answer })) {
      preguntarLoLeido(value, ms);
      return;
    }
    resolver(value, ms);
  }

  // "Yo leí 81": nunca dice la correcta. Lo que escribió queda a la vista mientras decide.
  const preguntaLectura = () => `Yo leí ${Number(lectura.value)}. ¿Es lo que escribiste?`;

  function preguntarLoLeido(value, ms) {
    preguntoLectura = true;
    lectura = { value, ms, desde: performance.now() };
    setMascot('think', `Yo leí <b>${Number(value)}</b>. ¿Es lo que escribiste?`, { fijar: preguntaLectura() });
    say(preguntaLectura());
    const ink = $('.js-input .ink');
    ink.querySelector('.js-scribble')?.blur();
    ink.classList.add('preguntando');
    ink.insertAdjacentHTML('beforeend', '<div class="leida"><button class="btn btn-big btn-go js-leida-si">Sí</button><button class="btn btn-big btn-soft js-leida-no">No</button></div>');
  }

  function responderLectura(si) {
    if (!lectura || performance.now() - lectura.desde < TOQUE_DOBLE) return;
    const { value, ms } = lectura;
    lectura = null;
    sfx('tap');
    $('.js-input .leida')?.remove();
    $('.js-input .ink')?.classList.remove('preguntando');
    if (si) { resolver(value, ms); return; }
    // No era eso: lo leído no se registra y escribe de nuevo. El tiempo de la pregunta no cuenta.
    misread = true;
    primeraLetra = pad ? { strokes: pad.strokes().slice(), leido: value } : null;
    input = '';
    renderInput();
    updateAnswer();
    if (fase === 'segundo') fijarPista(pista(current, 2, primera));
    else {
      const texto = '¡Uy, leí otra cosa! Escribilo otra vez.';
      setMascot('happy', texto, { delProblema: true });
      say(texto);
    }
    locked = false;
    shownAt = performance.now() - ms;
  }

  function resolver(value, ms) {
    const ok = Number(value) === current.answer;
    const p = current;
    const r = responder({ kind, fase, ok, ayuda, racha: combo, revanchas: retries, copiadas: queue.slice(idx + 1).filter((q) => q._copiado).length, aciertos: correctCount });
    anotar({ problema: p, given: value, ms, kind, ses, ...r.registro, misread });
    answered++;
    if (r.recordAnswer) {
      const ev = recordAnswer(state, p, ok, ms, { hinted: ayuda > 0 });
      events.push(...ev);
      app.handleEvents(ev);
    } else if (r.dia) sumarAlDia(state, p, ms, r.dia);
    // La barra de arriba: mientras le queda la segunda oportunidad, todavía no hay marca.
    if (fase !== 'gemelo' && r.sigue !== 'segunda') p._marca = marcaDe({ ok, fase, ayuda });
    // La letra de la primera escritura se guarda sólo si la nueva confirma qué número era.
    if (primeraLetra && guardarPrimeraLetra({ nueva: value, correcta: p.answer, primera: primeraLetra.leido })) {
      guardarLetra(primeraLetra.strokes, String(p.answer));
    }
    primeraLetra = null;
    // Revancha: vuelve al final de la lección (máximo 3), la corrija después o no,
    // y también la que acertó copiando (spec 03). Cuándo toca lo dice camino.
    if (r.revancha) {
      if (!r.desplaza) retries++;
      encolarRevancha(queue, makeProblem(p.skill, p.a, p.b, 'input'), { copiado: ayuda >= NIVEL_MAXIMO, desplaza: r.desplaza });
      renderProgress();
    }
    if (kind === 'repaso') responderRepaso(p, value, ok, ms);
    else if (ok) onCorrect(p, r, ms); else onWrong(p, value, r);
  }

  // Guarda su letra: cada cifra confirmada como correcta queda como plantilla propia.
  function guardarLetra(trazos, digits) {
    const groups = segmentTo(trazos, digits.length);
    if (groups.length !== digits.length) return;
    state.ink ||= [];
    groups.forEach((g, i) => {
      const strokes = compact(g.strokes);
      logSample(state, digits[i], strokes, 'answer');
      state.ink.push({ digit: digits[i], strokes });
      const mine = state.ink.filter((t) => t.digit === digits[i]);
      if (mine.length > 5) state.ink.splice(state.ink.indexOf(mine[0]), 1);
    });
    setPersonalTemplates(state.ink);
  }

  function learnInk(p) {
    if (p.format !== 'draw' || !pad) return;
    guardarLetra(pad.strokes(), String(p.answer));
  }

  // Sigue con el próximo de la lista (el gemelo no ocupa lugar en ella).
  function avanzar() {
    idx++;
    next();
  }

  // La respuesta anterior, chica y al costado, mientras prueba de nuevo.
  const quitarAntes = () => card.querySelector('.antes')?.remove();

  function marcarAcierto(p) {
    quitarAntes();
    card.classList.remove('bad', 'shake');
    card.classList.add('good');
    const box = root.querySelector('.js-answer');
    if (box) box.innerHTML = p.answer;
    root.querySelectorAll('.choice').forEach((b) => { if (Number(b.dataset.v) === p.answer) b.classList.add('right'); else b.classList.add('fade'); });
  }

  function festejar(count) {
    const r = card.getBoundingClientRect();
    confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count, spread: 0.7 });
  }

  function onCorrect(p, r, ms) {
    learnInk(p);
    if (fase === 'gemelo') { // no suma nada: sólo el festejo
      marcarAcierto(p);
      sfx('correct');
      festejar(26);
      const texto = festejoGemelo();
      setMascot('party', esc(texto), { delProblema: true });
      say(texto);
      app.save();
      setTimeout(avanzar, 2200);
      return;
    }
    if (p.format === 'draw') app.track('draw');
    combo = r.racha;
    bestCombo = Math.max(bestCombo, combo);
    correctCount++;
    if (r.cuenta) firstTryCorrect++;
    if (r.estrellas > 0) {
      earned += r.estrellas;
      state.stars += r.estrellas;
      flyStar(card);
      setTimeout(() => { const s = root.querySelector('.js-stars b'); if (s) s.textContent = state.stars; }, 800);
    }
    // Copiar la respuesta (ayuda 5) no cuenta como acierto en ningún lado (D-23).
    if (ayuda < NIVEL_MAXIMO) app.addXp(kind === 'placement' ? 5 : 10 + Math.min(combo, 10));
    state.totals.bestCombo = Math.max(state.totals.bestCombo, combo);
    if (combo >= 2) app.track('combo', combo, 'max');
    marcarAcierto(p);
    // Con la ayuda 5 copió la respuesta: festejo más chico, y el texto no dice que corrigió.
    const copiado = ayuda >= NIVEL_MAXIMO;
    const deRacha = !copiado && combo >= 5 && combo % 5 === 0;
    sfx(deRacha ? 'combo' : 'correct');
    festejar(copiado ? 8 : combo >= 5 ? 50 : 26);
    const corregido = fase === 'segundo';
    const text = elogio(p, { segundoIntento: !r.festejoComun, etiqueta: primera?.etiqueta, revancha: fase === 'revancha', ayuda, ms, racha: combo });
    const largo = corregido || copiado; // se queda a la vista y se dice
    setMascot('party', text, { delProblema: largo });
    if (largo || (deRacha && kind !== 'speed')) say(text);
    renderCombo();
    if (kind === 'placement') placement.answer(p, true, performance.now() - shownAt);
    if (kind === 'boss') {
      bossHp--;
      const be = root.querySelector('.js-boss');
      be.classList.remove('hit'); void be.offsetWidth; be.classList.add('hit');
      root.querySelector('.js-hp').style.width = `${(bossHp / BOSS_HP) * 100}%`;
      sfx('pop');
      if (bossHp <= 0) { idx = queue.length; app.save(); setTimeout(finish, 900); return; }
    }
    if (kind !== 'speed' && kind !== 'placement') idx++;
    app.save();
    setTimeout(next, kind === 'speed' ? 350 : largo ? 2200 : 950);
  }

  function onWrong(p, value, r) {
    combo = r.racha;
    renderCombo();
    sfx('wrong');
    quitarAntes();
    const segunda = r.sigue === 'segunda';
    // En opciones alcanza con el globo gris: sin borde rojo.
    if (!(segunda && p.format === 'choice')) card.classList.add('bad');
    card.classList.add('shake');
    const box = root.querySelector('.js-answer');
    if (box) box.innerHTML = segunda ? esc(value) : `<s>${esc(value)}</s>`;
    root.querySelectorAll('.choice').forEach((b) => {
      if (Number(b.dataset.v) === Number(value)) { b.classList.add('wrong'); b.disabled = true; }
    });
    app.save();

    if (r.sigue === 'mostrar') {
      setMascot('wow', `Era <b>${p.answer}</b>`);
      setTimeout(next, 1100);
      return;
    }
    if (r.sigue === 'seguir') {
      setMascot('happy', '¡Bien! Sigamos con otra cosa');
      placement.answer(p, false, 0);
      setTimeout(next, 900);
      return;
    }
    if (r.sigue === 'fin-salto') {
      idx++;
      setTimeout(() => finishJump(false), 700);
      return;
    }
    if (r.sigue === 'segunda') { segundaOportunidad(p, value); return; }
    if (kind === 'boss') {
      const be = root.querySelector('.js-boss');
      be.classList.remove('laugh'); void be.offsetWidth; be.classList.add('laugh');
    }
    setMascot('think', pickOne(OOPS), { delProblema: tieneAyuda(kind) });
    setTimeout(() => showExplanation(p, value, r.gemelo), 650);
  }

  // Pista para ese error y a probar otra vez. La respuesta correcta no aparece.
  function segundaOportunidad(p, value) {
    primera = { respuesta: value, etiqueta: etiquetaDe(p, value) };
    fase = 'segundo';
    ayuda = nivelTrasElError(ayuda);
    renderEscalones();
    fijarPista(pista(p, 2, primera));
    input = '';
    setTimeout(() => {
      if (dead || current !== p) return;
      // El rojo dura medio segundo: después la tarjeta de siempre y el casillero vacío.
      card.classList.remove('bad', 'shake');
      // Lápiz limpio; las anotaciones de la hoja borrador quedan.
      if (p.format === 'draw') renderInput();
      updateAnswer();
      if (p.format !== 'choice') {
        card.insertAdjacentHTML('beforeend', `<span class="antes">Antes ${p.format === 'draw' ? 'leí' : 'pusiste'} ${esc(value)}</span>`);
      }
      locked = false;
      shownAt = performance.now();
    }, 500);
  }

  function showExplanation(p, value, conGemelo) {
    if (dead || aguardar(() => showExplanation(p, value, conGemelo))) return;
    const ex = explain(p);
    say(ex.speech);
    modal(`<div class="explain">
        <div class="explain-head">${mascot('think', 90)}<h2>¡Veamos cómo se hace!</h2></div>
        <p class="explain-you">${p.format === 'draw' ? 'Leí' : 'Pusiste'} ${esc(value)}. Mirá cómo se llega a ${p.answer}.</p>
        ${ex.html}
        <button class="btn btn-big btn-go" data-close>¡Entendido! 👍</button>
      </div>`, { cls: 'modal-explain', dismissable: false, onClose: () => { if (conGemelo) probarGemelo(p); else avanzar(); } });
  }

  function probarGemelo(p) {
    if (dead) return;
    current = crearGemelo(p, { evitar: ejemplo });
    current._storyChecked = true;
    current.story = !!p.story && daParaHistoria(current);
    presentar('gemelo');
    const texto = presentarGemelo();
    setMascot('happy', esc(texto), { fijar: texto });
    say(texto);
  }

  // Un escalón más de ayuda. 1 y 2 en el globo de Numi; 3 a 5 en una ventana.
  function pedirAyuda() {
    if (!current || locked || !tieneAyuda(kind)) return;
    ayuda = subirAyuda(ayuda);
    clearTimeout(ofertaTimer);
    renderEscalones();
    sfx('pop');
    if (ayuda <= 2) { fijarPista(pista(current, ayuda, primera || {})); return; }
    if (ayuda === 4) ejemplo ||= ejemploParecido(current, { nivel4: true });
    const texto = pista(current, ayuda, ayuda === 4 ? { ejemplo } : {});
    const frase = `<p class="hint-text">💡 ${esc(texto)}</p>`;
    const cuerpo = ayuda === 3 ? `${dibujoAyuda(current)}${frase}` : `${frase}${explain(ayuda === 4 ? ejemplo : current).html}`;
    say(texto);
    modal(`<div class="explain">${cuerpo}<button class="btn btn-big btn-go" data-close>¡A probar! ✏️</button></div>`, { cls: 'modal-explain' });
  }

  function finishJump(passed) {
    if (dead || aguardar(() => finishJump(passed))) return;
    cleanup();
    const s = SKILL[session.skill];
    if (passed) {
      const list = skillsOf(s.op);
      const i = list.findIndex((k) => k.id === s.id);
      for (let j = 0; j <= i; j++) {
        const st = skillState(state, list[j].id);
        st.unlocked = true;
        if (j < i) st.placed = true;
      }
      app.save();
      sfx('fanfare');
      app.celebrate();
      app.go('world', { op: s.op, msg: `¡Saltaste a ${s.name}! 🎉`, highlight: s.id });
    } else {
      app.save();
      modal(`<div class="center">${mascot('happy', 120)}<h2>¡Casi!</h2><p>Para saltar hay que responder las 5 bien.<br>¡Practicá un poquito más y volvé a intentarlo!</p>
        <button class="btn btn-big btn-go" data-close>Volver</button></div>`, { onClose: () => app.go('world', { op: s.op }) });
    }
  }

  function finish() {
    if (dead || aguardar(finish)) return;
    if (kind === 'jump') return finishJump(firstTryCorrect === mainCount);
    cleanup();
    if (kind === 'placement') {
      const result = placement.apply();
      state.placementDone = true;
      app.save();
      return app.go('placementResult', { result });
    }
    if (kind === 'boss') {
      const won = bossHp <= 0;
      state.bosses ||= {};
      const first = won && !state.bosses[op];
      if (won) { state.bosses[op] = (state.bosses[op] || 0) + 1; state.stars += first ? 30 : 10; earned += first ? 30 : 10; }
      state.totals.lessons++;
      app.track('lesson');
      app.save();
      app.checkBadges();
      return app.go('bossResult', { op, won, first, earned, left: bossHp });
    }
    if (kind === 'speed') {
      const key = `speed_${op}`;
      const prev = state.records[key] || 0;
      const record = correctCount > prev;
      if (record) state.records[key] = correctCount;
      app.track('speed');
      state.totals.lessons++;
      app.save();
      app.checkBadges();
      return app.go('speedResult', { op, score: correctCount, prev, record, earned });
    }
    let lesson = null;
    if (kind === 'lesson') {
      lesson = finishLesson(state, session.skill, firstTryCorrect, mainCount);
      app.handleEvents(lesson.events);
      events.push(...lesson.events);
    }
    const stars = lesson ? lesson.stars : firstTryCorrect / mainCount >= 0.9 ? 3 : firstTryCorrect / mainCount >= 0.7 ? 2 : firstTryCorrect / mainCount >= 0.5 ? 1 : 0;
    const bonus = stars * 3;
    state.stars += bonus;
    earned += bonus;
    state.totals.lessons++;
    if (firstTryCorrect === mainCount) state.totals.perfect++;
    app.track(kind === 'lesson' ? 'lesson' : kind === 'table' ? 'table' : 'smart');
    if (kind !== 'lesson') app.track('lesson');
    app.save();
    app.checkBadges();
    app.go('result', {
      session, stars, correct: firstTryCorrect, total: mainCount,
      earned, bestCombo, unlocked: events.filter((e) => e.type === 'unlock').map((e) => e.skill),
      crowns: events.filter((e) => e.type === 'crown').map((e) => e.skill),
    });
  }

  // ---- eventos ----
  function onKey(k) {
    if (locked || !current || current.format === 'choice') return;
    if (k === 'del') { escribiendo(); input = input.slice(0, -1); sfx('key'); updateAnswer(); return; }
    if (k === 'ok') { if (input) check(input); return; }
    if (input.length >= 4) return;
    escribiendo();
    sfx('key');
    input += k;
    updateAnswer();
    if (kind === 'speed' && input.length === String(current.answer).length) check(input);
  }

  root.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key[data-k]');
    if (key) { e.preventDefault(); key.classList.add('down'); setTimeout(() => key.classList.remove('down'), 120); onKey(key.dataset.k); return; }
    const ch = e.target.closest('.choice');
    if (ch) { if (!locked && !ch.disabled) { e.preventDefault(); check(ch.dataset.v); } return; }
    if (!e.target.closest('button') && e.target.closest('.ink-pad, .scribble-wrap, .problem-card')) escribiendo();
  });
  root.addEventListener('click', (e) => {
    // Sin foco: con teclado físico, Enter sobre una ventana volvería a apretar este botón.
    e.target.closest('button')?.blur?.();
    if (e.target.closest('.js-quit')) {
      sfx('tap');
      // Del repaso se vuelve al pasaporte: la parada a medias empieza de nuevo la próxima (R-05).
      const salir = () => { cleanup(); if (kind === 'repaso') app.go('repaso', {}, { push: false }); else app.back(); };
      if (answered === 0 || kind === 'speed') { salir(); return; }
      // Del repaso no se sale con tristeza: se cuenta qué queda guardado.
      const repaso = kind === 'repaso';
      const hechas = repaso && Object.values(state.repaso.actual.paradas).some((x) => x.resultado);
      const queda = repaso ? SALIR_DEL_REPASO[hechas ? 'conHechas' : 'sinHechas'] : 'Lo que respondiste ya quedó guardado.';
      cartelSalir = true;
      modal(`<div class="center">${mascot(repaso ? 'happy' : 'sad', 110)}<h2>¿Querés salir?</h2><p>${queda}</p>
        <div class="row"><button class="btn btn-go js-stay" data-close>${repaso ? 'Seguir el viaje' : 'Seguir jugando'}</button><button class="btn btn-soft js-leave">Salir</button></div></div>`, { onClose: () => { cartelSalir = false; } })
        .el.querySelector('.js-leave').addEventListener('click', () => { document.querySelector('.modal-wrap')?.remove(); salir(); });
    }
    const enNumi = e.target.closest('.js-mascot');
    const enGlobo = e.target.closest('.js-bubble') && !e.target.closest('button');
    const oferta = $('.js-si-pista');
    if ((enNumi || enGlobo) && (fijado || oferta)) { // repite la pista en vez de taparla
      sfx('pop');
      say(fijado || '¿Querés una pista?');
    } else if (enNumi && !locked) {
      sfx('pop');
      setMascot('party', pickOne(['¡Jiji, me hacés cosquillas!', '¡Vos podés!', '¡Pensá tranquila!', '¡Sos mi matemática favorita!', state.profile?.name ? `¡Vamos, ${esc(state.profile.name)}!` : '¡Vamos!']));
      setTimeout(() => { if (!dead && !locked) setMascot('happy'); }, 1600);
    }
    if (e.target.closest('.js-notes-clear')) { sfx('pop'); notes.clear(); }
    if (e.target.closest('.js-hint') || e.target.closest('.js-si-pista')) pedirAyuda();
    if (e.target.closest('.js-leida-si')) responderLectura(true);
    else if (e.target.closest('.js-leida-no')) responderLectura(false);
    if (e.target.closest('.js-mode') && current && !locked && (current.format === 'input' || current.format === 'draw')) {
      sfx('pop');
      current.format = current.format === 'draw' ? 'input' : 'draw';
      input = '';
      updateAnswer();
      renderInput();
      updateModeBtn();
    }
    if (e.target.closest('.js-say') && current) say(lectura ? preguntaLectura() : current.story ? current._storyText : speakProblem(current), { force: true });
  });
  const keyHandler = (e) => {
    if (e.target.closest?.('input, textarea')) return; // lo maneja el propio campo
    if (document.querySelector('.modal-wrap')) {
      if (e.key === 'Enter') document.querySelector('.modal-wrap [data-close].btn')?.click();
      return;
    }
    if (/^[0-9]$/.test(e.key)) onKey(e.key);
    else if (e.key === 'Backspace') onKey('del');
    else if (e.key === 'Enter') onKey('ok');
    else if (current?.format === 'choice' && /^[1-4]$/.test(e.key) && !root.querySelectorAll('.choice')[Number(e.key) - 1]?.disabled) check(current.choices[Number(e.key) - 1]);
  };
  document.addEventListener('keydown', keyHandler);

  addEventListener('resize', fitProblem);
  function cleanup() {
    dead = true;
    notes.destroy();
    removeEventListener('resize', fitProblem);
    pad?.destroy();
    document.removeEventListener('keydown', keyHandler);
    clearInterval(speedTimer);
    clearTimeout(ofertaTimer);
    if (kind === 'repaso') soltarAvisos();
  }
  app.onLeave(cleanup);
  // En la medición los premios esperan al pasaporte: un cartel no tapa la cuenta.
  if (kind === 'repaso') retenerAvisos();

  // ---- arranque ----
  if (kind === 'speed') {
    let count = 3;
    $('.js-problem').innerHTML = `<div class="countdown">${count}</div>`;
    sfx('tick');
    const cd = setInterval(() => {
      count--;
      if (count > 0) { $('.js-problem').innerHTML = `<div class="countdown">${count}</div>`; sfx('tick'); return; }
      clearInterval(cd);
      sfx('whoosh');
      speedEnd = Date.now() + SPEED_SECONDS * 1000;
      speedTimer = setInterval(() => {
        renderProgress();
        if (Date.now() >= speedEnd && !locked) finish();
      }, 250);
      next();
    }, 800);
    app.onLeave(() => clearInterval(cd));
  } else {
    next();
  }
  renderCombo();
}
