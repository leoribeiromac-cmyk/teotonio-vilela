/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* CORTE — a face cortada do modelo, a rede de drenagem acesa e os rótulos na cena.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   · criarFace()     a TAMPA do corte: camadas do pavimento na espessura de projeto,
                     em degraus (cada camada avança um pouco mais que a de cima, como
                     na vala aberta da obra), muro, guia e caixas com o miolo cheio
                     (o perfil sai do PRÓPRIO modelo, cortado pelo plano) e os tubos
   · criarRotulos()  nome e medida com linha de chamada, em tamanho fixo de tela
   · criarRede()     os tubos por cima da pista translúcida, com a seta do fluxo

   Nada aqui inventa medida: espessura vem de greide_str (índice), perfil vem da
   malha, diâmetro e declividade vêm da lista de tubos. */

const PASSO = { SMA: 0, Concreto: 0, CBUQ: .5, CCR: .8, BGTC: 1.1, BGS: 1.75, Brita: .5, 'C. magro': .5, Subleito: 2.45, solo: 2.45, Solo: 2.45 };
export const FRENTE = 2.45;   // até onde o degrau mais fundo avança, em metros

/* ============================================================ a face cortada */
export function criarFace({ THREE, V, CH, canvasTex, speckle }) {
  const COR = { SMA: 0x161616, CBUQ: 0x26262a, BGTC: 0x9a9a94, BGS: 0xb39a70, Concreto: 0xcfccc4, CCR: 0xa3a19a, Brita: 0x7e7a72, 'C. magro': 0x9d9b93, Solo: 0x5d4430, Subleito: 0x9a5a34, solo: 0x6a4b34 };
  const ROUPA = { SMA: 'c_sma', CBUQ: 'c_cbuq', BGTC: 'c_bgtc', BGS: 'c_bgs', Concreto: 'c_conc', CCR: 'c_ccr', 'C. magro': 'c_ccr', Brita: 'c_brita', Subleito: 'c_subl', Solo: 'c_subl', solo: 'c_solo', muro: 'c_conc', tubo: 'c_conc' };
  const OCO = new THREE.MeshBasicMaterial({ color: 0x050607, side: THREE.DoubleSide });
  const DENTRO = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /* O corte é um plano GLOBAL do renderer: tira tudo o que está à frente da estaca. A
     tampa mora à frente dele, então os materiais dela não obedecem ao plano — era por
     obedecer que ela entrava 2 cm para dentro e deixava as cascas ocas à mostra. */
  const semPlano = m => { const ob = m.onBeforeCompile, ck = m.customProgramCacheKey; m.onBeforeCompile = (sh, r) => { if (ob) ob.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', ''); }; m.customProgramCacheKey = () => (ck ? ck.call(m) : '') + '|livre'; return m; };
  [OCO, DENTRO].forEach(semPlano);
  const cache = new Map();
  function mat(nome) {
    let m = cache.get(nome); if (m) return m;
    m = new THREE.MeshStandardMaterial({ color: COR[nome] || COR.Concreto, roughness: .95, side: THREE.DoubleSide }); CH.veste(m, ROUPA[nome] || 'c_solo');
    const ob = m.onBeforeCompile, ck = m.customProgramCacheKey;
    // a face fica à sombra do próprio terreno: sem luz própria as camadas sumiam no preto. No topo do degrau (vC.z = distância ao degrau de cima) a quina escurece.
    m.onBeforeCompile = (sh, r) => { ob.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'diffuseColor.rgb *= 1. - .62 * exp(-max(vC.z, 0.) * 6.5); totalEmissiveRadiance = diffuseColor.rgb * mix(.50, .16, step(.7, abs(nmundo().y)));'); };
    m.customProgramCacheKey = () => ck.call(m) + '|face2'; semPlano(m);
    m.name = 'fatia_' + nome; m.userData.tile = 1.2; cache.set(nome, m); return m;
  }

  /* perfil de uma malha fechada no plano: segmentos → contornos → polígonos com furo */
  function perfil(malha, p, d, r) {
    const g = malha.geometry, P = g.attributes.position.array, I = g.index ? g.index.array : null, n = I ? I.length : P.length / 3, seg = [], w = p[0] * d[0] + p[1] * d[1], w2 = p[0] * r[0] + p[1] * r[1];
    const S = k => P[3 * k] * d[0] - P[3 * k + 2] * d[1] - w, T = k => P[3 * k] * r[0] - P[3 * k + 2] * r[1] - w2;
    for (let t = 0; t + 2 < n; t += 3) { const v = I ? [I[t], I[t + 1], I[t + 2]] : [t, t + 1, t + 2], s = v.map(S); if ((s[0] < 0) === (s[1] < 0) && (s[1] < 0) === (s[2] < 0)) continue; const q = [];
      for (let k = 0; k < 3; k++) { const a = k, b = (k + 1) % 3; if ((s[a] < 0) !== (s[b] < 0)) { const f = s[a] / (s[a] - s[b]); q.push([T(v[a]) + f * (T(v[b]) - T(v[a])), P[3 * v[a] + 1] + f * (P[3 * v[b] + 1] - P[3 * v[a] + 1])]); } }
      if (q.length === 2 && Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) > 5e-4) seg.push(q); }
    const viz = new Map(), K = q => Math.round(q[0] * 250) + '|' + Math.round(q[1] * 250); seg.forEach((s, i) => s.forEach(q => { const k = K(q); (viz.get(k) || viz.set(k, []).get(k)).push(i); }));
    const uso = new Uint8Array(seg.length), voltas = [];
    for (let i = 0; i < seg.length; i++) { if (uso[i]) continue; uso[i] = 1; const L = [seg[i][0], seg[i][1]]; for (let guarda = 0; guarda < 4000; guarda++) { const k = K(L[L.length - 1]), j = (viz.get(k) || []).find(x => !uso[x]); if (j == null) break; uso[j] = 1; L.push(K(seg[j][0]) === k ? seg[j][1] : seg[j][0]); }
      if (L.length > 3 && K(L[0]) === K(L[L.length - 1])) L.pop(); if (L.length < 3) continue; let ar = 0; L.forEach((a, k) => { const b = L[(k + 1) % L.length]; ar += a[0] * b[1] - b[0] * a[1]; }); if (Math.abs(ar) / 2 > .004) voltas.push({ L: L.map(q => new THREE.Vector2(q[0], q[1])), a: Math.abs(ar) / 2, furos: [] }); }
    voltas.sort((a, b) => b.a - a.a); const cheios = [], dentro = (q, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i].y > q.y) !== (L[j].y > q.y) && q.x < (L[j].x - L[i].x) * (q.y - L[i].y) / (L[j].y - L[i].y) + L[i].x) c = !c; return c; };
    for (const v of voltas) { const pai = cheios.find(c => dentro(v.L[0], c.L) && !c.furos.some(f => dentro(v.L[0], f))); if (pai) pai.furos.push(v.L); else cheios.push(v); }
    return cheios;
  }

  /* A TAMPA na estaca m, de t0 a t1 (m, + à direita do eixo), com o solo até `prof`
     abaixo da superfície mais baixa. lado = −1: fica o que vem antes da estaca; +1: o
     que vem depois. degraus: as camadas avançam para fora em escada.
     superficie(x, y) → { z, st } da superfície acabada (sem muro). */
  return function tampa({ A, m, t0, t1, prof, lado, degraus, estr, superficie, solidos, tubos }) {
    const p = A.pos(m), d = A.dir(m), r = [d[1], -d[0]], fora = -lado, porMat = new Map(), EPS = .012;
    const W = (t, z, f) => V(p[0] + r[0] * t + d[0] * f * fora, p[1] + r[1] * t + d[1] * f * fora, z);
    const pega = k => { let g = porMat.get(k); if (!g) porMat.set(k, g = { p: [], n: [], i: [], c: [] }); return g; };
    const NF = [d[0] * fora, 0, -d[1] * fora];
    const poe = (k, pts, nor, cs) => { const g = pega(k), n0 = g.p.length / 3; pts.forEach((q, i) => { g.p.push(q.x, q.y, q.z); g.n.push(...nor); g.c.push(...cs[i]); }); for (let i = 1; i < pts.length - 1; i++) g.i.push(n0, n0 + i, n0 + i + 1); };
    const av = nome => EPS + (degraus ? (PASSO[nome] ?? FRENTE) : 0);
    // amostra a superfície: 25 cm, e a troca de piso achada no centímetro
    const le = t => { const s = superficie(p[0] + r[0] * t, p[1] + r[1] * t); return s ? { t, z: s.z, st: s.st } : { t, z: NaN, st: 'terreno' }; };
    let am = []; for (let t = t0; t <= t1 + 1e-6; t += .25) am.push(le(t));
    { const o = [am[0]]; for (let i = 1; i < am.length; i++) { let a = am[i - 1], b = am[i]; if (a.st !== b.st || Math.abs(a.z - b.z) > .06) { for (let k = 0; k < 6; k++) { const c = le((a.t + b.t) / 2); if (c.st === a.st && Math.abs(c.z - a.z) <= Math.abs(c.z - b.z) + .02) a = c; else b = c; } if (a !== am[i - 1]) o.push(a); if (b !== am[i]) o.push({ ...b, t: a.t + 1e-4 }); } o.push(am[i]); } am = o; }
    for (let i = 0; i < am.length; i++) if (!Number.isFinite(am[i].z)) { let a = i, b = i; while (a >= 0 && !Number.isFinite(am[a].z)) a--; while (b < am.length && !Number.isFinite(am[b].z)) b++; const x = am[a] || am[b], y = am[b] || am[a]; if (!x) return new THREE.Group(); am[i] = { t: am[i].t, st: am[i].st, z: x.z + (y.z - x.z) * (b === a ? 0 : (i - a) / Math.max(1, b - a)) }; }
    let zmin = Infinity; for (const a of am) if (a.z < zmin) zmin = a.z; const base = zmin - prof, zmax = am.reduce((q, a) => a.t > t0 * .6 && a.t < 0 ? Math.max(q, a.z) : q, zmin);
    for (let i = 0; i < am.length - 1; i++) {
      const a = am[i], b = am[i + 1]; if (b.t - a.t < 2e-4) continue; const L = [...(estr[a.st] || estr.terreno), ['solo', Infinity]]; let y = 0, fa = -1;
      for (const [nome, esp] of L) { const f = av(nome), z0a = a.z - y, z0b = b.z - y, z1a = esp === Infinity ? base : z0a - esp, z1b = esp === Infinity ? base : z0b - esp, h = Math.min(esp, z0a - z1a);
        poe(nome, [W(a.t, z0a, f), W(b.t, z0b, f), W(b.t, z1b, f), W(a.t, z1a, f)], NF, nome === 'solo' ? [[a.t, zmax - z0a, 9, 1], [b.t, zmax - z0b, 9, 1], [b.t, zmax - base, 9, 1], [a.t, zmax - base, 9, 1]] : [[a.t, 0, 9, 1], [b.t, 0, 9, 1], [b.t, h, 9, 1], [a.t, h, 9, 1]]);
        if (degraus && fa >= 0 && f > fa + .01) poe(nome, [W(a.t, z0a, fa), W(b.t, z0b, fa), W(b.t, z0b, f), W(a.t, z0a, f)], [0, 1, 0], [[a.t, 1.02, 0, 1], [b.t, 1.02, 0, 1], [b.t, 1.02, f - fa, 1], [a.t, 1.02, f - fa, 1]]);
        // onde o piso muda de tipo, o topo de uma camada dá para o vazio da vizinha: fecha a lateral
        if (degraus) for (const [viz, q, zt] of [[am[i - 1], a, z0a], [am[i + 2], b, z0b]]) { if (!viz || viz.st === a.st || nome === 'solo') continue; const zb = q === a ? z1a : z1b, sg = q === a ? -1 : 1; poe(nome, [W(q.t, zt, 0), W(q.t, zt, f), W(q.t, zb, f), W(q.t, zb, 0)], [r[0] * sg, 0, -r[1] * sg], [[0, 0, 9, 1], [f, 0, 9, 1], [f, h, 9, 1], [0, h, 9, 1]]); }
        fa = f; y += esp; }
    }
    if (degraus) { const F = av('solo'); poe('solo', [W(t0, base, F), W(t1, base, F), W(t1, base, F + 14), W(t0, base, F + 14)], [0, 1, 0], [[t0, 1, 0, 1], [t1, 1, 0, 1], [t1, 1, 14, 1], [t0, 1, 14, 1]]); }   // o fundo da vala
    // muro, sapata, caixa e poço: o perfil de verdade, cheio, avançando até a frente da escada
    const FM = degraus ? FRENTE + .06 : .03;
    for (const o of solidos) for (const c of perfil(o, p, d, r)) {
      if (c.L.every(q => q.x < t0 || q.x > t1)) continue; const tri = THREE.ShapeUtils.triangulateShape(c.L, c.furos), pts = [...c.L, ...c.furos.flat()], g = pega('muro'), n0 = g.p.length / 3;
      for (const q of pts) { const w = W(q.x, q.y, FM); g.p.push(w.x, w.y, w.z); g.n.push(...NF); g.c.push(q.x, 1, 9, 1); } for (const t of tri) g.i.push(n0 + t[0], n0 + t[1], n0 + t[2]);
      let cx = 0, cy = 0; c.L.forEach(q => { cx += q.x / c.L.length; cy += q.y / c.L.length; });
      for (const L of [c.L, ...c.furos]) L.forEach((q, i) => { const s = L[(i + 1) % L.length]; let nx = s.y - q.y, ny = q.x - s.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; let sg = THREE.ShapeUtils.isClockWise(L) ? -1 : 1; if (L !== c.L) sg = -sg; nx *= sg; ny *= sg;
        poe('muro', [W(q.x, q.y, 0), W(s.x, s.y, 0), W(s.x, s.y, FM), W(q.x, q.y, FM)], [r[0] * nx, ny, -r[1] * nx], [[0, 1, 9, 1], [0, 1, 9, 1], [FM, 1, 9, 1], [FM, 1, 9, 1]]); });
    }
    const grp = new THREE.Group(); grp.name = 'tampa_corte'; const ancoras = { tubos: [] };
    for (const [k, g] of porMat) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('aC', new THREE.Float32BufferAttribute(g.c, 4)); geo.setIndex(g.i);
      const o = new THREE.Mesh(geo, mat(k)); o.receiveShadow = false; grp.add(o); }   // sem sombra: o passe de sombra ignora o corte, e o que foi tirado continuaria a fazer sombra na face
    // tubos: saem da terra, com a parede cheia e o oco escurecendo para dentro
    for (const tb of tubos) {
      const da = (tb.a[0] - p[0]) * d[0] + (tb.a[1] - p[1]) * d[1], db = (tb.b[0] - p[0]) * d[0] + (tb.b[1] - p[1]) * d[1]; if (da * db > 0 || Math.abs(da - db) < 1e-6) continue;
      const u = da / (da - db), x = tb.a[0] + u * (tb.b[0] - tb.a[0]), y = tb.a[1] + u * (tb.b[1] - tb.a[1]), tc = (x - p[0]) * r[0] + (y - p[1]) * r[1]; if (tc < t0 || tc > t1) continue;
      const comp = Math.hypot(tb.a[0] - tb.b[0], tb.a[1] - tb.b[1]) || 1, reto = Math.abs(da - db) / comp > .7, zc = tb.a[2] + u * (tb.b[2] - tb.a[2]), ri = tb.d / 2, re = ri + (tb.wall || .08), N = 48, F0 = (degraus ? FRENTE : 0) + EPS + .008, F1 = degraus && reto ? F0 + .62 : F0 + .02;
      const ladoT = (f0, f1, ra, rb, cor, dentro) => { const P = [], C = [], NN = [], I = [], ac = []; for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const [f, R, q] of [[f0, ra, 0], [f1, rb, 1]]) { const w = W(tc + c * R, zc + s * R, f); P.push(w.x, w.y, w.z); if (ra === rb) { const sg = dentro ? -1 : 1; NN.push(r[0] * c * sg, s * sg, -r[1] * c * sg); } else NN.push(...NF); C.push(...(cor ? cor[q] : [1, 1, 1])); ac.push(c * R, 1, 9, 1); } if (k < N) { const q = 2 * k; I.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(ac, 4)); g.setIndex(I); return g; };
      grp.add(new THREE.Mesh(ladoT(F1, F1, ri, re), mat('tubo'))); if (reto && degraus) { grp.add(new THREE.Mesh(ladoT(F0 - .05, F1, re, re), mat('tubo'))); grp.add(new THREE.Mesh(ladoT(F0, F1, ri, ri, [[.006, .007, .008], [.24, .225, .195]], true), DENTRO)); }
      grp.add(new THREE.Mesh(ladoT(F0, F0, 0, ri), OCO));
      ancoras.tubos.push({ tb, t: tc, p: W(tc + re * .72, zc + re * .72, F1) });
    }
    grp.traverse(o => { o.raycast = () => { }; });
    /* onde cada rótulo se prende: o topo do degrau da camada, na abscissa pedida */
    ancoras.camada = (t, nome) => { const a = am.reduce((q, s) => Math.abs(s.t - t) < Math.abs(q.t - t) ? s : q, am[0]), L = estr[a.st] || []; let y = 0, fa = 0; for (const [n, e] of L) { const f = av(n); if (n === nome) return { p: W(t, a.z - y - (degraus && f > fa + .05 ? 0 : e / 2), degraus && f > fa + .05 ? (fa + f) / 2 + .1 : f), esp: e, st: a.st }; y += e; fa = f; } return null; };
    ancoras.ponto = W; grp.userData.ancoras = ancoras; return grp;
  };
}

