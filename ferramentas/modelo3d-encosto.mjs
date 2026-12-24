/* Onde o chão da escola (modelo3d/<obra>/escola) encosta no chão medido do entorno, os dois têm cotas diferentes: o do projeto
   desce, o medido fica. Este passo mede a cota do entorno em cada ponto da borda e a grava em escola/index.json (`encosto`);
   o visor levanta ali o barranco que fecha o degrau. Rode de novo quando trocar a escola OU o entorno, e depois o listar.py.
   Uso:  node ferramentas/modelo3d-encosto.mjs [obra]                                                                        */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const raiz = path.resolve(new URL('..', import.meta.url).pathname), obra = process.argv[2] || 'teotonio', tipo = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const sv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipo[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(ok => sv.listen(0, ok));
const b = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 500, height: 400 } }); await p.goto(`http://localhost:${sv.address().port}/modelo3d.html?obra=${obra}&q=leve`);
  await p.waitForFunction(() => window.__mods && window.__goto && window.__dbg, null, { timeout: 180000 });
  await p.evaluate(() => { const c = window.__mods.lista.find(e => e.def.id === 'escola').def.caixa, x = (c[0] + c[2]) / 2, y = (c[1] + c[3]) / 2; window.__goto([x - 20, y - 20, 40], [x, y, 5]); window.__mods.vigia(performance.now() + 1e6); });
  await p.waitForFunction(() => window.__mods.lista.every(e => e.st === 'dentro'), null, { timeout: 180000 }); await p.waitForTimeout(8000);
  const r = await p.evaluate(async () => {
    const T3 = window.__dbg.THREE, es = window.__mods.lista.find(e => e.def.id === 'escola').api.escola; await es.mostrarDia(null);
    const C = es.chao, W = C.w, Q = es.mascara.tex.image.data, g = es.grupo, ch = g.getObjectByName('escola_chao'), P = ch.geometry.attributes.position, dx = g.position, G = [], raio = new T3.Raycaster(), baixo = new T3.Vector3(0, -1, 0), i = [], y = [];
    window.__dbg.GRP.med.traverse(o => { if (o.isMesh && (o.userData.chao || o.userData.fundo)) G.push(o); });
    const q = (c, r) => c >= 0 && r >= 0 && c < W && r < C.h && Q[r * W + c] > 0;
    for (let r = 0; r < C.h; r++) for (let c = 0; c < W; c++) { const V = [[0, 0], [-1, 0], [0, -1], [-1, -1]], d = V.filter(([a, b]) => q(c + a, r + b)); if (!d.length || d.length === 4) continue;   // ponto da grade com quadro da escola de um lado só
      const k = r * W + c, fora = V.filter(([a, b]) => !q(c + a, r + b)), sx = fora.reduce((s, v) => s + v[0] + .5, 0) / fora.length, sz = fora.reduce((s, v) => s + v[1] + .5, 0) / fora.length, x = P.getX(k), z = P.getZ(k), y0 = P.getY(k) + dx.y;
      raio.set(new T3.Vector3(x + dx.x + sx * .3, y0 + 30, z + dx.z - sz * .3), baixo); const h = raio.intersectObjects(G, false).map(h => h.point.y).sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0))[0];
      if (h !== undefined && Math.abs(h - y0) < 2.5) { i.push(k); y.push(Math.round((h - dx.y) * 100)); } }
    return { i, y };
  });
  const f = `${raiz}/modelo3d/${obra}/escola/index.json`, J = JSON.parse(fs.readFileSync(f, 'utf8')); J.encosto = r; fs.writeFileSync(f, JSON.stringify(J)); console.log(r.i.length, 'pontos da borda com chão medido ao lado');
} finally { await b.close(); sv.close(); }
