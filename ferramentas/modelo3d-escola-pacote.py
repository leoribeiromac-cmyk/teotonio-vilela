#!/usr/bin/env python3
"""Abre os pacotes a.png e b.png do 4D da escola e devolve os .json que o importador lê.

    python3 -I ferramentas/modelo3d-escola-pacote.py <dados/ do 4D> <pasta de saída>

O pacote é um PNG comum: os bytes são os pixels. Por dentro: [tamanho do índice][índice][texto e bytes de cada arquivo].
O índice diz nome, tamanho do texto, dos bytes e, no b.png, do que está gravado em LZMA. Depois dele:
node ferramentas/modelo3d-escola-importar.mjs <pasta de saída> modelo3d/<obra>/escola"""
import base64, gzip, json, lzma, pathlib, shutil, struct, sys, zlib

de, para = map(pathlib.Path, sys.argv[1:3])
para.mkdir(parents=True, exist_ok=True)
for n in ('cronograma', 'etapas'):
    shutil.copy(de / f'{n}.json', para / f'{n}.json')
for f in ('a.png', 'b.png'):
    p, o, larg, z = (de / f).read_bytes(), 8, 0, b''
    while o < len(p):
        n, t = struct.unpack('>I4s', p[o:o + 8])
        if t == b'IHDR': larg = struct.unpack('>I', p[o + 8:o + 12])[0] * 3
        if t == b'IDAT': z += p[o + 8:o + 8 + n]
        o += n + 12
    r = zlib.decompress(z)
    assert not any(r[::larg + 1]), 'imagem regravada'
    u = b''.join(r[i + 1:i + 1 + larg] for i in range(0, len(r), larg + 1))
    n = struct.unpack('<I', u[:4])[0]
    L, o = json.loads(u[4:4 + n]), 4 + n
    for nome, t, b, *g in L:
        J = json.loads(u[o:o + t]); o += t
        if b:
            k = g[0] if g else b
            d = u[o:o + k]; o += k
            if g and g[0]:
                d = lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA1, 'lc': 0, 'lp': 0, 'pb': 0, 'dict_size': 1 << 27}]).decompress(d, b)
            assert len(d) == b, nome
            J['b'] = base64.b64encode(gzip.compress(d, 6)).decode()
        (para / f'{pathlib.PurePath(nome).name}.json').write_text(json.dumps(J, ensure_ascii=False, separators=(',', ':')))
        print(nome, t, b)
