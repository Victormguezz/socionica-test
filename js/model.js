// Estructura del Modelo A derivada de (base, creativa). Sin DOM: se usa también en Node.
export const IME = ['Ne', 'Ni', 'Se', 'Si', 'Te', 'Ti', 'Fe', 'Fi'];
export const PARES_DIC = ['EI', 'NS', 'TF', 'JP']; // el primer polo es el «positivo» de cada par
const OTRA_LETRA = { N: 'S', S: 'N', T: 'F', F: 'T' };
const OTRO_SIGNO = { e: 'i', i: 'e' };

/** Atributos por posición 1..8 (especificación del proyecto). Editables en config.json → "posiciones". */
export const POSICIONES_DEFECTO = [
  { nombre: 'Base', dim: 4, anillo: 'mental', valorada: true },
  { nombre: 'Creativa', dim: 3, anillo: 'mental', valorada: true },
  { nombre: 'Rol', dim: 2, anillo: 'mental', valorada: false },
  { nombre: 'Vulnerable (PoLR)', dim: 1, anillo: 'mental', valorada: false },
  { nombre: 'Sugestiva', dim: 1, anillo: 'vital', valorada: true },
  { nombre: 'Movilizadora', dim: 2, anillo: 'vital', valorada: true },
  { nombre: 'Ignorante', dim: 3, anillo: 'vital', valorada: false },
  { nombre: 'Demostrativa', dim: 4, anillo: 'vital', valorada: false },
];
/** Nivel práctico de dimensionalidad: 1D→1, 2D→2, 3D y 4D→3 (la 4D es casi imposible de aislar en un cuestionario). */
export const nivelDeDim = (dim) => Math.min(dim, 3);

/**
 * Posiciones 1..8 (índice 0..7): base, creativa, rol, vulnerable, sugestiva, movilizadora, ignorante, demostrativa.
 * Rol y vulnerable son el elemento «hermano» (N↔S, T↔F) de base y creativa con la misma actitud; el anillo vital repite
 * esos cuatro elementos con la actitud opuesta en este orden: sugestiva = ¬rol, movilizadora = ¬vulnerable,
 * ignorante = ¬base, demostrativa = ¬creativa (p. ej. ILE: Ne Ti Se Fi · Si Fe Ni Te).
 */
export function posiciones(base, creativa) {
  const rol = OTRA_LETRA[base[0]] + base[1];
  const vulnerable = OTRA_LETRA[creativa[0]] + creativa[1];
  const inv = (f) => f[0] + OTRO_SIGNO[f[1]];
  return [base, creativa, rol, vulnerable, inv(rol), inv(vulnerable), inv(base), inv(creativa)];
}

/** Dicotomías: E/I, N/S, T/F (T = lógico, F = ético), J/P (J = racional, P = irracional). */
export function dicotomias(base, creativa) {
  const percibe = [base, creativa].find((f) => 'NS'.includes(f[0]));
  const juzga = [base, creativa].find((f) => 'TF'.includes(f[0]));
  if (!percibe || !juzga || base[1] === creativa[1]) {
    throw new Error(`Par base/creativa inválido: ${base}/${creativa}`);
  }
  return [base[1] === 'e' ? 'E' : 'I', percibe[0], juzga[0], 'NS'.includes(base[0]) ? 'P' : 'J'];
}

export function construirModelo(datosTipos, posAttr = POSICIONES_DEFECTO) {
  if (posAttr.length !== 8) throw new Error('config.posiciones debe tener 8 entradas');
  const tipos = datosTipos.tipos.map((t) => {
    const pos = posiciones(t.base, t.creativa);
    const dic = dicotomias(t.base, t.creativa);
    const posDeIme = {};
    const nivelDeIme = {};
    pos.forEach((f, i) => { posDeIme[f] = i + 1; nivelDeIme[f] = nivelDeDim(posAttr[i].dim); });
    // Notación Jung del sociotipo (p. ej. ESI = ISFj): E/I, N/S, T/F en mayúscula y j/p (racional/irracional) en minúscula.
    // Se deriva de la estructura; un campo `jung` en tipos.json la sobrescribe si el director prefiere otra.
    const jung = t.jung ?? (dic[0] + dic[1] + dic[2] + dic[3].toLowerCase());
    return {
      ...t, jung, posiciones: pos, dic, temperamento: dic[0] + dic[3], posDeIme, nivelDeIme,
      ego: [pos[0], pos[1]], polr: pos[3], rasgos: t.rasgos || {},
    };
  });
  // Tipo espejo: el que tiene base y creativa intercambiadas (misma pareja de elementos, racionalidad opuesta).
  tipos.forEach((t) => { t.espejo = tipos.find((u) => u.base === t.creativa && u.creativa === t.base)?.codigo ?? null; });
  const codigos = tipos.map((t) => t.codigo);
  const indice = Object.fromEntries(codigos.map((c, i) => [c, i]));
  return { tipos, codigos, indice, quadras: Object.keys(datosTipos.quadras), meta: datosTipos.quadras, posAttr };
}
