// Prueba de robustez del motor: miles de partidas con respondientes de todo tipo y comprobación de invariantes.
// Uso: node tools/fuzz.mjs [--n 3000]
import { readFileSync } from 'node:fs';
import { Motor } from '../js/engine.js';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const tipos = leer('../data/tipos.json'); const config = leer('../data/config.json'); const preguntas = leer('../data/preguntas.json').preguntas;
const iN = process.argv.indexOf('--n'); const N = iN > 0 ? +process.argv[iN + 1] : 3000;
let semilla = 12345; const rnd = () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
const fallos = []; const estad = { n: [], rutas: {}, reub: [0, 0, 0, 0, 0, 0], rebote: 0, tope: 0 };
const fallo = (m, ctx) => { if (fallos.length < 25) fallos.push(`${m} ${ctx}`); };

function jugar(i) {
  const modo = ['aleatorio', 'primera', 'ultima', 'neutra', 'sesgado', 'sesgado', 'sesgado'][i % 7];
  const m = new Motor({ tipos, preguntas, config, semilla: 1000 + i });
  const real = Math.floor(rnd() * 16);
  const vistos = new Set(); let q; let n = 0; let guardado = null; const corte = Math.floor(rnd() * 60);
  const ctx = `[#${i} ${modo}]`;
  while ((q = m.siguiente())) {
    if (vistos.has(q.id)) fallo('pregunta repetida', `${ctx} ${q.id}`);
    vistos.add(q.id);
    if (q.numero !== n + 1) fallo('numeración', `${ctx} ${q.numero}≠${n + 1}`);
    if (!(q.total >= q.numero)) fallo('total < numero', `${ctx} ${q.numero}/${q.total}`);
    let v;
    if (q.tipo === 'likert') v = 1 + Math.floor(rnd() * 5);
    else {
      const k = q.opc.length;
      const neutra = q.opc.findIndex((o) => o.neutra);
      if (modo === 'aleatorio') v = Math.floor(rnd() * k);
      else if (modo === 'primera') v = 0;
      else if (modo === 'ultima') v = k - 1;
      else if (modo === 'neutra') v = neutra >= 0 ? neutra : 0;
      else { let b = -1; let bs = -Infinity; q.opc.forEach((o, j) => { const s = (o.neutra ? -1 : o.d[real]) + (modo === 'sesgado' ? 3 * rnd() : 0); if (s > bs) { bs = s; b = j; } }); v = b; }
    }
    m.responder(v); n++;
    if (m.n !== n) fallo('m.n desincronizado', ctx);
    if (n === corte) guardado = m.guardar();
    if (n > config.maximoTotal + (config.desempate?.maximo ?? 0) + 5) { fallo('no termina', ctx); break; }
  }
  if (!m.finalizado) fallo('no finalizó', ctx);
  if (n > config.maximoTotal + (config.desempate?.maximo ?? 0)) fallo('supera el máximo', `${ctx} n=${n}`);
  if (n < config.partes.general + 8) fallo('termina demasiado pronto', `${ctx} n=${n}`);
  const p = m.probabilidades(); const sp = p.reduce((a, b) => a + b, 0);
  if (Math.abs(sp - 1) > 1e-9 || p.some((x) => !(x >= 0) || Number.isNaN(x))) fallo('probabilidades inválidas', ctx);
  let r;
  try { r = m.resultado(); } catch (e) { fallo('resultado lanza', `${ctx} ${e.message}`); return; }
  if (r.tipos[0].codigo !== r.ganador.codigo) fallo('la primera fila de tipos no es el ganador', ctx);
  if (r.ganador.empate) estad.empates = (estad.empates ?? 0) + 1;
  if (!r.ganador?.codigo || r.ganador.codigo.length !== 3) fallo('ganador inválido', ctx);
  const s = r.subtipo; if (!s || !s.principal) fallo('subtipo inválido', ctx);
  const sub = JSON.stringify(r.subtipo);
  if (/NaN|null|undefined/.test(sub)) fallo('subtipo con NaN/null', `${ctx} ${sub.slice(0, 80)}`);
  if (!Array.isArray(r.ranking) && !Array.isArray(r.ranking32)) { /* estructura opcional */ }
  // guardar/cargar: reproduce el mismo estado final
  const g = m.guardar(); const m2 = new Motor({ tipos, preguntas, config, semilla: 1 });
  if (!m2.cargar(g)) fallo('cargar falla', ctx);
  else if (!m2.finalizado || m2.n !== m.n || m2.resultado().ganador.codigo !== r.ganador.codigo || m2.ruta !== m.ruta || m2.reubicaciones !== m.reubicaciones) fallo('cargar no reproduce', ctx);
  // recarga a mitad de partida
  if (guardado) { const m3 = new Motor({ tipos, preguntas, config, semilla: 1 }); if (!m3.cargar(guardado)) fallo('cargar parcial falla', ctx); else if (m3.n !== corte) fallo('cargar parcial n', ctx); }
  estad.n.push(n); estad.rutas[m.ruta] = (estad.rutas[m.ruta] ?? 0) + 1; estad.reub[m.reubicaciones]++; if (m.sondeoGastado > (config.corteTemprano?.presupuesto ?? 16) || m.reubExtra > 1) fallo('presupuesto de sondeo excedido', ctx); if (n >= config.maximoTotal + (config.desempate?.maximo ?? 0)) estad.tope++;
}
for (let i = 0; i < N; i++) jugar(i);
const media = estad.n.reduce((a, b) => a + b, 0) / estad.n.length;
console.log(`Partidas: ${N} | preguntas media ${media.toFixed(1)} mín ${Math.min(...estad.n)} máx ${Math.max(...estad.n)} | rutas ${JSON.stringify(estad.rutas)} | reubicaciones [0..5] = ${JSON.stringify(estad.reub)} | en el tope ${estad.tope} | subtipo empatado ${(((estad.empates ?? 0) / N) * 100).toFixed(1)}%`);
if (fallos.length) { console.log(`\n${fallos.length}${fallos.length >= 25 ? '+' : ''} FALLO(S):`); fallos.forEach((f) => console.log(' ✗', f)); process.exit(1); }
console.log('Sin fallos de invariantes.');
