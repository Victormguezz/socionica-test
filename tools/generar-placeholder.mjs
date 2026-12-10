// Escribe data/preguntas.json con un banco de RELLENO: sin contenido real, solo para ver la estructura de la web.
// Los textos son genéricos («Pregunta», «Opción A»…) y están marcados con "_placeholder": true; con esa marca la web
// muestra «Pregunta N» y «Opción A, B, C» y avisa de que es una versión de prueba. Los efectos son sintéticos
// (los mismos de tests/fixtures.mjs) para que el recorrido de 35 o 50 preguntas funcione, pero NO significan nada.
// Para publicar de verdad: sustituye data/preguntas.json por el banco real (sin la marca) y ejecuta npm run validar.
//
// Uso: node tools/generar-placeholder.mjs
import { writeFileSync } from 'node:fs';
import { bancoSintetico } from '../tests/fixtures.mjs';

const LETRAS = 'ABCD';
const preguntas = bancoSintetico().map((q) => {
  const base = { ...q, texto: 'Pregunta' };
  if (q.tipo === 'choice') base.opciones = q.opciones.map((o, i) => ({ ...o, texto: `Opción ${LETRAS[i]}` }));
  return base;
});
const salida = { _placeholder: true, _nota: 'BANCO DE RELLENO: sin contenido real. Sustituir por el banco real (ver README).', preguntas };
writeFileSync(new URL('../data/preguntas.json', import.meta.url), JSON.stringify(salida) + '\n');
const general = preguntas.filter((q) => q.parte === 'general').length;
console.log(`Escritas ${preguntas.length} preguntas de relleno (${general} generales y ${preguntas.length - general} especiales: 16 divisiones).`);
