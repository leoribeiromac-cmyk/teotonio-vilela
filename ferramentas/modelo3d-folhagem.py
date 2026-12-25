#!/usr/bin/env python3
"""Desenha as texturas da vegetação do modelo 3D (nada de foto: tudo por conta).

Uso:  python3 ferramentas/modelo3d-folhagem.py modelo3d/teotonio/cel [folhas|chao]
Sai:  folhas.webp  atlas 4 × 4 de raminhos por espécie, capim e casca (com alfa)
      grama.webp   gramado visto de cima, sem emenda
      solo.webp    solo exposto do talude, sem emenda
A ordem das casas é a CEL do js/modelo3d/verde.js: mudou uma, mude a outra.
Depois rode ferramentas/modelo3d-listar.py e suba o VERSAO_MODELO3D do sw.js.
"""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N, SS = 384, 3
S = N * SS


def mist(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def vira(c, r, d=.10):
    """a mesma cor com um pouco de amarelo ou de azul: folha nenhuma é igual"""
    h = r.uniform(-d, d)
    return (c[0] * (1 + h * 1.6), c[1] * (1 + h * .5), c[2] * (1 - h))


def folha(d, x, y, a, L, W, cor, r, ponta=1.0, luz=1.0):
    """folha com as duas metades em tons diferentes, dobra e nervura"""
    cor = mist(vira(cor, r), luz * r.uniform(.86, 1.14))
    ca, sa = math.cos(a), math.sin(a)
    esq, dir_, m = [], [], []
    curva = r.uniform(-.14, .14)
    for i in range(9):
        t = i / 8
        w = W * .5 * math.sin(math.pi * min(1, t ** (.72 * ponta))) ** .85
        if i in (0, 8):
            w = 0
        px, off = L * t, L * curva * t * t
        for lst, s in ((esq, 1), (dir_, -1), (m, 0)):
            q = off + s * w
            lst.append((x + ca * px - sa * q, y + sa * px + ca * q))
    # y da imagem cresce para baixo: a metade virada para cima é a clara
    cima = 1.07 if ca > 0 else .89
    d.polygon(esq + m[::-1], fill=mist(cor, 1.96 - cima) + (255,))
    d.polygon(dir_ + m[::-1], fill=mist(cor, cima) + (255,))
    if L > 26 * SS / 3:
        d.line(m, fill=mist(cor, 1.28) + (255,), width=max(1, int(W * .055)))


def ramo(d, x, y, a, L, esp, cor, r, curva=0.):
    P = [(x, y, a)]
    n = 14
    for i in range(n):
        a += curva / n + r.uniform(-.05, .05)
        x += math.cos(a) * L / n
        y += math.sin(a) * L / n
        P.append((x, y, a))
    for i in range(n):
        d.line([P[i][:2], P[i + 1][:2]], fill=cor + (255,), width=max(2, int(esp * (1 - .75 * i / n))))
    return P


CIMA = -math.pi / 2
PAU = (92, 74, 54)


def galhada(d, r, n=9, abre=1.15, comp=(.46, .72), esp=5):
    """os raminhos de uma casa: um do meio e pares para os lados, a partir da base"""
    R = [ramo(d, S / 2, S * .985, CIMA + r.uniform(-.08, .08), S * .75, esp * SS / 1.5, PAU, r)]
    T = R[0]
    for i in range(n):
        k = 1 + int(i * 9 / n)
        lado = 1 if i % 2 else -1
        x, y, a = T[k]
        f = 1 - .5 * i / n
        R.append(ramo(d, x, y, a + lado * abre * r.uniform(.75, 1.1), S * r.uniform(*comp) * f, esp * SS / 2.4, PAU, r, -lado * .7))
    return R


def simples(d, r, cores, L, W, n, ponta=1., flor=None, ramos=9, abre=1.15, junto=1):
    R = galhada(d, r, ramos, abre)
    itens = []
    for i, P in enumerate(R):
        m = n if i else int(n * 1.4)
        for k in range(m):
            t = (k + r.random()) / m
            q = P[min(len(P) - 1, int(1 + t * (len(P) - 1)))]
            for _ in range(junto):
                lado = 1 if (k + _) % 2 else -1
                itens.append((r.random(), q[0], q[1], q[2] + lado * r.uniform(.35, 1.25), r.uniform(.65, 1.12)))
        q = P[-1]
        itens.append((1, q[0], q[1], q[2], 1.05))
    itens.sort()
    for z, x, y, a, s in itens:
        folha(d, x, y, a, L * s * SS, W * s * SS, r.choice(cores), r, ponta, .58 + .52 * z)
    if flor:
        flor(d, r, R)


def pinada(d, r, cores, comp, L, W, n, fol=15, flor=None):
    """folha composta: a ráquis com os pares de folíolos"""
    R = galhada(d, r, 6, 1.1, (.36, .55))
    itens = []
    for P in R:
        for k in range(n):
            q = P[min(len(P) - 1, 2 + int((k + r.random()) / n * (len(P) - 2)))]
            lado = 1 if k % 2 else -1
            itens.append((r.random(), q, q[2] + lado * r.uniform(.3, 1.2)))
        itens.append((1, P[-1], P[-1][2]))
    itens.sort(key=lambda t: t[0])
    for z, q, a in itens:
        c = r.choice(cores)
        Lr = comp * SS * r.uniform(.75, 1.1)
        Q = ramo(d, q[0], q[1], a, Lr, 1.6 * SS, mist(c, .8), r, r.uniform(-.5, .5))
        for i in range(fol):
            u = .12 + .88 * i / (fol - 1)
            p = Q[min(len(Q) - 1, int(u * (len(Q) - 1)))]
            for lado in (1, -1):
                s = math.sin(math.pi * min(1, .18 + u * .78)) ** .5
                folha(d, p[0], p[1], p[2] + lado * 1.08, L * SS * s, W * SS, c, r, 1, .62 + .46 * z)
    if flor:
        flor(d, r, R)


def corola(d, x, y, R, cor, r, petalas=5, miolo=(236, 214, 120), chata=None):
    """flor aberta: pétala por pétala, com o miolo; chata = quanto ela está de lado"""
    ch, g0, g = chata or r.uniform(.55, 1), r.random() * 6.28, r.random() * 3.14
    cg, sg = math.cos(g), math.sin(g)
    for i in range(petalas):
        a = g0 + i * 2 * math.pi / petalas
        P = []
        for k in range(11):
            b = k / 11 * 2 * math.pi
            u, v = R * (.56 + .46 * math.cos(b)), R * .40 * math.sin(b)
            px, py = u * math.cos(a) - v * math.sin(a), (u * math.sin(a) + v * math.cos(a)) * ch
            P.append((x + px * cg - py * sg, y + px * sg + py * cg))
        d.polygon(P, fill=mist(cor, r.uniform(.84, 1.08)) + (255,))
    d.ellipse([x - R * .16, y - R * .16, x + R * .16, y + R * .16], fill=miolo + (255,))


def flores_ipe(d, r, R, bolas=17, por=22):
    """o ipê floresce em bolas de trombetas na ponta do galho"""
    C = []
    for P in R:
        C.append(P[-1][:2])
        C.append(P[int(len(P) * r.uniform(.45, .8))][:2])
    r.shuffle(C)
    for x, y in C[:bolas]:
        B = r.uniform(30, 46) * SS
        F = [(r.random() ** .5 * B, r.random() * 6.28) for _ in range(por)]
        F.sort(reverse=True)
        for q, a in F:
            fx, fy = x + math.cos(a) * q, y + math.sin(a) * q * .85
            baixo = .80 + .24 * (1 - (fy - y + B) / (2 * B))
            corola(d, fx, fy, r.uniform(9, 13.5) * SS, mist(r.choice([(250, 200, 22), (244, 186, 10), (255, 214, 48)]), baixo), r, 5, (206, 132, 12))


def flores_manaca(d, r, R, n=26):
    """a mesma árvore tem flor branca (nova), rosa e roxa (velha), em cacho na ponta"""
    C = []
    for P in R:
        for _ in range(3):
            q = P[int(len(P) * r.uniform(.5, .999))]
            C.append((q[0] + r.uniform(-26, 26) * SS, q[1] + r.uniform(-26, 26) * SS))
    r.shuffle(C)
    for x, y in C[:n]:
        base = r.choice([(246, 238, 246), (238, 214, 236), (206, 138, 206), (168, 92, 182), (150, 78, 170)])
        corola(d, x, y, r.uniform(15, 22) * SS, base, r, 5, (232, 206, 150))


def panicula(cor, n, sobe, raio, miudo):
    def f(d, r, R):
        for P in sorted(R, key=lambda p: p[-1][1])[:n]:
            x, y, a = P[-1]
            a = CIMA + (a - CIMA) * .4
            for i in range(miudo):
                u = r.random()
                w = raio * (1 - u * .72) * math.sqrt(r.random()) * r.choice([1, -1])
                px = x + math.cos(a) * u * sobe * SS - math.sin(a) * w * SS
                py = y + math.sin(a) * u * sobe * SS + math.cos(a) * w * SS
                corola(d, px, py, r.uniform(4.6, 7) * SS, mist(cor, r.uniform(.84, 1.06)), r, 5, mist(cor, .72))
    return f


def soltas(cores, n, R0):
    def f(d, r, R):
        for _ in range(n):
            P = r.choice(R)
            q = P[int(len(P) * r.uniform(.35, .999))]
            corola(d, q[0] + r.uniform(-18, 18) * SS, q[1] + r.uniform(-18, 18) * SS, r.uniform(*R0) * SS, r.choice(cores), r)
    return f


def capim(d, r, n, alto, larg, cores, seco=.16, abre=.5):
    F = sorted((r.random(), i) for i in range(n))
    for z, _ in F:
        x = S / 2 + r.gauss(0, 1) * S * .15 * larg
        a = CIMA + (x - S / 2) / S * 1.8 * abre + r.gauss(0, .16)
        L = S * alto * r.uniform(.45, 1.0)
        c = r.choice(cores) if r.random() > seco else (186, 168, 104)
        c = mist(vira(c, r), .55 + .55 * z)
        w = r.uniform(3.2, 6.0) * SS
        y, cv = S * 1.0, r.gauss(0, .55) + (x - S / 2) / S * 2.2 * abre
        E, D = [], []
        for i in range(11):
            t = i / 10
            k = w * .5 * (1 - t) ** .7
            E.append((x - math.sin(a) * k, y + math.cos(a) * k))
            D.append((x + math.sin(a) * k, y - math.cos(a) * k))
            a += cv / 10
            x += math.cos(a) * L / 10
            y += math.sin(a) * L / 10
        d.polygon(E + D[::-1], fill=c + (255,))


def fractal(r, n, oit, base=4):
    """ruído somado em oitavas, sem emenda"""
    A = np.zeros((n, n))
    amp = 1.
    for o in range(oit):
        k = base * 2 ** o
        if k > n:
            break
        g = r.random((k, k))
        im = Image.fromarray((np.tile(g, (3, 3)) * 255).astype('uint8')).resize((n * 3, n * 3), Image.BICUBIC)
        A += amp * (np.asarray(im, float)[n:2 * n, n:2 * n] / 255 - .5)
        amp *= .56
    return A / A.std()


def casca():
    r = np.random.default_rng(4)
    a, b = fractal(r, N, 6, 4), fractal(r, N, 5, 8)
    y = np.arange(N)
    fenda = np.zeros((N, N))
    for k, amp in ((7, 1.), (13, .7), (23, .4)):
        x = np.arange(N) / N * 2 * np.pi * k
        fenda += amp * np.abs(np.sin(x[None, :] + a * .75 + np.sin(y[:, None] / N * 2 * np.pi + k) * .35))
    h = fenda / 1.95 + b * .10
    c = np.stack([78 + 72 * h, 67 + 63 * h, 54 + 52 * h], -1)
    liq = np.clip((b - 1.0) * .8, 0, 1)[..., None] * .5
    c = c * (1 - liq) + np.array([150, 156, 128]) * liq
    return Image.fromarray(np.clip(np.dstack([c, np.full((N, N), 255)]), 0, 255).astype('uint8'), 'RGBA')


LARGA = [(86, 112, 44), (74, 102, 40), (98, 122, 50), (64, 92, 38)]
# folha velha é uma em trinta: com uma em quatro, quase toda árvore da avenida saía salpicada de amarelo
ESCURA = [(56, 88, 38), (48, 78, 34), (66, 98, 42), (60, 92, 38), (52, 84, 38)] * 6 + [(98, 100, 44)]
CLARA = [(110, 134, 54), (96, 124, 48), (124, 142, 62)]
MANACA = [(72, 98, 44), (62, 88, 40), (84, 108, 50)]
CAPIM = [(98, 126, 48), (84, 114, 42), (114, 138, 56), (72, 102, 38)]
CASAS = [
    ('larga1', lambda d, r: simples(d, r, LARGA, 62, 29, 12)),
    ('larga2', lambda d, r: simples(d, r, LARGA, 53, 26, 14)),
    ('miuda', lambda d, r: simples(d, r, ESCURA, 42, 20, 15, junto=2)),
    ('pinada', lambda d, r: pinada(d, r, CLARA, 92, 21, 7.5, 5)),
    ('ipe1', lambda d, r: (galhada(d, r, 10), flores_ipe(d, r, galhada(d, r, 10)))),
    ('ipe2', lambda d, r: simples(d, r, [(118, 128, 44)], 44, 19, 2, flor=lambda d, r, R: flores_ipe(d, r, R, 11, 18))),
    ('manaca1', lambda d, r: simples(d, r, MANACA, 60, 21, 10, .9, flor=lambda d, r, R: flores_manaca(d, r, R, 46))),
    ('manaca2', lambda d, r: simples(d, r, MANACA, 62, 21, 12, .9, flor=lambda d, r, R: flores_manaca(d, r, R, 18))),
    ('jangada', lambda d, r: simples(d, r, LARGA, 60, 27, 12, flor=panicula((246, 242, 226), 6, 58, 24, 26))),
    ('cigarra', lambda d, r: pinada(d, r, CLARA, 86, 20, 7, 5, flor=panicula((246, 206, 44), 2, 74, 18, 26))),
    ('acoita', lambda d, r: simples(d, r, LARGA, 53, 25, 13, flor=soltas([(240, 206, 220), (228, 176, 200), (248, 232, 236)], 24, (9, 14)))),
    ('sebe', lambda d, r: simples(d, r, CLARA + LARGA, 32, 17, 16, junto=2, ramos=11)),
    ('sebeflor', lambda d, r: simples(d, r, LARGA, 34, 17, 14, junto=2, ramos=10, flor=soltas([(214, 70, 130), (232, 104, 156)], 34, (8, 13)))),
    ('capim', lambda d, r: capim(d, r, 90, 1.0, 1.0, CAPIM, .2, .8)),
    ('grama', lambda d, r: capim(d, r, 150, .52, 1.75, CAPIM, .1, .4)),
]


def atlas(sai):
    A = Image.new('RGBA', (4 * N, 4 * N))
    for i, (nome, f) in enumerate(CASAS + [('casca', None)]):
        r = random.Random(100 + i)
        if f is None:
            c = casca()
        else:
            g = Image.new('RGBA', (S, S))
            f(ImageDraw.Draw(g), r)
            a = np.asarray(g, float)
            # borda da casa vazia (4 px): o mip não puxa a casa vizinha; a base fica
            m = np.ones((S, S)); b = 4 * SS
            m[:b] = 0; m[:, :b] = 0; m[:, -b:] = 0
            a[..., 3] *= m
            p = a[..., :3] * a[..., 3:4] / 255
            al = a[..., 3]
            p = p.reshape(N, SS, N, SS, 3).mean((1, 3)); al = al.reshape(N, SS, N, SS).mean((1, 3))
            # o vazio leva a cor do vizinho: sem halo preto na borda da folha
            cor, peso = p.copy(), al / 255
            tot, w = cor.copy(), peso.copy()
            for s in (2, 6, 18, 60):
                bl = lambda q: np.asarray(Image.fromarray(np.clip(q, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s)), float)
                k = .001 if s < 60 else .00001
                tot += k * np.dstack([bl(cor[..., j]) for j in range(3)]); w += k * bl(peso * 255) / 255
            rgb = tot / np.maximum(w, 1e-9)[..., None]
            c = Image.fromarray(np.clip(np.dstack([rgb, al]), 0, 255).astype('uint8'), 'RGBA')
        A.paste(c, (i % 4 * N, i // 4 * N))
        print(nome, round(np.asarray(c)[..., 3].mean() / 255, 2))
    A.save(sai, quality=34, alpha_quality=30, method=6, exact=True)
    return A


def chao(pasta, n=512):
    r = random.Random(9); q = np.random.default_rng(9)
    K = 2; T = n * K
    g = Image.new('RGB', (T, T), (62, 74, 34)); d = ImageDraw.Draw(g)
    COR = [(94, 116, 46), (80, 104, 40), (108, 128, 54), (68, 92, 36), (122, 134, 66), (150, 142, 84)]
    for i in range(26000):
        z = i / 26000
        c = mist(vira(COR[min(5, int(r.random() ** 1.5 * 6))], r, .12), .55 + .55 * z)
        x, y, a = r.random() * T, r.random() * T, r.random() * 6.283
        L, w = r.uniform(12, 34) * K / 2, r.uniform(2.6, 5.4) * K / 2
        cv = r.gauss(0, .5)
        P = [(0, 0)]; aa = a
        for _ in range(4):
            aa += cv / 4; P.append((P[-1][0] + math.cos(aa) * L / 4, P[-1][1] + math.sin(aa) * L / 4))
        for ox in ((0, T, -T) if x < 40 or x > T - 40 else (0,)):
            for oy in ((0, T, -T) if y < 40 or y > T - 40 else (0,)):
                d.line([(x + ox + p, y + oy + s) for p, s in P], fill=c, width=max(1, int(w)))
    g = g.resize((n, n), Image.LANCZOS)
    g.save(os.path.join(pasta, 'grama.webp'), quality=46, method=6)
    a, b, c = fractal(q, n, 8, 4), fractal(q, n, 6, 16), fractal(q, n, 4, 64)
    h = a * .5 + b * .35 + c * .3
    base = np.stack([146 + 17 * h + 5 * b, 96 + 15 * h, 66 + 13 * h - 4 * b], -1)
    im = Image.fromarray(np.clip(base, 0, 255).astype('uint8')).resize((T, T), Image.BICUBIC); d = ImageDraw.Draw(im)
    for i in range(800):   # torrão e pedrisco, com a sombra do lado de baixo
        x, y, R = r.random() * T, r.random() * T, (2 + r.random() ** 4 * 13) * K / 2
        cc = r.choice([(168, 118, 84), (134, 86, 58), (184, 140, 106), (158, 146, 128)])
        k = r.randint(5, 8); f = [r.uniform(.7, 1.15) for _ in range(k)]
        for ox in (0, T, -T):
            for oy in (0, T, -T):
                pol = lambda s, dx: [(x + ox + dx + math.cos(j / k * 6.283) * R * f[j] * s, y + oy + dx + math.sin(j / k * 6.283) * R * f[j] * s) for j in range(k)]
                d.polygon(pol(1.05, R * .28), fill=(92, 58, 40)); d.polygon(pol(1, 0), fill=cc)
    im.resize((n, n), Image.LANCZOS).save(os.path.join(pasta, 'solo.webp'), quality=50, method=6)


if __name__ == '__main__':
    pasta = sys.argv[1]; que = sys.argv[2] if len(sys.argv) > 2 else ''
    os.makedirs(pasta, exist_ok=True)
    if que in ('', 'folhas'):
        atlas(os.path.join(pasta, 'folhas.webp'))
    if que in ('', 'chao'):
        chao(pasta)
    for f in ('folhas.webp', 'grama.webp', 'solo.webp'):
        p = os.path.join(pasta, f)
        if os.path.exists(p):
            print(f, os.path.getsize(p))
