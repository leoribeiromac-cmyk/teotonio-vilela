#!/usr/bin/env python3
"""Medidor da bancada "urba": número x geometria do urbanismo, da sinalização,
da iluminação e do paisagismo.

    python3 ferramentas/ajustes/medidor-urba.py <pasta do modelo> [--json saida.json]

Abre os trechos .bin (o mesmo decodificador da importação), soma os triângulos
de cada superfície, conta os elementos do index.json e compara com o "quant"
gravado e com as tabelas impressas nas pranchas. Só lê; não altera nada.
Área "3D" é a da superfície; "planta" é a projeção horizontal.
"""
import collections
import gzip
import importlib.util
import json
import struct
import sys
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
_s = importlib.util.spec_from_file_location('m3dimp', AQUI.parent / 'modelo3d-importar.py')
imp = importlib.util.module_from_spec(_s)
_s.loader.exec_module(imp)

# TABELAS DAS PRANCHAS ------------------------------------------------------
# 5U rev. H (DE-VM-TV-01-5U-00-101-H a 106-H; 101 de 24/06/2026, 102 a 106 de
# 23/06/2026), "tabela de pisos e materiais" de cada folha + TOTAL da 106-H.
U5 = {
    'passeio':          ([613.47, 495.32, 856.68, 749.62, 879.86, 1624.73], 5513.00),
    'rampa pedestre':   ([18.03, 39.58, 76.75, 0, 118.10, 77.42], 329.89),
    'rampa veículos':   ([24.28, 27.03, 54.00, 57.30, 48.32, 32.01], 242.92),
    'alerta azul':      ([0.94, 1.32, 2.62, 0, 4.75, 0.49], 10.14),
    'alerta amarelo':   ([1.20, 2.39, 6.93, 0, 6.75, 7.90], 25.19),
    'direcional azul':  ([66.09, 59.54, 64.05, 69.30, 48.14, 39.08], 348.43),
}
# 5A rev. 1 (DE-VM-TV-01-5A-00-101-1 a 104-1, 16/07/2024), uma parada por folha.
A5 = {
    'P-04 concreto':    [103.66, 132.74, 57.01, 55.92],
    'P-16 amarelo':     [9.81, 9.23, 9.84, 9.20],
    'P-21A alerta azul': [0.37, 0.37, 0.25, 0.25],
    'P-21B direcional': [7.94, 7.53, 4.93, 4.58],
    'abrigos':          [2, 2, 2, 2],
    'totens':           [1, 1, 1, 1],
}
# Cotas impressas nos cantos das plataformas da 5A rev. 1: (folha, N, E, cota).
COTAS_5A = [
    (101, 7369412.3656, 324409.4744, 755.843), (101, 7369415.0184, 324409.9772, 755.973),
    (101, 7369438.9300, 324413.8427, 755.215), (101, 7369441.6191, 324414.0866, 755.085),
    (101, 7369411.7139, 324412.9132, 755.783), (101, 7369414.3667, 324413.4160, 755.913),
    (101, 7369438.6462, 324417.2821, 755.164), (101, 7369441.3312, 324417.5748, 755.045),
    (102, 7369383.5845, 324441.5747, 756.768), (102, 7369386.2767, 324441.3693, 756.898),
    (102, 7369409.6190, 324438.8040, 756.221), (102, 7369411.9155, 324439.6578, 756.141),
    (102, 7369383.8674, 324445.2890, 756.838), (102, 7369386.5744, 324445.2728, 756.875),
    (103, 7369776.5595, 324633.1699, 749.866), (103, 7369775.4565, 324634.7170, 749.826),
    (103, 7369799.8834, 324652.1333, 750.461),
    (104, 7369816.4605, 324693.9197, 752.877), (104, 7369818.6590, 324695.4872, 753.007),
    (104, 7369815.3233, 324695.5147, 752.903), (104, 7369817.5206, 324697.0837, 753.033),
]
# Pares N/E/COTA impressos na 5U rev. H (só os que se leem sem ambiguidade).
COTAS_5U = [
    (101, 7369266.952, 324377.818, 759.7),
    (101, 7369267.537, 324377.434, 759.69),
    (101, 7369279.122, 324395.267, 758.73),
    (101, 7369279.661, 324394.813, 758.7),
    (101, 7369285.627, 324402.683, 758.78),
    (101, 7369286.135, 324402.173, 758.73),
    (101, 7369295.036, 324411.634, 758.09),
    (101, 7369295.524, 324411.005, 758.08),
    (101, 7369306.536, 324420.971, 757.77),
    (101, 7369306.98, 324420.43, 757.78),
    (101, 7369318.709, 324430.977, 757.64),
    (101, 7369319.153, 324430.437, 757.6),
    (101, 7369347.133, 324451.525, 757.82),
    (101, 7369348.933, 324451.514, 757.78),
    (101, 7369356.195, 324451.466, 757.85),
    (101, 7369360.457, 324447.439, 757.15),
    (102, 7369383.558, 324428.141, 757.89),
    (102, 7369384.558, 324428.17, 756.79),
    (102, 7369393.413, 324425.926, 756.21),
    (102, 7369394.413, 324425.955, 756.33),
    (102, 7369395.056, 324428.635, 756.35),
    (102, 7369395.171, 324430.454, 756.23),
    (102, 7369396.045, 324408.009, 756.24),
    (102, 7369396.727, 324422.295, 755.55),
    (102, 7369397.074, 324420.52, 755.4),
    (102, 7369397.26, 324440.497, 756.3),
    (102, 7369397.368, 324442.338, 756.41),
    (102, 7369398.638, 324410.435, 755.84),
    (102, 7369398.992, 324408.568, 756.24),
    (102, 7369466.416, 324418.87, 754.52),
    (102, 7369466.547, 324418.186, 754.56),
    (102, 7369485.975, 324421.538, 752.9),
    (102, 7369485.987, 324420.838, 752.92),
    (102, 7369498.708, 324443.201, 752.92),
    (102, 7369498.748, 324442.525, 752.12),
    (102, 7369506.191, 324443.929, 752.92),
    (102, 7369506.276, 324443.234, 752.92),
    (103, 7369524.108, 324419.868, 752.22),
    (103, 7369524.988, 324417.379, 752.11),
    (103, 7369525.145, 324413.377, 752.21),
    (103, 7369530.841, 324448.554, 751.49),
    (103, 7369532.118, 324415.968, 752.45),
    (103, 7369533.702, 324449.49, 751.49),
    (103, 7369533.918, 324415.99, 752.6),
    (103, 7369535.117, 324449.979, 751.64),
    (103, 7369537.414, 324423.365, 752.6),
    (103, 7369537.557, 324426.091, 752.45),
    (103, 7369537.908, 324440.162, 751.49),
    (103, 7369538.113, 324437.048, 752.11),
    (103, 7369539.525, 324440.404, 751.06),
    (103, 7369540.468, 324440.742, 750.84),
    (103, 7369579.845, 324446.586, 750.31),
    (103, 7369580.239, 324446.008, 750.37),
    (103, 7369581.533, 324478.165, 749.92),
    (103, 7369582.859, 324479.382, 749.77),
    (103, 7369590.951, 324487.508, 742.42),
    (103, 7369592.111, 324488.884, 749.51),
    (103, 7369597.763, 324459.804, 750.01),
    (103, 7369629.382, 324496.159, 748.12),
    (103, 7369629.918, 324495.708, 748.18),
    (104, 7369644.546, 324514.138, 747.26),
    (104, 7369645.081, 324513.687, 747.32),
    (104, 7369655.654, 324564.688, 747.118),
    (104, 7369656.189, 324564.237, 747.058),
    (104, 7369663.243, 324536.306, 747.2),
    (104, 7369663.778, 324535.855, 747.26),
    (104, 7369677.437, 324553.134, 747.03),
    (104, 7369677.972, 324552.683, 747.09),
    (104, 7369682.974, 324595.781, 747.36),
    (104, 7369683.506, 324595.323, 747.3),
    (104, 7369692.048, 324604.358, 747.38),
    (104, 7369699.007, 324609.429, 748.26),
    (104, 7369713.214, 324621.169, 747.91),
    (104, 7369713.621, 324620.595, 747.85),
    (105, 7369725.901, 324638.233, 748.4),
    (105, 7369726.991, 324633.206, 748.28),
    (105, 7369727.458, 324639.343, 748.26),
    (105, 7369727.599, 324617.706, 748.81),
    (105, 7369728.036, 324631.741, 748.2),
    (105, 7369728.984, 324618.693, 748.71),
    (105, 7369733.149, 324643.4, 748.78),
    (105, 7369736.445, 324624.342, 748.76),
    (105, 7369738.104, 324642.021, 748.65),
    (105, 7369738.425, 324621.578, 748.73),
    (105, 7369741.941, 324609.654, 748.7),
    (105, 7369743.163, 324610.525, 748.7),
    (105, 7369745.23, 324611.931, 748.75),
    (105, 7369748.989, 324611.547, 748.7),
    (105, 7369750.323, 324630.859, 749.1),
    (105, 7369750.332, 324610.663, 748.73),
    (105, 7369751.361, 324631.6, 749.19),
    (105, 7369751.771, 324608.004, 748.88),
    (105, 7369757.376, 324652.652, 749.41),
    (105, 7369757.782, 324652.082, 749.35),
    (105, 7369758.165, 324618.09, 749.2),
    (105, 7369758.256, 324616.312, 749.21),
    (105, 7369758.42, 324612.744, 749.35),
    (105, 7369759.225, 324620.688, 749.29),
    (105, 7369773.828, 324633.556, 749.73),
    (105, 7369774.235, 324632.986, 749.8),
    (105, 7369791.933, 324677.292, 750.81),
    (105, 7369792.34, 324676.722, 750.74),
    (105, 7369807.871, 324657.829, 751.93),
    (105, 7369808.278, 324657.259, 752.0),
    (105, 7369824.799, 324669.898, 753.45),
    (105, 7369825.206, 324669.328, 753.5),
    (106, 7369852.923, 324720.779, 754.01),
    (106, 7369853.331, 324720.208, 753.95),
    (106, 7369864.317, 324728.749, 754.64),
    (106, 7369871.004, 324702.842, 754.5),
    (106, 7369871.411, 324702.272, 754.56),
    (106, 7369873.876, 324736.75, 755.26),
    (106, 7369877.003, 324738.993, 755.33),
    (106, 7369883.835, 324745.739, 755.85),
    (106, 7369888.556, 324746.248, 755.95),
    (106, 7369891.336, 324754.045, 757.05),
    (106, 7369892.66, 324718.283, 756.68),
    (106, 7369893.066, 324717.713, 756.73),
    (106, 7369897.488, 324754.763, 756.9),
    (106, 7369913.881, 324766.436, 758.27),
    (106, 7369914.905, 324764.955, 758.15),
    (106, 7369916.69, 324767.411, 758.3),
    (106, 7369917.183, 324766.912, 758.15),
    (106, 7369917.702, 324753.27, 757.16),
    (106, 7369918.516, 324753.851, 757.27),
    (106, 7369920.913, 324753.641, 757.15),
    (106, 7369921.941, 324752.153, 758.07),
    (106, 7369929.333, 324744.107, 758.82),
    (106, 7369930.357, 324742.627, 758.92),
]


