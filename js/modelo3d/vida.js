/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* VIDA — veículos e pessoas ilustrativos, parados ou andando.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   · AS MALHAS vêm prontas de cel/vida.bin, e a pintura, de cel/vida.webp — os
     dois feitos por ferramentas/modelo3d-vida/ (desenho próprio, sem foto; o
     corpo e a roupa das pessoas são do MakeHuman, CC0: ver CREDITOS.md). O
     alfa da pintura diz o que é cada ponto: 255 tinta (leva a cor do carro),
     170 fosco, 85 vidro e lente. Mudou o formato lá, mude o ler() daqui.
   · CADA TIPO É UMA CHAMADA POR NÍVEL. Quatro níveis de carro e dois de pessoa,
     trocados quando a câmera anda (dividir()). Pessoa muito longe não é
     desenhada: teria menos de dois pontos de altura.
   · A PESSOA TEM ESQUELETO: 18 ossos, com os movimentos (andar, esperar) assados numa textura. Cada instância escolhe a linha dela — por
     isso cada uma está num ponto diferente do passo, mesmo com tudo parado.
   · MOVIMENTO: quem decide quando é o criarMovimento(), no fim deste arquivo. andar(dt) põe todo mundo no
     lugar do instante seguinte; pousar() congela onde está. A sombra do sol é
     parada: quem anda sai dela e leva duas manchas no chão — a de contato e a do
     sol, deitada para o lado certo. Congelou, a sombra de verdade volta.
   · As posições de partida vêm do index.json (camada ilustrativa). A faixa por
     onde o carro anda sai delas mesmas (filas), na mão e na cota da pista. */
import * as THREE from 'three';

const lim = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
const aleat = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

