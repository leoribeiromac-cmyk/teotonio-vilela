#!/usr/bin/env node
/* O CANTEIRO VIVO da linha do tempo prevista da escola: quem trabalha onde em cada dia.

     node ferramentas/modelo3d-escola-canteiro.mjs <pasta do 4D> modelo3d/<obra> [--plano arquivo.json]

   Roda FORA do navegador o planejador do 4D (canteiro.js), mas em cima do chão DO APP: a escola
   do app é aberta de verdade (js/modelo3d/escola.js, com o three de vendor/), posta em cada dia
   dos dois cenários, e é na cota dela que gente, máquina e material são apoiados. As peças que já
   estão de pé, a armação do dia, a pista, o passeio, os postes, as árvores e os fios do app entram
   como obstáculo. Sai um arquivo só, escola/canteiro.bin (M3DP, como os trechos):

     cen     por cenário: os dias, cada um com a lista de quem está em cena
     malhas  gente, ferramentas, máquinas e material (desenho próprio, sem foto)
     pose    os movimentos das pessoas

   Datas, durações e sequência saem de planoPrevisto(): aqui nada disso é escrito. */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL, fileURLToPath } from 'node:url';
import { malhas } from './modelo3d-escola-canteiro-malhas.mjs';

const [de, obra, ...resto] = process.argv.slice(2); if (!obra) { console.error('uso: modelo3d-escola-canteiro.mjs <pasta do 4D> <modelo3d/obra>'); process.exit(1); }
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), le = f => JSON.parse(fs.readFileSync(f, 'utf8')), lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mod = f => import(pathToFileURL(path.resolve(f)).href);