def abrir(caminho):
    b = gzip.decompress(Path(caminho).read_bytes())
    _, n = struct.unpack('<II', b[4:12])
    cab = json.loads(b[12:12 + n])
    ini = (12 + n + 7) // 8 * 8

    def troca(o):
        if isinstance(o, dict):
            if '@' in o:
                a = cab['arrays'][o['@']]
                p = ini + a['o']
                return imp._decodificar(a, b[p:p + a['n'] * a['w']])
            return {k: troca(v) for k, v in o.items()}
        return [troca(v) for v in o] if isinstance(o, list) else o
    return troca(cab['root'])


def tri(g):
    p = np.asarray(g['p'], float).reshape(-1, 3)
    return p[np.asarray(g['i']).reshape(-1, 3).astype(int)]


def areas(t):
    c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    return np.abs(c[:, 2]).sum() / 2, np.linalg.norm(c, axis=1).sum() / 2


def cota_em(T, x, y):
    """z das faces que cobrem (x, y); a mais alta."""
    a, b, c = T[:, 0], T[:, 1], T[:, 2]
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    ok = np.abs(d) > 1e-9
    d = np.where(ok, d, 1)
    u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
    v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
    m = ok & (u >= -1e-3) & (v >= -1e-3) & (u + v <= 1.001)
    return float((u * a[:, 2] + v * b[:, 2] + (1 - u - v) * c[:, 2])[m].max()) if m.any() else None


