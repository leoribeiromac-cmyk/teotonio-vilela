// MÓDULOS DE CENA do visor: partes grandes do modelo que só entram quando alguém chega
// perto delas (ou liga a camada) e saem da memória quando a camada é desligada.
//
//   entorno medido  (js/modelo3d/entorno-real.js, dados em modelo3d/<obra>/entorno-real/)
//   escola em 4D    (js/modelo3d/escola.js,       dados em modelo3d/<obra>/escola/)
//
// Quem abre o modelo e não olha para esse trecho não baixa nada daqui. O visor entrega o
// contexto (cena, camadas, invalidar…) e chama `quadro()` antes de desenhar; cada módulo
// diz que peças do modelo ele SUBSTITUI, e elas voltam quando ele sai.

// ONDE FICA: os dois pacotes de fora têm a mesma origem — x para leste, y = cota − 750, z para sul — e
// o modelo do app outra (cota − 745). É só translação, conferida em três pontos (muro D, muros B e C,
// entrada da rampa): tests/modelo3d-escola.test.js. Mudou aqui, mudou tudo junto.
export const DESLOC = [-177.75, 5, 294.5];

const V = new URL(import.meta.url).search;                    // a mesma ?v= do visor
const puxa = f => import(new URL(f + V, import.meta.url).href);

