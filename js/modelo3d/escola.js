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
//  · As imagens dos materiais saíram de fotos da obra e não estão no repositório; sem
//    elas o material é a cor medida dele com o relevo feito em conta.
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sua = v => v * v * (3 - 2 * v);

/* material: camada da imagem, tamanho do quadro (m), relevo, brilho, sujeira no pé, escorrido do topo, cor (linear) */
const MT = {
  concreto: ['concreto', 2.8, 1, .10, .55, .5, [.40, .388, .362]], forma: ['compensado', 1.25, .6, .06, .35, 0, [.50, .315, .155]], rachao: ['rachao', 2, 1.15, .05, 0, 0, [.34, .325, .305]], brita: ['rachao', .42, 1, .05, 0, 0, [.38, .37, .355]],
  magro: ['granular', 1.3, 1.6, .05, .1, 0, [.43, .41, .375]], aterro: ['aterro', 2.2, 1.6, .02, 0, 0, [.232, .110, .080]], piso: ['piso', 1.8, 1.3, .10, .15, 0, [.395, .392, .378]], podotatil: ['granular', .8, 1.2, .08, 0, 0, [.36, .10, .062]], metal: ['granular', .7, .25, .75, 0, 0, [.46, .47, .48]],
  alvenaria: ['bloco', 1.6, 1.1, .05, .4, .2, [.42, .41, .385]], bloco: ['bloco', 1.6, 1.1, .05, .5, .5, [.38, .37, .345]], reboco_cinza: ['reboco', 2.4, 1.1, .05, .5, .45, [.44, .43, .405]], reboco_azul: ['reboco', 2.4, 1.2, .10, .6, .7, [.14, .27, .47]], muro_cinza: ['reboco', 2.6, 1, .06, .5, .45, [.44, .43, .405]],
  concreto_velho: ['velho', 2, 1.5, .06, .6, .7, [.26, .25, .23]], piso_verm: ['velho', 1.8, 1.4, .10, .3, .2, [.27, .10, .075]], metal_verde: ['reboco', .9, .5, .55, 0, .2, [.045, .19, .11]], portao_azul: ['reboco', 1.4, .5, .5, .4, .3, [.062, .128, .255]], portao: ['granular', .9, .4, .5, .3, .2, [.38, .39, .40]],
  maderit: ['compensado', 1.2, .6, .08, .3, 0, [.44, .20, .11]], tapume: ['granular', 1.1, .3, .60, .5, .25, [.47, .485, .495]], cerquite: ['granular', .5, 0, .25, 0, 0, [.92, .12, .008]], pontalete: ['compensado', .9, .8, .05, .5, 0, [.47, .30, .165]],
  tubo: ['granular', .5, .3, .4, 0, 0, [.66, .65, .62]], grama: ['grama', 1.6, 1.4, .02, 0, 0, [.115, .150, .052]], aco: ['granular', 1, 0, .6, 0, 0, [.15, .135, .125]],
};
const CAM = ['concreto', 'velho', 'grama', 'corte', 'piso', 'reboco', 'compensado', 'rachao', 'bloco', 'aterro', 'granular'];
const MATS = Object.keys(MT), nM = MATS.length, F = n => Number(n).toFixed(4), SOLO = { corte: [.262, .096, .056], aterro: [.262, .112, .072], grama: MT.grama[6] };

