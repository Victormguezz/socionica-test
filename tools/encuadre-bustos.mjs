// Calcula el encuadre del busto redondo (cabeza y hombros) de cada personaje y lo guarda en assets/avatars/bustos.json.
// Cada WebP tiene el personaje en un lugar distinto de su lienzo de 456×480; un encuadre común deja caras cortadas.
//
// Método: se busca el dibujo (píxeles no blancos, sin la sombra gris del suelo), se toma su caja y se coloca un cuadrado
// con el borde superior en la cabeza, de lado proporcional al alto del personaje y centrado en la masa de la parte alta
// (cabeza y hombros, no en brazos, capas o accesorios). Se guarda como porcentajes de CSS del círculo:
//   bs = ancho de la imagen (% del círculo) · bx = desplazamiento izquierdo (%) · by = desplazamiento superior (%).
//
// Uso:  node tools/encuadre-bustos.mjs [--contacto /tmp/bustos.png]     (requiere ffmpeg)
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const dir = join(raiz, 'assets/avatars');
const { lienzo: [W, H], tipos } = JSON.parse(readFileSync(join(dir, 'cajas.json'), 'utf8'));
const TIPOS = Object.keys(tipos);
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };

const OSCURO = 205;      // por debajo de este gris es dibujo; la sombra del suelo es más clara
const LADO = 0.52;       // lado del cuadrado = LADO × alto del personaje (cabeza + hombros)
const ZONA_ALTA = 0.38;  // fracción superior del personaje usada para centrar horizontalmente
const MARGEN_SUP = 0.08; // aire sobre la cabeza (fracción del lado)

function gris(archivo) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', archivo, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg falló con ${archivo}: ${r.stderr}`);
  return r.stdout;
}

export function encuadre(px) {
  let y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y * W + x] < OSCURO) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const alto = y1 - y0 + 1;
  // centro horizontal: media de las columnas oscuras en la parte alta, ponderada por píxeles (mediana para ignorar accesorios sueltos)
  const xs = [];
  const yTope = y0 + Math.round(alto * ZONA_ALTA);
  for (let y = y0; y < yTope; y++) for (let x = 0; x < W; x++) if (px[y * W + x] < OSCURO) xs.push(x);
  xs.sort((a, b) => a - b);
  const cx = xs[Math.floor(xs.length / 2)];
  const lado = Math.min(W, Math.round(alto * LADO));
  let ix = Math.round(cx - lado / 2);
  let iy = Math.round(y0 - lado * MARGEN_SUP);
  ix = Math.max(0, Math.min(W - lado, ix));
  iy = Math.max(0, Math.min(H - lado, iy));
  const r1 = (n) => Math.round(n * 10) / 10;
  return { bs: r1((W / lado) * 100), bx: r1((-ix / lado) * 100), by: r1((-iy / lado) * 100) };
}

// Ajustes manuales (tools/bustos-ajustes.json): { "IEE-2": [x, y, lado] } en píxeles del lienzo de 456×480.
// Sirven cuando algo suelto (pelotas, chispas, un objeto en alto) falsea la caja del personaje.
const ajustes = JSON.parse(readFileSync(join(raiz, 'tools/bustos-ajustes.json'), 'utf8'));
const manual = ([x, y, lado]) => ({ bs: Math.round((W / lado) * 1000) / 10, bx: Math.round((-x / lado) * 1000) / 10, by: Math.round((-y / lado) * 1000) / 10 });
const salida = {};
for (const t of TIPOS) for (const v of [1, 2, 3]) {
  const id = `${t}-${v}`;
  salida[id] = ajustes[id] ? manual(ajustes[id]) : encuadre(gris(join(dir, `${id}.webp`)));
}
writeFileSync(join(dir, 'bustos.json'), JSON.stringify(salida, null, 1) + '\n');
console.log(`bustos.json: ${Object.keys(salida).length} encuadres`);

const contacto = arg('contacto');
if (contacto) {
  // Hoja de contacto en HTML (se abre en un navegador o se captura con Playwright): los 48 bustos con el mismo CSS que la web.
  const celdas = Object.entries(salida).map(([id, e]) => `<figure><div class="busto"><img src="file://${dir}/${id}.webp" style="--bs:${e.bs};--bx:${e.bx};--by:${e.by}"></div><figcaption>${id}</figcaption></figure>`).join('');
  writeFileSync(contacto, `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:12px;background:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(6,110px);gap:10px}figure{margin:0;text-align:center}.busto{position:relative;overflow:hidden;border-radius:50%;aspect-ratio:1;background:#fff;box-shadow:0 0 0 3px #999}.busto img{position:absolute;max-width:none;mix-blend-mode:multiply;width:calc(var(--bs)*1%);left:calc(var(--bx)*1%);top:calc(var(--by)*1%)}</style>${celdas}`);
  console.log(`hoja de contacto: ${contacto}`);
}
