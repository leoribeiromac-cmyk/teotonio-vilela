/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* ============================================================
   CASAS, GALPÕES E COMÉRCIO EM VOLTA DA AVENIDA
   ------------------------------------------------------------
   Tudo aqui é DESENHADO NO APARELHO: não há foto, marca de verdade nem
   telefone. Três coisas, usadas por dois donos:

   · atlas()      um quadro de esquadrias: janela com grade, porta de enrolar,
                  loja aberta, vitrine, portão, letreiro inventado, grafite;
   · GLSL_CASA    reboco com escorrido, barrado e descascado; bloco e tijolo
                  à vista; telha de barro, fibrocimento e laje com relevo;
   · fachada()    põe as esquadrias numa parede, pelo comprimento, pela altura
                  e pelo tipo (loja, casa, galpão, lado, muro).

   Donos: o ENTORNO MEDIDO sem foto (entorno-real.js → esquadriasDoMedido: a
   parede, a cor e a caixa são as medidas; o que se inventa é a esquadria) e os
   PROVISÓRIOS do OpenStreetMap (visor.js → criarEdificacoes: a planta e a
   altura são as do cadastro; a aparência inteira é ilustrativa, e a ficha diz).
   ============================================================ */

const sorte = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const semente = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/* ---------- o atlas: 8 × 8 casas de 256 ---------- */
const LETREIROS = [['MERCADINHO', '#b3261e', '#fff'], ['BAR E LANCHES', '#f2c21a', '#8e1510'], ['PADARIA', '#7a3b17', '#ffe9b8'], ['AUTO PEÇAS', '#123f86', '#fff'], ['BORRACHARIA', '#f5f2ea', '#141414'], ['CABELEIREIRO', '#d6308a', '#fff'], ['AÇOUGUE', '#fff', '#c01818'], ['MATERIAL DE CONSTRUÇÃO', '#e8620c', '#fff'],
  ['PET SHOP', '#1f8f7a', '#fff'], ['DEPÓSITO DE BEBIDAS', '#0e5c2f', '#ffe14a'], ['VIDRAÇARIA', '#dfeaf0', '#17466e'], ['MOTO PEÇAS', '#1b1b1d', '#ffb300'], ['HORTIFRUTI', '#4b9b2f', '#fff'], ['FARMÁCIA', '#f8f8f6', '#0c7a3c'], ['MÓVEIS USADOS', '#5b3a86', '#fff'], ['ÓTICA', '#0c2f4a', '#8fe0ff']];
