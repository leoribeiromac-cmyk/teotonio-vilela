/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* VIDA — veículos e pessoas ilustrativos.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   Tudo nasce aqui, por código: nenhuma imagem é baixada.
   · A CARROCERIA é uma superfície só, passada por seções ao longo do carro
     (nariz, capô, para-brisa, teto, traseira). O que é fino demais para virar
     triângulo — vão de porta, maçaneta, grade, farol, borracha do vidro,
     raio da roda, letreiro do ônibus — é PINTADO num atlas (canvas), em
     projeção de lado, de cima, de frente e de trás. O buraco da caixa de
     roda também: é recorte (alfa), com a roda de verdade dentro.
   · CADA TIPO É UMA CHAMADA DE DESENHO: lataria, vidro, roda e luz vão na mesma
     malha e no mesmo material; quem diz o que é o quê é a segunda textura
     (vermelho = leva a cor do carro, verde = rugosidade, azul = verniz).
   · DOIS NÍVEIS: perto da câmera, a malha cheia; longe, uma com um quinto
     dos triângulos (dividir(), chamada antes do quadro). As duas fazem
     sombra, então a sombra parada não muda quando um carro troca de nível.
   · As posições vêm do index.json (camada ilustrativa). O que esta peça muda
     nelas está em FROTA e em pessoas(): parte dos hatches vira moto, três vans
     viram caminhão, o ônibus da baia mais comprida vira articulado, e quem estaria em cima
     de outro objeto é afastado ou não entra. */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const aleat = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const tab = (T, s) => { if (s <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (s <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + (y - x) * (s - a) / (b - a || 1); } return T[T.length - 1][1]; };

/* ---------- malha: triângulos soltos com marca; a normal sai suave até um ângulo ---------- */
class Malha {
  constructor() { this.p = []; this.u = []; this.t = []; }
  // tri virado para fora de `ref`; uv = função (ponto, normal) -> [u, v]; tag = região (pessoas)
  tri(a, b, c, ref, uv, tag = 0) {
    const n = nor(a, b, c), g = [(a[0] + b[0] + c[0]) / 3 - ref[0], (a[1] + b[1] + c[1]) / 3 - ref[1], (a[2] + b[2] + c[2]) / 3 - ref[2]];
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-14) return;
    if (n[0] * g[0] + n[1] * g[1] + n[2] * g[2] < 0) [b, c] = [c, b];
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); const w = uv ? uv(q) : [0, 0]; this.u.push(w[0], w[1]); this.t.push(tag); }
  }
  quad(a, b, c, d, ref, uv, tag) { this.tri(a, b, c, ref, uv, tag); this.tri(a, c, d, ref, uv, tag); }
  caixa(x0, x1, y0, y1, z0, z1, uv, tag, semBase = true) {
    const r = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], P = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    this.quad(P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1), r, uv, tag); this.quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1), r, uv, tag);
    this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0), r, uv, tag); this.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), r, uv, tag);
    this.quad(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1), r, uv, tag); if (!semBase) this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), r, uv, tag);
  }
  // tubo de seção elíptica: pts = [[x,y,z, rx, rz]…]; fecha as duas pontas
  tubo(pts, seg, uv, tag) {
    const an = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], q = pts[i]; let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = d.map(v => v / l);
      let A = Math.abs(d[0]) > .9 ? [0, 0, 1] : [1, 0, 0]; const k = A[0] * d[0] + A[1] * d[1] + A[2] * d[2]; A = A.map((v, j) => v - d[j] * k); const la = Math.hypot(...A); A = A.map(v => v / la);
      const B = [d[1] * A[2] - d[2] * A[1], d[2] * A[0] - d[0] * A[2], d[0] * A[1] - d[1] * A[0]], an1 = [];
      for (let j = 0; j < seg; j++) { const t = j / seg * 6.28318 + .26, c = Math.cos(t) * q[3], s = Math.sin(t) * (q[4] ?? q[3]); an1.push([q[0] + A[0] * c + B[0] * s, q[1] + A[1] * c + B[1] * s, q[2] + A[2] * c + B[2] * s]); }
      an.push(an1);
    }
    for (let i = 0; i < n - 1; i++) { const r = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2, (pts[i][2] + pts[i + 1][2]) / 2]; for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.quad(an[i][j], an[i][k], an[i + 1][k], an[i + 1][j], r, uv, tag); } }
    for (const [i, o] of [[0, 1], [n - 1, n - 2]]) { if (pts[i][3] < .004) continue; const c = pts[i], r = pts[o]; for (let j = 0; j < seg; j++) this.tri([c[0], c[1], c[2]], an[i][j], an[i][(j + 1) % seg], r, uv, tag); }
  }
  // elipsoide (ou só a calota de cima, com `ate` < 1)
  bola(c, r, seg, an, uv, tag, ate = 1, incl = 0, queixo = 0) {
    const co = Math.cos(incl), si = Math.sin(incl), P = (i, j) => { const f = i / an * Math.PI * ate, t = j / seg * 6.28318, y = Math.cos(f) * r[1], af = 1 - queixo * Math.max(0, -Math.cos(f)), x = Math.sin(f) * Math.cos(t) * r[0] * af, z = Math.sin(f) * Math.sin(t) * r[2] * (Math.sin(t) > 0 ? af : 1 - (1 - af) * .35); return [c[0] + x, c[1] + y * co - z * si, c[2] + y * si + z * co]; };
    for (let i = 0; i < an; i++) for (let j = 0; j < seg; j++) this.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), c, uv, tag);
  }
  geo(ang = 40) {
    const n = this.p.length / 9, p = this.p, fn = [], mapa = new Map(), chave = i => Math.round(p[i] * 2e3) + ',' + Math.round(p[i + 1] * 2e3) + ',' + Math.round(p[i + 2] * 2e3), ks = [];
    for (let f = 0; f < n; f++) { const o = f * 9, v = nor([p[o], p[o + 1], p[o + 2]], [p[o + 3], p[o + 4], p[o + 5]], [p[o + 6], p[o + 7], p[o + 8]]); const l = Math.hypot(...v) || 1; fn.push([v[0] / l, v[1] / l, v[2] / l, l]); for (let k = 0; k < 3; k++) { const c = chave(o + k * 3); ks.push(c); let L = mapa.get(c); if (!L) mapa.set(c, L = []); L.push(f); } }
    const N = new Float32Array(p.length), cs = Math.cos(ang * Math.PI / 180);
    for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { const a = fn[f]; let x = 0, y = 0, z = 0; for (const g of mapa.get(ks[f * 3 + k])) { const b = fn[g]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] >= cs) { x += b[0] * b[3]; y += b[1] * b[3]; z += b[2] * b[3]; } } const l = Math.hypot(x, y, z) || 1; N.set([x / l, y / l, z / l], f * 9 + k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(this.t, 1));
    return mergeVertices(g, 1e-4);
  }
}
const nor = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };

/* ---------- os tipos: s = metros a partir do para-choque da frente ----------
   topo = linha do meio (capô, vidro, teto, traseira) · cint = linha da cintura ·
   larg = largura em planta (fração) · cab = [pé do para-brisa, frente do teto, fim do teto, pé do vidro de trás] */
const TIPOS = {
  hatch: { L: 3.98, W: 1.74, H: 1.48, R: .31, e: [.80, 3.32], cab: [.98, 1.80, 3.35, 3.84], col: 2.28, porta: [1.12, 3.22],
    topo: [[0, .56], [.05, .68], [.18, .78], [.5, .89], [.98, .985], [1.80, 1.435], [2.35, 1.48], [3.0, 1.465], [3.35, 1.41], [3.84, 1.02], [3.95, .88], [3.98, .6]],
    cint: [[0, .54], [.05, .64], [.18, .72], [.5, .83], [.98, .915], [2.4, .955], [3.35, 1.0], [3.84, .98], [3.95, .82], [3.98, .58]],
    larg: [[0, .60], [.05, .74], [.18, .87], [.5, .965], [.98, 1], [2.9, 1], [3.35, .98], [3.84, .88], [3.95, .8], [3.98, .7]] },
  sedan: { L: 4.48, W: 1.79, H: 1.46, R: .32, e: [.86, 3.50], cab: [1.10, 1.98, 3.10, 3.84], col: 2.46, porta: [1.24, 3.42],
    topo: [[0, .55], [.05, .67], [.2, .76], [.55, .87], [1.10, .965], [1.98, 1.415], [2.5, 1.46], [3.10, 1.415], [3.84, 1.075], [4.30, 1.045], [4.43, .95], [4.48, .62]],
    cint: [[0, .53], [.05, .63], [.2, .71], [.55, .81], [1.10, .895], [2.4, .935], [3.10, .97], [3.84, 1.0], [4.30, .985], [4.43, .88], [4.48, .6]],
    larg: [[0, .60], [.05, .74], [.2, .87], [.55, .965], [1.10, 1], [3.2, 1], [3.84, .965], [4.30, .89], [4.43, .8], [4.48, .7]] },
  suv: { L: 4.42, W: 1.84, H: 1.67, R: .355, e: [.88, 3.52], cab: [1.10, 1.86, 3.72, 4.20], col: 2.46, porta: [1.24, 3.45], robusto: true, rack: true,
    topo: [[0, .66], [.05, .82], [.16, .95], [.5, 1.05], [1.10, 1.125], [1.86, 1.61], [2.5, 1.67], [3.72, 1.61], [4.20, 1.16], [4.36, 1.0], [4.42, .68]],
    cint: [[0, .64], [.05, .78], [.16, .89], [.5, .98], [1.10, 1.045], [2.4, 1.075], [3.72, 1.12], [4.20, 1.10], [4.36, .95], [4.42, .66]],
    larg: [[0, .66], [.05, .79], [.16, .90], [.5, .975], [1.10, 1], [3.3, 1], [3.72, .985], [4.20, .91], [4.36, .85], [4.42, .74]] },
  pickup: { L: 5.24, W: 1.86, H: 1.76, R: .37, e: [.92, 4.08], cab: [1.22, 1.98, 3.02, 3.42], col: 2.42, porta: [1.36, 3.36], robusto: true, cacamba: 3.50,
    topo: [[0, .70], [.05, .86], [.16, 1.0], [.5, 1.09], [1.22, 1.155], [1.98, 1.70], [2.5, 1.76], [3.02, 1.72], [3.42, 1.19], [3.50, 1.15], [5.10, 1.16], [5.21, 1.08], [5.24, .62]],
    cint: [[0, .68], [.05, .82], [.16, .94], [.5, 1.03], [1.22, 1.085], [3.02, 1.12], [3.42, 1.13], [3.50, 1.13], [5.10, 1.14], [5.21, 1.04], [5.24, .6]],
    larg: [[0, .66], [.05, .79], [.16, .90], [.5, .975], [1.22, 1], [4.7, 1], [5.10, .985], [5.21, .95], [5.24, .9]] },
  van: { L: 5.05, W: 1.96, H: 2.12, R: .34, e: [.92, 4.02], cab: [.72, 1.52, 4.86, 4.98], col: 1.98, porta: [1.02, 3.35], furgao: true,
    topo: [[0, .66], [.05, .88], [.2, 1.03], [.72, 1.21], [1.52, 2.03], [2.1, 2.12], [4.2, 2.12], [4.86, 2.06], [4.98, 1.25], [5.05, .7]],
    cint: [[0, .63], [.05, .83], [.2, .96], [.72, 1.09], [2.0, 1.14], [4.86, 1.14], [4.98, 1.10], [5.05, .68]],
    larg: [[0, .64], [.05, .79], [.2, .91], [.72, .985], [1.1, 1], [4.6, 1], [4.86, .985], [4.98, .96], [5.05, .92]] },
  // caixas: seção quase reta (ônibus, reboque do articulado, cabine do caminhão)
  onibus: { L: 12.6, W: 2.54, H: 3.18, R: .49, e: [2.62, 8.95], bus: true, porta: [[.62, 1.72], [5.35, 6.55], [10.15, 11.2]], bot: .33 },
  artF: { L: 10.4, W: 2.54, H: 3.22, R: .49, e: [2.62, 8.6], bus: true, porta: [[.62, 1.72], [5.0, 6.2]], bot: .33, meio: 'f' },
  artT: { L: 7.3, W: 2.54, H: 3.22, R: .49, e: [4.1], bus: true, porta: [[1.3, 2.5], [5.6, 6.7]], bot: .33, meio: 't' },
  cabine: { L: 1.72, W: 2.0, H: 2.28, R: .39, e: [1.02], cam: true, bot: .42 },
};

