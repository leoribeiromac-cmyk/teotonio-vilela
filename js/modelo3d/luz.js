/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* LUZ — sol, céu, sombra, névoa, curva de cor e horizonte.
   Peça do visor do modelo 3D: o visor.js importa este arquivo com a mesma ?v=
   dele e o botão "Offline" (tela.js, M3D_VISOR) o guarda.

   Tudo aqui é feito por código: nenhuma textura baixada. No celular não há
   passe extra — a curva de filme mora no tone mapping do próprio material e a
   névoa no mesmo desenho; no PC a curva sai no passe final, junto do acabamento.

   · preparar()    troca trechos da biblioteca ANTES do primeiro material
   · criarCeu()    céu com nuvens (assadas uma vez na GPU) e a luz que ele dá
   · acabamento()  o passe final do modo Alta
   · criarLonge()  o terreno de longe, emendado na borda do modelo
   · VISTAS        câmera de cada vista, em pé (retrato) e deitada */

/* ---------- o que se mexe para mudar o olhar ---------- */
export const OLHAR = {
  mes: 2,                              // com a hora do controle (16:30), sol a 24° do lado oeste: a avenida acesa de lado
  expo: 1.60, sol: 6.6, ceu: .92,
  nevoa: .00026,                       // na escala de sempre (é o que os roteiros do cinema mandam)
  zenite: [.045, .130, .350], meio: [.150, .305, .590], horizonte: [.290, .450, .730],
  poente: [.98, .60, .34],             // horizonte do lado do sol baixo
  chao: [.215, .205, .165],            // o que o chão ao sol devolve para cima
};
const f = v => v.toFixed(5), v3 = a => `vec3(${a.map(f).join(', ')})`;

/* Curva de filme: pé curto, meio reto e ombro longo. Antes dela, a VEGETAÇÃO é
   puxada para o verde-oliva escuro das fotos da obra: a folha do modelo chegava
   verde-limão, e era ela que dava cara de jogo a qualquer enquadramento. A regra
   olha a cor (verde acima do azul e do vermelho), então vale igual para árvore,
   grama e mata de longe, no Leve e na Alta; ipê, telha e ciclovia não entram. */
const FILME = `
  vec3 filme1(vec3 x) { return x * (x * (8.97761 * x + 2.34011) + .54289) / (x * x * (8.84295 * x + 10.24407) + 1.); }
  vec3 filme(vec3 c) { c = max(c, vec3(0.)); float l = dot(c, vec3(.2126, .7152, .0722));
    float vg = smoothstep(.04, .42, (c.g - max(c.b, c.r * .84)) / (c.g + 1e-4)) * smoothstep(.10, .32, c.r / (c.g + 1e-4)); c = mix(c, l * vec3(1.02, 1.0, .60), vg * .52) * (1. - vg * .36);
    l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, vec3(l), smoothstep(.8, 6., l) * .5);
    c = filme1(c); l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), l + (c - l) * 1.08);
    vec3 r = sqrt(min(c, vec3(1.))); r = mix(r, r * r * (3. - 2. * r), .55); c = r * r;
    c *= mix(vec3(.985, .995, 1.03), vec3(1.02, 1.0, .97), smoothstep(.01, .35, l)); return min(c, vec3(1.)); }\n`;

/* O horizonte é UMA função: o céu termina nela e a névoa vai para ela, na mesma
   direção — é o que faz o terreno de longe sumir no céu sem linha. */
const HOR = `uniform vec3 uHz, uHzSol, uSolD;
  vec3 horizonte(vec3 d) { float c = dot(d.xz, uSolD.xz) / max(length(d.xz) * length(uSolD.xz), 1e-4); float p = max(c * .5 + .5, 0.); return mix(uHz, uHzSol, p * p * p * .8); }\n`;
// valores que todos os materiais dividem: objeto simples (e não Vector3) porque o
// three.js clona o que é Vector3 para cada material, e aí o sol andava só no primeiro
const U = { uHz: { value: { x: .5, y: .64, z: .8 } }, uHzSol: { value: { x: .8, y: .78, z: .74 } }, uSolD: { value: { x: 0, y: 1, z: 0 } }, uOcl: { value: { x: 0, y: 0, z: 1, w: 0 } } };
const OCL = { rt: null };

