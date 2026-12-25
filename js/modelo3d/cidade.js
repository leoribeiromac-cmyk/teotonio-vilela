/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* CIDADE — o que existe em volta da avenida e ninguém mediu: quadras com lotes, ruas, casas, mata.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v= dele e o botão
   "Offline" (tela.js, M3D_VISOR) o guarda.

   É ILUSTRATIVO, e a ficha ao tocar diz isso. O que tem de verdade é a base: arredor.bin traz o relevo
   suposto e ONDE é mata, bairro ou campo (tirado da malha do entorno já publicada, sem foto; ver
   ferramentas/modelo3d-arredor.*). O traçado das ruas e cada casa são inventados aqui, sempre os mesmos.

   · lerArredor()     abre o arredor.bin
   · planejar()       o loteamento: bairros com rumos diferentes, quadras, lotes, casas. O desenho fecha
                      nos quatro lados (P metros), então se repete até o horizonte sem emenda
   · vestirPlanta()   põe esse chão num material (o terreno de longe e a parte plana do terreno do modelo)
   · levantar()       as casas e as copas em volume: instâncias, em quatro setores, para o enquadramento cortar */
const P = 1400, TAU = Math.PI * 2, f = v => (+v).toFixed(5);
const sorte = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const suave = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function ruido(sem) { const T = new Float32Array(4096), r = sorte(sem); for (let i = 0; i < 4096; i++) T[i] = r();
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => T[((p & 63) << 6) | (q & 63)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }; }

/* ---------- a base ---------- */
const NF = 160, LF = 7.5, NG = 94, LG = 30, MATA = 0, BAIRRO = 1, CAMPO = 2;
export async function lerArredor(url, M) {
  // a lista de arquivos do modelo diz se ela existe: não se pede o que não há
  if (M && M.pacote && !(M.pacote.arquivos || []).some(a => a.f === url.split('/').pop())) return null;
  try {
    const r = await fetch(url); if (!r.ok) return null; let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) { if (!self.DecompressionStream) return null; b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
    let o = 0; const cota = n => { const z = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { a = (a + (b[o + i] | b[o + n + i] << 8)) << 16 >> 16; z[i] = a / 10; } o += n * 2; return z; };
    const F = cota(NF * NF), G = cota(NG * NG), C = b.subarray(o, o + NF * NF); if (C.length < NF * NF) return null;
    const bi = (A, N, L, x, y) => { const u = Math.max(0, Math.min(N - 1.001, x / L + N / 2)), v = Math.max(0, Math.min(N - 1.001, y / L + N / 2)), i = u | 0, j = v | 0, a = u - i, c = v - j, k = j * N + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - c) + (A[k + N] * (1 - a) + A[k + N + 1] * a) * c; };
    const meio = NF * LF / 2, casa = (x, y) => { const i = Math.floor(x / LF + NF / 2 + .5), j = Math.floor(y / LF + NF / 2 + .5); return i < 0 || j < 0 || i >= NF || j >= NF ? -1 : C[j * NF + i]; };
    const R = ruido(41), longe = (x, y) => { const v = R(x / 210 + 9, y / 210) * .62 + R(x / 83, y / 83 + 5) * .38; return v > .60 ? MATA : v > .555 ? CAMPO : BAIRRO; };
    return {
      z: (x, y) => { const d = Math.max(Math.abs(x), Math.abs(y)), g = bi(G, NG, LG, x + LG / 2, y + LG / 2); return d > meio - 8 ? g : g + (bi(F, NF, LF, x, y) - g) * suave(meio - 8, meio - 90, d); },
      // a classe do chão; na beira da grade a base passa, aos pedaços, para o que é só sorteio
      classe: (x, y) => { const d = Math.max(Math.abs(x), Math.abs(y)), c = casa(x, y); return c < 0 || d > meio - 110 + 150 * (R(x / 47, y / 47) - .5) + 60 ? longe(x, y) : c & 3; },
      ocupado: (x, y) => { const c = casa(x, y); return c > 0 && (c & 4) > 0; }, medido: (x, y) => { const c = casa(x, y); return c > 0 && (c & 8) > 0; },
    };
  } catch (e) { console.warn('Arredor não carregado:', e && e.message); return null; }
}

/* sem a base (obra sem arredor.bin, ou sem sinal), a ocupação é toda sorteada */
export const arredorDe = (ar, R, ocupado) => ar || { classe: (x, y) => { const v = R(x / 260 + 3, y / 260); return v > .52 ? MATA : v > .47 ? CAMPO : BAIRRO; }, ocupado: (x, y) => [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].some(([a, b]) => ocupado(x + a, y + b)) };

