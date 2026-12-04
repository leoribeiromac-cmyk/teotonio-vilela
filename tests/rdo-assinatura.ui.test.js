// A PÁGINA DE ASSINAR O RDO — no navegador de verdade
//
// Quem abre a `assinar.html` é o ENGENHEIRO ou o FISCAL, pelo link pessoal
// que chegou no e-mail. Não há login, não há app instalado, e quase sempre é
// um celular. Se essa página falhar, o RDO fica sem assinatura — e não há
// ninguém do lado de cá para perceber.
//
// Por isso o teste roda a página DE VERDADE no Chromium, com o Apps Script
// falso: desenha no canvas com o mouse (que é o que o dedo faz), confere que
// o botão só libera quando o traço, o nome e o "li e assino" estão os três
// lá, e que o que sobe é um PNG de verdade.
//
// Pré-requisito: `python3 -m http.server 8099` na raiz (o harness sobe sozinho).
// Roda com:  node tests/rdo-assinatura.ui.test.js
const { chromium } = require('playwright');
const H = require('./harness.js');

const PAGINA = 'http://localhost:8099/assinar.html';

let falhas = 0;
const ok = (n, c, e) => {
  if (c) console.log('  ✓ ' + n);
  else { falhas++; console.log('  ✗ ' + n + (e !== undefined ? '  → ' + e : '')); }
};

/* Um PDF de uma folha, com xref certinho — o PDF.js precisa abrir de
   verdade, senão o teste da folha na tela não provaria nada. */
function pdfDeUmaFolha() {
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>',
    '<</Length 46>>\nstream\nBT /F1 14 Tf 20 100 Td (RDO de teste) Tj ET\nendstream',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let corpo = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(corpo.length);
    corpo += (i + 1) + ' 0 obj\n' + o + '\nendobj\n';
  });
  const inicioXref = corpo.length;
  corpo += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  offsets.forEach(o => { corpo += String(o).padStart(10, '0') + ' 00000 n \n'; });
  corpo += 'trailer\n<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' +
           inicioXref + '\n%%EOF\n';
  return 'data:application/pdf;base64,' + Buffer.from(corpo, 'latin1').toString('base64');
}

function respostaAbrir(extra) {
  return Object.assign({
    ok: true,
    obra: 'teotonio', obraNome: 'Teotônio Vilela',
    data: '2026-08-24', dataBR: '24/08/2026', diaSemana: 'segunda-feira',
    numeroRdo: '128',
    papel: 'fiscalizacao', rotulo: 'Cliente / Fiscalização — SP OBRAS',
    nome: '', email: 'fiscal@spobras.sp.gov.br',
    assinada: false, assinadoEm: '', nomeAssinante: '',
    codigo: 'A1B2C3D4',
    resumo: 'RDO nº 128 — 24/08/2026\n\nApontador: Carlos Apontador\nClima: manhã: Bom',
    outras: [
      { papel: 'engenheiro', rotulo: 'Engenheiro — Gestor Engenharia', assinada: true,
        assinadoEm: '2026-08-25 09:12:00', nomeAssinante: 'Paulo Engenheiro' },
      { papel: 'fiscalizacao', rotulo: 'Cliente / Fiscalização — SP OBRAS', assinada: false },
    ],
    pdf: pdfDeUmaFolha(), pdfNome: 'RDO_128_20260824.pdf',
  }, extra || {});
}

/* Abre a página com o Apps Script FALSO. `guiao` decide o que cada ação
   responde; `enviadas` guarda o que a página mandou, que é o que prova o
   formato do que chega ao servidor. */
async function abrirPagina(navegador, guiao, query) {
  const ctx = await navegador.newContext();
  const p = await ctx.newPage();
  const enviadas = [];
  const enviadasURL = [];
  const enviadasTipo = [];
  await p.route('**script.google.com/**', async rota => {
    const req = rota.request();
    /* O QUE CHEGA AO SERVIDOR, do jeito que chega. A página manda a `action`
       e o `t` na QUERYSTRING e o resto no corpo urlencoded — as duas coisas
       são lidas aqui juntas, como o `e.parameter` do Apps Script faz.

       O porquê da querystring está na `assinar.html`: o fiscal abre o link
       de dentro da rede da SP Obras, e um filtro que mexa no corpo do POST
       deixava o Apps Script sem parâmetro nenhum — a página abria em
       `Ação desconhecida: ""` e ninguém assinava. `enviadasURL` guarda o
       endereço para o teste poder cobrar isso. */
    const params = {};
    new URL(req.url()).searchParams.forEach((v, k) => { params[k] = v; });
    new URLSearchParams(req.postData() || '').forEach((v, k) => { params[k] = v; });
    enviadasURL.push(req.url());
    enviadasTipo.push(String((req.headers() || {})['content-type'] || ''));
    enviadas.push(params);
    const r = guiao(params);
    if (r === null) return rota.abort('failed');           // sinal caiu
    await rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) });
  });
  await p.goto(PAGINA + (query === undefined ? '?t=' + 'f'.repeat(40) : query),
               { waitUntil: 'domcontentloaded' });
  return { ctx, p, enviadas, enviadasURL, enviadasTipo };
}

// Desenha um rabisco no quadro, como o dedo faria.
async function rabiscar(p) {
  /* Rolar até o quadro antes de mexer o mouse não é firula: as coordenadas
     do Playwright são da JANELA, e com o PDF na tela o quadro de assinar
     nasce abaixo da dobra — o traço iria parar em cima de outra coisa.

     E ESPERAR A FOLHA DESENHAR ANTES DE COMEÇAR. O PDF.js desenha a folha
     em segundo plano; quando ela entra, tudo o que está abaixo DESCE. Numa
     máquina disputada isso acontecia no meio do rabisco: as coordenadas
     lidas no começo já não eram as do quadro, o mouse passava a arrastar
     fora dele, e o traço ficava pela metade — a largura saía sempre no
     mesmo 0,615, e às vezes não havia traço nenhum e o botão não acendia.
     Por isso a caixa é RELIDA a cada ponto: o que não pode é medir um
     traço que a página moveu embaixo do mouse. */
  await p.waitForFunction(() => document.querySelectorAll('#folhas canvas').length > 0,
                          null, { timeout: 15000 }).catch(() => {});
  await p.locator('#tela').scrollIntoViewIfNeeded();
  const caixa = () => p.locator('#tela').boundingBox();
  let c = await caixa();
  await p.mouse.move(c.x + 20, c.y + c.height * 0.7);
  await p.mouse.down();
  for (let i = 1; i <= 12; i++) {
    c = await caixa();
    await p.mouse.move(c.x + 20 + i * (c.width - 50) / 12,
                       c.y + c.height * (0.7 - 0.25 * Math.sin(i)));
    await p.waitForTimeout(10);
  }
  /* O ÚLTIMO PONTO, ATÉ A TINTA APARECER. Sob carga (a máquina da CI roda os
     testes em série, com o Chromium disputando CPU) o navegador junta os
     pointermove e a ponta direita do traço se perde: o rabisco sai estreito
     e alto, e a conferência de recorte mede outra coisa — foi assim que este
     teste ficou vermelho num PR que só mexia no fluxo de implantação, e de
     novo num que só mexia na firma arquivada. Aqui não se afrouxa a medida:
     garante-se o traço que ela mede.

     Esperar um punhado de milissegundos era apostar que os eventos chegaram.
     Agora se OLHA O CANVAS e se mede A MESMA COISA que a conferência mede:
     a largura do traço. Enquanto ela não encher o quadro, o laço vai e volta
     entre as duas pontas com o botão apertado. Máquina lenta leva mais
     voltas; nenhuma leva o teste a medir um traço que não foi desenhado.

     Conferir só a ponta direita não bastava: o navegador engolia os pontos
     do COMEÇO, o traço nascia no meio do quadro e a largura saía em 0,6. */
  const larguraDoTraco = () => p.evaluate(() => {
    const t = document.getElementById('tela');
    const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data;
    let x1 = t.width, x2 = -1;
    for (let y = 0; y < t.height; y++) {
      for (let x = 0; x < t.width; x++) {
        if (d[(y * t.width + x) * 4] < 200) { if (x < x1) x1 = x; if (x > x2) x2 = x; }
      }
    }
    return x2 < 0 ? 0 : (x2 - x1) / t.width;
  });
  for (let volta = 0; volta < 30; volta++) {
    if (await larguraDoTraco() > 0.85) break;
    c = await caixa();
    // alterna as pontas: o que falta tanto pode ser o começo quanto o fim
    const alvoX = (volta % 2) ? c.x + 12 : c.x + c.width - 12;
    await p.mouse.move(alvoX, c.y + c.height * (0.7 - (volta % 3) * 0.06));
    await p.waitForTimeout(60);
  }
  await p.mouse.up();
}

