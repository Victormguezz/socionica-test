// Genera maquetas/resultado-16.html (galería de las 32 variantes). Uso: node tools/maqueta-resultados.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { construirModelo } from '../js/model.js';
import { BUSTO_PORTADA } from '../js/avatars.js';
const raiz = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const modelo = construirModelo(JSON.parse(readFileSync(`${raiz}/data/tipos.json`, 'utf8')));
const COL = { Alpha: ['#EAC636', '#FBF1C8', '#2E2100'], Beta: ['#C64242', '#F7DADA', '#fff'], Gamma: ['#5A66A2', '#DFE3F4', '#fff'], Delta: ['#3DAA8E', '#D6F0E8', '#0E3A2D'] };
const orden = ['ILE', 'SEI', 'ESE', 'LII', 'SLE', 'IEI', 'EIE', 'LSI', 'LIE', 'ILI', 'ESI', 'SEE', 'LSE', 'EII', 'SLI', 'IEE'];
// Ajuste por personaje protagonista: [altura %, bottom %] (por defecto 92 y 14)
const AJUSTE = { 'EII-3': [106, 11] };
// Personaje protagonista del subtipo de función Creativa, elegido por el director (Base = personaje de la portada)
// Excepciones del subtipo Base (por defecto, el personaje de la portada)
const PROTA_BASE = { SLE: 1, IEE: 1 };
const PROTA_CREATIVA = { ILE: 3, SEI: 3, ESE: 1, LII: 3, SLE: 3, IEI: 3, EIE: 3, LSI: 3, LIE: 3, ILI: 3, ESI: 3, SEE: 3, LSE: 2, EII: 2, SLI: 2, IEE: 3 };
const tarjeta = (t, rol) => {
  const [q, qt, txt] = COL[t.quadra];
  const vBase = BUSTO_PORTADA[t.codigo];
  const v = rol === 'base' ? (PROTA_BASE[t.codigo] ?? vBase) : PROTA_CREATIVA[t.codigo];
  const otros = [1, 2, 3].filter((n) => n !== v);
  const f = rol === 'base' ? t.base : t.creativa;
  const d = rol === 'base' ? t.descripcionBase : t.descripcionCreativa;
  const [ah, ab] = AJUSTE[`${t.codigo}-${v}`] || [92, 14];
  return `<div class="esc" style="--q:${q};--qt:${qt};--txt:${txt}">
  <div class="foco"></div>
  <img class="m1" src="cartas/${t.codigo}-${otros[0]}.webp?v=4" alt="">
  <img class="m2" src="cartas/${t.codigo}-${otros[1]}.webp?v=4" alt="">
  <div class="carta"><div class="marco"></div><div class="tira"></div>
    <img class="prota" style="height:${ah}%;bottom:${ab}%" src="cartas/${t.codigo}-${v}.webp?v=4" alt="">
    <div class="pie"><div class="cod">${t.codigo}-${f} <small>${t.jung}</small></div><div class="sub">${t.apodo} · ${d.nombre}</div></div>
  </div>
  <p class="etq">${t.quadra} · ${t.codigo}-${f} · personaje ${v}</p>
</div>`;
};
const tipos = orden.map((c) => modelo.tipos[modelo.indice[c]]);
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Resultado de las 32 variantes (maqueta)</title>
<style>
@font-face { font-family: "Bricolage Grotesque"; src: url(../assets/fonts/bricolage-latin.woff2) format("woff2"); font-weight: 400 800; }
* { box-sizing: border-box; } body { margin: 0; font-family: "Bricolage Grotesque", system-ui, sans-serif; color: #1B1830; background: #E4E6F2; }
h1, p { margin: 0; } img { display: block; max-width: none; }
header { max-width: 1500px; margin: 0 auto; padding: 24px 20px 6px; } header h1 { font-size: 1.6rem; } header p { color: #55527a; margin-top: 4px; max-width: 75ch; }
.rej { max-width: 1500px; margin: 0 auto; padding: 16px 20px 50px; display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 22px; }
.esc { position: relative; overflow: hidden; border-radius: 26px; height: 560px; display: grid; place-items: start center; background: radial-gradient(80% 70% at 50% 100%, #fff, var(--qt)); isolation: isolate; }
.foco { position: absolute; left: 50%; top: 0; width: 120%; height: 100%; transform: translateX(-50%); clip-path: polygon(38% 0, 62% 0, 100% 100%, 0 100%); background: linear-gradient(180deg, #fff9, #fff0 80%); }
.carta { position: relative; width: 250px; margin-top: 22px; aspect-ratio: 5 / 7; border-radius: 20px; background: linear-gradient(160deg, var(--q), color-mix(in srgb, var(--q) 70%, #000)); box-shadow: 0 26px 40px -16px #0008, 0 3px 8px #0004; z-index: 3; }
.marco { position: absolute; inset: 12px; border-radius: 12px; background: radial-gradient(110% 80% at 50% 100%, #fff, var(--qt)); box-shadow: inset 0 0 0 3px #0002; }
.tira { position: absolute; left: 0; right: 0; bottom: 0; height: 30%; background: linear-gradient(0deg, color-mix(in srgb, var(--q) 90%, #000) 55%, transparent); border-radius: 0 0 20px 20px; z-index: 2; }
.prota { position: absolute; left: 50%; bottom: 14%; height: 92%; width: auto; transform: translateX(-50%); z-index: 4; filter: drop-shadow(0 8px 10px #0003); }
.pie { position: absolute; left: 0; right: 0; bottom: 0; padding: 0 14px 14px; z-index: 5; color: var(--txt); }
.cod { font-size: 1.9rem; font-weight: 800; letter-spacing: -.03em; line-height: 1; display: flex; align-items: baseline; gap: 7px; } .cod small { font-size: .8rem; font-weight: 700; }
.sub { font-size: .8rem; font-weight: 600; }
.m1, .m2 { position: absolute; bottom: 6px; height: 175px; width: auto; z-index: 1; filter: drop-shadow(0 8px 8px #0003); }
.m1 { left: 18px; transform: rotate(-4deg); } .m2 { right: 18px; transform: rotate(4deg); }
.etq { position: absolute; z-index: 6; left: 12px; top: 8px; font-size: .72rem; font-weight: 700; opacity: .6; }
</style></head><body>
<header><h1>Resultado de las 32 variantes</h1>
<p>Maqueta de diseño, no es la app. Cada tipo tiene dos tarjetas, una por subtipo (por ejemplo ESI-Fi y ESI-Se), con su código, su nombre y su protagonista. El subtipo Base lleva el personaje de la portada y el Creativo, el que has señalado. Los otros dos decoran la escena.</p></header>
<div class="rej">
${tipos.flatMap((t) => [tarjeta(t, 'base'), tarjeta(t, 'creativa')]).join('\n')}
</div></body></html>`;
writeFileSync(`${raiz}/maquetas/resultado-16.html`, html);
console.log('ok', tipos.length);