/* ---------- o loteamento ---------- */
const mod = v => ((v % P) + P) % P;
// a curva das ruas: um empurrão suave que também fecha em P
const onda = (x, y) => [x + 15 * Math.sin(TAU * (2 * y + x) / P + 1) + 6 * Math.sin(TAU * (5 * y - 2 * x) / P), y + 14 * Math.sin(TAU * (2 * x - y) / P + 2.2) + 6 * Math.sin(TAU * (4 * x + 3 * y) / P + .7)];
function cortar(L, nx, ny, c) {   // fica o lado nx·x + ny·y ≤ c
  const S = []; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c; if (da <= 0) S.push(a); if (da < 0 !== db < 0) { const t = da / (da - db); S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return S;
}
const area = L => { let s = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
export const TIPO = { AGUAS: 0, LAJE: 1, GALPAO: 2 };
/* { ruas: [polígono do bairro], quadras: [polígono], lotes: [{ q: 4 cantos, tom, piso }], casas: [{ x, y, a, l, p, h, tipo, cor, tel }] }, tudo em [0, P) mais a sobra */
export function planejar(az) {
  const r = sorte(2026), sitios = [], rumo = Math.PI / 2 - az, quadras = [], lotes = [], casas = [], verdes = [], areas = [];
  // dois bairros têm lugar marcado, no rumo da avenida (a metade norte e a metade sul); os outros se espalham
  sitios.push([20, 20, rumo], [mod(-190), mod(-300), 1.62]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i + .5 + (r() - .5) * .75) * P / 4, y = (j + .5 + (r() - .5) * .75) * P / 4; if (sitios.some(s => Math.hypot(mod(s[0] - x + P / 2) - P / 2, mod(s[1] - y + P / 2) - P / 2) < 190)) continue; sitios.push([x, y, r() * Math.PI]); }
  sitios.forEach(([sx, sy, a], n) => {
    let D = [[sx - 480, sy - 480], [sx + 480, sy - 480], [sx + 480, sy + 480], [sx - 480, sy + 480]];
    sitios.forEach(([tx, ty], m) => { for (const ox of [-P, 0, P]) for (const oy of [-P, 0, P]) { if (m === n && !ox && !oy) continue; const dx = tx + ox - sx, dy = ty + oy - sy, d = Math.hypot(dx, dy); if (d < 960 && D.length) D = cortar(D, dx / d, dy / d, (sx * dx + sy * dy) / d + d / 2 - 5); } });
    const ca = Math.cos(a), sa = Math.sin(a), M = (u, v) => [sx + u * ca - v * sa, sy + u * sa + v * ca], dentro = p => { let s = 0; for (let i = 0; i < D.length; i++) { const A = D[i], B = D[(i + 1) % D.length], c = (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]); if (c < 0) return false; } return true; };
    for (let v = -470; v < 470;) { const hq = 36 + r() * 13;
      for (let u = -470 + r() * 40; u < 470;) { const wq = 62 + r() * 74; let Q = [M(u, v), M(u + wq, v), M(u + wq, v + hq), M(u, v + hq)]; for (let i = 0; i < D.length && Q.length; i++) { const A = D[i], B = D[(i + 1) % D.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; Q = cortar(Q, (B[1] - A[1]) / L, -(B[0] - A[0]) / L, ((B[1] - A[1]) * A[0] - (B[0] - A[0]) * A[1]) / L); }
        if (Q.length > 2 && area(Q) > 420) {
          const uso = r(); quadras.push(Q);
          if (uso < .045) areas.push({ q: [M(u + 4, v + 4), M(u + wq - 4, v + 4), M(u + wq - 4, v + hq - 4), M(u + 4, v + hq - 4)].filter(dentro), t: r() < .5 ? 'campo' : 'praca' });
          else for (const lado of [0, 1]) for (let x = u + 1.8; x < u + wq - 4;) {
            const grande = uso > .93, l = grande ? 17 + r() * 14 : r() < .6 ? 5 + r() * 1.6 : 7 + r() * 5, fd = hq / 2 - 1.8, y0 = lado ? v + hq - 1.8 : v + 1.8, s = lado ? -1 : 1, l2 = Math.min(l, u + wq - 1.8 - x); if (l2 < 3.6) break;
            const q = [M(x, y0), M(x + l2, y0), M(x + l2, y0 + s * fd), M(x, y0 + s * fd)]; if (!q.every(dentro)) { x += l; continue; }
            const vazio = r() < .055; lotes.push({ q, tom: r(), piso: vazio ? 0 : r() < .62 ? 1 : 0 });
            if (!vazio) {
              const k = r(), tipo = grande ? 2 : k < .56 ? 0 : k < .88 ? 1 : 2, rec = grande ? 1 + r() * 4 : r() < .55 ? r() * .8 : 1.5 + r() * 3, pf = Math.min(fd - rec - .5, grande ? 16 : 8 + r() * 8), and = tipo === 2 ? 1 : r() < (tipo === 1 ? .62 : .28) ? 2 : 1;
              const h = (grande ? 5.2 + r() * 2 : and * 2.85 + (tipo === 1 && r() < .16 ? 2.7 : 0) + r() * .35), c = M(x + l2 / 2, y0 + s * (rec + pf / 2));
              casas.push({ x: c[0], y: c[1], a: a + (lado ? Math.PI : 0), l: l2 - (r() < .7 ? .12 : .9), p: pf, h, tipo, cor: r(), tel: r(), s: r() });
              // edícula ou puxadinho no fundo do lote
              if (!grande && r() < .34 && fd - rec - pf > 4.2) { const e = M(x + l2 / 2, y0 + s * (fd - 1.9)); casas.push({ x: e[0], y: e[1], a, l: l2 * (.55 + r() * .4), p: 3.4, h: 2.5 + r() * .4, tipo: r() < .5 ? 2 : 1, cor: r(), tel: r(), s: r() }); }
              else if (!grande && r() < .42) { const e = M(x + r() * l2, y0 + s * (fd - 2)); verdes.push([e[0], e[1], 1.5 + r() * 1.9]); }
            }
            if (r() < .10) { const e = M(x, y0 - s * .9); verdes.push([e[0], e[1], 1.4 + r() * 1.3]); }
            x += l; }
        }
        u += wq + 6 + (r() < .12 ? 5 : 0); }
      v += hq + 6.4; }
  });
  for (const c of casas) { const [x, y] = onda(c.x, c.y), [x2, y2] = onda(c.x + Math.cos(c.a), c.y + Math.sin(c.a)); c.a = Math.atan2(y2 - y, x2 - x); c.x = x; c.y = y; }
  for (const t of verdes) { const q = onda(t[0], t[1]); t[0] = q[0]; t[1] = q[1]; }
  return { quadras, lotes, casas, verdes, areas };
}

/* as cores (lineares) de parede e de telhado que uma casa sorteia */
const PAREDE = ['#e6e0d2', '#d8c9a8', '#cfa98a', '#b9b6ae', '#a9a59b', '#c9d0cc', '#b5714f', '#d6b36a', '#9fb1a4', '#8f9aa3', '#e9e6e0', '#a86a4e', '#c4beb0', '#b0a48f'];
const CERAM = ['#8a4a32', '#7a3f2b', '#99583b', '#6b3b2b', '#a36a49', '#7f5140'], FIBRO = ['#8b8a85', '#76756f', '#9c9b94', '#686964', '#a7a59c'], ZINCO = ['#a9b0b4', '#8f979b', '#b9bcbb', '#6f8496', '#8c5a49'], LAJE = ['#8e8b83', '#7b7973', '#a19d93', '#6c6b66', '#94897a'];
const telhadoDe = c => { const L = c.tipo === 0 ? (c.tel < .74 ? CERAM : FIBRO) : c.tipo === 1 ? LAJE : ZINCO, k = c.tel * 97.3 % 1; return L[k * L.length | 0]; };

/* a planta em duas imagens: MASCARA (R asfalto, G calçada e quintal cimentado, B tom do lote; o traço é afiado no
   material, então serve de perto) e COR (como a foto do alto veria, com telhado e sombra; serve de longe) */
export function pintarPlanta(THREE, plano, alta) {
  const tela = S => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, S1 = alta ? 4096 : 2048, S2 = alta ? 2048 : 1024, c1 = tela(S1), c2 = tela(S2), a = c1.getContext('2d'), b = c2.getContext('2d'); let m1 = S1 / P, m2 = S2 / P; const r = sorte(9);
  const caminho = (g, m, L, dx, dy, curva) => { g.beginPath(); L.forEach((p, i) => { const q = L[(i + 1) % L.length], n = curva ? Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 18)) : 1; for (let k = 0; k < n; k++) { const t = k / n, w = curva ? onda(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) : p, X = (w[0] + dx) * m, Y = (P - w[1] - dy) * m; i || k ? g.lineTo(X, Y) : g.moveTo(X, Y); } }); g.closePath(); };
  // cada forma é desenhada também do outro lado quando passa da beira
  const poe = (L, ca, cb, curva = true, sx = 0, sy = 0) => { if (L.length < 3) return; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of L) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } const X = [], Y = []; for (const k of [-P, 0, P]) { if (x1 + k > -25 && x0 + k < P + 25) X.push(k); if (y1 + k > -25 && y0 + k < P + 25) Y.push(k); }
    for (const dx of X) for (const dy of Y) { if (ca) { caminho(a, m1, L, dx, dy, curva); a.fillStyle = ca; a.fill(); } if (cb) { caminho(b, m2, L, dx + sx, dy + sy, curva); b.fillStyle = cb; b.fill(); } } };
  const enc = (L, d) => { const cx = L.reduce((s, p) => s + p[0], 0) / L.length, cy = L.reduce((s, p) => s + p[1], 0) / L.length; return L.map(p => { const q = Math.hypot(p[0] - cx, p[1] - cy) || 1; return [p[0] - (p[0] - cx) / q * d, p[1] - (p[1] - cy) / q * d]; }); };
  a.fillStyle = 'rgb(255,0,128)'; a.fillRect(0, 0, S1, S1); b.fillStyle = '#4b4b4a'; b.fillRect(0, 0, S2, S2);
  for (const q of plano.quadras) poe(q, 'rgb(0,255,150)', '#8d8a82');
  for (const q of plano.quadras) poe(enc(q, 2.4), 'rgb(0,0,120)', '#59603a');
  for (const l of plano.lotes) { const t = l.tom * 255 | 0; poe(l.q, `rgb(0,${l.piso ? 255 : 0},${t})`, l.piso ? ['#8b867b', '#77736a', '#9a9183', '#84705f'][l.tom * 4 | 0] : ['#56603a', '#6a6a42', '#4a5a30', '#7d6748'][l.tom * 4 | 0]); }
  for (const q of plano.areas) poe(enc(q.q, 1), q.t === 'campo' ? 'rgb(0,0,8)' : 'rgb(0,0,200)', q.t === 'campo' ? '#9a7450' : '#4f6334');
  const ret = (c, d = 0) => { const x = Math.cos(c.a), y = Math.sin(c.a), l = c.l / 2 + d, p = c.p / 2 + d; return [[-l, -p], [l, -p], [l, p], [-l, p]].map(([u, v]) => [c.x + u * x - v * y, c.y + u * y + v * x]); };
  // a sombra do sol da manhã no chão de longe (o mapa de sombra não chega lá)
  for (const c of plano.casas) poe(ret(c), null, 'rgba(18,22,30,.55)', false, -c.h * .5, c.h * .45);
  for (const c of plano.casas) poe(ret(c), null, telhadoDe(c), false);
  b.globalAlpha = .92; for (const [x, y, R] of plano.verdes) for (const dx of [-P, 0, P]) for (const dy of [-P, 0, P]) { const X = (x + dx) * m2, Y = (P - y - dy) * m2; if (X < -9 || Y < -9 || X > S2 + 9 || Y > S2 + 9) continue; b.fillStyle = r() < .5 ? '#334722' : '#3f5528'; b.beginPath(); b.arc(X, Y, R * m2 * 1.15, 0, 7); b.fill(); }
  const tex = (c, cor) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = alta ? 8 : 4; if (cor) t.colorSpace = THREE.SRGBColorSpace; t.userData.doVisor = true; return t; };
  return { mascara: tex(c1), cor: tex(c2, true) };
}

