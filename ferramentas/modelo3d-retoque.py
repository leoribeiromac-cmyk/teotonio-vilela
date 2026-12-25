#!/usr/bin/env python3
"""Apaga das imagens do ENTORNO MEDIDO as manchas que lembram silhueta de gente.

    python3 -I ferramentas/modelo3d-retoque.py modelo3d/<obra>/entorno-real

O repositório é público: imagem de foto só entra depois de olhada ampliada, uma a uma. O importador
(modelo3d-entorno-importar.py) traz as imagens da origem SEM este retoque: rode este depois dele. Cada
retoque vale para uma imagem exata (o sha256 dela): imagem nova pede revisão nova, e aqui ele para e avisa.
"""
import hashlib, json, pathlib, sys
import numpy as np
from PIL import Image

# imagem: (sha256 da origem, sha256 já retocada, [(x0, y0, x1, y1), …])
RETOQUES = json.loads(pathlib.Path(__file__).with_name('modelo3d-retoque.json').read_text())


def tapa(a, x0, y0, x1, y1):
    """o miolo da caixa vira a continuação da borda dela (difusão), com o grão do chão em volta"""
    m = 6
    X0, Y0, X1, Y1 = max(x0 - m, 0), max(y0 - m, 0), min(x1 + m, a.shape[1]), min(y1 + m, a.shape[0])
    q = a[Y0:Y1, X0:X1].copy()
    d = np.zeros(q.shape[:2], bool)
    d[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = True
    f = q.copy()
    f[d] = np.median(q[~d], axis=0)
    for _ in range(3000):
        p = np.pad(f, ((1, 1), (1, 1), (0, 0)), mode='edge')
        f[d] = ((p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)[d]
    f[d] += np.random.default_rng(x0 * 7919 + y0).normal(0, 2.5, (int(d.sum()), 1))
    a[Y0:Y1, X0:X1] = f


def main(pasta):
    """a região (norte1, norte2) vai antes do nome: "norte1/imagem"; cada uma tem o seu real.json"""
    pasta = pathlib.Path(pasta)
    for reg in sorted({k.rpartition('/')[0] for k in RETOQUES}):
        regiao(pasta / reg, {k.rpartition('/')[2]: v for k, v in RETOQUES.items() if k.rpartition('/')[0] == reg})


def regiao(pasta, retoques):
    real = pasta / 'real.json'
    M = json.loads(real.read_text())
    for nome, (antes, depois, caixas) in retoques.items():
        d = M['imagens'][nome]
        arq = pasta / d['f']
        h = hashlib.sha256(arq.read_bytes()).hexdigest()
        if h == depois:
            print(nome, 'já retocada'); continue
        if h != antes:
            sys.exit(f'{nome}: a imagem mudou. Olhe-a ampliada e refaça as caixas em modelo3d-retoque.json')
        a = np.asarray(Image.open(arq).convert('RGB')).astype(np.float64)
        for c in caixas: tapa(a, *c)
        im = Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8))
        im.save(arq, quality=80, method=6)
        d['b'] = arq.stat().st_size
        if d.get('p'):
            pq = pasta / d['p']['f']
            im.resize((d['p']['l'], d['p']['a']), Image.LANCZOS).save(pq, quality=80, method=6)
            d['p']['b'] = pq.stat().st_size
        print(nome, len(caixas), 'retoques, sha256', hashlib.sha256(arq.read_bytes()).hexdigest())
    real.write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main(sys.argv[1])
