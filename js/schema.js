// Validación del banco de preguntas. Devuelve {errores, avisos}.
import { IME, construirModelo } from './model.js';
import { PARTES_BANCO } from './engine.js';

const CLAVES_EFECTO = ['tipos', 'ime', 'dic', 'quadra', 'temperamento', 'rasgo', 'nivel', 'subtipo'];
// Autopercepción de nivel: la dimensionalidad se mide con situaciones, no preguntando «qué tan bueno eres en X».
const AUTOEVALUACION = /qu[eé] tan (bueno|buena|bien)|cu[aá]n (bueno|buena|bien)|soy (muy )?(bueno|buena) (en|para)|mi punto m[aá]s fuerte/i;

export function validarBanco(preguntas, datosTipos, config) {
  const errores = [];
  const avisos = [];
  const modelo = construirModelo(datosTipos, config?.posiciones);
  const ids = new Set();
  const ordenes = new Set();
  const rasgosDefinidos = new Set(modelo.tipos.flatMap((t) => Object.keys(t.rasgos)));
  const tiposTocados = (q) => { // sociotipos a los que puntúa directamente una pregunta (efecto `tipos`)
    const efs = q.tipo === 'likert' ? [q.efectos] : (q.opciones ?? []).map((o) => o.efectos);
    return new Set(efs.flatMap((e) => Object.keys(e?.tipos ?? {})));
  };

  const validarEfectos = (ef, donde) => {
    if (!ef || typeof ef !== 'object') { errores.push(`${donde}: falta 'efectos'`); return; }
    if (!Object.keys(ef).length) errores.push(`${donde}: 'efectos' vacío`);
    for (const k of Object.keys(ef)) {
      if (!CLAVES_EFECTO.includes(k)) { errores.push(`${donde}: clave de efecto desconocida '${k}'`); continue; }
      if (k === 'nivel') {
        if (!Array.isArray(ef.nivel) || !ef.nivel.length) { errores.push(`${donde}: 'nivel' debe ser una lista [{elemento, nivel, actitud?, peso?}]`); continue; }
        ef.nivel.forEach((e, j) => {
          if (!IME.includes(e.elemento)) errores.push(`${donde}: nivel[${j}].elemento desconocido '${e.elemento}'`);
          if (![1, 2, 3].includes(e.nivel)) errores.push(`${donde}: nivel[${j}].nivel debe ser 1, 2 o 3 (1D, 2D, 3D+)`);
          if (e.actitud !== undefined && !['rechazo', 'alivio'].includes(e.actitud)) errores.push(`${donde}: nivel[${j}].actitud debe ser 'rechazo' o 'alivio'`);
          if (e.peso !== undefined && !(typeof e.peso === 'number' && e.peso > 0)) errores.push(`${donde}: nivel[${j}].peso debe ser un número > 0`);
        });
        continue;
      }
      if (k === 'subtipo') {
        if (typeof ef.subtipo?.lean !== 'number') errores.push(`${donde}: 'subtipo' debe ser {lean: número} (positivo = Creativa, negativo = Base)`);
        continue;
      }
      for (const [c, w] of Object.entries(ef[k])) {
        if (typeof w !== 'number' || !Number.isFinite(w)) errores.push(`${donde}: peso no numérico en ${k}.${c}`);
        if (k === 'tipos' && !(c in modelo.indice)) errores.push(`${donde}: sociotipo desconocido '${c}'`);
        if (k === 'ime' && !IME.includes(c)) errores.push(`${donde}: elemento IME desconocido '${c}'`);
        if (k === 'dic' && !'ENSTFJPI'.includes(c)) errores.push(`${donde}: dicotomía desconocida '${c}' (usa E,I,N,S,T,F,J,P)`);
        if (k === 'quadra' && !modelo.quadras.includes(c)) errores.push(`${donde}: quadra desconocida '${c}'`);
        if (k === 'temperamento' && !['EJ', 'EP', 'IJ', 'IP'].includes(c)) errores.push(`${donde}: temperamento desconocido '${c}'`);
        if (k === 'rasgo') {
          if (!/^[^:]+:[^:]+$/.test(c)) errores.push(`${donde}: rasgo '${c}' debe tener la forma 'nombre:valor'`);
          else if (!rasgosDefinidos.has(c.split(':')[0])) avisos.push(`${donde}: el rasgo '${c.split(':')[0]}' no está definido en ningún tipo de tipos.json; no puntuará`);
        }
      }
    }
  };

  preguntas.forEach((q, i) => {
    const d = `Pregunta #${i + 1} (${q.id ?? 'sin id'})`;
    if (!q.id) errores.push(`${d}: falta 'id'`);
    else if (ids.has(q.id)) errores.push(`${d}: id duplicado`);
    ids.add(q.id);
    if (!q.texto || typeof q.texto !== 'string') errores.push(`${d}: falta 'texto'`);
    else if (AUTOEVALUACION.test(q.texto)) avisos.push(`${d}: parece preguntar «qué tan bueno eres»; mide el nivel con situaciones, no con autopercepción`);
    for (const viejo of ['etapas', 'dimension']) if (viejo in q) errores.push(`${d}: el campo '${viejo}' ya no existe (usa 'parte' y 'tema')`);
    if (!PARTES_BANCO.includes(q.parte)) errores.push(`${d}: 'parte' debe ser 'general' o 'especial'`);
    if (q.orden !== undefined) {
      if (q.parte !== 'general') errores.push(`${d}: 'orden' solo se usa en preguntas 'general'`);
      else if (!Number.isInteger(q.orden) || q.orden < 1) errores.push(`${d}: 'orden' debe ser un entero ≥ 1`);
      else if (ordenes.has(q.orden)) errores.push(`${d}: 'orden' ${q.orden} repetido`);
      else ordenes.add(q.orden);
    }
    if (q.relleno !== undefined && typeof q.relleno !== 'boolean') errores.push(`${d}: 'relleno' debe ser true o false`);
    if (q.parte === 'especial') {
      if (!(q.paraTipo in modelo.indice)) errores.push(`${d}: las preguntas especiales exigen 'paraTipo' con un código de sociotipo válido`);
    } else if (q.paraTipo) errores.push(`${d}: 'paraTipo' solo se usa en preguntas 'especial'`);
    if (q.tipo === 'likert') validarEfectos(q.efectos, d);
    else if (q.tipo === 'choice') {
      if (!Array.isArray(q.opciones) || q.opciones.length < 2 || q.opciones.length > 4) errores.push(`${d}: 'opciones' debe tener de 2 a 4`);
      else q.opciones.forEach((o, j) => {
        if (!o.texto) errores.push(`${d} opción ${j + 1}: falta 'texto'`);
        validarEfectos(o.efectos, `${d} opción ${j + 1}`);
      });
    } else errores.push(`${d}: 'tipo' debe ser 'likert' o 'choice'`);
  });

  if (config) {
    const { general, especial } = config.partes;
    const nGen = preguntas.filter((q) => q.parte === 'general').length;
    if (nGen < general) errores.push(`Parte general: hay ${nGen} preguntas y se necesitan al menos ${general}`);
    else if (ordenes.size === nGen) {
      const max = Math.max(...ordenes);
      if (max !== nGen) avisos.push(`Parte general: el 'orden' llega a ${max} pero hay ${nGen} preguntas (hay huecos)`);
    } else if (nGen < general * 2) avisos.push(`Parte general: solo ${nGen} preguntas (necesarias ${general}); se recomienda ≥ ${general * 2} para que el test se adapte de verdad`);
    // Una división por cada sociotipo, de ≥ 15 preguntas, con cuota de subtipo y con antítesis.
    for (const t of modelo.tipos) {
      const div = preguntas.filter((q) => q.parte === 'especial' && q.paraTipo === t.codigo);
      if (div.length < especial) errores.push(`División de ${t.codigo}: hay ${div.length} preguntas especiales y se necesitan al menos ${especial}`);
      if (!div.length) continue;
      const sub = div.filter((q) => {
        const s = JSON.stringify(q);
        return s.includes(`"${t.posiciones[0]}"`) || s.includes(`"${t.posiciones[1]}"`) || s.includes('"subtipo"');
      }).length;
      if (sub < config.minimoSubtipoEspecial) avisos.push(`División de ${t.codigo}: solo ${sub} preguntas miden Base/Creativa (se piden ≥ ${config.minimoSubtipoEspecial}) y su subtipo saldrá poco fiable`);
      const soloPropio = div.filter((q) => { const x = tiposTocados(q); return x.size > 0 && [...x].every((c) => c === t.codigo); }).length;
      if (soloPropio > div.length / 2) avisos.push(`División de ${t.codigo}: ${soloPropio} de ${div.length} preguntas solo puntúan a su propio tipo; añade antítesis hacia los tipos con los que se confunde`);
      if (div.length < especial * 1.2) avisos.push(`División de ${t.codigo}: ${div.length} preguntas (necesarias ${especial}); con más, la prueba se adapta en vez de repetirse igual`);
    }
    if (preguntas.length) {
      const imeUsados = new Set(JSON.stringify(preguntas).match(/"(?:N|S|T|F)[ei]"(?=\s*:)/g)?.map((s) => s.slice(1, 3)));
      const sinIme = IME.filter((e) => !imeUsados.has(e));
      if (sinIme.length) avisos.push(`Ningún efecto 'ime' puntúa: ${sinIme.join(', ')}; el subtipo de los tipos que usan esos elementos será poco fiable`);
    }
  }
  return { errores, avisos };
}
