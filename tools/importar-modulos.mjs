// Importa los módulos especiales de 22 preguntas (uno por sociotipo) a data/preguntas.json.
// Fuentes: docs/fuentes-gemini/modulos-20/<TIPO>.md (texto ya limpio de etiquetas técnicas y citas).
// Uso: node tools/importar-modulos.mjs [--simular] [--salida ruta.json] [--parcial]
//   Sin --parcial exige los 16 módulos y sustituye TODAS las divisiones especiales antiguas.
//   --salida escribe en otro archivo (para probar sin tocar data/preguntas.json). --simular no escribe nada.
//
// Formato de cada archivo:
//   # ESI
//   ## 01 | 1                  (número de pregunta | bloque)
//   P: enunciado
//   A) opción
//   B) opción …                (una línea por opción; la última suele ser «ninguna de las anteriores»)
//   M: A (+2.0 ESI, +1.0 EII, -1.5 LSI) | B (+1.0 ESI) | E (0)       (mapeo literal del director)
// En el mapeo, «ESI-Fi» = sesgo de subtipo del tipo ESI hacia la función Fi: Base si es su 1.ª función (sesgo negativo),
// Creativa si es la 2.ª (sesgo positivo), con el peso indicado. «E (0)» = opción neutra (escape).
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buscarJerga } from './jerga.mjs';

const DIR = new URL('../docs/fuentes-gemini/modulos-20/', import.meta.url);
const RUTA_BANCO = new URL('../data/preguntas.json', import.meta.url);
const RUTA_TIPOS = new URL('../data/tipos.json', import.meta.url);

const CODIGOS = 'ILE SEI ESE LII EIE LSI SLE IEI SEE ILI LIE ESI LSE EII SLI IEE'.split(' ');

// Orden en que se SIRVEN las 8 preguntas de la ventana (el id y el texto conservan el número de la fuente):
// P07, P01, P04, P08, P02, P05, P03, P06 → una pregunta de cada familia de rivales (Movilizadora, Negocios, cuasi-idéntico)
// en las 4 primeras, para que la primera revisión de reubicación (tras la 4.ª) ya tenga evidencia de las tres.
export const ORDEN_VENTANA = [7, 1, 4, 8, 2, 5, 3, 6];
export const ordenServido = (n) => (n <= 8 ? ORDEN_VENTANA.indexOf(n) + 1 : n);

