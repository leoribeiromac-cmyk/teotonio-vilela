#!/usr/bin/env python3
"""Escurece e borra os interiores (loja, vitrine, porta aberta) que ainda
aparecem nos atlas de foto do entorno e da escola.

    python3 ferramentas/modelo3d-privacidade.py modelo3d/teotonio/entorno-real

Os atlas NÃO estão no git (textura feita de foto não sobe). As caixas abaixo
valem para UMA versão de cada atlas: o md5 do arquivo que saiu do importador.
Atlas de versão nova é recusado, e aí é olhar de novo, ampliado, e refazer a
lista. Já tratado é pulado.
"""
import hashlib, json, os, sys
from PIL import Image, ImageDraw, ImageFilter

# atlas -> (md5 da versão conferida, [caixas em pixels])
CAIXAS = {
    'casas/casas0.webp': ('1ff9d7765756861ffab1e3e9cdd7aaa4', [(643, 1324, 960, 1429), (1601, 272, 1694, 410), (1728, 272, 1841, 410)]),
    'casas/casas2.webp': ('f4e6440978a3e316451c3ba51d6f2d1d', [(0, 44, 377, 133), (505, 165, 745, 235), (0, 384, 355, 436), (1334, 137, 1484, 270),
                                      (345, 1064, 388, 1156), (402, 1080, 470, 1118), (1306, 1591, 1388, 1662)]),
    'casas/casas3.webp': ('d738d1e3549e0e97cdcab8dd02552358', [(911, 703, 1024, 900), (1427, 290, 1537, 440), (720, 780, 812, 905),
                                      (690, 1354, 887, 1416), (1508, 1712, 1612, 1832)]),
    'escola/esc1.webp': ('4c5f48ef4fa32e20483b2c19fb28d193', [(45, 193, 547, 277)]),
}


def md5(p):
    return hashlib.md5(open(p, 'rb').read()).hexdigest()


def main(pasta):
    marca = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.privacidade.json')   # fora da pasta do modelo: lá todo arquivo é do aparelho
    feito = json.load(open(marca)) if os.path.exists(marca) else {}
    ruim = 0
    for nome, (versao, caixas) in CAIXAS.items():
        p = os.path.join(pasta, nome)
        if not os.path.exists(p):
            continue
        h = md5(p)
        if feito.get(nome) == h:
            print(nome, 'já tratado'); continue
        if h != versao:
            print(nome, 'é de OUTRA versão: confira ampliado e refaça as caixas'); ruim = 1; continue
        im = Image.open(p); im.load()
        borrado = im.copy()
        for c in caixas:
            r = im.crop(c).filter(ImageFilter.GaussianBlur(26))
            borrado.paste(r.point([int(v * .42) for v in range(256)] * 3 + (list(range(256)) if im.mode == 'RGBA' else [])), c)
        m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
        for a, b, c, e in caixas:
            d.rectangle((a + 2, b + 2, c - 3, e - 3), fill=255)
        im.paste(borrado, (0, 0), m.filter(ImageFilter.GaussianBlur(1)))
        real = os.path.realpath(p)
        im.save(real, quality=70, method=6)
        feito[nome] = md5(p)
        print(nome, len(caixas), 'interiores')
    json.dump(feito, open(marca, 'w'), indent=1)
    return ruim


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
