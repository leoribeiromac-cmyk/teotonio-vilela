// ENTORNO MEDIDO no visor do app: leitor do formato ENTORNO-REAL v1.
//
// Casas, muros, chão, árvores, postes e fios em volta da obra, medidos nas fotos do
// voo de 23/10/2026. É o leitor do pacote original (que recebe o THREE de quem chama),
// com o que o app precisa a mais:
//
//  · `desloc` — o pacote tem a própria origem (x leste, y = cota − 750, z sul); aqui ele
//    entra num grupo deslocado, e tudo o que compara com a câmera desconta isso. A conta
//    está em js/modelo3d/modulos.js, a mesma da escola.
//  · SEM IMAGEM, COR LISA — faltando as imagens (rede, obra que não as tem), cada parede e telhado sai na cor média que
//    tem na foto (`cf` do bloco, medida por ferramentas/modelo3d-entorno-importar.py) e
//    a folhagem é desenhada no aparelho.
//  · a camada `avenida` não existe aqui: pista, guia e calçada são as do projeto.
//
//   const g = await carregarEntorno(THREE, 'modelo3d/teotonio/entorno-real/', { desloc, etapas: true, … });
//   g.userData.api.estado('projeto') · .mostrar(camada, liga) · .detalhe(camera) · .chegou(camera)
//   · .tocar(raio, camera, tela) → { el, ponto } | null · .dispor()

export const SITUACOES = {
  'medido':     { cor: '#1f6fd0', texto: 'Medido' },
  'estimado':   { cor: '#e8a200', texto: 'Estimado' },
  'ilustrativo':{ cor: '#8f7fae', texto: 'Ilustrativo' },
  'sem foto':   { cor: '#d0402a', texto: 'Sem foto' },
  'projeto':    { cor: '#a9aca8', texto: 'Projeto' }
};
// Camadas que cada estado desliga. O elemento que atrapalha a avenida nova traz no manifesto `conf` {a: esconde|esmaece, m: motivo}
// e o que deixou de existir traz `ate` (AAAA-MM-DD). Sem estado, nada disso é escondido: só chao_voo, que cobriria a avenida.
export const ESTADOS = { projeto: ['chao_voo'], voo: ['avenida', 'corte_projeto'] };
const ESPECIES = ['copa', 'alta', 'araucaria', 'palmeira', 'arbusto'];

/* ---------- leitura ---------- */
async function baixar(url, sinal, soma) {
  const r = await fetch(url, { signal: sinal });
  if (!r.ok) throw new Error(`Não foi possível baixar ${url} (${r.status})`);
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); soma(b.length); return b; }
  const L = []; let n = 0; const rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; L.push(value); n += value.length; soma(value.length); }
  const b = new Uint8Array(n); let o = 0; for (const p of L) { b.set(p, o); o += p.length; } return b;
}
async function abrir(b) {                                              // gzip puro: o importador já desfaz o texto (base 64 ou 85) do pacote
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;                       // o servidor já descompactou
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const INTEIRAS = { n: 0, max: (navigator.deviceMemory || 4) >= 4 ? 3 : 0 };
export function lerBloco(b, d) {
  const n = d.nv; let o = d.o;
  const d16 = k => { const r = new Uint16Array(k); let a = 0; for (let i = 0; i < k; i++) r[i] = a = (a + (b[o + i] | b[o + k + i] << 8)) & 65535; o += k * 2; return r; };
  const d8 = k => { const r = new Uint8Array(k); let a = 0; for (let i = 0; i < k; i++) r[i] = a = (a + b[o + i]) & 255; o += k; return r; };
  const jun = (T, c, passo, f) => { const v = Array.from({ length: c }, () => f(n)), r = new T(n * passo); for (let j = 0; j < c; j++) for (let i = 0; i < n; i++) r[i * passo + j] = v[j][i]; return r; };
  if (!d.k) return { pos: jun(Int16Array, 3, 4, d16), nor: jun(Int8Array, 3, 4, d8), uv: jun(Uint16Array, 2, 2, d16), cor: jun(Uint8Array, 4, 4, d8), el: d16(n), idx: d16(d.nt * 3) };
  // compacto (k = 1): coluna constante vira um número em `u`; posição em zigue-zague; índice conta para trás a partir do próximo vértice novo; sem normal (`sn`), ela sai dos triângulos
  const z16 = k => { const r = new Uint16Array(k); let a = 0; for (let i = 0; i < k; i++) { const v = b[o + i] | b[o + k + i] << 8; r[i] = a = (a + (v >> 1 ^ -(v & 1))) & 65535; } o += k * 2; return r; };
  let c = 0; const col = f => k => { const u = d.u[c++]; return u == null ? f(k) : new Uint16Array(k).fill(u); };
  const pos = jun(Int16Array, 3, 4, col(z16)), nor = d.sn ? null : jun(Int8Array, 3, 4, col(d8)), uv = jun(Uint16Array, 2, 2, col(z16)), cor = jun(Uint8Array, 4, 4, col(d8)), el = col(z16)(n), k = d.nt * 3, idx = new Uint16Array(k);
  for (let i = 0, novo = 0; i < k; i++) { const v = b[o + i] | b[o + k + i] << 8; idx[i] = novo - v; if (!v) novo++; }
  return { pos, nor: nor || normais(pos, idx, n), uv, cor, el, idx };
}

/* O pé do tronco entra no chão. O tronco foi modelado até a cota medida do terreno, e o terreno desenhado é uma malha mais
   grossa: num barranco a diferença passa de um palmo, e a árvore terminava no ar. Só a base desce; posição, altura e copa ficam. */
function pePlantado(d, b) {
  const n = b.nv, P = d.pos, pai = new Int32Array(n).map((_, i) => i), r = x => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; }, visto = new Map();
  for (let i = 0; i < n; i++) { const k = P[i * 4] + ',' + P[i * 4 + 1] + ',' + P[i * 4 + 2], j = visto.get(k); j === undefined ? visto.set(k, i) : pai[r(i)] = r(j); }
  for (let t = 0; t < d.idx.length; t += 3) { pai[r(d.idx[t])] = r(d.idx[t + 1]); pai[r(d.idx[t + 1])] = r(d.idx[t + 2]); }
  const cx = new Map(); for (let i = 0; i < n; i++) { const k = r(i); let c = cx.get(k); if (!c) cx.set(k, c = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]); for (let j = 0; j < 3; j++) { const v = P[i * 4 + j]; if (v < c[j * 2]) c[j * 2] = v; if (v > c[j * 2 + 1]) c[j * 2 + 1] = v; } }
  const desce = Math.round(.5 / b.q), perto = .15 / b.q;
  for (let i = 0; i < n; i++) { const c = cx.get(r(i)), h = c[3] - c[2]; if (h * b.q > 1.2 && h > 3 * Math.max(c[1] - c[0], c[5] - c[4]) && P[i * 4 + 1] - c[2] < perto) P[i * 4 + 1] = Math.max(-32768, P[i * 4 + 1] - desce); }   // em pé e comprido é tronco; galho não desce
}
// a cor lisa de cada pedaço (parede, telhado): `cf` traz uma cor por componente ligado, na ordem do primeiro vértice
function corLisa(b, d, cor, v0) {
  const s = atob(b.cf), pai = new Int32Array(b.nv).map((_, i) => i), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, I = d.idx, num = new Map();
  for (let t = 0; t < I.length; t += 3) { const x = raiz(I[t]), y = raiz(I[t + 1]), z = raiz(I[t + 2]), m = Math.min(x, y, z); pai[x] = pai[y] = pai[z] = m; }
  for (let i = 0; i < b.nv; i++) { const r = raiz(i); let k = num.get(r); if (k === undefined) num.set(r, k = num.size); for (let c = 0; c < 3; c++) cor[(v0 + i) * 4 + c] = d.cor[i * 4 + c] * s.charCodeAt(k * 3 + c) / 255; }
}

function normais(p, I, n) {                                              // média das faces de cada vértice, pesada pela área
  const s = new Float32Array(n * 3), r = new Int8Array(n * 4);
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 4, b = I[i + 1] * 4, c = I[i + 2] * 4, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]) { s[k] += x; s[k + 1] += y; s[k + 2] += z; } }
  for (let i = 0; i < n; i++) { const x = s[i * 3], y = s[i * 3 + 1], z = s[i * 3 + 2], l = 127 / (Math.hypot(x, y, z) || 1); r[i * 4] = Math.round(x * l); r[i * 4 + 1] = Math.round(y * l); r[i * 4 + 2] = Math.round(z * l); } return r;
}

