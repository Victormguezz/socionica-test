// Pregunta general «¿qué MBTI eres?»: una pista opcional para el sociotipo. La persona declara un tipo MBTI y el motor
// (js/engine.js · _aplicarMbti) da un bono a los sociotipos con los que suele coincidir SOLO si sus respuestas anteriores
// coinciden con las del sociotipo, y resta a los que casi nunca coinciden. La tabla es teoría del director (sacada con Gemini):
// docs/fuentes-gemini/mbti-tabla.md. Sin esa tabla la pregunta no entra en el banco.
//
// Formato de la tabla (una sección por MBTI; todo lo demás se ignora):
//   1) ENTP
//   - Principales: …
//     * ILE: G03 Estático + G07 Lógico + G08 Constructivista | Bono máx (+1.5) con: G04 Juicioso, G23 Alegre, G25 Táctico.
//   - Secundarios:
//     * SLE (SLE-Se): G03 Estático + G07 Lógico + G04 Decisivo (+0.75 si G23 Alegre, G19 Aristocrático).
//   - Resta: SEI, ESE, LSI, …
// Las condiciones antes del «|» o del «(» son las base (sinergia); las de después, las del bono máximo. Cada condición es
// «Gnn Valor» (dicotomía o rasgo de Reinin) o «Gnn=A|B|C» (respuesta a una pregunta de dimensionalidad).
// Orden de las opciones en el banco (la interfaz las muestra agrupadas por color: NT, NF, SJ, SP).
export const MBTI_CODIGOS = 'ISTJ ISFJ INFJ INTJ ISTP ISFP INFP INTP ESTP ESFP ENFP ENTP ESTJ ESFJ ENFJ ENTJ'.split(' ');
export const ESCAPE_MBTI = 'No lo sé / prefiero no decirlo';
export const TEXTO_MBTI = '¿Cuál crees que es tu tipo MBTI? Si en distintos tests te han salido resultados diferentes, elige el que más sientas tuyo.';

// Pregunta del banco → cómo se evalúa. «d» dicotomía (letra del polo), «r» rasgo de Reinin (nombre y valor), «g» respuesta literal.
const RASGO = { G03: 'estatico_dinamico', G04: 'decisivo_juicioso', G05: 'cedentista_obstinado', G08: 'emotivista_constructivista',
  G09: 'positivista_negativista', G10: 'proceso_resultado', G19: 'democratico_aristocratico', G20: 'despreocupado_previsor',
  G23: 'alegre_serio', G24: 'preguntador_declarador', G25: 'tactico_estrategico' };
const DICOTOMIA = { G01: { Intro: 'I', Extro: 'E' }, G02: { Racional: 'J', Irracional: 'P' }, G06: { Sensorial: 'S', Intuitivo: 'N' }, G07: { Lógico: 'T', Ético: 'F' } };
const VALORES = { estatico_dinamico: ['Estático', 'Dinámico'], decisivo_juicioso: ['Decisivo', 'Juicioso'], cedentista_obstinado: ['Cedentista', 'Obstinado'],
  emotivista_constructivista: ['Emotivista', 'Constructivista'], positivista_negativista: ['Positivista', 'Negativista'], proceso_resultado: ['Proceso', 'Resultado'],
  democratico_aristocratico: ['Democrático', 'Aristocrático'], despreocupado_previsor: ['Despreocupado', 'Previsor'], alegre_serio: ['Alegre', 'Serio'],
  preguntador_declarador: ['Preguntador', 'Declarador'], tactico_estrategico: ['Táctico', 'Estratégico'] };
const DIMENSION = new Set(['G11', 'G12', 'G13', 'G14', 'G15', 'G16', 'G21', 'G22']);
const SINONIMOS = { Judicioso: 'Juicioso' }; // Gemini escribe «Judicioso»; el banco, «Juicioso»

/** «G03 Estático» → 'r:estatico_dinamico:Estático'; «G07 Lógico» → 'd:T'; «G13=A» → 'g:G13:A'. null si no se reconoce. */
export function condicion(texto) {
  const m = texto.trim().match(/^G(\d\d)(?:=([ABC])|\s+(.+?))\s*$/);
  if (!m) return null;
  const g = `G${m[1]}`;
  if (m[2]) return DIMENSION.has(g) ? `g:${g}:${m[2]}` : null;
  const valor = SINONIMOS[m[3]] ?? m[3];
  if (RASGO[g]) return VALORES[RASGO[g]].includes(valor) ? `r:${RASGO[g]}:${valor}` : null;
  if (DICOTOMIA[g]?.[valor]) return `d:${DICOTOMIA[g][valor]}`;
  return null;
}