export function preparar(THREE) {
  const C = THREE.ShaderChunk;
  { const rt = OCL.rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }), tx = rt.texture; tx.isRenderTargetTexture = false; tx.clone = () => tx; U.tOcl = { value: tx }; }   // a MESMA textura em todos os materiais
  const troca = (k, a, b) => { const s = C[k].replace(a, b); if (s === C[k]) console.warn('luz: trecho não achado em ' + k); C[k] = s; };
  troca('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', FILME + 'vec3 CustomToneMapping( vec3 color ) { return filme( color * toneMappingExposure ); }');
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, U); }
  Object.assign(THREE.UniformsLib.fog, U);
  /* A névoa cai com a altura (a vista de cima não fica leitosa), come mais azul
     do que está longe e entra ANTES da curva de cor: o mesmo resultado no
     celular (curva no material) e no PC (curva no passe final). */
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vNeb;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vNeb = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying vec3 vNeb;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
    ${HOR}
    vec3 neblina(vec3 cor) {
      vec3 r = (vec4(vNeb, 0.) * viewMatrix).xyz; float d = length(r); vec3 v = r / max(d, 1e-3);
      float ya = max(cameraPosition.y, 0.) / 230., yb = max(cameraPosition.y + r.y, 0.) / 230., dy = yb - ya;
      float dens = abs(dy) < .002 ? exp(-ya) : (exp(-ya) - exp(-yb)) / dy;
      #ifdef FOG_EXP2
        float k = fogDensity;
      #else
        float k = .00026;
      #endif
      float q_ = max(d - 40., 0.) * k; float t = (q_ * .12 + pow(q_ * 1.55, 3.)) * dens; vec3 e = exp(-min(t, 9.) * vec3(.80, 1., 1.28));
      return cor * e + horizonte(v) * fogColor * (1. - e);
    }
  #endif`;
  C.tonemapping_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = neblina( gl_FragColor.rgb );\n#endif\n' + C.tonemapping_fragment;
  C.fog_fragment = '';
  /* OCLUSÃO DE CONTATO sem passe por quadro. O relevo da cena visto de cima
     (criarOclusao) é uma textura de alturas borradas: quem está abaixo da média
     do que há em volta vê menos céu e recebe menos luz ambiente. Dá peso ao pé
     do muro, ao carro no chão, à copa por dentro — por UMA leitura de textura. */
  C.fog_pars_fragment = C.fog_pars_fragment.replace('vec3 neblina(', `uniform sampler2D tOcl; uniform vec4 uOcl;
    float oclusaoDoLugar() { vec3 w = cameraPosition + (vec4(vNeb, 0.) * viewMatrix).xyz; vec2 q = (w.xz - uOcl.xy) / uOcl.z; float m = max(abs(q.x), abs(q.y)); if (m > 1. || uOcl.w <= 0.) return 1.;
      vec2 h = texture2D(tOcl, vec2(q.x, -q.y) * .5 + .5).rg; float a = 1. - exp(-max(h.x - w.y - .06, 0.) * .75), b = 1. - exp(-max(h.y - w.y - .3, 0.) * .13);
      return 1. - uOcl.w * (1. - (1. - .52 * a) * (1. - .62 * b)) * (1. - smoothstep(.85, 1., m)); }
    vec3 neblina(`);
  troca('aomap_fragment', /^/, '#ifdef USE_FOG\n { float oc_ = oclusaoDoLugar(); reflectedLight.indirectDiffuse *= oc_; reflectedLight.indirectSpecular *= oc_ * oc_; }\n#endif\n');
  /* A sombra some suave na beira do mapa: cortada seca, a avenida trazia uma
     linha reta de "acabou a sombra" atravessando a pista. */
  troca('shadowmap_pars_fragment', /return shadow;\s*\}\s*vec2 cubeToUV/, `if ( frustumTest ) { vec2 b_ = abs( shadowCoord.xy - .5 ) * 2.; shadow = mix( shadow, 1., smoothstep( .84, .995, max( b_.x, b_.y ) ) ); }
		return shadow;
	}
	vec2 cubeToUV`);
}

/* As alturas para a oclusão: a cena de cima, borrada em dois raios (contato e
   entorno). Só é refeita quando a sombra é (assar), nunca a cada quadro. */