const Q = { // casa: [coluna, linha, larg, alt] em casas de 256
  jan: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i, 0, 1, 1]),
  porta: [0, 1, 2, 3, 4, 5].map(i => [i / 2, 1, .5, 1]), caixilho: [3, 1, 1, 1], portao: [[4, 1, 1, 1], [5, 1, 1, 1], [6, 1, 1, 1]], ar: [7, 1, .5, .5], medidor: [7.5, 1, .5, .5], vent: [7, 1.5, .5, .5],
  enrolar: [0, 1, 2, 3].map(i => [i, 2, 1, 1]), loja: [4, 5, 6, 7].map(i => [i, 2, 1, 1]).concat([0, 1, 2, 3].map(i => [i, 3, 1, 1])), vitrine: [4, 5, 6, 7].map(i => [i, 3, 1, 1]),
  letreiro: LETREIROS.map((_, i) => [(i % 4) * 2, 4 + (i >> 2) / 2, 2, .5]), grafite: [0, 1, 2, 3].map(i => [i * 2, 6, 2, 1]), picho: [0, 1, 2, 3].map(i => [i * 2, 7, 2, 1]),
};
function desenhar(S) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = sorte(77); x.scale(S / 2048, S / 2048);
  const em = ([a, b, l, h], f, folga = 0) => { x.save(); x.translate(a * 256 + folga, b * 256 + folga); x.beginPath(); x.rect(0, 0, l * 256 - folga * 2, h * 256 - folga * 2); x.clip(); f(l * 256 - folga * 2, h * 256 - folga * 2); x.restore(); };
  const ret = (cor, a, b, l, h) => { x.fillStyle = cor; x.fillRect(a, b, l, h); }, deg = (a, b, l, h, ...cs) => { const g = x.createLinearGradient(0, b, 0, b + h); cs.forEach((k, i) => g.addColorStop(i / (cs.length - 1), k)); ret(g, a, b, l, h); };
  const vidro = (a, b, l, h, esc = 0) => { deg(a, b, l, h, esc ? '#28343b' : '#5d7480', esc ? '#141b1f' : '#26333a', '#12181b'); x.save(); x.beginPath(); x.rect(a, b, l, h); x.clip(); x.globalAlpha = .28; x.fillStyle = '#dcebf2'; x.beginPath(); x.moveTo(a + l * .1, b + h); x.lineTo(a + l * .55, b); x.lineTo(a + l * .85, b); x.lineTo(a + l * .4, b + h); x.fill(); x.restore(); };
  const sombra = (a, b, l, h, k = .55) => { const g = x.createLinearGradient(0, b, 0, b + h * .3); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ret(g, a, b, l, h * .3); const q = x.createLinearGradient(a, 0, a + l * .13, 0); q.addColorStop(0, `rgba(0,0,0,${k * .7})`); q.addColorStop(1, 'rgba(0,0,0,0)'); ret(q, a, b, l * .13, h); };
  const grade = (a, b, l, h, n, cor, m = 2, esp = 3.4) => { for (const [k, d] of [['rgba(0,0,0,.5)', 3], [cor, 0]]) { x.fillStyle = k; for (let i = 0; i <= n; i++) x.fillRect(a + i / n * (l - esp) + d, b + d, esp, h); for (let j = 0; j <= m; j++) x.fillRect(a + d, b + j / m * (h - esp) + d, l, esp); } };
  const suja = (l, h, n = 40, k = .1) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${40 + r() * 40 | 0},${34 + r() * 30 | 0},${26 + r() * 20 | 0},${r() * k})`; const w = 3 + r() * 16; x.fillRect(r() * l, r() * h * .5, w, h * (.2 + r() * .6)); } };
  // janelas: moldura, vão com sombra, folhas, grade, peitoril com escorrido
  Q.jan.forEach((q, i) => em(q, (L, H) => {
    ret(['#e9e5da', '#cfcac0', '#f1efe9', '#8d8478', '#e6e0d2', '#c9c4ba', '#dedacf', '#b9b2a6'][i], 0, 0, L, H); const a = 13, b = 12, l = L - 26, h = H - 46; ret('#0f1315', a, b, l, h);
    if (i === 0 || i === 5) { for (const k of [0, 1]) { vidro(a + 7 + k * l / 2, b + 7, l / 2 - 12, h - 14); x.strokeStyle = '#c9ced1'; x.lineWidth = 7; x.strokeRect(a + 4 + k * l / 2, b + 4, l / 2 - 6, h - 8); } if (i === 0) grade(a, b, l, h, 11, '#f2f0ea', 3); else { ret('rgba(236,226,204,.85)', a + 10, b + 9, l * .34, h - 18); for (let k = 0; k < 9; k++) ret('rgba(120,105,80,.25)', a + 12 + k * l * .037, b + 9, 3, h - 18); } }
    else if (i === 1 || i === 6) { for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) { vidro(a + 5 + k * l / 4, b + 5 + j * h / 4, l / 4 - 8, h / 4 - 8, (k + j) & 1); } x.strokeStyle = i === 1 ? '#5a4634' : '#2f4a63'; x.lineWidth = 6; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(a + k * l / 4, b); x.lineTo(a + k * l / 4, b + h); x.moveTo(a, b + k * h / 4); x.lineTo(a + l, b + k * h / 4); x.stroke(); } }
    else if (i === 2 || i === 7) { for (const k of [0, 1]) { ret(i === 2 ? '#e8ebec' : '#7b4a26', a + 3 + k * l / 2, b + 3, l / 2 - 5, h - 6); for (let y = b + 14; y < b + h - 14; y += 9) { ret('rgba(0,0,0,.42)', a + 14 + k * l / 2, y, l / 2 - 28, 3.4); ret('rgba(255,255,255,.35)', a + 14 + k * l / 2, y + 3.4, l / 2 - 28, 2); } } }
    else if (i === 3) { vidro(a + 5, b + 5, l - 10, h - 10, 1); grade(a, b, l, h, 9, '#22292c', 2, 5); x.strokeStyle = '#22292c'; x.lineWidth = 4; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(a + l * (.125 + k * .25), b + h / 2, l * .1, 0, 7); x.stroke(); } }
    else { for (const k of [0, 1, 2]) { vidro(a + 5 + k * l / 3, b + 5, l / 3 - 7, h - 10, k === 1); } x.strokeStyle = '#2b2f31'; x.lineWidth = 8; x.strokeRect(a + 3, b + 3, l - 6, h - 6); for (const k of [1, 2]) ret('#2b2f31', a + k * l / 3 - 4, b, 8, h); ret('#2b2f31', a, b + h * .3, l, 7); }
    sombra(a, b, l, h); deg(4, H - 32, L - 8, 14, '#f2efe8', '#b5afa4'); ret('rgba(0,0,0,.4)', 4, H - 18, L - 8, 6); ret('rgba(70,60,48,.35)', 14, H - 12, 9, 12); ret('rgba(70,60,48,.35)', L - 30, H - 12, 12, 12);
  }));
  // portas de casa
  Q.porta.forEach((q, i) => em(q, (L, H) => { ret('#cdc7bb', 0, 0, L, H); const a = 9, b = 9, l = L - 18, h = H - 9, cor = ['#6d4022', '#e8e8e6', '#2d5a7c', '#8b2d22', '#3a3d3f', '#54705a'][i]; ret(cor, a, b, l, h);
    if (i === 4) { vidro(a + 8, b + 8, l - 16, h - 16); ret('#c9ced1', a + l / 2 - 3, b, 6, h); ret('#eee', a + l * .62, b + h * .45, 5, 40); } else if (i & 1) { for (let y = b + 16; y < b + h - 14; y += 15) { ret('rgba(0,0,0,.28)', a + 10, y, l - 20, 5); ret('rgba(255,255,255,.22)', a + 10, y + 5, l - 20, 3); } vidro(a + 20, b + 22, l - 40, h * .2); } else for (const [u, v, w, t] of [[.12, .06, .76, .36], [.12, .5, .32, .42], [.56, .5, .32, .42]]) { ret('rgba(0,0,0,.3)', a + l * u, b + h * v, l * w, h * t); ret(cor, a + l * u + 5, b + h * v + 6, l * w - 7, h * t - 9); ret('rgba(255,255,255,.12)', a + l * u + 9, b + h * v + 10, l * w - 16, h * t - 18); }
    x.fillStyle = '#d9c27a'; x.beginPath(); x.arc(a + l * .88, b + h * .5, 5, 0, 7); x.fill(); sombra(a, b, l, h, .45); }));
  em(Q.caixilho, (L, H) => { ret('#b9c0c4', 0, 0, L, H); for (let k = 0; k < 2; k++) for (const [v, t] of [[.03, .28], [.34, .3], [.67, .3]]) { const a = k * L / 2 + 6, l = L / 2 - 12, b = H * v, h = H * t; vidro(a, b, l, h, (k + v * 10 | 0) & 1); if (k === 0 && v > .3 && v < .5) ret('rgba(225,222,205,.6)', a, b, l * .6, h); } ret('rgba(0,0,0,.35)', 0, 0, L, 9); ret('#8d969b', L - 5, 0, 5, H); });
  Q.portao.forEach((q, i) => em(q, (L, H) => { ret('#121314', 0, 0, L, H); if (i === 0) { deg(0, 0, L, H, '#20262a', '#3a3f3e', '#6a675f'); grade(0, 0, L, H, 22, '#e9e9e6', 3, 5); }
    else if (i === 1) { deg(0, 0, L, H, '#dfe0de', '#f4f4f2', '#d5d5d2'); for (let k = 0; k < 24; k++) { ret('rgba(0,0,0,.3)', k * L / 24, 0, 2.4, H); ret('rgba(255,255,255,.6)', k * L / 24 + 3, 0, 2, H); } for (const v of [.02, .5, .97]) ret('rgba(0,0,0,.35)', 0, H * v, L, 5); ret('rgba(0,0,0,.6)', L / 2 - 2, 0, 4, H); }
    else { for (let k = 0; k < 14; k++) { deg(0, k * H / 14, L, H / 14 - 5, '#b77f4c', '#8a5527'); } ret('#30261d', 0, 0, 9, H); ret('#30261d', L - 9, 0, 9, H); ret('#30261d', L / 2 - 4, 0, 8, H); } sombra(0, 0, L, H, .5); suja(L, H, 12); }));
  em(Q.ar, (L, H) => { deg(0, 0, L, H, '#f1f1ee', '#cfcfca'); x.fillStyle = '#2c3032'; x.beginPath(); x.arc(L * .42, H * .5, H * .36, 0, 7); x.fill(); x.strokeStyle = '#9da2a4'; x.lineWidth = 2; for (let k = 1; k < 6; k++) { x.beginPath(); x.arc(L * .42, H * .5, H * .06 * k, 0, 7); x.stroke(); } for (let k = 0; k < 7; k++) ret('#8d9294', L * .84, H * (.2 + k * .09), L * .1, 4); });
  em(Q.medidor, (L, H) => { ret('#8f938f', 0, 0, L, H); ret('#c6c9c4', 6, 6, L - 12, H - 12); vidro(L * .25, H * .2, L * .5, H * .35); ret('#5c605c', L * .3, H * .7, L * .4, 6); });
  em(Q.vent, (L, H) => { ret('#ccc6ba', 0, 0, L, H); ret('#15191b', 9, 9, L - 18, H - 22); for (let k = 0; k < 5; k++) { deg(11, 13 + k * (H - 30) / 5, L - 22, (H - 30) / 5 - 4, '#a9c0c9', '#54707b'); } ret('#a7a094', 2, H - 11, L - 4, 9); });
  // porta de enrolar: quase branca, para a cor do vértice pintar
  const lamina = (L, h0, h1) => { deg(0, h0, L, h1 - h0, '#c9cac8', '#f0f0ee', '#d9d9d6'); for (let y = h0; y < h1; y += 10) { ret('rgba(0,0,0,.33)', 0, y, L, 2.6); ret('rgba(255,255,255,.75)', 0, y + 4, L, 2.4); } };
  const trilho = (L, H) => { ret('#7d8182', 0, 0, 7, H); ret('#7d8182', L - 7, 0, 7, H); };
  Q.enrolar.forEach((q, i) => em(q, (L, H) => { lamina(L, 0, H); if (i === 1) { ret('#555', L * .36, H * .3, L * .28, H * .7); lamina2(L * .37, H * .31, L * .26, H * .69); } if (i === 2) riscos(L, H, 3, '#1d1d22', 5); if (i === 3) { x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 5; x.strokeRect(L * .08, H * .12, L * .84, H * .4); riscos(L, H * .8, 2, '#3b3f8a', 7); }
    trilho(L, H); ret('#6b6e6e', 0, H - 12, L, 12); ret('#222', L / 2 - 18, H - 22, 36, 9); sombra(0, 0, L, H, .5); suja(L, H, 26, .14); }));
  function lamina2(a, b, l, h) { x.save(); x.translate(a, b); x.beginPath(); x.rect(0, 0, l, h); x.clip(); lamina(l, 0, h); x.restore(); }
  // pichação: letras altas e finas de um traço só, cada uma diferente da outra (nenhuma forma palavra)
  function riscos(L, H, n, cor, esp) { const T = [[0, .2, .5, 0, 1, .3, .4, .5, .9, 1, .1, .85], [.2, 0, .2, 1, -.1, .8, .5, .8], [0, .5, 1, 0, .5, .5, 1, 1, .3, .7], [.5, 0, .1, .4, .9, .45, .3, 1.15], [0, 0, .9, .15, .15, .55, .8, .6, .1, 1.1], [.6, 0, .6, .8, .2, 1, 0, .6, 1, .5], [.1, .3, .5, -.1, .9, .3, .5, .7, .5, 1.1], [0, .1, .4, 1, .55, .2, 1, .9, 1.1, -.1]]; x.strokeStyle = cor; x.lineCap = 'round'; x.lineJoin = 'round';
    for (let k = 0; k < n; k++) { const alt = H * (.26 + r() * .3) / Math.sqrt(n), y0 = H * (.12 + k / n * .72 + r() * .1); let a = L * (.04 + r() * .22); const m = 3 + r() * 4 | 0; for (let i = 0; i < m && a < L * .88; i++) { const g = T[r() * T.length | 0], w = alt * (.25 + r() * .55), h = alt * (.8 + r() * .45), sk = (r() - .5) * .3 * w; x.lineWidth = esp * (.75 + r() * .4); x.beginPath(); for (let j = 0; j < g.length; j += 2) { const u = a + g[j] * w + sk * (1 - g[j + 1]), v = y0 + g[j + 1] * h; j ? x.lineTo(u, v) : x.moveTo(u, v); } if (r() < .3) x.lineTo(a + w * 1.7, y0 + h * (1.05 + r() * .1)); x.stroke(); a += w * (1.2 + r() * .35); } } }
  // loja aberta: fundo escuro em perspectiva, prateleira cheia, luz fria no teto, balcão, piso claro na entrada
  const CORES = ['#8a4238', '#a8904a', '#3f5d7a', '#566b4a', '#b5b1a5', '#94603a', '#5c4a5e', '#4d7072', '#b09c7c', '#4a3a2c'];
  const interior = (L, H, t) => {
    deg(0, 0, L, H, '#2b2e2e', '#4a4740', '#5b554a'); const a = L * .2, b = H * .16, l = L * .6, h = H * .5; ret(['#8f8a7c', '#7c8a8d', '#93806a', '#87907f'][t % 4], a, b, l, h);
    x.fillStyle = '#a49b8b'; x.beginPath(); x.moveTo(0, H); x.lineTo(a, b + h); x.lineTo(a + l, b + h); x.lineTo(L, H); x.fill(); x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(a, b); x.lineTo(a, b + h); x.lineTo(0, H); x.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.moveTo(L, 0); x.lineTo(a + l, b); x.lineTo(a + l, b + h); x.lineTo(L, H); x.fill();
    for (let j = 0; j < 5; j++) { const y = b + h * (.1 + j * .19); ret('#3a342c', a, y + h * .14, l, 3.5); for (let u = a + 3; u < a + l - 6;) { const w = 4 + r() * 9, k = h * (.07 + r() * .07); ret(CORES[r() * 10 | 0], u, y + h * .14 - k, w, k); u += w + 1; } }
    for (const lado of [0, 1]) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const u = i / 6, X = lado ? L - u * (L - a - l) : u * a, y0 = u * b, y1 = H - u * (H - b - h), y = y0 + (y1 - y0) * (.25 + j * .17), k = (y1 - y0) * .1 * (.6 + r() * .5); ret(CORES[r() * 10 | 0], lado ? X - a / 7 : X, y - k, a / 7.5, k); }
    x.fillStyle = 'rgba(245,250,255,.95)'; for (const v of [.045, .1]) { x.beginPath(); x.moveTo(L * (.3 + v), H * v); x.lineTo(L * (.7 - v), H * v); x.lineTo(L * (.69 - v), H * (v + .018)); x.lineTo(L * (.31 + v), H * (v + .018)); x.fill(); }
    const g = x.createRadialGradient(L / 2, H * .15, 4, L / 2, H * .2, L * .6); g.addColorStop(0, 'rgba(255,250,232,.5)'); g.addColorStop(1, 'rgba(255,250,232,0)'); ret(g, 0, 0, L, H);
    if (t & 1) { deg(L * .1, H * .62, L * .48, H * .3, '#efe9dc', '#9b9384'); ret('#4c3a28', L * .08, H * .6, L * .52, 8); for (let i = 0; i < 7; i++) ret(CORES[r() * 10 | 0], L * (.12 + i * .062), H * .55, 11, H * .05); } else for (let i = 0; i < 3; i++) { const u = L * (.12 + i * .27); ret('#c7b28b', u, H * .74, L * .2, H * .2); for (let k = 0; k < 14; k++) { x.fillStyle = CORES[(i * 3 + (r() * 2 | 0)) % 10]; x.beginPath(); x.arc(u + r() * L * .2, H * (.72 + r() * .05), 8, 0, 7); x.fill(); } }
  };
  const penumbra = (L, H) => { deg(0, 0, L, H, 'rgba(8,10,11,.62)', 'rgba(8,10,11,.42)', 'rgba(8,10,11,.12)'); };
  Q.loja.forEach((q, i) => em(q, (L, H) => { interior(L, H, i); penumbra(L, H); if (i % 4 === 2) lamina2(0, 0, L, H * .34); else { lamina2(0, 0, L, 16); } trilho(L, H); sombra(0, i % 4 === 2 ? H * .34 : 16, L, H, .6); ret('#b7afa2', 0, H - 8, L, 8); }));
  Q.vitrine.forEach((q, i) => em(q, (L, H) => { interior(L, H, i + 5); penumbra(L, H); ret('rgba(150,185,200,.26)', 0, 0, L, H); x.globalAlpha = .3; x.fillStyle = '#e6f2f7'; x.beginPath(); x.moveTo(L * .05, H); x.lineTo(L * .4, 0); x.lineTo(L * .62, 0); x.lineTo(L * .27, H); x.fill(); x.globalAlpha = 1; const m = ['#d4d8da', '#26292b', '#d4d8da', '#7d2320'][i]; for (const u of [0, .33, .66, .97]) ret(m, L * u, 0, 8, H); ret(m, 0, 0, L, 9); ret(m, 0, H * .2, L, 6); ret(['#a5a096', '#6d2a25', '#dad5ca', '#3b4a54'][i], 0, H * .84, L, H * .16); ret(m, 0, H * .83, L, 6); sombra(0, 0, L, H, .4); }));
  // letreiros inventados: lona ou chapa pintada, sem marca e sem telefone
  LETREIROS.forEach(([t, f, p], i) => em(Q.letreiro[i], (L, H) => { ret(f, 0, 0, L, H); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); ret(g, 0, 0, L, H); if (i % 3 === 0) { ret(p, 0, H * .84, L, 7); } if (i % 3 === 1) { x.fillStyle = p; x.globalAlpha = .25; x.beginPath(); x.moveTo(0, H); x.lineTo(L * .16, 0); x.lineTo(0, 0); x.fill(); x.beginPath(); x.moveTo(L, H); x.lineTo(L * .84, H); x.lineTo(L, 0); x.fill(); x.globalAlpha = 1; }
    x.fillStyle = p; x.textAlign = 'center'; x.textBaseline = 'middle'; let k = 84; do { x.font = `900 ${k}px "Arial Black", Arial, sans-serif`; k -= 3; } while (x.measureText(t).width > L * .86); x.fillText(t, L / 2, H * .52); x.strokeStyle = 'rgba(40,40,40,.65)'; x.lineWidth = 6; x.strokeRect(1, 1, L - 2, H - 2); suja(L, H, 14, .12); }));
  // grafismo inventado (formas e bichos geométricos) e pichação: fundo transparente
  Q.grafite.forEach((q, i) => em(q, (L, H) => { const P = [['#12b5b0', '#ffd23f', '#ef476f', '#16243a', '#fff'], ['#ff7b2e', '#3a2a78', '#8be04e', '#101018', '#ffe9c9'], ['#2f7bff', '#ff4fa3', '#ffe14a', '#111', '#e9fbff'], ['#1c8c4e', '#f4b321', '#f6efe0', '#1a1a1a', '#d5422b']][i];
    x.globalAlpha = .96; x.fillStyle = P[0]; x.beginPath(); x.moveTo(6, H * .95); for (let u = 0; u <= 12; u++) x.lineTo(8 + u / 12 * (L - 16), H * (.1 + .1 * Math.sin(u * 1.7 + i) + r() * .04)); x.lineTo(L - 8, H * .95); x.fill();
    if (i % 2 === 0) { for (let k = 0; k < 9; k++) { x.fillStyle = P[1 + k % 3]; x.beginPath(); x.ellipse(L * (.1 + k * .1), H * (.35 + .3 * ((k * 7 % 5) / 5)), 34 + r() * 30, 20 + r() * 26, r() * 3, 0, 7); x.fill(); x.strokeStyle = P[3]; x.lineWidth = 6; x.stroke(); }
      const cx = L * .5, cy = H * .56; x.fillStyle = P[4]; x.beginPath(); x.ellipse(cx, cy, 92, 78, 0, 0, 7); x.fill(); x.lineWidth = 9; x.stroke(); for (const s of [-1, 1]) { x.fillStyle = P[1]; x.beginPath(); x.arc(cx + s * 38, cy - 12, 26, 0, 7); x.fill(); x.stroke(); x.fillStyle = P[3]; x.beginPath(); x.arc(cx + s * 34, cy - 8, 11, 0, 7); x.fill(); } x.beginPath(); x.moveTo(cx - 14, cy + 16); x.lineTo(cx + 14, cy + 16); x.lineTo(cx, cy + 46); x.fill(); }
    else { x.lineJoin = 'round'; for (let k = 0; k < 5; k++) { const a = L * (.07 + k * .18), w = L * .16, b = H * (.24 + .06 * (k & 1)), h = H * .56; const f = () => { x.beginPath(); x.moveTo(a, b + h); x.lineTo(a + w * .1, b); x.lineTo(a + w * .55, b - 12); x.lineTo(a + w, b + h * .25); x.lineTo(a + w * .6, b + h * .45); x.lineTo(a + w * 1.02, b + h); x.lineTo(a + w * .6, b + h * .92); x.lineTo(a + w * .42, b + h * .6); x.lineTo(a + w * .34, b + h * 1.02); x.closePath(); }; x.save(); x.translate(9, 9); f(); x.fillStyle = P[3]; x.fill(); x.restore(); f(); const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, P[1]); g.addColorStop(1, P[2]); x.fillStyle = g; x.fill(); x.strokeStyle = P[3]; x.lineWidth = 9; x.stroke(); x.strokeStyle = P[4]; x.lineWidth = 3; x.stroke(); } }
    x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 90; k++) { x.beginPath(); x.arc(r() * L, H * (1 - r() * r() * .9), 1 + r() * 5, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over'; }));
  Q.picho.forEach((q, i) => em(q, (L, H) => { x.globalAlpha = .85; riscos(L, H, 1 + i % 2, ['#17171a', '#20242c', '#7a1420', '#1b2a66'][i], 9); x.globalAlpha = 1; }));
  // a cor segue por baixo do transparente: sem isto a borda do grafite sai preta nos mipmaps
  return c;
}
let _atlas = null;
export function atlas(THREE, alta) {
  if (_atlas) return _atlas; const t = new THREE.CanvasTexture(desenhar(alta ? 2048 : 1536)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = alta ? 8 : 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return _atlas = t;
}

/* ---------- reboco, bloco e telha no fragmento ---------- */
export const GLSL_CASA = `
  float cH(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float cR(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(cH(i), cH(i+vec2(1,0)), f.x), mix(cH(i+vec2(0,1)), cH(i+vec2(1,1)), f.x), f.y); }
  vec3 casaN = vec3(0.);
  // u corre na parede, h acima do chão, a abaixo do topo, s sorteio do imóvel; tipo 0 pintura, 1 bloco de concreto, 2 tijolo baiano
  vec3 casaParede(vec3 c, float u, float h, float a, float s, float tipo, float d) {
    float de = 1. - smoothstep(18., 60., d), H = h + a, m1 = cR(vec2(u * .55 + s * 31., h * .5)), m2 = cR(vec2(u * 2.7, h * 2.1 + s * 9.)), l0 = dot(c, vec3(.3, .6, .1));
    if (tipo > .5) { bool ba = tipo > 1.5; vec2 t = ba ? vec2(.30, .20) : vec2(.40, .20), q = vec2(u / t.x, h / t.y); q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q), w = fwidth(q) + .001; float k = cH(floor(q) + s), j = max(smoothstep(.06 + w.x, .0, min(f.x, 1. - f.x)), smoothstep(.09 + w.y, .0, min(f.y, 1. - f.y))) * (1. - smoothstep(.25, .8, max(w.x, w.y)));
      c *= .82 + .36 * k; if (ba) c *= 1. - .16 * step(.5, fract(f.y * 5.)) * de; c = mix(c, vec3(.42, .40, .37), j * .75);
      float vg = smoothstep(.16, .12, abs(mod(h + .02, 2.95) - 2.8)); c = mix(c, vec3(.36, .35, .33) * (.85 + .3 * m2), vg * step(3., H)); }
    else {
      c *= .90 + .2 * m1; c *= 1. + (cR(vec2(u, h) * 26.) - .5) * .16 * de;
      float bh = .85 + .5 * fract(s * 7.31); if (fract(s * 3.77) > .42 && H > 2.2) { vec3 b = fract(s * 5.3) > .5 ? c * vec3(.50, .46, .47) : c * vec3(.62, .40, .33); c = mix(c, b, smoothstep(.02, -.02, h - bh)); }
      float desc = smoothstep(.60, .66, cR(vec2(u * .9 + s * 17., h * 1.3)) * .7 + m2 * .34) * smoothstep(1.7, .3, min(h, a * 1.6)); vec3 rb = vec3(.40, .37, .33) * (.8 + .4 * m2); c = mix(c, rb, desc * .8);     // descascado: aparece a massa
      c *= 1. - .10 * smoothstep(.10, .05, abs(mod(h, 2.95) - 2.85)) * step(3.6, H);
    }
    float es = smoothstep(.50, .82, cR(vec2(u * 3.1 + s * 5., h * .16))) * smoothstep(2.4, .0, a) + .55 * smoothstep(.62, .9, cR(vec2(u * 7.3, h * .3 + 4.))) * smoothstep(1.2, .0, a);
    c = mix(c, c * vec3(.40, .39, .36), min(1., es) * .75); c *= 1. - .30 * smoothstep(.30, .0, a);                                        // escorrido do beiral
    c = mix(c, vec3(.26, .20, .14) * (.6 + l0), smoothstep(.65, .0, h + (m2 - .5) * .6) * .55);                                            // respingo de terra
    return c;
  }
  // tipo -1: decide pela cor (vermelho é barro, cinza é fibrocimento) e pela inclinação (plano é laje); 0 laje, 1 fibrocimento, 2 barro, 3 zinco
  vec3 casaTelha(vec3 c, vec3 P, vec3 n, float tipo, float dist) {
    if (n.y < 0.) n = -n; float q = length(n.xz); vec2 d = q > .012 ? n.xz / q : vec2(1., 0.); float u = dot(P.xz, vec2(-d.y, d.x)), v = dot(P.xz, d) / max(n.y, .3), T = smoothstep(.010, .03, q), ver = smoothstep(1.10, 1.32, c.r / max(c.b, .003));
    if (tipo > -.5) { T = tipo > .5 ? 1. : 0.; ver = tipo > 1.5 && tipo < 2.5 ? 1. : 0.; }
    vec3 ex = vec3(-d.y, 0., d.x), k = mix(c, dot(c, vec3(.3, .6, .1)) * vec3(1.03, 1., .95), .65 * (1. - ver)); c = k; /* o lilás do cinza é o céu na foto */ float mu = cR(P.xz * .45) * .6 + cR(P.xz * 2.1 + 4.) * .4;
    if (T > .5 && ver > .5) {
      vec2 g = vec2(u / .24, v / .40), w = fwidth(g), f = fract(g); float pu = 1. - smoothstep(.3, .9, w.x), pv = 1. - smoothstep(.3, .9, w.y), t = cH(floor(g)), on = cos(f.x * 6.2832);
      k *= 1. + (.28 * on - .10) * pu; k *= 1. + (t - .5) * .55 * max(pu * pv, .0); k *= 1. - .55 * smoothstep(.80, 1., f.y) * pv; k = mix(k, k * vec3(1.25, .95, .72), step(.82, t) * pu * pv);
      k *= .78 + .44 * mix(cH(floor(vec2(u / .96, v / .8))), .5, .3); casaN = ex * sin(f.x * 6.2832) * .85 * pu + vec3(d.x, 0., d.y) * smoothstep(.75, 1., f.y) * .6 * pv;
      k = mix(k, k * vec3(.42, .44, .36), smoothstep(.52, .78, cR(vec2(u * .9, v * .35) + 9.) * .6 + mu * .4) * .7);                          // limo que desce a água
    } else if (T > .5) {
      float zn = step(2.5, tipo), W = mix(1.02, .98, zn), L = mix(1.75, 5.5, zn); vec2 g = vec2(u / W, v / L), w = fwidth(g), f = fract(g); float t = cH(floor(g) + 3.), o = fract(u / mix(.177, .245, zn)), pu = 1. - smoothstep(.25, .8, fwidth(u) / .18);
      k *= .80 + .40 * t; float cs = smoothstep(.12, .17, o) - smoothstep(.40, .45, o); casaN = ex * mix(sin(o * 6.2832) * .75, (smoothstep(.12, .15, o) - 2. * smoothstep(.15, .18, o) * 0. - smoothstep(.40, .43, o)) * .3, zn) * pu; k *= 1. + mix(cos(o * 6.2832) * .24, cs * .22 - .05, zn) * pu;
      k *= 1. - .5 * smoothstep(.05 + w.y, .0, f.y) * (1. - smoothstep(.2, .7, w.y)); k *= 1. - .25 * smoothstep(.04 + w.x, .0, f.x) * (1. - smoothstep(.2, .7, w.x));
      float su = smoothstep(.42, .8, cR(vec2(u * 2.3, v * .22)) * .65 + mu * .4); k = mix(k, k * mix(vec3(.45, .45, .42), vec3(.80, .50, .34), zn), su * .75);
    } else { vec2 g = P.xz / vec2(1.05, 4.2); float j = smoothstep(.045, .0, fract(g.x)) * (1. - smoothstep(.05, .4, fwidth(g.x))); k *= .72 + .5 * mu; k *= 1. - .35 * j; k = mix(k, k * vec3(.45, .44, .40), smoothstep(.55, .75, cR(P.xz * .8 + 3.)) * .7); k *= .9 + .2 * cH(floor(g)); }
    return k;
  }`;

/* ---------- materiais dos provisórios e das esquadrias ---------- */
let _mats = null;
export function materiais(THREE, alta) {
  if (_mats) return _mats;
  const vao = new THREE.MeshStandardMaterial({ map: atlas(THREE, alta), vertexColors: true, roughness: .55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); vao.name = 'casas_esquadria';
  const corpo = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }); corpo.name = 'casas_corpo';
  corpo.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCasa; varying vec4 vCasa; varying vec3 vCP, vCN;').replace('#include <project_vertex>', '#include <project_vertex>\nvCasa = aCasa; vCN = normal; vCP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCasa; varying vec3 vCP, vCN;' + GLSL_CASA)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 n = normalize(vCN); float t = floor(vCasa.w + .5), d = distance(vCP, cameraPosition);
          if (t < 9.) { if (abs(n.y) < .35) diffuseColor.rgb = casaParede(diffuseColor.rgb, dot(vCP.xz, normalize(vec2(-n.z, n.x))), vCasa.x, vCasa.y, vCasa.z, t, d); }
          else if (t < 19.) diffuseColor.rgb = casaTelha(diffuseColor.rgb, vCP, n, t - 10., d); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normal + (viewMatrix * vec4(casaN, 0.)).xyz);');
  };
  return _mats = { vao, corpo };
}

/* ---------- acumuladores de triângulos soltos (sem índice: a ficha é por triângulo) ---------- */
const novoVao = () => ({ p: [], n: [], uv: [], c: [], b: [] }), novoCorpo = () => ({ p: [], n: [], c: [], k: [], b: [] });
// quadro na parede W, de x (ao longo) e y (acima do pé), em metros
function quadro(V, W, q, x, y, l, h, cor, dono, sai = .03) {
  const e = .8 / 256, u0 = (q[0] + e) / 8, u1 = (q[0] + q[2] - e) / 8, v1 = 1 - (q[1] + e) / 8, v0 = 1 - (q[1] + q[3] - e) / 8, P = (a, b) => [W.o[0] + W.d[0] * a + W.n[0] * sai, W.o[1] + b, W.o[2] + W.d[1] * a + W.n[1] * sai], A = P(x, y), B = P(x + l, y), C = P(x + l, y + h), D = P(x, y + h);
  for (const [p, u, v] of [[A, u0, v0], [B, u1, v0], [C, u1, v1], [A, u0, v0], [C, u1, v1], [D, u0, v1]]) { V.p.push(...p); V.n.push(W.n[0], 0, W.n[1]); V.uv.push(u, v); V.c.push(...cor); } V.b.push(dono, dono);
}
function face(K, P, cor, kk, dono) {   // P: polígono plano convexo, anti-horário visto de fora
  const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
  for (let i = 1; i < P.length - 1; i++) { for (const j of [0, i, i + 1]) { K.p.push(P[j][0], P[j][1], P[j][2]); K.n.push(n[0] / l, n[1] / l, n[2] / l); K.c.push(...cor); K.k.push(...(typeof kk === 'function' ? kk(P[j]) : kk)); } K.b.push(dono); }
}
const LISO = [0, 0, 0, 20];
// caixa apoiada na parede: x ao longo, y acima do pé, s para fora
function caixa(K, W, x, y, l, h, s0, s1, cor, dono, cai = 0) {
  const P = (a, b, s) => [W.o[0] + W.d[0] * a + W.n[0] * s, W.o[1] + b, W.o[2] + W.d[1] * a + W.n[1] * s], X = x + l, Y = y + h;
  face(K, [P(x, y - cai, s1), P(X, y - cai, s1), P(X, Y - cai, s1), P(x, Y - cai, s1)], cor, LISO, dono); face(K, [P(x, Y - cai, s1), P(X, Y - cai, s1), P(X, Y, s0), P(x, Y, s0)], cor, LISO, dono); face(K, [P(x, y, s0), P(X, y, s0), P(X, y - cai, s1), P(x, y - cai, s1)], cor.map(v => v * .7), LISO, dono);
  face(K, [P(x, y, s0), P(x, y - cai, s1), P(x, Y - cai, s1), P(x, Y, s0)], cor, LISO, dono); face(K, [P(X, y - cai, s1), P(X, y, s0), P(X, Y, s0), P(X, Y - cai, s1)], cor, LISO, dono);
}
function cilindro(K, cx, y, cz, r0, r1, h, cor, dono, n = 10, tampa = true) {
  const A = [], B = []; for (let i = 0; i < n; i++) { const a = -i / n * 6.2832; A.push([cx + Math.cos(a) * r0, y, cz + Math.sin(a) * r0]); B.push([cx + Math.cos(a) * r1, y + h, cz + Math.sin(a) * r1]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const k0 = K.n.length; face(K, [A[i], A[j], B[j], B[i]], cor, LISO, dono); [i, j, j, i, j, i].forEach((q, m) => { const a = -q / n * 6.2832; K.n[k0 + m * 3] = Math.cos(a); K.n[k0 + m * 3 + 1] = 0; K.n[k0 + m * 3 + 2] = Math.sin(a); }); } if (tampa) face(K, B, cor, LISO, dono);
}
const srgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); };
const TOLDOS = ['#1f6b3a', '#a51f1f', '#1d4f91', '#e2a81c', '#d9d6cc', '#6b2f1c', '#24767a'].map(srgb), ROLOS = ['#e8e8e4', '#cfd2d2', '#7fa3c4', '#b9c7a2', '#d7b24a', '#a34a37', '#8e9294', '#4f7b8f'].map(srgb), BRANCO = [1, 1, 1], CIMENTO = srgb('#a8a297');

// W: { o:[x,y,z] pé esquerdo visto de fora, d:[dx,dz], n:[nx,nz], L, H, livre(x0,y0,x1,y1)? }
const LET = { n: 3 };   // letreiros em rodízio: duas padarias vizinhas entregam a cópia
export function fachada(V, K, W, tipo, chave, dono, o = {}) {
  const r = sorte(semente(chave)), L = W.L, H = W.H, livre = W.livre || (() => true), relevo = o.relevo !== false, um = a => a[r() * a.length | 0];
  const tom = () => { const t = .82 + r() * .18; return [t, t, t]; };
  const ocupa = [], poe = (q, x, y, l, h, cor = BRANCO) => { if (ocupa.some(q => q[0] < x + l && q[2] > x && q[1] < y + h && q[3] > y) || x < .12 || x + l > L - .12 || y + h > H - .08 || !livre(x, Math.max(.05, y), x + l, y + h)) return false; ocupa.push([x, y, x + l, y + h]); quadro(V, W, q, x, y, l, h, cor, dono); return true; };
  const janela = (x, y, l = 1.4, h = 1.2, q = um(Q.jan)) => { if (!poe(q, x, y, l, h, tom())) return false; if (relevo && o.peitoril) caixa(K, W, x - .06, y - .02, l + .12, .07, 0, .13, CIMENTO, dono); return true; };
  const andares = Math.max(1, Math.floor((H - .35) / 2.75)), pe = andares > 1 ? Math.min(3.15, H / andares) : 3;
  const alto = (x0, l) => { for (let f = 1; f < andares; f++) { const n = Math.max(1, Math.floor(l / 2.7)), w = Math.min(1.5, l / n - .7), q = o.jan ?? um(Q.jan); for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * l / n - w / 2; if (r() < .9) janela(x, f * pe + .95, w, Math.min(1.25, H - f * pe - 1.2), q); if (relevo && r() < .16) { const y = f * pe + .25; if (livre(x, y, x + .8, y + .55)) { caixa(K, W, x, y, .8, .55, 0, .3, [.8, .8, .77], dono); quadro(V, W, Q.ar, x, y, .8, .55, BRANCO, dono, .32); } } } } };
  if (tipo === 'loja') {
    const n = Math.max(1, Math.round(L / (4.6 + r() * 1.6))), lw = L / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * lw, h = Math.min(H - .35, 2.55 + r() * .35), k = r(); let w = Math.min(lw - .55, 2.7 + r() * 1.7), x = x0 + .28; if (h < 1.9 || w < 1.3) continue;
      const porta = lw - w > 1.75; if (!porta) x = x0 + (lw - w) / 2;
      const ok = k < .40 ? poe(um(Q.loja), x, 0, w, h) : k < .62 ? poe(um(Q.vitrine), x, 0, w, h) : poe(um(Q.enrolar), x, 0, w, h, um(ROLOS));
      if (porta) poe(um(Q.porta), x0 + lw - 1.25, 0, .9, 2.12, tom());
      if (ok && !o.temNome && H > h + .75) { const sh = Math.min(.95, H - h - .3, andares > 1 ? pe - h + .55 : 9), sw = Math.min(lw - .3, w + .7); if (sh > .45 && r() < .86) { const q = Q.letreiro[(LET.n = (LET.n + 7) % 16)], sx = x + w / 2 - sw / 2, sy = h + .16; if (sx > .1 && sx + sw < L - .1 && livre(sx, sy, sx + sw, sy + sh)) { if (relevo) { caixa(K, W, sx, sy, sw, sh, 0, .16, [.25, .25, .25], dono); quadro(V, W, q, sx, sy, sw, sh, tom(), dono, .18); } else quadro(V, W, q, sx, sy, sw, sh, tom(), dono, .05); } } }
      if (ok && relevo && r() < .5) { const t = um(TOLDOS), cai = .45, fora = 1.0 + r() * .35; caixa(K, W, x - .1, h + .02, w + .2, .05, .02, fora, t, dono, cai); caixa(K, W, x - .1, h - cai - .16, w + .2, .2, fora - .03, fora, t.map(v => v * .8), dono); }
      alto(x0, lw);
    }
  } else if (tipo === 'galpao') {
    const n = Math.max(1, Math.round(L / 9)), lw = L / n; for (let i = 0; i < n; i++) { const w = Math.min(4.4, lw - 1.2), h = Math.min(H - .7, 3.9), x = i * lw + (lw - w) / 2 - (lw > 7 ? .9 : 0); if (w > 1.6) poe(r() < .3 ? um(Q.loja) : um(Q.enrolar), x, 0, w, h, um(ROLOS)); if (lw > 7) poe(um(Q.porta), x + w + .7, 0, .9, 2.1); if (H > 5.6) for (let k = 0; k < Math.floor(lw / 2.4); k++) poe(Q.jan[6], i * lw + .5 + k * 2.4, H - 1.35, 1.7, .8); }
    if (relevo && !o.temNome && H > 5) { const sw = Math.min(L - 1, 5.6); if (r() < .6) poe(um(Q.letreiro), (L - sw) / 2, Math.min(H - 1.5, 4.15), sw, 1.05); }
  } else if (tipo === 'casa') {
    const n = Math.max(1, Math.floor(L / 2.9)), l = L / n, g = L > 6.5 ? r() * n | 0 : -1, p = n > 1 ? (g + 1 + (r() * (n - 1) | 0)) % n : -1;
    for (let i = 0; i < n; i++) { const c = i * l + l / 2; if (i === g) poe(um(Q.portao), c - 1.3, 0, 2.6, Math.min(2.3, H - .5), r() < .5 ? um(ROLOS) : BRANCO); else if (i === p) poe(um(Q.porta), c - .45, 0, .9, Math.min(2.12, H - .4), tom()); else janela(c - .7, 1.0, 1.4, Math.min(1.2, H - 1.4)); }
    alto(0, L);
  } else if (tipo === 'lado') {
    const n = Math.floor(L / 3.4); for (let i = 0; i < n; i++) { const c = (i + .5) * L / n; for (let f = 0; f < andares; f++) { const k = r(); if (k < .3) janela(c - .6, f * pe + 1.05, 1.2, Math.min(1.1, H - f * pe - 1.4)); else if (k < .5) poe(Q.vent, c - .3, f * pe + 1.6, .6, .55); } }
    if (L > 5 && r() < (o.pinta ?? .4)) { const w = Math.min(L - .8, 4.6 + r() * 2), h = Math.min(H - .5, 2.3), q = um(r() < .55 ? Q.grafite : Q.picho); if (h > 1.3) for (let k = 0; k < 6 && !poe(q, .15 + (L - w - .3) * r(), .2, w, h); k++); }
  } else if (tipo === 'muro') {
    for (let x = .4 + r() * 5; x < L - 3; x += 5.5 + r() * 9) { const w = Math.min(L - x - .3, H * 2.1); if (w < 2) break; poe(um(r() < .4 ? Q.grafite : Q.picho), x, .12, w, H - .3); }
  } else if (tipo === 'caixilho') { const n = Math.max(1, Math.round(L / 1.55)); for (let i = 0; i < n; i++) quadro(V, W, Q.caixilho, i * L / n, .02, L / n, H - .04, o.cor || BRANCO, dono, .02); }
}

function malhaVao(THREE, V) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(V.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(V.c, 3)); return g; }
function malhaCorpo(THREE, K) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(K.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(K.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K.c, 3)); g.setAttribute('aCasa', new THREE.Float32BufferAttribute(K.k, 4)); return g; }

/* ============================================================
   O ENTORNO MEDIDO, SEM FOTO
   L: paredes cruas [{ el, id, nome, ca, tri:[[a,b,c]…] (pontos no mundo do pacote), cor:[r,g,b] linear, foto }]
   rua(x, z) → distância até o eixo da avenida (na origem do pacote) ou nada.
   ============================================================ */
const COMERCIO = /comerc|loja|imóvel|sal[aã]o|ag[eê]ncia|dep[oó]sito|posto|conjunto|oficina|bar\b|mercad/i, GALPAO = /galp|telheiro|desmanche|estoque/i;
export function esquadriasDoMedido(THREE, L, { alta, rua, chao: solo } = {}) {
  const V = novoVao(), K = novoCorpo(), por = new Map(); LET.n = 3;
  for (const c of L) {   // só o que está em pé e é plano
    const [a, b, d] = c.tri[0], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = Math.hypot(...n); if (m < .01 || Math.abs(n[1] / m) > .15) continue;
    const q = Math.hypot(n[0], n[2]); c.n = [n[0] / q, n[2] / q]; c.d = [c.n[1], -c.n[0]]; const P = c.tri.flat(), s = P.map(p => p[0] * c.d[0] + p[2] * c.d[1]), y = P.map(p => p[1]);
    c.s0 = Math.min(...s); c.s1 = Math.max(...s); c.y0 = Math.min(...y); c.y1 = Math.max(...y); c.f = a[0] * c.n[0] + a[2] * c.n[1]; (por.get(c.el) || por.set(c.el, []).get(c.el)).push(c);
  }
  const dentro = (T, s, y) => T.some(t => { const [a, b, c] = t, f = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (s - p[0]), x = f(a, b), z = f(b, c), w = f(c, a); return x >= -.02 && z >= -.02 && w >= -.02 || x <= .02 && z <= .02 && w <= .02; });
  for (const [el, C] of por) {
    const nome = C[0].nome || '', id = C[0].id, area = c => (c.s1 - c.s0) * (c.y1 - c.y0), pe = Math.min(...C.map(c => c.y0));
    const base = C.filter(c => c.foto && c.s1 - c.s0 > 2.2 && c.y1 - c.y0 > (c.ca === 'muros' ? 1.4 : 2.3)).sort((a, b) => area(b) - area(a));
    const escola = /^ES-/.test(id); if (escola) { for (const c of C) if (c.foto && /^ES-(EE|CRECHE)/.test(id) && c.s1 - c.s0 > 6 && c.y1 - c.y0 > 1.5 && c.y1 - c.y0 < 2.1 && c.tri.length === 2 && Math.max(...c.cor) < .32) { const o = c.s0; fachada(V, K, { o: [c.d[0] * o + c.n[0] * c.f, c.y0, c.d[1] * o + c.n[1] * c.f], d: c.d, n: c.n, L: c.s1 - o, H: c.y1 - c.y0 }, 'caixilho', id, el, { cor: c.cor.map(v => Math.min(1.6, .55 + v * 2.4)) }); } continue; }
    // a frente: a parede larga que olha para a avenida (ou a mais larga, longe dela)
    const nota = c => { const x = c.d[0] * (c.s0 + c.s1) / 2 + c.n[0] * c.f, z = c.d[1] * (c.s0 + c.s1) / 2 + c.n[1] * c.f; const a = rua ? rua(x, z) - rua(x + c.n[0] * 3, z + c.n[1] * 3) : 0; return Math.min(12, c.s1 - c.s0) * (1 + a * .6); };
    const ordem = base.filter(c => c.ca !== 'muros' && c.y0 < pe + 2.2).sort((a, b) => nota(b) - nota(a)), frentes = new Set(ordem.slice(0, COMERCIO.test(nome) ? 2 : 1)); const feitos = [];
    base.forEach((c, i) => {
      const La = c.s1 - c.s0; if (feitos.some(f => Math.abs(f.f - c.f) < .45 && f.n[0] * c.n[0] + f.n[1] * c.n[1] > .97 && Math.min(f.s1, c.s1) - Math.max(f.s0, c.s0) > La * .3 && Math.min(f.y1, c.y1) - Math.max(f.y0, c.y0) > .8)) return; feitos.push(c);
      const T = c.tri.map(t => t.map(p => [p[0] * c.d[0] + p[2] * c.d[1], p[1]])), fora = [.2, .5, .8].map(k => solo && solo(c.d[0] * (c.s0 + La * k) + c.n[0] * (c.f + 1), c.d[1] * (c.s0 + La * k) + c.n[1] * (c.f + 1))).filter(y => y !== undefined).sort((a, b) => a - b), chao = Math.min(Math.max(c.y0, pe, fora.length ? fora[fora.length >> 1] + .02 : -1e9), c.y0 + (c.y1 - c.y0) * .6), perto = C.filter(o => o !== c && o.n[0] * c.n[0] + o.n[1] * c.n[1] > .95 && o.f - c.f > -.1 && o.f - c.f < 1.6 && area(o) < area(c) * .8 && area(o) > .05).map(o => [o.s0 - .1, o.y0 - .08, o.s1 + .1, o.y1 + .08]);
      const W = { o: [c.d[0] * c.s0 + c.n[0] * c.f, chao, c.d[1] * c.s0 + c.n[1] * c.f], d: c.d, n: c.n, L: La, H: c.y1 - chao, livre: (x0, y0, x1, y1) => { const a = c.s0 + x0, b = c.s0 + x1, e = chao + y0, h = chao + y1; return [[a, e], [b, e], [b, h], [a, h], [(a + b) / 2, h]].every(p => dentro(T, ...p)) && !perto.some(q => q[0] < b && q[2] > a && q[1] < h && q[3] > e); } };
      const frente = frentes.has(c), tipo = c.ca === 'muros' ? (semente(id + i) % 100 < 55 ? 'muro' : null) : frente ? (GALPAO.test(nome) ? 'galpao' : COMERCIO.test(nome) ? 'loja' : 'casa') : 'lado';
      if (tipo) fachada(V, K, W, tipo, id + '|' + i, el, { pinta: .12, peitoril: alta });
    });
    // o vão escuro que a medição já achou no térreo (porta aberta, loja) ganha o que há dentro dele
    for (const c of C) { const l = c.s1 - c.s0, h = c.y1 - c.y0; if (c.foto && c.ca !== 'muros' && l > 1.2 && l < 9.5 && h > 1.9 && h < 4.6 && Math.max(...c.cor) < .075 && c.tri.length === 2 && c.y0 < pe + 2) { const r = sorte(semente(id + c.s0)), k = Math.max(1, Math.round(l / 3.4)); for (let i = 0; i < k; i++) quadro(V, { o: [c.d[0] * c.s0 + c.n[0] * c.f, c.y0, c.d[1] * c.s0 + c.n[1] * c.f], d: c.d, n: c.n }, l < 1.7 ? Q.porta[4] : r() < .7 ? Q.loja[r() * 8 | 0] : Q.vitrine[r() * 4 | 0], i * l / k, 0, l / k, h, BRANCO, el, .025); } }
  }
  return [V.p.length && { g: malhaVao(THREE, V), els: V.b, m: 'vao' }, K.p.length && { g: malhaCorpo(THREE, K), els: K.b, m: 'corpo' }].filter(Boolean);
}

/* ============================================================
   OS PROVISÓRIOS (edif.json, camada `edi`): planta e altura do cadastro,
   aparência inventada de comércio de avenida.
   ============================================================ */
const TINTAS = ['#e6d3a3', '#d9a441', '#c96b3c', '#7fa9a3', '#5f8fb4', '#e9e4d8', '#b9c58c', '#d48a86', '#9c93a6', '#e8c9a0', '#8fb0c4', '#d8d2c4', '#c1503c', '#e3b85c', '#6f9a7a', '#f0ebe0'].map(srgb), BLOCO = srgb('#a5a199'), BAIANO = srgb('#b9653f');
const TELHAS = [[srgb('#a9a69e'), 11], [srgb('#8f908c'), 11], [srgb('#94573f'), 12], [srgb('#9aa4a8'), 13], [srgb('#b0aba0'), 10]], AZUL = srgb('#33608f');
// tira os vértices que não mudam o contorno (menos de 25 cm): a faixa da obra recorta a planta em pedacinhos
function enxugar(o, tol = .25) {
  const P = o.slice(); if (P.length > 1 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < .05) P.pop(); let mudou = true;
  while (mudou && P.length > 4) { mudou = false; for (let i = 0; i < P.length && P.length > 4; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L < tol) { P.splice(i, 1); mudou = true; } } } return P;
}
const areaS = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const noPoligono = (P, x, y) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; };
export function criarEdificacoes({ THREE, E, alta, rua, addInst }) {
  LET.n = 11; const celas = new Map(), infos = [], f2 = v => String(Math.round(v * 100) / 100).replace('.', ','), lista = E.b.filter(b => alta || b.e), M = materiais(THREE, alta);
  for (const b of lista) {
    const v = b.v || 0, r = sorte(semente(b.id)), di = infos.length, um = a => a[r() * a.length | 0]; if (!b.f || !b.f.length) continue;
    infos.push({ disc: 'Existente (OpenStreetMap)', t: b.nm || (b.c ? 'Cobertura existente' : 'Edificação existente'), rows: [['Altura', f2(b.h) + ' m — ' + b.hq], ...(b.a < 600 && !b.c ? [['Pavimentos (estimativa)', String(b.n)]] : []), ['Área do contorno', f2(b.a) + ' m²'], ['Situação', b.st], ['Aparência', 'ilustrativa: fachada, cor, letreiro e telhado são inventados'], ['Observação', 'planta e altura do mapa; não é cadastro']], src: 'OpenStreetMap (© colaboradores, ODbL) · mapa digital PMSP' });
    for (const poli of b.f) {   // sempre a planta inteira: cortada na faixa da obra, a casa virava uma parede solta
      let P = enxugar(poli.o); if (P.length < 3) continue; if (areaS(P) < 0) P.reverse(); const chave = Math.floor(P[0][0] / 190) + '|' + Math.floor(P[0][1] / 190), C = celas.get(chave) || celas.set(chave, { V: novoVao(), K: novoCorpo() }).get(chave), { V, K } = C, n = P.length, zg = b.zg, zt = b.z1;
      const furos = (poli.h || []).map(h => enxugar(h)).filter(h => h.length > 2), tris = pts => { const c2 = pts.map(q => new THREE.Vector2(...q)), h2 = furos.map(h => h.map(q => new THREE.Vector2(...q))); try { const T = THREE.ShapeUtils.triangulateShape(c2, h2), A = [...pts, ...furos.flat()]; return T.map(t => t.map(k => A[k])); } catch { return []; } };
      if (b.c) {   // cobertura aberta: a chapa, a testeira e os pilares
        const cor = [.62, .63, .62]; for (const [z, s] of [[zt, 1], [zt - .7, -1]]) for (const t of tris(P)) face(K, (s > 0 ? t : t.slice().reverse()).map(q => [q[0], z, -q[1]]), s > 0 ? cor : cor.map(x => x * .8), [0, 0, 0, s > 0 ? 13 : 20], di);
        P.forEach((a, i) => { const c = P[(i + 1) % n]; face(K, [[a[0], zt - .7, -a[1]], [c[0], zt - .7, -c[1]], [c[0], zt, -c[1]], [a[0], zt, -a[1]]], srgb('#e6e4dc'), LISO, di); });
        const cx = P.reduce((s, q) => s + q[0], 0) / n, cy = P.reduce((s, q) => s + q[1], 0) / n; P.filter((q, k) => k % Math.max(1, Math.floor(n / 6)) === 0).slice(0, 6).forEach(q => cilindro(K, cx + (q[0] - cx) * .7, zg - .2, -(cy + (q[1] - cy) * .7), .2, .2, zt - .7 - zg + .2, [.7, .7, .68], di, 8, false)); continue;
      }
      // que lado olha para a avenida, e o que é o prédio
      const lados = P.map((a, i) => { const c = P[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || .01, d = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], N = [d[1], -d[0]], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, D = rua(mx, my), vira = (D - rua(mx + N[0] * 3, my + N[1] * 3)) / 3; return { a, c, L, d, N, D, vira, i }; });
      const beira = Math.min(...lados.map(l => l.D)) < 45, H = zt - zg; let frentes = lados.filter(l => beira && l.vira > .55 && l.L > 2.4); if (!frentes.length) frentes = [lados.reduce((a, l) => l.L > a.L ? l : a)]; const F = new Set(frentes);
      const nTinta = r() * TINTAS.length | 0, cor0 = TINTAS[nTinta], cru = r() < .2 && !b.nm, grande = b.a > 900, platib = H > 3.3 ? Math.min(.9, H * .12) : .25, zTelha = zt - platib;
      const sobe = (a, c, z0, z1, cor, tipo, sd, fora = 0, N = [0, 0]) => { const kk = p => [p[1] - zg, zt - p[1], sd, tipo]; face(K, [[a[0] + N[0] * fora, z0, -(a[1] + N[1] * fora)], [c[0] + N[0] * fora, z0, -(c[1] + N[1] * fora)], [c[0] + N[0] * fora, z1, -(c[1] + N[1] * fora)], [a[0] + N[0] * fora, z1, -(a[1] + N[1] * fora)]], cor, kk, di); };
      for (const l of lados) {
        const fr = F.has(l), W0 = (s0, L) => ({ o: [l.a[0] + l.d[0] * s0, zg, -(l.a[1] + l.d[1] * s0)], d: [l.d[0], -l.d[1]], n: [l.N[0], -l.N[1]], L, H });
        if (fr) {   // a frente vira imóveis: cada um com a sua cor, o seu letreiro e a sua divisa
          const k = Math.max(1, Math.round(l.L / (grande ? 15 : 7.5 + r() * 3))), L = l.L / k;
          for (let j = 0; j < k; j++) { const s0 = j * L, cor = k === 1 ? cor0 : TINTAS[(nTinta + j * 5 + (r() * 3 | 0)) % TINTAS.length], sd = r(), A = [l.a[0] + l.d[0] * s0, l.a[1] + l.d[1] * s0], B = [A[0] + l.d[0] * L, A[1] + l.d[1] * L], W = W0(s0, L); sobe(A, B, b.z0, zt, cor, 0, sd);
            fachada(V, K, W, beira ? (grande && H > 5.5 && r() < .55 ? 'galpao' : 'loja') : 'casa', b.id + l.i + '|' + j, di, { peitoril: true, temNome: !!b.nm });   // casa que o mapa diz qual é não ganha letreiro inventado: a ficha dizia uma loja e a fachada, outra
            if (L > 3) { caixa(K, W, 0, H - .16, L, .2, -.17, .12, CIMENTO, di); caixa(K, W, 0, 0, .2, H - .16, 0, .07, cor.map(x => x * .62), di); if (H > 5.4 && r() < .7) caixa(K, W, .05, 3.0, L - .1, .14, 0, r() < .5 ? .95 : .3, CIMENTO, di); }
            if (r() < .6) caixa(K, W, L - .32, .1, .11, H - .5, 0, .11, [.75, .74, .7], di); }
        } else { const q = r(), tipo = cru || q < .3 ? (q < .16 ? 2 : 1) : 0, cor = tipo === 2 ? BAIANO : tipo ? BLOCO : cor0.map(x => x * .9); sobe(l.a, l.c, b.z0, zt, cor, tipo, r()); if (l.L > 1.8) fachada(V, K, W0(0, l.L), 'lado', b.id + l.i, di, { pinta: beira ? .55 : .1, peitoril: alta }); }
        sobe(l.c, l.a, zTelha - .1, zt, CIMENTO, 0, .1, -.15, l.N);   // a face de dentro da platibanda e a tampa dela
        if (!fr) caixa(K, W0(0, l.L), 0, H - .02, l.L, .05, -.17, .05, CIMENTO, di);
      }
      for (const h of furos) { const q = areaS(h) < 0 ? h : h.slice().reverse(); q.forEach((a, i) => sobe(a, q[(i + 1) % q.length], b.z0, zt, cor0, 0, .3)); }
      const [ct, kt] = b.a < 260 && r() < .5 ? TELHAS[2] : grande ? TELHAS[r() < .7 ? 3 : 1] : TELHAS[[0, 1, 4, 3][r() * 4 | 0]];
      // o telhado cai para o fundo, atrás da platibanda: 4% do vão, sem passar dela
      const cx = P.reduce((s, q) => s + q[0], 0) / n, cy = P.reduce((s, q) => s + q[1], 0) / n, fr = frentes[0], prof = Math.max(1, ...P.map(q => Math.abs((q[0] - fr.a[0]) * fr.N[0] + (q[1] - fr.a[1]) * fr.N[1]))), cai = kt === 10 ? 0 : Math.min(platib * .75, prof * .06), zz = q => zTelha - .05 + cai * (1 + ((q[0] - fr.a[0]) * fr.N[0] + (q[1] - fr.a[1]) * fr.N[1]) / prof);
      for (const t of tris(P)) face(K, t.map(q => [q[0], zz(q), -q[1]]), ct.map(x => x * (.85 + r() * .001 + (v % 7) * .04)), [0, 0, 0, kt], di);
      // em cima: caixa d'água (azul ou de fibrocimento) no seu apoio, e a casinha da escada
      const qts = b.a < 60 ? 1 : Math.min(5, 1 + (b.a / 260 | 0)); for (let k = 0, t = 0; k < qts && t < 40; t++) { const x = cx + (r() - .5) * Math.sqrt(b.a) * 1.1, y = cy + (r() - .5) * Math.sqrt(b.a) * 1.1; if (![[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].every(([a, c]) => noPoligono(P, x + a, y + c))) continue; k++; const z = zz([x, y]) - .05, az = r() < .72, q = .68 + r() * .2;
        const Wb = { o: [x - .85, z, -y + .85], d: [1, 0], n: [0, 1] }; caixa(K, Wb, 0, 0, 1.7, .55, -1.7, 0, BLOCO, di); face(K, [[x - .85, z, -y - .85], [x - .85, z + .55, -y - .85], [x + .85, z + .55, -y - .85], [x + .85, z, -y - .85]], BLOCO, LISO, di);
        cilindro(K, x, z + .55, -y, q * .84, q, .85, az ? AZUL : [.5, .49, .46], di, 12, false); cilindro(K, x, z + 1.4, -y, q * 1.08, q * .55, .17, az ? AZUL.map(c => c * 1.25) : [.58, .57, .54], di, 12); }
    }
  }
  for (const { V, K } of celas.values()) {
    const fim = (g, m, A, sombra) => { const o = new THREE.Mesh(g, m); o.castShadow = sombra; o.receiveShadow = true; o.userData.faceB = Int32Array.from(A.b); o.userData.stype = 'edif'; if (!sombra) o.renderOrder = 1; addInst('edi', o, infos, false); };
    if (K.p.length) fim(malhaCorpo(THREE, K), M.corpo, K, true); if (V.p.length) fim(malhaVao(THREE, V), M.vao, V, false);
  }
}
