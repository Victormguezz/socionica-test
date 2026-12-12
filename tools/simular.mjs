// Simula respondientes sintéticos para medir precisión, longitud (36 a 54), recorridos y calibración del Softmax.
// Uso: node tools/simular.mjs [--ruido 2] [--n 20] [--temps 1,2,3,4] [--banco ruta/preguntas.json]
// Sin --banco usa data/preguntas.json si tiene preguntas y, si no, el banco sintético de tests/fixtures.mjs.
// OJO: respondientes sintéticos ≠ personas. Recalibra con tu banco real y, mejor, con respuestas humanas.
import { readFileSync } from 'node:fs';
import { Motor, softmax } from '../js/engine.js';
import { bancoSintetico } from '../tests/fixtures.mjs';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const tipos = leer('../data/tipos.json'); const config = leer('../data/config.json');
const rutaBanco = arg('banco', null);
let preguntas = rutaBanco ? JSON.parse(readFileSync(rutaBanco, 'utf8')).preguntas : leer('../data/preguntas.json').preguntas;
let origen = rutaBanco ?? 'data/preguntas.json';
if (!preguntas.length) { preguntas = bancoSintetico(); origen = 'banco SINTÉTICO de pruebas (data/preguntas.json está vacío)'; }
const ruido = +arg('ruido', 2); const N = +arg('n', 20); const temps = arg('temps', '1,1.5,2,3,4,6').split(',').map(Number);

let s = 12345; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

function correr(real, acentuaCreativa, semilla) {
  const m = new Motor({ tipos, preguntas, config, semilla });
  const i = m.modelo.indice[real];
  const acento = m.modelo.tipos[i].posiciones[acentuaCreativa ? 1 : 0];
  const bono = (e) => 0.8 * (e.ime[acento] ?? 0);
  let q;
  while ((q = m.siguiente())) {
    if (q.tipo === 'likert') m.responder(Math.max(1, Math.min(5, Math.round(3 + 2 * Math.tanh(q.d[i] + bono(q) + ruido * gauss() * 0.7)))));
    else { const sc = q.opc.map((o) => o.d[i] + bono(o) + ruido * gauss() * 0.7); m.responder(sc.indexOf(Math.max(...sc))); }
  }
  return { m, i, acentuaCreativa };
}
const runs = [];
for (const t of tipos.tipos) for (let k = 0; k < N; k++) runs.push(correr(t.codigo, k % 2 === 1, k + 1));
const ok = (r) => r.m.resultado().ganador.codigo === r.m.modelo.tipos[r.i].codigo;
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const acierto = runs.filter(ok).length / runs.length;
const top3 = runs.filter((r) => r.m.ranking().slice(0, 3).includes(r.i)).length / runs.length;
const aciertosTipo = runs.filter(ok);
const sub = aciertosTipo.filter((r) => r.m.resultado().subtipo.principal === r.m.modelo.tipos[r.i].posiciones[r.acentuaCreativa ? 1 : 0]).length / Math.max(aciertosTipo.length, 1);
const largos = runs.map((r) => r.m.n);
console.log(`Banco: ${origen}\nRespondientes: ${runs.length} (ruido ${ruido})`);
console.log(`Acierto top-1: ${pct(acierto)} | top-3: ${pct(top3)} | subtipo (si el tipo acierta): ${pct(sub)}`);
const pcRuta = (r) => pct(runs.filter((x) => x.m.ruta === r).length / runs.length);
console.log(`Longitud: media ${(largos.reduce((a, b) => a + b, 0) / largos.length).toFixed(1)}, mín ${Math.min(...largos)}, máx ${Math.max(...largos)} | sin Parte 3: ${pct(runs.filter((r) => !r.m.extraTipo && r.m.extraTipo !== 0).length / runs.length)}, con Parte 3: ${pct(runs.filter((r) => r.m.extraTipo !== null).length / runs.length)}, con desempate global: ${pct(runs.filter((r) => Object.keys(r.m.desempates).length).length / runs.length)}`);
console.log(`Tras la prueba de contraste: confirmado ${pcRuta('confirmado')}, vuelta ${pcRuta('vuelta')}, duda ${pcRuta('duda')}, con reubicaciones ${pct(runs.filter((x) => x.m.reubicaciones > 0).length / runs.length)} | la Parte 1 ya acertaba el tipo: ${pct(runs.filter((r) => r.m.hitos[0].top[0].codigo === r.m.modelo.tipos[r.i].codigo).length / runs.length)}`);
console.log(`Anti-espejo: evaluado ${pct(runs.filter((r) => r.m.espejo?.evaluado).length / runs.length)}, aplicado ${pct(runs.filter((r) => r.m.espejo?.aplicado).length / runs.length)}, cambió de tipo ${pct(runs.filter((r) => r.m.espejo?.cambiado).length / runs.length)}`);
console.log('\nCalibración del Softmax (menor log-loss = mejor; confianza ≈ acierto = honesto):');
for (const T of temps) {
  let ll = 0; let conf = 0;
  for (const r of runs) { const p = softmax(r.m.puntajes, T); ll -= Math.log(Math.max(p[r.i], 1e-9)); conf += Math.max(...p); }
  console.log(`  T=${String(T).padEnd(4)} log-loss=${(ll / runs.length).toFixed(3)}  confianza media=${pct(conf / runs.length)}  (acierto real ${pct(acierto)})`);
}