/* A FOTO DE UMA FIRMA EM PAPEL, montada no próprio navegador: papel
   cinzento (não branco — é o que a câmera entrega), sombra escurecendo um
   lado, e a firma em tinta azul. `tinta: false` é a folha sem firma. */
async function fotoDeFirma(p, { tinta }) {
  const uri = await p.evaluate((comTinta) => {
    const cv = document.createElement('canvas');
    cv.width = 900; cv.height = 520;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 900, 0);
    g.addColorStop(0, '#dcd8cf'); g.addColorStop(1, '#c4c0b6');       // papel com sombra
    c.fillStyle = g; c.fillRect(0, 0, 900, 520);
    if (comTinta) {
      c.strokeStyle = '#1b2a6b'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(150, 330);
      for (let x = 150; x <= 760; x += 8) c.lineTo(x, 300 - 60 * Math.sin((x - 150) / 45) - (x - 150) * 0.05);
      c.stroke();
      c.beginPath(); c.moveTo(180, 360); c.lineTo(720, 345); c.stroke();          // o risco embaixo
    }
    return cv.toDataURL('image/jpeg', 0.85);
  }, tinta);
  return Buffer.from(uri.split(',')[1], 'base64');
}

(async () => {
  await H.garantirServidor(8099);
  const navegador = await chromium.launch({ executablePath: H.CHROME });

  console.log('\nA PÁGINA DE ASSINAR O RDO\n');

  // ---------------------------------------------------------------- abrir
  {
    console.log('Abrir o link');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    ok('o cabeçalho diz qual RDO é', (await p.textContent('#tituloTopo')).includes('nº 128') &&
       (await p.textContent('#tituloTopo')).includes('24/08/2026'),
       await p.textContent('#tituloTopo'));
    ok('diz em que papel a pessoa está assinando',
       (await p.textContent('#tituloAssinar')).includes('Cliente / Fiscalização'),
       await p.textContent('#tituloAssinar'));
    ok('o resumo do dia aparece',
       (await p.textContent('#resumo')).includes('Carlos Apontador'));
    ok('mostra quem mais assina, e quem já assinou',
       (await p.textContent('#listaQuem')).includes('Paulo Engenheiro'));

    // o PDF é desenhado na página: quem assina lê o documento antes
    await p.waitForFunction(() => document.querySelectorAll('#folhas canvas').length > 0,
                            null, { timeout: 15000 }).catch(() => {});
    ok('a folha do RDO é desenhada na tela',
       (await p.locator('#folhas canvas').count()) === 1,
       (await p.textContent('#dicaFolhas')));
    ok('e dá para baixar o PDF',
       (await p.getAttribute('#baixar', 'download')) === 'RDO_128_20260824.pdf');
    await ctx.close();
  }

  // ------------------------------------------------- o que chega ao servidor
  /* O FISCAL ASSINA DE DENTRO DA REDE DA SP OBRAS. Um filtro corporativo que
     mexa no corpo do POST (o multipart do FormData tem uma fronteira que se
     perde fácil) deixava o Apps Script sem parâmetro nenhum, e a página abria
     em `Ação desconhecida: ""` — sem nada de errado no app de casa, porque de
     fora daquela rede o mesmo POST chega inteiro. Por isso a `action` e o `t`
     viajam TAMBÉM na querystring, onde nenhum corpo perdido os alcança. */
  {
    console.log('\nO que chega ao servidor');
    const { ctx, p, enviadas, enviadasURL, enviadasTipo } =
      await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    const url = new URL(enviadasURL[0]);
    ok('a ação vai na querystring, e não só no corpo',
       url.searchParams.get('action') === 'rdoAssinaturaAbrir', enviadasURL[0]);
    ok('e o código do convite junto com ela',
       url.searchParams.get('t') === 'f'.repeat(40), enviadasURL[0]);
    ok('o corpo é urlencoded, sem fronteira para um proxy estragar',
       enviadasTipo[0].indexOf('application/x-www-form-urlencoded') === 0, enviadasTipo[0]);
    ok('e o servidor recebe a ação de abrir o RDO',
       enviadas[0].action === 'rdoAssinaturaAbrir', JSON.stringify(enviadas[0]));
    await ctx.close();
  }

  // ------------------------------------------------------- travas do botão
  {
    console.log('\nO botão só libera com as três coisas');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    ok('começa desligado', await p.isDisabled('#btAssinar'));

    await p.fill('#nome', 'Walter Botelho');
    ok('nome sozinho não basta', await p.isDisabled('#btAssinar'));

    await rabiscar(p);
    ok('nome + traço ainda não bastam — falta o "li e assino"',
       await p.isDisabled('#btAssinar'));

    await p.check('#concordo');
    /* Esperar o botão ACENDER, em vez de perguntar no instante seguinte ao
       clique: quem liga o botão é o `change` do checkbox, e numa máquina
       disputada ele ainda não rodou quando a pergunta chega. A trava
       continua de pé — se o botão nunca acender, o teste falha igual. */
    await p.waitForFunction(() => {
      const b = document.getElementById('btAssinar');
      return b && !b.disabled;
    }, null, { timeout: 10000 }).catch(() => {});
    ok('com os três, libera', await p.isEnabled('#btAssinar'));

    await p.click('#btLimpar');
    ok('apagar o traço trava de novo', await p.isDisabled('#btAssinar'));
    await ctx.close();
  }

  // ---------------------------------------------------------------- assinar
  {
    console.log('\nAssinar');
    const { ctx, p, enviadas } = await abrirPagina(navegador, (params) =>
      params.action === 'rdoAssinaturaGravar'
        ? { ok: true, assinadoEm: '2026-08-25 10:30:00', codigo: 'A1B2C3D4', faltam: 0,
            nomeAssinante: params.nome }
        : respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    await p.fill('#nome', 'Walter Botelho');
    await p.fill('#documento', 'CREA 5060708090');
    await rabiscar(p);
    await p.check('#concordo');
    await p.click('#btAssinar');
    await p.waitForSelector('#mensagem.feito', { timeout: 15000 });

    const env = enviadas.filter(e => e.action === 'rdoAssinaturaGravar')[0];
    ok('manda a ação de gravar', !!env);
    ok('com o token do link', env && env.t === 'f'.repeat(40), env && env.t);
    ok('com o nome de quem assinou', env && env.nome === 'Walter Botelho');
    ok('com o documento', env && env.documento === 'CREA 5060708090');
    ok('e com um PNG de verdade',
       !!env && env.assinatura.indexOf('data:image/png;base64,') === 0 &&
       env.assinatura.length > 1000, env && env.assinatura.slice(0, 40));

    /* O traço vai RECORTADO no desenho, não no quadro inteiro. Sem isso a
       firma chega ao PDF cercada de margem branca e sai do tamanho de uma
       linha de texto — pequena demais para o papel que a fiscalização
       arquiva. Aqui se mede o que foi enviado: o desenho tem de ocupar a
       maior parte da imagem. */
    const ocupacao = await p.evaluate(async (uri) => {
      const img = new Image();
      await new Promise(r => { img.onload = r; img.src = uri; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let x1 = cv.width, y1 = cv.height, x2 = -1, y2 = -1;
      for (let y = 0; y < cv.height; y++) {
        for (let x = 0; x < cv.width; x++) {
          if (d[(y * cv.width + x) * 4] < 200) {
            if (x < x1) x1 = x; if (x > x2) x2 = x;
            if (y < y1) y1 = y; if (y > y2) y2 = y;
          }
        }
      }
      return x2 < 0 ? null : { largura: (x2 - x1) / cv.width, altura: (y2 - y1) / cv.height };
    }, env.assinatura);
    ok('e recortado no traço, para a firma sair legível no RDO',
       !!ocupacao && ocupacao.largura > 0.75 && ocupacao.altura > 0.4,
       JSON.stringify(ocupacao));

    const recado = await p.textContent('#mensagem');
    ok('confirma com o código do registro', recado.includes('A1B2C3D4'), recado);
    ok('e avisa que era a última assinatura',
       recado.includes('assinado por todos'), recado);
    ok('o quadro de assinar some — não dá para assinar duas vezes',
       await p.isHidden('#cartaoAssinar'));
    ok('firma traçada no quadro não leva observação de imagem importada',
       env && !env.observacao, env && env.observacao);
    await ctx.close();
  }

  // ------------------------------------------- importar a imagem da firma
  /* PEDIDO DA FISCALIZAÇÃO: o fiscal assina num computador de mesa, e a
     firma desenhada com o mouse não é a assinatura dele. Ele tem a imagem —
     então ela pode ser importada. Aqui a imagem é a de pior caso que chega
     de verdade: foto de papel, com o fundo cinzento e sombra de um lado. */
  {
    console.log('\nImportar a imagem da assinatura');
    const { ctx, p, enviadas } = await abrirPagina(navegador, (params) =>
      params.action === 'rdoAssinaturaGravar'
        ? { ok: true, assinadoEm: '2026-08-25 10:30:00', codigo: 'A1B2C3D4', faltam: 0,
            nomeAssinante: params.nome }
        : respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    ok('o campo de importar aparece junto do quadro', await p.isVisible('label[for="arquivoFirma"]'));

    const foto = await fotoDeFirma(p, { tinta: true });
    await p.setInputFiles('#arquivoFirma',
      { name: 'assinatura-fiscal.jpg', mimeType: 'image/jpeg', buffer: foto });
    await p.waitForSelector('#quadro.com-imagem', { timeout: 15000 }).catch(() => {});
    ok('a imagem entra no quadro', await p.isVisible('#quadro.com-imagem'));
    ok('e o quadro passa a ter a firma',
       await p.evaluate(() => {
         const c = document.getElementById('tela');
         const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
         let tinta = 0;
         for (let i = 0; i < d.length; i += 4) if (d[i] < 120) tinta++;
         return tinta > 200;
       }));
    ok('a dica diz qual arquivo está no quadro',
       (await p.textContent('#dicaImportar')).includes('assinatura-fiscal.jpg'),
       await p.textContent('#dicaImportar'));
    ok('a imagem sozinha não libera — o nome e o "li e assino" continuam valendo',
       await p.isDisabled('#btAssinar'));

    await p.fill('#nome', 'William Botelho');
    await p.check('#concordo');
    await p.waitForFunction(() => !document.getElementById('btAssinar').disabled,
                            null, { timeout: 10000 }).catch(() => {});
    ok('com nome e "li e assino", libera', await p.isEnabled('#btAssinar'));
    await p.click('#btAssinar');
    await p.waitForSelector('#mensagem.feito', { timeout: 15000 });

    const env = enviadas.filter(e => e.action === 'rdoAssinaturaGravar')[0];
    ok('sobe um PNG, como a firma desenhada',
       !!env && env.assinatura.indexOf('data:image/png;base64,') === 0, env && env.assinatura.slice(0, 40));
    const medida = await p.evaluate(async (uri) => {
      const img = new Image();
      await new Promise(r => { img.onload = r; img.src = uri; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let x1 = cv.width, y1 = cv.height, x2 = -1, y2 = -1, cinza = 0;
      for (let y = 0; y < cv.height; y++) {
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (d[i] < 200) {
            if (x < x1) x1 = x; if (x > x2) x2 = x;
            if (y < y1) y1 = y; if (y > y2) y2 = y;
          } else if (d[i] < 245) cinza++;
        }
      }
      return { w: img.width, h: img.height, cinza: cinza / (cv.width * cv.height),
               largura: x2 < 0 ? 0 : (x2 - x1) / cv.width, altura: x2 < 0 ? 0 : (y2 - y1) / cv.height };
    }, env.assinatura);
    ok('no mesmo 600×200 do quadro do PDF', medida.w === 600 && medida.h === 200, JSON.stringify(medida));
    ok('o papel cinzento da foto virou branco', medida.cinza < 0.02, JSON.stringify(medida));
    ok('e a firma enche o quadro, recortada no traço',
       medida.largura > 0.75 || medida.altura > 0.75, JSON.stringify(medida));
    ok('a observação registra que a firma veio de imagem importada, e qual',
       !!env && /imagem importada/.test(env.observacao) && env.observacao.includes('assinatura-fiscal.jpg'),
       env && env.observacao);
    await ctx.close();
  }
  {
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    await p.fill('#nome', 'William Botelho');
    await p.check('#concordo');
    await p.setInputFiles('#arquivoFirma',
      { name: 'folha-em-branco.png', mimeType: 'image/png', buffer: await fotoDeFirma(p, { tinta: false }) });
    await p.waitForSelector('#dicaImportar.erro', { timeout: 15000 }).catch(() => {});
    ok('imagem sem firma nenhuma é recusada, dizendo por quê',
       (await p.getAttribute('#dicaImportar', 'class') || '').includes('erro') &&
       (await p.textContent('#dicaImportar')).includes('traço'),
       await p.textContent('#dicaImportar'));
    ok('e não libera o botão', await p.isDisabled('#btAssinar'));

    await p.setInputFiles('#arquivoFirma',
      { name: 'assinatura.jpg', mimeType: 'image/jpeg', buffer: await fotoDeFirma(p, { tinta: true }) });
    await p.waitForSelector('#quadro.com-imagem', { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(() => !document.getElementById('btAssinar').disabled,
                            null, { timeout: 10000 }).catch(() => {});
    ok('com uma imagem boa em seguida, o erro some e o botão libera',
       await p.isEnabled('#btAssinar') &&
       !((await p.getAttribute('#dicaImportar', 'class')) || '').includes('erro'));
    await p.click('#btLimpar');
    ok('apagar tira a imagem do quadro', await p.isHidden('#quadro.com-imagem'));
    ok('e trava o botão de novo', await p.isDisabled('#btAssinar'));
    ok('o quadro volta a ficar em branco',
       await p.evaluate(() => {
         const c = document.getElementById('tela');
         const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
         for (let i = 0; i < d.length; i += 4) if (d[i] < 200) return false;
         return true;
       }));
    await ctx.close();
  }

  // --------------------------------------------------- falha ao enviar
  {
    console.log('\nQuando o sinal cai na hora de enviar');
    const { ctx, p } = await abrirPagina(navegador, (params) =>
      params.action === 'rdoAssinaturaGravar' ? null : respostaAbrir());
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    await p.fill('#nome', 'Walter Botelho');
    await rabiscar(p);
    await p.check('#concordo');
    await p.click('#btAssinar');
    await p.waitForSelector('#mensagem.erro', { timeout: 15000 });

    ok('avisa a falha', (await p.textContent('#mensagem')).length > 10);
    ok('o quadro de assinar CONTINUA na tela',
       await p.isVisible('#cartaoAssinar'));
    ok('o botão volta a funcionar — dá para tentar de novo sem redesenhar',
       await p.isEnabled('#btAssinar'));
    ok('o traço não foi apagado',
       await p.evaluate(() => {
         const c = document.getElementById('tela');
         const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
         for (let i = 0; i < d.length; i += 4) if (d[i] < 200) return true;
         return false;
       }));
    await ctx.close();
  }

  // ------------------------------------------------------- já assinado
  {
    console.log('\nQuem já assinou');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir({
      assinada: true, assinadoEm: '2026-08-25 09:12:00', nomeAssinante: 'Walter Botelho' }));
    await p.waitForSelector('#mensagem:not(.oculto)', { timeout: 15000 });
    ok('não vê o quadro de assinar de novo', await p.isHidden('#cartaoAssinar'));
    ok('e é avisado de quando assinou',
       (await p.textContent('#mensagem')).includes('2026-08-25 09:12'),
       await p.textContent('#mensagem'));
    ok('mas continua podendo ler o RDO', await p.isVisible('#cartaoRdo'));
    await ctx.close();
  }

  // ------------------------------------------ o link é a porta que fica aberta
  /* O MESMO LINK QUE ASSINA BAIXA O RDO A QUALQUER MOMENTO. Anexo de e-mail
     se perde e nunca é a via mais nova; `rdoAssinaturaAbrir` sempre serviu o
     PDF que está DEPOSITADO, então depois que o app repõe o depósito com as
     firmas é a via assinada que este endereço entrega.

     O que a página NÃO pode fazer é entregar calado o arquivo velho a quem
     acabou de assinar: nos minutos entre a firma e a reposição do depósito,
     o que está para download é o RDO SEM a assinatura dele. */
  /* O CELULAR GIROU NO MEIO DA ASSINATURA. O quadro muda de tamanho na
     tela, mas o bitmap com o traço já feito fica — e o dedo tem de continuar
     caindo onde a tinta aparece. Antes o ponto era lido em pixels da tela, e
     depois de girar o traço novo saía deslocado do dedo. */
  {
    console.log('\nO celular gira no meio da assinatura');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoRdo:not(.oculto)', { timeout: 15000 });
    await p.setViewportSize({ width: 390, height: 800 });
    await p.waitForTimeout(300);
    await p.locator('#tela').scrollIntoViewIfNeeded();
    let c = await p.locator('#tela').boundingBox();
    await p.mouse.move(c.x + 10, c.y + 10); await p.mouse.down(); await p.mouse.move(c.x + 30, c.y + 20); await p.mouse.up();
    await p.setViewportSize({ width: 800, height: 390 });   // girou
    await p.waitForTimeout(300);
    await p.locator('#tela').scrollIntoViewIfNeeded();
    c = await p.locator('#tela').boundingBox();
    // toca no MEIO do quadro: a tinta tem de nascer no meio do bitmap
    await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down();
    await p.mouse.move(c.x + c.width / 2 + 4, c.y + c.height / 2); await p.mouse.up();
    const meio = await p.evaluate(() => {
      const t = document.getElementById('tela'), d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data;
      let x1 = t.width, x2 = -1;
      const y = Math.round(t.height / 2);
      for (let yy = y - 4; yy <= y + 4; yy++) for (let x = 0; x < t.width; x++) {
        if (d[(yy * t.width + x) * 4] < 200) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); }
      }
      return x2 < 0 ? null : ((x1 + x2) / 2) / t.width;
    });
    ok('o traço depois de girar cai onde o dedo tocou', meio !== null && Math.abs(meio - 0.5) < 0.05, meio);
    await ctx.close();
  }
  {
    console.log('\nQual via do RDO está para baixar');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir());
    await p.waitForSelector('#cartaoRdo:not(.oculto)', { timeout: 15000 });
    ok('quem ainda não assinou é mandado guardar o link',
       (await p.textContent('#dicaVia')).includes('Guarde este link'),
       await p.textContent('#dicaVia'));
    await ctx.close();
  }
  {
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir({
      assinada: true, assinadoEm: '2026-08-25 09:12:00', nomeAssinante: 'Walter Botelho',
      pdfComFirmas: false }));
    await p.waitForSelector('#cartaoRdo:not(.oculto)', { timeout: 15000 });
    ok('quem assinou há pouco é avisado de que esta via ainda é a de antes',
       (await p.textContent('#dicaVia')).includes('antes da sua assinatura'),
       await p.textContent('#dicaVia'));
    ok('e de que basta voltar pelo mesmo link',
       (await p.textContent('#dicaVia')).includes('mesmo link'));
    await ctx.close();
  }
  {
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir({
      assinada: true, assinadoEm: '2026-08-25 09:12:00', nomeAssinante: 'Walter Botelho',
      pdfComFirmas: true }));
    await p.waitForSelector('#cartaoRdo:not(.oculto)', { timeout: 15000 });
    ok('e quando o depósito já tem as firmas, o link entrega a via assinada',
       (await p.textContent('#dicaVia')).includes('via com as assinaturas'),
       await p.textContent('#dicaVia'));
    ok('o botão de baixar continua à mão', await p.isVisible('#baixar'));
    await ctx.close();
  }
  {
    /* E o aviso muda NA HORA de assinar: até o clique, a resposta dizia
       "ainda não assinado"; depois dele, o que está para download passou a
       ser a via de antes da firma que acabou de entrar. */
    let jaAssinou = false;
    const { ctx, p } = await abrirPagina(navegador, (params) => {
      if (params.action === 'rdoAssinaturaGravar') {
        jaAssinou = true;
        return { ok: true, assinadoEm: '2026-08-25 10:30:00', codigo: 'A1B2C3D4',
                 faltam: 0, nomeAssinante: params.nome };
      }
      return respostaAbrir({ assinada: jaAssinou, pdfComFirmas: false });
    });
    await p.waitForSelector('#cartaoAssinar:not(.oculto)', { timeout: 15000 });
    ok('antes de assinar, o aviso é o de guardar o link',
       (await p.textContent('#dicaVia')).includes('Guarde este link'));
    await p.fill('#nome', 'Walter Botelho');
    await rabiscar(p);
    await p.check('#concordo');
    await p.click('#btAssinar');
    await p.waitForFunction(
      () => (document.getElementById('dicaVia').textContent || '').indexOf('antes da sua') !== -1,
      null, { timeout: 15000 }).catch(() => {});
    ok('depois de assinar, o aviso passa a ser o da via que ficou para trás',
       (await p.textContent('#dicaVia')).includes('antes da sua assinatura'),
       await p.textContent('#dicaVia'));
    await ctx.close();
  }

  // ------------------------------------------------------- links ruins
  {
    console.log('\nLink que não presta');
    const { ctx, p } = await abrirPagina(navegador,
      () => ({ ok: false, error: 'Link de assinatura inválido ou já cancelado.' }));
    await p.waitForSelector('#mensagem.erro', { timeout: 15000 });
    ok('diz que o link não vale',
       (await p.textContent('#mensagem')).includes('inválido'));
    ok('e não oferece nada para assinar', await p.isHidden('#cartaoAssinar'));
    await ctx.close();
  }
  {
    const { ctx, p, enviadas } = await abrirPagina(navegador, () => respostaAbrir(), '');
    await p.waitForSelector('#mensagem.erro', { timeout: 15000 });
    ok('endereço sem o código do convite nem chama o servidor', enviadas.length === 0);
    ok('e explica o que fazer',
       (await p.textContent('#mensagem')).includes('e-mail'),
       await p.textContent('#mensagem'));
    await ctx.close();
  }

  // -------------------------------------------------- RDO ainda sem PDF
  {
    console.log('\nDia cujo PDF ainda não foi depositado');
    const { ctx, p } = await abrirPagina(navegador, () => respostaAbrir({
      pdf: undefined, pdfNome: undefined, semPdf: true,
      aviso: 'O PDF deste RDO ainda não foi depositado pelo app.' }));
    await p.waitForSelector('#mensagem:not(.oculto)', { timeout: 15000 });
    ok('avisa que o relatório ainda não está lá',
       (await p.textContent('#mensagem')).includes('ainda não foi depositado'));
    ok('e não mostra folha nenhuma', await p.isHidden('#cartaoRdo'));
    await ctx.close();
  }

  await navegador.close();

  // =================================================================
  // O OUTRO LADO: o PDF oficial sai com a firma DENTRO do quadro
  // -----------------------------------------------------------------
  // Guardar a assinatura não serve de nada se ela não chegar ao papel que
  // a fiscalização arquiva. Quem desenha o RDO é o app, então é o app de
  // verdade que tem de provar isto — com o RDO gerado e lido de volta.
  // =================================================================
  console.log('\nO PDF oficial com as firmas');
  await comOAppDeVerdade();

  console.log(falhas ? `\n${falhas} FALHA(S)\n` : '\nTudo certo.\n');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// ------------------------------------------------------------------
const HOJE_ISO = (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
                       '-' + String(d.getDate()).padStart(2, '0'))(new Date());

const csvEsc = v => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
const CSV_DIARIO = [
  'ID,Data,Clima_Manha,Clima_Tarde,Clima_Noite,Efetivo_JSON,Equipamentos_JSON,Ocorrencias,' +
  'Observacoes_Gerais,Apontador_Diurno,Apontador_Noturno,Obra,numero_rdo',
  ['D0128', HOJE_ISO, 'Bom', 'Bom', 'Bom',
   JSON.stringify({ padrao_diurno: { pedreiro: 6, servente: 10 } }),
   JSON.stringify({ padrao_diurno: { escavadeira_hidraulica: 1 } }),
   'Sem ocorrências.', 'Concretagem liberada.', 'Carlos Apontador', '', 'teotonio', '128',
  ].map(csvEsc).join(','),
].join('\n');

/* Uma assinatura de mentira, mas um PNG DE VERDADE — montado aqui, byte a
   byte, porque o jsPDF recusa qualquer outra coisa e é exatamente isso que
   este teste existe para provar: que o traço vira imagem no documento. */
function pngDeRabisco() {
  const zlib = require('zlib');
  const crc = buf => {
    let c = ~0;
    for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
    return ~c >>> 0;
  };
  const bloco = (tipo, dados) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(dados.length);
    const t = Buffer.from(tipo, 'latin1');
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, dados])));
    return Buffer.concat([len, t, dados, c]);
  };
  const W = 60, H = 20;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;   // 8 bits, RGB
  const linhas = [];
  for (let y = 0; y < H; y++) {
    const l = Buffer.alloc(1 + W * 3, 255); l[0] = 0;                             // fundo branco
    for (let x = 0; x < W; x++) {
      if (Math.abs(y - (10 + 6 * Math.sin(x / 6))) < 2.2) {                       // o rabisco
        l[1 + x * 3] = 16; l[2 + x * 3] = 24; l[3 + x * 3] = 40;
      }
    }
    linhas.push(l);
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloco('IHDR', ihdr),
    bloco('IDAT', zlib.deflateSync(Buffer.concat(linhas))),
    bloco('IEND', Buffer.alloc(0)),
  ]);
  return 'data:image/png;base64,' + png.toString('base64');
}
const PNG_ASSINATURA = pngDeRabisco();

