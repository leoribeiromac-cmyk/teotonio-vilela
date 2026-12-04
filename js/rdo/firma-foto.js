/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* ====================================================================
   A FIRMA QUE CHEGA COMO IMAGEM
   --------------------------------------------------------------------
   Duas telas recebem a firma em arquivo, e as duas pelo mesmo motivo — a
   pessoa já tem a assinatura numa imagem e não quer desenhá-la de novo:

     • a FIRMA ARQUIVADA do engenheiro, no app (index.html);
     • a página de quem assina pelo link (assinar.html), onde o FISCAL
       pode importar a imagem da assinatura em vez de traçá-la no quadro.

   O tratamento é um só, e por isso mora aqui: as duas telas chamando a
   mesma função é o que garante que a firma do fiscal e a do engenheiro
   cheguem ao PDF do mesmo jeito — 600×200, fundo branco, recortada no
   traço. A página de assinar continua sem carregar o app: este arquivo
   não depende de nada dele.

   O servidor não trata imagem; quem desenha é o navegador, como no RDO
   inteiro. E a imagem NÃO entra no repositório: o site é público pelo
   GitHub Pages, e firma com CREA ali é a firma na mão de quem quiser.
   ==================================================================== */

/* O papel vira branco e a tinta fica. O corte não pode ser fixo: a mesma
   firma fotografada na sombra do canteiro e no escritório tem dois brancos
   diferentes, e um limiar de laboratório apaga o traço numa e deixa o
   fundo sujo na outra. Então o branco é MEDIDO na própria foto — o tom que
   domina a imagem é o papel — e a tinta é o que está bem abaixo dele. */
function firmaLimparFoto(imgEl) {
  const LARG = 1400;
  const escala = Math.min(1, LARG / Math.max(1, imgEl.naturalWidth || imgEl.width));
  const w = Math.max(1, Math.round((imgEl.naturalWidth || imgEl.width) * escala));
  const h = Math.max(1, Math.round((imgEl.naturalHeight || imgEl.height) * escala));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  /* Fundo BRANCO antes da imagem: num PNG com transparência (firma escaneada
     e recortada), o pixel transparente lido do canvas vazio é (0,0,0,0) —
     preto para a conta de brilho abaixo — e a firma virava um retângulo
     preto inteiro no quadro do PDF. */
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
  cx.drawImage(imgEl, 0, 0, w, h);

  let d;
  try { d = cx.getImageData(0, 0, w, h); } catch (e) { return null; }
  const px = d.data;

  // O papel é o tom claro que domina a foto: o percentil 85 do brilho.
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    hist[(px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0]++;
  }
  const total = w * h;
  let acum = 0, papel = 255;
  for (let v = 0; v < 256; v++) {
    acum += hist[v];
    if (acum >= total * 0.85) { papel = v; break; }
  }
  papel = Math.max(60, papel);
  const claro = papel * 0.90;   // daqui para cima é papel: vira branco puro
  const tinta = papel * 0.55;   // daqui para baixo é tinta cheia

  /* A limpeza e o recorte saem da MESMA varredura: são dois milhões de
     pixels no celular do escritório, e passar duas vezes é o dobro do
     tempo com a tela parada. */
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const L = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
      if (L >= claro) { px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = 255; continue; }
      // Entre o papel e a tinta cheia, a força do traço é proporcional —
      // é o que salva o filete fino da rubrica de virar degrau serrilhado.
      const k = L <= tinta ? 1 : (claro - L) / (claro - tinta);
      const v = Math.round(255 * (1 - k));
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
      /* O recorte é do traço FIRME. A vinheta da câmera (o canto escurecido
         da foto) passava de 0,25 e esticava o recorte até a borda: a firma
         chegava ao PDF minúscula no meio de um quadro vazio. */
      if (k > 0.6) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        if (y > y2) y2 = y;
      }
    }
  }
  if (x2 < 0) return null;                    // folha em branco: não há firma
  cx.putImageData(d, 0, 0);

  /* 600×200 — a mesma proporção 3:1 do quadro do PDF e o mesmo formato que
     a página de assinatura manda. Fundo BRANCO, não transparente: o quadro
     do PDF já é branco, e é este o caminho que o jsPDF desta casa desenha
     há tempo sem surpresa. */
  /* A folga é do TRAÇO, não da folha. Medida na foto, uma firma pequena
     num retrato de 1000×1400 ganharia 30 px de margem de cada lado — que,
     esticados junto com ela, comem um quinto do quadro e fazem a firma
     chegar ao PDF do tamanho de uma linha de texto. */
  const folga = Math.max(4, Math.round(Math.min(x2 - x1, y2 - y1) * 0.06));
  const rx = Math.max(0, x1 - folga), ry = Math.max(0, y1 - folga);
  const rw = Math.min(w - rx, x2 - x1 + folga * 2);
  const rh = Math.min(h - ry, y2 - y1 + folga * 2);

  const saida = document.createElement('canvas');
  saida.width = 600; saida.height = 200;
  const s = saida.getContext('2d');
  s.fillStyle = '#fff'; s.fillRect(0, 0, 600, 200);
  // Entra inteiro e centrado, na proporção dele: uma rubrica alta e curta
  // esticada até 3:1 viraria outro desenho.
  const k = Math.min(600 / rw, 200 / rh);
  const dw = rw * k, dh = rh * k;
  s.drawImage(cv, rx, ry, rw, rh, (600 - dw) / 2, (200 - dh) / 2, dw, dh);
  return saida.toDataURL('image/png');
}

function firmaDoArquivo(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Escolha a foto da firma.'));
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Esse arquivo não é uma imagem que eu consiga abrir.'));
      img.onload = () => {
        const png = firmaLimparFoto(img);
        if (!png) return reject(new Error('Não achei traço nenhum nessa imagem — está em branco ou clara demais.'));
        resolve(png);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
