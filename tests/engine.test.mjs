import test from 'node:test';
import assert from 'node:assert/strict';
import { construirModelo } from '../js/model.js';
import { compilarEfectos, compilarBanco, Motor } from '../js/engine.js';
import { validarBanco } from '../js/schema.js';
import { tipos, config, preguntas, nuevoMotor, responderComo, respuestaComo, fasesDe } from './helpers.mjs';

const modelo = construirModelo(tipos, config.posiciones);
const T = (c) => modelo.tipos[modelo.indice[c]];
const cod = (m, i) => m.modelo.tipos[i].codigo;

// ================================================================ modelo
test('Modelo A: posiciones conocidas', () => {
  assert.deepEqual(T('ILE').posiciones, ['Ne', 'Ti', 'Se', 'Fi', 'Si', 'Fe', 'Ni', 'Te']);
  assert.equal(T('ESI').polr, 'Ne');
  assert.equal(T('LII').polr, 'Se');
  assert.equal(T('SEI').polr, 'Te');
});
test('Dualidad: sugestiva+movilizadora = ego del dual; ignorante+demostrativa = super-ego del dual', () => {
  const dual = (t) => modelo.tipos.find((u) => u.quadra === t.quadra && u.dic[0] !== t.dic[0] && u.dic[1] !== t.dic[1] && u.dic[2] !== t.dic[2] && u.dic[3] === t.dic[3]);
  for (const t of modelo.tipos) {
    const d = dual(t);
    assert.deepEqual(t.posiciones.slice(4, 6), d.posiciones.slice(0, 2), `${t.codigo} ego del dual`);
    assert.deepEqual(t.posiciones.slice(6, 8), d.posiciones.slice(2, 4), `${t.codigo} super-ego del dual`);
  }
});
test('16 tipos únicos, 4 por quadra', () => {
  assert.equal(new Set(modelo.tipos.map((t) => t.posiciones.join())).size, 16);
  for (const q of modelo.quadras) assert.equal(modelo.tipos.filter((t) => t.quadra === q).length, 4);
});
test('Dimensionalidad por posición y nivel práctico (1D/2D/3D+)', () => {
  const esi = T('ESI');
  assert.deepEqual(esi.posiciones.map((e) => esi.nivelDeIme[e]), [3, 3, 2, 1, 1, 2, 3, 3]);
  assert.deepEqual(modelo.posAttr.map((p) => p.dim), [4, 3, 2, 1, 1, 2, 3, 4]);
  assert.deepEqual(modelo.posAttr.map((p) => p.valorada), [true, true, false, false, true, true, false, false]);
});
test('Tipo espejo: base y creativa intercambiadas, J/P opuesta', () => {
  assert.equal(T('ESI').espejo, 'SEE');
  assert.equal(T('ILE').espejo, 'LII');
  for (const t of modelo.tipos) { assert.equal(T(t.espejo).espejo, t.codigo); assert.notEqual(T(t.espejo).dic[3], t.dic[3]); }
});
const JUNG = { ILE: 'ENTp', SEI: 'ISFp', ESE: 'ESFj', LII: 'INTj', EIE: 'ENFj', LSI: 'ISTj', SLE: 'ESTp', IEI: 'INFp',
  SEE: 'ESFp', ILI: 'INTp', LIE: 'ENTj', ESI: 'ISFj', IEE: 'ENFp', SLI: 'ISTp', LSE: 'ESTj', EII: 'INFj' };
test('Notación Jung: las 16 correspondencias derivadas coinciden con las etiquetas del arte', () => {
  for (const [c, j] of Object.entries(JUNG)) assert.equal(T(c).jung, j, c);
  const t2 = structuredClone(tipos);
  t2.tipos.find((t) => t.codigo === 'ESI').jung = 'XXXx';
  assert.equal(construirModelo(t2, config.posiciones).tipos[11].jung, 'XXXx');
});

// ================================================================ efectos
test('Penalización asimétrica de nivel: exacta +w, parcial +0,4w, contradicción −2,5w', () => {
  const ef = (nivel, actitud) => compilarEfectos({ nivel: [{ elemento: 'Ne', nivel, actitud }] }, modelo, config);
  const i = (c) => modelo.indice[c];
  const r = ef(1, 'rechazo');
  assert.equal(r.d[i('ESI')], 1);
  assert.equal(r.d[i('SEI')], 0.4); // Ne es su Sugestiva (alivio), no su PoLR
  assert.equal(r.d[i('ILE')], -2.5);
  assert.equal(r.sev[i('ILE')], 1);
  assert.equal(ef(1).d[i('SEI')], 1);
  assert.equal(ef(2).d[i('ESI')], 0);
});
test('Rasgos: solo puntúan si el tipo los define', () => {
  const t2 = structuredClone(tipos);
  t2.tipos.forEach((t) => { delete t.rasgos; }); // sin rasgos definidos no puntúa nadie
  t2.tipos.find((t) => t.codigo === 'ESI').rasgos = { estatico_dinamico: 'Estático' };
  const m2 = construirModelo(t2, config.posiciones);
  const r = compilarEfectos({ rasgo: { 'estatico_dinamico:Estático': 1 } }, m2, config);
  assert.equal(r.d[m2.indice.ESI], 1);
  assert.equal(r.d[m2.indice.ILE], 0);
});

// ================================================================ validación del banco
test('Banco sintético válido (general + 16 divisiones); banco vacío informa qué falta', () => {
  assert.deepEqual(validarBanco(preguntas, tipos, config).errores, []);
  const vacio = validarBanco([], tipos, config).errores;
  assert.equal(vacio.length, 17); // la parte general + una división por cada tipo
  assert.ok(vacio.some((e) => e.startsWith('División de ESI')));
});
test('Cada división del banco sintético tiene 18 preguntas y 5 de subtipo', () => {
  for (const t of modelo.tipos) {
    const div = preguntas.filter((q) => q.parte === 'especial' && q.paraTipo === t.codigo);
    assert.equal(div.length, 18, t.codigo);
  }
});
test('Validador rechaza esquemas viejos o mal formados', () => {
  const malas = [
    { id: 'x1', tipo: 'likert', etapas: ['general'], parte: 'general', texto: 't', efectos: { ime: { Ne: 1 } } },
    { id: 'x2', tipo: 'likert', parte: 'especial', texto: 't', efectos: { ime: { Ne: 1 } } },
    { id: 'x3', tipo: 'likert', parte: 'general', paraTipo: 'ESI', texto: 't', efectos: { ime: { Ne: 1 } } },
    { id: 'x4', tipo: 'likert', parte: 'tercera', texto: 't', efectos: { ime: { Ne: 1 } } },
    { id: 'x5', tipo: 'choice', parte: 'general', texto: 't', opciones: [{ texto: 'a', efectos: { nivel: [{ elemento: 'Ne', nivel: 4 }] } }, { texto: 'b', efectos: { ime: { Zz: 1 } } }] },
  ];
  const { errores } = validarBanco(malas, tipos, null);
  assert.ok(errores.some((e) => e.includes("'etapas' ya no existe")));
  assert.ok(errores.some((e) => e.includes("exigen 'paraTipo'")));
  assert.ok(errores.some((e) => e.includes("'paraTipo' solo se usa")));
  assert.ok(errores.some((e) => e.includes("'parte' debe ser")));
  assert.ok(errores.some((e) => e.includes('debe ser 1, 2 o 3')));
  assert.ok(errores.some((e) => e.includes("elemento IME desconocido 'Zz'")));
  const aviso = validarBanco([{ id: 'x6', tipo: 'likert', parte: 'general', texto: '¿Qué tan bueno eres con Ne?', efectos: { ime: { Ne: 1 } } }], tipos, null).avisos;
  assert.ok(aviso.some((a) => a.includes('qué tan bueno')));
});
test('Validador avisa de divisiones sin antítesis y de poca cobertura de subtipo', () => {
  const soloPropio = preguntas.filter((q) => q.parte === 'general').concat(
    Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, parte: 'especial', paraTipo: 'ESI', tipo: 'likert', texto: 't', efectos: { tipos: { ESI: 1 } } })));
  const { avisos } = validarBanco(soloPropio, tipos, config);
  assert.ok(avisos.some((a) => a.includes('División de ESI') && a.includes('solo puntúan a su propio tipo')));
  assert.ok(avisos.some((a) => a.includes('División de ESI') && a.includes('miden Base/Creativa')));
});

