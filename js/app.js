import { Motor } from './engine.js';
import { validarBanco } from './schema.js';
import { busto, cargarBustos, urlPersonaje, elenco } from './avatars.js';
import { textoCompartir, dibujarTarjeta, canvasABlob, pct } from './share.js';

const GUARDADO = 'socio-progreso-v2';
const $app = document.getElementById('app');
const $debug = document.getElementById('debug');
let DEBUG = new URLSearchParams(location.search).has('debug');
const LIKERT = ['Totalmente en desacuerdo', 'En desacuerdo', 'Neutral', 'De acuerdo', 'Totalmente de acuerdo'];
const LETRAS = 'ABCD';
const PARTES = { 1: 'Parte 1', 2: 'Parte 2', 3: 'Parte 3' };
const CREDITOS = 'Ilustraciones de personajes por <a href="https://www.instagram.com/binkybee_art/" target="_blank" rel="noopener noreferrer">@binkybee_art</a>. Proyecto comunitario sin fines de lucro.';
const QUADRAS = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const CONFIANZA = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja: tu perfil está repartido' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hash01 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const leerJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };
const clase = (q) => `q-${q.toLowerCase()}`;

let motor; let datos; let bloqueado = false; let parteVista = 0;
const aviso = () => (datos.placeholder ? '<p class="aviso-prueba" role="note">Versión de prueba: parte de las preguntas son de relleno; el resultado no significa nada.</p>' : '');

