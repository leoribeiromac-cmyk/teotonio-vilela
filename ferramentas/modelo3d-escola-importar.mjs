#!/usr/bin/env node
/* Traz a ESCOLA EM 4D (muros B, C e D, escada, rampas, canteiro e cronograma) para o modelo 3D do app.

     node ferramentas/modelo3d-escola-importar.mjs <pasta dados/ do 4D> modelo3d/<obra>/escola

   Sai em quatro partes, cada uma baixada só quando faz falta:
     index.json  peças (o que aparece e o que sai em cada atividade), janelas da terra e o cronograma
     pronto.bin  a escola pronta (e o chão dela em grade de 25 cm)
     obra.bin    o que só existe durante a obra: demolição, formas, tapumes, acesso provisório
     ferro.bin   as barras da armação

   Datas, durações, sequência e quantidades são as do cronograma de origem: nada é recalculado aqui.
   Fica de fora o que o modelo do app já tem ou o entorno medido mostra melhor: a avenida (guias,
   passeio e pista são os do projeto), os blocos da escola e as muretas que já existem no local.
   Os .bin são o mesmo "M3DP" dos trechos (js/modelo3d/visor.js, desempacotar). */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { abre, infla, pecas } from './modelo3d-escola-leve.mjs';

const [de, para] = process.argv.slice(2); if (!para) { console.error('uso: modelo3d-escola-importar.mjs <dados/ do 4D> <modelo3d/obra/escola>'); process.exit(1); }
const J = n => JSON.parse(fs.readFileSync(path.join(de, n + '.json'), 'utf8'));
const D = J('cena'), C = J('cronograma'), P1 = J('pecas'), P2 = J(P1.resto || 'pecas2');

/* ---------- todas as peças de volta a matrizes ---------- */
const [NV, NT] = P1.tot, M = { pos: new Int16Array(NV * 4), nor: new Int8Array(NV * 4), aux: new Uint8Array(NV * 16), oA: new Uint16Array(NV * 2), idx: new Uint32Array(NT * 3) };
let v = 0, t = 0; for (const K of [P1, P2]) { const r = await pecas(K, new Uint8Array(await infla(K.b)), D, M, v, t); v += r[0]; t += r[1]; }

/* ---------- M3DP ---------- */
function m3dp(root) {
  const arrays = [], dados = []; let o = 0;
  const poe = (a, b) => { a.o = o; arrays.push(a); dados.push(b); o += b.length; const s = -o & 7; if (s) { dados.push(Buffer.alloc(s)); o += s; } return { '@': arrays.length - 1 }; };
  const zz = (it, n) => { const z = new Uint32Array(n); let mx = 0; for (let i = 0; i < n; i++) { const d = it(i); z[i] = (d << 1) ^ (d >> 31); if (z[i] > mx) mx = z[i]; } const w = mx < 256 ? 1 : mx < 65536 ? 2 : 4, b = Buffer.alloc(n * w); for (let k = 0; k < w; k++) for (let i = 0; i < n; i++) b[k * n + i] = z[i] >>> 8 * k; return [w, b]; };
  const vai = x => { if (x && x.tipo === 'mm') { const { a, c } = x, [w, b] = zz(i => a[i] - (i < c ? 0 : a[i - c]), a.length); return poe({ e: 'q', n: a.length, w, c }, b); }
    if (x && x.tipo === 'ix') { const { a } = x, [w, b] = zz(i => a[i] - (i ? a[i - 1] : 0), a.length); return poe({ e: 'd', n: a.length, w }, b); }
    if (x && x.tipo === 'u8') return poe({ e: 'r', n: x.a.length, w: 1 }, Buffer.from(x.a.buffer, x.a.byteOffset, x.a.length));
    if (Array.isArray(x)) return x.map(vai); if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, vai(y)])); return x; };
  const H = Buffer.from(JSON.stringify({ root: vai(root), arrays })), base = (12 + H.length + 7) & ~7, cab = Buffer.alloc(base); cab.write('M3DP', 0, 'latin1'); cab.writeUInt32LE(1, 4); cab.writeUInt32LE(H.length, 8); H.copy(cab, 12);
  return zlib.gzipSync(Buffer.concat([cab, ...dados]), { level: 9 });
}
const mm = (a, c) => ({ tipo: 'mm', a, c }), ix = a => ({ tipo: 'ix', a }), u8 = a => ({ tipo: 'u8', a });