/* ---------- material ---------- */
// uma textura de 1 linha por 1024 elementos: rgb = cor da situação; a = 255 escolhido
const corDe = e => e.sit === 'medido' && e.em > .3 ? '#7db4ec' : (SITUACOES[e.sit] || SITUACOES.projeto).cor;     // medido com erro acima de 0,30 m: azul claro
function paleta(THREE, E) {
  const L = 1024, H = Math.max(1, Math.ceil(E.length / L)), d = new Uint8Array(L * H * 4);
  E.forEach((e, i) => { const h = parseInt(corDe(e).slice(1), 16); d.set([h >> 16, h >> 8 & 255, h & 255, 0], i * 4); });
  const t = new THREE.DataTexture(d, L, H); t.needsUpdate = true; return t;
}
const CHAO = new Set(['terreno', 'terreno_escola', 'corte_projeto', 'fundo']);      // camadas que são chão (modulos.js tira o terreno do modelo de baixo delas)
function vestir(m, U, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.mascara ? o.mascara.uniforms : {}, { uAssada: { value: o.assada || 0 }, uMacro: { value: o.macro || 0 }, uGanho: { value: o.ganho || 1 }, uSat: { value: o.sat ?? 1 }, uEntra: o.entra || { value: 1 }, uPiso: { value: o.pisoV || [0, 0, 0, 0] }, uParede: o.paredeK || { value: 0 } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCor; attribute float aEl, aAss; varying float vAss; varying vec4 vCorE; flat varying float vEl; varying vec3 vMundo;\n#ifdef SEMFOTO\nvarying vec3 vNW;\n#endif\n#ifdef CARTA\nattribute vec3 aCarta; attribute vec4 aEixo; uniform vec3 uOlho; uniform float uCresce, uMiudo;\n#endif\n#ifdef TUFO\nattribute vec3 iC; attribute vec4 iP; attribute vec3 iR; uniform vec3 uOlho; uniform float uMiudo;\n#endif')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef TUFO\nvMapUv = iP.zw + (.02 + .96 * uv) * vec2(.25, .33333);\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef CARTA
        /* o cartão visto de lado é uma lasca: ele gira em torno do próprio centro para quem olha (aEixo.w diz quanto; a mata, quase tudo).
           De longe sobra uma parte deles, maior; perto, os da mata dão lugar aos miúdos (TUFO) */
        { vec3 cW = (modelMatrix * vec4(position - aCarta, 1.)).xyz, vC = normalize(cameraPosition - cW), nC = normalize(aEixo.xyz); nC *= dot(nC, vC) < 0. ? -1. : 1.;
          float dF = distance(cW, uOlho), mt = step(.7, aEixo.w), ff = inversesqrt(clamp(1. - (dF - 28.) * .0092, .2, 1.)); vec3 al = normalize(mix(nC, vC, aEixo.w)), e = cross(nC, al), g = aCarta;
          g = g * dot(nC, al) + cross(e, g) + e * dot(e, g) / (1. + dot(nC, al)); g *= mix(1., mix(1. + (ff - 1.) * .86, .88 * ff * .90, mt), uCresce); if (uMiudo > 0.) g *= mix(1., smoothstep(uMiudo - 16., uMiudo - 2., dF), mt); g *= smoothstep(1.4, 3.4, distance(cW, cameraPosition) / (length(g) + .2)); transformed += g - aCarta; }   // o que está colado na câmera some inteiro: virado para ela, enchia a tela de pontinhos
        #endif
        #ifdef TUFO
        { vec3 cW = (modelMatrix * vec4(iC, 1.)).xyz, nT = normalize(normalize(normal) * .45 + normalize(cameraPosition - cW)), uT = normalize(cross(iR, nT)), wT = cross(nT, uT);
          transformed = iC + (uT * position.x + wT * position.y) * iP.x * (1. - smoothstep(uMiudo - 10., uMiudo, distance(cW, uOlho))) * smoothstep(1.4, 3.4, distance(cW, cameraPosition) / (iP.x * .7 + .2)); }
        #endif`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n\n#ifdef SEMFOTO\nvNW = normal;\n#endif\nvCorE = aCor; vEl = aEl; vAss = aAss; vec4 mq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nmq = instanceMatrix * mq;\n#endif\nvMundo = (modelMatrix * mq).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vCorE; varying float vAss; flat varying float vEl; varying vec3 vMundo; float aFolha = 1.;
        uniform sampler2D uPal, uAlt; uniform sampler2D uFol; uniform float uParede, uPinta, uAssada, uMacro, uGanho, uSat, uPerto, uEntra, uFotoK;
        float h2(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float ru(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        #ifdef PISO
        ${o.mascara ? o.mascara.glsl : ''}
        uniform sampler2D uGrao, uCont; uniform vec4 uPiso, uContC, uContV, uPneu; uniform float uGraoK;
        #endif
        #ifdef SEMFOTO
        varying vec3 vNW;
        ${o.glslCasa || ''}
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>${o.mascara && o.pisoV ? `
        if (temChao(mEsc, cEsc, vMundo)) {                             // o chão da escola prevista manda; mas o barranco em pé na beira dela fica: é ele que fecha o degrau até o chão de baixo
          vec3 nB = normalize(cross(dFdx(vMundo), dFdy(vMundo))); vec3 bB = vec3(nB.x, 0., nB.z) * 1.5 / max(length(nB.xz), .01);
          if (abs(nB.y) > .75 || temChao(mEsc, cEsc, vMundo + bB) && temChao(mEsc, cEsc, vMundo - bB)) discard;
        }` : ''}
        #if defined(REPETE) && defined(USE_MAP)
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * textureLod(map, vMapUv, 12.).rgb, smoothstep(6., 60., distance(vMundo, cameraPosition)) * .9);   // de longe, a cor média: o desenho da textura repetida não forma grade
        #endif
        diffuseColor.rgb *= pow(vCorE.rgb, vec3(2.2)) * uGanho; diffuseColor.rgb = max(vec3(0.), mix(vec3(dot(diffuseColor.rgb, vec3(.2126,.7152,.0722))), diffuseColor.rgb, uSat));
        if (uMacro > 0.) { float r = ru(vMundo.xz*.07)*.5 + ru(vMundo.xz*.31+7.)*.3 + ru(vMundo.xz*1.7+3.)*.2; diffuseColor.rgb *= 1. + uMacro*(r-.5)*1.5; }
        #ifdef PISO
        {
          vec3 nG = abs(normalize(cross(dFdx(vMundo), dFdy(vMundo)))); vec2 qG = nG.y > .7 * max(nG.x, nG.z) ? vMundo.xz : nG.x > nG.z ? vMundo.zy : vMundo.xy; float dG = distance(vMundo, cameraPosition), de = 1. - smoothstep(10., 34., dG);
          #if defined(USE_MAP) && !defined(REPETE)
          /* a borda mole das manchas da foto vira borda esfarelada: a leitura é deslocada um ou dois palmos por um ruído do chão */
          if (nG.y > .6 && dG < 60.) { vec2 a = dFdx(vMundo.xz), b = dFdy(vMundo.xz), ua = dFdx(vMapUv), ub = dFdy(vMapUv); float dt = a.x * b.y - a.y * b.x; if (abs(dt) > 1e-9) {
            vec2 w = (vec2(ru(vMundo.xz * 3.1), ru(vMundo.xz * 3.1 + 19.)) - .5) * .62 + (vec2(ru(vMundo.xz * 11.), ru(vMundo.xz * 11. + 7.)) - .5) * .34 + (vec2(ru(vMundo.xz * 37.), ru(vMundo.xz * 37. + 5.)) - .5) * .16, q = vec2(w.x * b.y - w.y * b.x, a.x * w.y - a.y * w.x) / dt, d = ua * q.x + ub * q.y; float f = 1. - smoothstep(30., 60., dG);
            if (dot(d, d) < .01) diffuseColor.rgb *= mix(vec3(1.), (textureLod(map, vMapUv + d, 1.).rgb + .01) / (textureLod(map, vMapUv, 1.).rgb + .01), f); } }
          // foto esticada (de perto e no barranco em pé): fica a cor dela, sem o borrão; o desenho vem do grão
          { float em = smoothstep(.8, .5, nG.y), k = max(em, .7 * (1. - smoothstep(6., 30., dG))); vec3 lisa = diffuse * textureLod(map, vMapUv, em > .5 ? 5.5 : 4.).rgb * pow(vCorE.rgb, vec3(2.2)) * uGanho; diffuseColor.rgb = mix(diffuseColor.rgb, lisa, k); }
          #endif
          {                                                            // chão rosa, lilás e laranja vivo é defeito da foto (sombra, compressão): volta para a cor de barro, sem mexer no claro e escuro
            vec3 c = diffuseColor.rgb; float pk = smoothstep(.62, .92, c.b / max(c.g, .002)) * smoothstep(1.02, 1.1, c.r / max(c.g, .002)); c.g = mix(c.g, max(c.g, c.r * .74 + c.b * .26), pk); c.b = min(c.b, mix(c.g * 1.05, c.g * .86, pk));
            float viv = smoothstep(1.7, 3.2, c.r / max(c.b, .003)) * smoothstep(1.2, 1.7, c.r / max(c.g, .003)); c = mix(c, vec3(dot(c, vec3(.2126,.7152,.0722))) * vec3(1.45, .95, .62), viv * .6); diffuseColor.rgb = c;
          }
          #if defined(USE_MAP) && !defined(REPETE)
          {                                                            // a mancha esbranquiçada (sol entre as folhas, no dia da foto) e a sombra que veio pintada nela: volta para o meio, sem virar chapado
            vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.2126, .7152, .0722)) + .002, m = dot(diffuse * textureLod(map, vMapUv, 3.6).rgb * pow(vCorE.rgb, vec3(2.2)), vec3(.2126, .7152, .0722)) * uGanho + .002, nat = smoothstep(.55, .85, nG.y);
            float al = m > .115 ? .115 * pow(m / .115, .30) : m < .070 ? .070 * pow(m / .070, .45) : m; c *= mix(1., al / m, nat * .9); float cz = smoothstep(.22, .06, (max(c.r, c.g) - c.b) / max(max(c.r, c.g), .002)) * smoothstep(.075, .125, m); c = mix(c, dot(c, vec3(.2126, .7152, .0722)) * vec3(1.22, .99, .66), cz * nat * .75); diffuseColor.rgb = c;
          }
          #endif
          vec4 pG = uPiso;
          if (pG.x < 0.) {
            vec3 c = diffuseColor.rgb;
            float l = dot(c, vec3(.2126, .7152, .0722)) + .004, v = clamp((c.g - max(c.r, c.b * 1.05)) / l * 7. + .15, 0., 1.), t = clamp((c.r - c.b) / l * 1.5 - .45, 0., 1.) * (1. - v), k = smoothstep(.10, .2, l); pG = vec4((1. - v - t) * (1. - k), (1. - v - t) * k, v, t);
          }
          // três tamanhos de grão: o de perto, o de meia distância e a mancha que quebra o liso visto do alto. Média zero em cada canal
          vec4 g1 = texture2D(uGrao, qG * .77) - .50196, g2 = texture2D(uGrao, mat2(.8, -.6, .6, .8) * qG * .21 + .37) - .50196, g3 = texture2D(uGrao, mat2(.6, .8, -.8, .6) * qG * .043 + .11) - .50196, rl = texture2D(uGrao, qG * .77 + vec2(.006, -.004)) - .50196;
          vec4 aG = vec4(1.1, .9, 1.6, 1.05); float gr = dot((g1 * de + g2 * (1. - smoothstep(30., 110., dG)) * .9 + g3 * .55) * aG, pG) + dot(g1 - rl, pG * vec4(1.5, .9, 1.3, 1.8)) * de;   // g1 - rl: a pedrinha com lado de luz e lado de sombra
          diffuseColor.rgb *= max(.12, 1. + uGraoK * gr);
          diffuseColor.rgb *= mix(vec3(1.), vec3(1. + g2.b * .5, 1. + g3.b * .2, 1. - g2.b * .6), pG.z);          // capim: touceira mais seca ao lado de mais verde
          /* miudeza do chão de terra, em conta: folha seca, graveto, pedrinha e o rasto leve de pneu na frente do portão */
          if (dG < 34. && nG.y > .6 && pG.x + pG.y * .5 < .7) { vec2 P = vMundo.xz; float pf = fwidth(P.x) + fwidth(P.y), solto = smoothstep(.30, .62, ru(P * .43 + 3.) * .6 + ru(P * 1.3) * .4) * (1. - .55 * pG.z);
            for (int k = 0; k < 2; k++) { vec2 q = mat2(.8, .6, -.6, .8) * P * (k == 0 ? 3.4 : 5.7) + float(k) * 13.7, b = floor(q); float h = h2(b + 1.7), a = h2(b + 8.1) * 6.283; vec2 f = fract(q) - .5 - (vec2(h2(b + 4.), h2(b + 6.)) - .5) * .5; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f / (k == 0 ? 3.4 : 5.7);
              float T = .015 + .020 * h2(b + 2.), fo = length(vec2(f.x, f.y * 2.1 + .5 * f.x * f.x / T)) - T, e = pf * .6 + .002, on = step(h, .50 * solto) * min(1., T / (pf * .9 + 1e-4));
              diffuseColor.rgb *= 1. - .45 * on * (1. - smoothstep(-e, e + .012, fo - .004)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.105, .072, .042), vec3(.215, .160, .092), h2(b + 5.)) * (.8 + .5 * smoothstep(-T, T, f.y)), on * (1. - smoothstep(-e, e, fo))); }
            { vec2 q = P * .95 + 31., b = floor(q); float a = h2(b + 3.) * 6.283; vec2 f = fract(q) - .5; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f / .95; f.y += .035 * sin(f.x * 13. + a); float L = .10 + .16 * h2(b + 9.), g = 1. - smoothstep(.004, .004 + pf * .7 + .003, abs(f.y)); g *= step(abs(f.x), L) * step(h2(b), .45 * solto) * min(1., .008 / pf); diffuseColor.rgb *= 1. - .62 * g; }
            { vec2 q = P * 8.3 + 5., b = floor(q); vec2 f = fract(q) - .5 - (vec2(h2(b + 2.), h2(b + 7.)) - .5) * .6; float R = .08 + .16 * h2(b + 11.), g = (1. - smoothstep(R * .7, R, length(f))) * step(h2(b + 3.), .16) * min(1., .02 / pf) * pG.w; diffuseColor.rgb *= 1. + g * (.25 + 1.2 * f.y / R * .35); }
            if (uPneu.z > 0.) { vec2 q = P - uPneu.xy; float c = q.y + .05 * q.x * q.x * .35 * step(0., q.x), b = min(abs(abs(c) - .78), abs(abs(c - .55) - .80)), w = smoothstep(.13, .08, b) * smoothstep(0., 1.5, q.x) * smoothstep(uPneu.z, uPneu.z * .4, q.x) * smoothstep(.30, .6, ru(P * 1.1 + 9.)); diffuseColor.rgb *= 1. - w * (.17 + .13 * step(.5, fract((q.x + abs(b) * 1.4) * 9.)) * (1. - smoothstep(.3, .9, pf * 9.))); }
          }
        }
        if (uContC.z > 0.) { vec2 q = (vMundo.xz - uContC.xy) / uContC.zw; if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) diffuseColor.rgb *= 1. - dot(texture2D(uCont, vec2(q.x, 1. - q.y)).rgb, uContV.rgb); }   // sombra de contato: escurece o chão rente às bases
        #endif
        vec4 pal = texelFetch(uPal, ivec2(int(vEl+.5) & 1023, int(vEl+.5) >> 10), 0);
        if (uEntra < 1. && h2(gl_FragCoord.xy) > uEntra) discard;
        #ifdef FOLHA
        { float pt = distance(vMundo, cameraPosition); if (pt < uPerto && h2(gl_FragCoord.xy) > smoothstep(uPerto*.35, uPerto, pt)) discard; }
        #endif
        #ifdef FOLHA
        diffuseColor.rgb *= .66 + .34 * vCorE.a;                       // fundo da copa: a folha de dentro recebe pouca luz também do sol
        #endif
        #ifdef PAREDE
        {
          #if defined(USE_MAP) && !defined(SEMFOTO)
          /* DE PERTO A FOTO É UM BORRÃO, e continua sendo: aqui ela só ganha beira. Onde a vizinhança tem dois tons (vão e parede, moldura e
             reboco) a passagem entre eles fica curta; onde é um tom só, a mancha some e quem dá o desenho é o reboco em conta. Não volta
             nada que a imagem não tenha: o que foi borrado de propósito continua uma mancha, só que de contorno limpo. */
          { vec2 tP = vec2(textureSize(map, 0)), eP = fwidth(vMapUv) * tP; float am = 1. - smoothstep(.45, 1.1, max(eP.x, eP.y));
            if (am > .01) { vec3 c0 = textureLod(map, vMapUv, 0.).rgb, sP = c0, cLo = c0, cHi = c0; float l0 = dot(c0, vec3(.3, .59, .11)), lo = l0, hi = l0;
              for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .39; vec3 q = textureLod(map, vMapUv + vec2(cos(a), sin(a)) * 2.3 / tP, 0.).rgb; float l = dot(q, vec3(.3, .59, .11)); sP += q; if (l < lo) { lo = l; cLo = q; } if (l > hi) { hi = l; cHi = q; } }
              sP /= 9.; float ct = smoothstep(.42, .72, (hi - lo) / (hi + .03)), k = (l0 - lo) / max(hi - lo, .004); vec3 c1 = mix(mix(c0, mix(sP, textureLod(map, vMapUv, 2.6).rgb, .6), .85), mix(cLo, cHi, smoothstep(.25, .75, k)), ct * .8); diffuseColor.rgb *= mix(vec3(1.), (c1 + .004) / (c0 + .004), am); } }
          #endif
          { vec3 c = diffuseColor.rgb; float br = c.b / max(max(c.r, c.g), .003); c.b = mix(c.b, max(c.r, c.g) * 1.02, smoothstep(1.02, 1.12, br) * (1. - smoothstep(1.7, 2.2, c.b / max(c.r, .003))) * .85);     // cinza-lilás é o céu na foto; azul de tinta fica
            float rs = smoothstep(1.15, 1.45, c.r / max(c.g, .003)) * smoothstep(.75, .95, c.b / max(c.g, .003)) * (1. - smoothstep(1.25, 1.6, c.b / max(c.g, .003))); c.b = mix(c.b, c.g * .68, rs * .8); c.r *= 1. + .06 * rs; diffuseColor.rgb = c; }
          vec3 nP = normalize(cross(dFdx(vMundo), dFdy(vMundo))); vec4 yP = texelFetch(uAlt, ivec2(int(vEl+.5) & 1023, int(vEl+.5) >> 10), 0); float dP = distance(vMundo, cameraPosition), de = 1. - smoothstep(14., 45., dP), fP = uParede;
          #ifdef SEMFOTO
          { vec3 nV = normalize(vNW); if (abs(dot(nV, nP)) > .9) nP = nV * sign(dot(nV, nP)); }          // a normal do vértice não treme de um ponto para o outro; a tirada da derivada treme, e a telha virava chuvisco
          // sem a foto, a parede e o telhado são desenhados por js/modelo3d/casas.js em cima da cor medida de cada um
          if (abs(nP.y) > .35) diffuseColor.rgb = casaTelha(diffuseColor.rgb, vMundo, nP, -1., dP);
          #if SEMFOTO != 3
          else if (yP.y - yP.x > .8) diffuseColor.rgb = casaParede(diffuseColor.rgb, dot(vMundo.xz, normalize(vec2(-nP.z, nP.x))), vMundo.y - yP.x, yP.y - vMundo.y, SEMFOTO == 2 ? .1 : h2(vec2(vEl, 7.)), 0., dP);
          #endif
          #else
          if (abs(nP.y) < .35) {                                      // parede: reboco, encardido que escorre do beiral, respingo de chuva junto do chão
            float u = dot(vMundo.xz, normalize(vec2(-nP.z, nP.x))), h = vMundo.y - yP.x, a = yP.y - vMundo.y, H = yP.y - yP.x;
            float gP = (ru(vec2(u, vMundo.y) * 23.) - .5) * .13 * de + (ru(vec2(u * 1.1, vMundo.y * .8)) - .5) * .13, es = smoothstep(.45, .85, ru(vec2(u * 3.4, vMundo.y * .22 + 3.))) * smoothstep(2.6, .1, a);
            { vec2 qP = vec2(u, vMundo.y); float g1 = ru(qP * 58.), g2 = ru(qP * 58. + vec2(.35, .45)), pt = 1. - smoothstep(5., 16., dP); diffuseColor.rgb *= 1. + fP * pt * ((g2 - g1) * .34 + (ru(qP * 7.) - .5) * .10);      // chapisco: cada grão com um lado de luz
              diffuseColor.rgb *= 1. - .30 * fP * smoothstep(.10, .0, h) * (.6 + .4 * ru(vec2(u * 6., 2.))); }
            float pe = smoothstep(.85, .05, h + (ru(vec2(u * 2.3, 1.)) - .5) * .5);
            diffuseColor.rgb *= 1. + fP * gP; if (H > 1.4) { diffuseColor.rgb *= 1. - fP * (.24 * es + .2 * smoothstep(.45, .0, a)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.66, .60, .52), pe * fP * .8); }
          } else {                                                    // telhado: a onda da telha desce a água, com fiadas; vermelho é cerâmica, cinza é fibrocimento ou metal; plano é laje
            vec2 d = nP.xz; float q = length(d); vec3 c = diffuseColor.rgb; float ver = smoothstep(1.12, 1.45, c.r / max(c.b, .003)), T = smoothstep(.012, .05, q); d = q > .012 ? d / q : vec2(1., 0.);
            float u = dot(vMundo.xz, vec2(-d.y, d.x)), v = dot(vMundo.xz, d) / max(abs(nP.y), .3), P = mix(.177, .235, ver), F = mix(1.75, .36, ver), pu = 1. - smoothstep(.25, .6, fwidth(u) / P), pv = 1. - smoothstep(.25, .6, fwidth(v) / F);
            float on = sin(u / P * 6.2832) * .5 + .5, fi = fract(v / F), pc = h2(floor(vec2(u / P, v / F))) - .5; float r = (mix(-.30, .16, on)) * pu + (smoothstep(.86, 1., fi) * -.34 + (fi - .5) * .12) * pv + pc * mix(.07, .26, ver) * pu * pv;
            float mu = ru(vMundo.xz * .55) * .6 + ru(vMundo.xz * vec2(2.1, 1.9) + 4.) * .4; diffuseColor.rgb *= max(.2, 1. + T * r * mix(.5, 1., fP)); diffuseColor.rgb *= mix(1., .72 + .52 * mu, fP); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .64, .55), smoothstep(.58, .8, ru(vMundo.xz * 1.3 + 9.)) * .55 * fP);
          }
          #endif
        }
        #endif
        #ifdef MATO
        {                                                              // o fundo da mata e o miolo da copa são FOLHAGEM (a do atlas, deitada sobre a face), nunca um pano liso
          float lM = dot(diffuseColor.rgb, vec3(.3, .6, .1)), px = max(length(dFdx(vMundo)), length(dFdy(vMundo))), rM = ru(vMundo.xz * .8 + vMundo.y) * .6 + ru(vMundo.zy * 2.7 + vMundo.x) * .4; vec3 nM = abs(normalize(cross(dFdx(vMundo), dFdy(vMundo)))), pM = vMundo + .35 * rM;
          vec2 qM = nM.y > max(nM.x, nM.z) ? pM.xz : nM.x > nM.z ? pM.zy : pM.xy; float ld = log2(max(1., px * 300.));
          vec4 f1 = textureLod(uFol, vec2(.75, .33333) + (.18 + .64 * abs(fract(qM * .46) * 2. - 1.)) * vec2(.25, .33333), ld), f2 = textureLod(uFol, vec2(.5, .33333) + (.18 + .64 * abs(fract(mat2(.8, .6, -.6, .8) * qM * .31 + .3) * 2. - 1.)) * vec2(.25, .33333), ld);
          { float lg = smoothstep(.012, .05, px); f1 = mix(f1, vec4(textureLod(uFol, vec2(.875, .5), 7.).rgb, 1.), lg); f2 = mix(f2, f1, lg);   // de longe o desenho repetido virava colcha: fica a cor média, em tufos de 1 e 3 m com vão escuro entre eles
            float tf = ru(vMundo.xz * 1.05 + vMundo.y * .4) * ru(vMundo.xz * 2.3 + 9.) * 1.5 + ru(vMundo.xz * .34 + 5.) * .55; rM = mix(rM, clamp(tf * tf * 1.5 - .42, -.4, 1.1), lg); }
          #ifdef MIOLO
          if (max(f1.a, f2.a) < .3) discard;
          #endif
          vec3 fM = mix(f2.rgb * .55, f1.rgb, smoothstep(.2, .6, f1.a)) * (.55 + .9 * rM); fM = mix(fM, dot(fM, vec3(.3, .6, .1)) * vec3(.84, 1.22, .42), .8); if (lM < .06) diffuseColor.rgb = fM * vec3(.62, .70, .50); else diffuseColor.rgb *= .35 + fM * 5.2;
          #ifndef MIOLO
          // de perto, a parede do fundo é a folhagem escura entre os troncos (que são malha própria): o escuro tira dela a cara de pano
          { float pe = (1. - smoothstep(14., 46., distance(vMundo, cameraPosition))) * (1. - smoothstep(.45, .8, nM.y)); vec3 cE = vec3(.012, .018, .007) + fM * (.07 + .17 * smoothstep(.35, .8, rM)); diffuseColor.rgb = mix(diffuseColor.rgb, cE, pe * .9); }
          #endif
        }
        #endif
        #ifdef CASCA
        { float aC = atan(vMundo.x * 7. + vMundo.z * 5., 1.); vec2 qC = vec2((vMundo.x + vMundo.z) * 9., vMundo.y * 1.6); float rC = ru(qC) * .55 + ru(qC * vec2(2.7, 3.1) + aC) * .45; diffuseColor.rgb *= .62 + .76 * rC; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.86, 1.02, .74), smoothstep(.55, .8, ru(vMundo.xz * 1.3 + vMundo.y * .7))); }
        #endif
        float tomP = dot(diffuseColor.rgb, vec3(.3,.6,.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, pow(pal.rgb, vec3(2.2)) * (.80 + .4*sqrt(tomP)), uPinta*.94);
        vec3 corF = diffuseColor.rgb; float assada = (uAssada + vAss) * (1.-uPinta); vec3 fotoLuz = diffuseColor.rgb * assada * uFotoK; diffuseColor.rgb *= 1.-assada;
        #ifdef FOLHA
        fotoLuz += diffuseColor.rgb * vec3(.24, .28, .10) * uFotoK * (1. - uPinta);          // a luz que atravessa a folha: por baixo a copa é verde, não preta
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fotoLuz * mix(1., vCorE.a, .35); if (pal.a > .7) totalEmissiveRadiance += vec3(.0,.17,.30);')
      .replace('#include <alphatest_fragment>', `#ifdef FOLHA
        #ifdef USE_MAP
        { vec2 tF = vMapUv * vec2(textureSize(map, 0)), aF = dFdx(tF), bF = dFdy(tF); diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(aF, aF), dot(bF, bF)))) * .2; }   // de longe a média das folhas afina a copa: devolve o corpo
        #endif
        aFolha = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), .02) + .5, 0., 1.); if (aFolha < .06) discard;
        #else
        #include <alphatest_fragment>
        #endif`)
      .replace('#include <opaque_fragment>', '#if defined(FOLHA) || defined(MATO)\n{ float lO = dot(outgoingLight, vec3(.2126, .7152, .0722)); outgoingLight += corF * vec3(.62, .78, .46) * uFotoK * (1. - smoothstep(.0, .09, lO)); }\n#endif\n#ifdef FOLHA\ngl_FragColor = vec4(outgoingLight, aFolha);\n#else\n#include <opaque_fragment>\n#endif')
      .replace('#include <normal_fragment_begin>', '#ifdef FOLHA\nfloat faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;\n#else\n#include <normal_fragment_begin>\n#ifdef SEMFOTO\nnormal = normalize(normal + (viewMatrix * vec4(casaN, 0.)).xyz);\n#endif\n#endif')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef FOLHA\nreflectedLight.indirectDiffuse *= .5 + .5 * vCorE.a;\n#else\nreflectedLight.indirectDiffuse *= vCorE.a;\n#endif\n reflectedLight.indirectSpecular *= vCorE.a * vCorE.a;');
  };
  if (o.casa) m.defines = { ...m.defines, SEMFOTO: o.casa };
  if (o.folha) m.defines = { ...m.defines, FOLHA: 1 }; if (o.casca) m.defines = { ...m.defines, CASCA: 1 }; if (o.mato || o.miolo) m.defines = { ...m.defines, MATO: 1 }; if (o.miolo) m.defines.MIOLO = 1; if (o.tufo) m.defines = { ...m.defines, TUFO: 1 }; if (o.paredeK) m.defines = { ...m.defines, PAREDE: 1 }; if (o.carta) m.defines = { ...m.defines, CARTA: 1 }; if (o.pisoV) m.defines = { ...m.defines, PISO: 1 }; if (o.tipo === 'repete') m.defines = { ...m.defines, REPETE: 1 };
  m.customProgramCacheKey = () => 'entorno-real-9' + (m.map ? 'f' : '');
  return m;
}