// ---------- tema ----------
const $tema = document.getElementById('tema');
const temaActual = () => document.documentElement.dataset.tema || (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro');
const pintarTema = () => { $tema.textContent = temaActual() === 'oscuro' ? '☀' : '☾'; };
$tema.addEventListener('click', () => {
  const nuevo = temaActual() === 'oscuro' ? 'claro' : 'oscuro';
  document.documentElement.dataset.tema = nuevo;
  try { localStorage.setItem('socio-tema', nuevo); } catch { /* sin almacenamiento */ }
  pintarTema();
});
pintarTema();

// ---------- utilidades ----------
function montar(html, cls) {
  $app.innerHTML = `<section class="pantalla ${cls}">${html}</section>`;
  window.scrollTo({ top: 0 });
  $app.focus({ preventScroll: true });
}
const nuevoMotor = (semilla) => { motor = new Motor({ tipos: datos.tipos, preguntas: datos.preguntas, config: datos.config, semilla }); return motor; };
const guardar = () => { try { localStorage.setItem(GUARDADO, JSON.stringify(motor.guardar())); } catch { /* ignorar */ } };
const borrarGuardado = () => { try { localStorage.removeItem(GUARDADO); } catch { /* ignorar */ } };
const leerGuardado = () => { try { return JSON.parse(localStorage.getItem(GUARDADO)); } catch { return null; } };

// ---------- portada ----------
function portada() {
  let previo = leerGuardado();
  let continuar = false;
  if (previo?.respuestas?.length) { // solo si es reproducible con el banco actual y no ha terminado
    const m = nuevoMotor(previo.semilla);
    continuar = m.cargar(previo) && !m.finalizado;
    if (!continuar) { borrarGuardado(); previo = null; }
  }
  montar(`
    ${aviso()}
    <h1>¿Cuál de los 16 eres?</h1>
    <p class="lead">Descubre tu sociotipo y tu subtipo.</p>
    <div class="elenco" aria-label="Los 16 sociotipos, por quadra">${QUADRAS.map((q) => `<section class="grupo ${clase(q)}" data-q="${q}"><h2>${q}</h2></section>`).join('')}</div>
    <div class="acciones">
      <button class="btn grande" id="empezar" type="button">Empezar el test</button>
      ${continuar ? `<button class="btn sec" id="continuar" type="button">Continuar donde lo dejé (${previo.respuestas.length} respondidas)</button>` : ''}
    </div>
    <ul class="datos"><li>Test adaptativo: entre ${datos.config.partes.general + datos.config.partes.especial} y ${datos.config.maximoTotal + (datos.config.desempate?.maximo ?? 0)} preguntas, según tus respuestas</li><li>Gratis y sin registro</li><li>Tu progreso se guarda</li><li>Tus respuestas no salen de tu dispositivo</li></ul>
    <footer class="credito">${CREDITOS}</footer>`, 'portada');
  datos.tipos.tipos.forEach((t) => $app.querySelector(`.grupo[data-q="${t.quadra}"]`)?.appendChild(busto(t.codigo)));
  document.getElementById('empezar').onclick = () => { borrarGuardado(); nuevoMotor(Math.floor(Math.random() * 2 ** 31)); parteVista = 0; pregunta(); };
  const c = document.getElementById('continuar');
  if (c) c.onclick = () => { nuevoMotor(previo.semilla); motor.cargar(previo); parteVista = 0; pregunta(); };
}

// ---------- entre partes ----------
/** Color de fondo de la pausa: una quadra que no sea la del tipo probado (ni la de su par/rival), para no insinuarlo. Sorteo determinista. */
function fondoPausa(parte) {
  const tipos = datos.tipos.tipos;
  const idx = motor.visitados;
  const fuera = new Set(idx.map((i) => tipos.find((t) => t.codigo === motor.modelo.tipos[i].codigo).quadra));
  const libres = QUADRAS.filter((q) => !fuera.has(q));
  return (libres.length ? libres : QUADRAS).slice().sort((a, b) => hash01(`${motor.semilla}|pausa${parte}|${a}`) - hash01(`${motor.semilla}|pausa${parte}|${b}`))[0];
}
function intersticio(parte) {
  const textos = parte === 2
    ? { t: 'Parte 1 completada', p: `Sigue la Parte 2: ${datos.config.partes.especial} preguntas más concretas. No hay respuestas buenas ni malas; elige la que más se parezca a ti.`, b: 'Empezar la Parte 2' }
    : motor.ruta === 'duda'
      ? { t: 'Una parte más', p: `Para afinar el resultado, ${motor.limExtra} preguntas más. Es la última parte.`, b: 'Empezar la Parte 3' }
      : { t: 'Sigue otra serie de preguntas', p: `Son ${motor.limExtra} preguntas más, con otro enfoque, para afinar el resultado. Es la última parte.`, b: 'Empezar la Parte 3' };
  const fondo = fondoPausa(parte);
  montar(`
    ${aviso()}
    <div class="pausa-fondo ${clase(fondo)}" aria-hidden="true"></div>
    <ol class="ruta-test" aria-label="Avance del test">${[1, 2, 3].map((n) => `<li class="${n < parte ? 'hecho' : n === parte ? 'actual' : ''}"${n === parte ? ' aria-current="step"' : ''}><span class="punto"></span><span class="nom">${PARTES[n]}</span></li>`).join('')}</ol>
    <div class="tarjeta"><p class="marca">${PARTES[parte]}</p><h2>${textos.t}</h2><p>${textos.p}</p>
      <button class="btn grande" id="seguir" type="button">${textos.b}</button></div>
    <p class="ayuda">${motor.n} respondidas</p>`, 'intersticio');
  const b = document.getElementById('seguir');
  b.onclick = () => pregunta();
  b.focus();
  pintarDebug();
}

// ---------- pregunta ----------
function pregunta() {
  const q = motor.siguiente();
  if (!q) return resultado();
  bloqueado = false;
  if (parteVista && q.parteNumero > parteVista) { parteVista = q.parteNumero; return intersticio(q.parteNumero); }
  parteVista = q.parteNumero;

  const total = q.total;
  // El total solo se anuncia mientras el recorrido es el previsto: si hay Parte 3 o un desempate cambia, se muestra solo el número.
  const totalFijo = motor.totalRuta === null && !Object.keys(motor.desempates).length && !motor.pendiente;
  const p = datos.config.partes;
  const segs = [{ n: p.general, h: motor.cuenta.general }, { n: p.especial, h: motor.cuenta.especial }];
  if (motor.limExtra > 0) segs.push({ n: motor.limExtra, h: motor.cuenta.extra });
  const texto = q.relleno ? `Pregunta ${q.numero}` : q.texto;
  // Panel de escritorio: una fila por parte, con su avance (solo se ve en pantallas anchas)
  const pasos = segs.map((sg, i) => `<li class="${i + 1 < q.parteNumero ? 'hecha' : i + 1 === q.parteNumero ? 'actual' : ''}"><span class="num">${i + 1}</span><span class="nom">${PARTES[i + 1].replace(/^Parte \d: /, '')}</span><span class="cuenta">${sg.h} / ${sg.n}</span></li>`).join('');
  let cuerpo;
  if (q.tipo === 'likert') {
    cuerpo = `<div class="likert" role="radiogroup" aria-label="Grado de acuerdo">${LIKERT.map((t, i) => `
      <label title="${t}"><input type="radio" name="r" value="${i + 1}" aria-label="${t}"><span class="pto"></span></label>`).join('')}</div>
      <div class="extremos"><span>En desacuerdo</span><span>De acuerdo</span></div>`;
  } else if (q.tema === 'mbti') {
    // Pista MBTI: 16 casillas en cuadrícula 4×4, una fila por color (orden fijo, sin barajar) y el escape a ancho completo debajo.
    const escape = q.opc.findIndex((o) => o.neutra === true);
    // Color por grupo (letras centrales): NT morado, NF verde, SJ turquesa, SP amarillo.
    const FILAS = 'INTJ INTP ENTJ ENTP INFJ INFP ENFJ ENFP ISTJ ISFJ ESTJ ESFJ ISTP ISFP ESTP ESFP'.split(' '); // una fila por color
    const grupo = (t) => (t[1] === 'N' ? (t[2] === 'T' ? 'nt' : 'nf') : (t[3] === 'J' ? 'sj' : 'sp'));
    cuerpo = `<div class="opciones mbti" role="group" aria-label="Tipos MBTI">${q.opc.map((o, i) => [o, i]).filter(([, i]) => i !== escape).sort((x, y) => FILAS.indexOf(x[0].texto) - FILAS.indexOf(y[0].texto)).map(([o, i]) => `
      <button type="button" class="opcion g-${grupo(o.texto)}" data-i="${i}"><span>${esc(o.texto)}</span></button>`).join('')}
      <button type="button" class="opcion escape" data-i="${escape}"><span>${esc(q.opc[escape].texto)}</span></button></div>`;
  } else {
    // Las opciones se barajan por pregunta (sin sesgo de posición), salvo la «ninguna de las anteriores» (`neutra`), que va siempre al final.
    const orden = q.opc.map((_, i) => i).sort((a, b) => (q.opc[a].neutra === true) - (q.opc[b].neutra === true) || hash01(`${motor.semilla}${q.id}${a}`) - hash01(`${motor.semilla}${q.id}${b}`));
    cuerpo = `<div class="opciones n${q.opc.length}" role="group" aria-label="Opciones">${orden.map((i, k) => `
      <button type="button" class="opcion" data-i="${i}"><b>${k + 1}</b><span>${esc(q.relleno ? `Opción ${LETRAS[k]}` : q.opc[i].texto)}</span></button>`).join('')}</div>`;
  }
  montar(`
    ${aviso()}
    <div class="cab">
      <button class="volver" id="volver" type="button" ${motor.n === 0 ? 'disabled' : ''} aria-label="Pregunta anterior">← Anterior</button>
      <div class="progreso">
        <div class="tramos" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${motor.n}" aria-label="Progreso del test">
          ${segs.map((s) => `<div class="tramo" style="flex:${s.n}"><i style="width:${(s.h / s.n) * 100}%"></i></div>`).join('')}</div>
        <div class="meta"><span>${PARTES[q.parteNumero]}</span><span>${totalFijo ? `Pregunta ${q.numero} de ${total} o más` : `Pregunta ${q.numero}`}</span></div>
      </div>
      <ol class="pasos" aria-label="Partes del test">${pasos}</ol>
    </div>
    <article class="tarjeta pregunta" aria-live="polite">
      ${q.tema === 'mbti' ? '' : `<p class="atajo atajo-sup">Atajo: teclas 1 a ${q.tipo === 'likert' ? 5 : q.opc.length}</p>`}
      <h2 class="${texto.length > 110 ? 'largo' : ''}">${esc(texto)}</h2>
      ${cuerpo}
    </article>
    <p class="ayuda">${q.tipo === 'likert' ? 'Responde con rapidez, según lo que sientas más cierto.' : q.tema === 'mbti' ? 'Es una pista opcional: si no conoces tu MBTI, elige la última opción.' : 'Elige la opción con la que más te identificas.'}</p>`, 'pregunta-pant');

  const elegir = (valor, el) => {
    if (bloqueado) return;
    bloqueado = true;
    if (el) el.classList.add('elegida');
    setTimeout(() => { motor.responder(valor); guardar(); pregunta(); }, 220);
  };
  if (q.tipo === 'likert') $app.querySelectorAll('.likert input').forEach((inp) => inp.addEventListener('change', () => elegir(+inp.value)));
  else $app.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => elegir(+b.dataset.i, b)));
  document.getElementById('volver').onclick = () => { if (!bloqueado && motor.deshacer()) { guardar(); pregunta(); } };
  pintarDebug();
}

