// Calibración del algoritmo con respondientes sintéticos «realistas» (solo lectura: no escribe nada).
// Uso: node tools/calibrar.mjs [--parte 1|todo] [--n 30] [--banco ruta] [--set clave=valor,clave.sub=valor] [--barrer]
//   --parte 1   mide el estado al cerrar la Parte 1 (25 generales + posible desempate global).
//   --parte todo   recorre el test completo (para calibrar la Parte 2 / 3 cuando estén los módulos nuevos).
//   --set       sobreescribe valores de config en memoria (p. ej. temperatura=3,desempate.banda=3).
//   --barrer    barrido de los parámetros que influyen en la parte medida y tabla comparativa.
// Un respondiente real no elige siempre la opción de mayor afinidad: se modela con (1) ruido en la elección,
// (2) confusión sistemática con un tipo del mismo cuarteto (E/I y N/S) durante una fracción de las preguntas
// y (3) uso ocasional de «ninguna de las anteriores». Los perfiles son orientativos: se recalibra con personas reales.
import { readFileSync } from 'node:fs';
import { Motor, softmax } from '../js/engine.js';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const tiene = (k) => process.argv.includes(`--${k}`);
const tipos = leer('../data/tipos.json');
const configBase = leer('../data/config.json');
const preguntas = (arg('banco', null) ? JSON.parse(readFileSync(arg('banco'), 'utf8')) : leer('../data/preguntas.json')).preguntas;
const parte = arg('parte', '1');
const N = +arg('n', 30);

function aplicar(cfg, sets) {
  const c = structuredClone(cfg);
  for (const par of (sets ?? '').split(',').filter(Boolean)) {
    const [k, v] = par.split('=');
    const ruta = k.split('.');
    let o = c;
    for (const p of ruta.slice(0, -1)) o = o[p] ??= {};
    o[ruta.at(-1)] = Number.isNaN(+v) ? v : +v;
  }
  return c;
}

// ---- perfiles de respondiente (de más fiable a más ruidoso)
export const PERFILES = [
  { nombre: 'muy fiable', ruido: 1.0, lambda: 0.00, escape: 0.03 },
  { nombre: 'fiable', ruido: 1.5, lambda: 0.12, escape: 0.05 },
  { nombre: 'realista', ruido: 2.0, lambda: 0.25, escape: 0.07 },
  { nombre: 'confuso', ruido: 2.5, lambda: 0.38, escape: 0.10 },
  { nombre: 'muy confuso', ruido: 3.0, lambda: 0.50, escape: 0.12 },
];

let semilla = 987654321;
const rnd = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

function elegir(q, i, p, confunde, sub, codReal) {
  const neutra = q.opc.findIndex((o) => o.neutra);
  if (neutra >= 0 && rnd() < p.escape) return neutra;
  const j = confunde !== null && rnd() < p.lambda ? confunde : i;
  let mejor = -1; let mejorS = -Infinity;
  q.opc.forEach((o, k) => {
    if (o.neutra) return; // el escape solo se usa por la tasa de escape
    const s = o.d[j] + p.ruido * gauss() + (o.leanTipos?.[codReal] ? 2 * Math.sign(o.leanTipos[codReal]) * sub : 0); // prefiere la opción de su subtipo
    if (s > mejorS) { mejorS = s; mejor = k; }
  });
  return mejor >= 0 ? mejor : neutra;
}

function correr(config, real, p, sem) {
  const m = new Motor({ tipos, preguntas, config, semilla: sem });
  const i = m.modelo.indice[real];
  const cuarteto = m.modelo.tipos.map((_, k) => k).filter((k) => k !== i && m.modelo.tipos[k].dic.slice(0, 2).join('') === m.modelo.tipos[i].dic.slice(0, 2).join(''));
  const confunde = cuarteto.length ? cuarteto[Math.floor(rnd() * cuarteto.length)] : null;
  const sub = rnd() < 0.5 ? -1 : 1; // -1 = subtipo Base, +1 = Creativa
  let q; let foto = null;
  while ((q = m.siguiente())) {
    if (parte === '1' && q.fase !== 'general' && q.fase !== 'desempate') { foto = [...m.puntajes]; break; }
    if (q.tipo === 'likert') m.responder(3); else m.responder(elegir(q, i, p, confunde, sub, real));
  }
  const modelo = m.modelo;
  const info = { i, foto: foto ?? [...m.puntajes], cuarteto: modelo.tipos.map((t) => t.dic.slice(0, 2).join('')), desemp: Object.keys(m.desempates).length > 0, n: m.n, ruta: m.ruta, reubicaciones: m.reubicaciones, parte3: m.extraTipo !== null };
  if (parte !== '1') {
    const r = m.resultado();
    info.ganador = modelo.indice[r.ganador.codigo];
    info.subOk = r.ganador.codigo === real ? r.subtipo.principal === modelo.tipos[i].posiciones[sub > 0 ? 1 : 0] : null;
  }
  return info; // se descarta el motor para no acumular memoria
}

