/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* CAPIM do chão que é dos módulos (a escola e o entorno medido). Quem usa é o escola.js e o entorno-real.js.

   O visor tem os tufos dele (verde.js), e eles nascem na cota e no tipo do TERRENO DO MODELO. Onde um módulo
   troca esse chão, o tufo ficava no ar: em cima da laje, na jardineira, no concreto. Aqui:
   · afasta(ctx, testa)  tira esses tufos de onde testa(x, y, z) diz que o chão é outro;
   · criar(...)          planta os do módulo: touceira de lâminas de verdade (sem recorte), na cor do chão
     em que nasce, recebendo a mesma sombra dele. Só em volta da câmera e só com ela perto do chão: a lista
     de pontos é fixa, e o que se refaz, quando a câmera anda 5 m, é quais deles estão na placa. */
const RAIO = 26, donos = new Set(); let tufo = null, visto = -1;

/** tira os tufos do visor de onde o chão é do módulo; devolve quem desfaz */
export function afasta(ctx, testa) { const e = { ctx, testa }; donos.add(e); visto = -1; return () => { donos.delete(e); visto = -1; }; }
/** antes de cada quadro. Só trabalha quando o verde.js refez a lista dele (a câmera andou) */
export function passo(ctx) {
  if (!donos.size) return; if (!tufo || !tufo.parent) { tufo = null; ctx.grupo.pai?.traverse(o => { if (o.userData.tufo) tufo = o; }); if (!tufo) return; }
  const M = tufo.instanceMatrix, C = tufo.instanceColor, K = tufo.geometry.attributes.celI; if (M.version === visto) return;
  let n = 0; for (let i = 0; i < tufo.count; i++) { const x = M.array[i * 16 + 12], y = M.array[i * 16 + 13], z = M.array[i * 16 + 14]; let sai = false; for (const d of donos) if (d.testa(x, y, z)) { sai = true; break; } if (sai) continue;
    if (n !== i) { M.array.copyWithin(n * 16, i * 16, i * 16 + 16); if (C) C.array.copyWithin(n * 3, i * 3, i * 3 + 3); if (K) K.array.copyWithin(n * 2, i * 2, i * 2 + 2); } n++; }
  if (n !== tufo.count) { tufo.count = n; tufo.visible = n > 0; M.needsUpdate = true; if (C) C.needsUpdate = true; if (K) K.needsUpdate = true; } visto = M.version;
}

