/* formato leve dos dados: abre o que build/leve.mjs gravou.
   Cada arquivo é { leve: 1, s: [[nome, quantos, planos], ...], ..., b: base64 do gzip }. Um "s" é uma coluna de números pequenos: o resto entre o valor e o que
   já se podia prever pelos vizinhos, em zigue-zague, um byte por plano. Malha: os triângulos vêm em ordem de vizinhança (cada um pendurado numa aresta já vista),
   a posição sai do paralelogramo do vizinho e a normal da face sai da própria geometria. As mesmas contas servem para gravar: mudou aqui, rode o gravador de novo. */
export const PIL = 48, FACE = 32;

/* colunas do arquivo */
export class Colunas {
  constructor(J, u) { this.J = J; this.u = u; this.m = {}; let o = 0; for (const [n, q, p] of J.s) { this.m[n] = [o, q, p]; o += q * p; } }
  /* com sinal */
  z(n) { const c = this.m[n]; if (!c) return new Int32Array(0); const [o, q, p] = c, u = this.u, r = new Int32Array(q); for (let i = 0; i < q; i++) { let v = u[o + i]; if (p > 1) v |= u[o + q + i] << 8; if (p > 2) v |= u[o + 2 * q + i] << 16; r[i] = v >>> 1 ^ -(v & 1); } return r; }
  /* sem sinal */
  n(n) { const c = this.m[n]; if (!c) return new Int32Array(0); const [o, q, p] = c, u = this.u; if (p === 1) return u.subarray(o, o + q); const r = new Int32Array(q); for (let i = 0; i < q; i++) r[i] = u[o + i] | u[o + q + i] << 8 | (p > 2 ? u[o + 2 * q + i] << 16 : 0); return r; }
}

/* ligação: quem é cada canto e de quem cada vértice novo é vizinho.
   T[v] = 0: pendurado na aresta (a, b) do triângulo a, b, c. 1: começo de um pedaço (A = anterior, anterior, triângulo). 2: segundo ou terceiro canto do começo */
export function liga(L, px, nts) {
  const E = L.n(px + 'e'), N = L.n(px + 'n'); let nt = 0; for (const t of nts) nt += t; const F = new Uint32Array(nt * 3), T = new Uint8Array(N.length), A = new Int32Array(N.length * 3), pi = new Int32Array((PIL + 6) * 3), partes = [];
  let e = 0, n = 0, nx = 0, f = 0, tp = 0; const poe = (a, b, c) => { pi[tp] = a; pi[tp + 1] = b; pi[tp + 2] = c; tp += 3; }, novo = (t, a, b, c) => { T[nx] = t; A[nx * 3] = a; A[nx * 3 + 1] = b; A[nx * 3 + 2] = c; return nx++; };
  for (const t of nts) { const v0 = nx, f0 = f; tp = 0;
    for (let i = 0; i < t; i++) { const d = E[e++];
      if (d < 63) { const o = tp - 3 * (d + 1), a = pi[o], b = pi[o + 1], c = pi[o + 2]; pi.copyWithin(o, o + 3, tp); tp -= 3; const k = N[n++], v = k ? nx - k : novo(0, a, b, c); F[f++] = b; F[f++] = a; F[f++] = v; if (tp >= PIL * 3) { pi.copyWithin(0, 6, tp); tp -= 6; } poe(a, v, b); poe(v, b, a); }
      else { let k = N[n++]; const p = Math.max(nx - 1, 0), a = k ? nx - k : novo(1, p, p, f / 3), b = (k = N[n++]) ? nx - k : novo(2, a, a, 0), c = (k = N[n++]) ? nx - k : novo(2, b, a, 0); F[f++] = a; F[f++] = b; F[f++] = c; tp = 0; poe(a, b, c); poe(b, c, a); poe(c, a, b); } }
    partes.push({ vi: v0, vn: nx - v0, fi: f0 / 3, fn: t }); }
  return { F, T: T.subarray(0, nx), A: A.subarray(0, nx * 3), nv: nx, nt, partes };
}