/* ============================================================ rótulos na cena
   Uma malha só, uma chamada: cada rótulo é um cartão desenhado num atlas e posto na
   TELA (tamanho fixo em px, legível a um braço do celular), com linha de chamada até o
   ponto da cena. Sai na foto, no vídeo e na apresentação, porque é cena e não HTML. */
const VAGAS = 16;
export function criarRotulos({ THREE, camera, renderer, alta, paineis }) {   // paineis(): os retângulos da interface que ficam por cima do modelo (só no computador)
  const E = 2, AW = 1024, tela = document.createElement('canvas'); tela.width = AW; tela.height = 1024; const g = tela.getContext('2d');
  const tex = new THREE.CanvasTexture(tela); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const pos = [], dad = [], idx = []; for (let v = 0; v < VAGAS; v++) for (const tipo of [0, 1, 2]) { const b = pos.length / 3; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x, y, tipo); dad.push(v); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aV', new THREE.Float32BufferAttribute(dad, 1)); geo.setIndex(idx);
  const v4 = () => Array.from({ length: VAGAS }, () => new THREE.Vector4()), U = { tA: { value: tex }, uTela: { value: new THREE.Vector2(400, 800) }, uP: { value: v4() }, uR: { value: v4() }, uG: { value: alta ? 1.6 : 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `attribute float aV; uniform vec2 uTela; uniform vec4 uP[${VAGAS}], uR[${VAGAS}]; varying vec2 vU; varying vec3 vK; void main() { int i = int(aV + .5); vec4 P = uP[i], R = uR[i]; vec2 q = position.xy, w = R.zw * 1024. / ${E}.; vec2 s; vU = vec2(0.); vK = vec3(position.z, 0., 0.);
      if (position.z < 1.5 && P.x < -4000.) w = vec2(0.);
      if (position.z < .5) { vec2 a = P.xy, b = vec2(clamp(a.x, P.z + min(14., w.x * .3), P.z + w.x - min(14., w.x * .3)), clamp(a.y, P.w, P.w + w.y)); if (a.x < P.z || a.x > P.z + w.x) b = vec2(a.x < P.z ? P.z : P.z + w.x, P.w + w.y * .5); vec2 d = b - a; float L = max(length(d), .01); d /= L; s = a + d * L * q.x + vec2(-d.y, d.x) * (q.y - .5) * 5.; vK.y = (q.y - .5) * 5.; }
      else if (position.z < 1.5) { s = P.xy + (q - .5) * 14.; vK.yz = (q - .5) * 14.; }
      else { s = P.zw + q * w; vU = R.xy + q * R.zw; }
      gl_Position = w.x < 1. ? vec4(2., 2., 2., 1.) : vec4(s.x / uTela.x * 2. - 1., 1. - s.y / uTela.y * 2., 0., 1.); }`,
    fragmentShader: `uniform sampler2D tA; uniform float uG; varying vec2 vU; varying vec3 vK; void main() { vec4 c;
      if (vK.x < .5) { float d = abs(vK.y); c = vec4(vec3(1.) * (1. - smoothstep(.7, 1.3, d)), 1. - smoothstep(1.4, 2.5, d)); c.a *= mix(.45, 1., c.r); }
      else if (vK.x < 1.5) { float d = length(vK.yz); c = vec4(mix(vec3(.88, .30, .05), vec3(1.), smoothstep(2.4, 3.2, d)), 1.); c.rgb *= 1. - smoothstep(4.6, 5.2, d); c.a = 1. - smoothstep(5.4, 6.6, d); }
      else { c = texture2D(tA, vec2(vU.x, 1. - vU.y)); }
      gl_FragColor = vec4(c.rgb * uG, c.a);
      #include <colorspace_fragment>
    }` });
  const malha = new THREE.Mesh(geo, mat); malha.name = 'rotulos'; malha.frustumCulled = false; malha.renderOrder = 60; malha.raycast = () => { }; malha.visible = false; malha.userData.noAO = true;
  let L = [], modo = 'coluna', margem = { topo: 84, pe: 96 };
  function cartao(r, x, y) {   // desenha um cartão e devolve a largura e a altura em px do atlas
    const f = (p, t) => `${p} ${t * E}px "Space Grotesk", system-ui, sans-serif`, a = r.menor ? 11.5 : 13.5, b = r.menor ? 10 : 11.5; g.font = f(700, a); const w1 = g.measureText(r.nome).width; g.font = f(700, a); const w2 = r.med ? g.measureText(r.med).width + 8 * E : 0; g.font = f(500, b); const w3 = r.nota ? g.measureText(r.nota).width : 0;
    const px = (r.cor ? 13 : 8) * E, w = Math.ceil(Math.max(w1 + w2, w3) + px + 8 * E), h = Math.ceil((r.nota ? a + b + 13 : a + 11) * E); if (x + w > AW - 4) return null;
    g.fillStyle = 'rgba(14,18,21,.90)'; g.beginPath(); g.roundRect(x, y, w, h, 6 * E); g.fill(); if (r.cor) { g.save(); g.clip(); g.fillStyle = r.cor; g.fillRect(x, y, 6 * E, h); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x + 6 * E, y, E * .75, h); g.restore(); }
    g.textBaseline = 'alphabetic'; const y1 = y + (a + 4) * E; g.fillStyle = '#ffffff'; g.font = f(700, a); g.fillText(r.nome, x + px, y1); if (r.med) { g.fillStyle = '#ffb27a'; g.fillText(r.med, x + px + w1 + 8 * E, y1); } if (r.nota) { g.fillStyle = 'rgba(255,255,255,.80)'; g.font = f(500, b); g.fillText(r.nota, x + px, y1 + (b + 4) * E); } return [w, h]; }
  function por(lista, como) {
    modo = como && como.modo || 'coluna'; margem = { topo: 84, pe: 96, ...(como && como.margem) }; g.clearRect(0, 0, AW, tela.height); let x = 2, y = 2, alt = 0; L = [];
    for (const r of lista) { let q = cartao(r, x, y); if (!q) { x = 2; y += alt + 4; alt = 0; q = cartao(r, x, y); } if (!q || y + q[1] > tela.height) break; L.push({ ...r, uv: [x / AW, y / tela.height, q[0] / AW, q[1] / tela.height], w: q[0] / E, h: q[1] / E }); x += q[0] + 4; alt = Math.max(alt, q[1]); }
    tex.needsUpdate = true; malha.visible = L.length > 0;
  }
  const q = new THREE.Vector3();
  malha.onBeforeRender = () => {
    const el = renderer.domElement, W = el.clientWidth || 400, H = el.clientHeight || 800; U.uTela.value.set(W, H); const C = [];
    for (const r of L) { if (r.rodape) { C.push({ r, fixo: true }); continue; } q.copy(r.p).applyMatrix4(camera.matrixWorldInverse); if (q.z > -.3) continue; const dist = -q.z; if (r.ate && dist > r.ate) continue; q.applyMatrix4(camera.projectionMatrix); if (Math.abs(q.x) > 1.02 || Math.abs(q.y) > 1.02) continue; C.push({ r, x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, dist }); }
    const deitada = W > H && H < 500, topo = deitada ? 74 : Math.min(margem.topo, H * .16), pe = H - (deitada ? 84 : Math.min(margem.pe, H * .2)), postos = [];
    /* deitada: abaixo do cartão do título e acima da barra de vistas */ { const i = C.findIndex(c => c.fixo); if (i >= 0) { const c = C.splice(i, 1)[0]; c.x = c.y = -9999; c.lx = deitada ? W - 8 - c.r.w : 8; c.ly = deitada ? 12 : topo; postos.push(c); } }
    if (modo === 'coluna') {   // legenda técnica: uma coluna de cada lado, na ordem em que as camadas aparecem
      for (let i = C.length - 1; i >= 0; i--) {   // peça afastada das camadas (o muro): o cartão fica do lado dela, fora da coluna — nela, cobria a camada de baixo
        const c = C[i], ou = C.filter(o => o !== c); if (ou.length < 3 || ou.some(o => Math.abs(o.x - c.x) < W * .15) || c.x - 26 - c.r.w < 8) continue; C.splice(i, 1); c.lx = c.x - 26 - c.r.w; c.ly = Math.max(topo, Math.min(pe - c.r.h, c.y - c.r.h / 2)); postos.push(c); }
      for (const lado of ['e', 'd']) { const K = C.filter(c => c.r.lado === lado).sort((a, b) => a.y - b.y); if (!K.length) continue; const altos = K.reduce((s, c) => s + c.r.h, 0), vao = Math.max(1, Math.min(5, (pe - topo - altos) / K.length)); let soma = altos + vao * K.length; while (soma > pe - topo + 4 && K.length) soma -= K.pop().r.h + vao; let y = topo;
        for (const c of K) { c.ly = Math.max(y, c.y - c.r.h / 2); y = c.ly + c.r.h + vao; } y = pe; for (let i = K.length - 1; i >= 0; i--) { K[i].ly = Math.min(K[i].ly, y - K[i].r.h); y = K[i].ly - vao; }
        for (const c of K) { const v = Math.min(150, Math.max(26, W * .12)); c.lx = lado === 'e' ? Math.max(8, c.x - v - c.r.w) : Math.min(W - 8 - c.r.w, c.x + v); for (const o of postos) if (o.fixo && c.lx < o.lx + o.r.w + 8 && c.ly < o.ly + o.r.h + 5) c.lx = Math.min(o.lx + o.r.w + 8, c.x - 26 - c.r.w); postos.push(c); } }
    } else {   // espalhado: o mais importante primeiro, sem um cobrir o outro
      C.sort((a, b) => (b.r.peso || 0) - (a.r.peso || 0) || a.dist - b.dist);
      for (const c of C) { let pos = null; for (const [ox, oy] of [[-c.r.w / 2, -c.r.h - 26], [18, -c.r.h - 12], [-c.r.w - 18, -c.r.h - 12], [18, 12], [-c.r.w - 18, 12]]) { const x = Math.max(6, Math.min(W - 6 - c.r.w, c.x + ox)), y = c.y + oy; if (y < topo || y + c.r.h > pe) continue; if (postos.some(o => x < o.lx + o.r.w + 5 && x + c.r.w + 5 > o.lx && y < o.ly + o.r.h + 5 && y + c.r.h + 5 > o.ly || Math.abs(o.x - c.x) < 9 && Math.abs(o.y - c.y) < 9 || (c.x > o.lx - 6 && c.x < o.lx + o.r.w + 6 && c.y > o.ly - 6 && c.y < o.ly + o.r.h + 6))) continue; pos = [x, y]; break; } if (!pos) continue; [c.lx, c.ly] = pos; postos.push(c); if (postos.length >= VAGAS) break; }
    }
    if (modo === 'coluna' && paineis) for (const o of paineis()) for (let i = postos.length - 1; i >= 0; i--) {   // cartão embaixo de um painel sai para o lado; peça embaixo do painel não tem o que apontar
      const c = postos[i], esq = o.left + o.right < W; if (!c.r.rodape && c.x > o.left && c.x < o.right && c.y > o.top && c.y < o.bottom) { postos.splice(i, 1); continue; }
      if (c.lx < o.right + 8 && c.lx + c.r.w > o.left - 8 && c.ly < o.bottom && c.ly + c.r.h > o.top) c.lx = esq ? o.right + 8 : o.left - 8 - c.r.w; }
    for (let i = 0; i < VAGAS; i++) { const c = postos[i]; if (c) { U.uP.value[i].set(c.x, c.y, Math.round(c.lx), Math.round(c.ly)); U.uR.value[i].set(...c.r.uv); } else U.uR.value[i].set(0, 0, 0, 0); }
    mat.uniformsNeedUpdate = true;
  };
  return { malha, por, tirar: () => { L = []; malha.visible = false; } };
}