/* ---------- o pacote de malhas ---------- */
let pacote = null;
/* baixa as malhas e a pintura; sem elas o modelo abre do mesmo jeito, só sem gente e sem carro */
export function buscarVida(url, abrir) {
  return pacote || (pacote = Promise.all([
    fetch(url + 'vida.bin').then(r => { if (!r.ok) throw new Error('vida.bin ' + r.status); return r.arrayBuffer(); }).then(abrir),
    fetch(url + 'vida.webp').then(r => { if (!r.ok) throw new Error('vida.webp ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
  ]).then(([b, im]) => ler(b, im)).catch(e => { console.warn('Veículos e pessoas ficaram de fora:', e && e.message || e); pacote = null; return null; }));
}
function ler(b, im) {
  if (!(b instanceof Uint8Array)) b = new Uint8Array(b);
  const nc = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24, J = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + nc))), base = 4 + nc;
  // colunas em diferença, zigue-zague de 16 bits e bytes separados (exporta.py, planos())
  const planos = (o, n, c) => { const s = new Int16Array(n * c), m = n * c; for (let k = 0, i = 0; k < c; k++) { let a = 0; for (let v = 0; v < n; v++, i++) { const z = b[o + i] | b[o + m + i] << 8; a = a + ((z >>> 1) ^ -(z & 1)) << 16 >> 16; s[v * c + k] = a; } } return s; };
  const geo = {};
  for (const [nome, it] of Object.entries(J.itens)) {
    let o = base + it.o; const col = it.c.map(c => { const a = planos(o, it.n, c); o += it.n * c * 2; return a; }), ni = it.t * 3, F = new Uint16Array(ni);
    for (let i = 0, m = 0; i < ni; i++) { const v = m - (b[o + i] | b[o + ni + i] << 8); F[i] = v; if (v >= m) m = v + 1; }
    geo[nome] = it.g ? gente(it, col, F) : carro(it, col, F, J);
    geo[nome].userData.ref = it.ol; geo[nome].userData.mv = it.mv;
  }
  const M = J.mov, q = planos(base + M.o, M.n, M.nb * 12), T = new Float32Array(q.length); for (let i = 0; i < q.length; i++) T[i] = q[i] / 3000;
  const ossos = new THREE.DataTexture(T, M.nb * 3, M.n, THREE.RGBAFormat, THREE.FloatType); ossos.needsUpdate = true;
  return { geo, ossos, mov: M.d, im };
}
function carro(it, [P, N, U, R], F, J) {
  const n = it.n, d = it.m ? 2 : 1, p = new Float32Array(n * 3 * d), no = new Int8Array(n * 4 * d), u = new Float32Array(n * 2 * d), w = new Float32Array(n * 2 * d), ix = new Uint16Array(F.length * d);
  for (let l = 0; l < d; l++) { const s = l ? -1 : 1, o = l * n;   // o carro é guardado pela metade
    for (let i = 0; i < n; i++) { const k = o + i, h = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; p[k * 3] = s * P[i * 3] / 1e3; p[k * 3 + 1] = P[i * 3 + 1] / 1e3; p[k * 3 + 2] = P[i * 3 + 2] / 1e3; no[k * 4] = s * 127 * N[i * 3] / h; no[k * 4 + 1] = 127 * N[i * 3 + 1] / h; no[k * 4 + 2] = 127 * N[i * 3 + 2] / h; u[k * 2] = U[i * 2] / 4 / J.w; u[k * 2 + 1] = U[i * 2 + 1] / 4 / J.h; if (R) { w[k * 2] = R[i * 2 + 1] / 200; w[k * 2 + 1] = -R[i * 2] / 200; } }
    for (let i = 0; i < F.length; i += 3) { ix[l * F.length + i] = F[i] + o; ix[l * F.length + i + 1] = F[i + (l ? 2 : 1)] + o; ix[l * F.length + i + 2] = F[i + (l ? 1 : 2)] + o; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aW', new THREE.BufferAttribute(w, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
function gente(it, [P, N, R, K, S], F) {
  const n = it.n, p = new Float32Array(n * 3), no = new Int8Array(n * 4), r = new Float32Array(n * 2), k = new Uint8Array(n * 4), s = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const h = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let j = 0; j < 3; j++) { p[i * 3 + j] = P[i * 3 + j] / 2e3; no[i * 4 + j] = 127 * N[i * 3 + j] / h; } r[i * 2] = R[i * 2]; r[i * 2 + 1] = R[i * 2 + 1] / 12; for (let j = 0; j < 4; j++) { k[i * 4 + j] = K[i * 4 + j]; s[i * 4 + j] = S[i * 4 + j] / 8; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 4, true)); g.setAttribute('aR', new THREE.BufferAttribute(r, 2)); g.setAttribute('aJ', new THREE.BufferAttribute(k, 4)); g.setAttribute('aS', new THREE.BufferAttribute(s, 4)); g.setIndex(new THREE.BufferAttribute(F, 1)); return g;
}

/* ---------- materiais ---------- */
/* o que a lataria e o vidro refletem: o céu do ambiente, cortado por uma linha de
   casas e árvores e pelo chão — sem isso a porta refletia céu até o asfalto */
const REFLEXO = `
#if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
{ vec3 rw = inverseTransformDirection( reflect( -geometryViewDir, geometryNormal ), viewMatrix ); float az = atan( rw.z, rw.x ), y = rw.y;
  float hz = .10 + .035 * sin( az * 5. + 1. ) + .03 * smoothstep( -.3, .3, sin( az * 13. ) ) + .02 * sin( az * 31. ), ceu = smoothstep( hz - .012, hz + .03, y ), chao = smoothstep( .015, -.03, y );
  vec3 amb = getIBLRadiance( geometryViewDir, geometryNormal, .06 ); float cl = dot( amb, vec3( .33 ) );
  vec3 rua = mix( vec3( .30, .29, .27 ), vec3( .15, .148, .145 ), smoothstep( -.05, -.45, y ) ) * ( .45 + 1.1 * cl ), fach = mix( vec3( .27, .255, .235 ), vec3( .17, .18, .15 ), .5 + .5 * sin( az * 11. + 2. * sin( az * 4. ) ) ) * ( .35 + cl );
  vec3 q = mix( mix( fach, rua, chao ), amb * ( 1. + .55 * smoothstep( .55, .02, y ) ), ceu );   // a faixa clara do horizonte logo acima das casas é o que desenha a lataria
  float fr = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 5. ); radiance *= mix( .42, 1., ceu ); q = mix( q, vec3( dot( q, vec3( .3, .55, .15 ) ) ), .35 * vidro ); radiance *= 1. - .8 * vidro;
  vernizV = q * mix( .085 + .90 * fr, .13 + .80 * fr, vidro ) * max( tinta, vidro ) * uVz * ( 1. - .55 * po );
#if NUM_DIR_LIGHTS > 0
  vec3 meio = normalize( directLight.direction + geometryViewDir ); float bri = saturate( dot( geometryNormal, meio ) );
  vernizV += directLight.color * ( pow( bri, 2600. ) * 5. + pow( bri, 220. ) * .16 * tinta ) * max( tinta, vidro ) * ( 1. - .7 * po );   // o sol no verniz: ponto duro, com um halo curto
#endif
}
#endif
`;
function guardaPatch(m) { const c0 = m.clone; m.clone = function () { const c = c0.call(this); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }; return m; }   // o cinema clona o material: o clone do three.js não leva o onBeforeCompile
function matCarro(im, alta, aniso) {
  const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0 }); m.name = 'carro_pintura';   // iS: metálica, sujeira, fumê, sorteio
  m.onBeforeCompile = s => { s.uniforms.uVz = { value: alta ? 1.25 : 1.15 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aW; attribute float iA; attribute vec4 iS; varying vec4 vS; varying vec3 vL;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat rda = step( .001, dot( aW, aW ) ); mat2 gira = mat2( cos( iA ), -sin( iA ), sin( iA ), cos( iA ) ); if ( rda > .5 ) objectNormal.yz = gira * objectNormal.yz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( rda > .5 ) transformed.yz += gira * aW - aW; vS = iS; vL = position; if ( rda > .5 ) vS.y *= .6;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uVz; varying vec4 vS; varying vec3 vL;')
      .replace('#include <map_fragment>', `vec4 pin = texture2D( map, vMapUv );
{ // a fresta da porta vinha preta e com dois dedos de largura, e o pisca lateral, borrado, virava pontinhos amarelos: numa volta toda de tinta clara, a fresta é um fio da própria cor, na sombra, e a pinta some
  float lv = dot( textureLod( map, vMapUv, 4. ).rgb, vec3( .3333 ) ), cl = smoothstep( .50, .64, lv ), l = dot( pin.rgb, vec3( .3333 ) ), sat = max( pin.r, max( pin.g, pin.b ) ) - min( pin.r, min( pin.g, pin.b ) );
  float am = smoothstep( .05, .14, pin.r - pin.b ) * smoothstep( -.02, .03, pin.g - pin.b ), fio = smoothstep( .80, .60, l ) * smoothstep( .16, .08, sat );
  vec3 lisa = vec3( clamp( lv * 1.12, .84, .97 ) ); pin = mix( pin, vec4( lisa, 1. ), am * cl ); pin = mix( pin, vec4( lisa * ( 1. - .60 * smoothstep( .62, .97, 1. - l ) ), 1. ), fio * cl * ( 1. - am ) ); }
diffuseColor.rgb *= pin.rgb; float tinta = smoothstep( .69, .78, pin.a ), vidro = 1. - smoothstep( .38, .58, pin.a ), po = 0.; vec3 vernizV = vec3( 0. );`)
      .replace('#include <color_fragment>', `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
diffuseColor.rgb *= mix( vec3( 1. ), vColor, max( tinta, smoothstep( .42, .60, pin.a ) * smoothstep( .35, .60, pin.g ) * step( pin.a, .655 ) ) );   // a beira entre o vidro e a tinta passa pelo meio da escala: também é tinta
#endif
{ // sujeira: barro que sobe da saia, jogado para trás das rodas, e um véu de pó no resto; o vidro leva o fumê
  float man = .5 + .28 * sin( vL.z * 5.1 + vS.w * 40. ) + .22 * sin( vL.z * 13.7 + vL.y * 9. + vS.w * 17. ), alt = vL.y + .10 * man;
  po = vS.y * ( .66 * smoothstep( .64, .18, alt ) * ( .55 + .45 * man ) + .13 ); po *= mix( 1., .45, vidro );
  diffuseColor.rgb = mix( diffuseColor.rgb * mix( 1., 1. - .75 * vS.z, vidro * step( pin.r, .42 ) ), vec3( .215, .18, .145 ), po );
  diffuseColor.rgb *= mix( .55, 1., smoothstep( .12, .55, vL.y ) ); }   // perto do chão chega menos céu
float met = tinta * vS.x * ( 1. - po );`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( .72, mix( .62, .40, vS.x ), tinta ), .07, vidro ) + .25 * po;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .62 * met;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + REFLEXO).replace('#include <opaque_fragment>', 'outgoingLight += vernizV;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'vida-carro5' + (alta ? 'A' : 'L'); return guardaPatch(m);
}
/* regiões do corpo: 0 pele · 1 tronco · 2 manga · 3 calça · 4 sapato · 5 cabelo · 6 capacete · 8 mão · 9 tira escura · 11 mochila ou bolsa
   iV: linha do movimento, linha seguinte, quanto entre as duas, 1 = sem sombra do sol
   iF: capacete, mochila (+ 2 × estampa), manga curta, colete (2 = bermuda também) */
const OSSO = `attribute vec2 aR; attribute vec4 aJ, aS, iV, iF; uniform highp sampler2D tOs; uniform vec4 uRe;
mat4 osso1( float b, float r ) { ivec2 p = ivec2( int( b + .5 ) * 3, int( r + .5 ) ); vec4 x = texelFetch( tOs, p, 0 ), y = texelFetch( tOs, p + ivec2( 1, 0 ), 0 ), z = texelFetch( tOs, p + ivec2( 2, 0 ), 0 ); return mat4( x.x, y.x, z.x, 0., x.y, y.y, z.y, 0., x.z, y.z, z.z, 0., x.w, y.w, z.w, 1. ); }
mat4 osso( float b ) { return osso1( b, iV.x ) * ( 1. - iV.z ) + osso1( b, iV.y ) * iV.z; }
mat4 pose() { mat4 m = osso( aJ.x ) * aS.x; if ( aS.y > .01 ) m += osso( aJ.y ) * aS.y; if ( aS.z > .01 ) m += osso( aJ.z ) * aS.z; if ( aS.w > .01 ) m += osso( aJ.w ) * aS.w; return m; }
bool fora() { return aR.x > 4.5 && aR.x < 5.5 && iF.x > .5 || ( aR.x > 5.5 && aR.x < 6.5 || aR.x > 8.5 && aR.x < 9.5 ) && iF.x < .5 || aR.x > 10.5 && mod( iF.y, 2. ) < .5; }
// manga curta e bermuda: o pano acaba no cotovelo ou no joelho, e dali em diante é perna ou braço, mais fino
float nu( vec3 p ) { return aR.x > 1.5 && aR.x < 2.5 && iF.z > .5 ? smoothstep( uRe.x - .035, uRe.x - .022, abs( p.x ) ) : aR.x > 2.5 && aR.x < 3.5 && iF.w > 1.5 ? smoothstep( uRe.y - .01, uRe.y - .025, p.y ) : 0.; }
`;
function matGente(ossos, ref) {
  const m = new THREE.MeshStandardMaterial({ roughness: .84, metalness: 0, side: THREE.DoubleSide }); m.name = 'roupa'; const e = ref['eye.L'], b = ref.oris01, uRe = new THREE.Vector4(Math.abs(ref['lowerarm01.L'][0]), ref['lowerleg01.L'][1], ref.spine03[1], ref.neck01[1]);
  const un = s => { s.uniforms.tOs = { value: ossos }; s.uniforms.uRe = { value: uRe }; };
  m.onBeforeCompile = s => { un(s); s.uniforms.uOl = { value: new THREE.Vector4(Math.abs(e[0]), e[1], b[1], e[2]) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + OSSO + 'attribute vec3 iCal, iPel, iCab; varying vec3 vCa, vCl, vPe, vCb, vLoc; flat varying float vRg; varying float vLu; varying vec3 vFl;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 mO = pose(); float vNu = nu( position ); objectNormal = mat3( mO ) * objectNormal;')
      .replace('#include <begin_vertex>', `vec3 transformed = ( mO * vec4( position + normal * ( aR.x > 4.5 && aR.x < 5.5 ? .004 : -vNu * ( aR.x > 2.5 ? .022 : .012 ) ), 1. ) ).xyz; if ( fora() ) transformed = vec3( 0. );
vCa = vec3( .5 );
#ifdef USE_INSTANCING_COLOR
vCa = instanceColor;
#endif
vCl = iCal; vPe = iPel; vCb = iCab; vLoc = position; vRg = aR.x; vLu = aR.y; vFl = vec3( iF.w, iF.y, iF.z );`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCa, vCl, vPe, vCb, vLoc; flat varying float vRg; varying float vLu; varying vec3 vFl; uniform vec4 uOl, uRe;').replace('#include <color_fragment>', `{ float r = vRg, y = vLoc.y; vec3 pe = vPe, c;
float cab = max( smoothstep( 0., .008, y - uOl.y - .047 + 2.5 * vLoc.x * vLoc.x ), smoothstep( .078, .090, vLoc.z - uOl.w ) * smoothstep( -.045, -.030, y - uOl.y ) ); pe = mix( pe, vCb, r < .5 ? cab * step( abs( vLoc.x ), .12 ) : 0. ); vec2 f = vec2( abs( vLoc.x ), y );
if ( r < .5 && vLoc.z < uOl.w + .035 && y > uOl.z - .05 ) { // o rosto: sobrancelha, olho e boca, medidos pelos ossos da face
  vec2 o = ( f - uOl.xy ) / vec2( .0138, .0050 ); float ol = smoothstep( 1.15, .85, length( o ) ); vec3 ir = mix( vec3( .34, .31, .28 ), vec3( .020, .012, .008 ), smoothstep( .0072, .0056, length( f - uOl.xy ) ) );
  pe = mix( pe, pe * .72, smoothstep( 2.1, .9, length( o * vec2( .9, .7 ) ) ) ); pe = mix( pe, ir, ol * .92 );
  vec2 s = ( f - uOl.xy - vec2( .002, .0205 - 9. * ( f.x - uOl.x ) * ( f.x - uOl.x ) ) ) / vec2( .020, .0036 ); pe = mix( pe, vCb * .8 + .004, .85 * smoothstep( 1.2, .7, length( s ) ) );
  vec2 b = ( f - vec2( 0., uOl.z ) ) / vec2( .0235, .0085 ); pe = mix( pe, pe * vec3( .80, .52, .50 ), smoothstep( 1.15, .7, length( b ) ) ); pe *= 1. - .45 * smoothstep( .0022, .0010, abs( f.y - uOl.z ) ) * step( f.x, .022 ); }
float tec = .72 + .42 * vLu, dob = sin( y * 31. + sin( vLoc.x * 41. + vLoc.z * 33. ) * 2.4 ) * sin( vLoc.x * 53. + y * 13. + vLoc.z * 47. ); vec3 cam = vCa * ( 1. + .10 * dob ), cal = vCl * tec * ( 1. + .07 * dob );
// estampa: 1 listra larga · 2 desenho no peito · 3 xadrez · 4 metade de cima de outra cor
{ float es = floor( vFl.y * .5 + .1 ), ss = fract( vPe.x * 71. + vCa.y * 13. ); vec3 ou = mix( vec3( .82, .81, .76 ), vCa.brg * .8 + .02, step( .45, ss ) ); float k = 0.; if ( es == 1. ) k = step( .5, fract( y * ( 9. + 8. * ss ) ) ); else if ( es == 2. ) k = step( length( ( vec2( vLoc.x, y - uRe.w + .20 ) ) / vec2( .10, .075 ) ), 1. ) * step( 0., vLoc.z ); else if ( es == 3. ) k = .5 * ( step( .5, fract( y * 12. ) ) + step( .5, fract( ( vLoc.x + vLoc.z ) * 12. ) ) ); else if ( es == 4. ) k = step( uRe.w - .20, y ); cam = mix( cam, ou * ( 1. + .10 * dob ), k ); }
bool obra = vFl.x > .5 && vFl.x < 1.5; float br = 0.;
if ( obra ) { vec3 col = vec3( .50, .80, .03 ) * ( 1. + .10 * dob ); float d = min( abs( y - uRe.z + .02 ), abs( y - uRe.z - .17 ) ); br = smoothstep( .030, .026, d ); cam = r < 1.5 ? mix( col, vec3( .72, .74, .71 ), br ) : cal; float p = smoothstep( .026, .022, abs( y - .34 ) ); if ( r > 2.5 && r < 3.5 ) cal = mix( cal, vec3( .70, .72, .69 ), p ); }
if ( r < .5 && y < uRe.w - .03 && y > uRe.z - .25 && f.x < .15 ) pe = cam;   // o corpo que aparece na fresta da gola é pano
c = r < .5 ? pe : r < 1.5 ? cam : r < 2.5 ? cam : r < 3.5 ? cal : r < 4.5 ? mix( vec3( .022, .020, .019 ), vec3( .55, .55, .53 ), step( .70, fract( vPe.x * 91. + vCl.y * 37. ) ) ) * ( y < .022 ? .45 : 1. ) : r < 5.5 ? vCb * ( .85 + .5 * fract( sin( floor( vLoc.x * 260. ) * 12.9 + floor( vLoc.z * 90. ) * 7.1 ) * 437.5 ) ) : r < 6.5 ? vCb : r < 8.5 ? ( obra ? vec3( .30, .27, .22 ) : pe ) : r < 9.5 ? vec3( .02 ) : mix( vCl.brg * .5, vec3( .10, .045, .025 ), step( .5, fract( vCa.x * 53. ) ) );
float nua = r > 1.5 && r < 2.5 && vFl.z > .5 ? smoothstep( uRe.x - .040, uRe.x - .034, abs( vLoc.x ) ) : r > 2.5 && r < 3.5 && vFl.x > 1.5 ? smoothstep( uRe.y - .012, uRe.y - .018, y ) : 0.; c = mix( c, vPe * .96, nua ); diffuseColor.rgb = c * mix( .70, 1., smoothstep( .0, .8, y ) ); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRg > 5.5 && vRg < 6.5 ? .32 : vRg < .5 ? .58 : vRg > 4.5 && vRg < 5.5 ? .74 : roughness;'); };
  m.customProgramCacheKey = () => 'vida-gente4';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = s => { un(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + OSSO).replace('#include <begin_vertex>', 'vec3 transformed = ( pose() * vec4( position, 1. ) ).xyz; if ( fora() || iV.w > .5 ) transformed = vec3( 0. );'); };
  d.customProgramCacheKey = () => 'vida-gente-sombra'; return [guardaPatch(m), d];
}

/* ---------- um tipo, em níveis de detalhe ---------- */
class Grupo {
  constructor(geos, raios, itens, mat, extra, vagas = itens.length) {
    this.it = itens; this.raios = raios; this.ex = extra; this.sig = ''; this.vagas = vagas;
    this.im = geos.map(g0 => { const g = g0.clone(); for (const [k, n] of Object.entries(extra)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(vagas * n), n)); const im = new THREE.InstancedMesh(g, mat, vagas); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(vagas * 3), 3); im.castShadow = im.receiveShadow = true; im.userData.vida = true; im.count = 0; return im; });
  }
  // cada instância no nível dela; vivo = as matrizes mudaram, tudo é regravado
  dividir(p, k2, vivo) {
    let sig = ''; for (const i of this.it) { const d = ((i.x - p.x) ** 2 + (i.y - p.y) ** 2 + (i.z - p.z) ** 2) * k2; let l = 0; while (l < this.raios.length && d > this.raios[l] ** 2 * (i.n <= l ? 1.12 : 1)) l++; i.n = l; sig += l; }
    const mudou = sig !== this.sig; if (!mudou && !vivo) return false; this.sig = sig; const n = this.im.map(() => 0);
    for (const i of this.it) { const im = this.im[i.n]; if (!im || i.some) continue; const j = n[i.n]++; im.setMatrixAt(j, i.m); im.setColorAt(j, i.cor); for (const k in this.ex) { const a = im.geometry.attributes[k], v = i[k]; if (typeof v === 'number') a.array[j] = v; else for (let q = 0; q < a.itemSize; q++) a.array[j * a.itemSize + q] = v[q]; } }
    this.im.forEach((im, l) => { im.count = n[l]; im.visible = n[l] > 0; if (!n[l]) return; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; for (const k in this.ex) im.geometry.attributes[k].needsUpdate = true; im.computeBoundingSphere(); }); return mudou;
  }
}

/* ---------- quem vai onde ---------- */
/* a cor vem de um baralho: a mistura que se vê na rua em São Paulo, embaralhada uma
   vez, sem duas iguais seguidas na fila. [cor, metálica, quantas no baralho] */
const TINTAS = [['#9da2a6', 1, 6], ['#e3e3df', 0, 6], ['#0c0d10', 1, 6], ['#44494e', 1, 5], ['#73797e', 1, 2], ['#8f0a0c', 0, 3], ['#5e0f16', 1, 1], ['#12336f', 1, 2], ['#2f5f93', 1, 1], ['#a3967c', 1, 2], ['#4d3a2b', 1, 1], ['#1f4a38', 1, 1]];
const VELHAS = [['#b3b1a6', 0, 2], ['#8c1a14', 0, 3], ['#1d4a86', 0, 2], ['#777c80', 1, 2], ['#c9b98f', 0, 2], ['#2c5b45', 0, 1], ['#d6d5cc', 0, 2], ['#23262a', 0, 1]], CABINES = [['#e6e7e4', 0, 3], ['#1c4f93', 0, 2], ['#a01712', 0, 2], ['#c79a1c', 0, 1]], VANS = [['#e2e3df', 0, 2], ['#9da2a6', 1, 2], ['#44494e', 1, 1], ['#17346a', 0, 1], ['#b9b4a4', 0, 1]], MOTOS = [['#a3150f', 0, 3], ['#15171a', 0, 3], ['#1b3a6e', 0, 2], ['#c9c9c4', 0, 1]];
const baralho = (L, s) => { const B = L.flatMap(c => Array(c[2]).fill(c)), r = aleat(s); for (let i = B.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [B[i], B[j]] = [B[j], B[i]]; } let k = 0, u = null; return () => { let c = B[k++ % B.length]; if (c === u) c = B[k++ % B.length]; return u = c; }; };
/* a silhueta também: cada tipo do index.json vira uma sequência de carros diferentes do mesmo porte */
const TIPO = { hatch: ['hatch', 'popular', 'hatch', 'moto', 'popular', 'suv', 'hatch', 'popular', 'moto'], sedan: ['sedan', 'suv', 'sedan', 'hatch', 'sedan', 'popular', 'sedan', 'picape'], suv: ['suv', 'jipao', 'suv'], pickup: ['picape'], van: ['bau', 'furgao', 'furgao', 'bau', 'cacamba', 'furgao'] };
export const LANC = { hatch: [3.98, 1.72], popular: [3.72, 1.62], sedan: [4.54, 1.76], suv: [4.27, 1.79], jipao: [4.74, 1.87], picape: [4.46, 1.74], furgao: [5.55, 2.02], bau: [6.6, 2.2], cacamba: [8.2, 2.5], moto: [2.0, .85], onibus: [12.6, 2.55] };
const ALT = { hatch: 1.47, popular: 1.42, sedan: 1.47, suv: 1.62, jipao: 1.76, picape: 1.58, furgao: 2.46, bau: 2.95, cacamba: 2.9, moto: 1.6, onibus: 3.2 }, RAIO = { hatch: .305, popular: .282, sedan: .315, suv: .335, jipao: .375, picape: .32, furgao: .34, bau: .44, cacamba: .52, moto: .305, onibus: .49 };
function frota(carros, onibus) {
  const F = [], quem = {}, passeio = baralho(TINTAS, 23), velha = baralho(VELHAS, 5), cabine = baralho(CABINES, 9), van = baralho(VANS, 4), motoc = baralho(MOTOS, 6);
  const tinta = t => (t === 'popular' ? velha : t === 'bau' || t === 'cacamba' ? cabine : t === 'furgao' ? van : t === 'moto' ? motoc : passeio)();
  const bate = (a, b) => { const R = q => { const z = q.az * RAD, d = [Math.sin(z), Math.cos(z)], n = [d[1], -d[0]], [L, W] = LANC[q.t]; return [q.p, d, n, L / 2 + .35, W / 2 + .15]; }, A = R(a), B = R(b), dx = B[0][0] - A[0][0], dy = B[0][1] - A[0][1]; return [A[1], A[2], B[1], B[2]].every(e => { const pr = q => q[3] * Math.abs(q[1][0] * e[0] + q[1][1] * e[1]) + q[4] * Math.abs(q[2][0] * e[0] + q[2][1] * e[1]); return Math.abs(dx * e[0] + dy * e[1]) < pr(A) + pr(B); }); };
  onibus.forEach(o => { if (o && o.p) F.push({ p: o.p, az: o.az || 0, pitch: o.pitch || 0, t: 'onibus', cor: '#ffffff' }); });
  const nb = F.length;
  carros.forEach((c, i) => { if (!c || !c.p) return; const S = TIPO[c.tipo] || TIPO.sedan, k = quem[c.tipo] = (quem[c.tipo] ?? -1) + 1, base = { p: c.p, az: c.az || 0, pitch: c.pitch || 0 };
    // o que não cabe na vaga dá lugar ao tipo original, e este à moto
    for (const t of [S[k % S.length], S[0] === 'bau' ? 'furgao' : S[0], 'moto']) { const q = { ...base, t }; if (F.some(o => bate(o, q))) continue; const [cor, met] = tinta(t); q.cor = cor; q.met = met; F.push(q); return; } });
  F.tirados = nb + carros.length - F.length; return F;
}
const PELE = ['#c08a68', '#a06a49', '#7a4c31', '#54331f', '#d3a283', '#3b2217', '#b27a57'], CABELO = ['#120d0b', '#17100d', '#0e0b0a', '#1d1410', '#2e1d14', '#0c0b0b', '#5a3820', '#9a938c'], CAPAC = ['#eeeee8', '#1f55a8', '#1f55a8', '#d9a514'];
const CAMISA = ['#ecebe4', '#c2191c', '#1b4fa3', '#f0b51f', '#17191d', '#2c8f5a', '#e8693a', '#7fb4d9', '#e9e6da', '#b3285f', '#5b3f8c', '#f2efe6', '#2b9aa0', '#9ea6ab', '#7c1c22', '#d98ea4'], CALCA = ['#2c4270', '#17191d', '#3f5f92', '#5d5140', '#5c6166', '#1f2a44', '#97886b', '#6d86ab'];
const VEL_PE = 1.18, PASSO = 1.26 * .985;   // m/s; metros por ciclo do andar assado

export function criarVida(D, { carros = [], onibus = [], pessoas = [], obstaculos = [], abrigos = [], V, alta, renderer, altura, piso }) {
  if (!D) return null;
  const cx = new THREE.Object3D(), aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), alta ? 8 : 4), MC = matCarro(D.im, alta, aniso), F = frota(carros, onibus), grupos = [], G = n => D.geo[n], porT = new Map();
  const mat = (p, az, pitch, e = 1) => { cx.position.copy(V(p[0], p[1], p[2])); cx.rotation.set((pitch || 0) * RAD, -(az || 0) * RAD, 0, 'YXZ'); cx.scale.setScalar(e); cx.updateMatrix(); return cx.matrix.clone(); };
  const poe = (q, p, az, pitch, e) => { q.m = mat(p, az, pitch, e); const v = q.m.elements; q.x = v[12]; q.y = v[13]; q.z = v[14]; q.rumo = az; };
  const veic = F.map((c, i) => { const r = aleat(i * 71 + 13), q = { t: c.t, p: c.p, az: c.az, pitch: c.pitch, cor: new THREE.Color(c.cor), iA: i * 1.7 % 6.28 }; q.iS = [c.met || 0, c.t === 'onibus' ? .5 : c.t === 'popular' ? .55 + r() * .45 : ['bau', 'cacamba', 'furgao'].includes(c.t) ? .5 + r() * .5 : .12 + r() * r() * .75, r() < .55 ? .7 : .15, r()]; poe(q, c.p, c.az, c.pitch); return q; });
  const mede = f => { let s = 0; f.S = f.map((q, k) => k ? s += Math.hypot(q.x - f[k - 1].x, q.z - f[k - 1].z) : 0); f.tam = s; };

  /* AS FAIXAS saem das próprias posições do index: os carros de uma faixa vêm em
     fila, e a curva que passa por eles, no rumo e na rampa de cada um, é a faixa.
     Cada faixa tem a sua velocidade, igual para todos os dela: ninguém encosta. */
  const filas = [];
  { const vira = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), rel = (a, b) => { const z = a.az * RAD, dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1]; return [dx * Math.sin(z) + dy * Math.cos(z), dx * Math.cos(z) - dy * Math.sin(z)]; };
    const nb = F.filter(c => c.t === 'onibus').length, usado = new Set();
    for (const L of [veic.slice(nb), veic.slice(nb).reverse()]) { let fila = []; const fecha = () => { if (fila.length > 3) { filas.push(fila); fila.forEach(q => usado.add(q)); } fila = []; };   // um sentido vem no index da entrada para a saída, o outro ao contrário
      for (const v of L) { if (usado.has(v)) continue; const u = fila[fila.length - 1]; if (u) { const [a, l] = rel(u, v); if (!(a > 4 && a < 95 && Math.abs(l) < a * .42 + .6 && vira(u.az, v.az) < 50)) fecha(); } fila.push(v); } fecha(); }
    filas.forEach(mede); }
  const noCaminho = (f, s) => { let k = 1; while (k < f.length - 1 && f.S[k] < s) k++; const a = f[k - 1], b = f[k], h = f.S[k] - f.S[k - 1], t = lim((s - f.S[k - 1]) / h, 0, 1), t2 = t * t, t3 = t2 * t, d = q => [Math.sin(q.az * RAD) * h, Math.cos(q.az * RAD) * h, Math.tan(q.pitch * RAD) * h], A0 = d(a), B0 = d(b), p = [], v = [];
    for (let j = 0; j < 3; j++) { p[j] = (2 * t3 - 3 * t2 + 1) * a.p[j] + (t3 - 2 * t2 + t) * A0[j] + (3 * t2 - 2 * t3) * b.p[j] + (t3 - t2) * B0[j]; v[j] = (6 * t2 - 6 * t) * (a.p[j] - b.p[j]) + (3 * t2 - 4 * t + 1) * A0[j] + (3 * t2 - 2 * t) * B0[j]; }
    if (f.dz) { const i = Math.min(f.dz.length - 1, Math.round(s / 2)); p[2] += f.dz[i]; }
    return [p, Math.atan2(v[0], v[1]) / RAD, Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD]; };
  // fila que cruza outra (a rotatória) perde a ponta até deixar de cruzar
  { const pontos = f => { const P = []; for (let s = 0; s <= f.tam; s += 2) P.push([...noCaminho(f, s)[0], s]); return P; }, fica = [];
    for (const f of [...filas].sort((a, b) => b.tam - a.tam)) { let P; while (f.length > 3) { P = pontos(f); const c = P.find(p => fica.some(g => g.P.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5))); if (!c) break; if (c[3] < f.tam / 2) f.shift(); else f.pop(); mede(f); } if (f.length > 3) { f.ini = 0; f.fim = f.tam; f.P = P; fica.push(f); } } filas.splice(0, 9e9, ...fica); }
  // quem anda em cada faixa: os carros dela e o ônibus parado ao lado (ele sai da baia e pega a faixa; a faixa não entra na baia)
  filas.forEach((f, i) => { f.anda = f.map((q, k) => [q, f.S[k]]); f.vel = [8.6, 7.6, 9.2, 8.1][i % 4]; });
  for (const b of veic) { if (b.t !== 'onibus') continue; let m = null; for (const f of filas) for (const q of f.P) { const d = Math.hypot(q[0] - b.p[0], q[1] - b.p[1]); if (d < 4.2 && (!m || d < m[0])) m = [d, f, q[3]]; }
    if (m) { const f = m[1]; f.anda = f.anda.filter(([q, s]) => Math.abs(s - m[2]) > (LANC[q.t][0] + LANC[b.t][0]) / 2 + 2 || !(q.some = true)); f.anda.push([b, m[2]]); b.baia = 1; } }
  // carro parado no caminho dos que andam não entra
  { const nafila = new Set(filas.flatMap(f => f.anda.map(a => a[0]))); for (const f of filas) for (const p of f.P) for (const q of veic) if (!nafila.has(q) && Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1.6 + LANC[q.t][0] / 2) q.some = true; }
  const vv = veic.filter(q => !q.some); for (const q of vv) { if (!porT.has(q.t)) porT.set(q.t, []); porT.get(q.t).push(q); }
  for (const [t, L] of porT) { const g = [0, 1, 2, 3].map(i => G(t + i)).filter(Boolean), gr = t === 'onibus' || t === 'cacamba' || t === 'bau' ? 1.6 : 1; grupos.push(new Grupo(g, g.length > 2 ? [(alta ? 34 : 24) * gr, (alta ? 120 : 75) * gr, ...(g.length > 3 ? [alta ? 420 : 230] : []), 1e9] : [(alta ? 60 : 34) * gr, 1e9], L, MC, { iA: 1, iS: 4 })); }

  /* PESSOAS: afasta de poste, placa, coluna e das outras; quem não cabe não entra */
  const obs = [...obstaculos.map(o => [o[0], o[1], o[2] || .45]), ...abrigos.flatMap(a => a && Array.isArray(a.p) ? a.p.flatMap((q, i) => { const r = a.p[(i + 1) % a.p.length]; return [0, .25, .5, .75].map(t => [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t, .5]); }) : [])], pes = [];
  const cor = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  function vestir(i, noPonto, obra) { const r = aleat(i * 977 + 31), par = i * 7 % CAMISA.length, mulher = !obra && r() < .5, corpo = obra ? 'h' : mulher ? (r() < .68 ? 'm' : 'v') : (r() < .62 ? 'h' : 'hg'), berm = !mulher && !obra && r() < .24;
    const mov = noPonto ? ['espera', 'parado'][r() * 2 | 0] : 'anda', q = { corpo, mov, fase: r(), obra, h: mulher ? 1.52 + r() * .18 : 1.64 + r() * .20, cor: new THREE.Color(obra ? '#4d5358' : CAMISA[par]), iCal: cor(obra ? '#4d5358' : berm ? ['#6f6553', '#26344e', '#3b3d40'][r() * 3 | 0] : CALCA[r() * CALCA.length | 0]), iPel: cor(PELE[r() * PELE.length | 0]), iCab: cor(obra ? CAPAC[i % CAPAC.length] : CABELO[r() * CABELO.length | 0]) };
    q.iF = [obra ? 1 : 0, obra ? 0 : r() < (mulher ? .7 : .34) ? 1 : 0, obra || corpo === 'v' ? 0 : r() < .78 ? 1 : 0, obra ? 1 : berm ? 2 : 0]; q.iV = [0, 0, 0, 0]; if (!obra) q.iF[1] += 2 * [0, 0, 1, 0, 2, 0, 3, 0, 4, 0, 1][i * 3 % 11]; return q; }
  pessoas.forEach((q, i) => { if (!q || !q.p) return; const r = aleat(i * 977 + 3); let [x, y, z] = q.p; const x0 = x, y0 = y;
    for (let v = 0; v < 12; v++) { let ruim = null, d = 0; for (const o of [...obs, ...pes.map(p => [p.p[0], p.p[1], .62])]) { d = Math.hypot(x - o[0], y - o[1]); if (d < o[2]) { ruim = o; break; } } if (!ruim) break; const a = d > .02 ? Math.atan2(y - ruim[1], x - ruim[0]) : r() * 6.28; x = ruim[0] + Math.cos(a + .25) * (ruim[2] + .04); y = ruim[1] + Math.sin(a + .25) * (ruim[2] + .04); if (v === 11) return; }
    if (x !== x0 || y !== y0) { const h0 = altura && altura(x0, y0), h1 = altura && altura(x, y); if (h0 != null && h1 != null && Math.abs(h1 - h0) < .3) z += h1 - h0; }
    // na beira da guia com o ônibus encostado: dá um passo para dentro da calçada, na cota de quem já está nela
    for (const c of F) { if (c.t !== 'onibus') continue; const a = c.az * RAD, dx = x - c.p[0], dy = y - c.p[1], l = dx * Math.cos(a) - dy * Math.sin(a), lmin = LANC[c.t][1] / 2 + 1.45; if (Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) > LANC[c.t][0] / 2 + 2 || Math.abs(l) >= lmin) continue;
      const e = Math.sign(l) * lmin - l; x += Math.cos(a) * e; y -= Math.sin(a) * e; const viz = pes.filter(p => Math.hypot(p.p[0] - x, p.p[1] - y) < 9); if (viz.length) z = Math.max(z, ...viz.map(p => p.p[2] - .02)); }
    if (F.some(c => { const a = c.az * RAD, dx = x - c.p[0], dy = y - c.p[1], [L, W] = LANC[c.t]; return Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < L / 2 + .3 && Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < W / 2 + .3; })) return;
    const noPonto = abrigos.some(a => a && a.p && Math.hypot(a.p[0][0] - x, a.p[0][1] - y) < 9); pes.push({ p: [x, y, z], az: q.az || 0, ...vestir(i, noPonto, !noPonto && i % 9 === 4) }); });
  const VAGAS = { h: 110, hg: 60, m: 80, v: 50 }, gGente = {}; for (const c of ['h', 'hg', 'm', 'v']) { const [m, d] = matGente(D.ossos, G('p_' + c + '0').userData.ref); const g = gGente[c] = new Grupo([G('p_' + c + '0'), G('p_' + c + '1')], [alta ? 26 : 17, alta ? 420 : 260], [], m, { iCal: 3, iPel: 3, iCab: 3, iV: 4, iF: 4 }, VAGAS[c]); g.gente = true; g.im.forEach(im => { im.customDepthMaterial = d; im.userData.noAO = true; }); grupos.push(g); }
  const passo = (q, fase) => { const [l0, n] = D.mov[q.corpo[0] === 'h' ? 'h' : 'm'][q.mov], u = (fase % 1 + 1) % 1 * n, i = Math.floor(u) % n; q.iV[0] = l0 + i; q.iV[1] = l0 + (i + 1) % n; q.iV[2] = u - Math.floor(u); };
  const entra = q => { const g = gGente[q.corpo]; if (g.it.length >= g.vagas) return false; poe(q, q.p, q.az, 0, q.h / (q.corpo[0] === 'h' ? 1.73 : 1.62)); passo(q, q.fase); g.it.push(q); return true; };
  pes.forEach(entra);

  /* as manchas no chão: a de contato (todos) e a do sol (só quem anda) — duas chamadas */
  const tela = (borda, a) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), I = g.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const u = Math.abs(i - 31.5) / 32, v = Math.abs(j - 31.5) / 32, f = lim((1 - u) / borda, 0, 1) * lim((1 - v) / (borda * .6), 0, 1), s = f * f * (3 - 2 * f); I.data.set([4, 5, 9, a * s], (j * 64 + i) * 4); } g.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const MAXN = vv.length + 300, gs = new THREE.PlaneGeometry(1, 1); gs.rotateX(-Math.PI / 2);
  const mancha = (tx, nome, ordem) => { const m = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); m.name = nome; const im = new THREE.InstancedMesh(gs, m, MAXN); im.renderOrder = ordem; im.userData.vida = im.userData.noAO = true; im.count = 0; im.raycast = () => { }; return im; };
  const so = mancha(tela(.55, 175), 'sombra_contato', 2), sl = mancha(tela(.22, 150), 'sombra_do_sol', 2), sol = new THREE.Vector3(.5, .7, .5), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _i = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);
  const tam = q => q.t ? [LANC[q.t][1], LANC[q.t][0], ALT[q.t]] : [.46, .5, q.h];
  function manchas(cam) {
    let n = 0, k = 0; const poeM = (im, i, x, y, z, w, l) => { cx.position.set(x, y, z); cx.quaternion.copy(_q); cx.scale.set(w, 1, l); cx.updateMatrix(); im.setMatrixAt(i, cx.matrix); };
    for (const q of [...vv.filter(q => !q.some), ...grupos.flatMap(g => g.gente ? g.it : [])]) { if (n >= MAXN) break; const [w, l, h] = tam(q); if (!q.t && cam && (q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 > 14400) continue; q.m.decompose(_p, _q, _e); if (_e.x < .3) continue; const e = q.t ? _e.x : 1;
      poeM(so, n++, _p.x, _p.y + .035, _p.z, w * 1.34 * e, l * 1.10 * e);
      if (vivo && (q.t || q.tr)) { const f = h * .5 / Math.max(.35, sol.y), dx = -sol.x * f, dz = -sol.z * f, u = Math.hypot(dx, dz); if (!q.t) { _i.setFromAxisAngle(_y, Math.atan2(dx, dz)); _q.copy(_i); poeM(sl, k++, _p.x + dx, _p.y + .03, _p.z + dz, .5, u * 2 + .3); }
        else { cx.position.set(dx, 0, dz).applyQuaternion(_i.copy(_q).invert()); const lx = Math.abs(cx.position.x), lz = Math.abs(cx.position.z); poeM(sl, k++, _p.x + dx * .55, _p.y + .03, _p.z + dz * .55, (w * 1.02 + lx * 1.2) * e, (l * 1.0 + lz * 1.2) * e); } } }
    so.count = n; sl.count = k; sl.visible = k > 0; so.instanceMatrix.needsUpdate = sl.instanceMatrix.needsUpdate = true; so.computeBoundingSphere(); if (k) sl.computeBoundingSphere();
  }
  const malhas = [so, sl, ...grupos.flatMap(g => g.im)]; let ult = null, vivo = false, mexeu = true, tempo = 0;
  /* antes de cada quadro: cada um no nível de detalhe dele. Só refaz quando a câmera andou ou eles andaram */
  function dividir(cam) { const k = Math.tan(cam.fov * RAD / 2) / .414, p = cam.position; if (!mexeu && ult && Math.abs(ult[3] - k) < .02 && (ult[0] - p.x) ** 2 + (ult[1] - p.y) ** 2 + (ult[2] - p.z) ** 2 < 4) return; ult = [p.x, p.y, p.z, k]; for (const g of grupos) g.dividir(p, k * k, mexeu); manchas(p); mexeu = false; }
  for (const g of grupos) g.dividir({ x: 0, y: 0, z: 0 }, 1, true);

  /* A CALÇADA só existe depois que os trechos chegam: aí a cota das faixas é conferida
     com o asfalto, cada pedestre ganha o seu trecho reto de calçada (sem poste, sem
     guia, sem sair do passeio) e entram mais alguns, para a rua não ficar vazia. */
  let povoado = false;
  const livre = (x, y, z, folga = 0) => { const h = piso(x, y); if (!h || h.t !== 'passeio' || z != null && Math.abs(h.z - z) > .16) return null; for (const o of obs) if ((x - o[0]) ** 2 + (y - o[1]) ** 2 < (o[2] + folga) ** 2) return null; return h.z; };
  function trilho(x, y, z, az) { const s = Math.sin(az * RAD), c = Math.cos(az * RAD), L = []; for (const d of [1, -1]) { let za = z; for (let k = 1; k <= 55; k++) { const X = x + s * k * .4 * d, Y = y + c * k * .4 * d, h = livre(X, Y, za); if (h == null || livre(X + c * .4, Y - s * .4, h) == null || livre(X - c * .4, Y + s * .4, h) == null) break; za = h; L[d > 0 ? 'push' : 'unshift']([X, Y, h]); } if (d > 0) L.unshift([x, y, z]); } return L; }
  function povoar() {
    if (povoado || !piso) return; povoado = true;
    // a faixa que acaba no meio da avenida segue paralela à vizinha enquanto houver pista: senão o carro sumia à vista de todo mundo
    const pista = (x, y) => { const h = piso(x, y); return h && /asfalto|rigido|faixa/.test(h.t) ? h.z : null; };
    for (const f of [...filas].sort((a, b) => b.tam - a.tam)) for (const d of [1, -1]) for (let volta = 0; volta < 260; volta++) {
      const N = d > 0 ? f[f.length - 1] : f[0], c = N.az * RAD; let m = null;
      for (const g of filas) if (g !== f) for (const q of g.P) { const dx = N.p[0] - q[0], dy = N.p[1] - q[1], r = Math.hypot(dx, dy); if (r < 9.5 && r > 2.5 && Math.abs(dx * Math.sin(c) + dy * Math.cos(c)) < 1.6 && (!m || r < m[0])) m = [r, g, q[3]]; }
      if (!m) break; const [, a0] = noCaminho(m[1], m[2]); if (Math.cos((a0 - N.az) * RAD) < .9) break;
      const s1 = m[2] + 6 * d; if (s1 < 0 || s1 > m[1].tam) break;
      const [o] = noCaminho(m[1], m[2]), A = a0 * RAD, l = (N.p[0] - o[0]) * Math.cos(A) - (N.p[1] - o[1]) * Math.sin(A), [q, az, pt] = noCaminho(m[1], s1), B = az * RAD, x = q[0] + Math.cos(B) * l, y = q[1] - Math.sin(B) * l, z = pista(x, y);
      if (z == null || pista(x + Math.cos(B), y - Math.sin(B)) == null || pista(x - Math.cos(B), y + Math.sin(B)) == null) break;
      if (filas.some(g => g !== f && g.P.some(w => Math.hypot(w[0] - x, w[1] - y) < 2.5))) break;
      const no = { p: [x, y, z], az, pitch: pt, x, y: z, z: -y }; if (d > 0) f.push(no); else { f.unshift(no); f.anda.forEach(a => { a[1] += Math.hypot(x - N.x, y + N.z); }); }
      mede(f); { let mau = false; for (let u = 0; u <= 8 && !mau; u++) { const [w] = noCaminho(f, d > 0 ? f.tam - u : u); mau = filas.some(g => g !== f && g.P.some(v => Math.hypot(v[0] - w[0], v[1] - w[1]) < 2.6)); } if (mau) { if (d > 0) f.pop(); else { f.shift(); f.anda.forEach(a => { a[1] -= Math.hypot(x - N.x, y + N.z); }); } mede(f); break; } }
       f.P = []; for (let s = 0; s <= f.tam; s += 2) f.P.push([...noCaminho(f, s)[0], s]); f.ini = 0; f.fim = f.tam; }
    // carro que estava parado no caminho da faixa prolongada entra nela, se couber; senão não aparece
    { const ja = new Set(filas.flatMap(f => f.anda.map(a => a[0]))); for (const q of vv) { if (ja.has(q)) continue; let m = null; for (const f of filas) for (const w of f.P) { const r = Math.hypot(w[0] - q.p[0], w[1] - q.p[1]); if (r < 1.7 + LANC[q.t][0] / 2 && (!m || r < m[0])) m = [r, f, w[3]]; } if (!m) continue;
      const [, a] = noCaminho(m[1], m[2]); if (m[0] < 2 && Math.cos((a - q.az) * RAD) > .95 && m[1].anda.every(([o, s]) => Math.abs(s - m[2]) > (LANC[o.t][0] + LANC[q.t][0]) / 2 + 2)) m[1].anda.push([q, m[2]]); else q.some = true; } }
    // a faixa vale só no trecho em que ela corre sobre a pista (a curva entre dois carros distantes cortava o canteiro da rotatória)
    for (const f of filas) { let a = 0, m = [0, f.tam]; const P = [...f.P, null]; let b = -1; P.forEach((p, k) => { const h = p && piso(p[0], p[1]); if (h && /asfalto|rigido|faixa/.test(h.t)) return; const x = p ? p[3] : f.tam; if (x - a > b) { b = x - a; m = [a, x]; } a = x + 2; }); f.ini = m[0] ? m[0] + 7 : 0; f.fim = m[1] < f.tam ? m[1] - 9 : f.tam; }
    for (const f of filas) { const dz = []; for (let s = 0; s <= f.tam + 2; s += 2) { const [p] = noCaminho(f, Math.min(s, f.tam)), h = piso(p[0], p[1]); dz.push(h && Math.abs(h.z - p[2]) < .5 ? h.z - p[2] : null); } let a = 0; for (let i = 0; i < dz.length; i++) dz[i] = a = dz[i] == null ? a : dz[i]; f.dz = dz.map((v, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(dz.length - 1, i + 2); j++) { t += dz[j]; n++; } return t / n; }); }
    const guiar = q => { let m = null; const pr = filas.reduce((b, f) => { for (const p of f.P) { const d = (p[0] - q.p[0]) ** 2 + (p[1] - q.p[1]) ** 2; if (!b || d < b[0]) b = [d, f, p[3]]; } return b; }, null), ru = pr ? noCaminho(pr[1], pr[2])[1] : q.az;
      const z = piso(q.p[0], q.p[1]); if (!z || z.t !== 'passeio') return false; q.p[2] = z.z; for (const a of [ru, ru + 4, ru - 4, ru + 9, ru - 9, ru + 90]) { const L = trilho(q.p[0], q.p[1], z.z, a); if (!m || L.length > m[0].length * 1.15) m = [L, a]; } if (m[0].length < 14) return false; q.az = Math.cos((q.az - m[1]) * RAD) < 0 ? m[1] + 180 : m[1]; q.tr = m[0]; q.s = m[0].findIndex(p => p[0] === q.p[0] && p[1] === q.p[1]) * .4; q.ida = q.az === m[1] ? 1 : -1; q.rg = m[1]; q.vel = VEL_PE * (.9 + q.fase * .25); return true; };
    for (const q of pes) if (q.mov === 'anda') { if (!guiar(q)) q.mov = 'parado'; } else { const h = piso(q.p[0], q.p[1]); if (h && Math.abs(h.z - q.p[2]) < .8) q.p[2] = h.z; }
    // mais gente, ao longo das calçadas
    let i = 1000; const r = aleat(41); for (let volta = 0; volta < 3; volta++) for (const f of filas) for (let s = 4 + r() * 12; s < f.tam; s += 8 + r() * 11) { if (pes.length >= (alta ? 230 : 190)) break; const [p, az] = noCaminho(f, s), a = az * RAD;
      for (const d of [4.5, 6, 7.5, 9, 10.5, 12]) { const l = d + r(), x = p[0] + Math.cos(a) * l, y = p[1] - Math.sin(a) * l; if (livre(x, y, null, .2) == null || pes.some(q => Math.hypot(q.p[0] - x, q.p[1] - y) < 3.4)) continue; const q = { p: [x, y, 0], az: az + (r() < .5 ? 180 : 0), ...vestir(i++, false, r() < .10) }; if (guiar(q)) { pes.push(q); entra(q);
        if (r() < .34) { const b = q.rg * RAD, c = { ...vestir(i++, false, false), p: [x + Math.cos(b) * .82, y - Math.sin(b) * .82, 0], az: q.az }; if (livre(c.p[0], c.p[1], null, .1) != null && guiar(c)) { c.vel = q.vel; c.fase = q.fase + .4; pes.push(c); entra(c); } } } break; } }   // um em cada três vai acompanhado
    for (const q of pes) { poe(q, q.p, q.az, 0, q.h / (q.corpo[0] === 'h' ? 1.73 : 1.62)); passo(q, q.fase); } pousado(); mexeu = true;
  }
  // faixa curta (conversão) fica como fila parada: andando, o carro sumiria no meio da pista
  const naVia = () => { for (const f of filas) if (f.fim - f.ini > 150) for (const [q, s0] of f.anda) { const C = f.fim - f.ini, T = Math.max(C, f.tam - f.ini) + 26, u0 = ((s0 - f.ini + f.vel * tempo) % T + T) % T, e = lim(Math.min(u0, C - u0) / 5, 0, 1), [p, az, pt] = noCaminho(f, f.ini + Math.min(u0, C)); if (q.baia) { if (!q.off) { const [o] = noCaminho(f, s0); q.off = [0, 1, 2].map(j => q.p[j] - o[j]); } const u = 1 - lim(f.vel * tempo / 30, 0, 1), k = u * u * (3 - 2 * u); for (let j = 0; j < 3; j++) p[j] += q.off[j] * k; }   // sai da baia aos poucos
    poe(q, p, az, pt, Math.max(e, .001)); q.iA = (f.vel * tempo / RAIO[q.t] + s0) % 6.28318; q.andou = 1; } };
  const pousado = () => { for (const q of vv) { const h = piso(q.p[0], q.p[1]); if (h && Math.abs(h.z - q.p[2]) < .5) poe(q, [q.p[0], q.p[1], h.z], q.az, q.pitch); } };   // parada, a rua é a do index.json, na cota da pista
  const sombraSol = sim => { for (const g of grupos) if (g.gente) for (const q of g.it) q.iV[3] = !sim && q.tr ? 1 : 0; else g.im.forEach(im => { im.castShadow = sim; }); };
  /* um passo do tempo. Devolve true quando a sombra do sol precisa ser refeita (começou a andar) */
  function andar(dt, dirSol) { const comeca = !vivo; vivo = true; if (dirSol) sol.copy(dirSol); tempo += dt; naVia();
    for (const q of pes) { if (!q.tr) { passo(q, q.fase + tempo / 5.5); continue; } q.andou = 1; const fim = (q.tr.length - 1) * .4;
      if (q.gira > 0) { q.gira = Math.max(0, q.gira - dt / 1.1); const k = 1 - q.gira; poe(q, q.pp, q.rg + (q.ida > 0 ? 0 : 180) - 180 * (1 - k * k * (3 - 2 * k)), 0, q.h / (q.corpo[0] === 'h' ? 1.73 : 1.62)); q.fase += dt * .55; passo(q, q.fase); continue; }
      q.s += q.ida * q.vel * dt; if (q.s >= fim || q.s <= 0) { q.s = lim(q.s, 0, fim); q.ida = -q.ida; q.gira = 1; }
      const i = Math.min(q.tr.length - 2, Math.floor(q.s / .4)), t = q.s / .4 - i, a = q.tr[i], b = q.tr[i + 1]; q.pp = [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t);
      // alguém vindo pela mesma linha: cada um abre para o lado que já o afasta — cara a cara, para a sua direita
      { const z = (q.rg + (q.ida > 0 ? 0 : 180)) * RAD, sx = Math.sin(z), sy = Math.cos(z); let quer = 0; for (const o of pes) { if (o === q) continue; const dx = o.x - q.x, dy = -o.z - q.z * -1, f = dx * sx + dy * sy, l = dx * sy - dy * sx; if (f > -.6 && f < 4 && Math.abs(l) < .8) { if (!q.abre) q.abre = l > .06 ? -1 : 1; quer = .42 * q.abre; break; } } if (!quer) q.abre = 0; q.lado = (q.lado || 0) + lim(quer - (q.lado || 0), -.6 * dt, .6 * dt); q.pp[0] += sy * q.lado; q.pp[1] -= sx * q.lado; } const e = q.h / (q.corpo[0] === 'h' ? 1.73 : 1.62); if (q.gira === 1) { continue; } poe(q, q.pp, q.rg + (q.ida > 0 ? 0 : 180), 0, e); q.fase += q.vel * dt / (PASSO * e); passo(q, q.fase); }
    if (comeca) sombraSol(false); mexeu = true; return comeca; }
  /* congela onde está, com a sombra de verdade de volta. true = estava andando */
  function pousar() { if (!vivo) return false; vivo = false; sombraSol(true); mexeu = true; return true; }
  // distância da câmera à faixa mais próxima, e a altura sobre ela: é o que diz se vale a pena mexer
  function perto(p) { let m = 1e9, h = 0; const x = p.x, y = -p.z; for (const f of filas) for (const q of f.P) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < m) { m = d; h = p.y - q[2]; } } return [Math.sqrt(m), h]; }
  return { piso, malhas, dividir, andar, pousar, povoar, perto, filas, get veic() { return vv.filter(q => !q.some); }, pes, grupos, so, sl, noCaminho, anda: () => vivo, tempo: () => tempo, info: { veiculos: vv.length, tirados: F.tirados + veic.length - vv.length, pessoas: () => pes.length } };
}

