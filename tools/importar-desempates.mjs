// Importa las 4 preguntas globales de desempate (una por cuarteto) a data/preguntas.json.
// Fuente: docs/fuentes-gemini/desempate-accesibles.json (texto en lenguaje llano; los pesos son fijos, no se escriben a mano).
// Uso: node tools/importar-desempates.mjs [--simular]      (npm run desempates)
//   Sin el archivo fuente no hace nada: las preguntas de desempate quedan fuera del banco y el mecanismo del motor, inactivo.
//
// Formato de la fuente: { "EN": { "enunciado": "…", "opciones": ["A", "B", "C", "D"] }, "ES": …, "IN": …, "IS": … }
//   El orden de las opciones es el de los tipos del cuarteto:
//     EN (extrovertidos intuitivos):  EIE, LIE, IEE, ILE      ES (extrovertidos sensoriales): ESE, LSE, SEE, SLE
//     IN (introvertidos intuitivos):  IEI, ILI, EII, LII      IS (introvertidos sensoriales): SEI, SLI, ESI, LSI
//   Cada opción puntúa +2.5 a su tipo y −1.5 a los otros tres. Sin opción neutra: toda respuesta aporta evidencia.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buscarJerga } from './jerga.mjs';

const RUTA_BANCO = new URL('../data/preguntas.json', import.meta.url);
const RUTA_FUENTE = new URL('../docs/fuentes-gemini/desempate-accesibles.json', import.meta.url);
export const CUARTETOS = {
  EN: { id: 'Q_DESEMPATE_NE_EXT', tipos: ['EIE', 'LIE', 'IEE', 'ILE'], nota: 'Cuarteto intuitivo extrovertido: separa a los cuatro tipos que comparten extroversión e intuición.' },
  ES: { id: 'Q_DESEMPATE_SE_EXT', tipos: ['ESE', 'LSE', 'SEE', 'SLE'], nota: 'Cuarteto sensorial extrovertido: separa a los cuatro tipos que comparten extroversión y sensación.' },
  IN: { id: 'Q_DESEMPATE_NI_INT', tipos: ['IEI', 'ILI', 'EII', 'LII'], nota: 'Cuarteto intuitivo introvertido: separa a los cuatro tipos que comparten introversión e intuición.' },
  IS: { id: 'Q_DESEMPATE_SI_INT', tipos: ['SEI', 'SLI', 'ESI', 'LSI'], nota: 'Cuarteto sensorial introvertido: separa a los cuatro tipos que comparten introversión y sensación.' },
};
const palabras = (t) => t.trim().split(/\s+/).length;

/** Construye las 4 preguntas a partir de la fuente. Devuelve {preguntas, errores}. */
export function construirDesempates(fuente) {
  const errores = [];
  const preguntas = [];
  for (const [c, def] of Object.entries(CUARTETOS)) {
    const f = fuente[c];
    if (!f) { errores.push(`falta el cuarteto ${c}`); continue; }
    if (typeof f.enunciado !== 'string' || !f.enunciado.trim()) errores.push(`${c}: falta el enunciado`);
    if (!Array.isArray(f.opciones) || f.opciones.length !== 4) { errores.push(`${c}: deben ser 4 opciones (una por tipo del cuarteto)`); continue; }
    for (const t of [f.enunciado, ...f.opciones]) {
      const j = buscarJerga(t);
      if (j) errores.push(`${c}: jerga «${j.palabra}» en «…${j.contexto}…»`);
    }
    f.opciones.forEach((o, i) => {
      if (palabras(o) > 40) errores.push(`${c} ${'ABCD'[i]}: ${palabras(o)} palabras (máximo 40)`);
      if (/^(Ninguna de las anteriores|No noto|Depende)/.test(o.trim())) errores.push(`${c} ${'ABCD'[i]}: los desempates no llevan opción neutra`);
    });
    preguntas.push({
      id: def.id, parte: 'desempate', cuarteto: c, tipos: def.tipos, tipo: 'choice', tema: 'Desempate de cuarteto',
      texto: f.enunciado.trim(),
      opciones: f.opciones.map((texto, i) => ({
        texto: texto.trim(),
        efectos: { tipos: Object.fromEntries(def.tipos.map((t, k) => [t, k === i ? 2.5 : -1.5])) },
      })),
      nota: def.nota,
    });
  }
  return { preguntas, errores };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const simular = process.argv.includes('--simular');
  if (!existsSync(RUTA_FUENTE)) { console.log('No existe docs/fuentes-gemini/desempate-accesibles.json: los desempates quedan fuera del banco (mecanismo inactivo).'); process.exit(0); }
  const { preguntas, errores } = construirDesempates(JSON.parse(readFileSync(RUTA_FUENTE, 'utf8')));
  if (errores.length) { console.error(`Desempates con errores:\n  ${errores.join('\n  ')}`); process.exit(1); }
  const banco = JSON.parse(readFileSync(RUTA_BANCO, 'utf8'));
  const resto = banco.preguntas.filter((q) => q.parte !== 'desempate');
  banco.preguntas = [...resto, ...preguntas];
  console.log(`${preguntas.length} desempates + ${resto.length} del resto = ${banco.preguntas.length} preguntas`);
  if (!simular) { writeFileSync(RUTA_BANCO, JSON.stringify(banco) + '\n'); console.log('data/preguntas.json actualizado.'); }
}