/* ---------- o chão ----------
   uUso: R mata, G bairro (o resto é campo), ±1,41 km; além disso, só sorteio e névoa. */
export function mapaDeUso(THREE, ar) {
  const N = 376, L = 7.5, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5 - N / 2) * L, y = (j + .5 - N / 2) * L, c = ar.classe(x, y), k = (j * N + i) * 4; d[k] = c === MATA ? 255 : 0; d[k + 1] = c === BAIRRO ? 255 : 0; d[k + 2] = ar.ocupado(x, y) ? 255 : 0; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.userData.doVisor = true; return t;
}
export const uniformes = (THREE, tx, uso, mata) => ({ uPlM: { value: tx.mascara }, uPlC: { value: tx.cor }, uUso: { value: uso }, uCopa: { value: mata } });
export const GLSL = `
  uniform sampler2D uPlM, uPlC, uUso, uCopa;
  float ciH(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float ciN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ciH(i), ciH(i + vec2(1, 0)), f.x), mix(ciH(i + vec2(0, 1)), ciH(i + vec2(1, 1)), f.x), f.y); }
  /* p = planta (leste, norte); d = distância da câmera. Devolve a cor (linear) e, em a, quanto é mata */
  vec4 ciChao(vec2 p, float d) {
    float n1 = ciN(p * .031), n2 = ciN(p * .13 + 7.), n3 = ciN(p * .71 + 3.), n4 = ciN(p * 3.3) , perto = 1. - smoothstep(60., 260., d), gr = texture2D(uCopa, p / 11.).g;
    vec4 us = texture2D(uUso, (p + (vec2(n2, ciN(p * .13 + 31.)) - .5) * 13. + (vec2(n3, ciN(p * .7 + 11.)) - .5) * 4.) / 2820. + .5);
    float fora = smoothstep(1330., 1410., max(abs(p.x), abs(p.y))), mata = mix(us.r, step(.60, ciN(p / 330. + 3.) * .7 + n1 * .3), fora), bai = mix(us.g, 1. - mata, fora);
    mata = smoothstep(.42, .58, mata); bai = smoothstep(.40, .60, bai) * (1. - mata);
    /* capim: verde, seco e terra aparente, em manchas de três tamanhos */
    vec3 verde = mix(vec3(.066, .098, .026), vec3(.118, .148, .040), n2 * .6 + gr * .5), seco = mix(vec3(.225, .188, .088), vec3(.165, .150, .066), n3), terra = mix(vec3(.265, .148, .085), vec3(.215, .150, .100), n2);
    vec3 campo = mix(verde, seco, smoothstep(.48, .74, n1 * .45 + n2 * .35 + n3 * .2) * .85); campo = mix(campo, terra, smoothstep(.66, .74, ciN(p * .052 + 40.) * .7 + n3 * .3)); campo *= .80 + .40 * mix(.5, n4, perto);
    /* bairro */
    vec3 c = campo;
    if (bai > .01) {
      vec2 q = p / ${f(P)}; vec4 m = texture2D(uPlM, q);
      /* o tom é de UM lote: lido entre dois, passava por todos os do meio e a divisa virava um risco de barro. De perto vale o do lote mais próximo, com a beira irregular */
      { vec2 S = vec2(textureSize(uPlM, 0)), k = (floor((q + (vec2(n3, ciN(p * .71 + 23.)) - .5) * 1.5 / ${f(P)}) * S) + .5) / S; m.b = mix(textureLod(uPlM, k, 0.).b, m.b, smoothstep(180., 320., d)); }
      vec2 w = max(fwidth(q) * ${f(P)} * .55, vec2(.12)); float e = clamp(max(w.x, w.y) * .55, .10, .5);
      float rua = smoothstep(.5 - e, .5 + e, m.r), cim = smoothstep(.5 - e, .5 + e, m.g) * (1. - rua), t = m.b;
      vec3 asf = mix(vec3(.072, .068, .063), vec3(.128, .119, .106), n2 * .55 + n3 * .3 + n4 * .15 * perto); asf *= mix(1., .74, smoothstep(.62, .66, ciN(p * .19 + 60.)) * .8);
      vec3 pis = mix(mix(vec3(.30, .285, .255), vec3(.205, .195, .178), fract(t * 7.3)), vec3(.24, .155, .115), step(.82, fract(t * 13.7)) * .7) * (.72 + .36 * n3 + .20 * mix(.5, n4, perto));
      vec3 qui = t < .10 ? terra : mix(mix(verde, seco, fract(t * 5.1) * .75), terra, step(.70, fract(t * 9.7)) * .75) * (.75 + .5 * n3);
      vec3 b = mix(mix(qui, pis, cim), asf, rua); b = mix(b, terra * .8, smoothstep(.25, .5, m.r) * (1. - rua) * .35 * perto);   /* barro na sarjeta */
      vec3 l = texture2D(uPlC, q).rgb * .86; b = mix(b, l, smoothstep(700., 900., length(p))); c = mix(c, b, bai);
    }
    if (mata > .01) { vec3 a = texture2D(uCopa, p / 64.).rgb, b = texture2D(uCopa, p / 211. + .3).rgb; vec3 ma = mix(a, b, .4) * mix(vec3(.55, .60, .50), vec3(.95, .92, .62), n1 * .6 + n2 * .4); c = mix(c, ma * mix(.46, .80, smoothstep(850., 1050., length(p))), mata); }   /* debaixo das copas em volume o chão é sombra */
    return vec4(c, mata);
  }`;

