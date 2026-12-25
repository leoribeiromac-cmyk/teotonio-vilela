#!/usr/bin/env python3
"""Ajuste da rodada 2: as legendas pintadas na pista (ÔNIBUS, PARE, bicicleta).

    python3 ferramentas/ajustes/r2-legendas.py modelo3d/teotonio [--so-ler]
    python3 ferramentas/modelo3d-listar.py modelo3d/teotonio      (depois)

A hachura do DWG chegou ao modelo sem os contornos de dentro: o vazio do Ô, do
B, do P, do A, do R e de parte das rodas da bicicleta saiu pintado, e o I de
ÔNIBUS (um retângulo só) se perdeu. É erro de IMPORTAÇÃO, não de projeto.

A letra é a mesma do desenho (Arial esticada): o texto é encaixado em cima das
letras que já estão no modelo, e dele saem só os vazios e o I. Posição, tamanho
e contorno de fora de cada letra ficam como estavam; nenhuma quantidade muda.
A roda cheia recebe o vazio da roda aberta do mesmo símbolo, em outro ponto da
via. Pode rodar de novo sem efeito.

Origem da pintura: 5L-105 xref SIN-002 e 5S-102/103 (a fonte que está na ficha da pintura).
Precisa de numpy, shapely e fonttools, e da fonte Liberation Sans (métrica Arial).
"""
import glob, os, sys
from collections import defaultdict
import numpy as np
import shapely
from shapely.geometry import MultiPoint, Polygon
from shapely.ops import unary_union
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

AQUI = os.path.dirname(os.path.abspath(__file__))
_f = open(os.path.join(AQUI, 'r1-proj.py'), encoding='utf-8').read()
_n = {'__file__': os.path.join(AQUI, 'r1-proj.py')}
exec(_f[:_f.index('def malha(')], _n)     # ler() e gravar() dos trechos, os mesmos do r1
ler, gravar = _n['ler'], _n['gravar']
FONTE = TTFont('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf')

GLIFO = {}     # letra: contorno de fora em pontos, vazios, contorno, avanço


def glifo(c):
    """contornos do glifo, com as curvas em 10 passos"""
    nome = FONTE.getBestCmap()[ord(c)]; gs = FONTE.getGlyphSet(); p = DecomposingRecordingPen(gs); gs[nome].draw(p); fora, L = [], []
    for op, a in p.value:
        if op == 'moveTo': L = [a[0]]
        elif op == 'lineTo': L.append(a[0])
        elif op == 'qCurveTo':
            pts = [L[-1]] + list(a); ctl = pts[1:-1]; ini = np.array(pts[0], float)
            for i, q in enumerate(ctl):
                q = np.array(q, float); fim = np.array(pts[-1], float) if i == len(ctl) - 1 else (q + np.array(ctl[i + 1], float)) / 2
                for t in np.linspace(0, 1, 11)[1:]: L.append(tuple((1 - t) ** 2 * ini + 2 * t * (1 - t) * q + t * t * fim))
                ini = fim
        elif op == 'closePath': fora.append(np.array(L, float))
    return fora, FONTE['hmtx'][nome][0]


def densa(cs, n):
    P = []
    for k in cs:
        q = np.vstack([k, k[:1]]); L = np.linalg.norm(np.diff(q, axis=0), axis=1); s = np.r_[0, L.cumsum()]
        t = np.linspace(0, s[-1], n, endpoint=False); P.append(np.c_[np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])])
    return np.vstack(P)


def vizinho(A, B):
    d = ((A[:, None] - B[None]) ** 2).sum(2); return d.argmin(1), np.sqrt(d.min(1))


def caixa(modelo, q):
    """escala e posição que levam a caixa do glifo à caixa da letra (já girada)"""
    m0, m1, q0, q1 = modelo.min(0), modelo.max(0), q.min(0), q.max(0); S = (q1 - q0) / (m1 - m0); return S, q0 - S * m0


def encaixa(palavra, bordas):
    """[(M, t) por letra] e o pior desvio. Gira até a ordem e a forma das letras baterem; depois refina cada uma ponto a ponto"""
    melhor = (9e9,)
    for g in range(0, 360, 2):
        a = np.radians(g); R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); Q = [b @ R for b in bordas]; ordem = np.argsort([q[:, 0].mean() for q in Q]); e, F = 0, []
        for c, k in zip(palavra, ordem):
            S, t = caixa(GLIFO[c][0], Q[k]); P = GLIFO[c][0] * S + t; e += vizinho(Q[k][::3], P)[1].mean() + vizinho(P[::3], Q[k])[1].mean(); F.append((k, R @ np.diag(S), R @ t))
        if e < melhor[0]: melhor = (e, F)
    fora, pior, D = {}, 0, {}
    for c, (k, M, t) in zip(palavra, melhor[1]):
        G, B = GLIFO[c][0], bordas[k]
        for _ in range(30): P = G @ M.T + t; j, _d = vizinho(P, B); q = np.linalg.lstsq(np.c_[G, np.ones(len(G))], B[j], rcond=None)[0]; M, t = q[:2].T, q[2]
        P = G @ M.T + t; D[c] = max(vizinho(B, P)[1].max(), vizinho(P, B)[1].max()); fora[k] = (c, M, t)
    # o S só serve para achar a palavra: nada nele é mexido, e a ponta dele na Arial da prancha é outra
    return fora, max(v for c, v in D.items() if c != 'S'), D