document.addEventListener('keydown', (e) => {
  if (!$app.querySelector('.pregunta') || bloqueado || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = parseInt(e.key, 10);
  if (!(n >= 1 && n <= 5) || $app.querySelector('.opciones.mbti')) return;
  const likert = $app.querySelectorAll('.likert input');
  if (likert.length) likert[n - 1]?.click();
  else $app.querySelectorAll('.opcion')[n - 1]?.click();
});

// ---------- resultado ----------
/** Tarjeta con la descripción de la variante ganadora (nombre del subtipo + tres párrafos). Vacía si el banco no la trae. */
function descripcion(d) {
  if (!d || !d.esencia) return '';
  const p = (t, x) => (x ? `<h3>${t}</h3><p>${esc(x)}</p>` : '');
  return `<section class="tarjeta bloque desc"><h2>${esc(d.nombre)}</h2>${p('Tu esencia', d.esencia)}${p('Tu sello', d.sello)}${p('Fortalezas y punto ciego', d.fortalezas)}</section>`;
}

function camino(r) {
  const t = r.trayectoria;
  const nom = (x) => `${x.codigoSubtipo} (${x.jung})`;
  const h1 = t.hitos[0];
  const pasos = [`Parte 1: tu perfil general apuntaba a ${nom(h1.top[0])}, con un ${pct(h1.top[0].prob)}.`];
  t.trayecto.forEach((c) => {
    const dest = c.top[0];
    pasos.push(c.vuelta
      ? `Parte ${c.parte}: tras ${c.k} preguntas tus respuestas volvieron a parecerse más a un tipo que ya habíamos probado (${nom(dest)}, ${pct(dest.prob)}); retomamos su prueba sin repetir preguntas.`
      : `Parte ${c.parte}: tras ${c.k} preguntas tus respuestas se parecían más a otro tipo (${nom(dest)}, ${pct(dest.prob)}) y lo comprobamos con su prueba.`);
  });
  const h2 = t.hitos.find((h) => h.parte === 2 && !h.rol);
  if (h2) {
    if (r.ruta === 'confirmado') pasos.push(`Parte 2: la prueba de contraste lo confirmó, con un ${pct(h2.top[0].prob)}.`);
    else if (r.ruta === 'vuelta') pasos.push(`Parte 2: la prueba de contraste apuntó a ${nom(h2.top[0])}, con un ${pct(h2.top[0].prob)}, y no al que probamos.`);
    else pasos.push(`Parte 2: la prueba de contraste no lo aclaró: ${nom(h2.top[0])} ${pct(h2.top[0].prob)} frente a ${nom(h2.top[1])} ${pct(h2.top[1].prob)}.`);
    const fin = t.hitos[t.hitos.length - 1].top[0];
    if (t.extra) pasos.push(`Parte 3: la segunda comprobación ${fin.codigo === h2.top[0].codigo ? 'confirmó' : 'cambió'} el resultado.`);
  }
  return pasos;
}

function resultado() {
  const r = motor.resultado();
  const g = r.ganador;
  const sub = r.subtipo;
  const [s1, s2] = sub.opciones;
  const emp = g.empate; // subtipo sin definir: la carta y los textos muestran el tipo, no un subtipo
  const etiqueta = emp ? g.codigo : g.codigoSubtipo;
  const filas = r.tipos.map((t) => `
    <div class="fila" style="--c:var(--${t.quadra.toLowerCase()})">
      <div>${t.codigo}<small>${esc(t.jung)}, ${esc(t.apodo)}</small><small>${t.subtipos.map((x) => `${x.funcion} ${pct(t.prob * x.prob)}`).join(' · ')}</small></div>
      <div class="barrita"><i data-w="${t.prob * 100}"></i></div><b>${pct(t.prob)}</b></div>`).join('')
    + (r.otrosTipos >= 0.005 ? `<div class="fila" style="--c:var(--suave)"><div>Otros tipos</div><div class="barrita"><i data-w="${r.otrosTipos * 100}"></i></div><b>${pct(r.otrosTipos)}</b></div>` : '');
  const imeMax = Math.max(1e-9, ...Object.values(r.ime).map(Math.abs));
  const ime = Object.entries(r.ime).map(([f, v]) => `
    <div class="fila"><div>${f}<small>${f === sub.funcionBase ? 'Base' : f === sub.funcionCreativa ? 'Creativa' : ''}</small></div>
      <div class="barrita"><i data-w="${Math.max(0, v) / imeMax * 100}"></i></div><b>${v.toFixed(1)}</b></div>`).join('');
  const funciones = r.desglose.posiciones.map((x) => `
    <div class="funcion ${[1, 2, 4, 8].includes(x.posicion) ? 'clave' : ''}"><b>${x.elemento}</b>${x.posicion}. ${esc(x.nombre)}<br>${x.dim}D, ${x.anillo === 'mental' ? 'mental' : 'vital'}${x.valorada ? ', valorada' : ''}
      ${x.nivelObservado == null ? '' : `<div class="ob">Nivel observado: ${x.nivelObservado.toFixed(1)}</div>`}</div>`).join('');
  const dics = r.desglose.dicotomias.map((d) => `
    <div class="fila" style="--c:${d.apoya ? 'var(--gamma)' : 'var(--beta)'}"><div>${d.polo}<small>${d.apoya ? 'respalda a este tipo' : 'va en contra'}</small></div>
      <div class="barrita"><i data-w="${Math.min(100, Math.abs(d.valor) * 20)}"></i></div><b>${d.valor.toFixed(1)}</b></div>`).join('');

  const ele = elenco(g.codigo, g.rol, g.protagonista);
  const acomps = (clase) => `<div class="acomps ${clase}" aria-hidden="true">${ele.acompanantes.map((v) => `<img src="${urlPersonaje(g.codigo, v)}" alt="" width="600" loading="lazy">`).join('')}</div>`;
  montar(`
    ${aviso()}
    <div class="res-izq">
    <section class="escena" id="escena" aria-label="Revelado de tu resultado">
      <div class="foco"></div>
      <div class="carta" id="carta">
        <div class="marco"></div><div class="tira"></div>
        <img class="prota" src="${urlPersonaje(g.codigo, ele.protagonista)}" alt="Personaje de ${esc(etiqueta)}" width="600">
        <div class="pie"><div class="cod">${etiqueta}<small>${esc(g.jung)}</small></div><div class="sub">${esc(g.apodo)}${emp ? ` · ${s1.funcion} o ${s2.funcion}` : r.descripcion ? ` · ${esc(r.descripcion.nombre)}` : ''}</div></div>
      </div>
      ${acomps('en-escena')}
      <div class="cortina i"></div><div class="cortina d"></div>
    </section>
    <header class="titular">
      <h1>${etiqueta} <span class="jung">${esc(g.jung)}</span></h1>
      <p class="apodo">${esc(g.apodo)}</p>
      <div class="etiquetas"><span class="chip">Quadra ${g.quadra}</span><span class="chip neutro">${CONFIANZA[r.confianza]}</span><span class="chip neutro">${r.preguntas} preguntas</span></div>
    </header>
    ${acomps('en-columna')}
    </div>
    <div class="res-der">
    ${emp ? r.variantes.filter((v) => v.tipo === g.codigo).map((v) => descripcion(v.descripcion)).join('') : descripcion(r.descripcion)}
    ${r.espejo?.aviso ? `<p class="aviso">${esc(r.espejo.aviso)}</p>` : ''}
    ${r.incoherente ? '<p class="aviso">Tus respuestas fueron poco consistentes entre sí, así que este resultado es solo una orientación. Si quieres uno más fiable, repite el test con calma.</p>' : ''}
    <details class="bloque"><summary>Cómo llegamos aquí</summary><ol class="camino" style="margin-top:14px">${camino(r).map((t) => `<li>${esc(t)}</li>`).join('')}</ol></details>
    <section class="tarjeta bloque"><h2>Tus tipos más probables</h2>
      <p class="nota">Ranking entre los 16 sociotipos; debajo de cada uno, cómo se reparte entre sus dos subtipos. Son estimaciones, no certezas.</p>${filas}</section>
    <section class="tarjeta bloque"><h2>Tu subtipo</h2>
      ${emp ? `<p class="nota">Tus respuestas no bastaron para decidir entre ${s1.codigo} y ${s2.codigo}: son casi igual de probables. Lee las dos descripciones y quédate con la que más se parezca a ti.</p>` : ''}
      ${sub.sinDatos ? '<p class="nota">Hubo pocas preguntas sobre el matiz de subtipo: tómalo como una pista débil.</p>' : ''}
      <div class="sub" role="img" aria-label="${s1.codigo} ${pct(s1.prob)}, ${s2.codigo} ${pct(s2.prob)}"><div style="flex:${s1.prob}"></div><div style="flex:${s2.prob}"></div></div>
      <div class="leyenda"><span><i></i>${s1.codigo} ${pct(s1.prob)}</span><span><i></i>${s2.codigo} ${pct(s2.prob)}</span></div></section>
    <section class="compartir" aria-label="Compartir">
      <button class="btn" id="descargar" type="button">Descargar mi carta</button>
      <button class="btn sec" id="compartir" type="button">Compartir</button>
      <button class="btn sec" id="copiar" type="button">Copiar mi resultado</button>
    </section>
    <details class="bloque"><summary>Modelo A y dimensionalidad</summary>
      <p class="nota" style="margin-top:12px">Cómo se organizan las 8 funciones. El nivel observado resume cómo describiste tu manejo de cada elemento (1 experiencia, 2 normas, 3 adaptación a la situación); aparece solo si hubo preguntas sobre él.</p>
      <div class="funciones">${funciones}</div>
      ${dics ? `<h3 style="margin:18px 0 6px">Dicotomías que sostuvieron el resultado</h3>${dics}` : ''}
      <h3 style="margin:18px 0 6px">Elementos de información</h3>${ime}</details>
    <p class="aviso">Este test es orientativo y no sustituye un análisis personal. Si dudas entre varios resultados, compara las descripciones de los tipos más probables.</p>
    <div class="compartir"><button class="btn sec" id="otra" type="button">Repetir el test</button></div>
    <footer class="credito">${CREDITOS}</footer>
    </div>`, `resultado ${clase(g.quadra)}`);

  requestAnimationFrame(() => requestAnimationFrame(() => $app.querySelectorAll('[data-w]').forEach((el) => { el.style.width = `${el.dataset.w}%`; })));
  const escena = document.getElementById('escena');
  escena.addEventListener('click', () => escena.classList.add('sin-anim')); // un toque salta el revelado
  const carta = document.getElementById('carta');
  const mover = (e) => { const b = carta.getBoundingClientRect(); carta.style.setProperty('--mx', `${((e.clientX - b.left) / b.width) * 100}%`); carta.style.setProperty('--my', `${((e.clientY - b.top) / b.height) * 100}%`); };
  carta.addEventListener('pointermove', mover); carta.addEventListener('pointerdown', mover);

  const colores = () => { const cs = getComputedStyle($app.firstElementChild); return { q: cs.getPropertyValue('--q').trim(), qd: cs.getPropertyValue('--qd').trim(), qt: cs.getPropertyValue('--qt').trim() }; };
  const imagen = async () => canvasABlob(await dibujarTarjeta(r, colores()));
  const nombreArchivo = `socionica-${etiqueta}.png`;
  const texto = textoCompartir(r);
  document.getElementById('descargar').onclick = async (e) => {
    e.target.disabled = true;
    try { const b = await imagen(); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: nombreArchivo }); a.click(); URL.revokeObjectURL(a.href); }
    finally { e.target.disabled = false; }
  };
  document.getElementById('compartir').onclick = async () => {
    try {
      const file = new File([await imagen()], nombreArchivo, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: texto });
      else if (navigator.share) await navigator.share({ text: texto });
      else await navigator.clipboard.writeText(texto);
    } catch { /* cancelado por la persona */ }
  };
  document.getElementById('copiar').onclick = async (e) => {
    try { await navigator.clipboard.writeText(texto); e.target.textContent = '¡Copiado!'; } catch { prompt('Copia tu resultado:', texto); }
  };
  document.getElementById('otra').onclick = () => { borrarGuardado(); portada(); };
  pintarDebug();
}

