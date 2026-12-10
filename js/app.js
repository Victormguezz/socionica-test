import { Motor } from './engine.js';
import { validarBanco } from './schema.js';

const GUARDADO = 'socio-progreso-v1';
const $app = document.getElementById('app');
const $debug = document.getElementById('debug');
const DEBUG = new URLSearchParams(location.search).has('debug');
const COLOR_QUADRA = { Alpha: 'var(--alpha)', Beta: 'var(--beta)', Gamma: 'var(--gamma)', Delta: 'var(--delta)' };
const TINTE_QUADRA = { Alpha: 'var(--alpha-tint)', Beta: 'var(--beta-tint)', Gamma: 'var(--gamma-tint)', Delta: 'var(--delta-tint)' };
const NOMBRE_ETAPA = { general: 'Panorama general', filtro: 'Primer filtro', falsacion: 'Contrastando', desempate: 'Desempate', subtipo: 'Afinando tu subtipo' };
const LIKERT = ['Totalmente en desacuerdo', 'En desacuerdo', 'Neutral', 'De acuerdo', 'Totalmente de acuerdo'];
const CREDITOS = 'Ilustraciones de personajes por <a href="https://www.instagram.com/binkybee_art/" target="_blank" rel="noopener noreferrer">@binkybee_art</a>. Proyecto comunitario sin fines de lucro.';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x) => `${Math.round(x * 100)}%`;
const hash01 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const leerJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

let motor; let datos; let bloqueado = false;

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

// ---------- utilidades de pantalla ----------
function montar(html, clase) {
  $app.innerHTML = `<section class="pantalla ${clase}">${html}</section>`;
  window.scrollTo({ top: 0 });
  $app.focus({ preventScroll: true });
}
const guardar = () => { try { localStorage.setItem(GUARDADO, JSON.stringify(motor.guardar())); } catch { /* ignorar */ } };
const borrarGuardado = () => { try { localStorage.removeItem(GUARDADO); } catch { /* ignorar */ } };
const leerGuardado = () => { try { return JSON.parse(localStorage.getItem(GUARDADO)); } catch { return null; } };
function nuevoMotor(semilla) {
  motor = new Motor({ tipos: datos.tipos, preguntas: datos.preguntas, config: datos.config, semilla });
}

// ---------- portada ----------
function portada() {
  // Solo se ofrece continuar si el guardado es reproducible con el banco actual y el test no ha terminado.
  let previo = leerGuardado();
  let continuar = false;
  if (previo?.respuestas?.length) {
    const m = new Motor({ tipos: datos.tipos, preguntas: datos.preguntas, config: datos.config, semilla: previo.semilla });
    continuar = m.cargar(previo) && !m.finalizado;
    if (!continuar) { borrarGuardado(); previo = null; }
  }
  montar(`
    <div class="sellos" aria-hidden="true"><span style="background:var(--alpha)"></span><span style="background:var(--beta)"></span><span style="background:var(--gamma)"></span><span style="background:var(--delta)"></span></div>
    <h1>¿Cómo procesas<br>el <em>mundo</em>?</h1>
    <p class="lead">Un test que se adapta a tus respuestas para descubrir cuál de los 16 sociotipos de la Sociónica se parece más a ti, y cuál de sus dos matices (subtipo) te caracteriza. Sin registro, sin anuncios y sin enviar nada a ningún servidor.</p>
    <ul class="datos"><li>30–40 preguntas</li><li>≈ 8 minutos</li><li>Gratuito</li><li>Tus respuestas se quedan en tu dispositivo</li></ul>
    <div class="acciones">
      <button class="btn" id="empezar" type="button">Empezar el test</button>
      ${continuar ? `<button class="btn sec" id="continuar" type="button">Continuar donde lo dejé (${previo.respuestas.length} respondidas)</button>` : ''}
    </div>
    <footer class="pie">${CREDITOS}</footer>`, 'portada');
  document.getElementById('empezar').onclick = () => { borrarGuardado(); nuevoMotor(Math.floor(Math.random() * 2 ** 31)); pregunta(); };
  const c = document.getElementById('continuar');
  if (c) c.onclick = () => { nuevoMotor(previo.semilla); motor.cargar(previo); pregunta(); };
}