/* o que se espera de um vértice pendurado: 0 o vizinho, 1 a média da aresta, 2 o paralelogramo, 3 mistura */
export const preve = (m, a, b, c) => m === 0 ? a : m === 1 ? (a + b) >> 1 : m === 2 ? a + b - c : (3 * (a + b) - 2 * c + 2) >> 2;
export function coluna(M, m, S, P, sai, passo, o, mask = 0) { /* S = começos, P = pendurados */
  const { T, A, nv } = M; let s = 0, p = 0; for (let v = 0, w = o; v < nv; v++, w += passo) { let r; const a = A[v * 3]; if (T[v]) r = (v ? sai[a * passo + o] : 0) + S[s++]; else r = preve(m, sai[a * passo + o], sai[A[v * 3 + 1] * passo + o], sai[A[v * 3 + 2] * passo + o]) + P[p++]; sai[w] = mask ? r & mask : r; }
}
/* posição: ou repete a de um vértice recente (canto de caixa visto por outra face: distância em R), ou a conta de cima. m = previsão de cada eixo */
export function posicoes(M, m, L, px, sai) { const { T, A, nv } = M, R = L.n(px + 'r'), S = [0, 1, 2].map(c => L.z(px + c + 's')), P = [0, 1, 2].map(c => L.z(px + c + 'p')); let s = 0, p = 0; for (let v = 0, w = 0; v < nv; v++, w += 3) { const d = R[v]; if (d) { const q = w - d * 3; sai[w] = sai[q]; sai[w + 1] = sai[q + 1]; sai[w + 2] = sai[q + 2]; continue; } const a = A[w] * 3; if (T[v]) { for (let c = 0; c < 3; c++) sai[w + c] = (v ? sai[a + c] : 0) + S[c][s]; s++; } else { const b = A[w + 1] * 3, e = A[w + 2] * 3; for (let c = 0; c < 3; c++) sai[w + c] = preve(m[c], sai[a + c], sai[b + c], sai[e + c]) + P[c][p]; p++; } } }
/* normal: a da face, encostada numa das últimas usadas; no pedaço liso ela só se repete */
export function normalDaFace(P, F, t, U, n) { const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-9) return [0, 127, 0]; x /= l; y /= l; z /= l; let me = .985 * 127, k = -1; for (let i = 0; i < n; i++) { const d = x * U[i * 3] + y * U[i * 3 + 1] + z * U[i * 3 + 2]; if (d > me) { me = d; k = i; } } return k < 0 ? [Math.round(x * 127), Math.round(y * 127), Math.round(z * 127)] : [U[k * 3], U[k * 3 + 1], U[k * 3 + 2]]; }
export function normais(M, P, S, H, sai, passo, o) { const { T, A, F, nv } = M, U = new Int32Array(FACE * 3); let n = 0, w = 0, s = 0, h = 0; for (let v = 0; v < nv; v++) { const q = v * passo + o; if (T[v] === 1) { const r = normalDaFace(P, F, A[v * 3 + 2], U, n), x = r[0] + S[s++], y = r[1] + S[s++], z = r[2] + S[s++]; sai[q] = x; sai[q + 1] = y; sai[q + 2] = z; let k = 0; for (; k < n; k++) if (U[k * 3] === x && U[k * 3 + 1] === y && U[k * 3 + 2] === z) break; if (k === n) { U[w * 3] = x; U[w * 3 + 1] = y; U[w * 3 + 2] = z; w = (w + 1) % FACE; if (n < FACE) n++; } }
    else { const a = A[v * 3] * passo + o, b = A[v * 3 + 1] * passo + o; for (let c = 0; c < 3; c++) sai[q + c] = (sai[a + c] + sai[b + c] >> 1) + (T[v] ? S[s++] : H[h++]); } } }
