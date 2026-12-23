// Lo mínimo de las cuentas que comparten el motor y el diagnóstico, sin depender de
// ninguno: engine.js importa diagnose.js, así que diagnose.js no puede importar
// engine.js.

export function compute(op, a, b) {
  switch (op) {
    case 'add': return a + b;
    case 'sub': return a - b;
    case 'mul': return a * b;
    case 'div': return a / b;
  }
}

// Niveles de las familias suma-llevando y resta-prestando: van siempre en columna, para
// que la cajita de lo que se lleva esté a la vista. La lista se repite acá porque este
// módulo no puede leer SKILLS; un test la compara con las familias del motor.
export const SIEMPRE_EN_COLUMNA = ['add5c', 'add6', 'add6b', 'add6c', 'sub6', 'sub7'];

// ¿La cuenta se escribe en columna? Es la única regla: la usan la pantalla, las
// explicaciones y el diagnóstico.
export function enColumna({ op, a, b, skill, format }) {
  if (format === 'missing') return false;
  if (op === 'mul') return Math.max(a, b) >= 11;
  if (op !== 'add' && op !== 'sub') return false;
  return SIEMPRE_EN_COLUMNA.includes(skill) || Math.min(a, b) >= 10 || Math.max(a, b) >= 20;
}

// Tiempo objetivo (segundos) de cada nivel: es el `target` de SKILLS.
export const OBJETIVOS = {
  add1: 3, add2: 4, add3: 5, add4: 6, add5: 8, add5c: 8, add6: 10, add6b: 10, add6c: 12, add7: 14,
  sub1: 3, sub2: 4, sub3: 6, sub4: 7, sub5: 9, sub6: 12, sub7: 16,
  mul1: 4, mul2: 4, mul3: 5, mul4: 5, mul5: 5, mul6: 5, mul7: 5, mul8: 5, mul9: 4, mul10: 14,
  div1: 5, div2: 6, div3: 6, div4: 6,
};