// grão dos pisos, feito no aparelho: 512 px por 1,3 m, emenda nos quatro lados. r asfalto, g concreto, b grama, a terra; cada canal com média 128 exata
const PISOS = { asfalto: [1, 0, 0, 0], concreto: [0, 1, 0, 0], grama: [0, 0, 1, 0], terra: [0, 0, 0, 1], auto: [-1, 0, 0, 0] };
function graos(THREE) {
  const L = 512, M = L - 1, n = L * L, r = sorte(23), d = new Uint8Array(n * 4);
  const poe = (F, amp) => { let m = 0, v = 0; for (const x of F) m += x; m /= n; for (const x of F) v += (x - m) ** 2; const k = amp / Math.sqrt(v / n || 1); let s = 0; const Q = new Int16Array(n); for (let i = 0; i < n; i++) s += Q[i] = Math.max(-126, Math.min(126, Math.round((F[i] - m) * k))); let e = -s; while (e) { const i = r() * n | 0, u = Math.sign(e); if (Math.abs(Q[i] + u) < 127) { Q[i] += u; e -= u; } } return Q; };
  const mancha = (F, lado, amp) => { const G = Float32Array.from({ length: lado * lado }, () => r() - .5), e = lado / L; for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const u = x * e, v = y * e, i = u | 0, j = v | 0, a = u - i, b = v - j, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), g = (p, q) => G[(q % lado) * lado + p % lado]; F[y * L + x] += amp * ((g(i, j) * (1 - A) + g(i + 1, j) * A) * (1 - B) + (g(i, j + 1) * (1 - A) + g(i + 1, j + 1) * A) * B); } };
  const pedra = (F, q, a, b, v) => { for (let k = 0; k < q; k++) { const x = r() * L, y = r() * L, R = a + r() * r() * b, t = v(), c = Math.ceil(R); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const w = 1 - (i * i + j * j) / (R * R); if (w > 0) F[((y + j | 0) & M) * L + ((x + i | 0) & M)] = t * (.55 + .45 * w) + (j < 0 ? .12 : -.12); } } };
  const chuvisco = (F, a) => { for (let i = 0; i < n; i++) F[i] += (r() - .5) * a; };
  const A = new Float32Array(n), C = new Float32Array(n), G = new Float32Array(n), T = new Float32Array(n);
  pedra(A, 15000, 1, 3.2, () => r() * 1.7 - .85); chuvisco(A, .5); mancha(A, 9, .5);
  chuvisco(C, .55); mancha(C, 128, .5); mancha(C, 24, .5); mancha(C, 7, .6); pedra(C, 260, .8, 1.8, () => -.9);
  for (let k = 0; k < 11000; k++) { let x = r() * L, y = r() * L, a = r() * 6.283; const c = 8 + r() * 22, t = r() * 1.8 - .9 + k / 11000 * .7, g = (r() - .5) * .07; for (let i = 0; i < c; i++) { const s = t * (.45 + .55 * i / c); G[((y | 0) & M) * L + ((x | 0) & M)] = s; G[((y + .8 | 0) & M) * L + ((x + .5 | 0) & M)] = s * .8; x += Math.cos(a); y += Math.sin(a); a += g; } } mancha(G, 12, .7);
  mancha(T, 11, .9); mancha(T, 47, .7); mancha(T, 170, .6); chuvisco(T, .5); pedra(T, 900, 1, 4.5, () => r() * 1.4 - .5);
  [A, C, G, T].forEach((F, c) => { const Q = poe(F, 42); for (let i = 0; i < n; i++) d[i * 4 + c] = 128 + Q[i]; });
  const t = new THREE.DataTexture(d, L, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- árvores ---------- */
function sorte(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function folhagem(THREE, tipo) {                                       // ramo com folhas, desenhado uma vez no aparelho
  const L = 256, c = document.createElement('canvas'); c.width = c.height = L; const x = c.getContext('2d'), r = sorte(tipo === 'pena' ? 9 : 4);
  const folha = (px, py, a, t, w, cor) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = cor; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(t * .5, -w, t, 0); x.quadraticCurveTo(t * .5, w, 0, 0); x.fill(); x.restore(); };
  if (tipo === 'pena') { x.strokeStyle = '#7f8c4e'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke();
    for (let i = 4; i < 250; i += 5) for (const s of [-1, 1]) { const t = 108 * Math.sin(Math.PI * Math.min(1, (i + 30) / 290)) + 8; folha(i, 128, s * (1.05 - i / 560), t, 5, `hsl(${84 + r() * 14} ${34 + r() * 14}% ${42 + r() * 18}%)`); } }
  else x.fillStyle = '#5d6f3c'; x.beginPath(); x.arc(128, 128, 22, 0, 7); x.fill(); for (let i = 0; i < 620; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 104 * (.72 + .28 * Math.sin(a * 5 + 1)); folha(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (r() - .5) * 2.4, 11 + r() * 12, 3.2 + r() * 2.4, `hsl(${76 + r() * 28} ${22 + r() * 18}% ${36 + r() * 32}%)`); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// O atlas da folhagem (4 × 3 quadros de 512 px: oito copas, uma folha de palmeira de dois quadros, um tufo de araucária e
// meia folha), DESENHADO no aparelho: raminhos de folha com nervura e dois lados, carimbados do escuro (fundo) para o claro
// (frente) em tufos. Não há foto nenhuma aqui, então a árvore é a mesma com ou sem as imagens da rua. A cor de cada folha
// segue até onde ela é transparente (senão as bordas saem pretas) e a transparência é a de verdade, sem fundir com preto.
const FOLHAS = [   // matiz, saturação, luz, comprimento e meia largura da folha (px em 512), folhas por raminho, jeito, falhas
  [92, 40, 33, 30, 5.2, 11, 'roseta', 0], [98, 36, 34, 28, 4.2, 13, 'pende', .04], [72, 42, 38, 13, 4.4, 15, 'solta', .05], [70, 27, 36, 14, 4, 11, 'solta', .15],
  [78, 46, 40, 11, 2.6, 30, 'pinada', .06], [24, 34, 37, 14, 4.4, 14, 'solta', .08], [108, 28, 33, 26, 7.4, 9, 'roseta', .08], [88, 36, 36, 17, 6.2, 13, 'solta', .02]];
function atlasFolhas(THREE) {
  const L = 512, W = L * 4, H = L * 3, tela = (l, a) => { const c = document.createElement('canvas'); c.width = l; c.height = a; return c; }, c = tela(W, H), x = c.getContext('2d', { willReadFrequently: true }), r = sorte(31);
  const folha = (x, px, py, a, t, w, h, s, l) => { x.save(); x.translate(px, py); x.rotate(a); for (const k of [-1, 1]) { x.fillStyle = `hsl(${h + k * 3} ${s}% ${l + k * 4.5}%)`; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(t * .42, k * w * 2, t, 0); x.closePath(); x.fill(); } x.strokeStyle = `hsl(${h - 8} ${s}% ${l + 13}%)`; x.lineWidth = .7; x.beginPath(); x.moveTo(0, 0); x.lineTo(t * .9, 0); x.stroke(); x.restore(); };
  FOLHAS.forEach(([h, s, l, t, w, n, jeito, falha], k) => {
    // raminhos: três desenhos em cinco tons, do fundo para a frente
    const R = 40, tons = [-17, -10, -3, 4, 11].map((dl, ton) => [0, 1, 2].map(() => { const g = tela(R * 2, R * 2), q = g.getContext('2d'); q.translate(R, R); q.strokeStyle = `hsl(32 18% ${18 + ton * 5}%)`; q.lineWidth = 1.6;
      const F = (...a) => folha(q, ...a, h + r() * 12 - 6 - ton * 1.5, s + r() * 9 - 4, l + dl + r() * 8 - 4);
      if (jeito === 'roseta') for (let i = 0; i < n; i++) F(r() * 6 - 3, r() * 6 - 3, i / n * 6.283 + r() * .5, t * (.8 + r() * .45), w);
      else if (jeito === 'pinada') { for (let e = 0; e < 3; e++) { const a = r() * 6.283, X = Math.cos(a), Y = Math.sin(a); q.beginPath(); q.moveTo(0, 0); q.lineTo(X * 36, Y * 36); q.stroke(); for (let i = 1; i < n / 3; i++) for (const d of [-1, 1]) F(X * i * 3.6, Y * i * 3.6, a + d * 1.05, t * (1.1 - i / n), w); } }
      else { const a = jeito === 'pende' ? 1.57 + r() - .5 : r() * 6.283, X = Math.cos(a), Y = Math.sin(a); q.beginPath(); q.moveTo(-X * 26, -Y * 26); q.lineTo(X * 24, Y * 24); q.stroke(); for (let i = 0; i < n; i++) { const e = i / n * 52 - 27; F(X * e, Y * e, a + (i & 1 ? 1 : -1) * (jeito === 'pende' ? .5 + r() * .5 : .7 + r() * .8), t * (.75 + r() * .5), w); } }
      return g; }));
    const cx = (k % 4 + .5) * L, cy = ((k >> 2) + .5) * L, B = L / 2 - R - 3, poe = (px, py, ton, e = 1) => { const d = Math.hypot(px, py); if (d > B) { px *= B / d; py *= B / d; } x.save(); x.translate(cx + px, cy + py); x.rotate(jeito === 'pende' ? r() * .8 - .4 : r() * 6.283); x.scale(e, e); x.drawImage(tons[Math.max(0, Math.min(4, Math.round(ton)))][r() * 3 | 0], -R, -R); x.restore(); };
    // contorno de galho, não de disco: braços que saem do meio e afinam, cada um com os seus tufos, e raminho solto na ponta
    const T = [], nb = 7, a0 = r() * 6; for (let i = 0; i < nb; i++) { const a = a0 + i / nb * 6.283 + (r() - .5) * .5, C = B * (.66 + r() * .4); for (const f of [.34, .68, 1]) { const e = a + (r() - .5) * .42 * f; T.push([Math.cos(e) * C * f, Math.sin(e) * C * f - B * .03, B * (.27 - f * .13) * (.85 + r() * .4), f]); } }
    x.lineCap = 'round'; for (const [a, b, , f] of T) { x.strokeStyle = 'hsl(30 16% 20%)'; x.lineWidth = 5 - f * 3; x.beginPath(); x.moveTo(cx, cy + B * .2); x.quadraticCurveTo(cx + a * .4, cy + b * .3, cx + a, cy + b); x.stroke(); }
    T.sort((a, b) => b[1] - a[1]);
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = r() * B * .6; if (r() > falha * 1.6) poe(Math.cos(a) * d, Math.sin(a) * d, r() * 1.2, 1.05); }
    for (const [a, b, q, f] of T) { const m = Math.round(17 - f * 8); for (let i = 0; i < m; i++) { if (r() < falha) continue; const g = i / m, e = r() * 6.283, d = Math.sqrt(r()) * q * (1.25 - g * .6); poe(a + Math.cos(e) * d - g * q * .2, b + Math.sin(e) * d * .8 - g * q * .5, g * 4.3 + r() * 1.1 - .5, .7 + r() * .35); } }
    // folha solta e raminho fino além do tufo: é o recorte miúdo da copa contra o céu (sem eles a beira era de bolas)
    for (const [a, b, q, f] of T) for (let i = 0; i < 26; i++) { const e = r() * 6.283, d = q * (1.05 + r() * .75) + R * .6, px = a + Math.cos(e) * d, py = b + Math.sin(e) * d, m = Math.hypot(px, py), z = m > L / 2 - 20 ? (L / 2 - 20) / m : 1; folha(x, cx + px * z, cy + py * z, jeito === 'pende' ? 1.57 + r() - .5 : e + r() * 1.6 - .8, t * (.7 + r() * .6), w, h + r() * 12 - 6, s, l + r() * 14 - 5); }
  });
  // folha de palmeira: folíolos caídos em V, mais claros na ponta
  const pena = (x0, C, h, l0) => { for (const k of [0, 1]) for (let i = 6; i < C - 8; i += k ? 13 : 11) for (const s of [-1, 1]) { const u = i / C, t = 214 * Math.sin(Math.PI * Math.min(1, (u + .16) / 1.2)) * (.72 + r() * .4) + 10; folha(x, x0 + i, 2.5 * L, s * (1.2 - u * .55 + (r() - .5) * .34), t, 3.1, h + r() * 14, 34 + r() * 12, l0 + k * 9 + r() * 9); } x.strokeStyle = '#9a9552'; x.lineWidth = 7; x.beginPath(); x.moveTo(x0 + 1, 2.5 * L); x.lineTo(x0 + C - 10, 2.5 * L); x.stroke(); };
  pena(0, 2 * L, 82, 27); pena(3 * L, L, 96, 30);
  // tufo de araucária: ramos em escova que sobem na ponta
  for (let k = 0; k < 3; k++) for (let i = 0; i < 26; i++) { let px = 2.5 * L + (r() - .5) * 60, py = 2.86 * L, a = -Math.PI / 2 + (i / 25 - .5) * 2.7 + (r() - .5) * .2, n = 26 + r() * 12; for (let j = 0; j < n; j++) { const g = j / n; for (const s of [-1, 1]) folha(x, px, py, a + s * (.75 - g * .3), 19 * (1.1 - g * .5), 2.2, 100 + r() * 14 - g * 18, 26 + r() * 8, 17 + k * 7 + g * 13 + r() * 6); px = Math.max(2 * L + 24, Math.min(3 * L - 24, px + Math.cos(a) * 9.5)); py = Math.max(2 * L + 24, py + Math.sin(a) * 9.5); a += (-Math.PI / 2 - a) * .035; } }
  const I = x.getImageData(0, 0, W, H).data, d = new Uint8Array(W * H * 4), M = Array.from({ length: 12 }, () => [0, 0, 0, 1]);
  for (let y = 0; y < H; y += 2) for (let u = 0; u < W; u += 2) { const i = (y * W + u) * 4; if (I[i + 3] > 200) { const m = M[(y >> 9) * 4 + (u >> 9)]; m[0] += I[i]; m[1] += I[i + 1]; m[2] += I[i + 2]; m[3]++; } }
  for (let y = 0; y < H; y++) { const D = (H - 1 - y) * W * 4; for (let u = 0; u < W; u++) { const i = (y * W + u) * 4, o = D + u * 4, a = I[i + 3]; if (a > 24) { d[o] = I[i]; d[o + 1] = I[i + 1]; d[o + 2] = I[i + 2]; } else { const m = M[(y >> 9) * 4 + (u >> 9)]; d[o] = m[0] / m[3]; d[o + 1] = m[1] / m[3]; d[o + 2] = m[2] / m[3]; } d[o + 3] = a; } }
  const t = new THREE.DataTexture(d, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// Volume da copa. O pacote traz cartões de folha soltos, cada um com a própria normal, e a copa saía chapada, com cartão preto
// ao lado de cartão claro. Aqui a luz é a da COPA: cada vértice olha para fora do tufo dele e da copa inteira, e quem está
// fundo na copa escurece (o `a` da cor). Devolve o miolo: um volume baixo e escuro dentro da copa, que tapa o céu entre as folhas.
function volumeDaCopa(pos, idx, nor, cor, els, comMiolo) {
  const nv = els.length, pai = new Int32Array(nv).map((_, i) => i), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { const a = raiz(idx[t]), b = raiz(idx[t + 1]), c = raiz(idx[t + 2]), m = Math.min(a, b, c); pai[a] = pai[b] = pai[c] = m; }
  const C = new Map(), E = new Map(), r = sorte(5);
  for (let i = 0; i < nv; i++) { const k = raiz(i); let c = C.get(k); if (!c) C.set(k, c = { x: 0, y: 0, z: 0, n: 0, e: els[i], t: .84 + r() * .32 }); c.x += pos[i * 3]; c.y += pos[i * 3 + 1]; c.z += pos[i * 3 + 2]; c.n++; }
  for (const c of C.values()) { c.x /= c.n; c.y /= c.n; c.z /= c.n; const e = E.get(c.e); if (e) { e[0] = Math.min(e[0], c.x); e[1] = Math.max(e[1], c.x); e[2] = Math.min(e[2], c.z); e[3] = Math.max(e[3], c.z); } else E.set(c.e, [c.x, c.x, c.z, c.z]); }
  const copas = new Map(); for (const c of C.values()) { const e = E.get(c.e), g = Math.max(e[1] - e[0], e[3] - e[2]) > 17 ? 11 : 1e4, k = c.e + '|' + Math.round((c.x - (e[0] + e[1]) / 2) / g) + '|' + Math.round((c.z - (e[2] + e[3]) / 2) / g); (copas.get(k) || copas.set(k, []).get(k)).push(c); }
  const miolos = [];
  for (const L of copas.values()) {
    const m = [0, 0, 0], a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const c of L) [c.x, c.y, c.z].forEach((v, j) => { m[j] += v / L.length; a[j] = Math.min(a[j], v); b[j] = Math.max(b[j], v); });
    const K = { c: [m[0], m[1] - (b[1] - a[1]) * .12, m[2]], s: a.map((v, j) => Math.max(.7, (b[j] - v) / 2 + .35)), el: L[0].e, L }, T = [], q = Math.max(.9, Math.min(2.3, Math.max(K.s[0], K.s[2]) * .36));
    for (const c of L) { let t = T.find(t => (t.x - c.x) ** 2 + (t.y - c.y) ** 2 * 1.4 + (t.z - c.z) ** 2 < q * q); if (!t) T.push(t = { x: c.x, y: c.y, z: c.z, X: 0, Y: 0, Z: 0, n: 0, q }); t.X += c.x; t.Y += c.y; t.Z += c.z; t.n++; c.tu = t; c.K = K; }
    for (const t of T) { t.X = t.X / t.n * .86 + K.c[0] * .14; t.Y = t.Y / t.n * .86 + K.c[1] * .14 - q * .25; t.Z = t.Z / t.n * .86 + K.c[2] * .14; }
    if (comMiolo && L.length > 14) miolos.push(K);
  }
  const passa = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  for (let i = 0; i < nv; i++) {
    const c = C.get(raiz(i)), K = c.K, t = c.tu, x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let dx = (x - K.c[0]) / K.s[0], dy = (y - K.c[1]) / K.s[1], dz = (z - K.c[2]) / K.s[2]; const ro = Math.hypot(dx, dy, dz) || 1, ex = x - t.X, ey = y - t.Y, ez = z - t.Z, rt = Math.hypot(ex, ey, ez) || 1;
    let nx = dx / ro * .5 + ex / rt * .8, ny = dy / ro * .5 + ey / rt * .8 + .16, nz = dz / ro * .5 + ez / rt * .8; const n = 127 / (Math.hypot(nx, ny, nz) || 1); nor[i * 4] = nx * n; nor[i * 4 + 1] = ny * n; nor[i * 4 + 2] = nz * n; nor[i * 4 + 3] = 12;
    const ao = (.38 + .62 * passa(.3, 1.02, ro)) * (.58 + .42 * passa(.15, 1.15, rt / t.q)) * (.8 + .2 * passa(-.9, .5, dy)); cor[i * 4 + 3] = Math.min(255, 255 * ao * c.t);
  }
  return miolos;
}
// o miolo de cada copa: bola de poucos lados, encolhida para dentro das folhas em cada direção
function malhaDosMiolos(THREE, L) {
  const P = [], N = [], C = [], E = [], I = [], bola = {};
  for (const K of L) {
    const d = Math.max(...K.s) > 4.5 ? 2 : 1, g = bola[d] ??= (() => { const o = new THREE.IcosahedronGeometry(1, d).attributes.position.array, M = new Map(), v = [], f = []; for (let i = 0; i < o.length; i += 3) { const k = [o[i], o[i + 1], o[i + 2]].map(q => q.toFixed(3)).join(); if (!M.has(k)) { M.set(k, v.length); v.push([o[i], o[i + 1], o[i + 2]]); } f.push(M.get(k)); } return { v, f }; })(), b = P.length / 3;
    const U = K.L.map(c => { const x = (c.x - K.c[0]) / K.s[0], y = (c.y - K.c[1]) / K.s[1], z = (c.z - K.c[2]) / K.s[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l, l]; });
    // só entra na copa que tem folha para todo lado (menos por baixo), e fica bem para dentro da folha mais funda de cada direção: miolo sem folha na frente é bola solta no ar
    const RR = g.v.map(([x, y, z]) => { let m = 1e9, n = 0; for (const u of U) if (u[3] > .4 && u[0] * x + u[1] * y + u[2] * z > .8) { n++; m = Math.min(m, u[3]); } return n > 1 ? Math.min(.56, m * .72) : y < -.3 ? .22 : 0; }); if (RR.includes(0)) continue;
    let falta = 0; g.v.forEach(([x, y, z], i) => { if (y < -.35) return; const R = RR[i] * (y < 0 ? 1 + y * .45 : 1) + .12, a = K.c[0] + x * R * K.s[0], b = K.c[1] + y * R * K.s[1], c = K.c[2] + z * R * K.s[2]; if (!K.L.some(q => (q.x - a) ** 2 + (q.y - b) ** 2 + (q.z - c) ** 2 < 2)) falta++; }); if (falta) continue;   // duas copas num elemento só: o meio delas é céu
    g.v.forEach(([x, y, z], i) => { const R = RR[i] * (y < 0 ? 1 + y * .45 : 1); P.push(K.c[0] + x * R * K.s[0], K.c[1] + y * R * K.s[1], K.c[2] + z * R * K.s[2]); N.push(x * 127, y * 127, z * 127, 0); const t = 150 + 60 * y; C.push(t * .92, t, t * .74, 150 + 60 * y); E.push(K.el); });
    for (const f of g.f) I.push(b + f);
  }
  return { P: new Float32Array(P), N: new Int8Array(N), C: new Uint8Array(C), E: new Uint16Array(E), I: P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
}
// copa unitária: raio 1 no plano, altura -1..1; escalada depois para as medidas de cada árvore
function copa(THREE, esp, fr = 1) {
  const r = sorte(71 + ESPECIES.indexOf(esp)), P = [], N = [], UV = [], C = [], I = [], v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3();
  const quad = (c, u, w, luz, t0, t1, nr) => { const b = P.length / 3; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { P.push(c.x + u.x * i + w.x * j, c.y + u.y * i + w.y * j, c.z + u.z * i + w.z * j); const q = nr || v.set(P.at(-3), P.at(-2) + .25, P.at(-1)).normalize(); N.push(q.x, q.y, q.z); UV.push((i + 1) / 2, (j + 1) / 2); const k = 255 * luz; C.push(t0, t1, t0 * .9, k); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  if (esp === 'palmeira') for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, s = .75 - 1.35 * (i / 26), d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); let x0 = 0, y0 = .1, ang = s;
    for (let k = 0; k < 4; k++) { const L = .27, x1 = x0 + Math.cos(ang) * L, y1 = y0 + Math.sin(ang) * L * 1.5; const m = new THREE.Vector3(d.x * (x0 + x1) / 2, (y0 + y1) / 2, d.z * (x0 + x1) / 2), h = new THREE.Vector3(d.x * (x1 - x0) / 2, (y1 - y0) / 2, d.z * (x1 - x0) / 2);
      const b = P.length / 3; quad(m, h, new THREE.Vector3(-d.z * .16, .02, d.x * .16), .5 + .5 * x1, 235, 255, new THREE.Vector3(d.x * .4, .9, d.z * .4).normalize()); for (let j = 0; j < 4; j++) UV[(b + j) * 2] = (k + UV[(b + j) * 2]) / 4; x0 = x1; y0 = y1; ang -= .42; } }
  else {
    const G = [];                                                     // blocos de folhas (centro, raio)
    if (esp === 'araucaria') { for (const [y, R, m, t] of [[.72, .84, 15, .19], [.80, .56, 10, .20], [.86, .27, 6, .20], [.30, .74, 12, .18], [.36, .45, 8, .18], [-.18, .58, 9, .17], [-.62, .42, 6, .15]]) for (let i = 0; i < m; i++) { const a = i / m * 6.283 + y * 9 + r() * .25, q = R * (.92 + r() * .16); G.push([Math.cos(a) * q, y + (r() - .5) * .1, Math.sin(a) * q, t]);
        if (R > .4) { const L = Math.hypot(q, .3) / 2, s = new THREE.Vector3(-Math.sin(a) * .012, 0, Math.cos(a) * .012), b = P.length / 3; quad(new THREE.Vector3(Math.cos(a) * q / 2, y - .17, Math.sin(a) * q / 2), new THREE.Vector3(Math.cos(a) * q / 2, .16, Math.sin(a) * q / 2), s, .55, 120, 88, new THREE.Vector3(0, 1, 0)); for (let j = 0; j < 8; j++) UV[b * 2 + j] = .5; } } }
    else { const m = esp === 'alta' ? 13 : esp === 'arbusto' ? 7 : 15; for (let i = 0; i < m; i++) { const y = 1 - 2 * (i + .5) / m, q = Math.sqrt(1 - y * y), a = i * 2.39996 + r() * .5, k = .58; G.push([Math.cos(a) * q * k, y * k - .02, Math.sin(a) * q * k, .40 + r() * .08]); } }
    const porBloco = Math.max(3, Math.round((esp === 'araucaria' ? 5 : esp === 'arbusto' ? 11 : 14) * fr)), cresce = fr < 1 ? .92 / Math.sqrt(fr) : 1;
    for (const [x, y, z, R] of G) for (let i = 0; i < porBloco; i++) {
      const cy = 1 - 2 * (i + .5) / porBloco, q = Math.sqrt(1 - cy * cy), a = i * 2.39996 + r() * 6.283; n.set(Math.cos(a) * q, cy, Math.sin(a) * q); n.normalize();
      const c = new THREE.Vector3(x, y, z).addScaledVector(n, R * .55); w.set(r() - .5, r() - .5, r() - .5).normalize(); u.crossVectors(n, w).normalize(); w.crossVectors(n, u); u.addScaledVector(n, (r() - .5) * .7); const t = cresce * R * (esp === 'araucaria' ? .95 : .56 + r() * .2), d = Math.min(1, c.length()), tom = 205 + r() * 50;
      quad(c, u.clone().multiplyScalar(t), w.clone().multiplyScalar(t), Math.max(.34, .30 + .45 * d + .28 * c.y), tom, Math.min(255, tom + 12)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('aCor', new THREE.BufferAttribute(new Uint8Array(C.map(x => Math.max(0, Math.min(255, x)))), 4, true)); g.setIndex(I); return g;
}
function branca(THREE, g) { g.setAttribute('aCor', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(255), 4, true)); return g; }

/* ---------- carga ---------- */
// `com`: o que o pacote principal empresta às regiões (imagens já baixadas, grão, sombra). Uso interno
export async function carregarEntorno(THREE, base, opcoes = {}, com = { im: new Map() }) {
  base = base.endsWith('/') ? base : base + '/'; const junta = !!opcoes.juntar;
  const { sinal, invalidar = () => {}, leve = false } = opcoes, DES = opcoes.desloc || new THREE.Vector3(), sombras = opcoes.sombras !== false;
  let nMan = 0; const man = JSON.parse(new TextDecoder().decode(await baixar(base + 'real.json', sinal, n => { nMan += n; })));
  if (man.imagens?.folhas4) man.imagens.folhas4.b = 0;                                  // a folhagem é desenhada aqui, não desce
  // tronco e galho saem do material liso, que é também poste e caçamba: casca tem luz e desenho próprios
  const mLiso = man.materiais?.verde_liso || man.materiais?.chao_liso;   /* o liso das regiões do norte tem outro nome, e o tronco delas é o mesmo daqui */
  if (mLiso) { man.materiais.casca = { ...mLiso, piso: undefined, assada: .12, macro: 0, casca: true, ganho: 1.25 }; man.materiais.mato = { ...mLiso, piso: undefined, assada: .3, macro: 0, mato: true, ganho: 1.01 }; man.materiais.miolo = { ...mLiso, piso: undefined, cor: '#4d5e2c', assada: 0, macro: 0, projeta: false, miolo: true }; for (const b of man.blocos) if (b.m === 'verde_liso') b.m = /^(arvores|fundo_arvores)/.test(b.ca) ? 'casca' : /mata/.test(b.ca) ? 'casca' : b.m; }
  /* `fotos: true` no real.json diz que o pacote tem as imagens feitas de foto. Sem a marca nada é pedido (arquivo que não
     existe é erro 404 no console de quem abre) e o módulo segue com a cor lisa; ?fotos=0 no endereço mostra essa reserva. */
  const pulaFotos = opcoes.semFoto ?? (man.fotos !== true || /[?&]fotos=0(&|$)/.test(location.search));
  // no celular a imagem de 2048 px dá lugar à de 512 (`m`); a de 1024 (`g`) só desce com a câmera perto dela, e a inteira (`i`) junto dela, em aparelho com memória (`aproxima`)
  if (opcoes.leve) for (const d of Object.values(man.imagens)) if (d.m) { d.i = { f: d.f }; Object.assign(d, d.m); delete d.p; delete d.e; }
  if (man.formato !== 'entorno-real' || man.versao !== 1) throw new Error('Formato de dados desconhecido');
  const quer = c => !opcoes.camadas || opcoes.camadas.includes(c), porEtapas = !!opcoes.etapas, et = x => porEtapas && x.e > 1 ? x.e : 1;
  const arqs = man.arquivos.map(a => quer(a.ca) ? a : null), tex = {}, prev = {}, bufs = [], lixo = [];
  const usos = { 1: new Set(), 2: new Set(), 3: new Set() }; for (const b of man.blocos) if (quer(b.ca)) { const i = man.materiais[b.m].im; if (i) usos[et(b)].add(i); }
  // o que desce em cada etapa. Imagem da segunda usada já na primeira entra antes numa cópia pequena (`p`) e troca quando a inteira chega
  const cheias = k => [...new Set([...usos[1], ...usos[2], ...usos[3]])].filter(i => k === (usos[1].has(i) && (et(man.imagens[i]) === 1 || !man.imagens[i].p) ? 1 : usos[1].has(i) || usos[2].has(i) ? 2 : 3));
  const pequenas = porEtapas ? [...usos[1]].filter(i => et(man.imagens[i]) > 1 && man.imagens[i].p) : [];
  const pesa = k => arqs.reduce((s, a) => s + (a && et(a) === k ? a.b : 0), 0) + cheias(k).reduce((s, i) => s + man.imagens[i].b, 0) + (k === 1 ? nMan + pequenas.reduce((s, i) => s + man.imagens[i].p.b, 0) : 0) + (k === (porEtapas ? 2 : 1) ? [man.fichas, man.contato].reduce((s, x) => s + (x ? x.b : 0), 0) : 0);
  const total = { 1: pesa(1), 2: pesa(2), 3: pesa(3) }, lidos = { 1: nMan, 2: 0, 3: 0 };
  const conta = k => { let meu = 0; const f = n => { meu += n; lidos[k] += n; opcoes.aoProgredir && opcoes.aoProgredir(Math.min(lidos[k], total[k]), total[k], k); }; f.desfaz = () => { lidos[k] -= meu; meu = 0; }; return f; };
  // cai a rede no meio: tenta mais duas vezes antes de desistir
  const insiste = async (url, k) => { const soma = conta(k); for (let v = 0; ; v++) try { return await baixar(url, sinal, soma); } catch (e) { soma.desfaz(); if (v > 1 || sinal?.aborted || /\((4\d\d)\)$/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 700 * (v + 1))); } };
  const imagem = (f, tipo, k) => { if (f === man.imagens.folhas4?.f) return com.folhas ??= Promise.resolve(atlasFolhas(THREE)); const u = new URL(base + f, location.href).href; if (!com.im.has(u)) { const p = trazImagem(f, tipo, k); com.im.set(u, p); p.catch(() => com.im.delete(u)); } return com.im.get(u); };
  const semImagem = f => { com.falta = true; const d = Object.values(man.imagens).find(x => x.f === f || x.p?.f === f); return null; };
  // sem a imagem o leitor segue com a cor lisa; a primeira que falta poupa os outros pedidos
  const trazImagem = async (f, tipo, k) => { if ((com.falta || pulaFotos) && !/contato/.test(f)) return semImagem(f); let b; try { b = await insiste(base + f, k); } catch (e) { if (/\((404|403)\)$/.test(e.message)) return semImagem(f); throw e; } const url = URL.createObjectURL(new Blob([b], { type: 'image/webp' })), img = new Image(); img.src = url; try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = opcoes.anisotropia || 4; if (tipo === 'repete') t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const arquivo = async (i, k) => { bufs[i] ??= await abrir(await insiste(base + arqs[i].f, k)); };
  // o texto das fichas (medidas, erro, fontes) e o mapa de contato vêm em arquivos à parte; sem `etapas`, já na carga
  const textos = async k => { if (!man.fichas || man.fichas.ok) return; const F = JSON.parse(new TextDecoder().decode(await insiste(base + man.fichas.f, k))); for (const i in F) { const e = man.elementos[i], { conf, ...x } = F[i]; Object.assign(e, x); if (conf) Object.assign(e.conf, conf); } man.fichas.ok = true; };
  const contato = async k => { if (!man.contato || !opcoes.contato && !opcoes.detalheChao) return; const c = man.contato, m = await imagem(c.f, 'atlas', k); if (!m) return; m.colorSpace = THREE.NoColorSpace; m.generateMipmaps = true; U.uCont.value = m; U.uContC.value.set(c.x + DES.x, c.z + DES.z, c.l, c.a); invalidar(); };
  opcoes.aoProgredir && opcoes.aoProgredir(nMan, total[1], 1);
  await Promise.all([...arqs.map((a, i) => a && et(a) === 1 && arquivo(i, 1)), ...cheias(1).map(async i => { tex[i] = await imagem(man.imagens[i].f, man.imagens[i].tipo, 1); }), ...pequenas.map(async i => { prev[i] = await imagem(man.imagens[i].p.f, man.imagens[i].tipo, 1); }), ...(porEtapas ? [] : [textos(1)])]);

  const grupo = new THREE.Group(); grupo.name = 'entorno-real';
  const pal = paleta(THREE, man.elementos), alt = new THREE.DataTexture(new Float32Array(pal.image.width * pal.image.height * 4).map((_, i) => i & 1 ? -1e4 : 1e4), pal.image.width, pal.image.height, THREE.RGBAFormat, THREE.FloatType), U = { uPal: { value: pal }, uAlt: { value: alt }, uPinta: { value: 0 }, uPerto: { value: 2.6 }, uFotoK: { value: opcoes.luzFoto || 1 }, uOlho: { value: new THREE.Vector3() }, uCresce: { value: 0 }, uMiudo: { value: 0 }, uFol: { value: tex.folhas4 || null }, uGraoK: { value: 1 }, uCont: { value: null }, uContC: { value: new THREE.Vector4() }, uContV: { value: new THREE.Vector4() }, uPneu: { value: new THREE.Vector4(...(opcoes.pneu || [0, 0, 0, 0])) } }; alt.needsUpdate = true; lixo.push(pal, alt, ...Object.values(tex).filter(Boolean));
  if (opcoes.detalheChao) { U.uGrao = { value: com.grao ??= graos(THREE) }; lixo.push(U.uGrao.value); }
  const semFoto = () => !!(com.falta || pulaFotos), cruas = [];                  // `cruas`: as peças de parede à espera das esquadrias
  const mats = {}, camadas = {}, malhas = [], cam = n => camadas[n] || (grupo.add(camadas[n] = Object.assign(new THREE.Group(), { name: n })), camadas[n]);
  const material = (id, entra) => {                                    // `entra`: cópia de passagem, para o que chega na segunda etapa aparecer aos poucos
    if (!entra && mats[id]) return mats[id]; const d = man.materiais[id];
    const m = new THREE.MeshStandardMaterial({ color: d.cor, roughness: d.rug, metalness: d.metal, side: d.duplo ? THREE.DoubleSide : THREE.FrontSide, alphaTest: d.recorte || 0, shadowSide: d.duplo ? THREE.DoubleSide : THREE.FrontSide });
    if (d.recorte) { m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.forceSinglePass = true; m.side = THREE.DoubleSide; }
    if (d.im === 'folhas4') U.uFol.value = tex.folhas4; if (d.im) { m.map = tex[d.im] || prev[d.im] || null; if (!m.map && man.imagens[d.im].cor) m.color.multiply(new THREE.Color(man.imagens[d.im].cor)); } if (d.decalque) { m.polygonOffset = true; m.polygonOffsetFactor = -d.decalque; m.polygonOffsetUnits = -d.decalque * 2; }
    vestir(m, U, { ...d, ...(d.recorte && opcoes.folhagem), assada: 0, folha: !!d.recorte, carta: !!d.recorte && entra !== 'tufo', tufo: entra === 'tufo', entra: entra === 'tufo' ? null : entra, mascara: opcoes.mascara, pisoV: opcoes.detalheChao && PISOS[d.piso], paredeK: /^(casa|esc)_/.test(id) ? { value: d.im && m.map ? .75 : d.im || id === 'casa_neutra' ? 1 : .55 } : null, casa: semFoto() && opcoes.casas && /^(casa|esc)_/.test(id) ? (/_cor$/.test(id) ? 3 : /^esc/.test(id) ? 2 : 1) : 0, glslCasa: opcoes.casas?.GLSL_CASA }); if (!entra) { lixo.push(m); mats[id] = m; } return m;
  };
  // Junta blocos: materiais só de cor com o mesmo lado viram um; grupo pequeno vira uma malha só, grupo grande fica por célula (corte pelo enquadramento)
  const gemeo = {}, igual = (id, av) => { const { rug, im, assada, ...d } = man.materiais[id]; if (d.tipo !== 'cor' && !junta) return id; const k = JSON.stringify([im, d.cor, d.metal, d.macro, !!d.duplo, d.recorte, d.decalque, d.projeta !== false, d.ganho || 1, d.sat ?? 1, d.piso, d.tipo, av && d.tipo === 'cor']); return gemeo[k] ??= id; };
  const grupos = new Map(), soma3 = {}, estat = [], chaveG = b => (junta ? '' : b.ca + '|') + igual(b.m, b.ca === 'avenida');
  for (const b of man.blocos) if (quer(b.ca)) { const k = chaveG(b); soma3[k] = (soma3[k] || 0) + b.nt; }
  const LADO = junta ? 260 : 200;
  for (const b of man.blocos) { if (!quer(b.ca)) continue; const c = chaveG(b); let k = et(b) + '|' + c; if (soma3[c] > (junta ? 16000 : 9000)) k += '|' + Math.floor(b.c[0] / LADO + .5) + ',' + Math.floor(b.c[2] / LADO + .5); grupos.has(k) ? grupos.get(k).push(b) : grupos.set(k, [b]); }
  const camJ = new THREE.Group(); camJ.name = 'juntas'; if (junta) grupo.add(camJ);
  const casas3 = new Map(), casa3 = (x, y, z) => `${Math.floor(x / 4)},${Math.floor(y / 4)},${Math.floor(z / 4)}`;   // por onde passa cada imagem que tem versão de perto, em casas de 4 m
  function montar(L, entra) {
    const b0 = L[0], mid = igual(b0.m, b0.ca === 'avenida'), seg = [], M = man.materiais[mid], g = new THREE.BufferGeometry(), nv = L.reduce((s, b) => s + b.nv, 0), nt = L.reduce((s, b) => s + b.nt, 0), um = L.length === 1, uvs = M.tipo !== 'cor';
    const pos = um ? null : new Float32Array(nv * 3), nor = new Int8Array(nv * 4), cor = new Uint8Array(nv * 4), els = new Uint16Array(nv), uv = !uvs ? null : M.tipo === 'foto' ? new Uint16Array(nv * 2) : new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3); let v0 = 0, i0 = 0, posUm;
    for (const b of L) {
      const d = lerBloco(bufs[b.a], b), eb = b.eb || 0; if (b.m === 'casca') pePlantado(d, b); nor.set(d.nor, v0 * 4); const as = Math.round((man.materiais[b.m].assada || 0) * 127); for (let i = 0; i < b.nv; i++) nor[(v0 + i) * 4 + 3] = as; cor.set(d.cor, v0 * 4); if (!tex[M.im] && !prev[M.im]) { if (b.cv) { const s = atob(b.cv); for (let i = 0; i < b.nv; i++) for (let j = 0; j < 3; j++) cor[(v0 + i) * 4 + j] = d.cor[i * 4 + j] * s.charCodeAt(i * 3 + j) / 255; } else if (b.cf) corLisa(b, d, cor, v0); } for (let i = 0; i < b.nv; i++) { const e = els[v0 + i] = d.el[i] + eb, y = d.pos[i * 4 + 1] * b.q + b.c[1] + DES.y, A = alt.image.data; if (y < A[e * 4]) A[e * 4] = y; if (y > A[e * 4 + 1]) A[e * 4 + 1] = y; } alt.needsUpdate = true;
      if (um) posUm = d.pos; else for (let i = 0; i < b.nv; i++) for (let j = 0; j < 3; j++) pos[(v0 + i) * 3 + j] = d.pos[i * 4 + j] * b.q + b.c[j] - b0.c[j];
      if (M.recorte && /mata/.test(b.ca)) for (let i = 0; i < b.nv; i++) { const o = (v0 + i) * 4, l = (cor[o] * .3 + cor[o + 1] * .6 + cor[o + 2] * .1) || 1, k = 131 * (l / 160) ** .48 / l; cor[o] *= k * .87; cor[o + 1] *= k; cor[o + 2] *= k * .72; }   // o sorteio de cor por cartão ia do preto ao palha: fica no tom das árvores da rua, com metade da variação
      if (M.tipo === 'foto') uv.set(d.uv, v0 * 2); else if (uvs && b.pl) { const [su, ou, sv, ov] = b.pl; for (let i = 0; i < b.nv; i++) { uv[(v0 + i) * 2] = su * (d.pos[i * 4] * b.q + b.c[0]) + ou; uv[(v0 + i) * 2 + 1] = sv * (d.pos[i * 4 + 2] * b.q + b.c[2]) + ov; } }
      else if (uvs) { const [ou, ov, eu, ev] = b.uv; for (let i = 0; i < b.nv * 2; i += 2) { uv[v0 * 2 + i] = ou % 1 + d.uv[i] / 65535 * eu; uv[v0 * 2 + i + 1] = ov % 1 + d.uv[i + 1] / 65535 * ev; } }
      if (opcoes.casas && semFoto() && (b.ca === 'edificacoes' || b.ca === 'muros')) pecas(b, d, cor, v0);
      for (let i = 0; i < d.idx.length; i++) idx[i0 + i] = d.idx[i] + v0; v0 += b.nv; seg.at(-1)?.ca === b.ca ? seg.at(-1).b += d.idx.length : seg.push({ ca: b.ca, a: i0, b: i0 + d.idx.length }); i0 += d.idx.length;
    }
    g.setAttribute('position', um ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(posUm, 4), 3, 0) : new THREE.BufferAttribute(pos, 3)); const nb = new THREE.InterleavedBuffer(nor, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAss', new THREE.InterleavedBufferAttribute(nb, 1, 3, true));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, M.tipo === 'foto')); g.setAttribute('aCor', new THREE.BufferAttribute(cor, 4, true)); g.setAttribute('aEl', new THREE.BufferAttribute(els, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    let miolos = null; if (M.recorte && !um) { miolos = volumeDaCopa(pos, idx, nor, cor, els, !/mata/.test(b0.ca)); nb.needsUpdate = true; }
    const m = new THREE.Mesh(g, material(mid, entra)); m.position.fromArray(b0.c); if (um) m.scale.setScalar(b0.q); m.receiveShadow = sombras; m.castShadow = sombras && M.projeta !== false; m.name = b0.ca + '/' + mid; if (M.decalque) m.renderOrder = 1; g.computeBoundingSphere(); m.updateMatrix();
    if (leve && !pulaFotos && M.im && man.imagens[M.im].g) {   // pela face inteira, e não só pelos cantos: a parede comprida tem canto a 15 m de quem está na frente dela
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = g.attributes.position; for (let i = 0; i < idx.length; i += 3) { [A, B, C].forEach((v, k) => v.fromBufferAttribute(P, idx[i + k]).applyMatrix4(m.matrix)); const n = Math.min(24, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / 3));
        for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) { const s = j / n, t = k / n, r = 1 - s - t, c = casa3(A.x * r + B.x * s + C.x * t, A.y * r + B.y * s + C.y * t, A.z * r + B.z * s + C.z * t); (casas3.get(c) || casas3.set(c, new Set()).get(c)).add(M.im); } } }
    const E = { m, todos: idx, els, usa: nt * 3, seg }; if (leve || M.recorte) prepararDetalhe(E, b0.ca, M); estat.push(E); lixo.push(g); malhas.push(m); m.userData.material = mid; m.userData.todos = idx; { const ch = seg.filter(x => CHAO.has(x.ca)); const tira = L => L.length ? Uint32Array.from(L.flatMap(x => Array.from(idx.subarray(x.a, x.b)))) : null; m.userData.chao = tira(ch.filter(x => x.ca !== 'fundo')); m.userData.fundo = tira(ch.filter(x => x.ca === 'fundo')); } for (const b of L) cam(b.ca); (junta ? camJ : cam(b0.ca)).add(m); if (miolos?.length) E.par = porMiolo(malhaDosMiolos(THREE, miolos), m, b0.ca); return E;
  }
  function porMiolo(D, dona, ca) {
    const g = new THREE.BufferGeometry(), nb = new THREE.InterleavedBuffer(D.N, 4); g.setAttribute('position', new THREE.BufferAttribute(D.P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAss', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); g.setAttribute('aCor', new THREE.BufferAttribute(D.C, 4, true)); g.setAttribute('aEl', new THREE.BufferAttribute(D.E, 1)); g.setIndex(new THREE.BufferAttribute(D.I, 1));
    const m = new THREE.Mesh(g, material('miolo')); m.position.copy(dona.position); m.receiveShadow = sombras; m.name = ca + '/miolo'; m.userData.material = 'miolo'; g.computeBoundingSphere(); m.updateMatrix(); const E = { m, todos: D.I, els: D.E, usa: D.I.length, seg: [{ ca, a: 0, b: D.I.length }] }; estat.push(E); lixo.push(g); malhas.push(m); (junta ? camJ : cam(ca)).add(m); return E;
  }
  // sem foto: cada pedaço ligado de parede vai para casas.js, que lhe põe janela, porta, loja e letreiro (tudo inventado, sobre a caixa medida)
  function pecas(b, d, cor, v0) {
    const pai = new Int32Array(b.nv).map((_, i) => i), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, I = d.idx, M = new Map(), pt = i => [d.pos[i * 4] * b.q + b.c[0], d.pos[i * 4 + 1] * b.q + b.c[1], d.pos[i * 4 + 2] * b.q + b.c[2]];
    for (let t = 0; t < I.length; t += 3) { const x = raiz(I[t]), y = raiz(I[t + 1]), z = raiz(I[t + 2]), m = Math.min(x, y, z); pai[x] = pai[y] = pai[z] = m; }
    for (let t = 0; t < I.length; t += 3) { const r = raiz(I[t]); let c = M.get(r); if (!c) { const el = d.el[r] + (b.eb || 0), e = man.elementos[el]; M.set(r, c = { el, id: e.id, nome: e.nome, ca: b.ca, foto: !!man.materiais[b.m].im, cor: [0, 1, 2].map(j => (cor[(v0 + r) * 4 + j] / 255) ** 2.2), tri: [] }); } c.tri.push([pt(I[t]), pt(I[t + 1]), pt(I[t + 2])]); }
    for (const c of M.values()) cruas.push(c);
  }
  // o chão de fora de cada parede (quadros de 1 m): a porta nasce na calçada, e não no pé da parede, que entra no solo
  function chaoAoLado() {
    const H = new Map(), k = (x, z) => x * 4096 + z, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), perto = new Set(); for (const c of cruas) for (const t of c.tri) for (const p of t) perto.add(k(Math.floor(p[0] / 24), Math.floor(p[2] / 24)));
    const vale = (x, z) => { x = Math.floor(x / 24); z = Math.floor(z / 24); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (perto.has(k(x + i, z + j))) return true; return false; };
    for (const m of malhas) { const I = m.userData.chao; if (!I) continue; const P = m.geometry.attributes.position; m.updateMatrix(); for (let t = 0; t < I.length; t += 3) { A.fromBufferAttribute(P, I[t]).applyMatrix4(m.matrix); if (!vale(A.x, A.z)) continue; B.fromBufferAttribute(P, I[t + 1]).applyMatrix4(m.matrix); C.fromBufferAttribute(P, I[t + 2]).applyMatrix4(m.matrix);
      const d = (B.x - A.x) * (C.z - A.z) - (B.z - A.z) * (C.x - A.x); if (Math.abs(d) < 1e-5) continue; for (let x = Math.ceil(Math.min(A.x, B.x, C.x)); x <= Math.max(A.x, B.x, C.x); x++) for (let z = Math.ceil(Math.min(A.z, B.z, C.z)); z <= Math.max(A.z, B.z, C.z); z++) { const u = ((x - A.x) * (C.z - A.z) - (z - A.z) * (C.x - A.x)) / d, v = ((B.x - A.x) * (z - A.z) - (B.z - A.z) * (x - A.x)) / d; if (u < 0 || v < 0 || u + v > 1) continue; const y = A.y + u * (B.y - A.y) + v * (C.y - A.y), q = k(x, z), a = H.get(q); if (a === undefined || y > a) H.set(q, y); } } }
    return (x, z) => H.get(k(Math.round(x), Math.round(z)));
  }
  function esquadrias() {
    if (!cruas.length) return; const chao = chaoAoLado(), L0 = cruas.splice(0), mt = opcoes.casas.materiais(THREE, !leve);
    for (const { g, els, m: qual } of opcoes.casas.esquadriasDoMedido(THREE, L0, { alta: !leve, rua: opcoes.rua, chao })) {
      const n = els.length * 3, idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n), ev = new Uint16Array(n); for (let i = 0; i < n; i++) { idx[i] = i; ev[i] = els[i / 3 | 0]; } g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mt[qual]); m.name = 'edificacoes/esquadria_' + qual; m.receiveShadow = sombras; m.castShadow = sombras && qual === 'corpo'; if (qual === 'vao') m.renderOrder = 1; m.userData.material = qual; m.raycast = () => {};   // o toque atravessa e acha a parede medida
      const E = { m, todos: idx, els: ev, usa: n, seg: [{ ca: 'edificacoes', a: 0, b: n }] }; estat.push(E); lixo.push(g); cam('edificacoes'); (junta ? camJ : cam('edificacoes')).add(m); malha(E);
    }
  }
  for (const L of grupos.values()) if (et(L[0]) === 1) montar(L);
  // chão provisório: segura o lugar da camada `fundo`, que só chega na segunda etapa (malha polar grossa, vinda no manifesto)
  let prov = null; const provE = { value: 1 }, tiraProv = () => { if (prov) { prov.removeFromParent(); prov.geometry.dispose(); prov.material.dispose(); prov = null; } };
  if (porEtapas && man.prov && !opcoes.semProvisorio && quer('fundo') && [...grupos.values()].some(L => L[0].ca === 'fundo' && et(L[0]) === 2)) {
    const { n, k, rf, r, y, c } = man.prov, B = atob(c), P = [], C = [], I = [], el = Math.max(0, man.elementos.findIndex(e => e.tipo === 'fundo'));
    for (let a = 0; a < k; a++) for (let j = 0; j < n; j++) { const R = r[j] * (rf / r[j]) ** (a / (k - 1)), t = j / n * Math.PI * 2, i = a * n + j; P.push(R * Math.cos(t), y[i] / 10, R * Math.sin(t)); C.push(B.charCodeAt(i * 3), B.charCodeAt(i * 3 + 1), B.charCodeAt(i * 3 + 2), 255); if (a) { const m = (j + 1) % n, p = i - n, q = (a - 1) * n + m, u = a * n + m; I.push(p, q, i, i, q, u); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCor', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aEl', new THREE.BufferAttribute(new Uint16Array(n * k).fill(el), 1)); g.setIndex(I); g.computeVertexNormals();
    prov = new THREE.Mesh(g, vestir(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), U, { assada: .65, macro: .5, entra: provE })); prov.name = 'chao_provisorio'; prov.raycast = () => {}; prov.receiveShadow = false; cam('fundo').add(prov); lixo.push({ dispose: tiraProv });
  }
  // tampa das regiões: chão grosso do que ainda não desceu, para o fundo aberto não mostrar o céu
  let tampa = null; const tiraTampa = () => { if (tampa) { tampa.removeFromParent(); tampa.geometry.dispose(); tampa.material.dispose(); tampa = null; } };
  if (man.tampa && quer('fundo') && !opcoes.semTampa) {
    const { x, z, p, l, y, c, q, bo } = man.tampa, borda = [], BO = bo && atob(bo), B = atob(c), Q = atob(q), P = [], C = [], I = [], el = Math.max(0, man.elementos.findIndex(e => e.tipo === 'fundo'));
    const rg = [...(man.regioes || []).map(r => []), []], qual = i => { const a = x + (i % l + .5) * p, b = z + (Math.floor(i / l) + .5) * p, k = (man.regioes || []).findIndex(r => a > r.caixa[0] && a < r.caixa[2] && b > r.caixa[1] && b < r.caixa[3]); return rg[k < 0 ? rg.length - 1 : k]; };
    y.forEach((h, i) => { P.push(x + i % l * p, h / 10 - .6, z + Math.floor(i / l) * p); C.push(B.charCodeAt(i * 3), B.charCodeAt(i * 3 + 1), B.charCodeAt(i * 3 + 2), 255); if (Q.charCodeAt(i >> 3) >> 7 - (i & 7) & 1) (BO && BO.charCodeAt(i >> 3) >> 7 - (i & 7) & 1 ? borda : qual(i)).push(i, i + l, i + 1, i + 1, i + l, i + l + 1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCor', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aEl', new THREE.BufferAttribute(new Uint16Array(y.length).fill(el), 1)); g.setIndex(rg.flat().concat(borda)); g.computeVertexNormals();
    tampa = new THREE.Mesh(g, vestir(new THREE.MeshStandardMaterial({ roughness: 1 }), U, { assada: .6, macro: .5 })); tampa.name = 'tampa'; tampa.userData.tampa = true; tampa.userData.rg = rg; tampa.userData.borda = borda;   /* os quadros da beira ficam sempre, por baixo da emenda */ tampa.raycast = () => {}; grupo.add(tampa); lixo.push({ dispose: tiraTampa });
  }
  // modo leve: cartões de folha com sorteio fixo (longe, sobra uma parte e ela cresce); miudeza da avenida com o tamanho de cada triângulo
  function prepararDetalhe(E, ca, M) {
    const P = E.m.geometry.attributes.position, I = E.todos, nt = I.length / 3, q = E.m.scale.x, c = E.m.position;
    if (M.recorte) {
      const dono = new Int32Array(P.count).fill(-1), C = [], de = new Int32Array(nt);
      for (let t = 0; t < nt; t++) { let k = -1; for (let j = 0; j < 3; j++) if (dono[I[t * 3 + j]] >= 0) { k = dono[I[t * 3 + j]]; break; } if (k < 0) { k = C.length; C.push([0, 0, 0, 0]); } de[t] = k; for (let j = 0; j < 3; j++) { const v = I[t * 3 + j]; if (dono[v] < 0) { dono[v] = k; const o = C[k]; o[0] += P.getX(v); o[1] += P.getY(v); o[2] += P.getZ(v); o[3]++; } } }
      const off = um => new Float32Array(P.count * 3), A = off(); for (const o of C) { o[0] /= o[3]; o[1] /= o[3]; o[2] /= o[3]; }
      for (let v = 0; v < P.count; v++) if (dono[v] >= 0) { const o = C[dono[v]]; A[v * 3] = P.getX(v) - o[0]; A[v * 3 + 1] = P.getY(v) - o[1]; A[v * 3 + 2] = P.getZ(v) - o[2]; }
      E.m.geometry.setAttribute('aCarta', new THREE.BufferAttribute(A, 3));
      { // para onde cada cartão olha, e quanto ele pode girar para a câmera. Os da mata ficam anotados: perto deles nascem os miúdos
        const X = new Int8Array(P.count * 4), uv = E.m.geometry.attributes.uv, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), L = [], visto = new Uint8Array(C.length); const mt = t => /mata/.test(E.seg.find(g => t * 3 < g.b).ca);
        for (let t = 0; t < nt; t++) { const k = de[t]; if (visto[k]) continue; visto[k] = 1; const v = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]]; a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); d.fromBufferAttribute(P, v[2]).sub(a); const n = b.cross(d).normalize(), da = mt(t), esp = uv && uv.getY(v[0]) < .3 && uv.getY(v[2]) < .34;
          C[k][4] = n.x * 127; C[k][5] = n.y * 127; C[k][6] = n.z * 127; C[k][7] = da ? 112 : esp ? 12 : 62; if (da && C[k][3] === 4) L.push(k, ...v, 0); }
        for (let v = 0; v < P.count; v++) if (dono[v] >= 0) X.set(C[dono[v]].slice(4), v * 4); E.m.geometry.setAttribute('aEixo', new THREE.BufferAttribute(X, 4, true)); if (L.length) { E.mata = Int32Array.from(L); E.cc = Float32Array.from(C.flatMap(o => [o[0] * q + c.x, o[1] * q + c.y, o[2] * q + c.z])); }
      }
      if (!leve) return; const r = sorte(7); E.carta = de; E.cen = new Float32Array(C.length * 4); C.forEach((o, i) => E.cen.set([o[0] * q + c.x, o[1] * q + c.y, o[2] * q + c.z, r()], i * 4));
    } else if (ca === 'avenida' && (M.tipo === 'cor' || nt > 9000)) {
      const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(); E.tam = new Float32Array(nt); E.meio = new Float32Array(nt * 2);
      for (let t = 0; t < nt; t++) { a.fromBufferAttribute(P, I[t * 3]); b.fromBufferAttribute(P, I[t * 3 + 1]); d.fromBufferAttribute(P, I[t * 3 + 2]); E.meio[t * 2] = a.x * q + c.x; E.meio[t * 2 + 1] = a.z * q + c.z; E.tam[t] = Math.sqrt(b.sub(a).cross(d.sub(a)).length() / 2) * q; }
    }
  }

  /* instâncias */
  const O = new THREE.Object3D(), cor = new THREE.Color(), graus = Math.PI / 180;
  const lotes = [];
  // geoLonge: versão com menos folhas, para o que está a mais de 55 m (só no modo leve)
  const inst = (camada, geo, mat, L, por, geoLonge) => {
    if (!L.length) return; const B = { mx: [], co: [], el: new Uint16Array(L.length), ms: [] };
    L.forEach((l, i) => { O.rotation.set(0, 0, 0); B.el[i] = por(l, O, cor.set('#fff')); O.updateMatrix(); B.mx.push(O.matrix.clone()); B.co.push(cor.clone()); });
    for (const ge of leve && geoLonge ? [geo, geoLonge] : [geo]) { const m = new THREE.InstancedMesh(ge, mat, L.length); ge.setAttribute('aEl', new THREE.InstancedBufferAttribute(new Uint16Array(L.length), 1)); m.castShadow = m.receiveShadow = sombras; m.name = camada; B.mx.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, B.co[i]); }); m.computeBoundingSphere(); lixo.push(ge, m); malhas.push(m); cam(camada).add(m); B.ms.push(m); }
    lotes.push(B);
  };
  const liso = (c, o) => { const m = vestir(new THREE.MeshStandardMaterial({ color: c, roughness: .9, ...o }), U); lixo.push(m); return m; };
  if (!opcoes.semArvores && man.arvores.length) {
    const fol = {}, folha = t => fol[t] || (lixo.push(fol[t] = folhagem(THREE, t)), fol[t]), tronco = liso('#6e6154');
    const mf = t => { const m = vestir(new THREE.MeshStandardMaterial({ map: folha(t), alphaTest: .42, side: THREE.DoubleSide, roughness: .85, color: '#c6cfae' }), U, { folha: 1, sat: .72 }); m.forceSinglePass = true; lixo.push(m); return m; };
    const comum = mf('ramo');
    ESPECIES.forEach((e, k) => inst('arvores', copa(THREE, e), e === 'palmeira' ? mf('pena') : comum, man.arvores.filter(a => a[1] === k), (a, o, c) => { const [el, , x, y, z, h, d, b, , giro, tom] = a; o.position.set(x, y + (h + b) / 2, z); o.scale.set(d / 2, (h - b) / 2, d / 2); o.rotation.y = giro; c.set(tom); if (e === 'araucaria') c.multiplyScalar(.6); return el; }, leve && e !== 'palmeira' ? copa(THREE, e, .4) : null));
    inst('arvores', branca(THREE, new THREE.CylinderGeometry(.36, .5, 1, 7, 1, true).translate(0, .5, 0)), tronco, man.arvores.filter(a => ESPECIES[a[1]] !== 'arbusto'), (a, o) => { const [el, , x, y, z, h, , b, t, giro] = a; o.position.set(x, y - .1, z); o.scale.set(t, b + (h - b) * .55 + .1, t); o.rotation.y = giro; return el; });
  }
  if (!opcoes.semPostes && man.postes.length) {
    const pe = man.postes, fuste = liso('#ffffff'), ferro = liso('#8b8f92', { roughness: .6, metalness: .3 }), pt = (p, y) => [p[1], p[2] + y, p[3]];
    // o fuste é unitário com ponta 0,62 da base; cada poste leva a média dos diâmetros medidos na escala
    inst('postes', branca(THREE, new THREE.CylinderGeometry(.62, 1, 1, 10, 1).translate(0, .5, 0)), fuste, pe, (p, o, c) => { o.position.set(...pt(p, 0)); const e = (p[5] + p[6]) / 2 / 1.62; o.scale.set(e, p[4], e); c.set(p[7]); return p[0]; });
    const lista = k => pe.flatMap(p => p[k].map(q => [p, q]));
    inst('postes', branca(THREE, new THREE.BoxGeometry(1, 1, 1)), liso('#7d7466'), lista(8), ([p, [y, l, az]], o) => { o.position.set(...pt(p, y)); o.scale.set(.1, .12, l); o.rotation.y = -az * graus; return p[0]; });
    inst('postes', branca(THREE, new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -.5)), ferro, lista(9), ([p, [y, l, az]], o) => { o.position.set(...pt(p, y)); o.scale.set(.06, .06, l); o.rotation.y = -az * graus; return p[0]; });
    inst('postes', branca(THREE, new THREE.BoxGeometry(1, 1, 1)), ferro, lista(9), ([p, [y, l, az]], o) => { const a = az * graus; o.position.set(p[1] + Math.sin(a) * l, p[2] + y, p[3] - Math.cos(a) * l); o.scale.set(.26, .1, .62); o.rotation.y = -a; return p[0]; });
    inst('postes', branca(THREE, new THREE.CylinderGeometry(.28, .28, .85, 12)), liso('#7f8784'), lista(10), ([p, [y, az]], o) => { const a = az * graus; o.position.set(p[1] + Math.sin(a) * .5, p[2] + y, p[3] - Math.cos(a) * .5); o.scale.set(1, 1, 1); return p[0]; });
  }
  let malhaFios = null, idxFios = null, fiosDe = null;
  const uFio = { uTela: { value: new THREE.Vector2(800, 600) }, uCorFio: { value: new THREE.Color('#17191a') } };
  if (!opcoes.semFios && man.fios.length) {
    // fita voltada para a câmera, com no mínimo 1 px: o que falta de largura vira transparência
    const NP = 10, P = [], D = [], S = [], E = [], I = [];
    for (const [el, ax, ay, az, bx, by, bz, fl, raio] of man.fios) for (let i = 0; i <= NP; i++) {
      const t = i / NP, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t - 4 * fl * t * (1 - t), dy = by - ay - 4 * fl * (1 - 2 * t), b = P.length / 3;
      for (const s of [-1, 1]) { P.push(x, y, z); D.push(bx - ax, dy, bz - az); S.push(s * raio); E.push(el); } if (i < NP) I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(D, 3)); g.setAttribute('aLado', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aEl', new THREE.Uint16BufferAttribute(E, 1)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsLib.fog, fogColor: { value: new THREE.Color(1, 1, 1) }, fogDensity: { value: 0 }, ...U, ...uFio },   // com a névoa da cena: sem ela o fio ficava preto e solto no ar, com o poste já sumido
      vertexShader: 'attribute vec3 aDir; attribute float aLado, aEl; uniform vec2 uTela; varying float vA; flat varying float vE;\n#include <fog_pars_vertex>\nvoid main(){ vE = aEl; vec4 mvPosition = modelViewMatrix*vec4(position,1.);\n#include <fog_vertex>\n vec4 a = projectionMatrix*modelViewMatrix*vec4(position,1.), b = projectionMatrix*modelViewMatrix*vec4(position+normalize(aDir)*.05,1.); vec2 d = (b.xy/b.w-a.xy/a.w)*uTela; d = length(d)>1e-6 ? normalize(d) : vec2(1,0); float px = abs(aLado)*projectionMatrix[1][1]*uTela.y*.5/a.w, w = clamp(px,.65,1.8); vA = clamp(px/w,.22,1.); a.xy += vec2(-d.y,d.x)*sign(aLado)*w*2./uTela*a.w; gl_Position = a; }',
      fragmentShader: 'uniform vec3 uCorFio; uniform sampler2D uPal; uniform float uPinta; varying float vA; flat varying float vE;\n#include <fog_pars_fragment>\nvoid main(){ vec4 p = texelFetch(uPal, ivec2(int(vE+.5)&1023, int(vE+.5)>>10), 0); vec3 c = mix(uCorFio, pow(p.rgb,vec3(2.2)), uPinta); if(p.a>.7) c = vec3(.1,.5,1.); gl_FragColor = vec4(c, max(vA, max(p.a>.7?1.:0.,uPinta*.8)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const f = new THREE.Mesh(g, m); f.name = 'fios'; f.visible = !opcoes._regiao; fiosDe = f;   /* os da região esperam os postes e as casas dela */ f.renderOrder = 3; f.frustumCulled = false; f.raycast = () => {}; f.onBeforeRender = r => { r.getCurrentViewport(vp); uFio.uTela.value.set(vp.z, vp.w); }; lixo.push(g, m); cam('fios').add(f); malhaFios = g; idxFios = { i: Uint32Array.from(I), e: E }; g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1));
  }
  const vp = new THREE.Vector4(), _aq = new THREE.Vector3(), aqui = c => _aq.copy(c.position).sub(DES);   // a câmera na origem do pacote

  /* API */
  let escolhido = -1, estado = null; const id = new Map(man.elementos.map((e, i) => [e.id, i])), nE = man.elementos.length, voo = man.voo || '2026-10-23';
  let morto = false, vis = () => true, visTxt = '', fanta = [], fanLiga = true, fanK = ''; const some = new Uint8Array(nE), fora = new Set(), querC = {}, olho = new THREE.Vector3(1e9, 0, 0);
  const regra = e => { if (e.ate && (estado === 'projeto' || estado === 'voo' && e.ate <= voo)) return 1; return estado === 'projeto' && e.conf ? (e.conf.a === 'esconde' ? 1 : 2) : 0; };
  const perto = d => Math.min(1, Math.max(.2, 1 - (d - 28) * .0092));                      // a mesma conta está no vertex shader (CARTA)
  function malha(E) {                                                                      // refaz o índice: tira o escondido e, no modo leve, o que não se vê de longe
    const I = E.todos, a = E.m.geometry.index, S = a.array === I ? I.slice() : a.array; let n = 0; const ox = olho.x, oy = olho.y, oz = olho.z, detalha = leve && ox < 1e8, el = E.els;
    const C = E.cen, ok = detalha && E.carta && new Uint8Array(C.length / 4); if (ok) for (let k = 0; k < ok.length; k++) ok[k] = C[k * 4 + 3] < perto(Math.hypot(C[k * 4] - ox, C[k * 4 + 1] - oy, C[k * 4 + 2] - oz)) ? 1 : 0;
    for (const g of E.seg) { if (junta && !vis(g.ca)) continue;
      if (ok) for (let t = g.a / 3, i = g.a; i < g.b; t++, i += 3) { if (ok[E.carta[t]] && !some[el[I[i]]]) { S[n++] = I[i]; S[n++] = I[i + 1]; S[n++] = I[i + 2]; } }
      else if (detalha && E.tam) for (let t = g.a / 3, i = g.a; i < g.b; t++, i += 3) { const d = Math.hypot(E.meio[t * 2] - ox, E.meio[t * 2 + 1] - oz); if (E.tam[t] > (d - 22) * .0019 && !some[el[I[i]]]) { S[n++] = I[i]; S[n++] = I[i + 1]; S[n++] = I[i + 2]; } }
      else for (let i = g.a; i < g.b; i += 3) if (!some[el[I[i]]]) { S[n++] = I[i]; S[n++] = I[i + 1]; S[n++] = I[i + 2]; } }
    if (a.array === I) E.m.geometry.setIndex(new THREE.BufferAttribute(S, 1)); else a.needsUpdate = true; E.m.geometry.setDrawRange(0, n); E.usa = n; if (junta) E.m.visible = n > 0 && !E.espera;
  }
  function instancias(B) {
    const n = B.ms.map(() => 0); for (let i = 0; i < B.mx.length; i++) { if (some[B.el[i]]) continue; const e = B.mx[i].elements, k = B.ms.length > 1 && olho.x < 1e8 && Math.hypot(e[12] - olho.x, e[13] - olho.y, e[14] - olho.z) > 55 ? 1 : 0, m = B.ms[k], j = n[k]++; m.setMatrixAt(j, B.mx[i]); m.setColorAt(j, B.co[i]); m.geometry.attributes.aEl.array[j] = B.el[i]; }
    B.ms.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.aEl.needsUpdate = true; });
  }
  /* A MATA DE PERTO. O pacote traz cartões de 4 a 8 m: a menos de uns 60 m eles saem (encolhem no vertex shader) e entram no lugar, para cada um,
     vários de 1,3 m espalhados pelo mesmo volume, com a cor, a luz e o tom do cartão de onde nasceram. Uma malha só, um desenho só. */
  const livre = opcoes.noProjeto, RM = leve ? 56 : 84, NM = leve ? 15000 : 34000; let miudos = null;
  function miuda() {
    const F = estat.filter(E => E.mata && E.m.visible && !E.espera); if (!F.length || !vis('mata')) { U.uMiudo.value = 0; if (miudos) miudos.visible = false; return; }
    if (!miudos) {
      const g = new THREE.InstancedBufferGeometry(), at = (n, T, k, norma) => { const a = new THREE.InstancedBufferAttribute(new T(NM * k), k, norma); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
      at('normal', Int8Array, 3, true); at('aAss', Int8Array, 1, true); at('aCor', Uint8Array, 4, true); at('aEl', Uint16Array, 1); at('iC', Float32Array, 3); at('iP', Float32Array, 4); at('iR', Int8Array, 3, true);
      const mt = material('folhas4', 'tufo'); miudos = new THREE.Mesh(g, mt); miudos.name = 'mata/miuda'; miudos.frustumCulled = false; miudos.receiveShadow = sombras; miudos.castShadow = false; miudos.raycast = () => {}; lixo.push(g, mt); cam('mata').add(miudos); grupo.updateMatrixWorld(true);
    }
    const G = miudos.geometry.attributes, perto = []; for (const E of F) for (let i = 0; i < E.mata.length; i += 5) { const k = E.mata[i] * 3, d = Math.hypot(E.cc[k] - olho.x, E.cc[k + 1] - olho.y, E.cc[k + 2] - olho.z); if (d < RM + 6 && !some[E.els[E.mata[i + 1]]]) perto.push([d, E, i]); }
    perto.sort((a, b) => a[0] - b[0]); let n = 0, R = RM; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), w = new THREE.Vector3();
    for (const [d, E, i] of perto) {
      const v = [E.mata[i + 1], E.mata[i + 2], E.mata[i + 3]], g = E.m.geometry.attributes, k = E.mata[i], uv = g.uv; a.fromBufferAttribute(g.position, v[0]); b.fromBufferAttribute(g.position, v[1]).sub(a); c.fromBufferAttribute(g.position, v[2]).sub(a); let l = Math.min(b.length(), c.length()); if (c.length() > l * 1.2) c.sub(b); else if (b.length() > l * 1.2) b.sub(c); w.crossVectors(b, c).normalize();
      const q = Math.min(18, Math.max(3, Math.round((l / 1.42) ** 2))); if (n + q > NM) { R = Math.max(20, d); break; }
      const r = sorte(k * 7919 + i), u0 = Math.floor((uv.getX(v[0]) + uv.getX(v[1]) + uv.getX(v[2])) / 3 * 4) / 4, v0 = Math.floor((uv.getY(v[0]) + uv.getY(v[1]) + uv.getY(v[2])) / 3 * 3) / 3;
      for (let j = 0; j < q; j++) { const an = j * 2.39996 + r(), ra = Math.sqrt((j + .5) / q) * .56, s = Math.cos(an) * ra, t = Math.sin(an) * ra, h = (r() - .5) * l * .55, o = E.cc, x = b.x * s + c.x * t + w.x * h, y = b.y * s + c.y * t + w.y * h, z = b.z * s + c.z * t + w.z * h, p = v[j % 3], tom = .86 + r() * .28, X = o[k * 3] + x, Zt = o[k * 3 + 2] + z;
        if (livre && (livre(X, Zt) || livre(X + 1, Zt) || livre(X - 1, Zt) || livre(X, Zt + 1) || livre(X, Zt - 1))) continue;   // a beira da mata medida avança sobre a pista nova: solta no ar, sem tronco, ela tapava o quadro
        G.iC.setXYZ(n, o[k * 3] + x, o[k * 3 + 1] + y, o[k * 3 + 2] + z); G.iP.setXYZW(n, 1.35 + r() * .75, 0, u0, v0); for (let m = 0; m < 3; m++) { G.iR.array[n * 3 + m] = (r() - .5) * 254; G.normal.array[n * 3 + m] = g.normal.data.array[p * 4 + m]; G.aCor.array[n * 4 + m] = Math.min(255, g.aCor.getComponent(p, m) * 255 * tom); }
        G.aCor.array[n * 4 + 3] = g.aCor.getComponent(p, 3) * 255; G.aAss.array[n] = g.aAss.data.array[p * 4 + 3]; G.aEl.array[n] = E.els[p]; n++; }
    }
    for (const x of ['normal', 'aAss', 'aCor', 'aEl', 'iC', 'iP', 'iR']) { const A = G[x]; A.clearUpdateRanges(); A.addUpdateRange(0, n * A.itemSize); A.needsUpdate = true; } miudos.geometry.instanceCount = n; miudos.visible = n > 0; U.uMiudo.value = R;
  }
  function refaz(so) {
    for (const E of estat) if (!so || E.carta || E.tam) malha(E); for (const B of lotes) if (!so || B.ms.length > 1) instancias(B);
    if (!so && malhaFios) { const { i: I, e } = idxFios, S = malhaFios.index.array; let n = 0; for (let k = 0; k < I.length; k += 6) if (!some[e[I[k]]]) for (let j = 0; j < 6; j++) S[n++] = I[k + j]; malhaFios.index.needsUpdate = true; malhaFios.setDrawRange(0, n); }
    if (olho.x < 1e8) miuda();
  }
  function aplica(tudo) {
    let mudou = tudo; man.elementos.forEach((e, i) => { if (i >= nE) return; const r = i === escolhido ? 0 : fora.has(i) ? 1 : regra(e), h = r ? 1 : 0; if (some[i] !== h) { some[i] = h; mudou = true; } pal.image.data[i * 4 + 3] = i === escolhido ? 255 : 0; });
    pal.needsUpdate = true; if (camadasVisiveis()) mudou = true;
    if (mudou) refaz(); fantasma(); for (const r of regs) r.api && copia(r.api); invalidar(); return mudou;
  }
  function camadasVisiveis() {
    const des = ESTADOS[estado || 'projeto'].filter(c => !(estado === 'voo' && c === 'avenida' && !camadas.chao_voo) && !(!estado && opcoes.camadas?.includes(c))); vis = c => querC[c] !== false && !des.includes(c); for (const c in camadas) camadas[c].visible = vis(c);
    U.uContV.value.set(estado === 'voo' ? 0 : .57, estado === 'voo' ? .57 : 0, 0, 0); const t = Object.keys(camadas).map(c => vis(c) ? 1 : 0).join(''), m = junta && t !== visTxt; visTxt = t; return m;
  }
  // o que pode ficar ou sair com a obra (`conf.a` = esmaece): sai da cena e volta como volume claro e translúcido, numa malha à parte, com a profundidade
  // desenhada antes para as faces de trás não se somarem. A copa usa o recorte da folha
  function fantasma() {
    const q = new Set(); if (estado === 'projeto' && fanLiga) man.elementos.forEach((e, i) => { if (i < nE && some[i] && !fora.has(i) && regra(e) === 2) q.add(i); });
    const k = [...q].join() + '|' + estat.length + visTxt; if (k === fanK) return; fanK = k; for (const m of fanta) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } fanta = []; if (!q.size) return;
    const J = { solido: { P: [], L: [], N: [] }, folha: { P: [], L: [], T: [] } }; let mapa = null; const v = new THREE.Vector3();
    for (const E of estat) { const M = man.materiais[E.m.userData.material]; if (!M) continue; const j = M.recorte ? J.folha : J.solido, a = E.m.geometry.attributes, I = E.todos; if (M.recorte) mapa = E.m.material.map;
      for (const g of E.seg) if (vis(g.ca)) for (let i = g.a; i < g.b; i++) if (q.has(E.els[I[i]])) { v.fromBufferAttribute(a.position, I[i]).multiply(E.m.scale).add(E.m.position); j.P.push(v.x, v.y, v.z); j.L.push(E.els[I[i]]); if (M.recorte) j.T.push(a.uv.getX(I[i]), a.uv.getY(I[i])); else j.N.push(a.normal.getX(I[i]), a.normal.getY(I[i]), a.normal.getZ(I[i])); } }
    const geo = j => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(j.P, 3)); g.setAttribute('aEl', new THREE.Uint16BufferAttribute(j.L, 1)); if (j.T) g.setAttribute('uv', new THREE.Float32BufferAttribute(j.T, 2)); if (j.N) { const c = j.N.filter((_, i) => i % 3 === 1).flatMap(y => { const l = .72 + .28 * y; return [l, l, l]; }); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); } return g; };
    // perto da câmera o volume some: em primeiro plano ele só atrapalha
    const some1 = m => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFan;').replace('#include <project_vertex>', '#include <project_vertex>\nvFan = length(mvPosition.xyz);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFan;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat kF = smoothstep(25., 75., vFan); if (kF < .02) discard; diffuseColor.a *= kF;').replace('#include <alphatest_fragment>', '#ifdef USE_ALPHATEST\nif (diffuseColor.a < alphaTest * kF) discard;\n#endif'); }; m.customProgramCacheKey = () => 'fantasma'; return m; };
    const poe = (g, m, o, toca) => { some1(m); const x = new THREE.Mesh(g, m); x.name = 'no_caminho'; x.renderOrder = o; x.userData.fantasma = true; if (!toca) x.raycast = () => {}; grupo.add(x); fanta.push(x); };
    if (J.solido.P.length) { const g = geo(J.solido); poe(g, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 4, false); poe(g, new THREE.MeshBasicMaterial({ color: '#e9f1f6', vertexColors: true, transparent: true, opacity: .42, depthWrite: false }), 5, true); }
    if (J.folha.P.length && mapa) poe(geo(J.folha), new THREE.MeshBasicMaterial({ map: mapa, color: '#e9f1f6', transparent: true, opacity: .4, alphaTest: .16, side: THREE.DoubleSide, forceSinglePass: true }), 4, true);
  }
  /* regiões: pacotes à parte (`regioes` no manifesto), baixados só quando a câmera chega perto ou alguém pede */
  const regs = (man.regioes || []).map(r => ({ ...r, api: null, pede: null }));
  const copia = a => { a.estado(estado); for (const c in querC) a.mostrar(c, querC[c]); };
  // região já baixada sai do desenho a mais de 240 m da câmera (volta a 210 m); no lugar dela fica a malha grossa
  let ajK = ''; function ajeita() { const v = regs.map(r => !!(r.inteira && !r.longe)), k = v.join() + regs.map(r => !!r.inteira); if (k === ajK) return; ajK = k; regs.forEach(r => { if (r.g) r.g.visible = !(r.inteira && r.longe); }); if (tampa) { const R = tampa.userData.rg, I = R.flatMap((x, i) => (i < v.length ? v[i] : v.every(Boolean)) ? [] : x); I.push(...tampa.userData.borda); tampa.visible = I.length > 0; if (I.length) tampa.geometry.setIndex(I); } invalidar(); }
  const longeDe = (r, x, z) => Math.hypot(Math.max(r.caixa[0] - x, 0, x - r.caixa[2]), Math.max(r.caixa[1] - z, 0, z - r.caixa[3]));
  function trazRegiao(r) {
    return r.pede ??= (async () => {
      if (r.api) { await r.api.continuar(); return r.api; }
      const g = await carregarEntorno(THREE, base + r.pasta, { ...opcoes, estado, etapas: true, aoEtapa: null, aoProgredir: (n, t, e) => opcoes.aoProgredir?.(n, t, 'regiao', r), _regiao: true }, com); if (morto) return g.userData.api.dispor();
      const a = r.api = g.userData.api; r.de = man.elementos.length; man.elementos.push(...a.elementos); a.elementos.forEach((e, i) => { if (!id.has(e.id)) id.set(e.id, r.de + i); }); a.pintar(U.uPinta.value > 0); a.detalheChao(U.uGraoK.value); a.noCaminho(fanLiga); copia(a); r.g = g; grupo.add(g); invalidar();
      await a.tudoPronto; r.inteira = true; ajeita(); if (estado === 'voo') await a.vooPronto; opcoes.aoEtapa && opcoes.aoEtapa('regiao', r); invalidar(); return a;
    })().catch(e => { r.pede = null; throw e; });
  }
  const dono = i => regs.find(r => r.api && i >= r.de && i < r.de + r.api.elementos.length);
  const api = {
    manifesto: man, elementos: man.elementos, camadas,
    get semFoto() { return semFoto(); }, get tudoPronto() { return pronto; }, continuar() { if (estado === 'voo') pedeVoo(); return pronto = resto(); }, pesos: total,
    detalheChao(k) { U.uGraoK.value = +k; for (const r of regs) r.api?.detalheChao(k); invalidar(); },              // 0 desliga, 1 normal (só com a opção detalheChao)
    pintar(liga) { U.uPinta.value = liga ? 1 : 0; for (const r of regs) r.api?.pintar(liga); invalidar(); },
    escolher(el) { escolhido = typeof el === 'string' ? id.get(el) ?? -1 : el ?? -1; for (const r of regs) if (r.api) r.api.escolher(dono(escolhido) === r ? escolhido - r.de : -1); aplica(); return man.elementos[escolhido] || null; },   // o escolhido aparece mesmo se o estado o esconde
    mostrar(camada, liga) { querC[camada] = !!liga; aplica(); },
    get estadoAtual() { return estado; },
    estado(nome) { if (nome && !ESTADOS[nome]) throw new Error('Estado desconhecido: ' + nome); estado = nome || null; if (estado === 'voo') pedeVoo(); return aplica(); },
    get vooPronto() { return voo3 || Promise.resolve(grupo); },        // só com `etapas`: a rua de 23/10 desce quando alguém pede o estado 'voo'
    get fichasProntas() { return !man.fichas || !!man.fichas.ok; },
    noCaminho(liga) { fanLiga = !!liga; fantasma(); for (const r of regs) r.api?.noCaminho(liga); invalidar(); },   // os volumes translúcidos do estado 'projeto'
    // regiões: [{ nome, pasta, caixa, dist, b, perto, pronta }]. `chegou(camera)` pede as que estão a menos de `dist` metros; `trazer(nome)` pede uma. As duas devolvem promessas
    get regioes() { return regs.map(r => ({ nome: r.nome, pasta: r.pasta, caixa: r.caixa, dist: r.dist, b: r.b, pedida: !!r.pede, pronta: !!r.api, inteira: !!r.inteira })); },
    trazer(nome) { return Promise.all(regs.filter(r => r.nome === nome).map(trazRegiao)); },
    redesenha() { ajK = ''; ajeita(); },                                    // a lista de quadros da tampa mudou
    longe(camera) { const p = aqui(camera); for (const r of regs) { const d = longeDe(r, p.x, p.z); const L = opcoes.regiaoLonge || 240; r.longe = d > (r.longe ? L - 30 : L); } ajeita(); },
    chegou(camera) { this.longe(camera); const p = aqui(camera); for (const r of regs) if (!r.pede && longeDe(r, p.x, p.z) < (opcoes.regiaoPerto || r.dist)) { const q = trazRegiao(r); q.catch(() => {}); } },
    esconder(ids, liga = true) { for (const k of [].concat(ids)) { const i = typeof k === 'string' ? id.get(k) : k; if (i != null) { const r = dono(i); if (r) r.api.esconder(i - r.de, liga); else liga ? fora.add(i) : fora.delete(i); } } return aplica(); },
    escondido: el => { const i = typeof el === 'string' ? id.get(el) : el, r = dono(i); return r ? r.api.escondido(i - r.de) : !!some[i]; },
    // o que o estado 'projeto' esconde ou esmaece, com o motivo
    conflitos: () => man.elementos.filter(e => e.conf || e.ate),
    // chame quando a câmera andar; só refaz se ela mudou mais de `passo` metros. Devolve true se refez
    detalhe(camera, passo = 9) { for (const r of regs) r.api?.detalhe(camera, passo); if (aqui(camera).distanceTo(olho) < passo) return false; olho.copy(aqui(camera)); U.uOlho.value.copy(camera.position); if (!leve) { miuda(); return false; } U.uCresce.value = 1; refaz(true); return true; },
    caixa(el) { const i = typeof el === 'string' ? id.get(el) : el, rg = dono(i); if (rg) return rg.api.caixa(i - rg.de); const c = new THREE.Box3(), v = new THREE.Vector3(); for (const E of estat) { const P = E.m.geometry.attributes.position; for (let k = 0; k < E.els.length; k++) if (E.els[k] === i) c.expandByPoint(v.fromBufferAttribute(P, k).applyMatrix4(E.m.matrix)); }
      const u = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)); for (const B of lotes) B.el.forEach((e, k) => { if (e === i) c.union(u.clone().applyMatrix4(B.mx[k])); }); for (const f of man.fios) if (f[0] === i) { c.expandByPoint(v.set(f[1], f[2], f[3])); c.expandByPoint(v.set(f[4], f[5], f[6])); } return c.isEmpty() ? null : c; },
    // raycaster já apontado; tela = {x, y, w, h} em px da área do desenho (só para achar fio)
    tocar(raio, camera, tela) {
      const h = raio.intersectObjects([...malhas.filter(m => m.visible && m.parent?.visible), ...fanta], false)[0]; let r = null;
      if (h) r = { el: h.instanceId != null ? h.object.geometry.attributes.aEl.getX(h.instanceId) : h.object.geometry.attributes.aEl.getX(h.face.a), ponto: h.point, dist: h.distance };
      const solo = !r || ['terreno', 'avenida', 'fundo'].includes(man.elementos[r.el].tipo); if (tela && camadas.fios?.visible && solo) { const a = new THREE.Vector3(), b = new THREE.Vector3(); let melhor = r ? 6 : 9;
        for (const f of man.fios) if (!some[f[0]]) for (let i = 0; i < 10; i++) { const p = (t, v) => v.set(f[1] + (f[4] - f[1]) * t, f[2] + (f[5] - f[2]) * t - 4 * f[7] * t * (1 - t), f[3] + (f[6] - f[3]) * t); p(i / 10, a).add(DES); p((i + 1) / 10, b).add(DES); const mundo = a.clone().lerp(b, .5), dist = mundo.distanceTo(camera.position); if (r && dist > r.dist) continue; a.project(camera); b.project(camera); if (a.z > 1 || b.z > 1) continue;
          const X = v => (v.x + 1) / 2 * tela.w, Y = v => (1 - v.y) / 2 * tela.h, dx = X(b) - X(a), dy = Y(b) - Y(a), t = Math.max(0, Math.min(1, ((tela.x - X(a)) * dx + (tela.y - Y(a)) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(X(a) + dx * t - tela.x, Y(a) + dy * t - tela.y); if (d < melhor) { melhor = d; r = { el: f[0], ponto: mundo, dist }; } } }
      for (const g of regs) if (g.api) { const x = g.api.tocar(raio, camera, tela); if (x && (!r || x.dist < r.dist)) r = { ...x, el: x.el + g.de }; }
      return r;
    },
    /* onde o capim nasce no chão medido, e de que cor: a própria imagem do chão diz (verde tem mato; barro, laje e calçada não).
       Chão de textura só vale se o piso dele é grama. Devolve de 7 em 7: x, y, z (mundo), altura, cor */
    pontosDeCapim(mancha, dens = 1.1) {
      const S = [], r = sorte(17), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), fotos = new Map(), lin = v => (v / 255) ** 2.2;
      const foto = t => { const im = t?.image; if (!im) return null; if (!fotos.has(t)) { const w = Math.min(512, im.width), h = Math.min(512, im.height), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); fotos.set(t, { w, h, d: g.getImageData(0, 0, w, h).data }); } return fotos.get(t); };
      for (const E of estat) { const I = E.m.userData.chao, M = man.materiais[E.m.userData.material]; if (!I || !M || M.recorte || !(M.piso === 'grama' || M.piso === 'terra' || M.tipo === 'foto')) continue; const barro = M.piso === 'terra';   // lote de terra: mato ralo e seco, em manchas
        const g = E.m.geometry.attributes, P = g.position, f = M.tipo === 'foto' ? foto(E.m.material.map) : null, ass = M.assada || 0; E.m.updateMatrix();
        for (let t = 0; t < I.length; t += 3) { A.fromBufferAttribute(P, I[t]).applyMatrix4(E.m.matrix); B.fromBufferAttribute(P, I[t + 1]).applyMatrix4(E.m.matrix); C.fromBufferAttribute(P, I[t + 2]).applyMatrix4(E.m.matrix); const ar = Math.abs((B.x - A.x) * (C.z - A.z) - (B.z - A.z) * (C.x - A.x)) / 2, n = Math.floor(ar * dens + r());
          for (let k = 0; k < n && S.length < 210000; k++) { let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = A.x * w + B.x * u + C.x * v, z = A.z * w + B.z * u + C.z * v, m = mancha(x * .55, z * .55), q = r(), J = [0, 1, 2].map(j => I[t + j]), mi = (a, c) => a.getComponent(J[0], c) * w + a.getComponent(J[1], c) * u + a.getComponent(J[2], c) * v; let c = [0, 1, 2].map(j => mi(g.aCor, j) ** 2.2);
            if (f) { const px = Math.min(f.w - 1, mi(g.uv, 0) * f.w | 0), py = Math.min(f.h - 1, (1 - mi(g.uv, 1)) * f.h | 0), o = (py * f.w + px) * 4; c = c.map((s, j) => s * lin(f.d[o + j])); } else if (barro) c = [.115, .10, .045]; else if (M.piso === 'grama' && E.m.material.map) c = c.map((s, j) => s * [.105, .125, .045][j]);
            const l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722 + .004, verde = barro ? 1.7 : M.piso === 'grama' ? 1 : Math.max(0, Math.min(1, (c[1] - Math.max(c[0] * .97, c[2] * 1.05)) / l * 6 + .1)); if (q > verde * Math.max(0, m * 1.7 - .55)) continue;
            const e = Math.max(.045, Math.min(.11, l)) / l * .5, mv = [.085, .105, .036]; S.push(x + DES.x, A.y * w + B.y * u + C.y * v + DES.y - .01, z + DES.z, (.10 + .26 * r() * m) * (barro ? 1 + 1.6 * r() : 1), ...c.map((s, j) => s * e + mv[j] * .5)); } } }
      return new Float32Array(S); },
    contagem() { const c = {}; for (const e of man.elementos) c[e.sit] = (c[e.sit] || 0) + 1; return c; },
    dispor() { morto = true; INTEIRAS.n = 0; for (const r of regs) r.api?.dispor(); for (const m of fanta) { m.geometry.dispose(); m.material.dispose(); } grupo.removeFromParent(); for (const x of lixo) x.dispose(); }
  };
  if (leve) { grupo.updateMatrixWorld(true); } estado = opcoes.estado || null; esquadrias(); aplica(true); if (!porEtapas) contato(1).catch(() => {});
  // ---- segunda etapa: um passo por quadro, para o desenho não parar
  const quadro = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 120); });      // com a aba escondida não há quadro
  // a imagem de 1024 px só desce com a câmera a uns 15 m de uma parede ou chão que a usa, e só ela; a inteira, a uns 12 m, e no máximo três (22 MB de memória cada)
  let olhada = '', vindo = false;
  api.aproxima = async camera => {
    if (!casas3.size || vindo || morto || com.falta) return; const p = aqui(camera), k = casa3(p.x, p.y, p.z); if (k === olhada) return; olhada = k; vindo = true;
    const quer = new Map(); for (let a = -4; a <= 4; a++) for (let b = -2; b <= 2; b++) for (let c = -4; c <= 4; c++) { const l = Math.hypot(a, b, c); if (l <= 4) for (const i of casas3.get(casa3(p.x + a * 4, p.y + b * 4, p.z + c * 4)) || []) quer.set(i, Math.min(l, quer.get(i) ?? 9)); }
    for (const [i, l] of [...quer].sort((a, b) => a[1] - b[1])) { const d = man.imagens[i], q = l <= 3 && d.i && INTEIRAS.n < INTEIRAS.max ? 'i' : 'g'; if (!d[q] || !tex[i]) continue; const f = d[q].f; if (q === 'i') { delete d.i; INTEIRAS.n++; } let t = null; try { t = await imagem(f, d.tipo, 3); } catch { olhada = ''; } if (!t) { if (q === 'i') INTEIRAS.n--; break; } if (morto) { t.dispose(); return; } delete d.g; const velha = tex[i]; lixo.push(t); opcoes.aquecer?.(t); tex[i] = t; veste(i); velha.dispose(); }
    vindo = false;
  };
  api.aproximaRegioes = camera => { for (const r of regs) r.api?.aproxima(camera); };
  const veste = i => { for (const id in mats) if (man.materiais[id].im === i) { mats[id].map = tex[i]; mats[id].needsUpdate = true; } if (prev[i]) { prev[i].dispose(); delete prev[i]; } invalidar(); };
  let fila = Promise.resolve();
  const naVez = f => { const r = fila.then(async () => { if (morto || sinal?.aborted) return; await quadro(); f(); }); fila = r.catch(() => {}); return r; };
  const feitos = new Set();
  async function resto(E3 = 2) {
    const L2 = [...grupos.values()].filter(L => et(L[0]) === E3 && !feitos.has(L));
    const T = [...(E3 === 2 ? [[.5, () => textos(2)], [2, () => contato(2)]] : []), ...cheias(E3).filter(i => !tex[i]).map(i => [man.imagens[i].o ?? 0, async () => { const t = await imagem(man.imagens[i].f, man.imagens[i].tipo, E3); if (!t) return; if (morto) return t.dispose(); lixo.push(t); await naVez(() => { if (opcoes.aquecer) opcoes.aquecer(t); tex[i] = t; veste(i); }); }]),
      ...arqs.flatMap((a, i) => a && et(a) === E3 && !bufs[i] ? [[a.o ?? 0, () => arquivo(i, E3)]] : [])].sort((a, b) => a[0] - b[0]);
    let k = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (k < T.length && !morto) await T[k++][1](); }));
    // as malhas são montadas uma por quadro, escondidas, e reveladas juntas
    if (L2.length && !morto) {
      const entra = { value: opcoes.semEsmaecer ? 1 : 0 }, novos = [], tmp = {};
      for (const L of L2) await naVez(() => { const E = montar(L, entra), id = E.m.userData.material; E.m.visible = false; E.espera = true; if (tmp[id]) { E.m.material.dispose(); E.m.material = tmp[id]; } else tmp[id] = E.m.material; feitos.add(L); malha(E); novos.push(E); });
      if (morto) return grupo; esquadrias(); camadasVisiveis(); for (const E of novos) { E.espera = false; E.m.visible = true; } if (fiosDe) fiosDe.visible = true; if (E3 === 3 && junta) refaz(); else for (const E of novos) { malha(E); if (E.par) malha(E.par); } fantasma();   /* o miolo da árvore escondida ficava: uma bola lisa solta no ar */ if (E3 === 3) opcoes.aoEtapa && opcoes.aoEtapa(3); invalidar();
      if (!entra.value) { const t0 = performance.now(); do { await quadro(); entra.value = Math.min(1, .02 + (performance.now() - t0) / 500); invalidar(); } while (entra.value < 1 && !morto); }
      // o provisório só começa a sair quando o fundo já está inteiro na frente dele: não abre buraco
      if (E3 === 2 && prov && !opcoes.semEsmaecer) { const t0 = performance.now(); do { await quadro(); provE.value = Math.max(0, 1 - (performance.now() - t0) / 400); invalidar(); } while (provE.value > 0 && !morto); } if (E3 === 2) tiraProv();
      for (const { m } of novos) m.material = material(m.userData.material); for (const id in tmp) tmp[id].dispose();
    }
    if (!morto) { for (const i in bufs) if (et(arqs[i]) === E3 || et(arqs[i]) === 1) bufs[i] = 1; if (E3 === 2) opcoes.aoEtapa && opcoes.aoEtapa(2); invalidar(); } return grupo;
  }
  // a rua de 23/10 (etapa 3)
  let voo3 = null; const tem3 = porEtapas && [...grupos.values()].some(L => et(L[0]) === 3);
  function pedeVoo() { if (tem3 && !voo3) { voo3 = resto(3); voo3.catch(() => { voo3 = null; }); } for (const r of regs) r.api?.estado('voo'); return voo3; }
  if (estado === 'voo') pedeVoo();
  if (!porEtapas) for (const i in bufs) bufs[i] = 1;                      // os bytes já viraram malha: solta a memória
  let pronto = porEtapas ? resto() : Promise.resolve(grupo); pronto.catch(() => {});
  grupo.userData = { api, manifesto: man, get bytes() { return lidos[1] + lidos[2]; } };
  return grupo;
}