const FIRMAS = [
  { papel: 'engenheiro', rotulo: 'Engenheiro — Gestor Engenharia', nome: '', email: 'eng@x.com',
    status: 'assinada', assinadoEm: '2026-08-25 09:12:00', nomeAssinante: 'Paulo Facanha',
    codigo: 'A1B2C3D4', link: 'https://x/assinar.html?t=abc', imagem: PNG_ASSINATURA },
  { papel: 'fiscalizacao', rotulo: 'Cliente / Fiscalização — SP OBRAS', nome: '', email: 'fis@y.com',
    status: 'pendente', assinadoEm: '', nomeAssinante: '', codigo: 'E5F6A7B8',
    link: 'https://x/assinar.html?t=def' },
  /* A supervisão NÃO está aqui: ela assina a mão. É o que faz o quadro dela
     no PDF ter de continuar saindo em branco, com a linha e a data. */
];

function camposMultipart(corpo) {
  const out = {};
  const fim = corpo.indexOf('\r\n');
  if (fim === -1) return out;
  const boundary = corpo.slice(0, fim);
  corpo.split(boundary).forEach(bloco => {
    const m = bloco.match(/name="([^"]+)"\r\n\r\n([\s\S]*?)\r\n$/);
    if (m) out[m[1]] = m[2];
  });
  return out;
}

