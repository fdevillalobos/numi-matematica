// Sonidos sintetizados con WebAudio (sin archivos) + voz en español.
import { segments, fullKey } from './voice.js';

let ctx = null;
let enabled = true;
let voiceOn = true;
let voice = null;

export function configure({ sound, voice: v, voiceURI }) {
  enabled = sound;
  voiceOn = v;
  if (voiceURI !== undefined) setVoice(voiceURI);
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {}); // iOS: 'suspended' o 'interrupted'
  return ctx;
}

// iOS necesita "desbloquear" el audio con un toque.
export function unlock() { ac(); pickVoice(); }

function tone(freq, start, dur, { type = 'sine', gain = 0.18, slide = 0 } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const SFX = {
  tap: () => tone(660, 0, 0.06, { type: 'triangle', gain: 0.08 }),
  key: () => tone(520, 0, 0.05, { type: 'triangle', gain: 0.07 }),
  correct: () => { tone(784, 0, 0.12, { type: 'triangle' }); tone(1047, 0.09, 0.22, { type: 'triangle' }); },
  combo: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.16, { type: 'triangle', gain: 0.14 })); },
  wrong: () => { tone(330, 0, 0.18, { type: 'sine', gain: 0.14, slide: 0.8 }); tone(262, 0.14, 0.25, { type: 'sine', gain: 0.12, slide: 0.85 }); },
  pop: () => tone(900, 0, 0.08, { type: 'square', gain: 0.05, slide: 0.4 }),
  coin: () => { tone(988, 0, 0.08, { type: 'square', gain: 0.05 }); tone(1319, 0.07, 0.18, { type: 'square', gain: 0.05 }); },
  star: () => { tone(1319, 0, 0.1, { type: 'triangle', gain: 0.12 }); tone(1760, 0.08, 0.25, { type: 'triangle', gain: 0.1 }); },
  levelup: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.2, { type: 'triangle', gain: 0.15 })); },
  fanfare: () => { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, i === 6 ? 0.6 : 0.18, { type: 'triangle', gain: 0.15 })); },
  tick: () => tone(1200, 0, 0.03, { type: 'square', gain: 0.03 }),
  whoosh: () => tone(300, 0, 0.3, { type: 'sawtooth', gain: 0.03, slide: 3 }),
};

export function sfx(name) {
  if (!enabled) return;
  try { SFX[name]?.(); } catch (e) { /* sin audio */ }
}