// ================================================================ flujo en dos partes
test('Recorrido normal: 20 generales + 15 de la división del tipo probado = 35 y termina', () => {
  const m = responderComo(nuevoMotor(), 'ESI');
  const f = fasesDe(m);
  assert.equal(m.n, 35);
  assert.deepEqual(f, { general: 20, especial: 15 });
  assert.equal(m.ruta, 'confirmado');
  assert.equal(m.motivoFin, 'confirmado');
  assert.equal(m.finalizado, true);
  assert.equal(m.resultado().ganador.codigo, 'ESI');
  assert.deepEqual([...new Set(m.historial.map((h) => h.fase))], ['general', 'especial']);
});
test('La Parte 2 usa solo la división del tipo probado (los 16 tipos)', () => {
  for (const real of ['ESI', 'ILE', 'LII', 'SEE', 'EIE', 'SLI']) {
    const m = responderComo(nuevoMotor(), real);
    const probado = cod(m, m.candidato);
    m.historial.filter((h) => h.fase === 'especial').forEach((h) => {
      const q = m.porId.get(h.id);
      assert.equal(q.parte, 'especial');
      assert.equal(q.paraTipo, probado, `${real}: ${h.id}`);
    });
    m.historial.filter((h) => h.fase === 'general').forEach((h) => assert.equal(m.porId.get(h.id).parte, 'general'));
  }
});
test('Cada división es independiente: el tipo que lidera tras la Parte 1 es el que se prueba', () => {
  const m = nuevoMotor();
  let q;
  while ((q = m.siguiente()) && q.fase === 'general') m.responder(respuestaComo(q, m.modelo.indice.LIE));
  assert.equal(m.fase, 'especial');
  assert.equal(cod(m, m.candidato), 'LIE');
  assert.equal(q.paraTipo, 'LIE');
});
test('Duda → Parte 3: 15 más de otra división y fin en 50 como máximo', () => {
  const m = responderComo(nuevoMotor({ config: { umbralConfianza: 2 } }), 'ILE');
  assert.equal(m.n, 50);
  assert.deepEqual(fasesDe(m), { general: 20, especial: 15, extra: 15 });
  assert.equal(m.motivoFin, 'completo');
  assert.ok(['duda', 'vuelta'].includes(m.ruta));
  assert.notEqual(m.extraTipo, m.candidato);
  const t3 = cod(m, m.extraTipo);
  m.historial.filter((h) => h.fase === 'extra').forEach((h) => assert.equal(m.porId.get(h.id).paraTipo, t3));
});
test('Duda con el líder aún en cabeza: la Parte 3 es la división del segundo tipo más probable', () => {
  const m = nuevoMotor({ config: { umbralConfianza: 2 } });
  let q;
  while ((q = m.siguiente()) && q.fase !== 'extra') m.responder(respuestaComo(q, m.modelo.indice.ILE));
  if (m.ruta === 'duda') assert.equal(m.extraTipo, m.ranking()[1]);
  else assert.equal(m.extraTipo, m.ranking()[0]);
});
test('Vuelta: si la prueba apunta a otro tipo, la Parte 3 es la división del nuevo líder (LII → ILI)', () => {
  // Se responde como LII la Parte 1 y como ILI la Parte 2, que contiene la antítesis de ILI.
  // El banco sintético se calibró con la ponderación antigua de las divisiones (×2 y contradicción ×2.5).
  const m = responderComo(nuevoMotor({ config: { pesoEspecial: 2, amplificacionContradiccionEspecial: 2.5 } }), 'LII', { cambiaEn: { n: 20, real: 'ILI' } });
  assert.equal(cod(m, m.candidato), 'LII');
  assert.notEqual(m.ruta, 'confirmado');
  assert.equal(m.n, 50);
  assert.ok(m.hitos[1].probado === 'LII');
  const r = m.resultado();
  assert.equal(r.trayectoria.primero, 'LII');
  if (m.ruta === 'vuelta') {
    assert.equal(cod(m, m.extraTipo), r.trayectoria.hitos[1].top[0].codigo, 'la Parte 3 prueba al líder tras la Parte 2');
    assert.equal(r.trayectoria.seMantuvo, false);
  }
});
test('Las preguntas especiales también puntúan a otros tipos (evidencia indirecta, sin hacerles su división)', () => {
  const m = nuevoMotor();
  let q;
  while ((q = m.siguiente()) && q.fase === 'general') m.responder(respuestaComo(q, m.modelo.indice.LII));
  assert.equal(q.fase, 'especial');
  const antes = [...m.puntajes];
  m.responder(respuestaComo(q, m.modelo.indice.LII));
  const cambiados = m.puntajes.map((v, i) => (v !== antes[i] ? cod(m, i) : null)).filter(Boolean);
  assert.ok(cambiados.length > 1, `solo cambió ${cambiados}`);
  assert.ok(cambiados.some((c) => c !== 'LII'));
});
test('Las respuestas especiales pesan pesoEspecial veces más que las generales', () => {
  const base = (peso) => {
    const m = nuevoMotor({ config: { pesoEspecial: peso } });
    let q;
    while ((q = m.siguiente()) && q.fase === 'general') m.responder(respuestaComo(q, m.modelo.indice.LII));
    const antes = [...m.puntajes];
    // se responde la opción del tipo rival ILI: sube ILI (positivo, sin amplificación de contradicción)
    const op = q.tipo === 'choice' ? q.opc.findIndex((o) => o.d[m.modelo.indice.ILI] > o.d[m.modelo.indice.LII]) : 5;
    m.responder(op < 0 ? 0 : op);
    return m.puntajes[m.modelo.indice.ILI] - antes[m.modelo.indice.ILI];
  };
  const d1 = base(1); const d3 = base(3);
  assert.ok(Math.abs(d3 - 3 * d1) < 1e-9 || d1 === 0, `d1=${d1} d3=${d3}`);
});
test('Cuota de subtipo: cada división mide Base/Creativa en al menos minimoSubtipoEspecial preguntas', () => {
  for (const real of ['ESI', 'LIE', 'IEE']) {
    const m = responderComo(nuevoMotor(), real);
    const t = m.candidato;
    const toca = m.historial.filter((h) => h.fase === 'especial').filter((h) => m._tocaSubtipo(m.porId.get(h.id), t)).length;
    assert.ok(toca >= config.minimoSubtipoEspecial, `${real}: ${toca}`);
  }
});
test('Nunca repite preguntas y siempre termina entre 35 y 50', () => {
  for (const real of ['ILE', 'SEI', 'LIE', 'EII', 'SLE']) {
    for (const umbral of [0.55, 2]) {
      const m = responderComo(nuevoMotor({ semilla: 7, config: { umbralConfianza: umbral } }), real, { ruido: 1.5 });
      const ids = m.historial.map((h) => h.id);
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(m.n === 35 || m.n === 50, `${real} n=${m.n}`);
      assert.equal(m.finalizado, true);
    }
  }
});
test('Con maxContradicciones=-1 el líder nunca se confirma en 35', () => {
  const m = responderComo(nuevoMotor({ config: { maxContradicciones: -1 } }), 'ESI');
  assert.equal(m.n, 50);
});
test('totalEstimado anuncia 35 y pasa a 50 solo si se activa la Parte 3', () => {
  const m = nuevoMotor({ config: { umbralConfianza: 2 } });
  assert.equal(m.totalEstimado, 35);
  let q;
  while ((q = m.siguiente())) {
    m.responder(respuestaComo(q, m.modelo.indice.ESI));
    if (m.fase === 'extra') break;
  }
  assert.equal(m.totalEstimado, 50);
  assert.equal(m.siguiente().parteNumero, 3);
});
test('Trayectoria: la Parte 1, la prueba de contraste y el resultado final', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.deepEqual(r.trayectoria.hitos.map((h) => h.parte), [1, 2, 'final']);
  assert.equal(r.trayectoria.primero, 'ESI');
  assert.equal(r.trayectoria.seMantuvo, true);
  assert.equal(r.trayectoria.extra, false);
  assert.deepEqual(r.trayectoria.probados, ['ESI']);
  r.trayectoria.hitos.forEach((h) => assert.equal(h.top.length, 3));
});

// ================================================================ anti-espejo
function motorEnSubtipo(lean, jp) {
  const m = nuevoMotor();
  const esi = m.modelo.indice.ESI;
  m.puntajes[esi] = 3; m.puntajes[m.modelo.indice.SEE] = 2.5;
  m.ime.Se = lean; m.ime.Fi = 0; // creativa (Se) domina
  m.dicPuntaje.JP = jp;
  m._cerrar('completo');
  return m;
}
test('Anti-espejo: subtipo creativo + evidencia Irracional contradice a ESI (J) → pasa a SEE', () => {
  const m = motorEnSubtipo(4, -3);
  assert.equal(m.espejo.aplicado, true);
  assert.equal(m.espejo.cambiado, true);
  assert.equal(m.resultado().ganador.codigo, 'SEE');
  assert.match(m.espejo.aviso, /SEE-(Fi|Se) \(ESFp\).*ESI-(Fi|Se) \(ISFj\)/);
});
test('Anti-espejo: evidencia Racional respalda a ESI → se mantiene', () => {
  const m = motorEnSubtipo(4, 3);
  assert.equal(m.espejo.aplicado, false);
  assert.equal(m.resultado().ganador.codigo, 'ESI');
});
test('Anti-espejo: subtipo base no activa el candado; sin evidencia J/P se avisa', () => {
  assert.equal(motorEnSubtipo(-4, -3).espejo.evaluado, false);
  const sin = motorEnSubtipo(4, 0);
  assert.equal(sin.espejo.evaluado, true);
  assert.match(sin.espejo.aviso, /No hubo evidencia/);
});

