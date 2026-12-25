/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* O CANTEIRO VIVO da linha do tempo prevista da escola: escavadeira, caminhões, gente e material de
   cada dia, no lugar em que o serviço daquele dia acontece. É ilustrativo: não muda data nem quantidade.
   Quem trabalha onde já vem resolvido (modelo3d/<obra>/escola/canteiro.bin, feito por
   ferramentas/modelo3d-escola-canteiro.mjs, que confere o lugar com o chão e as peças DESTE modelo);
   aqui só se desenha. É baixado quando o painel do previsto abre, e nunca aparece na obra pronta.
   · Tudo o que não se mexe no dia (cone, bloco, guarda-corpo…) vira UMA malha. Gente é uma malha
     repetida com o esqueleto lido de textura (dois níveis de detalhe), ferramenta é outra, e cada máquina, uma.
   · Só há quadro novo enquanto a linha do tempo toca ou com o Movimento ligado e a câmera perto:
     passo() devolve true nesses casos, e só neles.
   · O toque atravessa: nada aqui entra no raio. */
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), { cos, sin } = Math;
const PERTO = 48, NITIDO = 15, GENTE_NITIDA = 9;

/* ciclo de 15 s da escavadeira em volta do ponto de corte: [t, alcance, altura do pino da concha, giro da concha, giro da torre 0-1, terra na concha]; R e A = alcance e altura no despejo */
const CIC = [[0, .7, 2.1, .45, 0, 0], [1.3, .75, 1.12, .30, 0, 0], [2.0, .35, .92, .05, 0, .15], [3.6, -1.0, .88, -.80, 0, .9], [4.5, -.95, 1.5, -1.72, 0, 1], [5.6, 'R', 'A', -1.80, .12, 1], [7.7, 'R', 'A', -1.80, 1, 1], [8.9, 'R', 'A', -.1, 1, .05], [9.7, 'R', 'A', .12, 1, 0], [11.2, 'R', 'A', -.3, .55, 0], [13.2, .5, 2.6, .30, 0, 0], [15, .7, 2.1, .45, 0, 0]];
const cur = (t, k, sub) => { let i = 0; while (i < CIC.length - 2 && CIC[i + 1][0] <= t) i++; const a = CIC[i], b = CIC[i + 1], u = lim((t - a[0]) / (b[0] - a[0])), A = sub(a[k], k); return A + (sub(b[k], k) - A) * u * u * (3 - 2 * u); };

/* roupa de quem trabalha, por região do corpo: colete ou macacão com faixa refletiva, capacete de cor por função, bota suja de terra */
const ROUPA = `
float rd_(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float mancha_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rd_(i), rd_(i + vec2(1., 0.)), f.x), mix(rd_(i + vec2(0., 1.)), rd_(i + 1.), f.x), f.y); }
vec3 roupa_(float reg, vec3 q, vec3 k, float lum, out float ru) {
  float a = fract(k.x * 7.13), b = fract(k.x * 23.7), c = fract(k.x * 61.1), y = q.y, ld = abs(q.z); bool en = k.y > 2.5 && k.y < 3.5, mac = k.y > 3.5; vec2 u = vec2(q.x + q.z, q.y) * 9.; float s1 = mancha_(u), s2 = mancha_(u * 2.7 + 5.), tec = .80 + .40 * s2; ru = .92;
  vec3 pel = mix(mix(vec3(.47, .27, .175), vec3(.27, .135, .078), smoothstep(0., .55, a)), vec3(.075, .036, .021), smoothstep(.55, 1., a)), po = vec3(.225, .140, .092), uni = mac ? vec3(.104, .114, .126) : b < .62 ? vec3(.155, .165, .175) : vec3(.030, .050, .105), LIM = vec3(.40, .62, .04), PRA = vec3(.62, .64, .62);
  if (reg < .5) { ru = .62; return pel; }
  if (reg < 1.5 && mac) { float d = abs(y - 1.13); vec3 r = mix(uni * tec, po * tec, .05 + .26 * smoothstep(.45, .85, s1) * smoothstep(1.30, .9, y)); r = mix(r, LIM * tec, smoothstep(.040, .036, d)); return mix(r, PRA, smoothstep(.021, .017, d)); }
  if (reg < 1.5 && y < .905) return (en ? vec3(.045, .075, .15) : uni) * tec * mix(.55, 1., smoothstep(.905, .87, y));
  if (reg < 1.5) { vec3 col = k.y > 1.5 && !en ? vec3(.74, .17, .02) : vec3(.42, .64, .04); float f = max(smoothstep(.030, .022, abs(y - 1.02)), smoothstep(.030, .022, abs(y - 1.20))); return mix(mix(col, po, .10 + .25 * s1 * smoothstep(1.2, .9, y)) * tec, PRA, f); }
  if (reg < 2.5 && mac) { float d = min(abs(ld - .325), abs(ld - .435)); vec3 r = mix(uni * tec, po * tec, .05 + .24 * smoothstep(.45, .85, s1)); r = mix(r, LIM * tec, smoothstep(.034, .030, d)); return mix(r, PRA, smoothstep(.018, .014, d)); }
  if (reg < 2.5) return (en ? vec3(.34, .42, .55) : uni) * tec;
  if (reg < 3.5) { vec3 r = (!en ? uni : c < .66 ? vec3(.045, .075, .15) : vec3(.25, .20, .13)) * tec; r = mix(r, po * tec, smoothstep(.66, .10, y + .36 * (s2 - .5)) * (.35 + .55 * s1)); if (mac) { float d = min(abs(y - .40), abs(y - .66)); r = mix(r, LIM * tec, smoothstep(.040, .036, d)); r = mix(r, PRA, smoothstep(.021, .017, d)); } else if (!en) r = mix(r, PRA * .9, smoothstep(.030, .022, abs(y - .36))); return r; }
  if (reg < 4.5) return mix(vec3(.040, .029, .022), vec3(.16, .085, .052), clamp(.05 + .40 * s1 + .70 * smoothstep(.13, .02, y + .14 * (s2 - .5)), 0., .92)); if (reg < 5.5) return vec3(.014, .010, .008);
  if (reg < 7.5) { ru = .38; return k.z < .15 ? vec3(.66, .66, .63) : k.z < .4 ? vec3(.012, .07, .34) : k.z < .6 ? vec3(.72, .46, .02) : k.z < .85 ? vec3(.55, .03, .02) : vec3(.10, .32, .06); }
  if (reg < 8.5) return (mac ? vec3(.045, .20, .085) : c < .5 ? vec3(.40, .37, .31) : vec3(.36, .22, .09)) * tec; if (reg < 9.5) { ru = .4; return vec3(.02); } ru = .2; return mix(pel * .72, vec3(.30, .36, .38), .42); }
`;

