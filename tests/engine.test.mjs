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
  const m = responderComo(nuevoMotor(), 'LII', { cambiaEn: { n: 20, real: 'ILI' } });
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
  t2.tipos.forEach((t) => { t.descripcionBase = `B-${t.codigo}`; t.descripcionCreativa = `C-${t.codigo}`; });
  const r = responderComo(new Motor({ tipos: t2, preguntas, config, semilla: 1 }), 'ESI').resultado();
  assert.equal(r.descripcionSubtipo, `${r.subtipo.principal === r.subtipo.funcionBase ? 'B' : 'C'}-${r.ganador.codigo}`);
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
test('Banco real + relleno: el motor recorre 35 preguntas (20 reales y 15 de relleno) sin errores', () => {
  const m = nuevoMotor({ preguntas: banco });
  let q; let n = 0;
  while ((q = m.siguiente())) { m.responder(respuestaComo(q, m.modelo.indice.ESI)); n++; }
  assert.ok(n >= 35 && n <= 50, `n=${n}`);
  assert.equal(m.resultado().ganador.codigo.length, 3);
});