class Tinta:
    """a pintura de um trecho, separada nas manchas contínuas dela"""
    def __init__(s, S):
        s.S = S; s.P = S['p'].reshape(-1, 3).astype(float); s.I = S['i'].reshape(-1, 3).astype(int); pai = list(range(len(s.I)))
        def f(x):
            while pai[x] != x: pai[x] = pai[pai[x]]; x = pai[x]
            return x
        d = {}
        for i, t in enumerate(s.I):
            for v in t:
                q = tuple(np.round(s.P[v, :2] * 500).astype(int))
                if q in d: pai[f(i)] = f(d[q])
                else: d[q] = i
        g = defaultdict(list)
        for i in range(len(s.I)): g[f(i)].append(i)
        s.M = [Mancha(s, np.array(v)) for v in g.values() if len(v) > 5]


class Mancha:
    def __init__(s, T, tri):
        s.tri = tri; s.T3 = T.P[T.I[tri]]; s.pol = unary_union([Polygon(t[:, :2]).buffer(1e-4, join_style=2) for t in s.T3]).buffer(-1e-4, join_style=2)
        if s.pol.geom_type != 'Polygon': s.pol = max(s.pol.geoms, key=lambda a: a.area)
        c = np.array(s.pol.minimum_rotated_rectangle.exterior.coords) if s.pol.area else np.zeros((5, 2)); s.lado = sorted(np.linalg.norm(np.diff(c[:3], axis=0), axis=1)); s.furos = [np.array(h.coords)[:-1] for h in s.pol.interiors if Polygon(h).area > .004]
        s.borda = np.array(s.pol.exterior.coords)[:-1]


def malhar(pol, T3):
    """polígono → triângulos, com a cota lida na pintura que já existia (T3)"""
    G = [g.exterior.coords[:3] for g in shapely.constrained_delaunay_triangles(pol).geoms]; V = np.array(G).reshape(-1, 2); a, b, c = T3[:, 0], T3[:, 1], T3[:, 2]; det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]); ok = abs(det) > 1e-9; a, b, c, det = a[ok], b[ok], c[ok], det[ok]; Z = []
    for x, y in V:
        u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / det; v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / det
        k = np.minimum(np.minimum(u, v), 1 - u - v).argmax(); Z.append(a[k, 2] + u[k] * (b[k, 2] - a[k, 2]) + v[k] * (c[k, 2] - a[k, 2]))
    P = np.c_[V, Z]; u, i = np.unique(np.round(P, 4), axis=0, return_inverse=True); i = i.reshape(-1, 3); p = u[i]
    vira = (p[:, 1, 0] - p[:, 0, 0]) * (p[:, 2, 1] - p[:, 0, 1]) - (p[:, 2, 0] - p[:, 0, 0]) * (p[:, 1, 1] - p[:, 0, 1]) < 0; i[vira] = i[vira][:, ::-1]; return u, i


def sentido(T3):
    return np.sign(np.sum((T3[:, 1, 0] - T3[:, 0, 0]) * (T3[:, 2, 1] - T3[:, 0, 1]) - (T3[:, 2, 0] - T3[:, 0, 0]) * (T3[:, 1, 1] - T3[:, 0, 1])))


