// Motor adaptativo de hipótesis competitivas con falsación estructural. Sin DOM; determinista
// dadas la semilla y las respuestas (por eso «deshacer» y «reanudar» se hacen reproduciendo el historial).
//
// Fases: general → filtro → (Ruta A: falsacion | Ruta B: desempate [+ falsacion de relleno]) → subtipo.
import { IME, PARES_DIC, construirModelo } from './model.js';

export const FASES = ['general', 'filtro', 'falsacion', 'desempate', 'subtipo'];
const SOLO_OPCION = new Set(['filtro', 'desempate']);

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
    ime: {}, dicEf: [], rasgoEf: [], nivelEf: [], lean: 0, claves: [],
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
  r.lean = ef.subtipo?.lean ?? 0;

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
const nivelDe = (q) => efectosDe(q).flatMap((e) => e.nivelEf);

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
    this.puntajes = new Array(n).fill(0);               // log-odds por tipo
    this.contradicciones = new Array(n).fill(0);
    this.ime = Object.fromEntries(IME.map((f) => [f, 0]));
    this.evidenciaIme = 0;
    this.dicPuntaje = Object.fromEntries(PARES_DIC.map((p) => [p, 0])); // >0 → primer polo del par
    this.rasgoPuntaje = {};
    this.perfilNivel = {};                               // elemento → {suma, n}
    this.subtypeLean = 0;                                // >0 → Creativa, <0 → Base (sobre timFinal)
    this.historial = [];                                 // {id, valor, fase}
    this.cuenta = Object.fromEntries(FASES.map((f) => [f, 0]));
    this.fase = 'general';
    this.ruta = null;                                    // 'A' | 'B'
    this.limFals = null;                                 // {min, max} de la fase de falsación en curso
    this.timFinal = null;
    this.espejo = null;
    this.actual = null;
    this.finalizado = false;
    this.motivoFin = null;
  }

  // ---------- estado ----------
  get n() { return this.historial.length; }
  get etapa() { return this.fase; }
  ranking() {
    return this.puntajes.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1]);
  }
  probabilidades() { return softmax(this.puntajes, this.cfg.temperatura); }
  get limSubtipo() {
    const s = this.cfg.fases.subtipo;
    return { min: s.min, max: Math.max(0, Math.min(s.max, this.cfg.maximoTotal - this.n + this.cuenta.subtipo)) };
  }
  /** Estimación del total del test (se ajusta al enrutar); solo para la barra de progreso. */
  get totalEstimado() {
    const f = this.cfg.fases;
    const sub = Math.round((f.subtipo.min + f.subtipo.max) / 2);
    const midFals = Math.round((f.falsacion.min + f.falsacion.max) / 2);
    const c = this.cuenta;
    let resto;
    switch (this.fase) {
      case 'general': resto = f.general - c.general + f.filtro + midFals + sub; break;
      case 'filtro': resto = f.filtro - c.filtro + midFals + sub; break;
      case 'falsacion': resto = Math.max(this.limFals.min, Math.min(this.limFals.max, midFals)) - c.falsacion + sub; break;
      case 'desempate': resto = f.desempate - c.desempate + this._relleno() + sub; break;
      default: resto = Math.max(sub - c.subtipo, 1);
    }
    return Math.min(this.cfg.maximoTotal, Math.max(this.n + resto, this.n + 1));
  }
  /** Preguntas de falsación de relleno que exige `minimoTotal` tras la Ruta B. */
  _relleno() {
    const restoDes = this.cfg.fases.desempate - this.cuenta.desempate;
    return Math.max(0, this.cfg.minimoTotal - this.cfg.fases.subtipo.min - (this.n + restoDes));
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
  _valorClave(k) {
    return k.startsWith('rasgo:') ? this.rasgoPuntaje[k.slice(6)] ?? 0 : this.dicPuntaje[k] ?? 0;
  }
  /** Bonus de falsación: asimetrías de nivel, cruce Rol/Movilizadora y dicotomías que separan a a y b. */
  _bonusFals(q, a, b) {
    const ta = this.modelo.tipos[a];
    const tb = this.modelo.tipos[b];
    let asim = 0;
    for (const e of nivelDe(q)) {
      if (Math.abs(ta.nivelDeIme[e.elemento] - tb.nivelDeIme[e.elemento]) >= 2) asim++;
      const [pa, pb] = [ta.posDeIme[e.elemento], tb.posDeIme[e.elemento]];
      if ((pa === 3 && pb === 6) || (pa === 6 && pb === 3)) asim++;
    }
    let orto = 0;
    for (const k of q.claves) {
      if (k.startsWith('rasgo:')) {
        const [nombre] = k.slice(6).split(':');
        if (ta.rasgos[nombre] !== undefined && tb.rasgos[nombre] !== undefined && ta.rasgos[nombre] !== tb.rasgos[nombre]) orto++;
      } else if (ta.dic[PARES_DIC.indexOf(k)] !== tb.dic[PARES_DIC.indexOf(k)]) orto++;
    }
    return 0.5 * Math.min(asim, 2) + 0.25 * Math.min(orto, 2);
  }
  _puntuar(q, fase) {
    const rk = this.ranking();
    switch (fase) {
      case 'general': return this._info(q, this.probabilidades());
      case 'filtro': { // separar 3D+ de 1D y PoLR de Sugestiva: prioriza `nivel`
        const toca = nivelDe(q).filter((e) => [4, 5].includes(this.modelo.tipos[rk[0]].posDeIme[e.elemento])).length;
        return this._info(q, this.probabilidades()) + 0.3 * Math.min(nivelDe(q).length, 2) + 0.2 * Math.min(toca, 2);
      }
      case 'falsacion': {
        const [a, b, c] = rk;
        return this._spread(q, a, b) + 0.7 * this._spread(q, a, c) + 0.5 * this._spread(q, b, c)
          + this._bonusFals(q, a, b) + 0.5 * this._bonusFals(q, a, c);
      }
      case 'desempate': { // dicotomías aún cerca de 0
        const cerca = q.claves.reduce((s, k) => s + 1 / (1 + Math.abs(this._valorClave(k))), 0);
        return cerca + 0.5 * this._spread(q, rk[0], rk[1]);
      }
      default: { // subtipo: balance entre F1 y F2 del tipo fijado
        const [b, c] = [this.modelo.tipos[this.timFinal].posiciones[0], this.modelo.tipos[this.timFinal].posiciones[1]];
        const efecto = (e) => (e.ime[c] ?? 0) - (e.ime[b] ?? 0) + e.lean;
        return q.tipo === 'likert' ? 2 * Math.abs(efecto(q)) : rango(q.opc.map(efecto));
      }
    }
  }
  _pool(fase) {
    const usadas = new Set(this.historial.map((h) => h.id));
    let libres = this.banco.filter((q) => !usadas.has(q.id));
    if (SOLO_OPCION.has(fase)) libres = libres.filter((q) => q.tipo === 'choice');
    if (fase === 'subtipo') {
      const t = this.modelo.tipos[this.timFinal];
      const [b, c] = t.posiciones;
      return libres.filter((q) => (!q.paraTipos || q.paraTipos.includes(t.codigo))
        && (imeClaves(q).has(b) || imeClaves(q).has(c) || efectosDe(q).some((e) => e.lean)));
    }
    const propias = libres.filter((q) => q.etapas.includes(fase));
    return propias.length ? propias : libres; // el banco no cubre la fase: se usa cualquier reactivo libre
  }

  siguiente() {
    if (this.finalizado) return null;
    if (this.actual) return this.actual;
    const fase = this.fase;
    const pool = this._pool(fase);
    if (!pool.length) {
      if (fase === 'subtipo') this._cerrar('sin_preguntas_subtipo');
      else this._terminar('banco_agotado');
      return null;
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
      if (fase === 'subtipo' && q.etapas.includes('subtipo')) s += 0.3;
      s += 1e-6 * hash01(`${this.semilla}|${this.n}|${q.id}`);
      if (s > mejorS) { mejorS = s; mejor = q; }
    });
    this.actual = { ...mejor, fase, etapa: fase, numero: this.n + 1, total: this.totalEstimado };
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
    const activa = q.tipo === 'choice' || valor > 3; // la afirmación se «sostiene» (para contar contradicciones/nivel)

    if (fase !== 'subtipo') { // en la fase de subtipo el sociotipo ya está fijado
      const top3 = this.ranking().slice(0, 3);
      e.d.forEach((x, i) => {
        let delta = x * s;
        const otro = (x - e.dn[i]) * s; // parte no estructural
        // Falsación: lo que contradice a los candidatos líderes resta de forma significativa
        if (fase === 'falsacion' && otro < 0 && top3.includes(i)) delta += otro * (this.cfg.multiplicadores.contradiccion - 1);
        this.puntajes[i] += delta;
        if (activa) this.contradicciones[i] += e.sev[i];
      });
    }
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
    if (fase === 'subtipo') this.subtypeLean += e.lean * s;

    this.historial.push({ id: q.id, valor, fase });
    this.cuenta[fase]++;
    this.actual = null;
    this._transicion();
  }

  // ---------- máquina de estados ----------
  _liderClaro() {
    const p = this.probabilidades();
    const rk = this.ranking();
    return p[rk[0]] >= this.cfg.umbralConfianza && p[rk[0]] - p[rk[1]] >= this.cfg.margenMinimo
      && this.contradicciones[rk[0]] <= this.cfg.maxContradicciones;
  }
  _transicion() {
    const f = this.cfg.fases;
    const c = this.cuenta;
    if (this.n >= this.cfg.maximoTotal) return this._cerrar('maximo');
    switch (this.fase) {
      case 'general':
        if (c.general >= f.general) this.fase = 'filtro';
        break;
      case 'filtro':
        if (c.filtro >= f.filtro) this._enrutar();
        break;
      case 'falsacion': {
        const { min, max } = this.limFals;
        if (c.falsacion >= max || (c.falsacion >= min && this._liderClaro())) this._entrarSubtipo();
        break;
      }
      case 'desempate': {
        if (c.desempate < f.desempate) break;
        const relleno = this._relleno();
        if (relleno > 0) { // Ruta B quedaría por debajo de `minimoTotal`: se completa con falsación
          this.fase = 'falsacion';
          this.limFals = { min: relleno, max: relleno };
          this.cuenta.falsacion = 0;
        } else this._entrarSubtipo();
        break;
      }
      case 'subtipo': {
        const lim = this.limSubtipo;
        if (c.subtipo >= lim.max || (c.subtipo >= lim.min && Math.abs(this._sesgo(this.timFinal)) >= this.cfg.umbralSubtipoDecisivo)) {
          this._cerrar('completo');
        }
        break;
      }
      default:
    }
  }
  _enrutar() {
    const p = this.probabilidades();
    const rk = this.ranking();
    const f = this.cfg.fases;
    this.ruta = p[rk[0]] + p[rk[1]] >= this.cfg.masaMinTop2 ? 'A' : 'B';
    if (this.ruta === 'A') {
      const tope = this.cfg.maximoTotal - this.cfg.fases.subtipo.min - this.n;
      this.fase = 'falsacion';
      this.limFals = { min: Math.min(f.falsacion.min, tope), max: Math.min(f.falsacion.max, tope) };
    } else this.fase = 'desempate';
  }
  _entrarSubtipo() {
    this.timFinal = this.ranking()[0]; // el subtipo se resuelve DESPUÉS de fijar el tipo
    this.fase = 'subtipo';
    if (this.limSubtipo.max <= 0) this._cerrar('maximo');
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
  /** Sesgo hacia la función Creativa (>0) o Base (<0): IME[F2] − IME[F1] (+ lean si es el tipo fijado). */
  _sesgo(i) {
    const [b, c] = this.modelo.tipos[i].posiciones;
    return this.ime[c] - this.ime[b] + (i === this.timFinal ? this.subtypeLean : 0);
  }
  _subtipo(i) {
    const t = this.modelo.tipos[i];
    const [b, c] = [t.posiciones[0], t.posiciones[1]];
    const pBase = 1 - sigmoide(this._sesgo(i) / this.cfg.temperaturaSubtipo);
    return {
      funcionBase: b, funcionCreativa: c, pBase,
      sinDatos: this.evidenciaIme < this.cfg.evidenciaMinimaSubtipo && this.subtypeLean === 0,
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
        descripcion: o.rol === 'base' ? t.descripcionBase : t.descripcionCreativa,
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
    return {
      ganador: { ...g, codigoSubtipo: ganadora.codigo },
      descripcionSubtipo: ganadora.descripcion || '',
      subtipo: st, variantes, top, mejorVariante: variantes[0],
      otros: Math.max(0, 1 - top.reduce((s, x) => s + x.prob, 0)),
      confianza, preguntas: this.n, motivoFin: this.motivoFin, ruta: this.ruta,
      espejo: this.espejo, contradicciones: this.contradicciones[rk[0]],
      desglose: this._desglose(rk[0]),
      ime: { ...this.ime },
      todas: rk.map((i) => ({ codigo: this.modelo.tipos[i].codigo, jung: this.modelo.tipos[i].jung, prob: p[i], puntaje: this.puntajes[i] })),
    };
  }
}
