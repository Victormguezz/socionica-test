// Personajes de @binkybee_art: tres por sociotipo, assets/avatars/<TIPO>-<1|2|3>.webp (fondo blanco; se funden con `multiply`).
export const VARIANTES = [1, 2, 3];
export const urlAvatar = (codigo, v) => `assets/avatars/${codigo}-${v}.webp`;
/** Personajes con transparencia para el resultado (assets/personajes/<TIPO>-<n>.webp, 600 px; los genera `npm run personajes`). */
// VERSION_PERSONAJES se sube cuando se regeneran los recortes: así los navegadores no enseñan la copia en caché de la versión anterior.
export const VERSION_PERSONAJES = 4;
export const urlPersonaje = (codigo, v) => `assets/personajes/${codigo}-${v}.webp?v=${VERSION_PERSONAJES}`;
/** Protagonista de la carta (según el subtipo ganador) y los otros dos personajes, que acompañan en la pantalla. */
export function elenco(codigo, rol, protagonista) {
  const p = protagonista?.[rol] ?? protagonista?.base ?? BUSTO_PORTADA[codigo] ?? 2;
  return { protagonista: p, acompanantes: VARIANTES.filter((v) => v !== p) };
}
export const azar = () => 1 + Math.floor(Math.random() * 3);

/** Personaje fijo de cada sociotipo en la portada (elegido por el director del proyecto): 2 = el de arriba, 3 = abajo a la derecha. */
export const BUSTO_PORTADA = {
  LIE: 2, ILI: 2, ESI: 2, SEE: 2, ESE: 2, ILE: 2, SEI: 2, LII: 2, SLE: 3, IEI: 2, LSI: 2, EIE: 2, IEE: 2, SLI: 3, LSE: 3, EII: 3,
};

/** Encuadre del busto por imagen (assets/avatars/bustos.json, lo genera `npm run bustos`): {bs, bx, by} en % del círculo. */
let encuadres = {};
export async function cargarBustos() {
  try {
    const r = await fetch('assets/avatars/bustos.json');
    if (r.ok) encuadres = await r.json();
  } catch { /* sin encuadres: se usa el encuadre por defecto del CSS */ }
}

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
export function busto(codigo, v = BUSTO_PORTADA[codigo] ?? 2) {
  const b = document.createElement('div');
  b.className = 'busto';
  b.title = codigo;
  const img = imagen(codigo, v, { lazy: true });
  const e = encuadres[`${codigo}-${v}`];
  if (e) { img.style.setProperty('--bs', e.bs); img.style.setProperty('--bx', e.bx); img.style.setProperty('--by', e.by); }
  b.appendChild(img);
  return b;
}
/** Los 3 personajes del sociotipo, juntos. */
export function trio(codigo) {
  const t = document.createElement('div');
  t.className = 'trio';
  VARIANTES.forEach((v) => t.appendChild(imagen(codigo, v)));
  return t;
}
