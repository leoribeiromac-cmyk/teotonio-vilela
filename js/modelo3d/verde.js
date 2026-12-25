/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* VERDE — árvores do projeto e existentes, arbustos, gramado, talude e tufos.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   · A árvore é a MESMA no celular e no PC: tronco, pernadas e galhos em tubo e
     a copa em cartões de folhagem (atlas cel/folhas.webp, desenhado pela
     ferramentas/modelo3d-folhagem.py — nada de foto, nada de terceiros).
   · POSIÇÃO, QUANTIDADE E ESPÉCIE vêm do index.json; aqui só se decide o
     desenho. A altura adulta (ESPECIES.h) é ilustrativa, como sempre foi.
   · Três distâncias por árvore (inteira, meia e longe), escolhidas quando a
     câmera anda — nunca a cada quadro. A de longe é UM desenho só para todas
     as espécies: a casa do atlas vai na instância (celI).
   · A normal do cartão é a da COPA (esfera do lobo + centro da árvore), e não a
     do papel: é o que dá volume e tira o ar de recorte. Contra o sol a folha
     deixa passar luz.
   · A lista de quem está em cada malha muda com a distância, então a ficha do
     toque (userData.infos) é refeita junto, e a busca usa a CAIXA da árvore. */

/* a ordem das casas do atlas 4 × 4 — a mesma CASAS da modelo3d-folhagem.py */
const CEL = ['larga1', 'larga2', 'miuda', 'pinada', 'ipe1', 'ipe2', 'manaca1', 'manaca2', 'jangada', 'cigarra', 'acoita', 'sebe', 'sebeflor', 'capim', 'grama', 'casca'];
const G = 4, uvCel = n => { const i = CEL.indexOf(n); return [i % G / G, 1 - (Math.floor(i / G) + 1) / G]; };

/* h = altura adulta ilustrativa (m) · tf = fuste (fração de h) · w = abertura da copa · hy = meia-altura da copa (fração de h)
   lobos = tufos da copa · lr = raio do tufo · folha = casas do atlas e o peso de cada uma · tam = lado do cartão (m)
   n = cartões na árvore inteira · tinta = tom da folha · casca = tom da casca · sobe = galho que sobe (1) ou abre (0) */
export const ESPECIES = {
  'Jangada-do-campo': { h: 7, tf: .30, w: 1.05, hy: .33, lobos: 15, lr: .92, folha: [['larga1', 3], ['jangada', 3], ['larga2', 2]], tam: 0.88, n: 490, tinta: [1, 1, .95], casca: [1.0, .95, .88], sobe: .5, longe: 'jangada' },
  'Grumixama': { h: 6.5, tf: .22, w: .80, hy: .38, lobos: 17, lr: .85, folha: [['miuda', 1]], tam: 0.76, n: 590, tinta: [1.12, 1.12, 1.0], casca: [1.2, 1.1, .95], sobe: .7, longe: 'miuda' },
  'Ipê-amarelo': { h: 6.5, tf: .36, w: 1.22, hy: .27, lobos: 15, lr: .86, folha: [['ipe1', 7], ['ipe2', 2]], tam: 0.90, n: 460, tinta: [1, 1, 1], casca: [1.0, .98, .95], sobe: .75, longe: 'ipe1' },
  'Manacá-da-serra': { h: 6.5, tf: .26, w: .82, hy: .36, lobos: 16, lr: .84, folha: [['manaca1', 5], ['manaca2', 2]], tam: 0.84, n: 520, tinta: [1.05, 1.02, 1], casca: [.95, .88, .80], sobe: .6, longe: 'manaca1' },
  'Pau-cigarra': { h: 6.5, tf: .32, w: 1.25, hy: .26, lobos: 14, lr: .92, folha: [['cigarra', 1], ['pinada', 6]], tam: 0.92, n: 460, tinta: [1, 1, .95], casca: [1.1, 1.08, 1.0], sobe: .4, longe: 'pinada' },
  'Cerejeira-do-mato': { h: 5.5, tf: .25, w: .95, hy: .34, lobos: 15, lr: .86, folha: [['larga2', 3], ['miuda', 2]], tam: 0.74, n: 520, tinta: [1.05, 1.08, .92], casca: [1.25, 1.12, .92], sobe: .5, longe: 'larga2' },
  'Açoita-cavalo': { h: 9, tf: .32, w: 1.32, hy: .31, lobos: 19, lr: 1.05, folha: [['acoita', 4], ['larga1', 3]], tam: 1.04, n: 630, tinta: [1.02, 1.02, .95], casca: [.9, .84, .76], sobe: .35, longe: 'acoita' },
  'Guaritá': { h: 10, tf: .36, w: .85, hy: .31, lobos: 18, lr: 1.0, folha: [['pinada', 1]], tam: 1.04, n: 630, tinta: [.82, .90, .85], casca: [.85, .82, .78], sobe: .85, longe: 'pinada' },
  _gen: { h: 6, tf: .28, w: 1, hy: .34, lobos: 15, lr: .9, folha: [['larga2', 1]], tam: 0.84, n: 510, tinta: [1.06, 1.06, .96], casca: [1, .95, .88], sobe: .5, longe: 'larga2' },
  _exist: { h: 7.5, tf: .27, w: 1.12, hy: .34, lobos: 21, lr: .95, folha: [['larga1', 2], ['larga2', 3]], tam: 0.86, n: 680, tinta: [.90, .92, .86], casca: [.82, .78, .70], sobe: .35, longe: 'larga1' },
};
export const especieDe = nome => ESPECIES[nome] && nome[0] !== '_' ? nome : '_gen';