/* ---------- atlas: pintura em metros, em duas telas (cor e marca) ---------- */
function atlas(alta, aniso) {
  const LX = 2048, LY = alta ? 2048 : 1024, faces = [];
  for (const [t, c] of Object.entries(TIPOS)) { const k = c.bus ? .62 : c.cam ? .8 : 1; faces.push([t + ':l', c.L, c.H, k], [t + ':c', c.L, c.W / 2, c.bus ? .22 : c.cam ? .4 : .8 * k], [t + ':f', c.W / 2, c.H, k], [t + ':t', c.W / 2, c.H, k]); }
  faces.push(['bau:l', 4.4, 2.25, .5], ['bau:t', 1.1, 2.25, .5], ['roda', 1, 1, .9], ['rodaP', 1, 1, .9], ['rodaM', 1, 1, .9], ['fole', 1, 2.7, .4]);
  let R; // escala: a maior que couber
  for (let px = alta ? 200 : 140; ; px *= .97) {
    R = {}; let x = 2, y = 2, h = 0, ok = true;
    for (const [n, w, hh, k] of [...faces].sort((a, b) => b[2] * b[3] - a[2] * a[3])) { const W = Math.ceil(w * px * k), H = Math.ceil(hh * px * k); if (x + W + 6 > LX) { x = 2; y += h + 6; h = 0; } R[n] = { x: x + 2, y: y + 2, w: W, h: H, k: px * k }; x += W + 6; h = Math.max(h, H); if (x > LX) ok = false; }
    if (ok && y + h + 30 < LY) break;
  }
  const c1 = document.createElement('canvas'), c2 = document.createElement('canvas'); c1.width = c2.width = LX; c1.height = c2.height = LY;
  const g = c1.getContext('2d'), m = c2.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, LX, LY); m.fillStyle = 'rgb(0,200,0)'; m.fillRect(0, 0, LX, LY);
  const marca = o => `rgb(${o.p ? 255 : 0},${Math.round((o.r ?? .5) * 255)},${Math.round((o.v ?? 0) * 255)})`;
  const PINT = { p: 1, r: .42, v: 1 }, VID = { r: .06, v: .75 }, FOSCO = { r: .82, v: 0 }, LUZ = { r: .18, v: .85 }, CROMO = { r: .22, v: .9 };
  // t(nome): pincel naquele retângulo; o eixo y é para cima, em metros
  function t(nome) {
    const r = R[nome], X = v => r.x + v * r.k, Y = v => r.y + r.h - v * r.k;
    const cam = (c, pts) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))); };
    const pinta = nome.includes(':') && !nome.startsWith('bau'), lado = p => { const a = [0, 1].map(j => p.map(q => q[j])); return Math.min(...a.map(v => Math.max(...v) - Math.min(...v))) * r.k; };
    const sangra = cor => { g.strokeStyle = cor; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke(); };   // a cor passa 1 px da marca: sem isso a beira do vidro saía com um fio branco nos carros escuros
    const T = {
      fundo(cor, o) { for (const [c, s] of [[g, cor], [m, marca(o)]]) { c.fillStyle = s; c.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6); } },
      pol(pts, cor, o) { cam(g, pts); g.closePath(); g.fillStyle = cor; g.fill(); if (o && !o.p && pinta && lado(pts) > 5) sangra(cor); if (o) { cam(m, pts); m.closePath(); m.fillStyle = marca(o); m.fill(); } },
      ret(a, b, c, d, cor, o) { T.pol([[a, b], [c, b], [c, d], [a, d]], cor, o); },
      lin(pts, w, cor, o) { cam(g, pts); g.lineJoin = g.lineCap = 'round'; g.lineWidth = Math.max(w * r.k, .7) + (o && !o.p && pinta && w * r.k > 2 ? 1.6 : 0); g.strokeStyle = cor; g.stroke(); if (o) { cam(m, pts); m.lineJoin = m.lineCap = 'round'; m.lineWidth = Math.max(w * r.k, .7); m.strokeStyle = marca(o); m.stroke(); } },
      eli(cx, cy, a, b, cor, o) { for (const [c, s] of [[g, cor], o && [m, marca(o)]].filter(Boolean)) { c.beginPath(); c.ellipse(X(cx), Y(cy), a * r.k, b * r.k, 0, 0, 7); c.fillStyle = s; c.fill(); if (c === g && o && !o.p && pinta && b * r.k > 5) sangra(cor); } },
      furo(cx, cy, R0) { g.beginPath(); g.arc(X(cx), Y(cy), R0 * r.k, 0, 7); sangra('#0b0c0d'); g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.arc(X(cx), Y(cy), R0 * r.k, 0, 7); g.fill(); g.restore(); },
      grad(y0, y1, a, b) { const G = g.createLinearGradient(0, Y(y0), 0, Y(y1)); G.addColorStop(0, a); G.addColorStop(1, b); g.fillStyle = G; g.fillRect(r.x - 3, Y(y1), r.w + 6, Y(y0) - Y(y1)); }, k: r.k };
    return T;
  }
  const uv = nome => { const r = R[nome]; return (a, b) => [(r.x + a * r.k) / LX, (r.y + r.h - b * r.k) / LY]; };
  // amostras de cor chapada, na última faixa do atlas
  const AM = {}; let na = 0;
  const amostra = (n, cor, o) => { const x = 4 + na++ * 20, y = LY - 22; g.fillStyle = cor; g.fillRect(x, y, 18, 18); m.fillStyle = marca(o); m.fillRect(x, y, 18, 18); const q = [(x + 9) / LX, (y + 9) / LY]; AM[n] = () => q; };
  [['preto', '#0b0c0d', FOSCO], ['borracha', '#17181a', { r: .9 }], ['plast', '#1d1f21', { r: .55, v: .15 }], ['pint', '#ffffff', PINT], ['cromo', '#aab0b4', CROMO], ['cinza', '#6a6f73', { r: .5, v: .2 }], ['branco', '#e6e7e4', { r: .45, v: .5 }], ['jaq', '#22262c', FOSCO], ['jeans', '#2c3a52', FOSCO], ['pele', '#8a5a40', FOSCO], ['vid', '#0c1013', VID], ['bege', '#5b5347', FOSCO], ['prata', '#c4c8ca', { r: .4, v: .4 }], ['verm', '#a3150f', LUZ]].forEach(a => amostra(...a));
  pintar(t, { PINT, VID, FOSCO, LUZ, CROMO });
  const tx = (c, srgb) => { const x = new THREE.CanvasTexture(c); x.flipY = false; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = aniso; return x; };
  return { cor: tx(c1, true), marca: tx(c2, false), uv, AM, canvas: c1 };
}

