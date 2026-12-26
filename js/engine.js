// Motor adaptativo del test en dos partes. Sin DOM; determinista dadas la semilla y las respuestas
// (por eso «deshacer» y «reanudar» se hacen reproduciendo el historial).
//
//   Parte 1 «general»   (23): orden fijo; deja probabilidades por sociotipo.
//   Parte 2 «especial»  (22): el módulo del sociotipo más probable (tesis y antítesis). Suma y resta a TODOS los tipos.
//                             Tras la 4.ª y la 8.ª pregunta de cada visita puede cortarse y pasar al módulo de otro tipo (hasta 8
//                             preguntas de módulos abandonados en total); el módulo en que se termina se completa.
//   Parte 3 «extra»     (hasta 8): si el módulo completo no confirma (el resultado da la vuelta o hay duda), se hace la ventana de 8 del otro tipo
//                             más probable; ahí se permite un único corte más (4.ª u 8.ª pregunta). Tope total 64 (24 + 8 + 22 + 8 + 2 desempates).
//   «desempate»         (+1, hasta 2): pregunta global por cuarteto (E/I y N/S), inactiva mientras no haya preguntas `parte: "desempate"`.
import { IME, PARES_DIC, construirModelo } from './model.js';

export const PARTES_BANCO = ['general', 'especial', 'desempate']; // valores del campo `parte` de las preguntas
export const FASES = ['general', 'especial', 'extra'];
const NUMERO_PARTE = { general: 1, especial: 2, extra: 3 };

export function softmax(v, T) {
  const m = Math.max(...v);
  const e = v.map((x) => Math.exp((x - m) / T));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}
const sigmoide = (x) => 1 / (1 + Math.exp(-x));
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
const hash01 = (s) => hashStr(s) / 4294967296;
const rango = (a) => Math.max(...a) - Math.min(...a);

// ---------------------------------------------------------------------------------------------
// Compilación de efectos: cada `efectos` se convierte en un vector de deltas por tipo (a afinidad máxima).
// ---------------------------------------------------------------------------------------------
export function compilarEfectos(ef, modelo, cfg) {
  const n = modelo.tipos.length;
  const r = {
    d: new Array(n).fill(0),   // delta total por tipo
    dn: new Array(n).fill(0),  // parte debida a `nivel` (ya lleva su propia penalización asimétrica)
    sev: new Array(n).fill(0), // contradicciones severas de nivel por tipo
    ime: {}, dicEf: [], rasgoEf: [], nivelEf: [], lean: 0, leanTipos: {}, claves: [],
  };
  if (!ef) return r;
  const m = cfg.multiplicadores;
  for (const [cod, w] of Object.entries(ef.tipos || {})) r.d[modelo.indice[cod]] += w;
  r.ime = { ...(ef.ime || {}) };
  for (const [l, w] of Object.entries(ef.dic || {})) {
    const par = PARES_DIC.find((p) => p.includes(l));
    r.dicEf.push({ par, signo: par[0] === l ? 1 : -1, w });
    r.claves.push(par);
  }
  for (const [k, w] of Object.entries(ef.rasgo || {})) {
    const [nombre, valor] = k.split(':');
    r.rasgoEf.push({ clave: k, nombre, valor, w });
    r.claves.push(`rasgo:${k}`);
  }
  r.nivelEf = (ef.nivel || []).map((e) => ({ peso: 1, ...e }));
  r.mbti = ef.mbti ?? null;                 // bono condicional por MBTI declarado (se evalúa al responder)
  r.lean = ef.subtipo?.lean ?? 0;           // sesgo de subtipo del tipo probado (>0 Creativa, <0 Base)
  r.leanTipos = ef.subtipo?.porTipo ?? {};  // sesgo de subtipo de otros tipos nombrados: {codigo: lean}

  modelo.tipos.forEach((t, i) => {
    for (const [el, w] of Object.entries(ef.ime || {})) r.d[i] += w * cfg.pesosPosicion[t.posDeIme[el] - 1];
    for (const [l, w] of Object.entries(ef.dic || {})) r.d[i] += t.dic.includes(l) ? w : -w;
    for (const [q, w] of Object.entries(ef.quadra || {})) r.d[i] += t.quadra === q ? w : -w / 3;
    for (const [tm, w] of Object.entries(ef.temperamento || {})) r.d[i] += t.temperamento === tm ? w : -w / 3;
    for (const e of r.rasgoEf) {
      const v = t.rasgos[e.nombre];
      if (v !== undefined) r.d[i] += v === e.valor ? e.w : -e.w; // si el tipo no define el rasgo, no puntúa
    }
    for (const e of r.nivelEf) {
      const N = t.nivelDeIme[e.elemento];
      const pos = t.posDeIme[e.elemento];
      const dif = Math.abs(e.nivel - N);
      let x;
      if (dif >= 2) { x = -m.contradiccion * e.peso; r.sev[i]++; } // contradicción severa (1D vs 3D+)
      else if (dif === 1) x = m.adyacente * e.peso;
      else {
        const esp = cfg.actitudEsperada?.[pos];
        // mismo nivel: exacta si la actitud es compatible (o no se declara); parcial si es la de otra posición
        x = e.actitud && esp && e.actitud !== esp ? m.parcial * e.peso : e.peso;
      }
      r.dn[i] += x;
      r.d[i] += x;
    }
  });
  return r;
}

