export const AVATARS = ['🦄', '🐱', '🐼', '🦊', '🐸', '🐧', '🦁', '🐰', '🐨', '🐙', '🦋', '🐬'];

// Cualquier acierto.
export const PRAISE = ['¡Genial!', '¡Muy bien!', '¡Bien ahí!', '¡Así se hace!', '¡Te salió!', '¡Eso!', '¡Bravo!', '¡Buenísimo!'];
// Elogio al proceso: sólo cuando la app sabe que pasó (ver `elogio` en pistas.js). El
// segundo intento usa los festejos de pistas.js.
export const PRAISE_PROCESO = {
  revancha: ['¡No te rendiste y te salió!', '¡Volviste a probar y llegaste!'],
  ayuda: ['¡Usaste la pista y te salió!', '¡Qué bien que pediste una pista!'],
  ayuda3: ['¡Usaste la ayuda y te salió!', '¡Pediste ayuda y la cuenta la hiciste vos!'], // niveles 3 y 4
  ayuda5: ['¡La resolvimos juntas!', '¡La hicimos juntas, paso a paso!'], // copió: no dice que corrigió
  tardo: ['¡Te tomaste tu tiempo y te salió!', '¡Seguiste hasta el final!'],
};
export const COMBO_PRAISE = ['¡Qué racha!', '¡Imparable!', '¡Cuántas seguidas!', '¡Venís con todo!'];
export const OOPS = ['¡Ups! Veamos juntas', 'Mmm, miremos otra vez', 'Esta la pensamos juntas'];

export const RARITY = {
  common: { name: 'Común', color: '#7DD3FC', chance: 0.68 },
  rare: { name: 'Rara', color: '#C084FC', chance: 0.27 },
  legend: { name: 'Legendaria', color: '#FBBF24', chance: 0.05 },
  // No sale en los sobres: se gana completando el pasaporte (spec 02).
  especial: { name: 'Especial', color: '#FF5D8F', chance: 0 },
};

export const STICKERS = [
  // comunes
  ['s_cat', '🐱', 'Michi', 'common'], ['s_dog', '🐶', 'Firulais', 'common'], ['s_bunny', '🐰', 'Conejita', 'common'],
  ['s_panda', '🐼', 'Panda', 'common'], ['s_frog', '🐸', 'Sapito', 'common'], ['s_chick', '🐥', 'Pollito', 'common'],
  ['s_bee', '🐝', 'Abejita', 'common'], ['s_turtle', '🐢', 'Tortuga', 'common'], ['s_fish', '🐠', 'Pececito', 'common'],
  ['s_straw', '🍓', 'Frutilla', 'common'], ['s_ice', '🍦', 'Helado', 'common'], ['s_donut', '🍩', 'Dona', 'common'],
  ['s_flower', '🌸', 'Flor', 'common'], ['s_sun', '🌞', 'Sol', 'common'], ['s_rainbow', '🌈', 'Arcoíris', 'common'],
  ['s_cookie', '🍪', 'Galletita', 'common'],
  // raras
  ['s_rocket', '🚀', 'Cohete', 'rare'], ['s_planet', '🪐', 'Planeta', 'rare'], ['s_octo', '🐙', 'Pulpo', 'rare'],
  ['s_owl', '🦉', 'Búho sabio', 'rare'], ['s_dolphin', '🐬', 'Delfín', 'rare'], ['s_butterfly', '🦋', 'Mariposa', 'rare'],
  ['s_peacock', '🦚', 'Pavo real', 'rare'], ['s_cake', '🎂', 'Torta', 'rare'], ['s_crown', '👑', 'Corona', 'rare'],
  ['s_robot', '🤖', 'Robot', 'rare'],
  // legendarias
  ['s_unicorn', '🦄', 'Unicornio', 'legend'], ['s_dragon', '🐉', 'Dragón', 'legend'], ['s_star', '🌟', 'Estrella mágica', 'legend'],
  ['s_gem', '💎', 'Diamante', 'legend'],
  // especial
  ['s_pasaporte', '🧳', 'Valija viajera', 'especial'],
].map(([id, emoji, name, rarity]) => ({ id, emoji, name, rarity }));