export function criarOclusao(THREE, renderer, scene) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return { assar() { }, forca() { } };
  const N = 1024, alvo = d => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: d }), A = alvo(true), B = alvo(false), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900); cam.up.set(0, 0, -1);
  const mA = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, vertexShader: `varying float vY; void main() { vec4 w = vec4(position, 1.);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      w = modelMatrix * w; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY, vY, 0., 1.); }' });
  const mB = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, r: { value: new THREE.Vector4() } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec4 r; void main() { vec2 s = vec2(0.); float p = 0.; for (int i = -8; i <= 8; i++) { float k = float(i) / 8., g = exp(-2.2 * k * k); s += g * vec2(texture2D(t, u + r.xy * k).r, texture2D(t, u + r.zw * k).g); p += g; } gl_FragColor = vec4(s / p, 0., 1.); }' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mB), cq = new THREE.Scene(), c0 = new THREE.Camera(); q.frustumCulled = false; cq.add(q);
  const u = U.uOcl.value; let forca = 1;
  return { forca(v) { forca = v; if (u.w) u.w = Math.max(v, 1e-4); },
    assar(x, z, meia) {
      const some = []; scene.traverseVisible(o => { if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO) some.push(o); }); some.forEach(o => { o.visible = false; });
      const antes = renderer.getRenderTarget(), om = scene.overrideMaterial, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), cb = renderer.clippingPlanes; renderer.setClearColor(0, 1);
      cam.left = -meia; cam.right = meia; cam.top = meia; cam.bottom = -meia; cam.position.set(x, 500, z); cam.lookAt(x, 0, z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      scene.overrideMaterial = mA; renderer.setRenderTarget(A); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = om; some.forEach(o => { o.visible = true; });
      const p = .5 / meia, r1 = Math.max(1.5, meia / N * 5) * p, r2 = 9 * p; renderer.clippingPlanes = [];
      mB.uniforms.t.value = A.texture; mB.uniforms.r.value.set(r1, 0, r2, 0); renderer.setRenderTarget(B); renderer.render(cq, c0);
      mB.uniforms.t.value = B.texture; mB.uniforms.r.value.set(0, r1, 0, r2); renderer.setRenderTarget(OCL.rt); renderer.render(cq, c0);
      renderer.clippingPlanes = cb; renderer.setRenderTarget(antes); renderer.setClearColor(cc, ca); u.x = x; u.y = z; u.z = meia; u.w = Math.max(forca, 1e-4);
    } };
}

/* ---------- CÉU ----------
   Uma esfera atrás de tudo, desenhada por último entre os opacos (só paga o
   pixel que ficou vazio). As nuvens são assadas uma vez, numa textura que se
   repete: três leituras por pixel, no lugar de doze oitavas de ruído. */
const RUIDO = `
  float h21(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
  float vn(vec2 p, float n) { vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, n), b = mod(i + 1., n);
    return mix(mix(h21(a), h21(vec2(b.x, a.y)), u.x), mix(h21(vec2(a.x, b.y)), h21(b), u.x), u.y); }
  float fbm(vec2 p, float n) { float a = .5, s = 0.; for (int i = 0; i < 7; i++) { s += a * vn(p + float(i) * 17., n); p *= 2.; n *= 2.; a *= .5; } return s; }
  float gomo(vec2 p, float n) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * (1. - abs(vn(p + float(i) * 9., n) * 2. - 1.)); p *= 2.; n *= 2.; a *= .5; } return s; }\n`;
function assarNuvens(THREE, renderer, lado) {
  const rt = new THREE.WebGLRenderTarget(lado, lado, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 vU; ${RUIDO}
      float dens(vec2 u) { vec2 w = vec2(fbm(u * 6. + 3., 6.), fbm(u * 6. + 41., 6.)) - .5; vec2 q = u + w * .055;
        float base = fbm(q * 5. + 11., 5.), g = gomo(q * 16. + 5., 16.); return base * .74 + g * .30 - .05; }
      void main() { float d = dens(vU); float alta = fbm(vec2(vU.x * 3., vU.y * 9.) + fbm(vU * 5., 5.) * 0.9 + 70., 96.);
        gl_FragColor = vec4(d, dens(vU + vec2(.014, .009)), alta, 1.); }` });
  const c = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; c.add(q);
  const a = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(c, new THREE.Camera()); renderer.setRenderTarget(a);
  q.geometry.dispose(); m.dispose(); return rt.texture;
}
export function criarCeu(THREE, renderer, { alta, sunDir }) {
  const nuv = assarNuvens(THREE, renderer, alta ? 1024 : 512); nuv.anisotropy = 4;
  const UC = { tNuv: { value: nuv }, uZen: { value: new THREE.Vector3() }, uMeio: { value: new THREE.Vector3() }, uSolC: { value: new THREE.Vector3() }, uLuzN: { value: 1 }, ...U };
  const mat = captura => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: !captura, uniforms: UC,
    vertexShader: `varying vec3 vDir; void main() { vec4 w = modelMatrix * vec4(position, 1.); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * .999999; }`,
    fragmentShader: `varying vec3 vDir; uniform sampler2D tNuv; uniform vec3 uZen, uMeio, uSolC; uniform float uLuzN; ${HOR}
      void main() { vec3 d = normalize(vDir); float y = max(d.y, 0.); vec3 hz = horizonte(d);
        vec3 c = mix(mix(hz, uMeio, smoothstep(0., .24, y)), uZen, smoothstep(.18, .95, y));
        float s = max(dot(d, uSolD), 0.); c += uSolC * (pow(s, 6.) * .10 + pow(s, 48.) * .22);
        ${captura ? '' : 'c += uSolC * (pow(s, 900.) * 2.2 + smoothstep(.99975, .99985, s) * 30.);'}
        if (d.y > .004) {
          vec2 q = d.xz / (d.y + .11); vec4 a = texture2D(tNuv, q * .115 + vec2(.13, .41)), b = texture2D(tNuv, q * .34 + vec2(.57, .20));
          float n = a.r + (b.r - .46) * .34, n2 = a.g + (b.g - .46) * .34, lim = .585;
          float cob = smoothstep(lim, lim + .19, n), corpo = smoothstep(lim, lim + .30, n);
          float lado = clamp(.60 + (n - n2) * 5.5 - corpo * .22, .18, 1.);           // face virada para o sol clara, miolo e base cinza-azulados
          vec3 claro = vec3(1.85, 1.80, 1.72) * uLuzN * mix(vec3(1.), uSolC, .45), escuro = mix(uMeio, vec3(.74, .78, .85), .85) * uLuzN;
          vec3 nu = mix(escuro, claro, lado) + uSolC * pow(s, 10.) * (1. - corpo) * .5;
          float ci = smoothstep(.40, .80, a.b) * .50 * smoothstep(.05, .35, d.y); c = mix(c, vec3(1.02, 1.03, 1.05) * uLuzN * .92, ci);
          float some = smoothstep(.012, .15, d.y); nu = mix(hz * 1.06, nu, smoothstep(.02, .30, d.y)); c = mix(c, nu, cob * some * .96);
        }
        ${captura ? `if (d.y < 0.) c = mix(hz * .6, ${v3(OLHAR.chao)} * uLuzN * 1.3, smoothstep(0., -.16, d.y)); c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))) * vec3(1.02, 1., .97), .62);  /* a luz do céu é quase neutra: com o azul cheio, toda sombra saía azul */` : ''}
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 20), mat(false)); ceu.frustumCulled = false; ceu.renderOrder = 40; ceu.userData.noAO = true; ceu.raycast = () => { };
  const cena = new THREE.Scene(); cena.add(new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), mat(true)));
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), poe = (o, a, m = 1) => { o.x = a[0] * m; o.y = a[1] * m; o.z = a[2] * m; };
  /* a cor do céu pela altura do sol: k = 0 com sol alto, 1 no poente; noite = sol abaixo do horizonte */
  function hora(el, tinta) {
    const g = el * 180 / Math.PI, k = 1 - Math.max(0, Math.min(1, (g - 3) / 34)), dia = Math.max(.06, Math.min(1, (g + 7) / 14));
    poe(UC.uZen.value, mix(OLHAR.zenite, [.050, .105, .270], k), dia); poe(UC.uMeio.value, mix(OLHAR.meio, [.250, .300, .450], k), dia);
    let h = mix(OLHAR.horizonte, [.50, .46, .56], k); if (tinta) h = h.map((v, i) => v * .35 + tinta[i] * .65);
    poe(U.uHz.value, h, dia); poe(U.uHzSol.value, mix([.66, .72, .78], OLHAR.poente, k), dia);
    poe(UC.uSolC.value, mix([1.0, .95, .86], [1.0, .56, .24], k), Math.max(.12, dia)); UC.uLuzN.value = dia * (1 - .22 * k);
    poe(U.uSolD.value, [sunDir.x, sunDir.y, sunDir.z]);
  }
  return { mesh: ceu, cena, hora };
}

/* ---------- acabamento do modo Alta: a curva, nitidez e vinheta num passe só */
export const ACABAMENTO = {
  uniforms: { tDiffuse: { value: null }, uEx: { value: 1 }, uT: { value: { x: 1 / 1280, y: 1 / 720 } } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uEx; uniform vec2 uT; varying vec2 vUv; ${FILME}
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0., uT.y)).rgb, s = texture2D(tDiffuse, vUv - vec2(0., uT.y)).rgb, e = texture2D(tDiffuse, vUv + vec2(uT.x, 0.)).rgb, o = texture2D(tDiffuse, vUv - vec2(uT.x, 0.)).rgb;
      c = clamp(c + (c * 4. - n - s - e - o) * .10, min(c, min(min(n, s), min(e, o))), max(c, max(max(n, s), max(e, o))));
      vec2 d = vUv - .5; c = filme(c * uEx * (1. - dot(d, d) * .38)); gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .012; }` };