const TAU = Math.PI * 2, OURO = 2.399963, lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sorteio = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const semente = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const un = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/* ---------- a malha de uma planta: madeira em tubo, folhagem em cartão */
class Malha {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.f = []; this.i = []; }
  vt(p, n, u, v, c, f) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.f.push(f); }
  /* L = [[x, y, z, raio]]; a casca corre no comprido e espelha a cada trecho (a casa do atlas não repete) */
  tubo(L, lados, cor) {
    const [cu, cv] = uvCel('casca'), n0 = this.p.length / 3, m = .006; let b = null, s = 0;
    L.forEach((q, k) => {
      const a = L[Math.max(0, k - 1)], c = L[Math.min(L.length - 1, k + 1)], t = un(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      if (!b) b = un(...cruz(t, Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
      const d = pt(b, t); b = un(b[0] - t[0] * d, b[1] - t[1] * d, b[2] - t[2] * d); const e = cruz(t, b);
      s = [0, .5, 1, .5][k % 4];
      for (let j = 0; j <= lados; j++) { const w = j / lados * TAU, cw = Math.cos(w), sw = Math.sin(w), n = [b[0] * cw + e[0] * sw, b[1] * cw + e[1] * sw, b[2] * cw + e[2] * sw];
        const ao = .62 + .38 * lim(q[1] / .5) * (1 - .3 * lim((q[1] - 2) / 3)); this.vt([q[0] + n[0] * q[3], q[1] + n[1] * q[3], q[2] + n[2] * q[3]], n, cu + m + (1 / G - 2 * m) * j / lados, cv + m + (1 / G - 2 * m) * s, cor.map(v => v * ao), 0); }
    });
    for (let k = 0; k < L.length - 1; k++) for (let j = 0; j < lados; j++) { const a = n0 + k * (lados + 1) + j, c = a + lados + 1; this.i.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  /* cartão que nasce em o e cresce para y, de frente para z; dobra = as duas abas para a frente (4 triângulos) */
  carta(cel, o, y, z, t, dobra, nor, cor, inv) {
    const x = cruz(y, z), [cu, cv] = uvCel(cel), m = .004, L = 1 / G - 2 * m, n0 = this.p.length / 3, W = dobra ? [-.5, 0, .5] : [-.5, .5];
    for (const h of [0, 1]) for (const w of W) { const f = dobra * Math.abs(w) * 2 * t * .5, a = [0, 1, 2].map(k => o[k] + x[k] * w * t + y[k] * h * t + z[k] * f - (k === 1 ? h * t * .06 : 0));
      const n = nor(a); this.vt(a, n, cu + m + L * (inv ? .5 - w : .5 + w), cv + m + L * h, cor(a), 1); }
    const q = W.length; for (let k = 0; k < q - 1; k++) this.i.push(n0 + k, n0 + k + 1, n0 + q + k, n0 + k + 1, n0 + q + k + 1, n0 + q + k);
  }
  geo(THREE) {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(Float32Array.from(a), k));
    F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); F('color', this.c, 3); F('fol', this.f, 1);
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
const arco = (a, b, c, n, r0, r1) => { const L = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; L.push([0, 1, 2].map(k => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]).concat(r0 + (r1 - r0) * Math.pow(t, .8))); } return L; };

/* ---------- uma árvore em três distâncias: [inteira, meia] (a de longe é de todas) */
function arvore(THREE, sp, sem, alta) {
  const E = ESPECIES[sp], r = sorteio(sem), g = () => r() + r() + r() - 1.5, H = E.h, R = 2.5 * E.w * .72, hy = H * E.hy, yc = H - hy * 1.02, fu = H * E.tf;
  const eixo = [g() * .16, 0, g() * .16], topo = [eixo[0] * 2, fu, eixo[2] * 2];
  // os tufos: espiral na casca de um elipsoide, com o de baixo mais recolhido, e dois no miolo
  const T = []; for (let i = 0; i < E.lobos; i++) { const u = (i + .5) / E.lobos, ph = .12 + 1.86 * Math.pow(u, .62), a = i * OURO + g() * .4, q = .88 + g() * .30; const s = E.lr * .92 * (1 + g() * .34) * (1 - .15 * u);
    T.push({ c: [topo[0] + Math.sin(ph) * Math.cos(a) * R * q, yc + Math.cos(ph) * (hy - s * .55) * q + g() * .22, topo[2] + Math.sin(ph) * Math.sin(a) * R * q], s, k: 1 + g() * .12 }); }
  T.push({ c: [topo[0] + g() * .4, yc + hy * .1, topo[2] + g() * .4], s: E.lr, k: .9 });
  const cc = [topo[0], yc - hy * .15, topo[2]];
  const np = 3 + (E.lobos > 15 ? 1 : 0) + (r() < .5 ? 1 : 0), a0 = r() * TAU, P = []; for (let k = 0; k < np; k++) { const a = a0 + k / np * TAU + g() * .3, h = fu * (k ? .70 + r() * .28 : 1); P.push({ a, o: [topo[0] * h / fu, h, topo[2] * h / fu], p: [topo[0] + Math.cos(a) * R * .46, fu + (yc - fu) * (.45 + .4 * E.sobe) + g() * .2, topo[2] + Math.sin(a) * R * .46] }); }
  const rb = .021 * H + .012, lig = T.map(l => { const an = Math.atan2(l.c[2] - topo[2], l.c[0] - topo[0]); let b = P[0], m = 9; for (const p of P) { const d = Math.abs(Math.atan2(Math.sin(p.a - an), Math.cos(p.a - an))); if (d < m) { m = d; b = p; } } return b; });
  const madeira = (M, lt, lp, det) => {
    const tr = [[0, -.25, 0, rb * 1.45], [0, .06, 0, rb * 1.28], [topo[0] * .15, .4, topo[2] * .15, rb]]; for (let k = 1; k <= (det ? 5 : 2); k++) { const t = k / (det ? 5 : 2), h = .4 + (fu - .4) * t; tr.push([topo[0] * h / fu + (det ? g() * .025 : 0), h, topo[2] * h / fu, rb * (1 - .30 * t)]); }
    M.tubo(tr, lt, E.casca);
    for (const p of P) M.tubo(arco(p.o, [(p.o[0] * .45 + p.p[0] * .55), p.o[1] + (p.p[1] - p.o[1]) * (E.sobe > .6 ? .25 : .55), (p.o[2] * .45 + p.p[2] * .55)], p.p, det ? 5 : 2, rb * .56, rb * .30), lp, E.casca);
    T.forEach((l, i) => { if (!det && i % 2) return; const p = lig[i].p, f = [l.c[0], l.c[1] + l.s * .15, l.c[2]]; M.tubo(arco(p, [(p[0] + f[0]) / 2, p[1] + (f[1] - p[1]) * .35 - .05, (p[2] + f[2]) / 2], f, det ? 4 : 2, rb * .27, .010), det ? 5 : 3, E.casca);
      if (det) for (let k = 0; k < 5; k++) { const d = un(g(), g() * .8 + .35, g()), a = [0, 1, 2].map(j => p[j] + (f[j] - p[j]) * (.55 + .4 * r())); M.tubo([[...a, .014], [a[0] + d[0] * l.s * .42, a[1] + d[1] * l.s * .42, a[2] + d[2] * l.s * .42, .005]], 3, E.casca); } });
  };
  const peso = E.folha.reduce((s, f) => s + f[1], 0), casa = () => { let q = r() * peso; for (const f of E.folha) if ((q -= f[1]) < 0) return f[0]; return E.folha[0][0]; };
  const copa = (M, n, tam, dobra) => {
    const vol = T.reduce((s, l) => s + l.s * l.s, 0);
    for (const l of T) { const m = Math.max(3, Math.round(n * l.s * l.s / vol)), a1 = r() * TAU;
      for (let i = 0; i < m; i++) {
        const cy = 1 - 1.72 * (i + .5) / m, sy = Math.sqrt(1 - cy * cy), a = a1 + i * OURO, d = un(Math.cos(a) * sy + g() * .25, cy + g() * .2, Math.sin(a) * sy + g() * .25), t = tam * (1 + g() * .28);
        const o = [0, 1, 2].map(k => l.c[k] + d[k] * l.s * (.02 + .38 * r())), y = un(d[0] + g() * .55, d[1] * .8 + .18 + g() * .4, d[2] + g() * .55);
        // de frente para fora com folga; o cartão deitado do alto fecha o telhado da copa
        let z = [d[0] * .5 + g() * .9, .55 + g() * .5, d[2] * .5 + g() * .9]; const q = pt(z, y); z = un(z[0] - y[0] * q, z[1] - y[1] * q, z[2] - y[2] * q);
        const k = l.k * (1 + g() * .16), am = 1 + g() * .06, tt = [E.tinta[0] * k * am, E.tinta[1] * k, E.tinta[2] * k / am];
        const cel = casa(), nor = p => un((p[0] - l.c[0]) / l.s * .75 + (p[0] - cc[0]) / R * .7 + z[0] * .12, (p[1] - l.c[1]) / l.s * .75 + (p[1] - cc[1]) / hy * .6 + .22, (p[2] - l.c[2]) / l.s * .75 + (p[2] - cc[2]) / R * .7 + z[2] * .12);
        // luz de céu: o miolo e a barriga da copa são mais escuros, a ponta é clara
        const cor = p => { const e = Math.hypot((p[0] - cc[0]) / R, (p[1] - cc[1]) / hy, (p[2] - cc[2]) / R), lo = Math.hypot(p[0] - l.c[0], p[1] - l.c[1], p[2] - l.c[2]) / l.s; const ao = (.30 + .70 * lim((e - .3) / .9)) * (.34 + .66 * lim((lo - .15) / 1.05)) * (.66 + .34 * lim((p[1] - cc[1]) / hy * .5 + .5)); const f = /ipe|manaca1/.test(cel) ? ao * .72 + .28 : ao; return tt.map(v => v * f * .92); };
        M.carta(cel, o, y, z, t, dobra, nor, cor, r() < .5);
      } }
  };
  const A = new Malha(), B = new Malha(); madeira(A, 9, 6, true); copa(A, E.n * (alta ? 1.35 : 1), E.tam, .28); madeira(B, 5, 3, false); copa(B, Math.round(E.n * (alta ? .8 : .56)), E.tam * 1.22, 0);
  return [A.geo(THREE), B.geo(THREE)];
}
/* a de longe: copa de 1 × 1 e tronco, casa do atlas pela instância. h01: a copa vai do fuste (.3) ao topo (1) */
function deLonge(THREE, n) {
  const r = sorteio(77), g = () => r() + r() + r() - 1.5, M = new Malha(), T = []; M.tubo([[0, -.03, 0, .030], [0, .34, 0, .022], [.01, .6, 0, .012]], 4, [.95, .9, .82]);
  for (let i = 0; i < 9; i++) { const u = (i + .5) / 9, ph = .15 + 1.75 * Math.pow(u, .65), a = i * OURO; T.push([Math.sin(ph) * Math.cos(a) * .33, .655 + Math.cos(ph) * .20, Math.sin(ph) * Math.sin(a) * .33, .9 + g() * .16]); }
  for (let i = 0; i < n; i++) { const l = T[i % 9], cy = 1 - 1.7 * r(), sy = Math.sqrt(Math.max(0, 1 - cy * cy)), a = r() * TAU, d = [Math.cos(a) * sy, cy, Math.sin(a) * sy], o = [l[0] + d[0] * .04, l[1] + d[1] * .03, l[2] + d[2] * .04], y = un(d[0] + g() * .5, d[1] * .8 + .2 + g() * .3, d[2] + g() * .5);
    let z = [d[0] * .5 + g(), .5 + g() * .5, d[2] * .5 + g()]; const q = pt(z, y); z = un(z[0] - y[0] * q, z[1] - y[1] * q, z[2] - y[2] * q);
    M.carta('larga1', o, y, z, .27 + g() * .04, 0, p => un((p[0] - l[0]) * 3 + p[0] * 1.6, (p[1] - l[1]) * 4 + (p[1] - .62) * 2.4 + .25, (p[2] - l[2]) * 3 + p[2] * 1.6), p => { const e = Math.hypot(p[0] / .46, (p[1] - .62) / .34, p[2] / .46), v = l[3] * (.30 + .52 * lim((e - .2) / .9)); return [v, v, v]; }, r() < .5); }
  return M.geo(THREE);
}
/* a muda do plantio: 1,30 m, haste fina, meia dúzia de ramos e o tutor de madeira com o amarrilho */
function muda(THREE) {
  const r = sorteio(5), g = () => r() + r() + r() - 1.5, M = new Malha();
  M.tubo([[0, -.1, 0, .013], [.01, .5, .005, .011], [0, 1.0, 0, .007]], 5, [1, .95, .85]); M.tubo([[.10, -.2, .02, .018], [.10, 1.15, .02, .016]], 4, [1.6, 1.35, 1.0]); M.tubo([[-.005, .78, 0, .006], [.11, .80, .02, .006]], 3, [1.7, 1.5, 1.1]);
  for (let i = 0; i < 15; i++) { const a = i * OURO, h = .66 + .40 * i / 13, y = un(Math.cos(a) * .8, .55 + .5 * i / 13, Math.sin(a) * .8); let z = [g(), .8, g()]; const q = pt(z, y); z = un(z[0] - y[0] * q, z[1] - y[1] * q, z[2] - y[2] * q); M.carta('larga1', [0, h, 0], y, z, .23 + .05 * r(), .25, p => un(p[0] * 2, (p[1] - .8) * 1.5 + .5, p[2] * 2), p => { const v = .8 + .4 * lim((p[1] - .5) / .7); return [v, v, v]; }, i % 2); }
  return M.geo(THREE);
}
function arbusto(THREE, n) {   // 1 m de vão por 0,75 m, cheio até o chão
  const r = sorteio(31), g = () => r() + r() + r() - 1.5, M = new Malha();
  const T = [[0, .20, 0, 1], [.24, .10, .08, .8], [-.18, .12, .20, .85], [-.06, .08, -.26, .75]];
  for (let w = 0; w < n; w++) { const i = w * 7 % n, l = T[i % 4], cy = 1 - 1.15 * (i + .5) / n,   /* fora de ordem: de longe desenha-se só o começo da lista */
      sy = Math.sqrt(1 - cy * cy), a = i * OURO, d = un(Math.cos(a) * sy + g() * .2, cy + .12, Math.sin(a) * sy + g() * .2), o = [l[0] + d[0] * .06, l[1] + d[1] * .08 - .04, l[2] + d[2] * .06], y = un(d[0] + g() * .4, d[1] * .9 + .25 + g() * .3, d[2] + g() * .4);
    let z = [d[0] * .6 + g(), .5 + g() * .5, d[2] * .6 + g()]; const q = pt(z, y); z = un(z[0] - y[0] * q, z[1] - y[1] * q, z[2] - y[2] * q); const k = 1 + g() * .2;
    M.carta('larga1', o, y, z, .44 * l[3] + .05 + g() * .08, 0, p => un(p[0] * 1.5, p[1] * 1.1 + .35, p[2] * 1.5), p => { const v = k * (.28 + .60 * lim((Math.hypot(p[0], p[1] * 1.1, p[2]) - .10) / .52)); return [v, v, v]; }, r() < .5); }
  return M.geo(THREE);
}
function tufo(THREE) {
  const M = new Malha(); for (let k = 0; k < 3; k++) { const a = k * 1.047 + .2, x = [Math.cos(a), 0, Math.sin(a)], z = [-x[2], .0, x[0]]; M.carta('larga1', [z[0] * .06, -.03, z[2] * .06], [0, 1, 0], z, 1, 0, p => un(p[0] * .5, 1, p[2] * .5), p => { const v = .62 + .75 * lim(p[1]); return [v, v, v]; }, k % 2); }
  return M.geo(THREE);
}

/* ---------- o material: um só para tudo (madeira e folha), com a sombra do mesmo recorte */
function materiais(THREE, tex, alta) {
  const lado = tex.userData.lado || 1536;
  const uvI = s => s.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv += celI * fol;');
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: .92, envMapIntensity: .7, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide,
    // a cobertura da borda vai no alfa só para o MSAA; o alfa da tela fica como estava (gravado, a página branca vazava em volta de cada folha)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.name = 'folhagem'; if (alta) m.color.setScalar(.86);
  m.onBeforeCompile = sh => {
    sh.vertexShader = uvI(sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fol; attribute vec2 celI; varying float vFol;')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvFol = fol;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFol; float gCob = 1., gSol = 1.;')
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        float folSombra( sampler2D a, vec2 b, float c, float d, vec4 e ) { float s = getShadow( a, b, c, d, e ); gSol = s; return mix( s, 1., vFol * .22 ); }
        #endif`)
      // de longe o mip afina a folha até sumir: a cobertura sobe com o nível do mip, e a borda sai do MSAA
      .replace('#include <alphatest_fragment>', `{ vec2 q = vMapUv * ${lado.toFixed(1)}; vec2 dx = dFdx(q), dy = dFdy(q); float lv = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6));
        vec3 ng = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); float perfil = mix(1., smoothstep(.20, .52, abs(dot(ng, normalize(vViewPosition)))), vFol);
        float a = diffuseColor.a * (1. + lv * .22) * perfil; gCob = clamp((a - .45) / max(fwidth(a), .02) + .5, 0., 1.); if (gCob < .06) discard; diffuseColor.a = 1.; }`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap', 'folSombra( directionalShadowMap'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { vec3 Ls = directionalLights[ 0 ].direction, Vs = normalize( vViewPosition ); float nl = dot( normal, Ls ), con = saturate( dot( - Vs, Ls ) );
          float at = vFol * ( .26 * saturate( .55 - nl * .8 ) + .85 * con * con * con ) * ( .30 + .70 * gSol );
          reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.12, 1.18, .55 ) * RECIPROCAL_PI * at; }
        #endif
        reflectedLight.directSpecular *= 1. - vFol;   // brilho do sol na folha contra a luz virava mancha branca`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = gCob;');
  };
  m.customProgramCacheKey = () => 'folhagem' + lado;
  const prof = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .42, side: THREE.DoubleSide });
  prof.onBeforeCompile = sh => { sh.vertexShader = uvI(sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fol; attribute vec2 celI;')); };
  prof.customProgramCacheKey = () => 'folhagemProf';
  return { m, prof };
}

/* ---------- A MATA E O QUINTAL: um cartão por árvore, com a árvore de verdade desenhada nele ----------
   Dez plantas são montadas em folhagem (a mesma do atlas), fotografadas UMA vez no próprio aparelho em quatro alturas
   de câmera (de lado até de cima) e jogadas fora: ficam duas imagens, a cor e a normal. Cada árvore da mata é um
   quadrado de 2 triângulos que se vira para quem olha e mistura as duas alturas mais próximas; a normal guardada faz o
   sol bater na copa como em volume. Nada é baixado. Quem planta é a cidade.js (levantar).
   H = altura, R = raio da copa, f = fuste (tudo em m, no tamanho em que foi montada); hc e M = centro e meia-largura do quadro. */
const PLANTAS = [
  { id: 'cheia', H: 11, R: 5.0, f: 2.6, lob: 24, lr: 1.85, n: 1150, tam: 1.45, folha: [['larga1', 3], ['larga2', 3]], tinta: [.92, .96, .90] },
  { id: 'chapeu', H: 12, R: 6.2, f: 5.6, lob: 25, lr: 1.8, n: 1100, tam: 1.45, folha: [['larga2', 2], ['sebe', 3]], tinta: [1.05, 1.02, .85] },
  { id: 'alta', H: 15, R: 4.0, f: 4.0, lob: 23, lr: 1.6, n: 900, tam: 1.4, folha: [['larga1', 1], ['miuda', 3]], tinta: [.86, .95, .92] },
  { id: 'torta', H: 10, R: 5.2, f: 2.6, lob: 15, lr: 1.75, n: 700, tam: 1.5, folha: [['larga1', 2], ['sebe', 1]], tinta: [1.0, 1.0, .82], torta: .55, ov: 1.32 },
  { id: 'emergente', H: 21, R: 6.4, f: 12.5, lob: 21, lr: 1.8, n: 1050, tam: 1.6, folha: [['pinada', 4], ['sebe', 1]], tinta: [.90, .92, .85], torta: .3 },
  { id: 'embauba', H: 13, R: 4.0, f: 7.6, lob: 10, lr: 1.05, n: 260, tam: 1.7, folha: [['larga1', 1]], tinta: [1.30, 1.36, 1.45], casca: [.95, .95, .93], torta: .4 },
  { id: 'jeriva', H: 11, R: 3.5, palma: 19 },
  { id: 'moita', H: 3.4, R: 2.4, f: .2, lob: 10, lr: 1.15, n: 420, tam: 1.05, folha: [['larga2', 2], ['sebe', 2]], tinta: [1.05, 1.05, .85] },
  { id: 'mataA', H: 17, R: 15.5, junta: 1 }, { id: 'mataB', H: 17, R: 15.5, junta: 2 },
];
for (const p of PLANTAS) { p.hc = p.H * .5; p.M = Math.max(p.H * .5, p.R * (p.junta ? 1 : 1.12)) * 1.07 + .35; }
export const MATAS = PLANTAS, NPL = PLANTAS.length;
const ALT_CAM = [4, 32, 60, 90].map(g => g * Math.PI / 180);
function plantaDaMata(k) {
  const E = PLANTAS[k], M = new Malha(), r = sorteio(900 + k * 53), g = () => r() + r() + r() - 1.5;
  if (E.junta) {   // o quarteirão de mata: árvores inteiras, juntas, de alturas bem diferentes
    const P = [], L = [[0, 0]]; for (let t = 0; t < 900 && L.length < 21; t++) { const a = r() * TAU, q = Math.sqrt(r()) * 11.8, x = Math.cos(a) * q, z = Math.sin(a) * q; if (L.every(p => Math.hypot(p[0] - x, p[1] - z) > 4.7)) L.push([x, z]); }
    L.forEach(([x, z], i) => { const u = r(), t = i % 9 === 4 ? 5 : u < .45 ? 0 : u < .72 ? 1 : 3, F = PLANTAS[t], R = t === 5 ? 2.6 : 3.3 + r() * r() * 3.4, H = (i === 3 ? 14 : 8 + r() * 3), m = plantaSolta(t, r, .42, 1.0), n0 = M.p.length / 3, a = r() * TAU, c = Math.cos(a), s = Math.sin(a), e = R / F.R, h = H / F.H, l = .78 + r() * .5, am = 1 + g() * .16;
      for (let j = 0; j < m.p.length; j += 3) { const X = m.p[j] * e, Z = m.p[j + 2] * e; M.p.push(X * c - Z * s + x, m.p[j + 1] * h, X * s + Z * c + z); M.n.push(m.n[j] * c - m.n[j + 2] * s, m.n[j + 1], m.n[j] * s + m.n[j + 2] * c); const v = l * (.40 + .60 * lim((m.p[j + 1] * h - 3.5) / 6)); M.c.push(m.c[j] * v * am, m.c[j + 1] * v, m.c[j + 2] * v / am); }
      M.u.push(...m.u); M.f.push(...m.f); for (const q of m.i) M.i.push(q + n0); });
    return M;
  }
  if (E.palma) {   // jerivá: estipe fina e folhas compridas que caem
    M.tubo([[0, -.2, 0, .19], [.05, 3, 0, .15], [.12, 6.5, .04, .13], [.15, 8.6, .05, .11]], 7, [.80, .79, .77]); const [cu, cv] = uvCel('casca');
    for (let i = 0; i < E.palma; i++) { const a = i * OURO, sobe = 1.25 - 1.75 * i / E.palma, L = 3.0 + r() * .7, d = [Math.cos(a), 0, Math.sin(a)], lado = [-d[2], 0, d[0]], pt0 = t => [.15 + d[0] * L * t * .95, 8.6 + sobe * L * t * .75 - L * .62 * t * t, .05 + d[2] * L * t * .95];
      for (let j = 1; j < 17; j++) for (const s of [-1, 1]) { const t = j / 17, o = pt0(t), q = pt0(Math.min(1, t + .055)), c = .78 * Math.sin(Math.PI * Math.min(.97, t * .86 + .12)) * (.85 + r() * .3), w = [o[0] + lado[0] * s * c + d[0] * .30, o[1] - c * (.45 + r() * .3), o[2] + lado[2] * s * c + d[2] * .30], n0 = M.p.length / 3, v = (.62 + .5 * t) * (sobe > 0 ? 1 : .62), cor = [.62 * v, 1.02 * v, .40 * v], n = un(d[0] * .5 + lado[0] * s * .4, .9, d[2] * .5 + lado[2] * s * .4);
        for (const p of [o, q, w]) M.vt(p, n, cu + .12, cv + .12, cor, 0); M.i.push(n0, n0 + 1, n0 + 2); } }
    for (let i = 0; i < 26; i++) { const a = r() * TAU, n0 = M.p.length / 3; for (const p of [[0, 0], [.10, -.9 - r() * .3], [-.08, -.8]]) M.vt([.15 + Math.cos(a) * (.18 + p[0]), 8.5 + p[1], .05 + Math.sin(a) * (.18 + p[0])], [Math.cos(a), .2, Math.sin(a)], cu + .1, cv + .1, [.8, .55, .28], 0); M.i.push(n0, n0 + 1, n0 + 2); }
    return M;
  }
  return plantaSolta(k, r, 1, 1);
}
function plantaSolta(k, r, q, inc) {
  const E = PLANTAS[k], M = new Malha(), g = () => r() + r() + r() - 1.5, casca = E.casca || [.40, .39, .38], galho = casca.map(v => v * .55), tz = E.torta || .12, hy = (E.H - E.f) / 2, yc = E.f + hy, ov = E.ov || 1.16, tx = [g() * tz * 1.6, 0, g() * tz * 1.6], T = [];
  for (let i = 0; i < E.lob; i++) { const u = (i + .5) / E.lob, ph = .10 + 1.75 * Math.pow(u, .60), a = i * OURO + g() * .6, w = .80 + g() * (.26 + tz * .5), s = E.lr * (1 + g() * .5) * (1 - .12 * u); T.push([tx[0] + Math.sin(ph) * Math.cos(a) * (E.R - s * .55) * w * ov, yc + Math.cos(ph) * (hy - s * .62) * w + g() * hy * .22, tx[2] + Math.sin(ph) * Math.sin(a) * (E.R - s * .55) * w / ov, s, 1 + g() * .3]); }
  const rb = .016 * E.H + .03; if (E.f > .5) { M.tubo([[0, -.4, 0, rb * 1.5], [tx[0] * .2, E.f * .3, tx[2] * .2, rb], [tx[0] * .6, E.f, tx[2] * .6, rb * .78], [tx[0], yc, tx[2], rb * .4]], 7, casca); T.forEach((l, i) => { if (q < 1 && i % 3) return; const o = [tx[0] * .6, E.f * (.86 + r() * .3), tx[2] * .6]; M.tubo(arco(o, [(o[0] + l[0]) / 2, o[1] + (l[1] - o[1]) * .3, (o[2] + l[2]) / 2], [l[0], l[1], l[2]], 3, rb * .34, .03), 4, galho); }); }
  const peso = E.folha.reduce((s, f) => s + f[1], 0), casa = () => { let v = r() * peso; for (const f of E.folha) if ((v -= f[1]) < 0) return f[0]; return E.folha[0][0]; }, vol = T.reduce((s, l) => s + l[3] * l[3], 0);
  for (const l of T) { const m = Math.max(4, Math.round(E.n * q * l[3] * l[3] / vol)), a1 = r() * TAU;
    for (let i = 0; i < m; i++) { const cy = 1 - 1.62 * (i + .5) / m, sy = Math.sqrt(1 - cy * cy), a = a1 + i * OURO, d = un(Math.cos(a) * sy + g() * .3, cy + g() * .25, Math.sin(a) * sy + g() * .3), t = E.tam * inc * (1 + g() * .35), e = l[3] * (.05 + .5 * r()), o = [l[0] + d[0] * e, l[1] + d[1] * e * .8, l[2] + d[2] * e], y = un(d[0] + g() * .6, d[1] * .7 + .1 + g() * .4, d[2] + g() * .6);
      let z = [d[0] * .5 + g() * .9, .6 + g() * .5, d[2] * .5 + g() * .9]; const w = pt(z, y); z = un(z[0] - y[0] * w, z[1] - y[1] * w, z[2] - y[2] * w); const v0 = l[4] * (1 + g() * .22), am = 1 + g() * .10, tt = [E.tinta[0] * v0 * am, E.tinta[1] * v0, E.tinta[2] * v0 / am];
      M.carta(casa(), o, y, z, t, .2, p => un((p[0] - l[0]) / l[3] * .9 + (p[0] - tx[0]) / E.R * .5 + z[0] * .2, (p[1] - l[1]) / l[3] * .9 + (p[1] - yc) / hy * .35 + .2, (p[2] - l[2]) / l[3] * .9 + (p[2] - tx[2]) / E.R * .5 + z[2] * .2),
        p => { const lo = Math.hypot(p[0] - l[0], (p[1] - l[1]) * 1.1, p[2] - l[2]) / l[3], up = (p[1] - l[1]) / l[3], f = (.22 + .78 * lim((lo - .25) / .95)) * (.50 + .50 * lim(up * .6 + .5)) * (.48 + .52 * lim((p[1] - E.f) / (2 * hy) * 1.4)); return tt.map((c, j) => c * f * [1.17, 1.17, 1.12][j]); }, r() < .5); } }
  return M;
}
export function criarMata({ THREE, renderer, tex, alta, quando }) {
  const L = alta ? 256 : 192, W = L * NPL, HH = L * 4, rt = () => { const t = new THREE.WebGLRenderTarget(W, HH, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); t.texture.anisotropy = 2; t.texture.userData.doVisor = true; return t; }, cor = rt(), nor = rt();
  const foto = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: tex }, uN: { value: 0 } }, vertexShader: 'attribute vec3 color; attribute float fol; varying vec3 vC, vN; varying vec2 vU; varying float vF; void main() { vC = color; vF = fol; vU = uv; vN = mat3(viewMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float uN; varying vec3 vC, vN; varying vec2 vU; varying float vF; void main() { vec4 c = texture2D(t, vU); if (vF > .5 && c.a < .42) discard; gl_FragColor = uN > .5 ? vec4(normalize(vN) * .5 + .5, 1.) : vec4(sqrt(clamp(c.rgb * vC, 0., 1.)), 1.); }' });
  function assar() {
    const S = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400), R = renderer, a = { rt: R.getRenderTarget(), ac: R.autoClear, cc: R.getClearColor(new THREE.Color()), ca: R.getClearAlpha(), cp: R.clippingPlanes, sn: R.shadowMap.needsUpdate, en: R.shadowMap.enabled, x: R.xr.enabled };
    R.autoClear = false; R.clippingPlanes = []; R.shadowMap.needsUpdate = false;
    const me = PLANTAS.map((_, k) => new THREE.Mesh(plantaDaMata(k).geo(THREE), foto)); for (const m of me) { m.frustumCulled = false; m.visible = false; S.add(m); }
    for (const [alvo, n] of [[cor, 0], [nor, 1]]) { foto.uniforms.uN.value = n; alvo.scissorTest = false; alvo.viewport.set(0, 0, W, HH); R.setRenderTarget(alvo); R.setClearColor(0x000000, 0); R.clear();   // vazio = zero: a borda sai multiplicada pela cobertura, e a leitura divide por ela (sem fio preto em volta da copa)
      PLANTAS.forEach((E, k) => { me[k].visible = true; cam.left = cam.bottom = -E.M; cam.right = cam.top = E.M; cam.updateProjectionMatrix();
        ALT_CAM.forEach((e, j) => { const s = Math.sin(e), c = Math.cos(e); cam.position.set(0, E.hc + s * 150, c * 150); cam.up.set(0, c, -s); cam.lookAt(0, E.hc, 0); cam.updateMatrixWorld(); alvo.viewport.set(k * L, j * L, L, L); R.setRenderTarget(alvo); R.render(S, cam); });
        me[k].visible = false; });
      alvo.viewport.set(0, 0, W, HH); R.setRenderTarget(alvo); }
    // o quadro pequeno (mip) sai sozinho a cada render(): o último desenho já o deixou certo
    R.setRenderTarget(a.rt); R.setClearColor(a.cc, a.ca); R.autoClear = a.ac; R.clippingPlanes = a.cp; R.shadowMap.needsUpdate = a.sn; for (const m of me) m.geometry.dispose();
  }
  quando(assar); renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(assar, 0));
  const U = { uMC: { value: cor.texture }, uMN: { value: nor.texture } };
  const PARS = `attribute vec4 aMt; varying vec4 vMa; varying vec4 vMk;`;   // aMt: planta, giro, espelho, flor
  const GIRA = (olho) => `
      vec3 mC = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz, mE = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 0.); ${olho}
      vec2 mh = mD.xz / max(length(mD.xz), 1e-4); vec3 mR = vec3(mh.y, 0., -mh.x), mU = cross(mD, mR); float me = clamp(asin(clamp(mD.y, -1., 1.)), ${ALT_CAM[0].toFixed(4)}, ${ALT_CAM[3].toFixed(4)});
      float mf = me < ${ALT_CAM[1].toFixed(4)} ? (me - ${ALT_CAM[0].toFixed(4)}) / ${(ALT_CAM[1] - ALT_CAM[0]).toFixed(4)} : me < ${ALT_CAM[2].toFixed(4)} ? 1. + (me - ${ALT_CAM[1].toFixed(4)}) / ${(ALT_CAM[2] - ALT_CAM[1]).toFixed(4)} : 2. + (me - ${ALT_CAM[2].toFixed(4)}) / ${(ALT_CAM[3] - ALT_CAM[2]).toFixed(4)}; float m0 = min(floor(mf), 2.), mk = smoothstep(.22, .78, mf - m0);
      vec2 mq = position.xy * .985; vec2 mg = vec2(cos(aMt.y), sin(aMt.y)), mt = vec2(mq.x * mg.x - mq.y * mg.y, mq.x * mg.y + mq.y * mg.x), ml = vec2(mq.x * aMt.z, mq.y), mb = m0 > 1.5 ? mt : ml;
      vMa = vec4((vec2(aMt.x, m0) + ml * .5 + .5) / vec2(${NPL}., 4.), (vec2(aMt.x, m0 + 1.) + mb * .5 + .5) / vec2(${NPL}., 4.)); vMk = vec4(mk, aMt.w, m0 > 1.5 ? aMt.y : 0., aMt.z);
      float mS = mD.y * mD.y; vec3 mP = mC + mR * position.x * mE.x + mU * position.y * mix(mE.y, mE.x, mS);`;
  // cartão longe demais para a folha: o mip afina a borda, então o corte desce com ele
  const CORTE = `vec4 mA = texture2D(uMC, vMa.xy), mB = texture2D(uMC, vMa.zw); vec4 mc = mix(mA, mB, vMk.x); vec2 mpx = vMa.xy * vec2(${W}., ${HH}.); vec2 mdx = dFdx(mpx), mdy = dFdy(mpx); float mlv = max(0., .5 * log2(max(dot(mdx, mdx), dot(mdy, mdy)) + 1e-6));`;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .8, alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.name = 'cidade_copa'; m.userData.doVisor = true;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS + ' varying vec3 vMr, vMu, vMd; varying float vPerto;')
      .replace('#include <project_vertex>', GIRA('vec3 mD = normalize(cameraPosition - mC);') + `
      vMr = mat3(viewMatrix) * mR; vMu = mat3(viewMatrix) * mU; vMd = mat3(viewMatrix) * mD; vPerto = distance(cameraPosition, mC) / mE.x;
      vec4 mvPosition = viewMatrix * vec4(mP, 1.); gl_Position = projectionMatrix * mvPosition;
      { vec4 fr = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(mE.x * .4, -mvPosition.z * .3), 1.); if (fr.w > 0. && mvPosition.z < 0.) gl_Position.z = fr.z / fr.w * gl_Position.w; }   // o cartão chega um pouco à frente: não enterra a saia da copa no barranco`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(mP, 1.);')
      // a sombra é lida acima da copa, para o lado do sol: escurece quem está atrás do vizinho mais alto, nunca a si mesma
      .replace('#include <shadowmap_vertex>', '#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nworldPosition.xyz -= normalize(vec3(directionalShadowMatrix[0][0][2], directionalShadowMatrix[0][1][2], directionalShadowMatrix[0][2][2])) * mE.x * .95;\n#endif\n#include <shadowmap_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMC, uMN; varying vec4 vMa, vMk; varying vec3 vMr, vMu, vMd; varying float vPerto; float gCob = 1.;')
      .replace('#include <color_fragment>', `${CORTE} mc.rgb /= max(mc.a, .02); vec3 mcor = mc.rgb * mc.rgb; float mfl = clamp((mcor.g - mcor.r * .8) * 60., 0., 1.);
      vec3 mti = vColor; if (vMk.y > .5) mcor = mix(mcor, vec3(sqrt(max(mcor.g, 0.)) * .55), mfl); mcor *= mix(vec3(1.), mti, mfl); diffuseColor.rgb = mcor;`)
      .replace('#include <alphatest_fragment>', '{ float a = mc.a * (1. + mlv * .20) * smoothstep(.9, 1.5, vPerto); gCob = clamp((a - .45) / max(fwidth(a), .02) + .5, 0., 1.); if (gCob < .06) discard; diffuseColor.a = 1.; }')
      .replace('#include <normal_fragment_begin>', `vec4 qA = texture2D(uMN, vMa.xy), qB = texture2D(uMN, vMa.zw); vec3 nA = qA.xyz / max(qA.a, .02) * 2. - 1., nB = qB.xyz / max(qB.a, .02) * 2. - 1.; nA.x *= vMk.w; if (vMk.z != 0.) { float c = cos(vMk.z), s = sin(vMk.z); nB.xy = vec2(nB.x * c + nB.y * s, -nB.x * s + nB.y * c); } else nB.x *= vMk.w;
      vec3 mn = mix(nA * qA.a, nB * qB.a, vMk.x); vec3 normal = normalize(vMr * mn.x + vMu * mn.y + vMd * mn.z + vMd * .001), nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 Ls = directionalLights[0].direction; float con = saturate(dot(-normalize(vViewPosition), Ls)); reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.12, 1.18, .55) * RECIPROCAL_PI * (.16 * saturate(.6 - dot(normal, Ls)) + .5 * con * con * con); }
      #endif
      reflectedLight.directSpecular *= 0.;`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = gCob;'); };
  m.customProgramCacheKey = () => 'mata' + L;
  const prof = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, alphaTest: .4 });
  prof.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <project_vertex>', GIRA('vec3 mD = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));') + ' vec4 mvPosition = viewMatrix * vec4(mP, 1.); gl_Position = projectionMatrix * mvPosition;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMC; varying vec4 vMa, vMk;').replace('#include <alphatest_fragment>', CORTE + ' if (mc.a * (1. + mlv * .2) < .45) discard;'); };
  prof.customProgramCacheKey = () => 'mataProf' + L;
  /* L = [{ v planta, x, y, z (pé), R raio da copa, H altura, a giro, cor [r, g, b], flor }] → uma malha */
  function malha(L) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const T = new Float32Array(L.length * 4), im = new THREE.InstancedMesh(g, m, L.length), Q = new THREE.Matrix4(), c = new THREE.Color();
    L.forEach((t, i) => { const E = PLANTAS[t.v], ex = t.R / E.R, ey = t.H / E.H; Q.makeScale(E.M * ex, E.M * ey, E.M * ex).setPosition(t.x, t.z + E.hc * ey - .15, -t.y); im.setMatrixAt(i, Q); im.setColorAt(i, c.setRGB(...t.cor)); T.set([t.v, t.a, t.a % 1 > .5 ? 1 : -1, t.flor ? 1 : 0], i * 4); });
    g.setAttribute('aMt', new THREE.InstancedBufferAttribute(T, 4)); im.customDepthMaterial = prof; im.castShadow = im.receiveShadow = true; im.name = 'cidade_copa'; im.raycast = () => { }; im.computeBoundingSphere(); return im;
  }
  return { malha, assar, rt: [cor, nor] };
}