/* ---------- MOVIMENTO: quando a rua anda ----------
   Só perto do chão (ou na Apresentação), a 30 quadros por segundo no máximo; de
   longe, pausado, com a camada desligada ou com a aba escondida não gasta quadro
   nenhum. Quem pede "reduzir movimento" no aparelho começa pausado. O botão só
   aparece onde ele faz alguma coisa. */
export function criarMovimento({ gente, botao, camera, sol, ligada, invalidar, sombra }) {
  let quer = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), perto = false, ult = 0, ultPos = null;
  const pinta = () => { botao.hidden = !perto; botao.setAttribute('aria-pressed', quer); botao.title = quer ? 'O trânsito e as pessoas estão andando. Toque para pausar.' : 'O trânsito e as pessoas estão parados. Toque para andar.'; };
  const para = () => { if (gente && gente.pousar()) { sombra(); invalidar(2); } ult = 0; };
  botao.onclick = () => { quer = !quer; pinta(); if (!quer) para(); invalidar(2); };
  /* chamada a cada volta do laço, antes de decidir se há quadro */
  function vigia(now, cine) {
    if (!gente) return; const p = camera.position;
    if (!ligada()) { ultPos = null; if (perto) { perto = false; pinta(); } para(); return; }
    if (!ultPos || ultPos.distanceToSquared(p) > .25) { ultPos = p.clone(); const [d, h] = gente.perto(p), k = perto ? 1.35 : 1, q = d < 60 * k && h < 14 * k; if (q !== perto) { perto = q; pinta(); } }
    if (!quer || !perto && !cine) { para(); return; }
    if (ult && now - ult < 32) return; const dt = ult ? Math.min(.12, (now - ult) / 1000) : .033; ult = now;
    if (gente.andar(dt, sol)) sombra(); invalidar(1);
  }
  pinta(); return { vigia, get on() { return !!gente && gente.anda(); }, get quer() { return quer; } };
}
