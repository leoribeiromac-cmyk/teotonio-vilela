// OS VEÍCULOS E AS PESSOAS DO VISOR 3D (js/modelo3d/vida.js)
//
// O que este teste segura, no visor de verdade:
//  · a camada ilustrativa entra inteira e barata (uma chamada por tipo, dois níveis);
//  · perto da câmera a malha cheia, longe a leve, e a soma é sempre a frota toda;
//  · ninguém em cima de ninguém, nem parado nem com o trânsito andando;
//  · pausar congela todos onde estão, com a sombra de volta.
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
  const r = await p.evaluate(async () => {
    const { LANC } = await import('./js/modelo3d/vida.js'), G = window.__vida, cam = window.__dbg.camera, Q = () => { G.dividir(cam); window.__rdo.quadro(); };
    const caixa = q => { const e = q.m.elements, l = Math.hypot(e[8], e[9], e[10]) || 1; return { x: q.x, z: q.z, u: [e[8] / l, e[10] / l], l, d: LANC[q.t] }; };
    const batidas = () => { const P = G.veic.map(caixa).filter(c => c.l > .9); let n = 0; for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) { const a = P[i], c = P[j], dx = c.x - a.x, dz = c.z - a.z; if (dx * dx + dz * dz > 360) continue; const pr = (q, x, z) => q.d[0] / 2 * Math.abs(q.u[0] * x + q.u[1] * z) + q.d[1] / 2 * Math.abs(-q.u[1] * x + q.u[0] * z); if ([a.u, [-a.u[1], a.u[0]], c.u, [-c.u[1], c.u[0]]].every(([x, z]) => Math.abs(dx * x + dz * z) < pr(a, x, z) + pr(c, x, z))) n++; } return n; };
    const atrop = () => { let n = 0; const P = G.veic.map(caixa).filter(c => c.l > .9); for (const g of G.pes) for (const c of P) { const dx = g.x - c.x, dz = g.z - c.z; if (Math.abs(dx * c.u[0] + dz * c.u[1]) < c.d[0] / 2 && Math.abs(-dx * c.u[1] + dz * c.u[0]) < c.d[1] / 2) n++; } return n; };
    const conta = g => g.im.reduce((s, im) => s + im.count, 0), carros = G.grupos.filter(g => !g.gente), gente = G.grupos.filter(g => g.gente);
    const tri = () => G.grupos.reduce((s, g) => s + g.im.reduce((t, im) => t + im.count * im.geometry.index.count / 3, 0), 0), cheia = () => G.grupos.reduce((s, g) => s + g.im[0].count, 0);
    const sombra = () => carros.every(g => g.im.every(i => i.castShadow)), carro = () => carros.reduce((s, g) => s + conta(g), 0);
    const o = { v: G.info.veiculos, g: G.info.pessoas(), sombra0: sombra() };
    window.__goto([-71, -672, 334], [-60, -200, 0]); Q(); o.longe = { tri: tri(), vis: G.malhas.filter(m => m.visible && m.count).length, perto: cheia(), carros: carro(), gente: gente.reduce((s, g) => s + conta(g), 0) };
    window.__goto([-3, -2, 5.4], [-6, 9.6, 4.6]); Q(); o.perto = { n: cheia(), carros: carro(), frota: carros.reduce((s, g) => s + g.it.length, 0), dobro: G.grupos.some(g => conta(g) > g.it.length) };
    o.b0 = batidas(); o.a0 = atrop(); let bt = 0, at = 0, salto = 0; const de = G.veic.map(q => [q.x, q.z]);
    for (let t = 0; t < 640; t++) { const ant = t % 8 ? null : G.veic.map(q => [q.x, q.z, caixa(q).l]); G.andar(.125); if (ant) { bt += batidas(); at += atrop(); G.veic.forEach((q, i) => { if (ant[i][2] > .9 && caixa(q).l > .9) salto = Math.max(salto, Math.hypot(q.x - ant[i][0], q.z - ant[i][1])); }); } }
    o.anda = { bt, at, salto, foi: G.veic.filter((q, i) => Math.hypot(q.x - de[i][0], q.z - de[i][1]) > 5).length, sol: !sombra() }; Q();
    const fim = () => G.veic.map(q => [q.x, q.y, q.z].join()).join('|'), era = fim(); o.parou = G.pousar() && !G.pousar(); Q(); o.fica = fim() === era; o.sombra1 = sombra(); return o; });
  const T = JSON.stringify;
  ok('a frota e as pessoas entraram', r.v > 90 && r.g > 35, T(r));
  ok('vista geral: ninguém na malha cheia, até 150 mil triângulos e 40 chamadas, e a gente some ao longe', r.longe.perto === 0 && r.longe.tri < 150e3 && r.longe.vis <= 40 && r.longe.gente === 0, T(r.longe));
  ok('perto: quem está ao lado ganha a malha cheia, e ninguém aparece duas vezes', r.perto.n > 3 && !r.perto.dobro && r.perto.carros > r.perto.frota * .5, T(r.perto));
  ok('parados, ninguém em cima de ninguém', r.b0 === 0 && r.a0 === 0, r.b0 + ' / ' + r.a0);
  ok('andando, ninguém bate nem atropela, e ninguém salta', r.anda.foi > 20 && r.anda.bt === 0 && r.anda.at === 0 && r.anda.salto < 3, T(r.anda));
  ok('andando, a sombra parada do sol sai do chão', r.sombra0 && r.anda.sol);
  ok('ao pausar, todos ficam onde estão, com a sombra de volta', r.parou && r.fica && r.sombra1, T([r.parou, r.fica, r.sombra1]));
  ok('sem erro de página nem de shader', !erros.length, erros.join(' | '));
  await b.close(); srv.close(); console.log(falhas ? '\n' + falhas + ' FALHA(S)' : '\nTUDO CERTO'); process.exit(falhas ? 1 : 0);
})();
