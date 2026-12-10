// Importa una división especial (15 preguntas de un sociotipo) desde el Markdown que entrega Gemini Notebook
// y la guarda en data/preguntas.json, sustituyendo solo la división de ese tipo (y su relleno).
//
//   npm run importar -- docs/fuentes-gemini/alpha-LII.md [--dry]
//
// Formato que entiende (la «Plantilla Maestra»):
//   ### Módulo Especial: LII (...)                      → sociotipo de la división
//   #### Bloque 2: ... (P5–P10)                         → bloque
//   **P5 — Título (...)**                               → pregunta
//   *Enunciado.*
//   * **A)** Texto de la opción *(etiqueta interna)* [1, 2].
//   > *Mapeo:* `A (+2.0 LII, -1.0 ILE)` | `B (...)`.   → pesos por tipo (efecto `tipos`)
//   > *Mapeo Subtipo:* `A (+1.5 LII-Ti)` | ...          → sesgo de subtipo (Base = −, Creativa = +)
//
// Los textos se copian literales; solo se quitan las citas [n], la etiqueta interna final y el énfasis *…*.
// Avisos (no bloquean): etiquetas de PoLR/Sugestiva que no coinciden con el Modelo A, opciones sin mapeo, tipos desconocidos…
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { construirModelo } from '../js/model.js';

const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
// Enunciados reescritos por el director (id → texto); se aplican sobre el de la fuente. Archivo opcional.
const ENUNCIADOS_LIMPIOS = (() => { try { return leer('../docs/fuentes-gemini/enunciados-limpios.json'); } catch { return {}; } })();
const CITAS = /\s*\[\d+(?:\s*[,\-–]\s*\d+)*\]/g;

/**
 * Texto que verá el evaluado: sin citas [n], sin la etiqueta interna final *(…)*, sin paréntesis con jerga entre comillas
 * de código («(`Fe` Rol)», «(`LSE-Te: Administrador)`», «(`Confirma LSE-Si`)»), sin comillas de código sueltas y sin énfasis *…*.
 * Las etiquetas delatarían qué función o subtipo mide cada opción; el original sigue en docs/fuentes-gemini/.
 */