/* ---------- que peça vai em que parte ---------- */
const FORA = e => /^~GUIA/.test(e.id) || e.cam === 'pred' || (e.cam === 'exm') || !e.cam;
const parte = e => FORA(e) ? null : e.cam === 'arm' ? 'ferro' : /^(novo|acab|fund)$/.test(e.cam) ? 'pronto' : 'obra';
const elems = [], num = new Map(); D.elems.forEach((e, k) => { const p = parte(e); if (p) { num.set(k, elems.length); elems.push({ e, k, p }); } });
if (elems.length > 250) throw new Error('peças demais para um byte: ' + elems.length);

/* sombra do ambiente (o quanto de céu cada ponto vê), tirada da luz assada do 4D na obra pronta */
const ceu = i => (M.aux[i * 16 + 5] / 255) ** 2 * D.lm; const R = []; for (let i = 0; i < NV; i += 7) if (M.nor[i * 4 + 1] > 110) R.push(ceu(i)); R.sort((a, b) => a - b); const cheio = R[Math.floor(R.length * .9)];
const aberto = i => { const ny = M.nor[i * 4 + 1] / 127; return Math.round(255 * Math.min(1, Math.max(.12, ceu(i) / (cheio * (.62 + .38 * ny))))); };

function malha(nome) {
  const L = elems.filter(x => x.p === nome && x.e.vn); let nv = 0, nt = 0; for (const { e } of L) { nv += e.vn; nt += e.fn; }
  const p = new Int32Array(nv * 3), n = new Int8Array(nv * 3), el = new Uint8Array(nv), ao = new Uint8Array(nv), o0 = new Uint8Array(nv), o1 = new Uint8Array(nv), I = new Uint32Array(nt * 3); let a = 0, b = 0;
  for (const { e, k } of L) { const z = num.get(k), d = a - e.vi;
    for (let i = 0; i < e.vn; i++, a++) { const s = e.vi + i; for (let c = 0; c < 3; c++) { p[a * 3 + c] = Math.round(M.pos[s * 4 + c] * D.q * 1000); n[a * 3 + c] = M.nor[s * 4 + c]; } el[a] = z; ao[a] = aberto(s); o0[a] = M.oA[s * 2] & 255; o1[a] = M.oA[s * 2] >> 8; }
    for (let i = e.fi * 3; i < (e.fi + e.fn) * 3; i++) I[b++] = M.idx[i] + d; }
  const col = Int8Array.from({ length: nv * 3 }, (_, i) => n[(i % nv) * 3 + (i / nv | 0)]);   // normal por colunas: comprime melhor
  return { nv, nt, p: mm(p, 3), n: u8(new Uint8Array(col.buffer)), el: u8(el), ao: u8(ao), o0: u8(o0), o1: u8(o1), i: ix(I) };
}

