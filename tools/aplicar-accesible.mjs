// Aplica la reescritura accesible (Gemini Notebook) a los módulos de docs/fuentes-gemini/modulos-20/<TIPO>.md.
// Sustituye SOLO el enunciado (P:) y el texto de las opciones (A)…E)). Las líneas M: (pesos) NO se tocan.
// Fuente: docs/fuentes-gemini/gamma-accesible/<TIPO>.md (## NN, P:, A)…, W: pesos tal como los dio Gemini).
// Verifica que W (Gemini) coincida con M (banco) tras normalizar; si no coincide, aborta sin escribir.
// Uso: node tools/aplicar-accesible.mjs ESI ILI LIE SEE        (sin --escribir solo informa)
//      node tools/aplicar-accesible.mjs --escribir ESI ILI LIE SEE
import { readFileSync, writeFileSync } from 'node:fs';

const DIR_FUENTE = new URL('../docs/fuentes-gemini/gamma-accesible/', import.meta.url);
const DIR_MODULOS = new URL('../docs/fuentes-gemini/modulos-20/', import.meta.url);
const args = process.argv.slice(2);
const escribir = args.includes('--escribir');
const tipos = args.filter((a) => !a.startsWith('--'));
if (!tipos.length) { console.error('Indica los tipos, p. ej. ESI ILI LIE SEE'); process.exit(1); }

const normPesos = (s) => s.replace(/−/g, '-').replace(/\s+/g, ' ').trim();
const trocear = (texto) => {
  const out = {};
  let cur = null;
  for (const l of texto.split('\n')) {
    let m;
    if ((m = l.match(/^##\s*(\d+)\b/))) { cur = { orden: +m[1], P: '', op: {}, extra: [] }; out[cur.orden] = cur; continue; }
    if (!cur) continue;
    if ((m = l.match(/^P:\s*(.+)$/))) cur.P = m[1].trim();
    else if ((m = l.match(/^([A-E])\)\s*(.+)$/))) cur.op[m[1]] = m[2].trim();
    else if ((m = l.match(/^[MW]:\s*(.+)$/))) cur[l[0]] = normPesos(m[1]);
  }
  return out;
};

let errores = 0;
const resultados = [];
for (const tipo of tipos) {
  const fuente = trocear(readFileSync(new URL(`${tipo}.md`, DIR_FUENTE), 'utf8'));
  const rutaMod = new URL(`${tipo}.md`, DIR_MODULOS);
  const lineas = readFileSync(rutaMod, 'utf8').split('\n');
  const salida = [];
  let n = null, cambios = 0, preguntas = 0;
  const viejo = trocear(readFileSync(rutaMod, 'utf8'));
  for (const l of lineas) {
    let m;
    if ((m = l.match(/^##\s*(\d+)\s*\|/))) {
      n = +m[1]; preguntas++;
      const f = fuente[n], v = viejo[n];
      if (!f) { console.error(`${tipo} P${n}: falta en la fuente accesible`); errores++; }
      else {
        const letrasF = Object.keys(f.op).join(''), letrasV = Object.keys(v.op).join('');
        if (letrasF !== letrasV) { console.error(`${tipo} P${n}: letras distintas (${letrasF} vs ${letrasV})`); errores++; }
        // los pesos de Gemini deben coincidir con los del banco (M:)
        const wF = (f.W ?? '').replace(/\(escape\)/g, '').trim(), wV = v.M ?? '';
        if (wF !== wV) { console.error(`${tipo} P${n}: pesos distintos\n   Gemini: ${wF}\n   banco:  ${wV}`); errores++; }
      }
      salida.push(l); continue;
    }
    if (n !== null && fuente[n]) {
      const f = fuente[n];
      if ((m = l.match(/^P:\s*(.+)$/))) { if (m[1].trim() !== f.P) cambios++; salida.push(`P: ${f.P}`); continue; }
      if ((m = l.match(/^([A-E])\)\s*(.+)$/))) {
        const nuevo = f.op[m[1]];
        if (nuevo === undefined) { salida.push(l); continue; }
        if (m[2].trim() !== nuevo) cambios++;
        salida.push(`${m[1]}) ${nuevo}`); continue;
      }
    }
    salida.push(l);
  }
  resultados.push({ tipo, preguntas, cambios, ruta: rutaMod, texto: salida.join('\n') });
}
for (const r of resultados) console.log(`${r.tipo}: ${r.preguntas} preguntas, ${r.cambios} textos cambiados`);
if (errores) { console.error(`\n${errores} error(es): no se escribe nada.`); process.exit(1); }
if (escribir) { for (const r of resultados) writeFileSync(r.ruta, r.texto); console.log('Escrito.'); }
else console.log('(sin --escribir: no se modificó nada)');
