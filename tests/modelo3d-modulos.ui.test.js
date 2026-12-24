// O ENCAIXE DOS MÓDULOS DE FORA NO VISOR 3D (js/modelo3d/modulos.js)
//
// A escola em 4D e o entorno medido entram no visor por modulos.json, cada um
// no seu arquivo. O que este teste segura, com um módulo de mentira:
//  · a camada declarada aparece no painel, e o módulo só abre perto da caixa;
//  · ele recebe a data, responde ao toque e entra na busca;
//  · longe, sai da cena sem deixar nada no toque nem na busca, e volta;
//  · módulo que quebra não derruba a avenida;
//  · obra sem módulos abre igual.
// Como rodar:  node tests/modelo3d-modulos.ui.test.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const TIPOS = { html: 'text/html', js: 'text/javascript', json: 'application/json' };
let falhas = 0;
const ok = (n, c, x) => { if (c) console.log('  ✓ ' + n); else { falhas++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + x : '')); } };
const MODS = [
  { id: 'prova', arquivo: 'js/modelo3d/prova.js', caixa: [-10, -10, 10, 10], raio: 100, camadas: [{ id: 'prv', code: '4D', name: 'Prova <b>', sw: '#ff0000' }] },
  { id: 'ruim', arquivo: 'js/modelo3d/ruim.js', camadas: [] },
  { id: 'fora', arquivo: '../../fora.js' }, { id: 'pc', arquivo: 'js/modelo3d/pc.js', qualidade: 'alta' }];
const PROVA = `export async function abrir(ctx) {
  const g = new ctx.THREE.Mesh(new ctx.THREE.BoxGeometry(4, 4, 4), new ctx.THREE.MeshBasicMaterial({ color: 0xff0000 }));
  g.position.copy(ctx.V(0, 0, 8)); ctx.por('prv', g, { disc: 'Prova', t: 'Cubo de prova', rows: [], src: 'teste' });
  window.__prova = { datas: [], passos: 0, saiu: 0, gz: ctx.gz(0, 0) };
  return { data: d => window.__prova.datas.push(d), passo: () => { window.__prova.passos++; return false; },
    toque: h => ({ disc: 'Prova', t: 'Tocado', rows: [], src: '' }), descartar: () => { window.__prova.saiu++; } };
}`;
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); s.end(d || ''); }); }).listen(0);
  const base = 'http://localhost:' + srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async mods => {
    const p = await b.newPage({ viewport: { width: 500, height: 400 } }); p.erros = []; p.on('pageerror', e => p.erros.push(e.message));
    await p.addInitScript(() => { window.__pause = true; });
    await p.route('**/modulos.json', r => mods ? r.fulfill({ json: mods }) : r.fulfill({ status: 404, body: '' }));
    await p.route('**/js/modelo3d/prova.js*', r => r.fulfill({ contentType: 'text/javascript', body: PROVA }));
    await p.route('**/js/modelo3d/ruim.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'export async function abrir() { throw new Error("quebrei"); }' }));
    await p.goto(base + '/modelo3d.html?obra=teotonio&q=leve');
    await p.waitForFunction(() => window.__allTiles && window.__edifDone, null, { timeout: 90000 }); return p;
  };
  const p = await abrir(MODS);
  const ir = async (a, t) => { await p.evaluate(([a, t]) => { window.__goto(a, t); window.__mods.vigia(performance.now() + 1e6 * (window.__n = (window.__n || 0) + 1)); }, [a, t]); await p.waitForTimeout(300); };
  ok('só entram os módulos válidos deste modo', await p.evaluate(() => window.__mods.lista.map(e => e.def.id).join()) === 'prova,ruim');
  ok('a camada está no painel, como texto', await p.evaluate(() => { const l = document.getElementById('L_prv'); return !!l && !l.parentElement.querySelector('b') && /Prova <b>/.test(l.parentElement.textContent); }));
  await ir([0, -40, 12], [0, 0, 8]);
  ok('a vista de abertura não baixa módulo, mesmo em cima dele', await p.evaluate(() => window.__mods.lista[0].st) === 'fora');
  await ir([-250, -480, 30], [-240, -440, 5]);
  ok('longe da caixa não abre', await p.evaluate(() => window.__mods.lista[0].st) === 'fora' && !(await p.evaluate(() => !!window.__prova)));
  await ir([0, -40, 12], [0, 0, 8]);
  ok('perto, abre', await p.evaluate(() => window.__mods.lista[0].st) === 'dentro');
  ok('a cota do modelo chega ao módulo', await p.evaluate(() => window.__prova.gz > 1 && window.__prova.gz < 8), await p.evaluate(() => window.__prova.gz));
  await p.evaluate(() => window.postMessage({ m3d: 1, tipo: 'execucao', faixas: [], data: '2026-12-10' }, location.origin)); await p.waitForTimeout(300);
  ok('a data da linha do tempo chega (e a primeira é null)', await p.evaluate(() => JSON.stringify(window.__prova.datas)) === '[null,"2026-12-10"]', await p.evaluate(() => JSON.stringify(window.__prova.datas)));
  await p.evaluate(() => { window.__pause = false; window.__invalidar(3); }); await p.waitForTimeout(1500);
  ok('o passo roda antes do quadro', await p.evaluate(() => window.__prova.passos) > 0);
  await p.mouse.move(250, 200); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(600);
  ok('o toque abre a ficha que o módulo deu', /Tocado/.test(await p.evaluate(() => document.getElementById('info').textContent)), await p.evaluate(() => document.getElementById('info').textContent.slice(0, 80)));
  const busca = async () => { await p.evaluate(() => { const i = document.getElementById('sQ'); i.value = 'cubo de prova'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(400); return p.evaluate(() => /Cubo de prova/.test(document.getElementById('results').textContent)); };
  ok('…e está na busca', await busca());
  await p.evaluate(() => { window.__pause = true; }); await ir([-250, -480, 30], [-240, -440, 5]);
  ok('longe, sai da cena e avisa o módulo', await p.evaluate(() => window.__mods.lista[0].st === 'fora' && window.__prova.saiu === 1));
  ok('…e some da busca', !(await busca()));
  await ir([0, -40, 12], [0, 0, 8]);
  ok('perto de novo, volta', await p.evaluate(() => window.__mods.lista[0].st) === 'dentro');
  ok('o módulo que quebra não derruba o visor', p.erros.length === 0 && await p.evaluate(() => window.__mods.lista[1].falhas > 0), p.erros.join());
  await p.close();
  const p2 = await abrir(null);
  ok('obra sem modulos.json abre igual', p2.erros.length === 0 && await p2.evaluate(() => window.__mods.lista.length === 0));
  await b.close(); srv.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