/* sombra dos vizinhos: até quatro grupos por vértice; os da aresta são esperados, os outros vêm escritos. I, V: 4 bytes por vértice */
export function grupos(nv, de, R, QN, QI, QV, I, V, qv, passo = 4, oi = 0, ov = 0) { let r = 0, n = 0, i2 = 0; const g = new Int32Array(16), w = new Int32Array(16), viz = [0, 0];
  for (let v = 0; v < nv; v++) { de(v, viz); let m = 0; const a = viz[0], b = viz[1]; for (let l = 0; l < 2; l++) { const q = l ? b : a; if (q < 0) continue; for (let k = 0; k < 4; k++) { const x = I[q * passo + oi + k]; if (x === 255) break; let j = 0; while (j < m && g[j] !== x) j++; if (j === m) { g[m] = x; w[m++] = 0; } w[j] += V[q * passo + ov + k]; } if (a === b) { for (let j = 0; j < m; j++) w[j] *= 2; break; } }
    let k = 0; const p = v * passo; for (let j = 0; j < m; j++) { const x = Math.round(w[j] / 2 / qv) + R[r++]; if (x > 0) { I[p + oi + k] = g[j]; V[p + ov + k++] = Math.min(255, x * qv); } } let nn = QN[n++]; while (nn--) { I[p + oi + k] = QI[i2]; V[p + ov + k++] = Math.min(255, QV[i2++] * qv); } for (; k < 4; k++) { I[p + oi + k] = 255; V[p + ov + k] = 0; } } }
/* cor assada em três contas (verde, vermelho menos verde, azul menos verde), cada passo valendo q */
export const juntaCor = (g, r, b, q, s, o) => { const G = g * q, R = (g + r) * q, B = (g + b) * q; s[o] = R < 0 ? 0 : R > 255 ? 255 : R; s[o + 1] = G < 0 ? 0 : G > 255 ? 255 : G; s[o + 2] = B < 0 ? 0 : B > 255 ? 255 : B; };
/* grade: previsão pela mediana de esquerda, cima e o plano dos dois */
export const med = (a, b, c) => { const mi = a < b ? a : b, ma = a < b ? b : a; return c >= ma ? mi : c <= mi ? ma : a + b - c; };
export function plano(R, w, h, sai) { for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) sai[i] = (k ? sai[i - 1] : 0) + (j ? sai[i - w] - (k ? sai[i - w - 1] : 0) : 0) + R[i]; return sai; }
export function grade(R, w, h, sai) { for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) sai[i] = (j ? k ? med(sai[i - 1], sai[i - w], sai[i - w - 1]) : sai[i - w] : k ? sai[i - 1] : 0) + R[i]; return sai; }

const respira = () => new Promise(q => setTimeout(q));
/* listas de números (posição das árvores...): cada coluna guardada em inteiros, com as casas decimais que tinha */
function tabelas(J, L) { for (const [k, { n, c }] of Object.entries(J.tab || {})) { const N = L.n(k + '_'), o = Array.from({ length: n }, (_, i) => new Array(N[i])); c.forEach(([casas, dif], j) => { const v = L.z(k + '_' + j), e = 10 ** casas; let a = 0, q = 0; for (let i = 0; i < n; i++) if (j < N[i]) { a = dif ? a + v[q] : v[q]; q++; o[i][j] = a / e; } }); J[k] = o; } }
export const infla = async s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };

