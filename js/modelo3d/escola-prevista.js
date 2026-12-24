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
   a outra). Datas, durações e sequência vêm prontas do cronograma (planoPrevisto, em escola.js); aqui
   só se mostra. Não há "realizado" nesta tela. */
const br = s => s.split('-').reverse().join('/');
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const semana = s => { const [y, m, d] = s.split('-').map(Number); return SEM[new Date(y, m - 1, d).getDay()]; };
const CSS = `
#previsto{--az:#2563b8;position:fixed;left:0;right:0;margin-inline:auto;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:min(720px,calc(100vw - 20px));z-index:6;padding:8px 12px 10px;display:grid;gap:6px;border-top:4px solid var(--az)}
#previsto[hidden]{display:none}
#previsto .cab{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);padding-right:34px;line-height:1.25}
#previsto .cab b{background:var(--az);color:#fff;font-size:12.5px;letter-spacing:.06em;padding:3px 8px;border-radius:3px;flex:0 0 auto}
#previsto .x{position:absolute;right:4px;top:4px;width:40px;height:40px;border:0;background:transparent;color:var(--muted);font-size:24px;line-height:1;cursor:pointer}
#previsto .dia{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
#previsto .dia b{font-family:"JetBrains Mono",monospace;font-size:22px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}
#previsto .dia span{font-size:13.5px;color:var(--muted)}
#previsto .fita{display:grid;grid-template-columns:48px 1fr;gap:10px;align-items:center}
#previsto .play{width:48px;height:48px;border-radius:50%;border:0;background:var(--az);color:#fff;cursor:pointer;display:grid;place-items:center}
#previsto .play svg{width:22px;height:22px;fill:currentColor}
#previsto .tira{position:relative;height:48px;border-radius:4px;background:var(--chip);touch-action:none}
#previsto .tira canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:4px}
#previsto .tira i{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1.5px;border-radius:2px;background:var(--ink);box-shadow:0 0 0 2px var(--panel-solid);pointer-events:none}
#previsto .tira input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
#previsto .tira:focus-within{outline:2px solid var(--focus);outline-offset:3px}
#previsto .faz{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:3px 12px;font-size:13.5px;line-height:1.3;min-height:1.3em;align-content:flex-start}
#previsto .faz li{display:flex;gap:6px;align-items:baseline}
#previsto .faz i{width:9px;height:9px;border-radius:2px;flex:0 0 auto}
#previsto .cen{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#previsto .cen button{font:inherit;font-size:13px;line-height:1.25;text-align:left;padding:4px 10px;min-height:44px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--ink);cursor:pointer}
#previsto .cen button small{display:block;color:var(--muted);font-size:12px}
#previsto .cen button[aria-pressed=true]{border-color:var(--az);box-shadow:inset 0 0 0 1px var(--az)}
#previsto button:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.prev-on #views,.prev-on #info,.prev-on #carimbo,.prev-on #readout,.prev-on #mini,.prev-on #compass,.prev-on #prog,.cine-on #previsto{display:none!important}
@media (max-width:760px){#previsto .faz{font-size:13px;max-height:3.9em;overflow:auto}}
@media (max-height:520px){#previsto .faz{display:none}}`;
const TOCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>', PARA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>';

