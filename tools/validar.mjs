// Uso: node tools/validar.mjs [ruta/preguntas.json]
import { readFileSync } from 'node:fs';
import { validarBanco } from '../js/schema.js';
const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const ruta = process.argv[2];
const banco = ruta ? JSON.parse(readFileSync(ruta, 'utf8')) : leer('../data/preguntas.json');
const { errores, avisos } = validarBanco(banco.preguntas, leer('../data/tipos.json'), leer('../data/config.json'));
avisos.forEach((a) => console.log('⚠ ', a));
errores.forEach((e) => console.log('✗ ', e));
console.log(errores.length ? `\n${errores.length} error(es)` : `\nBanco válido (${banco.preguntas.length} preguntas, ${avisos.length} aviso/s)`);
process.exit(errores.length ? 1 : 0);