// ---------- pregunta ----------
function pregunta(animar = true) {
  const q = motor.siguiente();
  if (!q) return resultado();
  bloqueado = false;
  const total = q.total;
  const prog = ((q.numero - 1) / total) * 100;
  let cuerpo;
  if (q.tipo === 'likert') {
    cuerpo = `<div class="likert" role="radiogroup" aria-label="Grado de acuerdo">${LIKERT.map((t, i) => `
      <label title="${t}"><input type="radio" name="r" value="${i + 1}" aria-label="${t}"><span class="pto"></span></label>`).join('')}</div>
      <div class="extremos"><span>En desacuerdo</span><span>De acuerdo</span></div>`;
  } else {
    const orden = q.opc.map((_, i) => i).sort((a, b) => hash01(`${motor.semilla}${q.id}${a}`) - hash01(`${motor.semilla}${q.id}${b}`));
    cuerpo = `<div class="opciones" role="group" aria-label="Opciones">${orden.map((i, k) => `
      <button type="button" class="opcion" data-i="${i}"><b>${k + 1}</b><span>${esc(q.opc[i].texto)}</span></button>`).join('')}</div>`;
  }
  montar(`
    <div class="cabecera">
      <button class="volver" id="volver" type="button" ${motor.n === 0 ? 'disabled' : ''} aria-label="Pregunta anterior">← Anterior</button>
      <div class="progreso">
        <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${q.numero - 1}" aria-label="Progreso del test"><div style="width:${prog}%"></div></div>
        <div class="contador"><span>Pregunta ${q.numero} de ≈${total}</span><span>${NOMBRE_ETAPA[q.etapa]}</span></div>
      </div>
    </div>
    ${q.fase === 'desempate' && motor.cuenta.desempate === 0 ? '<p class="aviso40">Tus respuestas están muy repartidas: unas preguntas más nos ayudarán a afinar.</p>' : ''}
    <div class="tarjeta pregunta" aria-live="polite">
      <h2 id="enunciado">${esc(q.texto)}</h2>
      ${cuerpo}
    </div>
    <p class="ayuda">${q.tipo === 'likert' ? 'Responde con rapidez, según lo que sientas más cierto. Atajo: teclas 1–5.' : 'Elige la opción con la que más te identificas. Atajo: teclas 1–' + q.opc.length + '.'}</p>`, animar ? 'pregunta-pant' : '');

  const elegir = (valor, el) => {
    if (bloqueado) return;
    bloqueado = true;
    if (el) el.classList.add('elegida');
    setTimeout(() => {
      motor.responder(valor);
      guardar();
      const pant = $app.firstElementChild;
      pant.classList.add('sale');
      setTimeout(() => (motor.finalizado ? resultado() : pregunta()), 170);
    }, 220);
  };
  if (q.tipo === 'likert') {
    $app.querySelectorAll('.likert input').forEach((inp) => inp.addEventListener('change', () => elegir(+inp.value)));
  } else {
    $app.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => elegir(+b.dataset.i, b)));
  }
  document.getElementById('volver').onclick = () => { if (!bloqueado && motor.deshacer()) { guardar(); pregunta(); } };
  $app.firstElementChild.dataset.q = q.id;
  pintarDebug();
}