export function criarPainel(api, ctx, aoFechar) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('section'); el.id = 'previsto'; el.className = 'panel'; el.hidden = true; el.setAttribute('aria-label', 'Cronograma previsto da escola');
  el.innerHTML = `<div class="cab"><b>PREVISTO</b><span>Cronograma da escola, não é o executado</span></div><button class="x" aria-label="Fechar o cronograma previsto">×</button>
    <div class="dia" aria-live="off"><b></b><span></span></div>
    <div class="fita"><button class="play" aria-label="Tocar">${TOCA}</button><div class="tira"><canvas></canvas><i></i><input type="range" min="0" step="0.25" aria-label="Dia do cronograma previsto"></div></div>
    <ul class="faz"></ul><div class="cen" role="group" aria-label="Cenário do cronograma"></div>`;
  document.body.appendChild(el);
  const q = s => el.querySelector(s), data = q('.dia b'), sub = q('.dia span'), play = q('.play'), tira = q('.tira'), cv = q('canvas'), marca = q('.tira i'), faixa = q('input'), faz = q('.faz'), cen = q('.cen');
  const cor = Object.fromEntries(api.frentes.map(f => [f.id, f.cor])); let t = 0, toca = false, ult = 0, quadro = 0, feito = '', aberto = false;

  for (const c of api.cenarios) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = c.id; b.textContent = c.nome.split(',')[0]; b.title = c.nome; const s = document.createElement('small'); s.textContent = `${c.total} dias, até ${br(c.fim)}`; b.appendChild(s); cen.appendChild(b);
    b.onclick = () => { const p = t / api.plano().total; api.trocarCenario(c.id); t = Math.round(p * api.plano().total * 4) / 4; desenhar(); mostra(); }; }

  function desenhar() {                                             // as atividades do cenário, uma linha por frente
    const P = api.plano(), w = tira.clientWidth || 300, h = tira.clientHeight || 56, d = Math.min(devicePixelRatio || 1, 2), g = cv.getContext('2d'); cv.width = w * d; cv.height = h * d; g.scale(d, d);
    const n = api.frentes.length, a = (h - 6) / n; api.frentes.forEach((f, i) => { g.fillStyle = f.cor; for (const x of P.acts) if (x.frente === f.id) { g.beginPath(); g.roundRect(x.es / P.total * w, 3 + i * a + .5, Math.max(2, x.dur / P.total * w - 1), a - 1, 1.2); g.fill(); } });
    faixa.max = P.total; for (const b of cen.children) b.setAttribute('aria-pressed', String(b.dataset.id === P.id));
  }
  function mostra() {
    const P = api.plano(), fim = t >= P.total, k = Math.min(P.total - 1, Math.floor(t)); api.mostrarDia(t).catch(() => { });
    data.textContent = `${semana(P.dias[k])} ${br(P.dias[k])}`; sub.textContent = fim ? 'obra pronta, pelo previsto' : `dia útil ${k + 1} de ${P.total}`;
    faixa.value = t; faixa.setAttribute('aria-valuetext', `${br(P.dias[k])}, ${sub.textContent}`); marca.style.left = t / P.total * 100 + '%';
    const L = api.fazendo(), ch = L.map(a => a.id).join() + fim; if (ch === feito) return; feito = ch;
    faz.replaceChildren(...L.map(a => { const li = document.createElement('li'), i = document.createElement('i'); i.style.background = cor[a.frente] || '#888'; li.append(i, a.nome); return li; }));
  }
  function parar() { toca = false; cancelAnimationFrame(quadro); play.innerHTML = TOCA; play.setAttribute('aria-label', 'Tocar'); }
  // 1,6 dia por segundo: os 86 dias em menos de um minuto. O chão é refeito a cada passo, então no máximo 12 passos por segundo
  function anda(now) { if (!toca) return; quadro = requestAnimationFrame(anda); const dt = now - ult; if (dt < 80) return; ult = now; t = Math.min(api.plano().total, t + Math.min(dt, 250) / 1000 * 1.6); mostra(); if (t >= api.plano().total) parar(); }
  play.onclick = () => { if (toca) return parar(); if (t >= api.plano().total) t = 0; toca = true; ult = performance.now(); play.innerHTML = PARA; play.setAttribute('aria-label', 'Pausar'); quadro = requestAnimationFrame(anda); };
  faixa.oninput = () => { parar(); t = +faixa.value; mostra(); };
  q('.x').onclick = () => fechar();
  const tecla = e => { if (e.key === 'Escape' && aberto) fechar(); }, tam = new ResizeObserver(() => { if (aberto) desenhar(); }); addEventListener('keydown', tecla); tam.observe(tira);

  function abrir() { if (aberto) return; aberto = true; el.hidden = false; document.documentElement.classList.add('prev-on'); ctx.avisarApp({ tipo: 'previsto', on: true }); t = 0; feito = ''; desenhar(); mostra(); play.focus({ preventScroll: true }); }
  function fechar() { if (!aberto) return; parar(); aberto = false; el.hidden = true; document.documentElement.classList.remove('prev-on'); ctx.avisarApp({ tipo: 'previsto', on: false }); aoFechar(); }
  return { abrir, fechar, irPara(v) { parar(); t = v; mostra(); }, get aberto() { return aberto; }, get dia() { return t; }, dispor() { parar(); if (aberto) { aberto = false; document.documentElement.classList.remove('prev-on'); ctx.avisarApp({ tipo: 'previsto', on: false }); } tam.disconnect(); removeEventListener('keydown', tecla); el.remove(); st.remove(); } };
}
