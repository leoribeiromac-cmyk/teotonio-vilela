// A ESCOLA em volume no modelo da obra: muros B, C e D, escada, rampas, muretas e acessos,
// com a terra em volta — e a construção dela DIA A DIA, pelo cronograma.
//
//  · A linha do tempo daqui é o PREVISTO do cronograma (86 dias úteis com os muros
//    simultâneos, 129 com uma equipe). NÃO é o executado: o que foi lançado no RDO é a
//    outra linha do tempo, a da tela do app. Datas, durações e sequência vêm prontas do
//    cronograma; aqui não se calcula avanço nem se deduz "realizado".
//  · Abre com a obra PRONTA (pronto.bin). O que só existe durante a obra — demolição,
//    formas, tapumes, ferro — desce quando alguém abre o cronograma.
//  · Um material só para todas as peças: a cor de cada uma sai de uma tabela, e o estado
//    (o quanto já subiu, o quanto já saiu) de uma textura de 256 × 4. Uma chamada de
//    desenho para a escola pronta.
//  · As imagens dos materiais saíram de fotos da obra; faltando
//    elas o material é a cor medida dele com o relevo feito em conta.
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sua = v => v * v * (3 - 2 * v);

/* material: camada da imagem, tamanho do quadro (m), relevo, brilho, sujeira no pé, escorrido do topo, cor (linear) */
const MT = {
  concreto: ['concreto', 2.8, 1, .10, .55, .5, [.300, .291, .272]], forma: ['compensado', 1.25, .6, .06, .35, 0, [.50, .315, .155]], rachao: ['rachao', 2, 1.15, .05, 0, 0, [.34, .325, .305]], brita: ['rachao', .42, 1, .05, 0, 0, [.38, .37, .355]],
  magro: ['granular', 1.3, 1.6, .05, .1, 0, [.43, .41, .375]], aterro: ['aterro', 2.2, 1.6, .02, 0, 0, [.232, .110, .080]], piso: ['piso', 1.8, 1.3, .10, .15, 0, [.395, .392, .378]], podotatil: ['granular', .8, 1.2, .08, 0, 0, [.36, .10, .062]], metal: ['granular', .7, .25, .75, 0, 0, [.46, .47, .48]],
  alvenaria: ['granular', 1.1, .9, .05, .4, .35, [.335, .325, .300]], bloco: ['granular', 1.1, .9, .05, .5, .6, [.300, .290, .268]], bloco14: ['granular', 1.1, .8, .05, .45, .35, [.350, .341, .318]], reboco_cinza: ['reboco', 2.4, 1.1, .05, .5, .45, [.44, .43, .405]], reboco_azul: ['reboco', 2.4, 1.2, .10, .6, .6, [.048, .185, .450]], muro_cinza: ['reboco', 2.6, 1, .06, .5, .45, [.44, .43, .405]],
  concreto_velho: ['velho', 2, 1.5, .06, .6, .7, [.26, .25, .23]], piso_verm: ['velho', 1.8, 1.4, .10, .3, .2, [.27, .10, .075]], metal_verde: ['reboco', .9, .5, .55, 0, .2, [.045, .19, .11]], portao_azul: ['reboco', 1.4, .5, .5, .4, .3, [.062, .128, .255]], portao: ['granular', .9, .4, .5, .3, .2, [.38, .39, .40]],
  maderit: ['compensado', 1.2, .6, .08, .3, 0, [.44, .20, .11]], tapume: ['granular', 1.1, .3, .60, .5, .25, [.47, .485, .495]], cerquite: ['granular', .5, 0, .25, 0, 0, [.92, .12, .008]], pontalete: ['compensado', .9, .8, .05, .5, 0, [.47, .30, .165]],
  tubo: ['granular', .5, .3, .4, 0, 0, [.66, .65, .62]], grama: ['grama', 1.6, 1.4, .02, 0, 0, [.115, .150, .052]], aco: ['granular', 1, 0, .6, 0, 0, [.15, .135, .125]],
};
const CAM = ['concreto', 'velho', 'grama', 'corte', 'piso', 'reboco', 'compensado', 'rachao', 'bloco', 'aterro', 'granular'];
const MATS = Object.keys(MT), nM = MATS.length, F = n => Number(n).toFixed(4), SOLO = { corte: [.262, .096, .056], aterro: [.222, .138, .096], grama: MT.grama[6] };

