import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Motor } from '../js/engine.js';
import { validarBanco } from '../js/schema.js';
import { CUARTETOS, construirDesempates } from '../tools/importar-desempates.mjs';
import { respuestaComo } from './helpers.mjs';

const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const tipos = leer('../data/tipos.json');
const config = leer('../data/config.json');
const real = leer('../data/preguntas.json').preguntas;

// Fuente de PRUEBA (no son los textos definitivos): 4 opciones por cuarteto.
const fuente = Object.fromEntries(Object.keys(CUARTETOS).map((c) => [c, { enunciado: `Pregunta de prueba del cuarteto ${c}`, opciones: ['Opción uno de prueba', 'Opción dos de prueba', 'Opción tres de prueba', 'Opción cuatro de prueba'] }]));
const { preguntas: desempates, errores } = construirDesempates(fuente);
const conDesempates = [...real.filter((q) => q.parte !== 'desempate'), ...desempates];

test('Desempates: se construyen 4 preguntas (una por cuarteto) con +2.5 al tipo elegido y −1.5 a los otros tres, sin neutra', () => {
  assert.deepEqual(errores, []);
  assert.equal(desempates.length, 4);
  for (const q of desempates) {
    assert.equal(q.parte, 'desempate'); assert.equal(q.opciones.length, 4);
    q.opciones.forEach((o, i) => {
      assert.ok(!o.neutra);
      assert.deepEqual(Object.values(o.efectos.tipos).sort((a, b) => a - b), [-1.5, -1.5, -1.5, 2.5]);
      assert.equal(o.efectos.tipos[q.tipos[i]], 2.5);
    });
  }
  assert.deepEqual(validarBanco(conDesempates, tipos, config).errores, []);
});

test('Desempates: errores de formato (jerga, opción neutra, número de opciones, texto largo, cuarteto que falta)', () => {
  const mala = { EN: { enunciado: 'Con tu función Ne fuerte, ¿qué haces?', opciones: ['a', 'b', 'Ninguna de las anteriores.', 'd'] }, ES: { enunciado: 'x', opciones: ['solo una'] }, IN: { enunciado: 'x', opciones: ['a', 'b', 'c', Array(60).fill('palabra').join(' ')] } };
  const e = construirDesempates(mala).errores.join('\n');
  for (const frag of ['jerga', 'sin opción neutra'.replace('sin', 'no llevan'), 'deben ser 4 opciones', 'máximo 40', 'falta el cuarteto IS']) assert.ok(e.includes(frag), frag);
});

test('Desempates: con cuarteto empatado se lanza la pregunta, una sola vez por cuarteto y como mucho 2 por sesión; el recorrido sigue siendo válido', () => {
  const cfg = { ...config };
  assert.deepEqual(cfg.desempate, { banda: 2.0, minTipos: 2, maximo: 2 });
  assert.equal(cfg.maximoTotal + cfg.desempate.maximo, 64);
  let lanzados = 0;
  for (const semilla of [1, 2, 3, 4, 5, 6]) {
    const m = new Motor({ tipos, preguntas: conDesempates, config: cfg, semilla });
    let q; let i = 0; const vistas = [];
    while ((q = m.siguiente())) {
      if (q.parte === 'desempate') { vistas.push(q.cuarteto); assert.equal(q.fase, 'desempate'); m.responder(0); continue; }
      // respuestas poco informativas (siempre la segunda opción) para provocar empates en el cuarteto
      m.responder(q.tipo === 'likert' ? 3 : Math.min(1, q.opc.length - 1)); i++;
    }
    assert.equal(new Set(vistas).size, vistas.length, 'una vez por cuarteto');
    assert.ok(vistas.length <= 2, `como mucho 2 desempates (hubo ${vistas.length})`);
    assert.ok(m.n <= 64);
    assert.equal(m.finalizado, true);
    const ids = m.historial.map((h) => h.id); assert.equal(new Set(ids).size, ids.length);
    lanzados += vistas.length;
  }
  assert.ok(lanzados > 0, 'en alguna partida con respuestas poco informativas se lanza algún desempate');
});

test('Desempates: sin las preguntas en el banco el motor sigue funcionando (mecanismo inactivo)', () => {
  const m = new Motor({ tipos, preguntas: real.filter((q) => q.parte !== 'desempate'), config, semilla: 1 });
  let q;
  while ((q = m.siguiente())) m.responder(respuestaComo(q, m.modelo.indice.ESI));
  assert.equal(m.finalizado, true); assert.equal(m.n, 46);
});
