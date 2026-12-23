// Registro de intentos: cada respuesta queda guardada con su contexto.
// Sin DOM, para poder testearlo con Node. IndexedDB se recibe inyectable.
// Guardar nunca frena ni rompe el juego: si algo falla, se avisa en consola una vez.

import { diagnose, esApurada } from './diagnose.js';
import { SKILL } from './engine.js';
import { esPrimero } from './model.js';

export const MAXIMO = 10000;
const PROTEGIDOS = 20; // últimos primeros intentos de cada nivel que no se borran (M-08)
const BASE = 'numi';
const ALMACEN = 'intentos';

/**
 * El intento tal como se guarda (spec 01). given '' es "no respondió"
 * (un globo que se escapó): no hay respuesta que diagnosticar. En un problema de
 * opciones no se diagnostica: vale la etiqueta con la que se armó la opción.
 */
export function crearIntento({ problema, given, ms, kind, ses, hints = 0, revancha = false, gemelo = false, segunda = false, misread = false, ts = Date.now() }) {
  const texto = String(given ?? '');
  const ok = texto !== '' && Number(texto) === problema.answer;
  const errores = () => (problema.format === 'choice' && problema.etiquetas
    ? [problema.etiquetas[texto] ?? 'otro']
    : diagnose(problema, { given: texto })); // misread no cambia el diagnóstico (A-04)
  const tags = ok || texto === ''
    ? []
    : [...errores(), ...(esApurada(problema, ms) ? ['apurada'] : [])];
  return {
    ts, ses, kind,
    skill: problema.skill, op: problema.op, a: problema.a, b: problema.b,
    format: problema.format,
    given: texto,
    ok,
    ms: Math.round(ms),
    hints,
    try: revancha || gemelo || segunda ? 2 : 1,
    revancha,
    ...(gemelo ? { gemelo: true } : {}),
    tags,
    misread,
  };
}

// Id corto de una sesión de juego (una pantalla de juego abierta).
export const nuevaSesion = (rand = Math.random) => Math.floor(rand() * 36 ** 4).toString(36).padStart(4, '0');

const fallo = (name, message = name) => Object.assign(new Error(message), { name });

// Safari cierra o cuelga la conexión cuando la app vuelve de segundo plano.
const seCorto = (e) => ['InvalidStateError', 'UnknownError', 'TransactionInactiveError', 'AbortError', 'TimeoutError'].includes(e?.name)
  || /connection|closing|closed/i.test(e?.message || '');

const porFecha = (a, b) => a.ts - b.ts;

/**
 * Qué se borra cuando el registro está lleno: los que quedaron fuera de los últimos
 * `maximo` (por ts) y no están entre los últimos 20 primeros intentos de su nivel.
 * Pueden quedar más de `maximo`: los protegidos se suman. Devuelve posiciones de `intentos`.
 */
export function elegirABorrar(intentos, maximo = MAXIMO) {
  const nuevosPrimero = intentos.map((_, k) => k).sort((x, y) => porFecha(intentos[x], intentos[y])).reverse();
  const primeros = new Map(); // cuántos primeros intentos van de cada nivel
  const sobran = [];
  nuevosPrimero.forEach((k, lugar) => {
    const i = intentos[k];
    let protegido = false;
    if (Object.hasOwn(SKILL, i.skill) && esPrimero(i)) {
      const van = primeros.get(i.skill) || 0;
      primeros.set(i.skill, van + 1);
      protegido = van < PROTEGIDOS;
    }
    if (lugar >= maximo && !protegido) sobran.push(k);
  });
  return sobran;
}

// La lista sin lo que se borra, en el mismo orden en que vino.
export function podar(intentos, maximo = MAXIMO) {
  const fuera = new Set(elegirABorrar(intentos, maximo));
  return intentos.filter((_, k) => !fuera.has(k));
}

/**
 * agregar, reemplazar y borrar resuelven true o false; todos() resuelve la lista
 * en orden de ts, y leer() lo mismo pero con null si no se pudo leer.
 * Ninguna rechaza. Las operaciones se hacen de a una, en el orden en que se piden.
 * espera: milisegundos antes de dar por colgada una operación.
 * tanda: cuántos intentos nuevos se juntan antes de volver a podar. Podar lee todo el
 * registro, así que no se hace en cada respuesta: puede haber hasta `tanda` de más.
 */
