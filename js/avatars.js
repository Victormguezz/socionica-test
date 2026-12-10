// Personajes de @binkybee_art: tres por sociotipo, assets/avatars/<TIPO>-<1|2|3>.webp (fondo blanco; se funden con `multiply`).
export const VARIANTES = [1, 2, 3];
export const urlAvatar = (codigo, v) => `assets/avatars/${codigo}-${v}.webp`;
export const azar = () => 1 + Math.floor(Math.random() * 3);

/** <img> de un personaje. Si el archivo falta, se oculta (la placa conserva el hueco con el tamaño correcto). */
export function imagen(codigo, v, { lazy = false } = {}) {
  const i = new Image();
  i.className = 'av';
  i.alt = `Personaje ${v} del sociotipo ${codigo}`;
  i.width = 456; i.height = 480; i.decoding = 'async';
  if (lazy) i.loading = 'lazy';
  i.addEventListener('error', () => i.classList.add('falta'), { once: true });
  i.src = urlAvatar(codigo, v);
  return i;
}
/** Busto redondo (cabeza y hombros): para la portada y los avatares pequeños. */
export function busto(codigo, v = azar()) {
  const b = document.createElement('div');
  b.className = 'busto';
  b.title = codigo;
  b.appendChild(imagen(codigo, v, { lazy: true }));
  return b;
}
/** Los 3 personajes del sociotipo, juntos. */
export function trio(codigo) {
  const t = document.createElement('div');
  t.className = 'trio';
  VARIANTES.forEach((v) => t.appendChild(imagen(codigo, v)));
  return t;
}
