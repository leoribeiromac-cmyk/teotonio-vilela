/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* CHÃO — asfalto, concreto, passeio, ciclovia, solo, muros, água e pintura de solo.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   COMO FUNCIONA. Nada aqui é imagem baixada: três texturas pequenas nascem no
   aparelho (grão de agregado, pele de concreto, nuvem de ruído) e o DESENHO
   (emenda, junta serrada, placa, módulo de guia, furo de tirante, trilha de
   roda, piso tátil) é conta no fragmento, em metros. Por isso serve ao celular
   e ao computador com o mesmo código, não pesa no 4G e não se repete.
   Cada superfície leva o atributo aC (vec4), preenchido ao abrir o trecho:
     pista e passeio: x = estaca (m) · y = afastamento do eixo (m; o da PE com o
       sinal trocado, para as faixas das duas pistas caírem no mesmo lado) ·
       z = distância à guia (m, até 1,3) · w = 1 na faixa da pista
     guia: x = comprimento ao longo dela · y = altura sobre o pé · z = abaixo do topo
     muro: x = estaca · y = altura sobre o chão ao lado · z = abaixo do topo
     piso tátil: x = ao longo da tira · y = através dela
   SÓ APARÊNCIA: cota, medida e posição são do projeto e não mudam aqui. */