// ================================================================ resultado y subtipo
test('El subtipo sale del IME y del lean de la división del tipo probado', () => {
  const m = nuevoMotor();
  const esi = m.modelo.indice.ESI;
  m.ime.Fi = 1; m.ime.Se = 0;
  assert.equal(m._subtipo(esi).principal, 'Fi');
  m.leanPorTipo.ESI = 5; // la división empuja hacia la creativa
  assert.equal(m._subtipo(esi).principal, 'Se');
  assert.equal(m._subtipo(m.modelo.indice.SEE).principal, 'Fi', 'otros tipos solo usan el IME (en SEE, Fi es la creativa)');
});
test('32 variantes: P(variante) = P(tipo)·P(subtipo), suman 1, ordenadas', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.equal(r.variantes.length, 32);
  assert.ok(Math.abs(r.variantes.reduce((s, v) => s + v.prob, 0) - 1) < 1e-9);
  r.variantes.forEach((v, i) => {
    assert.ok(Math.abs(v.prob - v.probTipo * v.probSubtipo) < 1e-12);
    assert.match(v.codigo, /^[A-Z]{3}-[NSTF][ei]$/);
    assert.equal(v.jung, JUNG[v.tipo]);
    if (i) assert.ok(r.variantes[i - 1].prob >= v.prob);
  });
});
test('El resultado expone subtipo y Jung (ESI-Fi / ISFj), nunca el tipo a secas', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.match(r.ganador.codigoSubtipo, /^ESI-(Fi|Se)$/);
  assert.equal(r.ganador.jung, 'ISFj');
  r.top.forEach((v) => assert.ok(v.jung && v.codigo.includes('-')));
});
test('Desglose del Modelo A y dicotomías clave', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.equal(r.desglose.posiciones.length, 8);
  assert.ok(r.desglose.posiciones.some((p) => p.nivelObservado !== null));
  assert.ok(r.desglose.dicotomias.length > 0);
});
test('Descripción del subtipo ganador sale del campo Base o Creativa', () => {
  const t2 = structuredClone(tipos);
  const d = (x) => ({ nombre: x, esencia: `e-${x}`, sello: `s-${x}`, fortalezas: `f-${x}` });
  t2.tipos.forEach((t) => { t.descripcionBase = d(`B-${t.codigo}`); t.descripcionCreativa = d(`C-${t.codigo}`); });
  const r = responderComo(new Motor({ tipos: t2, preguntas, config, semilla: 1 }), 'ESI').resultado();
  assert.equal(r.descripcion.nombre, `${r.subtipo.principal === r.subtipo.funcionBase ? 'B' : 'C'}-${r.ganador.codigo}`);
  assert.equal(r.descripcion.esencia, `e-${r.descripcion.nombre}`);
});
test('Sin descripción en el banco, el resultado no la trae', () => {
  const t2 = structuredClone(tipos);
  t2.tipos.forEach((t) => { t.descripcionBase = ''; t.descripcionCreativa = ''; });
  assert.equal(responderComo(new Motor({ tipos: t2, preguntas, config, semilla: 1 }), 'ESI').resultado().descripcion, null);
});

// ================================================================ persistencia y casos límite
test('Deshacer y reanudar reproducen el mismo estado, también cruzando de parte', () => {
  const a = nuevoMotor({ semilla: 3 });
  for (let i = 0; i < 24; i++) { const q = a.siguiente(); a.responder(q.tipo === 'likert' ? (i % 5) + 1 : i % q.opc.length); }
  assert.equal(a.fase, 'especial');
  const g = a.guardar();
  const b = nuevoMotor({ semilla: 99 });
  assert.equal(b.cargar(g), true);
  assert.deepEqual(b.puntajes, a.puntajes);
  assert.deepEqual(b.contradicciones, a.contradicciones);
  assert.equal(b.fase, a.fase);
  assert.equal(b.candidato, a.candidato);
  a.deshacer();
  assert.equal(a.n, 23);
  const c = nuevoMotor();
  c.cargar({ ...g, respuestas: g.respuestas.slice(0, 23) });
  assert.deepEqual(c.puntajes, a.puntajes);
  // deshacer justo al empezar la Parte 2 devuelve a la Parte 1
  const d = nuevoMotor();
  for (let i = 0; i < 20; i++) { const q = d.siguiente(); d.responder(q.tipo === 'likert' ? 4 : 0); }
  assert.equal(d.fase, 'especial');
  d.deshacer();
  assert.equal(d.fase, 'general');
  assert.equal(d.n, 19);
});
test('Un guardado de otro banco se descarta', () => {
  const a = nuevoMotor();
  for (let i = 0; i < 5; i++) { const q = a.siguiente(); a.responder(q.tipo === 'likert' ? 4 : 0); }
  const otro = new Motor({ tipos, preguntas: preguntas.slice(1), config, semilla: 1 });
  assert.equal(otro.cargar(a.guardar()), false);
  assert.equal(otro.n, 0);
});
test('Banco vacío o sin divisiones: no se cuelga', () => {
  const v = new Motor({ tipos, preguntas: [], config, semilla: 1 });
  assert.equal(v.siguiente(), null);
  assert.equal(v.motivoFin, 'banco_agotado');
  const sinDiv = new Motor({ tipos, preguntas: preguntas.filter((q) => q.parte === 'general'), config, semilla: 1 });
  responderComo(sinDiv, 'ILE');
  assert.equal(sinDiv.finalizado, true);
  assert.ok(sinDiv.n <= 50);
  const pocas = new Motor({ tipos, preguntas: preguntas.filter((q) => q.parte === 'general').slice(0, 10), config, semilla: 1 });
  responderComo(pocas, 'ILE');
  assert.equal(pocas.finalizado, true);
});

// ================================================================ banco real de la Parte 1 (20 generales de Gemini Notebook)
import { readFileSync } from 'node:fs';
const banco = JSON.parse(readFileSync(new URL('../data/preguntas.json', import.meta.url), 'utf8')).preguntas;
const generales = banco.filter((q) => q.parte === 'general' && !q.relleno);
const S = (a) => [...a].sort().join(' ');
const con = (f) => S(modelo.tipos.filter(f).map((t) => t.codigo));

