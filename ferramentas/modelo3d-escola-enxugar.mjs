#!/usr/bin/env node
/* Tira das peças da ESCOLA os vértices que não mudam o desenho, depois do importador:

     node ferramentas/modelo3d-escola-enxugar.mjs modelo3d/<obra>/escola

   O 4D de origem corta cada face em quadradinhos para guardar neles a luz assada; aqui a luz é outra, e
   uma parede lisa de 40 m chegava com 11 mil triângulos. Um vértice só sai se TUDO o que ele dizia continua
   dito pelos que ficam: a posição (1,5 mm), a normal, a sombra do ambiente e a ordem em que a peça sobe
   na obra, conferidas em cada ponto que já saiu dali, e não só no último. Cota, medida, caixa da peça e
   cronograma não mudam. Pode ser rodado de novo: o que já está enxuto fica como está. */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { m3dp, lerM3dp } from './modelo3d-m3dp.mjs';

const TOL = { p: 1.5, n: 7, ao: 13, o: 500 };                               // mm; décimos de byte da normal; de 255; de 65535
const pasta = process.argv[2]; if (!pasta) { console.error('uso: modelo3d-escola-enxugar.mjs <modelo3d/obra/escola>'); process.exit(1); }

function enxuga(M) {
  const nv0 = M.nv, P = Float64Array.from(M.p, v => Math.round(v * 1000)), N = new Int8Array(Uint8Array.from(M.n).buffer), AO = M.ao, O = Float64Array.from(M.o0, (v, i) => v | M.o1[i] << 8), EL = M.el;
  const nor = (i, c) => N[c * nv0 + i], solda = new Map(), dono = new Int32Array(nv0);
  for (let i = 0; i < nv0; i++) { const k = [EL[i], P[i * 3], P[i * 3 + 1], P[i * 3 + 2], nor(i, 0), nor(i, 1), nor(i, 2), AO[i], O[i]].join(); if (!solda.has(k)) solda.set(k, i); dono[i] = solda.get(k); }
  const T = [], inc = Array.from({ length: nv0 }, () => new Set()), pts = [];
  for (let i = 0; i < M.i.length; i += 3) { const t = [dono[M.i[i]], dono[M.i[i + 1]], dono[M.i[i + 2]]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; for (const v of t) inc[v].add(T.length); T.push(t); pts.push(null); }
  const X = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  // o ponto v está dito pelo triângulo t (de normal n)? devolve true / false / null (fora dele)
  const diz = (t, n, l2, v) => { const [a, b, c] = t, d = i => X(...i), dot = q => (q[0] * n[0] + q[1] * n[1] + q[2] * n[2]) / l2, u = dot(d([v, b, c])), w = dot(d([a, v, c])), s = 1 - u - w; if (u < -.004 || w < -.004 || s < -.004) return null;
    const h = [0, 1, 2].reduce((k, j) => k + (P[v * 3 + j] - P[a * 3 + j]) * n[j], 0) / Math.sqrt(l2); if (Math.abs(h) > TOL.p) return false; const f = g => g(a) * u + g(b) * w + g(c) * s - g(v);
    return Math.abs(f(i => AO[i])) <= TOL.ao && Math.abs(f(i => O[i])) <= TOL.o && [0, 1, 2].every(k => Math.abs(f(i => nor(i, k))) <= TOL.n); };
  function tenta(v) {
    const L = [...inc[v]]; if (!L.length) return false; const viz = new Map(); for (const t of L) for (const u of T[t]) if (u !== v) viz.set(u, (viz.get(u) || 0) + 1);
    if ([...viz.values()].some(n => n > 2)) return false; const beira = [...viz].filter(q => q[1] === 1).map(q => q[0]); let C;
    if (!beira.length) C = [...viz.keys()]; else { if (beira.length !== 2) return false; const [a, b] = beira, n = X(a, v, b), l = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); if (!l || Math.hypot(...n) / l > .8) return false; C = beira; }
    let melhor = null; const pontos = [v]; for (const t of L) if (pts[t]) pontos.push(...pts[t]);
    for (const u of C) {
      const novos = []; let q = 9, bom = true; for (const t of L) { const a = T[t]; if (a.includes(u)) continue; const b = a.map(x => x === v ? u : x), n0 = X(...a), n1 = X(...b), l0 = Math.hypot(...n0), l1 = Math.hypot(...n1); if (l1 < 1 || (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) < .9994 * l0 * l1) { bom = false; break; }
        const e = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([i, j]) => Math.hypot(P[b[i] * 3] - P[b[j] * 3], P[b[i] * 3 + 1] - P[b[j] * 3 + 1], P[b[i] * 3 + 2] - P[b[j] * 3 + 2]))); q = Math.min(q, l1 / (e * e)); novos.push({ t, b, n: n1, l2: l1 * l1, p: [] }); }
      if (!bom || !novos.length || melhor && melhor.q >= q) continue;
      for (const p of pontos) { let achou = false; for (const x of novos) { const r = diz(x.b, x.n, x.l2, p); if (r === false) { achou = false; break; } if (r) { x.p.push(p); achou = true; break; } }
        if (!achou && beira.length && novos.every(x => diz(x.b, x.n, x.l2, p) === null)) { const [a, b] = beira, l = [a, b].map(k => Math.hypot(P[k * 3] - P[p * 3], P[k * 3 + 1] - P[p * 3 + 1], P[k * 3 + 2] - P[p * 3 + 2])), s = l[0] + l[1] || 1; achou = Math.abs(AO[a] * l[1] / s + AO[b] * l[0] / s - AO[p]) <= TOL.ao && Math.abs(O[a] * l[1] / s + O[b] * l[0] / s - O[p]) <= TOL.o && l[0] + l[1] < Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) + 1.5; if (achou) novos[0].p.push(p); }
        if (!achou) { bom = false; break; } }
      if (bom) melhor = { u, q, novos };
    }
    if (!melhor) return false; const sai = new Set(L); for (const x of melhor.novos) { sai.delete(x.t); T[x.t] = x.b; pts[x.t] = x.p; inc[melhor.u].add(x.t); } for (const t of sai) { for (const w of T[t]) inc[w].delete(t); T[t] = null; pts[t] = null; } inc[v].clear(); return true;
  }
  for (let volta = 0, n = 1; n && volta < 14; volta++) { n = 0; for (let v = 0; v < nv0; v++) if (dono[v] === v && inc[v].size && tenta(v)) n++; }
  /* de volta ao pacote: uma peça depois da outra, os vértices na ordem em que os triângulos os usam */
  const novo = new Map(), I = []; for (const t of T.filter(Boolean).sort((a, b) => EL[a[0]] - EL[b[0]])) for (const v of t) { if (!novo.has(v)) novo.set(v, novo.size); I.push(novo.get(v)); } const V = [...novo.keys()], n = V.length;
  return { nv: n, nt: I.length / 3, p: { tipo: 'mm', a: Int32Array.from({ length: n * 3 }, (_, i) => P[V[i / 3 | 0] * 3 + i % 3]), c: 3 }, n: { tipo: 'u8', a: Uint8Array.from({ length: n * 3 }, (_, i) => nor(V[i % n], i / n | 0) & 255) }, ...Object.fromEntries(['el', 'ao', 'o0', 'o1'].map(k => [k, { tipo: 'u8', a: Uint8Array.from(V, v => M[k][v]) }])), i: { tipo: 'ix', a: Uint32Array.from(I) } };
}
for (const f of ['pronto.bin', 'obra.bin']) {
  const arq = path.join(pasta, f), R = lerM3dp(arq), M = enxuga(R.root.malha), b = m3dp({ ...R.cru, malha: M });
  console.log(f, 'triângulos', R.root.malha.nt, '→', M.nt, '· vértices', R.root.malha.nv, '→', M.nv, '· bytes', fs.statSync(arq).size, '→', b.length); if (M.nt < R.root.malha.nt * .98) fs.writeFileSync(arq, b);
}