/* ---------- texturas geradas ---------- */
const sorte = s => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
function ruido(S, per, semente) {   // ruído de valor que fecha nas bordas
  const r = sorte(semente), L = new Float32Array(per * per), o = new Float32Array(S * S); for (let i = 0; i < L.length; i++) L[i] = r();
  const I = new Int32Array(S), F = new Float32Array(S); for (let x = 0; x < S; x++) { const q = x * per / S, i = Math.floor(q), f = q - i; I[x] = i; F[x] = f * f * (3 - 2 * f); }
  for (let y = 0; y < S; y++) { const a = I[y] * per, b = (I[y] + 1) % per * per, v = F[y];
    for (let x = 0; x < S; x++) { const c = I[x], d = (c + 1) % per, u = F[x]; o[y * S + x] = (L[a + c] * (1 - u) + L[a + d] * u) * (1 - v) + (L[b + c] * (1 - u) + L[b + d] * u) * v; } }
  return o;
}
function fbm(S, per, oit, semente, g = .55) {
  const o = new Float32Array(S * S); let a = 1; for (let k = 0; k < oit && per < S; k++, per *= 2, a *= g) { const n = ruido(S, per, semente + 31 * k); for (let i = 0; i < o.length; i++) o[i] += a * n[i]; }
  let m = 0, d = 0; for (const v of o) m += v; m /= o.length; for (const v of o) d += (v - m) * (v - m); d = Math.sqrt(d / o.length) || 1;
  for (let i = 0; i < o.length; i++) o[i] = Math.min(1, Math.max(0, .5 + (o[i] - m) / d * .2)); return o;   // média ,5 e desvio ,2: os limiares do desenho valem para qualquer semente
}
function pedrisco(S, n, semente) {   // agregado: células de Worley → altura e tom de cada pedra
  const r = sorte(semente), px = new Float32Array(n * n), py = new Float32Array(n * n), tom = new Float32Array(n * n), alt = new Float32Array(n * n), h = new Float32Array(S * S), t = new Float32Array(S * S), c = S / n;
  for (let i = 0; i < n * n; i++) { px[i] = .1 + r() * .8; py[i] = .1 + r() * .8; const q = r(); tom[i] = q < .62 ? .16 + r() * .22 : q < .9 ? .42 + r() * .22 : .72 + r() * .28; alt[i] = .35 + r() * .65; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = x / c, gy = y / c, i0 = Math.floor(gx), j0 = Math.floor(gy); let f1 = 9, f2 = 9, k1 = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const k = ((j + n) % n) * n + (i + n) % n, dx = i + px[k] - gx, dy = j + py[k] - gy, d = dx * dx + dy * dy; if (d < f1) { f2 = f1; f1 = d; k1 = k; } else if (d < f2) f2 = d; }
    const b = Math.min(1, (Math.sqrt(f2) - Math.sqrt(f1)) * 2.6), o = y * S + x; h[o] = b * alt[k1]; t[o] = tom[k1] * (.35 + .65 * b);
  }
  return { h, t };
}
function rgba(S, h, forca, B, A) {   // relevo em RG (inclinação), dois dados em B e A
  const o = new Uint8Array(S * S * 4), q = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, dx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    o[4 * i] = q(.5 - dx * forca); o[4 * i + 1] = q(.5 - dy * forca); o[4 * i + 2] = q(B[i]); o[4 * i + 3] = q(A[i]); }
  return o;
}
function pronta(THREE, dados, S, aniso) {
  const t = new THREE.DataTexture(dados, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

/* ---------- desenho em GLSL ---------- */
const VERT = 'attribute vec4 aC; varying vec4 vC; varying vec3 vW;';
/* a beira do piso, em planta (criarChao → medirBeira): x = distância à divisa entre o piso e a terra ou o lote (m; positiva no piso, negativa na terra) ·
   y = distância ao pé da parede mais próxima (m). As duas param em 1,6 m. O passeio e o terreno usam o MESMO ruído, a mesma terra e o mesmo mato daqui,
   no mesmo ponto: na linha da divisa os dois lados têm a mesma cor, e ela some. */
const BEIRA = `uniform sampler2D cG, cN, cB; uniform vec4 cBq;
vec2 beira(vec3 w, bool piso) { vec2 q = vec2(w.x - cBq.x, cBq.y + w.z) / cBq.zw; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return vec2(piso ? 1.6 : -1.6, 1.6); vec4 t = texture2D(cB, q); return vec2(((piso ? t.r : t.b) - .502) * 3.2, t.g * 1.6); }
const mat2 GIRB = mat2(.799, .601, -.601, .799);
float ondaBeira(vec2 p) { return texture2D(cN, GIRB * p / .47).g * .55 + texture2D(cN, p / .13 + .2).r * .45 - .5 + (texture2D(cN, p / 5.3 + .4).r - .5) * .9; }
vec4 graoBeira(vec2 p) { return texture2D(cG, GIRB * p * ESC_G * 2.6); }
vec3 terraBeira(vec4 g, vec2 p) { return vec3(.205, .160, .116) * (.55 + 1.05 * g.b) * (.72 + .56 * texture2D(cN, GIRB * p / 2.3 + .57).b); }
float matoBeira(float e, float on) { return smoothstep(.05, -.03, abs(e) - .02 - max(on, -.05) * .62); }
vec3 folhaBeira(vec4 g, vec2 p) { return mix(vec3(.040, .060, .015), vec3(.175, .205, .062), smoothstep(.1, .7, g.b)) * (.62 + .8 * texture2D(cN, p / .13 + .2).b); }`;
const COMUM = `
varying vec4 vC; varying vec3 vW; uniform sampler2D cC;
${BEIRA}
vec2 chN; float chR; float chD; float chS;   // chS = lustro rasante · inclinação do relevo, rugosidade e distância da câmera
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float linha(float x, float w) { float a = fwidth(x) * .8 + 1e-5; return (1. - smoothstep(w - a, w + a, abs(x))) * clamp(w / a, 0., 1.); }
float perto(float x, float p) { return abs(fract(x / p + .5) - .5) * p; }   // distância à junta mais próxima do passo p
vec3 nmundo() { return normalize((vec4(vNormal, 0.) * viewMatrix).xyz); }
vec2 parede(vec3 n) { return abs(n.y) > .7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy; }
const mat2 GIR = mat2(.799, .601, -.601, .799);
/* o mesmo grão lido em dois giros e trocado por mancha: a repetição não se arma */
vec4 grao(vec2 p, float m) { vec4 a = texture2D(cG, p * ESC_G), b = texture2D(cG, GIR * p * ESC_G * .83 + .37); b.rg = (b.rg - .5) * GIR + .5; return mix(a, b, smoothstep(.44, .56, m)); }
vec4 pele(vec2 p, float m) { vec4 a = texture2D(cC, p * .47), b = texture2D(cC, GIR * p * .39 + .21); b.rg = (b.rg - .5) * GIR + .5; return mix(a, b, smoothstep(.42, .58, m)); }
/* concreto: areia, mancha de cura e poro. claro = refletância média */
vec3 concreto(vec2 p, float claro, out vec4 n1, out vec4 n2) {
  n1 = texture2D(cN, p / 9.7 + .13); n2 = texture2D(cN, GIR * p / 2.3 + .57); vec4 a = pele(p, n1.a);
  vec3 c = claro * mix(vec3(1.10, 1., .87), vec3(1.04, 1., .94), n1.b); c *= .72 + .56 * a.b; c *= 1. + .30 * (n1.r - .5) + .22 * (n2.g - .5); c *= 1. - .34 * a.a;
  chN = (a.rg - .5) * .9; chR = .86 - .10 * (n2.r - .5); return c; }
/* trinca irregular: x = distância à linha média (m), já ondulada; w = meia-largura (m). Some aos poucos quando fica menor que o ponto da tela */
float trinca(float x, float w) { float a = min(fwidth(x), .5) + 1e-4; return (1. - smoothstep(w, w + a, abs(x))) * clamp(w / a * 2.4, 0., 1.); }
/* o que se vê com o rosto a um metro do piso: areia de 2 mm, poro e película de cimento. Some a 11 m, onde seria menor que o ponto da tela */
void fino(inout vec3 c, vec2 p, float f) { float v = f * (1. - smoothstep(3.5, 11., chD)); if (v < .004) return; vec4 a = texture2D(cC, p * 3.1 + .3), b = texture2D(cC, GIR * p * 7.3), g = texture2D(cG, GIR * p * ESC_G * 4.6);
  c *= 1. + v * (.62 * (a.b - .5) + .80 * (b.b - .5) + .86 * (g.b - .31)); c *= 1. - v * (.42 * a.a + .42 * smoothstep(.17, .05, g.b)); chN += v * ((a.rg - .5) * .55 + (g.rg - .5) * .85); }
float caixa(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return max(q.x, q.y); }
/* Pista NOVA, como a obra entrega: capa de brita à vista, pano de cada dia de serviço, emenda fria entre as faixas, marca do rolo e a trilha
   de roda dos primeiros meses. Nada de trinca, remendo ou vala: o modelo mostra o PROJETO, e defeito desenhado nele seria lido como
   defeito da obra. O tom é ilustrativo. */
vec3 cbuq(vec2 p, vec4 k) {
  vec4 n0 = texture2D(cN, p / 61.), n1 = texture2D(cN, GIR * p / 13.7 + .3), n2 = texture2D(cN, p / 2.7 + .7), n3 = texture2D(cN, GIR * p / .71 + .2); vec4 g = grao(p, n1.a); { float q = 1. - smoothstep(3., 10., chD); if (q > .01) g = mix(g, grao(p * 2.3, n1.a), q); }   // de perto, a brita da capa tem o tamanho dela (4 a 5 mm)
  vec4 gg = texture2D(cG, GIR * p * ESC_G * .37 + .11);
  float s = k.x, d = k.y, v = k.w, fx = step(-1.55, d) + step(1.52, d), dia = floor(s / 43. + fx * .43);
  float pedra = .52 + 1.18 * g.b, solta = smoothstep(.42, .66, n1.r * .5 + n2.b * .5);
  vec3 cor = vec3(.118, .115, .109); float t = 1. + .26 * (n0.r - .5) + .28 * (n1.g - .5) + .20 * (n2.b - .5); t *= 1. + .34 * solta * (gg.b - .34);
  t *= mix(1., .88 + .22 * h12(vec2(dia, fx + 3.)), v); chN = (g.rg - .5) * .85; t *= .88 + .24 * n3.r; chR = .92 - .08 * g.b; chS = .20;
  float rolo = texture2D(cC, vec2(s * .035, d * .55)).b - .5; t *= 1. + .12 * rolo * v;   // passada do rolo compactador, ao comprido
  // trilha de roda e pingo de óleo, leves
  float ce = fx < .5 ? -3.3 : fx < 1.5 ? .0 : 3.2, x = abs(d - ce), roda = exp(-pow((x - .80) / .25, 2.)) * v, eixo = exp(-pow(x / .27, 2.)) * v;
  t *= 1. + roda * (.07 + .16 * n1.b); chR -= .12 * roda; chS += .28 * roda; chN *= 1. - .4 * roda;
  float ol = eixo * smoothstep(.42, .66, n1.r * .5 + n2.r * .5); t *= 1. - .15 * ol; chR -= .10 * ol;
  // emenda longitudinal entre as faixas de aplicação
  float em = max(trinca(d + 1.55, .005), trinca(d - 1.52, .005));
  vec3 c = cor * max(t, .16) * pedra; c = mix(c, vec3(.030, .029, .027), em * .28);
  // pó varrido para a sarjeta
  float po = smoothstep(1.0, .30, k.z + (n2.g - .5) * 1.1 + (n1.r - .5) * .6) * smoothstep(1.29, .95, k.z); c = mix(c, vec3(.230, .200, .160) * (.66 + .7 * g.b), po * (.20 + .26 * n2.a)); chS *= 1. - .6 * po; chR = mix(chR, .97, po);
  return c; }
`;
const RECEITA = {
  asfalto: 'c = cbuq(vW.xz, vC);',
  /* placa de concreto com junta serrada e selada, vassoura através da faixa e borracha na trilha */
  rigido: `vec4 a, b; c = concreto(vW.xz, .37, a, b); vec2 p = vC.xy; vec2 id = floor(vec2(p.x / 5., (p.y + 1.52) / 3.05)); c *= .86 + .26 * h12(id + 5.);
    float v = texture2D(cC, vec2(p.x * 3.1, p.y * .10)).b, v2 = texture2D(cC, vec2(p.x * 7.3, p.y * .23 + .4)).b, vs = (v - .5) + .7 * (v2 - .5); c *= 1. + .42 * vs; chN.x += vs * .30;
    float ce = p.y > 1.52 ? 3.2 : .35, x = abs(p.y - ce); c *= 1. - .22 * exp(-pow((x - .85) / .3, 2.)) * (.4 + b.r); c *= 1. - .35 * exp(-pow(x / .3, 2.)) * smoothstep(.5, .8, a.g * .5 + b.b * .5);
    float jt = perto(p.x, 5.), jl = perto(p.y + 1.52, 3.05), j = max(linha(jt, .006), linha(jl, .006)); c *= 1. - .22 * exp(-min(jt, jl) * 26.); c = mix(c, vec3(.022), j * .92); chN *= 1. - j; c *= 1. - .25 * smoothstep(.6, .42, vC.z); chS = .16;`,
  /* passeio desempenado: placa concretada a cada 1,80 m, tom de cada betonada, junta suja, mancha e pó */
  passeio: `vec4 a, b; vec2 pl = vec2(1.8, 1.8), p = vC.xy + vec2(0., .35), id = floor(p / pl), f = fract(p / pl) * pl; float h = h12(id + 3.), h2 = h12(id + 17.), h3 = h12(id + 59.), lote = h12(vec2(floor(id.x / 6.), 9.));
    c = concreto(vW.xz, .385, a, b); chN *= .6; vec4 lg = texture2D(cN, vW.xz / 5.3 + .4), fi = texture2D(cN, GIR * vW.xz / .47), mi = texture2D(cN, vW.xz / .13 + .2); vec4 gr = texture2D(cG, GIR * vW.xz * ESC_G * 2.6); float fn = fi.g * .55 + mi.r * .45;
    c *= vec3(.955, 1., 1.055) * mix(.80, 1.10, h) * mix(.92, 1.05, lote) * mix(vec3(1.05, 1., .92), vec3(.98, 1., 1.), h2);
    float nova = step(h3, .07); c = mix(c, vec3(dot(c, vec3(.33))) * vec3(.80, .81, .80), nova);   // a placa refeita para a ligação de alguém: mais nova, mais cinza
    float des = texture2D(cC, (GIR * vW.xz) * vec2(.9, .16) + h).b - .5; c *= 1. + .24 * des; chN.x += .10 * des;
    float ar = smoothstep(.50, .70, lg.g * .5 + b.r * .5) * (1. - nova); c *= mix(1., .66 + 1.02 * gr.b, .70 * ar); chN += (gr.rg - .5) * .9 * ar;   // onde a nata gastou, a areia aparece
    vec2 bd = pl * .5 - abs(f - pl * .5) + (mi.rg - .5) * .006; float m = min(bd.x, bd.y), lj = .0042 + .006 * smoothstep(.58, .70, fn), j = max(linha(bd.x, lj), linha(bd.y, lj)), mus = smoothstep(.55, .66, lg.b * .55 + b.g * .45);
    c *= 1. - (.12 + .26 * b.g) * exp(-m * 15.); c *= 1. + .10 * smoothstep(.03, .012, m) * (1. - j); float su = smoothstep(.50, .72, a.r * .45 + b.r * .55); c *= 1. - .17 * su; c = mix(c, vec3(.215, .176, .130), .18 * smoothstep(.50, .74, a.g * .6 + b.b * .4));
    // trinca de retração, fina como cabelo, numa placa em cada nove
    if (h3 > .89) { float g0 = 6.283 * h2, tr = dot(f - pl * (.35 + .3 * h), vec2(cos(g0), sin(g0))) + (fi.b - .5) * .34 + (mi.g - .5) * .035; float tk = trinca(tr, .0011); c *= 1. - .10 * exp(-abs(tr) * 60.); c = mix(c, vec3(.050, .044, .036), tk * .82); chN *= 1. - tk; }
    c = mix(c, vec3(.050, .043, .034) * (.6 + 1.2 * gr.b), j * .92); chN *= 1. - j;
    // mato na junta: folha miúda, em tufos, e o limo em volta
    float mj = mus * smoothstep(.022 + .034 * mus, .0, m + (fn - .5) * .13); c = mix(c, mix(vec3(.030, .052, .012), vec3(.150, .205, .050), smoothstep(.12, .75, gr.b)) * (.75 + .6 * fi.r), smoothstep(.25, .55, mj) * .88); c = mix(c, vec3(.080, .092, .045), mus * .30 * smoothstep(.16, .0, m + (fi.r - .5) * .12));
    vec2 gi = floor(vW.xz / .62), gf = fract(vW.xz / .62) * .62; float gh = h12(gi), gr2 = .014 + .02 * h12(gi + 9.), gd = length(gf - .08 - .46 * vec2(h12(gi + 3.), h12(gi + 5.))); if (gh < .05) c *= 1. - .34 * (1. - smoothstep(gr2 * .7, gr2 + fwidth(gd), gd));
    // caixa de ligação (água, luz): tampa pequena, rente ao piso, uma em cada trinta placas
    if (h12(id + 101.) < .034 && nova < .5) { vec2 q = f - vec2(.90, .72); float bx = caixa(q, vec2(0.), vec2(.20)), fr = 1. - smoothstep(.0, .004 + fwidth(bx), abs(bx) - .012), de = 1. - smoothstep(-.004, .004, bx + .012); vec2 xz = abs(fract(vec2(q.x + q.y, q.x - q.y) / .036) - .5); float rl = smoothstep(.16, .30, min(xz.x, xz.y)) * (1. - smoothstep(.006, .02, fwidth(q.x)));
      vec3 fe = mix(vec3(.105, .088, .072), vec3(.150, .100, .062), smoothstep(.4, .7, fi.r)) * (.78 + .5 * rl); c = mix(c, fe * (.8 + .5 * gr.b), de); c *= 1. - .62 * fr; c = mix(c, vec3(.17, .14, .10), .30 * de * smoothstep(.5, .7, fn)); chR = mix(chR, .62, de); c *= 1. - .20 * smoothstep(.09, .0, bx) * (1. - de); }
    c *= 1. - .30 * exp(-vC.z * 8.); fino(c, vW.xz, 1.);
    // o encontro com a terra e com o muro: pó, borda comida, capim que avança; no pé da parede, limo e fuligem
    vec2 be = beira(vW, true); float e = be.x, on = ondaBeira(vW.xz); vec3 po = terraBeira(gr, vW.xz);
    c = mix(c, po, .30 * smoothstep(1.2, .1, e + on * 1.4) + .58 * smoothstep(.52, .02, e + on * .95)); float inv = matoBeira(e, on); c = mix(c, folhaBeira(gr, vW.xz), inv * .92); chN = mix(chN, (gr.rg - .5) * 1.6, inv);
    float pm = be.y + on * .30; c *= 1. - .52 * smoothstep(.42, .0, pm); c = mix(c, vec3(.052, .062, .026) * (.5 + 1.2 * gr.b), .78 * smoothstep(.12, .0, pm - .05 * mus)); chS = .12;`,
  plataforma: `vec4 a, b; c = concreto(vW.xz, .40, a, b); vec2 pl = vec2(1.5, 1.5), p = vC.xy, id = floor(p / pl); c *= mix(.88, 1.08, h12(id + 9.)); vec2 bd = pl * .5 - abs(fract(p / pl) - .5) * pl; float m = min(bd.x, bd.y), j = max(linha(bd.x, .004), linha(bd.y, .004));
    c *= 1. - .16 * exp(-m * 20.); c = mix(c, vec3(.06, .055, .048), j * .8); c *= 1. - .22 * smoothstep(.5, .85, a.r * .5 + b.g * .5); chR -= .12; fino(c, vW.xz, .8);`,
  sarjeta: `vec4 a, b; c = concreto(vW.xz, .34, a, b); float s = vC.x, z = vC.z; float j = linha(perto(s, 3.), .008); c *= .80 + .34 * h12(vec2(floor(s / 3.), 7.)); vec4 lg = texture2D(cN, vW.xz / 6.1); float fio = smoothstep(.34, .02, z + (b.g - .5) * .20);
    c = mix(c, vec3(.215, .168, .112) * (.6 + .8 * b.b), smoothstep(.42, .60, lg.r * .5 + b.r * .5) * .62); c = mix(c, vec3(.082, .068, .050) * (.7 + .6 * b.b), fio * (.42 + .44 * a.g)); c *= 1. - .35 * exp(-z * 30.); c = mix(c, vec3(.125, .115, .100), smoothstep(.34, .47, z + (b.r - .5) * .16) * .70); chR -= .26 * fio * lg.b; chS = .15 + .5 * fio * lg.b; c = mix(c, vec3(.045), j * .85); fino(c, vW.xz, 1.);`,
  guia: `vec3 N = nmundo(); vec4 a, b; vec2 q = parede(N); c = concreto(q, .37, a, b); float s = vC.x, M = 1., topo = step(.7, N.y), lado = 1. - step(.7, abs(N.y)); vec2 id = vec2(floor(s / M), 3.); c *= .78 + .36 * h12(id); float jd = perto(s + (texture2D(cN, q / .11).g - .5) * .006, M), j = linha(jd, .0035);
    // caiação gasta: o branco fica no topo e na face alta, falha na quina e onde o pneu raspa
    vec4 lg = texture2D(cN, vec2(s / 3.7, .3)), fi = texture2D(cN, q / .53 + .2); float cal = smoothstep(.66, .50, b.r * .34 + fi.g * .30 + lg.r * .36 - .10 + .10 * exp(-max(vC.z, 0.) * 40.) * lado) * max(topo, lado * smoothstep(.02, .06, vC.y)); c = mix(c, vec3(.80, .785, .74) * (.80 + .32 * a.b), cal * .88);
    float ras = lado * smoothstep(.60, .74, texture2D(cN, vec2(s / 1.9, vC.y * 3.)).b) ; c = mix(c, vec3(.05), ras * .18); c *= 1. - .30 * exp(-jd * 34.); c = mix(c, vec3(.045, .040, .034), j * .9);
    c *= mix(1., .40, exp(-max(vC.y, 0.) * 26.) * lado); c = mix(c, vec3(.165, .125, .082), .62 * smoothstep(.13, .0, vC.y + (b.g - .5) * .10) * lado); c *= 1. - .22 * topo * smoothstep(.45, .70, b.b);
    // quina lascada, com a brita à vista, e o tufo de mato no pé e na junta entre duas peças
    vec4 gr = texture2D(cG, GIR * q * ESC_G * 1.7), mi = texture2D(cN, q / .13 + .2); float fn = fi.g * .55 + mi.r * .45, qi = lado * smoothstep(.030, .006, vC.z + (fn - .5) * .10) * smoothstep(.52, .62, lg.g * .5 + fi.b * .5); c = mix(c, vec3(.270, .250, .215) * (.45 + 1.3 * gr.b), qi * .85); chN += (gr.rg - .5) * qi;
    // o pé da guia acima do pavimento fica a uns 15 cm do topo (o resto dela está enterrado): barro que a chuva respinga e a roda joga
    float sj = lado * smoothstep(.030, .115, vC.z + (fn - .5) * .10 + (lg.r - .5) * .06); c = mix(c, vec3(.150, .118, .082) * (.55 + 1.1 * gr.b), sj * .74);
    float mt = smoothstep(.50, .60, lg.b * .6 + b.r * .4) * max(smoothstep(.080, .120, vC.z + (fn - .5) * .11) * lado, smoothstep(.030, .0, jd + (fn - .5) * .10)); c = mix(c, mix(vec3(.030, .050, .012), vec3(.140, .190, .048), smoothstep(.12, .75, gr.b)), smoothstep(.2, .6, mt) * .85); chS = .12; fino(c, q, 1.);`,
  /* rampa: concreto riscado, sulco de 4 mm a cada 3 cm, com pó dentro dele */
  rampa: `vec4 a, b; c = concreto(vW.xz, .375, a, b); chN *= .5; c *= vec3(.965, 1., 1.04); vec4 mi = texture2D(cN, vW.xz / .13 + .2), gr = texture2D(cG, GIR * vW.xz * ESC_G * 2.6); float r = perto(vC.y + (mi.r - .5) * .004, .03), w = clamp(1.5 - fwidth(vC.y) / .012, 0., 1.), su = 1. - smoothstep(.0018, .0034 + fwidth(vC.y) * .7, r); c *= 1. - .05 * (1. - w); c = mix(c, vec3(.085, .072, .055) * (.7 + .8 * gr.b), .72 * su * w); chN.y += w * .35 * (1. - su) * smoothstep(.008, .003, r);
    c *= 1. - .24 * smoothstep(.48, .72, a.g * .5 + b.r * .5); c = mix(c, vec3(.215, .176, .130), .28 * smoothstep(.5, .75, b.b)); chS = .12; fino(c, vW.xz, 1.);`,
  /* ciclovia: acabamento vermelho sobre a base, com grão, passada de roda, emenda e desbotado */
  ciclovia: `vec4 n1 = texture2D(cN, vW.xz / 11.3), n2 = texture2D(cN, GIR * vW.xz / 1.9 + .4), n3 = texture2D(cN, vW.xz / .43); vec4 g = grao(vW.xz, n1.a); vec2 p = vC.xy; float pano = h12(vec2(floor(p.x / 9.), 5.));
    vec3 tin = mix(vec3(.400, .058, .036), vec3(.500, .112, .072), n1.r * .7 + pano * .5 - .1) * (.66 + .80 * g.b); float rolo = texture2D(cC, vec2(p.x * .22, p.y * 2.6)).b - .5; tin *= 1. + .20 * rolo + .16 * (n2.g - .5);   // demão de rolo ao comprido
    vec3 base = vec3(.185, .165, .140) * (.5 + 1.15 * g.b); float ga = smoothstep(.625, .74, n2.r * .42 + n1.g * .28 + n3.r * .16 + (1. - g.b) * .14); c = mix(tin, base, ga * .10);
    float pn = texture2D(cN, vec2(p.x / 9., p.y * .9)).b; c *= 1. - .10 * smoothstep(.46, .70, pn); float jj = linha(perto(p.x, 7.), .007); c = mix(c, vec3(.040, .028, .024), jj * .85);
    c = mix(c, vec3(.240, .185, .125), .22 * smoothstep(.75, .06, vC.z + (n2.b - .5) * .7)); c *= 1. - .28 * exp(-vC.z * 14.); chN = (g.rg - .5) * 1.1; chR = .72; chS = .22;`,
  tampaBL: `vec4 a, b; c = concreto(vW.xz, .23, a, b); c *= 1. - .3 * smoothstep(.5, .8, b.r * .6 + a.g * .4);`,
  /* pintura: película com microesfera; o desgaste é um furo na película (aparece o piso de baixo) */
  pintura: `vec4 n1 = texture2D(cN, vW.xz / 7.1), n2 = texture2D(cN, GIR * vW.xz / .83 + .2), n3 = texture2D(cN, vW.xz / .21 + .6); vec4 g = grao(vW.xz, n1.a); float d = vC.y, x = min(min(abs(abs(d + 3.3) - .80), abs(abs(d) - .80)), abs(abs(d - 3.2) - .80)); float roda = exp(-pow(x / .34, 2.)) * vC.w;
    // o furo na película: por mancha, por grão e mais onde a roda passa. De perto é furo de verdade; de longe, a mistura com o asfalto
    float gas = n1.r * .22 + n2.g * .34 + n3.b * .22 + (1. - g.b) * .16 + .13 * roda; float cr = step(.12, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))), fu = smoothstep(.76, .90, gas - .045 * cr);   // a faixa colorada identifica a pista: gasta menos
    c *= .82 + .26 * g.b; c = mix(c, vec3(.150, .140, .124), fu * .86); c = mix(c, vec3(.21, .19, .16), (1. - .6 * cr) * (.08 * n1.g + .14 * roda + .06 * smoothstep(.48, .7, n2.r))); chN = (g.rg - .5) * .8; chR = .55 + .2 * n2.r; chS = .35;`,
  /* muro de concreto moldado: painel de forma 2,44 × 1,22, furo de tirante, junta de concretagem, escorrimento do topo e pé manchado de terra */
  muro: `vec3 N = nmundo(); vec4 a, b; bool topo = abs(N.y) > .7; vec2 q = topo ? vW.xz : vec2(vC.x, vW.y); c = concreto(q, .245, a, b); if (!topo) { vec2 pn = vec2(2.44, 1.22), p = vec2(vC.x, vC.z), id = floor(p / pn), f = fract(p / pn) * pn; c *= .84 + .30 * h12(id + 2.);
      vec2 bd = min(f, pn - f); float jv = linha(bd.x, .005), jh = linha(bd.y, .004), ved = texture2D(cC, vec2(p.x * .22, p.y * 1.9) + h12(id)).b - .5; c *= 1. + .20 * ved; c *= 1. - .14 * exp(-min(bd.x, bd.y) * 30.); c *= 1. - .55 * max(jv, jh); chN.y += (jh - jv) * .15;
      vec2 t = vec2(abs(f.x - 1.22) - .61, abs(f.y - .61) - .305); float r = length(t), fu = 1. - smoothstep(.013, .016 + fwidth(r), r), ha = smoothstep(.055, .02, r); c *= 1. - .16 * ha; c = mix(c, vec3(.045), fu * clamp(.02 / (fwidth(r) + 1e-4), 0., 1.));
      float es = texture2D(cN, vec2(p.x * .42, p.y * .035)).r * .55 + texture2D(cN, vec2(p.x * 1.7, p.y * .05 + .3)).g * .45, des = smoothstep(.50, .78, es) * exp(-max(p.y, 0.) * .75); c = mix(c, c * vec3(.40, .40, .38), des * .85);
      float jd = linha(perto(vC.x, 12.2), .010); c = mix(c, vec3(.03), jd * .9);
      float y = vC.y + (b.g - .5) * .30 + (a.r - .5) * .35; c = mix(c, vec3(.165, .088, .050) * (.8 + .5 * b.b), .72 * smoothstep(.42, -.05, y)); c *= 1. - .40 * exp(-max(vC.y, 0.) * 9.); } else c *= 1. - .35 * smoothstep(.45, .75, b.r * .5 + a.g * .5);`,
  /* bueiro, caixa e ala: concreto úmido, com a linha d'água e o escorrido */
  dren: `vec3 N = nmundo(); vec2 q = parede(N); vec4 a, b; c = concreto(q, .215, a, b); if (abs(N.y) < .7) { float es = texture2D(cN, vec2(q.x * .6, q.y * .05)).g; c *= 1. - .42 * smoothstep(.50, .78, es); c *= 1. - .30 * linha(perto(q.y, 1.22), .004); c *= 1. - .22 * linha(perto(q.x, 2.44), .004); } c = mix(c, vec3(.088, .080, .050), .45 * smoothstep(.52, .80, a.r * .6 + b.b * .4)); if (vC.w > 1.5) { float al = vC.z, dd = (1. - abs(vC.x)) * vC.y; vec2 w = q + (a.rg - .5) * .1; float bz = al + (b.g - .5) * .16; c = mix(c, vec3(.050, .062, .026) * (.6 + .8 * b.r), .82 * smoothstep(.62, .30, bz)); c *= 1. - .55 * smoothstep(.30, .16, bz); c *= 1. - .30 * smoothstep(.45, .75, texture2D(cN, vec2(w.x * .9, w.y * .07)).r) * step(abs(N.y), .7); c *= mix(1., .035, smoothstep(-.25, 3.2, dd)); chR -= .30 * smoothstep(.9, .3, bz); }`,
  /* pedra argamassada: pedra de mão de verdade, uma a uma, com rejunte claro */
  pedra: `vec3 N = nmundo(); vec2 q = parede(N) / .34, i0 = floor(q), f0 = fract(q); float d1 = 9., d2 = 9.; vec2 id = vec2(0.), r1 = vec2(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), k = i0 + g, r = g + .14 + .72 * vec2(h12(k), h12(k + 31.)) - f0; float d = length(r * vec2(1., 1.12)); if (d < d1) { d2 = d1; d1 = d; id = k; r1 = r; } else if (d < d2) d2 = d; }
    float bo = d2 - d1; vec4 n = texture2D(cN, q * .21), g = texture2D(cG, q * .31); float h = h12(id + 7.), w = fwidth(q.x) + fwidth(q.y), pe = smoothstep(.05, .13 + w, bo); vec3 pd = mix(vec3(.085, .082, .076), vec3(.215, .200, .172), h) * mix(vec3(1.), vec3(1.14, .98, .80), h12(id + 3.)); pd *= .62 + .62 * g.b + .3 * (n.g - .5); vec3 ma = vec3(.205, .195, .175) * (.75 + .5 * n.r);
    c = mix(ma * (.55 + .45 * smoothstep(.0, .05, bo)), pd, pe); chN = (r1 * -1.0 * smoothstep(.45, .1, bo) * .9 + (g.rg - .5) * .8) * pe * clamp(1.5 - w * 3., 0., 1.); c = mix(c, vec3(.040, .055, .024), .55 * smoothstep(.55, .80, n.b)); chR = .92;`,
  /* (a chapa de baixo do modelo aparece pelas frestas entre passeio, guia e rampa: ali ela é argamassa, não terra)
     solo à vista: laterita em camadas, com torrão, raiz e veio claro */
  solo: `vec3 N = nmundo(); vec2 q = parede(N); vec4 a = texture2D(cN, vec2(q.x / 17., q.y / 3.1)), b = texture2D(cN, q / 1.9 + .3), g = grao(q * .55, a.a), pl = pele(q * .8, b.a); float t = clamp(texture2D(cN, vec2(q.x / 61. + .2, (q.y + (a.r - .5) * .9) / 4.7)).g * 1.5 - .25, 0., 1.); c = mix(vec3(.205, .082, .040), vec3(.300, .150, .076), t); c = mix(c, vec3(.165, .064, .034), .45 * smoothstep(.40, .75, b.r)); c *= (.80 + .34 * g.b) * (.62 + .76 * pl.b); c *= 1. + .30 * (b.g - .5) + .30 * (a.g - .5);
    if (abs(N.y) < .7) { float su = texture2D(cN, vec2(q.x * .55, q.y * .06)).b; c *= 1. - .16 * smoothstep(.52, .80, su); chN.x += (su - .5) * .3; } chN = (g.rg - .5) * .55 + (pl.rg - .5) * 1.3; chR = .97; if (abs(N.y) > .93) { vec4 k1, k2; c = concreto(vW.xz, .19, k1, k2); }`,
  humus: `vec2 q = parede(nmundo()); vec4 b = texture2D(cN, q / 1.3), g = grao(q * .7, b.a); c = vec3(.050, .034, .021) * (.55 + .95 * g.b) * (1. + .5 * (b.r - .5)); chN = (g.rg - .5) * 1.5; chR = .98;`,
  /* camadas do pavimento na face do corte: y do atributo = profundidade dentro da camada (m).
     Cada uma com o SEU material: a capa fechada de ligante, a brita aparecendo no binder, a
     pasta de cimento clara da BGTC, a pedra solta e quente da BGS. */
  c_sma: `vec2 q = parede(nmundo()); vec4 g = grao(q * .80, .2), n = texture2D(cN, q / 1.7); c = mix(vec3(.010), vec3(.075, .074, .072), smoothstep(.45, .95, g.b)) * (1. + .3 * (n.r - .5)); chN = (g.rg - .5) * 1.2; chR = .62;`,
  c_cbuq: `vec2 q = parede(nmundo()); vec4 g = grao(q * .52, .2), n = texture2D(cN, q / 1.7); c = mix(vec3(.050, .046, .042), vec3(.230, .215, .190), smoothstep(.42, .92, g.b)) * (1. + .3 * (n.r - .5)); c = mix(c, vec3(.006), .9 * linha(perto(vC.y, .04), .0028) * step(vC.y, 1.)); chN = (g.rg - .5) * 1.4; chR = .8;`,
  c_bgtc: `vec2 q = parede(nmundo()); vec4 g = grao(q * .36, .2), h = grao(q * .95 + .3, .7), n = texture2D(cN, q / 1.9); vec3 pasta = vec3(.245, .238, .215) * (.72 + .5 * h.b); c = mix(pasta, vec3(.170, .178, .185) * (.6 + g.b), smoothstep(.56, .72, g.b) * .85) * (1. + .22 * (n.g - .5)); chN = (g.rg - .5) * 1.3; chR = .95;`,
  c_bgs: `vec2 q = parede(nmundo()); vec4 g = grao(q * .23, .2), h = grao(q * .7 + .4, .6), n = texture2D(cN, q / 1.9); vec3 pd = mix(vec3(.300, .215, .120), vec3(.500, .420, .300), h12(floor(q * 21.)) * .5 + .5 * n.b); c = mix(vec3(.105, .066, .034), pd, smoothstep(.22, .58, g.b)) * (.62 + .55 * h.b); chN = (g.rg - .5) * 2.4; chR = .96;`,
  c_conc: `vec4 a, b; vec2 q = parede(nmundo()); c = concreto(q, .30, a, b); vec4 g = grao(q * .30, .2); c = mix(c, vec3(.215, .205, .190) * (.7 + .6 * g.b), smoothstep(.60, .74, g.b) * .62); chN += (g.rg - .5) * .5;`,
  c_ccr: `vec4 a, b; vec2 q = parede(nmundo()); c = concreto(q, .25, a, b); vec4 g = grao(q * .34, .2); c *= .55 + .85 * g.b; chN = (g.rg - .5) * 1.4; chR = .95;`,
  c_brita: `vec2 q = parede(nmundo()); vec4 g = grao(q * .22, .2); c = vec3(.255, .245, .230) * (.12 + 1.6 * smoothstep(.1, .8, g.b)); chN = (g.rg - .5) * 2.2; chR = .95;`,
  c_subl: `vec2 q = parede(nmundo()); vec4 a = texture2D(cN, q / 2.3), g = grao(q * .8, a.a); c = vec3(.330, .128, .055) * (.62 + .72 * g.b) * (1. + .34 * (a.r - .5)); c *= 1. - .42 * linha(perto(vC.y, .20), .006) * step(vC.y, 1.); if (abs(nmundo().y) > .7) c *= 1. + .16 * (smoothstep(.2, .8, texture2D(cN, vec2(q.x * .9, q.y * .9)).g) - .5) - .10 * linha(perto(vC.x, 1.7), .02); chN = (g.rg - .5) * 1.2; chR = .97;`,
  /* solo natural abaixo do subleito: horizontes de verdade (faixas onduladas), torrão e veio */
  c_solo: `vec2 q = parede(nmundo()); vec4 a = texture2D(cN, vec2(q.x / 13., q.y / 2.9)), b = texture2D(cN, q / 1.7 + .3), g = grao(q * .5, a.a), pl = pele(q * .7, b.a); float h = vC.y + (a.r - .5) * .7 + (b.g - .5) * .16; vec3 k0 = vec3(.215, .086, .040), k1 = vec3(.300, .160, .078), k2 = vec3(.225, .150, .092); c = mix(k0, k1, smoothstep(.55, .72, h)); c = mix(c, k2, smoothstep(1.55, 1.75, h));
    c = mix(c, vec3(.40, .28, .17), .5 * linha(h - .63, .035)); c *= (.70 + .5 * g.b) * (.66 + .7 * pl.b) * (1. + .34 * (b.r - .5)); { vec2 k = floor(q * 2.6), f = fract(q * 2.6) - .5 - .5 * (vec2(h12(k), h12(k + 9.)) - .5); float R = .05 + .11 * h12(k + 4.), dd = length(f * vec2(1., 1.35)) + (b.a - .5) * .10; c = mix(c, vec3(.36, .31, .25) * (.55 + g.b), step(.80, h12(k + 2.)) * smoothstep(R, R - .035, dd)); } if (abs(nmundo().y) > .7) c *= .42; chN = (g.rg - .5) * .9 + (pl.rg - .5) * 1.5; chR = .97;`,
  /* córrego urbano: água barrenta, rasa e turva. x, y do atributo = posição dentro do bueiro (−1 a 1 ao longo
     e através; fora disso, céu aberto) · z = distância à margem (m). Na beira aparece o lodo e a linha de espuma. */
  agua: `vec4 n = texture2D(cN, vW.xz / 5.3), m = texture2D(cN, GIR * vW.xz / vec2(1.1, 6.)), k = texture2D(cN, GIR * vW.xz / vec2(.42, 3.1) + .4); float bd = vC.z + (n.g - .5) * .5; c = mix(vec3(.230, .175, .092), vec3(.330, .262, .150), n.r * .55 + m.b * .45); c = mix(c, vec3(.150, .128, .070), smoothstep(.3, 2.2, bd) * .55);
    c = mix(c, vec3(.300, .205, .110), smoothstep(.5, .0, bd) * .7); float es = smoothstep(.60, .86, m.g * .5 + k.b * .5); c = mix(c, vec3(.52, .47, .37), es * .13); c = mix(c, vec3(.55, .50, .40), smoothstep(.07, .0, abs(bd - .14)) * .55 * k.r);
    float tu = step(abs(vC.y), 1.05) * smoothstep(1.02, .86, abs(vC.x)); c *= mix(1., .03, tu); diffuseColor.a *= smoothstep(-.03, .16, vC.z); chN = (m.rg - .5) * .16 + (k.rg - .5) * .12; chR = .20 + .3 * es + .5 * tu;`,
};
/* piso tátil: L = lado do ladrilho, n = relevos por lado; bolinha (alerta) ou barra (direcional). O relevo tem face clara, pé escuro e
   inclinação própria; longe, quando ele é menor que o ponto da tela, fica só a cor média. */
const tatil = (cor, L, n, barra) => `vec2 p = vC.xy, id = floor(p / ${L}), f = fract(p / ${L}) * ${L}; vec4 nv = texture2D(cN, vW.xz / 1.7), n2 = texture2D(cN, vW.xz / .39), pe = pele(vW.xz, .1); c = vec3(${cor}) * (.74 + .46 * h12(id + 3.)) * (.76 + .48 * pe.b); float passo = ${L} / ${n}, w = max(fwidth(p.x), fwidth(p.y)), vis = clamp(1.6 - w / passo * 2.0, 0., 1.); vec2 g = (fract(f / passo) - .5) * passo;
  ${barra ? `float x = abs(g.y), h = 1. - smoothstep(passo * .22, passo * .30, x); float pt = min(f.x, ${L} - f.x); h *= smoothstep(.010, .020, pt); chN = vec2(0., sign(g.y)) * smoothstep(passo * .16, passo * .24, x) * smoothstep(passo * .38, passo * .30, x); float som = smoothstep(passo * .24, passo * .31, x) * smoothstep(passo * .46, passo * .34, x);`
    : `float r = length(g), h = 1. - smoothstep(passo * .25, passo * .33, r); chN = (g / (r + 1e-4)) * smoothstep(passo * .12, passo * .26, r) * smoothstep(passo * .42, passo * .32, r); float som = smoothstep(passo * .27, passo * .33, r) * smoothstep(passo * .48, passo * .36, r);`}
  chN = chN * 1.9 * vis; c *= mix(.95, mix(.70, 1.34, h) * (1. - .42 * som), vis); float ga = smoothstep(.52, .68, nv.g * .5 + n2.r * .5); c = mix(c, vec3(.30, .29, .27), ga * mix(.22, .16, h * vis)); c = mix(c, vec3(.17, .135, .095), .42 * smoothstep(.46, .74, nv.r) * (1. - .7 * h * vis));
  vec2 bd = min(f, ${L} - f); float m = min(bd.x, bd.y); c *= 1. - .35 * exp(-m * 110.); c = mix(c, vec3(.050, .046, .040), max(linha(bd.x, .0050), linha(bd.y, .0050)) * .92); chR = .62; chS = .2;`;
RECEITA.tatil_alerta_amarela = tatil('.80, .47, .030', '.40', '6.', false);
RECEITA.tatil_alerta_azul = tatil('.070, .270, .640', '.25', '4.', false);
RECEITA.tatil_direcional_azul = tatil('.070, .270, .640', '.25', '3.', true);

/* superfície de andar e rodar: a malha do levantamento tem cota ao centímetro e a luz marcava cada triângulo (a calçada ondulava como pano).
   Só a LUZ é alisada; a cota de cada ponto é a do projeto. */
const PLANO = new Set(['asfalto', 'rigido', 'passeio', 'plataforma', 'sarjeta', 'ciclovia', 'pintura', 'rampa']);

/* ============================================================ */
export function criarChao({ THREE, alta, aniso = 4, ALN }) {
  const SG = alta ? 1024 : 512, NG = alta ? 210 : 112;   // pedra de ~10 mm nos dois
  const pd = pedrisco(SG, NG, 7), a1 = fbm(SG, 64, 3, 12); for (let i = 0; i < pd.h.length; i++) { pd.h[i] = pd.h[i] * .8 + a1[i] * .35; pd.t[i] = Math.min(1, pd.t[i] * (.78 + .44 * a1[i])); }
  const SC = 512, f1 = fbm(SC, 8, 5, 21, .8), f2 = fbm(SC, 64, 3, 33, .8), poro = new Float32Array(SC * SC), hc = new Float32Array(SC * SC); { const r = sorte(5);
    for (let k = 0; k < 420; k++) { const x = r() * SC, y = r() * SC, R = .55 + r() * r() * 1.5; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const X = (Math.floor(x) + i + SC) % SC, Y = (Math.floor(y) + j + SC) % SC, d = Math.hypot(i, j); const v = Math.max(0, Math.min(1, R - d)); if (v > poro[Y * SC + X]) poro[Y * SC + X] = v; } } }
  for (let i = 0; i < hc.length; i++) hc[i] = f2[i] * .55 + f1[i] * .5 - poro[i] * .6;
  const tom = new Float32Array(SC * SC); for (let i = 0; i < tom.length; i++) tom[i] = f1[i] * .5 + f2[i] * .5;
  const SN = 256, N4 = [101, 211, 307, 401].map((s, i) => fbm(SN, [5, 6, 4, 7][i], 5, s, .58)), nv = new Uint8Array(SN * SN * 4); for (let i = 0; i < SN * SN; i++) for (let k = 0; k < 4; k++) nv[4 * i + k] = N4[k][i] * 255;
  const vz = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1, THREE.RGBAFormat); vz.needsUpdate = true;
  const U = { cB: { value: vz }, cBq: { value: new THREE.Vector4(0, 0, 1, 1) }, cG: { value: pronta(THREE, rgba(SG, pd.h, .62, pd.t, pd.h), SG, aniso) }, cC: { value: pronta(THREE, rgba(SC, hc, 1.0, tom, poro), SC, aniso) }, cN: { value: pronta(THREE, nv, SN, aniso) } };
  const ESC = (SG / NG) > 0 ? (1 / (NG * .0105)).toFixed(5) : '1.';

  /* Veste o material com a receita. A cópia (varredura do cinema, seção) leva a roupa junto:
     o clone() do three.js não copia o onBeforeCompile. */
  function veste(m, nome, { forca = 1 } = {}) {
    if (!RECEITA[nome]) return m;
    for (const k of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'aoMap']) if (nome !== 'agua') m[k] = null;
    m.userData.chao = nome;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC; ' + (/^tatil/.test(nome) ? 'transformed.y += .008; ' : '') + 'vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + COMUM.replace(/ESC_G/g, ESC))
        .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 c = diffuseColor.rgb; chN = vec2(0.); chR = .9; chS = .1; chD = length(vViewPosition); ${RECEITA[nome].replace(/ESC_G/g, ESC)} diffuseColor.rgb = max(c, vec3(.004)); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(chR, .05, 1.);')
        // o reflexo rasante do céu azulava asfalto e concreto: superfície áspera e suja quase não espelha
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (nome === 'agua' ? '' : `\nmaterial.specularColor *= ${nome === 'pintura' ? '.5' : nome === 'asfalto' ? '.24 + chS' : '.38'};`))
        // sombra no chão: a luz do céu chega misturada com a que volta das coisas em volta; crua, ela pintava a sombra de azul
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + (nome === 'agua' ? '' : '\n#if defined(RE_IndirectDiffuse)\n{ const vec3 L = vec3(.30, .55, .15); irradiance = mix(irradiance, dot(irradiance, L) * vec3(1.03, 1., .95), .72); iblIrradiance = mix(iblIrradiance, dot(iblIrradiance, L) * vec3(1.03, 1., .95), .72); }\n#endif\n#if defined(RE_IndirectSpecular)\nradiance = mix(radiance, vec3(dot(radiance, vec3(.30, .55, .15))), .75);\n#endif'))
        // olhar rasante: o céu clareia o que a roda lustrou, o óleo e o betume da trinca selada
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (PLANO.has(nome) ? '\n#if defined(RE_IndirectDiffuse)\n{ float fr = pow(1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 5.); reflectedLight.indirectSpecular += (irradiance + iblIrradiance) * RECIPROCAL_PI * fr * chS; }\n#endif' : ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (nome === 'agua' ? '\ntotalEmissiveRadiance += diffuseColor.rgb * .20;' : ''))   // luz espalhada na água turva: à sombra ela não vira azul-petróleo
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${PLANO.has(nome) ? 'normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), .72));' : ''}\n{ vec3 gn = nmundo(); vec2 r = chN * ${(1.25 * forca).toFixed(3)}; vec3 dw = abs(gn.y) > .7 ? vec3(r.x, 0., r.y) : abs(gn.x) > abs(gn.z) ? vec3(0., r.y, r.x) : vec3(r.x, r.y, 0.); normal = normalize(normal + mat3(viewMatrix) * dw); }`);
    };
    m.customProgramCacheKey = () => 'chao|' + nome + '|' + forca;
    m.clone = function () { const c = this.constructor.prototype.clone.call(this); return veste(c, nome, { forca }); };
    m.needsUpdate = true; return m;
  }

  /* ---------- atributos ---------- */
  // projeção rápida: 1 amostra em 8 e depois as vizinhas da melhor (os eixos da pista são suaves)
  const EIXOS = ['PD', 'PE'].filter(k => ALN[k]).map(k => { const A = ALN[k], n = A.n, X = Float64Array.from({ length: n }, (_, i) => A.xy[2 * i]), Y = Float64Array.from({ length: n }, (_, i) => A.xy[2 * i + 1]); return { X, Y, n, A, sinal: k === 'PE' ? -1 : 1, est: Float64Array.from({ length: n }, (_, i) => (A.m0 + (A.m1 - A.m0) * i / (n - 1))) }; });
  const R3 = [0, 0, 0];
  function projeta(E, x, y) {
    const { X, Y, n, est } = E; let b = 0, bd = Infinity; for (let i = 0; i < n; i += 8) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < bd) { bd = d; b = i; } }
    let bi = 0, bf = 0; bd = Infinity;
    for (let i = Math.max(0, b - 9), f1_ = Math.min(n - 2, b + 9); i <= f1_; i++) { const dx = X[i + 1] - X[i], dy = Y[i + 1] - Y[i], l2 = dx * dx + dy * dy || 1; let f = ((x - X[i]) * dx + (y - Y[i]) * dy) / l2; f = Math.max(i === 0 ? -1e4 : 0, Math.min(i === n - 2 ? 1e4 : 1, f)); const d = (X[i] + f * dx - x) ** 2 + (Y[i] + f * dy - y) ** 2; if (d < bd) { bd = d; bi = i; bf = f; } }
    const dx = X[bi + 1] - X[bi], dy = Y[bi + 1] - Y[bi], l = Math.hypot(dx, dy) || 1; R3[0] = est[bi] + bf * (est[bi + 1] - est[bi]); R3[1] = ((x - X[bi]) * dy - (y - Y[bi]) * dx) / l; R3[2] = Math.sqrt(bd); return R3;
  }
  /* A mesma projeção, mas contínua: na bissetriz de cada vértice do eixo. Longe do eixo (o passeio fica a 8 m) a projeção reta pula a estaca
     a cada vértice da curva, e a junta da calçada saía quebrada. */
  for (const E of EIXOS) { const { X, Y, n } = E; E.NX = new Float64Array(n); E.NY = new Float64Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), dx = X[b] - X[a], dy = Y[b] - Y[a], l = Math.hypot(dx, dy) || 1; E.NX[i] = dy / l; E.NY[i] = -dx / l; } }
  function suave(E, x, y) {
    const r = projeta(E, x, y), { X, Y, NX, NY, n, est } = E; if (r[2] > 40) return r; let i = Math.max(0, Math.min(n - 2, Math.floor((r[0] - est[0]) / (est[1] - est[0])))), d = r[1], f = 0;
    for (let v = 0; v < 8; v++) { const ax = X[i] + d * NX[i], ay = Y[i] + d * NY[i], dx = X[i + 1] + d * NX[i + 1] - ax, dy = Y[i + 1] + d * NY[i + 1] - ay, l2 = dx * dx + dy * dy || 1; f = ((x - ax) * dx + (y - ay) * dy) / l2; d += ((x - ax) * dy - (y - ay) * dx) / Math.sqrt(l2);
      if (f < -1e-3 && i > 0) i--; else if (f > 1.001 && i < n - 2) i++; else if (v > 1) break; }
    R3[0] = est[i] + f * (est[i + 1] - est[i]); R3[1] = d; R3[2] = Math.abs(d); return R3; }
  function daPista(x, y) { let m = null; EIXOS.forEach((E, k) => { const r = suave(E, x, y); if (!m || r[2] < m[2]) m = [r[0], r[1] * E.sinal, r[2], k]; }); return m || [x, y, 99, 0]; }
  // pontos da guia do trecho numa grade de 60 cm, para a distância à guia
  function gradeDaGuia(malhas) {
    const G = new Map(), K = (i, j) => i * 100003 + j; for (const p of malhas) for (let i = 0; i < p.length; i += 3) { const k = K(Math.floor(p[i] / .65), Math.floor(p[i + 1] / .65)); let c = G.get(k); if (!c) G.set(k, c = []); c.push(p[i], p[i + 1]); }
    return (x, y) => { let b = 1.3 * 1.3; const ci = Math.floor(x / .65), cj = Math.floor(y / .65); for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) { const c = G.get(K(i, j)); if (c) for (let q = 0; q < c.length; q += 2) { const d = (c[q] - x) ** 2 + (c[q + 1] - y) ** 2; if (d < b) b = d; } } return Math.sqrt(b); };
  }
  /* pista, passeio, ciclovia, pintura: aC pela estaca. O triângulo que cai metade em cada eixo
     ganha vértices próprios — senão a estaca pularia de uma pista para a outra dentro dele. */
  function atribuiPista(geo, dGuia) {
    const P = geo.attributes.position.array, n = P.length / 3, C = [], eixo = new Uint8Array(n);
    const poe = (i, k) => { const x = P[3 * i], y = -P[3 * i + 2]; let r; if (k == null) { r = daPista(x, y); eixo[i] = r[3]; } else { const q = suave(EIXOS[k], x, y); r = [q[0], q[1] * EIXOS[k].sinal, q[2]]; } C.push(r[0], r[1], dGuia ? dGuia(x, y) : 1.3, r[2] < 6.2 ? 1 : 0); };
    for (let i = 0; i < n; i++) poe(i);
    if (geo.index && EIXOS.length > 1) {
      const I = geo.index.array, novos = [], feito = new Map();
      for (let t = 0; t < I.length; t += 3) { const k = eixo[I[t]]; if (eixo[I[t + 1]] === k && eixo[I[t + 2]] === k) continue; for (let q = 1; q < 3; q++) { const i = I[t + q]; if (eixo[i] === k) continue; const ch = i * 2 + k; let j = feito.get(ch); if (j == null) { j = n + novos.length; novos.push(i); feito.set(ch, j); poe(i, k); } I[t + q] = j; } }
      if (novos.length) for (const [nome, a] of Object.entries(geo.attributes)) { const w = a.itemSize, o = new Float32Array(a.array.length + novos.length * w); o.set(a.array); novos.forEach((i, q) => { for (let c = 0; c < w; c++) o[a.array.length + q * w + c] = a.array[i * w + c]; }); geo.setAttribute(nome, new THREE.BufferAttribute(o, w)); }
    }
    geo.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(C), 4)); return geo;
  }
  /* Triângulo comprido (praça, esquina) entorta a junta: a estaca só é exata nos vértices. Divide
     as arestas longas pelo meio, a mesma divisão dos dois lados: a superfície não muda de lugar. */
  function refina(p, I, L = 1.6) {
    let P = Array.from(p), T = Array.from(I); for (let volta = 0; volta < 4; volta++) {
      const meio = new Map(), o = []; const m = (a, b) => { const d = Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1]); if (d <= L) return -1; const k = a < b ? a * 4194304 + b : b * 4194304 + a; let v = meio.get(k); if (v == null) { v = P.length / 3; P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2); meio.set(k, v); } return v; };
      for (let t = 0; t < T.length; t += 3) { let a = T[t], b = T[t + 1], c = T[t + 2], x = m(a, b), y = m(b, c), z = m(c, a); const n = (x >= 0) + (y >= 0) + (z >= 0);
        if (!n) { o.push(a, b, c); continue; } if (n === 3) { o.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
        while (n === 1 ? x < 0 : z >= 0) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; }   // roda até x (ou x e y) serem os partidos
        if (n === 1) o.push(a, x, c, x, b, c); else o.push(x, b, y, a, x, y, a, y, c); }
      const cresceu = o.length > T.length; T = o; if (!cresceu || !meio.size) break; }
    return { p: new Float32Array(P), i: Uint32Array.from(T) };
  }
  const solda = p => { const M = new Map(), n = p.length / 3, id = new Uint32Array(n); let q = 0; for (let i = 0; i < n; i++) { const k = (Math.round(p[3 * i] * 200) * 262144 + Math.round(p[3 * i + 1] * 200)) * 8192 + Math.round(p[3 * i + 2] * 200); let v = M.get(k); if (v == null) M.set(k, v = q++); id[i] = v; } return [id, q]; };
  const solta = (aV, I, n) => { const o = new Float32Array((I ? I.length : n) * 4); for (let k = 0; k < o.length / 4; k++) { const v = I ? I[k] : k; for (let c = 0; c < 4; c++) o[4 * k + c] = aV[4 * v + c]; } return new THREE.BufferAttribute(o, 4); };
  /* guia: comprimento acumulado andando pela malha (serve na curva da esquina, onde a estaca não anda) */
  function atribuiGuia(p, I) {
    const n = p.length / 3, a = new Float32Array(4 * n), [id, q] = solda(p), viz = Array.from({ length: q }, () => []), X = new Float32Array(q), Y = new Float32Array(q); for (let i = 0; i < n; i++) { X[id[i]] = p[3 * i]; Y[id[i]] = p[3 * i + 1]; }
    for (let t = 0; t + 2 < (I ? I.length : n); t += 3) { const v = [0, 1, 2].map(k => id[I ? I[t + k] : t + k]); for (let k = 0; k < 3; k++) { viz[v[k]].push(v[(k + 1) % 3]); viz[v[(k + 1) % 3]].push(v[k]); } }
    const D = new Float32Array(q).fill(1e9); for (let s = 0; s < q; s++) { if (D[s] < 1e8) continue; D[s] = 0; let f = [s]; for (let volta = 0; f.length && volta < 4000; volta++) { const g = []; for (const u of f) for (const v of viz[u]) { const d = D[u] + Math.hypot(X[u] - X[v], Y[u] - Y[v]); if (d < D[v] - 1e-3) { D[v] = d; g.push(v); } } f = g; } }
    const [lo, hi] = altura(p, .35); for (let i = 0; i < n; i++) { a[4 * i] = D[id[i]]; a[4 * i + 1] = p[3 * i + 2] - lo(i); a[4 * i + 2] = hi(i) - p[3 * i + 2]; a[4 * i + 3] = 1; } return solta(a, I, n);
  }
  function altura(p, cel) {   // cota mais baixa e mais alta da própria peça em volta de cada ponto
    const L = new Map(), H = new Map(), K = (i, j) => i * 100003 + j, n = p.length / 3; for (let i = 0; i < n; i++) { const k = K(Math.floor(p[3 * i] / cel), Math.floor(p[3 * i + 1] / cel)), z = p[3 * i + 2]; if (!(L.get(k) <= z)) L.set(k, z); if (!(H.get(k) >= z)) H.set(k, z); }
    const em = (M, pior, f) => i => { let b = pior; const a = Math.floor(p[3 * i] / cel), c = Math.floor(p[3 * i + 1] / cel); for (let x = a - 1; x <= a + 1; x++) for (let y = c - 1; y <= c + 1; y++) { const v = M.get(K(x, y)); if (v != null) b = f(b, v); } return b; }; return [em(L, Infinity, Math.min), em(H, -Infinity, Math.max)];
  }
  /* muro: altura contada do chão mais baixo dos dois lados (num arrimo, a face que se vê) (chao(x, y) = cota da superfície já montada, ou NaN) */
  function atribuiMuro(p, I, chao) {
    const n = p.length / 3, [lo, hi] = altura(p, 1.1), m = I ? I.length : n, o = new Float32Array(4 * m), S = new Float32Array(n); for (let i = 0; i < n; i++) { const r = daPista(p[3 * i], p[3 * i + 1]); S[i] = r[0]; }
    for (let t = 0; t + 2 < m; t += 3) { const v = [0, 1, 2].map(k => I ? I[t + k] : t + k), A = v.map(k => [p[3 * k], p[3 * k + 1], p[3 * k + 2]]); const e = [0, 1, 2].map(c => A[1][c] - A[0][c]), f = [0, 1, 2].map(c => A[2][c] - A[0][c]); let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      for (let k = 0; k < 3; k++) { const i = v[k], q = t + k; let z = Infinity; for (const af of [.5, -.5, 1, -1]) { const h = chao(p[3 * i] + nx * af, p[3 * i + 1] + ny * af); if (h < z) z = h; } if (!Number.isFinite(z) || z > p[3 * i + 2] + 6) z = lo(i); o[4 * q] = S[i]; o[4 * q + 1] = p[3 * i + 2] - z; o[4 * q + 2] = hi(i) - p[3 * i + 2]; o[4 * q + 3] = 1; } }
    return new THREE.BufferAttribute(o, 4);
  }
  /* piso tátil: a tira reta tem o próprio eixo; a rede em curva segue a estaca, tira por tira */
  /* piso(x, y, z) = cota do passeio/rampa ali: o ladrilho é ASSENTADO sobre ele. No modelo recebido a tira passa por baixo da calçada em ~8% da
     área e saía picada. Planta e quantidade ficam as mesmas; só a cota acompanha o piso que ela reveste. */
  function geoTatil(p, I, piso, L = .25) {
    if (piso) ({ p, i: I } = refina(p, I, .45));
    const [id] = solda(p), nt = I.length / 3, ar = new Map(), pai = Int32Array.from({ length: nt }, (_, i) => i), acha = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, dono = new Map();
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = id[I[3 * t + k]], b = id[I[3 * t + (k + 1) % 3]], ch = a < b ? a * 4194304 + b : b * 4194304 + a, e = ar.get(ch); if (e) e.push(t); else ar.set(ch, [t, I[3 * t + k], I[3 * t + (k + 1) % 3]]); const d = dono.get(a); if (d == null) dono.set(a, t); else pai[acha(t)] = acha(d); }
    const cx = new Float64Array(nt), cy = new Float64Array(nt), tx = new Float64Array(nt), ty = new Float64Array(nt), tl = new Float64Array(nt), viz = Array.from({ length: nt }, () => []);
    for (const e of ar.values()) { if (e.length > 3) { const [a, , , b] = e; viz[a].push(b); viz[b].push(a); continue; } const [t, a, b] = e, dx = p[3 * b] - p[3 * a], dy = p[3 * b + 1] - p[3 * a + 1], l = Math.hypot(dx, dy); if (l < .02) continue; const an = 2 * Math.atan2(dy, dx); tx[t] += l * Math.cos(an); ty[t] += l * Math.sin(an); tl[t] += l; }
    for (let t = 0; t < nt; t++) { const r = acha(t); cx[r] += tx[t]; cy[r] += ty[t]; } const cl = new Float64Array(nt); for (let t = 0; t < nt; t++) cl[acha(t)] += tl[t];
    const pos = new Float32Array(nt * 9), C = new Float32Array(nt * 12), canto = new Map();
    const reta = r => cl[r] > 0 && Math.hypot(cx[r], cy[r]) / cl[r] > .80, eixoDe = r => { const a = Math.atan2(cy[r], cx[r]) / 2; return [Math.cos(a), Math.sin(a)]; };
    for (let t = 0; t < nt; t++) { const r = acha(t); if (!reta(r)) continue; const [ux, uy] = eixoDe(r); let c = canto.get(r); if (!c) canto.set(r, c = [Infinity, Infinity]); for (let k = 0; k < 3; k++) { const i = I[3 * t + k], x = p[3 * i], y = p[3 * i + 1]; c[0] = Math.min(c[0], x * ux + y * uy); c[1] = Math.min(c[1], x * uy - y * ux); } }
    // a tira comprida faz uma curva leve: a borda dela é achada a cada meio metro, senão a junta do ladrilho atravessava a faixa na diagonal
    const bin = new Map(); for (let t = 0; t < nt; t++) { const r = acha(t), c = canto.get(r); if (!c) continue; const [ux, uy] = eixoDe(r); let b = bin.get(r); if (!b) bin.set(r, b = []); const q = [0, 1, 2].map(k => { const i = I[3 * t + k], x = p[3 * i], y = p[3 * i + 1]; return [x * ux + y * uy - c[0], x * uy - y * ux - c[1]]; });
      const mv = Math.min(...q.map(a => a[1])), j0 = Math.floor(Math.min(...q.map(a => a[0])) / .5), j1 = Math.floor(Math.max(...q.map(a => a[0])) / .5); for (let j = j0; j <= j1; j++) if (!(b[j] <= mv)) b[j] = mv; }
    for (const b of bin.values()) { let o = null; for (let j = 0; j < b.length; j++) { if (b[j] == null) { b[j] = o ?? 0; continue; } if (o == null) { o = b[j]; continue; } let d = (b[j] - o) % L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; if (Math.abs(d) < .07) o += d; b[j] = o; } }
    const borda = (r, u) => { const b = bin.get(r), q = Math.max(0, u / .5 - .5), j = Math.min(b.length - 1, Math.floor(q)), k = Math.min(b.length - 1, j + 1); return b[j] + (b[k] - b[j]) * Math.min(1, q - j); };
    for (let t = 0; t < nt; t++) { const r = acha(t), k0 = canto.get(r); let troca = false, ax = 0;
      if (!k0) { let sx = tx[t], sy = ty[t]; const ja = new Set([t]); let f = [t]; for (let q = 0; q < 3; q++) { const g = []; for (const a of f) for (const b of viz[a]) if (!ja.has(b)) { ja.add(b); sx += tx[b]; sy += ty[b]; g.push(b); } f = g; }
        const i = I[3 * t], m = daPista(p[3 * i], p[3 * i + 1]); ax = m[3]; const A = EIXOS[ax] && EIXOS[ax].A, d = A ? A.dir(m[0]) : [1, 0], dif = Math.atan2(sy, sx) - 2 * Math.atan2(d[1], d[0]); troca = Math.cos(dif) < 0; }
      for (let k = 0; k < 3; k++) { const i = I[3 * t + k], x = p[3 * i], y = p[3 * i + 1], q = 3 * t + k; pos[3 * q] = x; pos[3 * q + 1] = p[3 * i + 2]; pos[3 * q + 2] = -y; let u, v;
        if (k0) { const [ux, uy] = eixoDe(r); u = x * ux + y * uy - k0[0]; v = x * uy - y * ux - k0[1] - borda(r, u); } else { const s = EIXOS[ax] ? suave(EIXOS[ax], x, y) : [x, y]; u = troca ? s[1] : s[0]; v = troca ? s[0] : s[1]; }
        C[4 * q] = u; C[4 * q + 1] = v; C[4 * q + 2] = 1.3; } }
    const as = piso ? assenta(pos, C, piso) : { pos, C }, g = new THREE.BufferGeometry(); return vira(g, as.pos, as.C);
  }
  /* cada canto do ladrilho desce ou sobe até o piso; onde o piso tem quina dentro do triângulo (borda de rampa), ele é partido até acompanhar */
  function assenta(pos, C, piso) {
    const P = [], A = [], z = v => { const q = piso(v[0], -v[2], v[1]); return Number.isFinite(q) ? q : v[1]; }, md = (a, b) => a.map((x, i) => (x + b[i]) / 2), k3 = a => a.slice(0, 3);
    const poe = (a, b, c, n) => { const za = z(a), zb = z(b), zc = z(c); let e = 0, m = null;
      for (const [u, v, w] of [[1 / 3, 1 / 3, 1 / 3], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.8, .1, .1], [.1, .8, .1], [.1, .1, .8]]) { const q = a.map((x, i) => x * u + b[i] * v + c[i] * w), d = z(q) - (za * u + zb * v + zc * w); if (Math.abs(d) > Math.abs(e) || m == null) { e = d; m = 1; } }
      const dl = [[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[2] - q[2])), g = Math.max(...dl);
      if (Math.abs(e) > .004 && n < 9 && g > .035) { const k = dl.indexOf(g); if (k === 0) { const x = md(a, b); poe(a, x, c, n + 1); poe(x, b, c, n + 1); } else if (k === 1) { const x = md(b, c); poe(a, b, x, n + 1); poe(a, x, c, n + 1); } else { const x = md(c, a); poe(a, b, x, n + 1); poe(x, b, c, n + 1); } return; }
      const s = Math.max(0, e); for (const [v, h] of [[a, za], [b, zb], [c, zc]]) { P.push(v[0], h + s, v[2]); A.push(...v.slice(3)); } };
    for (let t = 0; t < pos.length / 9; t++) poe(...[0, 1, 2].map(k => [...k3(Array.from(pos.subarray(9 * t + 3 * k, 9 * t + 3 * k + 3))), ...C.subarray(12 * t + 4 * k, 12 * t + 4 * k + 4)]), 0);
    return { pos: Float32Array.from(P), C: Float32Array.from(A) };
  }
  function reassenta(g, piso) { const a = assenta(g.attributes.position.array, g.attributes.aC.array, piso); vira(g, a.pos, a.C); g.computeBoundingSphere(); g.computeBoundingBox(); }
  function vira(g, pos, C) {   // face para cima
    const nt = pos.length / 9; g.deleteAttribute('normal');   // reassentado, o piso tem mais pontos: a normal velha, curta, deixava o que sobra preto
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.computeVertexNormals();
    const N = g.attributes.normal.array; for (let t = 0; t < nt; t++) if (N[9 * t + 1] < 0) { for (const [a, w] of [[pos, 3], [C, 4]]) for (let c = 0; c < w; c++) { const i = (3 * t + 1) * w + c, j = (3 * t + 2) * w + c, q = a[i]; a[i] = a[j]; a[j] = q; } } g.computeVertexNormals(); return g;
  }
  /* A beira do piso em planta, 1 ponto = 0,5 m. A distância é a exata, até o segmento: interpolada, a linha sai lisa. Só conta a divisa que tem TERRA do outro
     lado (a do passeio com a guia, com a rampa ou com o trecho vizinho não é beira). parede = malhas de casa e muro; entra só o que fica junto do passeio.
     topo = [{ mesh }], pega(x, y) = { z, o } da superfície ali. Só aparência: nenhum ponto do modelo se mexe. */
  const MOLE = new Set(['terreno', 'grama']), PX = .5, AL = 1.6; let BRD = null;
  function medirBeira({ topo, pega, paredes }) {
    const t0 = performance.now();
    if (!BRD || BRD.topos !== topo.length) {
      const S = [], b = [1e9, 1e9, -1e9, -1e9];
      for (const { mesh } of topo) { if (!['passeio', 'plataforma', 'rampa'].includes(mesh.userData.stype) || mesh.userData.tatil) continue; const P = mesh.geometry.attributes.position.array, I = mesh.geometry.index ? mesh.geometry.index.array : null, n = I ? I.length : P.length / 3, U_ = new Map(), id = new Map();
        const v = i => { const k = Math.round(P[3 * i] * 200) * 1048576 + Math.round(P[3 * i + 2] * 200); let q = id.get(k); if (q == null) id.set(k, q = id.size); return q; };
        for (let t = 0; t + 2 < n; t += 3) { const q = [0, 1, 2].map(k => I ? I[t + k] : t + k), w = q.map(v); for (let k = 0; k < 3; k++) { const a = w[k], c = w[(k + 1) % 3]; if (a === c) continue; const ch = a < c ? a * 1048576 + c : c * 1048576 + a; U_.set(ch, U_.has(ch) ? null : [q[k], q[(k + 1) % 3], q[(k + 2) % 3]]); } }
        for (const e of U_.values()) { if (!e) continue; const [A, B, C] = e.map(i => [P[3 * i], -P[3 * i + 2]]), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (l < .02) continue; let nx = dy / l, ny = -dx / l; if ((C[0] - A[0]) * nx + (C[1] - A[1]) * ny > 0) { nx = -nx; ny = -ny; }   // para fora
          const h = pega((A[0] + B[0]) / 2 + nx * .22, (A[1] + B[1]) / 2 + ny * .22); if (h && !MOLE.has(h.o.userData.stype)) continue; S.push([A[0], A[1], B[0], B[1], nx, ny]); for (const p of [A, B]) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } } }
      if (!S.length) return null; b[0] -= 2; b[1] -= 2; b[2] += 2; b[3] += 2; const W = Math.ceil((b[2] - b[0]) / PX), H = Math.ceil((b[3] - b[1]) / PX), D = new Float32Array(W * H).fill(AL), F = new Float32Array(W * H), LD = new Int8Array(W * H).fill(1);
      BRD = { S, b, W, H, D, LD, topos: topo.length, perto: new Set() }; for (const s of S) { for (let x = Math.floor((Math.min(s[0], s[2]) - 2) / 4); x <= Math.floor((Math.max(s[0], s[2]) + 2) / 4); x++) for (let y = Math.floor((Math.min(s[1], s[3]) - 2) / 4); y <= Math.floor((Math.max(s[1], s[3]) + 2) / 4); y++) BRD.perto.add(x * 65536 + y);
        // no canto, dois segmentos empatam: manda o que está mais de frente para o ponto
        varre(s, (o, d, px, py) => { const pe = Math.abs(px * s[4] + py * s[5]); if (d < D[o] - 1e-4 || (d < D[o] + 1e-4 && pe > F[o])) { D[o] = d; F[o] = pe; LD[o] = px * s[4] + py * s[5] > 0 ? -1 : 1; } }); }
      // longe de toda beira o ponto não tem lado: vale +1,6 para quem lê do piso (vermelho) e −1,6 para quem lê da terra (azul)
    }
    const { b, W, H, D, LD, perto } = BRD, G = new Float32Array(W * H).fill(AL), feito = new Set(), p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; let np = 0;
    for (const m of paredes) { const g = m.geometry, P = g.attributes.position, I = g.index ? g.index.array : null, n = Math.min(I ? I.length : P.count, g.drawRange.count); m.updateWorldMatrix(true, false); const E = m.matrixWorld;
      for (let t = 0; t + 2 < n; t += 3) { p[0].fromBufferAttribute(P, I ? I[t] : t).applyMatrix4(E); if (!perto.has(Math.floor(p[0].x / 4) * 65536 + Math.floor(-p[0].z / 4))) continue; p[1].fromBufferAttribute(P, I ? I[t + 1] : t + 1).applyMatrix4(E); p[2].fromBufferAttribute(P, I ? I[t + 2] : t + 2).applyMatrix4(E);
        const [A, B, C] = p, ux = B.x - A.x, uz = B.z - A.z, vx = C.x - A.x, vz = C.z - A.z, ar = Math.abs(ux * vz - uz * vx), y0 = Math.min(A.y, B.y, C.y), y1 = Math.max(A.y, B.y, C.y); if (y1 - y0 < .5) continue;
        let q = [A, B], L = Math.hypot(ux, uz); { const l2 = Math.hypot(vx, vz), l3 = Math.hypot(C.x - B.x, C.z - B.z); if (l2 > L) { q = [A, C]; L = l2; } if (l3 > L) { q = [B, C]; L = l3; } } if (L < .3 || ar > .04 * L) continue;   // de pé, em planta, é uma linha
        const k = q.map(v => Math.round(v.x * 4) * 65536 + Math.round(v.z * 4)).sort().join(); if (feito.has(k)) continue; const h = pega((q[0].x + q[1].x) / 2, -(q[0].z + q[1].z) / 2); if (h && (y0 > h.z + .5 || y1 < h.z + .4)) continue; feito.add(k); np++;
        varre([q[0].x, -q[0].z, q[1].x, -q[1].z], (o, d) => { if (d < G[o]) G[o] = d; }); } }
    function varre(s, f) { const dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy || 1, i0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - AL - BRD.b[0]) / PX)), i1 = Math.min(BRD.W - 1, Math.ceil((Math.max(s[0], s[2]) + AL - BRD.b[0]) / PX)), j0 = Math.max(0, Math.floor((BRD.b[3] - Math.max(s[1], s[3]) - AL) / PX)), j1 = Math.min(BRD.H - 1, Math.ceil((BRD.b[3] - Math.min(s[1], s[3]) + AL) / PX));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = BRD.b[0] + (i + .5) * PX - s[0], y = BRD.b[3] - (j + .5) * PX - s[1], t = Math.max(0, Math.min(1, (x * dx + y * dy) / l2)), ex = x - t * dx, ey = y - t * dy, d = Math.hypot(ex, ey); if (d < AL) f(j * BRD.W + i, d, ex, ey); } }
    const o = new Uint8Array(W * H * 4), q = v => Math.max(0, Math.min(255, Math.round(128 + v / 3.2 * 255))); for (let i = 0; i < W * H; i++) { const d = D[i], l = d >= AL; o[4 * i] = q(l ? AL : LD[i] * d); o[4 * i + 1] = Math.round(G[i] / AL * 255); o[4 * i + 2] = q(l ? -AL : LD[i] * d); o[4 * i + 3] = 255; }
    const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat); t.unpackAlignment = 1; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.cB.value.dispose(); U.cB.value = t; U.cBq.value.set(b[0], b[3], W * PX, H * PX);
    return { beiras: BRD.S.length, paredes: np, ms: Math.round(performance.now() - t0), W, H };
  }
  /* O chão medido tira o do modelo onde existe (mEnt). Parte dele é SUPOSTA e fica escondida, mas a planta a marcava assim mesmo: ali não desenhava nem um nem
     outro, e pelo buraco se via o fundo escuro com o listrado da sombra (as manchas pretas do lote da esquina). Aqui a marca sai. */
  function semSuposto(tex, caixa, grupo, supostos) {
    const { data: a, width: W, height: H } = tex.image; if (!grupo || !a || W * H !== a.length) return 0; const S = new Uint8Array(a.length), T = new Uint8Array(a.length), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; let api = null, n = 0; grupo.traverse(o => { api ||= o.userData.api || null; }); if (!api) return 0; const lx = caixa[2] / W, lz = caixa[3] / H;
    grupo.traverse(o => { const E = o.isMesh && o.geometry.attributes.aEl; if (!E) return; const P = o.geometry.attributes.position; let pronta_ = false;
      for (const I of [o.userData.chao, o.userData.fundo]) if (I) for (let t = 0; t < I.length; t += 3) { const sup = supostos.includes((api.elementos[E.getX(I[t])] || {}).id); if (!pronta_) { o.updateWorldMatrix(true, false); pronta_ = true; } const [A, B, C] = v.map((q, k) => { q.fromBufferAttribute(P, I[t + k]).applyMatrix4(o.matrixWorld); return [(q.x - caixa[0]) / lx, (caixa[1] - q.z) / lz]; }), d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(d) < 1e-6) continue; const M = sup ? S : T;
        for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)); y <= Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1]) - .5)); y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)); x <= Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - .5)); x++) { const px = x + .5, py = y + .5, s = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / d, u = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / d; if (s >= 0 && u >= 0 && s + u <= 1) M[y * W + x] = 1; } } });
    for (let i = 0; i < a.length; i++) if (a[i] && S[i] && !T[i]) { a[i] = 0; n++; } if (n) tex.needsUpdate = true; return n;
  }
  return { U, BEIRA: BEIRA.replace(/ESC_G/g, ESC), medirBeira, semSuposto, veste, gradeDaGuia, atribuiPista, atribuiGuia, atribuiMuro, geoTatil, reassenta, refina };
}
