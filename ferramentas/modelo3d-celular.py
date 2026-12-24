#!/usr/bin/env python3
"""As versões de CELULAR das imagens do entorno e da escola, e os .bin mais apertados (sem perda).

    python3 -I ferramentas/modelo3d-celular.py modelo3d/<obra>
    python3 ferramentas/modelo3d-listar.py modelo3d/<obra>          (sempre depois)

Roda por ÚLTIMO, depois dos importadores e do modelo3d-retoque.py: sai das imagens que já estão na
pasta, nunca da origem. As de 2048 px eram 2,5 MB no 4G e 240 MB na memória do aparelho.
  · entorno-real/<nome>_m.webp   512 px, a que o modo Leve abre
  · entorno-real/<nome>_g.webp  1024 px, só com a câmera junto dela (ver `aproxima`, entorno-real.js)
  · escola/tex/<nome>_m.webp     metade (256 px por material), só com a escola aberta
A imagem inteira continua sendo a do modo Alta.
"""
import gzip, json, pathlib, sys
from PIL import Image
try:
    import zopfli.gzip as zop
except ImportError:
    zop = None

raiz = pathlib.Path(sys.argv[1])


def grava(im, arq, lado, q):
    k = lado / max(im.size)
    m = im.convert('RGB').resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    m.save(arq, quality=q, method=6)
    return {'l': m.width, 'a': m.height, 'b': arq.stat().st_size}


real = raiz / 'entorno-real' / 'real.json'
if real.exists():
    M = json.loads(real.read_text())
    soma = [0, 0]
    for d in M['imagens'].values():
        o = raiz / 'entorno-real' / d['f']
        if not o.exists() or max(d['l'], d['a']) <= 1024: continue
        im = Image.open(o)
        for n, (s, lado, q) in enumerate((('m', 512, 58), ('g', 1024, 50))):
            f = d['f'][:-5] + f'_{s}.webp'
            d[s] = {'f': f, **grava(im, raiz / 'entorno-real' / f, lado, q)}
            soma[n] += d[s]['b']
    c = M.get('contato'); o = raiz / 'entorno-real' / c['f'] if c else None
    if o and o.exists() and o.stat().st_size > 32000: Image.open(o).copy().save(o, quality=30, method=6); c['b'] = o.stat().st_size
    print(f'entorno: abertura {soma[0] / 1e3:.0f} KB, de perto {soma[1] / 1e3:.0f} KB')

tex, n = raiz / 'escola' / 'tex', 0
for o in sorted(tex.glob('*.webp')):
    if o.stem.endswith('_m'): continue
    im = Image.open(o)
    n += grava(im, o.with_name(o.stem + '_m.webp'), max(im.size) // 2, 60)['b']
if n: print(f'escola: {n / 1e3:.0f} KB')

if zop:
    antes = depois = 0
    for o in sorted(raiz.rglob('*.bin')):
        d = o.read_bytes()
        if d[:2] != b'\x1f\x8b': continue
        z = zop.compress(gzip.decompress(d), numiterations=8)
        antes += len(d); depois += min(len(z), len(d))
        if len(z) < len(d): o.write_bytes(z)
    print(f'.bin: {antes / 1e6:.2f} -> {depois / 1e6:.2f} MB')
if real.exists():
    for a in M['arquivos']: a['b'] = (raiz / 'entorno-real' / a['f']).stat().st_size
    real.write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))
