// Demo para ver el flujo completo con el banco SINTÉTICO de pruebas, sin tocar data/preguntas.json.
// Copia el proyecto a una carpeta temporal, le pone el banco sintético y lo sirve SOLO en 127.0.0.1.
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
const banco = bancoSintetico().map((q) => ({ ...q, texto: `[DEMO · ${q.etapas.join('/')}] ${q.tema ?? q.id}: pregunta de relleno, no es contenido real` }));
writeFileSync(join(dir, 'data/preguntas.json'), JSON.stringify({ preguntas: banco }));

const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const puerto = +(process.argv[2] ?? 8080);
createServer((req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let f = join(dir, ruta === '/' ? 'index.html' : ruta);
  try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); res.writeHead(200, { 'content-type': tipos[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(readFileSync(f)); }
  catch { res.writeHead(404); res.end('no encontrado'); }
}).listen(puerto, '127.0.0.1', () => console.log(`Demo con banco sintético en http://127.0.0.1:${puerto}/?debug  (carpeta ${dir})`));
