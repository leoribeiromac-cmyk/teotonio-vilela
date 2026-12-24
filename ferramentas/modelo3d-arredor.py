#!/usr/bin/env python3
"""Do raster do modelo3d-arredor.mjs ao arredor.bin que o visor lê (js/modelo3d/cidade.js › lerArredor).

  python3 -I ferramentas/modelo3d-arredor.py <raster.json> modelo3d/teotonio/arredor.bin

arredor.bin (gzip): três grades, linha a linha, do sudoeste para o nordeste, centradas na origem do modelo:
  1) cota fina, 160 × 160 de 7,5 m; 2) cota grossa, 94 × 94 de 30 m; cota em decímetros, diferença para a casa
     anterior, 16 bits (todos os bytes baixos, depois os altos);
  3) o que há no chão, 160 × 160 de 7,5 m, 1 byte: 0 mata, 1 bairro, 2 campo; +4 = já ocupado pelo modelo; +8 = chão medido.
"""
import gzip, json, sys
import numpy as np
from scipy import ndimage as nd
W, L = 376, 7.5
G = {k: np.array([np.nan if x is None else x for x in v], float).reshape(W, W) for k, v in json.load(open(sys.argv[1])).items()}
tem = lambda k: np.isfinite(G[k]) if k in G else np.zeros((W, W), bool)
fund = [G[k] for k in G if k.startswith('fundo_') and k not in ('fundo_undefined', 'fundo_verde_liso', 'fundo_fundo_quintal')]
z = np.where(tem('chao'), G['chao'], np.fmax.reduce(fund)); z = np.where(np.isfinite(z), z, G['terreno']); z = np.where(np.isfinite(z), z, G['tampa'] + .6)
i = nd.distance_transform_edt(~np.isfinite(z), return_distances=False, return_indices=True); z = z[i[0], i[1]]
med = nd.binary_closing(tem('chao'), iterations=2)
# fora do medido, a cota só alisa: tira o degrau de telhado, muro e entulho
z = np.where(med, z, nd.gaussian_filter(nd.median_filter(z, 3), .8))
bai = tem('fundo_patio') | tem('tampa') | tem('fundo_verde_liso'); cam = tem('fundo_campo') | tem('terreno') & ~bai
bai = nd.binary_opening(nd.binary_closing(bai, iterations=2), iterations=1); cam &= ~bai
c = np.where(bai, 1, np.where(cam, 2, 0))
disco = lambda r: np.hypot(*np.mgrid[-4:5, -4:5]) * L <= r
oc = nd.binary_dilation(tem('via'), disco(8)) | nd.binary_dilation(tem('osm'), disco(8)) | nd.binary_dilation(tem('casas') & ~med, disco(8)) | med | tem('mata') | tem('fundo_fundo_quintal') | tem('fundo_verde_liso')
c = c + 4 * oc + 8 * med
def dif(a):
    v = np.round(a * 10).astype(int).ravel(); d = np.diff(v, prepend=0) & 65535
    return bytes((d & 255).astype(np.uint8)) + bytes((d >> 8).astype(np.uint8))
k = (W - 160) // 2; f = slice(k, k + 160)
b = dif(z[f, f]) + dif(nd.zoom(nd.gaussian_filter(z, 1.5), 94 / W, order=1, grid_mode=True, mode='nearest')) + bytes(c[f, f].astype(np.uint8).ravel())
open(sys.argv[2], 'wb').write(gzip.compress(b, 9, mtime=0)); print(len(b), 'bytes;', {int(q): int((c[f, f] == q).sum()) for q in np.unique(c[f, f])})
