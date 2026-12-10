import test from 'node:test';
import assert from 'node:assert/strict';
import { construirModelo } from '../js/model.js';
import { compilarEfectos, Motor } from '../js/engine.js';
import { validarBanco } from '../js/schema.js';
import { tipos, config, preguntas, nuevoMotor, responderComo, fasesDe } from './helpers.mjs';

const modelo = construirModelo(tipos, config.posiciones);
const T = (c) => modelo.tipos[modelo.indice[c]];

// ---------------------------------------------------------------- modelo
test('Modelo A: posiciones conocidas', () => {
  assert.deepEqual(T('ILE').posiciones, ['Ne', 'Ti', 'Se', 'Fi', 'Ni', 'Te', 'Si', 'Fe']);
  assert.equal(T('ESI').polr, 'Ne');
  assert.equal(T('LII').polr, 'Se');
  assert.equal(T('SEI').polr, 'Te');
});
test('Dualidad: ego del dual = ignorante+demostrativa; super-ego del dual = sugestiva+movilizadora', () => {
  const dual = (t) => modelo.tipos.find((u) => u.quadra === t.quadra && u.dic[0] !== t.dic[0] && u.dic[1] !== t.dic[1] && u.dic[2] !== t.dic[2] && u.dic[3] === t.dic[3]);
  for (const t of modelo.tipos) {
    const d = dual(t);
    assert.deepEqual(t.posiciones.slice(6, 8), d.posiciones.slice(0, 2), `${t.codigo} ego`);
    assert.deepEqual(t.posiciones.slice(4, 6), d.posiciones.slice(2, 4), `${t.codigo} super-ego`);
  }
});
test('16 tipos únicos, 4 por quadra', () => {
  assert.equal(new Set(modelo.tipos.map((t) => t.posiciones.join())).size, 16);
  for (const q of modelo.quadras) assert.equal(modelo.tipos.filter((t) => t.quadra === q).length, 4);
});
test('Dimensionalidad por posición y nivel práctico (1D/2D/3D+)', () => {
  const esi = T('ESI'); // Fi Se Ti Ne Fe Si Te Ni
  assert.deepEqual(esi.posiciones.map((e) => esi.nivelDeIme[e]), [3, 3, 2, 1, 1, 2, 3, 3]);
  assert.deepEqual(modelo.posAttr.map((p) => p.dim), [4, 3, 2, 1, 1, 2, 3, 4]);
  assert.deepEqual(modelo.posAttr.map((p) => p.valorada), [true, true, false, false, true, true, false, false]);
  assert.deepEqual(modelo.posAttr.map((p) => p.anillo[0]), ['m', 'm', 'm', 'm', 'v', 'v', 'v', 'v']);
});
test('Tipo espejo: base y creativa intercambiadas, J/P opuesta', () => {
  assert.equal(T('ESI').espejo, 'SEE');
  assert.equal(T('ILE').espejo, 'LII');
  for (const t of modelo.tipos) {
    assert.equal(T(t.espejo).espejo, t.codigo);
    assert.notEqual(T(t.espejo).dic[3], t.dic[3]);
  }
});