export function crearRegistro({
  indexedDB, maximo = MAXIMO, tanda = Math.ceil(maximo / 20), espera = 5000, avisar = (...x) => console.warn(...x),
} = {}) {
  let umbral = maximo + tanda; // con cuántos guardados se poda
  let abierta = null; // promesa de la conexión
  let cola = Promise.resolve();
  let avisado = false;

  function abrir() {
    if (abierta) return abierta;
    const promesa = new Promise((bien, mal) => {
      const idb = indexedDB === undefined ? globalThis.indexedDB : indexedDB;
      if (!idb) { mal(fallo('NotSupportedError', 'No hay IndexedDB')); return; }
      const pedido = idb.open(BASE, 1);
      let vencido = false;
      const reloj = setTimeout(() => { vencido = true; mal(fallo('TimeoutError', 'IndexedDB no abre')); }, espera);
      pedido.onupgradeneeded = () => {
        const db = pedido.result;
        if (!db.objectStoreNames.contains(ALMACEN)) db.createObjectStore(ALMACEN, { autoIncrement: true });
      };
      pedido.onsuccess = () => {
        clearTimeout(reloj);
        const db = pedido.result;
        if (vencido) { db.close(); return; }
        const olvidar = () => { if (abierta === promesa) abierta = null; };
        db.onclose = olvidar;
        db.onversionchange = () => { db.close(); olvidar(); };
        bien(db);
      };
      pedido.onerror = () => { clearTimeout(reloj); mal(pedido.error || fallo('UnknownError')); };
    });
    abierta = promesa;
    promesa.catch(() => { if (abierta === promesa) abierta = null; });
    return promesa;
  }

  function soltar() {
    abierta?.then((db) => db.close()).catch(() => {});
    abierta = null;
  }

  // trabajo(almacen) hace los pedidos y devuelve cómo leer el resultado al terminar.
  function transaccion(db, modo, trabajo, limite) {
    return new Promise((bien, mal) => {
      const tx = db.transaction(ALMACEN, modo);
      let resultado = null;
      const reloj = setTimeout(() => {
        // Si ya no se puede abortar, quizá se guardó: no reintentar para no duplicar.
        let nombre = 'TimeoutError';
        tx.onabort = null;
        try { tx.abort(); } catch (e) { nombre = 'SinRespuesta'; }
        mal(fallo(nombre, 'IndexedDB no responde'));
      }, limite);
      tx.oncomplete = () => { clearTimeout(reloj); bien(resultado?.()); };
      tx.onabort = () => { clearTimeout(reloj); mal(tx.error || fallo('AbortError')); };
      try {
        resultado = trabajo(tx.objectStore(ALMACEN));
      } catch (e) {
        clearTimeout(reloj);
        mal(e);
        try { tx.abort(); } catch (e2) { /* ya estaba cerrada */ }
      }
    });
  }

  async function ejecutar(modo, trabajo, limite) {
    for (let vuelta = 1; ; vuelta++) {
      try {
        return await transaccion(await abrir(), modo, trabajo, limite);
      } catch (e) {
        if (vuelta > 1 || !seCorto(e)) throw e;
        soltar(); // reabrir una vez
      }
    }
  }

  function enCola(modo, trabajo, { siFalla, limite = espera }) {
    const tarea = cola.then(() => ejecutar(modo, trabajo, limite)).catch((e) => {
      if (!avisado) {
        avisado = true;
        avisar('No se pudo usar el registro de intentos', e);
      }
      return siFalla;
    });
    cola = tarea;
    return tarea;
  }

  const LARGA = espera * 6; // leer o escribir los 10.000 juntos tarda más

  const leer = () => enCola('readonly', (almacen) => {
    const pedido = almacen.getAll();
    return () => pedido.result.sort(porFecha);
  }, { siFalla: null, limite: LARGA });

  // Va en su propia transacción: si falla, la respuesta ya quedó guardada.
  const podarAlmacen = () => enCola('readwrite', (almacen) => {
    const claves = almacen.getAllKeys();
    const pedido = almacen.getAll(); // vienen en el mismo orden que las claves
    let quedan = null;
    pedido.onsuccess = () => {
      const fuera = elegirABorrar(pedido.result, maximo);
      fuera.forEach((k) => almacen.delete(claves.result[k]));
      quedan = pedido.result.length - fuera.length;
    };
    return () => { umbral = quedan + tanda; };
  }, { limite: LARGA });

  function agregar(intento) {
    let guardados = 0;
    const tarea = enCola('readwrite', (almacen) => {
      almacen.add(intento);
      const cuantos = almacen.count();
      cuantos.onsuccess = () => { guardados = cuantos.result; };
      return () => true;
    }, { siFalla: false });
    // Se encola antes de que siga quien espera, así lo próximo ya ve el registro podado.
    return tarea.then((bien) => {
      if (bien && guardados >= umbral) {
        umbral = guardados + tanda; // si la poda falla, no se reintenta en cada respuesta
        podarAlmacen();
      }
      return bien;
    });
  }

  return {
    agregar,

    leer,
    todos: async () => (await leer()) || [],

    reemplazar: (lista) => enCola('readwrite', (almacen) => {
      const quedan = podar(lista.slice().sort(porFecha), maximo);
      almacen.clear();
      quedan.forEach((i) => almacen.add(i));
      return () => { umbral = quedan.length + tanda; return true; };
    }, { siFalla: false, limite: LARGA }),

    borrar: () => enCola('readwrite', (almacen) => {
      almacen.clear();
      return () => { umbral = maximo + tanda; return true; };
    }, { siFalla: false }),
  };
}

export const registro = crearRegistro();

// Lo que usa el juego: arma el intento y lo manda a guardar sin esperar.
export function anotar(datos) {
  try {
    registro.agregar(crearIntento(datos));
  } catch (e) {
    console.warn('No se pudo registrar el intento', e);
  }
}
