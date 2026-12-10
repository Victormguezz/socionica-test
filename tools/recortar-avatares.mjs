// Recorta los 3 personajes de cada sociotipo desde assets/fuentes/tipos/<TIPO>.jpg y los guarda como
// assets/avatars/<TIPO>-<1|2|3>.webp sobre un lienzo común (fondo blanco, centrado, pies alineados abajo).
// Cada imagen fuente trae los 3 personajes en triángulo (uno arriba, dos abajo) y una etiqueta arriba a la izquierda.
//
//   Numeración (la misma que ya usaba la web): 1 = abajo a la izquierda · 2 = arriba · 3 = abajo a la derecha.
//   Por tipo se conserva la escala relativa entre sus 3 personajes; entre tipos se normaliza el tamaño.
//   No se recorta el fondo: hay prendas blancas y la sombra del suelo es parte del dibujo.
//
// Uso:  node tools/recortar-avatares.mjs [--contacto /tmp/contacto.png] [--solo ESI,LII]
// Ajustes manuales por personaje en tools/avatares-ajustes.json:  { "ILE-2": [x, y, ancho, alto] }  (píxeles de la fuente)
// Requiere ffmpeg y ffprobe. Las fuentes pueden tener cualquier tamaño (cada una se procesa a su resolución).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

const TIPOS = ['ILE', 'SEI', 'ESE', 'LII', 'SLE', 'IEI', 'EIE', 'LSI', 'SEE', 'ILI', 'LIE', 'ESI', 'IEE', 'SLI', 'LSE', 'EII'];
const LIENZO = { ancho: 456, alto: 480, margen: 12 }; // salida (2× el tamaño anterior); proporción 19:20
// El fondo de las fuentes es (252,253,255): un blanco con tinte azul. Se lleva a blanco puro con una curva suave
// (lo que pasa de 236 sube hacia 255) para que no se vea un rectángulo tenue al fundir el PNG sobre fondos claros.
const BLANCO = ['r', 'g', 'b'].map((c) => `${c}='clip(val+(255-val)*clip((val-236)/16,0,1),0,255)'`).join(':');
const WEBP = ['-c:v', 'libwebp', '-quality', '92', '-compression_level', '6']; // ~10-15 KB por personaje; ≈50 dB frente al PNG
const UMBRAL = 225;                                  // por debajo de este gris un píxel es «dibujo»
// Zona de la etiqueta (código, notación Jung, iconos y letra griega de marca de agua), como fracción de la imagen.
// Se descartan las piezas que caen ENTERAS dentro de ella; un personaje que la roce no se toca (queda fuera por su tamaño).
const ZONA_ETIQUETA = { x: 0.30, y: 0.42 };

function ejecutar(cmd, args, opciones = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 29, ...opciones });
  if (r.status !== 0) throw new Error(`${cmd} falló: ${r.stderr?.toString() || r.error}`);
  return r.stdout;
}
const ffmpeg = (args) => ejecutar('ffmpeg', ['-v', 'error', '-y', ...args]);

function dimensiones(archivo) {
  const [w, h] = ejecutar('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', archivo]).toString().trim().split(',').map(Number);
  return { W: w, H: h };
}

/** Distancia entre dos rectángulos (0 si se tocan o solapan). */
function hueco(a, b) {
  const dx = Math.max(0, b.x0 - a.x1, a.x0 - b.x1);
  const dy = Math.max(0, b.y0 - a.y1, a.y0 - b.y1);
  return Math.hypot(dx, dy);
}