/* O lote visto de perto. A planta dá a cor; o que ela é se lê na própria cor (verde, barro ou piso) e aqui ganha a matéria: folha, torrão, areia, trinca e o encontro
   com a calçada e com o muro. g e s = gramado e solo do visor (cel/); be, ondaBeira e as outras da beira vêm de chao.js. Cada termo some na distância em que deixaria de ser visto. */
export const GLSL_PERTO = `
  vec3 ciPerto(vec3 c, vec3 w, float d, vec2 be, sampler2D g, sampler2D s) {
    vec2 q = w.xz, r = mat2(.8, .6, -.6, .8) * q; float k = 1. - smoothstep(70., 230., d), k1 = 1. - smoothstep(5., 22., d); if (k < .01) return c;
    float mx = max(c.r, max(c.g, c.b)), sat = 1. - min(c.r, min(c.g, c.b)) / max(mx, 1e-3), te = smoothstep(1.32, 1.55, c.r / max(c.g, 1e-3)), ve = smoothstep(.34, .52, sat) * (1. - te), pi = 1. - te - ve, y0 = dot(c, vec3(.3, .55, .15));
    vec3 g1 = texture2D(g, q / 1.25).rgb, g2 = texture2D(g, r / .52).rgb, s1 = texture2D(s, r / 1.7).rgb, s2 = texture2D(s, q / .43).rgb; const vec3 L = vec3(.3, .55, .15); float lg = dot(g1, L) / .105, l2 = dot(g2, L) / .105, ls = dot(s1, L) / .163, z2 = dot(s2, L) / .163;
    float n1 = ciN(q * 1.7 + 3.), n2 = ciN(q * 6.3 + 9.), n3 = ciN(q * 23.), n0 = ciN(q * .37 + 17.), on = (n1 - .5) * .7 + (n2 - .5) * .4 + (n3 - .5) * .25 * k1;
    vec3 terra = mix(vec3(.225, .150, .096), vec3(.175, .128, .092), n1) * (.25 + .45 * ls + .30 * mix(1., z2, k1)); terra *= mix(1., .72 + .56 * n3, k1);
    /* capim: a folha da textura no tom do lote, touceira mais escura e a falha de terra batida */
    vec3 ca = mix(c, g1 / max(dot(g1, L), .01) * y0, .30) * clamp(.18 + .52 * lg + .30 * mix(1., l2, k1), .2, 2.4); ca *= mix(1.12, .70, smoothstep(.46, .66, n0 * .5 + n1 * .5)); ca = mix(ca, ca * vec3(1.25, 1.08, .74), smoothstep(.42, .80, n0 * .6 + n2 * .4) * .6); ca = mix(ca, terra, smoothstep(.57, .73, n0 * .42 + n1 * .30 + n2 * .18 + n3 * .10) * .8);
    vec3 ba = mix(c, terra * y0 / .15, .45) * (.35 + .40 * ls + .25 * mix(1., z2, k1));
    /* piso cimentado de quintal: junta, mancha, trinca e mato onde há folga */
    vec3 ci = c * (.80 + .20 * ls) * (.82 + .30 * n1 + .10 * n2); { vec2 u = abs(fract(r / 2.6 + .5) - .5) * 2.6; float j = min(u.x, u.y), a = fwidth(r.x) + .004, tr = abs(ciN(r * .55 + 40.) + .22 * ciN(r * 2.6) - .60) / .55; ci *= 1. - .45 * (1. - smoothstep(.005, .005 + a, j)) * clamp(.02 / a, 0., 1.); ci *= 1. - .40 * (1. - smoothstep(.004, .004 + a, tr)) * clamp(.02 / a, 0., 1.);
      ci = mix(ci, ca * .75, smoothstep(.10, .0, j + on * .22) * smoothstep(.50, .62, n0) * .8); ci *= mix(1., .80 + .40 * n3, k1 * .8);
      float so = n0 * .5 + n1 * .32 + n2 * .18; ci = mix(ci, terra * .95, smoothstep(.36, .52, so) * .86); ci = mix(ci, mix(ca, g1, .5) * .85, smoothstep(.53, .64, so) * .85); }   /* o piso velho aparece aos pedaços, sob terra e capim */
    vec3 o = ca * ve + ba * te + ci * pi;
    /* a beira da calçada: a mesma terra e o mesmo mato do lado do passeio (chao.js, BEIRA), depois capim ralo, e só então o lote */
    float e = max(-be.x, 0.), ob = ondaBeira(q); vec4 gb = graoBeira(q); vec3 tb = terraBeira(gb, q); o = mix(o, mix(tb, tb * .5 + terra * .5, smoothstep(.1, .7, e)), smoothstep(1.15, .18, e + ob * 1.7)); o = mix(o, folhaBeira(gb, q), matoBeira(e * .55, ob) * .92);
    /* pé de parede: respingo, sombra de umidade e limo */
    float pm = be.y + on * .5; o *= 1. - .48 * smoothstep(.55, .0, pm); o = mix(o, vec3(.050, .058, .026) * (.5 + .6 * ls), .55 * smoothstep(.20, .0, pm));
    return mix(c, o, k);
  }
  /* corte e aterro à vista: a terra lida de lado, em camadas deitadas. Só de cima, a textura escorria pelo talude e parecia tábua */
  vec3 ciTalude(vec3 c, vec3 w, vec3 n, float d, sampler2D s) {
    float te = smoothstep(1.35, 1.75, c.r / max(c.g, 1e-3)); if (te < .01) return c; vec3 a = n * n; a /= a.x + a.y + a.z; const vec3 L = vec3(.3, .55, .15);
    float t1 = dot(texture2D(s, w.xz / 1.9).rgb * a.y + texture2D(s, w.zy / 1.9).rgb * a.x + texture2D(s, w.xy / 1.9).rgb * a.z, L) / .163, t2 = dot(texture2D(s, w.xz / .47).rgb * a.y + texture2D(s, w.zy / .47).rgb * a.x + texture2D(s, w.xy / .47).rgb * a.z, L) / .163;
    float n0 = ciN(w.xz * .30 + 5.), n1 = ciN(w.xz * 1.6), h = w.y + (n0 - .5) * .9 + (n1 - .5) * .3, v = ciN(vec2(h * 2.3, n0 * 2.)) * .6 + ciN(vec2(h * 7., n1)) * .4;
    vec3 o = mix(vec3(.190, .098, .056), vec3(.285, .175, .105), v) * (.30 + .45 * t1 + .25 * mix(1., t2, 1. - smoothstep(8., 40., d))) * (.80 + .4 * n1); o = mix(o, vec3(.085, .100, .036) * (.4 + .6 * t2), smoothstep(.55, .68, ciN(w.xz * .8 + 50.) * .6 + n0 * .4) * .65);
    return mix(c, o, te);
  }`;

