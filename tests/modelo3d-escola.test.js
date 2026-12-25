// A ESCOLA E O ENTORNO MEDIDO NO MODELO 3D — sem navegador.
//
// Roda em Node puro:  node tests/modelo3d-escola.test.js
//
// Confere o que, errado, ninguém vê na hora: a escola no lugar (é só translação — se a
// origem mudar de um lado, o muro anda para dentro da pista), as datas do cronograma
// PREVISTO (saem da rede de atividades, não estão escritas em lugar nenhum) e os
// pacotes abrindo com índice dentro dos vértices.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const RAIZ = path.join(__dirname, '..'), DIR = path.join(RAIZ, 'modelo3d/teotonio');
let falhas = 0; const ok = (n, c, e) => { if (c) console.log('  ✓ ' + n); else { falhas++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + e : '')); } };
const visor = fs.readFileSync(path.join(RAIZ, 'js/modelo3d/visor.js'), 'utf8'), a0 = visor.indexOf('function desempacotar(ab) {');
const desempacotar = new Function(visor.slice(a0, visor.indexOf('\n}\n', a0) + 2) + '\nreturn desempacotar;')();
const bin = f => { const b = zlib.gunzipSync(fs.readFileSync(path.join(DIR, f))); return desempacotar(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const modulo = f => import('data:text/javascript;base64,' + fs.readFileSync(path.join(RAIZ, 'js/modelo3d', f)).toString('base64').replace(/^/, ''));

(async () => {
  const J = JSON.parse(fs.readFileSync(path.join(DIR, 'escola/index.json'), 'utf8')), { planoPrevisto } = await modulo('escola.js');
  console.log('\nCRONOGRAMA PREVISTO');
  const A = planoPrevisto(J.cronograma, 'sim'), B = planoPrevisto(J.cronograma, 'seq');
  ok('muros simultâneos: 86 dias úteis', A.total === 86, A.total); ok('até 30/03/2027', A.dias[A.total - 1] === '2027-03-30', A.dias[A.total - 1]);
  ok('uma equipe, um muro por vez: 129 dias úteis', B.total === 129, B.total); ok('até 01/06/2027', B.dias[B.total - 1] === '2027-06-01', B.dias[B.total - 1]);
  ok('nenhum dia útil cai em fim de semana ou feriado', [...A.dias, ...B.dias].every(d => { const w = new Date(d + 'T12:00:00').getDay(); return w && w !== 6 && !J.cronograma.feriados.includes(d); }));
  ok('nenhuma atividade começa antes da que vem antes dela', [A, B].every(p => p.acts.every(a => a.pred.every(q => p.B[q].ef <= a.es))));
  ok('recado interno do cronograma não foi para o repositório público', !/"(obs|desc|decisao|prazos_usuario)"/.test(JSON.stringify(J)));

  ok('nem comentário de contrato ou de preço nas fichas', !J.elems.some(e => /preço|contrato|TA \d|a confirmar/i.test(e.info || '')));

  ok('a cota do chão medido na borda está guardada (ferramentas/modelo3d-encosto.mjs)', J.encosto && J.encosto.i.length > 500 && J.encosto.i.length === J.encosto.y.length);

  console.log('\nPEÇAS');
  const ids = new Set(J.elems.map(e => e.id)), at = new Set(J.cronograma.atividades.map(a => a.id));
  ok('a avenida do 4D não veio (guias e pista são as do modelo)', !J.elems.some(e => /GUIA/.test(e.id)));
  ok('toda peça aponta para atividade que existe', J.elems.every(e => [e.on, e.off].every(w => !w || at.has(w[0]))));
  ok('muros, escada e rampa estão lá', ['ESCADA', 'RAMPA', 'VEIC'].every(i => ids.has(i)) && [/B2/, /C2|A2_C_/, /D1$/].every(r => J.elems.some(e => e.p === 'pronto' && r.test(e.id))));
  for (const f of ['pronto', 'obra']) { const M = bin(`escola/${f}.bin`).malha; let mx = 0; for (const v of M.i) if (v > mx) mx = v; let el = 0; for (const v of M.el) if (v > el) el = v;
    ok(f + '.bin: índice dentro dos vértices e peça dentro da lista', M.p.length === M.nv * 3 && M.i.length === M.nt * 3 && mx < M.nv && el < J.elems.length, [mx, M.nv, el]); }
  const F = bin('escola/ferro.bin'); ok('ferro.bin: toda barra pertence a uma armação', J.elems.filter(e => e.p === 'ferro').reduce((s, e) => s + e.sn, 0) === F.n && F.b.length === F.n * 6);

  console.log('\nLUGAR');
  const DEF = JSON.parse(fs.readFileSync(path.join(RAIZ, 'modelo3d/teotonio/modulos.json'), 'utf8')), D = DEF.find(d => d.id === 'escola').desloc;
  ok('a escola e o entorno medido usam a mesma posição', DEF.every(d => d.desloc.join() === D.join()));
  // o muro D e os muros B e C do modelo do app (dos trechos t01 e t02), na caixa das peças da escola
  const caixa = (arq, re) => { const b = [9e9, 9e9, -9e9, -9e9]; for (const m of bin(arq).mesh) if (m.info && re.test(m.info.t)) for (let i = 0; i < m.p.length; i += 3) { const x = m.p[i], z = -m.p[i + 1]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; };
  const pec = re => { const b = [9e9, 9e9, -9e9, -9e9]; for (const e of J.elems) if (e.p === 'pronto' && e.m === 'concreto' && re.test(e.id)) { b[0] = Math.min(b[0], e.bb[0] + D[0]); b[1] = Math.min(b[1], e.bb[2] + D[2]); b[2] = Math.max(b[2], e.bb[3] + D[0]); b[3] = Math.max(b[3], e.bb[5] + D[2]); } return b; };
  const m1 = caixa('tiles/t02.bin', /^Muro D/), e1 = pec(/^D\d$/); ok('muro D no mesmo lugar nos dois (norte e face da rua, até 40 cm)', Math.abs(m1[1] - e1[1]) < .4 && Math.abs(m1[2] - e1[2]) < .4, JSON.stringify([m1, e1].map(b => b.map(v => +v.toFixed(2)))));
  const T = bin('escola/pronto.bin').chao; ok('o chão da escola é uma grade completa', [T.h0, T.h1, T.h2, T.ca, T.fa, T.ph, T.zona, T.cobre].every(a => a.length === T.w * T.h));

  { const W = T.w, H = T.h, q = (c, r) => c >= 0 && r >= 0 && c < W - 1 && r < H - 1 && [0, 1, W, W + 1].some(k => T.zona[r * W + c + k]), Y = new Set(J.encosto.i), falta = [];
    for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) { const i = r * W + c, n = q(c, r) + q(c - 1, r) + q(c, r - 1) + q(c - 1, r - 1); if (!n || n === 4 || T.cobre[i]) continue; let ok = false; for (let y = -8; y <= 8 && !ok; y++) for (let x = -8; x <= 8 && !ok; x++) ok = Y.has(i + y * W + x); if (!ok) falta.push(i); }
    ok('toda borda de terra da escola tem cota medida por perto (sem ela o barranco abre um buraco preto)', !falta.length, falta.length); }
  for (const P of [A, B]) ok('a grama atrás do muro só nasce depois do bloco dele, e antes do fim (' + P.total + ' dias)', ['A28', 'A29'].every(k => P.B[k].ef + 1 <= P.total), JSON.stringify([P.B.A28.ef, P.B.A29.ef]));

  console.log('\nPESO E CAPIM');
  const pp = bin('escola/pronto.bin'), po = bin('escola/obra.bin'), M = pp.malha, tri = m => m.i.length / 3;
  ok('a escola pronta e a obra foram enxutas (ferramentas/modelo3d-escola-enxugar.mjs)', tri(M) < 60000 && tri(po.malha) < 150000, [tri(M), tri(po.malha)].join(' e '));
  { const q = J.elems.map(() => [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]), n = M.p.length / 3; for (let i = 0; i < n; i++) { const b = q[M.el[i * M.el.length / n]]; for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], M.p[i * 3 + j]); b[j + 3] = Math.max(b[j + 3], M.p[i * 3 + j]); } }
    const fora = J.elems.filter((e, k) => e.p === 'pronto' && q[k][0] < 9e8 && e.bb.some((v, j) => Math.abs(v - q[k][j]) > .02)); ok('enxugar não mudou a medida de peça nenhuma (2 cm)', !fora.length, fora.slice(0, 4).map(e => e.id).join()); }
  const THREE = await import(require('url').pathToFileURL(path.join(RAIZ, 'vendor/three', fs.readdirSync(path.join(RAIZ, 'vendor/three')).find(f => /^three\.module/.test(f))))), capim = await modulo('capim.js');
  const pai = new THREE.Group(), tufo = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 10), m4 = new THREE.Matrix4(); tufo.userData.tufo = true; pai.add(tufo); for (let i = 0; i < 10; i++) tufo.setMatrixAt(i, m4.makeTranslation(i, 0, 0)); tufo.instanceMatrix.needsUpdate = true;
  const ctx = { grupo: { pai } }, desfaz = capim.afasta(ctx, x => x < 4); capim.passo(ctx); const xs = [...Array(tufo.count).keys()].map(i => tufo.instanceMatrix.array[i * 16 + 12]).join();
  ok('o tufo do visor sai de cima do chão do módulo, e só dali', xs === '4,5,6,7,8,9', xs); const ver = tufo.instanceMatrix.version; capim.passo(ctx); ok('parado, não mexe na lista de novo', tufo.instanceMatrix.version === ver); desfaz();
  const L = []; for (let i = 0; i < 6000; i++) L.push((i % 100) * .3, 0, (i / 100 | 0) * .3, .2, .05, .08, .02); const c = capim.criar({ THREE, alta: false }, new Float32Array(L)); c.passo({ position: new THREE.Vector3(15, 2, 9) });
  const tc = c.grupo.children.reduce((s, m) => s + m.count * m.geometry.index.count / 3, 0); ok('capim no celular: até 60 mil triângulos no pior caso, sem fazer sombra e recebendo', c.postos > 500 && tc < 60000 && c.grupo.children.every(m => m.receiveShadow && !m.castShadow), tc);
  c.passo({ position: new THREE.Vector3(15, 80, 9) }); ok('do alto não se planta nada', c.postos === 0, c.postos);

  console.log('\nCANTEIRO VIVO DO PREVISTO');
  { const C = bin('escola/canteiro.bin'), kb = ['canteiro.bin', 'canteiro.webp'].reduce((s, f) => s + fs.statSync(path.join(DIR, 'escola', f)).size, 0) / 1024, N = C.nomes, inteiro = v => Math.round(v * 1000);
    ok('baixa até 350 KB', kb < 350, kb); ok('todo índice dentro dos vértices', Object.values(C.malhas).every(m => m.p.length === m.nv * 3 && m.i.length === m.nt * 3 && m.i.every(i => i < m.nv)));
    for (const [id, pl] of [['sim', A], ['seq', B]]) { const c = C.cen[id], ruim = [], bits = [8, 16, 64, 32]; ok(id + ': um bloco por dia do cronograma', c.ini.length === pl.total + 1, c.ini.length);
      for (let d = 0; d < pl.total; d++) for (const b of bits) { const L = []; for (let i = c.ini[d]; i < c.ini[d + 1]; i++) if (!(inteiro(c.a[i * 7 + 6]) & b)) L.push(N[inteiro(c.a[i * 7])]); const g = L.filter(n => /^g_/.test(n)).length, q = n => L.filter(x => x === n).length;
        if (!g || g > 40 || q('esc') > 2 || q('cacamba') > 1 || q('betoneira') > 1 || q('esc') + q('cacamba') + q('betoneira') > 4) ruim.push([d, b, g, q('esc'), q('cacamba'), q('betoneira')].join('/')); }
      ok(id + ': todo quarto de dia tem gente, e cabe nas vagas do desenho', !ruim.length, ruim.slice(0, 8)); }
    // segurança: ninguém no raio de giro da máquina (nem no vaivém), um de prancheta por frente, fila de cones sem buraco ao lado do caminhão na rua
    for (const id of ['sim', 'seq']) { const c = C.cen[id], X = new Map(c.extra.map(e => [e[0] + e[1], e])), giro = [], pran = [], fila = []; for (let d = 0; d + 1 < c.ini.length; d++) for (const b of [8, 16, 64, 32]) { const L = []; for (let i = c.ini[d]; i < c.ini[d + 1]; i++) { const m = inteiro(c.a[i * 7 + 6]); if (!(m & b)) L.push({ i, m, n: N[inteiro(c.a[i * 7])], x: c.a[i * 7 + 1], z: c.a[i * 7 + 3] }); }
        const D = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), g = L.filter(a => a.n.startsWith('g_')); for (const e of L.filter(a => a.n === 'esc')) { const v = X.get(e.i + 'e'); if (v[13]) continue; const r = Math.max(v[7], v[9]) / 1e3; for (const a of g) { const t = X.get(a.i + 't'); for (const l of t ? [0, t[2] / 200, t[2] / 100] : [0]) if (D(e, { x: a.x + (t ? t[3] / 1e3 * l : 0), z: a.z + (t ? t[4] / 1e3 * l : 0) }) < r) giro.push([d, b, a.n].join('/')); } }
        const p = g.filter(a => a.n === 'g_prancheta'); if (p.some((a, i) => p.some((q, j) => j < i && D(a, q) < 14))) pran.push(d + '/' + b);
        const cam = L.find(a => /^(cacamba|betoneira)$/.test(a.n) && a.x < -14.4), co = L.filter(a => a.n === 'cone' && a.m & 1); if (cam && !(co.filter(q => Math.abs(q.z - cam.z) < 7 && q.x < cam.x).length > 4 && g.some(a => a.n === 'g_sinal'))) fila.push([d, b, cam.n, cam.x, cam.z, co.length].join('/')); }
      ok(id + ': ninguém no raio da escavadeira', !giro.length, giro.slice(0, 6)); ok(id + ': um de prancheta por frente', !pran.length, pran.slice(0, 6)); ok(id + ': caminhão na rua, fila de cones e sinaleiro', !fila.length, fila.slice(0, 6)); }
    // concreto só chega em dia de concreto, e quem escava só está onde há escavação, demolição ou reaterro
    const tem = (id, d, n) => { const c = C.cen[id]; for (let i = c.ini[d]; i < c.ini[d + 1]; i++) if (N[inteiro(c.a[i * 7])] === n) return true; return false; }, dia = a => A.B[a].es;
    ok('escavadeira na escavação do muro D, betoneira na concretagem', [0, 1, 2, 3, 4].some(k => tem('sim', dia('A05') + k, 'esc')) && Array.from({ length: 86 }, (_, d) => d).some(d => tem('sim', d, 'betoneira'))); }

  // a câmera que segue nunca chega a menos de 12 m de máquina ou caminhão, em pé e deitada
  { const C = bin('escola/canteiro.bin'), S = JSON.parse(fs.readFileSync(path.join(DIR, 'modulos.json'), 'utf8')), L = JSON.stringify(S).includes('seguir') && (function acha(o) { if (!o || typeof o !== 'object') return null; if (o.seguir) return o.seguir; for (const v of Object.values(o)) { const r = acha(v); if (r) return r; } return null; })(S), ruim = [];
    for (const id of ['sim', 'seq']) { const c = C.cen[id]; for (let d = 0; d + 1 < c.ini.length; d++) { let k = 0; while (k + 1 < L[id].length && L[id][k + 1][0] <= d) k++; const e = L[id][k]; for (let i = c.ini[d]; i < c.ini[d + 1]; i++) if (/^(esc|cacamba|betoneira)$/.test(C.nomes[Math.round(c.a[i * 7] * 1000)])) for (const p of [e[1], e[3] || e[1]]) { const D = Math.hypot(c.a[i * 7 + 1] - p[0], c.a[i * 7 + 2] + 1.5 - p[1], c.a[i * 7 + 3] - p[2]); if (D < 12) ruim.push([id, d, D.toFixed(1)].join('/')); } } }
    ok('a câmera que segue fica a 12 m ou mais de máquina e caminhão', !ruim.length, ruim.slice(0, 8)); }

  console.log('\nENTORNO MEDIDO');
  const R = JSON.parse(fs.readFileSync(path.join(DIR, 'entorno-real/real.json'), 'utf8'));
  ok('a avenida do entorno não veio', !R.blocos.some(b => b.ca === 'avenida'));
  ok('todo bloco de foto tem cor para quando a imagem falta', R.blocos.filter(b => R.materiais[b.m].tipo === 'foto' && !R.materiais[b.m].recorte).every(b => b.cf || b.cv), R.blocos.filter(b => R.materiais[b.m].tipo === 'foto' && !R.materiais[b.m].recorte && !b.cf && !b.cv).length);
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO'); process.exit(falhas ? 1 : 0);
})();