// Voces femeninas en español, de mejor a peor. En iPad se pueden bajar versiones
// "Mejorada"/"Premium" en Ajustes > Accesibilidad > Contenido leído > Voces.
const GOOD = ['paulina', 'mónica', 'monica', 'marisol', 'angélica', 'angelica', 'soledad', 'francisca', 'isabela', 'paloma', 'esperanza', 'lucía', 'lucia', 'elvira', 'dalia', 'helena', 'sabina', 'google español'];
const BAD = ['eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley', 'diego', 'jorge', 'juan', 'carlos', 'pablo', 'enrique', 'albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'good news', 'jester', 'organ', 'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox', 'junior', 'ralph', 'fred', 'kathy'];
let preferred = '';

// Voz grabada (audio/voz/, ver tools/voz/README.md): si está, es la "voz" preferida.
const PACK = { dir: './audio/voz/', keys: null, version: '', ext: 'm4a' };
const PACK_VOICE = { name: 'Numi (voz grabada)', lang: 'es', voiceURI: 'numi:grabada', localService: true };
const missing = new Set();
if (typeof window !== 'undefined') {
  fetch(`${PACK.dir}manifest.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
    if (!m?.keys?.length) return;
    Object.assign(PACK, { keys: new Set(m.keys), version: m.version, ext: m.ext || 'm4a', name: m.name });
    PACK_VOICE.name = `${m.name || 'Numi'} (voz grabada)`;
    const files = m.keys.filter((k) => !k.startsWith('f-')).map(clipUrl);
    navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'voz', version: m.version, files }));
  }).catch(() => { /* sin voz grabada */ });
  window.numiVoz = { faltantes: () => [...missing] };
}
const usePack = () => PACK.keys && (!preferred || preferred === PACK_VOICE.voiceURI);
const clipUrl = (key) => `${PACK.dir}${key}.${PACK.ext}?v=${PACK.version}`;

function systemVoices() {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('es'));
}

export function spanishVoices() {
  return PACK.keys ? [PACK_VOICE, ...systemVoices()] : systemVoices();
}

function score(v) {
  const n = v.name.toLowerCase();
  if (BAD.some((b) => n.includes(b))) return -100;
  let s = 0;
  const i = GOOD.findIndex((g) => n.includes(g));
  if (i >= 0) s += 50 - i;
  if (/premium|mejorad|enhanced|neural|natural/.test(n)) s += 40;
  if (/es-(mx|us|419|ar)/i.test(v.lang)) s += 5;
  if (v.localService) s += 2;
  return s;
}

// Voz del sistema: la elegida, o la mejor que haya (también es el respaldo de la voz grabada).
function pickVoice() {
  const vs = systemVoices();
  if (!vs.length) return;
  voice = vs.find((v) => v.voiceURI === preferred) || vs.slice().sort((a, b) => score(b) - score(a))[0];
  if (!vs.some((v) => v.voiceURI === preferred) && score(voice) < 0) voice = null; // mejor callar que una voz fea
}

export function setVoice(uri) { preferred = uri || ''; pickVoice(); }
export function currentVoice() { return usePack() ? PACK_VOICE : voice; }

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = pickVoice;
  pickVoice();
}

// Clips decodificados (pocos: cada segundo de audio ocupa ~200 KB en memoria).
const buffers = new Map();
function clip(key) {
  let p = buffers.get(key);
  if (p) { buffers.delete(key); buffers.set(key, p); return p; }
  p = fetch(clipUrl(key)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((ab) => new Promise((ok, fail) => ctx.decodeAudioData(ab, ok, fail)));
  p.catch(() => buffers.delete(key));
  buffers.set(key, p);
  if (buffers.size > 120) buffers.delete(buffers.keys().next().value);
  return p;
}

// La frase entera si está grabada; si no, armada por partes. null si falta algo.
function plan(text) {
  const f = fullKey(text);
  if (PACK.keys.has(f)) return [{ key: f, pause: 0 }];
  const segs = segments(text);
  const lack = segs.filter((s) => !PACK.keys.has(s.key));
  if (!lack.length && segs.length) return segs;
  lack.forEach((s) => missing.add(s.text));
  return null;
}

let speaking = 0;
let sources = [];
let finClips = 0; // cuándo termina lo último que se programó, en el reloj del audio
function stopClips() {
  speaking++;
  sources.forEach((s) => { try { s.stop(); } catch (e) { /* ya terminó */ } });
  sources = [];
}

async function playClips(segs) {
  const id = speaking;
  const c = ac();
  if (!c) throw new Error('sin audio');
  let bufs;
  try { bufs = await Promise.all(segs.map((s) => clip(s.key))); } catch (e) {
    if (segs.length === 1 && segs[0].key.startsWith('f-')) return 'parts'; // sin internet: por partes
    throw e;
  }
  if (id !== speaking) return 'ok';
  const out = c.createGain();
  out.gain.value = 0.95;
  out.connect(c.destination);
  let t = c.currentTime + 0.03;
  bufs.forEach((b, i) => {
    const src = c.createBufferSource();
    src.buffer = b;
    src.connect(out);
    src.start(t);
    sources.push(src);
    t += b.duration + segs[i].pause;
  });
  finClips = t;
  return 'ok';
}

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Devuelve una promesa que se cumple cuando termina de hablar.
function speakSystem(text) {
  if (!('speechSynthesis' in window) || !voice) return Promise.resolve();
  let listo;
  const fin = new Promise((ok) => { listo = ok; });
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.95;
    u.pitch = 1.05;
    u.volume = 0.9;
    const tope = setTimeout(listo, 3000 + text.length * 100); // hay navegadores que no avisan
    u.onend = u.onerror = () => { clearTimeout(tope); listo(); };
    speechSynthesis.speak(u);
  } catch (e) { listo(); /* sin voz */ }
  return fin;
}

/** Dice `text`. La promesa da true si lo dijo entero, sin que otra frase lo cortara. */
export function say(text, { force = false } = {}) {
  if (!voiceOn && !force) return Promise.resolve(false);
  stopClips();
  const id = speaking;
  const entera = () => id === speaking;
  const segs = usePack() && plan(text);
  if (!segs) return speakSystem(text).then(entera);
  try { speechSynthesis?.cancel(); } catch (e) { /* sin voz del sistema */ }
  return playClips(segs)
    .then((r) => { if (r === 'parts' && id === speaking) return playClips(segments(text)); return r; })
    .then(() => (entera() ? esperar(Math.max(0, finClips - ac().currentTime) * 1000) : null))
    .catch(() => (entera() ? speakSystem(text) : null))
    .then(entera);
}
