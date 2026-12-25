/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* MOBILIÁRIO — postes, placas, semáforos, abrigos, gradil e peças de drenagem à vista.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   · A POSIÇÃO, o azimute, a quantidade e a medida escrita vêm do índice e não são
     mexidos aqui. O que o índice não diz (altura do poste, arranjo de várias placas
     no mesmo suporte, fiação, transformador, valor da velocidade) sai na ficha como
     "adotado", "ilustrativo" ou "não consta" — e a placa cujo desenho não se conhece
     sai em branco, com a cor da família dela: mensagem não se inventa.
   · POUCOS MATERIAIS: a cor da peça vai no vértice. Tudo o que é parado usa cinco
     materiais (peça, metal, placa, foco, vidro) e passa pelo consolidar() do visor;
     o que se repete igual (poste) é instanciado.
   · As artes das placas, os focos e os painéis moram numa imagem só (o atlas),
     desenhada aqui — nada disso é baixado. */

const MESMO = { 'ED-': 'branca', 'AEP': 'amarela', 'AE-': 'amarela', 'MP-': 'amarela', 'IS-': 'azul', 'O-': 'branca' };
// nome do Manual Brasileiro de Sinalização de Trânsito, para o código que o índice trouxe sem descrição
const NOMES = { 'A-21d': 'Alargamento de pista à esquerda' };
const PRETO = '#141414', VERM = '#bd0a18', AMAR = '#f5a800', AZUL = '#1b4f9c', BRAN = '#f4f4f1';