function medir(config, perfil, nPorTipo) {
  semilla = 987654321; // mismos respondientes para cada configuración: las comparaciones son pareadas
  const runs = [];
  for (const t of tipos.tipos) for (let k = 0; k < nPorTipo; k++) runs.push(correr(config, t.codigo, perfil, 1000 + k));
  const rank = (r) => r.foto.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  const top1 = runs.filter((r) => rank(r)[0] === r.i).length / runs.length;
  const top3 = runs.filter((r) => rank(r).slice(0, 3).includes(r.i)).length / runs.length;
  const cuartOk = runs.filter((r) => r.cuarteto[rank(r)[0]] === r.cuarteto[r.i]).length / runs.length;
  const T = config.temperatura;
  let ll = 0; let conf = 0;
  for (const r of runs) { const pr = softmax(r.foto, T); ll -= Math.log(Math.max(pr[r.i], 1e-9)); conf += Math.max(...pr); }
  const res = { top1, top3, cuartOk, logLoss: ll / runs.length, conf: conf / runs.length, T };
  if (parte !== '1') {
    res.final = runs.filter((r) => r.ganador === r.i).length / runs.length;
    const conTipo = runs.filter((r) => r.subOk !== null && r.subOk !== undefined);
    res.sub = conTipo.filter((r) => r.subOk).length / Math.max(conTipo.length, 1);
    res.largo = runs.reduce((a, r) => a + r.n, 0) / runs.length;
    res.maxLargo = Math.max(...runs.map((r) => r.n));
    res.parte3 = runs.filter((r) => r.parte3).length / runs.length;
    res.rol = runs.filter((r) => r.reubicaciones > 0).length / runs.length;
    res.vuelta = runs.filter((r) => r.ruta === 'vuelta').length / runs.length;
    res.duda = runs.filter((r) => r.ruta === 'duda').length / runs.length;
  }
  res.desempate = runs.filter((r) => r.desemp).length / runs.length;
  return res;
}

const pct = (x) => `${(x * 100).toFixed(1)}%`.padStart(6);
function fila(nombre, r) {
  let s = `${nombre.padEnd(14)} top1 ${pct(r.top1)} top3 ${pct(r.top3)} cuarteto ${pct(r.cuartOk)} | conf ${pct(r.conf)} logloss ${r.logLoss.toFixed(3)} | desempate ${pct(r.desempate)}`;
  if (r.final !== undefined) s += ` | final ${pct(r.final)} subtipo ${pct(r.sub)} largo ${r.largo.toFixed(1)} (máx ${r.maxLargo}) P3 ${pct(r.parte3)} rol ${pct(r.rol)} vuelta ${pct(r.vuelta)} duda ${pct(r.duda)}`;
  return s;
}

const config = aplicar(configBase, arg('set', ''));
console.log(`Banco: ${arg('banco', 'data/preguntas.json')} (${preguntas.length} preguntas) | medida: ${parte === '1' ? 'cierre de la Parte 1' : 'test completo'} | ${N} respondientes por tipo\n`);

if (!tiene('barrer')) {
  for (const p of PERFILES) console.log(fila(p.nombre, medir(config, p, N)));
} else {
  const perfilesClave = PERFILES.filter((p) => ['fiable', 'realista', 'confuso'].includes(p.nombre));
  const rejillas = parte === '1'
    ? [['temperatura', [1, 1.5, 2, 3, 4, 5, 6, 8]]]
    : [['temperatura', [2, 3, 4, 6]], ['pesoEspecial', [0.6, 0.8, 1, 1.25, 1.5]], ['umbralConfianza', [0.4, 0.5, 0.55, 0.65, 0.75]], ['margenMinimo', [0.1, 0.2, 0.3, 0.4]], ['corteTemprano.margen', [1, 1.5, 2, 3, 4]], ['temperaturaSubtipo', [1, 2, 3, 4]]];
  for (const [clave, valores] of rejillas) {
    console.log(`\n== ${clave} ==`);
    for (const v of valores) {
      const c = aplicar(config, `${clave}=${v}`);
      for (const p of perfilesClave) console.log(fila(`${v} / ${p.nombre}`, medir(c, p, Math.max(10, Math.floor(N / 2)))));
    }
  }
}
