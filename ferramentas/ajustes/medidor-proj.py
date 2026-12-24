#!/usr/bin/env python3
"""Medidor de PROJETO, parte 1: refaz a quantidade a partir do que está desenhado.

Uso:  python3 ferramentas/ajustes/medidor-proj.py modelo3d/teotonio

Só lê. Abre os trechos (.bin), mede área, volume, comprimento e contagem em
planta e compara com `quant` do index.json; confere também se cada objeto está
na camada da disciplina dele, os PIV com as pranchas 5F e a estaca do rótulo
dos dispositivos com a posição. Sai linha por linha: medido, quant, diferença.
"""
import base64
import collections
import gzip
import importlib.util
import json
import os
import re
import struct
import sys

import numpy as np

sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('imp', os.path.join(AQUI, '..', 'modelo3d-importar.py'))
imp = importlib.util.module_from_spec(_s)
_s.loader.exec_module(imp)
pasta = sys.argv[1].rstrip('/')


def ler(arq):
    b = gzip.decompress(open(arq, 'rb').read())
    n = struct.unpack('<I', b[8:12])[0]
    cab = json.loads(b[12:12 + n])
    base = (12 + n + 7) // 8 * 8
    vet = [imp._decodificar(x, b[base + x['o']:base + x['o'] + x['n'] * x['w']]) for x in cab['arrays']]

    def t(o):
        if isinstance(o, dict):
            return vet[o['@']] if '@' in o else {k: t(v) for k, v in o.items()}
        return [t(v) for v in o] if isinstance(o, list) else o
    return t(cab['root'])


def tri(g):
    return g['p'].reshape(-1, 3).astype(float)[g['i'].reshape(-1, 3)]


def area_planta(T):
    a, b = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    return float(np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2)


def volume(T, st=.1):
    """volume por colunas verticais: não depende do sentido das faces."""
    lo = T.reshape(-1, 3).min(0)
    col = collections.defaultdict(list)
    for a, b, c in T:
        D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(D) < 1e-9:
            continue
        q = np.array([a, b, c])[:, :2] - lo[:2]
        i0, i1 = np.floor(q.min(0) / st).astype(int), np.ceil(q.max(0) / st).astype(int)
        X, Y = np.meshgrid(np.arange(i0[0], i1[0] + 1), np.arange(i0[1], i1[1] + 1))
        x, y = lo[0] + (X + .5137) * st, lo[1] + (Y + .4891) * st
        u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D
        v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / D
        k = (u >= 0) & (v >= 0) & (u + v <= 1)
        for i, j, z in zip(X[k], Y[k], (a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]))[k]):
            col[(i, j)].append(z)
    s = 0
    for z in col.values():
        z.sort()
        s += sum(z[k + 1] - z[k] for k in range(0, len(z) - 1, 2))
    return s * st * st


def base_area(T):
    """área das faces viradas para baixo: guia = largura x comprimento."""
    N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    A = np.linalg.norm(N, axis=1)
    return float(A[N[:, 2] < -.95 * A].sum() / 2)


M = json.load(open(os.path.join(pasta, 'index.json'), encoding='utf-8'))
R = [ler(os.path.join(pasta, t['file'])) for t in M['tiles']]
surf = collections.Counter()
for r in R:
    for k, v in r['surf'].items():
        surf[k] += area_planta(tri(v))
malhas = [(m, (m.get('info') or {}).get('t') or '') for r in R for m in r['mesh']]


def soma(titulo, f):
    return sum(f(tri(m)) for m, t in malhas if titulo in t)


def compara(nome, medido, nota='', un=None):
    qs = [q for q in M['quant'] if q['i'].startswith(nome) and (un is None or q['u'] == un)]
    if not qs:
        print(f'  ??  {nome}: não há linha em quant')
        return
    q = qs[0]
    if medido is None:
        print(f'  --  {nome}: quant {q["q"]} {q["u"]} | não se mede na malha: {nota}')
        return
    d = medido - q['q']
    pc = 100 * d / q['q'] if q['q'] else 0
    marca = 'ok ' if abs(pc) <= 1 else 'DIF'
    print(f'  {marca} {nome}: medido {medido:.2f} | quant {q["q"]} {q["u"]} | {d:+.2f} ({pc:+.2f} %) {nota}')


