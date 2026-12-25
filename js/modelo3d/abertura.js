/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* ============================================================
   ABERTURA DO VISOR E BARRA DE VISTAS
   ------------------------------------------------------------
   A tela abre com uma imagem do próprio modelo (modelo3d/<obra>/capa/, feita por
   ferramentas/modelo3d-capas.mjs com a câmera da primeira vista) e o 3D só entra, por
   cima dela, quando a cena está inteira: antes aparecia uma ilha recortada no vazio, com
   carro e árvore soltos no ar enquanto os trechos chegavam.

   Três tempos:
   1. o modelo3d.html põe a imagem e a barra de vistas (capa/vistas.json) antes de o
      three.js chegar; o toque dado ali fica em window.__capa.pedida;
   2. o visor adota os botões que já estão na tela (os MESMOS elementos: não somem debaixo
      do dedo) e começa pela vista pedida;
   3. esta peça confere, 4 vezes por segundo, se o que a câmera mostra já chegou (os trechos,
      o levantamento do entorno E as regiões dele que a câmera enxerga), espera dois quadros
      desenhados e dissolve a imagem. Passou do limite, mostra o que tem: LIMITE com trecho
      faltando, LIMITE_REAL quando só falta o entorno. O toque na tela abre antes.
   Depois de aberta, a mesma tela volta (`voltar`) se alguém toca numa vista cujo levantamento
   ainda não chegou: a imagem dela fica na frente, no máximo LIMITE_VISTA.
   ============================================================ */
export const LIMITE = 25000, LIMITE_REAL = 45000, LIMITE_VISTA = 12000;   // ms: os dois primeiros desde que a página começou a abrir; o da vista, desde o toque
const NOME = { corte: 'Corte da pista' };   // na barra o nome é curto; o inteiro fica no título do botão

/** Põe (ou adota) os botões das vistas, com a miniatura de cada uma. */
export function barraDeVistas(barra, vistas, irPara) {
  const antes = new Map([...barra.querySelectorAll('.chip[data-view]')].map(b => [b.dataset.view, b]));
  for (const [k, v] of Object.entries(vistas)) {
    let b = antes.get(k); antes.delete(k); const nova = !b;
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.view = k; }
    b.textContent = NOME[k] || v.nome; b.title = v.nome; if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', 'false');
    b.onclick = () => irPara(k); if (nova) barra.appendChild(b);
  }
  for (const b of antes.values()) b.remove();   // vista que o modelo não tem mais
  // o botão de um módulo (a escola) toma o lugar que já estava guardado para ele
  for (const g of barra.querySelectorAll('.chip[data-mod]')) { const b = document.getElementById('modBtn_' + g.dataset.mod); if (b) { b.classList.add('mini'); b.style.cssText = g.style.cssText; g.replaceWith(b); } else g.remove(); }
}

export function criarAbertura(C) {   // C: { $, N, trechos(), perto(), resto(), quadros(), invalidar, aoAbrir(completo) }
  const { $ } = C, tela = $('loading'), capa = window.__capa || {};
  let fora = !tela, outro = false, prontoEm = 0, q0 = 0, relogio = 0, inicio = 0, volta = false, barra = 0, sai = 0; const pai = tela && tela.parentNode, depois = tela && tela.nextSibling;
  let aviso = false; const txt = $('loadingSub'), pc = $('loadingPc');
  function abrir(completo) {
    if (fora) return; fora = true; clearInterval(relogio); window.__aberto = completo ? 'inteiro' : 'parcial';
    if (tela) { tela.style.setProperty('--p', 1); tela.classList.add('sai'); clearTimeout(sai); sai = setTimeout(() => tela.remove(), 1000); }
    document.body.classList.remove('abrindo'); C.aoAbrir(completo); C.invalidar(3);
  }
  function confere() {
    if (fora) return;
    const feitos = C.trechos(), falta = C.resto(), agora = performance.now();
    // a barra conta também o entorno; entre uma chegada e outra ela anda devagar até perto do próximo degrau, sem nunca voltar
    const f = Math.min(.99, .10 + .38 * feitos / Math.max(1, C.N) + (feitos >= C.N ? .51 * (1 - Math.min(1, falta)) : 0)); barra = Math.max(barra, f, Math.min(.97, barra + Math.max(0, f + .16 - barra) * .02));
    tela.style.setProperty('--p', barra.toFixed(3)); pc.textContent = Math.round(barra * 100) + '%';
    // a avenida inteira já está na cena: quem quer mexer antes do resto pode (o toque abre o 3D na hora e vale)
    if (feitos >= C.N) tela.style.pointerEvents = 'none';
    const pronto = outro ? C.perto() : feitos >= C.N && !falta;
    if (!pronto) { prontoEm = 0; const passou = agora - inicio, lim = volta ? LIMITE_VISTA : feitos >= C.N ? LIMITE_REAL : LIMITE;
      if (passou > (volta ? 4000 : 12000) && feitos >= C.N && !aviso) { aviso = true; txt.textContent = 'Toque na tela para entrar já'; }
      if (passou > lim && feitos) abrir(false); return; }
    if (!prontoEm) { prontoEm = agora; q0 = C.quadros(); C.invalidar(4); return; }
    if (C.quadros() - q0 >= 2 || agora - prontoEm > 4000) abrir(feitos >= C.N && !falta);
  }
  if (!fora) { document.body.classList.add('abrindo'); relogio = setInterval(confere, 250); }
  const mostra = (nome, k) => {
    const b = k && document.querySelector(`#views .chip[data-view="${k}"]`), m = $('capaMini');
    tela.classList.add('outro'); if (b && b.style.getPropertyValue('--i')) { m.style.cssText = b.style.cssText; tela.classList.add('mini'); } else tela.classList.remove('mini');
    txt.textContent = 'Abrindo ' + nome;
  };
  return {
    get on() { return !fora; }, get quase() { return !!prontoEm; }, abrir, confere,
    /** a câmera vai para outro lugar antes de o 3D aparecer: a imagem da abertura deixa de valer */
    destino(nome, k) {
      if (fora) return; outro = true; prontoEm = 0;
      mostra(nome, k); confere();
    },
    /** já aberta, alguém pede uma vista cujo levantamento ainda não chegou */
    voltar(nome, k) {
      if (!fora || !pai) return; fora = false; outro = volta = true; aviso = false; prontoEm = 0; barra = .3; inicio = performance.now(); clearTimeout(sai);
      tela.classList.remove('sai'); if (!tela.isConnected) pai.insertBefore(tela, depois && depois.parentNode === pai ? depois : null); mostra(nome, k);
      document.body.classList.add('abrindo'); relogio = setInterval(confere, 250); confere();
    },
    pedida: capa.pedida || null,
  };
}
