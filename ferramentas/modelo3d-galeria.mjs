#!/usr/bin/env node
/* Refaz a galeria "Imagens do modelo" do visor 3D (modelo3d/<obra>/renders/), a partir do PRÓPRIO modelo no modo Alta.

   Uso:   node ferramentas/modelo3d-galeria.mjs modelo3d/teotonio [nome|titulos]
          (sem o segundo argumento faz todas; "03_ciclovia" faz só ela; "titulos" só escreve títulos e descrições no index.json)
          python3 ferramentas/modelo3d-listar.py modelo3d/teotonio      (depois)

   Nenhuma foto e nenhum serviço de fora: é a página do visor, servida daqui, com a câmera e a hora abaixo.
   O nome dos arquivos não muda e cada um tem um teto de peso (o da imagem que substituiu). Precisa do playwright. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pasta = (process.argv[2] || 'modelo3d/teotonio').replace(/\/+$/, ''), so = process.argv[3] || '', obra = path.basename(pasta), sai = path.join(RAIZ, pasta, 'renders');
const FIM = 'imagem tirada do modelo 3D; carros, pessoas, céu e o bairro ao fundo são ilustrativos';
// pos e alvo em coordenadas do modelo [x leste, y norte, z]; hora e mês do sol; kb: teto do arquivo
const GAL = {
  teotonio: [
    { n: '01_esquina', kb: 256, t: 'Esquina da Av. Hermógenes de Freitas Leitão Filho', d: 'Da travessia, começo da manhã', pos: [-15.5, -24, 5.9], alvo: [8, 16, 4.9], fov: 52, hora: 7.5, mes: 2 },
    { n: '02_avenida', kb: 190, t: 'A avenida ao anoitecer', d: 'Pista PD na chegada ao cruzamento, com os postes do projeto acesos', pos: [-33, -49, 9.5], alvo: [6, 8, 5.6], fov: 50, hora: 18.4, mes: 2 },
    { n: '03_ciclovia', kb: 214, t: 'Canteiro central e ciclovia', d: 'De dentro da ciclovia, junto ao Muro E, meio da tarde', pos: [36.2, 61.4, 8.1], alvo: [49, 82.6, 6.5], fov: 55, hora: 15.5, mes: 2 },
    { n: '05_drone', kb: 160, t: 'Vista aérea do trecho central', d: 'Cerca de 50 m de altura, pôr do sol de dezembro', pos: [136, 178, 44], alvo: [4, 84, 9], fov: 50, hora: 18.5, mes: 11 },
    { n: '06_motorista', kb: 230, t: 'Vista do motorista', d: 'Pista PD chegando ao cruzamento, fim de tarde', pos: [-31, -46, 4.6], alvo: [6, 8, 4.4], fov: 50, hora: 17, mes: 2 },
    { n: '07_muro', kb: 240, t: 'Muro E', d: 'Muro de arrimo entre as pistas, visto do alto, de manhã', pos: [25, 44, 12.5], alvo: [52, 84, 6.5], fov: 50, hora: 9, mes: 2 },
  ],
}[obra] || [];
if (so === 'titulos') {
  const f = path.join(RAIZ, pasta, 'index.json'), M = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const g of GAL) { const r = (M.renders || []).find(r => r.f === `renders/${g.n}.webp`); if (r) { r.t = g.t; r.d = `${g.d} · ${FIM}`; } }
  fs.writeFileSync(f, JSON.stringify(M)); console.log('títulos escritos em', f); process.exit(0);
}
const { chromium } = createRequire(process.env.PLAYWRIGHT_DE || import.meta.url)('playwright');
const TIPO = { html: 'text/html;charset=utf-8', js: 'text/javascript', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, s) => { const f = path.join(RAIZ, path.normalize(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (e, d) => { s.writeHead(e || !f.startsWith(RAIZ) ? 404 : 200, { 'content-type': TIPO[f.split('.').pop()] || 'application/octet-stream' }); s.end(e ? '' : d); }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage(); p.setDefaultTimeout(600000);
p.on('pageerror', e => console.error('erro na página:', e.message)); await p.addInitScript(() => { window.__pause = true; });
await p.goto(`http://127.0.0.1:${srv.address().port}/modelo3d.html?obra=${obra}&capa=0&q=${process.env.Q || 'alta'}`);
await p.waitForFunction(() => window.__allTiles && (window.__edifDone || window.__hqDone), null, { polling: 500 });
for (const g of GAL) { if (so && so !== g.n) continue;
  await p.evaluate(g => { const D = window.__dbg; D.GRP.est.visible = false; D.camera.fov = g.fov; D.camera.updateProjectionMatrix(); document.getElementById('sunM').value = g.mes; window.__goto(g.pos, g.alvo); D.setSun(true, null, null); const s = document.getElementById('sunH'); s.value = g.hora; s.step = '0.05'; s.value = g.hora; s.dispatchEvent(new Event('change')); window.__pause = false; window.__invalidar(4); }, g);
  await p.waitForTimeout(process.env.ESPERA || 9000);   // o que só desce de perto chega aqui
  const [cheia, mini] = await p.evaluate(kb => new Promise(r => { window.__invalidar(4); let k = 0; const f = () => { if (k++ < 4) return requestAnimationFrame(f); window.__pause = true;
    const faz = (w, h, kb) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(D.renderer.domElement, 0, 0, w, h); for (let q = .88; ; q -= .03) { const u = c.toDataURL('image/webp', q); if (u.length * .75 <= kb * 1024 || q < .2) return u; } }, D = window.__dbg;
    r([faz(1600, 900, kb), faz(360, 203, 10)]); }; f(); }), g.kb);
  for (const [n, u] of [[g.n, cheia], [g.n + '_min', mini]]) { const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(sai, n + '.webp'), d); console.log(`${n}.webp  ${(d.length / 1024).toFixed(1)} KB`); }
}
await b.close(); srv.close();