const dobras = c => [c.topo[2][0], c.topo[c.topo.length - 3][0]];
function pintar(t, { PINT, VID, FOSCO, LUZ, CROMO }) {
  const VIDRO = '#0d1215', FR = '#16181a', VAO = 'rgba(0,0,0,.72)', rnd = aleat(77);
  for (const [nome, c] of Object.entries(TIPOS)) {
    const { L, W, H } = c, w = W / 2; const l = t(nome + ':l'), f = t(nome + ':f'), r = t(nome + ':t'), z = t(nome + ':c');
    if (c.bus) { onibus(nome, c, l, f, r, z); continue; }
    if (c.cam) { cabine(c, l, f, r, z); continue; }
    const [a0, a1, a2, a3] = c.cab, tp = s => tab(c.topo, s), cn = s => tab(c.cint, s), lg = s => w * tab(c.larg, s);
    for (const q of [l, f, r, z]) q.fundo('#ffffff', PINT);
    /* lado */
    l.grad(0, .55, 'rgba(38,33,27,.50)', 'rgba(38,33,27,0)');
    const beira = c.robusto ? .36 : .25; l.pol([[0, 0], [L, 0], [L, beira + .08], [L - .5, beira], [.5, beira], [0, beira + .08]], FR, { r: .7, v: .05 });
    // janela lateral: segue o teto e a cintura
    const teto = s => tp(s) - .085, base = s => cn(s) + .035;
    const jan = (s0, s1, i0, i1) => { const p = []; for (let i = 0; i <= 10; i++) { const s = i0 + (i1 - i0) * i / 10; p.push([s, teto(s)]); } for (let i = 0; i <= 4; i++) { const s = s1 + (s0 - s1) * i / 4; p.push([s, base(s)]); } return p; };
    const fimJ = c.furgao ? c.col - .04 : a3 - (c.cacamba ? .16 : nome === 'sedan' ? .42 : .30), fimT = c.furgao ? c.col - .04 : a2 - (c.cacamba ? .02 : .02);
    const J = jan(a0 + .22, fimJ, a1 + .02, fimT); l.lin([...J, J[0]], .05, '#0a0b0c', { r: .4, v: .3 }); l.pol(J, VIDRO, VID);
    { const m0 = (base(1.5) + teto(a1 + .3)) / 2; l.pol([[a0 + .5, base(a0 + .5)], [a1 + .35, teto(a1 + .35)], [a1 + .62, teto(a1 + .6)], [a0 + .95, base(a0 + .95)]], 'rgba(150,170,180,.10)'); void m0; }
    if (!c.furgao) { l.pol([[c.col - .05, base(c.col)], [c.col + .05, base(c.col)], [c.col + .03, teto(c.col)], [c.col - .06, teto(c.col)]], '#08090a', { r: .35, v: .3 });
      l.eli(c.col - .32, base(c.col) + .10, .15, .13, 'rgba(44,46,48,.55)'); l.eli(c.col + .55, base(c.col) + .09, .14, .11, 'rgba(38,40,42,.5)'); }
    // vão das portas, maçanetas, friso
    const vb = beira + .02, p0 = c.porta[0], p1 = c.porta[1], V = pts => { l.lin(pts, .013, VAO); l.lin(pts.map(q => [q[0] + .013, q[1] + .012]), .006, 'rgba(255,255,255,.22)'); };
    V([[p0 - .03, base(p0)], [p0 + .02, .62], [p0 + .06, vb + .02], [c.col, vb]]); V([[c.col, base(c.col)], [c.col + .01, vb]]);
    if (!c.furgao) { const ra = c.e[1] - c.R - .13; V([[p1 + .10, base(p1) - .02], [Math.min(p1, ra + .28), .86], [ra, .62], [ra - .06, vb], [c.col, vb]]); }
    else { V([[c.col, 1.95], [c.col, vb], [p1, vb], [p1, 1.95], [c.col, 1.95]]); l.lin([[p1, 1.16], [L - .3, 1.16]], .03, 'rgba(0,0,0,.35)'); V([[c.col + .15, 1.25], [p1 - .15, 1.25], [p1 - .15, 1.82], [c.col + .15, 1.82], [c.col + .15, 1.25]]); V([[p1 + .15, 1.25], [L - .32, 1.25], [L - .32, 1.82], [p1 + .15, 1.82], [p1 + .15, 1.25]]); }
    for (const s of c.furgao ? [c.col - .22, c.col + .2] : [c.col - .20, p1 - .12]) { l.ret(s - .09, cn(s) - .15, s + .09, cn(s) - .115, 'rgba(0,0,0,.45)'); l.ret(s - .08, cn(s) - .135, s + .08, cn(s) - .11, '#f4f4f4', PINT); }
    { const cr = []; for (let s = .55; s <= L - .4; s += .2) cr.push([s, cn(s) - .19]); l.lin(cr, .02, 'rgba(0,0,0,.16)'); l.lin(cr.map(q => [q[0], q[1] + .022]), .014, 'rgba(255,255,255,.5)'); l.lin([[c.e[0] + c.R + .2, .48], [c.e[1] - c.R - .2, .50]], .025, 'rgba(0,0,0,.14)'); }
    l.lin([[.02, .50], [.36, .49], [c.e[0] - c.R - .04, .55]], .009, 'rgba(0,0,0,.45)'); l.lin([[L - .02, .54], [c.e[1] + c.R + .06, .58]], .009, 'rgba(0,0,0,.45)');
    // faróis e lanternas que dobram o canto; retrovisor é malha
    const [sN, sT] = dobras(c), yf = tp(.12) - .05, yk = yf - .02, yl = cn(L - .1);
    l.pol([[sN - .06, yk - .11], [sN + .10, yk - .075], [sN + .37, yk + .05], [sN + .30, yk + .075], [sN - .06, yk + .045]], '#c9d0d4', LUZ); l.pol([[sN - .06, yk - .08], [sN + .09, yk - .05], [sN + .22, yk + .03], [sN - .06, yk + .02]], '#59616a', LUZ); l.lin([[sN - .06, yk - .095], [sN + .10, yk - .06], [sN + .34, yk + .055]], .012, '#f4f6f6', LUZ);
    if (c.furgao || c.robusto) l.pol([[L, yl - .42], [sT - .06, yl - .42], [sT - .10, yl + .02], [L, yl + .02]], '#8f120d', LUZ); else l.pol([[L, yl - .20], [sT + .02, yl - .18], [sT - .20, yl - .04], [sT - .14, yl + .02], [L, yl + .02]], '#8f120d', LUZ);
    // caixas de roda: a moldura e o furo
    for (const e of c.e) { l.eli(e, c.R + .01, c.R + (c.robusto ? .115 : .075), c.R + (c.robusto ? .115 : .075), c.robusto ? FR : 'rgba(0,0,0,.42)', c.robusto ? { r: .7, v: .05 } : null); l.furo(e, c.R + .01, c.R + .05); }
    l.eli(L - c.e[1] > .8 ? c.e[1] + .1 : c.e[1], 5, .1, .1, '#fff');
    /* de cima */
    const gx = s => lg(s) * .74, yv = (s0, s1, k0, k1, cor, o) => z.pol([[s0, 0], [s0, k0], [s1, k1], [s1, 0]], cor, o);
    z.lin([[.22, 0], [.2, w * .55], [.42, w * .80], [a0 - .06, w * .87]], .014, 'rgba(0,0,0,.6)'); z.lin([[.35, w * .42], [a0 - .1, w * .55]], .03, 'rgba(0,0,0,.10)');
    yv(a0 - .07, a0 + .10, lg(a0) * .84, lg(a0) * .84, '#0a0b0c', { r: .5, v: .3 }); yv(a0 + .04, a1 - .02, lg(a0) * .82, gx(a1) * .93, '#0a0b0c', { r: .3, v: .5 }); yv(a0 + .11, a1 - .08, lg(a0) * .77, gx(a1) * .87, VIDRO, VID);
    z.lin([[a0 + .07, .05], [a0 + .12, lg(a0) * .62]], .022, '#050505', FOSCO);
    z.pol([[a0 + .2, w * .22], [a0 + .24, w * .5], [a0 + .33, w * .5], [a0 + .33, w * .22]], 'rgba(60,62,64,.5)');
    if (!c.furgao) { yv(a2 + .02, a3 - .02, gx(a2) * .93, lg(a3) * .78, '#0a0b0c', { r: .3, v: .5 }); yv(a2 + .06, a3 - .08, gx(a2) * .88, lg(a3) * .72, VIDRO, VID); }
    z.lin([[a1 + .03, gx(a1) * .9], [a2 - .05, gx(a2) * .9]], .018, 'rgba(0,0,0,.5)');
    if (c.rack) z.lin([[a1 + .25, gx(a1) * .82], [a2 - .1, gx(a2) * .82]], .035, '#9a9fa3', CROMO);
    if (c.furgao) for (let s = a1 + .5; s < L - .3; s += .5) z.lin([[s, 0], [s, w * .66]], .03, 'rgba(0,0,0,.13)');
    if (nome === 'sedan') { z.lin([[a3 + .06, 0], [a3 + .06, w * .74], [L - .2, w * .70]], .012, VAO); }
    if (c.cacamba) { z.ret(c.cacamba + .02, 0, L - .12, w * .84, '#1a1b1c', { r: .85 }); for (let s = c.cacamba + .4; s < L - .2; s += .4) z.lin([[s, 0], [s, w * .82]], .02, 'rgba(255,255,255,.08)'); }
    /* de frente */
    const lf = lg(.2);
    f.grad(0, .5, 'rgba(38,33,27,.45)', 'rgba(38,33,27,0)');
    { // vidro da frente (vans e caminhonetes: o para-brisa em pé cai nesta projeção)
      f.pol([[0, tp(a0) - .02], [lg(a0) * .84, cn(a0) + .02], [gx(a1) * .94, tp(a1) - .06], [0, tp(a1) - .02]], '#0a0b0c', { r: .3, v: .5 }); f.pol([[0, tp(a0) + .05], [lg(a0) * .77, cn(a0) + .10], [gx(a1) * .88, tp(a1) - .11], [0, tp(a1) - .08]], VIDRO, VID); }
    const yg = yf - .02; f.pol([[0, yg - .16], [lf * .50, yg - .15], [lf * .56, yg - .03], [0, yg - .02]], '#0d0e0f', { r: .45, v: .2 }); for (let k = 0; k < 4; k++) f.lin([[.0, yg - .14 + k * .035], [lf * .51, yg - .135 + k * .035]], .008, '#4b5054', CROMO);
    f.lin([[0, yg - .015], [lf * .56, yg - .025]], .014, '#c9ced1', CROMO); f.eli(0, yg - .09, .055, .045, '#c9ced1', CROMO);
    const lF = lg(sN) + .04; f.pol([[lf * .56, yg - .13], [lF, yg - .11], [lF, yg + .045], [lf * .6, yg - .02]], '#c9d0d4', LUZ); f.pol([[lf * .60, yg - .105], [lF, yg - .08], [lF, yg + .02], [lf * .64, yg - .035]], '#59616a', LUZ); f.eli(lf * .74, yg - .065, .055, .045, '#2b3034', LUZ); f.eli(lf * .74, yg - .065, .03, .026, '#f6f7f3', LUZ); f.lin([[lf * .58, yg - .12], [lF, yg - .095]], .012, '#f4f6f6', LUZ);
    const yi = Math.min(yg - .25, .39); f.pol([[0, .21], [lf * .72, .24], [lf * .62, yi], [0, yi + .01]], '#101112', { r: .7, v: .05 }); for (let y = .27; y < yi - .02; y += .045) f.lin([[0, y], [lf * .6, y]], .008, '#33373a');
    f.pol([[lf * .74, .28], [lf * .98, .32], [lf * .98, .44], [lf * .78, .42]], '#141516', { r: .6, v: .1 }); f.eli(lf * .86, .37, .04, .035, '#d8dcdd', LUZ);
    f.ret(0, yg - .235, .20, yg - .165, '#c9ccca', { r: .5, v: .1 }); f.lin([[0, yg - .235], [.20, yg - .235], [.20, yg - .165], [0, yg - .165]], .01, '#3a3d3f'); f.ret(0, yg - .180, .2, yg - .165, '#3d5a8c'); f.pol([[0, 0], [w, 0], [w, .24], [lf * .7, .235], [0, .22]], FR, FOSCO);
    /* de trás */
    const lt = lg(L - .15), lT = lg(sT) + .04, yp = cn(L - .1); r.grad(0, .5, 'rgba(38,33,27,.55)', 'rgba(38,33,27,0)');
    if (!c.cacamba) { const yb = nome === 'sedan' ? tp(a3) + .02 : tp(a3) + .03; r.pol([[0, yb - .03], [lt * .84, yb], [gx(a2) * .92, tp(a2) - .06], [0, tp(a2) - .03]], '#0a0b0c', { r: .3, v: .5 }); r.pol([[0, yb + .02], [lt * .76, yb + .05], [gx(a2) * .84, tp(a2) - .11], [0, tp(a2) - .08]], VIDRO, VID); r.lin([[.0, yb + .06], [.35, yb + .10]], .018, '#050505'); }
    else { r.pol([[0, 1.2], [w * .68, 1.2], [w * .62, 1.6], [0, 1.62]], VIDRO, VID); r.lin([[0, 1.08], [w * .9, 1.08]], .02, 'rgba(0,0,0,.4)'); }
    if (c.furgao) { r.lin([[0, .4], [0, 2]], .02, VAO); r.pol([[lt * .86, .62], [lT, .62], [lT, 1.22], [lt * .88, 1.22]], '#8f120d', LUZ); r.ret(lt * .87, .82, lT, .92, '#d9861e', LUZ); }
    else if (c.robusto) { r.pol([[lt * .80, yp - .42], [lT, yp - .42], [lT, yp + .02], [lt * .84, yp + .02]], '#8f120d', LUZ); r.ret(lt * .82, yp - .28, lT, yp - .20, '#d8d5cf', LUZ); }
    else { r.pol([[lt * .52, yp - .15], [lT, yp - .20], [lT, yp + .02], [lt * .60, yp - .02]], '#8f120d', LUZ); r.pol([[lt * .62, yp - .10], [lt * .82, yp - .12], [lt * .82, yp - .07], [lt * .64, yp - .06]], '#ddd9d2', LUZ); r.lin([[lt * .56, yp - .03], [lt, yp + .0]], .012, '#e0443a', LUZ); }
    r.lin([[0, yp - .22], [lt * .5, yp - .22]], .016, '#c5cacd', CROMO); r.eli(0, yp - .07, .05, .045, '#c9ced1', CROMO);
    r.ret(0, yp - .39, .21, yp - .26, 'rgba(0,0,0,.35)'); r.ret(0, yp - .375, .20, yp - .275, '#c9ccca', { r: .5, v: .1 }); r.ret(0, yp - .295, .2, yp - .275, '#3d5a8c');
    r.lin([[0, .56], [lt * .9, .56], [w, .60]], .012, VAO); r.pol([[0, 0], [w, 0], [w, .34], [lt * .72, .36], [0, .34]], FR, FOSCO); r.ret(lt * .74, .42, lt * .93, .46, '#8f120d', LUZ); r.eli(lt * .55, .24, .04, .03, '#8b9093', CROMO);
  }

  function onibus(nome, c, l, f, r, z) {
    const { L, W, H } = c, w = W / 2, BR = '#e9ebea', tras = c.meio === 't';
    for (const q of [l, f, r]) q.fundo(BR, { r: .40, v: .5 }); z.fundo('#dfe2e1', { r: .5, v: .3 });
    // faixas da cor da região: saia da frente, onda atrás, testeira
    const COR = { p: 1, r: .40, v: .6 };
    l.ret(0, 2.72, L, 2.95, '#ffffff', COR); l.ret(0, .33, L, .52, '#33373b', { r: .6, v: .1 });
    if (!tras) l.pol([[0, .5], [2.0, .5], [3.6, 1.32], [0, 1.32]], '#ffffff', COR); l.pol([[L, .5], [L - (tras ? 6 : 4.6), .5], [L - 2.2, 1.0], [L - .9, 1.9], [L - .5, 2.8], [L, 2.8]], '#ffffff', COR); l.pol([[L - 6.6, .5], [L - 6.1, .5], [L - 3.0, 1.2], [L - 3.3, 1.2]], '#8c9296', { r: .36, v: .8 });
    l.grad(.33, 1.1, 'rgba(50,44,36,.34)', 'rgba(50,44,36,0)');
    const j0 = tras ? .25 : .35, j1 = L - (c.meio === 'f' ? .2 : .55); l.ret(j0, 1.36, j1, 2.62, '#090b0d', { r: .1, v: .7 });
    // vidros um a um: o tom muda, com gente e banco por trás
    const portas = c.porta; let s = 2.0; if (tras) s = .3;
    while (s < j1 - .5) { const p = portas.find(p => s + 1.3 > p[0] - .1 && s < p[1] + .1); if (p) { if (p[0] - s > .5) jan(s, p[0] - .08); s = p[1] + .1; continue; } const e = Math.min(s + 1.32, j1 - .06); jan(s, e); s = e + .07; }
    if (!tras) jan(.42, .56);
    function jan(a, b) { const v = 14 + rnd() * 12 | 0; l.ret(a, 1.42, b, 2.56, `rgb(${v},${v + 6},${v + 9})`, VID); if (b - a > .6) { l.lin([[a, 2.22], [b, 2.22]], .025, '#3a3f42', { r: .3, v: .5 }); l.lin([[(a + b) / 2, 2.22], [(a + b) / 2, 2.56]], .02, '#2c3033');
      for (let q = a + .25; q < b - .15; q += .62) { l.ret(q - .16, 1.42, q + .16, 1.78, 'rgba(70,84,96,.38)'); if (rnd() < .5) l.eli(q + .02, 1.86, .10, .13, 'rgba(70,56,48,.50)'); } } }
    for (const [a, b] of portas) { l.ret(a - .05, .40, b + .05, 2.62, '#15181a', { r: .4, v: .4 }); const m0 = (a + b) / 2; for (const [q, u] of [[a, m0 - .025], [m0 + .025, b]]) { l.ret(q + .05, .52, u - .05, 2.50, '#12181c', VID); l.ret(q + .05, .50, u - .05, .62, '#53595d', { r: .4, v: .4 }); l.lin([[u - .10, 1.0], [u - .10, 1.8]], .03, '#d9b23a'); l.pol([[q + .08, .8], [u - .1, 2.2], [u - .1, 2.42], [q + .08, 1.0]], 'rgba(150,170,180,.12)'); } }
    for (let q = 2.2; q < L - 1; q += 1.9) if (!portas.some(p => q > p[0] - .3 && q < p[1] + .3)) l.lin([[q, .55], [q, 1.30]], .012, 'rgba(0,0,0,.28)');
    l.lin([[0, .95], [L, .95]], .01, 'rgba(0,0,0,.22)'); for (let q = .4; q < L; q += 2.2) l.ret(q, .60, q + .1, .65, '#d9861e', LUZ);
    if (!tras) { l.ret(1.95, 2.64, 3.5, 2.92, '#070808', { r: .2, v: .6 }); letreiro(l, 2.02, 3.42, 2.70, 2.86); l.pol([[0, .72], [.28, .74], [.24, .98], [0, .98]], '#dfe5e8', LUZ); l.pol([[0, 1.18], [.34, 1.22], [.42, 2.9], [0, 2.95]], '#0b0e10', VID); }
    if (c.meio !== 'f') l.ret(L - .12, .8, L, 1.35, '#8f120d', LUZ);
    for (const e of c.e) { l.eli(e, .50, .66, .66, '#1c1e20', { r: .7 }); l.furo(e, .50, .58); }
    /* frente */
    f.ret(0, .33, w, 1.12, '#ffffff', COR); f.grad(.33, .9, 'rgba(50,44,36,.3)', 'rgba(50,44,36,0)'); f.pol([[0, 1.12], [w * .97, 1.16], [w * .93, 2.98], [0, 3.0]], '#0a0c0e', { r: .12, v: .7 }); f.pol([[0, 1.24], [w * .92, 1.27], [w * .89, 2.52], [0, 2.54]], '#10171b', VID);
    f.pol([[w * .30, 1.3], [w * .72, 1.3], [w * .70, 1.62], [w * .34, 1.66]], 'rgba(80,88,94,.45)'); 
    f.pol([[.1, 1.5], [.5, 2.5], [.75, 2.5], [.35, 1.5]], 'rgba(170,190,200,.09)'); f.lin([[.04, 1.28], [w * .7, 1.36]], .025, '#030303'); f.ret(0, 2.60, w * .82, 2.92, '#060707', { r: .15, v: .7 }); letreiro(f, 0, w * .76, 2.66, 2.86);
    f.pol([[w * .60, .70], [w * .98, .74], [w * .98, .98], [w * .64, .94]], '#1a1d1f', LUZ); f.eli(w * .73, .83, .085, .085, '#eceeea', LUZ); f.eli(w * .89, .85, .07, .07, '#dfe3e2', LUZ); f.ret(w * .62, .60, w * .94, .66, '#d9861e', LUZ); f.ret(0, .42, .2, .54, '#c9ccca', { r: .5, v: .1 }); f.lin([[0, 1.0], [w * .55, 1.0]], .02, 'rgba(0,0,0,.25)'); f.ret(0, .33, w, .40, FR, FOSCO);
    /* trás */
    r.ret(0, .33, w, 1.5, '#ffffff', COR); r.grad(.33, 1.6, 'rgba(40,36,30,.5)', 'rgba(40,36,30,0)'); r.pol([[0, 1.72], [w * .80, 1.72], [w * .78, 2.62], [0, 2.64]], '#0b0e10', VID); r.ret(0, 2.74, w * .4, 2.92, '#060707', { r: .2, v: .6 }); letreiro(r, 0, w * .34, 2.78, 2.89);
    for (let y = .72; y < 1.38; y += .075) r.lin([[0, y], [w * .66, y]], .032, 'rgba(0,0,0,.55)'); for (const [y, k] of [[1.34, '#8f120d'], [1.18, '#d9861e'], [1.02, '#8f120d'], [.86, '#ddd9d2']]) r.eli(w * .88, y, .062, .062, k, LUZ); r.ret(0, .48, .2, .60, '#c9ccca', { r: .5 }); r.ret(0, .33, w, .42, FR, FOSCO);
    /* teto */
    for (let q = .8; q < L; q += 1.25) z.lin([[q, 0], [q, w]], .025, 'rgba(0,0,0,.16)'); for (const q of [L * .3, L * .72]) z.ret(q - .35, 0, q + .35, .3, '#c5c9c9'); z.grad(0, w, 'rgba(70,66,58,.18)', 'rgba(70,66,58,.05)');
  }
  // letreiro: pontos âmbar que lembram uma linha de texto, sem palavra nenhuma
  function letreiro(q, a, b, y0, y1) { const h = (y1 - y0) / 6; for (let s = a; s < b - h; s += h * 5) if (rnd() > .12) for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) if (rnd() < .52) q.ret(s + i * h, y0 + j * h, s + i * h + h * .8, y0 + j * h + h * .8, '#ffb02e', { r: .4, v: .2 }); }
  function cabine(c, l, f, r, z) {
    const w = c.W / 2; for (const q of [l, f, r, z]) q.fundo('#ffffff', PINT); l.grad(.4, 1, 'rgba(38,33,27,.45)', 'rgba(38,33,27,0)');
    const J = [[.30, 1.32], [.42, 2.02], [1.28, 2.04], [1.30, 1.32]]; l.lin([...J, J[0]], .05, '#0a0b0c', { r: .4, v: .3 }); l.pol(J, VIDRO, VID); l.eli(.95, 1.5, .14, .16, 'rgba(60,52,46,.6)'); l.lin([[.18, 1.28], [.2, .85], [.4, .62]], .014, VAO); l.lin([[1.36, 2.08], [1.38, .8], [1.32, .6]], .014, VAO); l.ret(1.12, 1.12, 1.3, 1.16, '#202224'); l.pol([[0, .72], [.2, .74], [.2, .94], [0, .94]], '#dfe5e8', LUZ); l.ret(0, .42, 1.72, .56, FR, FOSCO);
    l.pol([[0, 1.24], [.10, 1.26], [.22, 2.05], [0, 2.08]], VIDRO, VID); l.eli(1.02, .40, .50, .50, FR, FOSCO); l.furo(1.02, .39, .455);
    f.pol([[0, 1.24], [w * .93, 1.28], [w * .86, 2.04], [0, 2.06]], '#0a0b0c', { r: .3, v: .5 }); f.pol([[0, 1.30], [w * .88, 1.34], [w * .82, 1.98], [0, 2.0]], VIDRO, VID); f.lin([[.03, 1.3], [w * .6, 1.36]], .025, '#050505'); f.ret(0, .98, w * .7, 1.14, '#121314', { r: .5, v: .2 }); f.lin([[0, 1.06], [w * .7, 1.06]], .015, '#c9ced1', CROMO); f.pol([[w * .58, .68], [w * .97, .70], [w * .97, .92], [w * .62, .92]], '#c9d0d4', LUZ); f.pol([[w * .61, .71], [w * .95, .73], [w * .95, .89], [w * .64, .89]], '#4d555c', LUZ); f.eli(w * .76, .80, .075, .075, '#eef0ec', LUZ); f.eli(w * .76, .80, .045, .045, '#aeb5b9', LUZ); f.ret(0, .42, w, .62, FR, FOSCO); f.ret(0, .50, .2, .6, '#c9ccca', { r: .5 });
  }
  /* baú do caminhão */
  const b = t('bau:l'); b.fundo('#dcdedc', { r: .45, v: .5 }); for (let s = .02; s < 4.4; s += .55) b.lin([[s, 0], [s, 2.25]], .02, 'rgba(0,0,0,.20)'); b.ret(0, 0, 4.4, .12, '#8d9296', { r: .4, v: .4 }); b.ret(0, 2.15, 4.4, 2.25, '#a3a8ab', { r: .4, v: .4 }); for (let s = .1; s < 4.3; s += .7) { b.ret(s, .14, s + .3, .19, '#a3150f', LUZ); b.ret(s + .3, .14, s + .5, .19, '#e8e8e4', LUZ); } b.grad(0, 1.4, 'rgba(70,60,46,.30)', 'rgba(70,60,46,0)');
  const bt = t('bau:t'); bt.fundo('#d3d6d5', { r: .45, v: .5 }); bt.lin([[0, 0], [0, 2.25]], .03, 'rgba(0,0,0,.6)'); bt.lin([[.18, .1], [.18, 2.15]], .035, '#8b9093', CROMO); bt.lin([[1.05, 0], [1.05, 2.25]], .05, '#8d9296'); bt.ret(.3, .12, 1, .18, '#a3150f', LUZ); bt.grad(0, 1.3, 'rgba(60,52,42,.45)', 'rgba(60,52,42,0)');
  /* rodas: liga leve, chapa (ônibus e caminhão) e raio de moto */
  for (const [nome, tipo] of [['roda', 0], ['rodaP', 1], ['rodaM', 2]]) { const q = t(nome); q.fundo('#141517', { r: .9 }); q.eli(.5, .5, .49, .49, '#1b1c1e', { r: .88 }); q.eli(.5, .5, .43, .43, '#121314', { r: .9 });
    if (tipo === 0) { q.eli(.5, .5, .355, .355, '#5b6165', CROMO); q.eli(.5, .5, .325, .32, '#26292b', { r: .5, v: .3 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .3; for (const d of [-.17, .17]) q.lin([[.5 + Math.cos(a) * .08, .5 + Math.sin(a) * .08], [.5 + Math.cos(a + d) * .335, .5 + Math.sin(a + d) * .335]], .05, '#8e9498', CROMO); } q.eli(.5, .5, .085, .085, '#aab0b4', CROMO); q.eli(.5, .5, .045, .045, '#54595d', CROMO); }
    else if (tipo === 1) { q.eli(.5, .5, .31, .31, '#a9afb2', { r: .4, v: .4 }); q.eli(.5, .5, .25, .25, '#7d8387', { r: .5, v: .3 }); for (let i = 0; i < 8; i++) { const a = i * .7854; q.eli(.5 + Math.cos(a) * .20, .5 + Math.sin(a) * .20, .034, .034, '#1b1c1d'); } q.eli(.5, .5, .12, .12, '#5d6266', CROMO); for (let i = 0; i < 10; i++) { const a = i * .6283; q.eli(.5 + Math.cos(a) * .10, .5 + Math.sin(a) * .10, .012, .012, '#d6d9da'); } }
    else { q.eli(.5, .5, .40, .40, '#22252a', { r: .5, v: .3 }); q.eli(.5, .5, .36, .36, '#0c0d0e', { r: .8 }); for (let i = 0; i < 6; i++) { const a = i * 1.0472; q.lin([[.5, .5], [.5 + Math.cos(a) * .37, .5 + Math.sin(a) * .37]], .04, '#3b4046', CROMO); } q.eli(.5, .5, .13, .13, '#8b9195', CROMO); } }
  const fo = t('fole'); fo.fundo('#26282a', { r: .85 }); for (let s = 0; s < 1; s += .11) { fo.lin([[s, 0], [s, 2.7]], .05, '#0b0c0d'); fo.lin([[s + .05, 0], [s + .05, 2.7]], .02, '#4a4e51'); }
}