cbuq = 'Revestimento asfáltico' if any(q['i'].startswith('Revestimento asf') for q in M['quant']) else 'CBUQ'
print('PAVIMENTO (área em planta das superfícies × espessura da 5P-105/151 rev. 1)')
A, G = surf['asfalto'], surf['rigido']
compara('Pavimento semirrígido', A)
compara(cbuq, A * .12, un='m³')
compara(cbuq, A * .12 * 2.4, 'densidade 2,40 adotada', un='t')
compara('BGTC', A * .20)
compara('BGS e = 15', A * .15)
compara('Pavimento rígido', G)
compara('Concreto da placa', G * .24)
compara('CCR', G * .12)
compara('BGS e = 20', G * .20)
print('GUIAS E SARJETAS (comprimento = área da base ÷ largura)')
compara('Guia 0,15 × 0,30', soma('Detalhe C', base_area) / .15)
compara('Guia 0,15 × 0,35', soma('Detalhe D', base_area) / .15, '| quant inclui 135 m junto ao Muro E sem guia desenhada')
compara('Superguia', soma('Superguia', base_area) / .20)
compara('Guia sem sarjeta', soma('sem sarjeta', base_area) / .15)
compara('Guia rebaixada', soma('Guia rebaixada', base_area) / .15)
compara('Sarjetas', surf['sarjeta'])
print('ESTRUTURAS')
v = soma('Muro E', volume)
compara('Muro E – concreto', v, '(por colunas; seção ÷ 135 m = %.3f m²)' % (v / 135))


def eixo(p):
    """-> (pista, estaca em m, afastamento)"""
    m = None
    for k, a in AL.items():
        d = np.hypot(*(a[1] - p[:2]).T)
        j = int(d.argmin())
        if m is None or d[j] < m[2]:
            m = (k, a[0] + j, float(d[j]))
    return m


AL = {k: (v['m0'], np.frombuffer(base64.b64decode(v['xy']['b64']), '<f4').reshape(-1, 2).astype(float))
      for k, v in M['align'].items() if k in ('PD', 'PE')}


