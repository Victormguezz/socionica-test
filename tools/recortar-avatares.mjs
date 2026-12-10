// Recorta los 48 personajes (16 sociotipos × 3) de las 4 hojas de assets/fuentes/ y los guarda como
// assets/avatars/<TIPO>-<1|2|3>.png sobre un lienzo común (fondo blanco, centrado, pies alineados abajo).
// Requiere ffmpeg. No recorta el fondo: hay prendas blancas y la sombra del suelo es parte del dibujo.
//
// Uso:  node tools/recortar-avatares.mjs [--margen 6] [--contacto /tmp/contacto.png]
// Ajustes manuales opcionales en tools/avatares-ajustes.json:  { "ILE-2": [x, y, ancho, alto] }  (píxeles de la hoja)
// Si llegan hojas de mayor resolución, cambia el tamaño en HOJAS (ancho/alto) y vuelve a ejecutar.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const MARGEN = +arg('margen', 6);
const UMBRAL = 225;          // por debajo de este gris (0-255) un píxel es «dibujo»
// Cada hoja lleva un rótulo con el código del tipo (ILE, SEI…) centrado sobre cada fila, en el hueco entre filas.
// Se enmascara para que no entre en los recortes: centros verticales y franja horizontal donde aparecen.
const ROTULOS = { y: [38, 290, 540, 790], mitadAlto: 17, x: [320, 420] };

const HOJAS = {
  alpha: { ancho: 736, alto: 1041, tipos: ['ILE', 'SEI', 'ESE', 'LII'] },
  beta: { ancho: 736, alto: 1041, tipos: ['SLE', 'IEI', 'EIE', 'LSI'] },
  gamma: { ancho: 736, alto: 1041, tipos: ['SEE', 'ILI', 'LIE', 'ESI'] },
  delta: { ancho: 736, alto: 1041, tipos: ['IEE', 'SLI', 'LSE', 'EII'] },
};

function ffmpeg(args, opciones = {}) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28, ...opciones });
  if (r.status !== 0) throw new Error(`ffmpeg falló: ${r.stderr?.toString() || r.error}`);
  return r.stdout;
}

/** Intervalos consecutivos de `vals` (suma de píxeles oscuros) por encima de `minimo`. */
function tramos(vals, minimo) {
  const out = [];
  let i = 0;
  while (i < vals.length) {
    if (vals[i] > minimo) { let j = i; while (j < vals.length && vals[j] > minimo) j++; out.push([i, j]); i = j; } else i++;
  }
  return out;
}
/** Une los tramos separados por el hueco más pequeño hasta dejar exactamente `n`. */
function reducirA(t, n) {
  const g = t.map((x) => [...x]);
  while (g.length > n) {
    let k = 0; let min = Infinity;
    for (let i = 0; i < g.length - 1; i++) { const h = g[i + 1][0] - g[i][1]; if (h < min) { min = h; k = i; } }
    g.splice(k, 2, [g[k][0], g[k + 1][1]]);
  }
  return g;
}