/* ---------- carroceria ---------- */
const PRJ = { l: (s, y) => 0 };
for (const c of Object.values(TIPOS)) if (c.topo) { c.nariz = c.topo[2][0]; c.rabo = c.topo[c.topo.length - 3][0]; }   // onde a pintura de lado passa para a de frente e a de trás: a mesma seção para todas as fileiras, e o farol fecha com ele mesmo
function casco(m, A, nome, s0Z, perto) {
  const c = TIPOS[nome], { L, W, H } = c, w = W / 2, Z = s => s0Z + s;
  const U = { l: A.uv(nome + ':l'), c: A.uv(nome + ':c'), f: A.uv(nome + ':f'), t: A.uv(nome + ':t') };
  const uvP = { l: q => U.l(lim(q[2] - s0Z, 0, L), lim(q[1], 0, H)), c: q => U.c(lim(q[2] - s0Z, 0, L), lim(Math.abs(q[0]), .022, w)), f: q => U.f(lim(Math.abs(q[0]), .022, w), lim(q[1], 0, H)), t: q => U.t(lim(Math.abs(q[0]), .022, w), lim(q[1], 0, H)) };
  let ss, sec;
  if (c.bus || c.cam) {
    const b = c.bot, arr = c.cam ? .10 : .13; const pl = s => { const d = Math.min(s, L - s), traseira = s > L / 2, q = c.meio === 'f' && traseira || c.meio === 't' && !traseira ? 1 : lim(d / arr, 0, 1); return w * (1 - .11 * (1 - Math.sqrt(1 - (1 - q) * (1 - q)))); };
    const tp = s => H - .10 * Math.pow(1 - lim(Math.min(s, L - s) / .35, 0, 1), 2);
    ss = perto ? [0, .03, .09, .22, .5, L * .33, L * .66, L - .4, L - .15, L - .05, L] : [0, .1, L - .1, L]; if (c.cam) ss = perto ? [0, .03, .1, .3, 1, L - .06, L] : [0, .1, L];
    const inc = (s, y) => s + (s < .6 && c.meio !== 't' ? Math.max(0, y - 1.15) * (c.cam ? .16 : .07) * (1 - s / .6) : 0);
    sec = s => { const k = pl(s), T = tp(s), P = [[k * .985, b], [k, b + .18], [k, 1.3], [k * .985, 2.0 > T - .4 ? T - .4 : 2.0 + (T - 3.18) * .5 + .55], [k * .965, T - .20], [k * .90, T - .06], [k * .70, T], [0, T]]; return (perto ? P : [P[0], P[2], P[4], P[6], P[7]]).map(q => [q[0], q[1], Z(inc(s, q[1]))]); };
  } else {
    const [a0, a1, a2, a3] = c.cab, bt = [[0, .30], [.12, .22], [L - .15, .24], [L, .36]];
    ss = [...new Set([...c.topo.map(q => q[0]), ...c.larg.map(q => q[0])])]; if (perto) { ss.push(c.e[0], c.e[1], (a0 + a1) / 2, a1 - .06, a1 + .12, (a2 + a3) / 2); ss = [...new Set(ss)]; } else ss = [0, c.topo[2][0], a0, a1, a2, a3, c.topo[c.topo.length - 2][0], L]; ss.sort((a, b) => a - b);
    const g = s => s <= a0 || s >= a3 ? 0 : s < a1 ? (s - a0) / (a1 - a0) : s > a2 ? (a3 - s) / (a3 - a2) : 1;
    sec = s => { let T = tab(c.topo, s); const yS = tab(c.cint, s), k = w * tab(c.larg, s), y0 = tab(bt, s), G = g(s), q = Math.sin(G * 1.5708) * .3 + G * .7; if (s > a0 && s < a1) T += .025 * Math.sin((s - a0) / (a1 - a0) * 3.14159); const gy = yS + .012 + q * (T - .075 - yS - .012), gx = k * (.905 - (c.furgao ? .10 : .165) * q);
      const P = [[k * .93, y0], [k * .985, y0 + (yS - y0) * .30], [k, y0 + (yS - y0) * .62], [k * .985, yS - .075], [k * .945, yS - .012], [gx, gy], [gx * .93, gy + (T - gy) * .50], [gx * .55, gy + (T - gy) * .90], [0, T]]; return (perto ? P : [P[0], P[2], P[4], P[5], P[8]]).map(v => [v[0], v[1], Z(s)]); };
  }
  const S = ss.map(sec);
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < S[0].length - 1; j++) for (const lado of [1, -1]) {
    const q = [S[i][j], S[i][j + 1], S[i + 1][j + 1], S[i + 1][j]].map(v => [v[0] * lado, v[1], v[2]]); const zc = (q[0][2] + q[2][2]) / 2, ref = [0, Math.min(S[i][0][1] + .3, .7), c.bus ? zc : lim(zc, Z(L * .3), Z(L * .7))];
    let n = nor(q[0], q[1], q[2]); const n2 = nor(q[0], q[2], q[3]); n = [n[0] + n2[0], n[1] + n2[1], n[2] + n2[2]]; const ln = Math.hypot(...n) || 1, ax = Math.abs(n[0]) / ln, ay = Math.abs(n[1]) / ln, az = Math.abs(n[2]) / ln;
    let pr = ax > .60 && ax >= az ? 'l' : ay >= az * (c.cam || c.furgao ? 1.25 : .8) ? 'c' : zc < Z(L / 2) ? 'f' : 't'; if (!c.bus && !c.cam) { // a quina do ombro é a divisa das projeções: farol e friso não saem em dente de serra
      const j4 = perto ? 4 : 2, sm = (ss[i] + ss[i + 1]) / 2, dentro = sm > c.cab[0] && sm < c.cab[3];
      if (j >= j4 + 1 && pr === 'l') pr = 'c'; else if (j === j4) pr = dentro ? 'l' : az > ay ? pr : 'c'; else if (j < j4) pr = sm < c.nariz ? 'f' : sm > c.rabo ? 't' : 'l'; }
    m.quad(q[0], q[1], q[2], q[3], ref, uvP[pr]);
  }
  for (const [i, pr] of [[0, 'f'], [S.length - 1, 't']]) { if (c.meio === 'f' && i || c.meio === 't' && !i) { /* boca do fole */ } const P = S[i], y0 = P[0][1]; for (let j = 0; j < P.length - 1; j++) for (const lado of [1, -1]) m.quad([P[j][0] * lado, P[j][1], P[j][2]], [P[j + 1][0] * lado, P[j + 1][1], P[j + 1][2]], [0, P[j + 1][1], P[j + 1][2]], [0, P[j][1], P[j][2]], [0, (y0 + H) / 2, Z(L / 2)], uvP[pr]); }
}
function roda(m, A, x, R, z, larg, seg, tex, lado) {
  const u = A.uv(tex), uvd = q => u(.5 + (q[2] - z) / R * .49, .5 + (q[1] - R) / R * .49), p = (r, i, xx) => { const a = i / seg * 6.28318; return [xx, R + Math.sin(a) * r, z + Math.cos(a) * r]; }, xi = x - lado * larg, ref = [x - lado * larg / 2, R, z], fundo = seg > 10 ? .025 : 0;
  for (let i = 0; i < seg; i++) { m.quad(p(R, i, x - lado * .015), p(R, i + 1, x - lado * .015), p(R, i + 1, xi), p(R, i, xi), ref, A.AM.borracha);
    if (seg > 10) { m.quad(p(R, i, x - lado * .015), p(R, i + 1, x - lado * .015), p(R * .72, i + 1, x), p(R * .72, i, x), ref, uvd); m.quad(p(R * .72, i, x), p(R * .72, i + 1, x), p(R * .60, i + 1, x - lado * fundo), p(R * .60, i, x - lado * fundo), [ref[0], R, z], uvd); m.tri([x - lado * fundo * .4, R, z], p(R * .60, i, x - lado * fundo), p(R * .60, i + 1, x - lado * fundo), ref, uvd); }
    else m.tri([x, R, z], p(R, i, x - lado * .015), p(R, i + 1, x - lado * .015), ref, uvd); }
}
function veiculo(tipo, A, perto) {
  const m = new Malha(), M = A.AM, seg = perto ? 16 : 8, par = (z, R, w, tex, lg = .2) => { for (const s of [1, -1]) roda(m, A, s * (w - .035), R, z, lg, seg, tex, s); };
  if (tipo === 'moto') return moto(m, A, perto);
  if (tipo === 'onibus' || tipo === 'articulado') {
    const partes = tipo === 'onibus' ? [['onibus', 0]] : [['artF', 0], ['artT', 11.2]], LT = tipo === 'onibus' ? 12.6 : 18.5;
    for (const [n, s0] of partes) { const c = TIPOS[n], z0 = -LT / 2 + s0; casco(m, A, n, z0, perto); m.caixa(-1.0, 1.0, .38, 1.2, z0 + .3, z0 + c.L - .3, M.preto, 0, false); for (const e of c.e) par(z0 + e, c.R, c.W / 2, 'rodaP', .3);
      if (perto || true) { m.caixa(-.72, .72, c.H - .03, c.H + .20, z0 + c.L * .40, z0 + c.L * .40 + 1.9, M.branco); }
      if (n !== 'artT') for (const s of [1, -1]) { m.tubo([[s * 1.16, 2.72, z0 + .10, .022], [s * 1.36, 2.70, z0 - .16, .022], [s * 1.40, 2.45, z0 - .20, .022]], 5, M.plast); m.caixa(s * 1.42 - .10, s * 1.42 + .10, 2.02, 2.46, z0 - .25, z0 - .16, M.plast, 0, false); } }
    if (tipo === 'articulado') { const u = A.uv('fole'), z0 = -LT / 2 + 10.35, z1 = -LT / 2 + 11.25; m.caixa(-1.16, 1.16, .42, 3.08, z0, z1, q => u((q[2] - z0) / 1, lim(q[1] - .4, 0, 2.7)), 0, false); }
    return m.geo(38);
  }
  if (tipo === 'caminhao') {
    const LT = 6.3, z0 = -LT / 2; casco(m, A, 'cabine', z0, perto); const bl = A.uv('bau:l'), bt = A.uv('bau:t'), zb = z0 + 1.86, y0 = .98, w = 1.1, H = 2.25, r = [0, y0 + 1, zb + 2.2];
    for (const s of [1, -1]) m.quad([s * w, y0, zb], [s * w, y0 + H, zb], [s * w, y0 + H, zb + 4.4], [s * w, y0, zb + 4.4], r, q => bl(q[2] - zb, q[1] - y0));
    for (const z of [zb, zb + 4.4]) for (const s of [1, -1]) m.quad([0, y0, z], [s * w, y0, z], [s * w, y0 + H, z], [0, y0 + H, z], r, q => bt(Math.abs(q[0]), q[1] - y0));
    m.quad([-w, y0 + H, zb], [w, y0 + H, zb], [w, y0 + H, zb + 4.4], [-w, y0 + H, zb + 4.4], r, M.prata); m.quad([-w, y0, zb], [w, y0, zb], [w, y0, zb + 4.4], [-w, y0, zb + 4.4], r, M.preto);
    m.caixa(-.42, .42, .55, .98, z0 + .5, z0 + LT - .1, M.preto, 0, false); m.caixa(-1.0, 1.0, .46, .60, z0 + LT - .16, z0 + LT - .06, M.cinza, 0, false); for (const s of [1, -1]) { m.caixa(s * .72 - .28, s * .72 + .28, .50, .92, z0 + 2.2, z0 + 3.1, M.plast, 0, false); m.caixa(s * .86 - .12, s * .86 + .12, .66, .78, z0 + LT - .08, z0 + LT - .03, M.verm); m.caixa(s * 1.13 - .07, s * 1.13 + .07, 1.45, 1.86, z0 + .10, z0 + .18, M.plast); }
    m.caixa(-.76, .76, .30, .70, z0 + .3, z0 + 1.6, M.preto, 0, false); par(z0 + 1.02, .39, 1.0, 'rodaP', .24); par(z0 + 4.72, .39, 1.04, 'rodaP', .42); return m.geo(38);
  }
  const c = TIPOS[tipo], z0 = -c.L / 2; casco(m, A, tipo, z0, perto);
  m.caixa(-c.W / 2 + .25, c.W / 2 - .25, .20, .70, z0 + .22, z0 + c.L - .22, M.preto, 0, false); for (const e of c.e) par(z0 + e, c.R, c.W / 2, 'roda');
  const zr = z0 + c.cab[0] + .34, yr = tab(c.cint, c.cab[0] + .3) + .10, w = c.W / 2;
  for (const s of [1, -1]) { if (perto) { m.tubo([[s * (w + .13), yr, zr - .055, .10, .05], [s * (w + .125), yr, zr + .02, .118, .072], [s * (w + .115), yr, zr + .075, .108, .062]], 8, M.pint); m.tubo([[s * (w - .08), yr - .06, zr, .025], [s * (w + .05), yr - .03, zr, .03]], 5, M.plast); } else m.caixa(s * (w + .10) - .10, s * (w + .10) + .10, yr - .06, yr + .06, zr - .05, zr + .06, M.pint); }
  if (perto && !c.furgao && !c.cacamba) m.tubo([[0, tab(c.topo, c.cab[2] - .2) - .01, z0 + c.cab[2] - .28, .03, .015], [0, tab(c.topo, c.cab[2] - .2) + .055, z0 + c.cab[2] - .14, .012, .006]], 5, M.plast);
  return m.geo(75);
}
/* moto de rua com baú e piloto */
function moto(m, A, perto) {
  const M = A.AM, g = perto ? 10 : 5, R = .30, zf = -.64, zt = .62;
  for (const z of [zf, zt]) for (const s of [1, -1]) roda(m, A, s * .055, R, z, .055, perto ? 16 : 8, 'rodaM', s);
  for (const s of [1, -1]) { m.tubo([[s * .09, .30, zf, .022], [s * .09, .98, zf + .27, .026]], perto ? 6 : 4, M.cromo); m.tubo([[s * .10, .30, zt, .025], [s * .10, .42, .15, .03]], perto ? 6 : 4, M.cinza); m.tubo([[s * .06, 1.02, zf + .28, .016], [s * .36, 1.08, zf + .40, .018]], 5, M.plast); if (perto) m.tubo([[s * .30, 1.09, zf + .37, .01], [s * .36, 1.24, zf + .33, .01], [s * .40, 1.25, zf + .33, .05, .03], [s * .44, 1.25, zf + .33, .04, .02]], 5, M.plast); }
  m.tubo([[0, .84, zf + .22, .09, .10], [0, .86, zf + .30, .10, .12]], g, M.branco); m.tubo([[0, .74, -.32, .06, .08], [0, .84, -.22, .15, .12], [0, .84, .02, .15, .10], [0, .78, .14, .09, .06]], g, M.pint); m.tubo([[0, .77, .08, .11, .05], [0, .79, .36, .13, .05], [0, .84, .72, .09, .045]], g, M.preto);
  m.tubo([[0, .62, zf - .04, .05, .015], [0, .63, zf + .10, .06, .015]], 5, M.pint); m.caixa(-.13, .13, .30, .62, -.24, .14, M.cinza, 0, false); m.tubo([[.15, .34, -.1, .03], [.17, .36, .35, .045], [.18, .44, .78, .05]], perto ? 7 : 4, M.cromo); m.caixa(-.06, .06, .70, .76, .74, .80, M.verm, 0, false);
  m.caixa(-.22, .22, .90, 1.26, .50, .90, M.pint, 0, false);
  // piloto
  const s0 = perto ? 9 : 5; m.tubo([[0, .84, .20, .17, .13], [0, 1.02, .14, .165, .12], [0, 1.24, .02, .19, .12], [0, 1.38, -.06, .185, .10], [0, 1.45, -.09, .08, .07]], s0, M.jaq);
  for (const s of [1, -1]) { m.tubo([[s * .10, .88, .14, .09], [s * .20, .80, -.22, .075], [s * .19, .40, -.06, .05], [s * .18, .30, -.04, .045]], s0, M.jeans); m.tubo([[s * .18, .30, .02, .05, .04], [s * .18, .27, -.18, .045, .035]], 5, M.preto); m.tubo([[s * .20, 1.37, -.05, .068], [s * .29, 1.14, -.13, .055], [s * .33, 1.09, -.24, .045]], s0 - 1, M.jaq); }
  m.bola([0, 1.60, -.12], [.128, .145, .155], perto ? 12 : 6, perto ? 8 : 4, M.pint, 0); m.tubo([[0, 1.61, -.26, .10, .045], [0, 1.60, -.215, .118, .066]], perto ? 10 : 5, M.vid); return m.geo(48);
}

