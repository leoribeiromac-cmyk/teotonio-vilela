/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* ============================================================
   MÓDULOS DE FORA DO VISOR (escola em 4D, entorno medido…)
   ------------------------------------------------------------
   O visor desenha a avenida do projeto. O que mora ao lado dela entra por
   aqui, em arquivo próprio, sem ninguém mexer no visor.js:

   1. DECLARE em modelo3d/<obra>/modulos.json (lista; ela é lida antes de o
      painel de camadas nascer):
      { "id":"escola", "arquivo":"js/modelo3d/escola.js",
        "caixa":[x0,y0,x1,y1],      (m, coordenadas do modelo; sem ela, carrega já)
        "raio":250,                 (carrega com a câmera OU o alvo a menos disso da caixa)
        "qualidade":"alta",         (opcional: só no modo Alta; sem ele, nos dois)
        "camadas":[{"id":"esc","code":"4D","name":"Escola (4D)","sw":"#c85e14","on":true}],
        "dados":["modelo3d/teotonio/escola/x.bin"],    (o botão Offline guarda estes)
        "botao":{"nome":"…","pos":[x,y,z],"alvo":[x,y,z]} }   (opcional: botão na barra de vistas;
                                    leva a câmera até lá, traz o módulo e chama api.botao())
   2. O ARQUIVO exporta  async abrir(ctx)  e devolve um objeto, tudo opcional:
      { data(iso|null),       a data da linha do tempo ou do dia de RDO; null = hoje/tudo
        passo(agora),         antes de cada quadro DESENHADO; devolva true para pedir o próximo
        toque(hit),           ficha {disc,t,rows,src} do que foi tocado, ou null
        tocar(raio, camera, tela),  quem procura o toque por conta própria (malha junta, máscara):
                              { dist, ponto, info } ou null; vale o que estiver mais perto
        botao(), fecharBotao()  o botão da barra foi tocado / a apresentação ou a linha do RDO tomou a tela
        descartar() }         solte o que ctx não soltou (textura sua, relógio)
   3. O CTX traz: THREE, M (índice), V(x,y,z) → mundo, camera, controls, renderer,
      alta (modo), grupo[idCamada], por(idCamada, objeto, ficha?) (com ficha entra no
      toque e na busca), lerArquivo(rel), gz(x,y) → cota do modelo, ALN (eixos),
      invalidar(), invalidarSombra(), esconder(camada, sim), def.
      Para quem SUBSTITUI peças do modelo: modeloPronto() (espere antes de trocar), dados (pasta), lerPacote(url), pickables,
      mascara('Ent'|'Esc', textura, caixa) → desfaz, MASCARA, MASC_GLSL.
   Regras da casa: nada de `transmission`; sombra parada (chame invalidarSombra() ao
   mudar a cena); quadro só quando muda; o quadro inteiro abaixo de 1.000 chamadas.
   Longe (3× o raio), ou com todas as camadas dele desligadas, o módulo sai de cena e da memória, e volta sozinho.
   ============================================================ */
export async function lerModulos(base, alta) {
  try {
    const r = await fetch(base + 'modulos.json'); if (!r.ok) return [];
    const L = await r.json();
    return (Array.isArray(L) ? L : []).filter(d => d && /^js\/modelo3d\/[\w./-]+\.js$/.test(d.arquivo || '') && !/\.\./.test(d.arquivo) && (d.qualidade !== 'alta' || alta));
  } catch { return []; }   // sem sinal ou obra sem módulos: a avenida abre igual
}