/* ---------- o mato todo: quem planta, quem troca de distância, quem vira muda
   ctx: { THREE, V, alta, url, addInst, buscar(gid, ficha, caixa), invalidar, invalidarSombra,
          chao(x, y, raio) → função (x, y) → { z, tipo } | null } */
export function criarMato(ctx) {
  const { THREE, V, alta, addInst, buscar, invalidar, invalidarSombra } = ctx;
  let veio = false; const fila = [];   // quem espera a folhagem chegar (a mata fotografa as plantas com ela)
  const tex = new THREE.TextureLoader().load(ctx.url + 'folhas.webp', () => { veio = true; for (const f of fila.splice(0)) f(); invalidar(3); invalidarSombra(); }); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = alta ? 8 : 2; tex.userData.lado = 1536; tex.userData.doVisor = true;
  const { m: mat, prof } = materiais(THREE, tex, alta); mat.userData.doVisor = true;
  const D = alta ? [70, 190] : [30, 95];   // até onde vai a inteira e a de meia distância (m, a 45° de lente)
  const moitas = [], conj = [];   // { gid, itens, malhas: { 'sp|v|nível': InstancedMesh } }
  let adulto = true, ultima = null; const o3 = new THREE.Object3D(), cor = new THREE.Color(), protos = new Map(); let gLonge = null, gMuda = null;
  const P2 = (sp, v) => { const k = sp + v; if (!protos.has(k)) protos.set(k, arvore(THREE, sp, semente(sp) + v * 97, alta)); return protos.get(k); };
  const malha = (gid, geo, n, celI) => {
    const g = celI ? geo.clone() : geo; if (celI) g.setAttribute('celI', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
    const im = new THREE.InstancedMesh(g, mat, n); im.customDepthMaterial = prof; im.castShadow = im.receiveShadow = true; im.userData.noAO = true; im.setColorAt(0, cor.set(1, 1, 1)); im.count = 0; im.visible = false; addInst(gid, im, [], false); return im;
  };
  /* itens: { sp, p, H, cr, rot, tinta, info, muda (pode virar muda), v (semente) } */
  function plantar(itens, gid, busca = true) {
    const C = { gid, itens, malhas: new Map() }, porEsp = new Map(), box = new THREE.Vector3();
    itens.forEach((it, k) => { it.v = k % 2; it.pos = V(it.p[0], it.p[1], it.p[2]); const h = semente(it.sp + k * 7919); it.tom = [1 + ((h & 255) / 255 - .5) * .22, 1 + ((h >> 8 & 255) / 255 - .5) * .14, 1 + ((h >> 16 & 255) / 255 - .5) * .18];
      if (it.tinta) it.tom = it.tom.map((t, j) => t * it.tinta[j]); const c = it.sp + '|' + it.v; porEsp.set(c, (porEsp.get(c) || 0) + 1);
      if (busca && it.info) { it.caixa = new THREE.Box3(); buscar(gid, it.info, it.caixa); } });
    for (const [c, n] of porEsp) { const [sp, v] = c.split('|'); P2(sp, +v).forEach((g, nv) => C.malhas.set(c + '|' + nv, malha(gid, g, n))); }
    C.longe = malha(gid, gLonge = gLonge || deLonge(THREE, alta ? 150 : 78), itens.length, true);
    if (itens.some(i => i.muda)) C.muda = malha(gid, gMuda = gMuda || muda(THREE), itens.length, true);
    for (const m of [...C.malhas.values(), C.longe, C.muda]) if (m) m.userData.mato = true;
    caixas(C); conj.push(C); ultima = null; return C;
  }
  function caixas(C) { for (const it of C.itens) if (it.caixa) { const m = !adulto && it.muda, w = m ? .35 : it.cr, h = m ? 1.35 : it.H; it.caixa.min.set(it.pos.x - w, it.pos.y, it.pos.z - w); it.caixa.max.set(it.pos.x + w, it.pos.y + h, it.pos.z + w); } }
  const LC = {}; for (const k in ESPECIES) LC[k] = uvCel(ESPECIES[k].longe);
  const larga = uvCel('larga1');
  function distribuir(cam) {
    const f = Math.tan(cam.fov * Math.PI / 360) / .4142; let mudou = false;   // mudou = árvore perto trocou de desenho: a sombra dela também
    for (const C of conj) {
      const todas = [...C.malhas.values(), C.longe]; if (C.muda) todas.push(C.muda); for (const m of todas) { m.count = 0; m.userData.infos = []; }
      for (const it of C.itens) {
        if (it.fora) continue;
        const E = ESPECIES[it.sp]; let im, sx, sy;
        if (!adulto && it.muda) { im = C.muda; sx = sy = .94 + it.tom[0] * .06; }
        else { const d = it.pos.distanceTo(cam.position) * f * (C.gid === 'ent' ? 1.7 : 1), nv = d < D[0] ? 0 : d < D[1] ? 1 : 2; if (it.nv !== nv) { if (it.nv == null || Math.min(nv, it.nv) < 1) mudou = true; it.nv = nv; } if (nv < 2) { im = C.malhas.get(it.sp + '|' + it.v + '|' + nv); sx = it.cr / 2.5; sy = it.H / E.h; } else { im = C.longe; sx = it.cr * 2 * Math.sqrt(E.w); sy = it.H; } }
        const k = im.count++; o3.position.copy(it.pos); o3.rotation.set(0, it.rot, 0); o3.scale.set(sx, sy, sx); o3.updateMatrix(); im.setMatrixAt(k, o3.matrix);
        cor.setRGB(it.tom[0], it.tom[1], it.tom[2]); im.setColorAt(k, cor); im.userData.infos.push(it.info);
        const ci = im.geometry.attributes.celI; if (ci) { const c = LC[it.sp]; ci.setXY(k, c[0] - larga[0], c[1] - larga[1]); }
        it.o = im;
      }
      for (const m of todas) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; if (m.geometry.attributes.celI) m.geometry.attributes.celI.needsUpdate = true; m.computeBoundingSphere(); }
    }
    for (const im of moitas) { let d = 1e9; for (const p of im.userData.pes) d = Math.min(d, p.distanceTo(cam.position)); const g = im.geometry, n = g.index.count; g.setDrawRange(0, d * f > 75 ? Math.round(n * .36 / 6) * 6 : n); }
    return mudou;
  }
  /* arbustos: um desenho só; a espécie do arbusto é a casa do atlas */
  const SEBE = ['sebe', 'larga2', 'sebeflor', 'miuda'];
  function arbustos(lista, gid) {   // { p, s, v, r (rad), info }
    if (!lista.length) return; const im = malha(gid, arbusto(THREE, alta ? 72 : 40), lista.length, true), ci = im.geometry.attributes.celI;
    lista.forEach((a, k) => { const h = semente(k * 31 + 7), q = (h & 255) / 255; o3.position.copy(V(a.p[0], a.p[1], a.p[2])); o3.rotation.set(0, a.r, 0); o3.scale.set(a.s * (1.05 + q * .3), a.s * (.95 + (h >> 8 & 255) / 255 * .35), a.s * (1.35 - q * .3)); o3.updateMatrix(); im.setMatrixAt(k, o3.matrix);
      cor.setRGB(.92 + q * .22, .92 + (h >> 16 & 255) / 255 * .16, .9); im.setColorAt(k, cor); const c = uvCel(SEBE[a.v % 4]); ci.setXY(k, c[0] - larga[0], c[1] - larga[1]); });
    im.userData.infos = lista.map(a => a.info); im.count = lista.length; im.visible = true; im.computeBoundingSphere(); im.userData.pes = lista.map(a => V(a.p[0], a.p[1], a.p[2])); moitas.push(im); return im;
  }
  /* tufos: só em volta da câmera e só com ela perto do chão. A posição sai da CASA do terreno (não da câmera): andar não faz a grama pular.
     Na beira da guia o tufo é certo e mais alto: é o que desfaz a linha reta do gramado. */
  const NT = alta ? 5200 : 1700, RT = alta ? 34 : 19; let tf = null, tfPos = null, tfVer = -1, tfMs = 0; const tfDir = new THREE.Vector3(), vt = new THREE.Vector3();
  function tufos(cam, ver, gid) {
    const p = cam.position, x0 = p.x, y0 = -p.z;
    if (tfPos && ver === tfVer && Math.hypot(tfPos[0] - x0, tfPos[1] - y0) < 3 && Math.abs(tfPos[2] - p.y) < 3 && cam.getWorldDirection(vt).dot(tfDir) > .96) return false;
    const t0 = performance.now(); tfPos = [x0, y0, p.y]; tfVer = ver; cam.getWorldDirection(tfDir); cam.updateMatrixWorld(); const S = ctx.chao(x0, y0, RT + 1), chao = S(x0, y0); if (!tf) { tf = malha(gid, tufo(THREE), NT, true); tf.castShadow = false; tf.userData.mato = tf.userData.tufo = true; tf.raycast = () => { }; }
    let n = 0; const ci = tf.geometry.attributes.celI, cp = uvCel('capim'), gr = uvCel('grama');
    if (!chao || p.y - chao.z < 14) {
      const e = alta ? .30 : .36, i0 = Math.floor((x0 - RT) / e), i1 = Math.ceil((x0 + RT) / e), j0 = Math.floor((y0 - RT) / e), j1 = Math.ceil((y0 + RT) / e), cand = [];
      const zc = chao ? chao.z : p.y - 2, dentro = (x, y) => { vt.set(x, zc, -y).applyMatrix4(cam.matrixWorldInverse); if (vt.z > -.2) return Math.hypot(x - x0, y - y0) < 2; vt.applyMatrix4(cam.projectionMatrix); return Math.abs(vt.x) < 1.45 && Math.abs(vt.y) < 1.6; };
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const h = Math.imul(i * 73856093 ^ j * 19349663, 2654435761) >>> 0, a = (h & 1023) / 1023, b = (h >> 10 & 1023) / 1023, x = (i + a) * e, y = (j + b) * e, d = Math.hypot(x - x0, y - y0); if (d > RT) continue;
        if (!dentro(x, y)) continue; cand.push([d, x, y, h]); }
      cand.sort((a, b) => a[0] - b[0]);
      for (const [d, x, y, h] of cand) { if (n >= NT) break; const c = (h >> 20 & 1023) / 1023, s = S(x, y); if (!s || (s.tipo !== 'grama' && s.tipo !== 'terreno')) continue;
        let beira = false; for (const [ax, ay] of [[.38, 0], [-.38, 0], [0, .38], [0, -.38]]) { const q = S(x + ax, y + ay); if (!q || (q.tipo !== 'grama' && q.tipo !== 'terreno') || Math.abs(q.z - s.z) > .5) { beira = true; break; } }
        const ladeira = s.tipo === 'terreno'; if (!beira && c > (ladeira ? .8 : .95) * (1 - .55 * d / RT)) continue;
        const alto = ladeira && c < .045 && (h >> 3 & 7) < 5, k = (alto ? .46 : (beira ? .22 : .16) * (ladeira ? 1 : .72)) * (.7 + .7 * ((h >> 5 & 255) / 255)) * lim((RT - d) / 5, .25, 1);
        o3.position.copy(V(x, y, s.z)); o3.rotation.set(0, c * 40, 0); o3.scale.set(k * 1.5, k * (alto ? 1.05 : .95), k * 1.5); o3.updateMatrix(); tf.setMatrixAt(n, o3.matrix);
        cor.setRGB(1.28 + (h & 63) / 63 * .34, 1.16 + (h >> 6 & 63) / 63 * .18, 1.12); tf.setColorAt(n, cor); const q = alto ? cp : gr; ci.setXY(n, q[0] - larga[0], q[1] - larga[1]); n++;
        // beira: mais um tufo do lado, para a linha não ficar de dente em dente
        if (beira && n < NT) { const x2 = x + ((h >> 7 & 63) / 63 - .5) * .42, y2 = y + ((h >> 13 & 63) / 63 - .5) * .42, w = S(x2, y2); if (w && w.tipo === s.tipo) { o3.position.copy(V(x2, y2, w.z)); o3.rotation.y += 1.3; o3.scale.multiplyScalar(.8); o3.updateMatrix(); tf.setMatrixAt(n, o3.matrix); tf.setColorAt(n, cor); ci.setXY(n, gr[0] - larga[0], gr[1] - larga[1]); n++; } } }
    }
    tf.count = n; tf.visible = n > 0; if (n) { tf.instanceMatrix.needsUpdate = tf.instanceColor.needsUpdate = ci.needsUpdate = true; tf.computeBoundingSphere(); } tfMs = performance.now() - t0; return true;
  }
  return {
    mat, plantar, arbustos,
    mata: renderer => criarMata({ THREE, renderer, tex, alta, quando: f => { const g = () => { f(); invalidar(3); invalidarSombra(); }; if (veio) g(); else fila.push(g); } }),
    get adulto() { return adulto; },
    modo(a) { adulto = !!a; conj.forEach(caixas); for (const C of conj) for (const it of C.itens) it.nv = null; ultima = null; invalidarSombra(); },
    /* tira a árvore cujo pé cai em testa(x, z) e devolve quem a repõe. Por ITEM, e contado (dois módulos podem tirar a mesma):
       a lista de instâncias é refeita quando a câmera anda, e zerar a matriz fazia a árvore voltar no passo seguinte */
    copas() { const L = []; for (const C of conj) for (const it of C.itens) if (!it.fora && it.H > 2.5 && (adulto || !it.muda)) L.push({ c: new THREE.Vector3(it.pos.x, it.pos.y + it.H * .62, it.pos.z), r: Math.max(it.cr, it.H * .36) }); return L; },
    tirar(gids, testa) {
      const g = conj.filter(C => gids.includes(C.gid)).flatMap(C => C.itens).filter(it => testa(it.pos.x, it.pos.z)); for (const it of g) it.fora = (it.fora || 0) + 1; ultima = null;
      return () => { for (const it of g.splice(0)) it.fora--; ultima = null; };
    },
    /* antes de cada quadro: só trabalha quando a câmera andou. ver = versão dos trechos carregados */
    quadro(cam, ver) {
      const p = cam.position;
      if (!ultima || Math.hypot(p.x - ultima[0], p.y - ultima[1], p.z - ultima[2]) > Math.max(6, ultima[4] * .12) || Math.abs(cam.fov - ultima[3]) > 4) {
        let perto = 1e9; for (const C of conj) for (const it of C.itens) perto = Math.min(perto, it.pos.distanceTo(p));
        ultima = [p.x, p.y, p.z, cam.fov, perto]; if (distribuir(cam)) invalidarSombra(); }
      tufos(cam, ver, 'pai');
    },
    conta() { const r = {}; let t = 0, c = 0; for (const C of conj) for (const m of [...C.malhas.values(), C.longe, C.muda]) if (m && m.visible) { c++; t += m.count * m.geometry.index.count / 3; } r.chamadas = c + (tf && tf.visible ? 1 : 0); r.triangulos = t; r.tufos = tf ? tf.count : 0; r.tufosMs = tfMs; return r; },
  };
}