/* ---------- casas e copas em volume ---------- */
function caixa(topo) {   // paredes de uma caixa unitária (x −½..½, z −½..½, y 0..1); aP: 0 parede, 1 telhado; aU: metros vêm da escala
  const P0 = [], N = [], A = [], U = [], I = [], q = (a, b, c, d, n, k, eixo) => { const i = P0.length / 3; for (const [v, u] of [[a, 0], [b, 1], [c, 1], [d, 0]]) { P0.push(...v); N.push(...n); A.push(k); U.push(u, eixo); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }, t = (a, b, c, n, eixo) => { const i = P0.length / 3; for (const [v, u] of [[a, 0], [b, 1], [c, .5]]) { P0.push(...v); N.push(...n); A.push(0); U.push(u, eixo + 2); } I.push(i, i + 1, i + 2); };
  const h = .5; q([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1], 0, 0); q([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1], 0, 0); q([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0], 0, 1); q([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0], 0, 1);
  if (topo === 'aguas') { const b = .53, y = 1.30, y0 = .985; q([-b, y0, b], [b, y0, b], [b, y, 0], [-b, y, 0], [0, .86, .5], 1, 0); q([b, y0, -b], [-b, y0, -b], [-b, y, 0], [b, y, 0], [0, .86, -.5], 1, 0); t([h, 1, h], [h, 1, -h], [h, y - .015, 0], [1, 0, 0], 1); t([-h, 1, -h], [-h, 1, h], [-h, y - .015, 0], [-1, 0, 0], 1); }
  else if (topo === 'galpao') { const b = .52; q([-b, 1.0, b], [b, 1.0, b], [b, 1.12, -b], [-b, 1.12, -b], [0, .99, .12], 1, 0); q([h, 1, -h], [-h, 1, -h], [-h, 1.12, -h], [h, 1.12, -h], [0, 0, -1], 0, 0); }
  else q([-h, .955, h], [h, .955, h], [h, .955, -h], [-h, .955, -h], [0, 1, 0], 1, 0);   // laje com platibanda baixa
  return { P0, N, A, U, I };
}
function matCasa(THREE) {
  const m = new THREE.MeshStandardMaterial({ roughness: .92, side: THREE.FrontSide }); m.name = 'cidade';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP; attribute vec2 aU; attribute vec4 aTel; varying float vP, vS; varying vec2 vM; varying vec3 vTel, vMu; varying float vHu;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 eE = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = aP; vS = aTel.a; vTel = aTel.rgb; float ei = aU.y > 1.5 ? aU.y - 2. : aU.y; vM = vec2((aU.x - .5) * (ei > .5 ? eE.z : eE.x), position.y * eE.y - 2.); vHu = eE.y - 2.; vMu = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vP, vS, vHu; varying vec2 vM; varying vec3 vTel, vMu; float caG = .92;
      float caH(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float caN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(caH(i), caH(i + vec2(1, 0)), f.x), mix(caH(i + vec2(0, 1)), caH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float dC = distance(vMu, cameraPosition), su = caN(vMu.xz * .7 + vMu.y * .5) * .6 + caN(vMu.xz * 2.7 + 5.) * .4;
        if (vP > .5) {   /* telhado: fiada e onda perto; mancha de limo e placa trocada em qualquer distância */
          diffuseColor.rgb = vTel; float ce = smoothstep(1.25, 1.6, vTel.r / max(vTel.b, .01)), u = vM.x, a = 1. - smoothstep(.25, .6, fwidth(u) / .24);
          diffuseColor.rgb *= 1. + sin(u * 26.) * .22 * a; diffuseColor.rgb *= .66 + .62 * su; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .52, .46), smoothstep(.58, .78, caN(vMu.xz * .45 + vS * 40.)) * .75); diffuseColor.rgb *= 1. + (caH(floor(vec2(u / 1.1, vMu.x + vMu.z) + vS * 90.)) - .5) * .16;
        } else {
          float an = floor(vM.y / 2.85), y = vM.y - an * 2.85, pa = 2.5 + fract(vS * 7.) * 1.1, col = floor(vM.x / pa + fract(vS * 31.)), x = (fract(vM.x / pa + fract(vS * 31.)) - .5) * pa, k = caH(vec2(col, an) + floor(vS * 997.)), w = max(fwidth(vM.x), .02), v = max(fwidth(vM.y), .02);
          bool porta = an < .5 && k < .34; float lx = porta ? (k < .15 ? 1.05 : .42) : .55 + .25 * fract(k * 9.), y0 = porta ? -.3 : .95, y1 = porta ? 2.15 : 2.05;
          float ja = smoothstep(lx + w, lx - w, abs(x)) * smoothstep(y0 - v, y0 + v, y) * smoothstep(y1 + v, y1 - v, y) * step(-.2, vM.y) * step(vM.y, vHu - .5) * step(k, .86);
          vec3 vid = porta ? mix(vec3(.12, .10, .085), vec3(.30, .32, .33), step(k, .15) * step(.3, fract(k * 41.))) : mix(vec3(.022, .028, .034), vec3(.11, .14, .17), caH(vec2(col, an + 9.)));
          diffuseColor.rgb *= (.78 + .34 * su) * mix(1., .62, smoothstep(.9, -.1, vM.y + (su - .5) * .9)); diffuseColor.rgb *= 1. - .30 * smoothstep(.5, .8, caN(vec2(vM.x * 1.7 + vS * 50., vM.y * .25))) * smoothstep(2.4, .0, vHu - vM.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vid, ja); caG = mix(.92, .30, ja * (porta ? 0. : 1.)); diffuseColor.rgb *= mix(1., .55, smoothstep(.10, .0, vHu - vM.y - .02) * .5);
        } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = caG;');
  }; m.customProgramCacheKey = () => 'cidade2'; return m;
}
/* plano: de planejar(); ar: arredor; H(x, y): cota do chão; livre(x, y): nada do modelo ali; eixo: pontos da avenida.
   Devolve as malhas (InstancedMesh), já em setores. */
