#!/usr/bin/env python3
"""Traz o ENTORNO MEDIDO (pacote "entorno-real", v1) para o modelo 3D do app.

    python3 -I ferramentas/modelo3d-entorno-importar.py <pasta dados/ do pacote> modelo3d/<obra>/entorno-real

O que ele faz, e por quê:
  · deixa de fora a camada `avenida` e a rua do dia do voo: pista, guia e calçada são as do
    modelo do projeto, nunca as da foto;
  · calcula, para cada pedaço vestido de foto, a COR MÉDIA dele (campo `cf` do bloco). As imagens
    são feitas de foto da rua e o repositório é público: ver a revisão em modelo3d-escola-entorno.md. Sem elas
    o leitor (js/modelo3d/entorno-real.js) pinta cada parede e cada telhado com a cor lisa que ele tem;
  · copia as imagens para a pasta. Depois dele, rode SEMPRE o ferramentas/modelo3d-retoque.py.
As regiões (norte1/, norte2/) entram se estiverem na pasta de origem.

    python3 -I ferramentas/modelo3d-entorno-importar.py --cores modelo3d/<obra>/entorno-real

só refaz a cor do chão (`cv`) do que já está importado, com as imagens que estão na pasta; não escreve imagem.
"""
import base64, gzip, json, pathlib, re, shutil, sys
import numpy as np
from PIL import Image

FORA = {'avenida'}
DESENHADA = {'folhas4'}           # a folhagem é desenhada no aparelho (atlasFolhas): a imagem dela não vem
SO_VOO = 3                      # etapa 3 = o chão do dia do voo


BASTIDOR = re.compile(r'(?<!SEM )foto|voo|retirad|situação|v24_|dedução|refeita|\d{2}/\d{2}|duvidos|rodada|avaliador|ficha|separada|consultad|guindaste|ausente|certeza|encoberto|suposi|estado do dia|resolução|cantos|fora de|provável', re.I)


def abre(p):
    b = p.read_bytes()
    if p.suffix == '.json':
        d = json.loads(b)                                               # base 85 (RFC 1924) desde a rodada 6; base 64 antes
        b = base64.b85decode(d['b85']) if 'b85' in d else base64.b64decode(d['b64'])
    return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b


def bloco(b, d):
    """uv (0..1) e índices do bloco: o mesmo formato que o lerBloco() do leitor abre"""
    n, o, u, c = d['nv'], d['o'], d.get('u') or [], 0
    b = np.frombuffer(b, np.uint8)

    def d16(k, z):
        nonlocal o
        v = b[o:o + k].astype(np.int64) | b[o + k:o + 2 * k].astype(np.int64) << 8
        o += 2 * k
        if z:
            v = (v >> 1) ^ -(v & 1)
        return np.cumsum(v) & 65535

    def d8(k):
        nonlocal o
        v = np.cumsum(b[o:o + k].astype(np.int64)) & 255
        o += k
        return v

    if not d.get('k'):
        for _ in range(3): d16(n, 0)
        for _ in range(3): d8(n)
        uv = [d16(n, 0) for _ in range(2)]
        for _ in range(4): d8(n)
        d16(n, 0)
        return np.stack(uv, 1) / 65535, d16(d['nt'] * 3, 0).reshape(-1, 3)

    def col(f):
        nonlocal c
        x = u[c] if c < len(u) else None
        c += 1
        return f() if x is None else np.full(n, x)

    for _ in range(3): col(lambda: d16(n, 1))
    if not d.get('sn'):
        for _ in range(3): col(lambda: d8(n))
    uv = [col(lambda: d16(n, 1)) for _ in range(2)]
    for _ in range(4): col(lambda: d8(n))
    col(lambda: d16(n, 1))
    k = d['nt'] * 3
    v = (b[o:o + k].astype(np.int64) | b[o + k:o + 2 * k].astype(np.int64) << 8).tolist()
    idx, novo = [], 0
    for x in v:
        idx.append(novo - x)
        novo += x == 0
    return np.stack(uv, 1) / 65535, np.array(idx).reshape(-1, 3)


def pedacos(n, I):
    """componentes ligados pelos índices; o número sai na ordem do primeiro vértice"""
    pai = list(range(n))

    def r(i):
        while pai[i] != i:
            pai[i] = pai[pai[i]]
            i = pai[i]
        return i
    for a, b, c in I.tolist():
        x, y, z = r(a), r(b), r(c)
        m = min(x, y, z)
        pai[x] = pai[y] = pai[z] = m
    nome, de = {}, np.empty(n, int)
    for i in range(n):
        de[i] = nome.setdefault(r(i), len(nome))
    return de, len(nome)


P = np.array([(a, b) for a in np.linspace(.04, .92, 9) for b in np.linspace(.04, .92, 9) if a + b < .97])
PESO = np.stack([1 - P.sum(1), P[:, 0], P[:, 1]], 1)


