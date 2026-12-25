// O CRONOGRAMA PREVISTO DA ESCOLA (js/modelo3d/escola-prevista.js)
//
// A linha azul do que está PREVISTO não pode ser confundida com a laranja do
// que foi LANÇADO no RDO, nem a imagem dela circular como foto da obra. Aqui:
//  · abre dizendo PREVISTO, baixo, com alvos de toque, e a obra na parte livre;
//  · as datas dos dois cenários; arrastar e tocar na faixa;
//  · nunca junto com a linha do RDO, nos dois sentidos, nem com a apresentação;
//  · fechar (×, Esc, Voltar, camada desligada, sair de perto) devolve tudo;
//  · desistir enquanto carrega; dois toques seguidos no botão;
//  · a imagem capturada e o vídeo trazem PREVISTO e a data.
// O visor é o de verdade, dentro de uma página que só guarda as mensagens; o
// lado do app (tela.js) é o app de verdade com um visor de mentira.
// Como rodar:  node tests/modelo3d-previsto.ui.test.js      (FOTOS=pasta guarda as telas)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), FOTOS = process.env.FOTOS;
const TIPOS = { html: 'text/html', js: 'text/javascript', json: 'application/json', webp: 'image/webp' };
let falhas = 0;
const ok = (n, c, x) => { if (c) console.log('  ✓ ' + n); else { falhas++; console.log('  ✗ ' + n + (x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); } };
const PAI = '<!DOCTYPE html><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><script>window.msgs=[];addEventListener("message",e=>msgs.push(e.data));window.manda=m=>document.querySelector("iframe").contentWindow.postMessage(Object.assign({m3d:1},m),location.origin)</script><iframe src="/modelo3d.html?obra=teotonio&q=leve&embed=1"></iframe>';

async function visor(b, base) {
  const p = await b.newPage({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true, acceptDownloads: true }), erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.addInitScript(() => { window.__pause = true; const f = CanvasRenderingContext2D.prototype.fillText; window.__escrito = []; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__escrito.push(String(t)); return f.call(this, t, ...a); }; });
  await p.route('**/pai.html', r => r.fulfill({ contentType: 'text/html', body: PAI }));
  await p.goto(base + '/pai.html'); const f = p.frames().find(x => /modelo3d\.html/.test(x.url())) || await p.waitForEvent('frameattached');
  await f.waitForFunction(() => window.__allTiles && window.__edifDone, null, { timeout: 90000 });
  const E = (fn, a) => f.evaluate(fn, a), pausa = ms => p.waitForTimeout(ms), msgs = () => p.evaluate(() => msgs.filter(m => m.tipo === 'previsto').map(m => m.on).join());
  const manda = async m => { await p.evaluate(m => manda(m), m); await pausa(150); };
  const foto = async (n, js) => { if (!FOTOS) return; if (js) await E(js); await pausa(1300); await E(() => window.__invalidar(3)); await E(() => window.__rdo.quadro()); await p.screenshot({ path: path.join(FOTOS, 'tela_' + n + '.jpg'), type: 'jpeg', quality: 88 }); };
  const espera = (fn, ms = 40000) => f.waitForFunction(fn, null, { timeout: ms, polling: 50 }).then(() => true, () => false);
  const abre = async () => { await E(() => document.getElementById('modBtn_escola').click()); return espera(() => document.documentElement.classList.contains('prev-on')); };
  const est = () => E(() => { const q = s => document.querySelector('#previsto ' + s), e = window.__mods.lista.find(e => e.def.id === 'escola'), c = window.__dbg.camera, el = document.getElementById('previsto');
    return { on: document.documentElement.classList.contains('prev-on') && !!el && !el.hidden, data: q('.quando strong span')?.textContent, dia: q('p .curto')?.textContent, faz: q('.faz')?.textContent, nota: q('.nota') && !q('.nota').hidden ? q('.nota').textContent : '',
      escola: e.api ? e.api.escola.dia : undefined, st: e.st, deslocada: !!(c.view && c.view.enabled), rdo: window.__dbg.GRP.rdo.visible, fot: window.__dbg.GRP.fot.visible, paineis: document.querySelectorAll('#previsto').length }; });
  // árvores que o previsto tira da frente: quantas peças repetidas estão com tamanho
  // (o tufo de capim fica de fora: nasce em volta da câmera, e a conta mudava só de ela andar)
  // só as árvores: carro e pessoa agora somem ao longe quando a câmera anda, e a conta mudava sem o previsto mexer em nada
  const pecas = () => E(() => { window.__rdo.quadro(); let n = 0; for (const g of ['pai', 'ilus']) window.__dbg.GRP[g].traverse(o => { if (o.isInstancedMesh && !o.userData.tufo && /^folhagem/.test(o.name || o.material.name)) for (let i = 0; i < o.count; i++) { const a = o.instanceMatrix.array, k = i * 16; if (a[k] || a[k + 1] || a[k + 2]) n++; } }); return n; });

  console.log('\n── desistir enquanto carrega ──');
  await E(() => { document.getElementById('modBtn_escola').click(); document.getElementById('modBtn_escola').click(); });
  ok('o botão diz que está carregando', await E(() => /Carregando/.test(document.getElementById('modBtn_escola').textContent)));
  await E(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  ok('a escola termina de carregar', await espera(() => window.__mods.lista.find(e => e.def.id === 'escola').st === 'dentro' && !document.getElementById('modBtn_escola').getAttribute('aria-busy')));
  await E(() => { const e = window.__mods.lista.find(e => e.def.id === 'entorno').def.caixa; window.__mods.vigia(performance.now() + 5e5); window.__goto([e[0] + 60, e[1] + 100, 40], [e[0] + 90, e[1] + 150, 5]); window.__mods.vigia(performance.now() + 1e6); }); await espera(() => window.__mods.lista.every(e => e.st === 'dentro'));   // o entorno também tira árvores: a conta começa com ele na cena
  await E(async () => { let en; window.__dbg.GRP.med.traverse(o => { if (o.userData.api && o.userData.api.tudoPronto) en = en || o.userData.api; }); await en.tudoPronto; for (const r of en.regioes) await en.trazer(r.nome); }); await pausa(1500);   // a segunda etapa e o trecho norte do entorno também tiram peças
  await espera(() => !!window.__fundo && window.__fundoPronto(), 120000).catch(() => { });
  { const f = await E(() => { let velhas = 0; window.__dbg.GRP.med.traverse(o => { if (o.name === 'acabamento/fundo') velhas++; }); return { velhas, casas: window.__fundo && window.__fundo.casas, foto: window.__fundo && window.__fundo.foto }; });
    ok('o bairro do fundo entra lendo a foto, e as casas de reserva saem na hora', f.velhas === 0 && f.casas > 500 && f.foto === true, f); }
  { const f = await E(async () => { const cam = window.__dbg.camera.position.clone(), alvo = window.__dbg.controls.target.clone(); window.__goto([-233, -455, 15], [-206, -425, 9]); let en, M; window.__dbg.GRP.med.traverse(o => { if (o.userData.api && o.userData.api.regioes) en = en || o.userData.api; });
      en.detalhe(window.__dbg.camera, 0); window.__dbg.GRP.med.traverse(o => { if (o.name === 'mata/miuda' && o.visible) M = o; }); M && M.updateWorldMatrix(true, false); const v = new window.__dbg.THREE.Vector3(); let n = 0, pista = 0;
      if (M) for (const C = M.geometry.attributes.iC; n < M.geometry.instanceCount; n++) { v.fromBufferAttribute(C, n).applyMatrix4(M.matrixWorld); if (window.__noProjeto(v.x, v.z)) pista++; } window.__goto([cam.x, -cam.z, cam.y], [alvo.x, -alvo.z, alvo.y]); return { n, pista }; });
    ok('de perto, nenhuma folha da mata medida fica solta sobre a pista de projeto', f.n > 500 && f.pista === 0, f); }
  // o muro azul do entorno é o que o projeto demole: de pé antes da demolição, fora depois e na obra pronta
  const antigo = d => E(async d => { const es = window.__mods.lista.find(e => e.def.id === 'escola').api.escola, era = es.dia; let en; window.__dbg.GRP.med.traverse(o => { if (o.userData.api && o.userData.api.escondido) en = en || o.userData.api; }); await es.mostrarDia(d).catch(() => {}); const r = ['ES-MURO2', 'ES-PORTAO-EE'].map(i => !en.escondido(i)); await es.mostrarDia(era).catch(() => {}); return r.join(); }, d);
  ok('o muro antigo com as pinturas fica até a demolição e some na obra pronta', await antigo(0) === 'true,true' && await antigo(40) === 'false,false' && await antigo(null) === 'false,false');
  ok('o degrau entre o chão da escola e o medido tem barranco', await E(() => !!window.__mods.lista.find(e => e.def.id === 'escola').api.escola.grupo.getObjectByName('escola_encosto')));
  let s = await est(); const cheias = await pecas();
  ok('desistiu com Esc: o painel não abre, a obra fica pronta e o app é avisado', !s.on && s.escola === null && /false$/.test(await msgs()), [s, await msgs()]);

  console.log('\n── abre ──');
  await E(() => { document.getElementById('modBtn_escola').click(); document.getElementById('modBtn_escola').click(); });
  await espera(() => document.documentElement.classList.contains('prev-on')); await pausa(700); s = await est();
  ok('dois toques seguidos abrem um painel só', s.on && s.paineis === 1, s);
  ok('PREVISTO escrito e à vista, com "não é o executado"', await E(() => { const b = document.querySelector('#previsto p b'), r = b.getBoundingClientRect(); return b.textContent === 'PREVISTO' && r.width > 40 && r.height > 14; }) && /não é o executado/.test(s.nota), s);
  ok('começa em 23/11/2026, dia 1 de 86', s.data === '23/11/2026' && s.dia === 'dia 1/86' && /Sinalização, tapume/.test(s.faz), s);
  const m = await E(() => { const r = document.getElementById('previsto').getBoundingClientRect(), alvos = [...document.querySelectorAll('#previsto button:not(.nota):not(.faz),#previsto .tira')].map(b => b.getBoundingClientRect()), txt = [...document.querySelectorAll('#previsto *')].filter(e => e.offsetWidth && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(e => parseFloat(getComputedStyle(e).fontSize));
    return { h: r.height / innerHeight, cabe: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, alvo: Math.min(...alvos.map(a => Math.min(a.width, a.height))), letra: Math.min(...txt), px: r.height }; });
  ok('o painel é baixo (até 28% da tela, também na altura que o 3D tem dentro do app)', m.h <= .28 && m.px <= .28 * 496 && m.cabe, m);
  ok('alvos de 44 px e letra de 12,5 px ou mais', m.alvo >= 44 && m.letra >= 12.5, m);
  await E(() => { window.__pause = false; }); await espera(() => !window.__rdo.voando, 20000); await E(() => { window.__pause = true; });
  // a câmera abre perto do trabalho do dia, com a gente na parte livre da tela; a obra inteira é a vista do fim
  const naTela = () => E(() => { const c = window.__dbg.camera, V = window.__dbg.THREE.Vector3, e = window.__mods.lista.find(e => e.def.id === 'escola').api, g = e.escola.grupo.position, P = document.getElementById('previsto').getBoundingClientRect().top, T = document.getElementById('titleblock').getBoundingClientRect().bottom; c.updateMatrixWorld(); const L = e.canteiro.estado.lugares.map(p => { const v = new V(p[0] + g.x, p[1] + g.y + 1, p[2] + g.z), d = v.distanceTo(c.position), q = v.project(c); return { d, x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight, z: q.z }; }).filter(q => q.z < 1 && q.x > 0 && q.x < innerWidth && q.y > T && q.y < P);
    return { n: L.length, perto: Math.min(...L.map(q => q.d)), maq: Math.min(99, ...e.canteiro.estado.frota.map(m => c.position.distanceTo(new V(m[0] + g.x, m[1] + g.y + 1.5, m[2] + g.z)))) }; });
  await espera(() => { const c = window.__mods.lista.find(e => e.def.id === 'escola').api.canteiro; return c && c.estado.gente > 0; }, 30000); const vista0 = await naTela();
  ok('abre a menos de 30 m da frente do dia, com a gente acima do painel', vista0.n >= 4 && vista0.perto > 8 && vista0.perto < 30, vista0);
  ok('o que o RDO lançou sai da cena, e as árvores da frente da obra também', !s.rdo && !s.fot && await pecas() < cheias, [s, cheias, await pecas()]);
  const semFrente = await pecas(); await E(() => { const c = window.__dbg.camera; window.__era = c.position.clone(); c.position.y += 60; }); const deLonge = await pecas(); await E(() => window.__dbg.camera.position.copy(window.__era));
  ok('…e a árvore tirada não volta quando a câmera anda', deLonge === semFrente, [semFrente, deLonge]);
  await foto('inicio');

  console.log('\n── as datas ──');
  const vai = v => E(v => { const i = document.querySelector('#previsto input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await vai(999); s = await est(); ok('uma obra por vez, muros simultâneos: termina em 30/03/2027', s.data === '30/03/2027' && s.dia === 'fim' && /pronta, pelo previsto/.test(s.faz), s);
  await E(() => document.querySelector('#previsto .cen button:last-child').click()); await vai(999); s = await est();
  ok('uma equipe: termina em 01/06/2027', s.data === '01/06/2027' && await E(() => document.querySelector('#previsto .cen [aria-pressed=true]').textContent.includes('129 dias')), s);
  await vai(0); s = await est(); ok('…e começa no mesmo 23/11/2026, dia 1 de 129', s.data === '23/11/2026' && s.dia === 'dia 1/129', s);
  await E(() => document.querySelector('#previsto .cen button:first-child').click());

  console.log('\n── a faixa ──');
  const T = await E(() => { const r = document.querySelector('#previsto .tira').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }), px = (k, y = .5) => [T[0] + T[2] * k, T[1] + T[3] * y];
  await p.mouse.move(...px(.02)); await p.mouse.down(); await p.mouse.move(...px(.3), { steps: 4 }); await p.mouse.move(...px(.5), { steps: 4 }); await p.mouse.up(); await pausa(200); s = await est();
  ok('arrastar muda a data, as atividades e a obra', s.dia === 'dia 44/86' && s.escola === 43 && !/Sinalização/.test(s.faz), s);
  // o fuste do muro D (frente "d", a última linha), pelo meio da barra dele
  const alvo = await E(() => { const e = window.__mods.lista.find(e => e.def.id === 'escola').api.escola, P = e.plano(), a = P.B.A07, br = s => s.split('-').reverse().join('/'); return { k: (a.es + a.dur / 2) / P.total, y: (3 + (e.frentes.findIndex(f => f.id === a.frente) + .5) * 38 / e.frentes.length) / 44, nome: a.nome, de: br(P.dias[a.es]), ate: br(P.dias[a.ef - 1]) }; });
  await p.mouse.click(...px(alvo.k, alvo.y)); await pausa(200); s = await est();
  ok('tocar numa barra diz a atividade, o início e o fim', s.nota.includes(alvo.nome) && s.nota.includes(alvo.de) && s.nota.includes(alvo.ate), [s.nota, alvo]);
  await foto('barra');
  await E(() => document.querySelector('#previsto .nota').click()); ok('…e o balão some com um toque', !(await est()).nota);
  await E(() => document.querySelector('#previsto .faz').click()); s = await est(); ok('tocar na linha do dia lista o que está em andamento, com as datas', (s.nota.match(/dias? út/g) || []).length === await E(() => window.__mods.lista.find(e => e.def.id === 'escola').api.escola.fazendo().length) && s.nota.length > 20, s.nota);
  await E(() => document.querySelector('#previsto .play').click()); await espera(d => 0 || parseFloat(document.querySelector('#previsto input').value) > 0, 3000); const d0 = await E(() => +document.querySelector('#previsto input').value); await pausa(900);
  const d1 = await E(() => +document.querySelector('#previsto input').value); await E(() => document.querySelector('#previsto .play').click()); const d2 = await E(() => +document.querySelector('#previsto input').value); await pausa(400);
  ok('tocar anda e pausar para', d1 > d0 && d2 === await E(() => +document.querySelector('#previsto input').value), [d0, d1, d2]);

  console.log('\n── o canteiro vivo ──');
  ok('é baixado com o painel e aparece no dia', await espera(() => { const c = window.__mods.lista.find(e => e.def.id === 'escola').api.canteiro; return c && c.estado.ligado && c.estado.gente > 0; }));
  const todos = await E(() => { const e = window.__mods.lista.find(e => e.def.id === 'escola').api, a = e.escola, c = e.canteiro, r = { vazio: [], pista: [], afunda: [], ar: [], ch: 0, tri: 0, dias: 0 }, era = a.dia; window.__goto([-187, 288, 10], [-180, 300, 8]);
    for (const cen of ['seq', 'sim']) { a.trocarCenario(cen); for (let d = 0; d < a.plano().total; d++) for (const q of [.1, .6]) { a.mostrarDia(d + q); c.dia(d + q); const s = c.estado, k = cen + ' ' + (d + q); r.dias++; if (!s.gente) r.vazio.push(k); if (s.naPista) r.pista.push(k);
      if (s.lugares.some(p => p[1] - c.alt(p[0], p[2]) < -.3)) r.afunda.push(k); 
      for (const p of s.lugares) if (!p[3] && Math.abs(p[1] - c.alt(p[0], p[2])) > .25) { a.grupo.updateMatrixWorld(true); const G = a.grupo.position, T = window.__dbg.THREE, h = new T.Raycaster(new T.Vector3(p[0] + G.x, p[1] + G.y + 1.7, p[2] + G.z), new T.Vector3(0, -1, 0)).intersectObject(a.grupo, true).find(q => { for (let v = q.object; v; v = v.parent) if (!v.visible) return false; return true; }), folga = h ? h.distance - 1.7 : 9; if (folga > .3 || folga < -.3) r.ar.push(k + ' ' + p.slice(0, 3).map(v => v.toFixed(1)) + ' ' + folga.toFixed(2)); }   // fora do que o chão conta (laje, muro): vale a peça desenhada debaixo do pé
      let ch = 0, t = 0; c.grupo.traverse(o => { if (o.isMesh && o.visible) { ch++; t += o.geometry.index.count / 3 * (o.geometry.isInstancedBufferGeometry ? o.geometry.instanceCount : 1); } }); r.ch = Math.max(r.ch, ch); r.tri = Math.max(r.tri, t); } }
    a.mostrarDia(era); c.dia(era); return r; });
  ok('todo dia dos dois cenários tem gente', todos.dias === 430 && !todos.vazio.length, todos); ok('ninguém na faixa aberta ao trânsito', !todos.pista.length, todos.pista); ok('ninguém enterrado no chão do dia', !todos.afunda.length, todos.afunda); ok('fora do andaime e do tablado, ninguém no ar', !todos.ar.length, todos.ar);
  ok('até 20 chamadas (contando a sombra) e 120 mil triângulos', todos.ch * 2 <= 20 && todos.tri < 120000, [todos.ch, todos.tri]);
  await vai(46); const quadro = await E(() => window.__rdo.quadro().chamadas); ok('o quadro inteiro com o canteiro continua com menos de 1.000 chamadas', quadro < 1000, quadro);
  ok('o toque atravessa: nada do canteiro entra no raio', await E(() => { let n = 0; const r = new window.__dbg.THREE.Raycaster(); r.set(new window.__dbg.THREE.Vector3(-187, 60, 300), new window.__dbg.THREE.Vector3(0, -1, 0)); n = r.intersectObject(window.__mods.lista.find(e => e.def.id === 'escola').api.canteiro.grupo, true).length; return n === 0; }));
  const mexe = await E(() => { const c = window.__mods.lista.find(e => e.def.id === 'escola').api.canteiro, b = document.getElementById('movBtn'), era = b.getAttribute('aria-pressed'), cam = window.__dbg.camera, p = cam.position.clone(), q = c.estado.lugares[0], g = c.grupo.parent.position, r = [], t = performance.now();
    b.setAttribute('aria-pressed', 'false'); cam.position.set(g.x + q[0] - 6, g.y + q[1] + 4, g.z + q[2]); c.passo(t, false); const T0 = c.estado.T; r.push(c.passo(t + 50, false), c.estado.T === T0); b.setAttribute('aria-pressed', 'true'); c.passo(t + 100, false); r.push(c.passo(t + 150, false), c.estado.T > T0);
    cam.position.y += 300; c.passo(t + 200, false); r.push(c.passo(t + 250, false)); b.setAttribute('aria-pressed', era); cam.position.copy(p); c.passo(t + 300, false); return r.join(); });
  ok('só pede quadro com o Movimento ligado e a câmera perto', mexe === 'false,true,true,true,false', mexe);
  await foto('canteiro');

  console.log('\n── seguir a obra ──');
  const seg = () => E(() => { const b = document.querySelector('#previsto .segue'), r = b.getBoundingClientRect(), c = window.__dbg.camera.position; return { on: b.getAttribute('aria-pressed'), w: r.width, h: r.height, txt: b.querySelector('span').offsetWidth > 0, svg: !!b.querySelector('svg'), cam: [c.x, c.y, c.z] }; });
  const longe = (a, b) => Math.hypot(...a.cam.map((v, i) => v - b.cam[i])), pousa = async () => { await E(() => { window.__pause = false; }); await pausa(300); await espera(() => { return !document.querySelector('#previsto .segue').dataset.voo && !window.__rdo.voando; }, 30000); await pausa(300); };
  await E(() => { const b = document.querySelector('#previsto .segue'); if (b.getAttribute('aria-pressed') === 'true') b.click(); b.click(); }); await vai(1); await pousa(); let g0 = await seg();
  ok('o botão é de 44 px, com ícone em traço e estado', g0.on === 'true' && g0.w >= 44 && g0.h >= 44 && g0.svg, g0);
  await vai(34); await pousa(); let g1 = await seg(); const cava = await naTela(); ok('arrastar a régua leva a câmera à frente do dia', g1.on === 'true' && longe(g0, g1) > 5, [g0, g1]); ok('…a 12 m ou mais de caminhão e máquina', cava.maq >= 12, cava);
  const rep = await E(async () => { const m = document.getElementById('movBtn'), era = m.getAttribute('aria-pressed'); if (era === 'true') m.click(); const r = window.__dbg.renderer.info.render; await new Promise(q => setTimeout(q, 1500)); for (let i = 0; i < 100 && window.__acabamento && !window.__acabamento.pronto; i++) await new Promise(q => setTimeout(q, 100));   // a fachada de perto se veste uma vez, depois que a câmera para
    for (let i = 0, u = -1; i < 20 && u !== r.frame; i++) { u = r.frame; await new Promise(q => setTimeout(q, 1000)); }   // imagem que ainda descia pede o quadro dela ao chegar: a medida é com a cena parada
    const a = r.frame; await new Promise(q => setTimeout(q, 1500)); const b = r.frame; if (era === 'true') m.click(); return b - a; }); ok('parada, não pede quadro nenhum', rep === 0, rep);
  const vp = p.viewportSize ? p.viewportSize() : p.viewport(), giro = v => p.setViewportSize ? p.setViewportSize(v) : p.setViewport({ ...vp, ...v }); await giro({ width: 780, height: 360 }); await pausa(600); await pousa(); const gd = await seg(); await giro({ width: vp.width, height: vp.height }); await pausa(600); await pousa(); const gv = await seg();
  ok('girar a tela não solta a câmera, e ela volta ao mesmo lugar', gd.on === 'true' && gv.on === 'true' && longe(g1, gv) < 1, [g1, gd, gv]);
  const tela = await E(() => { const r = window.__dbg.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .4]; }); await p.mouse.move(...tela); await p.mouse.down(); await p.mouse.move(tela[0] + 25, tela[1] + 6, { steps: 3 }); await p.mouse.up(); await pausa(900); const g2 = await seg();
  ok('um toque no 3D solta a câmera, e o botão passa a dizer "Seguir a obra"', g2.on === 'false' && g2.txt, g2);
  await vai(56); await pausa(1200); const g3 = await seg(); ok('…e ela não volta sozinha quando o dia muda', g3.on === 'false' && longe(g2, g3) < 2, [g2, g3]);
  await E(() => document.querySelector('#previsto .segue').click()); await pousa(); const g4 = await seg(); ok('o botão liga de novo e leva à frente do dia', g4.on === 'true' && longe(g3, g4) > 5, [g3, g4]);
  await vai(999); await pousa(); const fim = await E(() => { const c = window.__dbg.camera, V = window.__dbg.THREE.Vector3, g = window.__mods.lista.find(e => e.def.id === 'escola').api.escola.grupo.position, P = document.getElementById('previsto').getBoundingClientRect().top; c.updateMatrixWorld(); return [[-13, 5.5, 0], [-9, 8, 6], [-9, 8, -8]].every(p => { const q = new V(p[0] + g.x, p[1] + g.y, p[2] + g.z).project(c); return Math.abs(q.x) < 1 && q.y < 1 && (1 - q.y) / 2 * innerHeight < P; }); }); ok('no fim, a vista do conjunto, com a escada e os muros', fim);
  const calma = await E(() => { const J = window.__mods.lista.find(e => e.def.id === 'escola').def.botao.seguir, P = { sim: 86, seq: 129 }; return ['sim', 'seq'].every(c => { const L = J[c]; return L[0][0] === 0 && L.length <= 28 && L.every((e, i) => e[0] < P[c] && (!i || e[0] > L[i - 1][0])); }) && J.sim.length <= 24; }); ok('poucas paradas, em ordem, nos dois cenários', calma);
  /* o que a legenda diz tem de estar no quadro: em TODO dia dos dois cenários, em pé e deitado, a câmera do dia vê gente ou máquina a até 5 m do
     serviço principal, dentro da parte livre da tela e sem nada na frente (raio da câmera ao peito) */
  const vazios = await E(async () => {
    const TERRA = { A05: [-14, 0, -43, -3, 0, -5], A08: [-11.7, 0, -43, -3, 0, -5], A10: [-15, 0, -5, -3, 0, 25], A14: [-11, 0, 1, -3, 0, 25], A19: [-4, 0, 22, 8, 0, 37] };   // terra não é peça: a frente é a cava
    const d = window.__dbg, T = d.THREE, R = d.renderer, md = window.__mods.lista.find(e => e.def.id === 'escola'), a = md.api.escola, c = md.api.canteiro, S = md.def.botao.seguir, g = a.grupo.position, v = new T.Vector3(), out = [], mundo = p => new T.Vector3(p[0] + g.x, p[1] + g.y, p[2] + g.z);
    // o que tapa é medido na profundidade do quadro: o raio batia no terreno que o material recorta na cava
    const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), fundo = (w, h) => { const rt = new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h, T.FloatType) }), r2 = new T.WebGLRenderTarget(w, h, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), sc = new T.Scene(), buf = new Float32Array(w * h * 4); sc.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { t: { value: rt.depthTexture } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(t,v).r);}' })));
      return cam => { R.setRenderTarget(rt); R.clear(); R.render(d.scene, cam); R.setRenderTarget(r2); R.render(sc, oc); R.readRenderTargetPixels(r2, 0, 0, w, h, buf); R.setRenderTarget(null); const n = cam.near, f = cam.far; return (x, y) => { const z = buf[(Math.min(h - 1, Math.max(0, y * h | 0)) * w + Math.min(w - 1, Math.max(0, x * w | 0))) * 4] * 2 - 1; return 2 * n * f / (f + n - z * (f - n)); }; }; };
    const rua = d.GRP.ilus, ruaVia = rua.visible; rua.visible = false;   // o trânsito passa: um carro parado na frente da câmera, no instante da medida, não é defeito do quadro
    for (const [nome, W, H, l0, l1] of [['em pé', 412, 800, .10, .80], ['deitada', 1280, 720, .02, .82]]) { const cam = d.camera.clone(), ler = fundo(W >> 2, H >> 2); cam.far = 60; cam.clearViewOffset(); cam.aspect = W / H; cam.setViewOffset(W, H, 0, H * (.5 - (l0 + l1) / 2), W, H); cam.updateProjectionMatrix();
      for (const [cen, n] of [['sim', 86], ['seq', 129]]) { a.trocarCenario(cen); for (let t = 0; t < n; t++) { await a.mostrarDia(t); c.dia(t); const e = S[cen].filter(e => e[0] <= t).pop(), p = mundo(nome === 'deitada' && e[3] || e[1]), q = mundo(nome === 'deitada' && e[4] || e[2]);
        c.mirar(p, q); cam.position.copy(p); cam.lookAt(q); cam.updateMatrixWorld(); const pr = a.fazendo().sort((x, y) => y.es - x.es)[0], cx = TERRA[pr.id] ? [TERRA[pr.id]] : a.elementos.filter(x => x.on && x.on[0] === pr.id || x.off && x.off[0] === pr.id).map(x => x.bb), k = c.estado, Z = ler(cam);
        const ve = [...k.lugares.map(r => [r[0], r[1] + 1.2, r[2], .6]), ...k.frota.map(r => [r[0], r[1] + 2, r[2], 3])].some(([x, y, z, folga]) => { if (cx.length && !cx.some(b => Math.hypot(Math.max(0, b[0] - x, x - b[3]), Math.max(0, b[2] - z, z - b[5])) < 5)) return false;
          const alt = H * 1.75 / (2 * Math.tan(cam.fov * Math.PI / 360) * p.distanceTo(mundo([x, y, z]))); v.copy(mundo([x, y, z])).project(cam); const fy = (1 - v.y) / 2; if (Math.abs(v.x) > .95 || fy < l0 || fy > l1 || v.z > 1 || alt < 35) return false;   // 35 px de gente: menos que isso não se lê no celular
          return [-.5, 0, .4].some(dy => { v.copy(mundo([x, y + dy, z])); const fundura = -v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam); return Z((v.x + 1) / 2, (v.y + 1) / 2) > fundura - folga; }); });
        if (!ve) out.push(`${nome} ${cen} dia ${t + 1} (${pr.id})`); } } } rua.visible = ruaVia; c.mirar(null); a.trocarCenario('sim'); return out; });
  ok('todo dia, nos dois cenários, o quadro mostra gente ou máquina no serviço da legenda', !vazios.length, vazios);
  const leg = []; for (const t of [25, 27, 60, 65, 77]) { await vai(t); leg.push(await E(() => { const f = document.querySelector('#previsto .faz'), s = f.querySelector('span'), L = window.__mods.lista.find(e => e.def.id === 'escola').api.escola.fazendo().sort((a, b) => b.es - a.es), r = s.getBoundingClientRect(), b = f.getBoundingClientRect(); return { inteiro: s.textContent === L[0].nome && s.scrollWidth <= s.clientWidth + 1 && getComputedStyle(s).textOverflow !== 'ellipsis', linhas: Math.round(r.height / parseFloat(getComputedStyle(s).lineHeight)), cabe: r.top >= b.top - 1 && r.bottom <= b.bottom + 1, mais: (f.querySelector('em')?.textContent || '') === (L.length > 1 ? '+' + (L.length - 1) : '') }; })); }
  ok('a legenda traz o serviço principal inteiro, em até duas linhas, e os outros em "+N"', leg.every(l => l.inteiro && l.cabe && l.linhas <= 2 && l.mais), leg);
  await vai(46); await E(() => { window.__pause = true; });

  console.log('\n── a imagem e o vídeo ──');
  await vai(60); s = await est(); await E(() => { window.__escrito = []; });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), E(() => document.getElementById('shotBtn').click())]);
  ok('a imagem capturada traz PREVISTO, a data e "não é o executado"', await E(d => window.__escrito.includes('PREVISTO') && window.__escrito.includes(d) && window.__escrito.some(t => /não é o executado/.test(t)), s.data), await E(() => window.__escrito));
  const png = await dl.path(); if (FOTOS) fs.copyFileSync(png, path.join(FOTOS, 'tela_captura.png'));
  const cor = await E(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, Math.round(i.height * .8), i.width, Math.round(i.height * .2)).data; let az = 0; for (let k = 0; k < d.length; k += 4) if (d[k] === 37 && d[k + 1] === 99 && d[k + 2] === 184) az++; return az / (i.width * i.height); }, fs.readFileSync(png).toString('base64'));
  ok('…no próprio arquivo, cujo nome também diz previsto', cor > .004 && /^escola-previsto-2027-\d\d-\d\d\.png$/.test(dl.suggestedFilename()), [cor, dl.suggestedFilename()]);
  ok('com o previsto aberto, o vídeo é o do previsto', await E(() => /do previsto/.test(document.getElementById('gravBtn').textContent)));
  if (await E(() => !!window.MediaRecorder)) {
    await E(() => { window.__escrito = []; window.__pause = false; document.getElementById('gravBtn').click(); });
    ok('cada quadro do vídeo traz PREVISTO e a data', await espera(() => window.__escrito.includes('PREVISTO') && window.__escrito.includes('23/11/2026'), 15000), await E(() => window.__escrito.slice(0, 6)));
    await E(() => { window.__pause = true; document.querySelector('#previsto .play').click(); });
    ok('parar no meio avisa que não há vídeo', await E(() => /só sai quando chega ao fim/.test(document.getElementById('toast').textContent)));
  }

  console.log('\n── fechar devolve ──');
  const semCanteiro = () => E(() => { const c = window.__mods.lista.find(e => e.def.id === 'escola').api?.canteiro; return !c || !c.grupo.visible && !c.estado.ligado && c.estado.tirados === 0; });
  const volta = async n => { await pausa(500); const s = await est(), q = await pecas(); ok(n, !s.on && await semCanteiro() && s.escola === null && !s.deslocada && s.rdo && s.fot && q === cheias && /false$/.test(await msgs()) && await E(() => getComputedStyle(document.getElementById('views')).display !== 'none' && /da apresentação/.test(document.getElementById('gravBtn').textContent)), [s, q, cheias, await msgs()]); };
  await E(() => document.querySelector('#previsto .x').click()); await volta('o × devolve a obra pronta, as árvores, as faixas do RDO, a câmera e a barra de vistas');
  ok('o canteiro some da obra pronta e devolve quem saiu da frente', await semCanteiro());
  await E(() => { window.__escrito = []; }); await Promise.all([p.waitForEvent('download', { timeout: 30000 }), E(() => document.getElementById('shotBtn').click())]);
  ok('…e a imagem de depois sai sem PREVISTO', await E(() => !window.__escrito.includes('PREVISTO')));
  await abre(); await vai(30); await E(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await volta('Esc também');
  await abre(); await vai(30); await manda({ tipo: 'fechar-previsto' }); await volta('o Voltar do app também');
  await abre(); await manda({ tipo: 'ir', eixo: 'PD', m: 4500 }); await volta('"ir para a estaca" também');

  console.log('\n── o previsto e a linha do RDO ──');
  await abre(); await vai(30); await manda({ tipo: 'execucao', faixas: [], data: '2026-12-10' }); await pausa(400); s = await est();
  ok('ligar a linha do RDO fecha o previsto, e a escola fica como antes da obra', !s.on && s.escola === 0 && s.rdo && await pecas() === cheias, s);
  const n0 = await msgs(); await abre(); ok('abrir o previsto avisa o app, que solta a linha', /true$/.test(await msgs()) && await msgs() !== n0);
  await manda({ tipo: 'execucao', faixas: [], data: null }); s = await est(); ok('…a data que sai não fecha o painel', s.on && !s.rdo, s);
  await manda({ tipo: 'execucao', faixas: [], data: '2026-12-11' }); s = await est(); ok('…e a que entra de novo, fecha', !s.on, s);
  // a apresentação com a linha do RDO ligada: o filme mostra a obra pronta
  await abre(); await manda({ tipo: 'execucao', faixas: [], data: '2026-12-12' }); await E(() => { window.__apresVel = .01; }); await manda({ tipo: 'apresentar' });
  await espera(() => document.documentElement.classList.contains('cine-on'), 20000); s = await est();
  ok('a apresentação não traz o previsto, e mostra a obra pronta com os módulos já na cena', !s.on && s.escola === null && await E(() => window.__mods.lista.every(e => e.st === 'dentro')), s);
  await E(() => { window.__goto([134, 190, 40], [131, 192, 10]); window.__mods.vigia(performance.now() + 1e6); }); ok('…que não saem no meio do voo', (await est()).st === 'dentro');
  await manda({ tipo: 'parar-apresentacao' }); s = await est(); ok('…e no fim a escola volta à data da linha', s.escola === 0 || s.st === 'fora', s);
  await manda({ tipo: 'execucao', faixas: [], data: null });

  console.log('\n── camada e distância ──');
  let n = 2e6; const vigia = () => E(n => window.__mods.vigia(performance.now() + n), n += 1e6);
  await abre(); await vai(30); await E(() => document.getElementById('L_esc').click()); await vigia(); s = await est();
  ok('desligar a camada fecha o painel e solta a escola', !s.on && s.paineis === 0 && s.st === 'fora' && s.rdo && !s.deslocada && await pecas() === cheias && /false$/.test(await msgs()), [s, await msgs()]);
  ok('o botão liga a camada de novo e reabre', await abre() && (await est()).data === '23/11/2026' && await E(() => document.getElementById('L_esc').checked));
  await E(() => window.__goto([700, 900, 40], [710, 920, 5])); await vigia(); s = await est(); ok('longe, a escola sai e leva o painel', !s.on && s.paineis === 0 && s.st === 'fora' && s.rdo, s);
  ok('…e o botão traz de volta', await abre() && (await est()).escola === 0);
  const ch = await E(() => window.__rdo.quadro().chamadas); ok('menos de 1.000 chamadas por quadro', ch < 1000, ch);

  console.log('\n── outras telas ──');
  for (const [nome, w, h, max] of [['app', 388, 496, .28], ['estreita', 360, 640, .28], ['deitado', 780, 340, .28], ['pc', 1280, 720, .28]]) {
    await p.setViewportSize({ width: w, height: h }); await pausa(300); if (FOTOS) { await E(() => { document.querySelector('#previsto .x').click(); }); await abre(); await vai(60); await pausa(500); await E(() => { window.__pause = false; }); await espera(() => !window.__rdo.voando, 20000); await E(() => { window.__pause = true; }); }
    const r = await E(() => { const P = document.getElementById('previsto').getBoundingClientRect(), f = [...document.querySelectorAll('#previsto .quando,#previsto .cen,#previsto .x,#previsto .play,#previsto .tira')].map(e => [e.getBoundingClientRect(), e.scrollWidth - e.clientWidth]); return { h: P.height / innerHeight, dentro: P.left >= 0 && P.right <= innerWidth && P.bottom <= innerHeight, corta: f.map(x => x[1]).join(), bate: f.some(([a], i) => f.some(([b], j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)) }; });
    ok(`${nome} (${w}×${h}): baixo, inteiro na tela, nada cortado nem por cima`, r.h <= max && r.dentro && !/[2-9]|\d\d/.test(r.corta) && !r.bate, r); await foto(nome);
  }
  if (FOTOS) { await p.setViewportSize({ width: 412, height: 800 }); await E(() => document.documentElement.setAttribute('data-theme', 'dark')); await E(() => document.querySelector('#previsto .x').click()); await abre(); await vai(60); await E(() => { document.querySelector('#previsto .faz').click(); window.__pause = false; }); await espera(() => !window.__rdo.voando, 20000); await foto('escuro'); }
  ok('nenhum erro de JS no visor', !erros.length, erros); await p.close();
}

async function app() {
  console.log('\n── o app (tela.js), com um visor de mentira ──');
  const H = require('./harness.js'), s = await H.abrir({ logar: { usuario: 'Leonardo', perfil: 'admin' } }), p = s.p, erros = []; p.on('pageerror', e => erros.push(e.message));
  // o visor de mentira é um blob da mesma origem: o service worker do app passaria por cima de uma rota
  await p.evaluate(() => { const u = URL.createObjectURL(new Blob(['<script>window.msgs=[];addEventListener("message",e=>msgs.push(e.data));window.diz=m=>parent.postMessage(Object.assign({m3d:1},m),location.origin);diz({tipo:"pronto"})</script>'], { type: 'text/html' })); window.m3dSrc = () => u; });
  await s.ir('modelo3d'); await p.waitForFunction(() => M3D.pronto === true, null, { timeout: 15000 });
  const f = p.frames().find(x => /^blob:/.test(x.url())), diz = async m => { await f.evaluate(m => diz(m), m); await p.waitForTimeout(120); }, ult = t => f.evaluate(t => msgs.filter(m => m.tipo === t).pop(), t);
  await p.evaluate(() => { m3dFiltro('periodo', 'linha'); m3dTocar(); }); await diz({ tipo: 'previsto', on: true });
  ok('o previsto abriu: a linha do tempo para e sai', await p.evaluate(() => !M3D.tocando && M3D.periodo === 'tudo') && (await ult('execucao')).data === null);
  await p.evaluate(() => { m3dFiltro('periodo', 'dia'); }); ok('escolher um dia de RDO manda a data (é ela que fecha o previsto)', /^\d{4}-/.test((await ult('execucao')).data)); await diz({ tipo: 'previsto', on: true });
  ok('…e o dia de RDO também sai quando o previsto abre', await p.evaluate(() => M3D.periodo === 'tudo'));
  await p.evaluate(() => history.back()); await p.waitForTimeout(400);
  ok('Voltar fecha o previsto e fica na tela', !!(await ult('fechar-previsto')) && await p.evaluate(() => STATE.currentPage === 'modelo3d' && !!document.getElementById('m3dFrame')));
  await diz({ tipo: 'previsto', on: true }); await f.evaluate(() => { msgs.length = 0; }); await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await p.waitForTimeout(150);
  ok('Esc com o foco no app também fecha', !!(await ult('fechar-previsto')));
  await diz({ tipo: 'previsto', on: false }); await p.evaluate(() => history.back()); await p.waitForTimeout(600);
  ok('sem o previsto, Voltar sai da tela como sempre', await p.evaluate(() => STATE.currentPage !== 'modelo3d'));
  ok('nenhum erro de JS no app', !erros.length, erros); await s.fechar();
}

(async () => {
  const srv = await new Promise(pronto => { const s0 = http.createServer((q, s) => { const f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream' }); s.end(d || ''); }); }).listen(0, () => pronto(s0)); });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  if (process.env.SO !== 'app') await visor(b, 'http://localhost:' + srv.address().port);
  await b.close();
  process.env.PORTA_TESTE = srv.address().port;   // o app sai deste mesmo servidor: a 8099 pode ser de outra cópia do repositório
  if (process.env.SO !== 'visor') await app(); srv.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
