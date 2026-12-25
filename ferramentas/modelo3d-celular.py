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


for real in sorted((raiz / 'entorno-real').rglob('real.json')):     # o pacote do sul e cada região (norte1, norte2)
    P, M = real.parent, json.loads(real.read_text())
    soma = [0, 0]
    for d in M['imagens'].values():
        o = P / d['f']
        if not o.exists() or max(d['l'], d['a']) <= 1024: continue
        im = Image.open(o)
        for n, (s, lado, q) in enumerate((('m', 512, 58), ('g', 1024, 50))):
            f = d['f'][:-5] + f'_{s}.webp'
            d[s] = {'f': f, **grava(im, P / f, lado, q)}
            soma[n] += d[s]['b']
    c = M.get('contato'); o = P / c['f'] if c else None
    if o and o.exists() and o.stat().st_size > 32000: Image.open(o).copy().save(o, quality=30, method=6); c['b'] = o.stat().st_size
    real.write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))
    print(f'{P.name}: abertura {soma[0] / 1e3:.0f} KB, de perto {soma[1] / 1e3:.0f} KB')

tex, n = raiz / 'escola' / 'tex', 0
for o in sorted(tex.glob('*.webp')):
    if o.stem.endswith('_m'): continue
    im = Image.open(o)
    n += grava(im, o.with_name(o.stem + '_m.webp'), max(im.size) // 2, 60)['b']
if n: print(f'escola: {n / 1e3:.0f} KB')

def aperta(o):
    d = o.read_bytes()
    if d[:2] != b'\x1f\x8b': return 0, 0
    z = zop.compress(gzip.decompress(d), numiterations=8)
    if len(z) < len(d): o.write_bytes(z)
    return len(d), min(len(z), len(d))


if zop:
    from multiprocessing import Pool                                 # é o passo demorado: um arquivo por núcleo
    with Pool(4) as p: r = p.map(aperta, sorted(raiz.rglob('*.bin'), key=lambda o: -o.stat().st_size), chunksize=1)
    print(f'.bin: {sum(a for a, _ in r) / 1e6:.2f} -> {sum(b for _, b in r) / 1e6:.2f} MB')
for real in sorted((raiz / 'entorno-real').rglob('real.json')):
    M = json.loads(real.read_text())
    for a in M['arquivos']: a['b'] = (real.parent / a['f']).stat().st_size
    real.write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))