export function compilarBanco(preguntas, modelo, cfg) {
  return preguntas.map((q) => {
    const peso = q.peso ?? 1;
    if (q.tipo === 'likert') return { ...q, peso, ...compilarEfectos(q.efectos, modelo, cfg) };
    const opc = q.opciones.map((o) => ({ ...o, ...compilarEfectos(o.efectos, modelo, cfg) }));
    return { ...q, peso, opc, claves: [...new Set(opc.flatMap((o) => o.claves))] };
  });
}
const efectosDe = (q) => (q.tipo === 'likert' ? [q] : q.opc);
const imeClaves = (q) => new Set(efectosDe(q).flatMap((e) => Object.keys(e.ime)));

// ---------------------------------------------------------------------------------------------
export class Motor {
  constructor({ tipos, preguntas, config, semilla = 1 }) {
    this.cfg = config;
    this.modelo = construirModelo(tipos, config.posiciones);
    this.banco = compilarBanco(preguntas, this.modelo, config);
    this.porId = new Map(this.banco.map((q) => [q.id, q]));
    this.semilla = semilla;
    this.huella = hashStr(JSON.stringify([preguntas, config])).toString(36);
    this.reiniciar();
  }

  reiniciar() {
    const n = this.modelo.tipos.length;
    this.puntajes = new Array(n).fill(0);               // log-odds por tipo (los 16, siempre)
    this.contradicciones = new Array(n).fill(0);
    this.ime = Object.fromEntries(IME.map((f) => [f, 0]));
    this.evidenciaIme = 0;
    this.dicPuntaje = Object.fromEntries(PARES_DIC.map((p) => [p, 0])); // >0 → primer polo del par
    this.rasgoPuntaje = {};
    this.perfilNivel = {};                               // elemento → {suma, n}
    this.leanPorTipo = {};                               // código → sesgo de subtipo (>0 Creativa, <0 Base) de su división
    this.historial = [];                                 // {id, valor, fase}
    this.cuenta = Object.fromEntries([...FASES, 'desempate'].map((f) => [f, 0]));
    this.fase = 'general';
    this.candidato = null;                               // índice del primer tipo probado (el que salió de la Parte 1)
    this.extraTipo = null;                               // índice del tipo probado en la Parte 3
    this.moduloActual = null;                            // índice del módulo que se está contestando (Parte 2 o 3)
    this.visitados = [];                                 // módulos visitados, en orden y sin repetir
    this.kVisita = 0;                                    // preguntas contestadas en la visita actual del módulo
    this.sondeoGastado = 0;                              // preguntas de módulos abandonados en la Parte 2 (presupuesto de sondeo)
    this.reubExtra = 0;                                  // cortes ya hechos en la Parte 3
    this.limEspecial = 0;
    this.limExtra = 0;
    this.reubicaciones = 0;
    this.trayecto = [];                                  // cortes: {de, a, k, n, top}
    this.vueltaAlOriginal = false;                       // algún corte devolvió a la persona a un módulo ya visitado
    this.ruta = null;                                    // 'confirmado' | 'vuelta' | 'duda'
    this.desempates = {};                                // cuarteto → true cuando su pregunta global ya se hizo
    this.pendiente = null;                               // {q, despues}: pregunta de desempate por servir antes de continuar
    this.totalRuta = null;                               // total anunciado una vez fijada la Parte 3
    this.hitos = [];                                     // fotos de las probabilidades al cerrar cada parte
    this.espejo = null;
    this.actual = null;
    this.finalizado = false;
    this.motivoFin = null;
  }