/* Gera o PDF oficial do dia no app de verdade e devolve o que o desenho
   produziu: o texto de cada folha, quantas imagens entraram e o que foi
   depositado no backend. */
async function gerarEler(pagina, capturadas, data) {
  const espera = pagina.waitForEvent('download', { timeout: 60000 });
  await pagina.evaluate(d => gerarPDFDiario(d), data);
  const arq = await espera;
  const destino = require('path').join(require('os').tmpdir(), 'rdo-assinatura-teste.pdf');
  await arq.saveAs(destino);
  const b64 = require('fs').readFileSync(destino).toString('base64');

  await pagina.addScriptTag({ url: '/vendor/pdfjs/pdf.min.js' }).catch(() => {});
  return pagina.evaluate(async (base64) => {
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js';
    const doc = await lib.getDocument({
      data: Uint8Array.from(atob(base64), c => c.charCodeAt(0)) }).promise;
    let texto = '', imagens = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const pg = await doc.getPage(n);
      texto += (await pg.getTextContent()).items.map(i => i.str).join(' ') + '\n';
      const ops = await pg.getOperatorList();
      ops.fnArray.forEach(f => {
        if (f === lib.OPS.paintImageXObject || f === lib.OPS.paintJpegXObject) imagens++;
      });
    }
    return { texto, imagens };
  }, b64);
}

