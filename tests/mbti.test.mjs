import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Motor } from '../js/engine.js';
import { validarBanco } from '../js/schema.js';
import { buscarJerga } from '../tools/jerga.mjs';
import { MBTI_CODIGOS, ESCAPE_MBTI, condicion, leerTabla, preguntaMbti } from '../tools/mbti.mjs';
import { respuestaComo } from './helpers.mjs';

const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const tipos = leer('../data/tipos.json');
const config = leer('../data/config.json');
const banco = leer('../data/preguntas.json').preguntas;
const SOCIO = tipos.tipos.map((t) => t.codigo);
const textoTabla = readFileSync(new URL('../docs/fuentes-gemini/mbti-tabla.md', import.meta.url), 'utf8');
const { tabla, errores } = leerTabla(textoTabla, SOCIO);
const G26 = banco.find((q) => q.tema === 'mbti');

test('Tabla MBTI: la de Gemini se lee sin errores; cada MBTI cubre los 16 sociotipos una sola vez', () => {
  assert.deepEqual(errores, []);
  assert.equal(Object.keys(tabla).length, 16);
  for (const c of MBTI_CODIGOS) {
    const f = tabla[c];
    const todos = [...f.P.map((x) => x.t), ...f.S.map((x) => x.t), ...f.R];
    assert.equal(new Set(todos).size, 16, c);
    assert.ok(f.P.length >= 1, c);
    for (const r of [...f.P, ...f.S]) assert.ok(r.b.length >= 2, `${c} ${r.t}: condiciones base`);
  }
  const ilE = tabla.ENTP.P.find((x) => x.t === 'ILE');
  assert.deepEqual(ilE.b, ['r:estatico_dinamico:Estático', 'd:T', 'r:emotivista_constructivista:Constructivista']);
  assert.ok(ilE.m.includes('r:decisivo_juicioso:Juicioso'), '«Judicioso» de Gemini se normaliza a «Juicioso»');
  assert.deepEqual(tabla.ENTJ.P.find((x) => x.t === 'SLE').m.slice(0, 2), ['g:G21:A', 'g:G11:C']);
});

test('Tabla MBTI: condiciones y errores de formato', () => {
  assert.equal(condicion('G03 Estático'), 'r:estatico_dinamico:Estático');
  assert.equal(condicion('G07 Ético'), 'd:F');
  assert.equal(condicion('G01 Intro'), 'd:I');
  assert.equal(condicion('G13=A'), 'g:G13:A');
  assert.equal(condicion('G03=A'), null); // G03 no es de dimensionalidad
  assert.equal(condicion('G99 Algo'), null);
  const e = leerTabla('1) ENTP\n- Principales:\n  * ILE: G03 Raro + G07 Lógico\n  * ZZZ: G03 Estático\n- Resta: SEI, XXX\n1) ENTP\n1) ABCD', SOCIO).errores.join('\n');
  for (const frag of ['no reconocida', 'no es un sociotipo', 'repetido', 'no es un tipo MBTI', 'falta el tipo ISTJ', 'una sola vez']) assert.ok(e.includes(frag), frag);
});

test('Pregunta MBTI en el banco: la 24.ª, 16 opciones + escape neutro al final, sin jerga', () => {
  assert.ok(G26, 'la G26 está en el banco');
  assert.equal(G26.id, 'G26'); assert.equal(G26.orden, 24); assert.equal(G26.opciones.length, 17);
  assert.deepEqual(G26.opciones.slice(0, 16).map((o) => o.texto).sort(), [...MBTI_CODIGOS].sort());
  const escape = G26.opciones.at(-1);
  assert.equal(escape.texto, ESCAPE_MBTI); assert.equal(escape.neutra, true); assert.deepEqual(escape.efectos, {});
  assert.equal(buscarJerga(G26.texto), null);
  G26.opciones.forEach((o) => assert.equal(buscarJerga(o.texto), null, o.texto));
  assert.deepEqual(preguntaMbti(tabla, { orden: 24 }), G26, 'el banco coincide con la tabla');
  assert.deepEqual(validarBanco(banco, tipos, config).errores, []);
  const mala = JSON.parse(JSON.stringify(banco.find((q) => q.parte === 'general')));
  mala.opciones.push(...mala.opciones.slice(0, 3));
  assert.ok(validarBanco([mala], tipos, config).errores.some((x) => x.includes('de 2 a 5')));
});

