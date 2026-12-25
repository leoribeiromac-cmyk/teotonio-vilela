/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* A LINHA DO TEMPO DA ESCOLA É O PREVISTO.
   O app já tem uma "Linha do tempo": a do que foi LANÇADO no RDO, laranja, embaixo do 3D. Esta é outra
   coisa — o cronograma da obra da escola, dia útil por dia útil — e não pode ser confundida com ela:
   azul, com a palavra PREVISTO sempre à vista, e nunca as duas ligadas ao mesmo tempo (abrir uma fecha
   a outra, e as faixas e fotos do RDO saem da cena enquanto o previsto está aberto). Datas, durações e
   sequência vêm prontas do cronograma (planoPrevisto, em escola.js); aqui só se mostra. Não há
   "realizado" nesta tela.
   · O painel é baixo de propósito: dentro do app, no celular, o 3D tem 62% da altura da tela, e o que
     se veio ver é a obra. Texto comprido (a atividade tocada, a lista do dia) sai num balão, por cima.
   · A câmera enquadra a obra na parte LIVRE da tela: o centro da imagem sobe metade do painel
     (setViewOffset) e a distância é a que faz a obra caber ali, em pé ou deitado.
   · A CÂMERA SEGUE O TRABALHO: abre perto da frente do dia e, no play ou arrastando a régua, vai de frente em
     frente (paradas escolhidas a olho, em modulos.json: botao.seguir). Um toque no 3D a solta, e ela só volta
     pelo botão "Seguir a obra". No fim, a vista do conjunto. Parada, não pede quadro.
   · A imagem capturada e o vídeo levam PREVISTO e a data escritos (ctx.selo, desenhado pelo visor).
   Quem fecha por fora (Esc, Voltar, linha do RDO, apresentação, "ir para a estaca") é o modulos.js. */
