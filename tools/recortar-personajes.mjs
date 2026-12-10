#!/usr/bin/env node
// Personajes con transparencia para el resultado: assets/personajes/<TIPO>-<n>.webp (600 px de ancho).
// Origen: los personajes sueltos en alta resolución de assets/fuentes/personajes/ y assets/fuentes/personajes-reserva/ (fondo blanco).
// El fondo blanco y la sombra del suelo se eliminan por relleno desde los bordes (los blancos interiores del dibujo se conservan).
// Uso: npm run personajes
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, existsSync } from 'node:fs';
const raiz = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const salida = `${raiz}/assets/personajes`;
mkdirSync(salida, { recursive: true });
// Personajes cuya base necesita un repaso extra (restos de sombra visibles en la carta)
const BASE_EXTRA = new Set(['IEI-2', 'ESE-2']);
// Pies de piel muy clara sobre correas oscuras (SEI-2): los pelados de halo se comerían la piel, así que no se aplican en la parte baja
const SIN_PELADO_BAJO = new Set(['SEI-2']);
const COOL_BAJO = new Set(['SEI-2']);
// Personajes sin piel clara en la base: todo lo claro (blancos, cremas) del 10 % inferior es resto de sombra
const BAJO_CLARO = new Set(['IEI-2', 'ESE-1', 'ESE-2']); // además se borran los grises azulados pálidos del fondo que quedan entre los pies
const lista = [];
for (const d of ['personajes', 'personajes-reserva']) {
  const dir = `${raiz}/assets/fuentes/${d}`;
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (/^[A-Z]{3}-[123]\.(jpg|png)$/.test(f)) lista.push(`${dir}/${f}:${f.slice(0, 5)}`);
}
const ANCHO = 600;
for (const par of lista) {
  const [ruta, nombre] = par.split(':');
  const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ruta]).stdout.toString().trim().split(',').map(Number);
  const W = ANCHO, H = Math.round(p[1] * ANCHO / p[0]);
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', ruta, '-vf', `scale=${W}:${H}:flags=lanczos,format=rgba`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
  const px = new Uint8Array(raw);
  const N = W * H;
  const idx = (x, y) => (y * W + x) * 4;
  const mn = (k) => Math.min(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]);
  const sat = (k) => Math.max(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]) - mn(k);
  const opaco = (k) => px[k * 4 + 3] !== 0;
  const vecinos = (k, f) => { const x = k % W, y = (k - x) / W; if (x > 0) f(k - 1); if (x < W - 1) f(k + 1); if (y > 0) f(k - W); if (y < H - 1) f(k + W); };

  // 1) Fondo blanco: relleno desde los bordes (el blanco con ruido JPEG llega a ~244).
  const visto = new Uint8Array(N); let pila = [];
  const empuja = (k) => { if (!visto[k]) { visto[k] = 1; pila.push(k); } };
  for (let x = 0; x < W; x++) { empuja(x); empuja((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { empuja(y * W); empuja(y * W + W - 1); }
  const FONDO = 244;
  const borrar = (k) => { px[k * 4 + 3] = 0; };
  while (pila.length) {
    const k = pila.pop();
    if (mn(k) < FONDO) { visto[k] = 0; continue; }
    borrar(k); vecinos(k, empuja);
  }
  // 2) Sombra del suelo: gris plano. Su tono es el gris claro más frecuente en la mitad inferior.
  //    Se borran los componentes de ese tono (±2) que llegan al borde inferior o son grandes; los blancos del dibujo (calcetines,
  //    camisas) tienen un tono distinto por unos niveles y no se tocan.
  const modo = (desde) => {
    const cuenta = new Map();
    for (let k = Math.floor(N * desde); k < N; k++) {
      if (!opaco(k) || sat(k) > 9 || mn(k) < 222 || mn(k) > 243) continue;
      cuenta.set(px[k * 4], (cuenta.get(px[k * 4]) || 0) + 1);
    }
    const o = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
    return o ? { S: o[0], n: o[1] } : null;
  };
  // El recorte suele terminar justo en la sombra: se mira primero el 8 % inferior; si hay poco gris ahí, la mitad inferior.
  const m1 = modo(0.92); const m2 = modo(0.55);
  const elegido = m1 && m1.n >= 300 ? m1 : m2;
  if (elegido) {
    const S = elegido.S;
    // color medio del tono de la sombra (puede llevar un ligero tinte)
    let sr = 0, sg = 0, sb = 0, sn = 0;
    for (let k = Math.floor(N * 0.55); k < N; k++) if (opaco(k) && sat(k) <= 9 && Math.abs(px[k * 4] - S) <= 2) { sr += px[k * 4]; sg += px[k * 4 + 1]; sb += px[k * 4 + 2]; sn++; }
    const [mr, mg, mb] = [sr / sn, sg / sn, sb / sn];
    const tono = (k) => opaco(k) && Math.abs(px[k * 4] - mr) <= 3 && Math.abs(px[k * 4 + 1] - mg) <= 3 && Math.abs(px[k * 4 + 2] - mb) <= 3;
    const cs = new Uint8Array(N);
    for (let k0 = Math.floor(N * 0.55); k0 < N; k0++) {
      if (!tono(k0) || cs[k0]) continue;
      const lista = [k0]; cs[k0] = 1; let maxY = 0;
      for (let i = 0; i < lista.length; i++) { const k = lista[i]; maxY = Math.max(maxY, Math.floor(k / W)); vecinos(k, (j) => { if (tono(j) && !cs[j]) { cs[j] = 1; lista.push(j); } }); }
      if (maxY >= H - 4 || lista.length >= (maxY >= H * 0.95 ? 40 : 300)) lista.forEach(borrar);
    }
  }
  // 2b) Segundo relleno: el blanco que quedó encerrado tras la sombra (entre las piernas, bajo los pies) ahora toca zonas ya borradas.
  pila = [];
  for (let k = 0; k < N; k++) if (opaco(k) && mn(k) >= FONDO) { let junto = false; vecinos(k, (j) => { if (!opaco(j)) junto = true; }); if (junto) { visto[k] = 1; pila.push(k); } }
  while (pila.length) {
    const k = pila.pop(); borrar(k);
    vecinos(k, (j) => { if (opaco(j) && mn(j) >= FONDO && !visto[j]) { visto[j] = 1; pila.push(j); } });
  }
  // 2c) Bolsas de fondo blanco encerradas por el dibujo (entre las piernas): componentes grandes de blanco casi puro.
  const bl = new Uint8Array(N);
  for (let k0 = 0; k0 < N; k0++) {
    if (!opaco(k0) || bl[k0] || mn(k0) < 250) continue;
    const lista = [k0]; bl[k0] = 1;
    for (let i = 0; i < lista.length; i++) { const k = lista[i]; vecinos(k, (j) => { if (opaco(j) && !bl[j] && mn(j) >= 250) { bl[j] = 1; lista.push(j); } }); }
    if (lista.length >= 800) lista.forEach(borrar);
  }
  // 3) Motas sueltas: componentes opacos diminutos (ruido) fuera del cuerpo principal.
  const comp = new Int32Array(N).fill(-1); const tam = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (!opaco(k0) || comp[k0] >= 0) continue;
    const id = tam.length; let n = 0; const st = [k0]; comp[k0] = id;
    while (st.length) { const k = st.pop(); n++; vecinos(k, (j) => { if (opaco(j) && comp[j] < 0) { comp[j] = id; st.push(j); } }); }
    tam.push(n);
  }
  const MIN = 120;
  for (let k = 0; k < N; k++) if (opaco(k) && tam[comp[k]] < MIN) borrar(k);
  // 4) Halo claro del borde: se pelan 3 pasadas de píxeles casi blancos y poco saturados pegados a la transparencia.
  for (let pasada = 0; pasada < 3; pasada++) {
    const quitar = [];
    for (let k = 0; k < N; k++) {
      if (!opaco(k)) continue;
      let borde = false; vecinos(k, (j) => { if (!opaco(j)) borde = true; });
      if (borde && mn(k) > 205 && sat(k) <= 34) quitar.push(k);
    }
    quitar.forEach(borrar);
  }
  // 4b) Hilos claros del borde de la sombra (parte baja): los restos claros delgados (menos de ~7 px de grosor) se borran;
  //     los blancos con cuerpo (calcetines, suelas, camisas) tienen un núcleo que sobrevive a la erosión y se conservan.
  {
    const desde = Math.floor(N * 0.935);
    const luz = new Uint8Array(N);
    for (let k = desde; k < N; k++) if (opaco(k) && mn(k) >= 205 && sat(k) <= 24) luz[k] = 1;
    let nucleo = luz;
    for (let i = 0; i < 3; i++) {
      const sig = new Uint8Array(N);
      for (let k = desde; k < N; k++) {
        if (!nucleo[k]) continue;
        let ok = true; vecinos(k, (j) => { if (!nucleo[j]) ok = false; });
        if (ok) sig[k] = 1;
      }
      nucleo = sig;
    }
    let cerca = nucleo;
    for (let i = 0; i < 3; i++) {
      const sig = new Uint8Array(cerca);
      for (let k = desde; k < N; k++) { if (cerca[k]) vecinos(k, (j) => { if (luz[j]) sig[j] = 1; }); }
      cerca = sig;
    }
    for (let k = desde; k < N; k++) if (luz[k] && !cerca[k] && !SIN_PELADO_BAJO.has(nombre)) borrar(k);
  }
  // 4c) Motas que hayan quedado sueltas tras limpiar los hilos del borde.
  {
    const comp2 = new Int32Array(N).fill(-1); const tam2 = [];
    for (let k0 = 0; k0 < N; k0++) {
      if (!opaco(k0) || comp2[k0] >= 0) continue;
      const id = tam2.length; let n = 0; const st = [k0]; comp2[k0] = id;
      while (st.length) { const k = st.pop(); n++; vecinos(k, (j) => { if (opaco(j) && comp2[j] < 0) { comp2[j] = id; st.push(j); } }); }
      tam2.push(n);
    }
    for (let k = 0; k < N; k++) if (opaco(k) && tam2[comp2[k]] < 150) borrar(k);
  }
  // 4d) Halos claros: un píxel del borde bastante más claro que el interior a 4 px (hacia dentro) es un resto del fondo o de la sombra
  //     mezclado en el antialiasing; se pela en tres pasadas. Las facetas claras legítimas no se tocan porque su interior es igual de claro.
  for (let pasada = 0; pasada < 5; pasada++) {
    const quitar = [];
    for (let k = 0; k < N; k++) {
      if (!opaco(k)) continue;
      const x = k % W, y = (k - x) / W; let dx = 0, dy = 0;
      if (SIN_PELADO_BAJO.has(nombre) && y > H * 0.82) continue;
      if (x === 0 || !opaco(k - 1)) dx += 1; if (x === W - 1 || !opaco(k + 1)) dx -= 1;
      if (y === 0 || !opaco(k - W)) dy += 1; if (y === H - 1 || !opaco(k + W)) dy -= 1;
      if (!dx && !dy) continue;
      const sx = Math.max(0, Math.min(W - 1, x + 5 * Math.sign(dx))); const sy = Math.max(0, Math.min(H - 1, y + 5 * Math.sign(dy)));
      const j = sy * W + sx;
      if (!opaco(j)) { // protuberancia fina (menos de 5 px): si es clara, es un resto del halo
        const libres = (x === 0 || !opaco(k - 1) ? 1 : 0) + (x === W - 1 || !opaco(k + 1) ? 1 : 0) + (y === 0 || !opaco(k - W) ? 1 : 0) + (y === H - 1 || !opaco(k + W) ? 1 : 0);
        if (libres >= 2 && mn(k) > 195) quitar.push(k);
        continue;
      }
      const luz = (q) => (px[q * 4] + px[q * 4 + 1] + px[q * 4 + 2]) / 3;
      if (luz(k) - luz(j) > 28 && mn(k) > 150) quitar.push(k);
    }
    quitar.forEach(borrar);
  }
  // 4e) Motas que hayan quedado sueltas tras limpiar los hilos del borde.
  {
    const comp2 = new Int32Array(N).fill(-1); const tam2 = [];
    for (let k0 = 0; k0 < N; k0++) {
      if (!opaco(k0) || comp2[k0] >= 0) continue;
      const id = tam2.length; let n = 0; const st = [k0]; comp2[k0] = id;
      while (st.length) { const k = st.pop(); n++; vecinos(k, (j) => { if (opaco(j) && comp2[j] < 0) { comp2[j] = id; st.push(j); } }); }
      tam2.push(n);
    }
    for (let k = 0; k < N; k++) if (opaco(k) && tam2[comp2[k]] < 150) borrar(k);
  }
  // 4f) Repaso extra de la base (solo personajes con restos conocidos, p. ej. un dobladillo o pies sobre la sombra): se pela la cara inferior
  //     de la silueta mientras el píxel sea claramente más claro que el que tiene 6 px más arriba.
  if (BASE_EXTRA.has(nombre)) {
    for (let pasada = 0; pasada < 7; pasada++) {
      const quitar = [];
      for (let k = Math.floor(N * 0.88); k < N - 2 * W; k++) {
        if (!opaco(k) || mn(k) < 185) continue;
        if (opaco(k + W) && opaco(k + 2 * W)) continue;            // solo la cara inferior
        const arriba = k - 6 * W; if (arriba < 0 || !opaco(arriba)) continue;
        const luz = (q) => (px[q * 4] + px[q * 4 + 1] + px[q * 4 + 2]) / 3;
        if (luz(k) - luz(arriba) > 22) quitar.push(k);
      }
      quitar.forEach(borrar);
    }
  }
  // 4g) Blancos y grises pálidos (restos del fondo y su tinte azulado) que quedaron encerrados entre los pies: se borran en la parte baja.
  if (COOL_BAJO.has(nombre)) {
    const quitar = [];
    for (let k = Math.floor(N * 0.8); k < N; k++) {
      if (!opaco(k) || mn(k) < 205) continue;
      if (sat(k) <= 16) quitar.push(k); // blancos y grises pálidos: la piel (cálida) y las correas no entran
    }
    quitar.forEach(borrar);
    // motas que hayan quedado sueltas
    const cm = new Int32Array(N).fill(-1); const tm = [];
    for (let k0 = 0; k0 < N; k0++) {
      if (!opaco(k0) || cm[k0] >= 0) continue;
      const id = tm.length; let n = 0; const st = [k0]; cm[k0] = id;
      while (st.length) { const k = st.pop(); n++; vecinos(k, (j) => { if (opaco(j) && cm[j] < 0) { cm[j] = id; st.push(j); } }); }
      tm.push(n);
    }
    for (let k = 0; k < N; k++) if (opaco(k) && tm[cm[k]] < 200) borrar(k);
  }
  // 4h) Base limpia: se borran los claros del 10 % inferior y las motas que queden sueltas.
  if (BAJO_CLARO.has(nombre)) {
    for (let k = Math.floor(N * 0.9); k < N; k++) if (opaco(k) && mn(k) >= 195 && sat(k) <= 60) borrar(k);
    const ch = new Int32Array(N).fill(-1); const th = [];
    for (let k0 = 0; k0 < N; k0++) {
      if (!opaco(k0) || ch[k0] >= 0) continue;
      const id = th.length; let n = 0; const st = [k0]; ch[k0] = id;
      while (st.length) { const k = st.pop(); n++; vecinos(k, (j) => { if (opaco(j) && ch[j] < 0) { ch[j] = id; st.push(j); } }); }
      th.push(n);
    }
    for (let k = 0; k < N; k++) if (opaco(k) && th[ch[k]] < 200) borrar(k);
  }
  // 5) Contaminación de color: en el anillo exterior (2 px) los tonos claros se sustituyen por la media de los vecinos interiores oscuros.
  const dist = new Int16Array(N).fill(-1); let cola = [];
  for (let k = 0; k < N; k++) if (opaco(k)) { let b = false; vecinos(k, (j) => { if (!opaco(j)) b = true; }); if (b) { dist[k] = 0; cola.push(k); } }
  for (let paso = 1; paso <= 2; paso++) { const sig = []; for (const k of cola) vecinos(k, (j) => { if (opaco(j) && dist[j] < 0) { dist[j] = paso; sig.push(j); } }); cola = cola.concat(sig); }
  const nuevos = [];
  for (let k = 0; k < N; k++) {
    if (dist[k] < 0 || dist[k] > 1 || mn(k) < 190) continue;
    const x = k % W, y = (k - x) / W; let r = 0, g = 0, b2 = 0, c = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx; if (!opaco(j) || dist[j] < 2 || mn(j) > 225) continue;
      r += px[j * 4]; g += px[j * 4 + 1]; b2 += px[j * 4 + 2]; c++;
    }
    if (c) nuevos.push([k, r / c, g / c, b2 / c]);
  }
  for (const [k, r, g, b2] of nuevos) { px[k * 4] = r; px[k * 4 + 1] = g; px[k * 4 + 2] = b2; }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${W}x${H}`, '-i', '-', '-c:v', 'libwebp', '-quality', '90', '-compression_level', '6', `${salida}/${nombre}.webp`], { input: Buffer.from(px) });
  console.log(nombre, `${W}x${H}`, r.status);
}