export function criarModulos(ctx) {
  const { THREE, scene, GRP, camera, renderer, invalidar, invalidarSombra, Q_ALTA, dados, MASCARA, pickables } = ctx;
  const des = new THREE.Vector3(...DESLOC), aqui = new THREE.Vector3();
  const MODS = {
    med: { cam: 'med', caixa: [-110, -150, 75, 185], perto: 420, carregar: entorno },
    esc: { cam: 'esc', caixa: [-30, -46, 30, 40], perto: 260, carregar: escola },
  };
  for (const m of Object.values(MODS)) Object.assign(m, { api: null, pede: null, erro: 0, g: null });

  const distancia = m => { aqui.copy(camera.position).sub(des); const [a, b, c, d] = m.caixa; return Math.hypot(Math.max(a - aqui.x, 0, aqui.x - c), Math.max(b - aqui.z, 0, aqui.z - d), Math.max(0, aqui.y - 12)); };
  function trazer(m) {
    if (m.pede) return m.pede;
    const vez = m.vez = {};
    return m.pede = m.carregar(m, () => m.vez === vez).then(() => { invalidarSombra(); invalidar(4); return m.api; })
      .catch(e => { if (m.vez === vez) { m.pede = null; m.erro = performance.now() + 20000; } console.warn('Módulo da cena não carregado:', e && e.message); });
  }
  function largar(m) { m.vez = null; m.pede = null; if (m.api) m.api.dispor(); m.api = null; if (m.g) { m.g.removeFromParent(); m.g = null; } m.volta?.(); m.volta = null; invalidarSombra(); invalidar(4); }

  /* ---------- entorno medido ---------- */
  async function entorno(m, vivo) {
    const { carregarEntorno } = await puxa('./entorno-real.js'); if (!vivo()) return;
    const g = await carregarEntorno(THREE, new URL('entorno-real/', dados).href, {
      desloc: des, etapas: true, estado: 'projeto', leve: !Q_ALTA, juntar: true, detalheChao: Q_ALTA ? 1 : .8, sombras: true, anisotropia: Q_ALTA ? 8 : 4,
      mascara: { uniforms: { mEsc: MASCARA.mEsc, cEsc: MASCARA.cEsc, mEnt: MASCARA.mEnt, cEnt: MASCARA.cEnt }, glsl: ctx.MASC_GLSL },
      luzFoto: 1 / renderer.toneMappingExposure, folhagem: { ganho: 1.75, sat: 1 },          // a luz que veio na foto não passa pelo sol daqui: compensa a exposição do visor
      camadas: ['edificacoes', 'muros', 'terreno', 'terreno_escola', 'corte_projeto', 'fundo', 'mata', 'fundo_mata', 'arvores_lote', 'arvores', 'fundo_arvores', 'postes', 'fios'],
      invalidar: () => invalidar(2), aoEtapa: () => { invalidarSombra(); invalidar(3); }, aquecer: t => renderer.initTexture(t),
    });
    if (!vivo()) return g.userData.api.dispor();
    g.position.copy(des); GRP.med.add(g); g.updateMatrixWorld(true);
    m.g = g; m.api = g.userData.api; m.api.noCaminho(false); m.api.detalhe(camera, 0);
    m.volta = cobre(g);
  }

  /* ---------- escola em 4D ---------- */
  async function escola(m, vivo) {
    const { criarEscola } = await puxa('./escola.js'); if (!vivo()) return;
    const api = await criarEscola({ ...ctx, base: new URL('escola/', dados).href, des });
    if (!vivo()) return api.dispor();
    m.g = api.grupo; m.api = api; GRP.esc.add(api.grupo); api.grupo.updateMatrixWorld(true);
    m.volta = trocaEscola(api);
  }

  /* ---------- o que sai do modelo enquanto o módulo está na cena ---------- */
  const poeMascara = (qual, tex, caixa) => { const m = MASCARA['m' + qual], c = MASCARA['c' + qual].value, antes = m.value, vt = c.clone(); m.value = tex; c.set(...caixa); return () => { m.value = antes; c.copy(vt); }; };
  // planta do chão medido, em quadros de 0,5 m: onde ele existe, saem o terreno, as casas de OSM, a vegetação sorteada e os arbustos do modelo
  function cobre(g) {
    const L = .5, x0 = -420, z1 = 420, W = 1680, H = 1680, a = new Uint8Array(W * H), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    g.traverse(o => { if (!o.isMesh || !o.geometry.index || !o.userData.chao) return; const P = o.geometry.attributes.position, I = o.userData.chao; o.updateMatrix();
      for (let i = 0; i < I.length; i += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I[i + k]).applyMatrix4(o.matrix); const [A, B, C] = v.map(p => [(p.x - x0) / L, (z1 - p.z) / L]), d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(d) < 1e-6) continue;
        for (let y = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)); y <= Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1]) - .5)); y++) for (let x = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)); x <= Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - .5)); x++) { const px = x + .5, py = y + .5, s = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / d, t = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / d; if (s >= 0 && t >= 0 && s + t <= 1) a[y * W + x] = 255; } } });
    const tex = new THREE.DataTexture(a, W, H, THREE.RedFormat, THREE.UnsignedByteType); tex.unpackAlignment = 1; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const tem = (x, z) => { const i = Math.floor((x - des.x - x0) / L), j = Math.floor((z1 - (z - des.z)) / L); return i >= 0 && j >= 0 && i < W && j < H && a[j * W + i] > 0; };
    const desfaz = [poeMascara('Ent', tex, [x0 + des.x, z1 + des.z, W * L, H * L]), () => tex.dispose()], m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const id of ['edi', 'ent', 'ilus']) GRP[id]?.traverse(o => {
      if (o.isInstancedMesh) { const guarda = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); const e = m4.elements; if (tem(e[12], e[14])) { guarda.push([i, m4.clone()]); o.setMatrixAt(i, zero); } } if (guarda.length) { o.instanceMatrix.needsUpdate = true; desfaz.push(() => { for (const [i, m] of guarda) o.setMatrixAt(i, m); o.instanceMatrix.needsUpdate = true; }); } }
      else if (id === 'edi' && o.isMesh && o.userData.faceB) {                                      // casas de OSM juntas numa malha: some a casa que tem chão medido embaixo
        const P = o.geometry.attributes.position, F = o.userData.faceB, q = new Map(); for (let f = 0; f < F.length; f++) for (let k = 0; k < 3; k++) { const s = q.get(F[f]) || q.set(F[f], [0, 0]).get(F[f]); s[1]++; if (tem(P.getX(f * 3 + k), P.getZ(f * 3 + k))) s[0]++; }
        const copia = P.array.slice(); let n = 0; for (let f = 0; f < F.length; f++) { const s = q.get(F[f]); if (s[0] > s[1] * .35) { n++; for (let k = 3; k < 9; k++) P.array[f * 9 + k] = P.array[f * 9 + k % 3]; } } if (n) { P.needsUpdate = true; desfaz.push(() => { P.array.set(copia); P.needsUpdate = true; }); } } });
    return () => desfaz.forEach(f => f());
  }
  // os muros B, C e D e a rampa do modelo saem: os da escola são os mesmos, com o que veio depois 
  const REPETE = /^(Muros B e C –|Muro D –|Entrada da rampa da escola|Rampa de pedestres da escola)/;
  function trocaEscola(api) {
    const saem = pickables.filter(o => o.visible && o.userData.info && REPETE.test(o.userData.info.t)); for (const o of saem) o.visible = false;
    const m = poeMascara('Esc', api.mascara.tex, api.mascara.caixa); return () => { m(); for (const o of saem) o.visible = true; };
  }

  let ult = 0;
  return {
    mods: MODS,
    /** antes de cada quadro: traz o que ficou perto, ajusta o detalhe do que já veio */
    quadro(now) {
      if (now - ult < 200) return; ult = now;
      for (const m of Object.values(MODS)) {
        if (!GRP[m.cam]?.visible) continue;
        if (!m.pede && now > m.erro && distancia(m) < m.perto) trazer(m);
        if (m.api?.detalhe) { if (m.api.detalhe(camera) ) invalidar(1); m.api.chegou?.(camera); }
      }
    },
    /** a caixinha da camada: ligar traz (mesmo de longe); desligar solta da memória */
    camada(id, liga) { const m = MODS[id]; if (!m) return; if (liga) { m.erro = 0; trazer(m); } else largar(m); },
    /** o que o raio tocou nos módulos: { dist, info } */
    tocar(raio, tela) {
      let r = null;
      for (const m of Object.values(MODS)) { if (!m.api || !GRP[m.cam].visible) continue; const h = m.api.tocar(raio, camera, tela); if (h && (!r || h.dist < r.dist)) r = { ...h, info: h.info || ficha(m.api.elementos[h.el], h.ponto) }; }
      return r;
    },
    pronto: id => MODS[id].pede?.then(a => a?.tudoPronto), dispor() { Object.values(MODS).forEach(largar); },
  };
  function ficha(e) {
    if (!e) return null; const s = { medido: 'medido nas fotos do voo', estimado: 'estimado', ilustrativo: 'ilustrativo', 'sem foto': 'sem foto', projeto: 'projeto' }[e.sit] || e.sit;
    const L = [['Situação', s]]; if (e.em) L.push(['Erro provável', String(e.em).replace('.', ',') + ' m']); if (e.h) L.push(['Altura', String(e.h).replace('.', ',') + ' m']);
    return { disc: 'Entorno medido', t: e.nome || e.id, rows: L, src: 'fotos do voo de 23/10/2026 · contorno: © colaboradores do OpenStreetMap (ODbL) e mapa digital da Prefeitura de São Paulo' };
  }
}
