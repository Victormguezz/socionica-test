// Texto y tarjeta compartible del resultado. La parte pura (texto, líneas) se prueba en Node; el dibujo usa el canvas del navegador.
import { urlPersonaje, elenco } from './avatars.js';

export const CREDITO_TEXTO = 'Ilustraciones de personajes por @binkybee_art. Proyecto comunitario sin fines de lucro.';
export const pct = (x) => `${Math.round(x * 100)}%`;

/** Texto para «Copiar» y para compartir. Siempre con subtipo y notación Jung. */
export function textoCompartir(r) {
  const g = r.ganador;
  return `Mi resultado en el Test de Sociónica: ${g.empate ? g.codigo : g.codigoSubtipo} (${g.jung}), ${g.apodo}. `
    + r.tipos.slice(0, 3).map((t) => `${pct(t.prob)} ${t.codigo}`).join(' / ');
}

/** El crédito en dos líneas para que quepa en la tarjeta. */
export const lineasCredito = (t = CREDITO_TEXTO) => { const [a, ...b] = t.split('. '); return [`${a}.`, b.join('. ')]; };

/** Datos que dibuja la tarjeta (separados del canvas para poder probarlos). */
export function lineasTarjeta(r) {
  const g = r.ganador;
  return {
    titulo: g.empate ? g.codigo : g.codigoSubtipo, jung: g.jung, apodo: g.apodo, quadra: `Quadra ${g.quadra}`, tipo: g.codigo,
    top: r.tipos.slice(0, 3).map((t) => ({ etiqueta: `${t.codigo}`, jung: t.jung, pct: pct(t.prob), prob: t.prob })),
    credito: CREDITO_TEXTO, subtipo: g.empate ? g.subtiposEmpatados.map((c) => c.split('-')[1]).join(' o ') : r.descripcion?.nombre ?? '', elenco: elenco(g.codigo, g.rol, g.protagonista),
  };
}

