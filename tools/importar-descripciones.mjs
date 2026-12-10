#!/usr/bin/env node
/**
 * Importa las descripciones de resultado (32 variantes) que genera Gemini Notebook por cuadra.
 *   npm run descripciones -- docs/fuentes-gemini/descripciones-alpha.md [--simular] [--conservar-apodos]
 * Formato esperado de cada variante:
 *   #### 1. `ILE-Ne` — El Buscador (Subtipo Intuitivo: *El Inventor*)
 *   * **Tu esencia:** …   * **Tu sello de subtipo (`ILE-Ne`):** …   * **Fortalezas y punto ciego:** …
 * Escribe en data/tipos.json: apodo del tipo y descripcionBase / descripcionCreativa = {nombre, esencia, sello, fortalezas}.
 * Limpia el texto visible (citas [n], paréntesis con funciones entre comillas de código) y avisa de cada frase corregida.
 * Es idempotente: volver a importar el mismo archivo deja el mismo resultado.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { construirModelo } from '../js/model.js';
import { limpiarTexto } from './importar-division.mjs';

const RUTA_TIPOS = new URL('../data/tipos.json', import.meta.url);

// Erratas de Gemini corregidas a mano (frase de la fuente → frase corregida). Se avisa de cada una.
export const ERRATAS = [
  ['no abarcar más proyectos de la cuenta desperdiciando energía', 'no abarcar más proyectos de los que puedes sostener, desperdiciando energía'],
];

export function limpiarDescripcion(t, avisos = [], donde = '') {
  let s = limpiarTexto(t.replace(/\*\*/g, ''));
  for (const [mal, bien] of ERRATAS) if (s.includes(mal)) { s = s.replace(mal, bien); avisos.push(`${donde}: errata corregida «${mal}» → «${bien}»`); }
  return s.replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

export function analizarDescripciones(md, modelo) {
  const avisos = [], variantes = [];
  const bloques = md.split(/^####\s+/m).slice(1);
  for (const b of bloques) {
    const cab = b.split('\n')[0];
    // «El Buscador (Subtipo Intuitivo · *El Inventor*)» o «(Subtipo Intuitivo: *El Inventor*)»; el nombre del subtipo es opcional.
    const m = cab.match(/^\d+\.\s*`([A-Z]{3})-([A-Za-z]{2})`\s*[—-]\s*(.+?)\s*\(Subtipo\s+([^:·*)]+?)\s*(?:[:·]\s*\*([^*]+)\*)?\)\s*$/);
    if (!m) { avisos.push(`cabecera no reconocida: «${cab.slice(0, 80)}»`); continue; }
    const [, codigo, funcion, apodo, , nombreFuente] = m;
    const i = modelo.indice[codigo];
    if (i === undefined) { avisos.push(`${codigo}: tipo desconocido`); continue; }
    const t = modelo.tipos[i];
    const rol = funcion === t.base ? 'base' : funcion === t.creativa ? 'creativa' : null;
    if (!rol) { avisos.push(`${codigo}-${funcion}: la función no es ni la Base (${t.base}) ni la Creativa (${t.creativa}) de ${codigo}`); continue; }
    const campo = (re) => { const x = b.match(re); return x ? x[1].trim() : ''; };
    const crudo = {
      esencia: campo(/\*\s+\*\*Tu esencia:\*\*\s*(.+)/),
      sello: campo(/\*\s+\*\*Tu sello(?: de subtipo)?[^:]*:\*\*\s*(.+)/),
      fortalezas: campo(/\*\s+\*\*Fortalezas y punto ciego:\*\*\s*(.+)/),
    };
    const d = `${codigo}-${funcion}`;
    for (const [k, v] of Object.entries(crudo)) if (!v) avisos.push(`${d}: falta «${k}»`);
    // Sin nombre en la fuente se conserva el que ya tiene tipos.json (el director decidió dejar nombres repetidos).
    const previo = t[rol === 'base' ? 'descripcionBase' : 'descripcionCreativa']?.nombre ?? '';
    const desc = { nombre: nombreFuente ? limpiarDescripcion(nombreFuente, avisos, d) : previo };
    if (!desc.nombre) avisos.push(`${d}: falta el nombre del subtipo`);
    for (const [k, v] of Object.entries(crudo)) desc[k] = limpiarDescripcion(v, avisos, d);
    variantes.push({ codigo, funcion, rol, apodo: limpiarDescripcion(apodo), descripcion: desc });
  }
  return { variantes, avisos };
}

/** Aplica las variantes sobre el JSON de tipos (mismo formato de una línea por tipo). Devuelve {texto, cambios}. */
export function aplicar(textoTipos, variantes, conservarApodos = false) {
  const datos = JSON.parse(textoTipos), cambios = [];
  for (const v of variantes) {
    const t = datos.tipos.find((x) => x.codigo === v.codigo);
    if (t.apodo !== v.apodo && !conservarApodos) cambios.push(`${v.codigo}: apodo «${t.apodo}» → «${v.apodo}»`), t.apodo = v.apodo;
    else if (t.apodo !== v.apodo) cambios.push(`${v.codigo}: la fuente dice «${v.apodo}»; se conserva «${t.apodo}»`);
    t[v.rol === 'base' ? 'descripcionBase' : 'descripcionCreativa'] = v.descripcion;
  }
  const lineas = textoTipos.split('\n').map((l) => {
    const c = l.match(/"codigo":\s*"([A-Z]{3})"/);
    if (!c || !l.trim().startsWith('{')) return l;
    const t = datos.tipos.find((x) => x.codigo === c[1]);
    const coma = l.trimEnd().endsWith(',') ? ',' : '';
    return '    { ' + Object.entries(t).map(([k, x]) => `"${k}": ${JSON.stringify(x)}`).join(', ') + ' }' + coma;
  });
  return { texto: lineas.join('\n'), cambios };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), simular = args.includes('--simular');
  const archivo = args.find((a) => !a.startsWith('--'));
  if (!archivo) { console.error('Uso: npm run descripciones -- <archivo.md> [--simular]'); process.exit(1); }
  const textoTipos = readFileSync(RUTA_TIPOS, 'utf8');
  const modelo = construirModelo(JSON.parse(textoTipos));
  const { variantes, avisos } = analizarDescripciones(readFileSync(archivo, 'utf8'), modelo);
  const { texto, cambios } = aplicar(textoTipos, variantes, args.includes('--conservar-apodos'));
  console.log(`${variantes.length} variantes leídas de ${archivo}`);
  cambios.forEach((c) => console.log('  cambio:', c));
  avisos.forEach((a) => console.log('  AVISO:', a));
  if (!simular && !avisos.some((a) => /no reconocida|desconocido|no es ni|falta/.test(a))) { writeFileSync(RUTA_TIPOS, texto); console.log('data/tipos.json actualizado.'); }
  else if (!simular) { console.error('No se escribió nada: corrige los avisos.'); process.exit(1); }
}