export const PACK_COST = 15;

// Medallas: cada una tiene una condición sobre el estado.
export const BADGES = [
  { id: 'first', emoji: '🌱', name: 'Primer paso', desc: 'Respondé tu primer problema', test: (s) => s.totals.correct >= 1 },
  { id: 'lesson1', emoji: '📘', name: 'Primera lección', desc: 'Terminá una lección', test: (s) => s.totals.lessons >= 1 },
  { id: 'perfect', emoji: '💯', name: '¡Perfecto!', desc: 'Una lección sin errores', test: (s) => s.totals.perfect >= 1 },
  { id: 'combo10', emoji: '🔥', name: 'Racha de 10', desc: '10 respuestas bien seguidas', test: (s) => s.totals.bestCombo >= 10 },
  { id: 'combo25', emoji: '☄️', name: 'Racha de 25', desc: '25 respuestas bien seguidas', test: (s) => s.totals.bestCombo >= 25 },
  { id: 'p100', emoji: '💪', name: '100 problemas', desc: 'Resolvé 100 problemas', test: (s) => s.totals.correct >= 100 },
  { id: 'p500', emoji: '🧠', name: '500 problemas', desc: 'Resolvé 500 problemas', test: (s) => s.totals.correct >= 500 },
  { id: 'p1000', emoji: '🏆', name: '¡1000 problemas!', desc: 'Resolvé 1000 problemas', test: (s) => s.totals.correct >= 1000 },
  { id: 'crown1', emoji: '👑', name: 'Primera corona', desc: 'Ganá la corona de un nivel', test: (s) => Object.values(s.skills).some((k) => k.crowned) },
  { id: 'streak3', emoji: '📅', name: '3 días seguidos', desc: 'Practicá 3 días seguidos', test: (s) => s.streak.best >= 3 },
  { id: 'streak7', emoji: '🗓️', name: 'Una semana', desc: 'Practicá 7 días seguidos', test: (s) => s.streak.best >= 7 },
  { id: 'speed15', emoji: '⚡', name: 'Rayo', desc: '15 en una carrera', test: (s) => Object.entries(s.records).some(([k, r]) => k.startsWith('speed_') && r >= 15) },
  { id: 'speed30', emoji: '🌪️', name: 'Tornado', desc: '30 en una carrera', test: (s) => Object.entries(s.records).some(([k, r]) => k.startsWith('speed_') && r >= 30) },
  { id: 'mulstart', emoji: '✖️', name: 'A multiplicar', desc: 'Pasá la tabla del 5', test: (s) => (s.skills.mul2?.stars || 0) >= 2 },
  { id: 'tables', emoji: '🧙‍♀️', name: 'Maga de las tablas', desc: 'Pasá todas las tablas', test: (s) => (s.skills.mul9?.stars || 0) >= 2 },
  { id: 'balloons10', emoji: '🎈', name: 'Revientaglobos', desc: '10 globos en un juego', test: (s) => (s.records.balloons || 0) >= 10 },
  { id: 'dress', emoji: '👗', name: 'A la moda', desc: 'Comprale algo a Numi', test: (s) => Object.keys(s.owned || {}).length >= 1 },
  { id: 'boss1', emoji: '⚔️', name: 'Valiente', desc: 'Ganale a un jefe', test: (s) => Object.keys(s.bosses || {}).length >= 1 },
  { id: 'boss4', emoji: '🛡️', name: 'Heroína', desc: 'Ganale a los 4 jefes', test: (s) => Object.keys(s.bosses || {}).length >= 4 },
  { id: 'stickers10', emoji: '📒', name: 'Coleccionista', desc: 'Juntá 10 stickers distintos', test: (s) => Object.keys(s.stickers).length >= 10 },
  { id: 'legend', emoji: '🌟', name: '¡Legendaria!', desc: 'Conseguí un sticker legendario', test: (s) => STICKERS.some((k) => k.rarity === 'legend' && s.stickers[k.id]) },
  { id: 'lista2', emoji: '🎓', name: 'Lista para segundo', desc: 'Completá el pasaporte', test: (s) => [s.repaso?.actual, ...(s.repaso?.historial || [])].some((r) => r?.fin) },
];