/* ---------- a escola do app, sem navegador ---------- */
const visor = fs.readFileSync(path.join(RAIZ, 'js/modelo3d/visor.js'), 'utf8'), v0 = visor.indexOf('function desempacotar(ab) {'), desempacotar = new Function(visor.slice(v0, visor.indexOf('\n}\n', v0) + 2) + '\nreturn desempacotar;')();
const bin = f => { const b = zlib.gunzipSync(fs.readFileSync(f)); return desempacotar(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
export async function escolaNoNode(obraDir) {
  const THREE = await mod(path.join(RAIZ, 'vendor/three/three.module.min.js')), { criarEscola, planoPrevisto } = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(RAIZ, 'js/modelo3d/escola.js')).toString('base64'));
  const def = le(path.join(obraDir, 'modulos.json')).find(d => d.id === 'escola'), nada = () => {};
  globalThis.fetch = async u => { const f = path.join(RAIZ, String(u).split('?')[0].replace(/^\.\//, '')); return { ok: fs.existsSync(f), status: 200, json: async () => le(f), text: async () => fs.readFileSync(f, 'utf8'), blob: async () => { throw new Error('sem imagem no Node'); }, arrayBuffer: async () => fs.readFileSync(f).buffer }; };
  const med = new THREE.Group(); med.userData = {}; const grupo = new Proxy({}, { get: (o, k) => o[k] ||= k === 'med' ? med : new THREE.Group() });
  const ctx = { THREE, def, base: './' + path.relative(RAIZ, path.join(obraDir, 'escola')) + '/', des: new THREE.Vector3(...def.desloc), Q_ALTA: false, alta: false, versao: '', dados: './' + path.relative(RAIZ, path.join(obraDir)) + '/', grupo, por: nada, invalidar: nada, invalidarSombra: nada, semInstancias: nada, camera: new THREE.PerspectiveCamera(), controls: { target: new THREE.Vector3() }, renderer: { capabilities: { getMaxAnisotropy: () => 1 }, initTexture: nada }, lerPacote: async u => bin(path.join(RAIZ, String(u).split('?')[0].replace(/^\.\//, ''))) };
  const api = await criarEscola(ctx); await Promise.resolve(api.tudoPronto).catch(nada); return { api, planoPrevisto, THREE };
}
const { api, planoPrevisto, THREE } = await escolaNoNode(path.resolve(obra)), J = le(path.join(obra, 'escola/index.json')), T = api.chao;

/* ---------- as peças do 4D e as datas do app ---------- */
const { abre, infla, pecas } = await import('./modelo3d-escola-leve.mjs'), dado = n => le(path.join(de, 'dados', n + '.json')), D = dado('cena'), P1 = dado('pecas'), P2 = dado(P1.resto || 'pecas2'), VJ = dado('vida');
const [NV, NT] = P1.tot, M = { pos: new Int16Array(NV * 4), nor: new Int8Array(NV * 4), aux: new Uint8Array(NV * 16), oA: new Uint16Array(NV * 2), idx: new Uint32Array(NT * 3) }; { let v = 0, t = 0; for (const K of [P1, P2]) { const r = await pecas(K, new Uint8Array(await infla(K.b)), D, M, v, t); v += r[0]; t += r[1]; } }
const Q = D.q, PX = { q: Q, ix: {} }, tri = []; for (const e of D.elems) if (e.vn && e.cam !== 'pred') { PX.ix[e.id] = [tri.length, e.fn * 9]; for (let i = e.fi * 3; i < (e.fi + e.fn) * 3; i++) for (let c = 0; c < 3; c++) tri.push(M.pos[M.idx[i] * 4 + c]); }
const F = bin(path.join(obra, 'escola/ferro.bin')), sp = new Int32Array(F.n * 8); for (let i = 0; i < F.n; i++) { for (let c = 0; c < 6; c++) sp[i * 8 + c] = Math.round(F.b[i * 6 + c] / Q); sp[i * 8 + 6] = F.o[i] / 255 * 32767; }
const doApp = new Map(J.elems.map(e => [e.id, e])), ELS = D.elems.filter(e => e.id[0] !== '~').map(e => { const a = doApp.get(e.id); return { ...e, on: a ? a.on : e.on, off: a ? a.off : e.off, si: a ? a.si : 0, sn: a ? a.sn || 0 : 0, real: !!e.nome && !e.id.includes('~') }; });

/* ---------- o chão, na grade do planejador (12,5 cm a partir de x = -39, z = 49 para trás) ---------- */
const X0 = -21, Z0 = -49, NZ = 785, W = 442, alt = new Float32Array(W * NZ), est = new Uint8Array(W * NZ * 4), aE = new Float32Array(ELS.length * 4), onde = (x, z) => [(x - T.x) / T.passo, (T.z - z) / T.passo];
const RP = new Uint16Array(392 * 48), nivelRua = z => { const r = lim(Math.round((T.z - z) / T.passo), 0, T.h - 1); let v = 5; for (let c = Math.min(T.w - 1, Math.round((T.borda[r] - T.x) / T.passo) + 2); c >= 0; c--) if (T.cobre[r * T.w + c] & 2) { v = T.piso[r * T.w + c]; break; } return v; };
const borda = z => T.borda[lim(Math.round((T.z - z) / T.passo), 0, T.h - 1)];
for (let l = 0; l < 392; l++) for (let c = 0; c < 48; c++) { const x = X0 + c * .25 + .125, z = Z0 + l * .25 + .125, [a, b] = onde(x, z), i = Math.round(b) * T.w + Math.round(a), fora = Math.round(b) < 0 || Math.round(b) >= T.h; let h = 0, k = 0; if (x < borda(z)) h = nivelRua(z); else if (!fora && a >= 0 && T.cobre[i]) { h = T.piso[i]; k = T.cobre[i] & 2 ? 0 : 1; } if (h) RP[l * 48 + c] = Math.round(h * 100) << 2 | k; }
let menor = null;   // o fundo a que cada ponto já chegou: acima dele é aterro
function chaoDoDia(novo) { const n = T.w * T.h, A = new Float32Array(n), P = new Uint8Array(n); if (novo) menor = Float32Array.from(T.alt); for (let i = 0; i < n; i++) { A[i] = T.alt[i]; menor[i] = Math.min(menor[i], A[i]); if (T.cobre[i] && T.alt[i] > T.piso[i] - .13 && !(T.zona[i] && T.alt[i] > T.piso[i] + .2) /* talude ainda por cima de onde o passeio vai passar */) { A[i] = T.piso[i]; P[i] = 1; } }
  for (let r = 0; r < NZ; r++) for (let c = 0; c < W; c++) { const x = -39 + c / 8, z = 49 - r / 8, o = r * W + c; if (x < T.x || x < borda(z)) { alt[o] = nivelRua(z); est[o * 4 + 3] = 255; continue; } const [a, b] = onde(x, z), i = lim(Math.floor(a), 0, T.w - 2), j = lim(Math.floor(b), 0, T.h - 2), u = lim(a - i), v = lim(b - j), k = j * T.w + i, m = f => (f(k) * (1 - u) + f(k + 1) * u) * (1 - v) + (f(k + T.w) * (1 - u) + f(k + T.w + 1) * u) * v, p = Math.round(b) * T.w + Math.round(a), q = lim(p, 0, n - 1); alt[o] = m(s => A[s]); const cv = T.h0[q] - T.h1[q]; est[o * 4 + 2] = cv > .25 ? 255 * lim((T.h0[q] - A[q]) / cv) : 0; est[o * 4 + 3] = P[q] ? 255 : A[q] > menor[q] + .15 && cv > .25 ? 200 : 0; } }

/* ---------- o que já existe no lugar e não é da escola: medido no app (postes, placas e árvores entre a rua e o lote) ---------- */
const POSTES = [[-14.85, 26.45, .35], [-13, -2.45, .35], [-12.6, -29.75, .35], [-17.95, -3.5, .3], [-17.2, 6.6, .3], [-12.9, 39.1, .3], [-14.5, 35.2, .3], [-14.85, 28.5, .25], [-12.65, -11.2, .25], [-11.35, -17, .25], [-11.6, -10.1, .25], [-13.4, 38.6, .3], [-12.1, 38.7, .4]];
const ARVORES = [[-.6, -33.3], [13.5, -20.3], [-3.6, 8.7], [-3.5, -7.5], [7.3, 10.7], [7.4, -3.9], [14.2, 5], [14.2, -1.5], [-14, -33.7], [-9.5, 27.8]];
const fios = le(path.join(obra, 'entorno-real/real.json')).fios, atr = (L, k) => ({ array: Float32Array.from(L), itemSize: k, getX: i => L[i] }), cidade = (() => { const p = [], m = [], ix = []; const t = (a, b, c, mt) => { ix.push(m.length, m.length + 1, m.length + 2); p.push(...a, ...b, ...c); m.push(mt, mt, mt); };
  for (const [x, z, r] of POSTES) { const y = nivelRua(z); for (let k = 0; k < 6; k++) { const a = k * 1.0472, b = a + 1.0472, A = [x + r * Math.cos(a), 0, z + r * Math.sin(a)], B = [x + r * Math.cos(b), 0, z + r * Math.sin(b)]; t([A[0], y - 1, A[2]], [B[0], y - 1, B[2]], [B[0], y + 8, B[2]], 10); t([A[0], y - 1, A[2]], [B[0], y + 8, B[2]], [A[0], y + 8, A[2]], 10); } t([x - r, y + 8, z - r], [x + r, y + 8, z], [x, y + 8, z + r], 10); }
  for (const [, ax, ay, az, bx, by, bz, fl] of fios) { const n = 14, P = i => { const u = i / n; return [ax + (bx - ax) * u, ay + (by - ay) * u - 4 * fl * u * (1 - u), az + (bz - az) * u]; }; for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1); t(a, b, [b[0] + .02, b[1], b[2]], 24); } }
  return { blocos: [{ b: { e: 1, c: [0, 0] }, g: { attributes: { position: atr(p, 3), aM: atr(m, 1) }, index: { array: ix } } }] }; })();
const arvsApp = ARVORES.map(([x, z]) => ({ g: { visible: true, position: { x, y: 8, z } }, q: 0 }));

/* ---------- quem trabalha onde ---------- */
/* o que o app pede a mais do planejador: equipe maior nas frentes de terra e no tapume (são os primeiros dias que se vê), máquina recuada do
   muro novo no reaterro e guarda-corpo em toda a crista perto de quem trabalha, não só na etapa do dia. A sequência e as datas não são daqui */
const planejador = (() => { let s = fs.readFileSync(path.join(de, 'canteiro.js'), 'utf8'); const troca = (a, b) => { if (s.split(a).length !== 2) throw new Error('canteiro.js mudou: ' + a); s = s.replace(a, () => b); };
  troca("A01: [['g_carpinteiro', 2, .45, 1.3, 'f'], ['g_tabua', 1, 1.2, 7, 'a']", "A01: [['g_carpinteiro', 4, .45, 2.4, 'f'], ['g_tabua', 2, 1.2, 7, 'a'], ['g_varre', 1, 1, 6, 'a'], ['g_anda', 1, 1, 6, 'a'], ['tabuas', 1, 1.2, 6, 'm']");
  troca("dem: [['esc', 1], ['cam', 1], ['entulho', 1, 3, 11, 'm'], ['g_pa', 2, 1, 7, 'f'], ['g_carrinho', 1, 2, 10, 'a']", "dem: [['esc', 1], ['cam', 1], ['entulho', 1, 3, 11, 'm'], ['g_pa', 4, 1, 8, 'f'], ['g_carrinho', 2, 2, 11, 'a']");
  troca("patio: [['esc', 1], ['g_pa', 2, .8, 6, 'f']", "patio: [['esc', 1], ['g_pa', 3, .8, 7, 'f'], ['g_varre', 1, 1, 8, 'a']");
  troca("esc: [['esc', 1], ['cam', 1], ['g_sinal', 1, 0, 0, 'via'], ['g_nivel', 1, 4, 12, 'a'], ['g_pa', 1, 2.5, 9, 'a']", "esc: [['esc', 1], ['cam', 1], ['g_sinal', 1, 0, 0, 'via'], ['g_nivel', 1, 4, 12, 'a'], ['g_pa', 3, 2, 10, 'a'], ['g_carrinho', 1, 2.5, 12, 'a']");
  troca("A08: { on: [cx(-8.2, -40, -2.6, -4)]", "A08: { on: [cx(-6.7, -40, -2.2, -4)]"); troca("A14: { on: [cx(-8.6, 0, -2.6, 29)]", "A14: { on: [cx(-6.7, 0, -2.2, 29)]");
  troca("f.B.some(b => perto(b, x, z)[0] < 9))", "f.B.some(b => perto(b, x, z)[0] < 18))");
  troca("from './segura.js'", "from 'data:text/javascript;base64," + fs.readFileSync(path.join(de, 'segura.js')).toString('base64') + "'"); return import('data:text/javascript;base64,' + Buffer.from(s).toString('base64')); })();
const { canteiro } = await planejador, FOCO = D.foco, G4 = D.grid.TW.map(w => w), clamp = lim;
const novo = () => canteiro({ G: { D: { ...D, elems: ELS }, PX, tri, aE, alt, est, W, sp }, arv: arvsApp, RP, GU: borda, yv: nivelRua, U: { uFx: { value: 1 } }, EX: VJ.ex, cid: cidade });
function equipes(pl, t, chao) {   // a mesma leitura do dia que o 4D faz: peças em execução, frente de terra, concretagem
  const BY = pl.B, prog = w => { const a = BY[w[0]]; return clamp(((t - a.es) / a.dur - w[1]) / Math.max(1e-6, w[2] - w[1])); }, winP = w => { const a = BY[w.a0], b = BY[w.a1], s = a.es + w.f0 * a.dur, e = b.es + w.f1 * b.dur; return clamp((t - s) / Math.max(1e-6, e - s)); };
  const S = ELS.map((e, k) => { const on = e.on ? prog(e.on) : 1, off = e.off ? prog(e.off) : 0; aE[k * 4] = on; aE[k * 4 + 1] = off; return { e, on, off, doing: on > 0 && off < 1 && (off > 0 || on < 1), acts: [e.on && e.on[0], e.off && e.off[0]] }; });
  const trecho = o => { const R = o.e.rota, b = o.e.bb; if (!R) return b; const u = o.off > 0 ? o.off : o.on, i = lim(Math.floor(u * R.length), 0, R.length - 1), r = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; for (const j of [i - 1, i, i + 1]) { const q = R[j]; if (q) for (const k of [0, 3]) for (let c = 0; c < 3; c++) { r[c] = Math.min(r[c], q[k + c]); r[3 + c] = Math.max(r[3 + c], q[k + c]); } } return r.map((v, c) => c < 3 ? Math.max(v, b[c]) : Math.min(v, b[c])); };
  return () => pl.acts.filter(a => t >= a.es && t < a.ef).map(a => { const f = FOCO[a.id], u = (t - a.es) / a.dur; let pts = [], conc = false, zc, sent = 0; const bx = [], ba = []; for (const o of S) { if (!o.doing || !o.acts.includes(a.id)) continue; const b = trecho(o); (o.e.cam === 'arm' ? ba : bx).push(b); if (o.e.cam === 'arm' || !o.e.vn) continue; if (/^(concreto|magro|piso)$/.test(o.e.mat)) conc = true; pts.push([(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2]); } let zq = Math.floor(u * 5);
    if (f) for (const w of G4) if (w && w.sw && (w.a0 === a.id || w.a1 === a.id)) { const p = winP(w); if (p > 0 && p < 1) { zc = -(w.sw[0] + (w.sw[1] - w.sw[0]) * p - 45); sent = Math.sign(w.sw[0] - w.sw[1]); pts = [-2.5, 0, 2.5].map(d => { const z = lim(zc + d, f[2] + 1, f[5] - 1), x = (f[0] + f[3]) / 2; return [x, chao(x, z), z]; }); zq = 'z' + Math.round(zc / 4); } }
    if (!pts.length && f) pts = [.2, .5, .8].map(k => { const x = (f[0] + f[3]) / 2, z = f[2] + (f[5] - f[2]) * k; return [x, chao(x, z), z]; }); if (!pts.length) pts = [[-14, 5.5, -20], [-13, 5.5, 8], [-6, 7, 0]]; if (pts.length > 12) { const k = Math.ceil(pts.length / 12); pts = pts.filter((_, i) => i % k === 0); }
    const c = pts.reduce((s, p) => s.map((v, k) => v + p[k] / pts.length), [0, 0, 0]); return { id: a.id, pts, c, conc, q: zq, zc, sent, bx, ba }; }); }

/* o plano é o do meio do dia. Nos outros quartos do dia o chão e as peças são outros: quem ali ficaria no ar, enterrado
   ou dentro de peça leva a marca 8 (começo do dia), 16 (primeiro quarto) ou 32 (último quarto) e não aparece naquela hora */
const firme = (C, g) => [g.a, g.b].every(p => { const x = p[0] - (g.garra ? g.fora[0] * .15 : 0), z = p[2] - (g.garra ? g.fora[1] * .15 : 0), k = C.em(x, z); return k >= 0 && C.cl[k] !== C.NAO && Math.abs(C.topo[k] - p[1]) < .4; });
const cens = [], MAQ = /^(esc|cacamba|betoneira)$/;
/* caminhão encostado na avenida: a faixa fecha por inteiro, com fila contínua de cones e fita (entrada enviesada, lado e saída), dois cavaletes
   na ponta e o sinaleiro ATRÁS da fila, de frente para o tráfego, que vem do lado de z maior */
function canaliza(C, out, c = out.find(a => a.id === 'cam' && !a.lote)) { if (!c) return out; const L = out.filter(a => !/^cone\d/.test(a.id) && a.n !== 'g_sinal'), larg = z => Math.max(2.9, C.guia(c.z) - c.x + 1.95), F = []; let k = 0;
  const poe = (z, d) => { const x = C.guia(z) - d; F.push([x, z]); L.push({ n: 'cone', id: 'fila' + k++, x, y: C.leito(z, x), z, f: [1, 0, 0], fita: 1, s: 0 }); }, W = larg(c.z), z0 = c.z - 6.6, z1 = Math.min(c.z + 7.2, 45), zf = Math.min(z1 + 9, 47.5);
  for (let i = 0; i <= 3; i++) poe(z0 - 1.6 + i * .8, .35 + (W - .35) * i / 3); const n = Math.ceil((z1 - z0 - .8) / 2.1); for (let i = 1; i <= n; i++) poe(z0 + .8 + (z1 - z0 - .8) * i / n, W); const m = Math.max(3, Math.ceil((zf - z1) / 2)); for (let i = 1; i <= m; i++) poe(z1 + (zf - z1) * i / m, W + (.35 - W) * i / m);
  for (const u of [.3, .68]) { const z = z1 + (zf - z1) * u - .9, x = C.guia(z) - W * (1 - u) + .75; L.push({ n: 'cavalete', id: 'cavfila' + u, x, y: C.leito(z, x), z, f: [1, 0, 0], s: 0 }); }
  const E = out.filter(a => a.n === 'esc'); let x, z, bom = false; busca: for (const folga of [1, .3]) for (z = z1 + .6; z < zf - 1; z += .5) for (const d of [Math.min(1.3, W * .5), W * (1 - (z - z1) / (zf - z1)) - .6]) if (d > .3) { x = C.guia(z) - d; if (!E.some(e => Math.hypot(e.x - x, e.z - z) < e.rg + folga)) { bom = true; break busca; } } if (bom) L.push({ n: 'g_sinal', id: 'sinal', x, y: C.leito(z, x), z, f: [-.25, 0, 1], ob: true, s: .37 }); return L; }
/* de cada frente, um só de prancheta; e ninguém no raio de giro da escavadeira, nem no caminho de ida e volta */
function confere(out) { const P = [], E = out.filter(a => a.n === 'esc'); return out.filter(a => { if (a.n === 'g_prancheta' || a.n === 'g_nivel') { if (P.some(p => p.n === a.n && Math.hypot(p.x - a.x, p.z - a.z) < 14)) return false; P.push(a); } return !a.ob || !(a.tr ? [0, a.tr.L / 2, a.tr.L] : [0]).some(l => E.some(e => !e.para && Math.hypot(a.x + (a.tr ? a.tr.dx * l : 0) - e.x, a.z + (a.tr ? a.tr.dz * l : 0) - e.z) < e.rg)); }); }
/* os primeiros dias são de sinalização e cerquite, e o cerquite sobe na beira da rua, ao pé da escada: a faixa já fecha com cones, e a equipe trabalha dentro dela */
function comeco(C, out) { const z = 1, x = C.guia(z), y = (x, z) => C.leito(z, x), a = (n, id, x, z, fx, fz, tr) => ({ n, id: 'A01c' + id, x, y: y(x, z), z, f: [fx, 0, fz], ob: n[1] === '_', s: (id * .377 + .11) % 1, tr }), ca = (x, z0, L) => ({ L, dx: 0, dz: 1, p: .25, ys: Array.from({ length: L * 4 + 1 }, (_, i) => y(x, z0 + i / 4)) });
  return [...canaliza(C, out.filter(q => !(q.x < x + 1.5 && Math.abs(q.z - 1) < 9)), { x: x - 1.5, z }), a('tabuas', 0, x - 1.1, .1, 0, 1), a('g_carpinteiro', 1, x - 1.0, -2.35, 0, 1), a('g_carpinteiro', 2, x - 1.75, 2.45, .35, -.94), a('g_carpinteiro', 3, x - .5, 3.2, .1, 1), a('g_prancheta', 4, x - 2.5, -1.2, .8, .6), a('g_varre', 5, x - .2, -2.9, .5, -.86), a('g_tabua', 6, x - 2.75, -3.6, 0, 1, ca(x - 2.75, -3.6, 7)), a('cavalete', 7, x - 2.0, -4.3, 1, 0)]; }
const arruma = (C, plano, A01) => { const out = confere(A01 ? comeco(C, plano.map(a => ({ ...a }))) : canaliza(C, plano.map(a => ({ ...a })))); return Object.assign(out, { guarda: (plano.guarda || []).map(g => ({ ...g, nao: 0 })) }); };
/* pedreiro que assenta bloco em cima do muro não alcança do chão: sobe num andaime, com os pés 1,1 m abaixo da fiada do dia */
const andaimes = out => { for (const a of out) { if (a.n !== 'g_pedreiro') continue; const X = a.x + a.f[0] * .7, Z = a.z + a.f[2] * .7; let y = null, m = 1.2; ELS.forEach((e, k) => { const on = aE[k * 4], b = e.bb; if (!/^(bloco|alvenaria|reboco_cinza)$/.test(e.mat) || on <= 0 || on >= 1) return; const d = Math.hypot(Math.max(0, b[0] - X, X - b[3]), Math.max(0, b[2] - Z, Z - b[5])); if (d < m) { m = d; y = e.y0 + (e.y1 - e.y0) * on; } }); a.fiada = y; const h = y === null ? 0 : y - 1.1 - a.y; if (h > .35) { a.and = Math.round(Math.min(h, 4) / .25) * .25; } } };
for (const { id: cen } of api.cenarios) {
  api.trocarCenario(cen); const pl = planoPrevisto(J.cronograma, cen), C = novo(), dias = []; const estadoEm = (t, zera) => { api.mostrarDia(t); chaoDoDia(zera); return equipes(pl, t, C.chao)(); };
  for (let d = 0; d < pl.total; d++) { const t0 = Date.now(), t = d + .5, fr = estadoEm(t, !d), plano = C.planeja(fr, { obra: t > pl.B.A01.ef * .6 && t < pl.total - .5 }), out = arruma(C, plano, fr.some(f => f.id === 'A01')), guarda = out.guarda, falta = [...C.falta];
    andaimes(out); for (const a of out) { const k = C.em(a.x, a.z); a.solo = k >= 0 && C.cl[k] === C.SOLO && Math.abs(C.chao(a.x, a.z) - a.y) < .25; a.nao = 0; }
    for (const [q, bit] of [[.02, 8], [.27, 16], [.8, 32]]) { estadoEm(d + q); C.estado(); for (const a of out) if (!C.valido(a)) a.nao |= bit; for (const g of guarda) if (!firme(C, g)) g.nao |= bit; }
    /* o quarto do dia em que o chão muda tanto que a máquina, ou quase toda a gente, do meio do dia não cabe tem o seu próprio
       plano (o dia inteiro na barra é o primeiro quarto: sem isto, dia de escavação abria sem escavadeira) */
    for (const [q, bit] of [[.1, 8], [.35, 16], [.85, 32]]) { if (out.filter(a => a.ob && !(a.nao & bit)).length > 1 && !out.some(a => MAQ.test(a.n) && !(a.nao & 64) && a.nao & bit)) continue;
      const t2 = d + q, f2 = estadoEm(t2), L = arruma(C, C.planeja(f2, { obra: t2 > pl.B.A01.ef * .6 && t2 < pl.total - .5 })); for (const a of [...L, ...L.guarda]) a.nao = 120 & ~bit; if (!L.some(a => a.ob) && out.some(a => a.ob && !(a.nao & bit))) continue;
      estadoEm(d + (bit === 8 ? .02 : q)); C.estado(); const V = L.filter(a => C.valido(a)); if (!V.some(a => a.ob)) continue; estadoEm(t2); for (const a of [...out, ...guarda]) a.nao |= bit; guarda.push(...L.guarda); andaimes(V); for (const a of V) { const k = C.em(a.x, a.z); a.solo = k >= 0 && C.cl[k] === C.SOLO && Math.abs(C.chao(a.x, a.z) - a.y) < .25; } out.push(...V); }
    dias.push({ acts: fr.map(f => f.id), out, guarda, falta }); process.stdout.write(`${cen} ${d} ${fr.map(f => f.id).join(',')}: ${out.filter(a => a.ob).length} gente (${[8, 16, 32].map(b => out.filter(a => a.ob && !(a.nao & b)).length).join('/')}), ${out.filter(a => /esc|cacamba|betoneira$/.test(a.n)).map(a => a.n).join('+')} falta ${falta.join(' ')} ${Date.now() - t0}ms\n`); }
  cens.push({ cen, dias }); }
if (resto[0] === '--plano') fs.writeFileSync(resto[1], JSON.stringify(cens));
await malhas({ de, obra, cens, VJ, THREE });