/** Archivo suelto de un personaje (assets/fuentes/personajes/<TIPO>-<n>.png|jpg|webp), si existe. */
function personajeSuelto(id) {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp']) { const f = join(raiz, 'assets/fuentes/personajes', `${id}.${ext}`); if (existsSync(f)) return f; }
  return null;
}
/** Caja de píxeles «de dibujo» (por debajo del umbral de gris, sobre fondo blanco) de un archivo suelto. */
function cajaDeDibujo(archivo) {
  const { W, H } = dimensiones(archivo);
  const gris = ffmpeg(['-i', archivo, '-filter_complex', `[0:v]format=rgba[a];color=white:s=${W}x${H}[bg];[bg][a]overlay=shortest=1:format=auto,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-']);
  let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gris[y * W + x] < UMBRAL) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { W, H, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function detectar(tipo) {
  const archivo = join(raiz, 'assets/fuentes/tipos', `${tipo}.jpg`);
  const { W, H } = dimensiones(archivo);
  const gris = ffmpeg(['-i', archivo, '-vf', 'format=gray', '-f', 'rawvideo', '-']);
  if (gris.length !== W * H) throw new Error(`${tipo}: tamaño inesperado`);
  const zx = W * ZONA_ETIQUETA.x; const zy = H * ZONA_ETIQUETA.y;
  const oscuro = (x, y) => gris[y * W + x] < UMBRAL;

  // Cuadrícula gruesa (≈270 celdas por lado) y componentes conectados (8 vecinos).
  const b = Math.max(1, Math.round(W / 270));
  const gw = Math.ceil(W / b); const gh = Math.ceil(H / b);
  const celda = new Uint8Array(gw * gh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (oscuro(x, y)) celda[Math.floor(y / b) * gw + Math.floor(x / b)] = 1;
  const visto = new Uint8Array(gw * gh);
  let comps = [];
  for (let i = 0; i < celda.length; i++) {
    if (!celda[i] || visto[i]) continue;
    const pila = [i]; visto[i] = 1;
    const c = { x0: Infinity, y0: Infinity, x1: -1, y1: -1, n: 0, celdas: [] };
    while (pila.length) {
      const j = pila.pop(); const cx = j % gw; const cy = (j - cx) / gw;
      c.n++; c.celdas.push(cx, cy); c.x0 = Math.min(c.x0, cx); c.x1 = Math.max(c.x1, cx); c.y0 = Math.min(c.y0, cy); c.y1 = Math.max(c.y1, cy);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx; const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const k = ny * gw + nx;
        if (celda[k] && !visto[k]) { visto[k] = 1; pila.push(k); }
      }
    }
    comps.push(c);
  }
  comps = comps.filter((c) => c.n >= 3); // fuera el ruido suelto
  const enEtiqueta = (c) => (c.x1 + 1) * b <= zx && (c.y1 + 1) * b <= zy;
  if (arg('depurar', null) === tipo) console.log(`${tipo} (celda ${b}px): ${comps.length} piezas`, comps.sort((p, q) => q.n - p.n).slice(0, 14).map((c) => `n${c.n}[${c.x0 * b},${c.y0 * b} ${(c.x1 + 1) * b},${(c.y1 + 1) * b}]`).join(' '));
  const ajenas = comps.filter(enEtiqueta); // etiqueta y marca de agua: se blanquean si caen dentro de un recorte
  comps = comps.filter((c) => !enEtiqueta(c));
  // Los 3 componentes más grandes son los personajes. Cada pieza menor (objetos que sostienen, destellos, sombras…)
  // se une al personaje más cercano medido celda a celda (las cajas de los personajes se solapan en el triángulo).
  comps.sort((p, q) => q.n - p.n);
  const semillas = comps.slice(0, 3).map((c) => ({ ...c, celdas: [...c.celdas] }));
  const lejos = gw * 0.12; // una pieza a más de este nº de celdas de todos los personajes es ruido
  for (const pieza of comps.slice(3)) {
    let mejor = -1; let dmin = Infinity;
    semillas.forEach((sd, k) => {
      let d2 = Infinity;
      for (let i = 0; i < pieza.celdas.length; i += 2) for (let j = 0; j < sd.celdas.length; j += 2) {
        const dx = pieza.celdas[i] - sd.celdas[j]; const dy = pieza.celdas[i + 1] - sd.celdas[j + 1];
        const d = dx * dx + dy * dy; if (d < d2) d2 = d;
      }
      if (d2 < dmin) { dmin = d2; mejor = k; }
    });
    if (arg('depurar', null) === tipo) console.log(`  pieza n${pieza.n} [${pieza.x0 * b},${pieza.y0 * b} ${(pieza.x1 + 1) * b},${(pieza.y1 + 1) * b}] → personaje ${mejor + 1}, distancia ${(Math.sqrt(dmin) * b).toFixed(0)}px ${Math.sqrt(dmin) > lejos ? '(descartada)' : ''}`);
    if (mejor < 0 || Math.sqrt(dmin) > lejos) { ajenas.push(pieza); continue; }
    const sd = semillas[mejor];
    sd.celdas.push(...pieza.celdas);
    sd.x0 = Math.min(sd.x0, pieza.x0); sd.y0 = Math.min(sd.y0, pieza.y0); sd.x1 = Math.max(sd.x1, pieza.x1); sd.y1 = Math.max(sd.y1, pieza.y1);
  }
  comps = semillas;
  if (comps.length !== 3) throw new Error(`${tipo}: se han detectado ${comps.length} personajes en vez de 3`);

  // Caja exacta en píxeles: se afina dentro de cada caja gruesa.
  const cajas = comps.map((c) => {
    const px0 = Math.max(0, c.x0 * b - b); const py0 = Math.max(0, c.y0 * b - b);
    const px1 = Math.min(W, (c.x1 + 1) * b + b); const py1 = Math.min(H, (c.y1 + 1) * b + b);
    let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
    for (let y = py0; y < py1; y++) for (let x = px0; x < px1; x++) if (oscuro(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, celdas: c.celdas, b };
  });
  // Orden: el de arriba es el 2; los dos de abajo, de izquierda a derecha, son 1 y 3.
  const porY = [...cajas].sort((p, q) => (p.y + p.h / 2) - (q.y + q.h / 2));
  const [arriba, ...abajo] = porY;
  abajo.sort((p, q) => p.x - q.x);
  return { W, H, ajenas, personajes: [abajo[0], arriba, abajo[1]].map((c, i) => ({ id: `${tipo}-${i + 1}`, caja: [c.x, c.y, c.w, c.h], celdas: c.celdas, b: c.b })) };
}

const solo = arg('solo', null)?.split(',');
const tiposAProcesar = solo ?? TIPOS;
const ajustes = existsSync(join(raiz, 'tools/avatares-ajustes.json')) ? JSON.parse(readFileSync(join(raiz, 'tools/avatares-ajustes.json'), 'utf8')) : {};
const salida = join(raiz, 'assets/avatars');
mkdirSync(salida, { recursive: true });

const registro = {};
const tmp = mkdtempSync(join(tmpdir(), 'avatares-'));
for (const tipo of tiposAProcesar) {
  const det = detectar(tipo);
  det.personajes.forEach((p) => { if (ajustes[p.id]) { p.caja = ajustes[p.id]; p.celdas = null; } }); // ajuste manual: sin máscara
  // Escala común del trío: el más alto (o el más ancho) llena el lienzo.
  const maxH = Math.max(...det.personajes.map((p) => p.caja[3]));
  const maxW = Math.max(...det.personajes.map((p) => p.caja[2]));
  const escala = Math.min((LIENZO.alto - 2 * LIENZO.margen) / maxH, (LIENZO.ancho - 2 * LIENZO.margen) / maxW);
  for (const p of det.personajes) {
    const [x, y, w, h] = p.caja;
    const sw = Math.max(1, Math.round(w * escala)); const sh = Math.max(1, Math.round(h * escala));
    const fuente = join(raiz, 'assets/fuentes/tipos', `${tipo}.jpg`);
    const final = `scale=${sw}:${sh}:flags=lanczos,pad=${LIENZO.ancho}:${LIENZO.alto}:(ow-iw)/2:oh-ih-${LIENZO.margen}:white,lutrgb=${BLANCO}`;
    const suelto = personajeSuelto(p.id);
    if (suelto) {
      // Personaje suelto en alta resolución: se recorta a su caja de «dibujo» y se escala al tamaño que le toca según la hoja
      // (así se conserva la escala relativa del trío), sin ampliar píxeles de la hoja.
      const caja = cajaDeDibujo(suelto);
      const desv = Math.abs(caja.w / caja.h / (w / h) - 1);
      if (desv > 0.06) console.warn(`  AVISO ${p.id}: la proporción del archivo suelto difiere un ${(desv * 100).toFixed(0)}% de la de la hoja`);
      // Se respeta la proporción del archivo: cabe en el tamaño que marca la hoja sin deformarse.
      const f = Math.min(sw / caja.w, sh / caja.h);
      const finalSuelto = `scale=${Math.max(1, Math.round(caja.w * f))}:${Math.max(1, Math.round(caja.h * f))}:flags=lanczos,pad=${LIENZO.ancho}:${LIENZO.alto}:(ow-iw)/2:oh-ih-${LIENZO.margen}:white,lutrgb=${BLANCO}`;
      ffmpeg(['-i', suelto, '-filter_complex', `[0:v]format=rgba[a];color=white:s=${caja.W}x${caja.H}[bg];[bg][a]overlay=shortest=1:format=auto,format=rgb24,crop=${caja.w}:${caja.h}:${caja.x}:${caja.y},${finalSuelto}[o]`,
        '-map', '[o]', '-frames:v', '1', ...WEBP, join(salida, `${p.id}.webp`)]);
      p.suelto = true;
    } else if (p.celdas) {
      // Máscara: se blanquea únicamente lo que pertenece a OTRO personaje o a la etiqueta (p. ej. la punta de la sombra de un
      // vecino dentro del rectángulo); lo propio se conserva tal cual, también los interiores casi blancos (piel pálida, batas).
      const m = new Uint8Array(w * h).fill(255);
      const b = p.b;
      const pintar = (celdas, valor) => {
        for (let i = 0; i < celdas.length; i += 2) {
          const px0 = Math.max(0, (celdas[i] - 1) * b - x); const px1 = Math.min(w, (celdas[i] + 2) * b - x);
          const py0 = Math.max(0, (celdas[i + 1] - 1) * b - y); const py1 = Math.min(h, (celdas[i + 1] + 2) * b - y);
          if (px1 > px0) for (let yy = py0; yy < py1; yy++) m.fill(valor, yy * w + px0, yy * w + px1);
        }
      };
      det.personajes.forEach((o) => { if (o !== p && o.celdas) pintar(o.celdas, 0); });
      det.ajenas.forEach((a) => pintar(a.celdas, 0));
      pintar(p.celdas, 255);
      const pgm = join(tmp, `${p.id}.pgm`);
      writeFileSync(pgm, Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), Buffer.from(m)]));
      ffmpeg(['-i', fuente, '-i', pgm, '-filter_complex',
        `[0:v]format=rgb24,crop=${w}:${h}:${x}:${y}[a];[1:v]format=gray[m];[a][m]alphamerge[ar];color=white:s=${w}x${h}[bg];[bg][ar]overlay=shortest=1:format=auto,format=rgb24,${final}[o]`,
        '-map', '[o]', '-frames:v', '1', ...WEBP, join(salida, `${p.id}.webp`)]);
    } else {
      ffmpeg(['-i', fuente, '-vf', `format=rgb24,crop=${w}:${h}:${x}:${y},${final}`, '-frames:v', '1', ...WEBP, join(salida, `${p.id}.webp`)]);
    }
  }
  registro[tipo] = { fuente: `assets/fuentes/tipos/${tipo}.jpg`, tamañoFuente: [det.W, det.H], escala: +escala.toFixed(3), personajes: det.personajes.map(({ id, caja, suelto }) => (suelto ? { id, caja, suelto: true } : { id, caja })) };
  console.log(`${tipo}: fuente ${det.W}×${det.H}, escala ×${escala.toFixed(2)}`);
}
if (!solo) writeFileSync(join(salida, 'cajas.json'), JSON.stringify({ lienzo: [LIENZO.ancho, LIENZO.alto], margen: LIENZO.margen, tipos: registro }, null, 1) + '\n');

const contacto = arg('contacto', null);
if (contacto) { // hoja de contacto para revisar a ojo (12 columnas × 4 filas, a media escala)
  const mw = LIENZO.ancho / 2; const mh = LIENZO.alto / 2;
  const orden = TIPOS.flatMap((t) => [1, 2, 3].map((v) => `${t}-${v}`));
  const entradas = orden.flatMap((id) => ['-i', join(salida, `${id}.webp`)]);
  const filtro = `${orden.map((_, i) => `[${i}:v]scale=${mw}:${mh}[s${i}]`).join(';')};${orden.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${orden.length}:layout=${orden.map((_, i) => `${(i % 12) * mw}_${Math.floor(i / 12) * mh}`).join('|')}[o]`;
  ffmpeg([...entradas, '-filter_complex', filtro, '-map', '[o]', '-frames:v', '1', contacto]);
  console.log(`Hoja de contacto: ${contacto}`);
}
