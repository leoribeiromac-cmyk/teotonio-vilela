/* As malhas e os movimentos do canteiro da escola, do 4D (vida.json) para o escola/canteiro.bin.
   Chamado por modelo3d-escola-canteiro.mjs. O desenho é próprio, sem foto. O que muda no caminho:
   vértice repetido vira um só (com normal suave onde a superfície é contínua), a cor já sai pronta em
   vez do código de material, e o movimento passa de matriz para giro + lugar, um quadro sim, um não. */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process';

/* ---------- M3DP: o mesmo gravador de modelo3d-escola-importar.mjs (quem lê é o desempacotar() do visor) ---------- */
export function m3dp(root) {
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
const mm = (a, c) => ({ tipo: 'mm', a, c }), ix = a => ({ tipo: 'ix', a }), u8 = a => ({ tipo: 'u8', a }), lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* recortes do atlas da frota (na escala de 1024) que as máquinas da obra usam: [x, y, larg, alt, x novo, y novo] no de 512 × 256 */
const CORTE = [[0, 0, 324, 164, 0, 0], [608, 520, 88, 88, 330, 0], [0, 740, 66, 60, 424, 0], [0, 800, 172, 57, 0, 170], [464, 800, 258, 53, 180, 170]];
const uvNova = (u, v) => { const x = u * 1024, y = v * 896; for (const [a, b, w, h, X, Y] of CORTE) if (x >= a - 1 && x <= a + w + 1 && y >= b - 1 && y <= b + h + 1) return [(X + lim(x - a, .5, w - .5)) / 512, (Y + lim(y - b, .5, h - .5)) / 256]; return [500 / 512, 250 / 256]; };

/* rug = rugosidade; as de textura (16 concreto e bloco, 17 madeira, 10 brita, 21 terra) entram pela cor média */
const TERRA = [.325, .200, .130], AREIA = [.52, .40, .25], BRITA = [.30, .295, .28];
function corDe(m, c, nome) { const L = [0, 1, 2].map(k => (c[k] / 255) ** 2); if (m === 21) return (nome === 'areia' ? AREIA : TERRA).map((v, k) => v * (nome === 'areia' ? 1 : Math.sqrt(L[k]))); if (m === 10) return BRITA.slice(); if (m === 14) return [.012, .016, .020]; if (m === 16) return L.map(v => v * .95); return L; }
const rugDe = m => m === 14 ? .12 : m === 22 ? .5 : m === 15 ? .62 : m === 19 ? .7 : m === 25 || m === 27 ? .45 : .92;

/* o que vai para o aparelho */
const FERR = ['vassoura', 'pa', 'torques', 'martelo', 'colher', 'prancheta', 'pare', 'tabua', 'carrinho', 'carrinhoc', 'nivel', 'sapo', 'vibrador', 'regua', 'bloco'];
export const PECAS = ['cone', 'blocos', 'areia', 'brita', 'monte', 'container', 'entulho', 'betoneira400', 'banheiro', 'cimento', 'cavalete', 'tabuas'];

export async function malhas({ de, obra, cens, VJ, THREE }) {
  const mod = f => import('data:text/javascript;base64,' + fs.readFileSync(path.join(de, f)).toString('base64')), { abre } = await mod('leve.js'), { epi } = await mod('epi.js'), { maquina, suaviza } = await mod('maquina.js'), B = await abre(VJ);
  const geo = nome => { const it = VJ.itens[nome], { nv, nt, e } = it; let o = it.o; const a = new Int16Array(B, o, nv * 4); o += nv * 8; const p = new Int16Array(B, o, nv * 2), pu = new Uint16Array(B, o, nv * 2); o += nv * 4; if (it.m) o += nv * 6; let w = null, jo = null, pe = null; if (it.w) { w = new Int8Array(B.slice(o, o + nv * 4)); o += nv * 4; } if (it.s) { jo = new Uint8Array(B.slice(o, o + nv * 4)); o += nv * 4; pe = new Uint8Array(B.slice(o, o + nv * 4)); o += nv * 8; } const I = new Uint16Array(B.slice(o, o + nt * 6)); o += nt * 6; const nn = new Int8Array(B, o, nv * 3); o += nv * 3; const c = new Uint8Array(B.slice(o, o + nv * 4));
    const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), M = new Float32Array(nv), U = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = a[i * 4 + k] / e; N[i * 4 + k] = nn[i * 3 + k]; } const m = M[i] = a[i * 4 + 3], at = it.a && (m === 25 || m === 27); U[i * 2] = at ? pu[i * 2] / 65535 : p[i * 2] / 64; U[i * 2 + 1] = at ? pu[i * 2 + 1] / 65535 : p[i * 2 + 1] / 64; if (it.s) { M[i] = 26; U[i * 2] = pu[i * 2] / 20000; U[i * 2 + 1] = m; } }
    const g = new THREE.BufferGeometry(), at = (n, v, k, q) => g.setAttribute(n, new THREE.BufferAttribute(v, k, q)); at('position', P, 3); at('normal', N, 4, true); at('aM', M, 1); at('aC', c, 4, true); at('aP', U, 2); if (w) at('aW', w, 4); if (jo) { at('aJ', jo, 4); at('aS', pe, 4, true); at('aT', new Uint16Array(nv * 2), 2, true); } g.setIndex(new THREE.BufferAttribute(I, 1));
    if (it.s) epi(THREE, g); if (nome === 'esc0' && maquina) maquina(THREE, g); if (/^(betoneira|cacamba)/.test(nome)) suaviza(g);
    if (/^cacamba/.test(nome)) { const p = g.attributes.position; for (let i = 0; i < nv; i++) if (w && w[i * 4 + 2] === 2) { const x = p.getX(i), z = p.getZ(i), b = lim((1.12 - Math.abs(z)) * 2.2) * lim((x + 4.1) * 1.4) * lim((1.58 - x) * 1.4); p.setY(i, p.getY(i) + b * (.16 * Math.sin(x * 3.1 + z * 2.3) + .13 * Math.sin(x * 5.3 - z * 6.1) + .10 * Math.cos(z * 9 + x * 2))); } }   // terra jogada pela concha: monte, não tapete
    return g; };

  /* uma malha pronta: mm, normal, cor (raiz, com o escuro de ambiente dentro), osso, roda e, quando há, uv */
  function malha(nome, { pele, suave = 0 } = {}) {
    const g = geo(nome), A = g.attributes, I = g.index.array, W = A.aW && A.aW.array, nv = A.position.count, bruto = (a, i, k) => a.array[i * a.itemSize + k], alfa = A.aC;
    let N = Array.from({ length: nv }, (_, i) => [0, 1, 2].map(k => bruto(A.normal, i, k) / 127));
    if (suave) { const F = new Map(), ch = i => [0, 1, 2].map(k => Math.round(A.position.getComponent(i, k) * 1000)).join() + (pele ? '|' + Math.round(A.aP.getY(i)) : ''), T = []; for (let t = 0; t < I.length; t += 3) { const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(A.position, I[t + k])), n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), l = n.length(); if (l < 1e-12) continue; const m = [0, 1, 2].reduce((s, k) => s + n.x * N[I[t + k]][0] + n.y * N[I[t + k]][1] + n.z * N[I[t + k]][2], 0); if (m < 0) n.negate(); const f = { n: n.clone().divideScalar(l), l }; T.push(f); for (let k = 0; k < 3; k++) { const c = ch(I[t + k]); if (!F.has(c)) F.set(c, []); F.get(c).push(f); } }
      N = N.map((n0, i) => { const L = F.get(ch(i)) || [], s = new THREE.Vector3(); for (const f of L) if (f.n.x * n0[0] + f.n.y * n0[1] + f.n.z * n0[2] > suave) s.addScaledVector(f.n, f.l); return s.length() > 1e-9 ? s.normalize().toArray() : n0; }); }
    const mapa = new Map(), de_ = [], idx = [], K = []; for (let i = 0; i < nv; i++) { const m = Math.round(A.aM.getX(i)), reg = pele ? Math.round(A.aP.getY(i)) : 0, ao = bruto(alfa, i, 3) / 255; let cor, uv = [0, 0], osso = W ? W[i * 4 + 2] : 0, r = rugDe(m);
        if (pele) cor = [ao, 0, 0]; else if (m === 25 || m === 27) { uv = uvNova(A.aP.getX(i), A.aP.getY(i)); cor = [1, 1, 1].map(v => v * (.45 + .55 * ao)); } else { cor = corDe(m, [0, 1, 2].map(k => bruto(alfa, i, k)), nome.replace(/\d$/, '')); cor = cor.map(v => v * (.4 + .6 * ao)); }
        const q = { p: [0, 1, 2].map(k => Math.round(A.position.getComponent(i, k) * 1000)), n: N[i].map(v => Math.round(v * 60) * 2), c: pele ? [Math.round(ao * 15) * 17] : cor.map(v => Math.round(Math.sqrt(lim(v)) * 63) * 4), r: pele ? reg : Math.round(r * 100), uv: uv.map(v => Math.round(v * 2048)), t: m === 25 || m === 27 ? 1 : 0, osso, j: pele ? [0, 1, 2, 3].map(k => A.aJ.array[i * 4 + k]) : null, s: pele ? [0, 1, 2, 3].map(k => A.aS.array[i * 4 + k]) : null };
        if (pele) q.j = q.j.map((v, k) => q.s[k] ? v : 0); K.push(q); const ch = JSON.stringify(q); let v = mapa.get(ch); if (v === undefined) { v = de_.length; mapa.set(ch, v); de_.push(i); } idx.push(v); }
    /* vértices na ordem em que os triângulos os pedem: a diferença entre vizinhos fica pequena */
    const nova = new Map(), ord = [], F = []; for (let t = 0; t < I.length; t += 3) { const v = [idx[I[t]], idx[I[t + 1]], idx[I[t + 2]]]; if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue; for (const q of v) { let k = nova.get(q); if (k === undefined) { k = ord.length; nova.set(q, k); ord.push(de_[q]); } F.push(k); } }
    const n = ord.length, col = (tam, f, Ty = Uint8Array) => { const a = new Ty(n * tam); for (let k = 0; k < tam; k++) for (let i = 0; i < n; i++) a[k * n + i] = f(K[ord[i]], k); return a; }, r = { nv: n, nt: F.length / 3, p: mm(Int32Array.from({ length: n * 3 }, (_, i) => K[ord[i / 3 | 0]].p[i % 3]), 3), n: u8(col(3, (q, k) => q.n[k] & 255)), c: u8(col(pele ? 1 : 3, (q, k) => q.c[k])), r: u8(col(1, q => q.r)), i: ix(F) };
    if (pele) { r.j = u8(col(4, (q, k) => q.j[k])); r.s = u8(col(4, (q, k) => q.s[k])); } if (W) { r.b = u8(col(1, q => q.osso)); } if (K.some(q => q.t)) r.uv = mm(Int32Array.from({ length: n * 2 }, (_, i) => K[ord[i >> 1]].t ? K[ord[i >> 1]].uv[i & 1] : -1), 2);
    return r; }

  const ML = { gente: malha('gob0', { pele: 1, suave: .35 }), gente1: malha('gob1', { pele: 1, suave: .35 }), esc: malha('esc0', { suave: .8 }), esc1: malha('esc1'), cacamba: malha('cacamba1', { suave: .62 }), betoneira: malha('betoneira1', { suave: .62 }) }; for (const n of FERR) ML['ft_' + n] = malha('ft_' + n); for (const n of PECAS) ML[n] = malha(n);

  /* ---------- movimentos: 19 ossos, giro (quatro) + lugar (três) ---------- */
  const MV = VJ.mov, nb = MV.nb, q16 = (() => { const b = zlib.gunzipSync(Buffer.from(MV.b, 'base64')); return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); })(), linhas = [], mov = {};
  for (const [nome, [r0, nq, cic, fer]] of Object.entries(MV.d)) { mov[nome] = [linhas.length, nq / 2, cic, fer || '']; for (let q = 0; q <= nq; q += 2) linhas.push(r0 + q); }
  const pose = new Int32Array(linhas.length * nb * 7), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), ant = []; linhas.forEach((r, l) => { for (let b = 0; b < nb; b++) { const o = (r * nb + b) * 12, e = [0, 1, 2].map(i => [0, 1, 2, 3].map(k => q16[o + i * 4 + k] / (k === 3 ? 8000 : 32000))); M4.set(...e[0], ...e[1], ...e[2], 0, 0, 0, 1); Q.setFromRotationMatrix(M4); if (ant[b] && Q.dot(ant[b]) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w); ant[b] = Q.clone(); [Q.x * 8000, Q.y * 8000, Q.z * 8000, Q.w * 8000, e[0][3] * 2000, e[1][3] * 2000, e[2][3] * 2000].forEach((v, k) => { pose[(l * nb + b) * 7 + k] = Math.round(v); }); } });

  /* ---------- quem está em cena em cada dia ---------- */
  const NOMES = ['', ...Object.keys(MV.d).map(n => 'g_' + n), ...PECAS, 'container2', 'esc', 'cacamba', 'betoneira'], cen = {};
  for (const { cen: id, dias } of cens) { const A = [], ini = [0], extra = [], guarda = []; dias.forEach((d, k) => { for (const a of d.out) { const n = NOMES.indexOf(a.n); if (n < 1) throw new Error('sem malha: ' + a.n); const L = [n, ...[a.x, a.y, a.z].map(v => Math.round(v * 1000)), Math.round(Math.atan2(-a.f[2], a.f[0]) * 1000), Math.round((a.s || 0) * 1000), (a.fita ? 1 : 0) | (/^(A02|A05|A08|A09|A10|A14|A19|A20|A22|A26|A30|espera)/.test(a.id) ? 2 : 0) | (a.solo ? 4 : 0) | (a.nao || 0)]; A.push(...L);
      const i = A.length / 7 - 1; if (a.tr) extra.push([i, 't', Math.round(a.tr.L * 100), Math.round(a.tr.dx * 1e3), Math.round(a.tr.dz * 1e3), a.tr.ys.map(v => Math.round((v - a.y) * 100))]); if (a.and) extra.push([i, 'a', Math.round(a.and * 100)]); if (a.n === 'esc') extra.push([i, 'e', ...[...a.f0, ...a.nr, a.rd, a.yd, a.rt, a.yt, a.sw0, a.dg].map(v => Math.round(v * 1000)), a.para ? 1 : 0, a.cam && !a.cam.lote || a.cam && a.cam.n ? 1 : 0]); if (/^(cacamba|betoneira)$/.test(a.n)) extra.push([i, 'c', Math.round(a.f[1] / 6 * 1000)]); }
      ini.push(A.length / 7); for (const g of d.guarda || []) guarda.push([k, ...[...g.a, ...g.b].map(v => Math.round(v * 100)), (g.garra ? 1 : 0) | (g.nao || 0)]); });
    const n = A.length / 7; cen[id] = { n, ini, a: mm(Int32Array.from(A), 7), extra, guarda }; }

  const root = { v: 1, nomes: NOMES, ex: VJ.ex, tb: VJ.tb, nb, mov, pose: mm(pose, nb * 7), malhas: ML, cen }, b = m3dp(root), alvo = path.join(obra, 'escola/canteiro.bin'); fs.writeFileSync(alvo, b);
  const tam = (n, x) => zlib.gzipSync(Buffer.from(JSON.stringify(x, (k, v) => v && v.a && v.tipo ? Array.from(v.a) : v))).length; for (const [k, m] of Object.entries(ML)) console.log(k.padEnd(14), m.nv, m.nt, m3dp(m).length); console.log('pose', m3dp({ p: root.pose }).length, 'dias', m3dp(cen).length); console.log(alvo, b.length);
  const txt = `import sys\nfrom PIL import Image\nf=Image.open(sys.argv[1]).convert('RGBA').resize((1024,896),Image.LANCZOS)\no=Image.new('RGB',(512,256),(205,205,200))\nfor c in ${JSON.stringify(CORTE)}:\n    p=f.crop((c[0],c[1],c[0]+c[2],c[1]+c[3])); o.paste(p.convert('RGB'),(c[4],c[5]))\no.save(sys.argv[2],'WEBP',quality=82,method=6)`; execFileSync('python3', ['-I', '-c', txt, path.join(de, 'tex/frota.webp'), path.join(obra, 'escola/canteiro.webp')]); console.log('canteiro.webp', fs.statSync(path.join(obra, 'escola/canteiro.webp')).size);
}