/** Rede e calendário do cronograma previsto: início e fim de cada atividade em dias úteis, e a data de cada dia útil. */
export function planoPrevisto(CR, cen) {
  const muda = (CR.cenarios.find(c => c.id === cen) || {}).acts || {}, A = CR.atividades.map(a => ({ ...a, ...(muda[a.id] || {}) })), B = Object.fromEntries(A.map(a => [a.id, a])), feito = new Set();
  for (let g = 0; feito.size < A.length && g < 200; g++) for (const a of A) if (!feito.has(a.id) && a.pred.every(p => feito.has(p))) { a.es = Math.max(0, ...a.pred.map(p => B[p].ef)) + (a.esp || 0); a.ef = a.es + a.dur; feito.add(a.id); }
  const total = Math.max(...A.map(a => a.ef)), fer = new Set(CR.feriados), [y, m, d] = CR.inicio.split('-').map(Number), dia = new Date(y, m - 1, d), dias = [];
  while (dias.length < total) { const s = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`, w = dia.getDay(); if (w && w !== 6 && !fer.has(s)) dias.push(s); dia.setDate(dia.getDate() + 1); }
  return { id: cen, acts: A, B, total, dias };
  }

export async function criarEscola(ctx) {
  const { capim, THREE, base, des, renderer, camera, invalidar, invalidarSombra, Q_ALTA, lerPacote } = ctx, V3 = THREE.Vector3;
  const grupo = new THREE.Group(); grupo.name = 'escola'; grupo.position.copy(des);
  const lixo = [], guarda = x => (lixo.push(x), x); let morto = false;
  const [J, P] = await Promise.all([fetch(base + 'index.json').then(r => { if (!r.ok) throw new Error('escola: HTTP ' + r.status); return r.json(); }), lerPacote(base + 'pronto.bin')]);

  /* ---------- cronograma: só rede e calendário, com os números que vieram ---------- */
  const CR = J.cronograma, ID = Object.fromEntries(J.elems.map((e, i) => [e.id, i]));
  const PL = {}; for (const c of CR.cenarios) PL[c.id] = planoPrevisto(CR, c.id);
  let pl = PL[CR.cenarios[0].id], t = null;      // t = null: a obra pronta
  const prog = w => { const a = pl.B[w[0]]; return lim(((t - a.es) / a.dur - w[1]) / Math.max(1e-6, w[2] - w[1])); };
  const janela = w => { if (!w) return 0; if (t == null) return 1; const a = pl.B[w.a0], b = pl.B[w.a1], s = a.es + w.f0 * a.dur, e = b.es + w.f1 * b.dur; return lim((t - s) / Math.max(1e-6, e - s)); };

  /* ---------- imagens dos materiais (ou nada) ---------- */
  const tex = (() => { const mk = (d, l, n, f) => { const x = new THREE.DataArrayTexture(d, l, l, n); x.format = f; x.type = THREE.UnsignedByteType; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = l > 1 ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter; x.magFilter = l > 1 ? THREE.LinearFilter : THREE.NearestFilter; x.generateMipmaps = l > 1; x.anisotropy = Q_ALTA ? 8 : 3; x.needsUpdate = true; return x; };
    return { mk, c: mk(new Uint8Array(CAM.length * 4).fill(255), 1, CAM.length, THREE.RGBAFormat), n: mk(new Uint8Array(CAM.length * 2).fill(128), 1, CAM.length, THREE.RGFormat) }; })();
  async function imagens() {
    const L = Q_ALTA ? 512 : 256, sf = Q_ALTA ? '' : '_m' /* no celular, a metade: ferramentas/modelo3d-celular.py */, n = CAM.length, C = new Uint8Array(L * L * 4 * n), R = new Uint8Array(L * L * 2 * n), cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const abre = async f => { const r = await fetch(base + 'tex/' + f); if (!r.ok) throw new Error('sem imagem'); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
    const pinta = (b, w) => { cv.width = w; cv.height = L; g.drawImage(b, 0, 0, w, L); b.close?.(); return g.getImageData(0, 0, w, L).data; };
    if (!J.imagens || /[?&]fotos=0(&|$)/.test(location.search)) throw new Error('sem imagem');   // só são pedidas se o index.json da escola disser `imagens: true` (arquivo que não existe é 404 no console de quem abre)
    await fetch(base + 'tex/' + CAM[0] + '_c' + sf + '.webp', { method: 'HEAD' }).then(r => { if (!r.ok) throw new Error('sem imagem'); });      // falta uma, faltam todas: um pedido só
    for (let k = 0; k < n; k++) {
      const [bc, bn] = await Promise.all([abre(CAM[k] + '_c' + sf + '.webp'), abre(CAM[k] + '_n' + sf + '.webp')]); if (morto) return;
      C.set(pinta(bc, L), k * L * L * 4);
      const dupla = bn.width === 2 * bn.height, d = pinta(bn, dupla ? 2 * L : L), o = k * L * L * 2;   // relevo: x à esquerda e y à direita, em cinza (ou x no vermelho, y no verde)
      for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const i = y * L + x; if (dupla) { R[o + i * 2] = d[(y * 2 * L + x) * 4]; R[o + i * 2 + 1] = d[(y * 2 * L + x + L) * 4]; } else { R[o + i * 2] = d[i * 4]; R[o + i * 2 + 1] = d[i * 4 + 1]; } }
      await new Promise(q => setTimeout(q));
    }
    const c = tex.mk(C, L, n, THREE.RGBAFormat), r = tex.mk(R, L, n, THREE.RGFormat); renderer.initTexture(c); renderer.initTexture(r); tex.c.dispose(); tex.n.dispose(); tex.c = U.tC.value = c; tex.n = U.tN.value = r; c.image.data = r.image.data = null; U.uFoto.value = 1; invalidar(3);
  }

  /* ---------- estado das peças ---------- */
  const NE = J.elems.length, aE = new Float32Array(256 * 4 * 4), tE = guarda(new THREE.DataTexture(aE, 256, 4, THREE.RGBAFormat, THREE.FloatType));
  J.elems.forEach((e, i) => { aE.set([1, e.p === 'pronto' ? 0 : 1, e.md, e.sai || 0], i * 4); aE.set([e.y[0], e.y[1], e.lg || 1, MATS.indexOf(/^A2_FECH_/.test(e.id) ? 'bloco14' : e.m)], (256 + i) * 4); aE.set([0, 1, 0, 0], (512 + i) * 4); }); tE.needsUpdate = true;
  const gan = MATS.map(m => { const [c, , , , , , a] = MT[m], q = J.tex[c]; return `vec4(${a.map((v, i) => F(v / q[i])).join(',')},${CAM.indexOf(c)}.)`; }), cam3 = CAM.map(c => `vec3(${J.tex[c].map(F).join(',')})`);
  const NT = P.chao.w * P.chao.h, hAlt = new Uint16Array(NT), tAlt = guarda(new THREE.DataTexture(hAlt, P.chao.w, P.chao.h, THREE.RedFormat, THREE.HalfFloatType)); tAlt.minFilter = tAlt.magFilter = THREE.LinearFilter; tAlt.unpackAlignment = 2;
  const U = { uE: { value: tE }, tC: { value: tex.c }, tN: { value: tex.n }, uFoto: { value: 0 }, tAlt: { value: tAlt }, uObra: { value: 0 } };
  const im = m => MATS.indexOf(m) + '.';

  const COMUM = `uniform highp sampler2DArray tC, tN; uniform float uFoto;
    float eh2(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float eru(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(eh2(i), eh2(i + vec2(1, 0)), f.x), mix(eh2(i + vec2(0, 1)), eh2(i + vec2(1, 1)), f.x), f.y); }
    float efr(vec2 p) { return eru(p) * .5 + eru(p * 2.7 + 3.1) * .3 + eru(p * 7.3 + 9.) * .2; }
    const vec3 cMed[${CAM.length}] = vec3[](${cam3.join(',')});
    vec3 eTri(vec4 g, float esc, float rel, vec2 uv, inout vec2 nT) { int k = int(g.w + .5); vec2 u = uv / esc, dx = dFdx(u), dy = dFdy(u); vec3 c = cMed[k];
      if (uFoto > .5) { c = pow(textureGrad(tC, vec3(u, g.w), dx, dy).rgb, vec3(2.2)); nT = (textureGrad(tN, vec3(u, g.w), dx, dy).rg * 2. - 1.) * rel; }
      return c * g.rgb * .78; }
    /* a mesma imagem só com o miúdo: a mancha grande da foto, que se repete a cada quadro, sai na divisão pela média da vizinhança */
    vec3 eMiudo(vec4 g, float esc, float rel, float k, vec2 uv, inout vec2 nT) { vec3 b = cMed[int(g.w + .5)] * g.rgb * .78; vec2 u = uv / esc, dx = dFdx(u), dy = dFdy(u);
      if (uFoto < .5) return b * (1. + (eh2(floor(uv * 90.)) - .5) * .12 * (1. - smoothstep(.3, 1.2, length(fwidth(uv * 90.)))) + (eru(uv * 9.) - .5) * .14);
      vec3 c = textureGrad(tC, vec3(u, g.w), dx, dy).rgb, m = textureLod(tC, vec3(u, g.w), 4.6).rgb; nT = (textureGrad(tN, vec3(u, g.w), dx, dy).rg * 2. - 1.) * rel;
      return b * mix(1., clamp(pow(dot(c, vec3(.34)) / max(.02, dot(m, vec3(.34))), 2.2), .3, 2.2), k); }
    /* linha de meia largura w: de longe ela enfraquece em vez de piscar */
    float eLin(float d, float w, float px) { float a = px * .7 + 1e-4; return (1. - smoothstep(w - a, w + a, abs(d))) * min(1., w / a); }
    const mat2 eGira = mat2(.80, .60, -.60, .80);
    float enu(vec2 p) { return eru(p) * .55 + eru(eGira * p * 2.13 + 7.7) * .28 + eru(eGira * eGira * p * 4.9 + 1.3) * .17; }`;
  /* A SOMBRA DAQUI É A DA AVENIDA. A oclusão do lugar (luz.js, medida de cima) e a que veio com a peça falam da mesma coisa: multiplicadas,
     mais a cor escura da terra e da grama, davam preto. Vale a mais forte das duas, com um piso, e a luz que o chão e os muros ao sol
     devolvem para dentro do pátio (quente, e mais em quem olha para baixo ou de lado) — que nenhuma das duas conta. */
  const SOMBRA = (ao, g = '1.') => `{ float oc = 1.;
      #ifdef USE_FOG
      oc = oclusaoDoLugar();
      #endif
      float k = max(min(oc, ${ao}), .0) * .55 + .45; k *= .80 + .20 * ${ao}; reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= k * min(oc, ${ao});
      vec3 cV = diffuseColor.rgb; float lV = dot(cV, vec3(.2126, .7152, .0722)), cima = (vec4(normal, 0.) * viewMatrix).y;
      reflectedLight.indirectDiffuse += cV * vec3(1.06, 1., .90) * ${g} * (.17 + .10 * (1. - abs(cima))) * k * (1. + 4. * smoothstep(.18, .03, lV)); }`;
  const MOVE = `attribute float aEl, aOr, aAo; uniform highp sampler2D uE; varying vec4 vEs; varying vec4 vPo; varying float vAo; varying vec3 vNo; varying float vBa;
    float mover(inout vec3 p, float el, float o) { int k = int(el + .5); vec4 e0 = texelFetch(uE, ivec2(k, 0), 0), e1 = texelFetch(uE, ivec2(k, 1), 0), e2 = texelFetch(uE, ivec2(k, 2), 0); float on = e0.x, sa = e0.y, md = e0.z; vBa = e1.x; vEs = vec4(e1.w, md > 3.5 && on < 1. ? on : 2., e2.x, e1.y); if (on <= 0. || sa >= 1.) return 0.;
      if (on < 1.) {
        if (md > .5 && md < 1.5) { float w = e1.z, q = clamp((on * (1. + w) - o) / w, 0., 1.); p.y = q <= 0. ? min(p.y, e1.x - .06) : min(p.y, mix(e1.x, e1.y, q)); }
        else if (md > 1.5 && md < 2.5) p.y = min(p.y, e1.x - .03 + .2 * max(0., floor(on * ((e1.y - e1.x) / .2 + 1.) - o)));
        else if (md > 2.5 && md < 3.5) { float f = clamp((on * 1.06 - o) / .06, 0., 1.); if (f <= 0.) return 0.; f = 1. - f; p.y += f * f * .9; } }
      if (sa > 0.) { if (e0.w > .5) { float f = 1. - clamp((sa * 1.06 - o) / .06, 0., 1.); if (f <= 0.) return 0.; if (e0.w > 1.5) { f = 1. - f; p.y += f * f * .9; } } else if (o < sa) return 0.; }
      return 1.; }`;
  const BEGIN = 'vec3 transformed = position; float viva = mover(transformed, aEl, aOr); vPo = vec4(transformed, aOr); vAo = aAo; vNo = normal;', PROJ = '#include <project_vertex>\nif (viva < .5) gl_Position = vec4(2., 2., 2., 1.);';
  const material = guarda(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9, metalness: 0 }));
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE).replace('#include <begin_vertex>', BEGIN).replace('#include <project_vertex>', PROJ);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vEs; varying vec4 vPo; varying float vAo, vBa; varying vec3 vNo; uniform sampler2D tAlt; uniform float uObra; float aoE = 1.;
      const vec4 gM[${nM}] = vec4[](${gan.join(',')}); const vec4 pM[${nM}] = vec4[](${MATS.map(m => `vec4(${MT[m].slice(1, 5).map(F).join(',')})`).join(',')}); const float eM[${nM}] = float[](${MATS.map(m => F(MT[m][5])).join(',')});
      vec2 nEsc; vec3 tEsc, bEsc; float rEsc, mEsc; ${COMUM}`)
      .replace('#include <color_fragment>', `
        if (vPo.w > vEs.y) discard;
        int m = int(vEs.x + .5); vec4 pm = pM[m]; vec3 nG = normalize(vNo), an = abs(nG); vec2 uv; nEsc = vec2(0.);
        if (an.y > .62) { uv = vec2(vPo.x, -vPo.z); tEsc = vec3(1, 0, 0); bEsc = vec3(0, 0, -1); } else if (an.x > an.z) { float s = sign(nG.x); uv = vec2(-vPo.z * s, vPo.y); tEsc = vec3(0, 0, -s); bEsc = vec3(0, 1, 0); } else { float s = sign(nG.z); uv = vec2(vPo.x * s, vPo.y); tEsc = vec3(s, 0, 0); bEsc = vec3(0, 1, 0); }
        if (abs(vEs.x - ${im('pontalete')}) < .5) uv = uv.yx;
        float dv = length(vViewPosition), perto = 1. - smoothstep(9., 30., dv), lado = step(an.y, .6), px = length(fwidth(uv)) * .7, topo = vEs.w - vPo.y;
        bool concr = abs(vEs.x - ${im('concreto')}) < .5, blo = abs(vEs.x - ${im('bloco')}) < .5 || abs(vEs.x - ${im('bloco14')}) < .5 || abs(vEs.x - ${im('alvenaria')}) < .5, azul = abs(vEs.x - ${im('reboco_azul')}) < .5, velho = abs(vEs.x - ${im('concreto_velho')}) < .5;
        vec3 c = concr || blo || azul || velho ? eMiudo(gM[m], pm.x, pm.y, concr ? .75 : azul ? .5 : 1., uv, nEsc) : eTri(gM[m], pm.x, pm.y, uv, nEsc);
        float mn = enu(uv * .31 + vEs.x), mm = enu(eGira * uv * .87 + 31.);
        if (uFoto < .5) {                                                   // sem imagem: o desenho do material em conta
          if (abs(vEs.x - ${im('forma')}) < .5 || abs(vEs.x - ${im('pontalete')}) < .5) c *= .80 + .40 * eru(vec2(uv.x * 1.5, uv.y * 46.));
          else if (abs(vEs.x - ${im('grama')}) < .5) c *= .62 + .76 * efr(uv * 24.);
          else if (abs(vEs.x - ${im('rachao')}) < .5) { vec2 q = uv / .15 + (eru(uv * 5.) - .5) * .5, b = floor(q); float d1 = 9., d2 = 9., hb = 0.; for (int k = 0; k < 9; k++) { vec2 v = vec2(k % 3 - 1, k / 3 - 1), w = b + v; float h = eh2(w + 3.), d = length(v + vec2(h, eh2(w + 9.)) - fract(q)); if (d < d1) { d2 = d1; d1 = d; hb = h; } else d2 = min(d2, d); } c *= (.65 + .8 * hb) * mix(.30, 1., smoothstep(.02, .22, d2 - d1)); }
          else if (!concr && !blo) c *= 1. + (efr(uv * 5.) - .5) * .16 + (eh2(floor(uv * 160.)) - .5) * .10 * perto;
        }
        if (abs(vEs.x - ${im('rachao')}) < .5) c = mix(gM[m].rgb * cMed[int(gM[m].w + .5)] * .78, c, .62);
        c *= .84 + .32 * mn;
        if (concr) {
          /* concreto de forma: chapas de 1,22 × 2,44 em pé a partir da base; cada chapa tem a sua mancha, o seu tom e os seus furos de tirante */
          c *= .66 + .44 * mm + .26 * mn;
          if (lado > .5) { vec2 g = vec2(uv.x / 1.22 + eh2(vec2(vBa, 3.)), (vPo.y - vBa) / 2.44), q = floor(g), f = fract(g) * vec2(1.22, 2.44), e = min(f, vec2(1.22, 2.44) - f); float h1 = eh2(q + 3.7), h2 = eh2(q + 19.3);
            float man = enu((h1 > .5 ? eGira * uv : uv) * 1.35 + h2 * 53.); c *= (.84 + .30 * h1) * (.74 + .50 * man); c *= mix(vec3(1.), vec3(1.05, 1., .91), smoothstep(.45, .8, man) * h2);
            float bo = min(e.x, e.y); c *= 1. - .16 * exp(-bo * 16.) * (.4 + h2);                                      // a borda da chapa puxa água: mais escura
            float jx = eLin(e.x, .0045, px), jy = eLin(e.y, .0045, px); c *= 1. - .62 * max(jx, jy); c += .055 * eLin(e.x - .014, .006, px) * step(.35, eh2(vec2(q.x + step(.61, f.x), 5.))) * smoothstep(.35, .7, eru(vec2(q.x, vPo.y * 2.3)));   // junta e rebarba de nata
            nEsc.x += (step(.61, f.x) * 2. - 1.) * smoothstep(.02, .0, e.x) * .35 * perto;
            vec2 th = vec2(abs(abs(f.x - .61) - .305), abs(fract((f.y - .305) / .61 + .5) - .5) * .61); float r = length(th), fu = 1. - smoothstep(.017, .017 + px + .003, r), an2 = (1. - smoothstep(.030, .034 + px, r)) * (1. - fu); float k = min(1., .02 / px);
            c = mix(c, c * mix(.30, .55, h2), fu * k); c *= 1. + .20 * an2 * k; c *= 1. - .20 * (1. - smoothstep(.004, .020 + px * .5, abs(abs(f.x - .61) - .305))) * step(.5, eh2(q + floor(f.y / .61) + 41.)) * smoothstep(.61, .05, mod(-(f.y - .305), .61)) * (1. - fu);   // furo, bucha e a ferrugem que desce dele
            float cam = eLin(vPo.y - vBa - 1.30 - .5 * eh2(vec2(vBa, 9.)) - .05 * eru(vec2(uv.x * 1.7, 2.)), .012, px); c *= 1. - .24 * cam;                 // emenda de concretagem
            vec2 bi = floor(uv * 34.); float bh = eh2(bi + 77.); c *= 1. - .45 * step(.93, bh) * (1. - smoothstep(.10, .28, length(fract(uv * 34.) - .5))) * min(1., .012 / px); }
          else c *= 1.06;
        }
        if (blo && lado > .5) {
          /* fiada de 20 cm e bloco de 40, juntas de 1 cm um pouco para dentro; cada bloco com o seu tom */
          vec2 q = vec2(uv.x, vPo.y - vBa) / vec2(.40, .20); q.x += .5 * mod(floor(q.y), 2.); vec2 b = floor(q), d = (.5 - abs(fract(q) - .5)) * vec2(.40, .20); float hb = eh2(b + 5.3), hc = eh2(b + 31.);
          c *= (.89 + .20 * hb) * (.88 + .24 * mm); c *= mix(vec3(1.025, .995, .95), vec3(.98, 1., 1.02), hc); c *= .90 + .20 * eru(uv * 13. + hb * 40.);
          float j = max(eLin(d.y, .0075, px * .8), eLin(d.x, .0070, px * .8)); vec3 ma = gM[m].rgb * cMed[int(gM[m].w + .5)] * .78 * (abs(vEs.x - ${im('bloco14')}) < .5 ? .50 : .42) * (.8 + .5 * eru(uv * 3.)); c = mix(c, ma, min(1., j * 1.25));
          nEsc.y += (step(.5, fract(q.y)) * 2. - 1.) * smoothstep(.022, .003, d.y) * 1.5 * perto; nEsc.x += (step(.5, fract(q.x)) * 2. - 1.) * smoothstep(.020, .003, d.x) * 1.3 * perto;
        }
        if (azul && lado > .5) {
          /* tinta velha: desbota em manchas largas e descasca em poucos lugares, mais no pé e no topo; nada se repete */
          c *= .72 + .56 * mm; c = mix(c, c * vec3(1.35, 1.12, .98) + .012, smoothstep(.50, .80, mn));
          float al = vPo.y - vBa, d1 = enu(uv * 1.15 + 71.) + .30 * (eru(eGira * uv * 9.) - .5), bei = .10 * exp(-al * 3.) + .07 * exp(-topo * 5.); float de = smoothstep(.775, .795, d1 + bei); c = mix(c, vec3(.165, .158, .145) * (.65 + .6 * efr(uv * 6.)), de); c *= 1. - .35 * smoothstep(.735, .775, d1 + bei) * (1. - de);
        }
        if (velho) c *= .62 + .72 * mm;
        if (abs(vEs.x - ${im('tapume')}) < .5 && lado > .5) { float o = sin(uv.x * 42.); nEsc.x += cos(uv.x * 42.) * .55; c *= .90 + .10 * o; }
        if (abs(vEs.x - ${im('cerquite')}) < .5) { vec2 f = abs(fract(uv / .055) - .5); if (dv < 26. && max(f.x, f.y) < .33) discard; }
        if (abs(vEs.x - ${im('podotatil')}) < .5 && an.y > .6) { vec2 d = fract(uv / .05) - .5; float r = length(d); nEsc += d * 3. * smoothstep(.40, .30, r) * perto; c *= .86 + .22 * smoothstep(.36, .22, r); }
        if (lado > .5) {                                                       // chuva que escorre do topo: fios de comprimento e força diferentes
          float s1 = eru(vec2(uv.x * 6.5, 3.7 + vEs.x)), s2 = eru(vec2(uv.x * 19., 8.1)), s3 = eru(vec2(uv.x * 1.1, 5.)), s4 = smoothstep(.42, .72, enu(vec2(uv.x * .37, 8. + vBa))), L = .12 + 2.0 * s3 * s1 * s4; float fio = smoothstep(.42, .80, s1 * .7 + s2 * .42 + (eru(vec2(uv.x * 31., uv.y * .7)) - .5) * .22) * smoothstep(L, L * .15, topo);
          c *= 1. - eM[m] * 1.05 * fio * vec3(.92, 1., 1.06); c *= 1. - eM[m] * .55 * exp(-max(0., topo) * 9.) * (.4 + .6 * s2);
          if (blo || concr) c *= 1. - .42 * smoothstep(.13, .05, topo) * step(-.01, topo) * (.75 + .25 * s2); }                     // sombra da pingadeira
        /* pé sujo: a altura é contada do chão que está ali naquele dia (tAlt), e não da base da peça */
        vec2 qa = vec2(vPo.x + nG.x * .3 - (${F(P.chao.x)}), ${F(P.chao.z)} - vPo.z - nG.z * .3) / ${F(P.chao.passo)} + .5; float pe = vPo.y - texture2D(tAlt, qa / vec2(${F(P.chao.w)}, ${F(P.chao.h)})).r;
        { float al = .10 + .30 * eru(vec2(uv.x * 2.1, 4.)) + .16 * eru(vec2(uv.x * 9., 6.)), b = smoothstep(al, al * .12, pe), go = smoothstep(.62, .70, eru(uv * 26.)) * smoothstep(al * 2.6, al * .5, pe); c = mix(c, (azul ? vec3(.085, .070, .058) : vec3(.150, .100, .072)) * (.65 + .6 * mm), pm.w * lado * min(1., 1.2 * b + .4 * go) * mix(.45, 1., uObra));
          if (blo || concr || velho) c *= 1. - .34 * lado * smoothstep(.36, .08, pe + .14 * (eru(vec2(uv.x * 1.7, 12.)) - .5) + .08 * (eru(uv * 7.) - .5)); }     // os 30 cm de baixo puxam água
        aoE = mix(vAo, .50 + .50 * vAo, uObra);                                 // a sombra do ambiente foi medida com tudo reaterrado; em obra a fundação está à vista
        diffuseColor.rgb = c; rEsc = clamp(.98 - pm.z * .75, .28, 1.); mEsc = pm.z > .7 ? .65 : 0.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rEsc;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mEsc;')
      .replace('#include <normal_fragment_maps>', '{ vec3 n = normalize(tEsc * nEsc.x + bEsc * nEsc.y + normalize(vNo)); normal = normalize((viewMatrix * vec4(n, 0.)).xyz) * faceDirection; }')
      .replace('#include <aomap_fragment>', SOMBRA('aoE'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.42, .19, .02) * vEs.z;');
  };
  material.customProgramCacheKey = () => 'escola-4';
  const fundo = guarda(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
  fundo.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE).replace('#include <begin_vertex>', BEGIN).replace('#include <project_vertex>', PROJ); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vEs; varying vec4 vPo;').replace('#include <map_fragment>', `if (vPo.w > vEs.y || abs(vEs.x - ${im('cerquite')}) < .5) discard;`); };
  fundo.customProgramCacheKey = () => 'escola-fundo';

  const pecas = [];
  function malha(M, nome) {
    const g = guarda(new THREE.BufferGeometry()), n = new Int8Array(M.nv * 3), N = new Int8Array(M.n.buffer, M.n.byteOffset, M.n.length), o = new Uint16Array(M.nv);
    for (let i = 0; i < M.nv; i++) { for (let c = 0; c < 3; c++) n[i * 3 + c] = N[c * M.nv + i]; o[i] = M.o0[i] | M.o1[i] << 8; }
    g.setAttribute('position', new THREE.BufferAttribute(M.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('aEl', new THREE.BufferAttribute(M.el, 1)); g.setAttribute('aOr', new THREE.BufferAttribute(o, 1, true)); g.setAttribute('aAo', new THREE.BufferAttribute(M.ao, 1, true)); g.setIndex(new THREE.BufferAttribute(M.i.slice(), 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material); m.userData.dentro = porPeca(M); m.name = nome; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = fundo; grupo.add(m); pecas.push(m); return m;
  }
  malha(P.malha, 'escola_pronta');
  /* O QUE NÃO APARECE NÃO VAI PARA A PLACA: os triângulos ficam em ordem de peça (os da malha já vêm assim) e o índice leva só as que
     existem no dia; de cada uma, o que ficou debaixo da terra pronta sai enquanto há terra em cima. Com a seção cortada vai tudo. */
  function porPeca(M) { const L = []; for (let i = 0; i < M.i.length; i += 3) { const k = M.el[M.i[i]]; if (!L.length || L.at(-1).k !== k) L.push({ k, a: i, b: i }); L.at(-1).b = i + 3; } return { L, I: M.i, P: M.p, ch: '' }; }
  function enterra(D) {   // uma vez, com o chão da obra pronta: cada peça fica com a parte à vista na frente e a enterrada atrás
    const { L, I, P } = D, q = new Float32Array(3), so = (a, b, c) => { const n = Math.min(12, Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 2] - P[c + 2]), Math.hypot(P[b] - P[c], P[b + 2] - P[c + 2])) / .3) || 1);
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { for (let j = 0; j < 3; j++) q[j] = (P[a + j] * (n - u - v) + P[b + j] * u + P[c + j] * v) / n; if (!sob(q[0], q[1], q[2], altFim)) return false; } return true; };
    for (const e of L) { const f = [], d = []; for (let i = e.a; i < e.b; i += 3) (so(I[i] * 3, I[i + 1] * 3, I[i + 2] * 3) ? d : f).push(I[i], I[i + 1], I[i + 2]); I.set(f, e.a); I.set(d, e.m = e.a + f.length); const T = [...new Set(d)], p = Math.max(1, Math.ceil(T.length / 60)); e.prova = T.filter((_, i) => i % p === 0).map(i => i * 3); }
  }
  const sob = (x, y, z, A = alt) => { const c = Math.floor((x - T.x) / T.passo), r = Math.floor((T.z - z) / T.passo), i = r * W + c; return c >= 0 && r >= 0 && c < W - 1 && r < T.h - 1 && Q[i] && y < Math.min(A[i], A[i + 1], A[i + W], A[i + W + 1]) - .03; };
  let inteira = false, altFim = null;
  function recorta() {
    for (const m of pecas) { const D = m.userData.dentro; if (!D.feito) { D.feito = true; enterra(D); }
      const usa = D.L.map(e => { const on = aE[e.k * 4], of = aE[e.k * 4 + 1]; return !(on > 0) || of >= 1 ? 0 : inteira || e.m === e.b || !e.prova.every(i => sob(D.P[i], D.P[i + 1], D.P[i + 2])) ? 2 : 1; }), ch = usa.join(''); if (ch === D.ch) continue; D.ch = ch;
      const ix = m.geometry.index; let n = 0; D.L.forEach((e, k) => { if (!usa[k]) return; const s = D.I.subarray(e.a, usa[k] === 1 ? e.m : e.b); ix.array.set(s, n); n += s.length; }); ix.needsUpdate = true; m.geometry.setDrawRange(0, n); m.visible = n > 0; }
  }

  /* ---------- o chão: só a área que a obra da escola mexe ---------- */
  const T = { ...P.chao, h2: Float32Array.from(P.chao.h2) }, W = T.w, NC = W * T.h, alt = new Float32Array(NC), pesos = new Uint8Array(NC * 4), solta = new Float32Array(NC * 2), X = new Float32Array(NC);
  const quadro = i => i % W < W - 1 && (i / W | 0) < T.h - 1;
  /* A PISTA É A DE PROJETO, SEMPRE. O chão antigo está até 3 m acima dela: onde ele encosta, entra o corte (2 na vertical para 1
     na horizontal), que nasce exatamente na beira da pista — a coluna da grade mais próxima é levada até a linha dela, e a borda
     sai reta em vez de dentada. Isto é só o encosto do terreno; as cotas da escavação e dos muros são as do 4D. */
  const beira = new Int32Array(T.h), zona = Uint8Array.from(T.zona), fp = new Uint8Array(NC), H0 = Float32Array.from(T.h0), H1 = Float32Array.from(T.h1), HP = new Float32Array(NC), CA = Uint8Array.from(T.ca);
  for (let i = 0; i < NC; i++) X[i] = T.x + (i % W) * T.passo;
  for (let r = 0; r < T.h; r++) { const o = r * W, b = Math.round((T.borda[r] - T.x) / T.passo); beira[r] = b; let c = 0; while (c < W && !(T.zona[o + c] && c >= b)) c++;
    if (b > 0 && b < W - 1) { X[o + b] = T.borda[r]; if (c < W && c > b && c - b <= 5) for (let k = b; k < c; k++) { zona[o + k] = 1; CA[o + k] = T.ca[o + c]; } }   // da guia até a zona faltam centímetros: sem isto sobra uma lasca de guia
    for (let k = 0, u = 0; k < W; k++) { const f = T.fa[o + k]; if (f >= 7 && f <= 9) u = f; fp[o + k] = f >= 7 && f <= 9 ? f : u; } }
  /* a mureta do pátio de veículos corre na linha da máscara: o nó da borda desce para a cota do pátio, senão a rampa do quadro
     (25 cm) atravessa o bloco em triângulo. Fica escondido dentro da mureta; quem faz a subida é a face do encosto */
  const mureta = new Uint8Array(NC), vizM = new Int32Array(NC);
  for (let r = 1; r < T.h - 1; r++) for (let c = 1; c < W - 1; c++) { const i = r * W + c; if (T.cobre[i]) continue; let m = -1, n = 0; for (const d of [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W]) { const j = i + d; if (T.zona[j] && T.fa[j] === 9 && !T.cobre[j] && T.h2[i] - T.h2[j] > .4) { n++; if (m < 0 || T.h2[j] < T.h2[m]) m = j; } } if (m >= 0 && (!T.zona[i] || T.fa[i] === 9 && n > 3)) mureta[i] = 1, vizM[i] = m; }
  for (let i = 0; i < NC; i++) if (mureta[i]) { const m = vizM[i]; T.h2[i] = T.h2[m]; H1[i] = H1[m]; CA[i] = T.ca[m]; }
  const rua = i => X[i] < T.borda[i / W | 0] + .01 && (T.cobre[i] & 2 || i % W === beira[i / W | 0]), fixo = i => rua(i) || (T.cobre[i] && !zona[i]), solo1 = i => T.cobre[i] ? T.piso[i] : NaN;
  const nivelRua = new Float32Array(T.h); for (let r = 0; r < T.h; r++) { let v = NaN; for (let c = Math.min(W - 1, beira[r]); c >= 0 && Number.isNaN(v); c--) if (T.cobre[r * W + c] & 2) v = T.piso[r * W + c]; nivelRua[r] = v; }
  { const src = new Int32Array(NC).fill(-1), D = new Float32Array(NC).fill(1e9), d2 = (i, j) => Math.hypot(X[i] - X[j], ((i / W | 0) - (j / W | 0)) * T.passo), tenta = (i, j) => { if (src[j] >= 0) { const d = d2(i, src[j]); if (d < D[i]) { D[i] = d; src[i] = src[j]; } } };
    for (let i = 0; i < NC; i++) if (fixo(i)) { src[i] = i; D[i] = 0; }
    for (let r = 0; r < T.h; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (c) tenta(i, i - 1); if (r) { tenta(i, i - W); if (c) tenta(i, i - W - 1); if (c < W - 1) tenta(i, i - W + 1); } }
    for (let r = T.h - 1; r >= 0; r--) for (let c = W - 1; c >= 0; c--) { const i = r * W + c; if (c < W - 1) tenta(i, i + 1); if (r < T.h - 1) { tenta(i, i + W); if (c) tenta(i, i + W - 1); if (c < W - 1) tenta(i, i + W + 1); } }
    const cota = i => rua(i) ? (T.cobre[i] & 2 ? T.piso[i] : nivelRua[i / W | 0]) : T.piso[i];
    for (let i = 0; i < NC; i++) { const r = i / W | 0, na = i % W === beira[r];
      if (fixo(i)) { const y = cota(i) - (na ? .012 : .06); H0[i] = H1[i] = HP[i] = y; T.h2[i] = na ? y : Math.min(T.h2[i], y); continue; }
      HP[i] = T.cobre[i] ? T.piso[i] - .008 : T.h2[i] + .14; if (!zona[i]) { continue; }
      const teto = src[i] >= 0 ? cota(src[i]) + 2 * D[i] : 1e9; H0[i] = Math.min(H0[i], teto);
      if (T.cobre[i] || (!T.cobre[i] && (T.fa[i] === 7 || T.fa[i] === 8) && src[i] >= 0 && D[i] < 4)) { const L = T.cobre[i] ? T.piso[i] : T.h2[i]; H1[i] = Math.min(H1[i], teto, L - .16); } else H1[i] = Math.min(H1[i], teto);
      if (!T.cobre[i] && (T.fa[i] === 7 || T.fa[i] === 8)) { let v = NaN; for (let k = 1; k < 9 && Number.isNaN(v); k++) v = solo1(i - k); if (Math.abs(HP[i] - v) < .3) HP[i] = v - .004; } }   // encosta no passeio do app sem degrau
    /* a face do corte não é um plano: barriga e bocado de concha, só para dentro do barranco */
    const E = Float32Array.from(H1); for (let i = W + 1; i < NC - W - 1; i++) if (CA[i] && zona[i] && !fixo(i) && !T.cobre[i]) { const g = Math.hypot(E[i + 1] - E[i - 1], E[i + W] - E[i - W]) / (2 * T.passo), x = X[i], z = (i / W | 0) * T.passo; const s = Math.sin(x * 5.1 + Math.sin(z * 1.7) * 2) * Math.sin(z * 5.7 + 1.3 * Math.sin(x * 2.3)); H1[i] -= Math.min(1, g) * Math.min(1, Math.max(0, H0[i] - E[i])) * (.05 + .05 * s); }
  }
  const CORTE = CA;
  const lo = {}, hi = {}; for (const f of [5, 6]) { lo[f] = new Float32Array(T.h).fill(1e9); hi[f] = new Float32Array(T.h).fill(-1e9); for (let i = 0; i < NC; i++) if (T.fa[i] === f && CA[i] && T.h2[i] > H1[i]) { const r = i / W | 0; for (let k = Math.max(0, r - 6); k <= Math.min(T.h - 1, r + 6); k++) { lo[f][k] = Math.min(lo[f][k], H1[i]); hi[f][k] = Math.max(hi[f][k], T.h2[i]); } } }
  const chaoG = guarda(new THREE.BufferGeometry()), pos = new Float32Array(NC * 3); for (let i = 0; i < NC; i++) { pos[i * 3] = X[i]; pos[i * 3 + 2] = T.z - (i / W | 0) * T.passo; }
  const dentro = i => zona[i] | zona[i + 1] | zona[i + W] | zona[i + W + 1], naRua = i => [i + 1, i + W + 1].every(j => rua(j) && j % W < beira[j / W | 0]), Q = new Uint8Array(NC); { const I = []; for (let i = 0; i < NC; i++) if (quadro(i) && dentro(i)) { Q[i] = 1; if (naRua(i)) continue; const a = i, b = i + 1, c = i + W, d = c + 1; I.push(a, b, c, b, d, c); } chaoG.setIndex(I); }
  const iTodo = chaoG.index; let iPronto = null;
  chaoG.setAttribute('aF', new THREE.BufferAttribute(new Uint8Array(NC), 1)); chaoG.setAttribute('position', new THREE.BufferAttribute(pos, 3)); chaoG.setAttribute('aS', new THREE.BufferAttribute(pesos, 4, true)); chaoG.setAttribute('aH', new THREE.BufferAttribute(solta, 2));
  // onde este chão manda, o terreno do modelo e o do entorno não desenham (máscara lida no fragmento)
  const imagem = (d, f) => { const x = guarda(new THREE.DataTexture(d, W, T.h, THREE.RedFormat, THREE.UnsignedByteType)); x.unpackAlignment = 1; x.minFilter = x.magFilter = f; x.needsUpdate = true; return x; };
  const tMasc = imagem(Q.map(v => v * 255), THREE.NearestFilter);
  // e onde o passeio daquele dia ainda não foi feito, o passeio pronto do modelo também não (um valor por ponto da grade, lido com interpolação: a borda sai reta)
  const semPasseio = new Uint8Array(NC), tPas = imagem(semPasseio, THREE.LinearFilter);
  /* o que é da calçada antiga e cairia em cima da pista de projeto: encosta na beira dela, ou some se estava inteiro lá */
  const naPista = new Set();
  function foraDaPista(M) {
    const n = new Map(), alvo = new Set(J.elems.map((e, k) => /^(MURETA_EX_N1|MURETA_EX_N2|MURETA_GRAF|LIXEIRA|RAMPA_EX|RAMPA_EX_PAR|CORR_EX|ESC_EX)$/.test(e.id) ? k : -1));
    for (let i = 0; i < M.nv; i++) { const k = M.el[i]; if (!alvo.has(k)) continue; const r = Math.max(0, Math.min(T.h - 1, Math.round((T.z - M.p[i * 3 + 2]) / T.passo))), x = T.borda[r] + .02, q = n.get(k) || [0, 0]; q[0]++; if (M.p[i * 3] < x) { M.p[i * 3] = x; q[1]++; } n.set(k, q); }
    for (const [k, [a, b]] of n) if (b > a * .8) naPista.add(k);
    /* o cerquite foi posto no chão antigo: aqui ele desce (ou sobe) até o piso que está de fato embaixo dele */
    const cerca = new Set(J.elems.map((e, k) => /^CERQ_/.test(e.id) ? k : -1)), dif = i => (T.cobre[i] ? T.piso[i] : H0[i]) - T.h0[i];
    for (let i = 0; i < M.nv; i++) { if (!cerca.has(M.el[i])) continue; const x = lim((M.p[i * 3] - T.x) / T.passo, 0, W - 1.01), z = lim((T.z - M.p[i * 3 + 2]) / T.passo, 0, T.h - 1.01), c = x | 0, r = z | 0, u = x - c, v = z - r, o = r * W + c; M.p[i * 3 + 1] += (dif(o) * (1 - u) + dif(o + 1) * u) * (1 - v) + (dif(o + W) * (1 - u) + dif(o + W + 1) * u) * v; }
  }
  const mChao = guarda(new THREE.MeshStandardMaterial({ roughness: .97, side: THREE.DoubleSide })), solo = (c, a) => `vec4(${a.map((v, i) => F(v / J.tex[c][i])).join(',')},${CAM.indexOf(c)}.)`;
  mChao.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; attribute vec2 aH; attribute float aF; varying float vF; varying vec4 vS; varying vec2 vH; varying vec3 vPo, vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS; vH = aH; vF = aF; vPo = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF; varying vec4 vS; varying vec2 vH; varying vec3 vPo, vNo; uniform float uObra; vec2 nEsc; float aoC = 1.;\n' + COMUM).replace('#include <color_fragment>', `
        if (vF > .01 && vF > .02 + .55 * enu(vPo.xz * 1.1 + 7.) + .45 * enu(vPo.xz * 4.7) + .50 * (eru(vPo.xz * 19.) - .5) + .25 * (eru(vPo.xz * 47.) - .5)) discard;                 // franja
        vec3 N = normalize(vNo), an = abs(N); bool xz = an.x > an.z; vec2 uv = an.y > .72 ? vec2(vPo.x, -vPo.z) : xz ? vec2(vPo.z, vPo.y) : vPo.xy, na, nb, nc; float r = efr(vPo.xz * 1.3), rb = efr(vPo.xz * 6.), g1 = enu(vPo.xz * .37 + 5.), px = length(fwidth(vPo)) * .7;
        float prof = vH.x - vPo.y, u = xz ? vPo.z : vPo.x, face = 1. - smoothstep(.66, .93, an.y), dv = length(vViewPosition);
        vec3 gr = eTri(${solo('grama', SOLO.grama)}, 1.6, 1.4, uv, na), at = eMiudo(${solo('aterro', SOLO.aterro)}, 2.2, 1.3, .8, uv, nc);
        if (uFoto < .5) gr *= .62 + .76 * efr(uv * 22.);
        gr *= mix(vec3(.80, .90, .85), vec3(1.25, 1.12, 1.), r);
        /* o CORTE: terra preta com raiz em cima, argila vermelha, e embaixo o solo de alteração mosqueado; as divisas ondulam ao longo da face */
        vec3 co = eMiudo(${solo('corte', SOLO.corte)}, 2.4, .35, .38, uv, nb);
        float pf = prof + (eru(vPo.xz * .55 + 3.) - .5) * .55 + (eru(vPo.xz * 2.3 + 9.) - .5) * .16 + (enu(vec2(u, vPo.y) * 3.1) - .5) * .12;
        vec3 ca = vec3(.196, .116, .082), cb = mix(vec3(.258, .150, .090), vec3(.208, .112, .076), smoothstep(.4, .6, enu(vec2(u, vPo.y) * 1.9))), cc = mix(vec3(.256, .166, .116), vec3(.216, .124, .086), smoothstep(.30, .70, enu(vec2(u * .55, vPo.y * 1.7) + 9.) * .75 + enu(vec2(u, vPo.y) * 4.3) * .25));
        vec3 st = mix(mix(ca * .72, vec3(.066, .040, .026), smoothstep(.15, .6, face)), ca, smoothstep(.24, .36, pf)); st = mix(st, cb, smoothstep(1.15, 1.40, pf)); st = mix(st, cc, smoothstep(2.35, 2.65, pf));
        st *= 1. - .34 * eLin(pf - 1.27, .035, px) - .28 * eLin(pf - 2.5, .03, px);
        st = mix(mix(ca, cc, smoothstep(1.2, 2.6, prof)), st, smoothstep(.05, .5, face));
        /* três terras em mancha grande: a vermelha, a ocre e a cinza úmida; nenhuma pura */
        { vec2 qg = (face > .5 ? vec2(u, vPo.y * 1.4) : vPo.xz) * .23; float to = enu(qg + 13.), cz = enu(eGira * qg * 1.3 + 41.); st = mix(st, vec3(.262, .182, .112), smoothstep(.50, .68, to) * .62); st = mix(st, vec3(.150, .118, .092), smoothstep(.52, .70, cz) * .60); st *= .82 + .36 * enu(qg * 3.7 + 5.); }
        { float to = smoothstep(.62, .74, eru(vec2(u, vPo.y) * 9.) * .6 + eru(vec2(u, vPo.y) * 23.) * .4) * face; st *= 1. - .35 * to; float ra = smoothstep(.10, .03, abs(eru(vec2(vPo.x * 9.3 + vPo.z * 7.1, vPo.y * 1.6)) - .5)) * smoothstep(.45, .05, prof) * face; st = mix(st, vec3(.115, .085, .055), ra * .55); }     // torrão e raiz
        co *= st / vec3(.262, .096, .056);
        /* marcas da concha: puxadas de 90 cm de largura com cinco dentes, cada uma com o seu começo, a sua força e o seu desvio */
        { float bx = floor(u / .92 + .25 * eru(vec2(vPo.y * .8, 2.))), h = eh2(vec2(bx, 4.)), by = floor(vPo.y / 1.15 + h * 7.), h2 = eh2(vec2(bx, by)), ly = fract(vPo.y / 1.15 + h * 7.), lx = fract(u / .92 + .25 * eru(vec2(vPo.y * .8, 2.)));
          float w = (lx + (ly - .5) * (h2 - .5) * 1.10 + (h - .5) * .5) * 5., k = abs(fract(w) - .5) * 2., vivo = smoothstep(.35, .75, face) * smoothstep(.10, .40, prof) * smoothstep(.45, 1., h2) * (.4 + .6 * h) * (1. - smoothstep(.25, .8, fwidth(u) * 5.5)) * (.45 + .55 * smoothstep(.30, .55, eru(vec2(u * 2.7, vPo.y * 3.3))));
          float sul = smoothstep(.35, .95, k); co *= 1. - .40 * sul * vivo; co *= 1. + .12 * smoothstep(.45, .05, k) * vivo; nb.x += (step(.5, fract(w)) * 2. - 1.) * .5 * smoothstep(.2, .8, k) * vivo;
          co *= 1. - .14 * vivo * (1. - smoothstep(.0, .20, ly)); co *= 1. - .16 * vivo * (1. - smoothstep(.0, .08, min(lx, 1. - lx))); co *= mix(1., (.88 + .20 * h2) * (.62 + .76 * enu(vec2(u * .45, vPo.y * .8) + 17.)), face); }
        /* o fundo: rasto de esteira, terra solta e umidade no pé */
        { float cx = vPo.x + .55 * sin(vPo.z * .21) + .3 * sin(vPo.z * .47 + 2.), b = abs(fract(cx / 2.7) - .5) * 2.7, faixa = smoothstep(.62, .68, b) * smoothstep(1.12, 1.06, b) * smoothstep(.38, .56, eru(vPo.xz * .5 + 3.)), ge = eru(vPo.xz * vec2(3.1, 1.7) + 11.), sp = fract(vPo.z / .21 + .15 * sin(cx * 9.) + .9 * eru(vPo.xz * .8)), pl = (1. - face) * smoothstep(.15, .5, prof) * (1. - smoothstep(.25, .8, fwidth(vPo.z) * 5.)) * smoothstep(.38, .62, ge);
          co *= 1. - .27 * pl * faixa * smoothstep(.50, .70, sp) * (1. - smoothstep(.9, 1., sp)); co *= 1. - .20 * pl * faixa; nb.y += pl * faixa * (smoothstep(.5, .6, sp) - smoothstep(.6, .8, sp)) * .6;
          co *= mix(vec3(1.), vec3(1.04, 1., .95) * (.62 + .76 * g1) * (.78 + .44 * enu(vPo.xz * 1.7 + 3.)), 1. - face * .6); co = mix(co, co * vec3(.66, .56, .50), smoothstep(.56, .66, enu(vPo.xz * .55 + 40.)) * (1. - face)); vec2 t = vPo.xz * 7., tb = floor(t); float to = eh2(tb), bo = smoothstep(.40, .22, length(fract(t) - .5 + (vec2(eh2(tb + 3.), eh2(tb + 8.)) - .5) * .5)) * step(.80 - .35 * vH.y, to) * (1. - smoothstep(.2, .7, fwidth(t.x) + fwidth(t.y))); co *= 1. + bo * (1. - face) * .35 * (to * 2. - 1.1); }
        co *= .86 + .28 * r; co *= 1. - .30 * smoothstep(.2, 1., vH.y) * (1. - face);
        /* reaterro: camadas de 30 cm, a de cima ainda marcada pelo rolo */
        at *= .80 + .40 * r; at *= mix(1., .84 + .22 * eh2(vec2(floor(vPo.y / ${F(.30)} + .15 * eru(vec2(u, 3.))), 2.)), face); at *= 1. - .30 * face * eLin(fract(vPo.y / ${F(.30)} + .15 * eru(vec2(u, 3.))) * .3 - .02, .018, px); at *= mix(.90 + .20 * smoothstep(.35, .65, eru(vec2(vPo.x * .9, vPo.z * .12))), 1., face);
        float kp = smoothstep(.45, .55, vS.x), kb = smoothstep(.45, .55, vS.y), kc = smoothstep(.02, .10, prof + (rb - .5) * .10), ka = smoothstep(.35, .65, vS.z + (rb - .5) * .5), kg = smoothstep(.30, .62, vS.w + (rb - .5) * .55);
        vec3 c = mix(gr * vec3(1.05, .96, .9), co, kc); nEsc = mix(na, nb, kc); c = mix(c, at, ka); nEsc = mix(nEsc, nc, ka); if (vF < -.5) kg = max(kg, (1. - uObra) * smoothstep(.95, .55, prof * .8 + .5 * rb)); if (vF > .01) gr *= mix(vec3(1.), vec3(.80, .76, .86), smoothstep(.0, .8, vF));
        c = mix(c, gr, kg); nEsc = mix(nEsc, na, kg);
        if (kb > 0.) { vec2 nr; vec3 cr = eTri(${solo('rachao', [.33, .32, .30])}, .55, .9, vec2(vPo.x, -vPo.z), nr); if (uFoto < .5) cr *= .7 + .6 * eh2(floor(vPo.xz * 28.)); c = mix(c, cr * (.8 + .4 * r), kb); nEsc = mix(nEsc, nr, kb); }
        if (kp > 0.) { vec2 np; vec3 cp = eTri(${solo('piso', MT.piso[6])}, 1.8, 1.2, vec2(vPo.x, -vPo.z), np); c = mix(c, cp * (.88 + .24 * r), kp); nEsc = mix(nEsc, np, kp); }
        aoC = 1. - .45 * vH.y * (1. - kp); diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', '{ vec3 g = normalize(vNo), tx = xz ? vec3(0., 0., 1.) : vec3(1., 0., 0.); if (an.y > .72) tx = vec3(1., 0., 0.); tx = normalize(tx - g * dot(tx, g)); vec3 tz = cross(tx, g); if (an.y > .72 ? tz.z > 0. : tz.y < 0.) tz = -tz; normal = normalize((viewMatrix * vec4(normalize(g + tx * nEsc.x + tz * nEsc.y), 0.)).xyz); }')
      .replace('#include <aomap_fragment>', SOMBRA('aoC', '1.9')); };
  mChao.customProgramCacheKey = () => 'escola-chao-4';
  const chao = new THREE.Mesh(chaoG, mChao); chao.name = 'escola_chao'; chao.receiveShadow = true; chao.castShadow = true; grupo.add(chao);
  /* o chão medido do entorno fica mais alto (ou mais baixo) que o do projeto: na borda, o barranco que fecha o degrau. Cotas do entorno em
     `encosto`, medidas por ferramentas/modelo3d-encosto.mjs */
  if (J.encosto) {
    const Y = new Map(J.encosto.i.map((i, k) => [i, J.encosto.y[k] / 100])), q = (x, r) => x >= 0 && r >= 0 && x < W && r < T.h && Q[r * W + x] ? 1 : 0, no = new Map(), L = [], rz = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); }, on = (x, z) => .5 + .25 * Math.sin(x * 2.9 + 1.7 * Math.sin(z * 1.3)) + .25 * Math.sin(z * 3.7 + 1.3 * Math.sin(x * 2.1));
    // ponto da borda que ficou sem medida (canto, folga entre malhas): a média dos vizinhos medidos. Sem isto a face não nascia ali e sobrava um buraco preto
    const cotaFora = i => { if (Y.has(i)) return Y.get(i); if (T.cobre[i]) return null; for (let d = 1; d <= 8; d++) { let s = 0, n = 0; for (let r = -d; r <= d; r++) for (let c = -d; c <= d; c++) { const v = Y.get(i + r * W + c); if (v !== undefined) { s += v; n++; } } if (n) return s / n; } return null; };
    const ponto = i => { if (!no.has(i)) no.set(i, { i, x: X[i], z: T.z - (i / W | 0) * T.passo, y: cotaFora(i), f: T.cobre[i] ? T.piso[i] : T.h2[i], nx: 0, nz: 0 }); return no.get(i); };
    const lado = (a, b, nx, nz) => { const A = ponto(a), B = ponto(b); for (const e of [A, B]) { e.nx += nx; e.nz += nz; } L.push([A, B, nx, nz]); };   // n: para dentro do chão da escola
    for (let r = 0; r <= T.h - 1; r++) for (let x = 0; x < W; x++) { const i = r * W + x; if (r < T.h - 1 && q(x, r) !== q(x - 1, r)) lado(i, i + W, q(x, r) ? 1 : -1, 0); if (x < W - 1 && q(x, r) !== q(x, r - 1)) lado(i, i + 1, 0, q(x, r) ? -1 : 1); }
    const p = [], c = [], n = [], h = [], fr = [], um = (v, N, S, H, F2) => { p.push(...v); n.push(...N); c.push(...S); h.push(...H); fr.push(F2); }, quad = (A, B, C, D) => { for (const v of [A, B, C, B, D, C]) um(...v); };
    for (const e of no.values()) { const l = Math.hypot(e.nx, e.nz) || 1; e.nx /= l; e.nz /= l; e.o = on(e.x, e.z); if (e.y == null) continue; e.b = Math.min(e.f, e.y, H0[e.i], H1[e.i]); e.t = Math.max(e.f, e.y); e.s = e.y > e.f ? 1 : -1; e.h = e.t - Math.min(e.f, e.y, H0[e.i]);
      const j = e.i + 2 * Math.round(e.nx) - 2 * W * Math.round(e.nz), d = .5 * Math.hypot(Math.round(e.nx), Math.round(e.nz)) || .5, k = j >= 0 && j < NC && !T.cobre[j] ? lim((T.h2[j] - e.f) / d, -.8, .8) : 0, v = Math.hypot(1, k); e.ini = mureta[e.i] ? .02 : -.10; e.nf = [-e.nx * k / v, 1 / v, -e.nz * k / v]; }   // a franja começa com a luz do gramado dela; na linha da mureta ela nasce do lado de fora
    /* a face é barranco: cai para o lado mais baixo (um palmo e meio de recuo por metro, com barriga), com terra cortada na frente e a grama pendendo em cima */
    const tira = (e, k) => { const v = [0, .3, .68, 1][k], alt = e.t + .012 - e.b, rec = mureta[e.i] ? -.10 : Math.min(.55, .42 * Math.min(1.3, e.h)) * v * (.75 + .5 * e.o) + (k && k < 3 ? .10 * (rz(e.x + k, e.z) - .5) * Math.min(1, e.h * 2) : 0) - (k ? 0 : .02), y = e.t + .012 - Math.max(e.h, .05) * v - (k === 3 ? Math.max(0, alt - e.h) + .05 : 0); return [[e.x + e.nx * e.s * rec, y, e.z + e.nz * e.s * rec], [e.nx * e.s * .92, .34, e.nz * e.s * .92], [0, 0, 0, 0], [e.t + .012, .20], -1]; };
    /* e a franja: a grama passa da linha da máscara, em língua irregular, por cima do chão vizinho */
    const franja = (e, k, S) => { const d = k * (.60 + .55 * e.o) + e.ini; return [[e.x - e.nx * d, e.y + .022 + .012 * k, e.z - e.nz * d], k ? [0, 1, 0] : e.nf, S, [e.y + .1, 0], k ? 1 : .02]; };
    for (const [A, B] of L) { if (A.y == null || B.y == null) continue;
      if (A.h > .06 || B.h > .06) for (let k = 0; k < 3; k++) quad(tira(A, k), tira(B, k), tira(A, k + 1), tira(B, k + 1));
      if (!T.cobre[A.i] && !T.cobre[B.i] && ![5, 6].includes(CA[A.i])) quad(franja(A, 0, [0, 0, 0, 255]), franja(B, 0, [0, 0, 0, 255]), franja(A, 1, [0, 0, 0, 255]), franja(B, 1, [0, 0, 0, 255])); }
    if (p.length) { const g = guarda(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(c), 4, true)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fr, 1));
      const m = new THREE.Mesh(g, mChao); m.name = 'escola_encosto'; m.receiveShadow = true; grupo.add(m); } }
  /* com a obra pronta, o chão plano não precisa de um quadro a cada 25 cm: blocos que são um plano só (2 mm) e do mesmo piso viram um quadro */
  function chaoEnxuto() {
    const I = [], leva = new Uint8Array(NC); for (let k = 0; k < iTodo.count; k += 6) leva[iTodo.array[k]] = 1;
    const plano = (c0, r0, n) => { const o = r0 * W + c0, A = alt[o], B = alt[o + n], C = alt[o + n * W], D = alt[o + n * W + n], S = [0, 1, 2, 3].map(j => pesos[o * 4 + j]), h = [o, o + n, o + n * W, o + n * W + n].map(i => solta[i * 2]);
      for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) { const i = o + r * W + c, u = c / n, v = r / n, bi = (a, b, d, e) => u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v); if (r < n && c < n && !leva[i]) return false;
        if (Math.abs(bi(A, B, C, D) - alt[i]) > .002 || Math.abs(bi(...h) - solta[i * 2]) > .05 || solta[i * 2 + 1] > .06 || S.some((s, j) => pesos[i * 4 + j] !== s) || Math.abs(X[i] - (X[o] + (X[o + n] - X[o]) * u)) > .002) return false; } return true; };
    for (const n of [8, 4, 2, 1]) for (let r = 0; r + n < T.h; r += n) for (let c = 0; c + n < W; c += n) { const o = r * W + c; if (!leva[o] || n > 1 && !plano(c, r, n)) continue; I.push(o, o + n, o + n * W, o + n, o + n * W + n, o + n * W); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) leva[o + y * W + x] = 0; }
    return new THREE.BufferAttribute(new Uint32Array(I), 1);
  }
  const viz = new Int32Array(NC).fill(-1); for (let i = W; i < NC - W; i++) if (!T.cobre[i]) viz[i] = [i - 1, i - W, i - W - 1, i + 1, i + W, i - 2].find(j => T.cobre[j]) ?? -1;
  const WD = .35, CAPA = .30, meia = THREE.DataUtils.toHalfFloat;
  function terra() {
    const Pj = J.janelas.map(janela), pg = { 5: t == null ? 1 : lim(t - pl.B.A29.ef), 6: Math.min(Pj[11], t == null ? 1 : lim(t - pl.B.A28.ef)) };   // a grama não é atividade própria do cronograma: só depois do bloco daquele muro
    for (let i = 0; i < NC; i++) {
      const ph = T.ph[i] / 255 * (1 - WD), ca = CA[i], fa = T.fa[i], r = i / W | 0; let y = H0[i], ate = 0, gra = 0, pis = 0, bri = 0, sem = 0;
      if (ca) y += (H1[i] - y) * lim((Pj[ca] - ph) / WD);
      if (fixo(i)) { y = H1[i]; if (!(T.cobre[i] & 2)) pis = 1; }                                                 // pista, ou passeio que esta obra não toca
      else if (T.cobre[i] && zona[i]) {                                       // a faixa do passeio: terra, base de brita, piso — e, pronto, o passeio do modelo do app volta (a grade fica 6 cm por baixo)
        const p = t == null ? 1 : lim((Pj[fp[i] || 7] - ph) / WD); if (p >= 1) { y = T.h2[i]; pis = 1; } else { sem = 1; if (p > 0) { y += (HP[i] - .09 - y) * lim(p / .45); bri = p > .30 ? 1 : 0; if (p > .6) { y = HP[i]; pis = 1; } } }
      } else if (fa) { const p = lim((Pj[fa] - ph) / WD), h2 = T.h2[i]; if ((fa === 5 || fa === 6) && ca && h2 >= H1[i]) { if (p > 0) { const b = lo[fa][r], q = (hi[fa][r] - b) * p / CAPA, k = Math.floor(q); y = p >= 1 ? h2 : Math.max(y, Math.min(h2, b + (k + sua(lim((q - k) / .3))) * CAPA)); ate = 1; } }
        else { const f = (fa === 7 || fa === 8) && zona[i] ? HP[i] : h2; y += (f - y) * p; if (p > .5) pis = 1; else if (p > .2 && fa < 9) bri = 1; } if ((fa === 5 || fa === 6) && pg[fa] > 0 && p >= 1) gra = ph / (1 - WD) < pg[fa] * 1.02 ? 1 : 0; }
      if (t == null && !fa && ca) { y = T.h2[i]; ate = 1; }
      if (i % W <= beira[r] && i % W > beira[r] - 3) sem = t == null ? 0 : semPasseioDaLinha(r, Pj);
      if (i % W === beira[r]) pis = sem ? 0 : 1;
      alt[i] = y; pos[i * 3 + 1] = y; pesos[i * 4] = pis * 255; pesos[i * 4 + 1] = bri * 255; pesos[i * 4 + 2] = ate * 255; pesos[i * 4 + 3] = gra * 255; semPasseio[i] = sem * 255; hAlt[i] = meia(y);
    }
    for (let i = 0; i < NC; i++) if (zona[i] && !T.cobre[i]) semPasseio[i] = viz[i] < 0 ? 255 : semPasseio[viz[i]];   // o tátil da rampa que saiu do modelo (a da escola tem o seu) some sempre; a beira do passeio acompanha a vizinha
    for (let i = 0; i < NC; i++) { const c = i % W, r = i / W | 0; let m = 0; if (zona[i] && c > 3 && r > 3 && c < W - 4 && r < T.h - 4) m = Math.max(alt[i - 1], alt[i + 1], alt[i - W], alt[i + W], alt[i - 3], alt[i + 3], alt[i - 3 * W], alt[i + 3 * W]) - alt[i]; solta[i * 2] = fixo(i) ? alt[i] + ([i - 1, i + 1, i - W, i + W].some(j => zona[j] && !fixo(j) && (CORTE[j] ? H0[j] - alt[j] > .12 : H0[j] - alt[j] > .02)) ? .16 : 0) : H0[i]; solta[i * 2 + 1] = lim(m * 1.1 - .15); }   // pé do corte: sombra, torrão e umidade
    chaoG.attributes.position.needsUpdate = chaoG.attributes.aS.needsUpdate = chaoG.attributes.aH.needsUpdate = tPas.needsUpdate = tAlt.needsUpdate = true; chaoG.setIndex(iTodo); chaoG.computeVertexNormals(); if (t == null && !inteira) chaoG.setIndex(iPronto ??= chaoEnxuto()); chaoG.computeBoundingSphere();
  }
  /* torrões que rolaram do corte: pedaço de terra no pé dele, só nos dias em que o corte está aberto. O lugar é sempre o mesmo para o mesmo ponto da grade */
  const NTOR = Q_ALTA ? 420 : 240, mTor = guarda(new THREE.MeshStandardMaterial({ roughness: 1 })), gTor = guarda(new THREE.IcosahedronGeometry(1, 0)), torroes = new THREE.InstancedMesh(gTor, mTor, NTOR), oT = new THREE.Object3D(), cT = new THREE.Color();
  { const q = gTor.attributes.position, h = new Map(); for (let i = 0; i < q.count; i++) { const k = [q.getX(i), q.getY(i), q.getZ(i)].map(v => v.toFixed(2)).join(); if (!h.has(k)) h.set(k, .72 + .5 * (Math.abs(Math.sin(h.size * 91.7 + 3)) % 1)); const f = h.get(k); q.setXYZ(i, q.getX(i) * f, q.getY(i) * f, q.getZ(i) * f); } gTor.computeVertexNormals(); }
  mTor.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', SOMBRA('.85', '1.9')); }; mTor.customProgramCacheKey = () => 'escola-torrao';
  torroes.name = 'escola_torroes'; torroes.receiveShadow = true; torroes.castShadow = false; torroes.frustumCulled = false; torroes.raycast = () => {}; torroes.count = 0; torroes.visible = false; grupo.add(torroes);
  function espalhaTorroes() {
    let n = 0; if (t != null) for (let i = W + 1; i < NC - W && n < NTOR; i++) { const h = (Math.imul(i, 2654435761) >>> 0) / 4294967296; if (h > .10 || !Q[i] || !CA[i] || solta[i * 2 + 1] < .30 || H0[i] - alt[i] < .5 || pesos[i * 4] || pesos[i * 4 + 1] || pesos[i * 4 + 2] || pesos[i * 4 + 3]) continue;
      if (Math.abs(alt[i + 1] - alt[i - 1]) + Math.abs(alt[i + W] - alt[i - W]) > .5) continue; const f = h * 10, g = f * 7.3 % 1, w = .035 + .10 * g * g, k = .75 + .45 * (f * 3.1 % 1); oT.position.set(X[i] + (g - .5) * .3, alt[i] + w * .35, T.z - (i / W | 0) * T.passo + (f - .5) * .3); oT.rotation.set(f * 9, g * 7, f * 4); oT.scale.set(w * (1 + g * .6), w * .75, w); oT.updateMatrix(); torroes.setMatrixAt(n, oT.matrix); torroes.setColorAt(n++, cT.setRGB(.215 * k, .128 * k, .086 * k)); }
    torroes.count = n; torroes.visible = n > 0; if (n) torroes.instanceMatrix.needsUpdate = torroes.instanceColor.needsUpdate = true;
  }
  /* do lado da pista não há passeio para esconder: ali a máscara repete a da beira, para a guia sair inteira, até a face dela */
  const semPasseioDaLinha = (r, Pj) => { const i = r * W + Math.max(0, beira[r]) + 1, p = lim((Pj[fp[i] || 7] - T.ph[i] / 255 * (1 - WD)) / WD); return zona[i] && T.cobre[i] && p < 1 ? 1 : 0; };

  /* ---------- a obra: o que só existe durante a construção ---------- */
  let obra = null, barras = [];
  function trazObra() {
    return obra ??= Promise.all([lerPacote(base + 'obra.bin'), lerPacote(base + 'ferro.bin')]).then(([O, B]) => { if (morto) return; foraDaPista(O.malha); malha(O.malha, 'escola_obra'); recorta();
      const cil = guarda(new THREE.CylinderGeometry(1, 1, 1, Q_ALTA ? 5 : 3, 1, true)), mB = guarda(new THREE.MeshStandardMaterial({ color: new THREE.Color(.20, .13, .095), roughness: .75, metalness: .25 }));
      mB.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 iA, iB; attribute float iO; attribute vec2 iE;\n${MOVE.replace('attribute float aEl, aOr, aAo;', '')}`)
        .replace('#include <beginnormal_vertex>', 'vec3 ei = normalize(iB - iA), la = normalize(cross(ei, abs(ei.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), lb = cross(ei, la); vec3 objectNormal = la * normal.x + lb * normal.z;')
        .replace('#include <begin_vertex>', 'float ra = max(iE.y, distance(cameraPosition, (modelMatrix * vec4(iA, 1.)).xyz) * .00045); vec3 transformed = mix(iA, iB, position.y + .5) + objectNormal * ra; float viva = mover(transformed, iE.x, iO);').replace('#include <project_vertex>', PROJ); };
      mB.customProgramCacheKey = () => 'escola-ferro';
      J.elems.forEach((e, k) => { if (e.p !== 'ferro' || !e.sn) return; const g = guarda(new THREE.InstancedBufferGeometry()); g.index = cil.index; for (const a in cil.attributes) g.setAttribute(a, cil.attributes[a]); const ib = new THREE.InstancedInterleavedBuffer(B.b.subarray(e.si * 6, (e.si + e.sn) * 6), 6); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 3, 3)); g.setAttribute('iO', new THREE.InstancedBufferAttribute(B.o.subarray(e.si, e.si + e.sn), 1, true)); g.setAttribute('iE', new THREE.InstancedBufferAttribute(new Float32Array([k, e.raio]), 2, false, 1e6)); g.instanceCount = e.sn;
        const b = e.bb; g.boundingSphere = new THREE.Sphere(new V3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), Math.hypot(b[3] - b[0], b[4] - b[1] + 1.8, b[5] - b[2]) / 2); const m = new THREE.Mesh(g, mB); m.name = e.id; m.raycast = () => {}; m.receiveShadow = true; m.visible = false; m.userData.k = k; grupo.add(m); barras.push(m); });
      if (t != null) aplica(); }).catch(e => { obra = null; throw e; });
  }
  // o entorno medido tem os muros de antes da obra (com as pinturas): ficam de pé até a demolição do cronograma e não existem na obra pronta
  const med = ctx.grupo.med.userData, antesDaDemolicao = sim => { if (!!med.escolaAntes === sim) return; med.escolaAntes = sim; if (med.antesDaObra) med.antesDaObra(sim); };
  /* duas árvores do levantamento ficam em cima da cava (o chão desce até 3,3 m debaixo delas): saem com a demolição do muro e não voltam.
     O entorno pode chegar depois da escola, então a conta é por exemplar dele */
  let vizinho = null, arvores = null; const NA_CAVA = ['AR-n4', 'AR-n14'];
  const tiraArvores = sai => { const v = ctx.grupo.med?.children.find(o => o.name === 'entorno-real')?.userData.api; if (!v || v === vizinho && arvores === sai) return; vizinho = v; arvores = sai; v.esconder(NA_CAVA, sai); };
  const arvoresDoDia = () => tiraArvores(!(t != null && t <= pl.B.A09.es));
  let feito = false;
  function aplica() {
    arvoresDoDia();
    antesDaDemolicao(t != null && t <= pl.B.A09.es);
    J.elems.forEach((e, k) => { const a = k * 4, on = naPista.has(k) ? 0 : t == null ? (e.p === 'pronto' ? 1 : 0) : e.on ? prog(e.on) : 1, of = e.off ? (t == null ? 1 : prog(e.off)) : 0; aE[a] = on; aE[a + 1] = of; aE[(512 + k) * 4] = t != null && ((on > 0 && on < 1) || (of > 0 && of < 1)) ? .22 : 0; }); tE.needsUpdate = true; U.uObra.value = t == null ? 0 : 1;
    for (const m of barras) { const e = J.elems[m.userData.k], c = e.conc != null ? ID[e.conc] : -1; m.visible = t != null && aE[m.userData.k * 4] > 0 && !(c >= 0 && aE[c * 4] >= 1); }
    terra(); espalhaTorroes(); if (t == null) altFim ??= alt.slice(); recorta(); if (feito) mato?.refaz(); invalidarSombra(); invalidar(3);
  }
  /* capim: touceira no pé do muro, na beira do piso e no canto; no meio do gramado, só mancha rala e baixa. Nada nasce em piso, brita ou talude cortado */
  function pontosDeCapim() {
    const obst = new Uint8Array(NC), q = new Float32Array(3), M = P.malha, casa = (x, z) => { const c = Math.round((x - T.x) / T.passo), r = Math.round((T.z - z) / T.passo); return c > 1 && r > 1 && c < W - 2 && r < T.h - 2 ? r * W + c : -1; };
    for (let i = 0; i < M.i.length; i += 3) { const [a, b, c] = [M.i[i] * 3, M.i[i + 1] * 3, M.i[i + 2] * 3], n = Math.ceil(Math.max(Math.hypot(M.p[a] - M.p[b], M.p[a + 1] - M.p[b + 1], M.p[a + 2] - M.p[b + 2]), Math.hypot(M.p[a] - M.p[c], M.p[a + 1] - M.p[c + 1], M.p[a + 2] - M.p[c + 2])) / .2) || 1;
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { for (let j = 0; j < 3; j++) q[j] = (M.p[a + j] * (n - u - v) + M.p[b + j] * u + M.p[c + j] * v) / n; const k = casa(q[0], q[2]); if (k >= 0 && q[1] > alt[k] - .05 && q[1] < alt[k] + .5) obst[k] = 1; } }
    const L = [], onde = [], G = SOLO.grama; let s = 7; const r = () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 | 0, (s >>> 8) / 16777216), verde = i => Q[i] && !T.cobre[i] && !obst[i] && pesos[i * 4] < 9 && pesos[i * 4 + 1] < 9 && (pesos[i * 4 + 3] > 200 || pesos[i * 4 + 2] < 9 && solta[i * 2] - alt[i] < .03);
    for (let k = W * 2; k < NC - W * 2; k++) { if (!verde(k)) continue; let muro = 0, beira = 0, fim = 0; for (const d of [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W]) { if (obst[k + d]) muro++; if (!Q[k + d]) fim++; if (!Q[k + d] || pesos[(k + d) * 4] > 9 || Math.abs(alt[k + d] - alt[k]) > .35) beira++; }
      for (let vez = fim ? 4 : muro || beira ? 2 : 1; vez--;) { const x = X[k] + (r() - .5) * T.passo, z = T.z - (k / W | 0) * T.passo + (r() - .5) * T.passo, m = capim.mancha(x * .9 + 40, z * .9 + 40), p = fim ? .55 + .45 * m : muro ? .22 + .8 * m : beira ? .30 + .6 * m : .05 + .9 * Math.max(0, m - .42); if (r() > p) continue;
      const h = (muro ? .16 + .30 * r() * m + .12 * (muro > 4) : beira ? .15 + .20 * r() : .09 + .12 * r() * m), y = alt[k] - .01, t = .80 + .35 * r(); L.push(x + des.x, y + des.y, z + des.z, h, G[0] * t * 1.06, G[1] * t, G[2] * t); onde.push(k); } }
    return { L: new Float32Array(L), onde };
  }
  aplica();
  const mato = capim && (() => { const { L, onde } = pontosDeCapim(), h = Float32Array.from(onde, k => alt[k]), c = capim.criar({ THREE, alta: Q_ALTA, invalidar }, L, { ambiente: SOMBRA('1.', '1.9'), vale: i => t == null || pesos[onde[i] * 4 + 3] > 200 && Math.abs(alt[onde[i]] - h[i]) < .05 }); c.grupo.position.copy(des).negate(); grupo.add(c.grupo); return c; })(); feito = true;
  const pronto = imagens().catch(() => {});

  const ray = { hit: [] };
  return { grupo, plano: () => pl, cenarios: CR.cenarios.map(c => ({ id: c.id, nome: c.nome, total: PL[c.id].total, fim: PL[c.id].dias[PL[c.id].total - 1], inicio: CR.inicio })), tudoPronto: pronto, elementos: J.elems, frentes: CR.frentes,
    mascara: { tex: tMasc, caixa: [T.x + des.x, T.z + des.z, T.w * T.passo, T.h * T.passo] },
    passeio: { tex: tPas, caixa: [T.x + des.x - T.passo / 2, T.z + des.z + T.passo / 2, T.w * T.passo, T.h * T.passo] }, chao: { alt, ...T },
    get dia() { return t; }, get cenario() { return pl.id; },
    /** dia do cronograma previsto (0 a total); null = a obra pronta */
    /** seção cortada ou corte do cinema: a terra abre e a fundação aparece, então nada fica de fora */
    corte(sim) { if (sim === inteira) return false; inteira = sim; aplica(); return true; }, capim: mato, meuChao: (x, y, z) => { const c = Math.round((x - des.x - T.x) / T.passo), r = Math.round((T.z - z + des.z) / T.passo), i = r * W + c; return c >= 0 && r >= 0 && c < W && r < T.h && !!Q[i] && (!T.cobre[i] || Math.abs(y - des.y - T.piso[i]) > .12); }, cortada: () => renderer.clippingPlanes.length > 0 || pecas.some(m => m.material !== material || !!m.material.clippingPlanes),
    async mostrarDia(v) { t = v == null ? null : lim(v, 0, pl.total); aplica(); if (t != null && !barras.length) await trazObra(); },
    trocarCenario(id) { if (PL[id]) { const q = t == null ? null : t; pl = PL[id]; t = q == null ? null : Math.min(q, pl.total); aplica(); } },
    fazendo: () => t == null ? [] : pl.acts.filter(a => t >= a.es && t < a.ef),
    tocar(raio) {
      ray.hit.length = 0; raio.intersectObjects([...pecas.filter(m => m.visible), chao], false, ray.hit);
      for (const h of ray.hit) { if (h.object === chao) return { dist: h.distance, ponto: h.point, info: { disc: 'Escola · previsto no projeto', t: 'Terreno da escola', rows: [['Estado', t == null ? 'como fica com a obra pronta' : 'previsto no dia ' + (Math.floor(t) + 1) + ' do cronograma']], src: 'modelo 4D da escola' } };
        const k = h.object.geometry.attributes.aEl.getX(h.face.a), e = J.elems[k], a = k * 4; if (!(aE[a] > 0) || aE[a + 1] >= 1) continue; const at = e.on && pl.B[e.on[0]], sa = e.off && pl.B[e.off[0]], L = [], dt = s => s.split('-').reverse().join('/'); if (e.info) L.push(['Peça', e.info]); L.push(['Topo', (750 + e.y[1]).toFixed(2).replace('.', ',') + ' m']);
        if (at) L.push(['Previsto', `${at.nome} · ${dt(pl.dias[at.es])} a ${dt(pl.dias[at.ef - 1])}`]); if (sa) L.push(['Sai em', `${sa.nome} · ${dt(pl.dias[sa.es])}`]); L.push(['Executado', 'não está aqui: veja os lançamentos do RDO']); return { dist: h.distance, ponto: h.point, info: { disc: 'Escola · previsto no cronograma', t: e.nome || e.id, rows: L, src: 'modelo 4D da escola' } }; }
      return null; },
    arvoresDoDia,
    dispor() { morto = true; tiraArvores(false); mato?.dispor(); torroes.dispose(); antesDaDemolicao(false); grupo.removeFromParent(); for (const x of lixo) x.dispose?.(); tex.c.dispose(); tex.n.dispose(); } };
}

/* ---------- o encaixe no visor (js/modelo3d/modulos.js) ---------- */
// os muros B, C e D e a rampa do modelo saem: os da escola são os mesmos, com o que veio depois
const REPETE = /^(Muros B e C –|Muro D –|Entrada da rampa da escola|Rampa de pedestres da escola)/;
export async function abrir(ctx) {
  const capim = await import(new URL('./capim.js' + ctx.versao, import.meta.url).href).catch(() => null);
  const [api] = await Promise.all([criarEscola({ ...ctx, capim, base: new URL('escola/', ctx.dados).href, des: new ctx.THREE.Vector3(...ctx.def.desloc), Q_ALTA: ctx.alta }),
    ctx.modeloPronto()]);                                         // baixa enquanto a avenida termina; entra depois: as peças que ele troca já têm de estar na cena
  ctx.por('esc', api.grupo); api.grupo.updateMatrixWorld(true);
  const saem = ctx.pickables.filter(o => o.visible && o.userData.info && REPETE.test(o.userData.info.t)); for (const o of saem) o.visible = false;
  const tira = [ctx.mascara('Esc', api.mascara.tex, api.mascara.caixa), ctx.mascara('Pas', api.passeio.tex, api.passeio.caixa)], desfaz = () => tira.forEach(f => f()); if (capim) tira.push(capim.afasta(ctx, api.meuChao));
  let painel = null, rdo = null, frente = null;
  // no cronograma, as árvores que o projeto ainda vai plantar e os carros ilustrativos saem da frente da obra
  const d = ctx.def.desloc, limpaFrente = sim => { if (sim && !frente) frente = ctx.semInstancias(['pai', 'ilus'], (x, z) => x - d[0] > -24 && x - d[0] < 12 && z - d[2] > -52 && z - d[2] < 34); else if (!sim && frente) { frente(); frente = null; } ctx.invalidarSombra(); ctx.invalidar(3); };
  /* Com a linha do tempo do RDO ligada, a escola volta ao que era antes da obra: ali só vale o que foi
     LANÇADO, e mostrar muro pronto numa data passada seria dizer que ele existia. */
  const assenta = () => { if (!painel || !painel.aberto) limpaFrente(false); if (!painel || !painel.aberto) api.mostrarDia(rdo ? 0 : null).catch(() => { }); };
  return {
    escola: api,
    data(iso) { rdo = iso; if (iso && painel) painel.fechar(); assenta(); },
    passo(agora) { api.arvoresDoDia(); if (capim) { capim.passo(ctx); api.capim.passo(ctx.camera); } const c = api.corte(api.cortada()), v = !!painel && painel.passo(agora); return c || v; },
    tocar: raio => api.tocar(raio),
    async botao() { if (!painel) { const m = await import(new URL('./escola-prevista.js' + ctx.versao, import.meta.url).href); painel = painel || m.criarPainel(api, ctx, assenta); } limpaFrente(true); painel.abrir(); },
    fecharBotao() { if (painel) painel.fechar(); },
    get canteiro() { return painel && painel.canteiro; },   // o canteiro vivo do previsto (escola-canteiro.js)
    descartar() { if (painel) painel.dispor(); if (frente) frente(); desfaz(); for (const o of saem) o.visible = true; api.dispor(); },
  };
}