if __name__ == '__main__':
    pasta = sys.argv[1].rstrip('/'); so_ler = '--so-ler' in sys.argv; arqs = sorted(glob.glob(pasta + '/tiles/t*.bin')); D = {}
    for a in arqs:
        r = ler(a)
        if 'branca' in r.get('paint', {}): D[a] = (r, Tinta(r['paint']['branca']))
    # a roda aberta chega cortada em gomos, que se tocam (não fecha furo): é a mancha do tamanho da roda com pouca tinta dentro
    roda = lambda m: .45 < m.lado[0] < .65 and .95 < m.lado[1] < 1.2; aneis = [m for _, t in D.values() for m in t.M if roda(m) and m.pol.convex_hull.area / m.pol.area > 2.8]
    for c in 'OPARENBUSI':
        cs, w = glifo(c); cs.sort(key=lambda k: -Polygon(k).area); GLIFO[c] = (densa(cs[:1], 160), cs[1:], cs[0], w)
    total = defaultdict(int)
    for a, (r, T) in D.items():
        tira, novos = [], []
        def troca(m, pol, T3=None, s=1):
            u, i = malhar(pol, m.T3); novos.append((u, i if sentido(m.T3) > 0 else i[:, ::-1])); tira.extend(m.tri)
        letras = [m for m in T.M if 1.2 < m.lado[1] < 3.6 and m.lado[0] < 1.3 and len(m.tri) > 9]; vistos = set()
        for m in letras:
            if id(m) in vistos: continue
            grupo, fila = [], [m]
            while fila:
                k = fila.pop()
                if id(k) in vistos: continue
                vistos.add(id(k)); grupo.append(k); fila += [q for q in letras if id(q) not in vistos and q.pol.distance(k.pol) < .75]
            if len(grupo) < 3: continue
            onde = unary_union([g.pol for g in grupo]).centroid; bordas = [densa([g.borda], 160) for g in grupo]
            cand = [(e, s, F) for s in ('ONBUS', 'PARE') if len(s) == len(grupo) for F, e, d in [encaixa(s, bordas)]]; erro, s, F = min(cand, key=lambda c: c[0]) if cand else (9, '?', {})
            if '--letras' in sys.argv: print({c: round(v, 3) for c, v in encaixa(s, bordas)[2].items()})
            print(f'{os.path.basename(a)}  {s:6s} em E {onde.x:8.1f}  N {onde.y:8.1f}  {len(grupo)} letras, encaixe {erro * 100:.1f} cm', '' if erro < .10 else '  << NÃO ENCAIXOU, fica como está')
            if erro >= .10: total['fora'] += 1; continue
            onde_ = {}
            for k, (c, M, t) in F.items():
                g = grupo[k]; onde_[c] = (g, M, t); v = [Polygon(h @ M.T + t) for h in GLIFO[c][1]]; v = [q for q in v if g.pol.intersection(q).area > .6 * q.area]
                if v: troca(g, g.pol.difference(unary_union(v))); total['vazios'] += len(v)
            if s == 'ONBUS':     # o I fica a meio caminho: entre o fim do N e o começo do B, com a haste da mesma altura
                (gn, Mn, tn), (gb, Mb, tb) = onde_['N'], onde_['B']; ci = GLIFO['I'][2]; lx = (ci[:, 0].min() + ci[:, 0].max()) / 2; n1, b0 = GLIFO['N'][0].max(0)[0], GLIFO['B'][0].min(0)[0]
                dirN = [Mn @ [n1, y] + tn for y in (0, 1409)]; dirB = [Mb @ [b0, y] + tb for y in (0, 1409)]; meio = [(p + q) / 2 for p, q in zip(dirN, dirB)]; u = Mb[:, 0] * (ci[:, 0].max() - ci[:, 0].min()) / 2
                I = Polygon([meio[0] - u, meio[0] + u, meio[1] + u, meio[1] - u])
                if not shapely.contains_xy(I, T.P[T.I].mean(1)[:, :2]).any():   # já tem tinta ali: o I está no lugar
                    X = np.vstack([gn.T3, gb.T3]).reshape(-1, 3); c0 = X[:, :2].mean(0); c = np.linalg.lstsq(np.c_[X[:, :2] - c0, np.ones(len(X))], X[:, 2], rcond=None)[0]; L = [(*w, 0) for w in (c0 + [-20, -20], c0 + [60, -20], c0 + [-20, 60])]
                    u, i = malhar(I, np.array([L], float)); u[:, 2] = (u[:, :2] - c0) @ c[:2] + c[2]; novos.append((u, i if sentido(gn.T3) > 0 else i[:, ::-1])); total['I'] += 1
        for m in T.M:
            if not aneis or m.furos or not roda(m) or m.pol.convex_hull.area / m.pol.area > 1.05: continue
            k = np.sqrt(1 - np.median([q.pol.area for q in aneis]) / m.pol.area); c = np.array(m.pol.centroid.coords[0]); f = Polygon(c + (m.borda - c) * k)
            troca(m, m.pol.difference(f)); total['rodas'] += 1
        if not novos: continue
        S = r['paint']['branca']; fica = np.ones(len(T.I), bool); fica[tira] = False; P, I = [T.P], [T.I[fica]]; n = len(T.P)
        for u, i in novos: P.append(u); I.append(i + n); n += len(u)
        P, I = np.vstack(P), np.vstack(I); usa, I = np.unique(I, return_inverse=True); S['p'], S['i'] = P[usa].astype('f4').ravel(), I.astype('u4').ravel()
        if not so_ler: gravar(a, r)
    print('moldes de roda:', len(aneis), '·', dict(total) or 'nada a fazer (já aplicado)')