export function limpiarTexto(t) {
  return t.replace(CITAS, '').replace(/\s*\*\([^*]*\)\*(?=\.?$)/, '')
    .replace(/\s*\([^()]*`[^()]*\)/g, '').replace(/`/g, '')
    .replace(/\*([^*]+)\*/g, '$1').replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Orden de aplicación dentro de una división: P1–P12, luego la P16 (candado Base/Rol: se hace antes del bloque de subtipo
 * para no gastar preguntas de subtipo en un tipo con Base y Rol invertidas), después P13–P15 (subtipo y candado anti-espejo).
 */
export const ordenDeNumero = (n) => (n <= 12 ? n : n === 16 ? 13 : n >= 13 && n <= 15 ? n + 1 : n);
export const PESO_P16 = 1.5; // la P16 pesa más que una pregunta normal, sin anular el test
export const FUERZA_P16 = 2.5; // ±2.5 por opción (la escala de los espejos y cuasi-idénticos)

/** Etiquetas «(Se PoLR: LII / EII)» de un texto (en cursiva final o entre comillas de código): se verifican contra el Modelo A. */
function comprobarEtiquetas(crudo, etiquetaFinal, modelo, d, avisos) {
  const etiquetas = [etiquetaFinal, ...[...crudo.replace(CITAS, '').matchAll(/\(([^()]*`[^()]*)\)/g)].map((x) => x[1])]
    .filter(Boolean).map((x) => x.replace(/`/g, '').trim());
  for (const etq of etiquetas) {
    const et = etq.match(/^([NSTF][ei])\s+(PoLR|Sugestiva):\s*([A-Z]{3}(?:\s*\/\s*[A-Z]{3})*)$/);
    if (!et) continue;
    const pos = et[2] === 'PoLR' ? 4 : 5;
    const dicho = et[3].split('/').map((x) => x.trim()).sort().join(' ');
    const real = modelo.tipos.filter((u) => u.posDeIme[et[1]] === pos).map((u) => u.codigo).sort().join(' ');
    if (dicho !== real) avisos.push(`${d}: la etiqueta dice «${et[1]} ${et[2]}: ${dicho}» y el Modelo A da «${real}»`);
  }
}

/** Par de Negocios de un tipo: misma Creativa y misma PoLR, con Base y Rol intercambiadas. */
export function parNegocios(modelo, codigo) {
  const t = modelo.tipos[modelo.indice[codigo]];
  const pares = modelo.tipos.filter((u) => u.codigo !== codigo && u.creativa === t.creativa && u.posiciones[3] === t.posiciones[3]
    && u.base === t.posiciones[2] && u.posiciones[2] === t.base);
  return pares.length === 1 ? pares[0].codigo : null;
}
/** Cuarteto de un tipo: los que comparten E/I y N/S (p. ej. «EN» = ILE, IEE, LIE, EIE). */
export const cuartetoDe = (modelo, codigo) => { const t = modelo.tipos[modelo.indice[codigo]]; return t.dic[0] + t.dic[1]; };

/**
 * Enunciados del tipo «Ambos tipos comparten Fe y Ni en el Ego y pertenecen a Cuadra Delta, pero ¿cómo…?»: si la cláusula previa
 * a «pero ¿» nombra jerga de Sociónica (funciones, PoLR, Ego, Cuadra, temperamento), se quita y queda solo la pregunta.
 */
export function limpiarEnunciado(t) {
  const m = t.match(/^(Ambos[^¿]*?),?\s+pero\s+(¿.*)$/);
  if (!m || !/\b(?:Ne|Ni|Se|Si|Te|Ti|Fe|Fi)\b|PoLR|\bEgo\b|Cuadra|temperamento/.test(m[1])) return t;
  return m[2].replace(/^¿(\p{L})/u, (_, c) => `¿${c.toUpperCase()}`);
}

/** Analiza el Markdown de una división. Devuelve {tipo, preguntas, avisos, errores}. */
export function analizarDivision(md, modelo) {
  const avisos = [];
  const errores = [];
  const lineas = md.split(/\r?\n/);
  const cab = md.match(/Módulo Especial:\s*([A-Z]{3})\b/);
  const tipo = cab?.[1];
  if (!tipo) return { tipo: null, preguntas: [], avisos, errores: ['No se encuentra «Módulo Especial: XXX» en la cabecera'] };
  const t = modelo.tipos[modelo.indice[tipo]];
  if (!t) return { tipo, preguntas: [], avisos, errores: [`Sociotipo desconocido: ${tipo}`] };

  const posOf = (cod, el) => { const u = modelo.tipos[modelo.indice[cod]]; return u?.posiciones.indexOf(el) + 1; }; // 1..8, 0 si no existe el tipo
  const preguntas = [];
  let bloque = 0;
  let q = null;
  const cerrar = () => { if (q) preguntas.push(q); q = null; };

  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i].trim();
    let m;
    if ((m = l.match(/^####\s*Bloque\s*(\d+)/))) { bloque = Number(m[1]); continue; }
    if ((m = l.match(/^\*\*P(\d+)\s*[—–-]\s*(.+?)\*\*$/))) {
      cerrar();
      q = { n: Number(m[1]), titulo: m[2], bloque, enunciado: null, opciones: [], etiquetas: [], mapeo: null, mapeoSub: null, base: '' };
      continue;
    }
    if (!q) continue;
    if (!q.enunciado && /^\*[^*].*\*$/.test(l) && !l.startsWith('* **')) { q.enunciado = limpiarEnunciado(limpiarTexto(l.replace(/^\*|\*$/g, ''))); continue; }
    if ((m = l.match(/^\*\s+\*\*([A-D])\)\*\*\s+(.*)$/))) {
      const sinCitas = m[2].replace(CITAS, '');
      const et = sinCitas.match(/\*\(([^*]*)\)\*(?=\.?\s*$)/);
      q.opciones.push({ letra: m[1], texto: limpiarTexto(m[2]), crudo: m[2] });
      q.etiquetas.push(et?.[1] ?? null);
      continue;
    }
    if ((m = l.match(/^>\s*\*(Mapeo(?: Subtipo)?):\*\s*(.*)$/))) {
      const items = {};
      for (const it of m[2].matchAll(/`([A-D])\s*\(([^`]*)\)`/g)) items[it[1]] = it[2];
      if (m[1] === 'Mapeo') q.mapeo = items; else q.mapeoSub = items;
      const base = m[2].match(/\*\((Base:[^*]*)\)\*/);
      if (base) q.base = base[1].replace(CITAS, '').replace(/\s+([.,;:])/g, '$1').trim();
    } else if ((m = l.match(/^>\s*\*Base:\*\s*(.*)$/))) { // variante: la nota teórica en una línea aparte
      q.base = `Base: ${m[1]}`.replace(CITAS, '').replace(/\s+([.,;:])/g, '$1').trim();
    }
  }
  cerrar();

  const salida = preguntas.map((p, k) => {
    const d = `${tipo} P${p.n}`;
    const mapa = p.mapeo ?? p.mapeoSub;
    if (!p.enunciado) errores.push(`${d}: falta el enunciado`);
    if (!mapa) { errores.push(`${d}: falta la línea «Mapeo»`); return null; }
    if (p.opciones.length < 2) errores.push(`${d}: tiene ${p.opciones.length} opciones`);
    const opciones = p.opciones.map((o, j) => {
      const spec = mapa[o.letra];
      if (spec === undefined) { errores.push(`${d} opción ${o.letra}: sin mapeo`); return { texto: o.texto, efectos: {} }; }
      const tipos = {};
      let lean = 0;
      const porTipo = {};
      for (const raw of spec.split(',').map((x) => x.trim()).filter(Boolean)) {
        const tk = raw.match(/^([+-]\d+(?:\.\d+)?)\s+([A-Z]{3})(?:-([A-Z][a-z]))?(?::.*)?$/);
        if (!tk) { errores.push(`${d} opción ${o.letra}: no se entiende «${raw}»`); continue; }
        const w = Number(tk[1]);
        const cod = tk[2];
        if (!(cod in modelo.indice)) { errores.push(`${d} opción ${o.letra}: sociotipo desconocido «${cod}»`); continue; }
        if (!tk[3]) { tipos[cod] = (tipos[cod] ?? 0) + w; continue; }
        // Subtipo «COD-El»: Base → sesgo negativo, Creativa → positivo
        const u = modelo.tipos[modelo.indice[cod]];
        const signo = tk[3] === u.base ? -1 : tk[3] === u.creativa ? 1 : 0;
        if (!signo) { errores.push(`${d} opción ${o.letra}: «${cod}-${tk[3]}» no es la Base (${u.base}) ni la Creativa (${u.creativa}) de ${cod}`); continue; }
        if (cod === tipo) lean += signo * w; else porTipo[cod] = (porTipo[cod] ?? 0) + signo * w;
      }
      const efectos = {};
      if (Object.keys(tipos).length) efectos.tipos = tipos;
      if (lean || Object.keys(porTipo).length) efectos.subtipo = { ...(lean ? { lean } : {}), ...(Object.keys(porTipo).length ? { porTipo } : {}) };
      comprobarEtiquetas(p.opciones[j].crudo, p.etiquetas[j], modelo, `${d} opción ${o.letra}`, avisos);
      return { texto: o.texto, efectos };
    });
    if (Object.keys(mapa).length !== p.opciones.length) avisos.push(`${d}: ${p.opciones.length} opciones y ${Object.keys(mapa).length} mapeos`);
    return {
      id: `E-${tipo}-${String(p.n).padStart(2, '0')}`, parte: 'especial', paraTipo: tipo, orden: ordenDeNumero(p.n), bloque: p.bloque,
      tema: p.titulo.replace(/\s*\(.*$/, '').trim(), tipo: 'choice', texto: ENUNCIADOS_LIMPIOS[`E-${tipo}-${String(p.n).padStart(2, '0')}`] ?? p.enunciado, opciones,
      nota: [p.titulo, p.base].filter(Boolean).join(' · '),
    };
  }).filter(Boolean);

  if (salida.length !== 15) avisos.push(`La división de ${tipo} tiene ${salida.length} preguntas (se esperan 15)`);
  const ns = salida.map((x) => x.orden);
  if (new Set(ns).size !== ns.length) errores.push(`${tipo}: números de pregunta repetidos`);
  return { tipo, preguntas: salida, avisos, errores };
}

/**
 * Las 16 P16 (candado Base 4D / Rol 2D). Formato: «**N. Módulo XXX — P16 (… ↔ Redirige a `YYY`)**», enunciado en cursiva y dos
 * opciones: A «(Confirma `XXX`)» y B «(Redirige con Prioridad 1 a `YYY`)». No traen «Mapeo»: pesos ±FUERZA_P16 y peso de pregunta PESO_P16.
 */
export function analizarP16(md, modelo) {
  const avisos = [];
  const errores = [];
  const preguntas = [];
  let q = null;
  const cerrar = () => { if (q) preguntas.push(q); q = null; };
  for (const linea of md.split(/\r?\n/)) {
    const l = linea.trim();
    let m;
    if ((m = l.match(/^\*\*\d+\.\s*Módulo\s+([A-Z]{3})\s*[—–-]\s*P16\s*\((.*)\)\*\*$/))) {
      cerrar();
      q = { tipo: m[1], titulo: l.replace(/^\*\*|\*\*$/g, ''), parTitulo: m[2].match(/Redirige a\s*`([A-Z]{3})`/)?.[1], enunciado: null, opciones: [] };
      continue;
    }
    if (!q) continue;
    if (!q.enunciado && /^\*[^*].*\*$/.test(l) && !l.startsWith('* **')) { q.enunciado = limpiarTexto(l.replace(/^\*|\*$/g, '')); continue; }
    if ((m = l.match(/^\*\s+\*\*([A-D])\)\*\*\s+(.*)$/))) q.opciones.push({ letra: m[1], texto: limpiarTexto(m[2]), crudo: m[2] });
  }
  cerrar();
  const salida = preguntas.map((p) => {
    const d = `${p.tipo} P16`;
    if (!(p.tipo in modelo.indice)) { errores.push(`${d}: sociotipo desconocido`); return null; }
    const par = parNegocios(modelo, p.tipo);
    if (p.parTitulo !== par) errores.push(`${d}: el título redirige a ${p.parTitulo} y el par de Negocios del Modelo A es ${par}`);
    if (p.opciones.length !== 2) { errores.push(`${d}: debe tener 2 opciones y tiene ${p.opciones.length}`); return null; }
    const [a, b] = p.opciones;
    if (!new RegExp('Confirma\\s*`' + p.tipo + '`').test(a.crudo)) errores.push(`${d}: la opción A debe «Confirma ${p.tipo}»`);
    const rb = b.crudo.match(/Redirige[^`]*`([A-Z]{3})`/)?.[1];
    if (rb !== par) errores.push(`${d}: la opción B redirige a ${rb} y el par de Negocios es ${par}`);
    return {
      id: `E-${p.tipo}-16`, parte: 'especial', paraTipo: p.tipo, orden: ordenDeNumero(16), bloque: 3, peso: PESO_P16,
      tema: 'Candado Base/Rol', tipo: 'choice', texto: p.enunciado,
      opciones: [
        { texto: a.texto, efectos: { tipos: { [p.tipo]: FUERZA_P16, [par]: -FUERZA_P16 } } },
        { texto: b.texto, efectos: { tipos: { [par]: FUERZA_P16, [p.tipo]: -FUERZA_P16 } }, redirige: par },
      ],
      nota: `${p.titulo} · Opción B: cambio con prioridad 1 al par de Negocios (misma Creativa y misma PoLR, Base y Rol intercambiadas).`,
    };
  }).filter(Boolean);
  if (salida.length !== 16) avisos.push(`Hay ${salida.length} preguntas P16 (se esperan 16)`);
  const tipos = salida.map((x) => x.paraTipo);
  if (new Set(tipos).size !== tipos.length) errores.push('Hay módulos con la P16 repetida');
  return { tipo: 'P16', preguntas: salida, avisos, errores };
}

/**
 * Las 4 preguntas globales de desempate por cuarteto. Formato: «#### N. Cuarteto … (`Q_DESEMPATE_X`: `A` – `B` – `C` – `D`)»,
 * «**Escenario:** *…*», opciones «* **A) (`TIPO`):** texto» y «> *Mapeo:* `A (+2.5 T, -1.5 U/V/W)` | …».
 */
export function analizarDesempates(md, modelo) {
  const avisos = [];
  const errores = [];
  const preguntas = [];
  let q = null;
  const cerrar = () => { if (q) preguntas.push(q); q = null; };
  for (const linea of md.split(/\r?\n/)) {
    const l = linea.trim();
    let m;
    if ((m = l.match(/^####\s*\d+\.\s*(.+?)\(`(Q_DESEMPATE_[A-Z_]+)`:\s*(.+)\)\s*$/))) {
      cerrar();
      q = { titulo: m[1].trim(), id: m[2], tipos: [...m[3].matchAll(/`([A-Z]{3})`/g)].map((x) => x[1]), enunciado: null, opciones: [], mapeo: null, resumen: null };
      continue;
    }
    if (!q) continue;
    if ((m = l.match(/^\*\*Escenario:\*\*\s*\*(.*)\*$/))) { q.enunciado = limpiarTexto(m[1]); continue; }
    if (!q.resumen && /^\*[^*].*\*$/.test(l)) { q.resumen = l.replace(/^\*|\*$/g, ''); continue; }
    if ((m = l.match(/^\*\s+\*\*([A-D])\)\s*\(`([A-Z]{3})`\):\*\*\s*(.*)$/))) { q.opciones.push({ letra: m[1], tipo: m[2], texto: limpiarTexto(m[3]), crudo: m[3] }); continue; }
    if ((m = l.match(/^>\s*\*Mapeo:\*\s*(.*)$/))) { q.mapeo = {}; for (const it of m[1].matchAll(/`([A-D])\s*\(([^`]*)\)`/g)) q.mapeo[it[1]] = it[2]; }
  }
  cerrar();
  const salida = preguntas.map((p) => {
    const d = p.id;
    const cuartetos = new Set(p.tipos.map((c) => (c in modelo.indice ? cuartetoDe(modelo, c) : '?')));
    if (p.tipos.length !== 4 || cuartetos.size !== 1 || cuartetos.has('?')) { errores.push(`${d}: los 4 tipos deben compartir E/I y N/S (${p.tipos.join(', ')})`); return null; }
    if (!p.enunciado) errores.push(`${d}: falta el escenario`);
    if (p.opciones.length !== 4 || !p.mapeo) { errores.push(`${d}: deben ser 4 opciones y una línea «Mapeo»`); return null; }
    const opciones = p.opciones.map((o) => {
      const spec = p.mapeo[o.letra];
      const tipos = {};
      for (const raw of (spec ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
        const tk = raw.match(/^([+-]\d+(?:\.\d+)?)\s+([A-Z]{3}(?:\/[A-Z]{3})*)$/);
        if (!tk) { errores.push(`${d} opción ${o.letra}: no se entiende «${raw}»`); continue; }
        for (const c of tk[2].split('/')) {
          if (!(c in modelo.indice)) errores.push(`${d} opción ${o.letra}: sociotipo desconocido «${c}»`); else tipos[c] = (tipos[c] ?? 0) + Number(tk[1]);
        }
      }
      const otros = p.tipos.filter((c) => c !== o.tipo);
      if (tipos[o.tipo] !== 2.5 || !otros.every((c) => tipos[c] === -1.5) || Object.keys(tipos).length !== 4) {
        avisos.push(`${d} opción ${o.letra}: el mapeo no es «+2.5 ${o.tipo} y −1.5 a los otros tres» (${JSON.stringify(tipos)})`);
      }
      comprobarEtiquetas(o.crudo, null, modelo, `${d} opción ${o.letra}`, avisos);
      return { texto: o.texto, efectos: { tipos } };
    });
    return {
      id: p.id, parte: 'desempate', cuarteto: [...cuartetos][0], tipos: p.tipos, tipo: 'choice', tema: 'Desempate de cuarteto',
      texto: p.enunciado, opciones, nota: [p.titulo, p.resumen].filter(Boolean).join(' · '),
    };
  }).filter(Boolean);
  if (salida.length !== 4) avisos.push(`Hay ${salida.length} preguntas de desempate (se esperan 4)`);
  const cu = salida.map((x) => x.cuarteto);
  if (new Set(cu).size !== cu.length) errores.push('Hay dos preguntas de desempate para el mismo cuarteto');
  return { tipo: 'desempate', preguntas: salida, avisos, errores };
}

// ------------------------------------------------------------------ CLI
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const archivos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const dry = process.argv.includes('--dry');
  if (!archivos.length) { console.error('Uso: npm run importar -- docs/fuentes-gemini/<archivo>.md [más archivos] [--dry]'); process.exit(2); }
  const modelo = construirModelo(leer('../data/tipos.json'), leer('../data/config.json').posiciones);
  const ruta = new URL('../data/preguntas.json', import.meta.url);
  const banco = JSON.parse(readFileSync(ruta, 'utf8'));
  const numeroDe = (q) => Number(q.id.match(/-(\d+)$/)?.[1] ?? 0);
  let hayErrores = false;
  for (const a of archivos) {
    const md = readFileSync(a, 'utf8');
    const clase = /Q_DESEMPATE_/.test(md) ? 'desempate' : /—\s*P16\s*\(/.test(md) ? 'p16' : 'division';
    const r = clase === 'desempate' ? analizarDesempates(md, modelo) : clase === 'p16' ? analizarP16(md, modelo) : analizarDivision(md, modelo);
    console.log(`\n${a}: ${r.tipo ?? '?'} → ${r.preguntas.length} preguntas`);
    r.avisos.forEach((x) => console.log(`  aviso: ${x}`));
    r.errores.forEach((x) => console.log(`  ERROR: ${x}`));
    if (r.errores.length) { hayErrores = true; continue; }
    if (clase === 'division') {
      // sustituye P1–P15 de ese tipo; conserva la P16 ya importada
      banco.preguntas = [...banco.preguntas.filter((q) => !(q.parte === 'especial' && q.paraTipo === r.tipo && numeroDe(q) <= 15)), ...r.preguntas];
    } else if (clase === 'p16') {
      const tipos = new Set(r.preguntas.map((x) => x.paraTipo));
      banco.preguntas = [...banco.preguntas.filter((q) => !(q.parte === 'especial' && tipos.has(q.paraTipo) && numeroDe(q) === 16)), ...r.preguntas];
    } else {
      banco.preguntas = [...banco.preguntas.filter((q) => q.parte !== 'desempate'), ...r.preguntas];
    }
  }
  if (hayErrores) { console.error('\nNo se escribió nada: corrige los errores.'); process.exit(1); }
  if (dry) { console.log('\n(--dry: sin escribir)'); process.exit(0); }
  writeFileSync(ruta, JSON.stringify(banco) + '\n');
  const reales = banco.preguntas.filter((q) => !q.relleno).length;
  console.log(`\ndata/preguntas.json: ${banco.preguntas.length} preguntas (${reales} reales, ${banco.preguntas.length - reales} de relleno).`);
}