/* ---------- o encaixe no visor (js/modelo3d/modulos.js) ---------- */
export { abrirModulo as abrir };
async function abrirModulo(ctx) {
  const { THREE } = ctx, des = new THREE.Vector3(...ctx.def.desloc); let aoVir = () => {};
  const [g] = await Promise.all([carregarEntorno(THREE, new URL('entorno-real/', ctx.dados).href, {
      desloc: des, etapas: true, semProvisorio: true /* o chão do visor já está ali: o provisório, grosso, passava por cima da pista até o fundo chegar */, estado: 'projeto', leve: !ctx.alta, juntar: true, detalheChao: ctx.alta ? 1 : .8, sombras: true, anisotropia: ctx.alta ? 8 : 4,
      mascara: { uniforms: { mEsc: ctx.MASCARA.mEsc, cEsc: ctx.MASCARA.cEsc, mEnt: ctx.MASCARA.mEnt, cEnt: ctx.MASCARA.cEnt }, glsl: ctx.MASC_GLSL },
      luzFoto: 1 / ctx.renderer.toneMappingExposure, folhagem: { ganho: 1.55, sat: .78 },          // a luz que veio na foto não passa pelo sol daqui: compensa a exposição do visor
      pneu: [des.x - 3.2, des.z - .5, 17, 0],               // rasto de pneu: do portão de veículos da escola para dentro do pátio (x, z, comprimento)
      casas: ctx.casas, rua: ctx.rua && ((x, z) => ctx.rua(x + des.x, -(z + des.z))),       // sem foto: fachada desenhada (casas.js)
      noProjeto: ctx.noProjeto && ((x, z) => ctx.noProjeto(x + des.x, z + des.z)),   // onde há piso de projeto, a folha da mata medida não entra
      camadas: ['edificacoes', 'muros', 'terreno', 'terreno_escola', 'corte_projeto', 'fundo', 'mata', 'arvores_lote', 'arvores', 'fundo_arvores', 'postes', 'fios'].concat(['fundo_mata']),
      invalidar: () => ctx.invalidar(2), regiaoPerto: 700, regiaoLonge: 1100, aoEtapa: e => { if (e === 'regiao') aoVir(); ctx.invalidarSombra(); ctx.invalidar(3); }, aquecer: t => ctx.renderer.initTexture(t),
    }), ctx.modeloPronto()]);                                     // baixa enquanto a avenida termina; entra depois: o terreno e as casas que ele troca já têm de estar na cena
  g.position.copy(des); ctx.por('med', g); g.updateMatrixWorld(true);
  const api = g.userData.api; let volta = cobre(g, ctx, des), solto = false; api.noCaminho(false);
  // o chão, a mata e as casas SUPOSTOS do pacote saem: ruas, lotes, casas e copas dos arredores são da peça cidade.js, no mesmo relevo. O estimado (quintal, telheiros, rua leste, eucaliptos) fica
  api.esconder(SUPOSTOS); api.detalhe(ctx.camera, 0);
  // o muro azul, as pinturas e o portão que o projeto demole: a escola (escola.js) diz se o dia dela é de antes da demolição. Sem ela, não aparecem
  const med = ctx.grupo.med.userData, antes = sim => { api.esconder(['ES-MURO2', 'ES-MURO2-OCULTO', 'ES-PORTAO-EE'], !sim); ctx.invalidarSombra(); ctx.invalidar(3); };
  med.antesDaObra = antes; antes(!!med.escolaAntes);
  // parte do chão medido só chega na segunda etapa: a planta dele é refeita, senão o terreno do modelo fica por cima (a cunha laranja atrás da escola)
  aoVir = () => { if (solto) return; abreCorrego(g, ctx, des); volta(); volta = cobre(g, ctx, des); ctx.invalidarSombra(); ctx.invalidar(3); }; api.tudoPronto.then(() => { aoVir(); if (!solto && ctx.def.fundo) ctx.fundoReal(true); }, () => {});
  /* VÃOS com moldura de verdade, onde a parede se vê da calçada e a foto só dá uma mancha. Posição e tamanho saíram da própria parede
     retificada; o desenho (folha, quadro, peitoril) é o comum, sem nada que a imagem não sugira. Origem = canto de baixo da parede,
     u = para a direita de quem olha. Vão: [tipo, u, v, largura, altura] */
  const VAOS = [{ o: [-59.468, 6.38, 63.987], u: [-.9359, -.35227], cor: 0xd9c3c1, madeira: 0x6b4a33, lista: [['porta', .66, 1.24, 1.24, 1.76], ['janela', 2.62, 1.72, 2.40, 1.18]] }];
  const vaos = (() => {
    const P = [], N = [], C = [], c = new THREE.Color();
    for (const w of VAOS) { const [ux, uz] = w.u, nx = -uz, nz = ux, ex = (cor, k, u, v, L, H, f0, f1) => { c.set(cor).multiplyScalar(k); const pt = (a, b, e) => [w.o[0] + ux * a + nx * e, w.o[1] + b, w.o[2] + uz * a + nz * e], q = (A, B, D, E, n) => { for (const t of [A, B, D, A, D, E]) { P.push(...t); N.push(...n); C.push(c.r, c.g, c.b); } }, a = u + L, b = v + H;
        q(pt(u, v, f1), pt(a, v, f1), pt(a, b, f1), pt(u, b, f1), [nx, 0, nz]); q(pt(u, b, f1), pt(a, b, f1), pt(a, b, f0), pt(u, b, f0), [0, 1, 0]); q(pt(u, v, f0), pt(a, v, f0), pt(a, v, f1), pt(u, v, f1), [0, -1, 0]); q(pt(u, v, f0), pt(u, v, f1), pt(u, b, f1), pt(u, b, f0), [-ux, 0, -uz]); q(pt(a, v, f1), pt(a, v, f0), pt(a, b, f0), pt(a, b, f1), [ux, 0, uz]); };
      for (const [tipo, u, v, L, H] of w.lista) { const j = tipo === 'janela', m = w.madeira, fl = j ? L * .27 : 0, a = u + fl, l = L - 2 * fl, e = .07;
        ex(0x14110f, 1, a, v, l, H, 0, .012);                                                                             // o escuro de dentro
        ex(m, 1.1, a - e, v, e, H + e, 0, .06); ex(m, 1.1, a + l, v, e, H + e, 0, .06); ex(m, 1.1, a, v + H, l, e, 0, .06);  // quadro
        if (j) { ex(m, .9, a + l / 2 - .02, v, .04, H, 0, .035); ex(w.cor, 1, a - .12, v - .08, l + .24, .08, 0, .13);     // montante e peitoril
          for (const x of [u, a + l + e]) { ex(m, .8, x, v, fl - e, H, 0, .035); for (let k = 0; k < 7; k++) ex(m, 1.05, x + .06, v + .07 + k * (H - .1) / 7, fl - e - .12, (H - .1) / 7 - .035, .035, .05); } }   // folha aberta, de réguas
        else { ex(m, .8, a, v, l * .52, H, 0, .03); for (let k = 0; k < 3; k++) ex(m, 1., a + .08, v + .10 + k * (H - .1) / 3, l * .52 - .16, (H - .1) / 3 - .10, .03, .045); ex(0x8d877d, 1, a - .1, v - .10, l + .2, .10, 0, .22); } } }   // meia folha e soleira
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const m = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide })); m.name = 'vaos'; m.receiveShadow = true; m.raycast = () => {}; const v = () => { m.visible = !api.semFoto; ctx.invalidar(2); }; v(); api.tudoPronto.then(v, v); g.add(m); return m;   // sem foto a fachada é desenhada pelo casas.js, com os vãos dele
  })();
  /* capim: o do visor nasce no terreno do modelo, que aqui não existe; o daqui nasce no verde do próprio chão medido */
  const capim = await import(new URL('./capim.js' + ctx.versao, import.meta.url).href).catch(() => null), soltaTufos = capim?.afasta(ctx, (x, y, z) => { const c = volta.chao(x, z); return c; }); let mato = null;
  const daEscola = (x, z) => { const i = ctx.MASCARA.mEsc.value.image, c = ctx.MASCARA.cEsc.value, u = (x - c.x) / c.z, v = (c.y - z) / c.w; return i.width > 1 && u > 0 && v > 0 && u < 1 && v < 1 && i.data[Math.floor(v * i.height) * i.width + Math.floor(u * i.width)] > 127; };
  if (capim) api.tudoPronto.then(() => { if (solto) return; const L = api.pontosDeCapim(capim.mancha); mato = capim.criar({ THREE, alta: ctx.alta, invalidar: ctx.invalidar }, L, { emissao: .45, vale: k => !daEscola(L[k * 7], L[k * 7 + 2]) }); mato.grupo.position.copy(des).negate(); mato.grupo.updateMatrix(); g.add(mato.grupo); g.updateMatrixWorld(true); api.capim = mato; ctx.invalidar(3); }, () => {});
  let escAntes = null;
  return {
    passo() { if (capim) { capim.passo(ctx); if (mato) { mato.passo(ctx.camera); if (ctx.MASCARA.mEsc.value !== escAntes) { escAntes = ctx.MASCARA.mEsc.value; mato.refaz(); } } } const mudou = api.detalhe(ctx.camera); if (api.chegou) api.chegou(ctx.camera); if (api.aproxima) { api.aproxima(ctx.camera); api.aproximaRegioes(ctx.camera); } return !!mudou; },
    tocar(raio, camera, tela) { const h = api.tocar(raio, camera, tela); return h && { ...h, info: h.info || ficha(api.elementos[h.el]) }; },
    descartar() { solto = true; g.getObjectByName('corrego/aterro')?.userData.solta(); ctx.fundoReal?.(false); soltaTufos?.(); mato?.dispor(); vaos.removeFromParent(); vaos.geometry.dispose(); vaos.material.dispose(); delete med.antesDaObra; volta(); api.dispor(); },
  };
}
/* O CÓRREGO. O voo de 23/10 viu o mato em cima dele: o chão medido passa 1,3 a 3,5 m acima da água do projeto (−0,74 m) e a
   escondia inteira. Só na faixa da água o chão medido desce, em talude até a cota dele; adiante fica como foi medido. A
   divergência está em ferramentas/modelo3d-escola-entorno.md. */
