// Banco SINTÉTICO generado en memoria, solo para probar el motor y el simulador.
// No es contenido del test: el banco real vive en data/preguntas.json y lo aporta el director del proyecto.
import { IME } from '../js/model.js';

export function bancoSintetico() {
  const P = [];
  let k = 0;
  const id = () => `F${String(++k).padStart(3, '0')}`;
  const add = (q) => P.push({ id: id(), texto: `[fixture ${k}]`, ...q });
  const tipos = ['ILE', 'SEI', 'ESE', 'LII', 'EIE', 'LSI', 'SLE', 'IEI', 'SEE', 'ILI', 'LIE', 'ESI', 'IEE', 'SLI', 'LSE', 'EII'];

  // general: likert por IME, dicotomías y quadras + elecciones por dicotomía
  IME.forEach((el) => add({ tipo: 'likert', etapas: ['general', 'falsacion'], tema: `ime-${el}`, efectos: { ime: { [el]: 1 } } }));
  'EINSTFJP'.split('').forEach((l) => add({ tipo: 'likert', etapas: ['general'], tema: `dic-${l}`, efectos: { dic: { [l]: 1 } } }));
  ['Alpha', 'Beta', 'Gamma', 'Delta'].forEach((q) => add({ tipo: 'likert', etapas: ['general'], tema: `quadra-${q}`, efectos: { quadra: { [q]: 1 } } }));
  [['E', 'I'], ['N', 'S'], ['T', 'F'], ['J', 'P']].forEach(([a, b]) => add({ tipo: 'choice', etapas: ['general', 'desempate'], tema: `dic-${a}${b}`,
    opciones: [{ texto: a, efectos: { dic: { [a]: 1 } } }, { texto: b, efectos: { dic: { [b]: 1 } } }] }));

  // filtro / falsación / desempate: elección con `nivel` (1D vs 2D vs 3D+) por elemento
  IME.forEach((el) => {
    add({ tipo: 'choice', etapas: ['filtro', 'falsacion'], tema: `nivel-${el}`, opciones: [
      { texto: '1D', efectos: { nivel: [{ elemento: el, nivel: 1, actitud: 'rechazo' }] } },
      { texto: '2D', efectos: { nivel: [{ elemento: el, nivel: 2 }] } },
      { texto: '3D+', efectos: { nivel: [{ elemento: el, nivel: 3 }] } }] });
    add({ tipo: 'choice', etapas: ['filtro', 'falsacion'], tema: `nivelb-${el}`, opciones: [
      { texto: '1D', efectos: { nivel: [{ elemento: el, nivel: 1, actitud: 'alivio' }] } },
      { texto: '3D+', efectos: { nivel: [{ elemento: el, nivel: 3 }] } }] });
  });
  // falsación: pares de IME y contrastes entre tipos de la misma quadra
  [['Ne', 'Se'], ['Ni', 'Si'], ['Te', 'Fe'], ['Ti', 'Fi'], ['Ne', 'Ti'], ['Se', 'Fi'], ['Ni', 'Te'], ['Si', 'Fe']].forEach(([a, b]) => add({ tipo: 'choice',
    etapas: ['falsacion', 'desempate'], tema: `par-${a}${b}`, opciones: [{ texto: a, efectos: { ime: { [a]: 1 } } }, { texto: b, efectos: { ime: { [b]: 1 } } }] }));
  for (let q = 0; q < 4; q++) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const [a, b] = [tipos[q * 4 + i], tipos[q * 4 + j]];
    add({ tipo: 'choice', etapas: ['falsacion'], tema: `tipos-${a}${b}`,
      opciones: [{ texto: a, efectos: { tipos: { [a]: 2, [b]: -1 } } }, { texto: b, efectos: { tipos: { [b]: 2, [a]: -1 } } }] });
  }
  // desempate extra: dicotomías cruzadas
  [['E', 'I'], ['N', 'S'], ['T', 'F'], ['J', 'P']].forEach(([a, b], i) => add({ tipo: 'choice', etapas: ['desempate'], tema: `des-${a}${b}${i}`,
    opciones: [{ texto: a, efectos: { dic: { [a]: 1.5 } } }, { texto: b, efectos: { dic: { [b]: 1.5 } } }] }));

  // subtipo: balance F1 vs F2 por tipo (acotado con paraTipos)
  const base = { ILE: ['Ne', 'Ti'], SEI: ['Si', 'Fe'], ESE: ['Fe', 'Si'], LII: ['Ti', 'Ne'], EIE: ['Fe', 'Ni'], LSI: ['Ti', 'Se'], SLE: ['Se', 'Ti'], IEI: ['Ni', 'Fe'],
    SEE: ['Se', 'Fi'], ILI: ['Ni', 'Te'], LIE: ['Te', 'Ni'], ESI: ['Fi', 'Se'], IEE: ['Ne', 'Fi'], SLI: ['Si', 'Te'], LSE: ['Te', 'Si'], EII: ['Fi', 'Ne'] };
  Object.entries(base).forEach(([t, [a, b]]) => {
    for (let r = 0; r < 4; r++) add({ tipo: r % 2 ? 'likert' : 'choice', etapas: ['subtipo'], paraTipos: [t], tema: `sub-${t}${r}`,
      ...(r % 2 ? { efectos: { ime: { [b]: 1, [a]: -1 } } }
        : { opciones: [{ texto: a, efectos: { ime: { [a]: 1 } } }, { texto: b, efectos: { ime: { [b]: 1 } } }] }) });
  });
  return P;
}
