// Texto y tarjeta compartible del resultado. La parte pura (texto, líneas) se prueba en Node; el dibujo usa el canvas del navegador.
import { urlAvatar, VARIANTES } from './avatars.js';

export const CREDITO_TEXTO = 'Ilustraciones de personajes por @binkybee_art. Proyecto comunitario sin fines de lucro.';
export const pct = (x) => `${Math.round(x * 100)}%`;

/** Texto para «Copiar» y para compartir. Siempre con subtipo y notación Jung. */
export function textoCompartir(r) {
  const g = r.ganador;
  return `Mi resultado en el Test de Sociónica: ${g.codigoSubtipo} (${g.jung}), ${g.apodo}. `
    + r.top.map((t) => `${pct(t.prob)} ${t.codigo}`).join(' / ');
}

/** El crédito en dos líneas para que quepa en la tarjeta. */
export const lineasCredito = (t = CREDITO_TEXTO) => { const [a, ...b] = t.split('. '); return [`${a}.`, b.join('. ')]; };

/** Datos que dibuja la tarjeta (separados del canvas para poder probarlos). */
export function lineasTarjeta(r) {
  const g = r.ganador;
  return {
    titulo: g.codigoSubtipo, jung: g.jung, apodo: g.apodo, quadra: `Quadra ${g.quadra}`, tipo: g.codigo,
    top: r.top.map((t) => ({ etiqueta: `${t.codigo}`, jung: t.jung, pct: pct(t.prob), prob: t.prob })),
    credito: CREDITO_TEXTO,
  };
}

const cargar = (url) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
function rect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Dibuja la tarjeta 1080×1350 (trío, titular, top 3 y crédito). `colores`: {q, qd, qt} en CSS. Devuelve el canvas. */
export async function dibujarTarjeta(r, colores) {
  const L = lineasTarjeta(r);
  const FUENTE = '"Bricolage Grotesque", system-ui, sans-serif';
  await Promise.all([document.fonts.load(`800 100px ${FUENTE}`), document.fonts.load(`500 40px ${FUENTE}`)]).catch(() => {});
  const imgs = await Promise.all(VARIANTES.map((v) => cargar(urlAvatar(L.tipo, v)).catch(() => null)));
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = colores.q; ctx.fillRect(0, 0, W, H);                       // fondo: color de la quadra
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffffff22'); g.addColorStop(1, '#00000044');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const px = 60; const py = 60; const pw = W - 120; const ph = 640;           // placa con el trío
  ctx.save(); rect(ctx, px, py, pw, ph, 44); ctx.clip();
  const rg = ctx.createRadialGradient(W / 2, py + ph, 40, W / 2, py + ph, 640); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, colores.qt);
  ctx.fillStyle = rg; ctx.fillRect(px, py, pw, ph);
  ctx.globalCompositeOperation = 'multiply';                                  // el blanco de los PNG desaparece sobre la placa
  const aw = 330; const ah = aw * 480 / 456;                                  // triángulo: 1 abajo-izq., 2 arriba, 3 abajo-der.
  const yb = py + ph - ah - 6; const cx = px + pw / 2;
  const sitios = [[cx - aw - 10, yb], [cx - aw / 2, yb - ah + 70], [cx + 10, yb]];
  [1, 0, 2].forEach((k) => { if (imgs[k]) ctx.drawImage(imgs[k], sitios[k][0], sitios[k][1], aw, ah); }); // el de arriba, primero (queda detrás)
  ctx.restore();

  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  ctx.font = `800 170px ${FUENTE}`; ctx.fillText(L.titulo, 60, 900);
  const wT = ctx.measureText(L.titulo).width;
  ctx.font = `800 54px ${FUENTE}`;
  const wJ = ctx.measureText(L.jung).width + 44;
  ctx.fillStyle = '#ffffff30'; rect(ctx, 60 + wT + 26, 790, wJ, 84, 22); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(L.jung, 60 + wT + 48, 850);
  ctx.font = `600 62px ${FUENTE}`; ctx.fillText(L.apodo, 60, 980);
  ctx.font = `500 40px ${FUENTE}`; ctx.fillStyle = '#ffffffcc'; ctx.fillText(L.quadra, 60, 1036);

  ctx.font = `700 44px ${FUENTE}`;
  L.top.forEach((t, i) => {
    const y = 1110 + i * 52;
    ctx.fillStyle = '#fff'; ctx.fillText(`${t.pct}  ${t.etiqueta}`, 60, y);
    ctx.fillStyle = '#ffffffaa'; ctx.font = `500 34px ${FUENTE}`; ctx.fillText(t.jung, 60 + 330, y); ctx.font = `700 44px ${FUENTE}`;
  });
  ctx.font = `500 28px ${FUENTE}`; ctx.fillStyle = '#ffffffcc';
  lineasCredito(L.credito).forEach((l, i) => ctx.fillText(l, 60, H - 62 + i * 34));
  return c;
}
export const canvasABlob = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/png'));
