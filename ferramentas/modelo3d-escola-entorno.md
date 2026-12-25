# Escola e entorno medido no modelo 3D — registro para retomar

Dois pacotes de fora entram no visor como MÓDULOS (`js/modelo3d/modulos.js`, declarados em `modelo3d/teotonio/modulos.json`): só descem quando a
câmera chega perto (ou a camada é ligada) e saem da memória quando a camada é desligada.

| parte | código | dados | importador | versão trazida |
|---|---|---|---|---|
| Escola (muros, escada, rampas, canteiro, cronograma previsto) | `js/modelo3d/escola.js` | `modelo3d/teotonio/escola/` | `ferramentas/modelo3d-escola-importar.mjs` | 1798143053-e6f2 |
| Canteiro vivo do previsto (gente, máquinas, material; ilustrativo) | `js/modelo3d/escola-canteiro.js` | `escola/canteiro.bin` e `canteiro.webp` | `ferramentas/modelo3d-escola-canteiro.mjs` (`<4D> modelo3d/teotonio`; refazer sempre que a escola for reimportada: os lugares são conferidos com o chão dela). As paradas da câmera "Seguir a obra" moram no `modulos.json` (`botao.seguir`: por cenário, `[dia, câmera, alvo, câmera deitada, alvo deitado]` em metros do desenho; `fim` é a vista da obra pronta), a 12 m ou mais de máquina e caminhão | 1798143053-e6f2 |
| Entorno medido (casas, árvores, postes, chão) | `js/modelo3d/entorno-real.js` | `modelo3d/teotonio/entorno-real/` | `ferramentas/modelo3d-entorno-importar.py` | 1798129000-648e |

Desde a 1798143053-e6f2 os dados da escola vêm em `a.png`/`b.png`: `modelo3d-escola-pacote.py` os abre nos .json que o importador lê.
Depois de importar a escola: `node ferramentas/modelo3d-escola-enxugar.mjs modelo3d/teotonio/escola` (tira o vértice que cai no meio de uma face plana; de 425 mil para 183 mil triângulos,
sem mexer em cota). O capim do chão dos dois módulos é o `js/modelo3d/capim.js`: planta o deles e tira o do `verde.js` de onde o chão é deles.
A borda entre os dois chãos é a `escola_encosto` (escola.js): a face vira barranco cortado e a grama passa em franja por cima do vizinho. A terra tem três tons
(`st`, no shader do chão) e a sombra dela é calibrada para 20 a 25% do valor ao sol. Folha, graveto e rasto de pneu do chão medido são conta no `entorno-real.js`.
A moldura dos vãos da casa rosa é a lista `VAOS` do `entorno-real.js` (medida na parede retificada).

Depois de importar: `modelo3d-encosto.mjs`, `modelo3d-celular.py` e por último `python3 ferramentas/modelo3d-listar.py modelo3d/teotonio`; subir `VERSAO_MODELO3D`
no `sw.js` e rodar `tests/modelo3d*.test.js`.

- **Lugar**: só translação (`desloc` em `modulos.json`), conferida pelo `tests/modelo3d-escola.test.js`.
- **A avenida, a guia e o passeio são os do modelo do app**, nunca os de fora. O chão da escola passa
  6 cm por baixo deles onde já existem (`cobre`, no `pronto.bin`).
- **Durante a obra o passeio do app some** onde a atividade de passeio daquele dia não terminou (máscara `Pas`, no visor.js), só na
  zona da escola; a pista nunca some. O encosto do terreno na beira da pista (`borda`, `piso`, no `pronto.bin`) é feito na tela.
- **O que sai do modelo** com o módulo na cena: muros B, C, D e rampa daqui (`REPETE`, em `escola.js`); terreno,
  casas de OSM, árvores e arbustos sorteados em cima do chão medido (`cobre`, em `entorno-real.js`). Volta tudo quando o
  módulo sai.
- **A linha do tempo da escola é o PREVISTO do cronograma** (86 dias úteis até 30/03/2027; 129 até
  01/06/2027 com uma equipe). Não é o lançado no RDO, e a tela tem de dizer isso.
