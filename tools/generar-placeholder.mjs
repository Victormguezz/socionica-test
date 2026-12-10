// Completa data/preguntas.json con preguntas de RELLENO («Pregunta N», «Opción A»…) para las partes que aún no tienen banco real.
// - Conserva TODAS las preguntas reales (las que no llevan "relleno": true); borra y regenera solo las de relleno.
// - Solo rellena las divisiones especiales (16 × 18) de los tipos que no tengan ya 15 preguntas reales, y la parte general
//   únicamente si no hay ninguna pregunta general real.
// - Las preguntas de relleno llevan "relleno": true: la web muestra «Pregunta N» y «Opción A, B, C…» en ellas y avisa de que es
//   una versión de prueba. Sus efectos son sintéticos (tests/fixtures.mjs) y NO significan nada.
// Cuando todo el banco sea real no queda ninguna con "relleno" y el aviso desaparece.
//
// Uso: node tools/generar-placeholder.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { bancoSintetico } from '../tests/fixtures.mjs';

const ruta = new URL('../data/preguntas.json', import.meta.url);
const actual = JSON.parse(readFileSync(ruta, 'utf8')).preguntas ?? [];
const reales = actual.filter((q) => !q.relleno);
const LETRAS = 'ABCD';
const hayGeneralReal = reales.some((q) => q.parte === 'general');
const realesPorTipo = (c) => reales.filter((q) => q.parte === 'especial' && q.paraTipo === c).length;
const relleno = bancoSintetico()
  .filter((q) => (q.parte === 'general' ? !hayGeneralReal : realesPorTipo(q.paraTipo) < 15))
  .map((q) => {
    const base = { ...q, texto: 'Pregunta', relleno: true };
    if (q.tipo === 'choice') base.opciones = q.opciones.map((o, i) => ({ ...o, texto: `Opción ${LETRAS[i]}` }));
    return base;
  });
const preguntas = [...reales, ...relleno];
const salida = { _nota: 'Las preguntas con "relleno": true son de prueba (sin contenido real). Sustituirlas por el banco real (ver README).', preguntas };
writeFileSync(ruta, JSON.stringify(salida) + '\n');
const cuenta = (f) => preguntas.filter(f).length;
console.log(`Banco: ${preguntas.length} preguntas → reales ${reales.length} (${cuenta((q) => !q.relleno && q.parte === 'general')} generales), relleno ${relleno.length}.`);