const sorteio = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* 1 m de altura; cada lâmina nasce no meio, abre e verga. uv.y = altura (0 no pé, 1 na ponta), uv.x = tom da lâmina */
function touceira(THREE, laminas, dobras) {
  const r = sorteio(laminas * 7 + dobras), P = [], N = [], U = [], I = [];
  for (let k = 0; k < laminas; k++) {
    const a = k * 2.39996 + r() * .7, h = .55 + .45 * r(), ab = (.12 + .55 * r()) * h, w = (dobras > 1 ? .034 : .075) * (.8 + .5 * r()), ca = Math.cos(a), sa = Math.sin(a), o = .05 + .10 * r(), t = r(), b = P.length / 3;
    for (let j = 0; j <= dobras; j++) { const v = j / dobras, d = o + ab * v * v, y = h * (v - .18 * v * v) - .04, l = w * (1 - v * v * .9); for (const s of j < dobras ? [-1, 1] : [0]) { P.push(ca * d - sa * s * l, y, sa * d + ca * s * l); N.push(ca * .35, 1, sa * .35); U.push(t, v); } }
    for (let j = 0; j < dobras; j++) { const p = b + j * 2; if (j < dobras - 1) I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); else I.push(p, p + 1, p + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** o ruído que junta as touceiras em manchas, o mesmo nos dois módulos */
export const mancha = (x, z) => { const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), j = Math.floor(z), f = v => v * v * (3 - 2 * v), u = f(x - i), w = f(z - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w; };

/* pontos: Float32Array de 7 em 7: x, y, z (mundo), altura (m), cor do chão (linear). ambiente: o trecho de shader da luz de sombra do dono */
export function criar({ THREE, alta, invalidar }, pontos, { ambiente = '', emissao = 0, vale = null } = {}) {
  const n = pontos.length / 7, MAX = alta ? 1500 : 900, PERTO = alta ? 12 : 8, grupo = new THREE.Group(); grupo.name = 'capim'; if (!n) return { grupo, passo() { }, refaz() { }, dispor() { } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: .8 }); mat.name = 'capim_modulo';
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLam;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLam = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLam;')
      // o pé é a cor do chão na sombra da própria moita; a ponta, a mesma cor um pouco mais clara, e uma lâmina ou outra é seca
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.42, 1.30, smoothstep(0., .8, vLam.y)) * (.80 + .42 * vLam.x); diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.4, .5, .1)) * vec3(1.45, 1.15, .62), step(.84, vLam.x) * vLam.y * .7);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${emissao.toFixed(3)};`);
    if (ambiente) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', ambiente);
  };
  mat.customProgramCacheKey = () => 'capim-mod' + ambiente.length + emissao;
  const G = [touceira(THREE, 13, 2), touceira(THREE, 8, 1)], ms = G.map((g, k) => { const m = new THREE.InstancedMesh(g, mat, MAX); m.name = 'capim' + k; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; m.count = 0; m.visible = false; m.raycast = () => { }; m.userData.noAO = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); grupo.add(m); return m; });
  // em casas de 8 m, para achar os de perto sem olhar todos
  const casas = new Map(), L = 8, ch = (i, j) => i * 4096 + j; for (let i = 0; i < n; i++) { const k = ch(Math.floor(pontos[i * 7] / L), Math.floor(pontos[i * 7 + 2] / L)); (casas.get(k) || casas.set(k, []).get(k)).push(i); }
  const o3 = new THREE.Object3D(), cor = new THREE.Color(); let ult = null;
  function refaz() {
    if (!ult) return; const [cx, cy, cz] = ult, S = [];
    for (let i = Math.floor((cx - RAIO) / L); i <= (cx + RAIO) / L; i++) for (let j = Math.floor((cz - RAIO) / L); j <= (cz + RAIO) / L; j++) for (const k of casas.get(ch(i, j)) || []) { const p = k * 7, d = Math.hypot(pontos[p] - cx, pontos[p + 1] - cy, pontos[p + 2] - cz); if (d < RAIO && (!vale || vale(k))) S.push([d, k]); }
    if (S.length > MAX) { S.sort((a, b) => a[0] - b[0]); S.length = MAX; } const c = [0, 0];
    for (const [d, k] of S) { const p = k * 7, q = d < PERTO ? 0 : 1, m = ms[q], h = pontos[p + 3] * Math.min(1, (RAIO - d) / 5 + .15), f = (Math.imul(k + 1, 2654435761) >>> 0) / 4294967296; o3.position.set(pontos[p], pontos[p + 1], pontos[p + 2]); o3.rotation.set(0, f * 6.283, 0); o3.scale.set(h * (.9 + f * .5), h, h * (.9 + f * .5)); o3.updateMatrix(); m.setMatrixAt(c[q], o3.matrix); m.setColorAt(c[q]++, cor.setRGB(pontos[p + 4], pontos[p + 5], pontos[p + 6])); }
    ms.forEach((m, k) => { m.count = c[k]; m.visible = c[k] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }); invalidar?.(2);
  }
  return { grupo, pontos: n, get postos() { return ms.reduce((s, m) => s + m.count, 0); }, refaz,
    passo(cam) { const p = cam.position; if (ult && Math.hypot(p.x - ult[0], p.y - ult[1], p.z - ult[2]) < 5) return; ult = [p.x, p.y, p.z]; refaz(); },
    dispor() { grupo.removeFromParent(); for (const m of ms) m.dispose(); for (const g of G) g.dispose(); mat.dispose(); } };
}