def medir(pasta):
    pasta = Path(pasta)
    d = json.loads((pasta / 'index.json').read_text())
    plan, sup = collections.Counter(), collections.Counter()
    malhas = collections.Counter()
    faces = collections.defaultdict(list)
    for t in d['tiles']:
        q = abrir(pasta / t['file'])
        for sec in ('surf', 'tat', 'paint'):
            for k, g in (q.get(sec) or {}).items():
                T = tri(g)
                a, b = areas(T)
                plan[sec, k] += a
                sup[sec, k] += b
                faces[sec, k].append(T)
        for g in q.get('mesh', []):
            malhas[(g.get('info') or {}).get('t', '?')] += 1
    faces = {k: np.concatenate(v) for k, v in faces.items()}
    return d, plan, sup, malhas, faces


def main():
    d, plan, sup, malhas, faces = medir(sys.argv[1])
    f, Q = d['feat'], {q['i']: q for q in d['quant']}
    linhas = []

    def comp(item, medido, extra=''):
        q = Q[item]['q'] if item in Q else None
        dif = '' if q is None else f'{medido - q:+.2f} ({(medido - q) / q * 100 if q else 0:+.2f} %)'
        linhas.append({'item': item, 'medido': round(medido, 2), 'quant': q})
        print(f'{item[:46]:46} medido {medido:10.2f}   quant {q if q is not None else "-":>9}   {dif}  {extra}')

    print('== superfícies (m²): planta | 3D')
    for k in sorted(plan):
        print(f'   {k[0]:6}{k[1]:28}{plan[k]:10.2f} | {sup[k]:10.2f}')

    print('\n== geometria x quant')
    s = lambda *ks: sum(plan[k] for k in ks)
    passeio = s(('surf', 'passeio'))
    comp('Passeio e canteiro em concreto (área)', passeio)
    comp('Concreto do passeio e = 7 cm', passeio * .07)
    comp('Lastro de brita e = 5 cm', passeio * .05)
    comp('Ciclovia (área)', s(('surf', 'ciclovia')))
    comp('Plataformas de ônibus (área)', s(('surf', 'plataforma')))
    # pedestre e veículo saem na mesma superfície: só a soma se compara
    rp = Q['Rampas de pedestre (área)']['q'] + Q['Rampas de acesso de veículos (área)']['q']
    ra = s(('surf', 'rampa'))
    print(f"{'Rampas (pedestre + veículo)':46} medido {ra:10.2f}   quant {rp:9.2f}   {ra - rp:+.2f} ({(ra - rp) / rp * 100:+.2f} %)")
    comp('Piso tátil de alerta amarelo 40×40', s(('tat', 'tatil_alerta_amarela')))
    comp('Piso tátil de alerta azul 25×25', s(('tat', 'tatil_alerta_azul')))
    comp('Piso tátil direcional azul 25×25', s(('tat', 'tatil_direcional_azul')))
    for c in ('amarela', 'azul', 'branca', 'vermelha'):
        comp('Pintura de solo – ' + c, s(('paint', c)))
    comp('Forração – grama (área)', s(('surf', 'grama')))
    seg = lambda l, k: float(np.linalg.norm(np.diff(np.asarray(l, float)[:, :k], axis=0), axis=1).sum())
    comp('Gradil', sum(seg(l, 3) for l in f['gradil']), f"em planta {sum(seg(l, 2) for l in f['gradil']):.2f} m")
    for item, k in (('Abrigos de ônibus', 'abrigos'), ('Placas de sinalização vertical', 'placas'),
                    ('Colunas semafóricas', 'colunas'), ('Grupos focais', 'focais'),
                    ('Controladores semafóricos', 'controladores'),
                    ('Postes de iluminação (Enel)', 'postes'), ('Árvores (mudas)', 'arvores')):
        comp(item, len(f[k]))
    conta = lambda k, c: ', '.join(f'{a or "sem código/espécie"} x{n}' for a, n in collections.Counter(x.get(c) for x in f[k]).most_common())
    print('   placas :', conta('placas', 'codigo'))
    print('   árvores:', conta('arvores', 'especie'))
    print('   postes :', conta('postes', 'tipo'))

    print('\n== tabelas das pranchas (soma das folhas x TOTAL impresso)')
    for k, (v, tot) in U5.items():
        print(f'   5U-H {k:18} soma {sum(v):9.2f}  TOTAL {tot:9.2f}  dif {tot - sum(v):+8.2f}')
    for k, v in A5.items():
        print(f'   5A-1 {k:18} soma {sum(v):9.2f}')

    print('\n== cotas impressas x superfície do modelo (m; modelo - prancha)')
    o = d['origin']
    pisos = np.concatenate([T for (sec, k), T in faces.items() if sec == 'surf'])
    for nome, pts in (('5A rev. 1', COTAS_5A), ('5U rev. H', COTAS_5U)):
        difs = []
        for folha, N, E, cota in pts:
            z = cota_em(pisos, E - o['E'], N - o['N'])
            if z is None:
                print(f'   {nome} {folha} N {N:.2f} E {E:.2f} cota {cota:.3f}  fora das superfícies')
                continue
            difs.append((folha, z + o['Z'] - cota))
            print(f'   {nome} {folha} N {N:.2f} E {E:.2f} cota {cota:.3f}  modelo {z + o["Z"]:.3f}  {difs[-1][1]:+.3f}')
        for fl in sorted({a for a, _ in difs}):
            v = [b for a, b in difs if a == fl]
            print(f'   -> {nome} folha {fl}: n={len(v)}  mediana {np.median(v):+.3f}  de {min(v):+.3f} a {max(v):+.3f}')
    if '--json' in sys.argv:
        Path(sys.argv[sys.argv.index('--json') + 1]).write_text(json.dumps(linhas, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
