// Banco SINTÉTICO generado en memoria, solo para probar el motor, el simulador y la web de estructura.
// No es contenido del test: el banco real vive en data/preguntas.json y lo aporta el director del proyecto.
// Estructura: parte «general» + una división «especial» de 22 preguntas por cada uno de los 16 sociotipos.
import { readFileSync } from 'node:fs';
import { IME, construirModelo } from '../js/model.js';

const leer = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

export function bancoSintetico() {
  const modelo = construirModelo(leer('../data/tipos.json'), leer('../data/config.json').posiciones);
  const P = [];
  let k = 0;
  const add = (q, prefijo = 'G') => P.push({ id: `${prefijo}${String(++k).padStart(3, '0')}`, texto: `[fixture ${k}]`, ...q });

  // ---------------- Parte general (≥ 40) ----------------
  IME.forEach((el) => add({ parte: 'general', tipo: 'likert', tema: `ime-${el}`, efectos: { ime: { [el]: 1 } } }));
  'EINSTFJP'.split('').forEach((l) => add({ parte: 'general', tipo: 'likert', tema: `dic-${l}`, efectos: { dic: { [l]: 1 } } }));
  ['Alpha', 'Beta', 'Gamma', 'Delta'].forEach((q) => add({ parte: 'general', tipo: 'likert', tema: `quadra-${q}`, efectos: { quadra: { [q]: 1 } } }));
  [['E', 'I'], ['N', 'S'], ['T', 'F'], ['J', 'P']].forEach(([a, b]) => add({ parte: 'general', tipo: 'choice', tema: `dic-${a}${b}`,
    opciones: [{ texto: a, efectos: { dic: { [a]: 1 } } }, { texto: b, efectos: { dic: { [b]: 1 } } }] }));
  [['Ne', 'Se'], ['Ni', 'Si'], ['Te', 'Fe'], ['Ti', 'Fi'], ['Ne', 'Ti'], ['Se', 'Fi'], ['Ni', 'Te'], ['Si', 'Fe'], ['Ne', 'Ni'], ['Se', 'Si'], ['Te', 'Ti'], ['Fe', 'Fi']]
    .forEach(([a, b]) => add({ parte: 'general', tipo: 'choice', tema: `par-${a}${b}`, opciones: [{ texto: a, efectos: { ime: { [a]: 1 } } }, { texto: b, efectos: { ime: { [b]: 1 } } }] }));
  for (const grupo of [['Ne', 'Si', 'Te', 'Fi'], ['Ni', 'Se', 'Ti', 'Fe']]) {
    add({ parte: 'general', tipo: 'choice', tema: `cuatro-${grupo[0]}`, opciones: grupo.map((el) => ({ texto: el, efectos: { ime: { [el]: 1 } } })) });
  }

  // ---------------- Divisiones especiales (22 por tipo) ----------------
  // Rivales: los tipos que difieren en una sola dicotomía (los más fáciles de confundir) → antítesis que también puntúan a otros.
  const vecinos = (t) => modelo.tipos.filter((u) => u.codigo !== t.codigo && u.dic.filter((l, i) => l !== t.dic[i]).length === 1);
  for (const t of modelo.tipos) {
    const [b, c] = t.posiciones;
    const rivales = vecinos(t);
    const esp = (q) => add({ parte: 'especial', paraTipo: t.codigo, ...q }, `E${t.codigo}-`);
    // subtipo: balance Base frente a Creativa (3 de elección + 2 con lean)
    for (let r = 0; r < 3; r++) esp({ tipo: 'choice', tema: `sub-${r}`, opciones: [{ texto: b, efectos: { ime: { [b]: 1 } } }, { texto: c, efectos: { ime: { [c]: 1 } } }] });
    for (let r = 0; r < 2; r++) esp({ tipo: 'likert', tema: `sublean-${r}`, efectos: { ime: { [c]: 1, [b]: -1 }, subtipo: { lean: 1 } } });
    // tesis / antítesis contra cada vecino: puntúa al tipo y resta al rival (y suma al rival si se elige la otra opción)
    rivales.forEach((rv, j) => esp({ tipo: 'choice', tema: `vs-${rv.codigo}`, opciones: [
      { texto: t.codigo, efectos: { tipos: { [t.codigo]: 2, [rv.codigo]: -1 } } },
      { texto: rv.codigo, efectos: { tipos: { [rv.codigo]: 2, [t.codigo]: -1 } } }] }));
    // estructura (dimensionalidad) sobre su base, su creativa y su función vulnerable
    for (const el of [b, c, t.polr]) {
      esp({ tipo: 'choice', tema: `nivel-${el}`, opciones: [
        { texto: '1D', efectos: { nivel: [{ elemento: el, nivel: 1, actitud: 'rechazo' }] } },
        { texto: '2D', efectos: { nivel: [{ elemento: el, nivel: 2 }] } },
        { texto: '3D+', efectos: { nivel: [{ elemento: el, nivel: 3 }] } }] });
    }
    // dicotomías propias y de quadra
    t.dic.forEach((l, i) => esp({ tipo: 'likert', tema: `dic-${i}`, efectos: { dic: { [l]: 1 }, tipos: { [t.codigo]: 1 } } }));
    esp({ tipo: 'likert', tema: 'quadra', efectos: { quadra: { [t.quadra]: 1 } } });
    esp({ tipo: 'likert', tema: 'base', efectos: { ime: { [b]: 1 }, tipos: { [t.codigo]: 1 } } });
    for (let r = 0; r < 4; r++) esp({ tipo: 'likert', tema: `refuerzo-${r}`, efectos: { tipos: { [t.codigo]: 1 } } }); // hasta ≥ 20 por división
  }
  return P;
}
