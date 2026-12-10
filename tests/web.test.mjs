import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textoCompartir, lineasTarjeta, pct, CREDITO_TEXTO } from '../js/share.js';
import { urlAvatar, VARIANTES } from '../js/avatars.js';
import { validarBanco } from '../js/schema.js';
import { tipos, config, nuevoMotor, responderComo } from './helpers.mjs';

const resultado = () => responderComo(nuevoMotor(), 'ESI').resultado();

test('Texto para compartir: subtipo, notación Jung, apodo y top 3 (nunca el tipo a secas)', () => {
  const r = resultado();
  const t = textoCompartir(r);
  assert.match(t, /ESI-(Fi|Se) \(ISFj\)/);
  assert.ok(t.includes(r.ganador.apodo));
  r.top.forEach((v) => assert.ok(t.includes(`${pct(v.prob)} ${v.codigo}`)));
  assert.equal(t.match(/\d+% [A-Z]{3}(?!-)/g), null, 'ninguna variante del top sin subtipo');
});
test('Datos de la tarjeta: titular con subtipo, Jung, quadra, top 3 y crédito exacto', () => {
  const L = lineasTarjeta(resultado());
  assert.match(L.titulo, /^ESI-(Fi|Se)$/);
  assert.equal(L.jung, 'ISFj');
  assert.equal(L.quadra, 'Quadra Gamma');
  assert.equal(L.top.length, 3);
  L.top.forEach((t) => assert.match(t.etiqueta, /^[A-Z]{3}-[NSTF][ei]$/));
  assert.equal(L.credito, 'Ilustraciones de personajes por @binkybee_art. Proyecto comunitario sin fines de lucro.');
  assert.equal(CREDITO_TEXTO, L.credito);
});
test('Personajes: tres por sociotipo con el nombre de archivo acordado y existentes en assets/avatars', () => {
  assert.deepEqual(VARIANTES, [1, 2, 3]);
  assert.equal(urlAvatar('ESI', 2), 'assets/avatars/ESI-2.webp');
  for (const t of tipos.tipos) for (const v of VARIANTES) {
    assert.doesNotThrow(() => readFileSync(new URL(`../${urlAvatar(t.codigo, v)}`, import.meta.url)), `${t.codigo}-${v}`);
  }
});
test('El HTML de la portada incluye el crédito exacto del encargo y la fuente autoalojada', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('Ilustraciones de personajes por <a href="https://www.instagram.com/binkybee_art/" target="_blank" rel="noopener noreferrer">@binkybee_art</a>. Proyecto comunitario sin fines de lucro.'));
  assert.ok(readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8').includes('bricolage-latin.woff2'));
});
test('Banco de relleno (mientras exista): válido, marcado y con textos genéricos', (t) => {
  const banco = JSON.parse(readFileSync(new URL('../data/preguntas.json', import.meta.url), 'utf8'));
  if (!banco._placeholder) return t.skip('hay un banco real');
  assert.deepEqual(validarBanco(banco.preguntas, tipos, config).errores, []);
  assert.ok(banco.preguntas.every((q) => q.texto === 'Pregunta'));
  assert.ok(banco.preguntas.filter((q) => q.tipo === 'choice').every((q) => q.opciones.every((o) => /^Opción [A-D]$/.test(o.texto))));
  for (const tp of tipos.tipos) assert.ok(banco.preguntas.filter((q) => q.parte === 'especial' && q.paraTipo === tp.codigo).length >= 15, tp.codigo);
});

test('El crédito de la tarjeta se parte en dos líneas sin perder texto', async () => {
  const { lineasCredito, CREDITO_TEXTO } = await import('../js/share.js');
  const l = lineasCredito();
  assert.equal(l.length, 2);
  assert.equal(l.join(' '), CREDITO_TEXTO);
  assert.ok(l.every((x) => x.length < 50));
});