def ext_eixo(titulo, k):
    P = np.vstack([m['p'].reshape(-1, 3) for m, t in malhas if titulo in t])
    m0, a = AL[k]
    s = [m0 + int(np.hypot(*(a - p[:2]).T).argmin()) for p in P[::max(1, len(P) // 1500)]]
    return min(s), max(s)


a, b = ext_eixo('Muro E', 'PE')
print(f'      Muro E vai da PE {a // 20:.0f}+{a % 20:.0f} à PE {b // 20:.0f}+{b % 20:.0f} (5C-104: 129+15 a 136+10)')
P = np.vstack([m['p'].reshape(-1, 3)[:, :2] for m, t in malhas if 'Muro D' in t]).astype(float)
q = P - P.mean(0)
w = np.linalg.svd(q, full_matrices=False)[2]
print(f'      Muro D: parede {np.ptp(q @ w[0]):.1f} m entre extremos (5C-108: 39,00, alas à parte)')
compara('Muro D', None, 'soma das três medidas da 5C-108')
compara('Muros B e C', float(sum('Muros B e C' in t for _, t in malhas)))
Bq = np.vstack([m['p'].reshape(-1, 3) for m, t in malhas if 'Bueiro celular' in t]).astype(float)
e = np.array([-46.571 + 78.552, -70.795 + 57.904])
s = (Bq[:, :2] - [-78.552, -57.904]) @ (e / np.linalg.norm(e))
pl = s[np.abs(Bq[:, 2] - (-.854 + .241 * s / np.linalg.norm(e))) < .02]
compara('Bueiro', float(np.linalg.norm(e)), '(boca a boca, cantos internos)')
print(f'      soleira: de {pl.min():.2f} a {pl.max():.2f} m ao longo do eixo')
print('DRENAGEM')
LID = [np.array(l['c'][:2], float) for l in M['dren']['lids']]


def centro(p):
    """o tubo é desenhado até a face do poço: leva a ponta ao centro dele."""
    p = np.array(p[:2], float)
    d = [np.hypot(*(c - p)) for c in LID]
    k = int(np.argmin(d))
    return LID[k] if d[k] < 1.6 else p


for d in (1.2, 1.0, .8, .6, .5):
    ts = [t for t in M['dren']['tubos'] if abs(t['d'] - d) < .01]
    pl = sum(float(np.hypot(*(centro(t['a']) - centro(t['b'])))) for t in ts)
    fa = sum(float(np.hypot(*np.subtract(t['a'][:2], t['b'][:2]))) for t in ts)
    cp = [t['C'] for t in ts if t.get('C')]
    compara('Tubo de concreto Ø%s' % f'{d:.2f}'.replace('.', ','), pl,
            f'| {len(ts)} trechos; desenhado até a face {fa:.2f}; C escrito em {len(cp)}, soma {sum(cp):.2f}')
ids = collections.defaultdict(set)
for m, t in malhas:
    g = re.search(r'(PV-\w+ EXIST|(?:BLETC|BLET|BLED|BLD|BLT|PV|CX\.COL)-\S+)', t)
    if m['g'] == 'dre' and g:
        k = g.group(1)
        ids['PVE' if 'EXIST' in k else k.split('-')[0]].add(k)
for k, i in (('BLD', 'Boca de lobo dupla'), ('BLED', 'Boca de leão dupla'), ('BLET', 'Boca de leão tripla'),
             ('BLETC', 'Boca de leão tripla conjugada'), ('BLT', 'Boca de lobo tripla'), ('CX.COL', 'Caixa coletora existente'),
             ('PV', 'Poço de visita'), ('PVE', 'Poço de visita existente (mantido)')):
    q = next(q for q in M['quant'] if q['i'] == i)
    print(f'  {"ok " if len(ids[k]) == q["q"] else "DIF"} {i}: {len(ids[k])} desenhados | quant {q["q"]:.0f}')
for nome in ('Sarjetões', 'Valetas'):
    achou = [t for _, t in malhas if re.search({'S': 'sarjet[õã]', 'V': 'valeta'}[nome[0]], t, re.I)]
    compara(nome, float(len(achou)) if achou else None, 'nenhuma malha com essa ficha (só a quantidade)')

print('CAMADA (disciplina) DE CADA GRUPO')
esp = {'guia': 'geo', 'muro': 'geo', 'muroD': 'geo', 'muroE': 'geo'}
fora = collections.Counter((m['m'], m['g']) for m, t in malhas if m['m'] in esp and m['g'] != esp[m['m']])
dre = collections.Counter(m['g'] for m, t in malhas if re.search('bueiro|dissipador|bacia de captação|poço de visita|boca de l', t, re.I))
print('  fora da camada esperada:', dict(fora) or 'nenhum', '| drenagem em:', dict(dre))

print('BUEIRO DESOBSTRUÍDO (terreno/solo dentro da seção 5,00 × 2,00)')
u = e / np.linalg.norm(e)
nv = np.array([-u[1], u[0]])
C = float(np.linalg.norm(e))
rng = np.random.default_rng(0)
for r in R:
    for nome, g in [('terreno', r['terr'])] + list(r['skirt'].items()):
        T = tri(g)
        if not len(T):
            continue
        W = np.einsum('kj,ijl->ikl', rng.dirichlet([1, 1, 1], 60), T)
        x = (W[..., :2] - [-78.552, -57.904]) @ u
        y = (W[..., :2] - [-78.552, -57.904]) @ nv
        h = W[..., 2] - (-.854 + .241 * x / C)
        n = ((x > .3) & (x < C - .3) & (y > .05) & (y < 4.95) & (h > .03) & (h < 1.97)).any(1).sum()
        if n:
            print(f'  DIF {r["id"]} {nome}: {n} triângulos tapam a galeria')

# 5F-351 rev. 1 / 352 rev. B / 353 rev. 1: (pista, estaca, cota do PIV) conferidos à mão na prancha
print('PIV do modelo (conferir com a 5F-351/352/353; antes da PD 211 e da PE 109 vale a revisão do sítio)')
for k, v in M['piv'].items():
    if isinstance(v, list):
        print('  ', k, '; '.join(json.dumps(x, ensure_ascii=False) if not isinstance(x, (list, tuple)) else
                                 '/'.join(str(y) for y in x) for x in v)[:900])

print('ESTACA DO RÓTULO × POSIÇÃO (só o que passa de 3 m)')
vistos = set()
for m, t in malhas:
    g = re.search(r'\b(BL\w*)-(\d{3})\+(\d+(?:,\d+)?)', t)
    if m['g'] != 'dre' or not g or g.group(0) in vistos:
        continue
    vistos.add(g.group(0))
    c = m['p'].reshape(-1, 3).mean(0)
    est = int(g.group(2)) * 20 + float(g.group(3).replace(',', '.'))
    k = 'PD' if est >= 4000 else 'PE'
    m0, a = AL[k]
    s = m0 + int(np.hypot(*(a - c[:2]).T).argmin())
    if abs(s - est) > 3:
        print(f'  {g.group(0)}: desenhada na {k} {s // 20:.0f}+{s % 20:.0f} ({s - est:+.1f} m)')