document.addEventListener('keydown', (e) => {
  if (!$app.querySelector('.pregunta') || bloqueado || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = parseInt(e.key, 10);
  if (!(n >= 1 && n <= 5)) return;
  const likert = $app.querySelectorAll('.likert input');
  if (likert.length) likert[n - 1]?.click();
  else $app.querySelectorAll('.opcion')[n - 1]?.click();
});

// ---------- resultado ----------
function avatarHTML(cod) { // los 3 personajes del sociotipo: assets/avatars/<TIPO>-<1|2|3>.webp
  return `<div class="trio-av">${[1, 2, 3].map((v) => `<img src="assets/avatars/${cod}-${v}.webp" alt="Personaje ${v} del sociotipo ${cod}" width="228" height="240" decoding="async">`).join('')}</div>`;
}
function resultado() {
  const r = motor.resultado();
  const g = r.ganador;
  const q = COLOR_QUADRA[g.quadra];
  const sub = r.subtipo;
  const [s1, s2] = sub.opciones;
  const filas = r.top.map((t, i) => `
    <div class="fila ${i === 0 ? 'dest' : ''}" style="--c:${COLOR_QUADRA[t.quadra]}">
      <div class="nom">${t.codigo}<small>${esc(t.jung)}, ${esc(t.apodo)}</small></div>
      <div class="barrita"><i data-w="${t.prob * 100}"></i></div><b>${pct(t.prob)}</b></div>`).join('')
    + (r.otros >= 0.005 ? `<div class="fila"><div class="nom">Otros tipos</div><div class="barrita"><i data-w="${r.otros * 100}" style="--c:var(--suave)"></i></div><b>${pct(r.otros)}</b></div>` : '');
  const imeMax = Math.max(1e-9, ...Object.values(r.ime).map(Math.abs));
  const ime = Object.entries(r.ime).map(([f, v]) => `
    <div class="fila ${f === sub.funcionBase || f === sub.funcionCreativa ? 'dest' : ''}" style="--c:${q}">
      <div class="nom">${f}${f === sub.funcionBase ? '<small>Base</small>' : f === sub.funcionCreativa ? '<small>Creativa</small>' : ''}</div>
      <div class="barrita"><i data-w="${Math.max(0, v) / imeMax * 100}"></i></div><b>${v.toFixed(1)}</b></div>`).join('');
  const conf = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja: tu perfil está repartido entre varios tipos' }[r.confianza];

  montar(`
    <div class="tarjeta heroe" style="--q:${q};--qt:${TINTE_QUADRA[g.quadra]}">
      ${avatarHTML(g.codigo)}
      <span class="insignia">Quadra ${esc(g.quadra)}</span>
      <h1>${g.codigoSubtipo}<span class="jung">${esc(g.jung)}</span><small>${esc(g.apodo)}. Subtipo de función ${sub.principal === sub.funcionBase ? 'Base' : 'Creativa'} (${sub.principal})</small></h1>
      <p class="confianza">${conf} · ${r.preguntas} preguntas</p>
      ${r.descripcionSubtipo ? `<p class="desc">${esc(r.descripcionSubtipo)}</p>` : ''}
    </div>
    <div class="tarjeta bloque"><h2>Tus variantes más probables</h2>
      <p class="nota">Ranking entre las 32 variantes (tipo × subtipo). Son estimaciones, no certezas.</p>${filas}</div>
    <div class="tarjeta bloque" style="--q:${q}"><h2>Tu subtipo en ${esc(g.codigo)}</h2>
      ${sub.sinDatos ? '<p class="nota">Hubo pocas preguntas sobre el matiz de subtipo: tómalo como una pista débil.</p>' : ''}
      <div class="sub" role="img" aria-label="${s1.codigo} ${pct(s1.prob)}, ${s2.codigo} ${pct(s2.prob)}">
        <div style="flex:${s1.prob}">${s1.codigo} ${pct(s1.prob)}</div><div style="flex:${s2.prob}">${s2.codigo} ${pct(s2.prob)}</div></div></div>
    ${r.espejo?.aviso ? `<p class="aviso">${esc(r.espejo.aviso)}</p>` : ''}
    <div class="tarjeta bloque" style="--q:${q}"><h2>Modelo A de ${esc(g.codigo)}</h2>
      <p class="nota">Cómo se organizan sus 8 funciones. «Nivel observado» resume cómo describiste tu manejo de cada elemento (1 = experiencia propia, 2 = normas, 3 = adaptación a la situación); aparece solo si hubo preguntas sobre él.</p>
      <div class="modelo">${r.desglose.posiciones.map((x) => `
        <div class="pos ${[1, 2, 4, 8].includes(x.posicion) ? 'clave' : ''}"><b>${x.posicion}</b><span class="el">${x.elemento}</span>
          <span class="nm">${esc(x.nombre)}</span><span class="dm">${x.dim}D · ${x.anillo === 'mental' ? 'Mental' : 'Vital'}${x.valorada ? ' · valorada' : ''}</span>
          <span class="ob">${x.nivelObservado == null ? '—' : x.nivelObservado.toFixed(1)}</span></div>`).join('')}</div></div>
    ${r.desglose.dicotomias.length ? `<div class="tarjeta bloque"><h2>Dicotomías que sostuvieron el resultado</h2>
      ${r.desglose.dicotomias.map((d) => `<div class="fila" style="--c:${d.apoya ? 'var(--gamma)' : 'var(--beta)'}"><div class="nom">${d.polo}<small>${d.apoya ? 'respalda a ' + esc(g.codigo) : 'en contra de ' + esc(g.codigo)}</small></div><div class="barrita"><i data-w="${Math.min(100, Math.abs(d.valor) * 20)}"></i></div><b>${d.valor.toFixed(1)}</b></div>`).join('')}</div>` : ''}
    <div class="tarjeta bloque"><h2>Tus elementos de información</h2>
      <p class="nota">Puntaje acumulado por elemento (IME) durante el test.</p>${ime}</div>
    <p class="aviso">Este test es orientativo y no sustituye un análisis personal. Si dudas entre varios resultados, compara las descripciones de los tipos más probables.</p>
    <div class="cta"><button class="btn" id="copiar" type="button">Copiar mi resultado</button><button class="btn sec" id="json" type="button">Descargar mis respuestas</button><button class="btn sec" id="otra" type="button">Repetir el test</button></div>
    <footer class="pie">${CREDITOS}</footer>`, 'resultado');

  $app.querySelectorAll('.trio-av img').forEach((im) => im.addEventListener('error', () => im.classList.add('falta'), { once: true }));
  requestAnimationFrame(() => requestAnimationFrame(() => $app.querySelectorAll('[data-w]').forEach((el) => { el.style.width = `${el.dataset.w}%`; })));

  const texto = `Mi resultado en el Test de Sociónica: ${g.codigoSubtipo} (${g.jung}), ${g.apodo}. ` + r.top.map((t) => `${pct(t.prob)} ${t.codigo}`).join(' / ');
  document.getElementById('copiar').onclick = async (e) => {
    try { await navigator.clipboard.writeText(texto); e.target.textContent = '¡Copiado!'; } catch { prompt('Copia tu resultado:', texto); }
  };
  document.getElementById('json').onclick = () => {
    const blob = new Blob([JSON.stringify({ ...motor.guardar(), resultado: r, fecha: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'respuestas-socionica.json' });
    a.click(); URL.revokeObjectURL(a.href);
  };
  document.getElementById('otra').onclick = () => { borrarGuardado(); portada(); };
  pintarDebug();
}

// ---------- depuración (?debug) ----------
function pintarDebug() {
  if (!DEBUG) return;
  $debug.hidden = false;
  const p = motor.probabilidades();
  const top = motor.ranking().slice(0, 6).map((i) => `${motor.modelo.codigos[i].padEnd(4)} ${motor.puntajes[i].toFixed(2).padStart(7)} ${pct(p[i]).padStart(4)}`).join('\n');
  const q = motor.actual;
  $debug.textContent = `n=${motor.n} fase=${motor.fase} ruta=${motor.ruta ?? '-'}\ntipoFijado=${motor.timFinal == null ? '-' : motor.modelo.codigos[motor.timFinal]} lean=${motor.subtypeLean.toFixed(1)} fin=${motor.motivoFin ?? '-'}\nJP=${motor.dicPuntaje.JP.toFixed(1)} contrad=${motor.modelo.codigos.map((c, i) => motor.contradicciones[i] ? c + ':' + motor.contradicciones[i] : '').filter(Boolean).join(',') || '-'}\npregunta=${q ? q.id : '-'}\n${top}\nIME ${Object.entries(motor.ime).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' ')}`;
}

// ---------- arranque ----------
(async () => {
  try {
    const [tipos, cfg, banco] = await Promise.all([leerJSON('data/tipos.json'), leerJSON('data/config.json'), leerJSON('data/preguntas.json')]);
    datos = { tipos, config: cfg, preguntas: banco.preguntas };
    if (!datos.preguntas.length) {
      $app.innerHTML = `<div class="tarjeta"><h2>Banco de preguntas pendiente</h2><p>El motor y la interfaz están listos, pero <code>data/preguntas.json</code> aún no tiene preguntas. Añádelas con el formato descrito en <code>README.md</code> y valida con <code>node tools/validar.mjs</code>.</p></div>`;
      return;
    }
    const { errores } = validarBanco(datos.preguntas, tipos, cfg);
    if (errores.length) {
      console.error('Banco de preguntas inválido:\n' + errores.join('\n'));
      $app.innerHTML = `<div class="tarjeta"><h2>El banco de preguntas tiene errores</h2><p>Ejecuta <code>node tools/validar.mjs</code> para ver el detalle.</p><pre style="white-space:pre-wrap;font-size:.8rem">${esc(errores.slice(0, 8).join('\n'))}</pre></div>`;
      return;
    }
    portada();
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="tarjeta"><h2>No se pudieron cargar los datos</h2><p>Sirve la carpeta con un servidor web (por ejemplo <code>npm start</code>); abrir <code>index.html</code> directamente no funciona porque el navegador bloquea la carga de los JSON.</p></div>`;
  }
})();
