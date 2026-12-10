// Demo local: copia el proyecto a una carpeta temporal y lo sirve SOLO en 127.0.0.1 (incluye /maquetas/).
// Usa data/preguntas.json (hoy, el banco de relleno); si estuviera vacío, genera uno de relleno solo para la demo.
// Uso: node tools/demo.mjs [puerto=8080]
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bancoSintetico } from '../tests/fixtures.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'socio-demo-'));
for (const x of ['index.html', 'css', 'js', 'data', 'assets', 'maquetas']) cpSync(join(raiz, x), join(dir, x), { recursive: true });
// Si el banco real está vacío, se usa el de relleno; si no, se sirve tal cual.
const actual = JSON.parse(readFileSync(join(dir, 'data/preguntas.json'), 'utf8'));
if (!actual.preguntas.length) writeFileSync(join(dir, 'data/preguntas.json'), JSON.stringify({ _placeholder: true, preguntas: bancoSintetico().map((q) => ({ ...q, texto: 'Pregunta', ...(q.tipo === 'choice' ? { opciones: q.opciones.map((o, i) => ({ ...o, texto: `Opción ${'ABCD'[i]}` })) } : {}) })) }));

const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const puerto = +(process.argv[2] ?? 8080);
createServer((req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = join(dir, ruta === '/' ? 'index.html' : ruta);
  try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); res.writeHead(200, { 'content-type': tipos[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(readFileSync(f)); }
  catch { res.writeHead(404); res.end('no encontrado'); }
}).listen(puerto, '127.0.0.1', () => console.log(`Demo con banco sintético en http://127.0.0.1:${puerto}/?debug  (carpeta ${dir})`));