def cor_dos_pedacos(uv, I, im):
    """cor média (sRGB, 0..255) de cada pedaço, medida em luz linear na própria imagem"""
    de, k = pedacos(len(uv), I)
    q = np.einsum('sk,tkc->tsc', PESO, uv[I])                         # triângulo, amostra, uv
    h, w = im.shape[:2]
    x = np.clip((q[..., 0] * w).astype(int), 0, w - 1)
    y = np.clip(((1 - q[..., 1]) * h).astype(int), 0, h - 1)          # a imagem sobe virada (flipY)
    c = im[y, x].mean(1)
    a, b, d = uv[I[:, 0]], uv[I[:, 1]], uv[I[:, 2]]
    ar = np.abs((b - a)[:, 0] * (d - a)[:, 1] - (b - a)[:, 1] * (d - a)[:, 0]) + 1e-9
    t = de[I[:, 0]]
    s = np.stack([np.bincount(t, c[:, j] * ar, k) for j in range(3)], 1) / np.bincount(t, ar, k)[:, None]
    return np.clip(np.round(s ** (1 / 2.2) * 255), 0, 255).astype(np.uint8)


def cor_dos_vertices(uv, I, im):
    """chão: uma cor por VÉRTICE (média de um quadrado da foto em volta dele, longe das bordas da ilha). Uma cor
    por pedaço deixava o pátio em placas de cor com emenda reta; assim ele passa de uma à outra aos poucos"""
    h, w = im.shape[:2]
    soma = np.pad(im.astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0), (0, 0)))
    # cada vértice é medido um pouco para dentro dos triângulos dele, onde a foto existe
    meio = uv[I].mean(1)
    dentro = np.zeros_like(uv); n = np.zeros(len(uv))
    for j in range(3):
        np.add.at(dentro, I[:, j], uv[I[:, j]] * .7 + meio * .3)
        np.add.at(n, I[:, j], 1)
    q = np.where(n[:, None] > 0, dentro / np.maximum(n, 1)[:, None], uv)
    x, y = q[:, 0] * w, (1 - q[:, 1]) * h
    r = 9
    x0, x1 = np.clip(x - r, 0, w - 1).astype(int), np.clip(x + r + 1, 1, w).astype(int)
    y0, y1 = np.clip(y - r, 0, h - 1).astype(int), np.clip(y + r + 1, 1, h).astype(int)
    c = (soma[y1, x1] - soma[y0, x1] - soma[y1, x0] + soma[y0, x0]) / ((x1 - x0) * (y1 - y0))[:, None]
    # triângulo comprido entre um vértice claro e um escuro vira espinho: três passadas de média com os vizinhos
    A = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); A = np.concatenate([A, A[:, ::-1]])
    for _ in range(3):
        s, n = np.zeros_like(c), np.zeros(len(c))
        np.add.at(s, A[:, 0], c[A[:, 1]]); np.add.at(n, A[:, 0], 1)
        c = np.where(n[:, None] > 0, c * .4 + .6 * s / np.maximum(n, 1)[:, None], c)
    return np.clip(np.round(c ** (1 / 2.2) * 255), 0, 255).astype(np.uint8)


def linear(p):
    return (np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255) ** 2.2