const br = s => s.split('-').reverse().join('/');
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const semana = s => { const [y, m, d] = s.split('-').map(Number); return SEM[new Date(y, m - 1, d).getDay()]; };
const CSS = `
#previsto{--az:#2563b8;--az2:#2563b8;box-sizing:border-box;position:fixed;left:8px;right:8px;margin-inline:auto;max-width:800px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:6;padding:4px 8px;display:grid;grid-template-columns:44px minmax(0,1fr) auto 44px;grid-template-areas:"q q c x" "p t t t" "f f f f";column-gap:8px;row-gap:3px;align-items:center;border-top:3px solid var(--az)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #previsto{--az2:#7fb0f5}}
:root[data-theme="dark"] #previsto{--az2:#7fb0f5}
#previsto[hidden]{display:none}
#previsto *{box-sizing:border-box}
#previsto button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
#previsto .quando{grid-area:q;min-width:0;display:grid;gap:1px;white-space:nowrap;overflow:hidden}
#previsto .quando p{margin:0;display:flex;align-items:center;gap:7px;font-size:12.5px;line-height:19px;color:var(--muted)}
#previsto .quando p b{background:var(--az);color:#fff;letter-spacing:.05em;padding:0 6px;border-radius:3px}
#previsto .quando strong{font-family:"JetBrains Mono",monospace;font-size:21px;font-weight:600;font-variant-numeric:tabular-nums;line-height:24px;letter-spacing:-.01em}
#previsto .quando strong small{font:500 13px "Space Grotesk",Arial,sans-serif;color:var(--muted);letter-spacing:0;margin-right:5px}
#previsto .largo{display:none}
#previsto .x{grid-area:x;width:44px;height:44px;border:0;background:transparent;color:var(--muted);font-size:26px;line-height:1;justify-self:end;margin-right:-4px}
#previsto .play{grid-area:p;width:44px;height:44px;padding:0;border-radius:50%;border:0;background:var(--az);color:#fff;display:grid;place-items:center}
#previsto .play svg{width:21px;height:21px;fill:currentColor}
#previsto .tira{grid-area:t;position:relative;height:44px;margin-right:3px;border-radius:4px;background:var(--chip);touch-action:none;cursor:ew-resize;user-select:none;-webkit-user-select:none}
#previsto .tira canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:4px}
#previsto .tira u{position:absolute;top:0;bottom:0;right:0;background:var(--panel-solid);opacity:.38;border-radius:0 4px 4px 0;pointer-events:none}
#previsto .tira i{position:absolute;top:-2px;bottom:-2px;width:4px;margin-left:-2px;border-radius:2px;background:var(--ink);box-shadow:0 0 0 2px var(--panel-solid);pointer-events:none}
#previsto .tira i::after{content:"";position:absolute;left:-4px;top:50%;width:12px;height:12px;margin-top:-6px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 2px var(--panel-solid)}
#previsto .tira input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;pointer-events:none}
#previsto .tira:focus-within:has(:focus-visible){outline:2px solid var(--focus);outline-offset:2px}
#previsto .faz{grid-area:f;position:relative;border:0;background:transparent;padding:0 2px;height:32px;min-width:0;display:flex;align-items:center;gap:6px;font-size:13px;text-align:left}
#previsto .faz::after{content:"";position:absolute;inset:-2px 0 -14px}
#previsto .faz span{min-width:0;line-height:16px;text-wrap:balance}
#previsto i.c{width:10px;height:10px;border-radius:2px;flex:0 0 auto}
#previsto .faz em{font-style:normal;color:var(--muted);flex:0 0 auto;margin-left:auto}
#previsto .cen{grid-area:c;display:flex}
#previsto .cen button{min-width:66px;height:44px;padding:0 7px;border:1px solid var(--line);background:transparent;font-size:13.5px;font-weight:600;line-height:17px;text-align:center;font-variant-numeric:tabular-nums}
#previsto .cen button:first-child{border-radius:5px 0 0 5px}
#previsto .cen button:last-child{border-radius:0 5px 5px 0;margin-left:-1px}
#previsto .cen small{display:block;font-size:12.5px;font-weight:500;color:var(--muted)}
#previsto .cen button[aria-pressed=true]{position:relative;border-color:var(--az2);box-shadow:inset 0 0 0 1px var(--az2);color:var(--az2)}
#previsto button:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
#previsto .nota{position:absolute;left:0;right:0;bottom:calc(100% + 9px);width:fit-content;max-width:100%;max-height:34vh;overflow:auto;margin-inline:auto;padding:8px 12px;border:1px solid var(--line);border-left:4px solid var(--az);border-radius:5px;background:var(--panel-solid);box-shadow:var(--shadow);font-size:14px;line-height:1.3;text-align:left;display:grid;gap:7px}
#previsto .nota[hidden]{display:none}
#previsto .nota span{display:grid;grid-template-columns:10px minmax(0,1fr);column-gap:8px;align-items:baseline;font-weight:600}
#previsto .nota small{grid-column:2;font-size:13px;font-weight:500;color:var(--muted);font-variant-numeric:tabular-nums}
#previsto .segue{position:absolute;right:0;bottom:calc(100% + 11px);min-width:44px;height:44px;padding:0 10px;display:flex;align-items:center;gap:8px;border-radius:22px;border:1px solid var(--line);background:var(--panel-solid);box-shadow:var(--shadow);font-size:14px;font-weight:600;white-space:nowrap}
#previsto .segue[hidden]{display:none}
#previsto .segue svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto}
#previsto .segue[aria-pressed=true]{background:var(--az);border-color:var(--az);color:#fff}
#previsto .segue[aria-pressed=true] span{display:none}
#previsto .segue[aria-pressed=true]~.nota{right:52px}
#previsto .segue[aria-pressed=false]:not([hidden])~.nota{bottom:calc(100% + 63px)}
#previsto.grava .play{background:#b3261e}
.prev-on #views,.prev-on #carimbo,.prev-on #readout,.prev-on #mini,.prev-on #compass,.prev-on #prog,.prev-on #hud.collapsed #trechoRow,.cine-on #previsto{display:none!important}
.prev-on #hud,.embed.prev-on #hud{max-height:calc(100% - var(--prev-h,140px) - 40px)}
.prev-on #dock{bottom:calc(var(--prev-h,140px) + 20px)}
@media (max-width:760px){.prev-on #info{bottom:calc(var(--prev-h,140px) + 70px + env(safe-area-inset-bottom,0px))}}
@media (max-width:411px){#previsto .quando strong{font-size:19px}#previsto .cen button{min-width:62px;padding:0 5px}}
@media (max-width:379px){#previsto .quando strong{font-size:18px}#previsto .quando strong small,#previsto .quando p span{display:none}#previsto .cen button{min-width:60px;padding:0 4px}}
@media (min-width:860px){#previsto{padding:6px 12px 4px;column-gap:12px}#previsto .largo{display:inline}#previsto .curto{display:none}#previsto .quando strong{font-size:24px;line-height:27px}#previsto .cen button{padding:0 12px}#previsto .faz{font-size:14px;height:28px}}
@media (max-height:400px){#previsto .faz{display:none}}
@media (max-height:400px) and (min-width:560px){#previsto{grid-template-columns:44px auto minmax(0,1fr) auto 44px;grid-template-areas:"p q t c x";max-width:none}#previsto .largo{display:none}#previsto .curto{display:inline}#previsto .quando strong{font-size:19px}#previsto .cen button{padding:0 6px}}`;
const TOCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>', SEGUE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 10.5l6-3.5v10l-6-3.5"/></svg>', PARA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>';
const no = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function criarPainel(api, ctx, aoFechar) {
  const st = no('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = no('section', 'panel'); el.id = 'previsto'; el.hidden = true; el.tabIndex = -1; el.style.outline = 'none'; el.setAttribute('aria-label', 'Cronograma previsto da escola');
  el.innerHTML = `<div class="quando"><p><b>PREVISTO</b><span class="curto"></span><span class="largo">Cronograma da escola, não é o executado</span></p><strong><small></small><span></span> <small class="largo"></small></strong></div>
    <div class="cen" role="group" aria-label="Cenário do cronograma"></div><button type="button" class="x" aria-label="Fechar o cronograma previsto">×</button>
    <button type="button" class="play" aria-label="Tocar">${TOCA}</button><div class="tira"><canvas></canvas><u></u><i></i><input type="range" min="0" step="0.25" aria-label="Dia do cronograma previsto"></div>
    <button type="button" class="faz" aria-label="O que está em andamento neste dia"></button><button type="button" class="segue" aria-pressed="false" aria-label="Seguir a obra" title="Seguir a obra">${SEGUE}<span>Seguir a obra</span></button><button type="button" class="nota" hidden></button>`;
  document.body.appendChild(el);
  const q = s => el.querySelector(s), dSem = q('strong small'), data = q('strong span'), sub = [q('p .curto'), q('strong .largo')], play = q('.play'), tira = q('.tira'), cv = q('canvas'), resto = q('.tira u'), marca = q('.tira i'), faixa = q('input'), faz = q('.faz'), cen = q('.cen'), nota = q('.nota'), segue = q('.segue');
  const FR = api.frentes, cor = Object.fromEntries(FR.map(f => [f.id, f.cor])), calmo = matchMedia('(prefers-reduced-motion: reduce)');
  let t = 0, toca = false, ult = 0, quadro = 0, feito = '', aberto = false, sel = null, grava = false, fimGrava = 0, aviso = 0, escondi = [], dy = 0, dyAnim = 0, semObra = false;

  for (const c of api.cenarios) {
    const b = no('button'); b.type = 'button'; b.dataset.id = c.id; b.title = c.nome; b.setAttribute('aria-label', `${c.nome}: ${c.total} dias úteis, até ${br(c.fim)}`);
    const s = no('small'); b.append(no('span', 'curto', c.total + ' dias'), no('span', 'largo', c.nome.split(',')[0]), s); s.append(no('span', 'curto', 'até ' + br(c.fim).slice(0, 5)), no('span', 'largo', `${c.total} dias, até ${br(c.fim)}`)); cen.appendChild(b);
    b.onclick = () => { parar(); calar(); const p = t / api.plano().total; api.trocarCenario(c.id); t = Math.round(p * api.plano().total * 4) / 4; feito = ''; desenhar(); mostra(); };
  }

  /* ---------- a faixa: as atividades do cenário, uma linha por frente */
  const linhas = () => { const h = tira.clientHeight || 44, a = (h - 6) / FR.length; return { w: tira.clientWidth || 300, h, a, y: i => 3 + i * a }; };
  function desenhar() {
    const P = api.plano(), L = linhas(), d = Math.min(devicePixelRatio || 1, 3), g = cv.getContext('2d'); cv.width = L.w * d; cv.height = L.h * d; g.scale(d, d);
    g.fillStyle = getComputedStyle(el).getPropertyValue('--line'); P.dias.forEach((s, k) => { if (k && s.slice(0, 7) !== P.dias[k - 1].slice(0, 7)) g.fillRect(Math.round(k / P.total * L.w), 0, 1, L.h); });   // a virada do mês
    FR.forEach((f, i) => { g.fillStyle = f.cor; for (const x of P.acts) if (x.frente === f.id) { const eu = x.id === sel; g.globalAlpha = sel && !eu ? .3 : 1; g.beginPath(); g.roundRect(x.es / P.total * L.w, L.y(i) + (eu ? -1 : .4), Math.max(3, x.dur / P.total * L.w - 1), L.a + (eu ? 2 : -.8), 1.2); g.fill(); } });
    faixa.max = P.total; for (const b of cen.children) b.setAttribute('aria-pressed', String(b.dataset.id === P.id));
  }
  // a atividade mais perto do dedo: a linha tem 3 a 4 px, e o dedo não
  function pega(x, y) {
    const P = api.plano(), L = linhas(); let r = null, m = 13;
    for (const a of P.acts) { const x0 = a.es / P.total * L.w, x1 = a.ef / P.total * L.w, i = FR.findIndex(f => f.id === a.frente), d = Math.abs(y - L.y(i) - L.a / 2) + 1.5 * Math.max(0, x0 - x, x - x1); if (d < m) { m = d; r = a; } }
    return r;
  }
  const ficha = a => { const P = api.plano(), s = no('span'), i = no('i', 'c'); i.style.background = cor[a.frente] || '#888'; s.append(i, a.nome, no('small', '', `${br(P.dias[a.es])} a ${br(P.dias[a.ef - 1])} · ${a.dur} ${a.dur > 1 ? 'dias úteis' : 'dia útil'}`)); return s; };
  function falar(...nos) { clearTimeout(aviso); nota.replaceChildren(...nos); nota.hidden = false; delete nota.dataset.aviso; }
  function calar() { clearTimeout(aviso); nota.hidden = true; if (sel) { sel = null; desenhar(); } }
  nota.onclick = calar;

  function mostra() {
    const P = api.plano(), fim = t >= P.total, k = Math.min(P.total - 1, Math.floor(t)), d = br(P.dias[k]);
    api.mostrarDia(t).then(() => { semObra = false; }, () => { if (aberto && !semObra) { semObra = true; falar('Sem sinal para trazer a obra em andamento: por enquanto, só as datas mudam.'); } });
    canteiro?.dia(t, toca); leva();   // depois do chão do dia: é nele que a gente pisa
    dSem.textContent = semana(P.dias[k]); data.textContent = d; const n = `${k + 1} de ${P.total}`; sub[0].textContent = fim ? 'fim' : `dia ${k + 1}/${P.total}`; sub[1].textContent = fim ? 'obra pronta, pelo previsto' : 'dia útil ' + n;
    faixa.value = t; faixa.setAttribute('aria-valuetext', `${d}, dia útil ${n}`); marca.style.left = resto.style.left = t / P.total * 100 + '%';
    const c = api.cenarios.find(x => x.id === P.id);
    ctx.selo({ tag: 'PREVISTO', data: d, linhas: ['Cronograma da escola, não é o executado', (fim ? 'Fim previsto' : 'Dia útil ' + n) + ' · ' + c.nome], arquivo: 'escola-previsto-' + P.dias[k] }, gravar);
    const L = api.fazendo().sort((a, b) => b.es - a.es), ch = L.map(a => a.id).join() + fim + grava; if (ch === feito) return; feito = ch;
    if (grava) return faz.replaceChildren(no('span', '', 'Gravando o vídeo do previsto: espere chegar ao fim'));
    if (!L.length) return faz.replaceChildren(no('span', '', fim ? 'Obra pronta, pelo previsto' : 'Nada em andamento neste dia'));
    // o serviço principal por inteiro (até duas linhas); os outros são só a conta, e a lista sai no toque
    const c0 = no('i', 'c'); c0.style.background = cor[L[0].frente] || '#888'; faz.replaceChildren(c0, no('span', '', L[0].nome)); if (L.length > 1) faz.append(no('em', '', '+' + (L.length - 1)));
  }
  faz.onclick = () => { if (!nota.hidden && !sel && !nota.dataset.aviso) return calar(); if (sel) { sel = null; desenhar(); } const L = api.fazendo().sort((a, b) => b.es - a.es); if (L.length) falar(...L.map(ficha)); };

  /* ---------- tocar, arrastar, gravar */
  function parar() {
    toca = false; cancelAnimationFrame(quadro); clearTimeout(fimGrava); play.innerHTML = TOCA; play.setAttribute('aria-label', 'Tocar');
    if (grava) { grava = false; feito = ''; el.classList.remove('grava'); ctx.gravador.fim(false); }
  }
  // 1,6 dia por segundo: os 86 dias em cerca de um minuto. A parada de um ou dois dias (a demolição do muro) passa mais devagar, senão a câmera nem chega. O chão é refeito a cada passo, então no máximo 12 passos por segundo
  function anda(now) {
    if (!toca) return; quadro = requestAnimationFrame(anda); const dt = now - ult; if (dt < 80) return; ult = now;
    t = Math.min(api.plano().total, t + Math.min(dt, 250) / 1000 * (seguir ? Math.min(1.6, Math.max(.5, (parada()?.dias || 9) / 2.6)) : 1.6)); mostra(); if (t < api.plano().total) return;
    if (!grava) return parar();
    toca = false; cancelAnimationFrame(quadro); fimGrava = setTimeout(() => { grava = false; feito = ''; el.classList.remove('grava'); ctx.gravador.fim(true); parar(); mostra(); }, 1500);   // o vídeo termina com a data final parada na tela
  }
  function tocar() { calar(); if (t >= api.plano().total) t = 0; toca = true; ult = performance.now(); play.innerHTML = PARA; play.setAttribute('aria-label', 'Pausar'); quadro = requestAnimationFrame(anda); }
  play.onclick = () => { if (toca || grava) { parar(); mostra(); } else tocar(); };
  function gravar() { if (grava) return; parar(); if (!ctx.gravador.iniciar('escola-previsto', 'Gravação interrompida: o vídeo do previsto só sai quando chega ao fim.')) return; grava = true; feito = ''; el.classList.add('grava'); t = 0; mostra(); tocar(); }
  let dedo = null, pend = 0;
  const diaEm = x => { const r = tira.getBoundingClientRect(), T = api.plano().total; return Math.max(0, Math.min(T, Math.round((x - r.left) / r.width * T * 4) / 4)); };
  const logo = () => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; if (aberto) mostra(); }); };
  tira.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); parar(); dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, anda: false }; try { tira.setPointerCapture(e.pointerId); } catch { } });
  tira.addEventListener('pointermove', e => { if (!dedo || e.pointerId !== dedo.id) return; if (!dedo.anda) { if (Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) < 6) return; dedo.anda = true; calar(); } t = diaEm(e.clientX); logo(); });
  tira.addEventListener('pointercancel', () => { dedo = null; });
  tira.addEventListener('pointerup', e => {   // sem arrastar é um toque: a barra diz qual atividade é
    if (!dedo || e.pointerId !== dedo.id) return; const foi = dedo.anda; dedo = null; t = diaEm(e.clientX); if (foi) return mostra();
    const r = tira.getBoundingClientRect(), a = pega(e.clientX - r.left, e.clientY - r.top); nota.hidden = true; sel = a ? a.id : null;
    if (a) { t = Math.max(a.es, Math.min(a.ef - .25, t)); falar(ficha(a)); } desenhar(); mostra(); });
  faixa.oninput = () => { parar(); calar(); t = +faixa.value; mostra(); };
  q('.x').onclick = () => fechar();

  /* ---------- a obra na parte livre da tela */
  function livre() {   // em px: o topo (o título, no celular vai de ponta a ponta) e a base (o painel)
    const W = innerWidth, H = innerHeight, h = document.getElementById('titleblock'), topo = h && (W <= 760 || H <= 400) ? Math.min(h.getBoundingClientRect().bottom + 6, H * .2) : 0; return { W, H, topo, base: H - el.getBoundingClientRect().top + 4 };
  }
  function desloca(v) {   // o centro da imagem sobe v px (a câmera é a mesma; só a janela dela anda)
    dy = v; const c = ctx.camera, W = innerWidth, H = innerHeight; if (Math.abs(v) < .5) { dy = 0; if (c.view) c.clearViewOffset(); } else { c.setViewOffset(W, H, 0, v, W, H); } ctx.invalidar(2);
  }
  function vaiPara(v) { cancelAnimationFrame(dyAnim); const a = dy, t0 = performance.now(); if (calmo.matches || Math.abs(v - a) < 1) return desloca(v); const f = n => { const k = Math.min(1, Math.max(0, n - t0) / 350); desloca(a + (v - a) * (1 - (1 - k) ** 3)); if (k < 1) dyAnim = requestAnimationFrame(f); }; dyAnim = requestAnimationFrame(f); }
  const sobe = () => { const l = livre(); return l.H / 2 - (l.topo + l.H - l.base) / 2; };
  function conjunto() {   // a obra inteira na parte livre da tela, na direção escolhida: é a vista do fim (e a única, sem as paradas)
    const B = ctx.def.botao, l = livre(), pe = l.H > l.W && B.posEmPe, V3 = ctx.THREE.Vector3, alvo = ctx.V(...(pe && B.alvoEmPe || B.alvo)), fora = ctx.V(...(pe || B.pos)).sub(alvo), D0 = fora.length(); fora.normalize();
    let D = D0; if (B.cabe) {   // a menor distância em que os oito cantos da obra cabem no retângulo livre
      const dir = new V3().crossVectors(new V3(0, 1, 0), fora).normalize(), cima = new V3().crossVectors(fora, dir), tv = Math.tan(ctx.camera.fov * Math.PI / 360), ly = tv * (l.H - l.topo - l.base) / l.H, lx = tv * (l.W - 20) / l.H, [x0, y0, z0, x1, y1, z1] = B.cabe; D = 12;
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const c = ctx.V(x, y, z).sub(alvo), f = c.dot(fora); D = Math.max(D, f + Math.abs(c.dot(dir)) / lx, f + Math.abs(c.dot(cima)) / ly); }
    }
    const p = fora.multiplyScalar(D).add(alvo); return { p, q: alvo };
  }
  /* ---------- a câmera que segue o trabalho ---------- */
  const PS = ctx.def.botao.seguir, tela = ctx.renderer.domElement; let seguir = false, vez = '', voo = null, posto = null, postoEm = 0; segue.hidden = !PS;
  const noModelo = p => { const g = api.grupo.position; return ctx.V(p[0] + g.x, -(p[2] + g.z), p[1] + g.y); };
  const voando = v => { voo = v; segue.dataset.voo = v ? '1' : ''; };   // escrito no botão: é por ele que se sabe de fora que a câmera ainda anda
  const miraja = () => { const e = seguir && posto && parada(); canteiro?.mirar(e && e.p, e && e.q); };   // o canteiro tira da frente o carro que cairia entre a parada e o serviço
  function liga(v) { seguir = v; if (!v) voando(null); miraja(); segue.setAttribute('aria-pressed', String(v)); }
  /** a parada do dia: [dia em que começa, câmera, alvo e, se a tela deitada pedir outra, câmera e alvo dela], em metros do desenho da escola */
  function parada() { const P = api.plano(), L = PS[P.id] || [], pe = innerHeight > innerWidth; if (t >= P.total) return PS.fim && { k: 'fim' + P.id + pe, p: noModelo(!pe && PS.fim[2] || PS.fim[0]), q: noModelo(!pe && PS.fim[3] || PS.fim[1]) }; let k = 0; while (k + 1 < L.length && L[k + 1][0] <= t) k++; const e = L[k]; return e && { dias: (k + 1 < L.length ? L[k + 1][0] : P.total) - e[0], k: P.id + k + pe, p: noModelo(!pe && e[3] || e[1]), q: noModelo(!pe && e[4] || e[2]) }; }
  function leva(primeira) {
    if (!seguir || !aberto || !PS) return; const c = ctx.camera, o = ctx.controls.target, e = parada(), k = e ? e.k : 'fim' + api.plano().id + (innerHeight > innerWidth), agora = performance.now(); if (k === vez) return;
    if (posto && agora > postoEm && c.position.distanceTo(posto) > 1.5) return liga(false);   // outra coisa levou a câmera (busca, tecla): ela é de quem mexeu
    vez = k; const d = e || conjunto(), L = d.p.distanceTo(c.position), ms = calmo.matches ? 0 : Math.min(toca && d.dias < 4 ? 1500 : 2800, 1300 + L * 45); posto = d.p.clone(); miraja(); postoEm = agora + (primeira ? 1300 : ms) + 400;
    if (calmo.matches) { voando(null); c.position.copy(d.p); o.copy(d.q); c.lookAt(o); if (!primeira) { ctx.controls.update(); ctx.invalidar(3); ctx.invalidarSombra(); } }
    if (primeira) return ctx.voar([d.p.x, -d.p.z, d.p.y], [d.q.x, -d.q.z, d.q.y]);   // o voo do visor: também tira a vista em corte e a direção ligada
    if (ms) { voando({ t0: agora, ms, p0: c.position.clone(), q0: o.clone(), ...d, sobe: Math.min(5, L * .14) }); ctx.invalidar(2); }
  }
  function voa(agora) {   // chamado antes de cada quadro: parte e chega devagar, e sobe um pouco no meio para passar por cima da cerca e da máquina
    if (!voo) return false; const v = voo, u = Math.min(1, Math.max(0, (agora - v.t0) / v.ms)), k = u * u * u * (u * (u * 6 - 15) + 10), c = ctx.camera, o = ctx.controls.target; c.position.lerpVectors(v.p0, v.p, k); c.position.y += v.sobe * Math.sin(Math.PI * k); o.lerpVectors(v.q0, v.q, k); c.lookAt(o); if (u >= 1) { voando(null); ctx.invalidarSombra(); ctx.invalidar(2); } return true;
  }
  const solta = () => { if (aberto && seguir) liga(false); }; for (const n of ['pointerdown', 'wheel']) tela.addEventListener(n, solta, { capture: true, passive: true });
  /* girar a tela refaz a vista do visor: a parada da nova posição vem por cima dela, e quem estava seguindo continua */
  let deitado = innerWidth > innerHeight; const gira = () => { const d = innerWidth > innerHeight; if (d === deitado) return; deitado = d; if (aberto && seguir) { vez = ''; posto = null; voando(null); leva(true); } }; window.addEventListener('resize', gira);
  segue.onclick = () => { if (seguir) return liga(false); liga(true); vez = ''; posto = null; leva(); };

  const medir = () => { if (!aberto) return; document.documentElement.style.setProperty('--prev-h', Math.round(el.offsetHeight) + 'px'); desenhar(); feito = ''; mostra(); };
  const tam = new ResizeObserver(() => { if (!aberto) return; medir(); vaiPara(sobe()); }); tam.observe(el);

  /* o canteiro vivo (gente, máquinas, material do dia): baixado na primeira vez que o painel abre. Sem sinal, o previsto segue sem ele */
  let canteiro = null, pedindo = false, morto = false;
  async function trazCanteiro() {
    if (canteiro || pedindo) return; pedindo = true;
    try { const m = await import(new URL('./escola-canteiro.js' + ctx.versao, import.meta.url).href), c = await m.criarCanteiro(ctx, api); if (morto) return c.dispor(); canteiro = c; if (aberto) { c.dia(t); miraja(); } } catch (e) { console.warn('canteiro:', e); } finally { pedindo = false; }
  }

  const raiz = document.documentElement;
  function abrir() {
    if (aberto) return; if (ctx.quer && !ctx.quer()) return aoFechar();   // desistiram enquanto carregava
    aberto = true; el.hidden = false; raiz.classList.add('prev-on'); ctx.avisarApp({ tipo: 'previsto', on: true });
    // o que foi LANÇADO (faixas e fotos do RDO) sai da cena: na tela, só o previsto
    escondi = ['rdo', 'fot'].filter(id => ctx.grupo[id] && ctx.grupo[id].visible); for (const id of escondi) ctx.esconder(id, true);
    const inf = document.getElementById('info'); if (inf) inf.hidden = true;
    trazCanteiro(); t = 0; sel = null; nota.hidden = true; medir(); vaiPara(sobe()); vez = ''; posto = null; if (PS) { liga(true); leva(true); } else { const c = conjunto(); ctx.voar([c.p.x, -c.p.z, c.p.y], [c.q.x, -c.q.z, c.q.y]); } el.focus({ preventScroll: true });
    if (!q('p .largo').offsetWidth) { falar('Cronograma da escola: não é o executado.'); nota.dataset.aviso = '1'; aviso = setTimeout(calar, 7000); }   // no celular a frase não cabe no painel
  }
  function sair() {
    parar(); clearTimeout(aviso); aberto = false; liga(false); semObra = false; sel = null; nota.hidden = true; el.hidden = true; raiz.classList.remove('prev-on'); raiz.style.removeProperty('--prev-h');
    for (const id of escondi) if (!ctx.grupo[id].visible) ctx.esconder(id, false); escondi = [];
    ctx.selo(null); ctx.avisarApp({ tipo: 'previsto', on: false }); canteiro?.esconder();
  }
  function fechar() { if (!aberto) return; sair(); vaiPara(0); aoFechar(); }
  return { abrir, fechar, irPara(v) { parar(); calar(); t = v; mostra(); }, get aberto() { return aberto; }, get dia() { return t; },
    passo: agora => { const v = voa(agora), c = !!canteiro && canteiro.passo(agora, toca); return v || c; }, get canteiro() { return canteiro; },
    dispor() { morto = true; if (aberto) sair(); if (canteiro) canteiro.dispor(); canteiro = null; cancelAnimationFrame(dyAnim); desloca(0); for (const n of ['pointerdown', 'wheel']) tela.removeEventListener(n, solta, { capture: true }); window.removeEventListener('resize', gira); tam.disconnect(); el.remove(); st.remove(); } };
}