const cargar = (url) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
function rect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Dibuja la tarjeta 1080×1350 (trío, titular, top 3 y crédito). `colores`: {q, qd, qt} en CSS. Devuelve el canvas. */
export async function dibujarTarjeta(r, colores) {
  const L = lineasTarjeta(r);
  const FUENTE = '"Bricolage Grotesque", system-ui, sans-serif';
  await Promise.all([document.fonts.load(`800 100px ${FUENTE}`), document.fonts.load(`500 40px ${FUENTE}`)]).catch(() => {});
  const [iProta, iA, iB] = await Promise.all([L.elenco.protagonista, ...L.elenco.acompanantes].map((v) => cargar(urlPersonaje(L.tipo, v)).catch(() => null)));
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const txt = { Alpha: '#2E2100', Delta: '#0E3A2D' }[r.ganador.quadra] ?? '#fff';

  ctx.fillStyle = colores.q; ctx.fillRect(0, 0, W, H);                       // fondo: color de la quadra
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffffff22'); g.addColorStop(1, '#00000044');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Escena: carta con el protagonista y los otros dos personajes en el suelo, uno a cada lado
  const px = 60; const py = 60; const pw = W - 120; const ph = 700;
  ctx.save(); rect(ctx, px, py, pw, ph, 44); ctx.clip();
  const rg = ctx.createRadialGradient(W / 2, py + ph, 40, W / 2, py + ph, 640); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, colores.qt);
  ctx.fillStyle = rg; ctx.fillRect(px, py, pw, ph);
  const dibujaPJ = (img, x, y, h, giro) => {
    if (!img) return;
    const w = img.width * h / img.height;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(giro); ctx.shadowColor = '#0003'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
    ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
  };
  const ha = 270; const suelo = py + ph - 14;
  if (iA) dibujaPJ(iA, px + 50, suelo - ha, ha, -0.07);
  if (iB) dibujaPJ(iB, px + pw - 50 - iB.width * ha / iB.height, suelo - ha, ha, 0.07);
  ctx.restore();

  const cw = 440; const ch = cw * 7 / 5; const cx = W / 2 - cw / 2; const cy = py + 30;
  ctx.save(); ctx.shadowColor = '#0008'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 26;
  rect(ctx, cx, cy, cw, ch, 32); ctx.fillStyle = colores.q; ctx.fill(); ctx.restore();
  const cg = ctx.createLinearGradient(cx, cy, cx + cw * 0.6, cy + ch); cg.addColorStop(0, '#ffffff22'); cg.addColorStop(1, '#0000004d');
  rect(ctx, cx, cy, cw, ch, 32); ctx.fillStyle = cg; ctx.fill();
  const m = 20;                                                               // marco claro
  const mg = ctx.createRadialGradient(W / 2, cy + ch - m, 20, W / 2, cy + ch - m, ch); mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, colores.qt);
  rect(ctx, cx + m, cy + m, cw - 2 * m, ch - 2 * m, 20); ctx.fillStyle = mg; ctx.fill();
  const tg = ctx.createLinearGradient(0, cy + ch * 0.7, 0, cy + ch); tg.addColorStop(0, '#00000000'); tg.addColorStop(0.45, colores.q); tg.addColorStop(1, colores.q);
  ctx.save(); rect(ctx, cx, cy, cw, ch, 32); ctx.clip(); ctx.fillStyle = tg; ctx.fillRect(cx, cy + ch * 0.7, cw, ch * 0.3);
  ctx.fillStyle = '#00000030'; ctx.fillRect(cx, cy + ch * 0.82, cw, ch * 0.18); ctx.restore();
  if (iProta) {                                                               // el protagonista se sale del marco por arriba
    const hp = ch * 0.94; const wp = iProta.width * hp / iProta.height;
    ctx.save(); ctx.shadowColor = '#0003'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 12;
    ctx.drawImage(iProta, W / 2 - wp / 2, cy + ch * 0.86 - hp, wp, hp); ctx.restore();
  }
  ctx.fillStyle = txt; ctx.textBaseline = 'alphabetic';
  ctx.font = `800 70px ${FUENTE}`; ctx.fillText(L.titulo, cx + 28, cy + ch - 62);
  const wc = ctx.measureText(L.titulo).width;
  ctx.font = `700 30px ${FUENTE}`; ctx.fillText(L.jung, cx + 28 + wc + 12, cy + ch - 62);
  ctx.font = `600 27px ${FUENTE}`; ctx.fillText(L.subtipo ? `${L.apodo} · ${L.subtipo}` : L.apodo, cx + 28, cy + ch - 24);

  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  ctx.font = `800 170px ${FUENTE}`; ctx.fillText(L.titulo, 60, 925);
  const wT = ctx.measureText(L.titulo).width;
  ctx.font = `800 54px ${FUENTE}`;
  const wJ = ctx.measureText(L.jung).width + 44;
  ctx.fillStyle = '#ffffff30'; rect(ctx, 60 + wT + 26, 815, wJ, 84, 22); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(L.jung, 60 + wT + 48, 875);
  ctx.font = `600 62px ${FUENTE}`; ctx.fillText(L.apodo, 60, 1000);
  ctx.font = `500 40px ${FUENTE}`; ctx.fillStyle = '#ffffffcc'; ctx.fillText(L.quadra, 60, 1052);

  ctx.font = `700 44px ${FUENTE}`;
  L.top.forEach((t, i) => {
    const y = 1122 + i * 52;
    ctx.fillStyle = '#fff'; ctx.fillText(`${t.pct}  ${t.etiqueta}`, 60, y);
    ctx.fillStyle = '#ffffffaa'; ctx.font = `500 34px ${FUENTE}`; ctx.fillText(t.jung, 60 + 330, y); ctx.font = `700 44px ${FUENTE}`;
  });
  ctx.font = `500 28px ${FUENTE}`; ctx.fillStyle = '#ffffffcc';
  lineasCredito(L.credito).forEach((l, i) => ctx.fillText(l, 60, H - 62 + i * 34));
  return c;
}
export const canvasABlob = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/png'));