/* ---------- o chão: três alturas (antes, escavado, pronto) e a janela de cada célula, em grade de 25 cm ---------- */
const jT = J('terreno'), bT = await abre(jT), W = jT.w, H = jT.h, N = W * H, d16 = new Int16Array(bT, 0, N * 3), alt = [0, 1, 2].map(k => { const a = d16.slice(k * N, (k + 1) * N); for (let i = 0; i < N; i++) if (i % W) a[i] += a[i - 1]; return a; });
const mu = new Uint8Array(bT, N * 6, N * 3), PAS = 2, naEscola = i => { const c = mu[i], f = mu[N + i]; return (c >= 1 && c <= 4) || f === 5 || f === 6 || f === 9 || f === 10; };
let c0 = 1e9, c1 = -1, r0 = 1e9, r1 = -1; for (let i = 0; i < N; i++) if (naEscola(i)) { const c = i % W, r = i / W | 0; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
c0 = Math.max(0, (c0 & ~1) - 4); r0 = Math.max(0, (r0 & ~1) - 4); const w = Math.min((W - 1 - c0) / PAS, Math.ceil((c1 - c0) / PAS) + 2 | 0) + 1 | 0, h = Math.min((H - 1 - r0) / PAS, Math.ceil((r1 - r0) / PAS) + 2 | 0) + 1 | 0;
const de8 = (a, k) => Uint8Array.from({ length: w * h }, (_, i) => a[k * N + (r0 + (i / w | 0) * PAS) * W + c0 + (i % w) * PAS]), hs = alt.map(a => Int32Array.from({ length: w * h }, (_, i) => a[(r0 + (i / w | 0) * PAS) * W + c0 + (i % w) * PAS]));
const zona = Uint8Array.from({ length: w * h }, (_, i) => naEscola((r0 + (i / w | 0) * PAS) * W + c0 + (i % w) * PAS) ? 1 : 0);
/* o passeio, a guia e a pista são os do modelo do app: onde ele já tem piso, o chão da escola passa 6 cm por baixo */
const raizModelo = path.join(para, '..'), piso = new Float32Array(w * h).fill(NaN), pista = new Uint8Array(w * h), borda = new Float32Array(h).fill(-1e3), DESL = [177.75, 294.5, -5], X0 = -39 + c0 / 8, Z0 = 49 - r0 / 8, G = PAS / 8;
{ const visor = fs.readFileSync(new URL('../js/modelo3d/visor.js', import.meta.url), 'utf8'), a = visor.indexOf('function desempacotar(ab) {'), desempacotar = new Function(visor.slice(a, visor.indexOf('\n}\n', a) + 2) + '\nreturn desempacotar;')(), ind = JSON.parse(fs.readFileSync(path.join(raizModelo, 'index.json'), 'utf8'));
  for (const t of ind.tiles || []) { const f = path.join(raizModelo, 'tiles', t.id + '.bin'); if (!fs.existsSync(f)) continue; const u = zlib.gunzipSync(fs.readFileSync(f)), T = desempacotar(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
    for (const [nome, m] of [...Object.entries(T.surf || {}), ...(T.mesh || []).filter(m => /^(guia|tampa)$/.test(m.m)).map(m => [m.m, m])]) { const P = m.p, I = m.i, rua = /^(asfalto|rigido|sarjeta|ciclovia)$/.test(nome); if (!P || !I) continue; for (let k = 0; k < I.length; k += 3) { const V = [0, 1, 2].map(j => { const q = I[k + j] * 3; return [(P[q] + DESL[0] - X0) / G, (P[q + 1] + DESL[1] + Z0) / G, P[q + 2] + DESL[2]]; }), [A, B, D3] = V;
      if (rua) for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], D3[1]))), yf = Math.min(h - 1, Math.floor(Math.max(A[1], B[1], D3[1]))); y <= yf; y++) for (const [p, q] of [[A, B], [B, D3], [D3, A]]) if ((p[1] <= y) !== (q[1] <= y)) { const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); if (x < 40 && x > borda[y]) borda[y] = x; }
      const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], D3[0]) - .3)), x1 = Math.min(w - 1, Math.floor(Math.max(A[0], B[0], D3[0]) + .3)), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], D3[1]) - .3)), y1 = Math.min(h - 1, Math.floor(Math.max(A[1], B[1], D3[1]) + .3)); if (x0 > x1 || y0 > y1) continue; const d = (B[0] - A[0]) * (D3[1] - A[1]) - (B[1] - A[1]) * (D3[0] - A[0]); if (Math.abs(d) < 1e-7) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = ((x - A[0]) * (D3[1] - A[1]) - (y - A[1]) * (D3[0] - A[0])) / d, r = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / d; if (s < -.1 || r < -.1 || s + r > 1.1) continue; const z = A[2] + s * (B[2] - A[2]) + r * (D3[2] - A[2]), i = y * w + x; if (rua && s >= 0 && r >= 0 && s + r <= 1) pista[i] = 1; if (!(piso[i] <= z)) piso[i] = z; } } } } }
const cobre = new Uint8Array(w * h); let nCob = 0, dif = []; for (let i = 0; i < w * h; i++) if (!Number.isNaN(piso[i])) { cobre[i] = 1 + 2 * pista[i]; nCob++; dif.push(hs[2][i] / 1000 - piso[i]); hs[2][i] = Math.min(hs[2][i], Math.round(piso[i] * 1000) - 60); }
dif.sort((a, b) => a - b); console.log('células sob piso do modelo:', nCob, 'chão da escola − piso do modelo (m): p10', dif[dif.length * .1 | 0]?.toFixed(3), 'mediana', dif[dif.length >> 1]?.toFixed(3), 'p90', dif[dif.length * .9 | 0]?.toFixed(3));
const chao = { w, h, x: -39 + c0 / 8, z: 49 - r0 / 8, passo: PAS / 8, h0: mm(hs[0], 1), h1: mm(hs[1], 1), h2: mm(hs[2], 1), ca: u8(de8(mu, 0)), fa: u8(de8(mu, 1)), ph: u8(de8(mu, 2)), zona: u8(zona), cobre: u8(cobre),   // cobre: 1 = o modelo do app já tem piso ali; 3 = é a pista
  piso: mm(Int32Array.from(piso, z => Number.isNaN(z) ? 0 : Math.round(z * 1000)), 1), borda: mm(Int32Array.from(borda, x => Math.round((X0 + x * G) * 1000)), 1) };   // cota do piso do app e o x da beira da pista em cada linha da grade