/* ---------- pessoas ----------
   regiões: 0 camisa · 1 calça · 2 pele · 3 cabelo/capacete · 4 sapato · 5 bolsa · 6 colete · 7 faixa refletiva · 8 vidro/preto */
const POSES = {
  andaA: { q: [.42, -.30], j: [.10, .42], o: [-.42, .38], c: [.35, .55], inc: .04 },
  andaB: { q: [-.18, .16], j: [.75, .04], o: [.22, -.18], c: [.4, .3], inc: .03 },
  bolsa: { q: [.30, -.26], j: [.06, .34], o: [-.30, .10], c: [.25, 1.25], inc: .03, longo: true, bolsa: true },
  parado: { q: [.04, -.03], j: [.02, .04], o: [.05, -.04], c: [.18, .14], inc: 0, mochila: true },
  celular: { q: [-.02, .10], j: [.02, .20], o: [.42, .02], c: [1.75, .2], inc: .02, cel: true, nuca: .32 },
  vestido: { q: [.02, .06], j: [.02, .10], o: [-.05, .30], c: [.12, 1.4], inc: 0, saia: true, longo: true, bolsa: true },
  obra: { q: [.05, -.04], j: [.03, .05], o: [.55, -.04], c: [1.15, .2], inc: .03, obra: true },
};
function pessoa(nome, perto) {
  const P = POSES[nome], m = new Malha(), g = perto ? 10 : 5, gp = perto ? 8 : 4, sen = Math.sin, cos = Math.cos, pes = [];
  // pernas primeiro (para achar o chão)
  const pern = [1, -1].map((s, i) => { const a = P.q[i], k = P.j[i], h = [s * .080, .90, 0], jo = [s * .092, .90 - .43 * cos(a), -.43 * sen(a)], t = [s * .092, jo[1] - .42 * cos(a - k), jo[2] - .42 * sen(a - k)]; pes.push(t[1]); return [h, jo, t, a - k]; });
  const dy = .075 - Math.min(...pes), Y = p => [p[0], p[1] + dy, p[2]];
  pern.forEach(([h, jo, t, ang], i) => { h = Y(h); jo = Y(jo); t = Y(t); const s = i ? -1 : 1, mei = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k), nu = P.saia;
    if (nu) { m.tubo([[...jo, .055], [...mei(jo, t, .3), .056], [...t, .035]], gp, null, 2); } else { m.tubo([[h[0], h[1] + .05, h[2], .082, .092], [...mei(h, jo, .35), .080, .087], [...jo, .060, .064], [...mei(jo, t, .3), .058, .066], [...mei(jo, t, .96), P.obra ? .058 : .052, .060]], gp, null, 1); if (P.obra && perto) { const a = mei(jo, t, .45), b = mei(jo, t, .56); m.tubo([[...a, .064, .072], [...b, .063, .071]], gp, null, 7); } }
    const el = ang * .8, f = (d, u) => [t[0] + s * d * .12, t[1] - .035 + u - d * -sen(el) * .0 + sen(el) * d, t[2] - d]; m.tubo([[...f(-.075, 0), .030, .036], [...f(-.03, .012), .042, .046], [...f(.08, -.006), .046, .034], [...f(.165, -.016), .038, .022]], perto ? 8 : 4, null, 4); });
  const y0 = dy, I = P.inc, T = (y, x = 0, z = 0) => [x, y + y0, z - (y - .9) * I];
  if (P.saia) m.tubo([[...T(1.04), .135, .10], [...T(.92), .175, .13], [...T(.66), .20, .165], [...T(.50), .215, .18]], g, null, 1);
  const tr = (k, a, b, tag) => m.tubo([[...T(.845), .188 * k, Math.abs(P.q[0]) > .25 ? .168 : .134 * k], [...T(.94), .178 * k, Math.abs(P.q[0]) > .25 ? .138 : .124 * k], [...T(1.06), .145 * k, .102 * k], [...T(1.22), .172 * k, .116 * k], [...T(1.34), .186 * k, .112 * k], [...T(1.415), .160 * k, .090 * k], [...T(1.455), .080 * k, .066 * k]].slice(a, b), g, null, tag);
  tr(P.longo ? .92 : 1, P.saia ? 2 : 0, 7, 0);
  if (P.obra) { tr(1.10, 1, 6, 6); if (perto) { for (const y of [1.0, 1.17]) m.tubo([[...T(y), .19, .132], [...T(y + .05), y > 1.1 ? .197 : .186, .134]], g, null, 7); } }
  m.tubo([[...T(1.42), .055], [...T(1.53), .043, .046]], gp, null, 2);
  const nu = P.nuca || 0, cb = T(1.622, 0, -.012 - nu * .06); m.bola(cb, [.074, .112, .094], perto ? 12 : 6, perto ? 9 : 4, null, 2, 1, 0, .34); if (perto) { m.tubo([[cb[0], cb[1] + .018, cb[2] - .088, .008], [cb[0], cb[1] - .018, cb[2] - .108, .015, .010], [cb[0], cb[1] - .026, cb[2] - .088, .012]], 5, null, 2); for (const s of [1, -1]) { m.caixa(s * .031 - .011, s * .031 + .011, cb[1] + .006, cb[1] + .013, cb[2] - .0915, cb[2] - .08, null, 8); m.caixa(s * .031 - .015, s * .031 + .015, cb[1] + .025, cb[1] + .031, cb[2] - .0925, cb[2] - .08, null, 3); } for (const s of [1, -1]) m.bola([s * .076, cb[1] - .004, cb[2] + .008], [.010, .028, .017], 5, 4, null, 2); }
  if (P.obra) { m.bola([cb[0], cb[1] + .030, cb[2] + .004], [.112, .112, .134], perto ? 12 : 6, perto ? 6 : 3, null, 3, .5); m.tubo([[cb[0], cb[1] + .026, cb[2] - .02, .118, .16], [cb[0], cb[1] + .038, cb[2] - .02, .114, .152]], perto ? 12 : 6, null, 3); }
  else { m.bola([cb[0], cb[1] + .016, cb[2] + .014], [.084, .116, .103], perto ? 14 : 6, perto ? 7 : 3, null, 3, .52, .46); if (P.longo) m.tubo([[cb[0], cb[1] + .03, cb[2] + .045, .070, .055], [cb[0], cb[1] - .09, cb[2] + .062, .076, .046], [cb[0], cb[1] - .23, cb[2] + .080, .062, .032], [cb[0], cb[1] - .30, cb[2] + .085, .03, .015]], gp, null, 3); }
  // braços: ombro -> cotovelo -> punho; manga curta deixa o antebraço de fora
  [1, -1].forEach((s, i) => { const a = P.o[i], c = P.c[i], k = P.longo ? .92 : 1, o = T(1.375, s * .188 * k), e = [o[0] + s * .045, o[1] - .275 * cos(a), o[2] - .275 * sen(a)], p = [e[0] - s * (c > 1 ? .07 : -.005), e[1] - .245 * cos(a + c), e[2] - .245 * sen(a + c)], mei = (u, v, q) => u.map((x, j) => x + (v[j] - x) * q), manga = P.obra ? 1 : .62;
    m.tubo([[o[0] - s * .06, o[1] + .022, o[2], .034, .05], [o[0] - s * .012, o[1] + .020, o[2], .048 * k, .060 * k], [...mei(o, e, .16), .055 * k, .061 * k], [...mei(o, e, manga), .052 * k, .056 * k]], gp, null, 0); if (P.obra) m.tubo([[...e, .050], [...p, .040]], gp, null, 0); else { m.tubo([[...mei(o, e, .55), .041 * k], [...e, .037 * k], [...mei(e, p, .35), .037 * k], [...p, .025 * k]], gp, null, 2); }
    const d = mei(e, p, 1.16), d2 = mei(e, p, 1.38); m.tubo([[...p, .024, .03], [...d, .026, .042], [...d2, .016, .028]], perto ? 6 : 4, null, P.obra ? 8 : 2);
    if (P.cel && i === 0) m.caixa(d2[0] - .035, d2[0] + .035, d2[1] - .02, d2[1] + .12, d2[2] - .012, d2[2] + .0, null, 8, false);
    if (P.bolsa && i === 1) { const bx = s * .27, by = T(.92)[1]; m.tubo([[bx, by + .16, .02, .05, .10], [bx, by + .04, .02, .062, .15], [bx, by - .09, .02, .058, .14]], perto ? 8 : 4, null, 5); if (perto) m.tubo([[bx, by + .15, -.07, .008], [s * .20, T(1.42)[1], -.02, .009], [bx, by + .15, .11, .008]], 4, null, 5); } });
  if (P.mochila) { m.tubo([[0, T(1.02)[1], .175, .125, .06], [0, T(1.10)[1], .185, .145, .085], [0, T(1.30)[1], .175, .135, .075], [0, T(1.41)[1], .15, .09, .045]], g, null, 5); if (perto) for (const s of [1, -1]) m.tubo([[s * .10, T(1.41)[1], .10, .018, .01], [s * .112, T(1.462)[1], -.02, .02, .010], [s * .115, T(1.28)[1], -.118, .02, .008], [s * .13, T(1.06)[1], -.06, .015, .008]], 4, null, 5); }
  return m.geo(60);
}