test('Listas del director (Parte 1) = estructura derivada del modelo: dicotomías, quadras, temperamento', () => {
  assert.equal(con((t) => t.dic[3] === 'J'), S('ESE LII EIE LSI LIE ESI LSE EII'.split(' ')));
  assert.equal(con((t) => t.dic[2] === 'T'), S('ILE LII LSI SLE ILI LIE LSE SLI'.split(' ')));
  assert.equal(con((t) => t.dic[1] === 'N'), S('ILE LII EIE IEI ILI LIE EII IEE'.split(' ')));
  assert.equal(con((t) => t.dic[0] === 'E'), S('ILE ESE EIE SLE SEE LIE LSE IEE'.split(' ')));
  for (const [k, l] of [['EP', 'ILE SLE SEE IEE'], ['EJ', 'ESE EIE LIE LSE'], ['IP', 'SEI IEI ILI SLI'], ['IJ', 'LII LSI ESI EII']]) {
    assert.equal(con((t) => t.temperamento === k), S(l.split(' ')), k);
  }
});
test('Listas del director (Parte 1): 3D+/2D/PoLR/Sugestiva de Ti, Te, Fi, Se y Ne coinciden con el Modelo A', () => {
  const L = {
    Ti: ['ILE LII LSI SLE ILI LIE LSE SLI', 'ESI EII SEI IEI', 'SEE IEE', 'ESE EIE'],
    Te: ['LIE LSE ILI SLI ILE SLE LII LSI', 'ESE EIE SEE IEE', 'SEI IEI', 'ESI EII'],
    Fi: ['ESI EII SEE IEE SEI IEI ESE EIE', 'LII LSI ILI SLI', 'ILE SLE', 'LIE LSE'],
    Se: ['SLE SEE LSI ESI LSE ESE SLI SEI', 'ILE IEE EIE LIE', 'LII EII', 'ILI IEI'],
    Ne: ['ILE IEE LII EII EIE LIE ILI IEI', 'SLE SEE ESE LSE', 'LSI ESI', 'SEI SLI'],
  };
  for (const [el, [a, b, c, d]] of Object.entries(L)) {
    assert.equal(con((t) => [1, 2, 7, 8].includes(t.posDeIme[el])), S(a.split(' ')), `${el} 3D+`);
    assert.equal(con((t) => [3, 6].includes(t.posDeIme[el])), S(b.split(' ')), `${el} 2D`);
    assert.equal(con((t) => t.posDeIme[el] === 4), S(c.split(' ')), `${el} PoLR`);
    assert.equal(con((t) => t.posDeIme[el] === 5), S(d.split(' ')), `${el} Sugestiva`);
  }
  const sug = { Fe: 'LII LSI', Si: 'ILE IEE', Ni: 'SEE SLE' };
  for (const [el, l] of Object.entries(sug)) assert.equal(con((t) => t.posDeIme[el] === 5), S(l.split(' ')), `${el} Sugestiva`);
});
test('Rasgos de Reinin del director: 8/8, sin huecos, y cada pregunta mapea a su polo', () => {
  const R = ['estatico_dinamico', 'decisivo_juicioso', 'emotivista_constructivista', 'positivista_negativista', 'proceso_resultado'];
  for (const r of R) {
    const vals = Object.entries(Object.groupBy(modelo.tipos, (t) => t.rasgos[r]));
    assert.equal(vals.length, 2, r);
    vals.forEach(([v, ts]) => assert.equal(ts.length, 8, `${r}:${v}`));
  }
  // Decisivo/Juicioso separa Beta+Gamma de Alpha+Delta
  assert.equal(con((t) => t.rasgos.decisivo_juicioso === 'Decisivo'), con((t) => ['Beta', 'Gamma'].includes(t.quadra)));
});
test('Las 20 generales reales: orden 1–20 sin huecos, 4 opciones, 4 secciones de 5 y sin restos del generador', () => {
  assert.equal(generales.length, 20);
  assert.deepEqual(generales.map((q) => q.orden), Array.from({ length: 20 }, (_, i) => i + 1));
  generales.forEach((q) => {
    assert.equal(q.tipo, 'choice');
    assert.equal(q.opciones.length, 4, q.id);
    assert.equal(q.seccion, Math.ceil(q.orden / 5), q.id);
    const textos = [q.texto, ...q.opciones.map((o) => o.texto)].join(' ');
    assert.ok(!/\[\d|fuerte\)|moderado\)|\*|Mapeo|Cuadra (Alfa|Beta|Gamma|Delta)\)/.test(textos), `${q.id}: restos de anotaciones`);
  });
});
test('Pesos de las opciones graduadas: la fuerte separa los polos en 3.5 y la moderada en 1.0 (equivalente a +2/−1.5 y +1.0)', () => {
  const c = (q) => compilarBanco([q], modelo, config)[0];
  const P1 = c(generales[0]);
  const din = modelo.tipos.find((t) => t.rasgos.estatico_dinamico === 'Dinámico').codigo;
  const est = modelo.tipos.find((t) => t.rasgos.estatico_dinamico === 'Estático').codigo;
  const dif = (o) => o.d[modelo.indice[din]] - o.d[modelo.indice[est]];
  assert.deepEqual(P1.opc.map(dif), [3.5, 1, -3.5, -1]);
  const P3 = c(generales[2]); // lógico/ético vía dic
  const lo = modelo.indice.ILE; const et = modelo.indice.ESE;
  assert.deepEqual(P3.opc.map((o) => o.d[lo] - o.d[et]), [3.5, 1, -3.5, -1]);
});
test('P10 (quadra): +2 a la quadra elegida y −1 a la opuesta', () => {
  const P10 = compilarBanco([generales[9]], modelo, config)[0];
  const alfa = P10.opc[0].d;
  assert.equal(alfa[modelo.indice.ILE], 2);
  assert.equal(alfa[modelo.indice.SEE], -1); // Gamma
  assert.equal(alfa[modelo.indice.EIE], 0);  // Beta, sin efecto
});
test('P11–P19: la opción PoLR favorece al tipo con ese elemento en 4.ª y la Sugestiva al que lo tiene en 5.ª', () => {
  const c = (n) => compilarBanco([generales[n - 1]], modelo, config)[0];
  // P11 Ti: C = 1D PoLR (SEE, IEE), D = 1D Sugestiva (ESE, EIE), A = 3D+ (ILE)
  const p11 = c(11);
  assert.ok(p11.opc[2].d[modelo.indice.SEE] > 0 && p11.opc[2].d[modelo.indice.ILE] < 0);
  assert.ok(p11.opc[3].d[modelo.indice.ESE] > 0 && p11.opc[3].d[modelo.indice.SEE] < p11.opc[3].d[modelo.indice.ESE]);
  assert.ok(p11.opc[0].d[modelo.indice.ILE] > 0 && p11.opc[0].d[modelo.indice.SEE] < 0);
  // P16: A = Fi PoLR (ILE, SLE), B = Fi Sugestiva (LIE, LSE), C = Fe PoLR (ILI, SLI), D = Fe Sugestiva (LII, LSI)
  const p16 = c(16);
  [['ILE', 0], ['LIE', 1], ['ILI', 2], ['LII', 3]].forEach(([tp, o]) => {
    const mejor = p16.opc.map((x) => x.d[modelo.indice[tp]]);
    assert.equal(mejor.indexOf(Math.max(...mejor)), o, `${tp} → opción ${'ABCD'[o]}`);
  });
});
test('Orden fijo: la Parte 1 sirve P1…P20 en secuencia y no repite', () => {
  const m = nuevoMotor({ preguntas: banco });
  const vistas = [];
  let q;
  while ((q = m.siguiente()) && q.fase === 'general') { vistas.push(q.id); m.responder(0); }
  assert.deepEqual(vistas, generales.map((x) => x.id));
});
test('Banco real: el motor recorre entre 36 y 54 preguntas sin errores', () => {
  const m = nuevoMotor({ preguntas: banco });
  let q; let n = 0;
  while ((q = m.siguiente())) { m.responder(respuestaComo(q, m.modelo.indice.ESI)); n++; }
  assert.ok(n >= 36 && n <= 54, `n=${n}`);
  assert.equal(m.resultado().ganador.codigo.length, 3);
});

// ================================================================ divisiones especiales reales: quadra Alpha (Gemini Notebook)
import { analizarDivision } from '../tools/importar-division.mjs';
const ALPHA = ['LII', 'ILE', 'SEI', 'ESE'];
const BETA = ['SLE', 'IEI', 'EIE', 'LSI'];
const GAMMA = ['LIE', 'ILI', 'ESI', 'SEE'];
const DELTA = ['LSE', 'EII', 'SLI', 'IEE'];
const REALES = [...ALPHA, ...BETA, ...GAMMA, ...DELTA]; // las 16 divisiones, entregadas por el director
const quadraDe = (t) => (ALPHA.includes(t) ? 'alpha' : BETA.includes(t) ? 'beta' : GAMMA.includes(t) ? 'gamma' : 'delta');
const fuente = (t) => readFileSync(new URL(`../docs/fuentes-gemini/${quadraDe(t)}-${t}.md`, import.meta.url), 'utf8');
const division = (t) => banco.filter((q) => q.parte === 'especial' && q.paraTipo === t);