def pacote(de, para, raiz):
    M = json.loads((de / 'real.json').read_text())
    fica = [i for i, a in enumerate(M['arquivos']) if a['ca'] not in FORA and a.get('e') != SO_VOO]
    novo = {v: i for i, v in enumerate(fica)}
    blocos = [b for b in M['blocos'] if b['a'] in novo and b['m'] != 'folha_lisa']      # folhas largas da mata, ilustrativas: de perto eram triângulos verdes lisos
    vivos = {M['materiais'][b['m']].get('im') for b in blocos} - {None}
    ims, bufs, n = {}, {}, 0
    for k, m in M['materiais'].items():                                 # massa de mata: volume cheio vestido com a foto da folhagem; aqui a folha dela é desenhada
        if m.get('im') in DESENHADA and not m.get('recorte'):
            m.update(tipo='cor', mato=True, cor='#333f1c', ganho=1.02, sat=1, assada=.3); m.pop('im')
    for i in vivos - DESENHADA:
        d = M['imagens'][i]
        p = (de / d['f']).resolve()
        if not p.exists():
            sys.exit(f'falta a imagem {p}: sem ela não há como medir a cor lisa')
        ims[i] = linear(p)
        if d['tipo'] == 'repete':
            d['cor'] = '#%02x%02x%02x' % tuple(int(x) for x in np.round(ims[i].mean((0, 1)) ** (1 / 2.2) * 255))
    for b in blocos:
        m = M['materiais'][b['m']]
        if m['tipo'] == 'foto' and m.get('im') and not m.get('recorte'):
            a = b['a']
            if a not in bufs: bufs[a] = abre(de / M['arquivos'][a]['f'])
            uv, I = bloco(bufs[a], b)
            chao = m.get('piso') == 'auto'
            c = (cor_dos_vertices if chao else cor_dos_pedacos)(uv, I, ims[m['im']])
            b['cv' if chao else 'cf'] = base64.b64encode(c.tobytes()).decode()
            n += len(c)
        b['a'] = novo[b['a']]
    M['arquivos'] = [M['arquivos'][i] for i in fica]
    M['blocos'] = blocos
    M['materiais'] = {k: v for k, v in M['materiais'].items() if any(b['m'] == k for b in blocos)}
    M['imagens'] = {k: v for k, v in M['imagens'].items() if k in vivos}
    for k in ('fotos', 'vistas'): M.pop(k, None)
    origem = {}
    for a in M['arquivos']:                                             # geometria em gzip puro (.bin): um quarto menor que o texto
        origem[str(pathlib.PurePath(a['f']).with_suffix('.bin'))] = a['f']; a['f'] = str(pathlib.PurePath(a['f']).with_suffix('.bin'))
    lista = []
    for x in ('fichas', 'contato'):
        if M.get(x): lista.append(M[x]['f'])
    fotos = [f for k, d in M['imagens'].items() if k not in DESENHADA for f in [d['f']] + ([d['p']['f']] if d.get('p') else [])]
    if 'regioes' in M:
        M['regioes'] = [r for r in M['regioes'] if (de / r['pasta'] / 'real.json').exists()]
    para.mkdir(parents=True, exist_ok=True)
    for a in M['arquivos']:
        (para / a['f']).parent.mkdir(parents=True, exist_ok=True)
        (para / a['f']).write_bytes(gzip.compress(abre(de / origem[a['f']]), 9, mtime=0)); a['b'] = (para / a['f']).stat().st_size
    for f in lista + fotos:
        s = de / f
        if '..' in f:                                                   # imagem emprestada do pacote principal: vai para lá se só a região a usa
            if s.exists() and not (para / f).resolve().exists() and 'folhas4' not in f: shutil.copyfile(s, (para / f).resolve())
            continue
        (para / f).parent.mkdir(parents=True, exist_ok=True)
        if (para / f).is_symlink(): (para / f).unlink()                 # cópia de trabalho com atalho: nunca escrever no original
        shutil.copyfile(s, para / f)
    if M.get('fichas'):                                                 # a ficha leva a medida e o que é estimado; bastidor (que foto, que data, que voo) fica na origem
        q = para / M['fichas']['f']; F = json.loads(q.read_text())
        for d in F.values():
            if d.get('obs'):
                partes = [x.strip() for x in re.split(r';|(?<=[a-z)])\. ', d['obs']) if x.strip() and not BASTIDOR.search(x)][:2]
                d['obs'] = '; '.join(partes)
                if not d['obs']: del d['obs']
            if d.get('fontes'): d['fontes'] = [x for x in d['fontes'] if re.search(r'DE-VM|5[A-Z] rev|OpenStreetMap|Prefeitura|levantamento', x)] or ['levantamento por drone e mapa']
        q.write_text(json.dumps(F, ensure_ascii=False, separators=(',', ':'))); M['fichas']['b'] = q.stat().st_size
    for e in M['elementos']: e['nome'] = re.sub(r'\s*\((contorno )?(OSM )?w\d+\)|\bw\d{6,}\b', '', e['nome']).replace('Barraco de telhado', 'Cobertura de telhado').replace('Barraco sob árvore, em parte ruína', 'Construção sob árvore').strip()
    M['fotos'] = bool(fotos)   # sem a marca o visor não pede as imagens e usa a cor lisa
    (para / 'real.json').write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))
    print(f'{para}: {len(blocos)} blocos, {n} pedaços com cor lisa, {len(M['arquivos'])} arquivos de geometria, {len(fotos)} imagens: rode agora o modelo3d-retoque.py')
    for r in M.get('regioes', []): pacote(de / r['pasta'], para / r['pasta'], raiz)


def so_cores(d):
    M, ims, bufs, n = json.loads((d / 'real.json').read_text()), {}, {}, 0
    for b in M['blocos']:
        m = M['materiais'][b['m']]
        if m['tipo'] != 'foto' or m.get('piso') != 'auto': continue
        i, a = m['im'], b['a']
        if i not in ims: ims[i] = linear(d / M['imagens'][i]['f'])
        if a not in bufs: bufs[a] = abre(d / M['arquivos'][a]['f'])
        c = cor_dos_vertices(*bloco(bufs[a], b), ims[i])
        b.pop('cf', None); b['cv'] = base64.b64encode(c.tobytes()).decode(); n += len(c)
    (d / 'real.json').write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))
    print(f'{d}: {n} vértices de chão com cor própria')


if __name__ == '__main__':
    if sys.argv[1] == '--cores': sys.exit(so_cores(pathlib.Path(sys.argv[2])))
    de, para = map(pathlib.Path, sys.argv[1:3])
    pacote(de, para, para)