// ---------- depuración (?debug) ----------
function pintarDebug() {
  if (!DEBUG || !motor) return;
  $debug.hidden = false;
  if (!$debug.querySelector('pre')) {
    $debug.innerHTML = '<button type="button" class="cerrar-debug" aria-label="Cerrar el panel de depuración">Cerrar ✕</button><pre></pre>';
    $debug.querySelector('button').onclick = () => { // se quita ?debug de la dirección y el panel desaparece
      DEBUG = false; $debug.hidden = true;
      const u = new URL(location.href); u.searchParams.delete('debug'); history.replaceState(null, '', u);
    };
  }
  const p = motor.probabilidades();
  const top = motor.ranking().slice(0, 6).map((i) => `${motor.modelo.codigos[i].padEnd(4)} ${motor.puntajes[i].toFixed(2).padStart(7)} ${pct(p[i]).padStart(4)}`).join('\n');
  const nom = (i) => (i == null ? '-' : motor.modelo.codigos[i]);
  const q = motor.actual;
  $debug.querySelector('pre').textContent = `n=${motor.n} fase=${motor.fase} ruta=${motor.ruta ?? '-'} total=${motor.totalEstimado}\nprobado: parte2=${nom(motor.candidato)} actual=${nom(motor.moduloActual)} parte3=${nom(motor.extraTipo)} sondeo=${motor.sondeoGastado} fin=${motor.motivoFin ?? '-'}\npregunta=${q ? q.id : '-'}\n${top}\nJP=${motor.dicPuntaje.JP.toFixed(1)} contrad=${motor.modelo.codigos.map((c, i) => (motor.contradicciones[i] ? `${c}:${motor.contradicciones[i]}` : '')).filter(Boolean).join(',') || '-'}\nIME ${Object.entries(motor.ime).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' ')}`;
}