/* ---------- barras ---------- */
const jB = J('barras'), bB = await abre(jB), NS = D.ns, s16 = new Int16Array(bB, 0, NS * 6), so = new Uint16Array(bB, NS * 12, NS), br = new Int32Array(NS * 6), bo = new Uint8Array(NS); for (let c = 0; c < 6; c++) { let s = 0; for (let i = 0; i < NS; i++) { s = (s + s16[c * NS + i]) << 16 >> 16; br[i * 6 + c] = Math.round(s * D.q * 1000); } } for (let i = 0; i < NS; i++) bo[i] = so[i] >> 8;
const ferro = { n: NS, b: mm(br, 6), o: u8(bo) };

fs.mkdirSync(para, { recursive: true }); const pesos = {};
const grava = (n, b) => { fs.writeFileSync(path.join(para, n), b); pesos[n] = b.length; };
grava('pronto.bin', m3dp({ malha: malha('pronto'), chao })); grava('obra.bin', m3dp({ malha: malha('obra') })); grava('ferro.bin', m3dp(ferro));
/* a ficha da peça leva a medida; comentário de contrato, preço ou pendência fica na origem (repositório público) */
const INTERNO = /preço|contrato|TA \d|estimad|defini|confirmar|conferir|verificar|projeto estrutural|decid|decisão|medição|cobr|pleito|custo|pendência|minuta|diferença|alternativa|tensão|kN|kPa|resistente|FS |vento|deslocado|não segura|não são|não muda|passa a|de quem|Rev\. ?\d|\d\/\d{4}/i;
const limpa = t => { const f = t.replace(/\b(Rev)\. /g, '$1\u00a0').split(/(?<=[.;])\s+/)[0].replace(/\u00a0/g, '. ').replace(/;$/, '.'); return INTERNO.test(f) ? '' : f.replace(/^Rev\. C: /, '').replace(/^./, c => c.toUpperCase()); };
const ficha = ({ e, p }) => { const o = { id: e.id, p, m: e.mat, y: [e.y0, e.y1], md: e.modo, lg: e.larg, bb: e.bb }; for (const [a, b] of [['on', 'on'], ['off', 'off'], ['sai', 'sai'], ['nome', 'nome'], ['info', 'info'], ['cam', 'cam'], ['conc', 'conc'], ['par', 'par']]) if (e[a] !== undefined && e[a] !== null && e[a] !== '') o[b] = e[a]; if (o.nome) o.nome = o.nome.replace('muro d,', 'muro D,'); if (o.info && !(o.info = limpa(o.info))) delete o.info; if (p === 'ferro') Object.assign(o, { si: e.si, sn: e.sn, raio: e.raio }); return o; };
/* do cronograma vai só o que a linha do tempo usa (o repositório é público: observação e recado interno ficam na origem) */
const soCampos = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const crono = { inicio: C.inicio, feriados: C.feriados, frentes: C.frentes, atividades: C.atividades.map(a => ({ ...soCampos(a, ['id', 'frente', 'nome', 'dur', 'pred']), esp: a.esp || 0 })), cenarios: C.cenarios.map(c => ({ ...soCampos(c, ['id', 'nome']), acts: Object.fromEntries(Object.entries(c.acts || {}).map(([k, a]) => [k, soCampos(a, ['dur', 'pred', 'esp'])])) })) };
grava('index.json', Buffer.from(JSON.stringify({ formato: 'ESCOLA-4D', imagens: false, v: 1, versao: process.env.VERSAO || '', q: D.q, tex: D.tex, elems: elems.map(ficha), janelas: D.grid.TW, cronograma: crono, cotas: (D.cotas || []).filter(c => !c.el || elems.some(x => x.e.id === c.el)) })));
console.log(pesos, elems.length + ' peças', `chão ${w}×${h}`);