/* ---------- gramado e talude: a mesma grama em duas escalas viradas, mancha de seca e de sombra, e o solo aparecendo
   onde a encosta é forte ou a semeadura falhou. Vale para o canteiro (tipo 'grama') e para o terreno (tipo 'terreno'). */
export function vestirChao({ THREE, MAT, url, macro, aniso, normal, normalSolo, alta }) {
  const L = new THREE.TextureLoader(), t = f => { const x = L.load(url + f); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = aniso; return x; };
  const grama = t('grama.webp'), solo = t('solo.webp');
  for (const [k, m] of [['grama', MAT.grama], ['terreno', MAT.terreno]]) {
    const terr = k === 'terreno'; m.map = grama; m.color.set(0xffffff); m.bumpMap = null; m.bumpScale = 0; m.roughness = 1; m.userData.tile = 2; if (normal) { m.normalMap = terr ? normalSolo || normal : normal; m.normalScale.set(.7, .7); }
    m.onBeforeCompile = sh => {
      sh.uniforms.tMacro = { value: macro }; sh.uniforms.tSolo = { value: solo };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacroP; varying float vNy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMacroP = (modelMatrix * vec4(transformed, 1.0)).xyz; vNy = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacroP; varying float vNy; uniform sampler2D tMacro, tSolo;').replace('#include <map_fragment>', `{
        vec2 q = vMacroP.xz; float mA = texture2D(tMacro, q / 57.).r, mD = texture2D(tMacro, q.yx / 173. + .13).r, mB = texture2D(tMacro, q.yx / 11.3 + .31).r, mC = texture2D(tMacro, q / 3.1 + .7).r;
        vec3 g1 = texture2D(map, q / 1.3).rgb, g2 = texture2D(map, mat2(.8, .6, -.6, .8) * q / 2.3).rgb; vec3 g = mix(g1, g2, .28 + .3 * mB);
        float seca = smoothstep(.44, .60, mD * .35 + mA * .40 + mB * .25), lum = dot(g, vec3(.3, .55, .15));
        // três tons que se misturam: viçoso, comum e seco — e a mancha escura do capim mais alto
        g = mix(g, vec3(lum) * vec3(1.05, 1.10, .74), ${alta ? '.38' : '.26'}); g = mix(g, lum * vec3(1.66, 1.34, .70), seca * ${terr ? '.70' : '.36'});
        g *= mix(1., .66, smoothstep(.50, .62, mB * .5 + mC * .2 + mA * .3) * ${terr ? '1.' : '.6'}); g *= (.62 + .56 * mC + .5 * (mB - .5) + .5 * (mD - .5)) * ${alta ? '1.02' : '1.22'};
        ${terr ? `float en = clamp((.975 - vNy) / .25, 0., 1.), falha = mA * .30 + mB * .45 + mC * .35;
        float k = smoothstep(.60, .74, falha * .86 + en * .27 + clamp((.80 - vNy) / .16, 0., 1.) * .5);
        vec3 s = mix(texture2D(tSolo, q / 2.7 + vec2(0., vMacroP.y / 2.7)).rgb, texture2D(tSolo, q.yx / 7.3).rgb, .4) * (.80 + .4 * mB);
        g = mix(g, g * vec3(1.12, 1.10, .82), en * .5); g = mix(g, s, k);`
        // canteiro da avenida: capim ralo, palha e falha de terra pisada, como em canteiro de rua
        : `vec2 r = mat2(.8, .6, -.6, .8) * q; float f1 = texture2D(tMacro, r / 6.7 + .2).r, f2 = texture2D(tMacro, r / 1.9 + .6).r, f3 = texture2D(tMacro, q / .61).r, fl = f1 * .40 + f2 * .36 + f3 * .24; g = mix(g, dot(g, vec3(.3, .55, .15)) * vec3(1.72, 1.46, .74), .62 * smoothstep(.45, .53, f1 * .5 + f3 * .2 + mB * .3)); g *= .70 + .62 * f2;
        vec3 s = mix(texture2D(tSolo, q / 1.7).rgb, texture2D(tSolo, r / 4.3).rgb, .4) * vec3(1.0, .96, .90); g = mix(g, s, .90 * smoothstep(.515, .555, fl));`}
        diffuseColor.rgb *= g; }`);
    };
    m.customProgramCacheKey = () => 'verde|' + k; m.needsUpdate = true;
  }
}