/* ============================================================ a rede acesa
   Com a superfície translúcida, os tubos são redesenhados por cima dela, cheios de luz:
   tronco em azul, ramal em ciano, e a seta branca aponta para jusante (de → para e
   geratriz inferior mais baixa na lista de tubos). É desenho: o toque e a ficha
   continuam nos tubos do modelo, que ficam por baixo. */
export function criarRede({ THREE, V, tubos }) {
  const pos = [], nor = [], aR = [], cor = [], idx = [], N = 14, cT = new THREE.Color(0x0b6dff), cR = new THREE.Color(0x12c4e6), up = new THREE.Vector3(0, 1, 0);
  for (const t of tubos) { const a = V(...t.a), b = V(...t.b), d = b.clone().sub(a), L = d.length(); if (L < .05) continue; d.normalize(); const l = new THREE.Vector3().crossVectors(d, up).normalize(), u = new THREE.Vector3().crossVectors(l, d), R = (t.d / 2 + (t.wall || .08)) * 1.13 + .02, c = t.d >= .6 ? cT : cR, desce = a.y >= b.y ? 1 : -1, b0 = pos.length / 3;
    for (let k = 0; k <= N; k++) { const an = k / N * Math.PI * 2, x = Math.sin(an), y = Math.cos(an); for (const [q, s] of [[a, 0], [b, L]]) { pos.push(q.x + (l.x * x + u.x * y) * R, q.y + (l.y * x + u.y * y) * R, q.z + (l.z * x + u.z * y) * R); nor.push(l.x * x + u.x * y, l.y * x + u.y * y, l.z * x + u.z * y); aR.push(desce > 0 ? s : L - s, (k <= N / 2 ? an : an - Math.PI * 2) * R, R); cor.push(c.r, c.g, c.b); } if (k < N) { const q = b0 + 2 * k; idx.push(q, q + 3, q + 1, q, q + 2, q + 3); } } }
  // o último lado de cada tubo volta de +π a −π: a seta só mora em cima, então a emenda (embaixo) não aparece
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .97, side: THREE.FrontSide }); m.name = 'rede';
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; varying vec3 vR, vNv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vNv = normalize(normalMatrix * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR, vNv;').replace('#include <color_fragment>', `#include <color_fragment>
      { float k = clamp(vNv.z, 0., 1.); vec3 c = diffuseColor.rgb; c = mix(c * .22, c * 1.15, smoothstep(.0, .75, k)); c += .30 * pow(clamp(dot(normalize(vNv), normalize(vec3(-.35, .75, .55))), 0., 1.), 10.);
        float W = vR.z * .95, x = abs(vR.y) / W, p = 3.2, f = fract((vR.x + x * vR.z * 1.25) / p) * p, a = fwidth(vR.x) * 1.2 + .01, se = smoothstep(0., a, f) * (1. - smoothstep(.62, .62 + a, f)) * (1. - smoothstep(.92, 1.04, x)); float lon = smoothstep(1.2, .35, fwidth(vR.x));
        c = mix(c, vec3(1.7), se * lon); diffuseColor.rgb = c * 1.25; }`); };
  m.customProgramCacheKey = () => 'rede';
  const o = new THREE.Mesh(g, m); o.name = 'rede'; o.renderOrder = 7; o.raycast = () => { }; o.visible = false; o.userData.noAO = true; return o;
}

/* A boca do tubo numa parede em ângulo: o anel do tubo é reto e a ala é enviesada, então metade dele ficava por
   dentro do concreto. O contorno da boca é projetado na parede pela direção do próprio tubo: oco escuro e anel. */
export function bocaNaParede(THREE, V, t, parede) {
  const a = V(...t.a), b = V(...t.b), d = b.clone().sub(a).normalize(), l = new THREE.Vector3(-d.z, 0, d.x).normalize(), u = new THREE.Vector3().crossVectors(l, d).normalize(); if (u.y < 0) u.negate();
  const R = new THREE.Raycaster(), N = 40, ri = t.d / 2, re = ri + (t.wall || .08), P = [], C = [], I = [], nor = d.clone(); R.far = 3.2; const lado = parede.material.side; parede.material.side = THREE.DoubleSide;
  // do lado de fora para dentro: o primeiro concreto que se vê é a face da ala
  const cai = (r, an, sai) => { const o = b.clone().addScaledVector(l, Math.cos(an) * r).addScaledVector(u, Math.sin(an) * r).addScaledVector(d, 1.8); R.set(o, d.clone().negate()); const h = R.intersectObject(parede, false)[0]; return h ? h.point.addScaledVector(d, sai) : null; };
  let falha = 0; const poe = (r, sai, cor) => { for (let k = 0; k <= N; k++) { const q = cai(r, k / N * Math.PI * 2, sai); if (!q) { falha++; P.push(0, 0, 0); } else P.push(q.x, q.y, q.z); C.push(...cor); } };
  poe(.01, .012, [.004, .004, .005]); poe(ri * .7, .012, [.006, .006, .007]); poe(ri, .012, [.05, .046, .040]); poe(ri, .018, [.30, .285, .25]); poe(re, .018, [.36, .345, .31]); parede.material.side = lado; if (falha) return null;
  for (const f of [0, 1, 3]) for (let k = 0; k < N; k++) { const q = f * (N + 1) + k, s = q + N + 1; I.push(q, s, s + 1, q, s + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const n = new Float32Array(P.length); for (let i = 0; i < n.length; i += 3) { n[i] = nor.x; n[i + 1] = nor.y; n[i + 2] = nor.z; } g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide })); o.receiveShadow = true; o.raycast = () => { }; o.name = 'boca_na_ala'; return o;
}