const TALUDE = .62, FAIXA = 7, vizinho = (pj, n, w) => [n - 1, n + 1, n - w, n + w].some(o => !pj[o]);
function abreCorrego(g, ctx, des) {
  const { THREE } = ctx, W = [], v = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
  ctx.scene.traverse(o => { if (!o.isMesh || o.material.name !== 'agua') return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; o.updateWorldMatrix(true, false);
    for (let i = 0; i < n; i += 3) { const [a, b, c] = [v, u, w].map((q, k) => q.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld)); const m = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .8)); for (let j = 0; j <= m; j++) for (let k = 0; k <= m - j; k++) { const s = j / m, t = k / m; W.push([a.x + (b.x - a.x) * s + (c.x - a.x) * t, a.z + (b.z - a.z) * s + (c.z - a.z) * t, a.y + (b.y - a.y) * s + (c.y - a.y) * t]); } } });
  if (!W.length) return;
  // a parte coberta: a água que corre por baixo da laje do bueiro celular do projeto (q[3])
  const laje = []; ctx.scene.traverse(o => { if (!o.isMesh || !/Bueiro celular/.test(o.userData.info?.t || '')) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; o.updateWorldMatrix(true, false); for (let i = 0; i < n; i += 3) { const [a, b, c] = [v, u, w].map((q, k) => q.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld)), d = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x), nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y), nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); if (Math.abs(d) > .05 && Math.abs(d) > 4 * Math.hypot(nx, nz)) laje.push([a.x, a.z, b.x, b.z, c.x, c.z, d, Math.min(a.y, b.y, c.y)]); } });
  for (const q of W) q[3] = laje.reduce((topo, [ax, az, bx, bz, cx, cz, d, y]) => { if (y < q[2] + .8) return topo; const s = ((q[0] - ax) * (cz - az) - (q[1] - az) * (cx - ax)) / d, t = ((bx - ax) * (q[1] - az) - (bz - az) * (q[0] - ax)) / d; return s >= -.01 && t >= -.01 && s + t <= 1.01 ? Math.max(topo || -1e9, y) : topo; }, 0);   // cota de cima da laje, ou 0
  // terra sob a boca do bueiro: entre a parede dele e o chão medido sobra uma fresta por onde se via o céu
  const cob = W.filter(q => q[3]); if (cob.length && !g.getObjectByName('corrego/terra')) { const lim = k => { let a = 1e9, b = -1e9; for (const q of cob) { if (q[k] < a) a = q[k]; if (q[k] > b) b = q[k]; } return [a - 14, b + 14]; }, [x0, x1] = lim(0), [z0, z1] = lim(1), y = W.reduce((m, q) => Math.min(m, q[2]), 1e9) - .4;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 1 })); t.name = 'corrego/terra'; t.position.set((x0 + x1) / 2 - des.x, y - des.y, (z0 + z1) / 2 - des.z); t.raycast = () => {}; g.add(t);
    /* o aterro sobre a laje, da viga da boca até a calçada do projeto: ali o levantamento só tinha retalhos, e entre a viga e a calçada
       ficava uma fresta preta. Encosta na laje e na calçada, que são do projeto; ele mesmo é ilustrativo */
    if (ctx.noProjeto && ctx.gz) { const e = .4, nx = Math.ceil((x1 - x0) / e), nz = Math.ceil((z1 - z0) / e), Y = new Float32Array((nx + 1) * (nz + 1)).fill(NaN), pj = new Uint8Array(Y.length), fora = new Uint8Array(Y.length), PO = [], IX = [], beira = new Map();   // o nó de fora encosta na borda da laje: sem isso a beira era um serrote
      const cs = new Map(), aberta = W.filter(q => !q[3]); for (const q of cob) { const k = Math.floor(q[0]) + '|' + Math.floor(q[1]); (cs.get(k) || cs.set(k, []).get(k)).push(q); }
      for (let j = 0, n = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, n++) { const x = x0 + i * e, z = z0 + j * e; let m = .8, t = 0, w = null; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cs.get(Math.floor(x) + a + '|' + (Math.floor(z) + b)) || []) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < m) { m = d; t = q[3]; w = q; } }
        // atrás das alas, até 6 m da laje, o reaterro segue logo abaixo do chão medido: ele tem furos ali, por onde se via o céu
        if (!t) { let d = 6, h = 0; for (const q of cob) { const k = Math.hypot(q[0] - x, q[1] - z); if (k < d) { d = k; h = q[3]; } } if (h && !aberta.some(q => Math.hypot(q[0] - x, q[1] - z) < .5)) { fora[n] = 1; if (ctx.noProjeto(x, z)) { pj[n] = 1; Y[n] = ctx.gz(x, -z) + (ctx.piso(x, -z) ? -.05 : .10); } else Y[n] = h - .02 - .06 * d; } continue; }
        if (m > .2) beira.set(n, w); const c = ctx.noProjeto(x, z) ? ctx.gz(x, -z) + (ctx.piso(x, -z) ? -.05 : .10) : 0; pj[n] = c > t ? 1 : 0; Y[n] = pj[n] ? c : t + .06; }
      const Z = Y.slice(); for (let k = 0; k < 9; k++) for (let j = 1, w = nx + 1; j < nz; j++) for (let i = 1; i < nx; i++) { const n = j * w + i; if (Number.isNaN(Y[n]) || pj[n] || fora[n]) continue; let s = 0, c = 0; for (const o of [n - 1, n + 1, n - w, n + w]) if (!Number.isNaN(Z[o])) { s += Z[o]; c++; } if (c) Z[n] = Math.max(Y[n], s / c); }
      for (let n = 0; n < Z.length; n++) if (Y[n] === Y[n] && !pj[n] && !fora[n]) { const x = x0 + n % (nx + 1) * e, z = z0 + (n / (nx + 1) | 0) * e; if (!ctx.noProjeto(x, z)) Z[n] = Math.max(Z[n], Math.min(ctx.gz(x, -z) + .05, Z[n] + .5)); }   // e por cima do talude do modelo, que furava o mato
      for (let n = 0; n < Z.length; n++) PO.push(x0 + n % (nx + 1) * e - des.x, (Number.isNaN(Z[n]) ? 0 : Z[n]) - des.y, z0 + (n / (nx + 1) | 0) * e - des.z);
      for (let j = 0, w = nx + 1; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * w + i, q = [a, a + 1, a + w, a + w + 1]; if (q.some(n => Number.isNaN(Z[n])) || q.every(n => pj[n] && !vizinho(pj, n, w))) continue; IX.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
      for (const [n, q] of beira) { PO[n * 3] = q[0] - des.x; PO[n * 3 + 2] = q[1] - des.z; }
      if (IX.length) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(PO, 3)); G.setIndex(IX); G.computeVertexNormals(); const L = 256, cv = document.createElement('canvas'), k = cv.getContext('2d'), r = sorte(77), UV = [], CO = []; cv.width = cv.height = L; k.fillStyle = '#6d6248'; k.fillRect(0, 0, L, L);
        for (let i = 0; i < 260; i++) { k.fillStyle = `hsla(${32 + r() * 14} ${22 + r() * 12}% ${26 + r() * 22}% / .35)`; k.beginPath(); k.ellipse(r() * L, r() * L, 3 + r() * 13, 2 + r() * 8, r() * 3, 0, 7); k.fill(); }
        for (let i = 0; i < 5200; i++) { const x = r() * L, y = r() * L, q = r(); k.strokeStyle = q < .8 ? `hsl(${74 + r() * 24} ${26 + r() * 18}% ${17 + r() * 24}%)` : `hsl(${44 + r() * 10} 34% ${42 + r() * 18}%)`; k.lineWidth = .8 + r() * .8; k.beginPath(); k.moveTo(x, y); k.lineTo(x + r() * 9 - 4.5, y - 2 - r() * 7); k.stroke(); }   // terra com mato ralo
        for (let i = 0; i < PO.length; i += 3) { UV.push((PO[i] + PO[i + 1] * .6) / 1.7, (PO[i + 2] - PO[i + 1] * .8) / 1.7); const f = .56 + .34 * (.5 + .25 * Math.sin(PO[i] * 1.3 + PO[i + 2] * .7) + .25 * Math.sin(PO[i + 2] * 2.1 - PO[i] * .6)); CO.push(f, f, f * .97); }
        G.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
        const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: tx, vertexColors: true, roughness: 1 })); m.userData.solta = () => { G.dispose(); m.material.dispose(); tx.dispose(); }; m.name = 'corrego/aterro'; m.receiveShadow = true; m.raycast = () => {}; g.add(m); } } }
  const casa = new Map(), K = (x, z) => Math.floor(x / FAIXA) + '|' + Math.floor(z / FAIXA); for (const q of W) { const k = K(q[0], q[1]); (casa.get(k) || casa.set(k, []).get(k)).push(q); }
  g.traverse(o => { if (!o.userData.tampa || o.geometry.userData.corrego) return; o.geometry.userData.corrego = true; const P = o.geometry.attributes.position, perto = i => { const x = P.getX(i) + des.x, z = P.getZ(i) + des.z, X = Math.floor(x / FAIXA), Z = Math.floor(z / FAIXA); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of casa.get(X + a + '|' + (Z + b)) || []) if (Math.hypot(p[0] - x, p[1] - z) < 14 && P.getY(i) + des.y < p[2] + 2.6) return true; return false; };
    for (const L of [...o.userData.rg, o.userData.borda]) { let n = 0; for (let i = 0; i < L.length; i += 3) if (!perto(L[i]) && !perto(L[i + 1]) && !perto(L[i + 2])) { L[n++] = L[i]; L[n++] = L[i + 1]; L[n++] = L[i + 2]; } L.length = n; } g.userData.api.redesenha?.(); });   // o chão grosso de espera também passava por dentro dela
  // casa medida na beira: o chão junto da parede fica na cota medida. Rebaixado com o talude, ele a deixava no ar, com o céu por baixo
  const paredes = new Map(); g.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.userData.todos || o.userData.tampa || !o.visible || [].concat(o.material)[0].alphaTest > 0) return; const P = o.geometry.attributes.position, I = o.userData.todos, C = new Set(o.userData.chao || []); o.updateMatrix();
    for (let i = 0; i < I.length; i += 3) { if (C.has(I[i])) continue; v.fromBufferAttribute(P, I[i]).applyMatrix4(o.matrix).add(des); if (!casa.has(K(v.x, v.z)) && !casa.has(K(v.x + FAIXA, v.z)) && !casa.has(K(v.x - FAIXA, v.z)) && !casa.has(K(v.x, v.z + FAIXA)) && !casa.has(K(v.x, v.z - FAIXA))) continue; u.fromBufferAttribute(P, I[i + 1]).applyMatrix4(o.matrix).add(des); w.fromBufferAttribute(P, I[i + 2]).applyMatrix4(o.matrix).add(des);
      for (const [a, b] of [[v, u], [u, w], [w, v]]) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / .6); if (l < .6 || l > 30 || Math.abs(a.y - b.y) > .4 * l) continue; for (let k = 0; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n, y = a.y + (b.y - a.y) * k / n, c = Math.floor(x) + '|' + Math.floor(z), h = paredes.get(c); if (h === undefined || y < h) paredes.set(c, y); } } } });
  const temParede = (x, y, z) => { const X = Math.floor(x), Z = Math.floor(z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const h = paredes.get(X + a + '|' + (Z + b)); if (h !== undefined && Math.abs(h - y) < 1.6) return true; } return false; };
  g.traverse(o => { if (!o.isMesh || !o.userData.chao || o.geometry.userData.corrego) return; o.geometry.userData.corrego = true; o.updateMatrix(); const P = o.geometry.attributes.position, q = o.scale.y, feitos = new Set(); let mudou = false;
    for (const i of o.userData.chao) { if (feitos.has(i)) continue; feitos.add(i); v.fromBufferAttribute(P, i).applyMatrix4(o.matrix).add(des); let m = FAIXA, y = 0, coberta = false, ms = FAIXA, ys = 0; const X = Math.floor(v.x / FAIXA), Z = Math.floor(v.z / FAIXA);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of casa.get(X + a + '|' + (Z + b)) || []) { const d = Math.hypot(p[0] - v.x, p[1] - v.z); if (d < m) { m = d; y = p[2]; coberta = p[3]; } if (!p[3] && d < ms) { ms = d; ys = p[2]; } }
      if (m >= FAIXA || m > .9 && temParede(v.x, v.y, v.z)) continue;
      if (coberta) { const topo = coberta + .3; if (m < 1.2 && v.y < topo) { P.setY(i, (topo - des.y - o.position.y) / q); mudou = true; } else if (m >= 1.2 && ms < FAIXA) { const a = ys + .03 + (ms - .8) * TALUDE * (1 + (ms / FAIXA) ** 2); if (a < v.y) { P.setY(i, (a - des.y - o.position.y) / q); mudou = true; } } continue; }   // sobre a galeria ele assenta na laje, e ao lado fica na altura medida: rebaixado, abria um vão preto sob a calçada. Só junto da boca ele acompanha o talude da água aberta: parado, virava um paredão com um furo do lado
      const alvo = m < .8 ? y - .5 : y + .03 + (m - .8) * TALUDE * (1 + (m / FAIXA) ** 2); if (alvo < v.y) { P.setY(i, (alvo - des.y - o.position.y) / q); mudou = true; } }
    // baixar os cantos não basta: o triângulo comprido, com os cantos fora da água, atravessava a galeria de lado a lado. O que ainda passa por dentro da seção do bueiro (da água até a laje) sai
    const T = o.userData.todos || o.userData.chao, V = o.geometry.index?.array, cor = o.userData.chao, fura = new Set(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const dentro = (x, y, z) => { const X = Math.floor(x / FAIXA), Z = Math.floor(z / FAIXA); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of casa.get(X + a + '|' + (Z + b)) || []) if (p[3] && Math.abs(p[0] - x) < .55 && Math.abs(p[1] - z) < .55 && y > p[2] + .04 && y < p[3] + 1) return true; return false; };
    for (let i = 0; i < cor.length; i += 3) { [A, B, C].forEach((q, k) => q.fromBufferAttribute(P, cor[i + k]).applyMatrix4(o.matrix).add(des)); const lado = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)), X = Math.floor(A.x / FAIXA), Z = Math.floor(A.z / FAIXA), alc = Math.ceil(lado / FAIXA) + 1; let ha = false; for (let a = -alc; a <= alc && !ha; a++) for (let b = -alc; b <= alc; b++) if (casa.has(X + a + '|' + (Z + b))) { ha = true; break; } if (!ha) continue;
      const m = Math.min(24, Math.max(2, Math.ceil(lado / .7))); busca: for (let j = 0; j <= m; j++) for (let k = 0; k <= m - j; k++) { const s = j / m, t = k / m, r = 1 - s - t; if (dentro(A.x * r + B.x * s + C.x * t, A.y * r + B.y * s + C.y * t, A.z * r + B.z * s + C.z * t)) { fura.add(cor[i] + '|' + cor[i + 1] + '|' + cor[i + 2]); break busca; } } }
    if (fura.size) for (const L of new Set([T, V, cor])) if (L) { for (let i = 0; i < L.length; i += 3) if (fura.has(L[i] + '|' + L[i + 1] + '|' + L[i + 2])) L[i + 1] = L[i + 2] = L[i]; } if (fura.size) o.geometry.index.needsUpdate = true;
    if (mudou) { P.needsUpdate = true; o.geometry.computeBoundingSphere(); } });
}
const SUPOSTOS = [];
  // planta do chão medido, em quadros de 0,5 m: onde ele existe, saem o terreno, as casas de OSM, a vegetação sorteada e os arbustos do modelo