test('Importador: las 16 divisiones reales (Alpha, Beta, Gamma y Delta) dan 15 preguntas, sin errores ni avisos (incluidas las etiquetas PoLR/Sugestiva contra el Modelo A)', () => {
  for (const t of REALES) {
    const r = analizarDivision(fuente(t), modelo);
    assert.equal(r.tipo, t);
    assert.deepEqual(r.errores, [], t);
    assert.deepEqual(r.avisos, [], t);
    assert.equal(r.preguntas.length, 15, t);
    assert.deepEqual(r.preguntas.map((q) => q.orden), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16]); // el 13 es de la P16
    assert.deepEqual(r.preguntas.map((q) => q.bloque), [1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 4, 4, 4]);
    // El banco contiene exactamente lo que produce el importador (idempotente)
    assert.deepEqual(division(t).filter((q) => !/-16$/.test(q.id)), r.preguntas, `${t}: data/preguntas.json no coincide con la fuente`);
  }
});
test('Importador: el texto sale literal, sin citas, etiquetas internas ni asteriscos', () => {
  for (const t of REALES) for (const q of division(t)) {
    const textos = [q.texto, ...q.opciones.map((o) => o.texto)].join(' ');
    assert.ok(!/\[\d|\*|`|\(apunta a|Mapeo|\((?:[A-Z]{3})\b[^)]*(?:fuerte|Confirma|Redirige)/.test(textos), `${q.id}: restos de anotaciones`);
    assert.ok(q.opciones.every((o) => /[.?!]$/.test(o.texto)), `${q.id}: opción sin punto final`);
  }
  // ejemplos concretos
  assert.equal(division('ILE')[0].opciones[0].texto.includes('por qué funciona'), true);
  assert.equal(division('ESE')[6].opciones[0].texto.includes('momento; en cambio'), true);
});
test('Importador: mapeos fieles al «Mapeo» de Gemini (pesos por tipo y sesgo de subtipo)', () => {
  const q = (id) => banco.find((x) => x.id === id);
  assert.deepEqual(q('E-LII-01').opciones[2].efectos, { tipos: { ILI: 2, LIE: 1.5, LII: -2 } });
  assert.deepEqual(q('E-LII-13').opciones.map((o) => o.efectos), [{ subtipo: { lean: -1.5 } }, { subtipo: { lean: 1.5 } }]); // Ti = Base, Ne = Creativa
  assert.deepEqual(q('E-ILE-13').opciones.map((o) => o.efectos), [{ subtipo: { lean: -1.5 } }, { subtipo: { lean: 1.5 } }]); // Ne = Base, Ti = Creativa
  assert.deepEqual(q('E-LII-15').opciones[1].efectos, { tipos: { ILE: 2.5, LII: -2.5 }, subtipo: { porTipo: { ILE: 1.5 } } });
  assert.deepEqual(q('E-ILE-15').opciones[1].efectos, { tipos: { LII: 2.5, ILE: -2.5 }, subtipo: { porTipo: { LII: 1.5 } } });
  assert.deepEqual(q('E-SEI-13').opciones.map((o) => o.efectos.subtipo.lean), [-1.5, 1.5]); // Si Base, Fe Creativa
  assert.deepEqual(q('E-ESE-13').opciones.map((o) => o.efectos.subtipo.lean), [-1.5, 1.5]); // Fe Base, Si Creativa
  assert.deepEqual(q('E-ESE-15').opciones[0].efectos, { tipos: { ESE: 2 }, subtipo: { lean: 1.5 } });
});
test('Importador: una etiqueta PoLR que no coincide con el Modelo A produce un aviso; un subtipo que no es Base ni Creativa, un error', () => {
  const mal = analizarDivision(fuente('LII').replace('(Se PoLR: LII / EII)', '(Se PoLR: LII / ESI)'), modelo);
  assert.equal(mal.avisos.length, 1);
  assert.match(mal.avisos[0], /Se PoLR.*EII LII/);
  const err = analizarDivision(fuente('LII').replace('+1.5 LII-Ne', '+1.5 LII-Fe'), modelo);
  assert.ok(err.errores.some((e) => /LII-Fe.*no es la Base/.test(e)));
});
test('Validador: el banco mixto sigue siendo válido y las 16 divisiones reales tienen orden 1–15', () => {
  const r = validarBanco(banco, tipos, config);
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.avisos, []);
  for (const t of REALES) assert.ok(division(t).every((q) => !q.relleno && Number.isInteger(q.orden)), t);
  const rel = (t) => division(t).every((q) => q.relleno);
  for (const t of modelo.codigos.filter((c) => !REALES.includes(c))) assert.ok(rel(t), `${t} sigue de relleno`);
});

const nuevoReal = (o = {}) => nuevoMotor({ preguntas: banco, ...o });
test('Pesos de Gemini tal cual: una respuesta suma exactamente su «Mapeo» (sin ×2 ni amplificación)', () => {
  const m = nuevoReal();
  // llevar el motor a la división de LII
  m.fase = 'especial'; m.candidato = modelo.indice.LII;
  const antes = [...m.puntajes];
  m.actual = { ...m.porId.get('E-LII-01'), fase: 'especial', parteNumero: 2, numero: 21, total: 35 };
  m.responder(2); // opción C: +2.0 ILI, +1.5 LIE, −2.0 LII
  const d = (c) => m.puntajes[modelo.indice[c]] - antes[modelo.indice[c]];
  assert.equal(d('ILI'), 2); assert.equal(d('LIE'), 1.5); assert.equal(d('LII'), -2); assert.equal(d('ESE'), 0);
});
test('Sesgo de subtipo por tipo: P15 de LII puntúa también el subtipo de ILE (espejo)', () => {
  const m = nuevoReal();
  m.fase = 'especial'; m.candidato = modelo.indice.LII;
  m.actual = { ...m.porId.get('E-LII-15'), fase: 'especial', parteNumero: 2, numero: 35, total: 35 };
  m.responder(1); // B → Redirige a ILE-Ti
  assert.equal(m.leanPorTipo.ILE, 1.5);
  assert.equal(m.leanPorTipo.LII, undefined);
});
test('Orden fijo en las divisiones: P1–P12, P16 (candado Base/Rol) y luego P13–P15; 16 preguntas sin repetir', () => {
  const m = nuevoReal();
  let q; const vistas = [];
  while ((q = m.siguiente()) && q.fase !== 'extra') {
    if (q.fase === 'especial') vistas.push(q.id);
    m.responder(respuestaComo(q, modelo.indice.LII));
  }
  const cod = modelo.codigos[m.candidato];
  const n = (k) => `E-${cod}-${String(k).padStart(2, '0')}`;
  assert.deepEqual(vistas, [...Array.from({ length: 12 }, (_, i) => n(i + 1)), n(16), n(13), n(14), n(15)]);
  assert.equal(vistas.length, config.partes.especial);
});

// Respondedor que contesta «como» un tipo y un subtipo (elige por el peso del tipo y, en las preguntas de subtipo, por el sesgo)
function responderConSubtipo(m, real, creativa) {
  let q;
  while ((q = m.siguiente())) {
    const i = modelo.indice[real];
    const sub = q.opc?.some((o) => o.lean || Object.keys(o.leanTipos).length);
    let k;
    if (sub && q.fase !== 'general') {
      const peso = q.opc.map((o) => (o.d[i] || 0) * 10 + ((o.lean ?? 0) * (creativa ? 1 : -1)) + (o.leanTipos[real] ?? 0) * (creativa ? 1 : -1));
      k = peso.indexOf(Math.max(...peso));
    } else k = respuestaComo(q, i);
    m.responder(k);
  }
  return m;
}
test('Flujo completo con las quadras reales: responder como cada uno de los 16 tipos confirma el tipo en 36 y respeta el subtipo', () => {
  for (const real of REALES) for (const creativa of [false, true]) {
    const m = responderConSubtipo(nuevoReal(), real, creativa);
    const r = m.resultado();
    assert.equal(r.ganador.codigo, real, `${real} (${creativa ? 'Creativa' : 'Base'})`);
    assert.equal(m.n, config.partes.general + config.partes.especial, `${real}: preguntas`); // 36
    assert.equal(r.subtipo.principal, creativa ? T(real).creativa : T(real).base, `${real} subtipo`);
  }
});

test('Beta: mapeos de subtipo y candados anti-espejo fieles al «Mapeo» de Gemini', () => {
  const q = (id) => banco.find((x) => x.id === id);
  const lean = (id) => q(id).opciones.map((o) => o.efectos.subtipo.lean);
  assert.deepEqual(lean('E-SLE-13'), [-1.5, 1.5]); // Se Base, Ti Creativa
  assert.deepEqual(lean('E-IEI-13'), [-1.5, 1.5]); // Ni Base, Fe Creativa
  assert.deepEqual(lean('E-EIE-13'), [-1.5, 1.5]); // Fe Base, Ni Creativa
  assert.deepEqual(lean('E-LSI-13'), [-1.5, 1.5]); // Ti Base, Se Creativa
  assert.deepEqual(q('E-SLE-15').opciones[0].efectos, { tipos: { SLE: 2 }, subtipo: { lean: 1.5 } });
  assert.deepEqual(q('E-SLE-15').opciones[1].efectos, { tipos: { LSI: 2.5, SLE: -2.5 }, subtipo: { porTipo: { LSI: 1.5 } } });
  assert.deepEqual(q('E-LSI-15').opciones[1].efectos, { tipos: { SLE: 2.5, LSI: -2.5 }, subtipo: { porTipo: { SLE: 1.5 } } });
  assert.deepEqual(q('E-IEI-15').opciones[1].efectos, { tipos: { EIE: 2.5, IEI: -2.5 }, subtipo: { porTipo: { EIE: 1.5 } } });
  assert.deepEqual(q('E-EIE-15').opciones[1].efectos, { tipos: { IEI: 2.5, EIE: -2.5 }, subtipo: { porTipo: { IEI: 1.5 } } });
});

test('Gamma: subtipo (Base/Creativa) y candados anti-espejo fieles al «Mapeo» de Gemini', () => {
  const q = (id) => banco.find((x) => x.id === id);
  const lean = (id) => q(id).opciones.map((o) => o.efectos.subtipo.lean);
  for (const t of GAMMA) assert.deepEqual(lean(`E-${t}-13`), [-1.5, 1.5], t); // A = Base, B = Creativa
  for (const t of GAMMA) assert.deepEqual(lean(`E-${t}-14`), [-1.5, 1.5], t);
  assert.deepEqual(q('E-LIE-15').opciones[1].efectos, { tipos: { ILI: 2.5, LIE: -2.5 }, subtipo: { porTipo: { ILI: 1.5 } } });
  assert.deepEqual(q('E-ILI-15').opciones[1].efectos, { tipos: { LIE: 2.5, ILI: -2.5 }, subtipo: { porTipo: { LIE: 1.5 } } });
  assert.deepEqual(q('E-ESI-15').opciones[1].efectos, { tipos: { SEE: 2.5, ESI: -2.5 }, subtipo: { porTipo: { SEE: 1.5 } } });
  assert.deepEqual(q('E-SEE-15').opciones[1].efectos, { tipos: { ESI: 2.5, SEE: -2.5 }, subtipo: { porTipo: { ESI: 1.5 } } });
});
test('Importador: la nota teórica «Base» en línea aparte (ILI, ESI, SEE) se guarda en `nota`, no en el texto', () => {
  const ili = banco.find((x) => x.id === 'E-ILI-01');
  assert.match(ili.nota, /Base: La dupla dinámica/);
  assert.ok(!ili.opciones.some((o) => /Base:/.test(o.texto)));
});

test('Delta: subtipo, candados anti-espejo y etiquetas en comillas de código', () => {
  const q = (id) => banco.find((x) => x.id === id);
  for (const t of DELTA) { for (const n of [13, 14]) assert.deepEqual(q(`E-${t}-${n}`).opciones.map((o) => o.efectos.subtipo.lean), [-1.5, 1.5], `${t} P${n}`); }
  assert.deepEqual(q('E-LSE-15').opciones[1].efectos, { tipos: { SLI: 2.5, LSE: -2.5 }, subtipo: { porTipo: { SLI: 1.5 } } });
  assert.deepEqual(q('E-SLI-15').opciones[1].efectos, { tipos: { LSE: 2.5, SLI: -2.5 }, subtipo: { porTipo: { LSE: 1.5 } } });
  assert.deepEqual(q('E-EII-15').opciones[1].efectos, { tipos: { IEE: 2.5, EII: -2.5 }, subtipo: { porTipo: { IEE: 1.5 } } });
  assert.deepEqual(q('E-IEE-15').opciones[1].efectos, { tipos: { EII: 2.5, IEE: -2.5 }, subtipo: { porTipo: { EII: 1.5 } } });
  // las etiquetas PoLR en comillas de código también se verifican contra el Modelo A
  const mal = analizarDivision(fuente('LSE').replace('(`Ni` PoLR: LSE / ESE)', '(`Ni` PoLR: LSE / SEE)'), modelo);
  assert.equal(mal.avisos.length, 1);
  assert.match(mal.avisos[0], /Ni PoLR.*ESE LSE/);
});
test('Jerga entre comillas de código: se retiran las etiquetas del texto que ve el evaluado (el original queda en docs/)', () => {
  const q = (id) => banco.find((x) => x.id === id);
  // etiqueta final que delataría el subtipo
  assert.ok(!/Administrador|Tecnólogo|Confirma|Redirige|LSE-/.test(q('E-LSE-13').opciones.map((o) => o.texto).join(' ')));
  assert.ok(q('E-LSE-13').opciones[0].texto.endsWith('me cuesta relajarme.'));
  // etiqueta intermedia «(`Fe` Rol)»
  assert.ok(!/Rol|PoLR/.test(q('E-LIE-06').opciones[0].texto));
  assert.ok(q('E-LIE-06').opciones[0].texto.includes('destrabar el trato, aunque'));
  // ninguna pregunta de ningún módulo conserva comillas de código ni paréntesis técnicos
  for (const x of banco.filter((y) => y.parte === 'especial')) {
    const t = [x.texto, ...x.opciones.map((o) => o.texto)].join(' ');
    assert.ok(!/`|\((?:Fe|Fi|Te|Ti|Ne|Ni|Se|Si)\b/.test(t), x.id);
  }
});

// ================================================================ P16 (candado Base/Rol) y desempates globales por cuarteto
import { analizarP16, analizarDesempates, parNegocios, cuartetoDe } from '../tools/importar-division.mjs';
const NEGOCIOS = { ILE: 'SLE', SEI: 'IEI', ESE: 'LSE', LII: 'EII', SLE: 'ILE', IEI: 'SEI', EIE: 'LIE', LSI: 'ESI', SEE: 'IEE', ILI: 'SLI', LIE: 'EIE', ESI: 'LSI', LSE: 'ESE', SLI: 'ILI', EII: 'LII', IEE: 'SEE' };
const fuenteP16 = readFileSync(new URL('../docs/fuentes-gemini/p16-rol.md', import.meta.url), 'utf8');
const fuenteDesempate = readFileSync(new URL('../docs/fuentes-gemini/desempate-cuartetos.md', import.meta.url), 'utf8');

test('Pares de Negocios del director = Modelo A (misma Creativa y misma PoLR, Base y Rol intercambiadas)', () => {
  for (const [t, par] of Object.entries(NEGOCIOS)) assert.equal(parNegocios(modelo, t), par, t);
});
test('Importador P16: 16 preguntas de 2 opciones, ±2.5, peso 1.5, B redirige al par de Negocios y el texto sale limpio', () => {
  const r = analizarP16(fuenteP16, modelo);
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.preguntas.length, 16);
  for (const q of r.preguntas) {
    const par = NEGOCIOS[q.paraTipo];
    assert.equal(q.id, `E-${q.paraTipo}-16`);
    assert.equal(q.peso, 1.5);
    assert.equal(q.orden, 13); // antes del bloque de subtipo
    assert.equal(q.opciones.length, 2);
    assert.deepEqual(q.opciones[0].efectos, { tipos: { [q.paraTipo]: 2.5, [par]: -2.5 } });
    assert.deepEqual(q.opciones[1].efectos, { tipos: { [par]: 2.5, [q.paraTipo]: -2.5 } });
    assert.equal(q.opciones[0].redirige, undefined);
    assert.equal(q.opciones[1].redirige, par);
    assert.ok(![q.texto, ...q.opciones.map((o) => o.texto)].join(' ').match(/`|Confirma|Redirige|\* |\[\d/), q.id);
  }
  // el banco contiene exactamente lo que importa el importador
  assert.deepEqual(banco.filter((q) => /^E-[A-Z]{3}-16$/.test(q.id)), r.preguntas);
  // un par equivocado en la fuente es un error
  assert.ok(analizarP16(fuenteP16.replace('Redirige a `SLE`)**', 'Redirige a `SEE`)**'), modelo).errores.length > 0);
});
test('Importador de desempates: 4 preguntas por cuarteto con +2.5 al elegido y −1.5 a los otros tres', () => {
  const r = analizarDesempates(fuenteDesempate, modelo);
  assert.deepEqual(r.errores, []);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.preguntas.map((q) => q.id), ['Q_DESEMPATE_NE_EXT', 'Q_DESEMPATE_SE_EXT', 'Q_DESEMPATE_NI_INT', 'Q_DESEMPATE_SI_INT']);
  assert.deepEqual(r.preguntas.map((q) => q.cuarteto), ['EN', 'ES', 'IN', 'IS']);
  for (const q of r.preguntas) {
    assert.equal(q.parte, 'desempate');
    assert.equal(q.opciones.length, 4);
    q.opciones.forEach((o, k) => {
      const t = q.tipos[k];
      assert.equal(o.efectos.tipos[t], 2.5);
      assert.equal(Object.values(o.efectos.tipos).filter((v) => v === -1.5).length, 3);
      assert.ok(!/`|PoLR|Rol\b|\(Fe|\(Ni|\(Te/.test(o.texto), `${q.id} ${t}`);
    });
  }
  assert.deepEqual(banco.filter((q) => q.parte === 'desempate'), r.preguntas);
  for (const q of r.preguntas) for (const c of q.tipos) assert.equal(cuartetoDe(modelo, c), q.cuarteto);
});
test('Validador: acepta P16 y desempates; rechaza «redirige» al propio tipo o a un tipo desconocido', () => {
  assert.deepEqual(validarBanco(banco, tipos, config).errores, []);
  const mal = structuredClone(banco);
  mal.find((q) => q.id === 'E-ILE-16').opciones[1].redirige = 'ILE';
  assert.ok(validarBanco(mal, tipos, config).errores.some((e) => /no puede apuntar al propio tipo/.test(e)));
  mal.find((q) => q.id === 'E-ILE-16').opciones[1].redirige = 'ZZZ';
  assert.ok(validarBanco(mal, tipos, config).errores.some((e) => /desconocido/.test(e)));
  const aviso = structuredClone(banco);
  aviso.find((q) => q.id === 'E-ILE-16').opciones[1].redirige = 'LII';
  assert.ok(validarBanco(aviso, tipos, config).avisos.some((e) => /par de Negocios/.test(e)));
  const sinCuarteto = structuredClone(banco);
  delete sinCuarteto.find((q) => q.id === 'Q_DESEMPATE_NE_EXT').cuarteto;
  assert.ok(validarBanco(sinCuarteto, tipos, config).errores.some((e) => /cuarteto/.test(e)));
});

// Lleva un motor real hasta la pregunta indicada respondiendo «como» `real` (con la opción A en la P16 salvo que se pida otra).
function hasta(m, real, parar, { enP16 = null } = {}) {
  let q;
  while ((q = m.siguiente())) {
    if (parar(q)) return q;
    const k = enP16 !== null && /-16$/.test(q.id) ? enP16 : respuestaComo(q, modelo.indice[real]);
    m.responder(k);
  }
  return null;
}
test('P16 opción B: corta la división, pasa a la Parte 3 del par de Negocios y conserva los puntos acumulados', () => {
  const m = nuevoReal();
  const q16 = hasta(m, 'ILE', (q) => q.id === 'E-ILE-16');
  assert.ok(q16, 'llega a la P16 de ILE');
  assert.equal(m.n, 20 + 12); // P1–P12 hechas; la P16 es la decimotercera
  const antes = [...m.puntajes];
  m.responder(1); // B: redirige con prioridad 1 a SLE
  assert.equal(m.ruta, 'rol');
  assert.equal(m.fase, 'extra');
  assert.equal(cod(m, m.extraTipo), 'SLE');
  assert.equal(m.n, 33);
  assert.equal(m.totalEstimado, 33 + config.partes.extra); // 49: se omiten las 3 de subtipo que quedaban
  // los puntos de la P16 (±2.5 × 1.5) se suman a los acumulados; no se empieza de cero
  assert.equal(+(m.puntajes[modelo.indice.SLE] - antes[modelo.indice.SLE]).toFixed(2), 3.75);
  assert.equal(+(m.puntajes[modelo.indice.ILE] - antes[modelo.indice.ILE]).toFixed(2), -3.75);
  assert.equal(m.hitos[1].rol, true);
  assert.equal(m.hitos[1].probado, 'ILE');
  // Parte 3: división completa de SLE, de P1 a P16
  const q = m.siguiente();
  assert.equal(q.id, 'E-SLE-01');
  assert.equal(q.fase, 'extra');
  const vistas = [];
  let x;
  while ((x = m.siguiente())) { vistas.push(x.id); m.responder(respuestaComo(x, modelo.indice.SLE)); }
  assert.deepEqual(vistas.slice(12), ['E-SLE-16', 'E-SLE-13', 'E-SLE-14', 'E-SLE-15']); // orden de aplicación en la Parte 3
  assert.equal(vistas.length, config.partes.extra);
  const r = m.resultado();
  assert.equal(r.ganador.codigo, 'SLE');
  assert.equal(r.preguntas, 33 + 16);
  assert.equal(r.trayectoria.rol.de, 'ILE');
  assert.equal(r.trayectoria.rol.a, 'SLE');
  assert.equal(r.trayectoria.rebote, null);
  assert.ok(m.n <= 52);
});
test('P16 opción A (confirma): la división sigue hasta el final y el test termina en 36', () => {
  const m = nuevoReal();
  hasta(m, 'ILE', () => false);
  assert.equal(m.n, 36);
  assert.equal(m.ruta, 'confirmado');
  assert.equal(m.resultado().ganador.codigo, 'ILE');
});
test('Anti-bucle: si en la Parte 3 del par se vuelve a marcar «de regreso al original», no se redirige y se desempata por dicotomías', () => {
  const m = nuevoReal();
  hasta(m, 'ILE', (q) => q.id === 'E-ILE-16');
  m.responder(1); // ILE → SLE
  // en la P16 de SLE se marca B (redirige a ILE) → rebote
  const q = hasta(m, 'SLE', (x) => x.id === 'E-SLE-16');
  assert.ok(q);
  m.responder(1);
  assert.equal(m.rebote, true);
  assert.equal(m.fase, 'extra'); // no hay Parte 4 ni nueva redirección
  let x;
  while ((x = m.siguiente())) m.responder(respuestaComo(x, modelo.indice.SLE));
  assert.equal(m.finalizado, true);
  assert.ok(m.n <= 52);
  const r = m.resultado();
  assert.ok(r.trayectoria.rebote, 'se anota el desempate por dicotomías');
  assert.equal(typeof r.trayectoria.rebote.evidencia, 'number');
  assert.ok(['ILE', 'SLE'].includes(r.trayectoria.rebote.favorece ?? 'ILE'));
});
test('Anti-bucle: ILE→SLE por P16 y B en otra pregunta de la Parte 3 que no apunta al original NO activa el rebote', () => {
  const m = nuevoReal();
  hasta(m, 'ILE', (q) => q.id === 'E-ILE-16');
  m.responder(1);
  hasta(m, 'SLE', () => false); // responde A en la P16 de SLE
  assert.equal(m.rebote, false);
  assert.equal(m.resultado().ganador.codigo, 'SLE');
});

// ---- desempate global por cuarteto
function conEmpate(real, rival) {
  // Responde la Parte 1 como `real` y ajusta `rival` antes de la última pregunta general para que, DESPUÉS de contestarla,
  // `real` lidere por solo 0.4 puntos (empate dentro del cuarteto).
  const m = nuevoReal();
  let q;
  while ((q = m.siguiente()) && !(q.fase === 'general' && m.cuenta.general === config.partes.general - 1)) m.responder(respuestaComo(q, modelo.indice[real]));
  const k = respuestaComo(q, modelo.indice[real]);
  const delta = q.opc[k].d[modelo.indice[real]] - q.opc[k].d[modelo.indice[rival]];
  m.puntajes[modelo.indice[rival]] = m.puntajes[modelo.indice[real]] - (0.4 - delta);
  return { m, q, k };
}
test('Desempate: tras la Parte 1, si el cuarteto del líder está empatado se hace la pregunta global antes de la Parte 2', () => {
  const { m, k } = conEmpate('ILE', 'LIE');
  m.responder(k); // última pregunta general
  const d = m.siguiente();
  assert.equal(d.id, 'Q_DESEMPATE_NE_EXT');
  assert.equal(d.fase, 'desempate');
  assert.equal(d.parteNumero, 1);
  assert.equal(m.totalEstimado, 20 + 16 + 1);
  const antes = [...m.puntajes];
  m.responder(d.tipos.indexOf('LIE')); // la persona se identifica con LIE
  assert.equal(+(m.puntajes[modelo.indice.LIE] - antes[modelo.indice.LIE]).toFixed(2), 2.5);
  assert.equal(+(m.puntajes[modelo.indice.ILE] - antes[modelo.indice.ILE]).toFixed(2), -1.5);
  assert.deepEqual(Object.keys(m.desempates), ['EN']);
  // la Parte 2 es la división del líder tras desempatar
  assert.equal(cod(m, m.candidato), 'LIE');
  assert.equal(m.siguiente().id, 'E-LIE-01');
  assert.equal(m.n, 21);
});
test('Desempate: sin empate no se pregunta, y una vez hecha la pregunta de un cuarteto no se repite aunque cambie de módulo', () => {
  const sin = nuevoReal();
  let q;
  while ((q = sin.siguiente())) sin.responder(respuestaComo(q, modelo.indice.ESI));
  assert.deepEqual(Object.keys(sin.desempates), []);
  assert.equal(sin.n, 36);
  // con empate dos veces en el mismo cuarteto: solo la primera pregunta
  const { m, k: ult } = conEmpate('ILE', 'LIE');
  m.responder(ult);
  m.responder(m.siguiente().tipos.indexOf('ILE'));
  let x; let veces = 0;
  while ((x = m.siguiente())) {
    if (x.fase === 'desempate') veces++;
    if (m.cuenta.especial === config.partes.especial - 1 && x.fase === 'especial') m.puntajes[modelo.indice.LIE] = m.puntajes[modelo.indice.ILE]; // empate otra vez al cierre
    m.responder(respuestaComo(x, modelo.indice.ILE));
  }
  assert.equal(veces, 0, 'el cuarteto EN ya se preguntó');
});
test('Desempate: como mucho 2 por sesión y nunca se pasa de 54; guardado, «Continuar» y deshacer reproducen igual', () => {
  const rnd = (() => { let a = 12345; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  for (let sesion = 0; sesion < 12; sesion++) {
    const semilla = 100 + sesion;
    const m = nuevoMotor({ preguntas: banco, semilla });
    const real = modelo.codigos[Math.floor(rnd() * 16)];
    let q; const ids = [];
    while ((q = m.siguiente())) { ids.push(q.id); m.responder(respuestaComo(q, modelo.indice[real], { ruido: 3, rnd })); }
    assert.equal(new Set(ids).size, ids.length, 'sin preguntas repetidas');
    assert.ok(Object.keys(m.desempates).length <= 2);
    assert.ok(m.n <= 54 && m.n >= 36, `n=${m.n}`);
    const g = m.guardar();
    const m2 = nuevoMotor({ preguntas: banco, semilla });
    assert.equal(m2.cargar(g), true);
    assert.equal(m2.n, m.n);
    assert.deepEqual(m2.puntajes.map((x) => +x.toFixed(6)), m.puntajes.map((x) => +x.toFixed(6)));
    assert.equal(m2.resultado().ganador.codigo, m.resultado().ganador.codigo);
    if (m.n > 36) { // deshacer la última respuesta y volver a responder da lo mismo
      const u = nuevoMotor({ preguntas: banco, semilla });
      u.cargar(g);
      assert.equal(u.deshacer(), true);
      assert.equal(u.n, m.n - 1);
    }
  }
});
test('Desempate: con `desempate.maximo` = 0 nunca se lanza', () => {
  const { m, k } = conEmpate('ILE', 'LIE');
  m.cfg.desempate = { ...m.cfg.desempate, maximo: 0 };
  m.responder(k);
  assert.equal(m.siguiente().fase, 'especial');
});

test('Interfaz limpia: ningún texto visible (enunciados, opciones) contiene jerga de Sociónica ni paréntesis explicativos', () => {
  const jerga = /`|\bPoLR\b|\bEgo\b|\bCuadra\b|\btemperamento\b|\b(?:Base|Creativa|Sugestiva|Activadora|Vulnerable|Demostrativa|Ignorante)\b|\bRol\b|\b(?:Ne|Ni|Se|Si|Te|Ti|Fe|Fi)\b(?= (?:y (?:Ne|Ni|Se|Si|Te|Ti|Fe|Fi)\b|Creativa|Base|Rol|PoLR|en el)|\s*[-:,;)])|Confirma|Redirige|\[\d/;
  for (const q of banco) {
    for (const t of [q.texto, ...(q.opciones ?? []).map((o) => o.texto)]) {
      assert.ok(!jerga.test(t), `${q.id}: «${t.slice(0, 90)}»`);
      for (const par of t.matchAll(/\(([^)]*)\)/g)) assert.ok(!/\b(?:Ne|Ni|Se|Si|Te|Ti|Fe|Fi|PoLR|Rol|Base)\b/.test(par[1]), `${q.id}: paréntesis «${par[1]}»`);
    }
  }
  // los enunciados «Ambos … comparten Fe y Ni en el Ego, pero ¿…?» quedan solo con la pregunta
  assert.equal(banco.find((q) => q.id === 'E-EIE-05').texto, '¿Cómo manejas la tensión, los objetivos y los cambios de humor?');
  assert.equal(banco.find((q) => q.id === 'E-LSE-10').texto, '¿Qué pesa más en tu día a día?');
});

test('Enunciados limpios del director: se aplican, sin «ambos tipos» ni «estas dos» donde hay 3 opciones', () => {
  const limpios = JSON.parse(readFileSync(new URL('../docs/fuentes-gemini/enunciados-limpios.json', import.meta.url), 'utf8'));
  for (const [id, texto] of Object.entries(limpios)) if (id.startsWith('E-')) assert.equal(banco.find((q) => q.id === id)?.texto, texto, id);
  for (const q of banco) {
    assert.ok(!/^Ambos|\bambos tipos\b/i.test(q.texto), `${q.id}: «${q.texto.slice(0, 60)}»`);
    if (/\b(estas|estos) dos\b/.test(q.texto)) assert.equal(q.opciones.length, 2, `${q.id}: dice «dos» y tiene ${q.opciones.length} opciones`);
  }
});

test('Erratas de Gemini corregidas en el banco (y en las fuentes, para que sobrevivan a una reimportación)', () => {
  const todo = JSON.stringify(banco);
  for (const mala of ['tactful', 'angustiarte', 'improvising', 'Proyectó']) assert.ok(!todo.includes(mala), mala);
  const op = (id, i) => banco.find((q) => q.id === id).opciones[i].texto;
  assert.ok(op('E-LSI-06', 0).includes('cortés, con tacto y atento'));
  assert.ok(op('E-LSE-06', 1).includes('sin angustiarme por el futuro'));
  assert.ok(op('E-ESI-05', 1).includes('cómodo improvisando sobre la marcha'));
  assert.ok(op('E-LIE-13', 0).startsWith('Proyecto una imagen seria'));
  assert.ok(op('E-SEE-13', 1).startsWith('Proyecto seguridad suave'));
});

// ================================================================ descripciones de resultado
test('Importador de descripciones: limpia citas y jerga, valida el sufijo y detecta erratas', async () => {
  const { analizarDescripciones, limpiarDescripcion } = await import('../tools/importar-descripciones.mjs');
  const { construirModelo } = await import('../js/model.js');
  const modelo = construirModelo(tipos);
  const md = `#### 1. \`ILE-Ne\` — El Buscador (Subtipo Intuitivo: *El Inventor*)
* **Tu esencia:** Eres una mente inquieta (\`Ne\`) con lógica (\`Ti\`) [1, 2]. Otra frase [4-6].
* **Tu sello de subtipo (\`ILE-Ne\`):** Sello [5].
* **Fortalezas y punto ciego:** Brillas; tu reto es el afecto (\`Fi\` vulnerable) [5, 7, 8].
#### 2. \`ILE-Se\` — El Buscador (Subtipo X: *Y*)
* **Tu esencia:** a`;
  const { variantes, avisos } = analizarDescripciones(md, modelo);
  assert.equal(variantes.length, 1);
  assert.match(avisos.join('|'), /ILE-Se/);
  const v = variantes[0];
  assert.equal(v.rol, 'base');
  assert.equal(v.descripcion.nombre, 'El Inventor');
  assert.equal(v.descripcion.esencia, 'Eres una mente inquieta con lógica. Otra frase.');
  assert.equal(v.descripcion.fortalezas, 'Brillas; tu reto es el afecto.');
  assert.equal(limpiarDescripcion('uno  dos [3]'), 'uno dos');
});
test('Interfaz limpia: las 32 descripciones están completas y sin jerga ni citas', () => {
  const jerga = /`|\[\d|\bPoLR\b|\bEgo\b|\bCuadra\b|\bquadra\b|\btemperamento\b|\b(?:Base|Creativa|Sugestiva|Vulnerable)\b|\b(?:Ne|Ni|Se|Si|Te|Ti|Fe|Fi)\b(?!\s*[a-záéíóú])|vulnerable|\bpolo\b|\bfunción\b|\bfaceta\b|adelantarse|\(/;
  const reales = tipos.tipos.filter((t) => t.descripcionBase && t.descripcionBase.esencia);
  assert.equal(reales.length, 16);
  for (const t of reales) for (const d of [t.descripcionBase, t.descripcionCreativa]) {
    for (const k of ['nombre', 'esencia', 'sello', 'fortalezas']) {
      assert.ok(d[k] && d[k].length > 10 || k === 'nombre' && d[k], `${t.codigo} ${k} vacío`);
      assert.ok(!jerga.test(d[k]), `${t.codigo} ${k}: «${d[k].slice(0, 80)}»`);
    }
  }
});

// ================================================================ rediseño del resultado: protagonista y acompañantes
test('Cada tipo define su protagonista por subtipo (1–3, distintos) y existen los 48 personajes con transparencia', async () => {
  const { existsSync } = await import('node:fs');
  assert.equal(tipos.tipos.length, 16);
  for (const t of tipos.tipos) {
    const { base, creativa } = t.protagonista;
    assert.ok([1, 2, 3].includes(base) && [1, 2, 3].includes(creativa) && base !== creativa, `${t.codigo}: protagonista`);
    for (const v of [1, 2, 3]) assert.ok(existsSync(new URL(`../assets/personajes/${t.codigo}-${v}.webp`, import.meta.url)), `${t.codigo}-${v}.webp`);
  }
});
test('El resultado trae rol y protagonista del subtipo ganador; elenco() reparte protagonista y acompañantes', async () => {
  const { elenco } = await import('../js/avatars.js');
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.ok(['base', 'creativa'].includes(r.ganador.rol));
  const e = elenco(r.ganador.codigo, r.ganador.rol, r.ganador.protagonista);
  assert.equal(e.protagonista, r.ganador.protagonista?.[r.ganador.rol] ?? e.protagonista);
  assert.equal(e.acompanantes.length, 2);
  assert.ok(!e.acompanantes.includes(e.protagonista));
  assert.deepEqual(elenco('SLE', 'creativa', { base: 1, creativa: 3 }), { protagonista: 3, acompanantes: [1, 2] });
});
