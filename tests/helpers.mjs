import { readFileSync } from 'node:fs';
import { Motor } from '../js/engine.js';
import { bancoSintetico } from './fixtures.mjs';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
export const tipos = leer('../data/tipos.json');
export const config = leer('../data/config.json');
export const preguntas = bancoSintetico();
export const nuevoMotor = (o = {}) => new Motor({ tipos, preguntas: o.preguntas ?? preguntas, config: { ...config, ...o.config }, semilla: o.semilla ?? 1 });

/** Elige la respuesta que más favorece al tipo `real` (con ruido opcional). */
/** `evita`: índice de un tipo al que NO se quiere favorecer; solo desempata entre respuestas igual de buenas para `i`. */
export function respuestaComo(q, i, { ruido = 0, rnd = Math.random, accento = null, evita = null } = {}) {
  const bono = (e) => (accento ? 0.8 * (e.ime[accento] ?? 0) : 0) - (evita === null ? 0 : 0.01 * e.d[evita]);
  if (q.tipo === 'likert') {
    const x = q.d[i] + bono(q) + ruido * (rnd() - 0.5) * 2;
    return Math.max(1, Math.min(5, Math.round(3 + 2 * Math.sign(x) * Math.min(1, Math.abs(x)))));
  }
  const sc = q.opc.map((o) => o.d[i] + bono(o) + ruido * (rnd() - 0.5) * 2);
  return sc.indexOf(Math.max(...sc));
}

/** Responde como alguien con afinidad `real` hasta terminar. `cambiaEn`: {n, real} cambia de personaje a mitad del test. */
export function responderComo(m, real, { cambiaEn = null, ...opc } = {}) {
  let q;
  while ((q = m.siguiente())) {
    const quien = cambiaEn && m.n >= cambiaEn.n ? cambiaEn.real : real;
    const cambiado = cambiaEn && m.n >= cambiaEn.n;
    m.responder(respuestaComo(q, m.modelo.indice[quien], { ...opc, evita: cambiado ? m.modelo.indice[real] : null }));
  }
  return m;
}
export const fasesDe = (m) => m.historial.reduce((a, h) => ({ ...a, [h.fase]: (a[h.fase] ?? 0) + 1 }), {});