export function levantar(THREE, { plano, ar, H, livre, eixo, mata, alta }) {
  const out = [], O = new THREE.Object3D(), cor = new THREE.Color(), r = sorte(77), RC = alta ? 1250 : 720, dist = (x, y) => { let d = 1e18; for (const e of eixo) d = Math.min(d, (e[0] - x) ** 2 + (e[1] - y) ** 2); return Math.sqrt(d); };
  const cx = eixo.reduce((s, e) => s + e[0], 0) / eixo.length, cy = eixo.reduce((s, e) => s + e[1], 0) / eixo.length, setor = (x, y) => (x > cx ? 1 : 0) + (y > cy ? 2 : 0), nada = (x, y) => ar.classe(x, y) === BAIRRO && livre(x, y);
  // 1) casas
  const G = ['aguas', 'laje', 'galpao'].map(caixa), LC = G.map(() => [[], [], [], []]), cantos = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
  // a casa que bate em alguma coisa do modelo tenta uma versão menor antes de deixar o lote vazio
  for (const c0 of plano.casas) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const e of [1, .62, .4]) { const c = e < 1 ? { ...c0, l: Math.max(4.2, c0.l * e), p: Math.max(4.5, c0.p * e) } : c0;
    const x = c.x + i * P, y = c.y + j * P; if (Math.hypot(x - cx, y - cy) > RC + 420) continue; const d = dist(x, y); if (d > RC - 70 || !nada(x, y)) continue; const ca = Math.cos(c.a), sa = Math.sin(c.a), K = cantos.map(([u, v]) => [x + u * c.l * ca - v * c.p * sa, y + u * c.l * sa + v * c.p * ca]); if (!K.every(k => nada(k[0], k[1]))) continue;
    const z = K.map(k => H(k[0], k[1])), z0 = Math.min(...z), z1 = Math.max(...z); if (z1 - z0 > 5) continue; LC[c.tipo][setor(x, y)].push([x, y, z0 * .3 + z1 * .7, c, d]); break; }
  const mC = matCasa(THREE), tel = new THREE.Color();
  G.forEach((g, t) => LC[t].forEach(L => { if (!L.length) return; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g.P0, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(g.N, 3)); q.setAttribute('aP', new THREE.Float32BufferAttribute(g.A, 1)); q.setAttribute('aU', new THREE.Float32BufferAttribute(g.U, 2)); q.setIndex(g.I);
    const T = new Float32Array(L.length * 4), im = new THREE.InstancedMesh(q, mC, L.length); q.setAttribute('aTel', new THREE.InstancedBufferAttribute(T, 4));
    L.forEach(([x, y, z, c], i) => { O.position.set(x, z - 2, -y); O.rotation.set(0, c.a, 0); O.scale.set(c.l, c.h + 2, c.p); O.updateMatrix(); im.setMatrixAt(i, O.matrix); const crua = c.cor > .80; im.setColorAt(i, cor.set(crua ? (c.cor > .9 ? '#9c5a3e' : '#8d8a82') : PAREDE[c.cor / .8 * PAREDE.length | 0]).multiplyScalar(.62 + c.s * .26)); tel.set(telhadoDe(c)).multiplyScalar(c.tipo === 1 ? .48 + c.s * .3 : .72 + c.s * .4); T.set([tel.r, tel.g, tel.b, c.s], i * 4); });
    im.name = 'cidade'; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); out.push(im); }));
  // 2) caixas-d'água das lajes mais perto
  const tq = []; LC[1].flat().forEach(([x, y, z, c, d]) => { if (d < 330 && c.s < .55 && c.h > 2.8) tq.push([x + Math.cos(c.a) * c.l * .22, y + Math.sin(c.a) * c.l * .22, z + c.h - .15, c.s]); });
  if (tq.length) { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.62, .52, 1.05, 7).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: .6 }), tq.length); tq.forEach((t, i) => { O.position.set(t[0], t[2], -t[1]); O.rotation.set(0, 0, 0); O.scale.setScalar(1); O.updateMatrix(); im.setMatrixAt(i, O.matrix); im.setColorAt(i, cor.set(t[3] < .38 ? '#2f5f9e' : '#a9a69c')); }); im.name = 'cidade'; im.castShadow = true; im.computeBoundingSphere(); out.push(im); }
  // 3) mata: perto da avenida, árvore por árvore; adiante, o quarteirão de copas. Cada uma é um cartão (verde.js, criarMata)
  if (mata) {
    const cp = [[], [], [], []], R = ruido(5), meio = alta ? 620 : 350, RM = alta ? 1300 : 1000, x0 = cx - RM - 300, x1 = cx + RM + 300, y0 = cy - RM - 300, y1 = cy + RM + 300, eMata = (x, y) => ar.classe(x, y) === MATA;
    // o tom muda em manchas (o grupo da mesma espécie) e de árvore em árvore: verde-escuro, oliva, claro, acinzentado
    const TOM = [[.80, .92, .88], [1.0, 1.0, .86], [1.32, 1.16, .74], [.66, .84, .80], [1.10, 1.14, 1.16], [1.24, 1.02, .70], [.88, 1.04, .72]], tinta = (x, y) => { const g = R(x / 38 + 3, y / 38) * .65 + r() * .5, t = TOM[Math.min(6, g * 6.2 | 0)], l = .62 + r() * .62; return t.map(v => v * l); };
    const poe = (v, x, y, Rc, Ha, fl) => cp[setor(x, y)].push({ v, x, y, z: H(x, y), R: Rc, H: Ha, a: r() * 6.28, cor: fl || tinta(x, y), flor: !!fl });
    const borda = (x, y, k) => [[k, 0], [-k, 0], [0, k], [0, -k]].some(([a, b]) => !eMata(x + a, y + b));
    // o andar de cima: copas grandes, soltas umas das outras; guardadas por casa para o de baixo não nascer dentro delas
    const PA = 11.5, G2 = new Map(), ch = (i, j) => i * 4099 + j;
    for (let y = y0, j = 0; y < y1; y += PA, j++) for (let x = x0, i = 0; x < x1; x += PA, i++) { const X = x + (r() - .5) * PA * .9, Y = y + (r() - .5) * PA * .9, q = r(), s = r(), u = r(); if (q > .80 || !eMata(X, Y) || dist(X, Y) > meio || ar.ocupado(X, Y)) continue; const b = borda(X, Y, 8), em = !b && u > .955, porte = .72 + .56 * R(X / 90 + 20, Y / 90);
      const v = em ? 4 : u > .90 ? 5 : u > .855 ? 6 : s < .34 ? 0 : s < .58 ? 1 : s < .80 ? 2 : 3, Rc = v === 6 ? 2.8 + q : v === 5 ? 3 + q * 1.4 : (em ? 5.6 + s * 2.2 : 4.0 + q * q * 5.0 + s * .8) * (b ? .72 : 1), Ha = em ? 18 + s * 5 : (8.5 + s * 5.5 + q * 2) * porte * (b ? .72 : 1);
      poe(v, X, Y, Rc, Ha, u < .003 ? [1.8, 1.15, .14] : u < .006 ? [.72, .40, .80] : null); G2.set(ch(i, j), [X, Y, Rc]); }
    // o andar de baixo: miúdas entre as grandes, com vão entre elas; e a moita na beira da mata
    const PB = 5.4; for (let y = y0; y < y1; y += PB) for (let x = x0; x < x1; x += PB) { const X = x + (r() - .5) * PB * .95, Y = y + (r() - .5) * PB * .95, q = r(), s = r(), c = ar.classe(X, Y); if (c === BAIRRO || q > (c === CAMPO ? .05 : .84) || dist(X, Y) > meio || ar.ocupado(X, Y)) continue;
      const i = Math.round((X - x0) / PA), j = Math.round((Y - y0) / PA); let dentro = false; for (let a = -1; a <= 1 && !dentro; a++) for (let b = -1; b <= 1; b++) { const g = G2.get(ch(i + a, j + b)); if (g && Math.hypot(g[0] - X, g[1] - Y) < g[2] * .74) { dentro = true; break; } } if (dentro) continue;
      const b = c === CAMPO || borda(X, Y, 7); if (b && s < .7) poe(7, X, Y, 1.7 + q * 2.2, 2.2 + s * 4.2); else poe([0, 3, 2, 1, 7][s * 5 | 0], X, Y, 2.4 + q * 2.0, (4.6 + s * 4.2) * (b ? .75 : 1)); }
    // adiante: o quarteirão
    const PC = 19; for (let y = y0; y < y1; y += PC) for (let x = x0; x < x1; x += PC) { const X = x + (r() - .5) * PC * .8, Y = y + (r() - .5) * PC * .8, q = r(), s = r(), d = dist(X, Y); if (!eMata(X, Y) || d <= meio - 4 || d > RM || ar.ocupado(X, Y) || d > RM - 220 && q < (d - RM + 220) / 230) continue; const b = borda(X, Y, 11); poe(s < .5 ? 8 : 9, X, Y, (14 + q * 5) * (b ? .72 : 1), (13 + s * 5) * (b ? .75 : 1)); }
    // árvore de quintal e de rua: com copa e tronco
    for (const [vx, vy, vr] of plano.verdes) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = vx + i * P, y = vy + j * P, d = dist(x, y); if (d < (alta ? 900 : 560) && nada(x, y)) { const s = (vr * 7.7) % 1, q = (vr * 31.3) % 1, v = q < .30 ? 0 : q < .55 ? 3 : q < .72 ? 1 : q < .84 ? 7 : q < .93 ? 6 : 2, Rc = v === 7 ? vr * .8 : vr * (v === 2 ? .95 : 1.25); poe(v, x, y, v === 6 ? 2.2 : Rc, v === 7 ? 1.4 + s * 1.2 : v === 6 ? 6 + s * 4 : Rc * (v === 2 ? 2.6 : 1.45) + .9 + s); } }
    for (const L of cp) if (L.length) out.push(mata.malha(L));
  }
  return out;
}