// ---------------------------------------------------------------- efectos de nivel (+w / +0,4w / −2,5w)
test('Penalización asimétrica de nivel: exacta +w, parcial +0,4w, contradicción −2,5w', () => {
  // Ne es 1D (PoLR) en ESI, 1D (sugestiva) en LII? → usamos los tipos reales:
  const ef = (nivel, actitud) => compilarEfectos({ nivel: [{ elemento: 'Ne', nivel, actitud }] }, modelo, config);
  const i = (c) => modelo.indice[c];
  // ESI: Ne en posición 4 (PoLR, 1D, rechazo). ILE: Ne en posición 1 (4D → nivel 3). SEI: Ne en 7 (3D). IEI: Ne en 5 (1D, sugestiva).
  const rechazo1D = ef(1, 'rechazo');
  assert.equal(rechazo1D.d[i('ESI')], 1);           // exacta
  assert.equal(rechazo1D.d[i('IEI')], 0.4);         // mismo nivel, actitud de otra posición → parcial
  assert.equal(rechazo1D.d[i('ILE')], -2.5);        // 1D donde el tipo es 3D+ → contradicción severa
  assert.equal(rechazo1D.sev[i('ILE')], 1);
  assert.equal(rechazo1D.sev[i('ESI')], 0);
  assert.equal(ef(1).d[i('IEI')], 1);               // sin actitud declarada: compatible
  assert.equal(ef(2).d[i('ESI')], 0);               // 2D vs 1D: adyacente (configurable, 0 por defecto)
});
test('Rasgos: solo puntúan si el tipo los define', () => {
  const t2 = structuredClone(tipos);
  t2.tipos.find((t) => t.codigo === 'ESI').rasgos = { estatico_dinamico: 'Estático' };
  const m2 = construirModelo(t2, config.posiciones);
  const r = compilarEfectos({ rasgo: { 'estatico_dinamico:Estático': 1 } }, m2, config);
  assert.equal(r.d[m2.indice.ESI], 1);
  assert.equal(r.d[m2.indice.ILE], 0);
});

// ---------------------------------------------------------------- validación
test('Banco sintético válido; banco vacío informa qué falta', () => {
  assert.deepEqual(validarBanco(preguntas, tipos, config).errores, []);
  const vacio = validarBanco([], tipos, config).errores;
  assert.equal(vacio.length, 5); // una por fase
});
test('Validador rechaza esquemas viejos o mal formados', () => {
  const malas = [
    { id: 'x1', tipo: 'likert', etapas: ['filtro'], texto: 't', efectos: { ime: { Ne: 1 } } },          // filtro exige choice
    { id: 'x2', tipo: 'likert', etapas: ['general'], dimension: 'a', texto: 't', efectos: { ime: { Ne: 1 } } }, // 'dimension' renombrado
    { id: 'x3', tipo: 'choice', etapas: ['general'], texto: 't', opciones: [{ texto: 'a', efectos: { nivel: [{ elemento: 'Ne', nivel: 4 }] } }, { texto: 'b', efectos: { ime: { Zz: 1 } } }] },
  ];
  const { errores } = validarBanco(malas, tipos, null);
  assert.ok(errores.some((e) => e.includes("exige tipo 'choice'")));
  assert.ok(errores.some((e) => e.includes("renombró a 'tema'")));
  assert.ok(errores.some((e) => e.includes('debe ser 1, 2 o 3')));
  assert.ok(errores.some((e) => e.includes("elemento IME desconocido 'Zz'")));
  const aviso = validarBanco([{ id: 'x4', tipo: 'likert', etapas: ['general'], texto: '¿Qué tan bueno eres con Ne?', efectos: { ime: { Ne: 1 } } }], tipos, null).avisos;
  assert.ok(aviso.some((a) => a.includes('qué tan bueno')));
});