/* ---------- alcance da sombra: perto, o mapa cobre pouco e a sombra sai nítida;
   de longe, cobre a obra. Em degraus (com folga): só troca de degrau refaz. */
const DEGRAUS = [55, 95, 190, 420];
export function alcanceSombra(dist, atual) {
  const quer = dist < 34 ? 55 : dist < 95 ? 95 : dist < 230 ? 190 : 420;
  if (quer === atual) return atual;
  const i = DEGRAUS.indexOf(atual); if (i < 0) return quer;
  const lim = [34, 95, 230]; if (quer > atual && dist < lim[i] * 1.15) return atual; if (quer < atual && dist > lim[i - 1] * .87) return atual;
  return quer;
}

/* ---------- TERRENO DE LONGE ----------
   O modelo acaba na borda do levantamento, e a avenida parecia uma maquete
   recortada boiando no cinza. Aqui a borda continua: uma fita emendada vértice
   a vértice na beira do modelo e, dela em diante, uma malha que segue as cotas
   da borda e ondula até o horizonte, onde some na névoa. É ILUSTRATIVO: não é
   levantamento, e a ficha ao tocar diz isso. */
function lgn(s) { let a = s >>> 0; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); }
function ruido2(seed) {
  const T = new Float32Array(4096), r = lgn(seed); for (let i = 0; i < 4096; i++) T[i] = r();
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => T[((p & 63) << 6) | (q & 63)];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  return (x, y) => n(x, y) * .55 + n(x * 2.1 + 7, y * 2.1 + 3) * .28 + n(x * 4.3 + 1, y * 4.3 + 9) * .17;
}
const suave = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/* a beira de cima das saias do modelo: arestas cujos dois pontos são os mais altos do seu (x, y) */
function bordaDasSaias(geos) {
  const topo = new Map(), K = (x, y) => Math.round(x * 50) + '|' + Math.round(y * 50), tri = [];
  for (const g of geos) { const p = g.attributes.position.array, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.length / 3;
    for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map(k => { const i = 3 * (ix ? ix[t + k] : t + k); return [p[i], -p[i + 2], p[i + 1]]; }); tri.push(v); for (const q of v) { const k = K(q[0], q[1]), z = topo.get(k); if (z === undefined || q[2] > z) topo.set(k, q[2]); } } }
  const ar = new Map(), alto = q => topo.get(K(q[0], q[1])) - q[2] < .012;
  for (const v of tri) for (let i = 0; i < 3; i++) { const a = v[i], b = v[(i + 1) % 3]; if (!alto(a) || !alto(b)) continue; const ka = K(a[0], a[1]), kb = K(b[0], b[1]); if (ka === kb) continue; ar.set(ka < kb ? ka + '/' + kb : kb + '/' + ka, [a, b]); }
  return [...ar.values()];
}
function pintarBairro(THREE, r) {   // o bairro visto de cima: quadras, telhados, quintais e copas (240 m de lado)
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), m = S / 240;
  g.fillStyle = '#77796f'; g.fillRect(0, 0, S, S);
  const telha = ['#9a978f', '#8b8982', '#a9a69d', '#7f7d78', '#a05f43', '#8d5239', '#b0704f', '#b9b5aa', '#6f7a80'], qy = 48, qx = 80;
  for (let y = 0; y < 240; y += qy) for (let x = 0; x < 240; x += qx) {
    const x0 = x + 4, y0 = y + 4, w = qx - 8, h = qy - 8; g.fillStyle = '#a5a299'; g.fillRect((x0 - 1.6) * m, (y0 - 1.6) * m, (w + 3.2) * m, (h + 3.2) * m); g.fillStyle = '#5d6b41'; g.fillRect(x0 * m, y0 * m, w * m, h * m);
    for (const lado of [0, 1]) for (let u = x0; u < x0 + w - 3;) { const l = 5 + r() * 5, pf = 9 + r() * 8, rec = r() * 2.5; if (r() < .9) {
      const X = u * m, Y = (lado ? y0 + h - pf - rec : y0 + rec) * m, W = Math.min(l, x0 + w - u) * m, H = pf * m;
      g.fillStyle = 'rgba(24,28,36,.55)'; g.fillRect(X + 1.4 * m, Y + 1.2 * m, W, H); g.fillStyle = telha[(r() * telha.length) | 0]; g.fillRect(X, Y, W - .5 * m, H); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(X, Y + H / 2, W - .5 * m, H / 2);
      if (r() < .35) { g.fillStyle = '#3f6ea8'; g.beginPath(); g.arc(X + W * .5, Y + H * .3, .8 * m, 0, 7); g.fill(); } } u += l; }
    for (let i = 0; i < 16; i++) { const X = (x0 + r() * w) * m, Y = (y0 + h * (.36 + r() * .28)) * m, R = (1.6 + r() * 2.6) * m; g.fillStyle = 'rgba(16,24,18,.45)'; g.beginPath(); g.arc(X + R * .5, Y + R * .4, R, 0, 7); g.fill(); g.fillStyle = ['#3e5a2a', '#4d6b32', '#35502a'][i % 3]; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function pintarMata(THREE, r) {   // copas vistas de cima (64 m de lado)
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#2c3f1f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { const x = r() * S, y = r() * S, R = 12 + r() * 26, k = r(); for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -40 || y + dy < -40 || x + dx > S + 40 || y + dy > S + 40) continue;
    const gr = g.createRadialGradient(x + dx - R * .3, y + dy - R * .35, 0, x + dx, y + dy, R); const h = 78 + k * 30, l = 20 + r() * 9; gr.addColorStop(0, `hsla(${h},31%,${l + 11}%,.95)`); gr.addColorStop(.7, `hsla(${h},32%,${l - 1}%,.9)`); gr.addColorStop(1, `hsla(${h},40%,9%,0)`); g.fillStyle = gr; g.beginPath(); g.arc(x + dx, y + dy, R, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/* { saias: geometrias das saias da borda, z: (x, y) → cota do que já existe ali (NaN fora), perto: textura do terreno do modelo, az: rumo da avenida } */
export function criarLonge(THREE, { saias, z, perto, ladrilho = 5, az = 0, alta = false }) {
  const ar = bordaDasSaias(saias); if (ar.length < 8) return null;
  const rnd = lgn(77), R1 = ruido2(5), R2 = ruido2(19);
  // amostras da borda, uma a cada ~7 m
  const am = []; for (const [a] of ar) if (!am.some(q => Math.abs(q[0] - a[0]) + Math.abs(q[1] - a[1]) < 7)) am.push(a);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of am) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const H = (x, y) => { let s = 0, w = 0, dm = 1e18; for (const q of am) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < dm) dm = d; const k = 1 / ((d + 30) * Math.sqrt(d + 30)); s += k * q[2]; w += k; } const d = Math.sqrt(dm);
    const morro = (R1(x / 330, y / 330) - .5) * 52 * suave(30, 520, d) + (R2(x / 950, y / 950) - .32) * 170 * suave(500, 2600, d); return [s / w + morro, d]; };
  const pos = [], idx = [], per = [], mata = [];
  const tipo = (x, y, d) => suave(.47, .55, R2(x / 260 + 3, y / 260) + .16 * (1 - suave(180, 620, d))) * .92;   // perto da obra, mais mata que bairro: o telhado desenhado no chão só convence de longe
  const poe = (x, y, h, d, p) => { pos.push(x, h, -y); per.push(p); mata.push(tipo(x, y, d)); return pos.length / 3 - 1; };
  // 1) a fita: da beira do modelo para fora
  const nor = new Map(), K = q => Math.round(q[0] * 50) + '|' + Math.round(q[1] * 50);
  for (const [a, b] of ar) { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; let nx = dy / L, ny = -dx / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const f1 = Number.isFinite(z(mx + nx * .6, my + ny * .6)), f2 = Number.isFinite(z(mx - nx * .6, my - ny * .6)); if (f1 && f2) continue; if (f1) { nx = -nx; ny = -ny; }
    for (const q of [a, b]) { const k = K(q), v = nor.get(k) || { q, x: 0, y: 0, i: null }; v.x += nx * L; v.y += ny * L; nor.set(k, v); } }
  const FILAS = [0, 4, 14, 34];
  for (const v of nor.values()) { const L = Math.hypot(v.x, v.y) || 1, nx = v.x / L, ny = v.y / L;
    v.i = FILAS.map((d, j) => { const x = v.q[0] + nx * d, y = v.q[1] + ny * d; if (!j) return poe(x, y, v.q[2], 0, 1); const [h, dd] = H(x, y), dentro = z(x, y); let hz = v.q[2] + (h - v.q[2]) * suave(0, 26, d) - .02 * j; if (Number.isFinite(dentro)) hz = Math.min(hz, dentro - 1.2); else if (dd < d * .55) hz -= .4; return poe(x, y, hz, d, 1 - suave(16, 60, dd)); }); }
  for (const [a, b] of ar) { const A = nor.get(K(a)), B = nor.get(K(b)); if (!A || !B) continue; for (let j = 0; j < FILAS.length - 1; j++) idx.push(A.i[j], B.i[j], A.i[j + 1], B.i[j], B.i[j + 1], A.i[j + 1]); }
  // 2) a malha: 12 m perto da obra, abrindo até 3,4 km
  const eixo = (a0, a1) => { const v = []; for (let u = a0 - 130; u <= a1 + 130; u += 15) v.push(u); let p = 17; let l = v[0], h = v[v.length - 1]; const M = (a0 + a1) / 2; while (h - M < 3400) { p *= 1.2; h += p; l -= p; v.push(h); v.unshift(l); } return v; };
  const X = eixo(x0, x1), Y = eixo(y0, y1), b0 = pos.length / 3;
  for (const y of Y) for (const x of X) { const [h, d] = H(x, y), dentro = z(x, y); let hz = h; if (Number.isFinite(dentro)) hz = Math.min(h, dentro) - 7; else hz -= 1.6 * (1 - suave(16, 36, d)); poe(x, y, hz, d, Number.isFinite(dentro) && d > 13 ? -1 : 1 - suave(16, 60, d)); }
  for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = b0 + j * X.length + i, b = a + 1, c = a + X.length, d = c + 1; if ((i + j) & 1) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c); }
  for (let t = 0; t < idx.length; t += 3) {   // toda face para cima (a fita dobra nas quinas da borda)
    const [a, b, c] = [3 * idx[t], 3 * idx[t + 1], 3 * idx[t + 2]]; const cr = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]); if (cr < 0) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPerto', new THREE.Float32BufferAttribute(per, 1)); g.setAttribute('aMata', new THREE.Float32BufferAttribute(mata, 1)); g.setIndex(idx);
  // a normal sai da própria função das cotas: pelos triângulos, a fita dobrada numa quina da borda dava riscos pretos
  const nm = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = -pos[i + 2], h = H(x, y)[0], gx = (H(x + 5, y)[0] - h) / 5, gy = (H(x, y + 5)[0] - h) / 5, L = Math.hypot(gx, gy, 1); nm[i] = -gx / L; nm[i + 1] = 1 / L; nm[i + 2] = gy / L; }
  g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
  const ca = Math.cos(az), sa = Math.sin(az);
  const mat = new THREE.MeshStandardMaterial({ map: perto, roughness: 1, side: THREE.FrontSide }); mat.name = 'longe';
  const tB = pintarBairro(THREE, rnd), tM = pintarMata(THREE, rnd);
  mat.onBeforeCompile = s => { s.uniforms.tB = { value: tB }; s.uniforms.tM = { value: tM };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPerto, aMata; varying float vPe, vMa; varying vec2 vPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPe = aPerto; vMa = aMata; vPl = vec2(position.x, -position.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPe, vMa; varying vec2 vPl; uniform sampler2D tB, tM;').replace('#include <map_fragment>', `
      { vec2 q = mat2(${f(ca)}, ${f(sa)}, ${f(-sa)}, ${f(ca)}) * vPl; vec3 b = texture2D(tB, q / 240.).rgb, m = texture2D(tM, vPl / 64.).rgb, m2 = texture2D(tM, vPl / 211. + .3).rgb; m = mix(m, m2, .35) * 1.15;
        float r = texture2D(tM, vPl / 47.).g; float k = smoothstep(.30, .70, vMa + (r - .30) * .9);
        vec3 gr = texture2D(map, vPl / ${f(ladrilho)}).rgb * (.80 + texture2D(tM, vPl / 90.).g * .75);
        diffuseColor.rgb *= mix(mix(mix(b, m, k), gr, smoothstep(.15, .75, vPe + (r - .3) * .8)), vec3(.21, .175, .14), smoothstep(-.05, -.4, vPe)); }  /* por baixo da avenida: terra escura, para a drenagem aparecer */`); };
  mat.customProgramCacheKey = () => 'longe';
  const chao = new THREE.Mesh(g, mat); chao.name = 'longe'; chao.receiveShadow = true;
  // 3) mata de longe: copas em volume, uma malha só
  // perto da borda a copa facetada se via: ali vão as árvores da peça do verde (arvores), que o visor planta
  const tr = [], arv = []; let guarda = 0, feitas = 0; const N = alta ? 2600 : 1000; while (feitas < N && guarda++ < 40000) { const a = rnd() * 6.283, d = 20 + rnd() ** 1.5 * 760, q = am[(rnd() * am.length) | 0], x = q[0] + Math.cos(a) * d, y = q[1] + Math.sin(a) * d; if (tipo(x, y) < .5 && rnd() < .93) continue; const [h, dd] = H(x, y); if (dd < 22 || Number.isFinite(z(x, y))) continue; if (dd < 150) { arv.push({ sp: rnd() < .6 ? '_exist' : '_gen', p: [x, y, h - .1], H: 6 + rnd() * 5, cr: 2.6 + rnd() * 2, rot: rnd() * 6.28 }); feitas++; continue; } feitas++; tr.push([x, y, h, 3.4 + rnd() * 3.4, rnd()]); }
  // cada "copa" é um punhado de três, para a mata não virar bolas soltas
  const cop = [], cc0 = [], cn = [], ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (const [ox, oy, oz, R] of [[0, .25, 0, .78], [.72, -.05, .2, .60], [-.45, -.02, .45, .66]]) for (let i = 0; i < ico.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(ico, i), k = R * (.78 + .5 * R1(v.x * 3 + ox * 9 + 9, v.y * 3 + v.z * 5 + 9)); const P = [v.x * k + ox, v.y * k * .9 + oy, v.z * k + oz]; cop.push(...P);
    const q = new THREE.Vector3(v.x * .75 + P[0] * .4, v.y * .8 + .25, v.z * .75 + P[2] * .4).normalize(); cn.push(q.x, q.y, q.z); const s = .30 + .70 * suave(-.6, .9, P[1]); cc0.push(s, s, s); }
  const co = new THREE.BufferGeometry(); co.setAttribute('position', new THREE.Float32BufferAttribute(cop, 3)); co.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3)); co.setAttribute('color', new THREE.Float32BufferAttribute(cc0, 3));
  const im = new THREE.InstancedMesh(co, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), tr.length), O = new THREE.Object3D(), cor = new THREE.Color();
  tr.forEach((t, i) => { O.position.set(t[0], t[2] + t[3] * .55, -t[1]); O.rotation.set(0, t[4] * 6.28, 0); O.scale.set(t[3], t[3] * (.85 + t[4] * .4), t[3]); O.updateMatrix(); im.setMatrixAt(i, O.matrix); im.setColorAt(i, cor.setHSL(.23 + t[4] * .06, .32, .088 + ((i * 7) % 10) * .008)); });
  im.name = 'longe'; im.computeBoundingSphere(); im.raycast = () => { };
  return { chao, mata: im, arvores: arv, info: { disc: 'Ilustrativo', t: 'Entorno de longe (ilustrativo)', rows: [['Observação', 'continuação suavizada da borda do modelo, com bairro e mata desenhados só para dar horizonte — não é levantamento nem projeto']], src: 'modelo' } };
}

/* ---------- VISTAS: a câmera de cada vista no computador (deitada) e no celular em
   pé. Vale por cima do index.json (que vem do pipeline do modelo e é refeito na
   importação); obra sem entrada aqui usa a do índice, com a distância ajustada. */
export const VISTAS = {
  teotonio: {
    //            deitada                                              em pé
    geral:     { d: [[-264, -458, 64], [-184, -262, 4]],       r: [[-296, -512, 100], [-184, -262, 2]] },
    pedestre:  { d: [[-13.5, -23, 5.6], [6, 14, 3.8]],       r: [[-13.5, -23, 5.9], [1, 14, 3.4]] },
    motorista: { d: [[-31, -46, 4.4], [6, 8, 4.0]],          r: [[-31, -46, 4.6], [6, 8, 3.4]] },
    drenagem:  { d: [[-58, -88, 25], [-58, -50, 0]],         r: [[-68, -98, 32], [-60, -54, 0]] },
    corte:     { fatia: { eixo: 'PD', m: 4738, t0: -40, t1: 40, prof: 18 }, d: [[6.4, 6.4, 2.6], [0, 1.2, .1]], r: [[7.2, 6.8, 2.6], [0, 1.4, .55]] },
    muro:      { d: [[29, 46, 9.8], [47, 76, 7.2]],           r: [[28, 48, 9.5], [48, 78, 6.5]] },
    planta:    { d: [[-52.6, -136.5, 690], [-53.5, -136, 0]], r: [[-54, -136.9, 1030], [-53.5, -136, 0]] },
    corrego:   { d: [[-98, -46, 8], [-74, -57, 2]],            r: [[-98, -46, 8], [-74, -57, 3.4]] },
    aerea:     { d: [[-54.5, -145.4, 50], [34.8, 48.9, 4]],  r: [[-68, -140, 62], [30, 48, 2]] },
    // só a apresentação usa: o fim da tarde, da ponta norte olhando para o sol que se põe
    fecho:     { d: [[196, 262, 74], [40, 60, 0]],           r: [[186, 262, 84], [70, 90, 0]] },
  },
};
/* ---------- O FILME DA OBRA (Apresentar a obra) ----------
   Começo: a mata se abre e a avenida aparece. Meio: a escola, a pista na altura
   dos olhos, o cruzamento, o que está por baixo e o muro. Fim: a avenida no
   pôr do sol. A câmera voa SOBRE o eixo ou acima dos telhados — nenhum plano
   passa por dentro de casa, copa ou muro (conferido quadro a quadro).
   c: { pe: tela em pé, titulo, sub, fecho: legenda do fim, camadasFim, tubos,
        corte: { pos, tgt, fatia, est } já nas coordenadas do modelo, expo } */
export const FILME_OBRA = {
  teotonio: c => { const pe = c.pe, P = [
    { id: 'abertura', dur: 10, ease: [.05, .5], hora: 16.25, cam: pe
      ? { pos: [[-284, -486, 48], [-291, -500, 76], [-296, -512, 100]], alvo: [[-204, -320, 34], [-192, -285, 14], [-184, -262, 2]] }
      : { pos: [[-276, -478, 42], [-271, -470, 56], [-264, -458, 66]], alvo: [[-206, -330, 34], [-192, -290, 14], [-184, -262, 4]] }, legenda: { t: c.titulo, s: c.sub, k: 'Modelo 3D da obra' } },
    { id: 'chegada', dur: 7, corte: true, ease: [.05, .1], cam: { eixo: 'PD', m: [4095, 4215], lado: -2, alt: 24, olhar: 62, ladoAlvo: 4, altAlvo: 2 }, legenda: { t: 'Do sítio aos retornos', s: 'PD 203 a 210', k: 'O começo da obra' } },
    { id: 'escola', dur: 7, corte: true, ease: [.1, .4], cam: pe ? { pos: [[-229, -396, 60], [-222, -374, 56], [-219, -354, 54]], alvo: [[-186, -288, 8], [-184, -280, 8]] } : { pos: [[-240, -372, 40], [-228, -338, 33], [-216, -306, 29]], alvo: [[-184, -292, 9], [-180, -278, 9]] }, legenda: { t: 'A escola', s: 'muros B, C e D · PD 211 a 214', k: 'O vizinho mais perto' } },
    { id: 'motorista', dur: 8, corte: true, ease: [.08, .25], camadas: { est: false }, cam: { eixo: 'PD', m: [4470, 4606], lado: 1.8, alt: 1.5, olhar: 30, altAlvo: 1.8 }, legenda: { t: 'Na pista', s: 'PD chegando ao cruzamento Hermógenes', k: 'Como quem dirige' } },
    { id: 'cruzamento', dur: 7, corte: true, ease: [.1, .4], cam: { orbita: { centro: [2, 14, 5], raio: pe ? [104, 92] : [80, 70], alt: pe ? [44, 38] : [34, 28], ang: [206, 232] } }, legenda: { t: 'Cruzamento Hermógenes', s: 'PD 231+03 · PE 128+14', k: 'O nó da avenida' } },
  ];
    if (c.tubos) P.push({ id: 'drenagem', dur: 8, corte: true, ease: [.1, .4], opac: { v: [1, .16], t: [.12, .42] }, camadas: { est: false, ilus: false, pai: false }, cam: { pos: [[-60, -100, 36], [-55, -87, 27]], alvo: [[-62, -56, 0], [-58, -50, 0]] }, legenda: { t: 'A rede de drenagem', s: c.tubos, k: 'Por baixo da pista' } });
    if (c.corte) { const k = c.corte, d = k.pos.map((v, i) => v - k.tgt[i]); P.push({ id: 'camadas', dur: 6, corte: true, ease: [.1, .5], camadas: { est: false, ilus: false }, fatia: k.fatia, cam: { pos: [k.pos.map((v, i) => v + d[i] * .45 + (i === 2 ? .8 : 0)), k.pos], alvo: [k.tgt, k.tgt] }, legenda: { t: 'As camadas do pavimento', s: 'corte na PD ' + k.est, k: 'Por baixo da pista' } }); }
    P.push({ id: 'muro', dur: 6, corte: true, ease: [.1, .3], camadas: { est: false }, cam: { pos: [[19, 33.5, 12.5], [32.5, 54.5, 10]], alvo: [[42, 68, 7], [54, 88, 7]] }, legenda: { t: 'Muro E e ciclovia', s: 'PE 129+15 a 136+10', k: 'Entre as duas pistas' } });
    P.push({ id: 'fecho', dur: 10, corte: true, ease: [.06, .6], hora: 18, mes: 11, exposicao: c.expo * 1.22, camadas: c.camadasFim || {}, cam: pe
      ? { pos: [[112, 158, 24], [140, 196, 42], [176, 246, 66]], alvo: [[60, 84, 12], [46, 66, 10], [40, 60, 12]] }
      : { pos: [[112, 158, 22], [140, 196, 36], [172, 240, 54]], alvo: [[50, 72, 14], [36, 62, 14], [28, 62, 14]] }, legenda: { ...c.fecho, fim: true } });
    return P; },
};
/* corte: a câmera é dada na estaca da fatia — [metros à frente, metros à direita, altura sobre o greide] */
export const DIST_RETRATO = 1.35;   // vista sem câmera própria para a tela em pé: recua
