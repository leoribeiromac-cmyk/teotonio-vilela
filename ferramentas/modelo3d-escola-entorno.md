# Escola e entorno medido no modelo 3D — registro para retomar

Dois pacotes de fora entram no visor como MÓDULOS (`js/modelo3d/modulos.js`, declarados em `modelo3d/teotonio/modulos.json`): só descem quando a
câmera chega perto (ou a camada é ligada) e saem da memória quando a camada é desligada.

| parte | código | dados | importador | versão trazida |
|---|---|---|---|---|
| Escola (muros, escada, rampas, canteiro, cronograma previsto) | `js/modelo3d/escola.js` | `modelo3d/teotonio/escola/` | `ferramentas/modelo3d-escola-importar.mjs` | 1798120167-615f |
| Entorno medido (casas, árvores, postes, chão) | `js/modelo3d/entorno-real.js` | `modelo3d/teotonio/entorno-real/` | `ferramentas/modelo3d-entorno-importar.py` | 1798119955-ef6b |

Depois de importar: `python3 ferramentas/modelo3d-listar.py modelo3d/teotonio`, subir `VERSAO_MODELO3D`
no `sw.js` e rodar `tests/modelo3d*.test.js`.

- **Lugar**: só translação (`desloc` em `modulos.json`), conferida pelo `tests/modelo3d-escola.test.js`.
- **A avenida, a guia e o passeio são os do modelo do app**, nunca os de fora. O chão da escola passa
  6 cm por baixo deles onde já existem (`cobre`, no `pronto.bin`).
- **O que sai do modelo** com o módulo na cena: muros B, C, D e rampa daqui (`REPETE`, em `escola.js`); terreno,
  casas de OSM, árvores e arbustos sorteados em cima do chão medido (`cobre`, em `entorno-real.js`). Volta tudo quando o
  módulo sai.
- **A linha do tempo da escola é o PREVISTO do cronograma** (86 dias úteis até 30/03/2027; 129 até
  01/06/2027 com uma equipe). Não é o lançado no RDO, e a tela tem de dizer isso.
- **Imagem feita de foto não entra no git** (`.gitignore`): sem ela, cor lisa. Teste do manifesto confere.
- **Fichas**: o importador tira comentário interno (contrato, preço, pendência, bastidor do levantamento).
- Antes de ir para a `main`: subir `VERSAO` do `sw.js` e as `?v=` junto (os módulos usam a mesma).
