// OS VEÍCULOS E AS PESSOAS DO VISOR 3D (js/modelo3d/vida.js)
//
// O que este teste segura, no visor de verdade:
//  · a camada ilustrativa entra inteira e barata (uma chamada por tipo, dois níveis);
//  · perto da câmera a malha cheia, longe a leve, e a soma é sempre a frota toda;
//  · ninguém em cima de ninguém, nem parado nem com o trânsito andando;
//  · o trânsito só anda na apresentação, e no fim tudo volta ao lugar, com sombra.
// Como rodar:  node tests/modelo3d-vida.ui.test.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), TIPOS = { html: 'text/html', js: 'text/javascript', json: 'application/json' };
let falhas = 0;
const ok = (n, c, x) => { if (c) console.log('  ✓ ' + n); else { falhas++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + x : '')); } };
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); s.end(d || ''); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } }); const erros = []; p.on('pageerror', e => erros.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && /shader|program/i.test(m.text())) erros.push(m.text().slice(0, 200)); });
  await p.addInitScript(() => { window.__pause = true; });
  await p.goto('http://localhost:' + srv.address().port + '/modelo3d.html?obra=teotonio&q=leve');
  await p.waitForFunction(() => window.__allTiles && window.__edifDone, null, { timeout: 120000 });
  const r = await p.evaluate(() => {
    const G = window.__vida, D = { hatch: [3.98, 1.74], sedan: [4.48, 1.79], suv: [4.42, 1.84], pickup: [5.24, 1.86], van: [5.05, 1.96], caminhao: [6.3, 2.2], moto: [1.95, .8], onibus: [12.6, 2.54], articulado: [18.5, 2.54] };
    const caixa = q => { const e = q.m.elements, l = Math.hypot(e[8], e[9], e[10]) || 1; return { x: q.x, z: q.z, u: [e[8] / l, e[10] / l], l, d: D[q.t] }; };
    const batidas = () => { const P = G.veic.map(caixa).filter(c => c.l > .9); let n = 0; for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) { const a = P[i], c = P[j], dx = c.x - a.x, dz = c.z - a.z; if (dx * dx + dz * dz > 360) continue; const pr = (q, x, z) => q.d[0] / 2 * Math.abs(q.u[0] * x + q.u[1] * z) + q.d[1] / 2 * Math.abs(-q.u[1] * x + q.u[0] * z); if ([a.u, [-a.u[1], a.u[0]], c.u, [-c.u[1], c.u[0]]].every(([x, z]) => Math.abs(dx * x + dz * z) < pr(a, x, z) + pr(c, x, z))) n++; } return n; };
    const atrop = () => { let n = 0; const P = G.veic.map(caixa).filter(c => c.l > .9); for (const g of G.pes) for (const c of P) { const dx = g.x - c.x, dz = g.z - c.z; if (Math.abs(dx * c.u[0] + dz * c.u[1]) < c.d[0] / 2 && Math.abs(-dx * c.u[1] + dz * c.u[0]) < c.d[1] / 2) n++; } return n; };
    const soma = () => G.grupos.every(g => g.im[0].count + g.im[1].count === g.it.length), tri = () => G.grupos.reduce((s, g) => s + g.im.reduce((t, im) => t + im.count * im.geometry.index.count / 3, 0), 0);
    const o = { info: G.info, sombra0: G.grupos.every(g => g.im.every(i => i.castShadow)) };
    window.__goto([-71, -672, 334], [-60, -200, 0]); window.__rdo.quadro(); G.dividir(window.__dbg.camera); o.longe = { tri: tri(), soma: soma(), vis: G.malhas.filter(m => m.visible).length, perto: G.grupos.reduce((s, g) => s + g.im[0].count, 0) };
    window.__goto([-3, -2, 5.4], [-6, 9.6, 4.6]); G.dividir(window.__dbg.camera); window.__rdo.quadro(); o.perto = { soma: soma(), n: G.grupos.reduce((s, g) => s + g.im[0].count, 0) };
    o.b0 = batidas(); o.a0 = atrop(); const antes = G.veic.map(q => [q.x, q.y, q.z].join()).join('|'); let bt = 0, at = 0, salto = 0, ant = null;
    for (let t = 0; t < 80; t += 1) { G.andar(t); bt += batidas(); at += atrop(); }
    G.andar(10); ant = G.veic.map(q => [q.x, q.z, Math.hypot(q.m.elements[8], q.m.elements[10])]); G.andar(10.1); G.veic.forEach((q, i) => { if (ant[i][2] > .9) salto = Math.max(salto, Math.hypot(q.x - ant[i][0], q.z - ant[i][1])); });
    o.anda = { bt, at, salto, sol: G.grupos.some(g => !g.gente && g.im.some(i => i.castShadow)) }; G.dividir(window.__dbg.camera); window.__rdo.quadro(); G.parar();
    o.volta = G.veic.map(q => [q.x, q.y, q.z].join()).join('|') === antes; o.sombra1 = G.grupos.every(g => g.im.every(i => i.castShadow)); return o; });
  ok('a frota e as pessoas entraram', r.info.veiculos > 90 && r.info.pessoas > 35, JSON.stringify(r.info));
  ok('vista geral: ninguém na malha cheia, até 150 mil triângulos e 40 chamadas', r.longe.perto === 0 && r.longe.tri < 150e3 && r.longe.vis <= 40 && r.longe.soma, JSON.stringify(r.longe));
  ok('perto: quem está ao lado ganha a malha cheia, e ninguém some', r.perto.n > 3 && r.perto.soma, JSON.stringify(r.perto));
  ok('parados, ninguém em cima de ninguém', r.b0 === 0 && r.a0 === 0, r.b0 + ' / ' + r.a0);
  ok('andando, ninguém bate nem atropela, e ninguém salta', r.anda.bt === 0 && r.anda.at === 0 && r.anda.salto < 1.6, JSON.stringify(r.anda));
  ok('andando, a sombra parada do sol sai do chão', r.sombra0 && !r.anda.sol);
  ok('no fim, todos voltam ao lugar, com sombra', r.volta && r.sombra1);
  ok('sem erro de página nem de shader', !erros.length, erros.join(' | '));
  await b.close(); srv.close(); console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTUDO CERTO'); process.exit(falhas ? 1 : 0);
})();
