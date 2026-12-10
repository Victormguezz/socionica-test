// Rellena [data-q="Alpha|Beta|Gamma|Delta"] con los 4 personajes de la quadra y [data-pj="ESI"] con uno suelto.
const QUADRAS = {
  Alpha: { c: '#F5B301', tipos: ['ILE', 'SEI', 'ESE', 'LII'] },
  Beta: { c: '#E5484D', tipos: ['EIE', 'LSI', 'SLE', 'IEI'] },
  Gamma: { c: '#2FA36B', tipos: ['SEE', 'ILI', 'LIE', 'ESI'] },
  Delta: { c: '#3E63DD', tipos: ['IEE', 'SLI', 'LSE', 'EII'] },
};
const QUADRA_DE = Object.fromEntries(Object.entries(QUADRAS).flatMap(([q, v]) => v.tipos.map((t) => [t, q])));

export function personaje(codigo, extra = '') {
  const el = document.createElement('i');
  el.className = `pj ${extra}`.trim();
  el.style.setProperty('--c', QUADRAS[QUADRA_DE[codigo]].c);
  el.dataset.tipo = codigo;
  el.innerHTML = `<b>${codigo}</b>`;
  const img = new Image();
  img.alt = '';
  img.onload = () => { el.classList.add('con-img'); el.appendChild(img); };
  img.src = `../assets/avatars/${codigo}.png`; // si no existe, se queda el marcador
  return el;
}
document.querySelectorAll('[data-q]').forEach((g) => {
  const q = QUADRAS[g.dataset.q];
  g.style.setProperty('--c', q.c);
  q.tipos.forEach((t) => g.appendChild(personaje(t)));
});
document.querySelectorAll('[data-pj]').forEach((h) => h.replaceWith(personaje(h.dataset.pj, h.className)));
