import { readFileSync } from 'node:fs';
import { Motor } from '../js/engine.js';
import { bancoSintetico } from './fixtures.mjs';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
export const tipos = leer('../data/tipos.json');
export const config = leer('../data/config.json');
export const preguntas = bancoSintetico();
export const nuevoMotor = (o = {}) => new Motor({ tipos, preguntas: o.preguntas ?? preguntas, config: { ...config, ...o.config }, semilla: o.semilla ?? 1 });

/** Responde como alguien con afinidad `real`: elige lo que más favorece a ese tipo (con ruido opcional). */
export function responderComo(m, real, { ruido = 0, rnd = Math.random, accento = null } = {}) {
  const i = m.modelo.indice[real];
  const bono = (e) => (accento ? 0.8 * (e.ime[accento] ?? 0) : 0);
  let q;
  while ((q = m.siguiente())) {
    if (q.tipo === 'likert') {
      const x = q.d[i] + bono(q) + ruido * (rnd() - 0.5) * 2;
      m.responder(Math.max(1, Math.min(5, Math.round(3 + 2 * Math.sign(x) * Math.min(1, Math.abs(x))))));
    } else {
      const sc = q.opc.map((o) => o.d[i] + bono(o) + ruido * (rnd() - 0.5) * 2);
      m.responder(sc.indexOf(Math.max(...sc)));
    }
  }
  return m;
}
export const fasesDe = (m) => m.historial.reduce((a, h) => ({ ...a, [h.fase]: (a[h.fase] ?? 0) + 1 }), {});