/* ---------- materiais ---------- */
/* o que a lataria reflete: o céu do ambiente, cortado por uma linha de casas e
   árvores e pelo chão — sem isso a porta refletia céu até o asfalto */
const REFLEXO = `
#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
{ vec3 rw = inverseTransformDirection( reflect( -geometryViewDir, geometryNormal ), viewMatrix ); float az = atan( rw.z, rw.x );
  float hz = .10 + .05 * sin( az * 3. + 1. ) + .035 * sin( az * 7.3 ) + .02 * sin( az * 17. ); float ceu = smoothstep( hz - .03, hz + .05, rw.y ), chao = smoothstep( .0, -.10, rw.y );
  vec3 amb = getIBLRadiance( geometryViewDir, geometryNormal, .10 ); vec3 q = mix( mix( vec3( .20, .20, .17 ), vec3( .16, .16, .165 ), chao ) * ( .35 + dot( amb, vec3( .22 ) ) ), amb, ceu );
  float fr = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 5. ); radiance *= mix( .5, 1., ceu ); vernizV = q * ( .045 + .95 * fr ) * msk.b * uVz; }
#endif
`;
function guardaPatch(m) { const c0 = m.clone; m.clone = function () { const c = c0.call(this); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }; return m; }   // o cinema clona o material: o clone do three.js não leva o onBeforeCompile
function matCarro(A, alta) {
  const m = new THREE.MeshStandardMaterial({ map: A.cor, alphaTest: .5, roughness: 1, metalness: 0 }); m.name = 'carro_pintura';
  m.onBeforeCompile = s => { s.uniforms.tMarca = { value: A.marca }; s.uniforms.uVz = { value: alta ? 1.25 : 1.15 };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMarca; uniform float uVz;')
      .replace('#include <color_fragment>', `vec3 msk = texture2D( tMarca, vMapUv ).rgb; vec3 vernizV = vec3( 0. );
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
diffuseColor.rgb *= mix( vec3( 1. ), vColor, msk.r );
#endif`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( msk.g, .05 );')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + REFLEXO).replace('#include <opaque_fragment>', 'outgoingLight += vernizV;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'vida-carro' + (alta ? 'A' : 'L'); return guardaPatch(m);
}
function matGente() {
  const m = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0 }); m.name = 'roupa';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aR; attribute vec3 iCal, iPel, iCab; varying vec3 vRou, vLoc; varying float vReg;').replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 cam = vec3( .5 );
#ifdef USE_INSTANCING_COLOR
cam = instanceColor;
#endif
vLoc = position; vReg = aR; vRou = aR < .5 ? cam : aR < 1.5 ? iCal : aR < 2.5 ? iPel : aR < 3.5 ? iCab : aR < 4.5 ? mix( vec3( .02 ), vec3( .55 ), step( .62, fract( iPel.x * 91. + iCal.y * 37. ) ) ) : aR < 5.5 ? mix( iCal.brg * .5, vec3( .10, .045, .025 ), step( .5, fract( cam.x * 53. ) ) ) : aR < 6.5 ? vec3( .55, .86, .04 ) : aR < 7.5 ? vec3( .74, .76, .73 ) : vec3( .02 );`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRou, vLoc; varying float vReg;').replace('#include <color_fragment>', `{ float pano = step( vReg, 1.5 ) + step( 5.5, vReg ) * step( vReg, 6.5 ); float d = sin( vLoc.y * 23. + sin( vLoc.x * 37. + vLoc.z * 29. ) * 2.6 ) * sin( vLoc.x * 47. + vLoc.y * 11. + vLoc.z * 53. );
diffuseColor.rgb = vRou * ( 1. + pano * .11 * d ) * mix( .72, 1., smoothstep( .0, .9, vLoc.y ) ); }`); };
  m.customProgramCacheKey = () => 'vida-gente'; return guardaPatch(m);
}

/* ---------- um grupo de instâncias em dois níveis ---------- */
class Grupo {
  constructor(perto, longe, itens, mat, gente) { this.it = itens; this.im = [perto, longe].map(g => { const im = new THREE.InstancedMesh(g, mat, itens.length); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(itens.length * 3), 3); if (gente) for (const k of ['iCal', 'iPel', 'iCab']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(itens.length * 3), 3)); im.castShadow = im.receiveShadow = true; im.userData.vida = true; return im; }); this.gente = gente; this.sig = null; }
  dividir(px, py, pz, r2, forca) {
    let sig = ''; const lados = this.it.map(i => { const d = (i.x - px) ** 2 + (i.y - py) ** 2 + (i.z - pz) ** 2, p = d < (i.perto ? r2 * 1.2 : r2) ? 0 : 1; i.perto = !p; sig += p; return p; }); if (sig === this.sig && !forca) return false; this.sig = sig;
    const n = [0, 0]; this.it.forEach((i, k) => { const l = lados[k], im = this.im[l], j = n[l]++; im.setMatrixAt(j, i.m); im.setColorAt(j, i.cor); if (this.gente) for (const q of ['iCal', 'iPel', 'iCab']) im.geometry.attributes[q].setXYZ(j, i[q].r, i[q].g, i[q].b); });
    this.im.forEach((im, l) => { im.count = n[l]; im.visible = n[l] > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; if (this.gente) for (const q of ['iCal', 'iPel', 'iCab']) im.geometry.attributes[q].needsUpdate = true; im.computeBoundingSphere(); }); return true;
  }
}

/* ---------- quem vai onde ---------- */
const CORES = [['#eceeec', 27], ['#b7bcbf', 21], ['#15171a', 17], ['#54595e', 15], ['#7f868b', 7], ['#8f1512', 6], ['#1b3a6e', 4], ['#6d1f22', 2], ['#8a8274', 1]];
const LANC = { hatch: [3.98, 1.74], sedan: [4.48, 1.79], suv: [4.42, 1.84], pickup: [5.24, 1.86], van: [5.05, 1.96], caminhao: [6.3, 2.2], moto: [1.95, .8], onibus: [12.6, 2.54], articulado: [18.5, 2.54] };
const corDe = (r, L = CORES) => { let t = r * L.reduce((s, c) => s + c[1], 0); for (const c of L) { t -= c[1]; if (t <= 0) return c[0]; } return L[0][0]; };
function frota(carros, onibus) {
  const F = []; let nv = 0, nh = 0;
  const bate = (a, b) => { const R = q => { const z = q.az * Math.PI / 180, d = [Math.sin(z), Math.cos(z)], n = [d[1], -d[0]], [L, W] = LANC[q.t]; return [q.p, d, n, L / 2 + .35, W / 2 + .15]; }, A = R(a), B = R(b), dx = B[0][0] - A[0][0], dy = B[0][1] - A[0][1]; return [A[1], A[2], B[1], B[2]].every(e => { const pr = q => q[3] * Math.abs(q[1][0] * e[0] + q[1][1] * e[1]) + q[4] * Math.abs(q[2][0] * e[0] + q[2][1] * e[1]); return Math.abs(dx * e[0] + dy * e[1]) < pr(A) + pr(B); }); };
  onibus.forEach((o, i) => { if (o && o.p) F.push({ p: o.p, az: o.az || 0, pitch: o.pitch || 0, t: i === 2 ? 'articulado' : 'onibus', cor: ['#1c62ae', '#2f9fd0', '#1c62ae', '#7d1f3a'][i % 4] }); });
  const nb = F.length;
  carros.forEach((c, i) => { if (!c || !c.p) return; const r = aleat(i * 131 + 7); let t = LANC[c.tipo] ? c.tipo : 'sedan'; if (t === 'van' && ++nv % 3 === 2) t = 'caminhao'; if (t === 'hatch' && ++nh % 5 === 3) t = 'moto';
    const q = { p: c.p, az: c.az || 0, pitch: c.pitch || 0, t, cor: t === 'caminhao' ? '#e9ebe9' : t === 'van' ? corDe(r(), [['#eceeec', 7], ['#b7bcbf', 2], ['#54595e', 1]]) : t === 'moto' ? corDe(r(), [['#a3150f', 4], ['#15171a', 4], ['#1b3a6e', 2]]) : corDe(r()) };
    if (F.some(o => bate(o, q))) { if (t === 'moto') return; q.t = 'moto'; q.cor = '#a3150f'; if (F.some(o => bate(o, q))) return; } F.push(q); });
  F.tirados = nb + carros.length - F.length; return F;
}
const PELE = ['#c99473', '#a8714f', '#8a583c', '#5f3a28', '#d8a98a', '#432a1e'], CABELO = ['#120d0b', '#17100d', '#0e0b0a', '#1d1410', '#2e1d14', '#0c0b0b', '#4a2f1c', '#77706a'], CAMISA = ['#e4e2dc', '#23262b', '#8c1f22', '#2a4470', '#5d6b52', '#c08a2e', '#3f7f8c', '#d8cfc0', '#6b4a68', '#9aa3a8', '#b5533c'], CALCA = ['#26344e', '#1a1c20', '#33425c', '#4a4238', '#54585c', '#1f2a40'], CAPAC = ['#e8e8e2', '#1f55a8', '#1f7a43', '#d9a514'];

export function criarVida({ carros = [], onibus = [], pessoas = [], obstaculos = [], abrigos = [], V, alta, renderer, altura }) {
  const cx = new THREE.Object3D(), aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), alta ? 8 : 4), A = atlas(alta, aniso), MC = matCarro(A, alta), MG = matGente();
  const cor = h => new THREE.Color(h), rad = Math.PI / 180, grupos = [], F = frota(carros, onibus), porT = new Map();
  const mat = (p, az, pitch, e = 1) => { cx.position.copy(V(p[0], p[1], p[2])); cx.rotation.set((pitch || 0) * rad, -(az || 0) * rad, 0, 'YXZ'); cx.scale.setScalar(e); cx.updateMatrix(); return cx.matrix.clone(); };
  const veic = F.map(c => { const v = V(c.p[0], c.p[1], c.p[2]); const q = { m: mat(c.p, c.az, c.pitch), x: v.x, y: v.y, z: v.z, cor: cor(c.cor), t: c.t, p: c.p, az: c.az, pitch: c.pitch }; if (!porT.has(c.t)) porT.set(c.t, []); porT.get(c.t).push(q); return q; });
  for (const [t, L] of porT) grupos.push(Object.assign(new Grupo(veiculo(t, A, true), veiculo(t, A, false), L, MC), { raio: t === 'onibus' || t === 'articulado' ? 95 : 62 }));

  /* pessoas: afasta de poste, placa, coluna e das outras; quem não cabe não entra */
  const obs = [...obstaculos.map(o => [o[0], o[1], o[2] || .45]), ...abrigos.flatMap(a => a && Array.isArray(a.p) ? a.p.map(q => [q[0], q[1], .5]) : [])], pes = [];
  pessoas.forEach((q, i) => { if (!q || !q.p) return; const r = aleat(i * 977 + 3); let [x, y, z] = q.p; const x0 = x, y0 = y;
    for (let v = 0; v < 12; v++) { let ruim = null, d = 0; for (const o of [...obs, ...pes.map(p => [p.p[0], p.p[1], .62])]) { d = Math.hypot(x - o[0], y - o[1]); if (d < o[2]) { ruim = o; break; } } if (!ruim) break; const a = d > .02 ? Math.atan2(y - ruim[1], x - ruim[0]) : r() * 6.28; x = ruim[0] + Math.cos(a + .25) * (ruim[2] + .04); y = ruim[1] + Math.sin(a + .25) * (ruim[2] + .04); if (v === 11) return; }
    if (x !== x0 || y !== y0) { const h0 = altura && altura(x0, y0), h1 = altura && altura(x, y); if (h0 != null && h1 != null && Math.abs(h1 - h0) < .3) z += h1 - h0; }
    // na beira da guia com o ônibus encostado: dá um passo para dentro da calçada, na cota de quem já está nela
    for (const c of F) { if (c.t !== 'onibus' && c.t !== 'articulado') continue; const a = c.az * rad, dx = x - c.p[0], dy = y - c.p[1], l = dx * Math.cos(a) - dy * Math.sin(a), lmin = LANC[c.t][1] / 2 + 1.45; if (Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) > LANC[c.t][0] / 2 + 2 || Math.abs(l) >= lmin) continue;
      const e = Math.sign(l) * lmin - l; x += Math.cos(a) * e; y -= Math.sin(a) * e; const viz = pes.filter(p => Math.hypot(p.p[0] - x, p.p[1] - y) < 9); if (viz.length) z = Math.max(z, ...viz.map(p => p.p[2] - .02)); }
    if (F.some(c => { const a = c.az * rad, dx = x - c.p[0], dy = y - c.p[1], [L, W] = LANC[c.t]; return Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < L / 2 + .3 && Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < W / 2 + .3; })) return;
    const noPonto = abrigos.some(a => a && a.p && Math.hypot(a.p[0][0] - x, a.p[0][1] - y) < 9); let pose = noPonto ? ['parado', 'celular', 'vestido', 'bolsa'][i % 4 === 3 ? (i % 8 === 3 ? 3 : 1) : i % 4] : ['andaA', 'bolsa', 'andaB', 'andaA'][i % 4];
    let h = lim(q.h || 1.7, 1.5, 1.88), obra = false; if (!noPonto && i % 9 === 4) { pose = 'obra'; obra = true; }
    const crianca = !obra && i % 8 === 6; if (crianca) { h = 1.05 + r() * .22; if (pose === 'bolsa' || pose === 'vestido') pose = noPonto ? 'parado' : 'andaA'; }
    pes.push({ p: [x, y, z], az: q.az || 0, h, pose, crianca, obra, iCal: cor(obra ? '#565b5f' : CALCA[r() * CALCA.length | 0]), cor: cor(obra ? '#565b5f' : CAMISA[(i * 5 + (r() * 3 | 0)) % CAMISA.length]), iPel: cor(PELE[r() * PELE.length | 0]), iCab: cor(obra ? CAPAC[i % CAPAC.length] : CABELO[r() * (CABELO.length - (crianca ? 1 : 0)) | 0]) }); });
  const porP = new Map(); for (const p of pes) { const v = V(...p.p); p.x = v.x; p.y = v.y; p.z = v.z; p.m = mat(p.p, p.az, 0, p.h / 1.75); if (!porP.has(p.pose)) porP.set(p.pose, []); porP.get(p.pose).push(p); }
  for (const [n, L] of porP) grupos.push(Object.assign(new Grupo(pessoa(n, true), pessoa(n, false), L, MG, true), { raio: 34 }));

  /* sombra de contato: um retângulo macio debaixo de cada um, uma chamada só */
  const cs = document.createElement('canvas'); cs.width = cs.height = 64; { const g = cs.getContext('2d'), I = g.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const u = Math.abs(i - 31.5) / 32, v = Math.abs(j - 31.5) / 32, f = lim((1 - u) / .55, 0, 1) * lim((1 - v) / .30, 0, 1), s = f * f * (3 - 2 * f); I.data.set([4, 5, 7, 165 * s], (j * 64 + i) * 4); } g.putImageData(I, 0, 0); }
  const tx = new THREE.CanvasTexture(cs); tx.colorSpace = THREE.SRGBColorSpace; const gs = new THREE.PlaneGeometry(1, 1); gs.rotateX(-Math.PI / 2);
  const ms = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); ms.name = 'sombra_contato';
  const todos = [...veic.map(q => ({ q, L: LANC[q.t][0] * 1.10, W: LANC[q.t][1] * 1.34 })), ...pes.map(q => ({ q, L: .52, W: .46 }))], so = new THREE.InstancedMesh(gs, ms, todos.length); so.renderOrder = 2; so.userData.vida = so.userData.noAO = true;
  const chao = (o, k) => { cx.matrix.copy(o.q.m); cx.matrix.decompose(cx.position, cx.quaternion, cx.scale); cx.position.y += .035; cx.scale.set(o.W, 1, o.L); cx.updateMatrix(); so.setMatrixAt(k, cx.matrix); }; todos.forEach(chao); so.computeBoundingSphere(); so.raycast = () => { };
  const malhas = [so, ...grupos.flatMap(g => g.im)];
  let ult = null;
  /* antes de cada quadro: quem está perto ganha a malha cheia. Só refaz quando a câmera andou */
  function dividir(cam) { const k = Math.tan(cam.fov * rad / 2) / .45, p = cam.position; if (ult && Math.abs(ult[3] - k) < .02 && (ult[0] - p.x) ** 2 + (ult[1] - p.y) ** 2 + (ult[2] - p.z) ** 2 < 4) return; ult = [p.x, p.y, p.z, k]; for (const g of grupos) { const r = g.raio / Math.max(k, .15) * (alta ? 1.6 : 1); g.dividir(p.x, p.y, p.z, r * r, andando && !g.gente); } }
  for (const g of grupos) g.dividir(1e9, 1e9, 1e9, 1, true);

  /* TRÂNSITO ANDANDO — só durante a apresentação (o visor parado não gasta quadro).
     O caminho sai das próprias posições do index: os carros de uma faixa vêm em
     fila, e a curva que passa por eles, no rumo e na rampa de cada um, é a faixa.
     Todos na mesma velocidade: ninguém encosta em ninguém. A sombra do sol é
     parada, então quem anda leva só a sombra de contato. */
  const filas = [], mede = f => { let s = 0; f.S = f.map((q, k) => k ? s += Math.hypot(q.x - f[k - 1].x, q.z - f[k - 1].z) : 0); f.tam = s; };
  { const vira = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), rel = (a, b) => { const z = a.az * rad, dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1]; return [dx * Math.sin(z) + dy * Math.cos(z), dx * Math.cos(z) - dy * Math.sin(z)]; };
    const nb = F.filter(c => c.t === 'onibus' || c.t === 'articulado').length; const usado = new Set();
    for (const L of [veic.slice(nb), veic.slice(nb).reverse()]) { let fila = []; const fecha = () => { if (fila.length > 3) { filas.push(fila); fila.forEach(q => usado.add(q)); } fila = []; };   // um sentido vem no index da entrada para a saída, o outro ao contrário
      for (const v of L) { if (usado.has(v)) continue; const u = fila[fila.length - 1]; if (u) { const [a, l] = rel(u, v); if (!(a > 4 && a < 95 && Math.abs(l) < a * .42 + .6 && vira(u.az, v.az) < 50)) fecha(); } fila.push(v); } fecha(); }
    filas.forEach(mede); }
  const noCaminho = (f, s) => { let k = 1; while (k < f.length - 1 && f.S[k] < s) k++; const a = f[k - 1], b = f[k], h = f.S[k] - f.S[k - 1], t = lim((s - f.S[k - 1]) / h, 0, 1), t2 = t * t, t3 = t2 * t, d = q => [Math.sin(q.az * rad) * h, Math.cos(q.az * rad) * h, Math.tan(q.pitch * rad) * h], A0 = d(a), B0 = d(b), p = [], v = [];
    for (let j = 0; j < 3; j++) { p[j] = (2 * t3 - 3 * t2 + 1) * a.p[j] + (t3 - 2 * t2 + t) * A0[j] + (3 * t2 - 2 * t3) * b.p[j] + (t3 - t2) * B0[j]; v[j] = (6 * t2 - 6 * t) * (a.p[j] - b.p[j]) + (3 * t2 - 4 * t + 1) * A0[j] + (3 * t2 - 2 * t) * B0[j]; }
    return [p, Math.atan2(v[0], v[1]) / rad, Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad]; };
  // fila que cruza outra (a rotatória) perde a ponta até deixar de cruzar
  { const pontos = f => { const P = []; for (let s = 0; s <= f.tam; s += 2) P.push([...noCaminho(f, s)[0], s]); return P; }, fica = [];
    for (const f of [...filas].sort((a, b) => b.tam - a.tam)) { let P; while (f.length > 3) { P = pontos(f); const c = P.find(p => fica.some(g => g.P.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5))); if (!c) break; if (c[3] < f.tam / 2) f.shift(); else f.pop(); mede(f); } if (f.length > 3) { f.P = P; fica.push(f); } } filas.splice(0, 9e9, ...fica); }
  // quem anda em cada fila: os carros dela e o ônibus que estava parado ao lado (ele sai da baia e pega a faixa; a faixa não entra na baia)
  for (const f of filas) f.anda = f.map((q, k) => [q, f.S[k]]);
  for (const b of veic) { if (b.t !== 'onibus' && b.t !== 'articulado') continue; let m = null; for (const f of filas) for (const q of f.P) { const d = Math.hypot(q[0] - b.p[0], q[1] - b.p[1]); if (d < 4.2 && (!m || d < m[0])) m = [d, f, q[3]]; }
    if (m) { m[1].anda = m[1].anda.filter(([q, s]) => Math.abs(s - m[2]) > (LANC[q.t][0] + LANC[b.t][0]) / 2 + 2); m[1].anda.push([b, m[2]]); } }
  // carro parado no caminho dos que andam sai de cena durante o filme
  const nafila = new Set(filas.flatMap(f => f.anda.map(a => a[0]))), some = []; for (const f of filas) for (let s = 0; s <= f.tam; s += 3) { const [p] = noCaminho(f, s); for (const q of veic) if (!nafila.has(q) && !some.includes(q) && Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1.6 + LANC[q.t][0] / 2) some.push(q); }
  let andando = false;
  const poe = (q, m) => { q.m = m; const e = m.elements; q.x = e[12]; q.y = e[13]; q.z = e[14]; };
  const sombraSol = sim => grupos.forEach(g => { if (!g.gente) g.im.forEach(im => { im.castShadow = sim; }); });
  function andar(t) { const comeca = !andando; if (comeca) { andando = true; for (const q of veic) q.m0 = q.m; for (const q of some) poe(q, mat(q.p, 0, 0, .001)); sombraSol(false); } const vel = 9.5;
    for (const f of filas) { const T = f.tam + 26; f.anda.forEach(([q, s0]) => { const s = (s0 + vel * t) % T, e = lim(Math.min(s, f.tam - s) / 5, 0, 1), [p, az, pt] = noCaminho(f, Math.min(s, f.tam)); poe(q, mat(p, az, pt, Math.max(e, .001))); }); }
    todos.forEach((o, k) => { if (k < veic.length) chao(o, k); }); so.instanceMatrix.needsUpdate = true; ult = null; return comeca; }
  function parar() { if (!andando) return; andando = false; for (const q of veic) poe(q, q.m0); sombraSol(true); todos.forEach(chao); so.instanceMatrix.needsUpdate = true; ult = null; for (const g of grupos) g.sig = null; }
  return { malhas, dividir, andar, parar, filas, some, veic, pes, grupos, so, atlas: A, info: { veiculos: F.length, tirados: F.tirados, pessoas: pes.length } };
}
