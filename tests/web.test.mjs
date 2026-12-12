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
  r.top.slice(0, 3).forEach((v) => assert.ok(t.includes(`${pct(v.prob)} ${v.codigo}`)));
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
test('Banco: válido; lo que lleva «relleno» tiene textos genéricos y lo real no', () => {
  const banco = JSON.parse(readFileSync(new URL('../data/preguntas.json', import.meta.url), 'utf8'));
  assert.deepEqual(validarBanco(banco.preguntas, tipos, config).errores, []);
  const relleno = banco.preguntas.filter((q) => q.relleno);
  assert.ok(relleno.every((q) => q.texto === 'Pregunta'));
  assert.ok(relleno.filter((q) => q.tipo === 'choice').every((q) => q.opciones.every((o) => /^Opción [A-D]$/.test(o.texto))));
  assert.ok(banco.preguntas.filter((q) => !q.relleno).every((q) => q.texto !== 'Pregunta' && q.texto.length > 10));
  for (const tp of tipos.tipos) assert.ok(banco.preguntas.filter((q) => q.parte === 'especial' && q.paraTipo === tp.codigo).length >= 15, tp.codigo);
});

test('El crédito de la tarjeta se parte en dos líneas sin perder texto', async () => {
  const { lineasCredito, CREDITO_TEXTO } = await import('../js/share.js');
  const l = lineasCredito();
  assert.equal(l.length, 2);
  assert.equal(l.join(' '), CREDITO_TEXTO);
  assert.ok(l.every((x) => x.length < 50));
});

test('Portada: personajes fijos por tipo y encuadre por imagen (bustos.json) para los 48 avatares', async () => {
  const { BUSTO_PORTADA } = await import('../js/avatars.js');
  const bustos = JSON.parse(readFileSync(new URL('../assets/avatars/bustos.json', import.meta.url), 'utf8'));
  for (const t of tipos.tipos) {
    assert.ok([1, 2, 3].includes(BUSTO_PORTADA[t.codigo]), `${t.codigo}: variante de portada`);
    for (const v of VARIANTES) {
      const e = bustos[`${t.codigo}-${v}`];
      assert.ok(e, `${t.codigo}-${v}: falta el encuadre`);
      assert.ok(e.bs >= 150 && e.bs <= 400, `${t.codigo}-${v}: escala fuera de rango (${e.bs})`);
      assert.ok(e.bx <= 0 && e.bx > -e.bs + 100, `${t.codigo}-${v}: desplazamiento horizontal (${e.bx})`);
      assert.ok(e.by <= 0 && e.by > -e.bs + 100, `${t.codigo}-${v}: desplazamiento vertical (${e.by})`);
    }
  }
  assert.equal(Object.keys(BUSTO_PORTADA).length, 16);
});
test('Portada: texto breve, sin explicar la estructura del test', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const portada = app.slice(app.indexOf('function portada()'), app.indexOf('// ---------- entre partes'));
  assert.ok(portada.includes('Descubre tu sociotipo y tu subtipo.'));
  assert.ok(!/Dos tests en uno|hasta 5\d|prueba de contraste/.test(portada));
  assert.ok(portada.includes('datos.config.partes.general + datos.config.partes.especial'), 'el total de la portada se deriva de la configuración');
  assert.ok(portada.includes('Test adaptativo') && portada.includes('datos.config.maximoTotal'), 'la portada avisa de que el número de preguntas varía');
  assert.ok(!portada.includes('azar'));
});
test('La interfaz deja la opción neutra («ninguna de las anteriores») siempre al final al barajar', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /neutra === true\) - \(q\.opc\[b\]\.neutra === true\)/);
});

test('Pausa entre partes: camino de 3 hitos y fondo de color de una quadra que no es la del tipo probado; sin personajes ni rótulos', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  assert.match(app, /class="ruta-test"/);
  assert.match(app, /\[1, 2, 3\]\.map/);
  const f = app.slice(app.indexOf('function fondoPausa'), app.indexOf('function intersticio'));
  for (const campo of ['motor.visitados']) assert.ok(f.includes(campo), campo);
  const i = app.slice(app.indexOf('function intersticio'), app.indexOf('// ---------- pregunta'));
  assert.ok(i.includes('pausa-fondo') && i.includes('aria-hidden="true"'));
  assert.ok(!i.includes('busto(') && !i.includes('urlPersonaje(') && !i.includes('<img'), 'sin personajes en las pausas');
  assert.ok(css.includes('.pausa-fondo') && css.includes('.ruta-test') && !css.includes('.vaga'));
});

test('Pregunta MBTI: cuadrícula 4×4 sin barajar, escape a ancho completo y sin atajos de teclado', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  assert.match(app, /q\.tema === 'mbti'/);
  assert.match(app, /class="opciones mbti"/);
  assert.match(app, /g-\$\{grupo\(o\.texto\)\}/); // color por grupo: NT, NF, SJ, SP
  assert.ok(app.includes("'INTJ INTP ENTJ ENTP INFJ INFP ENFJ ENFP ISTJ ISFJ ESTJ ESFJ ISTP ISFP ESTP ESFP'"), 'una fila por color');
  assert.match(app, /querySelector\('\.opciones\.mbti'\)\) return;/); // las teclas 1–5 no eligen casillas del MBTI
  assert.ok(css.includes('.opciones.mbti { grid-template-columns: repeat(4, 1fr)') && css.includes('.opcion.escape { grid-column: 1 / -1'));
});