/** Contesta las 23 primeras como una persona de tipo `real` y devuelve el motor justo antes de la pregunta MBTI. */
function hasta26(real) {
  const m = new Motor({ tipos, preguntas: banco, config, semilla: 1 });
  let q;
  while ((q = m.siguiente()) && q.id !== 'G26') m.responder(respuestaComo(q, m.modelo.indice[real]));
  assert.equal(q.id, 'G26'); assert.equal(q.numero, 24);
  return m;
}
const declarar = (m, mbti) => { const antes = [...m.puntajes]; m.responder(mbti === null ? 16 : MBTI_CODIGOS.indexOf(mbti)); return m.puntajes.map((x, i) => Math.round((x - antes[i]) * 1000) / 1000); };

test('Pista MBTI: «No conozco mi MBTI» no mueve ningún puntaje', () => {
  const d = declarar(hasta26('ILE'), null);
  assert.ok(d.every((x) => x === 0));
});

test('Pista MBTI: ENTP con respuestas de ILE da el bono máximo a ILE y resta a los incompatibles (más si contradicen G07 o G01)', () => {
  const m = hasta26('ILE');
  const ix = m.modelo.indice;
  const d = declarar(m, 'ENTP');
  assert.equal(d[ix.ILE], 1.5, 'principal con sinergia base y de Reinin');
  assert.equal(d[ix.LIE], 0, 'listado, pero sus condiciones (Dinámico, Emotivista…) no coinciden: sin sinergia, 0');
  assert.equal(d[ix.SEI], -1.25, 'incompatible y contradice a la vez G07 (Ético) y G01 (Introvertido)');
  assert.equal(d[ix.LSI], -1.25, 'incompatible que contradice G01 (es introvertido)');
  assert.equal(d[ix.LSE], -0.75, 'incompatible que no contradice ni G07 ni G01');
});

test('Pista MBTI: si G07 contradice al candidato, no cobra bono; el sociotipo declarado pero opuesto en G07 solo se queda sin bono', () => {
  const m = hasta26('ESE'); // persona ética
  const ix = m.modelo.indice;
  const d = declarar(m, 'ENTP'); // ENTP favorece lógicos
  assert.ok(d[ix.ILE] <= 0 && d[ix.LIE] <= 0 && d[ix.LII] <= 0 && d[ix.SLE] <= 0, 'ningún lógico cobra bono');
  assert.ok(d[ix.IEE] > 0 || d[ix.EIE] >= 0, 'los éticos de la fila (IEE principal) sí pueden cobrar');
});

test('Pista MBTI: piso del Top 6: un sociotipo fuera de los 6 primeros no cobra bono', () => {
  const m = hasta26('ILE');
  const ix = m.modelo.indice;
  m.puntajes[ix.ILE] -= 1000; // ILE fuera del Top 6 aunque sus respuestas coincidan
  const d = declarar(m, 'ENTP');
  assert.equal(d[ix.ILE], 0);
});

test('Pista MBTI: recorrido normal de 46 (24 + 22) con tope 64', () => {
  assert.equal(config.partes.general, 24); assert.equal(config.maximoTotal + config.desempate.maximo, 64);
  const m = new Motor({ tipos, preguntas: banco, config, semilla: 1 });
  let q;
  while ((q = m.siguiente())) { m.responder(q.id === 'G26' ? MBTI_CODIGOS.indexOf('ENTP') : respuestaComo(q, m.modelo.indice.ILE)); assert.ok(m.n <= 64); }
  assert.equal(m.finalizado, true);
  assert.equal(m.n, 46);
  assert.equal(m.resultado().ganador.codigo, 'ILE');
});

test('Pista MBTI: guardar y cargar reproduce el mismo estado (el bono es determinista)', () => {
  const m = hasta26('LII'); m.responder(MBTI_CODIGOS.indexOf('INTP'));
  const g = m.guardar();
  const m2 = new Motor({ tipos, preguntas: banco, config, semilla: 1 });
  assert.equal(m2.cargar(g), true);
  assert.deepEqual(m2.puntajes.map((x) => Math.round(x * 1e6)), m.puntajes.map((x) => Math.round(x * 1e6)));
});