async function comOAppDeVerdade() {
  const s = await H.abrir({ diario: CSV_DIARIO, logar: { usuario: 'Leonardo', perfil: 'admin' } });
  const capturadas = [];
  let firmasLigadas = false;
  let depositoFalha = false;      // o servidor recusando o depósito do PDF
  let noDeposito = 0;             // -1 = o servidor não tem RDO nenhum daquele dia
  /* De onde veio a firma do engenheiro: 'link' (ele abriu e assinou) ou
     'arquivada' (o servidor aplicou a firma guardada). É o que o painel
     tem de distinguir na tela. */
  let origemEngenheiro = 'link';

  await s.p.route('**://script.google.com/**', async rota => {
    const req = rota.request();
    const u = new URL(req.url());
    const cb = u.searchParams.get('callback');
    let params = {};
    u.searchParams.forEach((v, k) => { params[k] = v; });
    if (req.method() === 'POST') {
      const buf = req.postDataBuffer();
      if (buf) params = camposMultipart(buf.toString('utf8'));
    }
    capturadas.push(params);
    let corpo = { ok: true, fileId: 'arquivo-falso' };
    if (params.action === 'rdoPdfDoDia' && depositoFalha) {
      corpo = { ok: false, error: 'Servidor ocupado gravando outro lançamento. Tente de novo.' };
    }
    if (params.action === 'rdoEnviarParaAssinatura') {
      corpo = { ok: true, data: params.data, para: ['a@x.com', 'b@y.com'] };
    }
    if (params.action === 'rdoDiagEmail') {
      corpo = { ok: true, data: params.data,
                destinatarios: ['obra@x.com', 'eng@x.com', 'fis@y.com'],
                listaVemDe: 'Propriedade RDO_EMAILS', cotaRestante: 87,
                pdfDepositado: true, assinaturasNoDeposito: 1,
                saiuEm: '2026-09-10 08:00', saiuPara: ['obra@x.com'], horaDoEnvio: 8 };
    }
    if (params.action === 'rdoFirmasArquivadas') {
      corpo = { ok: true, firmas: [{ papel: 'engenheiro',
        rotulo: 'Engenheiro — Gestor Engenharia', nomeCadastro: 'Marcio Santana dos Santos',
        arquivada: false, armada: false, nome: '', autorizadaPor: '', autorizadaEm: '',
        /* A firma que ele JÁ DEU num RDO. É a porta sem câmera: a tela tem
           de oferecê-la, e arquivar tem de mandar o ponteiro dela. */
        anteriores: [{ data: '2026-08-21', obra: 'teotonio', nome: 'Marcio Santana dos Santos',
                       assinadoEm: '2026-08-22 08:31:00', ponteiro: 'drive_id:firma-ja-dada',
                       imagem: PNG_ASSINATURA }] }] };
    }
    if (params.action === 'rdoAssinaturasDoDia') {
      const comOrigem = FIRMAS.map(f => Object.assign({}, f,
        f.papel === 'engenheiro' ? { origem: origemEngenheiro } : { origem: '' }));
      corpo = firmasLigadas
        ? { ok: true, assinaturas: comOrigem, assinadas: 1, noDeposito: noDeposito }
        : { ok: true, assinaturas: FIRMAS.map(f => Object.assign({}, f,
              { status: 'pendente', assinadoEm: '', nomeAssinante: '', imagem: undefined })),
            assinadas: 0, noDeposito: noDeposito };
    }
    rota.fulfill(cb
      ? { status: 200, contentType: 'application/javascript', body: cb + '(' + JSON.stringify(corpo) + ')' }
      : { status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
  });

  // 1) sem firma nenhuma — é o RDO de sempre, para servir de régua
  const semFirma = await gerarEler(s.p, capturadas, HOJE_ISO);
  ok('sem assinatura online, o RDO sai como sempre saiu',
     semFirma.texto.includes('ASSINATURAS') && !semFirma.texto.includes('Paulo Facanha'));

  // 2) com a firma do engenheiro registrada
  firmasLigadas = true;
  await s.p.evaluate(() => { _ASSIN_RDO = { obra: '', data: '', lista: [], noDeposito: -1, em: 0 }; });
  const comFirma = await gerarEler(s.p, capturadas, HOJE_ISO);

  ok('o nome de quem assinou sai embaixo da linha',
     comFirma.texto.includes('Paulo Facanha'), comFirma.texto.slice(-400));
  ok('com a hora e o código do registro — é como se confere a firma',
     comFirma.texto.includes('2026-08-25 09:12') && comFirma.texto.includes('A1B2C3D4'));
  ok('o traço vira imagem dentro do quadro',
     comFirma.imagens === semFirma.imagens + 1,
     'antes ' + semFirma.imagens + ', depois ' + comFirma.imagens);
  ok('quem ainda não assinou continua com a linha para assinar de caneta',
     comFirma.texto.includes('CLIENTE / FISCALIZAÇÃO'), comFirma.texto.slice(-400));
  ok('e o quadro da supervisão, que assina a mão, continua na folha',
     comFirma.texto.includes('SUPERVISÃO'), comFirma.texto.slice(-400));
  ok('o quadro do fiscal NÃO ganhou o nome do engenheiro',
     (comFirma.texto.match(/Paulo Facanha/g) || []).length === 1);

  const depositos = capturadas.filter(c => c.action === 'rdoPdfDoDia');
  ok('o depósito conta as firmas desenhadas — é o que dispara o RDO assinado',
     depositos.length >= 2 && depositos[depositos.length - 1].assinaturas === '1',
     JSON.stringify(depositos.map(d => d.assinaturas)));
  ok('e o depósito do PDF sem firma contou zero',
     depositos[0] && depositos[0].assinaturas === '0', depositos[0] && depositos[0].assinaturas);

  /* O painel na tela do RDO: é onde o escritório vê que o fiscal ainda não
     assinou, e de onde tira o link dele quando o e-mail se perdeu. */
  await s.p.evaluate(() => {
    DIARIO_V4 = null; DIARIO_TURNO_ATIVO = null;
    STATE.currentPage = '';            // navigate() sai fora se a página já for a atual
    navigate('rdodiario');
  });
  await s.p.waitForFunction(
    () => { const e = document.getElementById('rdoAssinaturasPainel');
            return e && e.textContent.indexOf('Consultando') === -1; },
    null, { timeout: 20000 }).catch(() => {});
  const painel = await s.p.textContent('#rdoAssinaturasPainel').catch(() => '');
  ok('a tela do RDO mostra quem já assinou', painel.includes('Paulo Facanha'), painel);
  ok('e quem ainda falta', painel.includes('pendente'), painel);
  ok('com a conta de quantas firmas já entraram',
     painel.includes('1 de 2'), painel);
  ok('a supervisão não aparece no painel — não é ela que assina pelo link',
     !painel.includes('Supervisão'), painel);
  ok('e o botão de copiar o link só aparece para quem ainda não assinou',
     (await s.p.locator('#rdoAssinaturasPainel button[onclick^="copiarLinkAssinatura"]').count()) === 1,
     await s.p.locator('#rdoAssinaturasPainel button[onclick^="copiarLinkAssinatura"]').count());

  /* MANDAR AGORA. O e-mail das 6h30 leva o RDO de ONTEM, uma vez: o domingo e
     o feriado sem serviço, lançados depois, já perderam o gatilho deles.
     Sem este botão, mandá-los exige o editor do Apps Script — e a folha
     fica sem as firmas que o contrato exige. */
  ok('o escritório tem, na tela do dia, o botão de mandar o RDO para assinatura',
     (await s.p.locator('#btnEnviarAssinatura').count()) === 1);

  s.p.on('dialog', d => d.accept());
  const antes = capturadas.length;
  await s.p.locator('#btnEnviarAssinatura').click();
  // desenhar o PDF e subi-lo leva tempo: espera o pedido aparecer, não um prazo fixo
  for (let i = 0; i < 60 &&
       !capturadas.slice(antes).some(c => c.action === 'rdoEnviarParaAssinatura'); i++) {
    await s.p.waitForTimeout(500);
  }
  await s.p.waitForTimeout(800);
  const depois = capturadas.slice(antes);
  const envio = depois.filter(c => c.action === 'rdoEnviarParaAssinatura');
  ok('apertar o botão manda o dia que está na tela',
     envio.length === 1 && envio[0].data === HOJE_ISO && envio[0].obra === 'teotonio',
     JSON.stringify(envio.map(e => ({ data: e.data, obra: e.obra }))));
  /* O servidor não desenha o RDO — quem desenha é este navegador. Mandar sem
     repor o depósito anexaria o PDF velho, ou nenhum. */
  const iDep = depois.findIndex(c => c.action === 'rdoPdfDoDia');
  const iEnv = depois.findIndex(c => c.action === 'rdoEnviarParaAssinatura');
  ok('e repõe o PDF do dia ANTES de mandar — o anexo é o desenho de agora',
     iDep !== -1 && iDep < iEnv, 'depósito=' + iDep + ' envio=' + iEnv);
  ok('manda uma vez só: pedido demorado não pode virar dois e-mails para a fiscalização',
     envio.length === 1, envio.length + ' envios');

  /* "PARA QUEM ESSE RDO FOI, AFINAL?" — a pergunta que aparece quando o RDO
     chega a uns e não a outros. Até aqui só o editor do Apps Script
     respondia, e ninguém abre o editor do celular no meio do dia. */
  await s.p.locator('#rdoAssinaturasPainel button[onclick^="conferirEnvioRDO"]').click();
  await s.p.waitForFunction(
    () => { const e = document.getElementById('rdoEnvioDiag');
            return e && e.textContent.indexOf('Conferindo') === -1 && e.textContent.trim() !== ''; },
    null, { timeout: 20000 }).catch(() => {});
  const diag = await s.p.textContent('#rdoEnvioDiag').catch(() => '');
  ok('a conferência pede o dia que está na tela',
     capturadas.some(c => c.action === 'rdoDiagEmail' && c.data === HOJE_ISO));
  ok('e mostra para quem o RDO daquele dia REALMENTE saiu',
     diag.includes('obra@x.com') && diag.includes('2026-09-10 08:00'), diag);
  ok('com a lista de destinatários e de onde ela veio — Propriedade esquecida engana',
     diag.includes('fis@y.com') && diag.includes('Propriedade RDO_EMAILS'), diag);
  ok('e diz se o PDF do dia está guardado no servidor',
     /guardado/.test(diag), diag);

  /* O DEPÓSITO QUE FALHA NÃO PODE TRANCAR O DIA QUE JÁ ESTÁ GUARDADO.
     Subir 300 KB do 4G do canteiro é o passo mais frágil do caminho; travar
     o envio nele deixava parado justamente o RDO que o servidor já tinha —
     e a mensagem mandava conferir o sinal quando o problema era outro. */
  depositoFalha = true;
  const antesFalha = capturadas.length;
  await s.p.locator('#btnEnviarAssinatura').click();
  for (let i = 0; i < 60 &&
       !capturadas.slice(antesFalha).some(c => c.action === 'rdoEnviarParaAssinatura'); i++) {
    await s.p.waitForTimeout(500);
  }
  await s.p.waitForTimeout(800);
  const depoisFalha = capturadas.slice(antesFalha);
  ok('depósito recusado não impede o envio quando o servidor já tem o RDO do dia',
     depoisFalha.filter(c => c.action === 'rdoEnviarParaAssinatura').length === 1,
     JSON.stringify(depoisFalha.map(c => c.action)));

  // Sem NADA guardado no servidor, o e-mail sairia sem anexo: aí não vai.
  noDeposito = -1;
  await s.p.evaluate(() => {
    _ASSIN_RDO = { obra: '', data: '', lista: [], noDeposito: -1, em: 0 };
  });
  await s.p.evaluate(d => pintarAssinaturasRDO(d), HOJE_ISO);
  await s.p.waitForFunction(() => _ASSIN_RDO.noDeposito === -1, null, { timeout: 20000 }).catch(() => {});
  const antesSemNada = capturadas.length;
  await s.p.locator('#btnEnviarAssinatura').click();
  await s.p.waitForTimeout(4000);
  ok('mas SEM depósito nenhum o envio é barrado — e-mail de RDO sem o RDO não vale nada',
     capturadas.slice(antesSemNada).every(c => c.action !== 'rdoEnviarParaAssinatura'),
     JSON.stringify(capturadas.slice(antesSemNada).map(c => c.action)));
  depositoFalha = false;
  noDeposito = 0;

  // Quem preenche o dia no canteiro não é quem o manda para a fiscalização.
  await s.p.evaluate(() => {
    // marca o painel de agora: a espera abaixo é pelo painel NOVO, não por
    // este, que já está pintado e passaria na conferência sem nada ter mudado
    document.getElementById('rdoAssinaturasPainel').dataset.velho = '1';
    STATE.perfilLogado = 'campo';
    _ASSIN_RDO = { obra: '', data: '', lista: [], noDeposito: -1, em: 0 };
    STATE.currentPage = ''; navigate('rdodiario');
  });
  await s.p.waitForFunction(
    () => { const e = document.getElementById('rdoAssinaturasPainel');
            return e && !e.dataset.velho && e.textContent.indexOf('Consultando') === -1; },
    null, { timeout: 20000 }).catch(() => {});
  ok('o apontador não vê o botão de mandar — ele preenche o dia, não o envia',
     (await s.p.locator('#btnEnviarAssinatura').count()) === 0);

  /* ================================================================
     A FIRMA ARQUIVADA DO ENGENHEIRO
     ----------------------------------------------------------------
     O engenheiro responsável assina TODO RDO. A firma dele fica guardada
     no servidor, com a autorização do titular registrada, e é aplicada
     sozinha — para a FISCALIZAÇÃO ser a única que ainda assina por link.

     Do lado do app, duas coisas têm de valer:

     1. A FOTO DA FIRMA É LIMPA AQUI, no aparelho. Ela chega como foto de
        papel — fundo de papel, sombra da mão, tinta azul. Solta dentro do
        quadro do PDF isso vira um retângulo cinzento por cima da linha da
        assinatura. Então o papel vira branco, a tinta fica, e o recorte é
        do traço. É código de pixel: só prova no navegador de verdade.
     2. QUEM OLHA O PAINEL TEM DE VER A ORIGEM. Um traço aplicado por
        autorização não pode se apresentar como o traço que a pessoa deu
        naquele dia.
     ================================================================ */
  console.log('\nA firma arquivada do engenheiro');

  /* A "foto" da firma: papel acinzentado com sombra de um lado (o celular
     no canteiro nunca fotografa iluminado por igual) e o traço escuro num
     canto — nunca no meio, nunca ocupando a folha, que é o caso real. */
  const limpar = (desenho) => s.p.evaluate(async (d) => {
    const cv = document.createElement('canvas');
    cv.width = 1000; cv.height = 1400;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 1000, 1400);
    g.addColorStop(0, '#efece4'); g.addColorStop(1, '#cfccc4');   // papel com sombra
    c.fillStyle = g; c.fillRect(0, 0, 1000, 1400);
    if (d === 'traco') {
      c.strokeStyle = '#1f2a6b'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(220, 620);
      for (let i = 1; i <= 24; i++) {
        c.lineTo(220 + i * 14, 620 + 70 * Math.sin(i / 1.7));
      }
      c.stroke();
    }
    const img = new Image();
    await new Promise(r => { img.onload = r; img.src = cv.toDataURL('image/png'); });
    const png = firmaLimparFoto(img);
    if (!png) return null;

    // Lê o resultado de volta: é o PNG que vai subir e sair no PDF.
    const saida = new Image();
    await new Promise(r => { saida.onload = r; saida.src = png; });
    const cv2 = document.createElement('canvas');
    cv2.width = saida.width; cv2.height = saida.height;
    const c2 = cv2.getContext('2d', { willReadFrequently: true });
    c2.drawImage(saida, 0, 0);
    const px = c2.getImageData(0, 0, cv2.width, cv2.height).data;
    let escuros = 0, x1 = cv2.width, x2 = -1, y1 = cv2.height, y2 = -1;
    for (let y = 0; y < cv2.height; y++) {
      for (let x = 0; x < cv2.width; x++) {
        const i = (y * cv2.width + x) * 4;
        if (px[i] < 120) {
          escuros++;
          if (x < x1) x1 = x; if (x > x2) x2 = x;
          if (y < y1) y1 = y; if (y > y2) y2 = y;
        }
      }
    }
    const canto = (x, y) => { const i = (y * cv2.width + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
    return { largura: cv2.width, altura: cv2.height, escuros,
             cantoSE: canto(cv2.width - 2, cv2.height - 2), cantoNO: canto(1, 1),
             largTraco: x2 - x1, altTraco: y2 - y1, prefixo: png.slice(0, 22) };
  }, desenho);

  const limpa = await limpar('traco');
  ok('a foto da firma vira o PNG 600×200 do quadro do PDF',
     !!limpa && limpa.largura === 600 && limpa.altura === 200 &&
     limpa.prefixo === 'data:image/png;base64,', JSON.stringify(limpa && limpa.prefixo));
  /* O papel tem de sair BRANCO PURO. Um cinza de 240 é invisível na tela e
     um retângulo evidente dentro do quadro branco do PDF — foi por isso que
     a limpeza mede o branco na própria foto em vez de usar um limiar fixo. */
  ok('o papel some: o fundo sai branco puro, inclusive na parte sombreada',
     !!limpa && limpa.cantoNO.every(v => v === 255) && limpa.cantoSE.every(v => v === 255),
     JSON.stringify(limpa && [limpa.cantoNO, limpa.cantoSE]));
  ok('e a tinta fica', !!limpa && limpa.escuros > 300, limpa && limpa.escuros);
  /* Sem recorte, o traço chega ao PDF do tamanho de uma linha de texto: a
     firma ocupa um canto da folha fotografada, não a folha. */
  ok('o traço é recortado e ampliado até encher o quadro',
     !!limpa && limpa.altTraco > 170 && limpa.largTraco > 400,
     limpa && limpa.largTraco + '×' + limpa.altTraco);

  ok('folha em branco não vira firma — nunca sobe um quadro vazio',
     (await limpar('nada')) === null);

  /* O painel: a origem da firma fica na tela. */
  origemEngenheiro = 'arquivada';
  noDeposito = 1;                   // o PDF guardado já traz a firma desenhada
  await s.p.evaluate(() => {
    STATE.perfilLogado = 'admin';
    _ASSIN_RDO = { obra: '', data: '', lista: [], noDeposito: -1, em: 0 };
  });
  await s.p.evaluate(d => pintarAssinaturasRDO(d), HOJE_ISO);
  await s.p.waitForFunction(
    () => { const e = document.getElementById('rdoAssinaturasPainel');
            return e && e.textContent.indexOf('firma arquivada') !== -1; },
    null, { timeout: 20000 }).catch(() => {});
  const painelFirma = await s.p.textContent('#rdoAssinaturasPainel').catch(() => '');
  ok('o painel marca quem está pré-assinado, em vez de deixar passar por firma do dia',
     painelFirma.includes('firma arquivada'), painelFirma);
  ok('e o rodapé diz que o link das 6h30 vai só para a fiscalização',
     /link das 6h30 vai para Cliente \/ Fiscalização/.test(painelFirma), painelFirma);
  ok('o escritório tem o botão de arquivar a firma',
     (await s.p.locator('#rdoAssinaturasPainel button[onclick^="abrirFirmaArquivada"]').count()) === 1);

  /* A trava que o servidor guarda, repetida na tela: a fiscalização não
     aparece como opção de firma arquivada. Ela é o aceite de quem recebe a
     obra — a contratada não assina por ela. */
  await s.p.locator('#rdoAssinaturasPainel button[onclick^="abrirFirmaArquivada"]').click();
  await s.p.waitForSelector('#firmaCorpo input#firmaNome', { timeout: 20000 }).catch(() => {});
  const modal = await s.p.textContent('#firmaCorpo').catch(() => '');
  ok('a tela de arquivar só oferece o engenheiro',
     modal.includes('Engenheiro') && !modal.includes('SP OBRAS'), modal);
  ok('e diz, na cara, que a fiscalização continua assinando pelo link',
     /fiscaliza..o continua assinando pelo link/i.test(modal), modal);
  ok('exige a autorização do titular antes de qualquer coisa',
     (await s.p.locator('#firmaAutorizado').count()) === 1);
  /* O MEDO DE QUEM LÊ ESTA TELA é ter de voltar aqui a cada RDO. Se ela não
     disser que é uma vez só, o recado não chega — e foi exatamente esse o
     mal-entendido que fez esta parte ser reescrita. */
  ok('e deixa claro que se guarda UMA vez, não a cada RDO',
     /uma vez e acabou/i.test(modal) && /todo RDO/i.test(modal), modal);

  /* AS DUAS PORTAS SEM CÂMERA. Fotografar a firma é o trabalho que o titular
     não quer ter: a foto é a última opção da tela, não a primeira. */
  ok('oferece a firma que ele já deu, para escolher olhando',
     (await s.p.locator('#firmaCorpo .firma-item img').count()) === 1);
  ok('e oferece guardar a próxima que ele der, sem foto nenhuma',
     (await s.p.locator('#firmaCorpo button[onclick^="armarFirmaArquivada"]').count()) === 1);
  ok('a foto não aparece de cara — é a saída de quem não tem as outras duas',
     (await s.p.locator('#firmaCorpo input#firmaFoto').count()) === 0 &&
     (await s.p.locator('#firmaCorpo button[onclick^="firmaAbrirFoto"]').count()) === 1);

  // Sem a autorização do titular, nada sai daqui — nem pela porta sem foto.
  const antesFirma = capturadas.length;
  await s.p.locator('#firmaCorpo button[onclick^="salvarFirmaArquivada"]').click();
  await s.p.waitForTimeout(600);
  ok('sem a autorização marcada, não manda nada para o servidor',
     capturadas.slice(antesFirma).every(c => c.action !== 'rdoFirmaArquivar'),
     JSON.stringify(capturadas.slice(antesFirma).map(c => c.action)));

  await s.p.locator('#firmaAutorizado').check();
  await s.p.locator('#firmaCorpo button[onclick^="salvarFirmaArquivada"]').click();
  for (let i = 0; i < 40 &&
       !capturadas.slice(antesFirma).some(c => c.action === 'rdoFirmaArquivar'); i++) {
    await s.p.waitForTimeout(250);
  }
  const arq = capturadas.slice(antesFirma).filter(c => c.action === 'rdoFirmaArquivar');
  ok('arquivar pela firma já dada manda o PONTEIRO dela, e nenhuma imagem',
     arq.length === 1 && arq[0].dePonteiro === 'drive_id:firma-ja-dada' && !arq[0].assinatura,
     JSON.stringify(arq.map(a => ({ dePonteiro: a.dePonteiro, temImagem: !!a.assinatura }))));
  ok('e leva o nome do titular junto',
     arq.length === 1 && arq[0].nome === 'Marcio Santana dos Santos', arq[0] && arq[0].nome);

  // A outra porta: armar para a próxima.
  /* Esperar o modal FECHAR antes de reabrir. O laço acima sai assim que o
     pedido aparece, que é ANTES de a resposta chegar e o modal se fechar
     sozinho — e o fechamento atrasado levava junto o modal recém-reaberto. */
  await s.p.waitForFunction(() => !document.getElementById('modalRDO'),
                            null, { timeout: 20000 }).catch(() => {});
  await s.p.evaluate(() => abrirFirmaArquivada());
  await s.p.waitForSelector('#firmaCorpo input#firmaNome', { timeout: 20000 }).catch(() => {});
  const antesArmar = capturadas.length;
  await s.p.locator('#firmaAutorizado').check();
  await s.p.locator('#firmaCorpo button[onclick^="armarFirmaArquivada"]').click();
  for (let i = 0; i < 40 &&
       !capturadas.slice(antesArmar).some(c => c.action === 'rdoFirmaArquivar'); i++) {
    await s.p.waitForTimeout(250);
  }
  const arm = capturadas.slice(antesArmar).filter(c => c.action === 'rdoFirmaArquivar');
  ok('armar manda armar=1, sem imagem e sem ponteiro',
     arm.length === 1 && arm[0].armar === '1' && !arm[0].assinatura && !arm[0].dePonteiro,
     JSON.stringify(arm.map(a => ({ armar: a.armar, temImagem: !!a.assinatura }))));

  await s.p.evaluate(() => fecharModalRDO());
  origemEngenheiro = 'link';

  // Quem preenche o dia no canteiro não arquiva firma de engenheiro.
  await s.p.evaluate(() => {
    STATE.perfilLogado = 'campo';
    _ASSIN_RDO = { obra: '', data: '', lista: [], noDeposito: -1, em: 0 };
  });
  await s.p.evaluate(d => pintarAssinaturasRDO(d), HOJE_ISO);
  await s.p.waitForTimeout(1500);
  ok('o apontador não vê o botão da firma arquivada',
     (await s.p.locator('#rdoAssinaturasPainel button[onclick^="abrirFirmaArquivada"]').count()) === 0);
  await s.p.evaluate(() => { STATE.perfilLogado = 'admin'; });

  ok('nenhum erro de página durante o teste', s.erros.length === 0, s.erros.join(' | '));
  await s.fechar();
}