/* A sombra da gente e da máquina é a do chão em que pisam (a mesma conta do escola.js): a oclusão do lugar com um piso, e a luz quente que a
   terra e os muros ao sol devolvem para dentro da cava. Sem ela, colete e uniforme viravam silhueta preta. */
const LUZ = `{ float oc = 1.;
  #ifdef USE_FOG
  oc = oclusaoDoLugar();
  #endif
  float k = oc * .45 + .55; reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= k * oc;
  vec3 cV = diffuseColor.rgb; float lV = dot(cV, vec3(.2126, .7152, .0722)), cima = (vec4(normal, 0.) * viewMatrix).y;
  reflectedLight.indirectDiffuse += (cV + .012) * vec3(1.06, 1., .90) * (.24 + .14 * (1. - abs(cima))) * k * (1. + 3. * smoothstep(.20, .03, lV)); }`;
/* quanto dura, no play, quem chega ou sai (escala curta), a máquina que anda até o lugar de amanhã e o caminhão que encosta ou parte (s) */
const TROCA = .32, ANDA = .7, ENCOSTA = 1.1;

export async function criarCanteiro(ctx, api) {
  const { THREE } = ctx, base = new URL('escola/', ctx.dados).href, lixo = [], guarda = x => (lixo.push(x), x); let morto = false;
  const [P, img] = await Promise.all([ctx.lerPacote(base + 'canteiro.bin'), fetch(base + 'canteiro.webp').then(r => { if (!r.ok) throw new Error('canteiro: HTTP ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' }))]);
  const grupo = new THREE.Group(); grupo.name = 'escola_canteiro'; grupo.visible = false; const NB = P.nb, EX = P.ex, TB = P.tb, V3 = THREE.Vector3, M4 = THREE.Matrix4, chao = api.chao, NOMES = P.nomes;

  /* ---------- texturas de números: a pose de cada quadro, o lugar de cada pessoa e os ossos das máquinas ---------- */
  const texF = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return guarda(t); };
  const nl = P.pose.length / NB / 7, dPo = new Float32Array(nl * NB * 12), m = new M4(), qt = new THREE.Quaternion(), vt = new V3(), UM = new V3(1, 1, 1);
  const linha = (d, o, M) => { const e = M.elements; for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) d[o + i * 4 + k] = e[k * 4 + i]; };
  for (let i = 0; i < nl * NB; i++) { const o = i * 7, q = P.pose, E = 1000 / 8000; qt.set(q[o] * E, q[o + 1] * E, q[o + 2] * E, q[o + 3] * E).normalize(); linha(dPo, i * 12, m.compose(vt.set(q[o + 4], q[o + 5], q[o + 6]).multiplyScalar(.5), qt, UM)); }   // o desempacotar já dividiu por mil
  const VAGAS = 56, dAt = new Float32Array(VAGAS * 20), dOs = new Float32Array(4 * 15 * 12), tPo = texF(dPo, NB * 3, nl), tAt = texF(dAt, 5, VAGAS), tOs = texF(dOs, 45, 4);
  const LE = `mat4 l3_(sampler2D t, ivec2 p) { vec4 x = texelFetch(t, p, 0), y = texelFetch(t, p + ivec2(1, 0), 0), z = texelFetch(t, p + ivec2(2, 0), 0); return mat4(x.x, y.x, z.x, 0., x.y, y.y, z.y, 0., x.z, y.z, z.z, 0., x.w, y.w, z.w, 1.); }\n`;
  const POSE = `uniform highp sampler2D uPo, uAt; ${LE} mat4 osso_(float b, float r) { float f = fract(r); int c = int(b + .5) * 3; return l3_(uPo, ivec2(c, int(r))) * (1. - f) + l3_(uPo, ivec2(c, int(r) + 1)) * f; }\n`;
  const OSSOS = {   // de onde vem a posição de cada vértice
    gente: ['attribute vec4 aJ, aS; attribute float aV, aR; varying vec3 vRe, vQ3; flat varying float vRg;\n' + POSE, 'int sl_ = int(aV + .5); vec4 k_ = texelFetch(uAt, ivec2(3, sl_), 0); vec4 w_ = aS / max(1., dot(aS, vec4(1.))); mat4 m_ = l3_(uAt, ivec2(0, sl_)) * (osso_(aJ.x, k_.x) * w_.x + osso_(aJ.y, k_.x) * w_.y + osso_(aJ.z, k_.x) * w_.z + osso_(aJ.w, k_.x) * w_.w); vRe = position; vRg = aR; vQ3 = k_.yzw;'],
    ferr: ['attribute float aV, aB;\n' + POSE, 'int sl_ = int(aV + .5); mat4 m_ = l3_(uAt, ivec2(0, sl_)) * osso_(aB, texelFetch(uAt, ivec2(3, sl_), 0).x);'],
    maq: ['attribute float aV, aB; uniform highp sampler2D uOs;\n' + LE, 'mat4 m_ = l3_(uOs, ivec2(int(aB + .5) * 3, int(aV + .5)));'] };
  const liga = (s, tipo) => { Object.assign(s.uniforms, { uPo: { value: tPo }, uAt: { value: tAt }, uOs: { value: tOs } }); if (!OSSOS[tipo]) return; const [cab, conta] = OSSOS[tipo]; s.vertexShader = cab + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = (m_ * vec4(position, 1.)).xyz;'); if (s.vertexShader.includes('#include <beginnormal_vertex>') && !s.fundo) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', conta + '\nvec3 objectNormal = mat3(m_) * normal;'); };
  function material(tipo) {
    const g = tipo === 'gente', mt = guarda(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0, vertexColors: true })); mt.name = 'canteiro_' + tipo;
    mt.onBeforeCompile = s => { liga(s, tipo); s.uniforms.uMapa = { value: tMa }; s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', LUZ);
      if (g) { s.fragmentShader = 'varying vec3 vRe, vQ3; flat varying float vRg; float ru_;\n' + ROUPA + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = roupa_(floor(vRg + .5), vRe, vQ3, 1., ru_) * (.35 + .65 * vColor.r);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ru_;'); return; }
      const uv = tipo === 'maq'; s.vertexShader = `attribute float aR; varying float vR;${uv ? ' attribute vec2 aU; varying vec2 vU; varying vec3 vLo;' : ''}\n` + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\nvR = aR;${uv ? ' vU = aU; vLo = position + vec3(0., aB > 1.5 && aB < 12.5 ? 2.2 : 0., 0.);' : ''}`);
      s.fragmentShader = `varying float vR;${uv ? ' varying vec2 vU; varying vec3 vLo; uniform sampler2D uMapa;' : ''}\n${ROUPA.split('vec3 roupa_')[0]}` + s.fragmentShader.replace('#include <color_fragment>', `vec3 cB_ = vColor.rgb; float ru_ = vR;` + (uv ? ` if (vU.x > 0.) { vec3 t_ = texture2D(uMapa, vU).rgb; float cl_ = max(t_.r, t_.g); cB_ *= t_ * mix(.62, .74, smoothstep(.5, .9, cl_)); ru_ = mix(.16, .5, smoothstep(.05, .2, cl_)); }
        { /* pó claro, mais perto do chão: marrom em pneu e haste parecia ferrugem */ float s1_ = mancha_(vLo.xy * 2.3 + vLo.z * 1.7), s2_ = mancha_(vLo.xz * 9. + vLo.y * 7.), ba_ = smoothstep(1.5, .15, vLo.y) * smoothstep(.25, .75, s1_ * .6 + s2_ * .4); vec3 po_ = vec3(.30, .225, .165) * (.75 + .4 * s2_); cB_ = mix(cB_, po_, ba_ * .20 + .035 * s1_); ru_ = mix(ru_, .92, ba_ * .7); }` : ' cB_ *= .86 + .22 * mancha_(cB_.xy * 40.);') + ' diffuseColor.rgb = cB_;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ru_;'); };
    mt.customProgramCacheKey = () => 'canteiro3' + tipo; const fu = guarda(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
    fu.onBeforeCompile = s => { if (!OSSOS[tipo]) return; s.fundo = true; const [, conta] = OSSOS[tipo]; liga(s, tipo); s.vertexShader = s.vertexShader.replace('vec3 transformed =', conta + '\nvec3 transformed ='); }; fu.customProgramCacheKey = () => 'canteiro2f' + tipo; return [mt, fu]; }
  const tMa = guarda(new THREE.Texture(img)); tMa.flipY = false; tMa.colorSpace = THREE.SRGBColorSpace; tMa.anisotropy = 4; tMa.needsUpdate = true;

  /* ---------- malhas ---------- */
  const at = (g, n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm)), desfia = (a, nv, k, Ty, f = v => v) => { const r = new Ty(nv * k); for (let c = 0; c < k; c++) for (let i = 0; i < nv; i++) r[i * k + c] = f(a[c * nv + i]); return r; };
  const s8 = v => v > 127 ? v - 256 : v, cor2 = v => (v / 255) ** 2, ML = {}; for (const [n, q] of Object.entries(P.malhas)) ML[n] = { nv: q.nv, nt: q.nt, p: Float32Array.from(q.p), n: desfia(q.n, q.nv, 3, Float32Array, v => s8(v) / 120), c: q.j ? desfia(q.c, q.nv, 1, Float32Array, v => v / 255) : desfia(q.c, q.nv, 3, Float32Array, cor2), r: Float32Array.from(q.r, q.j ? v => v : v => v / 100), i: Uint32Array.from(q.i), j: q.j && desfia(q.j, q.nv, 4, Float32Array), s: q.s && desfia(q.s, q.nv, 4, Float32Array), b: q.b && Float32Array.from(q.b), u: q.uv && Float32Array.from(q.uv, (v, k) => v < 0 ? -1 : v * 1000 / 2048) };
  for (const n of ['esc', 'esc1']) { const q = ML[n]; if (q.b) for (let i = 0; i < q.nv; i++) if ((q.b[i] === 6 || q.b[i] === 8 || q.b[i] === 10) && q.c[i * 3] > .4) { q.r[i] = .14; q.c.fill(.80, i * 3, i * 3 + 3); } }   // haste cromada
  const [mGe, fGe] = material('gente'), [mFe, fFe] = material('ferr'), [mMa, fMa] = material('maq'), [mFi, fFi] = material('fixo');
  const malha = (g, mt, fu, nome) => { guarda(g); const o = new THREE.Mesh(g, mt); o.name = nome; o.customDepthMaterial = fu; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.raycast = () => { }; o.visible = false; grupo.add(o); return o; };
  const repete = (nome, mt, fu, vagas) => { const q = ML[nome], g = new THREE.InstancedBufferGeometry(), v = new THREE.InstancedBufferAttribute(new Float32Array(vagas), 1); v.setUsage(THREE.DynamicDrawUsage); at(g, 'position', q.p, 3); at(g, 'normal', q.n, 3); at(g, 'aR', q.r, 1); if (q.j) { const c = new Float32Array(q.nv * 3); for (let i = 0; i < q.nv; i++) c.fill(q.c[i], i * 3, i * 3 + 3); at(g, 'color', c, 3); at(g, 'aJ', q.j, 4); at(g, 'aS', q.s, 4); } else { at(g, 'color', q.c, 3); at(g, 'aB', q.b || new Float32Array(q.nv), 1); at(g, 'aU', q.u || new Float32Array(q.nv * 2).fill(-1), 2); }
    g.setAttribute('aV', v); g.setIndex(new THREE.BufferAttribute(q.i, 1)); g.instanceCount = 0; const o = malha(g, mt, fu, 'canteiro_' + nome); return { o, g, v, poe(L) { L.forEach((s, i) => v.setX(i, s)); v.needsUpdate = true; g.instanceCount = L.length; o.visible = L.length > 0; } }; };
  const GE = [repete('gente', mGe, fGe, VAGAS), repete('gente1', mGe, fGe, VAGAS)], MA = { esc: [repete('esc', mMa, fMa, 2), repete('esc1', mMa, fMa, 2)], cacamba: [repete('cacamba', mMa, fMa, 1)], betoneira: [repete('betoneira', mMa, fMa, 1)] };
  const solta = (nome, mt, fu) => malha(new THREE.BufferGeometry(), mt, fu, 'canteiro_' + nome), FIXO = solta('fixo', mFi, fFi), FERR = solta('ferr', mFe, fFe);
  /* junta cópias de malhas numa só. L = [malha, matriz ou null, vaga, muda-cor] */
  function junta(o, L, extra) { let nv = 0, ni = 0; for (const [q] of L) { nv += q.nv; ni += q.i.length; } const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), c = new Float32Array(nv * 3), r = new Float32Array(nv), I = new Uint32Array(ni), v = extra && new Float32Array(nv), b = extra && new Float32Array(nv); let a = 0, k = 0, nm = new THREE.Matrix3();
    for (const [q, M, s, f] of L) { p.set(q.p, a * 3); n.set(q.n, a * 3); c.set(q.c, a * 3); r.set(q.r, a); if (M) { nm.setFromMatrix4(M); for (let i = a; i < a + q.nv; i++) { vt.fromArray(p, i * 3).applyMatrix4(M).toArray(p, i * 3); vt.fromArray(n, i * 3).applyMatrix3(nm).normalize().toArray(n, i * 3); } } if (f) for (let i = a; i < a + q.nv; i++) f(c, i * 3); if (extra) { v.fill(s, a, a + q.nv); if (q.b) b.set(q.b, a); } for (let i = 0; i < q.i.length; i++) I[k++] = q.i[i] + a; a += q.nv; }
    const g = o.geometry; for (const x of Object.keys(g.attributes)) g.deleteAttribute(x); g.dispose(); at(g, 'position', p, 3); at(g, 'normal', n, 3); at(g, 'color', c, 3); at(g, 'aR', r, 1); if (extra) { at(g, 'aV', v, 1); at(g, 'aB', b, 1); } g.setIndex(new THREE.BufferAttribute(I, 1)); o.visible = ni > 0; }
  /* caixa entre dois pontos (guarda-corpo, fita): larg × alt */
  const CX = (() => { const g = new THREE.BoxGeometry(1, 1, 1), q = { nv: 24, nt: 12, p: g.attributes.position.array, n: g.attributes.normal.array, i: Uint32Array.from(g.index.array) }; g.dispose(); return q; })(), barra = (a, b, w, h, cor, r = .85) => { const d = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || .01; d.divideScalar(L); const z = new V3(-d.z, 0, d.x); if (z.lengthSq() < 1e-6) z.set(0, 0, 1); z.normalize(); const y = new V3().crossVectors(z, d), M = new M4().makeBasis(d.clone().multiplyScalar(L), y.multiplyScalar(h), z.multiplyScalar(w)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return [{ ...CX, c: Float32Array.from({ length: 72 }, (_, i) => cor[i % 3]), r: new Float32Array(24).fill(r) }, M, 0]; };

  /* ---------- quem está em cena no dia ---------- */
  const UP = new V3(0, 1, 0), alt = (x, z) => { const c = lim((x - chao.x) / chao.passo, 0, chao.w - 1.001), r = lim((chao.z - z) / chao.passo, 0, chao.h - 1.001), i = c | 0, j = r | 0, u = c - i, v = r - j, k = j * chao.w + i, a = chao.alt; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + chao.w] * (1 - u) + a[k + chao.w + 1] * u) * v; };
  const EXTRA = {}, GUARDA = {}; for (const [id, c] of Object.entries(P.cen)) { EXTRA[id] = new Map(c.extra.map(e => [e[0] + e[1], e])); GUARDA[id] = c.guarda; }
  let gente = [], maqs = [], chave = '', T = 20, ult = 0, vivo = false, ligado = false, sombra = 0;
  const poeBase = (x, y, z, ang, M) => M.makeRotationAxis(UP, ang).setPosition(x, y, z);
  const fita = (a, b, L) => { const D = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(D / .3)), P2 = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - .22 * u * (1 - u), a[2] + (b[2] - a[2]) * u]; for (let k = 0; k < n; k++) L.push(barra(P2(k / n), P2((k + 1) / n), .004, .065, k % 2 ? [.62, .60, .56] : [.55, .045, .03])); };
  /* andaime de quem assenta bloco no alto: pés em prancha, travessas, X nas laterais, três tábuas, guarda-corpo com rodapé, escada de acesso e
     amarração no muro. A área embaixo fica isolada com cones e fita (isolaAndaimes) */
  const quadro_ = (x, y, z, ang) => { const f = [cos(ang), -sin(ang)], r = [-f[1], f[0]]; return (a, b, c) => [x + f[0] * a + r[0] * b, y + c, z + f[1] * a + r[1] * b]; };
  function andaime(x, y, z, ang, h, L) { const p = quadro_(x, y, z, ang), TU = [.30, .31, .32], MA = [.45, .30, .15], AM = [.62, .40, .03], q = (a, b, g = .045, c = TU) => L.push(barra(a, b, g, g, c, .5)), W = .95, D0 = -.52, D1 = .30;
    for (const b of [-W, W]) { for (const a of [D0, D1]) { q(p(a, b, -.04), p(a, b, h + 1.0)); L.push(barra(p(a, b - .24, -.02), p(a, b + .24, -.02), .22, .05, MA)); } q(p(D0, b, h - .07), p(D1, b, h - .07)); q(p(D0, b, .22), p(D1, b, .22), .035); if (h > .8) q(p(D0, b, .25), p(D1, b, h - .25), .03); q(p(D1, b, h * .8), p(.74, b, h * .8), .035); }
    for (const a of [D0, D1]) { q(p(a, -W, .22), p(a, W, .22), .035); if (h > .8) q(p(a, -W, .25), p(a, W, h - .2), .03); } for (const c of [1.0, .5]) { q(p(D0, -W, h + c), p(D0, W, h + c), .04, AM); q(p(D0, -W, h + c), p(D1, -W, h + c), .04, AM); q(p(-.04, W, h + c), p(D1, W, h + c), .04, AM); }
    const ro = (a, b) => L.push(barra(a, b, .025, .17, MA)); ro(p(D0, -W, h + .08), p(D0, W, h + .08)); ro(p(D0, -W, h + .08), p(D1, -W, h + .08)); ro(p(-.04, W, h + .08), p(D1, W, h + .08));
    for (const a of [-.36, -.09, .18]) L.push(barra(p(a, -W - .12, h - .025), p(a, W + .12, h - .025), .25, .04, MA));
    const e = u => W + .10 + (.32 + .16 * h) * (1 - u), H = h + .95; for (const a of [-.46, -.10]) q(p(a, e(0), 0), p(a, e(1), H), .05, AM); for (let c = .28; c < H - .05; c += .28) q(p(-.46, e(c / H), c), p(-.10, e(c / H), c), .03, AM); }
  function isolaAndaimes(A, L) { const G = []; for (const a of A) { const g = G.find(g => g.some(q => Math.hypot(q.x - a.x, q.z - a.z) < 4.6 && cos(q.ang - a.ang) > .8)); g ? g.push(a) : G.push([a]); }
    for (const g of G) { const o = g[0], p = quadro_(o.x, 0, o.z, o.ang), f = [cos(o.ang), -sin(o.ang)], u = g.map(q => [(q.x - o.x) * f[0] + (q.z - o.z) * f[1], -(q.x - o.x) * f[1] + (q.z - o.z) * f[0]]), a0 = Math.min(...u.map(v => v[0])) - 1.5, b0 = Math.min(...u.map(v => v[1])) - 1.75, b1 = Math.max(...u.map(v => v[1])) + 2.2, n = Math.max(2, Math.ceil((b1 - b0) / 2)), pts = [[.1, b0], [a0 * .55, b0]]; for (let i = 0; i <= n; i++) pts.push([a0, b0 + (b1 - b0) * i / n]); pts.push([a0 * .55, b1], [.1, b1]);
      let ant = null; for (const [a, b] of pts) { const c = p(a, b, 0), y = alt(c[0], c[2]); if (Math.abs(y - o.y) > .9 || c[0] < guia(c[2]) + .2 || gente.some(q => !q.tr && Math.hypot(q.x - c[0], q.z - c[2]) < .55)) { ant = null; continue; } c[1] = y; L.push([ML.cone, poeBase(c[0], y, c[2], 0, new M4()), 0, null]); const t = [c[0], y + .6, c[2]]; if (ant) fita(ant, t, L); ant = t; } } }
  function dia(t, tocando) {
    if (morto) return; const cen = P.cen[api.cenario], tot = api.plano().total; if (t == null || !cen || t >= tot) return esconder(); const d = Math.floor(t), q = Math.floor((t - d) * 4), k = api.cenario + d + '.' + q; if (k === chave) return; chave = k; ligado = grupo.visible = true;
    const bit = [8, 16, 64, 32][q], A = cen.a, fixos = [], ferr = [], cones = [], ands = [], eraG = tocando ? gente.filter(g => !g.sai) : [], eraM = tocando ? maqs.filter(a => !a.sai) : []; rua = []; larguraRua = 0; gente = []; maqs = [];
    for (let i = cen.ini[d]; i < cen.ini[d + 1]; i++) { const o = i * 7, m7 = A[o + 6] * 1000 + .5 | 0; if (m7 & bit) continue; const n = NOMES[A[o] * 1000 + .5 | 0], x = A[o + 1], z = A[o + 3], ang = A[o + 4], sem = A[o + 5]; let y = A[o + 2]; if (m7 & 4) { const g = alt(x, z); if (Math.abs(g - y) > .5) continue; y = g; }
      if (n[1] === '_') { const mv = n.slice(2), M = P.mov[mv], en = mv === 'prancheta' || mv === 'nivel', mac = !en && sem * 13 % 1 < (m7 & 2 ? .85 : .28), e = EXTRA[api.cenario].get(i + 't'), an = EXTRA[api.cenario].get(i + 'a'); if (gente.length >= VAGAS) continue; if (an) { andaime(x, y, z, ang, an[2] / 100, fixos); ands.push({ x, y, z, ang }); y += an[2] / 100; }
        const g = { x, y, z, ang, e: .95 + sem * 37 % 1 * .10, solo: m7 & 4 && !an, s: sem, mv: M, k: [sem, en ? 3 : mac ? 4 : sem * 7 % 1 > .22 ? 1 : 2, en ? 0 : mac ? .25 : [.25, .25, .25, .25, .5, .7, .25, 0][sem * 31 % 1 * 8 | 0]], tr: e && { L: e[2] / 100, dx: e[3] / 1e3, dz: e[4] / 1e3, ys: e[5].map(v => y + v / 100) }, vel: mv === 'sapo' ? .21 : mv === 'carrinho' ? .95 : 1.05, tv: mv === 'sapo' ? 3 : 1.5 }; gente.push(g); }
      else if (n === 'esc') { const e = EXTRA[api.cenario].get(i + 'e'); if (maqs.length < 4) { const v = e.slice(2).map(w => w / 1e3), fw = new V3(v[0], 0, v[1]), nr = new V3(v[2], v[3], v[4]), rt = new V3().crossVectors(fw, nr).normalize(); fw.crossVectors(nr, rt).normalize(); maqs.push({ n, x, z, M: new M4().makeBasis(fw, nr, rt).setPosition(x, y, z), rd: v[5], yd: v[6], rt: v[7], yt: v[8], sw0: v[9], dg: v[10], para: e[13], carrega: e[14], s: sem }); } }
      else if (n === 'cacamba' || n === 'betoneira') { const inc = Math.atan((EXTRA[api.cenario].get(i + 'c') || [0, 0, 0])[2] / 1e3); maqs.push({ n, x, z, M: poeBase(x, y, z, ang, new M4()).multiply(new M4().makeRotationZ(inc)) }); }
      else { const M = poeBase(x, y, z, ang, new M4()), cz = n === 'container2'; fixos.push([ML[cz ? 'container' : n], M, 0, cz ? (c, j) => { if (c[j + 1] > c[j] * 1.5) { const v = c[j + 1] * 4.2; c[j] = v; c[j + 1] = v * 1.02; c[j + 2] = v; } } : null]); if (n === 'cone' && x < guia(z) - 1) { rua.push(z); larguraRua = Math.max(larguraRua, guia(z) - x); } if (n === 'cone' && m7 & 1) cones.push([x, y + .60, z]); } }
    for (let i = 1; i < cones.length; i++) { const a = cones[i - 1], b = cones[i]; if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 3.4) fita(a, b, fixos); } isolaAndaimes(ands, fixos);
    const MAD = [.42, .27, .13], LAR = [.62, .20, .03]; for (const g of GUARDA[api.cenario]) { if (g[0] !== d || g[7] & bit) continue; const a = g.slice(1, 4).map(v => v / 100), b = g.slice(4, 7).map(v => v / 100), ya = g[7] & 1 ? a[1] : alt(a[0], a[2]), yb = g[7] & 1 ? b[1] : alt(b[0], b[2]); /* 1 = preso com garra no topo do muro */ if (Math.abs(ya - a[1]) > .45 || Math.abs(yb - b[1]) > .45) continue; if (Math.abs(ya - a[1]) < .3) a[1] = Math.min(a[1], ya); if (Math.abs(yb - b[1]) < .3) b[1] = Math.min(b[1], yb); const s = (p, h) => [p[0], p[1] + h, p[2]]; fixos.push(barra(s(a, -.12), s(a, 1.24), .06, .06, MAD), barra(s(b, -.12), s(b, 1.24), .06, .06, MAD), barra(s(a, 1.16), s(b, 1.16), .025, .11, LAR), barra(s(a, .68), s(b, .68), .025, .10, MAD), barra(s(a, .10), s(b, .10), .025, .16, MAD)); }
    if (tocando && !calmo.matches) troca(eraG, eraM); gente.forEach((g, i) => { if (g.mv[3]) ferr.push([ML['ft_' + g.mv[3]], null, i]); });
    junta(FIXO, fixos, false); junta(FERR, ferr, true); poeTudo(); hoje = t; repoe(); fechaFaixa(); ctx.invalidarSombra(); ctx.invalidar(2); }

  /* de um dia para o outro, no play: quem continua no lugar nem pisca; quem chega cresce e quem sai encolhe em TROCA segundos; a máquina que
     mudou de lugar vai andando; o caminhão encosta pela avenida e parte pela frente */
  const calmo = matchMedia('(prefers-reduced-motion: reduce)'), perto2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function troca(eraG, eraM) { const G = new Set(eraG), Q = new Set(eraM);
    for (const g of gente) { let me = null; for (const v of G) if (v.mv === g.mv && perto2(v, g) < .3) { me = v; break; } if (me) { G.delete(me); g.s = me.s; g.k = me.k; g.e = me.e; g.vem = me.vem; } else g.vem = T; } for (const v of G) if (gente.length < VAGAS) { v.sai = T; gente.push(v); }
    for (const a of maqs) { let me = null; for (const v of Q) if (v.n === a.n && perto2(v, a) < 16) { me = v; break; } if (me) { Q.delete(me); if (perto2(me, a) > .15) { a.de = (me.agora || me.M).clone(); a.vem = T; } } else { a.vem = T; a.novo = true; } }
    const cabe = { esc: 2, cacamba: 1, betoneira: 1 }; for (const v of Q) if (maqs.length < 4 && maqs.filter(a => a.n === v.n).length < cabe[v.n]) { v.sai = T; v.de = null; maqs.push(v); } }
  const suave = u => (u = lim(u), u * u * (3 - 2 * u)), pA = new V3(), pB = new V3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), sA = new V3();
  function lugar(a) { let M = a.M; if (a.de) { const u = suave((T - a.vem) / ANDA); if (u >= 1) a.de = null; else { a.de.decompose(pA, qA, sA); a.M.decompose(pB, qB, sA); M = (a.agora ||= new M4()).compose(pA.lerp(pB, u), qA.slerp(qB, u), UM); } }
    else if (a.novo || a.sai) { const u = a.sai ? 1 - (T - a.sai) / ENCOSTA : (T - a.vem) / ENCOSTA; if (u >= 1 && !a.sai) a.novo = false; else { const k = suave(u), e = Math.max(suave(u * 3), .001), rua_ = a.n !== 'esc' && a.x < guia(a.z) + .5; M = (a.agora ||= new M4()).copy(a.M).multiply(M7.makeScale(e, e, e).setPosition(rua_ ? (a.sai ? 11 : -11) * (1 - k) : 0, 0, 0)); } }
    if (M === a.M) a.agora = null; return M; }
  const trocando = () => gente.some(g => g.sai ? T - g.sai < TROCA : g.vem && T - g.vem < TROCA) || maqs.some(a => a.de || a.novo || a.sai && T - a.sai < ENCOSTA);

  /* ---------- a cena no instante T ---------- */
  const MT = new M4(), HM = new M4(), M5 = new M4(), M6 = new M4(), M7 = new M4(), B_ = EX.B, S_ = EX.S, plano2 = (a, x, y) => M5.set(cos(a), -sin(a), 0, x, sin(a), cos(a), 0, y, 0, 0, 1, 0, 0, 0, 0, 1);
  function pessoa(g, i) { let ang = g.ang, x = g.x, y = g.y, z = g.z, u; const M = g.mv; if (!g.tr) u = T / M[2] + g.s; else { const t = g.tr, tp = t.L / g.vel, C = 2 * (tp + g.tv), q = (T + g.s * 97) % C; let l, v; if (q < tp) { l = q * g.vel; v = 0; } else if (q < tp + g.tv) { l = t.L; v = (q - tp) / g.tv; } else if (q < 2 * tp + g.tv) { l = t.L - (q - tp - g.tv) * g.vel; v = 1; } else { l = 0; v = 1 + (q - 2 * tp - g.tv) / g.tv; }
      const f = v % 1; v = (Math.floor(v) + f * f * (3 - 2 * f)) * Math.PI; const j = Math.min(t.ys.length - 2, l / .25 | 0), w = l / .25 - j; x += t.dx * l; z += t.dz * l; y = t.ys[j] + (t.ys[j + 1] - t.ys[j]) * w; if (g.solo) { const h = alt(x, z); if (Math.abs(h - y) < .5) y = h; } ang = Math.atan2(-t.dz, t.dx) + v; u = (q < tp ? q : q < tp + g.tv ? tp : q - g.tv) * g.vel / -M[2] + (v % Math.PI > .001 ? (q % (tp + g.tv) - tp) * .4 : 0); }
    u -= Math.floor(u); { const e = g.e * (g.sai ? 1 - suave((T - g.sai) / TROCA) : g.vem ? suave((T - g.vem) / TROCA) : 1); linha(dAt, i * 20, poeBase(x, y, z, ang, MT).multiply(M7.makeScale(e, e, e))); } dAt.set([M[0] + Math.min(u, .9999) * M[1], g.k[0], g.k[1], g.k[2]], i * 20 + 12); g.X = x; g.Y = y; g.Z = z; }
  const osM = (l, b, M) => linha(dOs, (l * 15 + b) * 12, M);
  function escavadeira(a, l) { const TT = a.para ? 1.3 : T + a.s * 60, t = TT % 15, sub = (x, k) => x === 'R' ? a.rt : x === 'A' ? a.yt : k === 1 ? a.rd + x : k === 2 ? a.yd + x : x, r = cur(t, 1, sub), y = cur(t, 2, sub), f = cur(t, 3, sub), sw = a.sw0 + a.dg * cur(t, 4, sub), terra = cur(t, 5, sub), P1 = EX.P1; let dx = r - P1[0], dy = y - P1[1];
    const D = lim(Math.hypot(dx, dy), 2.4, B_ + S_ - .05), a0 = Math.atan2(dy, dx); dx = cos(a0) * D; dy = sin(a0) * D; const a1 = a0 + Math.acos(lim((B_ * B_ + D * D - S_ * S_) / (2 * B_ * D), -1, 1)), ex = P1[0] + B_ * cos(a1), ey = P1[1] + B_ * sin(a1), a2 = Math.atan2(P1[1] + dy - ey, P1[0] + dx - ex), px = ex + S_ * cos(a2), py = ey + S_ * sin(a2);
    const MA_ = lugar(a); HM.multiplyMatrices(MA_, M6.makeRotationY(sw)); const poeO = (b, an, x, yy) => osM(l, b, M6.multiplyMatrices(HM, plano2(an, x, yy))), pt = (an, x, yy, q) => [x + cos(an) * q[0] - sin(an) * q[1], yy + sin(an) * q[0] + cos(an) * q[1]], cil = (p, q, i, j) => { const t = Math.atan2(q[1] - p[1], q[0] - p[0]); poeO(i, t, p[0], p[1]); poeO(j, t + Math.PI, q[0], q[1]); };
    osM(l, 0, MA_); osM(l, 1, HM); poeO(2, a1, P1[0], P1[1]); poeO(3, a2, ex, ey); poeO(4, f, px, py); cil(EX.cb0, pt(a1, P1[0], P1[1], EX.cb1), 5, 6); cil(pt(a1, P1[0], P1[1], EX.cs0), pt(a2, ex, ey, EX.cs1), 7, 8);
    const k = pt(a2, ex, ey, EX.rk), e = pt(f, px, py, EX.ear), rl = EX.rl, ll = EX.ll, d = [e[0] - k[0], e[1] - k[1]], L = Math.max(.05, Math.hypot(d[0], d[1])), q = Math.min(L, rl + ll - .001), h = (rl * rl - ll * ll + q * q) / (2 * q), w = Math.sqrt(Math.max(rl * rl - h * h, 0)), u = [d[0] / L, d[1] / L], w0 = pt(a2, ex, ey, [1.2, .8]); let me = null, md = 1e9; for (const g of [1, -1]) { const j = [k[0] + u[0] * h - u[1] * w * g, k[1] + u[1] * h + u[0] * w * g], dd = Math.hypot(j[0] - w0[0], j[1] - w0[1]); if (dd < md) { md = dd; me = j; } }
    poeO(11, Math.atan2(me[1] - k[1], me[0] - k[0]), k[0], k[1]); poeO(12, Math.atan2(e[1] - me[1], e[0] - me[0]), me[0], me[1]); cil(pt(a2, ex, ey, EX.cc0), me, 9, 10);
    const s = Math.max(terra, .001); M6.multiplyMatrices(HM, plano2(f, px, py)); M5.makeScale(s, s, .4 + .6 * s).setPosition(.25 * (1 - s), -.60 * (1 - s), 0); osM(l, 13, M6.multiply(M5)); a.carga = a.carrega ? (Math.floor(TT / 15) % 8 + lim((t - 8) / 1.6)) / 8 : 0; }
  const eT = new V3(TB.c1[0] - TB.c0[0], TB.c1[1] - TB.c0[1], TB.c1[2] - TB.c0[2]).normalize(), oT = new V3(...TB.c0), vD = new V3();
  function caminhao(a, l) { const MA_ = lugar(a); osM(l, 0, MA_); if (a.n === 'cacamba') { osM(l, 1, MA_); const e = maqs.find(q => q.n === 'esc' && q.carrega), k = e ? e.carga : .8; M5.makeScale(1, .15 + 1.05 * k, 1).setPosition(0, 1.12 - 1.16 * (.15 + 1.05 * k) - (k < .02 ? .5 : 0), 0); osM(l, 2, M6.multiplyMatrices(MA_, M5)); } else { M5.makeRotationAxis(eT, T * 1.15); vD.copy(oT).applyMatrix4(M5); M5.setPosition(oT.x - vD.x, oT.y - vD.y, oT.z - vD.z); osM(l, 1, M6.multiplyMatrices(MA_, M5)); } }
  const cam = new V3(); let dist = 1e9;
  function niveis() { cam.copy(ctx.camera.position).sub(api.grupo.position); dist = 1e9; const D = gente.map((g, i) => { const d = Math.hypot(g.X - cam.x, g.Y + 1 - cam.y, g.Z - cam.z); dist = Math.min(dist, d); return [d, i]; }).sort((a, b) => a[0] - b[0]), zoom = 45 / ctx.camera.fov, p = [], l = []; D.forEach(([d, i], k) => (d < NITIDO * zoom && k < GENTE_NITIDA || d < 24 * zoom && k < 4 ? p : l).push(i)); GE[0].poe(p); GE[1].poe(l);
    const F = { esc: [[], []], cacamba: [[]], betoneira: [[]] }; maqs.forEach((a, i) => { const d = Math.hypot(a.x - cam.x, a.M.elements[13] + 1.5 - cam.y, a.z - cam.z); dist = Math.min(dist, d); F[a.n][a.n === 'esc' && d > 26 * zoom ? 1 : 0].push(i); }); for (const n in F) F[n].forEach((L, k) => MA[n][k].poe(L)); }
  function poeTudo() { gente.forEach(pessoa); maqs.forEach((a, i) => { if (a.n === 'esc') escavadeira(a, i); }); maqs.forEach((a, i) => { if (a.n !== 'esc') caminhao(a, i); }); tAt.needsUpdate = tOs.needsUpdate = true; niveis(); }
  function esconder() { chave = ''; if (!grupo.visible) return; ligado = grupo.visible = false; gente = []; maqs = []; devolveFrente(); ctx.invalidarSombra(); ctx.invalidar(2); }

  /* o que é da avenida pronta e não cabe no canteiro: o capim que o visor planta em volta da câmera (fica na altura do talude PRONTO,
     no ar sobre a cava), o pedestre e o carro ilustrativos do lado de dentro do cerquite, e a mancha no chão de cada um. Volta tudo
     quando o previsto fecha */
  const DZ = ctx.def.desloc, ZERO = new M4().makeScale(0, 0, 0), CERQ = api.elementos.filter(e => e.m === 'cerquite'), guia = z => chao.borda[Math.round(lim((chao.z - z) / chao.passo, 0, chao.h - 1))]; let rua = [], larguraRua = 0, faixas = [] /* [de, até, largura fechada]: o cerquite toma as duas faixas da beira; o caminhão e os cones, uma */, tirados = [], zerados = new Map(), hoje = 0;
  function fechaFaixa() { const A = new Map(api.plano().acts.map(a => [a.id, a])), q = ([id, u]) => { const a = A.get(id); return a ? a.es + (a.ef - a.es) * u : 0; }; faixas = CERQ.filter(e => hoje >= q(e.on) && (!e.off || hoje < q(e.off))).map(e => [e.bb[2] - 1, e.bb[5] + 1, 6.2]); for (const a of maqs) if (a.n !== 'esc') faixas.push([a.z - 13, a.z + 13, 3.6]); if (rua.length > 1) faixas.push([Math.min(...rua) - 7, Math.max(...rua) + 9, larguraRua + 1.6]); }
  const dentro = (x, z) => { x -= DZ[0]; z -= DZ[2]; if (z < -46 || z > 36 || x > 14) return false; const g = guia(z); return x > g - .3 || faixas.some(f => z > f[0] && z < f[1] && x > g - f[2]); }, talude = (x, z) => (x -= DZ[0], z -= DZ[2], z > -52 && z < 38 && x < 16 && x > guia(z) - .5);
  let capim = null;
  function zera(im, testa) { if (!im) return; const g = zerados.get(im); if (g && g.v === im.instanceMatrix.version) return; const L = []; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); const e = m.elements; if (e[0] || e[2]) if (testa(e[12], e[14])) { L.push([i, m.clone()]); im.setMatrixAt(i, ZERO); } } if (L.length) im.instanceMatrix.needsUpdate = true; zerados.set(im, { v: im.instanceMatrix.version, L }); }
  function repoe() { for (const [im, g] of zerados) if (g.v === im.instanceMatrix.version && g.L.length) { for (const [i, M] of g.L) im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true; } zerados.clear(); }
  const refaz = g => { const k = Math.tan(ctx.camera.fov * Math.PI / 360) / .414; g.dividir(ctx.camera.position, k * k, true); };
  function tiraDaFrente() { if (!capim) ctx.grupo.pai?.traverse(o => { if (o.userData.tufo) capim = o; }); zera(capim, talude); const V = window.__vida; if (!V) return; zera(V.so, dentro); zera(V.sl, dentro);
    for (const g of V.grupos) { let mudou = false; for (const q of g.it) { const k = tirados.indexOf(q), d = dentro(q.x, q.z); if (d && !q.some) { q.some = true; tirados.push(q); mudou = true; } else if (!d && k >= 0) { q.some = false; tirados.splice(k, 1); mudou = true; } } if (mudou) refaz(g); } }
  function devolveFrente() { repoe(); for (const q of tirados.splice(0)) q.some = false; if (window.__vida) window.__vida.grupos.forEach(refaz); }

  const mov = document.getElementById('movBtn'), querMov = () => !!mov && mov.getAttribute('aria-pressed') === 'true';
  /** antes de cada quadro desenhado. true = há movimento: quer o próximo */
  function passo(agora, tocando) { if (!ligado || morto) return false; tocando = tocando || trocando(); tiraDaFrente(); const dt = vivo ? lim((agora - ult) / 1000, 0, .1) : 0; ult = agora; const k = tocando || querMov() && (gente.length || maqs.length) && dist < PERTO; if (!k) { niveis(); vivo = false; return false; } vivo = true; T += dt; poeTudo(); if (!tocando && agora - sombra > 300) { sombra = agora; ctx.renderer.shadowMap.needsUpdate = true; } return true; }
  await Promise.resolve(); api.grupo.add(grupo);
  return { dia, esconder, passo, grupo, get estado() { return { ligado, gente: gente.filter(g => !g.sai).length, maquinas: maqs.filter(a => !a.sai).map(a => a.n), trocando: trocando(), perto: dist, T, frota: maqs.filter(a => !a.sai).map(a => [a.x, a.M.elements[13], a.z, a.n]), lugares: gente.filter(g => !g.sai).map(g => [g.X, g.Y, g.Z]), naPista: gente.filter(g => { if (g.sai) return false; const b = guia(g.Z); return g.X < b - .3 && !faixas.some(f => g.Z > f[0] && g.Z < f[1] && g.X > b - f[2]); }).length, tirados: tirados.length }; }, alt,
    dispor() { esconder(); morto = true; ligado = false; grupo.removeFromParent(); FIXO.geometry.dispose(); FERR.geometry.dispose(); for (const x of lixo) x.dispose(); img.close && img.close(); } };
}