/* ---------- o atlas: 8 × 5 casas; cada desenho em unidades de 0 a 100 ---------- */
const COLS = 8, LINS = 5;
function desenhos() {
  const D = {};
  const tr = (g, pts, w, cor, fecha) => { g.strokeStyle = cor; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (fecha) g.closePath(); g.stroke(); };
  const pol = (g, pts, cor) => { g.fillStyle = cor; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
  const disco = (g, x, y, r, cor) => { g.fillStyle = cor; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const aro = (g, x, y, r, w, cor) => { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  const txt = (g, s, x, y, sz, cor, peso = 700) => { g.fillStyle = cor; g.font = `${peso} ${sz}px "Space Grotesk", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const rr = (g, x, y, w, h, r, cor) => { g.fillStyle = cor; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  // regulamentação: fundo branco, orla vermelha, símbolo preto; a proibição leva a tarja POR CIMA
  const reg = (f, tarja) => g => { g.fillStyle = VERM; g.fillRect(0, 0, 100, 100); disco(g, 50, 50, 39.5, BRAN); g.save(); f(g); g.restore(); if (tarja) { g.save(); g.beginPath(); g.arc(50, 50, 42, 0, 7); g.clip(); tr(g, [[18, 18], [82, 82]], 8.5, VERM); g.restore(); } };
  // advertência: quadrado amarelo de pé, com a orla preta recuada
  const adv = f => g => { g.fillStyle = AMAR; g.fillRect(0, 0, 100, 100); tr(g, [[50, 5], [95, 50], [50, 95], [5, 50]], 2.6, PRETO, true); g.save(); f(g); g.restore(); };
  const seta = (g, x0, y0, x1, y1, w = 8, c = 11) => { const a = Math.atan2(y1 - y0, x1 - x0), ux = Math.cos(a), uy = Math.sin(a), bx = x1 - ux * c * 1.35, by = y1 - uy * c * 1.35; tr(g, [[x0, y0], [bx + ux, by + uy]], w, PRETO); pol(g, [[x1, y1], [bx - uy * c, by + ux * c], [bx + uy * c, by - ux * c]], PRETO); };
  const bici = (g, x, y, k, cor = PRETO) => { g.save(); g.translate(x, y); g.scale(k, k); aro(g, -17, 8, 11, 2.7, cor); aro(g, 17, 8, 11, 2.7, cor);
    tr(g, [[-17, 8], [-9, -8], [11, -8], [-2, 8], [-17, 8]], 2.9, cor); tr(g, [[-2, 8], [-11, -13]], 2.9, cor); tr(g, [[17, 8], [9, -14], [16, -16]], 2.9, cor); tr(g, [[-16, -13.5], [-6, -13.5]], 3.4, cor); disco(g, -2, 8, 3, cor); g.restore(); };
  const onibus = (g, x, y, k, cor = PRETO, vao = BRAN) => { g.save(); g.translate(x, y); g.scale(k, k); rr(g, -28, -15, 56, 26, 4, cor); for (let i = 0; i < 5; i++) rr(g, -25 + i * 8.6, -11, 7.2, 8.5, 1, vao); rr(g, 18.4, -11, 6.8, 17, 1, vao); for (const wx of [-16, 11]) { disco(g, wx, 11, 6.4, vao); disco(g, wx, 11, 5, cor); disco(g, wx, 11, 1.8, vao); } g.restore(); };
  const gente = (g, x, y, k, passo = 1) => { g.save(); g.translate(x, y); g.scale(k * passo, k); disco(g, 1, -19, 4.6, PRETO); pol(g, [[-4, -13], [5, -13], [6, 3], [-4, 3]], PRETO); tr(g, [[-3, -11], [-10, -2]], 3.2, PRETO); tr(g, [[4, -11], [11, -3]], 3.2, PRETO); tr(g, [[-1, 2], [-8, 18]], 4, PRETO); tr(g, [[3, 2], [6, 10], [10, 18]], 4, PRETO); g.restore(); };
  const listras = (g, y, h = 9, n = 5, x0 = 27, w = 46) => { const p = w / (n * 2 - 1); for (let i = 0; i < n; i++) { g.fillStyle = PRETO; g.fillRect(x0 + i * 2 * p, y, p, h); } };

  D['R-1'] = g => { g.fillStyle = BRAN; g.fillRect(0, 0, 100, 100); const o = r => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + i * Math.PI / 4; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; }); pol(g, o(47), VERM); txt(g, 'PARE', 50, 52, 31, '#fff'); };
  D['R-3'] = reg(g => seta(g, 50, 78, 50, 20, 9, 13), true);
  D['R-4a'] = reg(g => { g.strokeStyle = PRETO; g.lineWidth = 8.5; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(62, 77); g.lineTo(62, 50); g.quadraticCurveTo(62, 41, 53, 41); g.lineTo(38, 41); g.stroke(); pol(g, [[22, 41], [40, 28], [40, 54]], PRETO); }, true);
  D['R-5a'] = reg(g => { g.strokeStyle = PRETO; g.lineWidth = 8.5; g.beginPath(); g.moveTo(66, 76); g.lineTo(66, 44); g.arc(52, 44, 14, 0, Math.PI, true); g.lineTo(38, 55); g.stroke(); pol(g, [[38, 74], [25, 54], [51, 54]], PRETO); }, true);
  D['R-6a'] = reg(g => txt(g, 'E', 50, 53, 58, PRETO), true);
  D['R-19'] = reg(g => txt(g, 'km/h', 50, 70, 14, PRETO));   // o índice não traz a velocidade: o número fica em branco (e a ficha diz)
  D['R-24a'] = reg(g => seta(g, 21, 50, 79, 50, 10, 15));
  D['R-28'] = reg(g => { seta(g, 37, 76, 37, 24, 8, 11); seta(g, 63, 24, 63, 76, 8, 11); });
  D['R-34'] = reg(g => bici(g, 50, 52, 1.12));
  D['R-34t'] = D['R-34'];
  D['A-14'] = adv(g => { rr(g, 38, 20, 24, 60, 4, PRETO); disco(g, 50, 32, 7.4, '#dc1f26'); disco(g, 50, 50, 7.4, '#ffb000'); disco(g, 50, 68, 7.4, '#1f9e4b'); });
  D['A-21d'] = adv(g => { tr(g, [[63, 78], [63, 24]], 6, PRETO); tr(g, [[47, 78], [47, 60], [33, 44], [33, 34]], 6, PRETO); });
  D['A-30b'] = adv(g => { bici(g, 50, 42, .92); listras(g, 63, 10); });
  D['A-33a'] = adv(g => { gente(g, 39, 52, 1.05); gente(g, 60, 56, .85); });
  D['A-33b'] = adv(g => { gente(g, 40, 44, .86); gente(g, 59, 47, .7); listras(g, 65, 9); });
  const quadro = (fundo, borda) => g => { g.fillStyle = fundo; g.fillRect(0, 0, 100, 100); g.strokeStyle = borda; g.lineWidth = 2; g.beginPath(); g.roundRect(4, 4, 92, 92, 5); g.stroke(); };
  const semArte = (fundo, cor) => { const f = quadro(fundo, cor); return g => { f(g); ['arte não', 'consta na', 'prancha'].forEach((s, i) => txt(g, s, 50, 36 + i * 15, 12.5, cor, 500)); }; };   // vazia, parecia placa por acabar: diz por que está sem desenho
  D.branca = semArte('#d3d5d1', '#70767a'); D.amarela = semArte(AMAR, '#5d4708'); D.azul = semArte(AZUL, '#c3d2e8');
  // 2,00 × 1,00 m: o quadro branco com o R-32 no meio (ocupa duas casas)
  D.faixaBus = { larg: 2, f: g => { g.fillStyle = BRAN; g.fillRect(0, 0, 200, 100); g.strokeStyle = PRETO; g.lineWidth = 1.8; g.beginPath(); g.roundRect(3.5, 3.5, 193, 93, 6); g.stroke(); disco(g, 100, 50, 41, VERM); disco(g, 100, 50, 34, BRAN); onibus(g, 100, 51, .98); } };
  // focos: LED aceso (pontos claros, miolo quente) e apagado (lente fosca, quase preta)
  const led = (cor, claro, aceso, masc) => g => { g.fillStyle = '#060707'; g.fillRect(0, 0, 100, 100); if (!aceso) { const q = g.createRadialGradient(38, 34, 4, 50, 50, 50); q.addColorStop(0, cor); q.addColorStop(1, '#070808'); g.fillStyle = q; g.beginPath(); g.arc(50, 50, 47, 0, 7); g.fill(); return; }
    if (!masc) { const q = g.createRadialGradient(50, 50, 5, 50, 50, 49); q.addColorStop(0, claro); q.addColorStop(.7, cor); q.addColorStop(1, cor); g.fillStyle = q; g.beginPath(); g.arc(50, 50, 48, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.20)'; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { g.beginPath(); g.arc(4 + i * 8.4, 4 + j * 8.4, 1.5, 0, 7); g.fill(); } } else masc(g, cor); };
  const boneco = (anda) => (g, cor) => { g.save(); g.translate(50, 54); g.scale(1.75, 1.75); disco(g, 0, -18, 4.4, cor); if (anda) { pol(g, [[-4, -12], [4, -12], [5, 3], [-3, 3]], cor); tr(g, [[-3, -10], [-9, -1]], 3, cor); tr(g, [[3, -10], [10, -4]], 3, cor); tr(g, [[-1, 2], [-8, 17]], 4, cor); tr(g, [[2, 2], [9, 17]], 4, cor); } else { rr(g, -6, -12, 12, 16, 2, cor); tr(g, [[-7, -10], [-7, 3]], 2.8, cor); tr(g, [[7, -10], [7, 3]], 2.8, cor); tr(g, [[-3, 3], [-3, 18]], 4.4, cor); tr(g, [[3, 3], [3, 18]], 4.4, cor); } g.restore(); };
  D.f_verm = led('#f51408', '#ff7a55', true); D.f_verm0 = led('#4a1210', '', false); D.f_amar0 = led('#4f3608', '', false); D.f_verd = led('#00c46a', '#7dffc0', true); D.f_verd0 = led('#0c3f2c', '', false);
  D.p_verm = led('#ff3a22', '', true, boneco(false)); D.p_verd = led('#19ee92', '', true, boneco(true));
  // painéis sem mensagem: pictograma e linhas neutras
  D.totem = g => { const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, '#27323a'); q.addColorStop(1, '#161d22'); g.fillStyle = q; g.fillRect(0, 0, 100, 100); g.fillStyle = '#1d5fae'; g.fillRect(0, 0, 100, 19); g.save(); g.translate(50, 9.5); g.scale(1.25, .255); onibus(g, 0, 1, 1.1, '#fff', '#1d5fae'); g.restore();
    g.fillStyle = '#eef0ee'; g.fillRect(10, 27, 80, 34); g.fillStyle = '#9aa7af'; for (let i = 0; i < 6; i++) g.fillRect(27, 31 + i * 4.8, [52, 44, 56, 38, 50, 46][i], 1.1); ['#d2342d', '#1d5fae', '#2c9950', '#e39a16', '#7a4d9e', '#1d8f9c'].forEach((c, i) => { g.fillStyle = c; g.fillRect(14, 30 + i * 4.8, 9, 2.8); }); };
  D.mupi = g => { const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, '#bfe0ee'); q.addColorStop(.55, '#eef5f1'); q.addColorStop(.56, '#6d9a55'); q.addColorStop(1, '#3c6a3a'); g.fillStyle = q; g.fillRect(0, 0, 100, 100); g.fillStyle = '#2f5b34'; [[14, 14], [34, 20], [58, 13], [80, 19]].forEach(([x, r]) => { g.beginPath(); g.ellipse(x, 52, r * .8, r * .62, 0, 0, 7); g.fill(); }); g.fillStyle = '#d8dcd9'; g.beginPath(); g.moveTo(46, 56); g.lineTo(54, 56); g.lineTo(88, 100); g.lineTo(12, 100); g.fill(); };
  D.botao = g => { g.fillStyle = '#f2b705'; g.fillRect(0, 0, 100, 100); disco(g, 50, 66, 21, '#22272a'); disco(g, 50, 66, 15, '#c9ced1'); g.save(); g.translate(50, 27); gente(g, 0, 2, .95); g.restore(); };
  return D;
}

function fazAtlas(THREE, C) {
  const c = document.createElement('canvas'); c.width = COLS * C; c.height = LINS * C; const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, c.width, c.height);
  const uv = {}; let i = 0;
  for (const [k, d] of Object.entries(desenhos())) { const L = d.larg || 1, f = d.f || d; if (i % COLS + L > COLS) i += COLS - i % COLS; const x = i % COLS, y = i / COLS | 0; i += L;
    g.save(); g.beginPath(); g.rect(x * C, y * C, L * C, C); g.clip(); g.translate(x * C, y * C); g.scale(C / 100, C / 100); f(g); g.restore();
    const m = 1.5 / C; uv[k] = [(x + m) / COLS, 1 - (y + 1 - m) / LINS, (x + L - m) / COLS, 1 - (y + m) / LINS]; }
  if (i > COLS * LINS) console.warn('Mobiliário: o atlas não coube');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, uv };
}

/* peça chata rente ao pavimento (tampão, grelha): o piso é inclinado e a cobria em parte. O vértice anda alguns
   centímetros em direção ao olho, pela linha de visada: na tela não sai do lugar, e a cota dela não muda. */
export function aFrente(m, d) {
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    mvPosition.xyz *= 1. - min(.5, ${d.toFixed(3)} / max(length(mvPosition.xyz), .01) * (1. + length(mvPosition.xyz) * .02)); gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => 'frente' + d; return m;
}

/* ---------- textura das peças de drenagem que vêm nos trechos ---------- */
function ruido(g, w, h, n, cores, a) { let s = 7; const r = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x6D2B79F5 | 0, (s >>> 0) / 4294967296); g.globalAlpha = a; for (let i = 0; i < n; i++) { g.fillStyle = cores[i % cores.length]; const q = .5 + r() * 2; g.fillRect(r() * w, r() * h, q, q); } g.globalAlpha = 1; }
export function materiaisBoca({ THREE }) {
  const tx = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  // grelha de ferro fundido, 0,82 × 0,42 m: quadro, barras ao longo da sarjeta e duas travessas
  const tG = tx(512, 256, (g, w, h) => { g.fillStyle = '#5a5049'; g.fillRect(0, 0, w, h); ruido(g, w, h, 5000, ['#3c3531', '#7d6a5b', '#6b4c38'], .5); g.fillStyle = '#050505'; for (let i = 0; i < 13; i++) for (const [x0, l] of [[26, 144], [184, 144], [342, 144]]) { g.beginPath(); g.roundRect(x0, 20 + i * 17, l, 9.5, 4); g.fill(); g.fillStyle = 'rgba(214,203,190,.42)'; g.fillRect(x0 + 2, 30.5 + i * 17, l - 4, 1.6); g.fillStyle = '#050505'; } g.strokeStyle = '#191614'; g.lineWidth = 9; g.strokeRect(2, 2, w - 4, h - 4); g.strokeStyle = 'rgba(205,190,175,.5)'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18); });
  // tampa de concreto da boca de lobo, 1,10 × 0,70 m: junta em volta, cantoneira e dois furos de içar
  const tT = tx(512, 320, (g, w, h) => { g.fillStyle = '#b4b1a7'; g.fillRect(0, 0, w, h); ruido(g, w, h, 16000, ['#8f8c83', '#cbc8be', '#76736b', '#a5a299'], .5); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(60,54,44,.22)'); q.addColorStop(.25, 'rgba(60,54,44,0)'); q.addColorStop(.8, 'rgba(60,54,44,0)'); q.addColorStop(1, 'rgba(60,54,44,.28)'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = '#4c4943'; g.lineWidth = 9; g.strokeRect(2, 2, w - 4, h - 4); g.strokeStyle = 'rgba(238,235,225,.55)'; g.lineWidth = 3; g.strokeRect(9, 9, w - 18, h - 18);
    for (const x of [w * .22, w * .78]) { g.fillStyle = '#1b1a18'; g.beginPath(); g.roundRect(x - 20, h / 2 - 8, 40, 16, 8); g.fill(); g.strokeStyle = '#7b5a42'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 17, h / 2); g.lineTo(x + 17, h / 2); g.stroke(); } });
  const k = { grelha: aFrente(new THREE.MeshStandardMaterial({ map: tG, roughness: .55, metalness: .45, side: THREE.DoubleSide }), .07), tampa: new THREE.MeshStandardMaterial({ map: tT, roughness: .88, side: THREE.DoubleSide }) };
  for (const m of Object.values(k)) m.userData.tile = 1; return k;
}
/* Um trecho traz as 2 ou 3 grelhas (ou tampas) de uma boca numa malha só, sem UV; a textura mundial saía
   torta em relação à rua. Aqui cada módulo (a cada ~1,21 m no comprimento) ganha o próprio 0–1. */
export function uvPorModulo(g, tipo) {
  const p = g.attributes.position.array, uv = g.attributes.uv.array, n = p.length / 3; if (!n) return g;
  let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += p[3 * i] / n; mz += p[3 * i + 2] / n; }
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const x = p[3 * i] - mx, z = p[3 * i + 2] - mz; a += x * x; b += x * z; c += z * z; }
  const an = .5 * Math.atan2(2 * b, a - c), ux = Math.cos(an), uz = Math.sin(an), U = i => (p[3 * i] - mx) * ux + (p[3 * i + 2] - mz) * uz, W = i => -(p[3 * i] - mx) * uz + (p[3 * i + 2] - mz) * ux;
  let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; for (let i = 0; i < n; i++) { const u = U(i), w = W(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); }
  const comp = tipo === 'grelha' ? .82 : 1.10, N = Math.max(1, Math.round((u1 - u0 - comp) / 1.21) + 1), passo = (u1 - u0) / N;
  for (let t = 0; t < n; t += 3) { const m = Math.min(N - 1, Math.max(0, Math.floor(((U(t) + U(t + 1) + U(t + 2)) / 3 - u0) / passo))), ini = N > 1 ? u0 + m * (u1 - u0 - comp) / (N - 1) : u0;
    for (let k = t; k < t + 3; k++) { uv[2 * k] = Math.min(1, Math.max(0, (U(k) - ini) / comp)); uv[2 * k + 1] = Math.min(1, Math.max(0, (W(k) - w0) / (w1 - w0 || 1))); } }
  return g;
}

/* ---------- a peça inteira ---------- */
export function montar(ctx) {
  const { THREE, M, V, alta, fmt, feat, addTo, addInst, ajRow, bearingRot, instMatrix, axisBearing, ALN, mGlass, mLens, grupo } = ctx;
  const { mergeGeometries } = ctx.BGU;
  const { t: tAtlas, uv: UV } = fazAtlas(THREE, alta ? 384 : 256);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z), S = (a, b) => alta ? a : b;

  /* materiais: a cor vem no vértice; um ruído do mundo dá grão e escorrido, sem textura por peça */
  const tR = (() => { const N = 64, d = new Uint8Array(N * N * 4); let s = 11; const r = () => (s = Math.imul(s, 1664525) + 1013904223 | 0, (s >>> 24)); for (let i = 0; i < N * N; i++) { const v = r(); d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = v; d[4 * i + 3] = 255; } const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
  const comRuido = (m, forca) => {
    m.onBeforeCompile = sh => { sh.uniforms.tR = { value: tR };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMob; varying float vDe;').replace('#include <project_vertex>', `#include <project_vertex>
        vec4 mobP = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          mobP = instanceMatrix * mobP;
        #endif
        vMob = (modelMatrix * mobP).xyz; vDe = 1. - smoothstep(.55, .85, abs(normalize(vNormal * mat3(viewMatrix)).y));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMob; varying float vDe; uniform sampler2D tR;').replace('#include <color_fragment>', `#include <color_fragment>
        { float h = vMob.x + vMob.z * .83; float a = texture2D(tR, vec2(h * 1.9, vMob.y * .9 + vMob.z * 1.3 * (1. - vDe))).r, b = texture2D(tR, vec2(h * .55, vMob.y * .028)).r, c = texture2D(tR, vec2(h, vMob.y + vMob.z * (1. - vDe)) * .09).r;
          diffuseColor.rgb *= 1. + ${forca.toFixed(2)} * ((a - .5) * .5 + (b - .5) * .55 * vDe + (c - .5) * .7); }`); };
    m.customProgramCacheKey = () => 'mob' + forca; const cl = m.clone; m.clone = function () { const c = cl.call(this); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; };
    return m;
  };
  const MT = {
    peca: comRuido(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 }), .42),
    metal: comRuido(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .55 }), .22),
    placa: new THREE.MeshStandardMaterial({ map: tAtlas, roughness: .42, metalness: 0, emissive: 0xffffff, emissiveMap: tAtlas, emissiveIntensity: .05 }),
    foco: new THREE.MeshBasicMaterial({ map: tAtlas, color: new THREE.Color(1.45, 1.45, 1.45) }),
    tubo: comRuido(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0 }), .42),   // à parte: a rede acende quando a superfície fica transparente
    vidro: mGlass
  };
  for (const k in MT) if (MT[k] !== mGlass) MT[k].name = 'mob_' + k;
  const CONC = 0xb9b4a8, GALV = 0xa9b0b4, GALV2 = 0x8b9398, ESC = 0x181b1d, ALUM = 0xb7bcbf, COR = new THREE.Color();

  /* um saco de geometrias por material, que vira um grupo (e o consolidar() junta depois) */
  const saco = () => { const L = {}; const s = {
    p(mat, geo, cor, uvc) { let g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count;
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
      if (mat === 'peca' || mat === 'metal') { g.deleteAttribute('uv'); if (!g.attributes.color) { COR.set(cor); const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[3 * i] = COR.r; c[3 * i + 1] = COR.g; c[3 * i + 2] = COR.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); } }
      else if (uvc) { const a = g.attributes.uv; for (let i = 0; i < n; i++) a.setXY(i, uvc[0] + (uvc[2] - uvc[0]) * a.getX(i), uvc[1] + (uvc[3] - uvc[1]) * a.getY(i)); }
      (L[mat] ||= []).push(g); return s; },
    geo(mat) { return L[mat] ? mergeGeometries(L[mat]) : null; },
    grupo() { const G = new THREE.Group(); for (const mat in L) { const m = new THREE.Mesh(mergeGeometries(L[mat]), MT[mat]); m.castShadow = mat !== 'foco' && mat !== 'vidro'; m.receiveShadow = mat === 'peca'; G.add(m); } return G; },
    mover(M4) { for (const mat in L) for (const g of L[mat]) g.applyMatrix4(M4); return s; },
    juntar(o) { for (const mat in o.L) (L[mat] ||= []).push(...o.L[mat]); return s; }, L }; return s; };
  const cx = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const cil = (r1, r2, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r2, h, n, 1).translate(x, y, z);
  const tuboPts = (pts, r, n = 8, seg = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, n, false);
  const vira = g => { g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) { const a = g.attributes[k], q = a.itemSize, d = a.array; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < q; c++) { const t = d[(i + 1) * q + c]; d[(i + 1) * q + c] = d[(i + 2) * q + c]; d[(i + 2) * q + c] = t; } if (k === 'normal') for (let i = 0; i < d.length; i++) d[i] = -d[i]; } return g; };
  const quadro = (w, h, x, y, z, fundo = false) => { const g = new THREE.PlaneGeometry(w, h); if (!fundo) g.rotateY(Math.PI); return g.translate(x, y, z); };   // de frente para −Z (o azimute), ou para +Z

  /* ---------- POSTES DE ILUMINAÇÃO: concreto, braço curvo, luminária LED ---------- */
  const posteLuz = nb => { const H = 9, s = saco();
    s.p('peca', cil(.075, .145, H, S(16, 9), 0, H / 2, 0), CONC); s.p('peca', cil(.30, .34, .06, S(16, 10), 0, .03, 0), 0x9d998e);
    s.p('peca', cil(.147, .147, .22, S(16, 10), 0, 1.5, 0), 0x8d897f);   // anel da plaqueta
    for (const y of [7.6, 7.25, 6.35]) s.p('peca', cil(.115 + (7.6 - y) * .008, .115 + (7.6 - y) * .008, .05, 10, 0, y, 0), 0x596064);
    for (const x of [-.13, .13]) for (const y of [7.6, 7.25]) s.p('peca', cil(.035, .045, .09, 6, x, y, 0), 0x6d3a26);   // isolador de roldana
    for (let k = 0; k < nb; k++) { const b = saco();
      b.p('peca', cil(.12, .12, .42, 10, 0, 8.45, 0), 0x7d868b); b.p('peca', tuboPts([v3(0, 8.3, -.09), v3(0, 8.62, -.35), v3(0, 8.86, -.95), v3(0, 8.93, -1.95)], .031, S(8, 6), S(14, 7)), 0x9aa3a8);
      const c = new THREE.Shape(); c.moveTo(-.12, -.36); c.quadraticCurveTo(-.17, 0, -.15, .30); c.quadraticCurveTo(0, .42, .15, .30); c.quadraticCurveTo(.17, 0, .12, -.36); c.closePath();
      const lum = new THREE.ExtrudeGeometry(c, { depth: .055, bevelEnabled: true, bevelThickness: .02, bevelSize: .015, bevelSegments: 1, curveSegments: S(6, 3) }); lum.rotateX(-Math.PI / 2).translate(0, 8.86, -2.2); b.p('peca', lum, 0x4a5257);
      if (alta) for (let i = 0; i < 5; i++) b.p('peca', cx(.014, .05, .42, -.08 + i * .04, 8.96, -2.14), 0x3c4347);
      b.p('peca', cil(.035, .035, .06, 8, 0, 8.985, -2.36), 0x20272b);
      const ln = new THREE.PlaneGeometry(.2, .44); ln.rotateX(Math.PI / 2); b.p('lente', ln.translate(0, 8.838, -2.24));
      s.juntar(b.mover(new THREE.Matrix4().makeRotationY(k * Math.PI))); }
    return [[s.geo('peca'), MT.peca, true], [s.geo('lente'), mLens, false]]; };
  const postes = feat('postes').filter(p => p && p.p);
  { const porBraco = new Map(); for (const p of postes) { const nb = (+p.bracos || 1) >= 2 ? 2 : 1; if (!porBraco.has(nb)) porBraco.set(nb, []); porBraco.get(nb).push(p); }
    for (const [nb, list] of porBraco) {
      const infos = list.map(p => ({ disc: 'Iluminação pública', t: 'Poste de iluminação – LED', rows: [...(p.tipo ? [['Tipo', p.tipo]] : []), ...(p.lum ? [['Unidade', p.lum]] : []), ['Braço', `${p.bracos ?? 1} · azimute ${fmt(p.az || 0, 1)}°`], ['Altura', '9 m (adotada: a prancha não escreve a altura)'], ['Fiação', 'ilustrativa – não consta no projeto'], ...ajRow(p)], src: 'ILUMINA COM SPTRANS.dwg (Enel)' }));
      posteLuz(nb).forEach(([geo, m, sombra], j) => { const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach((p, k) => im.setMatrixAt(k, instMatrix(p.p, bearingRot(p.az || 0)))); im.castShadow = sombra; im.receiveShadow = sombra; im.computeBoundingSphere(); addInst('ilu', im, infos, j === 0); });
    } }
  /* fiação em catenária, poste a poste, de cada lado da avenida: ILUSTRATIVA (a ficha do poste diz) */
  { const lados = [[], []]; for (const p of postes) lados[(p.az || 0) > 180 ? 1 : 0].push(p); const pos = [], trafo = [];
    lados.forEach((L, l) => { L.sort((a, b) => a.p[0] * Math.sin(.62) + a.p[1] * Math.cos(.62) - b.p[0] * Math.sin(.62) - b.p[1] * Math.cos(.62));
      for (let i = 0; i + 1 < L.length; i++) { const A = V(...L[i].p), B = V(...L[i + 1].p), d = Math.hypot(A.x - B.x, A.z - B.z); if (d > 60 || d < 4) continue; const nx = -(B.z - A.z) / d, nz = (B.x - A.x) / d, N = 14;
        for (const [y, o, f] of [[7.62, .14, .016], [7.62, -.14, .016], [7.27, .14, .017], [6.35, .12, .021], [6.31, -.12, .024]]) { const q = k => { const t = k / N; return [A.x + (B.x - A.x) * t + nx * o, A.y + (B.y - A.y) * t + y - 4 * d * f * t * (1 - t), A.z + (B.z - A.z) * t + nz * o]; }; for (let k = 0; k < N; k++) pos.push(...q(k), ...q(k + 1)); } }
      L.forEach((p, i) => { if (i % 9 === 4 + l * 3 - (l ? 4 : 0)) trafo.push(p); }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.LineBasicMaterial({ color: 0x15181a, transparent: true, opacity: .85, depthWrite: false });
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= clamp(38. / max(vD, 1.), .0, 1.) * smoothstep(420., 180., vD);'); };
    const fio = new THREE.LineSegments(g, m); fio.name = 'fiacao'; fio.userData.noAO = true; fio.raycast = () => { }; grupo.ilu.add(fio);
    // transformador: três, só para compor a rua
    const s = saco(), n = S(20, 12); s.p('peca', cil(.27, .27, .78, n, 0, 6.0, .47), 0x9aa1a2); s.p('peca', cil(.29, .29, .05, n, 0, 6.41, .47), 0x868d8f); s.p('peca', cil(.1, .27, .07, n, 0, 6.47, .47), 0x868d8f);
    for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3; s.p('peca', cx(.02, .56, .11).translate(0, 5.98, .31).rotateY(a).translate(0, 0, .47), 0x8b9294); }
    for (const x of [-.13, 0, .13]) { s.p('peca', cil(.03, .045, .2, 8, x, 6.58, .47), 0x7a3f28); s.p('peca', cil(.012, .012, .1, 5, x, 6.72, .47), 0x6d7376); }
    for (const y of [5.75, 6.25]) { s.p('peca', cx(.16, .06, .34, 0, y, .17), 0x5c6366); s.p('peca', cil(.155, .155, .07, 10, 0, y, 0), 0x5c6366); }
    if (trafo.length) { const im = new THREE.InstancedMesh(s.geo('peca'), MT.peca, trafo.length); trafo.forEach((p, k) => im.setMatrixAt(k, instMatrix(p.p, bearingRot(p.az || 0)))); im.castShadow = true; im.computeBoundingSphere(); const I = { disc: 'Ilustrativo', t: 'Transformador (ilustrativo)', rows: [['Observação', 'não consta no projeto; posição só para compor a cena']], src: 'representação' }; addInst('ilu', im, trafo.map(() => I), false); }
  }

  /* ---------- PLACAS ---------- */
  const anel = (x, y, r) => cil(r, r, .035, 10, x, y, 0);
  // formas: contorno em volta do centro, em unidades de 1 = largura
  const contorno = { circ: n => Array.from({ length: n }, (_, i) => [.5 * Math.cos(i / n * Math.PI * 2), .5 * Math.sin(i / n * Math.PI * 2)]), oct: () => Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + i * Math.PI / 4; return [.5 * Math.cos(a) / Math.cos(Math.PI / 8) * .985, .5 * Math.sin(a) / Math.cos(Math.PI / 8) * .985]; }), los: () => [[.5, 0], [.46, .045], [.045, .46], [0, .5], [-.045, .46], [-.46, .045], [-.5, 0], [-.46, -.045], [-.045, -.46], [0, -.5], [.045, -.46], [.46, -.045]],
    ret: () => { const p = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 2; k++) { const a = (a0 + k / 2) * Math.PI / 2; p.push([sx * .455 + .045 * Math.cos(a), sy * .455 + .045 * Math.sin(a)]); } return p; } };
  function chapa(s, forma, casa, w, h, x, y, z) {   // frente em −Z, verso de alumínio em +Z, espessura 6 mm
    const C = contorno[forma](S(36, 24)), n = C.length, e = .006, pos = [], uv = [], nor = [], pv = [], pr = [], pn = [];
    const Q = i => [x + C[i % n][0] * w, y + C[i % n][1] * h, C[i % n]];
    for (let i = 0; i < n; i++) { const a = Q(i), b = Q(i + 1);
      pos.push(x, y, z, b[0], b[1], z, a[0], a[1], z); nor.push(0, 0, -1, 0, 0, -1, 0, 0, -1); uv.push(.5, .5, .5 - b[2][0], .5 + b[2][1], .5 - a[2][0], .5 + a[2][1]);
      pv.push(x, y, z + e, a[0], a[1], z + e, b[0], b[1], z + e); pn.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
      const nx = (a[2][0] + b[2][0]), ny = (a[2][1] + b[2][1]), q = Math.hypot(nx, ny) || 1; pv.push(a[0], a[1], z, b[0], b[1], z, b[0], b[1], z + e, a[0], a[1], z, b[0], b[1], z + e, a[0], a[1], z + e); for (let k = 0; k < 6; k++) pn.push(nx / q, ny / q, 0); }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); s.p('placa', f, null, UV[casa]);
    const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3)); v.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3)); s.p('metal', v, ALUM);
    const lw = Math.min(w * (forma === 'los' ? .5 : .84), w - .06); for (const yy of forma === 'los' ? [y - h * .14, y + h * .14] : [y - h * .24, y + h * .24]) s.p('metal', cx(lw, .034, .022, x, yy, z + e + .011), 0x9da3a6);   // perfis de travamento
  }
  const TAM = d => { const m = /([\d,]+)\s*x\s*([\d,]+)/i.exec(d || ''); return m ? [+m[1].replace(',', '.'), +m[2].replace(',', '.')] : null; }, DIA = d => { const m = /Ø\s*=?\s*([\d,]+)/.exec(d || ''); return m ? +m[1].replace(',', '.') : null; };
  const arteDe = code => { if (code.startsWith('R-32')) return ['ret', 'faixaBus']; if (code === 'R-1') return ['oct', 'R-1']; if (UV[code] && code[0] === 'R') return ['circ', code]; if (UV[code] && code[0] === 'A') return ['los', code]; const k = Object.keys(MESMO).find(q => code.startsWith(q)); return ['ret', k ? MESMO[k] : 'branca', true]; };
  { const sup = new Map(); for (const s of feat('placas')) { if (!s || !s.p) continue; const k = s.p.map(v => v.toFixed(2)).join() + (s.placa_p ? 'B' : ''); if (!sup.has(k)) sup.set(k, []); sup.get(k).push(s); }
    for (const L of sup.values()) { const braco = !!L[0].placa_p, faces = new Map(); for (const s of L) { const k = (+s.az || 0).toFixed(1); if (!faces.has(k)) faces.set(k, []); faces.get(k).push(s); }
      const r = braco ? .057 : .032, prontas = []; let topo = braco ? 6.0 : 2.9;
      for (const F of faces.values()) {
        // o índice põe todas no mesmo ponto: aqui são empilhadas no suporte (mais de três, em duas colunas)
        const duas = F.length > 3, it = F.map(s => { const code = String(s.codigo || '?'), [forma, casa, neutra] = arteDe(code), T = TAM(s.dim), dia = DIA(s.dim), b = braco ? 1 : .6; let w = b, h = b; if (T) [w, h] = T; else if (forma === 'ret') { w = b; h = b; } else if (forma !== 'los') w = h = dia || b * .94; else w = h = b * 1.12; return { s, code, forma, casa, neutra, w, h }; });
        const lin = []; if (duas) for (let i = 0; i < it.length; i += 2) lin.push(it.slice(i, i + 2)); else it.forEach(i => lin.push([i]));
        const alt = lin.reduce((a, q) => a + Math.max(...q.map(i => i.h)) + .06, -.06); let y = braco ? Math.max(6.0 - .55, alt + 2.1) : it.length === 1 ? 2.45 + alt / 2 : 2.12 + alt;
        if (!braco && y - alt < 2.1) y = 2.1 + alt; topo = Math.max(topo, y + .06);
        for (const q of lin) { const h = Math.max(...q.map(i => i.h)), lt = q.reduce((a, i) => a + i.w + .06, -.06); let x = -lt / 2; for (const i of q) { i.x = x + i.w / 2; i.y = y - h / 2; x += i.w + .06; } y -= h + .06; }
        prontas.push(it);
      }
      let primeiro = true;
      for (const it of prontas) for (const i of it) { const s0 = i.s, s = saco(), rot = bearingRot(s0.az ?? 0), P = V(...s0.p), G = saco(); let zc = -(r + .032), post = v3(0, 0, 0), base = P;
        if (braco) { base = V(s0.placa_p[0], s0.placa_p[1], s0.p[2]); post = P.clone().sub(base).applyAxisAngle(v3(0, 1, 0), -rot); zc += Math.min(0, post.z); }
        chapa(s, i.forma, i.casa, i.w, i.h, i.x, i.y, zc);
        const zp = zc + .028;
        for (const yy of i.forma === 'los' ? [i.y - i.h * .14, i.y + i.h * .14] : [i.y - i.h * .24, i.y + i.h * .24]) {   // braçadeira (e o braço, quando a placa fica afastada)
          s.p('metal', anel(post.x, yy, r + .008).translate(0, 0, post.z), GALV2);
          const dx = i.x - post.x, dz = post.z - zp, dd = Math.hypot(dx, dz); if (Math.abs(dx) > .12 || dz > .06) { const a = v3(post.x, yy, post.z), b = v3(Math.abs(dx) > i.w * .4 ? i.x : post.x, yy, zp), q = b.clone().sub(a), n = q.length(); if (n > .05) { const g = cil(.024, .024, n, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), q.normalize())); g.translate((a.x + b.x) / 2, yy, (a.z + b.z) / 2); s.p('metal', g, GALV); } } }
        if (primeiro) { primeiro = false; s.p('metal', cil(r * (braco ? .85 : 1), r * (braco ? 1.5 : 1), topo, S(14, 10), post.x, topo / 2, post.z), GALV); s.p('metal', cil(r * .9, r * 1.02, .02, 10, post.x, topo + .01, post.z), 0x5d6468); s.p('peca', cil(r + .1, r + .12, .03, 12, post.x, .012, post.z), 0xa29e93); }
        const grp = s.grupo(); grp.rotation.y = rot; grp.position.copy(base); const nome = s0.desc || NOMES[i.code] || '';
        const sem = i.code === 'placa' || i.code === '?';
        addTo('siv', grp, { disc: 'Sinalização vertical', t: sem ? 'Placa – sem código no projeto' : `${i.code}${nome ? ' – ' + nome : ''}`, rows: [
          ...(sem ? [['Desenho', 'placa em branco: o símbolo PLACAS da prancha não traz o código']] : i.neutra ? [['Desenho', 'placa em branco: a arte deste código não consta nos arquivos do modelo']] : []),
          ...(i.code === 'R-19' ? [['Velocidade', 'não consta no índice do modelo (número em branco)']] : i.code === 'R-24a' ? [['Seta', 'desenho padrão do manual; o lado não consta no índice']] : i.casa === 'faixaBus' ? [['Texto complementar', 'não consta no índice do modelo']] : []),
          ['Suporte', s0.suporte || '—'], ...(L.length > 1 ? [['No mesmo suporte', `${L.length} placas (arrumação ilustrativa)`]] : []), ['Situação', s0.situacao || '—'], ['Dimensão', s0.dim || 'não consta (adotada)'], ['Estaca', s0.est || '—'], ['Azimute da face', `${fmt(s0.az || 0, 1)}°`], ...ajRow(s0)], src: '5S-102/103 · suporte em URB-SIN (5L-105)' }); }
    } }

  /* ---------- SEMÁFOROS (CET) ---------- */
  const semSrc = o => o.src || (/herm/i.test(o.cruz || '') ? 'CET 451-0058/25-0 (ID-0535)' : 'Projeto semafórico CET');
  const pala = r => { const q = new THREE.CylinderGeometry(r, r * 1.04, .2, S(18, 12), 1, true, -Math.PI * .58, Math.PI * 1.16); q.rotateX(Math.PI / 2); q.rotateZ(Math.PI); return q; };
  function focal(tipo, noBraco, abre) {
    const s = saco(), ped = tipo === 'pedestre', n = ped ? 2 : 3, p = .34, h = n * p + .06;
    if (!ped) { const e = noBraco ? .19 : .11, c = new THREE.Shape(), W = .18 + e, H = h / 2 + e, q = .1; c.moveTo(-W + q, -H); c.lineTo(W - q, -H); c.quadraticCurveTo(W, -H, W, -H + q); c.lineTo(W, H - q); c.quadraticCurveTo(W, H, W - q, H); c.lineTo(-W + q, H); c.quadraticCurveTo(-W, H, -W, H - q); c.lineTo(-W, -H + q); c.quadraticCurveTo(-W, -H, -W + q, -H);
      const a = new THREE.ShapeGeometry(c, 3); s.p('peca', a.clone().translate(0, 0, .03), 0x101213); s.p('peca', a.rotateY(Math.PI).translate(0, 0, .024), 0x0c0e0f);
      const f = .035, by = (w, hh, x, y) => s.p('placa', quadro(w, hh, x, y, .021), null, [UV.branca[0] + .02, UV.branca[1] + .05, UV.branca[0] + .03, UV.branca[1] + .06]); by(2 * W - .1, f, 0, H - .045); by(2 * W - .1, f, 0, -H + .045); by(f, 2 * H - .1, W - .045, 0); by(f, 2 * H - .1, -W + .045, 0); }
    for (let i = 0; i < n; i++) { const y = h / 2 - .2 - i * p; s.p('peca', cx(.33, .325, .2, 0, y, 0), 0x17191a); s.p('peca', cx(.29, .29, .06, 0, y, .12), 0x121415);
      const casa = ped ? (abre ? ['', 'p_verd'] : ['p_verm', ''])[i] || 'f_verd0' : (abre ? ['f_verm0', 'f_amar0', 'f_verd'] : ['f_verm', 'f_amar0', 'f_verd0'])[i];
      if (ped) s.p('foco', quadro(.25, .25, 0, y, -.106), null, UV[casa]); else s.p('foco', new THREE.CircleGeometry(.125, S(28, 18)).rotateY(Math.PI).translate(0, y, -.108), null, UV[casa]);
      const pl = pala(.142).translate(0, y, -.2); s.p('peca', vira(pl.clone()), 0x0b0c0d); s.p('peca', pl, 0x1a1c1d); }
    return { s, h };
  }
  const colunas = new Map(), pedPorCol = new Set(feat('focais').filter(f => f.tipo === 'pedestre').map(f => f.col));
  for (const c of feat('colunas')) {
    if (!c || !c.p) continue; const H = c.braco ? 6.0 : 3.6, s = saco(), n = S(18, 12);
    s.p('metal', cil(.07, .09, H, n, 0, H / 2, 0), GALV); s.p('metal', cil(.055, .078, .05, n, 0, H + .025, 0), GALV2);
    s.p('metal', cx(.34, .022, .34, 0, .02, 0), GALV2); for (const [x, z] of [[-.13, -.13], [.13, -.13], [-.13, .13], [.13, .13]]) s.p('metal', cil(.016, .016, .05, 6, x, .05, z), 0x71787c);
    for (let i = 0; i < 4; i++) s.p('metal', cx(.012, .16, .07).translate(0, .1, .115).rotateY(i * Math.PI / 2), GALV2);
    s.p('metal', cx(.09, .22, .02, 0, .85, .085), 0x7d858a);
    if (c.braco) { const L = c.alcance || 6.5, b = saco(); b.p('metal', tuboPts([v3(0, H - 1.0, -.05), v3(0, H - .55, -.28), v3(0, H - .29, -.95), v3(0, H - .25, -1.8), v3(0, H - .25, -L)], .052, S(12, 8), S(20, 12)), GALV); b.p('metal', cil(.105, .105, .34, n, 0, H - .98, 0), GALV2); b.p('metal', new THREE.SphereGeometry(.054, 8, 6).translate(0, H - .25, -L), GALV2);
      b.p('metal', tuboPts([v3(0, H - .06, 0), v3(0, H - .13, -L * .35), v3(0, H - .22, -L * .68)], .011, 5, 4), 0x8b9398); s.juntar(b.mover(new THREE.Matrix4().makeRotationY(bearingRot(c.az || 0)))); }
    const bot = pedPorCol.has(c.id); if (bot) { const f = feat('focais').find(q => q.col === c.id && q.tipo === 'pedestre'), b = saco(); b.p('peca', cx(.13, .24, .07, 0, 1.08, -.125), 0xe0a906); b.p('placa', quadro(.12, .22, 0, 1.08, -.1615), null, UV.botao); b.p('metal', cil(.097, .097, .03, 12, 0, 1.0, 0), GALV2); b.p('metal', cil(.097, .097, .03, 12, 0, 1.16, 0), GALV2); s.juntar(b.mover(new THREE.Matrix4().makeRotationY(bearingRot(f.az || 0)))); }
    const grp = s.grupo(); grp.position.copy(V(...c.p)); if (!colunas.has(c.id)) colunas.set(c.id, []); colunas.get(c.id).push({ c, H });
    addTo('siv', grp, { disc: 'Semafórico (CET)', t: `Coluna semafórica ${c.id}`, rows: [...(c.cruz ? [['Cruzamento', c.cruz]] : []), ['Braço projetado', c.braco ? `sim · ${fmt(c.az || 0, 1)}° · ${fmt(c.alcance || 0, 1)} m` : 'não'], ['Altura', `${fmt(H, 1)} m (típica)`], ...(bot ? [['Botoeira', 'ilustrativa']] : []), ...ajRow(c)], src: semSrc(c) });
  }
  for (const f of feat('focais')) {
    const list = colunas.get(f.col); if (!list || !f.ps) continue;
    const cc = list.reduce((b, x) => Math.hypot(x.c.p[0] - f.ps[0], x.c.p[1] - f.ps[1]) < Math.hypot(b.c.p[0] - f.ps[0], b.c.p[1] - f.ps[1]) ? x : b, list[0]);
    // foco aceso só para a cena: a avenida aberta, a travessia dela fechada
    const abre = Math.abs(Math.cos(((f.az || 0) - axisBearing(f.ps[0], f.ps[1])) * Math.PI / 180)) > .75;
    const { s, h } = focal(f.tipo, f.braco, abre); let p;
    if (f.braco) p = [f.ps[0], f.ps[1], cc.c.p[2] + cc.H - .9]; else { const cp = cc.c.p; p = [cp[0], cp[1], cp[2] + (f.tipo === 'pedestre' ? 2.6 : 3.0)]; }
    if (f.braco) { s.p('metal', cil(.075, .075, .1, 12).rotateZ(Math.PI / 2).translate(0, .65, .15), GALV2); s.p('metal', cx(.055, h * .95, .04, 0, .06, .075), GALV2); s.p('metal', cx(.055, .16, .1, 0, .62, .08), GALV2); }
    else for (const y of [-h * .3, h * .3]) s.p('metal', cx(.06, .04, .16, 0, y, .14), GALV2);
    const g = s.grupo(); g.rotation.y = bearingRot(f.az || 0); g.position.copy(V(...p)); g.position.add(v3(0, 0, f.braco ? -.15 : -.25).applyAxisAngle(v3(0, 1, 0), g.rotation.y));
    addTo('siv', g, { disc: 'Semafórico (CET)', t: `Grupo focal ${f.tipo} – coluna ${f.col}`, rows: [...(cc.c.cruz ? [['Cruzamento', cc.c.cruz]] : []), ['Azimute da face', `${fmt(f.az || 0, 1)}°`], ['Montagem', f.braco ? 'no braço projetado' : 'na coluna'], ['Foco aceso', 'ilustrativo']], src: semSrc(cc.c) });
  }
  for (const c of feat('controladores')) {
    if (!c || !c.p) continue; const s = saco(), K = 0x8a948e; s.p('peca', cx(.9, .15, .7, 0, .075, 0), CONC); s.p('metal', cx(.7, 1.26, .45, 0, .78, 0), K); s.p('metal', cx(.76, .05, .52, 0, 1.43, 0), 0x848d87); s.p('metal', cx(.68, .03, .43, 0, 1.465, 0), 0x929b95);
    s.p('metal', cx(.62, 1.14, .012, 0, .78, -.23), 0x959f99); s.p('peca', cx(.012, 1.14, .016, -.318, .78, -.231), 0x4b524e); s.p('peca', cx(.012, 1.14, .016, .318, .78, -.231), 0x4b524e); s.p('peca', cx(.64, .012, .016, 0, 1.356, -.231), 0x4b524e); s.p('peca', cx(.64, .012, .016, 0, .205, -.231), 0x4b524e);
    for (let i = 0; i < 6; i++) { s.p('peca', cx(.3, .014, .02, 0, .3 + i * .035, -.238), 0x59615c); s.p('peca', cx(.02, .014, .26, -.352, 1.12 + i * .035, 0), 0x59615c); s.p('peca', cx(.02, .014, .26, .352, 1.12 + i * .035, 0), 0x59615c); }
    s.p('metal', cx(.035, .15, .035, .25, .8, -.25), 0x2b3033); for (const y of [.36, .78, 1.2]) s.p('metal', cil(.012, .012, .09, 6, -.325, y, -.24), 0x70777a);
    const grp = s.grupo(); grp.position.copy(V(...c.p)); grp.rotation.y = bearingRot(axisBearing(c.p[0], c.p[1]));
    addTo('siv', grp, { disc: 'Semafórico (CET)', t: 'Controlador semafórico', rows: [['Tipo', c.tipo || '—'], ...(c.cruz ? [['Cruzamento', c.cruz]] : []), ...ajRow(c)], src: semSrc(c) });
  }

  /* ---------- ABRIGO E TOTEM ---------- */
  const distEixo = (x, y) => { let b = Infinity; for (const P of ['PD', 'PE']) if (ALN[P]) b = Math.min(b, Math.abs(ALN[P].proj([x, y])[1])); return b; };
  for (const a of feat('abrigos')) {
    if (!a || !a.p || a.p.length < 4) continue; const P = a.p.map(q => new THREE.Vector2(q[0], q[1])), z = a.p[0][2], e = [0, 1, 2, 3].map(i => [P[i], P[(i + 1) % 4]]); e.sort((m, n) => n[0].distanceTo(n[1]) - m[0].distanceTo(m[1]));
    const meio = s => s[0].clone().add(s[1]).multiplyScalar(.5), lg = e.slice(0, 2).sort((m, n) => distEixo(meio(m).x, meio(m).y) - distEixo(meio(n).x, meio(n).y)), tras = lg[1];   // o lado comprido mais perto do eixo é a frente
    const c = P.reduce((s, v) => s.add(v), new THREE.Vector2()).multiplyScalar(.25), d = tras[1].clone().sub(tras[0]), L = d.length(), W = e[2][0].distanceTo(e[2][1]); let ang = Math.atan2(d.y, d.x); const bm = meio(tras).sub(c); if (bm.x * Math.sin(ang) - bm.y * Math.cos(ang) < 0) ang += Math.PI;
    // no abrigo: x ao longo, +z = fundo
    const s = saco(), H = 2.6, AC = 0x343a3e, zb = W / 2 - .05, xs = [-L / 2 + .06, -L / 6, L / 6, L / 2 - .06];
    for (const x of xs) s.p('metal', cx(.08, H, .1, x, H / 2, zb), AC);
    for (const x of [xs[0], xs[3]]) s.p('metal', cx(.07, H, .07, x, H / 2, -W / 2 + .1), AC);
    for (const x of xs) s.p('metal', cx(.06, .12, W + .1, x, H - .02, -.02), AC);
    s.p('peca', cx(L + .3, .07, 1.5, 0, H + .075, -.05), 0xe9e9e4); s.p('metal', cx(L + .34, .13, .05, 0, H + .075, -.815), 0x23282b); s.p('metal', cx(L + .34, .13, .05, 0, H + .075, .715), 0x23282b); for (const x of [-1, 1]) s.p('metal', cx(.05, .13, 1.52, x * (L / 2 + .15), H + .075, -.05), 0x23282b);
    s.p('foco', new THREE.PlaneGeometry(L - .5, .07).rotateX(Math.PI / 2).translate(0, H + .034, -.2), null, [UV.branca[0] + .02, UV.branca[1] + .05, UV.branca[0] + .03, UV.branca[1] + .06]);
    for (let i = 0; i < 3; i++) { const w = xs[i + 1] - xs[i] - .1, x = (xs[i] + xs[i + 1]) / 2; s.p('vidro', cx(w, 1.95, .012, x, 1.3, zb)); s.p('metal', cx(w + .02, .04, .035, x, .3, zb), AC); s.p('metal', cx(w + .02, .04, .035, x, 2.3, zb), AC); s.p('peca', cx(w, .035, .004, x, 1.32, zb - .008), 0xdfe5e6); }
    // banco de ripas com pés de aço e encosto baixo
    for (let i = 0; i < 4; i++) s.p('peca', cx(2.4, .035, .085, -.25, .46, zb - .52 + i * .1), 0x8a5f3a); for (const x of [-1.3, -.25, .8]) { s.p('metal', cx(.05, .44, .05, x, .22, zb - .36), AC); s.p('metal', cx(.05, .03, .42, x, .43, zb - .36), AC); }
    // painel de duas faces na ponta
    const xp = L / 2 - .06; s.p('metal', cx(.12, 1.95, W - .28, xp, 1.27, 0), 0x2a3034); for (const k of [-1, 1]) { const g = new THREE.PlaneGeometry(W - .4, 1.75); g.rotateY(k * Math.PI / 2).translate(xp + k * .0615, 1.27, 0); s.p('placa', g, null, UV.mupi); }
    const grp = s.grupo(); grp.rotation.y = ang; grp.position.copy(V(c.x, c.y, z)); addTo('urb', grp, { disc: 'Urbanismo', t: 'Abrigo de ônibus', rows: [['Parada', a.parada || '—'], ['Módulo', '4,06 × 1,20 m'], ['Altura e acabamento', 'adotados – não constam']], src: '5L-105 xref ARQ-301' });
  }
  for (const t of feat('totens')) { if (!t || !t.p) continue; const s = saco(); s.p('metal', cx(.45, 2.3, .18, 0, 1.15, 0), 0x2b343a); s.p('peca', cx(.6, .04, .34, 0, .02, 0), 0x8f8c83); s.p('placa', quadro(.4, 2.1, 0, 1.2, -.0915), null, UV.totem); s.p('placa', quadro(.4, 2.1, 0, 1.2, .0915, true), null, UV.totem);
    const g = s.grupo(); g.position.copy(V(...t.p)); g.rotation.y = bearingRot(axisBearing(t.p[0], t.p[1])); addTo('urb', g, { disc: 'Urbanismo', t: 'Totem de parada de ônibus', rows: t.tipo ? [['Tipo', t.tipo]] : [], src: '5L-105 xref ARQ-301' }); }

  /* ---------- GRADIL: montantes e travessas de verdade; as barras finas, em textura que some aos poucos ---------- */
  { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g2 = c.getContext('2d'); for (let i = 0; i < 8; i++) { const x = i * 32 + 13; const q = g2.createLinearGradient(x, 0, x + 6, 0); q.addColorStop(0, '#46545a'); q.addColorStop(.4, '#a9b6bb'); q.addColorStop(1, '#3a464b'); g2.fillStyle = q; g2.fillRect(x, 0, 6, 32); }
    const id = g2.getImageData(0, 0, 256, 32); for (let i = 0; i < id.data.length; i += 4) if (!id.data[i + 3]) { id.data[i] = 0x66; id.data[i + 1] = 0x74; id.data[i + 2] = 0x7a; id.data[i + 3] = 1; } g2.putImageData(id, 0, 0);
    const tB = new THREE.CanvasTexture(c); tB.colorSpace = THREE.SRGBColorSpace; tB.wrapS = tB.wrapT = THREE.RepeatWrapping; tB.anisotropy = 8;
    const mB = new THREE.MeshStandardMaterial({ map: tB, transparent: true, alphaTest: .04, depthWrite: false, side: THREE.DoubleSide, roughness: .5, metalness: .35 }); mB.name = 'mob_barras';
    const TINTA = 0x7f8d93;
    for (const P of feat('gradil')) { if (!P || P.length < 2) continue; const h = 1.1, pos = [], uv = [], idx = [], s = saco(); let acc = 0;
      const rail = (i, y, w, a) => { const A = V(...P[i - 1]), B = V(...P[i]), q = B.clone().sub(A), n = q.length(); if (n < .02) return; const g = alta ? cx(w, a, n + .01) : new THREE.CylinderGeometry(w * .62, w * .62, n + .01, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), q.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2 + y, (A.z + B.z) / 2); s.p('metal', g, TINTA); };
      let falta = 0; for (let i = 0; i < P.length; i++) { const p = P[i], l = i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0; acc += l; falta -= l;
        const a = V(p[0], p[1], p[2] + .15), b = V(p[0], p[1], p[2] + .12 + h); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(acc / .96, 0, acc / .96, 1);
        if (i) { const k = 2 * (i - 1); idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); rail(i, .15 + h - .025, .05, .05); rail(i, .15 + .1, .03, .035); }
        if (falta <= .3 || i === P.length - 1) { falta = 2; const w = V(...p), o = P[Math.min(i + 1, P.length - 1)], q = P[Math.max(i - 1, 0)], g = cx(.06, h + .19, .06, 0, (h + .19) / 2 - .02, 0); g.rotateY(Math.atan2(o[0] - q[0], -(o[1] - q[1]))); g.translate(w.x, w.y, w.z); s.p('metal', g, TINTA); if (alta) s.p('metal', cx(.15, .015, .15, w.x, w.y + .015, w.z), 0x6c797f); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const grp = s.grupo(), bar = new THREE.Mesh(g, mB); bar.castShadow = true; grp.add(bar); addTo('urb', grp, { disc: 'Urbanismo', t: 'Gradil de proteção', rows: [['Altura', '1,10 m (típica)'], ['Montantes', 'espaçamento ilustrativo']], src: '5L-105 (URB)' }); } }

  /* ---------- POSTES EXISTENTES (cadastro) ---------- */
  { const list = feat('postes_exist').filter(p => p && p.p); if (list.length) { const s = saco(), n = S(14, 9); s.p('peca', cil(.1, .17, 9, n, 0, 4.5, 0), 0xa9a497); s.p('peca', cx(2.0, .1, .1, 0, 8.55, -.15), 0x8d877a); for (const x of [-.92, -.45, .45, .92]) s.p('peca', cil(.035, .055, .17, 7, x, 8.69, -.15), 0x6d3a26);
    for (const sx of [-1, 1]) { const g = cx(.03, .78, .03); g.rotateZ(sx * 1.0).translate(sx * .32, 8.32, -.13); s.p('peca', g, 0x5d6468); } for (const y of [7.5, 7.3, 7.1, 6.9]) s.p('peca', cil(.05, .05, .07, 7, 0, y, -.18), 0x6d3a26); s.p('peca', cx(.05, .8, .05, 0, 7.2, -.13), 0x5d6468);
    const im = new THREE.InstancedMesh(s.geo('peca'), MT.peca, list.length); list.forEach((p, k) => im.setMatrixAt(k, instMatrix(p.p, bearingRot(axisBearing(p.p[0], p.p[1]) + 90)))); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
    addInst('exi', im, list.map(p => ({ disc: 'Cadastro existente', t: `Poste existente ${p.id || ''}`.trim(), rows: [['Tipo', p.tipo || '—'], ['Altura', '9 m (adotada)'], ['Cruzeta', 'ilustrativa']], src: 'Levantamento 5T (POSTE)' }))); } }

  /* ---------- TUBOS: ponta e bolsa a cada 2,5 m, parede com espessura, boca escura ---------- */
  const TUBOS = ((M.dren || {}).tubos || []).filter(t => t && t.a && t.b);
  for (const t of TUBOS) {
    const A = V(...t.a), B = V(...t.b), d = B.clone().sub(A), L = d.length(), ri = t.d / 2, ro = ri + (t.wall || .08), n = S(28, 12), pos = [], nor = [], col = [];
    const C1 = new THREE.Color(0x8c887d), C2 = new THREE.Color(0xa19d91), C3 = new THREE.Color(0x07080a);
    const faixa = (y0, r0, y1, r1, ca, cb, dentro) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, dy = y1 - y0, dr = r1 - r0, q = Math.hypot(dy, dr) || 1, nr = dy / q, ny = -dr / q, sg = dentro ? -1 : 1;
      const pt = (an, y, r, c) => [Math.cos(an) * r, y, Math.sin(an) * r, sg * Math.cos(an) * nr, sg * ny, sg * Math.sin(an) * nr, c]; const p00 = pt(a, y0, r0, ca), p01 = pt(b, y0, r0, ca), p10 = pt(a, y1, r1, cb), p11 = pt(b, y1, r1, cb);
      for (const p of dentro ? [p00, p01, p10, p01, p11, p10] : [p00, p10, p01, p01, p10, p11]) { pos.push(p[0], p[1], p[2]); nor.push(p[3], p[4], p[5]); col.push(p[6].r, p[6].g, p[6].b); } } };
    const N = Math.max(1, Math.round(L / 2.5)), l = L / N, rb = ro * 1.13;
    for (let k = 0; k < N; k++) { const y = -L / 2 + k * l; faixa(y, rb, y + .16, rb, C2, C2); faixa(y + .16, rb, y + .2, ro, C2, C1); faixa(y + .2, ro, y + l, ro, C1, C1); if (k) faixa(y, ro, y, rb, C3, C2); }   // a sombra da junta fica na face da bolsa
    faixa(-L / 2, ri, -L / 2, rb, C1, C2); faixa(L / 2, ro, L / 2, ri, C1, C1); const f = Math.min(L / 2, t.d * 1.6);
    faixa(-L / 2, ri, -L / 2 + f, ri, C1, C3, true); faixa(L / 2 - f, ri, L / 2, ri, C3, C1, true); faixa(-L / 2 + f, .001, -L / 2 + f, ri, C3, C3, true); faixa(L / 2 - f, ri, L / 2 - f, .001, C3, C3, true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, MT.tubo); m.castShadow = true; m.receiveShadow = true; const grp = new THREE.Group(); grp.add(m); grp.position.copy(A).addScaledVector(d, .5); grp.quaternion.setFromUnitVectors(v3(0, 1, 0), d.normalize());
    addTo('dre', grp, { disc: 'Drenagem', t: `Tubo Ø${fmt(t.d, 2)} m – ${t.de || '?'} → ${t.para || '?'}`, rows: [['GI montante', t.gim != null ? `${fmt(t.gim)} m` : '—'], ['GI jusante', t.gij != null ? `${fmt(t.gij)} m${t.gij_origem && String(t.gij_origem).startsWith('calc') ? ' (C×i)' : ''}` : '—'], ['Declividade', t.decl != null ? `${fmt(t.decl, 2)} %` : '—'], ['Comprimento', t.C != null ? `${fmt(t.C, 2)} m` : '—'], ['Material', t.mat || '—'], ['Bolsas', 'espaçamento ilustrativo']], src: 'DE-VM-TV-01-5H-502/503' });
  }
  /* tampão de ferro fundido: caixilho, xadrez em relevo desenhado, dois rasgos de içar */
  { const c = document.createElement('canvas'), N = 512; c.width = c.height = N; const g = c.getContext('2d'), O = N / 2; g.fillStyle = '#6b645c'; g.fillRect(0, 0, N, N); ruido(g, N, N, 14000, ['#4b4540', '#8b8175', '#7a5a45', '#59524b'], .5);
    const arco = (r, w, k) => { g.strokeStyle = k; g.lineWidth = w; g.beginPath(); g.arc(O, O, r, 0, 7); g.stroke(); }; g.save(); g.beginPath(); g.arc(O, O, 196, 0, 7); g.clip(); g.translate(O, O); g.rotate(Math.PI / 4);
    for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const x = i * 28, y = j * 28; g.fillStyle = '#26221f'; g.fillRect(x - 13, y - 13, 26, 26); g.fillStyle = '#857b70'; g.fillRect(x - 10, y - 10, 19, 19); g.fillStyle = 'rgba(224,214,200,.5)'; g.fillRect(x - 10, y - 10, 19, 2.5); g.fillRect(x - 10, y - 10, 2.5, 19); } g.restore();
    arco(204, 12, '#7e746a'); arco(212, 5, '#1b1816'); arco(222, 9, '#8d8276'); arco(230, 7, '#0f0d0c'); arco(243, 20, '#746b61'); arco(253, 4, '#2c2825'); g.fillStyle = '#141210'; for (const x of [O - 160, O + 160]) { g.beginPath(); g.roundRect(x - 14, O - 26, 28, 52, 13); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = aFrente(new THREE.MeshStandardMaterial({ map: t, roughness: .5, metalness: .5 }), .06); m.name = 'mob_tampao';
    for (const l of ((M.dren || {}).lids || [])) { if (!l || !l.c) continue; const o = new THREE.Mesh(new THREE.CircleGeometry(l.r || .4, S(48, 32)), m); o.rotation.x = -Math.PI / 2; o.position.copy(V(l.c[0], l.c[1], l.c[2])); o.receiveShadow = true; addTo('dre', o, { disc: 'Drenagem', t: `Tampão de ferro fundido – ${l.id || ''}`, rows: [['Diâmetro', `${fmt(2 * (l.r || .4), 2)} m`]], src: 'VOLUME-16 PMSP – DH 01' }); } }

  /* ---------- RÓTULOS DAS ESTACAS ----------
     Eram uma textura e uma chamada de desenho cada. Agora um atlas e UMA malha que se vira para a câmera; o
     sprite de cada estaca continua na cena, sem ser desenhado (material.visible = false), só para o toque e a busca. */
  { const E = (M.est || []).filter(e => e.major && e.p); if (E.length) {
    const cw = 256, ch = 64, nc = 4, nl = Math.ceil(E.length / nc), c = document.createElement('canvas'); c.width = cw * nc; c.height = ch * nl; const g = c.getContext('2d'), pos = [], uv = [], can = [], idx = [], W = 1.56, H = .39;
    const mudo = new THREE.SpriteMaterial({ visible: false }), gL = cil(.009, .009, 1.8, 5), mL = new THREE.MeshBasicMaterial({ color: 0xc85e14 });
    E.forEach((e, i) => { const x = i % nc * cw, y = (i / nc | 0) * ch; g.fillStyle = 'rgba(23,28,32,.86)'; g.beginPath(); g.roundRect(x + 3, y + 5, cw - 6, ch - 10, 13); g.fill(); g.fillStyle = '#e0752a'; g.beginPath(); g.roundRect(x + 3, y + 5, 11, ch - 10, [13, 0, 0, 13]); g.fill();
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '700 32px "Space Grotesk", Arial, sans-serif'; g.fillText(`${e.pista} ${e.lab}`, x + 25, y + ch / 2 + 2); g.textAlign = 'right'; g.fillStyle = '#c6ced3'; g.font = '500 23px "JetBrains Mono", monospace'; g.fillText(fmt(e.cota), x + cw - 14, y + ch / 2 + 2);
      const P = V(e.p[0], e.p[1], e.p[2] + 1.95), u0 = x / c.width, u1 = (x + cw) / c.width, v1 = 1 - y / c.height, v0 = 1 - (y + ch) / c.height; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(P.x, P.y, P.z); can.push(a * W / 2, b * H / 2); uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); } const k = 4 * i; idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      const grp = new THREE.Group(), s = new THREE.Sprite(mudo), ln = new THREE.Mesh(gL, mL); s.scale.set(W, H, 1); s.position.copy(P); ln.position.copy(V(e.p[0], e.p[1], e.p[2] + .9)); grp.add(s, ln); addTo('est', grp, { disc: 'Geometria', t: `Estaca ${e.pista} ${e.lab}`, rows: [['Cota do greide (LB≡LP)', `${fmt(e.cota)} m`]], src: 'Perfil 5F-352-B/353-1' }); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setAttribute('canto', new THREE.Float32BufferAttribute(can, 2)); gg.setIndex(idx); gg.computeBoundingSphere();
    const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(alta ? 2.2 : 1), transparent: true, alphaTest: .25, toneMapped: false, fog: false });   // na Alta a curva de filme do passe final o acinzentava m.name = 'mob_rotulos';
    // de longe o rótulo cresce um pouco (até 2,2×) para continuar legível; passado de 330 m some, e o que encosta na câmera também (tapava a vista)
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 canto; varying float vD;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); vD = -mvPosition.z; mvPosition.xy += canto * clamp(vD / 38., .8, 2.2); gl_Position = projectionMatrix * mvPosition;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(330., 190., vD) * smoothstep(9., 15., vD);'); };
    const o = new THREE.Mesh(gg, m); o.name = 'rotulos'; o.userData.noAO = true; o.raycast = () => { }; o.renderOrder = 3; grupo.est.add(o); } }
  return { TUBOS, materiais: MT };
}