/** Lee la tabla. Devuelve {tabla: {MBTI: {P: [{t, b, m}], S: [{t, b, m}], R: [sociotipos]}}, errores: []}. */
export function leerTabla(texto, codigosSocio) {
  const tabla = {};
  const errores = [];
  let actual = null; let seccion = null; let nombre = '';
  const lista = (s, donde) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const c = condicion(x);
    if (!c) errores.push(`${donde}: condición no reconocida «${x}»`);
    return c;
  }).filter(Boolean);
  for (const [n, crudo] of texto.split('\n').entries()) {
    const linea = crudo.trim();
    const cab = linea.match(/^\d+\)\s+([A-Z]{4})\s*$/);
    if (cab) {
      nombre = cab[1];
      if (!MBTI_CODIGOS.includes(nombre)) { errores.push(`línea ${n + 1}: «${nombre}» no es un tipo MBTI`); actual = null; continue; }
      if (tabla[nombre]) { errores.push(`línea ${n + 1}: ${nombre} repetido`); actual = null; continue; }
      actual = tabla[nombre] = { P: [], S: [], R: [] }; seccion = null; continue;
    }
    if (!actual) continue;
    const donde = `línea ${n + 1} (${nombre})`;
    if (/^-\s*Principal/.test(linea)) { seccion = 'P'; continue; }
    if (/^-\s*Secundari/.test(linea)) { seccion = 'S'; continue; }
    const resta = linea.match(/^-\s*Resta[^:]*:\s*(.*)$/);
    if (resta) {
      seccion = null;
      actual.R = resta[1].replace(/\.\s*$/, '').split(',').map((x) => x.trim()).filter(Boolean);
      for (const c of actual.R) if (!codigosSocio.includes(c)) errores.push(`${donde}: «${c}» no es un sociotipo`);
      continue;
    }
    const e = linea.match(/^\*\s+([A-Z]{3})\b[^:]*:\s*(.*)$/);
    if (e && seccion) {
      const [, t, resto] = e;
      if (!codigosSocio.includes(t)) { errores.push(`${donde}: «${t}» no es un sociotipo`); continue; }
      // «base | Bono máx (+1.5) con: lista»   ó   «base (+0.75 si lista)».
      let base = resto; let max = '';
      const barra = resto.match(/^(.*?)\s*\|\s*Bono m[áa]x[^:]*:\s*(.*)$/);
      const paren = resto.match(/^(.*?)\s*\(\+[\d.]+\s+si\s+(.*)\)\.?\s*$/);
      if (barra) { base = barra[1]; max = barra[2]; } else if (paren) { base = paren[1]; max = paren[2]; }
      const b = lista(base.replace(/\s\+\s/g, ','), `${donde} ${t}`);
      const m = lista(max.replace(/\.\s*$/, ''), `${donde} ${t} (máx)`);
      if (!b.length) errores.push(`${donde} ${t}: sin condiciones base`);
      actual[seccion].push({ t, b, m });
    }
  }
  for (const c of MBTI_CODIGOS) {
    const f = tabla[c];
    if (!f) { errores.push(`falta el tipo ${c}`); continue; }
    const todos = [...f.P.map((x) => x.t), ...f.S.map((x) => x.t), ...f.R];
    const falta = codigosSocio.filter((x) => !todos.includes(x));
    const repe = todos.filter((x, i) => todos.indexOf(x) !== i);
    if (falta.length || repe.length) errores.push(`${c}: cada sociotipo debe aparecer una sola vez (faltan: ${falta.join(' ') || '—'}; repetidos: ${[...new Set(repe)].join(' ') || '—'})`);
    if (!f.P.length) errores.push(`${c}: sin sociotipo principal`);
  }
  return { tabla, errores };
}

/** Construye la pregunta general (la 24.ª): 16 opciones MBTI en orden fijo y el escape neutro. */
export function preguntaMbti(tabla, { orden, seccion = 5, id = 'G26' } = {}) {
  return {
    id, parte: 'general', orden, seccion, tema: 'mbti', tipo: 'choice',
    texto: TEXTO_MBTI,
    opciones: [
      ...MBTI_CODIGOS.map((c) => ({ texto: c, efectos: { mbti: { P: tabla[c].P, S: tabla[c].S, R: tabla[c].R } } })),
      { texto: ESCAPE_MBTI, efectos: {}, neutra: true },
    ],
    nota: 'Pista opcional: el MBTI que declara la persona da un bono a los sociotipos con los que suele coincidir si sus respuestas anteriores también coinciden, y resta a los opuestos. Reglas de docs/fuentes-gemini/mbti-tabla.md.',
  };
}