function cobre(g, ctx, des) {
  const { THREE, GRP } = { ...ctx, GRP: ctx.grupo };
    const L = .5, x0 = -420, z1 = 420, W = 1680, H = 2240, a = new Uint8Array(W * H), b = new Uint8Array(W * H), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let saia = () => {}; const M0 = a, fichasDe = o => { while (o && !o.userData.api) o = o.parent; return (o || g).userData.api.manifesto.elementos; };   // cada região conta os elementos do zero
    g.traverse(o => { if (!o.isMesh || !o.geometry.index) return; const P = o.geometry.attributes.position; o.updateMatrix(); const el = o.geometry.attributes.aEl, E = fichasDe(o), vale = I => el ? I.filter((_, i) => !SUPOSTOS.includes((E[el.getX(I[i - i % 3])] || {}).id)) : I;
      for (const [I, a] of [[o.userData.chao, null], [o.userData.fundo, b]]) if (I) pinta(P, a ? vale(I) : I, o.matrix, a || M0); });
    function pinta(P, I, matriz, a) { for (let i = 0; i < I.length; i += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I[i + k]).applyMatrix4(matriz); const [A, B, C] = v.map(p => [(p.x - x0) / L, (z1 - p.z) / L]), d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(d) < 1e-6) continue;
        for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)); y <= Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1]) - .5)); y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)); x <= Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - .5)); x++) { const px = x + .5, py = y + .5, s = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / d, t = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / d; if (s >= 0 && t >= 0 && s + t <= 1) a[y * W + x] = 255; } } }
    for (let i = 0; i < b.length; i++) b[i] |= a[i];                              // o fundo distante tira o terreno do modelo, mas não as casas e árvores dele
    const tex = new THREE.DataTexture(b, W, H, THREE.RedFormat, THREE.UnsignedByteType); tex.unpackAlignment = 1; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const tem = (x, z) => { const i = Math.floor((x - des.x - x0) / L), j = Math.floor((z1 - (z - des.z)) / L); return i >= 0 && j >= 0 && i < W && j < H && a[j * W + i] > 0; };
    // a saia do chão: onde duas peças medidas se encontram em cotas diferentes, o degrau ficava aberto e aparecia o terreno claro lá embaixo. A borda solta de cada peça desce 0,9 m, em terra
    { const PO = [], NO = [], ab = new THREE.Vector3(), ac = new THREE.Vector3(), c = p => Math.round(p.x * 100) + ',' + Math.round(p.y * 100) + ',' + Math.round(p.z * 100), so = new Map();
      g.traverse(o => { const I = o.isMesh && !o.userData.tampa && o.userData.chao; if (!I) return; const P = o.geometry.attributes.position; o.updateMatrix(); const k = new Map(), pt = i => { let q = k.get(i); if (!q) { const p = new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrix); k.set(i, q = [p, c(p)]); } return q; };
        for (let i = 0; i < I.length; i += 3) { const [p, q, r] = [0, 1, 2].map(j => pt(I[i + j])[0]), deitado = ab.subVectors(q, p).cross(ac.subVectors(r, p)).normalize().y ** 2 > .4;   // muro e talude em pé não têm saia
        for (let j = 0; j < 3; j++) { const A = pt(I[i + j]), B = pt(I[i + (j + 1) % 3]); if (A[1] === B[1]) continue; const d = A[1] < B[1] ? A[1] + '|' + B[1] : B[1] + '|' + A[1], q = so.get(d); so.set(d, q === undefined && deitado ? [A[0], B[0], pt(I[i + (j + 2) % 3])[0]] : null); } } });
      for (const q of so.values()) { if (!q) continue; const l = Math.hypot(q[1].x - q[0].x, q[1].z - q[0].z); if (l < .05) continue; const mx = (q[0].x + q[1].x) / 2 + des.x, mz = (q[0].z + q[1].z) / 2 + des.z; let rua = false; for (let i = 0; i < 16 && !rua; i++) rua = ctx.noProjeto(mx + Math.cos(i * .785) * (i < 8 ? 14 : 32), mz + Math.sin(i * .785) * (i < 8 ? 14 : 32)); if (!rua) continue;   // só à vista de quem está na avenida
        let nx = -(q[1].z - q[0].z) / l, nz = (q[1].x - q[0].x) / l; if ((q[2].x - q[0].x) * nx + (q[2].z - q[0].z) * nz < 0) { nx = -nx; nz = -nz; } const [A, B] = q.map(p => ({ x: p.x + nx * .07, y: p.y - .01, z: p.z + nz * .07 }));   // recuada para dentro da peça: o muro que já fecha o degrau fica na frente
        const ex = (B.x - A.x) / l * .03, ez = (B.z - A.z) / l * .03, a = [A.x - ex, A.y, A.z - ez], b = [B.x + ex, B.y, B.z + ez], a1 = [a[0], A.y - .9, a[2]]; PO.push(...a, ...a1, ...b, ...b, ...a1, b[0], B.y - .9, b[2]); for (let i = 0; i < 6; i++) NO.push(0, 1, 0); }
      if (PO.length) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(PO, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ color: 0x5d5340, roughness: 1, side: THREE.DoubleSide })); m.name = 'chao/saia'; m.material.onBeforeCompile = sh => { Object.assign(sh.uniforms, ctx.MASCARA); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSaia;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSaia = (modelMatrix * vec4(position, 1.)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSaia;' + ctx.MASC_GLSL).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (temChao(mEsc, cEsc, vSaia)) discard;'); }; m.material.customProgramCacheKey = () => 'saia';   // dentro da cava da escola não há saia: ela tapava a equipe
         m.receiveShadow = true; m.raycast = () => {}; g.add(m); saia = () => { m.removeFromParent(); G.dispose(); m.material.dispose(); }; } }
    const R = g.userData.api.regioes, tudo = !!ctx.def.fundo && R.length > 0 && R.every(r => r.pronta);   // com o levantamento inteiro na cena, nenhuma casa simplificada do modelo fica
    const desfaz = [saia, ctx.mascara('Ent', tex, [x0 + des.x, z1 + des.z, W * L, H * L]), () => tex.dispose()];
    desfaz.push(ctx.semInstancias(['edi', 'ent', 'ilus'], tem), ...(tudo ? [ctx.semInstancias(['edi'], () => true)] : []));
    // casas do OSM (provisórias): sai a que tem chão medido embaixo e a que divide o lugar com uma casa medida (senão as duas aparecem encaixadas). A conta é pela área do
    // telhado e é da casa inteira: corpo e esquadrias, que são malhas diferentes, saem juntos
    {
      const c = new Uint8Array(W * H); g.traverse(o => { const els = fichasDe(o), E = o.isMesh && o.geometry.index && o.geometry.attributes.aEl; if (!E || o.userData.fantasma) return; const I = o.geometry.index.array, n = Math.min(I.length, o.geometry.drawRange.count), L = []; for (let i = 0; i < n; i += 3) if (els[E.getX(I[i])]?.tipo === 'edificacao') L.push(I[i], I[i + 1], I[i + 2]); if (L.length) pinta(o.geometry.attributes.position, L, o.matrix, c); });
      const casa = (x, z) => { const i = Math.floor((x - des.x - x0) / L), j = Math.floor((z1 - (z - des.z)) / L); return i >= 0 && j >= 0 && i < W && j < H && c[j * W + i] > 0; };
      const M = [], q = new Map(); GRP.edi?.traverse(o => { if (o.isMesh && o.userData.faceB) M.push(o); });
      for (const o of M) { const P = o.geometry.attributes.position.array, F = o.userData.faceB; for (let f = 0, i = 0; f < F.length; f++, i += 9) { const ux = P[i + 3] - P[i], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vz = P[i + 8] - P[i + 2], A = Math.abs(ux * vz - uz * vx) / 2; if (A < .3) continue;
        const s = q.get(F[f]) || q.set(F[f], [0, 0, 0]).get(F[f]), n = Math.min(400, Math.ceil(A / 3)); for (let k = 0; k < n; k++) { let a = (k * .7548777 + .37) % 1, b = (k * .5698403 + .61) % 1; if (a + b > 1) { a = 1 - a; b = 1 - b; } const x = P[i] + ux * a + vx * b, z = P[i + 2] + uz * a + vz * b, d = casa(x, z); s[0] += A / n; if (d) s[2] += A / n; if (d || tem(x, z)) s[1] += A / n; } } }
      for (const o of M) { const P = o.geometry.attributes.position, F = o.userData.faceB, copia = P.array.slice(); let n = 0; for (let f = 0; f < F.length; f++) { const s = q.get(F[f]); if (tudo || s && (s[1] > s[0] * .35 || s[2] > s[0] * .1)) { n++; for (let k = 3; k < 9; k++) P.array[f * 9 + k] = P.array[f * 9 + k % 3]; } } if (n) { P.needsUpdate = true; desfaz.push(() => { P.array.set(copia); P.needsUpdate = true; }); } }
    }
    // a parede de solo que fecha a borda do modelo (laranja) sobra no meio do chão medido: sai onde ele existe
    GRP.ter?.traverse(o => {
      if (!o.isMesh || o.userData.stype || !/Solo natural/.test(o.userData.info?.t || '')) return; const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, S = []; o.updateWorldMatrix(true, false); const w = new THREE.Vector3(); let saiu = false;
      for (let i = 0; i < n; i += 3) { let q = 0; const k = [0, 1, 2].map(j => I ? I.getX(i + j) : i + j); for (const j of k) { w.fromBufferAttribute(P, j).applyMatrix4(o.matrixWorld); if (tem(w.x, w.z)) q++; } if (q < 2) S.push(...k); else saiu = true; }
      if (saiu) { g.setIndex(S); desfaz.push(() => g.setIndex(I)); }
    });
    return Object.assign(() => desfaz.forEach(f => f()), { chao: tem });
  }
  function ficha(e) {
    if (!e) return null; const s = { medido: 'medido nas fotos do voo', estimado: 'estimado', ilustrativo: 'ilustrativo', 'sem foto': 'sem foto', projeto: 'projeto' }[e.sit] || e.sit;
    const L = [['Situação', s]]; if (e.em) L.push(['Erro provável', String(e.em).replace('.', ',') + ' m']); if (e.h) L.push(['Altura', String(e.h).replace('.', ',') + ' m']);
    return { disc: 'Entorno medido', t: e.nome || e.id, rows: L, src: 'fotos do voo de 23/10/2026 · contorno: © colaboradores do OpenStreetMap (ODbL) e mapa digital da Prefeitura de São Paulo' };
  }