export function criarModulos(defs, C) {
  const E = defs.map(def => ({ def, st: 'fora', api: null, postos: [], falhas: 0 }));
  let dataISO = null, ultimo = 0;
  const distancia = (d, p) => { const b = d.caixa; return b ? Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] + p.z, 0, -p.z - b[3]), Math.max(0, p.y - 60)) : 0; };
  const perto = d => Math.min(distancia(d, C.camera.position), distancia(d, C.controls.target));
  const ligado = d => !(d.camadas || []).length || d.camadas.some(c => C.grupo[c.id] && C.grupo[c.id].visible);

  async function abrir(e) {
    e.st = 'abrindo';
    const ctx = Object.assign(Object.create(null), C, { def: e.def, dono: e.def.id,
      por(gid, obj, ficha) { if (e.st === 'solto') { soltarObjeto(obj); return obj; } e.postos.push(obj); C.addTo(gid, obj, ficha || null); return obj; } });
    try {
      const m = await import(new URL('../../' + e.def.arquivo + C.versao, import.meta.url).href);
      const api = await m.abrir(ctx) || {};
      if (e.st === 'solto') { e.api = api; fechar(e); return; }
      e.api = api; e.st = 'dentro';
      if (api.data) api.data(dataISO);
    } catch (x) {
      console.warn('Módulo ' + e.def.id + ' não abriu:', x && x.message || x); e.falhas++; fechar(e); e.espera = performance.now() + 15000 * e.falhas;
    }
    C.invalidar(3); C.invalidarSombra();
  }
  function soltarObjeto(o) {
    o.traverse(x => { if (x.geometry) x.geometry.dispose(); for (const m of [].concat(x.material || [])) if (!m.userData.doVisor) { for (const v of Object.values(m)) if (v && v.isTexture && !v.userData.doVisor) v.dispose(); m.dispose(); } if (x.isInstancedMesh) x.dispose(); });
  }
  function fechar(e) {
    try { if (e.api && e.api.descartar) e.api.descartar(); } catch (x) { console.warn(x); }
    for (const o of e.postos) { C.tirar(o); if (o.parent) o.parent.remove(o); soltarObjeto(o); }
    e.postos = []; e.api = null; e.st = 'fora'; C.invalidar(3); C.invalidarSombra();
  }
  for (const e of E) if (e.def.botao && C.painel) {
    const b = document.createElement('button'), B = e.def.botao; b.type = 'button'; b.className = 'chip'; b.id = 'modBtn_' + e.def.id; b.textContent = String(B.nome || e.def.id); C.painel.prepend(b);
    b.onclick = async () => {
      for (const c of e.def.camadas || []) if (C.grupo[c.id] && !C.grupo[c.id].visible) C.esconder(c.id, false);
      C.voar(B.pos, B.alvo); if (e.st === 'fora') { e.falhas = 0; await abrir(e); } else while (e.st === 'abrindo') await new Promise(q => setTimeout(q, 100));
      if (e.api && e.api.botao) e.api.botao();
    };
  }
  return {
    lista: E,
    data(iso) { dataISO = iso || null; for (const e of E) if (e.api && e.api.data) e.api.data(dataISO); C.invalidar(3); C.invalidarSombra(); },
    vigia(agora) {   // a cada 400 ms: quem chegou perto entra, quem ficou longe sai
      if (agora - ultimo < 400) return; ultimo = agora;
      for (const e of E) {
        const d = perto(e.def), r = e.def.raio || 250;
        if (e.st === 'fora' && d < r && ligado(e.def) && e.falhas < 4 && !(e.espera > agora)) abrir(e);
        else if (e.st === 'dentro' && (!ligado(e.def) || d > r * 3 && e.def.caixa)) fechar(e);
      }
    },
    passo(agora) { let mais = false; for (const e of E) if (e.api && e.api.passo && e.api.passo(agora)) mais = true; return mais; },
    tocar(raio, tela) {
      let r = null;
      for (const e of E) { if (!e.api || !e.api.tocar || !ligado(e.def)) continue; const h = e.api.tocar(raio, C.camera, tela); if (h && (!r || h.dist < r.dist)) r = h; }
      return r;
    },
    fecharBotoes() { for (const e of E) if (e.api && e.api.fecharBotao) e.api.fecharBotao(); },
    toque(hit) {
      for (const e of E) { if (!e.api || !e.api.toque) continue; let o = hit.object; while (o && !e.postos.includes(o)) o = o.parent; if (o) return e.api.toque(hit) || null; }
      return null;
    },
    descartar() { for (const e of E) if (e.st === 'dentro') fechar(e); else if (e.st === 'abrindo') e.st = 'solto'; },
  };
}