/* ---------- cada arquivo de volta ao desenho antigo ---------- */
const zzig = { cor(M, L, px, q, sai, passo, o, J, tmp) { const n = M.nv; for (let c = 0; c < 3; c++) coluna(M, J.m[px + c], L.z(px + c + 's'), L.z(px + c + 'p'), tmp, 3, c); for (let i = 0; i < n; i++) juntaCor(tmp[i * 3], tmp[i * 3 + 1], tmp[i * 3 + 2], q, sai, i * passo + o); } };
/* peças: enche direto as matrizes da placa a partir do vértice v0 e do triângulo t0, e acerta vi, vn, fi, fn de cada peça. devolve [vértices, triângulos] */
export async function pecas(J, u8, D, d, v0, t0) {
  const L = new Colunas(J, u8), M = liga(L, '', J.p.map(p => p[1])), n = M.nv, p = new Int32Array(n * 3), t = new Int32Array(n * 3); await respira();
  posicoes(M, J.m.p, L, 'p', p); normais(M, p, L.z('ns'), L.z('np'), t, 3, 0); for (let i = 0, a = v0 * 4; i < n; i++, a += 4) for (let c = 0; c < 3; c++) { d.pos[a + c] = p[i * 3 + c]; d.nor[a + c] = t[i * 3 + c]; } await respira();
  zzig.cor(M, L, 'a', J.ql, d.aux, 16, v0 * 16, J, t); zzig.cor(M, L, 'b', J.ql, d.aux, 16, v0 * 16 + 4, J, t); await respira();
  const o = new Int32Array(n); coluna(M, J.m.o, L.z('os'), L.z('op'), o, 1, 0); for (let i = 0; i < n; i++) d.oA[(v0 + i) * 2] = Math.min(65535, o[i] * J.qo);
  grupos(n, (v, r) => { r[0] = v ? M.A[v * 3] : -1; r[1] = v ? M.A[v * 3 + 1] : -1; }, L.z('gr'), L.n('gq'), L.n('gi'), L.n('gv'), d.aux, d.aux, J.qv, 16, v0 * 16 + 8, v0 * 16 + 12);
  for (let i = 0, a = t0 * 3; i < M.nt * 3; i++) d.idx[a + i] = M.F[i] + v0;
  J.p.forEach(([k], i) => { const e = D.elems[k], q = M.partes[i]; e.vi = v0 + q.vi; e.vn = q.vn; e.fi = t0 + q.fi; e.fn = q.fn; for (let v = e.vi, f = v + e.vn; v < f; v++) d.pos[v * 4 + 3] = k; }); await respira(); return [n, M.nt]; }

