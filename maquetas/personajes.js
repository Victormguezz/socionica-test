// Carga las ilustraciones reales (assets/avatars/<TIPO>-<1|2|3>.webp) en las maquetas.
//  [data-q="Alpha"]    → los 4 sociotipos de la quadra, un busto cada uno (variante al azar)
//  [data-trio="ESI"]   → los 3 personajes del sociotipo
//  [data-uno="ESI"]    → un personaje de cuerpo entero (data-v="2" para elegir variante)
export const TIPOS = {
  Alpha: [['ILE', 'ENTp'], ['SEI', 'ISFp'], ['ESE', 'ESFj'], ['LII', 'INTj']],
  Beta: [['EIE', 'ENFj'], ['LSI', 'ISTj'], ['SLE', 'ESTp'], ['IEI', 'INFp']],
  Gamma: [['SEE', 'ESFp'], ['ILI', 'INTp'], ['LIE', 'ENTj'], ['ESI', 'ISFj']],
  Delta: [['IEE', 'ENFp'], ['SLI', 'ISTp'], ['LSE', 'ESTj'], ['EII', 'INFj']],
};
export const JUNG = Object.fromEntries(Object.values(TIPOS).flat());
export const QUADRA_DE = Object.fromEntries(Object.entries(TIPOS).flatMap(([q, t]) => t.map(([c]) => [c, q])));

export function img(codigo, v) {
  const i = new Image();
  i.className = 'av';
  i.alt = `Personaje ${v} de ${codigo}`;
  i.width = 228; i.height = 240; i.decoding = 'async';
  i.src = `../assets/avatars/${codigo}-${v}.webp`;
  return i;
}
const azar = () => 1 + Math.floor(Math.random() * 3);

document.querySelectorAll('[data-q]').forEach((g) => {
  g.classList.add(`q-${g.dataset.q.toLowerCase()}`);
  TIPOS[g.dataset.q].forEach(([c]) => {
    const b = document.createElement('div'); b.className = 'busto'; b.title = `${c} (${JUNG[c]})`;
    b.appendChild(img(c, azar())); g.appendChild(b);
  });
});
document.querySelectorAll('[data-trio]').forEach((t) => {
  t.classList.add('trio'); [1, 2, 3].forEach((v) => t.appendChild(img(t.dataset.trio, v)));
});
document.querySelectorAll('[data-uno]').forEach((u) => u.appendChild(img(u.dataset.uno, u.dataset.v ?? azar())));
