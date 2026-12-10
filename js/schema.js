// Validación del banco de preguntas. Devuelve {errores, avisos}.
import { IME, construirModelo } from './model.js';
import { FASES } from './engine.js';

const SOLO_OPCION = ['filtro', 'desempate'];
const CLAVES_EFECTO = ['tipos', 'ime', 'dic', 'quadra', 'temperamento', 'rasgo', 'nivel', 'subtipo'];
// Autopercepción de nivel: la dimensionalidad se mide con situaciones, no preguntando «qué tan bueno eres en X».
const AUTOEVALUACION = /qu[eé] tan (bueno|buena|bien)|cu[aá]n (bueno|buena|bien)|soy (muy )?(bueno|buena) (en|para)|mi punto m[aá]s fuerte/i;

export function validarBanco(preguntas, datosTipos, config) {
  const errores = [];
  const avisos = [];
  const modelo = construirModelo(datosTipos, config?.posiciones);
  const ids = new Set();
  const rasgosDefinidos = new Set(modelo.tipos.flatMap((t) => Object.keys(t.rasgos)));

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
    if ('dimension' in q) errores.push(`${d}: el campo 'dimension' se renombró a 'tema'`);
    if (q.paraTipos && !(Array.isArray(q.paraTipos) && q.paraTipos.every((c) => c in modelo.indice))) errores.push(`${d}: 'paraTipos' debe ser una lista de códigos de sociotipo`);
    if (!Array.isArray(q.etapas) || !q.etapas.length) errores.push(`${d}: 'etapas' debe ser una lista no vacía`);
    else {
      q.etapas.forEach((e) => { if (!FASES.includes(e)) errores.push(`${d}: etapa desconocida '${e}' (válidas: ${FASES.join(', ')})`); });
      if (q.tipo !== 'choice') SOLO_OPCION.forEach((e) => { if (q.etapas.includes(e)) errores.push(`${d}: la etapa '${e}' exige tipo 'choice'`); });
    }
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
    const f = config.fases;
    const necesarias = { general: f.general, filtro: f.filtro, falsacion: f.falsacion.max, desempate: f.desempate, subtipo: f.subtipo.max };
    for (const fase of FASES) {
      const n = preguntas.filter((q) => q.etapas?.includes(fase) && (!SOLO_OPCION.includes(fase) || q.tipo === 'choice')).length;
      if (n < necesarias[fase]) errores.push(`Fase '${fase}': hay ${n} preguntas elegibles y se necesitan al menos ${necesarias[fase]}`);
      else if (n < necesarias[fase] * 3) avisos.push(`Fase '${fase}': solo ${n} elegibles (necesarias ${necesarias[fase]}); se recomienda ≥ ${necesarias[fase] * 3} para que el test se adapte de verdad`);
    }
    if (preguntas.length) {
      const imeUsados = new Set(JSON.stringify(preguntas).match(/"(?:N|S|T|F)[ei]"(?=\s*:)/g)?.map((s) => s.slice(1, 3)));
      const sinIme = IME.filter((e) => !imeUsados.has(e));
      if (sinIme.length) avisos.push(`Ningún efecto 'ime' puntúa: ${sinIme.join(', ')}; el subtipo de los tipos que usan esos elementos será poco fiable`);
      const sinNivel = IME.filter((e) => !JSON.stringify(preguntas).includes(`"elemento":"${e}"`) && !JSON.stringify(preguntas).includes(`"elemento": "${e}"`));
      if (sinNivel.length) avisos.push(`Sin preguntas de 'nivel' (dimensionalidad) para: ${sinNivel.join(', ')}`);
      // Cada tipo debería poder subir: cuántos subtipos tienen ≥2 preguntas que midan F1 vs F2
      const sinSub = modelo.tipos.filter((t) => preguntas.filter((q) => {
        const s = JSON.stringify(q);
        return s.includes(`"${t.posiciones[0]}"`) && s.includes(`"${t.posiciones[1]}"`) || q.paraTipos?.includes(t.codigo);
      }).length < f.subtipo.min).map((t) => t.codigo);
      if (sinSub.length) avisos.push(`Pocas preguntas de balance F1/F2 para: ${sinSub.join(', ')}`);
    }
  }
  return { errores, avisos };
}