const REFAZ = {
  /* 6 posições em diferença, ordem, luz antes e depois, grupos */
  barras(J, u) { const L = new Colunas(J, u), n = J.n, b = new ArrayBuffer(n * 28), M = { nv: n, T: new Uint8Array(n).fill(1), A: Int32Array.from({ length: n * 3 }, (_, i) => Math.max(0, (i / 3 | 0) - 1)) }, d16 = new Int16Array(b, 0, n * 6), o16 = new Uint16Array(b, n * 12, n), s8 = new Uint8Array(b), t = new Int32Array(n * 3), x = new Uint8Array(n * 8);
    for (let c = 0; c < 6; c++) { const r = L.z('p' + c); for (let i = 0; i < n; i++) d16[c * n + i] = r[i]; } coluna(M, 0, L.z('os'), [], t, 1, 0); for (let i = 0; i < n; i++) o16[i] = t[i];
    for (const [k, px] of ['a', 'b'].entries()) { zzig.cor(M, L, px, J.ql, x, 3, 0, J, t); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) s8[n * (14 + k * 3 + c) + i] = x[i * 3 + c]; }
    grupos(n, (v, r) => { r[0] = r[1] = v - 1; }, L.z('gr'), L.n('gq'), L.n('gi'), L.n('gv'), x, x, J.qv, 8, 0, 4); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { s8[n * (20 + c) + i] = x[i * 8 + c]; s8[n * (24 + c) + i] = x[i * 8 + 4 + c]; } return b; },
  /* alturas em grade de w por h (três estados), marcas e a malha adaptativa por quadra */
  terreno(J, u) { const L = new Colunas(J, u), { w, h, nn, nt } = J, n = w * h, b = new ArrayBuffer(n * 9 + nn * 4 + nt * 12), h0 = plano(L.z('h0'), w, h, new Int32Array(n)), d16 = new Int16Array(b, 0, n * 3), u8 = new Uint8Array(b); for (let k = 0; k < 3; k++) u8.set(L.n('m' + k), n * 6 + n * k);
    for (let k = 0; k < 3; k++) { const x = k ? plano(L.z('h' + k), w, h, new Int32Array(n)) : h0; for (let i = 0, a = 0; i < n; i++) { const v = k ? x[i] + h0[i] : x[i]; d16[k * n + i] = i % w ? v - a : v; a = v; } }
    const M = liga(L, '', [nt]), t = new Int32Array(nn * 2); for (let c = 0; c < 2; c++) coluna(M, J.m['g' + c], L.z('g' + c + 's'), L.z('g' + c + 'p'), t, 2, c); const no = new Uint16Array(nn * 2), it = new Int32Array(nt * 3); for (let i = 0; i < nn; i++) { no[i] = t[i * 2]; no[nn + i] = t[i * 2 + 1]; } for (let i = 0, a = 0; i < it.length; i++) { it[i] = M.F[i] - a; a = M.F[i]; } u8.set(new Uint8Array(no.buffer), n * 9); u8.set(new Uint8Array(it.buffer), n * 9 + nn * 4); return b; },
  /* luz do chão: três estados de cor e, por estado, os grupos que fazem sombra */
  luz_ter(J, u) { const L = new Colunas(J, u), { w, h } = J, n = w * h, s = new Uint8Array(n * 33), g = [0, 1, 2].map(() => new Int32Array(n)), c3 = new Uint8Array(3), x = new Uint8Array(n * 8);
    for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) grade(L.z('c' + k + c), w, h, g[c]); const q = [0, 0, 0]; for (let i = 0; i < n; i++) { juntaCor(g[0][i], g[1][i], g[2][i], J.ql, c3, 0); for (let c = 0; c < 3; c++) { s[(k * 3 + c) * n + i] = i % w ? c3[c] - q[c] : c3[c]; q[c] = c3[c]; } }
      grupos(n, (v, r) => { r[0] = v % w ? v - 1 : v - w; r[1] = v >= w ? v - w : v - 1; }, L.z(k + 'r'), L.n(k + 'q'), L.n(k + 'i'), L.n(k + 'v'), x, x, J.qv, 8, 0, 4); for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) { s[(9 + k * 4 + c) * n + i] = x[i * 8 + c]; s[(21 + k * 4 + c) * n + i] = x[i * 8 + 4 + c]; } } return s.buffer; },
  /* veículos, máquinas, pessoas: cada item no lugar em que vida.js procura */
  vida(J, u) { const L = new Colunas(J, u), nomes = Object.keys(J.itens), M = liga(L, '', nomes.map(n => J.itens[n].nt)), n = M.nv, col = {}; for (const [c, k] of J.c) { col[c] = new Int32Array(n * k); }
    posicoes(M, J.m.p, L, 'p', col.p); for (const [c, k] of J.c) if (c !== 'n' && c !== 'p') for (let j = 0; j < k; j++) coluna(M, J.m[c + j], L.z(c + j + 's'), L.z(c + j + 'p'), col[c], k, j); normais(M, col.p, L.z('ns'), L.z('np'), col.n, 3, 0);
    let o = 0; nomes.forEach((nome, i) => { const it = J.itens[nome], q = M.partes[i]; it.nv = q.vn; it.o = o; o += q.vn * (12 + (it.m ? 6 : 0) + (it.w ? 4 : 0) + (it.s ? 12 : 0) + 7) + it.nt * 6; o += -o & 3; }); const b = new ArrayBuffer(o), dv = new DataView(b), s8 = new Uint8Array(b);
    nomes.forEach((nome, i) => { const it = J.itens[nome], { vi, vn, fi } = M.partes[i]; let o = it.o; const p16 = (c, k0, k1, k, pa, de) => { for (let v = 0; v < vn; v++) for (let j = k0; j < k1; j++) dv.setInt16(o + (v * pa + de + j - k0) * 2, col[c][(vi + v) * k + j], true); }, p8 = (c, k) => { for (let v = 0; v < vn; v++) for (let j = 0; j < k; j++) s8[o + v * k + j] = col[c][(vi + v) * k + j]; o += vn * k; };
      p16('p', 0, 3, 3, 4, 0); p16('m', 0, 1, 1, 4, 3); o += vn * 8; p16('q', 0, 2, 2, 2, 0); o += vn * 4; if (it.m) { p16('b', 0, 3, 3, 3, 0); o += vn * 6; } if (it.w) p8('w', 4); if (it.s) { p8('j', 4); p8('s', 4); p16('t', 0, 2, 2, 2, 0); o += vn * 4; } for (let k = 0; k < it.nt * 3; k++) dv.setUint16(o + k * 2, M.F[fi * 3 + k] - vi, true); o += it.nt * 6; p8('n', 3); p8('c', 4); }); return b; },
  /* cidade: um bloco por quadra, colunas em diferença como cidade.js lê */
  cidade(J, u) { const L = new Colunas(J, u); tabelas(J, L); const M = liga(L, '', J.blocos.map(b => b.nt)), n = M.nv, col = {}; for (const [c, k] of J.c) col[c] = new Int32Array(n * k);
    posicoes(M, J.m.p, L, 'p', col.p); for (const [c, k] of J.c) if (c !== 'n' && c !== 'p') for (let j = 0; j < k; j++) coluna(M, J.m[c + j], L.z(c + j + 's'), L.z(c + j + 'p'), col[c], k, j); normais(M, col.p, L.z('ns'), L.z('np'), col.n, 3, 0); let o = 0; J.blocos.forEach((b, i) => { b.nv = M.partes[i].vn; b.o = o; o += b.nv * 19; o += -o & 3; o += b.nt * 12; });
    const D = new ArrayBuffer(o), dv = new DataView(D), s8 = new Uint8Array(D); J.blocos.forEach((b, i) => { const { vi, vn, fi } = M.partes[i]; let o = b.o; const p16 = (c, k, j, dif) => { let a = 0; for (let v = 0; v < vn; v++, o += 2) { const x = col[c][(vi + v) * k + j]; dv.setInt16(o, dif ? x - a : x, true); a = x; } }, p8 = (c, k, j) => { let a = 0; for (let v = 0; v < vn; v++, o++) { const x = col[c][(vi + v) * k + j]; s8[o] = x - a; a = x; } };
      for (let j = 0; j < 3; j++) p16('p', 3, j, true); p16('m', 1, 0, false); for (let j = 0; j < 3; j++) p8('n', 3, j); p8('a', 1, 0); for (let j = 0; j < 3; j++) p8('c', 3, j); for (let j = 0; j < 2; j++) p16('q', 2, j, true); o = b.o + Math.ceil((o - b.o) / 4) * 4; const ni = b.nt * 3; let a = 0; for (let k = 0; k < ni; k++) { const x = M.F[fi * 3 + k] - vi, d = x - a; a = x; s8[o + k] = d; s8[o + ni + k] = d >> 8; s8[o + 2 * ni + k] = d >> 16; s8[o + 3 * ni + k] = d >> 24; } }); return D; },
  /* máscaras do chão: cada linha é a diferença para a de cima; camada repetida só aponta para a outra */
  zonas(J, u) { const L = new Colunas(J, u), { w, h, q } = J, n = w * h, r = new Uint8Array(n * 12); for (let k = 0; k < 12; k++) { if (q[k] !== k) { r.copyWithin(k * n, q[k] * n, (q[k] + 1) * n); continue; } const s = L.n('z' + k), o = k * n; r.set(s, o); for (let i = o + w, f = o + n; i < f; i++) r[i] += r[i - w]; } return r.buffer; },
  /* malha leve do toque: nove números por triângulo */
  prox(J, u) { const L = new Colunas(J, u), M = liga(L, '', J.nt), p = new Int32Array(M.nv * 3); posicoes(M, J.m.p, L, 'p', p); const r = new Int16Array(M.nt * 9); for (let i = 0; i < M.nt * 3; i++) for (let c = 0; c < 3; c++) r[i * 3 + c] = p[M.F[i] * 3 + c]; Object.keys(J.ix).forEach((k, i) => { const q = M.partes[i]; J.ix[k] = [q.fi * 9, q.fn * 9]; }); return r.buffer; },
};
/* qualquer arquivo com "b": no formato leve ou no antigo */
export const abre = async J => { const b = await infla(J.b); return J.leve ? REFAZ[J.leve](J, new Uint8Array(b)) : b; };

