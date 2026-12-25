#!/usr/bin/env node
/* Refaz as imagens da ABERTURA do visor 3D e as miniaturas da barra de vistas.

   Uso:   node ferramentas/modelo3d-capas.mjs modelo3d/teotonio [capas|vistas]
          (sem o segundo argumento faz tudo; precisa do playwright, com o Chromium dele)
          python3 ferramentas/modelo3d-listar.py modelo3d/teotonio      (depois)

   Sai em <modelo>/capa/:
     geral-r.webp   a primeira vista na tela em pé       (até 110 KB)
     geral-d.webp   a primeira vista na tela deitada     (até 100 KB)
     vistas.webp    as miniaturas, uma tira só           (até 40 KB)
     vistas.json    a ordem e o nome de cada uma         (a barra nasce dele, antes do three.js)

   RODE SEMPRE QUE A APARÊNCIA DO MODELO OU UMA CÂMERA (LUZ.VISTAS) MUDAR: a imagem é trocada pelo 3D
   na mesma câmera, e imagem velha vira um pulo na abertura. O nome dos arquivos não muda: suba o
   VERSAO_MODELO3D do sw.js.

   As imagens saem da PRÓPRIA página do visor, servida daqui do repositório: sem as fotos da obra, que
   não moram nele. Num computador sem placa de vídeo leva de 3 a 8 minutos. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium, devices } = createRequire(process.env.PLAYWRIGHT_DE || import.meta.url)('playwright');
const pasta = (process.argv[2] || 'modelo3d/teotonio').replace(/\/+$/, ''), so = process.argv[3] || '', obra = path.basename(pasta), sai = path.join(RAIZ, pasta, 'capa');
fs.mkdirSync(sai, { recursive: true });
const TIPO = { html: 'text/html;charset=utf-8', js: 'text/javascript', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, s) => { const f = path.join(RAIZ, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, d) => { s.writeHead(e || !f.startsWith(RAIZ) ? 404 : 200, { 'content-type': TIPO[f.split('.').pop()] || 'application/octet-stream' }); s.end(e ? '' : d); }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/modelo3d.html?obra=${obra}&capa=0`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cel = { ...devices['Pixel 7'] }; delete cel.defaultBrowserType;

async function abrir(w, h, q, dpr) {
  const c = await b.newContext({ ...(q === 'leve' ? cel : {}), viewport: { width: w, height: h }, screen: { width: Math.max(w, 700), height: Math.max(h, 700) }, deviceScaleFactor: dpr }), p = await c.newPage();
  p.on('pageerror', e => console.error('erro na página:', e.message));
  await p.addInitScript(() => { window.__pause = true; });          // nada de quadro enquanto os trechos chegam: em software, cada um custa um segundo
  await p.goto(base + '&q=' + q); await p.waitForFunction(() => window.__allTiles && (window.__edifDone || window.__hqDone), null, { timeout: 280000, polling: 500 });
  await p.evaluate(() => { window.__pause = false; window.__invalidar(3); });
  await p.waitForFunction(() => window.__aberto === 'inteiro' || performance.now() > 1.2e5 && window.__aberto, null, { timeout: 200000, polling: 500 });
  // o levantamento chega em partes (sul, norte1, norte2): a imagem espera a avenida inteira
  await p.evaluate(async () => { const g = window.__dbg.GRP.med && window.__dbg.GRP.med.children.find(o => o.userData.api && o.userData.api.regioes); if (!g) return; const a = g.userData.api; await a.tudoPronto; for (const r of a.regioes) await a.trazer(r.nome); }).catch(e => console.error('entorno:', e.message));
  // e o bairro do fundo, que só começa a subir depois dela (o aviso da tela troca de texto quando ele entra)
  if (await p.evaluate(() => !!(window.__dbg.GRP.med && window.__dbg.GRP.med.children.length))) await p.waitForFunction(() => /^Fundo/.test(document.getElementById('ilusAviso').textContent), null, { timeout: 120000, polling: 500 }).catch(() => console.error('AVISO: a imagem saiu sem o bairro do fundo'));
  await espera(p); return p;
}
const espera = (p, ms = 1500) => p.evaluate(ms => new Promise(r => { const t = performance.now(), f = () => { if (performance.now() - t < ms || window.__rdo.voando) return setTimeout(f, 100); window.__invalidar(3); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))); }; f(); }), ms);
// o canvas do 3D, reduzido para w × h e comprimido até caber em kb
const foto = (p, w, h, kb) => p.evaluate(([w, h, kb]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(window.__dbg.renderer.domElement, 0, 0, w, h);
  for (let q = .86; ; q -= .03) { const u = c.toDataURL('image/webp', q); if (!kb || u.length * .75 <= kb * 1024 || q < .2) return [u, q]; } }, [w, h, kb]);
const grava = (n, [u, q]) => { const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(sai, n), d); console.log(`${n}  ${(d.length / 1024).toFixed(1)} KB  (qualidade ${q.toFixed(2)})`); };

if (!so || so === 'capas') {
  // em pé: a proporção mais larga que ainda conta como "em pé" (a tela mostra a altura toda e corta dos lados)
  let p = await abrir(676, 800, 'leve', 1.5); grava('geral-r.webp', await foto(p, 760, 900, 110)); await p.context().close();
  p = await abrir(1500, 680, 'leve', 1); grava('geral-d.webp', await foto(p, 1200, 544, 100)); await p.context().close();
}
if (!so || so === 'vistas') {
  const L = 192, A = 112, p = await abrir(L * 2, A * 2, 'leve', 1.5), T = [];
  const v = await p.evaluate(() => [...document.querySelectorAll('#views .chip[data-view]')].map(b => [b.dataset.view, b.textContent, b.title]));
  for (const x of v) { await p.evaluate(k => document.querySelector(`#views .chip[data-view="${k}"]`).click(), x[0]); await espera(p, 1300); T.push((await foto(p, L, A))[0]); }
  let mods = []; try { mods = JSON.parse(fs.readFileSync(path.join(RAIZ, pasta, 'modulos.json'), 'utf8')).filter(m => m.botao); } catch { }
  for (const m of mods) {
    await p.evaluate(() => document.querySelector('#views .chip[data-view=geral]').click()); await espera(p, 1300);
    await p.evaluate(([a, c]) => window.__goto(a, c), [m.botao.posEmPe || m.botao.pos, m.botao.alvoEmPe || m.botao.alvo]); await p.waitForFunction(i => window.__mods.lista.find(e => e.def.id === i).st === 'dentro', m.id, { timeout: 60000 }).catch(() => { }); await espera(p, 2500);
    v.splice(1, 0, ['mod:' + m.id, m.botao.nome, m.botao.nome]); T.splice(1, 0, (await foto(p, L, A))[0]);
  }
  grava('vistas.webp', await p.evaluate(async ([T, L, A]) => { const c = document.createElement('canvas'); c.width = L * T.length; c.height = A; const g = c.getContext('2d');
    for (let i = 0; i < T.length; i++) { const m = new Image(); m.src = T[i]; await m.decode(); g.drawImage(m, i * L, 0); }
    for (let q = .8; ; q -= .03) { const u = c.toDataURL('image/webp', q); if (u.length * .75 <= 40 * 1024 || q < .2) return [u, q]; } }, [T, L, A]));
  fs.writeFileSync(path.join(sai, 'vistas.json'), JSON.stringify({ v }) + '\n'); console.log('vistas.json ', v.map(x => x[0]).join(' '));
}
await b.close(); srv.close();