  // ---------- estado ----------
  get n() { return this.historial.length; }
  get parteNumero() { return NUMERO_PARTE[this.fase]; }
  /** Tope duro: las tres partes más las preguntas globales de desempate permitidas. */
  get maximo() { return this.cfg.maximoTotal + (this.cfg.desempate?.maximo ?? 0); }
  /** Total que se anuncia: 46 en el recorrido normal (más los desempates); crece si hay cortes o Parte 3. */
  get totalEstimado() {
    if (this.totalRuta !== null) return this.totalRuta;
    const p = this.cfg.partes;
    return p.general + p.especial + Object.keys(this.desempates).length + (this.pendiente ? 1 : 0);
  }
  /** Índice del tipo cuya división se está haciendo (Parte 2 o 3). */
  get tipoProbado() { return this.fase === 'especial' || this.fase === 'extra' ? this.moduloActual : null; }
  ranking() {
    return this.puntajes.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1]);
  }
  probabilidades() { return softmax(this.puntajes, this.cfg.temperatura); }
  _limite(fase) {
    return fase === 'general' ? this.cfg.partes.general : fase === 'especial' ? this.limEspecial : this.limExtra;
  }
  _top3() {
    const p = this.probabilidades();
    return this.ranking().slice(0, 3).map((i) => {
      const t = this.modelo.tipos[i];
      return { codigo: t.codigo, codigoSubtipo: `${t.codigo}-${this._subtipo(i).principal}`, jung: t.jung, quadra: t.quadra, apodo: t.apodo, prob: p[i] };
    });
  }

  // ---------- selección ----------
  _spread(q, a, b) {
    if (q.tipo === 'likert') return 2 * Math.abs(q.d[a] - q.d[b]);
    return rango(q.opc.map((o) => o.d[a] - o.d[b]));
  }
  _varianza(d, p) {
    let mu = 0;
    d.forEach((x, i) => { mu += p[i] * x; });
    let v = 0;
    d.forEach((x, i) => { v += p[i] * (x - mu) ** 2; });
    return v;
  }
  _info(q, p) {
    return q.tipo === 'likert' ? this._varianza(q.d, p) : q.opc.reduce((s, o) => s + this._varianza(o.d, p), 0) / q.opc.length;
  }
  _puntuar(q, fase) {
    const p = this.probabilidades();
    if (fase === 'general') return this._info(q, p);
    // División de un tipo: contraste entre el tipo probado y sus rivales actuales + información sobre el resto de tipos
    // (las preguntas especiales también puntúan a otros sociotipos: son antítesis).
    const t = this.tipoProbado;
    const [r1, r2] = this.ranking().filter((i) => i !== t);
    return this._spread(q, t, r1) + 0.6 * this._spread(q, t, r2) + 0.5 * this._info(q, p);
  }
  _pool(fase) {
    const usadas = new Set(this.historial.map((h) => h.id));
    const libres = this.banco.filter((q) => !usadas.has(q.id));
    if (fase === 'general') return libres.filter((q) => q.parte === 'general');
    const cod = this.modelo.tipos[this.tipoProbado].codigo;
    return libres.filter((q) => q.parte === 'especial' && q.paraTipo === cod);
  }
  /** ¿La pregunta mide el balance entre Base y Creativa del tipo probado? */
  _tocaSubtipo(q, t) {
    const [b, c] = this.modelo.tipos[t].posiciones;
    const ime = imeClaves(q);
    return ime.has(b) || ime.has(c) || efectosDe(q).some((e) => e.lean || Object.keys(e.leanTipos).length);
  }

  siguiente() {
    if (this.finalizado) return null;
    if (this.actual) return this.actual;
    if (!this.banco.length) { this._terminar('banco_agotado'); return null; }
    if (this.pendiente) { // pregunta global de desempate: antes de continuar con la parte siguiente
      const { q, despues } = this.pendiente;
      this.actual = { ...q, fase: 'desempate', parteNumero: despues === 'general' ? 1 : 2, numero: this.n + 1, total: this.totalEstimado };
      return this.actual;
    }
    const fase = this.fase;
    let pool = this._pool(fase);
    if (!pool.length) { // la parte no tiene más preguntas: se da por cerrada y se sigue
      if (fase === 'general') this._cerrarGeneral();
      else if (fase === 'especial') this._cerrarEspecial();
      else this._cerrar('completo');
      return this.siguiente();
    }
    // Orden fijo: si la parte (o la división) tiene preguntas con `orden`, se sirven por ese orden, sin adaptación.
    const fijas = pool.filter((q) => q.orden !== undefined);
    if (fijas.length) {
      const q = fijas.reduce((a, b) => (b.orden < a.orden ? b : a));
      this.actual = { ...q, fase, parteNumero: NUMERO_PARTE[fase], numero: this.n + 1, total: this.totalEstimado };
      return this.actual;
    }
    // Cuota de subtipo: la división debe medir Base frente a Creativa en un mínimo de preguntas.
    let bonusSub = false;
    if (fase !== 'general') {
      const t = this.tipoProbado;
      const hechas = this.historial.filter((h) => h.fase === fase).map((h) => this.porId.get(h.id));
      const faltan = Math.max(0, this.cfg.minimoSubtipoEspecial - hechas.filter((q) => this._tocaSubtipo(q, t)).length);
      const restantes = this._limite(fase) - this.cuenta[fase];
      if (faltan > 0 && faltan >= restantes) { const sub = pool.filter((q) => this._tocaSubtipo(q, t)); if (sub.length) pool = sub; }
      bonusSub = faltan > 0;
    }
    const crudas = pool.map((q) => this._puntuar(q, fase));
    const max = Math.max(...crudas, 1e-9);
    const nOpc = this.historial.filter((h) => h.fase === 'general' && this.porId.get(h.id).tipo === 'choice').length;
    const quiereOpcion = fase === 'general' && nOpc / Math.max(this.cuenta.general, 1) < this.cfg.mezclaGeneralOpcion;
    let mejor = null;
    let mejorS = -Infinity;
    pool.forEach((q, i) => {
      let s = crudas[i] / max;
      if (q.tema) s -= this.cfg.penalizacionTema * this.historial.filter((h) => this.porId.get(h.id).tema === q.tema).length;
      if (fase === 'general') s += (q.tipo === 'choice') === quiereOpcion ? 0.1 : -0.1;
      if (bonusSub && this._tocaSubtipo(q, this.tipoProbado)) s += 0.4;
      s += 1e-6 * hash01(`${this.semilla}|${this.n}|${q.id}`); // desempate determinista
      if (s > mejorS) { mejorS = s; mejor = q; }
    });
    this.actual = { ...mejor, fase, parteNumero: NUMERO_PARTE[fase], numero: this.n + 1, total: this.totalEstimado };
    return this.actual;
  }

  // ---------- respuesta ----------
  /** valor: 1..5 (likert) o índice de opción (choice) */
  responder(valor) {
    const q = this.actual;
    if (!q) throw new Error('No hay pregunta activa');
    const fase = q.fase;
    const e = q.tipo === 'likert' ? q : q.opc[valor];
    const s = q.tipo === 'likert' ? ((valor - 3) / 2) * q.peso : q.peso; // escala efectiva de la respuesta
    const activa = q.tipo === 'choice' || valor > 3; // la afirmación se «sostiene» (para contradicciones y nivel)
    const especial = fase === 'especial' || fase === 'extra'; // las de desempate y las generales no llevan ponderación de división
    const t = especial ? this.tipoProbado : null;

    e.d.forEach((x, i) => {
      let delta = x * s;
      if (especial) {
        // Las respuestas especiales pesan más y actualizan los 16 tipos. Lo que contradice al tipo probado se amplifica.
        const otro = (x - e.dn[i]) * s; // parte no estructural
        if (i === t && otro < 0) delta += otro * ((this.cfg.amplificacionContradiccionEspecial ?? this.cfg.multiplicadores.contradiccion) - 1);
        delta *= this.cfg.pesoEspecial;
      }
      this.puntajes[i] += delta;
      if (activa) this.contradicciones[i] += e.sev[i];
    });
    if (e.mbti) this._aplicarMbti(e.mbti);
    for (const [k, w] of Object.entries(e.ime)) this.ime[k] += w * s;
    if (Object.keys(e.ime).length) this.evidenciaIme++;
    for (const d of e.dicEf) this.dicPuntaje[d.par] += d.signo * d.w * s;
    for (const r of e.rasgoEf) this.rasgoPuntaje[r.clave] = (this.rasgoPuntaje[r.clave] ?? 0) + r.w * s;
    if (activa) {
      for (const ne of e.nivelEf) {
        const p = (this.perfilNivel[ne.elemento] ??= { suma: 0, n: 0 });
        p.suma += ne.nivel * ne.peso;
        p.n += ne.peso;
      }
    }
    if (especial && e.lean) { const cod = this.modelo.tipos[t].codigo; this.leanPorTipo[cod] = (this.leanPorTipo[cod] ?? 0) + e.lean * s; }
    if (especial) for (const [cod, lean] of Object.entries(e.leanTipos)) this.leanPorTipo[cod] = (this.leanPorTipo[cod] ?? 0) + lean * s;

    this.historial.push({ id: q.id, valor, fase });
    this.cuenta[fase]++;
    this.actual = null;
    if (fase === 'desempate') { // se marca como consumida y se retoma el flujo donde se interrumpió
      this.desempates[q.cuarteto] = true;
      const { despues } = this.pendiente;
      this.pendiente = null;
      this._continuar(despues);
      return;
    }
    if (fase === 'especial' || fase === 'extra') this.kVisita++;
    if (this._corteTemprano(fase)) return; // corte temprano: se pasa al módulo de otro tipo
    this._transicion();
  }

  // ---------- pista MBTI ----------
  /** Evalúa una condición de la tabla MBTI con lo acumulado hasta ahora: true (coincide), false (contradice) o null (sin evidencia). */
  _condMbti(c) {
    const m = this.cfg.mbti?.margen ?? 0.25;
    const [k, a, b] = c.split(':');
    const signo = (v) => (v > m ? true : v < -m ? false : null);
    if (k === 'd') { const par = PARES_DIC.find((p) => p.includes(a)); return signo(this.dicPuntaje[par] * (par[0] === a ? 1 : -1)); }
    if (k === 'r') {
      const otro = this.modelo.tipos.map((t) => t.rasgos[a]).find((v) => v !== undefined && v !== b);
      return signo((this.rasgoPuntaje[`${a}:${b}`] ?? 0) - (this.rasgoPuntaje[`${a}:${otro}`] ?? 0));
    }
    const h = this.historial.find((x) => x.id === a); // k === 'g': respuesta literal (A, B o C) a una pregunta de dimensionalidad
    if (!h) return null;
    const letra = 'ABCD'[h.valor];
    return letra === 'D' ? null : letra === b;
  }
  /**
   * Bono condicional de la pregunta «¿qué MBTI eres?». Un sociotipo principal o secundario de la fila solo cobra si ya estaba en el
   * Top `top`, si G07 y la dimensionalidad no lo contradicen (bloqueantes) y si al menos `umbralBase` de sus condiciones base
   * coinciden; sube al bono máximo si más de `umbralMax` de las condiciones de la lista extra coinciden y ninguna dimensional lo
   * contradice. Los de la lista «resta» pierden puntos (más si contradicen G07 o G01). No afecta a ningún otro dato.
   */
  _aplicarMbti(mb) {
    const c = this.cfg.mbti;
    const top = new Set(this.ranking().slice(0, c.top));
    const bloqueante = (s) => s === 'd:T' || s === 'd:F' || s.startsWith('g:');
    const cuenta = (lista) => lista.map((s) => this._condMbti(s));
    for (const [lista, niveles] of [['P', c.principal], ['S', c.secundario]]) {
      for (const r of mb[lista]) {
        const i = this.modelo.indice[r.t];
        if (!top.has(i)) continue;
        const base = cuenta(r.b);
        if (r.b.some((s, k) => bloqueante(s) && base[k] === false)) continue;
        if (base.filter((x) => x === true).length / r.b.length < c.umbralBase) continue;
        const max = cuenta(r.m);
        const frena = r.m.some((s, k) => s.startsWith('g:') && max[k] === false);
        const pleno = r.m.length > 0 && !frena && max.filter((x) => x === true).length / r.m.length > c.umbralMax;
        this.puntajes[i] += niveles[pleno ? 1 : 0];
      }
    }
    const lleva = (par) => this._condMbti(`d:${par[0]}`); // true: la persona se inclina al primer polo del par
    const tf = lleva('T'); const ei = lleva('E');
    for (const cod of mb.R) {
      const i = this.modelo.indice[cod];
      const t = this.modelo.tipos[i];
      const contradice = (tf === true && t.dic.includes('F')) || (tf === false && t.dic.includes('T')) || (ei === true && t.dic.includes('I')) || (ei === false && t.dic.includes('E'));
      this.puntajes[i] += c.resta[contradice ? 1 : 0];
    }
  }

  // ---------- máquina de estados ----------
  _liderClaro(lider) {
    const p = this.probabilidades();
    const rk = this.ranking();
    return rk[0] === lider && p[lider] >= this.cfg.umbralConfianza && p[lider] - p[rk[1]] >= this.cfg.margenMinimo
      && this.contradicciones[lider] <= this.cfg.maxContradicciones;
  }
  _transicion() {
    if (this.cuenta[this.fase] >= this._limite(this.fase)) { // la parte terminó de forma natural
      if (this.fase === 'general') this._cerrarGeneral();
      else if (this.fase === 'especial') this._cerrarEspecial();
      else this._cerrar('completo');
    } else if (this.n >= this.maximo) this._cerrar('maximo'); // tope duro de seguridad
    return undefined;
  }
  // ---------- desempate por cuarteto ----------
  _cuarteto(i) { const t = this.modelo.tipos[i]; return t.dic[0] + t.dic[1]; }
  /** Pregunta global del cuarteto de `ref` si aún no se hizo y hay ≥ minTipos del cuarteto a menos de `banda` puntos de su mejor. */
  _desempateDe(ref) {
    const cfg = this.cfg.desempate;
    if (!cfg || Object.keys(this.desempates).length >= cfg.maximo || this.n + 1 > this.maximo) return null;
    const c = this._cuarteto(ref);
    if (this.desempates[c]) return null;
    const q = this.banco.find((x) => x.parte === 'desempate' && x.cuarteto === c);
    if (!q) return null;
    const miembros = this.modelo.tipos.map((_, i) => i).filter((i) => this._cuarteto(i) === c);
    const mejor = Math.max(...miembros.map((i) => this.puntajes[i]));
    return miembros.filter((i) => mejor - this.puntajes[i] < cfg.banda).length >= cfg.minTipos ? q : null;
  }
  /** Retoma el cierre que quedó aplazado por una pregunta de desempate. */
  _continuar(despues) {
    if (despues === 'general') this._finGeneral();
    else if (despues === 'especial') this._finEspecial();
  }
  /** Fin de la Parte 1: el líder pasa a ser el tipo cuya división se hará (tras desempatar su cuarteto si hace falta). */
  _cerrarGeneral() {
    const q = this._desempateDe(this.ranking()[0]);
    if (q) { this.pendiente = { q, despues: 'general' }; return; }
    this._finGeneral();
  }
  _finGeneral() {
    this.hitos.push({ parte: 1, n: this.n, top: this._top3() });
    this.candidato = this.ranking()[0];
    this._abrirEspecial(this.candidato);
  }
  /** Fin de la Parte 2: el algoritmo decide si se queda en 46, si el resultado da la vuelta o si hay duda. */
  _cerrarEspecial() {
    const q = this._desempateDe(this.ranking()[0]);
    if (q) { this.pendiente = { q, despues: 'especial' }; return undefined; }
    return this._finEspecial();
  }
  _finEspecial() {
    const actual = this.moduloActual;
    this.hitos.push({ parte: 2, n: this.n, top: this._top3(), probado: this.modelo.tipos[actual].codigo });
    const rk = this.ranking();
    if (this._liderClaro(actual)) { this.ruta = 'confirmado'; return this._cerrar('confirmado'); }
    this.ruta = rk[0] !== actual ? 'vuelta' : 'duda';
    return this._abrirExtra(this.ruta === 'vuelta' ? rk[0] : rk[1]); // el nuevo líder, o el otro tipo más probable
  }
  /** Par de Negocios del tipo `i` en el Modelo A: misma Creativa y misma PoLR, con Base y Rol intercambiadas. */
  _parNegocios(i) {
    const t = this.modelo.tipos[i];
    return this.modelo.tipos.findIndex((u, k) => k !== i && u.creativa === t.creativa && u.posiciones[3] === t.posiciones[3]
      && u.base === t.posiciones[2] && u.posiciones[2] === t.base);
  }
  /** Preguntas que le quedan por contestar a la persona en el módulo del tipo `i` (largo de la parte menos las ya contestadas). */
  _restantes(i, fase) {
    const cod = this.modelo.tipos[i].codigo;
    const largo = fase === 'extra' ? this.cfg.partes.extra : this.cfg.partes.especial;
    return largo - this.historial.filter((h) => this.porId.get(h.id).paraTipo === cod).length;
  }
  _visitar(i) {
    this.moduloActual = i;
    this.kVisita = 0;
    if (!this.visitados.includes(i)) this.visitados.push(i);
  }
  /** Parte 2: se empieza (o se retoma) el módulo del tipo `i`. */
  _abrirEspecial(i) {
    this._visitar(i);
    this.limEspecial = this.cuenta.especial + Math.max(0, Math.min(this._restantes(i, 'especial'), this.maximo - this.n));
    this.fase = 'especial';
  }
  /**
   * Corte temprano. Tras la 4.ª y la 8.ª pregunta de cada visita a un módulo (`corteTemprano.ventanas`) se decide si la persona se
   * parece más a otro sociotipo: se pasa a su módulo (también a uno ya visitado, retomándolo sin repetir preguntas) si supera al tipo
   * probado por `margen` (la 1.ª vez; `margen[1]` en las siguientes; `margen[0]` al volver a un módulo visitado; +`extraTemprana`
   * en la revisión anterior a la última) y además saca `consistencia` puntos al segundo mejor. En la Parte 2 las preguntas de los
   * módulos abandonados suman como máximo `presupuesto` (16); en la Parte 3 se permite un único corte. Agotado el límite, el módulo
   * en curso se completa. Devuelve true si cambió de módulo (el cierre ya está resuelto).
   */
  _corteTemprano(fase) {
    const ct = this.cfg.corteTemprano;
    const k = this.kVisita;
    if (!ct || (fase !== 'especial' && fase !== 'extra')) return false;
    const ventanas = [].concat(ct.ventanas ?? ct.ventana);
    if (!ventanas.includes(k)) return false;
    if (fase === 'especial' ? this.sondeoGastado + k > (ct.presupuesto ?? 16) : this.reubExtra >= (ct.extra?.reubicaciones ?? 1)) return false;
    const margenes = [].concat(ct.margen);
    const ref = this.moduloActual;
    const otros = this.modelo.tipos.map((_, x) => x).filter((x) => x !== ref && this._restantes(x, fase) > 0).sort((a, b) => this.puntajes[b] - this.puntajes[a]);
    const [mejor, segundo] = otros;
    if (mejor === undefined) return false;
    const vuelta = this.visitados.includes(mejor);
    const temprana = k < Math.max(...ventanas); // la revisión anterior a la última exige un poco más de ventaja
    const margen = (vuelta ? margenes[0] : (margenes[Math.min(this.reubicaciones, margenes.length - 1)])) + (temprana ? (ct.extraTemprana ?? 0) : 0);
    if (this.puntajes[mejor] - this.puntajes[ref] < margen) return false;
    if (segundo !== undefined && this.puntajes[mejor] - this.puntajes[segundo] < (ct.consistencia ?? 0)) return false;
    this.reubicaciones++;
    if (vuelta) this.vueltaAlOriginal = true;
    this.trayecto.push({ parte: fase === 'especial' ? 2 : 3, de: this.modelo.tipos[ref].codigo, a: this.modelo.tipos[mejor].codigo, k, n: this.n, vuelta, top: this._top3() });
    this.hitos.push({ parte: fase === 'especial' ? 2 : 3, n: this.n, top: this._top3(), probado: this.modelo.tipos[ref].codigo, rol: true });
    if (fase === 'especial') {
      this.sondeoGastado += k;
      this._abrirEspecial(mejor);
      this.totalRuta = this.n + (this.limEspecial - this.cuenta.especial);
      if (this.limEspecial <= this.cuenta.especial) this._cerrar('maximo');
    } else {
      this.reubExtra++;
      this.extraTipo = mejor;
      this._visitar(mejor);
      this.limExtra = this.cuenta.extra + Math.max(0, Math.min(this._restantes(mejor, 'extra'), this.maximo - this.n));
      this.totalRuta = this.n + (this.limExtra - this.cuenta.extra);
      if (this.limExtra <= this.cuenta.extra) this._cerrar('maximo');
    }
    return true;
  }
  /** Parte 3: se abre el módulo del tipo `tipo` con todos los puntos acumulados (solo sus preguntas pendientes). */
  _abrirExtra(tipo) {
    this.extraTipo = tipo;
    this._visitar(tipo);
    this.limExtra = Math.max(0, Math.min(this._restantes(tipo, 'extra'), this.maximo - this.n));
    if (!this.limExtra) return this._cerrar('maximo');
    this.totalRuta = this.n + this.limExtra;
    this.fase = 'extra';
    return undefined;
  }
  _cerrar(motivo) {
    if (!this.finalizado) { this._resolverEspejo(); this._terminar(motivo); }
  }
  _terminar(motivo) { this.finalizado = true; this.motivoFin = motivo; this.actual = null; }

  /** Candado anti-espejo: un subtipo creativo suele imitar a su espejo; la dicotomía J/P debe respaldar al tipo. */
  _resolverEspejo() {
    const i = this.ranking()[0];
    const t = this.modelo.tipos[i];
    const info = { tipo: t.codigo, espejo: t.espejo, evaluado: false, aplicado: false, cambiado: false, aviso: null };
    this.espejo = info;
    if (this._sesgo(i) < this.cfg.umbralSubtipoCreativo) return;
    info.evaluado = true;
    const jp = this.dicPuntaje.JP;
    if (jp === 0) { info.aviso = 'No hubo evidencia Racional/Irracional para descartar al tipo espejo.'; return; }
    const apoyo = (t.dic[3] === 'J' ? 1 : -1) * jp;
    if (apoyo >= 0) return;
    info.aplicado = true;
    this.puntajes[i] -= this.cfg.multiplicadores.contradiccion * Math.abs(apoyo);
    this.contradicciones[i]++;
    const nuevo = this.ranking()[0];
    info.cambiado = nuevo !== i;
    // Los avisos nombran siempre la variante completa y su notación Jung, nunca el sociotipo a secas.
    const etiqueta = (k) => `${this.modelo.tipos[k].codigo}-${this._subtipo(k).principal} (${this.modelo.tipos[k].jung})`;
    info.aviso = info.cambiado
      ? `Tus respuestas Racional/Irracional respaldaban más a ${etiqueta(nuevo)}, el tipo espejo de ${etiqueta(i)}.`
      : `Tu subtipo creativo se parece al de ${etiqueta(this.modelo.indice[t.espejo])}, pero tus respuestas Racional/Irracional siguen respaldando a ${etiqueta(i)}.`;
  }

  // ---------- deshacer / persistencia ----------
  guardar() { return { huella: this.huella, semilla: this.semilla, respuestas: this.historial.map((h) => [h.id, h.valor]) }; }
  cargar(g) {
    // Un guardado hecho con otro banco/configuración no es reproducible: se descarta.
    if (!g || !Array.isArray(g.respuestas) || (g.huella && g.huella !== this.huella)) { this.reiniciar(); return false; }
    this.semilla = g.semilla;
    this.reiniciar();
    for (const [id, valor] of g.respuestas) {
      const q = this.siguiente();
      if (!q || q.id !== id) { this.reiniciar(); return false; }
      this.responder(valor);
    }
    return true;
  }
  deshacer() {
    if (!this.historial.length) return false;
    const g = this.guardar();
    g.respuestas.pop();
    return this.cargar(g);
  }

  // ---------- subtipo y resultado ----------
  /** Sesgo hacia la función Creativa (>0) o Base (<0): IME[F2] − IME[F1] (+ lean de su división si se hizo). */
  _sesgo(i) {
    const t = this.modelo.tipos[i];
    const [b, c] = t.posiciones;
    return this.ime[c] - this.ime[b] + (this.leanPorTipo[t.codigo] ?? 0);
  }
  _subtipo(i) {
    const t = this.modelo.tipos[i];
    const [b, c] = [t.posiciones[0], t.posiciones[1]];
    const pBase = 1 - sigmoide(this._sesgo(i) / this.cfg.temperaturaSubtipo);
    return {
      funcionBase: b, funcionCreativa: c, pBase,
      sinDatos: this.evidenciaIme < this.cfg.evidenciaMinimaSubtipo && !(t.codigo in this.leanPorTipo),
      opciones: [
        { codigo: `${t.codigo}-${b}`, funcion: b, rol: 'base', prob: pBase },
        { codigo: `${t.codigo}-${c}`, funcion: c, rol: 'creativa', prob: 1 - pBase },
      ],
      principal: pBase >= 0.5 ? b : c,
    };
  }
  /** Las 32 variantes con P(variante) = P(tipo) · P(subtipo | tipo), de mayor a menor. */
  variantes() {
    const p = this.probabilidades();
    const out = [];
    this.modelo.tipos.forEach((t, i) => {
      this._subtipo(i).opciones.forEach((o) => out.push({
        codigo: o.codigo, tipo: t.codigo, jung: t.jung, apodo: t.apodo, quadra: t.quadra, funcion: o.funcion, rol: o.rol,
        probTipo: p[i], probSubtipo: o.prob, prob: p[i] * o.prob,
        descripcion: (o.rol === 'base' ? t.descripcionBase : t.descripcionCreativa) || null,
      }));
    });
    return out.sort((a, b) => b.prob - a.prob || (a.codigo < b.codigo ? -1 : 1));
  }
  /** Media, sobre las preguntas de opción puntuables, de (mejor − elegido) / rango para el tipo `i`. null si hay poca base (< 15). */
  _coherencia(i) {
    let suma = 0; let n = 0;
    for (const h of this.historial) {
      const q = this.porId.get(h.id);
      if (q.tipo !== 'choice' || q.tema === 'mbti') continue;
      const o = q.opc[h.valor];
      if (!o || o.neutra === true) continue; // la neutra no aporta información
      const d = q.opc.map((x) => x.d[i]);
      const rango = Math.max(...d) - Math.min(...d);
      if (rango <= 0) continue;
      suma += (Math.max(...d) - o.d[i]) / rango; n++;
    }
    return n >= 15 ? suma / n : null;
  }
  _desglose(i) {
    const t = this.modelo.tipos[i];
    const posiciones = t.posiciones.map((el, k) => {
      const a = this.modelo.posAttr[k];
      const o = this.perfilNivel[el];
      return { posicion: k + 1, nombre: a.nombre, elemento: el, dim: a.dim, nivel: t.nivelDeIme[el], anillo: a.anillo, valorada: a.valorada,
        nivelObservado: o ? o.suma / o.n : null };
    });
    const dicotomias = PARES_DIC.map((par, k) => {
      const valor = this.dicPuntaje[par];
      const polo = valor >= 0 ? par[0] : par[1];
      return { par, valor, polo, apoya: valor !== 0 && t.dic[k] === polo };
    }).filter((d) => d.valor !== 0).sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor));
    return { posiciones, dicotomias };
  }
  resultado() {
    const p = this.probabilidades();
    const rk = this.ranking();
    const variantes = this.variantes();
    const top = variantes.slice(0, this.cfg.resultadosMostrados);
    const g = this.modelo.tipos[rk[0]];
    const st = this._subtipo(rk[0]);
    const ganadora = variantes.find((v) => v.tipo === g.codigo && v.funcion === st.principal);
    // Lista por TIPO (probabilidad total del tipo, subtipos dentro): la primera fila es siempre el ganador. Las `variantes` sueltas pueden
    // ordenarse distinto (un tipo con los dos subtipos parejos pierde frente a un subtipo muy dominante de otro tipo).
    const tipos = rk.slice(0, this.cfg.resultadosMostrados).map((i) => {
      const t = this.modelo.tipos[i];
      return { codigo: t.codigo, jung: t.jung, apodo: t.apodo, quadra: t.quadra, prob: p[i],
        subtipos: this._subtipo(i).opciones.map((o) => ({ codigo: o.codigo, funcion: o.funcion, rol: o.rol, prob: o.prob })) };
    });
    const [s1, s2] = st.opciones;
    const empate = Math.abs(s1.prob - s2.prob) < (this.cfg.subtipoEmpate ?? 0.10); // subtipo sin definir: no hay uno claro
    const margen = p[rk[0]] - p[rk[1]];
    let confianza = p[rk[0]] >= 0.65 && margen >= 0.3 ? 'alta' : p[rk[0]] >= 0.45 && margen >= 0.15 ? 'media' : 'baja';
    if (this.contradicciones[rk[0]] > this.cfg.maxContradicciones) confianza = 'baja';
    // Coherencia: cuánto se aleja lo que la persona eligió de lo mejor para el tipo ganador (0 = siempre lo mejor; ~0.44 = al azar).
    // Quien contesta sin criterio no deja un perfil fiable aunque el motor «confirme» un tipo: se baja la confianza y se avisa.
    const coherencia = this._coherencia(rk[0]);
    const incoherente = coherencia !== null && coherencia > (this.cfg.coherenciaMax ?? 0.33);
    if (incoherente) confianza = 'baja';
    const probados = this.visitados.map((x) => this.modelo.tipos[x].codigo);
    const hitos = [...this.hitos, { parte: 'final', n: this.n, top: this._top3() }];
    return {
      ganador: { ...g, codigoSubtipo: ganadora.codigo, rol: ganadora.rol, funcion: ganadora.funcion, empate, subtiposEmpatados: empate ? [s1.codigo, s2.codigo] : null, protagonista: this.modelo.tipos[this.modelo.indice[g.codigo]].protagonista ?? null },
      descripcion: ganadora.descripcion || null,
      subtipo: st, variantes, top, mejorVariante: variantes[0], tipos,
      otros: Math.max(0, 1 - top.reduce((s, x) => s + x.prob, 0)),
      otrosTipos: Math.max(0, 1 - tipos.reduce((s, x) => s + x.prob, 0)),
      confianza, coherencia, incoherente, preguntas: this.n, motivoFin: this.motivoFin, ruta: this.ruta,
      // Recorrido de las dos partes: qué marcaba la Parte 1, qué probó la Parte 2 y si el resultado se mantuvo o cambió.
      trayectoria: {
        hitos, probados,
        primero: this.hitos[0]?.top[0]?.codigo ?? null,
        seMantuvo: this.candidato !== null ? g.codigo === this.modelo.tipos[this.candidato].codigo : null,
        extra: this.extraTipo !== null,
        trayecto: this.trayecto,
        reubicaciones: this.reubicaciones,
        vuelta: this.vueltaAlOriginal,
        desempates: Object.keys(this.desempates),
      },
      espejo: this.espejo, contradicciones: this.contradicciones[rk[0]],
      desglose: this._desglose(rk[0]),
      ime: { ...this.ime },
      todas: rk.map((i) => ({ codigo: this.modelo.tipos[i].codigo, jung: this.modelo.tipos[i].jung, prob: p[i], puntaje: this.puntajes[i] })),
    };
  }
}