// Tienda de Numi: cosas para ponerle, se pagan con estrellas.
export const OUTFITS = [
  { id: 'o_bow', slot: 'head', emoji: '🎀', name: 'Moño', cost: 20 },
  { id: 'o_flower', slot: 'head', emoji: '🌸', name: 'Flor', cost: 20 },
  { id: 'o_cap', slot: 'head', emoji: '🧢', name: 'Gorra', cost: 30 },
  { id: 'o_grad', slot: 'head', emoji: '🎓', name: 'Birrete', cost: 45 },
  { id: 'o_tophat', slot: 'head', emoji: '🎩', name: 'Galera', cost: 50 },
  { id: 'o_crown', slot: 'head', emoji: '👑', name: 'Corona', cost: 80 },
  { id: 'o_glasses', slot: 'face', emoji: '👓', name: 'Anteojos', cost: 25 },
  { id: 'o_sun', slot: 'face', emoji: '🕶️', name: 'Lentes de sol', cost: 40 },
  { id: 'o_balloon', slot: 'hand', emoji: '🎈', name: 'Globo', cost: 15 },
  { id: 'o_lolly', slot: 'hand', emoji: '🍭', name: 'Chupetín', cost: 20 },
  { id: 'o_wand', slot: 'hand', emoji: '🪄', name: 'Varita mágica', cost: 60 },
  { id: 'o_star', slot: 'hand', emoji: '⭐', name: 'Estrella', cost: 35 },
  { id: 'o_icecream', slot: 'hand', emoji: '🍦', name: 'Helado', cost: 25 },
  { id: 'o_heart', slot: 'hand', emoji: '💖', name: 'Corazón', cost: 30 },
];

// Misiones del día: cada día se eligen 3.
export const MISSIONS = [
  { id: 'lesson', emoji: '📘', text: 'Terminá 2 lecciones', key: 'lesson', goal: 2 },
  { id: 'balloons', emoji: '🎈', text: 'Jugá a los globos', key: 'balloons', goal: 1 },
  { id: 'combo', emoji: '🔥', text: 'Hacé una racha de 8', key: 'combo', goal: 8 },
  { id: 'table', emoji: '🔢', text: 'Practicá una tabla', key: 'table', goal: 1 },
  { id: 'speed', emoji: '⏱️', text: 'Hacé una carrera', key: 'speed', goal: 1 },
  { id: 'draw', emoji: '✏️', text: 'Respondé 5 con el lápiz', key: 'draw', goal: 5 },
  { id: 'problems', emoji: '💪', text: 'Resolvé 30 problemas', key: 'correct', goal: 30 },
  { id: 'magic', emoji: '✨', text: 'Hacé una práctica mágica', key: 'smart', goal: 1 },
];
export const MISSION_PRIZE = 10;

// Cosas que dice Numi en el inicio (curiosidades y ánimo).
export const NUMI_SAYS = [
  '¿Sabías que cualquier número por 0 da 0? ¡Es magia! 🪄',
  '¿Sabías que 9 × 9 = 81 y 8 + 1 = 9? ¡La tabla del 9 tiene trucos!',
  'Truco: para multiplicar por 10 le agregás un 0 al final. 7 × 10 = 70 🎉',
  '¿Sabías que 3 × 4 da lo mismo que 4 × 3? ¡Podés darla vuelta!',
  'Las abejas hacen sus casitas con forma de hexágono: ¡6 lados! 🐝',
  'Una araña tiene 8 patas. ¿Cuántas patas tienen 3 arañas? 🕷️',
  'Un pulpo tiene 8 brazos. ¡2 pulpos tienen 16! 🐙',
  'Si practicás un poquito cada día, ¡tu cerebro se pone más fuerte! 💪',
  'Equivocarse está bien: ¡así aprende el cerebro! 🧠',
  '¿Sabías que una semana tiene 7 días? ¡7 × 4 son casi un mes!',
  'La tabla del 5 siempre termina en 0 o en 5. ¡Fijate! ✋',
  'Duplicar es multiplicar por 2: 6 + 6 = 12 = 2 × 6 ✌️',
];
