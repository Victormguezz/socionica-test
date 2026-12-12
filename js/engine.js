// Motor adaptativo del test en dos partes. Sin DOM; determinista dadas la semilla y las respuestas
// (por eso «deshacer» y «reanudar» se hacen reproduciendo el historial).
//
//   Parte 1 «general»   (25): orden fijo; deja probabilidades por sociotipo.
//   Parte 2 «especial»  (20): la división del sociotipo más probable (tesis y antítesis). Suma y resta a TODOS los tipos.
//                             Tras la 4.ª y la 8.ª pregunta del módulo (corteTemprano.ventanas) puede reubicarse hasta 2 veces.
//   Parte 3 «extra»     (20): solo si tras la Parte 2 el resultado cambió, hay duda o hubo corte temprano: otra división. Máximo 65.
//   «desempate»         (+1, hasta 2): pregunta global por cuarteto (E/I y N/S) que se lanza como máximo una vez por sesión cuando
//                             el cuarteto del líder queda empatado (fin de Parte 1, fin de Parte 2 o al redirigir por corte temprano). Tope total 67.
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
    this.candidato = null;                               // índice del tipo probado en la Parte 2
    this.extraTipo = null;                               // índice del tipo probado en la Parte 3
    this.limExtra = 0;
    this.reubicaciones = 0;
    this.vueltaAlOriginal = false;                       // la 2.ª reubicación devolvió a la persona a su primer módulo
    this.ruta = null;                                    // 'confirmado' | 'vuelta' | 'duda' | 'rol'
    this.origenRol = null;                               // tipo cuya P16 redirigió (ruta 'rol')
    this.parRol = null;                                  // par de Negocios al que se redirigió
    this.rebote = false;                                 // en la Parte 3 de una redirección se volvió a marcar «de vuelta al original»
    this.reboteInfo = null;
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
  /** Total que se anuncia: 45 en el recorrido normal (más los desempates), 65 si se activa la Parte 3. */
  get totalEstimado() {
    if (this.totalRuta !== null) return this.totalRuta;
    const p = this.cfg.partes;
    return p.general + p.especial + Object.keys(this.desempates).length + (this.pendiente ? 1 : 0);
  }
  /** Índice del tipo cuya división se está haciendo (Parte 2 o 3). */
  get tipoProbado() { return this.fase === 'especial' ? this.candidato : this.fase === 'extra' ? this.extraTipo : null; }
  ranking() {
    return this.puntajes.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1]);
  }
  probabilidades() { return softmax(this.puntajes, this.cfg.temperatura); }
  _limite(fase) {
    return fase === 'general' ? this.cfg.partes.general : fase === 'especial' ? this.cfg.partes.especial : this.limExtra;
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
    if (fase === 'especial' && e.redirige) { this._cerrarPorRol(e.redirige); return; } // candado P16 (módulos antiguos de 16)
    // Anti-bucle: en la Parte 3 de una redirección, volver a marcar «de regreso al original» no redirige (no hay Parte 4)
    if (fase === 'extra' && this.ruta === 'rol' && e.redirige === this.modelo.tipos[this.origenRol].codigo) this.rebote = true;
    if (this._corteTemprano(fase, q)) return; // módulos de 20: corte temprano hacia el par de Negocios
    this._transicion();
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
    else this._finRol();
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
    this.fase = 'especial';
  }
  /** Fin de la Parte 2: el algoritmo decide si se queda en 45, si el resultado da la vuelta o si hay duda. */
  _cerrarEspecial() {
    const q = this._desempateDe(this.ranking()[0]);
    if (q) { this.pendiente = { q, despues: 'especial' }; return undefined; }
    return this._finEspecial();
  }
  _finEspecial() {
    this.hitos.push({ parte: 2, n: this.n, top: this._top3(), probado: this.modelo.tipos[this.candidato].codigo });
    const rk = this.ranking();
    if (this._liderClaro(this.candidato)) { this.ruta = 'confirmado'; return this._cerrar('confirmado'); }
    this.ruta = rk[0] !== this.candidato ? 'vuelta' : 'duda';
    return this._abrirExtra(this.ruta === 'vuelta' ? rk[0] : rk[1]); // el nuevo líder, o el otro tipo más probable
  }
  /** Par de Negocios del tipo `i` en el Modelo A: misma Creativa y misma PoLR, con Base y Rol intercambiadas. */
  _parNegocios(i) {
    const t = this.modelo.tipos[i];
    return this.modelo.tipos.findIndex((u, k) => k !== i && u.creativa === t.creativa && u.posiciones[3] === t.posiciones[3]
      && u.base === t.posiciones[2] && u.posiciones[2] === t.base);
  }
  /**
   * Reubicación (módulos de 22): al terminar la ventana (`corteTemprano.ventana`, las 8 primeras preguntas del módulo) se decide si
   * la persona se parece más a otro sociotipo. Se pasa al módulo del mejor candidato (aún no visitado) si supera al tipo probado por
   * `margen[0]` (primera reubicación) o `margen[1]` (segunda) y además saca `consistencia` puntos al segundo mejor: si dos rivales
   * empatan, no hay reubicación. Máximo 2 reubicaciones (3 módulos); el tercero se completa sin más cortes.
   * En el segundo módulo el tipo original también puede ser destino (margen[0]): vuelve con sus preguntas sin hacer, sin repetir ninguna.
   * Devuelve true si cambió de módulo (el cierre ya está resuelto).
   */
  _corteTemprano(fase, q) {
    const ct = this.cfg.corteTemprano;
    const ventanas = ct ? [].concat(ct.ventanas ?? ct.ventana) : [];
    if (!ct || !ventanas.includes(q.orden)) return false;
    const margenes = [].concat(ct.margen);
    const n = this.reubicaciones ?? 0;
    const redirigido = fase === 'extra' && this.ruta === 'rol';
    if (fase !== 'especial' && !(redirigido && n === 1)) return false;
    const ref = fase === 'especial' ? this.candidato : this.extraTipo;
    const visitados = new Set([ref]); // en el segundo módulo el original SÍ puede ser destino: se le devuelven sus preguntas sin hacer
    const otros = this.modelo.tipos.map((_, k) => k).filter((k) => !visitados.has(k)).sort((x, y) => this.puntajes[y] - this.puntajes[x]);
    const [mejor, segundo] = otros;
    const vuelta = fase === 'extra' && mejor === this.candidato;
    const temprana = q.orden < Math.max(...ventanas); // revisiones anteriores a la última ventana: exigen un poco más de ventaja
    const margen = (vuelta ? margenes[0] : (margenes[n] ?? margenes.at(-1))) + (temprana ? (ct.extraTemprana ?? 0) : 0);
    if (mejor === undefined || this.puntajes[mejor] - this.puntajes[ref] < margen) return false;
    if (segundo !== undefined && this.puntajes[mejor] - this.puntajes[segundo] < (ct.consistencia ?? 0)) return false;
    this.reubicaciones = n + 1;
    if (fase === 'especial') { this._cerrarPorRol(this.modelo.tipos[mejor].codigo); return true; }
    this.hitos.push({ parte: 2, n: this.n, top: this._top3(), probado: this.modelo.tipos[this.extraTipo].codigo, rol: true });
    this.extraTipo = mejor; // tercer módulo (o vuelta al original): se completa sin más cortes
    this.vueltaAlOriginal = vuelta;
    const hechas = new Set(this.historial.map((h) => h.id));
    const pendientes = vuelta ? this.banco.filter((x) => x.parte === 'especial' && x.paraTipo === this.modelo.tipos[mejor].codigo && !hechas.has(x.id)).length : this.cfg.partes.extra;
    this.limExtra = this.cuenta.extra + Math.max(0, Math.min(pendientes, this.maximo - this.n));
    this.totalRuta = this.n + (this.limExtra - this.cuenta.extra);
    if (this.limExtra <= this.cuenta.extra) this._cerrar('maximo');
    return true;
  }
  /** P16, opción B: se corta la división y se pasa a la Parte 3 del par de Negocios con todos los puntos acumulados. */
  _cerrarPorRol(codigoPar) {
    this.ruta = 'rol';
    this.reubicaciones = this.reubicaciones || 1;
    this.origenRol = this.candidato;
    this.parRol = this.modelo.indice[codigoPar];
    const q = this._desempateDe(this.candidato); // empate Negocios ↔ cuasi-idéntico del módulo que se abandona
    if (q) { this.pendiente = { q, despues: 'rol' }; return; }
    this._finRol();
  }
  _finRol() {
    this.hitos.push({ parte: 2, n: this.n, top: this._top3(), probado: this.modelo.tipos[this.origenRol].codigo, rol: true });
    this._abrirExtra(this.parRol);
  }
  _abrirExtra(tipo) {
    this.extraTipo = tipo;
    this.limExtra = Math.max(0, Math.min(this.cfg.partes.extra, this.maximo - this.n));
    if (!this.limExtra) return this._cerrar('maximo');
    this.totalRuta = this.n + this.limExtra;
    this.fase = 'extra';
    return undefined;
  }
  /** Rebote de la P16: se desempata el par por las dicotomías no compartidas con la evidencia ya acumulada (Parte 1). */
  _desempateRebote() {
    const cfg = this.cfg.rebote ?? { umbral: 1, bono: 3 };
    const a = this.modelo.tipos[this.origenRol];
    const b = this.modelo.tipos[this.parRol];
    let ev = 0; // >0 favorece al tipo original
    for (const r of Object.keys(a.rasgos)) {
      if (a.rasgos[r] !== b.rasgos[r]) ev += (this.rasgoPuntaje[`${r}:${a.rasgos[r]}`] ?? 0) - (this.rasgoPuntaje[`${r}:${b.rasgos[r]}`] ?? 0);
    }
    PARES_DIC.forEach((par, k) => { if (a.dic[k] !== b.dic[k]) ev += (a.dic[k] === par[0] ? 1 : -1) * this.dicPuntaje[par]; });
    this.reboteInfo = { evidencia: ev, favorece: null, aplicado: false };
    if (Math.abs(ev) < cfg.umbral) return;
    const ganador = ev > 0 ? this.origenRol : this.parRol;
    this.puntajes[ganador] += cfg.bono;
    this.reboteInfo = { evidencia: ev, favorece: this.modelo.tipos[ganador].codigo, aplicado: true };
  }
  _cerrar(motivo) {
    if (!this.finalizado) { if (this.rebote) this._desempateRebote(); this._resolverEspejo(); this._terminar(motivo); }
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
    const margen = p[rk[0]] - p[rk[1]];
    let confianza = p[rk[0]] >= 0.65 && margen >= 0.3 ? 'alta' : p[rk[0]] >= 0.45 && margen >= 0.15 ? 'media' : 'baja';
    if (this.contradicciones[rk[0]] > this.cfg.maxContradicciones) confianza = 'baja';
    const probados = [...new Set([this.candidato, this.parRol, this.extraTipo].filter((x) => x !== null && x !== undefined))].map((x) => this.modelo.tipos[x].codigo);
    const hitos = [...this.hitos, { parte: 'final', n: this.n, top: this._top3() }];
    return {
      ganador: { ...g, codigoSubtipo: ganadora.codigo, rol: ganadora.rol, funcion: ganadora.funcion, protagonista: this.modelo.tipos[this.modelo.indice[g.codigo]].protagonista ?? null },
      descripcion: ganadora.descripcion || null,
      subtipo: st, variantes, top, mejorVariante: variantes[0],
      otros: Math.max(0, 1 - top.reduce((s, x) => s + x.prob, 0)),
      confianza, preguntas: this.n, motivoFin: this.motivoFin, ruta: this.ruta,
      // Recorrido de las dos partes: qué marcaba la Parte 1, qué probó la Parte 2 y si el resultado se mantuvo o cambió.
      trayectoria: {
        hitos, probados,
        primero: this.hitos[0]?.top[0]?.codigo ?? null,
        seMantuvo: this.candidato !== null ? g.codigo === this.modelo.tipos[this.candidato].codigo : null,
        extra: this.extraTipo !== null,
        rol: this.ruta === 'rol' ? { de: this.modelo.tipos[this.origenRol].codigo, a: this.modelo.tipos[this.parRol].codigo } : null,
        rebote: this.reboteInfo,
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