/* ---------- peças em dois tempos ----------
   primeiro: o que existe até a data da abertura; resto(): tudo. Cada um devolve o arquivo no formato cheio (o mesmo que malha.py grava) e um D
   com nv e nt do que chegou e a lista de peças na mesma ordem de sempre (o número da peça vale), com vn = 0 na que falta. Enquanto a peça não chega, fn = 0. Aceita também o arquivo antigo, que vem inteiro no primeiro. */
export function pecasEmDois(D, J, js) {
  if (!J.leve) return { primeiro: infla(J.b).then(b => ({ b, D })), resto: async () => null };
  const mat = (nv, nt) => ({ pos: new Int16Array(nv * 4), nor: new Int8Array(nv * 4), aux: new Uint8Array(nv * 16), oA: new Uint16Array(nv * 2), idx: new Uint32Array(nt * 3) }), fez = [], tem = D.elems.filter(e => e.vn); for (const e of tem) e.fn = 0; let d1, v1, t1, onde;
  const poe = async (K, d, v, t) => { const b = await infla(K.b); K.b = ''; await respira(); const r = pecas(K, new Uint8Array(b), D, d, v, t); for (const [k] of K.p) fez.push(D.elems[k]); return r; };
  const sai = (d, nv, nt) => { const ja = new Set(fez), elems = D.elems.map(e => ja.has(e) || !e.vn ? e : { ...e, vn: 0, fn: 0 }), r = { b: cheias(d, nv, nt, elems), D: { ...D, nv, nt, elems } }; return r; };
  return { primeiro: (async () => { d1 = mat(...J.n); [v1, t1] = await poe(J, d1, 0, 0); onde = fez.map(e => [e, e.vi, e.vn, e.fi, e.fn]); return sai(d1, v1, t1); })(),
    resto: async () => { const K = J.resto && await js(J.resto); if (!K) return null; const d = mat(...J.tot); for (const k in d) d[k].set(d1[k]); d1 = null; for (const [e, ...o] of onde) if (e.vn) [e.vi, e.vn, e.fi, e.fn] = o; /* quem mexeu na malha do primeiro tempo mudou o lugar das peças: volta ao do arquivo */ const some = tem.filter(e => !e.vn), [v2, t2] = await poe(K, d, v1, t1); for (const e of some) e.vn = e.fn = 0; /* a página tirou de cena entre um tempo e outro */ await respira();
      if (J.ord) { /* os triângulos passam para a ordem de desenho: vizinhas em fila viram uma chamada só */ const n = new Uint32Array(d.idx.length); let o = 0; for (const k of J.ord) { const e = D.elems[k]; if (!e.fn) continue; n.set(d.idx.subarray(e.fi * 3, (e.fi + e.fn) * 3), o * 3); e.fi = o; o += e.fn; } d.idx = n; } return sai(d, v1 + v2, t1 + t2); } }; }