// ---------- arranque ----------
(async () => {
  try {
    const [tipos, cfg, banco] = await Promise.all([leerJSON('data/tipos.json'), leerJSON('data/config.json'), leerJSON('data/preguntas.json'), cargarBustos()]);
    datos = { tipos, config: cfg, preguntas: banco.preguntas, placeholder: banco.preguntas.some((q) => q.relleno) };
    if (!datos.preguntas.length) {
      $app.innerHTML = '<div class="tarjeta"><h2>Banco de preguntas pendiente</h2><p style="margin-top:12px">El motor y la interfaz están listos, pero <code>data/preguntas.json</code> aún no tiene preguntas. Añádelas con el formato del <code>README.md</code> y valida con <code>npm run validar</code>.</p></div>';
      return;
    }
    const { errores } = validarBanco(datos.preguntas, tipos, cfg);
    if (errores.length) {
      console.error(`Banco de preguntas inválido:\n${errores.join('\n')}`);
      $app.innerHTML = `<div class="tarjeta"><h2>El banco de preguntas tiene errores</h2><p style="margin:12px 0">Ejecuta <code>npm run validar</code> para ver el detalle.</p><pre style="white-space:pre-wrap;font-size:.8rem">${esc(errores.slice(0, 8).join('\n'))}</pre></div>`;
      return;
    }
    // Un test ya terminado se recupera al recargar (p. ej. al cambiar entre vista móvil y de escritorio): se muestra su resultado.
    const previo = leerGuardado();
    if (previo?.respuestas?.length) {
      const m = nuevoMotor(previo.semilla);
      if (m.cargar(previo) && m.finalizado) { resultado(); return; }
    }
    portada();
  } catch (err) {
    console.error(err);
    $app.innerHTML = '<div class="tarjeta"><h2>No se pudieron cargar los datos</h2><p style="margin-top:12px">Sirve la carpeta con un servidor web (por ejemplo <code>npm start</code>): abrir <code>index.html</code> con doble clic no funciona porque el navegador bloquea la carga de los JSON.</p></div>';
  }
})();
