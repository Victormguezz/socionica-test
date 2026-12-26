import test from 'node:test';
import assert from 'node:assert/strict';
import { construirModelo } from '../js/model.js';
import { compilarEfectos, compilarBanco, Motor } from '../js/engine.js';
import { validarBanco } from '../js/schema.js';
import { buscarJerga } from '../tools/jerga.mjs';
import { ORDEN_VENTANA } from '../tools/importar-modulos.mjs';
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
test('Cada división del banco sintético tiene al menos las preguntas de un módulo (22)', () => {
  for (const t of modelo.tipos) {
    const div = preguntas.filter((q) => q.parte === 'especial' && q.paraTipo === t.codigo);
    assert.equal(div.length, 22, t.codigo);
    assert.ok(div.length >= config.partes.especial, t.codigo);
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
  const m = responderComo(nuevoMotor({ config: { pesoEspecial: 2, amplificacionContradiccionEspecial: 2.5, corteTemprano: null } }), 'LII', { cambiaEn: { n: 20, real: 'ILI' } });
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
      const m = responderComo(nuevoMotor({ semilla: 7, config: { umbralConfianza: umbral, corteTemprano: null } }), real, { ruido: 1.5 }); // estructura clásica: sin cortes tempranos (el ruido es aleatorio)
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
test('Resultado por tipo: la primera fila de `tipos` es el ganador aunque otra VARIANTE suelta tenga más probabilidad; subtipo 50/50 = empate', () => {
  const m = nuevoMotor({ preguntas: banco });
  m.puntajes = m.puntajes.map(() => -30);
  m.puntajes[m.modelo.indice.EIE] = 0; m.puntajes[m.modelo.indice.SEE] = -1.2;
  m.ime.Ni = 0; m.ime.Fe = 0; // EIE: sus dos subtipos parejos
  m.ime.Fi = -10; m.ime.Se = 0; // SEE: subtipo Base (Se) muy dominante
  const r = m.resultado();
  assert.equal(r.ganador.codigo, 'EIE');
  assert.equal(r.top[0].tipo, 'SEE', 'como variante suelta, SEE-Se gana a cada mitad de EIE');
  assert.equal(r.tipos[0].codigo, 'EIE'); assert.equal(r.tipos[1].codigo, 'SEE');
  assert.ok(r.tipos[0].prob > r.tipos[1].prob);
  assert.ok(Math.abs(r.tipos[0].subtipos.reduce((a, x) => a + x.prob, 0) - 1) < 1e-9);
  assert.equal(r.ganador.empate, true);
  assert.deepEqual([...r.ganador.subtiposEmpatados].sort(), ['EIE-Fe', 'EIE-Ni']);
  assert.ok(r.otrosTipos > 0 && r.otrosTipos < 0.2, 'lo que queda fuera de los 5 mostrados');
  // con un subtipo claro no hay empate
  m.ime.Fe = 5;
  assert.equal(m.resultado().ganador.empate, false);
  assert.equal(m.resultado().ganador.subtiposEmpatados, null);
});
test('Resultado por tipo: en partidas reales `tipos[0]` coincide con el ganador y las probabilidades de los tipos suman ≤ 1', () => {
  for (const real of ['ESI', 'ILE', 'SEE', 'EIE']) {
    const r = responderComo(nuevoMotor({ preguntas: banco }), real, { ruido: 1.5 }).resultado();
    assert.equal(r.tipos[0].codigo, r.ganador.codigo);
    assert.ok(r.tipos.length === config.resultadosMostrados);
    assert.ok(r.tipos.every((x, i) => i === 0 || x.prob <= r.tipos[i - 1].prob + 1e-12));
    assert.ok(r.tipos.reduce((a, x) => a + x.prob, 0) + r.otrosTipos <= 1 + 1e-9);
  }
});
test('Coherencia: quien responde al azar queda marcado como incoherente (confianza baja); quien responde con criterio, no', () => {
  let x = 99; const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  let marcados = 0; const N = 20;
  for (let i = 0; i < N; i++) {
    const m = nuevoMotor({ preguntas: banco, semilla: i + 1 }); let q;
    while ((q = m.siguiente())) m.responder(Math.floor(rnd() * q.opc.length));
    const r = m.resultado();
    if (r.incoherente) { marcados++; assert.equal(r.confianza, 'baja'); }
  }
  assert.ok(marcados >= 16, `al azar, ${marcados} de ${N} marcados como incoherentes`);
  for (const real of ['ESI', 'ILE', 'SEE', 'EIE']) {
    const r = responderComo(nuevoMotor({ preguntas: banco }), real, { ruido: 1.5 }).resultado();
    assert.equal(r.incoherente, false, `${real}: coherencia ${r.coherencia}`);
    assert.ok(r.coherencia < 0.25);
  }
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
const generales = banco.filter((q) => q.parte === 'general' && !q.relleno && q.tema !== 'mbti'); // las 23 de dicotomías; la 24.ª (MBTI) se prueba en tests/mbti.test.mjs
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
test('Las 23 generales reales (más la 24.ª, la pista MBTI): orden 1–24 sin huecos, 3–4 opciones, secciones 5/5/6/2/5 y sin restos de anotaciones ni jerga', () => {
  assert.equal(generales.length + 1, config.partes.general); // 23 + la pregunta MBTI
  assert.equal(generales.length, 23);
  assert.deepEqual(generales.map((q) => q.orden), Array.from({ length: 23 }, (_, i) => i + 1));
  assert.equal(banco.find((q) => q.tema === 'mbti').orden, 24);
  assert.deepEqual(generales.map((q) => q.seccion), [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 5, 5, 5, 5, 5]);
  generales.forEach((q) => {
    assert.equal(q.tipo, 'choice');
    assert.ok(q.opciones.length >= 3 && q.opciones.length <= 4, q.id);
    const textos = [q.texto, ...q.opciones.map((o) => o.texto)].join(' ');
    assert.ok(!/\[\d|fuerte\)|moderado\)|\*|`|Mapeo/.test(textos), `${q.id}: restos de anotaciones`); // los paréntesis explicativos en lenguaje llano SÍ valen
    assert.ok(!/\b(PoLR|Rol|Base|Creativa|Cuadra|Quadra|[1-4]D|3D\/4D|Ego|Super-?Id|Super-?Ego|Introvertido|Extrovertido|Racional|Irracional|Estático|Dinámico|Decisivo|Juicioso|Cedentista|Obstinado|Emotivista|Constructivista|Positivista|Negativista|Despreocupado|Previsor|Democrático|Aristocrático|Alegre|Serio|Preguntador|Declarador|Táctico|Estratégico)\b/.test(textos), `${q.id}: jerga técnica visible`);
  });
});
test('Las generales NO tienen opción «ninguna de las anteriores» ni neutra: toda respuesta puntúa; solo la pista MBTI conserva «No lo sé»', () => {
  generales.forEach((q) => {
    assert.ok(q.opciones.every((o) => !o.neutra && Object.keys(o.efectos).length > 0), `${q.id}: toda opción puntúa`);
    assert.ok(q.opciones.every((o) => !/^(Ninguna de las anteriores|No noto|Depende)/.test(o.texto)), `${q.id}: sin texto de escape`);
    assert.ok(q.opciones.length === 3 || q.opciones.length === 4, `${q.id}: 3 (dimensionalidad) o 4 opciones`);
  });
  const mbti = banco.find((q) => q.tema === 'mbti');
  assert.equal(mbti.opciones.at(-1).neutra, true);
});
test('Pesos de las opciones graduadas: la fuerte separa los polos en 3.5 y la moderada en 1.0 (equivalente a +2/−1.5 y +1.0)', () => {
  const c = (q) => compilarBanco([q], modelo, config)[0];
  const P3 = c(generales[2]); // estático/dinámico (rasgo de Reinin)
  const din = modelo.tipos.find((t) => t.rasgos.estatico_dinamico === 'Dinámico').codigo;
  const est = modelo.tipos.find((t) => t.rasgos.estatico_dinamico === 'Estático').codigo;
  assert.deepEqual(P3.opc.map((o) => o.d[modelo.indice[din]] - o.d[modelo.indice[est]]), [-3.5, -1, 3.5, 1]);
  const P7 = c(generales[6]); // lógico/ético vía dic
  const lo = modelo.indice.ILE; const et = modelo.indice.ESE;
  assert.deepEqual(P7.opc.map((o) => o.d[lo] - o.d[et]), [3.5, 1, -3.5, -1]);
});
test('Cada dicotomía de Reinin (11 en total) reparte 8 y 8 y sus polos coinciden con las listas del director', () => {
  const R = ['estatico_dinamico', 'decisivo_juicioso', 'emotivista_constructivista', 'positivista_negativista', 'proceso_resultado',
    'cedentista_obstinado', 'democratico_aristocratico', 'despreocupado_previsor', 'alegre_serio', 'preguntador_declarador', 'tactico_estrategico'];
  for (const r of R) {
    const vals = Object.entries(Object.groupBy(modelo.tipos, (t) => t.rasgos[r]));
    assert.equal(vals.length, 2, r);
    vals.forEach(([v, ts]) => assert.equal(ts.length, 8, `${r}:${v}`));
  }
  assert.equal(con((t) => t.rasgos.decisivo_juicioso === 'Decisivo'), con((t) => ['Beta', 'Gamma'].includes(t.quadra)));
  assert.equal(con((t) => t.rasgos.democratico_aristocratico === 'Democrático'), con((t) => ['Alpha', 'Gamma'].includes(t.quadra)));
  assert.equal(con((t) => t.rasgos.alegre_serio === 'Alegre'), con((t) => ['Alpha', 'Beta'].includes(t.quadra)));
  assert.equal(con((t) => t.rasgos.preguntador_declarador === 'Preguntador'), S('ILE LII EIE IEI SEE ESI LSE SLI'.split(' ')));
});
test('Dimensionalidad (G11–G16, G21–G22): Ego +2 / Id +1 / 1D −1.5 en la A, 2D +2 en la B, 1D +2 y Ego −1.5 en la C = Modelo A', () => {
  const por = (el, pos) => con((t) => pos.includes(t.posDeIme[el]));
  const dims = generales.filter((q) => q.tema.startsWith('dim-'));
  assert.deepEqual(dims.map((q) => q.tema.slice(4)), ['Fi', 'Ti', 'Te', 'Fe', 'Si', 'Ne', 'Se', 'Ni']);
  for (const q of dims) {
    const el = q.tema.slice(4);
    const conj = (o, w) => S(Object.entries(o.efectos.tipos).filter(([, v]) => v === w).map(([k]) => k));
    assert.equal(q.opciones.length, 3, `${q.id}: A, B y C (sin «ninguna de las anteriores»)`);
    const [A, B, C] = q.opciones;
    assert.equal(conj(A, 2), por(el, [1, 2]), `${q.id} A ego`);
    assert.equal(conj(A, 1), por(el, [7, 8]), `${q.id} A id`);
    assert.equal(conj(A, -1.5), por(el, [4, 5]), `${q.id} A 1D`);
    assert.equal(conj(B, 2), por(el, [3, 6]), `${q.id} B 2D`);
    assert.equal(conj(C, 2), por(el, [4, 5]), `${q.id} C 1D`);
    assert.equal(conj(C, -1.5), por(el, [1, 2]), `${q.id} C ego`);
  }
});
test('G17 y G18 (que no puntuaban) están retiradas del flujo: no están en el banco y no quedan huecos de orden', () => {
  assert.ok(!generales.some((q) => q.id === 'G17' || q.id === 'G18'));
  assert.ok(generales.every((q) => q.opciones.some((o) => !o.neutra)), 'toda general puntúa a alguien');
});
test('Orden fijo: la Parte 1 sirve P1…P20 en secuencia y no repite', () => {
  const m = nuevoMotor({ preguntas: banco });
  const vistas = [];
  let q;
  while ((q = m.siguiente()) && q.fase === 'general') { vistas.push(q.id); m.responder(0); }
  assert.deepEqual(vistas, [...generales.map((x) => x.id), 'G26']); // la pista MBTI va la última
});
test('Banco real: el motor recorre entre 45 y 67 preguntas sin errores', () => {
  const m = nuevoMotor({ preguntas: banco });
  let q; let n = 0;
  while ((q = m.siguiente())) { m.responder(respuestaComo(q, m.modelo.indice.ESI)); n++; }
  assert.ok(n >= config.partes.general + config.partes.especial && n <= config.maximoTotal + (config.desempate?.maximo ?? 0), `n=${n}`);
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

// ================================================================ P16 (candado Base/Rol) y desempates globales por cuarteto
import { analizarP16, analizarDesempates, parNegocios, cuartetoDe } from '../tools/importar-division.mjs';
const NEGOCIOS = { ILE: 'SLE', SEI: 'IEI', ESE: 'LSE', LII: 'EII', SLE: 'ILE', IEI: 'SEI', EIE: 'LIE', LSI: 'ESI', SEE: 'IEE', ILI: 'SLI', LIE: 'EIE', ESI: 'LSI', LSE: 'ESE', SLI: 'ILI', EII: 'LII', IEE: 'SEE' };

test('Pares de Negocios del director = Modelo A (misma Creativa y misma PoLR, Base y Rol intercambiadas)', () => {
  for (const [t, par] of Object.entries(NEGOCIOS)) assert.equal(parNegocios(modelo, t), par, t);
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


// ================================================================ módulos especiales de 20 (los 16 del director)
const PARES = { ILE: 'SLE', SLE: 'ILE', SEI: 'IEI', IEI: 'SEI', ESE: 'LSE', LSE: 'ESE', LII: 'EII', EII: 'LII',
  EIE: 'LIE', LIE: 'EIE', LSI: 'ESI', ESI: 'LSI', SEE: 'IEE', IEE: 'SEE', SLI: 'ILI', ILI: 'SLI' };
const modulo = (t) => banco.filter((q) => q.parte === 'especial' && q.paraTipo === t);
const BLOQUES = [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 5];

test('Módulos de 22: los 16 sociotipos tienen 22 preguntas con orden 1–22 y ventana de 8 + subtipo ×5 + 2 + espejo ×3 + pariente ×4', () => {
  assert.equal(config.partes.especial, 22);
  assert.equal(config.partes.extra, 8); // la Parte 3 es la ventana de 8 del rival
  for (const t of modelo.codigos) {
    const div = [...modulo(t)].sort((x, y) => x.orden - y.orden); // en el archivo van en el orden de la fuente; `orden` es el de servicio
    assert.equal(div.length, 22, t);
    assert.deepEqual(div.map((q) => q.orden), Array.from({ length: 22 }, (_, i) => i + 1), t);
    assert.deepEqual(div.map((q) => q.bloque), BLOQUES, t);
    div.forEach((q) => {
      assert.equal(q.id, `E-${t}-${String(q.orden <= 8 ? ORDEN_VENTANA[q.orden - 1] : q.orden).padStart(2, '0')}`); // el id conserva el número de la fuente; solo cambia el orden en que se sirve
      assert.ok(q.opciones.length >= 3 && q.opciones.length <= 5, q.id);
      const ult = q.opciones.at(-1);
      assert.equal(ult.neutra, true, `${q.id}: la última opción es el escape «ninguna de las anteriores»`);
      assert.deepEqual(ult.efectos, {});
      assert.ok(q.opciones.some((o) => (o.efectos.tipos?.[t] ?? 0) > 0), `${q.id}: el tipo propio puntúa en alguna opción`);
    });
    // 5 preguntas de subtipo (bloque 2), con una opción por subtipo
    const sub = div.filter((q) => q.opciones.some((o) => o.efectos.subtipo));
    assert.deepEqual(sub.map((q) => q.orden), [9, 10, 11, 12, 13], t);
  }
});
test('Módulos de 22: el par de Negocios del motor coincide con los 16 pares del director', () => {
  const m = nuevoReal();
  for (const [t, par] of Object.entries(PARES)) assert.equal(cod(m, m._parNegocios(modelo.indice[t])), par, t);
});
test('Módulos de 22: el subtipo se traduce a Base (sesgo −2) o Creativa (+2) según la función de cada tipo', () => {
  const casos = [['ESI', 'Fi', -1], ['ESI', 'Se', 1], ['ILI', 'Ni', -1], ['ILI', 'Te', 1], ['LIE', 'Te', -1], ['LIE', 'Ni', 1],
    ['SEE', 'Se', -1], ['SEE', 'Fi', 1], ['ILE', 'Ne', -1], ['ILE', 'Ti', 1], ['SEI', 'Si', -1], ['SEI', 'Fe', 1], ['ESE', 'Fe', -1], ['ESE', 'Si', 1],
    ['LII', 'Ti', -1], ['LII', 'Ne', 1], ['SLE', 'Se', -1], ['SLE', 'Ti', 1], ['IEI', 'Ni', -1], ['IEI', 'Fe', 1], ['EIE', 'Fe', -1], ['EIE', 'Ni', 1],
    ['LSI', 'Ti', -1], ['LSI', 'Se', 1], ['SLI', 'Si', -1], ['SLI', 'Te', 1], ['LSE', 'Te', -1], ['LSE', 'Si', 1], ['IEE', 'Ne', -1], ['IEE', 'Fi', 1],
    ['EII', 'Fi', -1], ['EII', 'Ne', 1]];
  for (const [t, fn, signo] of casos) {
    const x = modelo.tipos[modelo.indice[t]];
    assert.equal(signo === -1 ? x.base : x.creativa, fn, `${t}-${fn} es ${signo === -1 ? 'Base' : 'Creativa'}`);
    const q = modulo(t).find((y) => y.orden === 9); // P09: A = subtipo Base, B = subtipo Creativa
    const o = q.opciones[signo === -1 ? 0 : 1];
    assert.deepEqual(o.efectos.subtipo.porTipo, { [t]: signo * 2 }, `${t}-${fn}`);
    assert.equal(o.efectos.tipos[t], 1, `${t}: +1.0 al tipo`);
  }
});
test('Módulos de 22: el mapeo se aplica tal cual (ESI P01: +2.0 ESI, +1.0 EII, −1.5 LSI)', () => {
  const m = nuevoReal();
  const q = compilarBanco([modulo('ESI')[0]], modelo, config)[0];
  assert.equal(q.opc[0].d[modelo.indice.ESI], 2);
  assert.equal(q.opc[0].d[modelo.indice.EII], 1);
  assert.equal(q.opc[0].d[modelo.indice.LSI], -1.5);
  assert.equal(q.opc[4].d.every((x) => x === 0), true); // «ninguna de las anteriores»
});
test('Módulos de 22: recorrido normal de 45 preguntas (23 + 22) y confirmación sin Parte 3 al responder como cada tipo', () => {
  for (const t of ['ESI', 'ILI', 'LIE', 'SEE']) {
    const m = nuevoReal();
    let q;
    while ((q = m.siguiente())) m.responder(respuestaComo(q, modelo.indice[t]));
    assert.equal(m.resultado().ganador.codigo, t, t);
    assert.equal(m.ruta, 'confirmado', t);
    assert.equal(m.n, config.partes.general + config.partes.especial + Object.keys(m.desempates).length, t);
    assert.ok(m.n <= config.maximoTotal + (config.desempate?.maximo ?? 0));
  }
});

// ---- corte temprano (tras P03 y tras P04)
function enModulo(real) { // Parte 1 respondida como `real` y listo para la P01 del módulo
  const m = nuevoReal();
  let q;
  while ((q = m.siguiente()) && q.fase !== 'especial') m.responder(respuestaComo(q, modelo.indice[real]));
  assert.equal(cod(m, m.candidato), real);
  return m;
}
function ponerPuntajes(m, tipo, par, dTipo, dPar) { m.puntajes = m.puntajes.map(() => 0); m.puntajes[modelo.indice[tipo]] = dTipo; m.puntajes[modelo.indice[par]] = dPar; }
const responderN = (m, real, k) => { for (let i = 0; i < k; i++) m.responder(respuestaComo(m.siguiente(), modelo.indice[real])); };

const fijar = (m, valores) => { m.puntajes = m.puntajes.map(() => 0); for (const [t, v] of Object.entries(valores)) m.puntajes[modelo.indice[t]] = v; };
const neutra = (q) => q.opc.findIndex((o) => o.neutra); // la escape no mueve los puntajes
/** Contesta `k` preguntas del módulo en curso; justo antes de la última fija los puntajes: `de` a 0 y `a` con ventaja 20. */
function saltar(m, de, a, k) {
  for (let i = 0; i < k - 1; i++) m.responder(neutra(m.siguiente()));
  fijar(m, { [de]: 0, [a]: 20 });
  m.responder(neutra(m.siguiente()));
}
test('Corte temprano: tras la 8.ª pregunta, un rival claro (≥ 2.0 y ≥ 1.0 sobre el segundo) abre su módulo con todos los puntos', () => {
  const m = enModulo('ILE');
  responderN(m, 'ILE', 7);
  fijar(m, { ILE: 3, SLE: 8, ESE: 2 });
  m.responder(respuestaComo(m.siguiente(), modelo.indice.ILE));
  assert.equal(m.fase, 'especial'); // el corte no cambia de parte: sigue la Parte 2 con otro módulo
  assert.equal(cod(m, m.moduloActual), 'SLE');
  assert.equal(m.reubicaciones, 1);
  assert.equal(m.sondeoGastado, 8);
  assert.equal(m.n, config.partes.general + 8);
  assert.equal(m.totalEstimado, m.n + config.partes.especial);
  assert.equal(m.siguiente().id, 'E-SLE-07');
});
test('Ventana de 8: se sirve P07, P01, P04, P08, P02, P05, P03, P06 y hay una primera revisión tras la 4.ª con margen +0.5', () => {
  assert.deepEqual(ORDEN_VENTANA, [7, 1, 4, 8, 2, 5, 3, 6]);
  assert.deepEqual(config.corteTemprano.ventanas, [4, 8]);
  const m = enModulo('ILI');
  assert.deepEqual([1, 2, 3, 4].map(() => { const q = m.siguiente(); m.responder(respuestaComo(q, modelo.indice.ILI)); return q.id; }), ['E-ILI-07', 'E-ILI-01', 'E-ILI-04', 'E-ILI-08']);
  const corto = (ventaja) => {
    const k = enModulo('ILI'); responderN(k, 'ILI', 3); fijar(k, { ILI: 0, ESI: ventaja });
    k.responder(neutra(k.siguiente()));
    return k;
  };
  assert.equal(corto(2.4).reubicaciones, 0); // < 2.0 + 0.5: todavía no
  const k = corto(3);
  assert.equal(k.reubicaciones, 1); assert.equal(cod(k, k.moduloActual), 'ESI'); assert.equal(k.sondeoGastado, 4); assert.equal(k.n, config.partes.general + 4);
});
test('Corte temprano: sin ventaja suficiente, con dos rivales empatados o fuera de la 4.ª y la 8.ª no hay cambio de módulo', () => {
  let m = enModulo('ILE'); responderN(m, 'ILE', 6); fijar(m, { ILE: 3, SLE: 30 });
  m.responder(neutra(m.siguiente())); // P07 (k = 7): no es una ventana
  assert.equal(m.reubicaciones, 0);
  fijar(m, { ILE: 5, SLE: 6, ESE: 1 }); // ventaja < 2.0
  m.responder(neutra(m.siguiente()));
  assert.equal(m.reubicaciones, 0);
  m = enModulo('ILE'); responderN(m, 'ILE', 7); fijar(m, { ILE: 0, SLE: 6, ESE: 5.5 }); // dos rivales empatados: no se elige a ninguno
  m.responder(neutra(m.siguiente()));
  assert.equal(m.reubicaciones, 0);
  assert.equal(m.fase, 'especial');
});
test('Sondeo: presupuesto de 8 preguntas: dos cortes de 4; el tercer módulo se completa sin más cortes', () => {
  assert.equal(config.corteTemprano.presupuesto, 8);
  const m = enModulo('ILI');
  saltar(m, 'ILI', 'ESI', 4); saltar(m, 'ESI', 'LSI', 4);
  assert.equal(m.reubicaciones, 2); assert.equal(m.sondeoGastado, 8); assert.equal(cod(m, m.moduloActual), 'LSI');
  for (let i = 0; i < 4; i++) { if (i === 3) fijar(m, { LSI: 0, SLI: 30 }); m.responder(neutra(m.siguiente())); }
  assert.equal(m.reubicaciones, 2, 'sin presupuesto no hay más cortes en la 4.ª pregunta');
  for (let i = 0; i < 4; i++) { if (i === 3) fijar(m, { LSI: 0, SLI: 30 }); m.responder(neutra(m.siguiente())); }
  assert.equal(m.reubicaciones, 2, 'ni en la 8.ª');
  assert.equal(cod(m, m.moduloActual), 'LSI'); assert.equal(m.fase, 'especial');
});
test('Sondeo: un corte de 8 agota el presupuesto; tras un corte de 4 aún cabe otro de 4 pero no uno de 8', () => {
  let m = enModulo('ILI'); saltar(m, 'ILI', 'ESI', 8);
  assert.equal(m.sondeoGastado, 8);
  for (let i = 0; i < 4; i++) { if (i === 3) fijar(m, { ESI: 0, LSI: 30 }); m.responder(neutra(m.siguiente())); }
  assert.equal(m.reubicaciones, 1);
  // tras un corte de 4 caben otros 4 en el siguiente módulo, pero no llegar a 8 (4 + 8 > 8)
  m = enModulo('ILI'); saltar(m, 'ILI', 'ESI', 4);
  for (let i = 0; i < 7; i++) m.responder(neutra(m.siguiente()));
  fijar(m, { ESI: 0, LSI: 30 }); m.responder(neutra(m.siguiente())); // 8.ª pregunta del segundo módulo: 4 + 8 > 8
  assert.equal(m.reubicaciones, 1);
  const k = enModulo('ILI'); saltar(k, 'ILI', 'ESI', 4);
  for (let i = 0; i < 3; i++) k.responder(neutra(k.siguiente()));
  fijar(k, { ESI: 0, LSI: 20 }); k.responder(neutra(k.siguiente())); // 4.ª pregunta: 4 + 4 ≤ 8
  assert.equal(k.reubicaciones, 2); assert.equal(k.sondeoGastado, 8);
});
test('Sondeo: un corte puede volver a un módulo ya visitado: retoma donde lo dejó, sin repetir preguntas', () => {
  const m = enModulo('ILI');
  saltar(m, 'ILI', 'ESI', 4); saltar(m, 'ESI', 'ILI', 4);
  assert.equal(cod(m, m.moduloActual), 'ILI'); assert.equal(m.vueltaAlOriginal, true); assert.equal(m.kVisita, 0);
  assert.equal(m.siguiente().id, 'E-ILI-02'); // la 5.ª que se sirve: P02 (ya se contestaron P07, P01, P04, P08)
  let q; while ((q = m.siguiente())) m.responder(respuestaComo(q, modelo.indice.ILI));
  const ids = m.historial.map((h) => h.id);
  assert.equal(new Set(ids).size, ids.length, 'ninguna pregunta repetida');
  assert.equal(m.finalizado, true);
  assert.equal(m.resultado().trayectoria.vuelta, true);
});
test('Parte 3: tras completar el módulo, si el resultado da la vuelta se abre el del nuevo líder con un único corte posible', () => {
  const m = enModulo('ILE');
  responderN(m, 'ILE', 21);
  fijar(m, { ILE: 0, SLE: 20 });
  m.responder(neutra(m.siguiente()));
  assert.equal(m.ruta, 'vuelta'); assert.equal(m.fase, 'extra'); assert.equal(cod(m, m.extraTipo), 'SLE');
  assert.equal(m.limExtra, 8, 'la Parte 3 es la ventana de 8 del rival');
  for (let i = 0; i < 3; i++) m.responder(neutra(m.siguiente()));
  fijar(m, { SLE: 0, ESE: 20 }); m.responder(neutra(m.siguiente())); // 4.ª de la Parte 3: corte
  assert.equal(m.reubExtra, 1); assert.equal(cod(m, m.extraTipo), 'ESE'); assert.equal(m.fase, 'extra');
  for (let i = 0; i < 3; i++) m.responder(neutra(m.siguiente()));
  fijar(m, { ESE: 0, LSE: 30 }); m.responder(neutra(m.siguiente())); // otra ventana: ya no hay más cortes
  assert.equal(m.reubExtra, 1); assert.equal(cod(m, m.extraTipo), 'ESE');
  let q; while ((q = m.siguiente())) m.responder(respuestaComo(q, modelo.indice.ESE));
  assert.equal(m.finalizado, true); assert.ok(m.n <= config.maximoTotal);
});
test('Corte temprano: ninguna combinación pasa del tope (64) ni gasta más de 8 preguntas de sondeo', () => {
  for (const real of ['ILE', 'SEI', 'ESE', 'LII']) {
    for (const como of ['SLE', 'IEI', 'LSE', 'EII']) {
      for (const corte of [25, 33, 41]) {
        const m = nuevoReal();
        let q; let i = 0;
        while ((q = m.siguiente())) { m.responder(respuestaComo(q, modelo.indice[i++ < corte ? real : como])); assert.ok(m.n <= config.maximoTotal); }
        assert.equal(m.finalizado, true);
        assert.ok(m.sondeoGastado <= 8 && m.reubExtra <= 1);
        const ids = m.historial.map((h) => h.id); assert.equal(new Set(ids).size, ids.length);
      }
    }
  }
});

// ---- texto visible: sin jerga en las 25 generales, los 320 de los módulos y las 4 de desempate (los paréntesis explicativos SÍ valen)
test('Interfaz limpia: ninguna pregunta ni opción del banco nombra funciones, posiciones, tipos ni dicotomías', () => {
  let n = 0;
  for (const q of banco) {
    for (const t of [q.texto, ...q.opciones.map((o) => o.texto)]) {
      n++;
      const j = buscarJerga(t);
      assert.equal(j, null, `${q.id}: «${j?.palabra}» en «…${j?.contexto}…»`);
    }
  }
  assert.ok(n > 1500, `textos revisados: ${n}`);
});
test('Interfaz limpia: el detector de jerga caza lo que debe y deja pasar el castellano normal', () => {
  for (const mal of ['Mi función Ne es fuerte', 'Se parece a un ESI', 'la posición PoLR', 'Soy Introvertido', 'Fe Base 4D', 'nivel 3D', 'según la cuadra Alpha', 'un [3] suelto', 'con **negrita**']) {
    assert.ok(buscarJerga(mal), mal);
  }
  for (const bien of ['Te toca decidir', 'Si me piden ayuda, ayudo', 'Se me olvida comer (olvido comer o descansar)', 'Ni siquiera lo intento', 'una base abierta', 'tomo el rol que me toca', 'Soy muy racional y previsor', 'Prefiero lo estratégico']) {
    assert.equal(buscarJerga(bien), null, bien);
  }
});