- **Imagem feita de foto está no git por autorização do escritório (24/12/2026)**, e o repositório é público: imagem nova só entra
  depois de olhada ampliada, uma a uma — nenhuma pessoa, rosto, placa ou telefone. As manchas que lembravam silhueta foram
  apagadas pelo `modelo3d-retoque.py`, que se roda DEPOIS do importador; o teste do manifesto confere que a imagem do git é a
  retocada. Faltando a imagem (rede, obra sem ela), o módulo segue com a cor lisa.
- **Fichas**: o importador tira comentário interno (contrato, preço, pendência, bastidor do levantamento).
- Antes de ir para a `main`: subir `VERSAO` do `sw.js` e as `?v=` junto (os módulos usam a mesma).

## Divergências entre o modelo do app e o 4D da escola (os dois valores; ninguém escolheu)

O módulo mostra a peça do 4D e esconde a do app. A decisão de qual vale é da engenharia.

| Peça | Modelo do app | 4D da escola |
|---|---|---|
| Ponta sul dos muros B e C (z do 4D) | ≈ 18,40 (5C-107 e 5C-201 rev. 1) | ≈ 20,25: B1 e C1 deslocados 1,80 m para o sul; laje até 21,89 |
| Topo do muro B3 | até 757,600 | 758,40 |
| Alteamento do B2 | não tem (máx. 757,600) | 758,20 |
| Chegada da rampa no portão | 756,900 | 757,17 |
| Laje da rampa | 0,25 m (fundo na 754,45) | 0,60 m (fundo na 754,10) |
| Ponta norte do muro D (z) | −41,81 | −41,60 / −41,46 |
| Base do passeio | — | 14 cm abaixo do passeio pronto do app |
| Prolongamento do C4, perna leste, retorno (topos até 759,30), escada | não tem | tem |
| Fechamentos em bloco 14 (topos 758,50 / 759,90 / 760,00) | não tem | tem |
| Acesso provisório e de veículos | não tem | tem |

No trecho norte, entre as estacas 232 e 239, a pista de projeto fica 0,25 a 0,88 m acima do terreno de
23/10. É o projeto: não se corrige.

## Onde a escola e o entorno se encontram

- **Muro azul, pinturas e portão antigos** (`ES-MURO2`, `ES-MURO2-OCULTO`, `ES-PORTAO-EE`): são os que o projeto demole. Só
  aparecem com o cronograma previsto aberto, até começar a demolição (A09). Quem manda é a escola (`med.escolaAntes`).
- **Degrau do chão**: o medido fica até 1,3 m acima do chão de projeto atrás do muro D. O barranco que fecha isso sai de
  `escola/index.json` › `encosto`. Reimportou a escola ou trocou o entorno: `node ferramentas/modelo3d-encosto.mjs` e
  depois `modelo3d-listar.py` (o importador da escola apaga o `encosto`; o teste acusa).

## Privacidade dos atlas

A limpeza é feita na ORIGEM (o pacote do entorno), não aqui. Só a versão 1798126065-54e1 ou mais nova
serve: as anteriores tinham interior legível e, no trecho norte, um provável vulto. As versões trocam o
arranjo dos atlas, então imagem e json vêm sempre juntos. Cada versão nova é olhada de novo, ampliada.
Conferidas na 1798126065-54e1 as folhas da parte sul (casas0 a casas4, esc0, esc1, chao0, chao_perto0 a 2,
folhas4): nenhuma pessoa, rosto, placa de carro ou telefone; portas e vitrines tapadas. Continuam legíveis
nomes de comércio, o nome da escola e os números 471 e 473.

## Córrego: o voo e o projeto não se encaixam

O chão medido no voo de 23/10 fica de 1,3 a 3,5 m acima da água do modelo do
projeto (cota local −0,74 m) no trecho da boca do bueiro: a câmera viu o mato
por cima do córrego, não o fundo. Nenhum dos dois valores foi mudado nos dados. Só no
desenho, `abreCorrego` (`js/modelo3d/entorno-real.js`) rebaixa o chão medido em
talude numa faixa de até 7 m da água; esse talude é ESTIMADO. Quem fecha a dúvida é
um levantamento topográfico da margem.