/** Rede e calendário do cronograma previsto: início e fim de cada atividade em dias úteis, e a data de cada dia útil. */
export function planoPrevisto(CR, cen) {
  const muda = (CR.cenarios.find(c => c.id === cen) || {}).acts || {}, A = CR.atividades.map(a => ({ ...a, ...(muda[a.id] || {}) })), B = Object.fromEntries(A.map(a => [a.id, a])), feito = new Set();
  for (let g = 0; feito.size < A.length && g < 200; g++) for (const a of A) if (!feito.has(a.id) && a.pred.every(p => feito.has(p))) { a.es = Math.max(0, ...a.pred.map(p => B[p].ef)) + (a.esp || 0); a.ef = a.es + a.dur; feito.add(a.id); }
  const total = Math.max(...A.map(a => a.ef)), fer = new Set(CR.feriados), [y, m, d] = CR.inicio.split('-').map(Number), dia = new Date(y, m - 1, d), dias = [];
  while (dias.length < total) { const s = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`, w = dia.getDay(); if (w && w !== 6 && !fer.has(s)) dias.push(s); dia.setDate(dia.getDate() + 1); }
  return { id: cen, acts: A, B, total, dias };
  }

export async function criarEscola(ctx) {
  const { THREE, base, des, renderer, camera, invalidar, invalidarSombra, Q_ALTA, lerPacote } = ctx, V3 = THREE.Vector3;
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
    const L = 512, n = CAM.length, C = new Uint8Array(L * L * 4 * n), R = new Uint8Array(L * L * 2 * n), cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const abre = async f => { const r = await fetch(base + 'tex/' + f); if (!r.ok) throw new Error('sem imagem'); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
    const pinta = (b, w) => { cv.width = w; cv.height = L; g.drawImage(b, 0, 0, w, L); b.close?.(); return g.getImageData(0, 0, w, L).data; };
    await fetch(base + 'tex/' + CAM[0] + '_c.webp', { method: 'HEAD' }).then(r => { if (!r.ok) throw new Error('sem imagem'); });      // falta uma, faltam todas: um pedido só
    for (let k = 0; k < n; k++) {
      const [bc, bn] = await Promise.all([abre(CAM[k] + '_c.webp'), abre(CAM[k] + '_n.webp')]); if (morto) return;
      C.set(pinta(bc, L), k * L * L * 4);
      const dupla = bn.width === 2 * bn.height, d = pinta(bn, dupla ? 2 * L : L), o = k * L * L * 2;   // relevo: x à esquerda e y à direita, em cinza (ou x no vermelho, y no verde)
      for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const i = y * L + x; if (dupla) { R[o + i * 2] = d[(y * 2 * L + x) * 4]; R[o + i * 2 + 1] = d[(y * 2 * L + x + L) * 4]; } else { R[o + i * 2] = d[i * 4]; R[o + i * 2 + 1] = d[i * 4 + 1]; } }
      await new Promise(q => setTimeout(q));
    }
    const c = tex.mk(C, L, n, THREE.RGBAFormat), r = tex.mk(R, L, n, THREE.RGFormat); renderer.initTexture(c); renderer.initTexture(r); tex.c.dispose(); tex.n.dispose(); tex.c = U.tC.value = c; tex.n = U.tN.value = r; c.image.data = r.image.data = null; U.uFoto.value = 1; invalidar(3);
  }

  /* ---------- estado das peças ---------- */
  const NE = J.elems.length, aE = new Float32Array(256 * 4 * 4), tE = guarda(new THREE.DataTexture(aE, 256, 4, THREE.RGBAFormat, THREE.FloatType));
  J.elems.forEach((e, i) => { aE.set([1, e.p === 'pronto' ? 0 : 1, e.md, e.sai || 0], i * 4); aE.set([e.y[0], e.y[1], e.lg || 1, MATS.indexOf(e.m)], (256 + i) * 4); aE.set([0, 1, 0, 0], (512 + i) * 4); }); tE.needsUpdate = true;
  const gan = MATS.map(m => { const [c, , , , , , a] = MT[m], q = J.tex[c]; return `vec4(${a.map((v, i) => F(v / q[i])).join(',')},${CAM.indexOf(c)}.)`; }), cam3 = CAM.map(c => `vec3(${J.tex[c].map(F).join(',')})`);
  const U = { uE: { value: tE }, tC: { value: tex.c }, tN: { value: tex.n }, uFoto: { value: 0 } };
  const im = m => MATS.indexOf(m) + '.';

  const COMUM = `uniform highp sampler2DArray tC, tN; uniform float uFoto;
    float eh2(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float eru(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(eh2(i), eh2(i + vec2(1, 0)), f.x), mix(eh2(i + vec2(0, 1)), eh2(i + vec2(1, 1)), f.x), f.y); }
    float efr(vec2 p) { return eru(p) * .5 + eru(p * 2.7 + 3.1) * .3 + eru(p * 7.3 + 9.) * .2; }
    const vec3 cMed[${CAM.length}] = vec3[](${cam3.join(',')});
    vec3 eTri(vec4 g, float esc, float rel, vec2 uv, inout vec2 nT) { int k = int(g.w + .5); vec2 u = uv / esc, dx = dFdx(u), dy = dFdy(u); vec3 c = cMed[k];
      if (uFoto > .5) { c = pow(textureGrad(tC, vec3(u, g.w), dx, dy).rgb, vec3(2.2)); nT = (textureGrad(tN, vec3(u, g.w), dx, dy).rg * 2. - 1.) * rel; }
      return c * g.rgb * .78; }`;
  const MOVE = `attribute float aEl, aOr, aAo; uniform highp sampler2D uE; varying vec4 vEs; varying vec4 vPo; varying float vAo; varying vec3 vNo;
    float mover(inout vec3 p, float el, float o) { int k = int(el + .5); vec4 e0 = texelFetch(uE, ivec2(k, 0), 0), e1 = texelFetch(uE, ivec2(k, 1), 0), e2 = texelFetch(uE, ivec2(k, 2), 0); float on = e0.x, sa = e0.y, md = e0.z; vEs = vec4(e1.w, md > 3.5 && on < 1. ? on : 2., e2.x, e1.y); if (on <= 0. || sa >= 1.) return 0.;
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
      varying vec4 vEs; varying vec4 vPo; varying float vAo; varying vec3 vNo;
      const vec4 gM[${nM}] = vec4[](${gan.join(',')}); const vec4 pM[${nM}] = vec4[](${MATS.map(m => `vec4(${MT[m].slice(1, 5).map(F).join(',')})`).join(',')}); const float eM[${nM}] = float[](${MATS.map(m => F(MT[m][5])).join(',')});
      vec2 nEsc; vec3 tEsc, bEsc; float rEsc, mEsc; ${COMUM}`)
      .replace('#include <color_fragment>', `
        if (vPo.w > vEs.y) discard;
        int m = int(vEs.x + .5); vec4 pm = pM[m]; vec3 nG = normalize(vNo), an = abs(nG); vec2 uv; nEsc = vec2(0.);
        if (an.y > .62) { uv = vec2(vPo.x, -vPo.z); tEsc = vec3(1, 0, 0); bEsc = vec3(0, 0, -1); } else if (an.x > an.z) { float s = sign(nG.x); uv = vec2(-vPo.z * s, vPo.y); tEsc = vec3(0, 0, -s); bEsc = vec3(0, 1, 0); } else { float s = sign(nG.z); uv = vec2(vPo.x * s, vPo.y); tEsc = vec3(s, 0, 0); bEsc = vec3(0, 1, 0); }
        if (abs(vEs.x - ${im('pontalete')}) < .5) uv = uv.yx;
        vec3 c = eTri(gM[m], pm.x, pm.y, uv, nEsc); float dv = length(vViewPosition), perto = 1. - smoothstep(9., 30., dv), lado = step(an.y, .6);
        if (uFoto < .5) {                                                   // sem imagem: o desenho do material em conta
          float g = efr(uv * 5.) - .5; c *= 1. + g * .16 + (eh2(floor(uv * 160.)) - .5) * .10 * perto;
          if (abs(vEs.x - ${im('bloco')}) < .5 || abs(vEs.x - ${im('alvenaria')}) < .5) { vec2 q = uv / vec2(.4, .2); q.x += .5 * mod(floor(q.y), 2.); vec2 b = floor(q), f = fract(q); float j = max(smoothstep(.030, .012, min(f.x, 1. - f.x)), smoothstep(.055, .025, min(f.y, 1. - f.y))); c *= (.88 + .24 * eh2(b)) * (1. - .42 * j * mix(.35, 1., perto)); }
          if (abs(vEs.x - ${im('forma')}) < .5 || abs(vEs.x - ${im('pontalete')}) < .5) c *= .86 + .28 * eru(vec2(uv.x * 1.5, uv.y * 46.));
          if (abs(vEs.x - ${im('grama')}) < .5) c *= .62 + .76 * efr(uv * 24.);
        }
        if (uFoto > .5 && abs(vEs.x - ${im('concreto')}) < .5) { vec2 lx = vec2(0.); vec3 c2 = eTri(gM[m], pm.x * 1.73, 0., uv.yx * vec2(-1., 1.) + 5.3, lx); c = mix(mix(c, c2, smoothstep(.35, .65, eru(uv * .45 + 11.))), gM[m].rgb * cMed[int(gM[m].w + .5)] * .78, .45); }
        float mn = efr(uv * .33 + vEs.x); c *= .84 + .32 * mn;
        if (abs(vEs.x - ${im('concreto')}) < .5 && lado > .5) {              // concreto de forma: junta das chapas a cada 1,22 × 2,44, furo dos tirantes, nata mais clara
          vec2 q = uv / vec2(1.22, 2.44), f = fract(q); float j = max(smoothstep(.0085, .002, min(f.x, 1. - f.x)), smoothstep(.0045, .001, min(f.y, 1. - f.y))); c *= (1. - .30 * j * mix(.25, 1., perto)) * (.94 + .12 * eh2(floor(q) + 7.));
          vec2 h = abs(fract(uv / .61) - .5) * .61; float r = length(h); c *= 1. - .55 * smoothstep(.017, .011, r) * perto; }
        if (abs(vEs.x - ${im('tapume')}) < .5 && lado > .5) { float o = sin(uv.x * 42.); nEsc.x += cos(uv.x * 42.) * .55; c *= .90 + .10 * o; }
        if (abs(vEs.x - ${im('cerquite')}) < .5) { vec2 f = abs(fract(uv / .055) - .5); if (dv < 26. && max(f.x, f.y) < .33) discard; }
        if (abs(vEs.x - ${im('podotatil')}) < .5 && an.y > .6) { vec2 d = fract(uv / .05) - .5; float r = length(d); nEsc += d * 3. * smoothstep(.40, .30, r) * perto; c *= .86 + .22 * smoothstep(.36, .22, r); }
        if (lado > .5) { float pe = vPo.y - vEs.w; float es = eM[m] * .55 * smoothstep(-1.7 * eru(vec2(uv.x * 2.2, 3.7)), 0., pe) * smoothstep(.35, .8, eru(vec2(uv.x * 9., uv.y * .4))); c *= 1. - es; }
        c = mix(c, vec3(.225, .125, .075) * (.7 + .6 * mn), pm.w * .55 * smoothstep(.42, .10, vAo) * lado);           // pé respingado de terra
        diffuseColor.rgb = c; rEsc = clamp(.98 - pm.z * .75, .28, 1.); mEsc = pm.z > .7 ? .65 : 0.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rEsc;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mEsc;')
      .replace('#include <normal_fragment_maps>', '{ vec3 n = normalize(tEsc * nEsc.x + bEsc * nEsc.y + normalize(vNo)); normal = normalize((viewMatrix * vec4(n, 0.)).xyz) * faceDirection; }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo * vAo;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.42, .19, .02) * vEs.z;');
  };
  material.customProgramCacheKey = () => 'escola-1';
  const fundo = guarda(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
  fundo.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE).replace('#include <begin_vertex>', BEGIN).replace('#include <project_vertex>', PROJ); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vEs; varying vec4 vPo;').replace('#include <map_fragment>', `if (vPo.w > vEs.y || abs(vEs.x - ${im('cerquite')}) < .5) discard;`); };
  fundo.customProgramCacheKey = () => 'escola-fundo';

  const pecas = [];
  function malha(M, nome) {
    const g = guarda(new THREE.BufferGeometry()), n = new Int8Array(M.nv * 3), N = new Int8Array(M.n.buffer, M.n.byteOffset, M.n.length), o = new Uint16Array(M.nv);
    for (let i = 0; i < M.nv; i++) { for (let c = 0; c < 3; c++) n[i * 3 + c] = N[c * M.nv + i]; o[i] = M.o0[i] | M.o1[i] << 8; }
    g.setAttribute('position', new THREE.BufferAttribute(M.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('aEl', new THREE.BufferAttribute(M.el, 1)); g.setAttribute('aOr', new THREE.BufferAttribute(o, 1, true)); g.setAttribute('aAo', new THREE.BufferAttribute(M.ao, 1, true)); g.setIndex(new THREE.BufferAttribute(M.i, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material); m.name = nome; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = fundo; grupo.add(m); pecas.push(m); return m;
  }
  malha(P.malha, 'escola_pronta');

  /* ---------- o chão: só a área que a obra da escola mexe ---------- */
  const T = P.chao, NC = T.w * T.h, alt = new Float32Array(NC), nivel = [T.h0, T.h1, T.h2], pesos = new Uint8Array(NC * 4);
  const lo = {}, hi = {}; for (const f of [5, 6]) { lo[f] = new Float32Array(T.h).fill(1e9); hi[f] = new Float32Array(T.h).fill(-1e9); for (let i = 0; i < NC; i++) if (T.fa[i] === f && T.ca[i] && T.h2[i] > T.h1[i]) { const r = i / T.w | 0; for (let k = Math.max(0, r - 6); k <= Math.min(T.h - 1, r + 6); k++) { lo[f][k] = Math.min(lo[f][k], T.h1[i]); hi[f][k] = Math.max(hi[f][k], T.h2[i]); } } }
  const chaoG = guarda(new THREE.BufferGeometry()), pos = new Float32Array(NC * 3); for (let i = 0; i < NC; i++) { pos[i * 3] = T.x + (i % T.w) * T.passo; pos[i * 3 + 2] = T.z - (i / T.w | 0) * T.passo; }
  const quadro = i => i % T.w < T.w - 1 && (i / T.w | 0) < T.h - 1, dentro = i => T.zona[i] | T.zona[i + 1] | T.zona[i + T.w] | T.zona[i + T.w + 1], Q = new Uint8Array(NC); { const I = []; for (let i = 0; i < NC; i++) if (quadro(i) && dentro(i)) { Q[i] = 1; const a = i, b = i + 1, c = i + T.w, d = c + 1; I.push(a, b, c, b, d, c); } chaoG.setIndex(I); }
  chaoG.setAttribute('position', new THREE.BufferAttribute(pos, 3)); chaoG.setAttribute('aS', new THREE.BufferAttribute(pesos, 4, true));
  // onde este chão manda, o terreno do modelo e o do entorno não desenham (máscara lida no fragmento)
  const masc = new Uint8Array(NC); for (let i = 0; i < NC; i++) if (quadro(i)) masc[i] = Q[i] ? 255 : 0; const tMasc = guarda(new THREE.DataTexture(masc, T.w, T.h, THREE.RedFormat, THREE.UnsignedByteType)); tMasc.unpackAlignment = 1; tMasc.minFilter = tMasc.magFilter = THREE.NearestFilter; tMasc.needsUpdate = true;
  const mChao = guarda(new THREE.MeshStandardMaterial({ roughness: .97, side: THREE.DoubleSide })), solo = (c, a) => `vec4(${a.map((v, i) => F(v / J.tex[c][i])).join(',')},${CAM.indexOf(c)}.)`;
  mChao.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; varying vec4 vS; varying vec3 vPo, vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS; vPo = position; vNo = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vS; varying vec3 vPo, vNo; vec2 nEsc;\n' + COMUM).replace('#include <color_fragment>', `
        vec3 an = abs(normalize(vNo)); vec2 uv = an.y > .55 ? vec2(vPo.x, -vPo.z) : an.x > an.z ? vec2(vPo.z, vPo.y) : vPo.xy, na, nb, nc; float r = efr(vPo.xz * 1.3), rb = efr(vPo.xz * 6.);
        vec3 gr = eTri(${solo('grama', SOLO.grama)}, 1.6, 1.4, uv, na), co = eTri(${solo('corte', SOLO.corte)}, 2.4, 1.6, uv, nb), at = eTri(${solo('aterro', SOLO.aterro)}, 2.2, 1.5, uv, nc);
        if (uFoto < .5) { gr *= .62 + .76 * efr(uv * 22.); co *= .72 + .56 * efr(vec2(uv.x * 9., uv.y * 2.)); at *= .78 + .44 * efr(uv * 7.); }
        gr *= mix(vec3(.80, .90, .85), vec3(1.25, 1.12, 1.), r); co *= .8 + .4 * r; at *= .82 + .36 * r;
        float kp = smoothstep(.45, .55, vS.x); float kc = smoothstep(.35, .65, vS.y + (rb - .5) * .5), ka = smoothstep(.35, .65, vS.z + (rb - .5) * .5), kg = smoothstep(.30, .62, vS.w + (rb - .5) * .55);
        vec3 c = mix(gr * vec3(1.05, .96, .9), co, kc); nEsc = mix(na, nb, kc); c = mix(c, at, ka); nEsc = mix(nEsc, nc, ka); c = mix(c, gr, kg); nEsc = mix(nEsc, na, kg); { vec2 np; vec3 cp = eTri(${solo('piso', MT.piso[6])}, 1.8, 1.2, vec2(vPo.x, -vPo.z), np); c = mix(c, cp * (.88 + .24 * r), kp); nEsc = mix(nEsc, np, kp); } diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', '{ vec3 g = normalize(vNo), tx = normalize(vec3(g.y, -g.x, 0.)), tz = cross(tx, g); normal = normalize((viewMatrix * vec4(normalize(g + tx * nEsc.x + tz * nEsc.y), 0.)).xyz); }'); };
  mChao.customProgramCacheKey = () => 'escola-chao';
  const chao = new THREE.Mesh(chaoG, mChao); chao.name = 'escola_chao'; chao.receiveShadow = true; chao.castShadow = true; grupo.add(chao);
  const WD = .35, CAPA = .30;
  function terra() {
    const Pj = J.janelas.map(janela), gD = pl.B.A08, gT = J.janelas[11], pg = { 5: t == null ? 1 : lim((Pj[5] - .985) / .015), 6: Pj[11] };
    for (let i = 0; i < NC; i++) {
      const ph = T.ph[i] / 255 * (1 - WD), ca = T.ca[i], fa = T.fa[i], r = i / T.w | 0; let y = T.h0[i], cor = 0, ate = 0, gra = 0, pis = 0;
      if (ca) { const p = lim((Pj[ca] - ph) / WD); y += (T.h1[i] - y) * p; cor = p; }
      if (fa) { const p = lim((Pj[fa] - ph) / WD), h2 = T.h2[i]; if ((fa === 5 || fa === 6) && ca && h2 >= T.h1[i]) { if (p > 0) { const b = lo[fa][r], q = (hi[fa][r] - b) * p / CAPA, k = Math.floor(q); y = p >= 1 ? h2 : Math.max(y, Math.min(h2, b + (k + sua(lim((q - k) / .3))) * CAPA)); ate = 1; } } else { y += (h2 - y) * p; if (p > .5) { pis = 1; if (fa < 9 && !T.cobre[i]) y += .14; } } /* a grade guarda o fundo da calçada: 14 cm de base e placa */ if ((fa === 5 || fa === 6) && pg[fa] > 0 && p >= 1) gra = ph / (1 - WD) < pg[fa] * 1.02 ? 1 : 0; }
      if (t == null && !fa && ca) { y = T.h2[i]; ate = 1; }
      alt[i] = y; pos[i * 3 + 1] = y; pesos[i * 4] = pis * 255; pesos[i * 4 + 1] = cor * 255; pesos[i * 4 + 2] = ate * 255; pesos[i * 4 + 3] = gra * 255;
    }
    chaoG.attributes.position.needsUpdate = chaoG.attributes.aS.needsUpdate = true; chaoG.computeVertexNormals(); chaoG.computeBoundingSphere();
  }

  /* ---------- a obra: o que só existe durante a construção ---------- */
  let obra = null, barras = [];
  function trazObra() {
    return obra ??= Promise.all([lerPacote(base + 'obra.bin'), lerPacote(base + 'ferro.bin')]).then(([O, B]) => { if (morto) return; malha(O.malha, 'escola_obra');
      const cil = guarda(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)), mB = guarda(new THREE.MeshStandardMaterial({ color: new THREE.Color(.20, .13, .095), roughness: .75, metalness: .25 }));
      mB.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 iA, iB; attribute float iO; attribute vec2 iE;\n${MOVE.replace('attribute float aEl, aOr, aAo;', '')}`)
        .replace('#include <beginnormal_vertex>', 'vec3 ei = normalize(iB - iA), la = normalize(cross(ei, abs(ei.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), lb = cross(ei, la); vec3 objectNormal = la * normal.x + lb * normal.z;')
        .replace('#include <begin_vertex>', 'float ra = max(iE.y, distance(cameraPosition, (modelMatrix * vec4(iA, 1.)).xyz) * .00045); vec3 transformed = mix(iA, iB, position.y + .5) + objectNormal * ra; float viva = mover(transformed, iE.x, iO);').replace('#include <project_vertex>', PROJ); };
      mB.customProgramCacheKey = () => 'escola-ferro';
      J.elems.forEach((e, k) => { if (e.p !== 'ferro' || !e.sn) return; const g = guarda(new THREE.InstancedBufferGeometry()); g.index = cil.index; for (const a in cil.attributes) g.setAttribute(a, cil.attributes[a]); const ib = new THREE.InstancedInterleavedBuffer(B.b.subarray(e.si * 6, (e.si + e.sn) * 6), 6); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 3, 3)); g.setAttribute('iO', new THREE.InstancedBufferAttribute(B.o.subarray(e.si, e.si + e.sn), 1, true)); g.setAttribute('iE', new THREE.InstancedBufferAttribute(new Float32Array([k, e.raio]), 2, false, 1e6)); g.instanceCount = e.sn;
        const b = e.bb; g.boundingSphere = new THREE.Sphere(new V3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), Math.hypot(b[3] - b[0], b[4] - b[1] + 1.8, b[5] - b[2]) / 2); const m = new THREE.Mesh(g, mB); m.name = e.id; m.raycast = () => {}; m.receiveShadow = true; m.visible = false; m.userData.k = k; grupo.add(m); barras.push(m); });
      if (t != null) aplica(); }).catch(e => { obra = null; throw e; });
  }
  function aplica() {
    J.elems.forEach((e, k) => { const a = k * 4, on = t == null ? (e.p === 'pronto' ? 1 : 0) : e.on ? prog(e.on) : 1, of = e.off ? (t == null ? 1 : prog(e.off)) : 0; aE[a] = on; aE[a + 1] = of; aE[(512 + k) * 4] = t != null && ((on > 0 && on < 1) || (of > 0 && of < 1)) ? .22 : 0; }); tE.needsUpdate = true;
    for (const m of barras) { const e = J.elems[m.userData.k], c = e.conc != null ? ID[e.conc] : -1; m.visible = t != null && aE[m.userData.k * 4] > 0 && !(c >= 0 && aE[c * 4] >= 1); }
    const o = pecas.find(m => m.name === 'escola_obra'); if (o) o.visible = t != null;
    terra(); invalidarSombra(); invalidar(3);
  }
  aplica();
  const pronto = imagens().catch(() => {});

  const ray = { hit: [] };
  return { grupo, plano: () => pl, cenarios: CR.cenarios.map(c => ({ id: c.id, nome: c.nome, total: PL[c.id].total, fim: PL[c.id].dias[PL[c.id].total - 1], inicio: CR.inicio })), tudoPronto: pronto, elementos: J.elems, frentes: CR.frentes,
    mascara: { tex: tMasc, caixa: [T.x + des.x, T.z + des.z, T.w * T.passo, T.h * T.passo] }, chao: { alt, ...T },
    get dia() { return t; }, get cenario() { return pl.id; },
    /** dia do cronograma previsto (0 a total); null = a obra pronta */
    async mostrarDia(v) { t = v == null ? null : lim(v, 0, pl.total); aplica(); if (t != null && !barras.length) await trazObra(); },
    trocarCenario(id) { if (PL[id]) { const q = t == null ? null : t; pl = PL[id]; t = q == null ? null : Math.min(q, pl.total); aplica(); } },
    fazendo: () => t == null ? [] : pl.acts.filter(a => t >= a.es && t < a.ef),
    tocar(raio) {
      ray.hit.length = 0; raio.intersectObjects([...pecas.filter(m => m.visible), chao], false, ray.hit);
      for (const h of ray.hit) { if (h.object === chao) return { dist: h.distance, ponto: h.point, info: { disc: 'Escola · previsto no projeto', t: 'Terreno da escola', rows: [['Estado', t == null ? 'como fica com a obra pronta' : 'previsto no dia ' + (Math.floor(t) + 1) + ' do cronograma']], src: 'modelo 4D da escola' } };
        const k = h.object.geometry.attributes.aEl.getX(h.face.a), e = J.elems[k], a = k * 4; if (!(aE[a] > 0) || aE[a + 1] >= 1) continue; const at = e.on && pl.B[e.on[0]], sa = e.off && pl.B[e.off[0]], L = [], dt = s => s.split('-').reverse().join('/'); if (e.info) L.push(['Peça', e.info]); L.push(['Topo', (750 + e.y[1]).toFixed(2).replace('.', ',') + ' m']);
        if (at) L.push(['Previsto', `${at.nome} · ${dt(pl.dias[at.es])} a ${dt(pl.dias[at.ef - 1])}`]); if (sa) L.push(['Sai em', `${sa.nome} · ${dt(pl.dias[sa.es])}`]); L.push(['Executado', 'não está aqui: veja os lançamentos do RDO']); return { dist: h.distance, ponto: h.point, info: { disc: 'Escola · previsto no cronograma', t: e.nome || e.id, rows: L, src: 'modelo 4D da escola' } }; }
      return null; },
    dispor() { morto = true; grupo.removeFromParent(); for (const x of lixo) x.dispose?.(); tex.c.dispose(); tex.n.dispose(); } };
}

/* ---------- o encaixe no visor (js/modelo3d/modulos.js) ---------- */
// os muros B, C e D e a rampa do modelo saem: os da escola são os mesmos, com o que veio depois
const REPETE = /^(Muros B e C –|Muro D –|Entrada da rampa da escola|Rampa de pedestres da escola)/;
export async function abrir(ctx) {
  const [api] = await Promise.all([criarEscola({ ...ctx, base: new URL('escola/', ctx.dados).href, des: new ctx.THREE.Vector3(...ctx.def.desloc), Q_ALTA: ctx.alta }),
    ctx.modeloPronto()]);                                         // baixa enquanto a avenida termina; entra depois: as peças que ele troca já têm de estar na cena
  ctx.por('esc', api.grupo); api.grupo.updateMatrixWorld(true);
  const saem = ctx.pickables.filter(o => o.visible && o.userData.info && REPETE.test(o.userData.info.t)); for (const o of saem) o.visible = false;
  const desfaz = ctx.mascara('Esc', api.mascara.tex, api.mascara.caixa);
  let painel = null, rdo = null, frente = null;
  // no cronograma, as árvores que o projeto ainda vai plantar e os carros ilustrativos saem da frente da obra
  const d = ctx.def.desloc, limpaFrente = sim => { if (sim && !frente) frente = ctx.semInstancias(['pai', 'ilus'], (x, z) => x - d[0] > -24 && x - d[0] < 12 && z - d[2] > -52 && z - d[2] < 34); else if (!sim && frente) { frente(); frente = null; } ctx.invalidarSombra(); ctx.invalidar(3); };
  /* Com a linha do tempo do RDO ligada, a escola volta ao que era antes da obra: ali só vale o que foi
     LANÇADO, e mostrar muro pronto numa data passada seria dizer que ele existia. */
  const assenta = () => { if (!painel || !painel.aberto) limpaFrente(false); if (!painel || !painel.aberto) api.mostrarDia(rdo ? 0 : null).catch(() => { }); };
  return {
    escola: api,
    data(iso) { rdo = iso; if (iso && painel) painel.fechar(); assenta(); },
    tocar: raio => api.tocar(raio),
    async botao() { if (!painel) { const m = await import(new URL('./escola-prevista.js' + ctx.versao, import.meta.url).href); painel = painel || m.criarPainel(api, ctx, assenta); } limpaFrente(true); painel.abrir(); },
    fecharBotao() { if (painel) painel.fechar(); },
    descartar() { if (painel) painel.dispor(); if (frente) frente(); desfaz(); for (const o of saem) o.visible = true; api.dispor(); },
  };
}