export function leerModulo(texto, codigo, tipos) {
  const t = tipos.find((x) => x.codigo === codigo);
  const errores = [];
  const preguntas = [];
  let actual = null;
  const cerrar = () => { if (actual) preguntas.push(actual); actual = null; };
  texto.split('\n').forEach((linea, k) => {
    const donde = `${codigo} línea ${k + 1}`;
    let m;
    if ((m = linea.match(/^##\s*(\d+)\s*\|\s*(\d+)\s*$/))) { cerrar(); actual = { orden: +m[1], bloque: +m[2], texto: '', opciones: [], mapeo: null }; return; }
    if (!actual) return;
    if ((m = linea.match(/^P:\s*(.+)$/))) { actual.texto = m[1].trim(); return; }
    if ((m = linea.match(/^([A-E])\)\s*(.+)$/))) { actual.opciones.push({ letra: m[1], texto: m[2].trim() }); return; }
    if ((m = linea.match(/^M:\s*(.+)$/))) { actual.mapeo = m[1].trim(); return; }
    if (linea.trim() && !linea.startsWith('#')) errores.push(`${donde}: línea no reconocida «${linea.slice(0, 40)}»`);
  });
  cerrar();
  const funcionDe = (cod, fn) => {
    const u = tipos.find((x) => x.codigo === cod);
    if (!u) return null;
    return u.base === fn ? -1 : u.creativa === fn ? 1 : null; // Base → sesgo negativo, Creativa → positivo
  };
  const salida = preguntas.map((p) => {
    const d = `${codigo} P${String(p.orden).padStart(2, '0')}`;
    if (!p.texto) errores.push(`${d}: falta el enunciado (P:)`);
    if (!p.mapeo) errores.push(`${d}: falta el mapeo (M:)`);
    const porLetra = {};
    for (const trozo of (p.mapeo ?? '').split('|').map((x) => x.trim()).filter(Boolean)) {
      const m = trozo.match(/^([A-E])\s*\((.*)\)$/);
      if (!m) { errores.push(`${d}: mapeo ilegible «${trozo}»`); continue; }
      const ef = { tipos: {}, sub: {} };
      let neutra = false;
      for (const it of m[2].split(',').map((x) => x.trim()).filter(Boolean)) {
        if (it === '0') { neutra = true; continue; }
        const mm = it.match(/^([+-]\d+(?:\.\d+)?)\s+([A-Z]{3})(?:-([A-Za-z]{2}))?$/);
        if (!mm) { errores.push(`${d} ${m[1]}: elemento de mapeo ilegible «${it}»`); continue; }
        const w = +mm[1];
        if (!CODIGOS.includes(mm[2])) { errores.push(`${d} ${m[1]}: sociotipo desconocido ${mm[2]}`); continue; }
        if (mm[3]) {
          const s = funcionDe(mm[2], mm[3]);
          if (s === null) { errores.push(`${d} ${m[1]}: ${mm[2]}-${mm[3]} no es Base ni Creativa de ${mm[2]}`); continue; }
          ef.sub[mm[2]] = (ef.sub[mm[2]] ?? 0) + s * Math.abs(w) * Math.sign(w || 1);
        } else ef.tipos[mm[2]] = (ef.tipos[mm[2]] ?? 0) + w;
      }
      porLetra[m[1]] = { ...ef, neutra };
    }
    const opciones = p.opciones.map((o) => {
      const e = porLetra[o.letra];
      if (!e) { errores.push(`${d}: la opción ${o.letra} no tiene mapeo`); return { texto: o.texto, efectos: {}, neutra: true }; }
      const efectos = {};
      if (Object.keys(e.tipos).length) efectos.tipos = e.tipos;
      if (Object.keys(e.sub).length) efectos.subtipo = { porTipo: e.sub };
      if (!Object.keys(efectos).length && !e.neutra) errores.push(`${d} ${o.letra}: opción sin efectos que no es neutra`);
      return Object.keys(efectos).length ? { texto: o.texto, efectos } : { texto: o.texto, efectos: {}, neutra: true };
    });
    for (const l of Object.keys(porLetra)) if (!p.opciones.some((o) => o.letra === l)) errores.push(`${d}: el mapeo cita la opción ${l}, que no existe`);
    for (const x of [p.texto, ...p.opciones.map((o) => o.texto)]) {
      const j = buscarJerga(x);
      if (j) errores.push(`${d}: jerga «${j.palabra}» en «…${j.contexto}…»`);
    }
    return { id: `E-${codigo}-${String(p.orden).padStart(2, '0')}`, parte: 'especial', paraTipo: codigo, orden: ordenServido(p.orden), bloque: p.bloque, tema: `modulo-bloque-${p.bloque}`, tipo: 'choice', texto: p.texto, opciones };
  });
  if (salida.length !== 22) errores.push(`${codigo}: ${salida.length} preguntas (se esperaban 22)`);
  salida.forEach((q, i) => { if (q.orden !== ordenServido(i + 1)) errores.push(`${codigo}: el orden no es 1…22 sin huecos (aparece ${q.orden} en la posición ${i + 1})`); });
  const subs = salida.filter((q) => q.opciones.some((o) => o.efectos.subtipo)).length;
  if (subs < 5) errores.push(`${codigo}: solo ${subs} preguntas miden subtipo (se esperaban 5)`);
  if (!t) errores.push(`${codigo}: no existe en tipos.json`);
  return { preguntas: salida, errores };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const simular = args.includes('--simular');
  const parcial = args.includes('--parcial');
  const iSal = args.indexOf('--salida');
  const salida = iSal >= 0 ? pathToFileURL(args[iSal + 1]) : RUTA_BANCO;
  const tipos = JSON.parse(readFileSync(RUTA_TIPOS, 'utf8')).tipos;
  const archivos = existsSync(DIR) ? readdirSync(DIR).filter((f) => /^[A-Z]{3}\.md$/.test(f)) : [];
  const hechos = archivos.map((f) => f.slice(0, 3));
  const faltan = CODIGOS.filter((c) => !hechos.includes(c));
  const nuevas = []; let errores = [];
  for (const f of archivos) {
    const cod = f.slice(0, 3);
    const r = leerModulo(readFileSync(new URL(f, DIR), 'utf8'), cod, tipos);
    nuevas.push(...r.preguntas); errores = errores.concat(r.errores);
    console.log(`${cod}: ${r.preguntas.length} preguntas${r.errores.length ? `, ${r.errores.length} error(es)` : ' ✓'}`);
  }
  errores.forEach((e) => console.log('  ✗', e));
  if (faltan.length) console.log(`Faltan módulos: ${faltan.join(' ')}`);
  if (errores.length || (faltan.length && !parcial)) { console.error(errores.length ? '\nNo se escribió nada: corrige los errores.' : '\nNo se escribió nada: faltan módulos (usa --parcial para probar).'); process.exit(1); }
  if (simular) { console.log('\n--simular: no se escribe nada.'); process.exit(0); }
  const banco = JSON.parse(readFileSync(RUTA_BANCO, 'utf8'));
  // Los módulos de 20 ya incluyen su propio desempate: las 4 preguntas globales de desempate se retiran del banco.
  const quedan = (parcial ? banco.preguntas.filter((q) => q.parte !== 'especial' || !hechos.includes(q.paraTipo)) : banco.preguntas.filter((q) => q.parte !== 'especial')).filter((q) => q.parte !== 'desempate');
  banco.preguntas = [...quedan.filter((q) => q.parte === 'general'), ...nuevas, ...quedan.filter((q) => q.parte === 'especial')];
  writeFileSync(salida, JSON.stringify(banco) + '\n');
  console.log(`\n${nuevas.length} preguntas especiales escritas en ${iSal >= 0 ? args[iSal + 1] : 'data/preguntas.json'} (total ${banco.preguntas.length}).`);
}
