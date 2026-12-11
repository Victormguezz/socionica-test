// Detector de «jerga» en los textos que ve la persona (preguntas y opciones).
// Compartido por el importador de módulos y por las pruebas. Distingue mayúsculas a propósito:
// las palabras castellanas normales (te, se, si, ni, base, rol, racional, previsor…) en minúscula no cuentan.
// Los paréntesis explicativos en lenguaje llano SÍ se permiten (decisión del director).
export const JERGA = new RegExp([
  String.raw`\b(ILE|SEI|ESE|LII|EIE|LSI|SLE|IEI|SEE|ILI|LIE|ESI|LSE|EII|SLI|IEE)\b`, // códigos de sociotipo
  String.raw`\b(Ne|Fi)\b`, // no son palabras castellanas: siempre se marcan
  String.raw`\b(Ni|Fe)\b(?=\s*(Base|Rol|PoLR|Creativa|Sugestiva|Limitante|Movilizadora|Demostrativa|[1-4]D|Ego|\)|,|\.|;|\/|—|es\b|tiene\b))`,
  String.raw`\b(Te|Ti|Se|Si)\b(?=\s*(Base|Rol|PoLR|Creativa|Sugestiva|Limitante|Movilizadora|Demostrativa|[1-4]D|Ego|\/))`,
  String.raw`PoLR|Vulnerable|Sugestiva|Limitante|Movilizadora|Demostrativa|\bRol\b|\bBase\b|\bCreativa\b|\bEgo\b|Super-?(Id|Ego)`,
  String.raw`\b[1-4]D\b|Modelo A|sociotipo|\b[Cc]uadra\b|\b[Qq]uadra\b|\b(Alpha|Beta|Gamma|Delta)\b|\bClub\b|\bdual\b|cuasi-?id`,
  String.raw`Introvertid|Extrovertid|\bRacional\b|\bIrracional\b|Estático|Dinámico|Decisivo|Juicioso|Cedentista|Obstinad|Emotivista|Constructivista`,
  String.raw`Positivista|Negativista|Despreocupad|\bPrevisor\b|Democrátic|Aristocrátic|Preguntador|Declarador|Táctic|Estratégic|Subjetivista|Objetivista`,
  String.raw`\[\d|\*|\x60`, // citas [n], negritas, código
].join('|'));

/** Devuelve la primera coincidencia de jerga en un texto, o null. */
export function buscarJerga(texto) {
  const m = String(texto).match(JERGA);
  return m ? { palabra: m[0], contexto: texto.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25) } : null;
}