/* matrizes -> arquivo cheio: colunas, com a posição em diferença e o índice contado dentro da peça */
export function cheias(d, NV, NT, elems) { const b = new ArrayBuffer(NV * 26 + NT * 6), i16 = new Int16Array(b, 0, NV * 3), o = new Uint16Array(b, NV * 6, NV), u = new Uint8Array(b), f = new Uint16Array(b, NV * 26, NT * 3); for (let c = 0; c < 3; c++) { let a = 0; for (let i = 0; i < NV; i++) { const x = d.pos[i * 4 + c]; i16[c * NV + i] = x - a; a = x; u[NV * (8 + c) + i] = d.nor[i * 4 + c]; u[NV * (12 + c) + i] = d.aux[i * 16 + c]; u[NV * (15 + c) + i] = d.aux[i * 16 + 4 + c]; } }
  for (let i = 0; i < NV; i++) { o[i] = d.oA[i * 2]; u[NV * 11 + i] = d.pos[i * 4 + 3]; } for (let c = 0; c < 4; c++) for (let i = 0; i < NV; i++) { u[NV * (18 + c) + i] = d.aux[i * 16 + 8 + c]; u[NV * (22 + c) + i] = d.aux[i * 16 + 12 + c]; } for (const e of elems) if (e.vn) for (let i = e.fi * 3, g = i + e.fn * 3; i < g; i++) f[i] = d.idx[i] - e.vi; return b; }
