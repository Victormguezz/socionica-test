const { chromium } = require('/tmp/pwtest/node_modules/playwright');
const fs = require('fs'); const path = require('path');
const ROOT = '/home/claude/proyectos/socionica-test';
const banco = JSON.parse(fs.readFileSync(ROOT + '/data/preguntas.json', 'utf8')); const lista = Array.isArray(banco) ? banco : banco.preguntas;
const objetivo = new Map();
for (const t of ['EIE', 'IEI', 'LSI', 'SLE']) for (const n of ['07', '08', '04']) { const q = lista.find((x) => x.id === `E-${t}-${n}`); if (q) objetivo.set(q.texto.slice(0, 60), `${t}-${n}`); }
(async () => {
  fs.mkdirSync('/tmp/shots', { recursive: true });
  const b = await chromium.launch(); const visto = new Set(); let overflow = 0;
  for (let intento = 0; intento < 14 && visto.size < 6; intento++) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });
    const p = await c.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(e.message));
    await p.route('http://127.0.0.1:8099/**', async (r) => {
      let u = new URL(r.request().url()).pathname; if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, decodeURIComponent(u)); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      const t = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2' };
      r.fulfill({ status: 200, contentType: t[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await p.goto('http://127.0.0.1:8099/'); await p.waitForSelector('#empezar'); await p.click('#empezar');
    for (let paso = 0; paso < 70; paso++) {
      if (await p.$('#seguir')) { await p.click('#seguir'); await p.waitForTimeout(80); continue; }
      if (!(await p.$('.opcion'))) break;
      const h = ((await p.textContent('.pregunta h2')) || '').trim();
      const clave = [...objetivo.keys()].find((k) => h.startsWith(k.slice(0, 40)));
      if (clave && !visto.has(objetivo.get(clave))) {
        visto.add(objetivo.get(clave));
        const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, cortadas: [...document.querySelectorAll('.opcion')].filter((e) => e.scrollWidth > e.clientWidth + 1).length }));
        if (m.sw > m.iw || m.cortadas) overflow++;
        await p.screenshot({ path: `/tmp/shots/delta-${objetivo.get(clave)}.png`, fullPage: true });
      }
      try { const o = await p.$$('.opcion'); await o[Math.floor(Math.random() * o.length)].click({ timeout: 3000 }); } catch (e) {} await p.waitForTimeout(280);
    }
    if (err.length) console.log('errores', err);
    await c.close();
  }
  console.log('preguntas Gamma vistas:', [...visto].join(', '), '| con desbordes/cortes:', overflow);
  await b.close();
})();