function detectar(nombre, hoja) {
  const { ancho: W, alto: H } = hoja;
  const gris = ffmpeg(['-i', join(raiz, 'assets/fuentes', `${nombre}.jpg`), '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  if (gris.length !== W * H) throw new Error(`${nombre}.jpg no mide ${W}×${H} (hay ${gris.length} píxeles)`);
  const enRotulo = (x, y) => x >= ROTULOS.x[0] && x <= ROTULOS.x[1] && ROTULOS.y.some((c) => Math.abs(y - c) <= ROTULOS.mitadAlto);
  const oscuro = (x, y) => gris[y * W + x] < UMBRAL && !enRotulo(x, y);

  const filas = Array.from({ length: H }, (_, y) => { let c = 0; for (let x = 0; x < W; x++) c += oscuro(x, y); return c; });
  // bandas de fila: se unen las separadas por menos de 14 px y se descartan las bajas (rótulos, letra griega)
  let bandas = tramos(filas, 2).reduce((m, t) => { if (m.length && t[0] - m[m.length - 1][1] < 14) m[m.length - 1][1] = t[1]; else m.push([...t]); return m; }, []);
  bandas = bandas.filter(([a, b]) => b - a >= 120);
  if (bandas.length !== hoja.tipos.length) throw new Error(`${nombre}: se esperaban ${hoja.tipos.length} filas y hay ${bandas.length}`);

  const cajas = [];
  bandas.forEach(([a0, b], f) => {
    const a = a0;
    const cols = Array.from({ length: W }, (_, x) => { let c = 0; for (let y = a; y < b; y++) c += oscuro(x, y); return c; });
    // se ignoran las rayas finísimas (ruido) y se unen los huecos pequeños hasta quedar 3 personajes
    const grupos = reducirA(tramos(cols, 1).filter(([c, e]) => e - c >= 5), 3);
    if (grupos.length !== 3) throw new Error(`${nombre} fila ${f + 1}: hay ${grupos.length} personajes en vez de 3`);
    grupos.forEach(([c, e], v) => {
      const sub = Array.from({ length: b - a }, (_, i) => { let n = 0; for (let x = c; x < e; x++) n += oscuro(x, a + i); return n; });
      const t = tramos(sub, 0);
      const y0 = a + t[0][0]; const y1 = a + t[t.length - 1][1];
      cajas.push({ id: `${hoja.tipos[f]}-${v + 1}`, hoja: nombre, caja: [c, y0, e - c, y1 - y0] });
    });
  });
  return cajas;
}

const ajustes = existsSync(join(raiz, 'tools/avatares-ajustes.json')) ? JSON.parse(readFileSync(join(raiz, 'tools/avatares-ajustes.json'), 'utf8')) : {};
let todas = [];
for (const [nombre, hoja] of Object.entries(HOJAS)) todas = todas.concat(detectar(nombre, hoja));
todas.forEach((c) => { if (ajustes[c.id]) c.caja = ajustes[c.id]; });

const par = (n) => n + (n % 2); // ffmpeg redondea a par: se pide ya par para que el tamaño declarado sea el real
const lienzoW = par(Math.max(...todas.map((c) => c.caja[2])) + 2 * MARGEN);
const lienzoH = par(Math.max(...todas.map((c) => c.caja[3])) + 2 * MARGEN);
const salida = join(raiz, 'assets/avatars');
mkdirSync(salida, { recursive: true });
for (const c of todas) {
  const [x, y, w, h] = c.caja;
  ffmpeg(['-i', join(raiz, 'assets/fuentes', `${c.hoja}.jpg`),
    '-vf', `crop=${w}:${h}:${x}:${y},pad=${lienzoW}:${lienzoH}:(ow-iw)/2:oh-ih-${MARGEN}:white`,
    '-frames:v', '1', join(salida, `${c.id}.png`)]);
}
writeFileSync(join(raiz, 'assets/avatars/cajas.json'), JSON.stringify({ lienzo: [lienzoW, lienzoH], margen: MARGEN, personajes: todas }, null, 1) + '\n');
console.log(`${todas.length} personajes → assets/avatars/ (lienzo ${lienzoW}×${lienzoH})`);

const contacto = arg('contacto', null);
if (contacto) { // hoja de contacto para revisar a ojo (12 columnas × 4 filas)
  const orden = Object.values(HOJAS).flatMap((h) => h.tipos).flatMap((t) => [1, 2, 3].map((v) => `${t}-${v}`));
  const entradas = orden.flatMap((id) => ['-i', join(salida, `${id}.png`)]);
  const filtro = `${orden.map((_, i) => `[${i}:v]`).join('')}xstack=inputs=${orden.length}:layout=${orden.map((_, i) => `${(i % 12) * lienzoW}_${Math.floor(i / 12) * lienzoH}`).join('|')}[o]`;
  ffmpeg([...entradas, '-filter_complex', filtro, '-map', '[o]', '-frames:v', '1', contacto]);
  console.log(`Hoja de contacto: ${contacto}`);
}