// ---------------------------------------------------------------- flujo
test('Fases en orden; Ruta A: 20 iniciales + 10-15 falsación + 2-4 subtipo (32-39 en total)', () => {
  const m = responderComo(nuevoMotor({ config: { masaMinTop2: 0 } }), 'ESI');
  const f = fasesDe(m);
  assert.equal(m.ruta, 'A');
  assert.equal(f.general, 15);
  assert.equal(f.filtro, 5);
  assert.ok(f.falsacion >= 10 && f.falsacion <= 15, `falsación ${f.falsacion}`);
  assert.ok(f.subtipo >= 2 && f.subtipo <= 4, `subtipo ${f.subtipo}`);
  assert.equal(f.desempate, undefined);
  assert.ok(m.n >= 32 && m.n <= 39);
  const orden = m.historial.map((h) => h.fase);
  assert.deepEqual([...new Set(orden)], ['general', 'filtro', 'falsacion', 'subtipo']);
  assert.equal(m.resultado().ganador.codigo, 'ESI');
});
test('Filtro y desempate son siempre de opción múltiple', () => {
  const m = responderComo(nuevoMotor({ config: { masaMinTop2: 2 } }), 'LIE');
  m.historial.filter((h) => ['filtro', 'desempate'].includes(h.fase)).forEach((h) => assert.equal(m.porId.get(h.id).tipo, 'choice'));
});
test('Ruta B: 5 de desempate y se completa con falsación hasta minimoTotal (30), nunca más de 40', () => {
  const m = responderComo(nuevoMotor({ config: { masaMinTop2: 2 } }), 'ILE');
  const f = fasesDe(m);
  assert.equal(m.ruta, 'B');
  assert.equal(f.desempate, 5);
  assert.ok(f.falsacion >= 3, 'relleno de falsación');
  assert.ok(m.n >= 30 && m.n <= 40, `n=${m.n}`);
});
test('Ruta B sin minimoTotal: embudo puro de 27-29 preguntas', () => {
  const m = responderComo(nuevoMotor({ config: { masaMinTop2: 2, minimoTotal: 0 } }), 'ILE');
  assert.ok(m.n >= 27 && m.n <= 29, `n=${m.n}`);
  assert.equal(fasesDe(m).falsacion, undefined);
});
test('Contradicciones: con maxContradicciones=-1 el líder nunca corta en 10; sin ellas corta en 10', () => {
  const corta = responderComo(nuevoMotor({ config: { masaMinTop2: 0 } }), 'ESI');
  assert.equal(fasesDe(corta).falsacion, 10);
  const sin = responderComo(nuevoMotor({ config: { masaMinTop2: 0, maxContradicciones: -1 } }), 'ESI');
  assert.equal(fasesDe(sin).falsacion, 15);
});
test('Fase de subtipo: el sociotipo queda fijado (puntajes congelados) y solo hay preguntas de ese tipo', () => {
  const m = nuevoMotor({ config: { masaMinTop2: 0 } });
  let congelados = null;
  let q;
  while ((q = m.siguiente())) {
    if (q.fase === 'subtipo') {
      congelados ??= [...m.puntajes];
      assert.equal(m.timFinal, m.modelo.indice.ESI);
      if (q.paraTipos) assert.deepEqual(q.paraTipos, ['ESI']);
    }
    const i = m.modelo.indice.ESI;
    m.responder(q.tipo === 'likert' ? (q.d[i] >= 0 ? 4 : 2) : q.opc.map((o) => o.d[i]).indexOf(Math.max(...q.opc.map((o) => o.d[i]))));
  }
  assert.ok(congelados);
  const j = m.modelo.indice.ESI;
  assert.equal(m.puntajes[j], congelados[j]); // (sin corrección de espejo en este caso)
});
test('Nunca repite preguntas y siempre termina entre 27 y 40', () => {
  for (const real of ['ILE', 'SEI', 'LIE', 'EII', 'SLE']) for (const masa of [0, 2]) {
    const m = responderComo(nuevoMotor({ semilla: 7, config: { masaMinTop2: masa } }), real, { ruido: 1.5 });
    const ids = m.historial.map((h) => h.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(m.n >= 27 && m.n <= 40, `${real} n=${m.n}`);
    assert.equal(m.finalizado, true);
  }
});
test('Enrutado natural: respondientes ruidosos pueden ir por A o B pero siempre terminan', () => {
  let rnd = 5;
  const azar = () => ((rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const rutas = new Set();
  for (let k = 0; k < 20; k++) rutas.add(responderComo(nuevoMotor({ semilla: k }), 'SEE', { ruido: 6, rnd: azar }).ruta);
  assert.ok(rutas.size >= 1);
});

// ---------------------------------------------------------------- penalización en falsación
test('Falsación: lo que contradice a un candidato líder se amplifica (×2,5)', () => {
  const m = nuevoMotor();
  const q = m.banco.find((x) => x.tipo === 'likert' && x.d[0] !== 0 && !x.nivelEf.length);
  const lider = m.modelo.indice[q.d.indexOf(Math.max(...q.d)) === -1 ? 'ILE' : m.modelo.codigos[q.d.indexOf(Math.max(...q.d))]];
  m.puntajes[lider] = 10; // asegura que está en el Top 3
  const antes = m.puntajes[lider];
  m.fase = 'falsacion';
  m.limFals = { min: 10, max: 15 };
  m.actual = { ...q, fase: 'falsacion' };
  m.responder(1); // totalmente en desacuerdo → delta = −q.d[lider]
  assert.ok(Math.abs(m.puntajes[lider] - (antes - q.d[lider] * 2.5)) < 1e-9);
});

// ---------------------------------------------------------------- anti-espejo
function motorEnSubtipo(lean, jp) {
  const m = nuevoMotor();
  const esi = m.modelo.indice.ESI;
  m.puntajes[esi] = 3; m.puntajes[m.modelo.indice.SEE] = 2.5;
  m.timFinal = esi;
  m.ime.Se = lean; m.ime.Fi = 0; // creativa (Se) domina
  m.dicPuntaje.JP = jp;
  m._cerrar('completo');
  return m;
}
test('Anti-espejo: subtipo creativo + evidencia Irracional contradice a ESI (J) → pasa a SEE', () => {
  const m = motorEnSubtipo(4, -3); // JP<0 = Irracional (P)
  assert.equal(m.espejo.aplicado, true);
  assert.equal(m.espejo.cambiado, true);
  assert.equal(m.resultado().ganador.codigo, 'SEE');
});
test('Anti-espejo: evidencia Racional respalda a ESI → se mantiene', () => {
  const m = motorEnSubtipo(4, 3);
  assert.equal(m.espejo.aplicado, false);
  assert.equal(m.resultado().ganador.codigo, 'ESI');
});
test('Anti-espejo: subtipo base no activa el candado; sin evidencia J/P se avisa', () => {
  const base = motorEnSubtipo(-4, -3);
  assert.equal(base.espejo.evaluado, false);
  const sin = motorEnSubtipo(4, 0);
  assert.equal(sin.espejo.evaluado, true);
  assert.match(sin.espejo.aviso, /No hubo evidencia/);
});

// ---------------------------------------------------------------- resultado, guardado
test('32 variantes: P(variante) = P(tipo)·P(subtipo), suman 1, ordenadas', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.equal(r.variantes.length, 32);
  assert.ok(Math.abs(r.variantes.reduce((s, v) => s + v.prob, 0) - 1) < 1e-9);
  r.variantes.forEach((v, i) => {
    assert.ok(Math.abs(v.prob - v.probTipo * v.probSubtipo) < 1e-12);
    if (i) assert.ok(r.variantes[i - 1].prob >= v.prob);
  });
});
test('Desglose del Modelo A y dicotomías clave', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.equal(r.desglose.posiciones.length, 8);
  assert.deepEqual(r.desglose.posiciones.map((p) => p.dim), [4, 3, 2, 1, 1, 2, 3, 4]);
  assert.ok(r.desglose.posiciones.some((p) => p.nivelObservado !== null));
  assert.ok(r.desglose.dicotomias.length > 0);
});
test('Descripción del subtipo ganador sale del campo Base o Creativa', () => {
  const t2 = structuredClone(tipos);
  t2.tipos.forEach((t) => { t.descripcionBase = `B-${t.codigo}`; t.descripcionCreativa = `C-${t.codigo}`; });
  const m = new Motor({ tipos: t2, preguntas, config, semilla: 1 });
  const r = responderComo(m, 'ESI').resultado();
  assert.equal(r.descripcionSubtipo, `${r.subtipo.principal === r.subtipo.funcionBase ? 'B' : 'C'}-${r.ganador.codigo}`);
});
test('Deshacer y reanudar reproducen el mismo estado; un banco distinto descarta el guardado', () => {
  const a = nuevoMotor({ semilla: 3 });
  for (let i = 0; i < 22; i++) { const q = a.siguiente(); a.responder(q.tipo === 'likert' ? (i % 5) + 1 : i % q.opc.length); }
  const g = a.guardar();
  const b = nuevoMotor({ semilla: 99 });
  assert.equal(b.cargar(g), true);
  assert.deepEqual(b.puntajes, a.puntajes);
  assert.deepEqual(b.contradicciones, a.contradicciones);
  assert.equal(b.fase, a.fase);
  a.deshacer();
  assert.equal(a.n, 21);
  const otro = new Motor({ tipos, preguntas: preguntas.slice(1), config, semilla: 1 });
  assert.equal(otro.cargar(g), false);
  assert.equal(otro.n, 0);
});
test('Banco insuficiente o vacío: no se cuelga, termina por banco_agotado', () => {
  const m = responderComo(nuevoMotor({ preguntas: preguntas.slice(0, 10) }), 'ILE');
  assert.equal(m.motivoFin, 'banco_agotado');
  const v = new Motor({ tipos, preguntas: [], config, semilla: 1 });
  assert.equal(v.siguiente(), null);
  assert.equal(v.motivoFin, 'banco_agotado');
});
test('totalEstimado es coherente con la fase y nunca supera 40', () => {
  const m = nuevoMotor();
  assert.ok(m.totalEstimado >= 34 && m.totalEstimado <= 38);
  let q;
  while ((q = m.siguiente())) {
    assert.ok(m.totalEstimado >= m.n + 1 && m.totalEstimado <= 40);
    m.responder(q.tipo === 'likert' ? 4 : 0);
  }
});

// ---------------------------------------------------------------- notación Jung (ESI = ISFj)
const JUNG = { ILE: 'ENTp', SEI: 'ISFp', ESE: 'ESFj', LII: 'INTj', EIE: 'ENFj', LSI: 'ISTj', SLE: 'ESTp', IEI: 'INFp',
  SEE: 'ESFp', ILI: 'INTp', LIE: 'ENTj', ESI: 'ISFj', IEE: 'ENFp', SLI: 'ISTp', LSE: 'ESTj', EII: 'INFj' };
test('Notación Jung: las 16 correspondencias derivadas coinciden con la tabla', () => {
  for (const [c, j] of Object.entries(JUNG)) assert.equal(T(c).jung, j, c);
  assert.equal(new Set(modelo.tipos.map((t) => t.jung)).size, 16);
});
test('Notación Jung: tipos.json puede sobrescribirla', () => {
  const t2 = structuredClone(tipos);
  t2.tipos.find((t) => t.codigo === 'ESI').jung = 'XXXx';
  assert.equal(construirModelo(t2, config.posiciones).tipos[11].jung, 'XXXx');
});
test('El resultado expone subtipo y Jung en titular, ranking y avisos (nunca el tipo a secas)', () => {
  const r = responderComo(nuevoMotor(), 'ESI').resultado();
  assert.match(r.ganador.codigoSubtipo, /^ESI-(Fi|Se)$/);
  assert.equal(r.ganador.jung, 'ISFj');
  assert.equal(r.variantes.length, 32);
  r.variantes.forEach((v) => { assert.match(v.codigo, /^[A-Z]{3}-[NSTF][ei]$/); assert.equal(v.jung, JUNG[v.tipo]); });
  r.top.forEach((v) => assert.ok(v.jung && v.codigo.includes('-')));
  const m = motorEnSubtipo(4, -3); // anti-espejo: ESI pasa a SEE
  assert.match(m.espejo.aviso, /SEE-(Fi|Se) \(ESFp\).*ESI-(Fi|Se) \(ISFj\)/);
});
