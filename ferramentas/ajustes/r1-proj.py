#!/usr/bin/env python3
"""Ajustes de PROJETO, parte 1 (geometria, pavimento, muros, bueiro, drenagem).

Uso:  python3 ferramentas/ajustes/r1-proj.py modelo3d/teotonio
      python3 ferramentas/modelo3d-listar.py modelo3d/teotonio   (depois)

Idempotente: rodar de novo não muda nada. Cada mudança traz a prancha, a
revisão e a data que a provam. Nenhuma QUANTIDADE (quant.q), cota ou posição
de projeto é alterada; o que diverge entre pranchas vira texto com os dois
valores, e o modelo continua no que o engenheiro decidiu (campo sources).

Muda:
  tiles/t04.bin  bueiro: a boca destapada, mísulas, viga de testa, ficha
  tiles/t02.bin  ficha do Muro D
  tiles/t03.bin  ficha da boca de leão com o rótulo repetido
  index.json     textos de sources e quant; a capa SMA na estrutura do pavimento
  ../../js/modelo3d/visor.js  (se existir) o nome da capa: SMA + CBUQ
"""
import base64
import gzip
import importlib.util
import json
import os
import struct
import sys

import numpy as np

sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('imp', os.path.join(AQUI, '..', 'modelo3d-importar.py'))
imp = importlib.util.module_from_spec(_s)
_s.loader.exec_module(imp)

pasta = sys.argv[1].rstrip('/')


# ---------- leitura e escrita dos trechos (.bin "M3DP") ----------
def ler(arq):
    b = imp.abrir(arq)
    n = struct.unpack('<I', b[8:12])[0]
    cab = json.loads(b[12:12 + n])
    base = (12 + n + 7) // 8 * 8
    vet = []
    for x in cab['arrays']:
        o = base + x['o']
        vet.append(np.array(imp._decodificar(x, b[o:o + x['n'] * x['w']])))

    def t(o):
        if isinstance(o, dict):
            return vet[o['@']] if '@' in o else {k: t(v) for k, v in o.items()}
        return [t(v) for v in o] if isinstance(o, list) else o
    return t(cab['root'])


def gravar(arq, raiz):
    def t(o):
        if isinstance(o, np.ndarray):
            k = {'f': ('F', '<f4'), 'u': ('U', '<u4')}[o.dtype.kind] if o.dtype != np.uint8 else ('B', 'u1')
            return {'t': k[0], 'b64': base64.b64encode(o.astype(k[1]).tobytes()).decode()}
        if isinstance(o, dict):
            return {k: t(v) for k, v in o.items()}
        return [t(v) for v in o] if isinstance(o, list) else o
    b = imp.empacotar(t(raiz))
    if b != open(arq, 'rb').read():
        open(arq, 'wb').write(b)
    return len(b)


def malha(raiz, titulo):
    return next((m for m in raiz['mesh'] if titulo in ((m.get('info') or {}).get('t') or '')), None)


def linha(info, rotulo, valor):
    """troca (ou acrescenta) a linha da ficha; devolve se mudou."""
    for r in info['rows']:
        if r[0] == rotulo:
            mudou = r[1] != valor
            r[1] = valor
            return mudou
    info['rows'].append([rotulo, valor])
    return True


# ---------- o bueiro ----------
# Eixo e soleira lidos da própria malha do modelo: cantos internos da parede
# sudoeste nas duas bocas. 5H-554 rev. 1 (22/08/2024), perfil 4: C = 34,50 m,
# soleiras 744,146 (NW) e 744,387 (SE). Cota local = cota - 745.
A = np.array([-78.552, -57.904])
B = np.array([-46.571, -70.795])
Z0, Z1 = 744.146 - 745, 744.387 - 745
C = float(np.linalg.norm(B - A))
U = (B - A) / C                      # ao longo da galeria, NW -> SE
V = np.array([-U[1], U[0]])          # para a parede nordeste (vão livre 5,00)


def ponto(s, v, h):
    """s ao longo, v no vão (0 a 5,00), h acima da soleira."""
    q = A + U * s + V * v
    return [q[0], q[1], Z0 + (Z1 - Z0) * s / C + h]


def local(P):
    s = (P[:, :2] - A) @ U
    return np.c_[s, (P[:, :2] - A) @ V, P[:, 2] - (Z0 + (Z1 - Z0) * s / C)]


# O volume que tem de estar vazio: do meio da laje de baixo ao meio da laje de
# cima e ao meio das paredes (5C-103: tudo com 0,30 m), de boca a boca. O que
# do TERRENO e do SOLO cai aí dentro é corte de vala, não aterro: a galeria
# estava tapada nas duas bocas por ~4,9 m de talude.
CAIXA = [(np.array([1., 0, 0]), C + .02), (np.array([-1., 0, 0]), .02),
         (np.array([0, 1., 0]), 5.15), (np.array([0, -1., 0]), .15),
         (np.array([0, 0, 1.]), 2.15), (np.array([0, 0, -1.]), .15)]


def furar(g):
    """tira da malha {p, uv, i[, x]} o que está dentro da CAIXA."""
    P = g['p'].reshape(-1, 3).astype(float)
    UV = g['uv'].reshape(-1, 2).astype(float)
    X = g.get('x')
    I = g['i'].reshape(-1, 3)
    Lc = local(P)
    T = Lc[I]
    fora = np.zeros(len(I), bool)
    for n, d in CAIXA:
        fora |= (T @ n > d - 1e-3).all(1)
    if fora.all():
        return 0
    nP, nU, nX, nI = [], [], [], [I[fora].tolist()]
    base = len(P)

    def corta(pol, n, d):
        """-> (dentro, fora) do semiespaço n.q <= d; vértice = (local, p, uv, x)"""
        de, fo = [], []
        for k, a in enumerate(pol):
            b = pol[(k + 1) % len(pol)]
            da, db = a[0] @ n - d, b[0] @ n - d
            (de if da <= 0 else fo).append(a)
            if da == 0 and db > 0:
                fo.append(a)
            if da * db < 0:
                t = da / (da - db)
                m = tuple(a[j] + (b[j] - a[j]) * t for j in range(3)) + ((a if t < .5 else b)[3],)
                de.append(m)
                fo.append(m)
        return de, fo

    tirados = 0
    for tri in I[~fora]:
        pol = [(Lc[k], P[k], UV[k], int(X[k]) if X is not None else 0) for k in tri]
        restos = []
        for n, d in CAIXA:
            pol, r = corta(pol, n, d)
            if len(r) > 2:
                restos.append(r)
            if len(pol) < 3:
                break
        if len(pol) < 3:                     # só encostava: fica como era
            nI.append([tri.tolist()])
            continue
        tirados += 1
        for r in restos:
            q = np.array([m[1] for m in r])
            for k in range(1, len(r) - 1):
                if np.linalg.norm(np.cross(q[k] - q[0], q[k + 1] - q[0])) < 2e-4:
                    continue
                ids = []
                for m in (r[0], r[k], r[k + 1]):
                    ids.append(base + len(nP))
                    nP.append(m[1]); nU.append(m[2]); nX.append(m[3])
                nI.append([ids])
    if not tirados:
        return 0
    I2 = np.array([t for bl in nI for t in bl], np.uint32)
    P2 = np.vstack([P, nP]) if nP else P
    U2 = np.vstack([UV, nU]) if nU else UV
    X2 = None if X is None else np.concatenate([X, np.array(nX, np.uint8)])
    usa, inv = np.unique(I2, return_inverse=True)
    g['p'] = P2[usa].astype(np.float32).reshape(-1)
    g['uv'] = U2[usa].astype(np.float32).reshape(-1)
    g['i'] = inv.reshape(-1).astype(np.uint32)
    if X is not None:
        g['x'] = X2[usa]
    return tirados


def prisma(sec, s0, s1):
    """seção (v, h) extrudada de s0 a s1, faces para fora."""
    a = sum(sec[k][0] * sec[(k + 1) % len(sec)][1] - sec[(k + 1) % len(sec)][0] * sec[k][1] for k in range(len(sec)))
    if a < 0:
        sec = sec[::-1]
    n = len(sec)
    p = [ponto(s0, v, h) for v, h in sec] + [ponto(s1, v, h) for v, h in sec]
    t = []
    for k in range(n):
        j = (k + 1) % n
        t += [[k, j, n + j], [k, n + j, n + k]]
    for k in range(1, n - 1):
        t += [[0, k + 1, k], [n, n + k, n + k + 1]]
    # vértice próprio por face: aresta viva no sombreado
    P = np.array(p)
    # a base (U, V, z) é direta: a volta positiva em (v, h) olha para +s
    return P[np.array(t)].reshape(-1, 3)


def bueiro(r):
    m = malha(r, 'Bueiro celular')
    n = furar(r['terr']) + furar(r['skirt']['solo'])
    print('  bueiro: triângulos de terreno/solo recortados', n)
    # A ficha da lâmina d'água diz "piso do projeto + 0,12 m" na galeria, mas as
    # bordas dela subiam a 0,55 m para achar o talude que a tapava.
    a = malha(r, 'lâmina d’água')
    P = a['p'].reshape(-1, 3)
    L = local(P.astype(float))
    k = (L[:, 0] > -.05) & (L[:, 0] < C + .05) & (np.abs(L[:, 1] - 2.5) < 2.85) & (L[:, 2] > .121)
    P[k, 2] -= (L[k, 2] - .12).astype(np.float32)
    if '5C-00-103-1' not in m['info'].get('src', ''):
        pecas = []
        # 5C-103 rev. 1 (06/07/2023), VISTA FRONTAL: mísulas de 20 × 20 cm nos
        # quatro cantos internos; seção livre 5,00 × 2,00, paredes e lajes 0,30.
        for sec in ([(0, 0), (.2, 0), (0, .2)], [(5, 0), (5, .2), (4.8, 0)],
                    [(0, 2), (0, 1.8), (.2, 2)], [(5, 2), (4.8, 2), (5, 1.8)]):
            pecas.append(prisma(sec, 0, C))
        # 5C-102 rev. 1 (06/07/2023), CORTE A e PLANTA SUPERIOR: viga de testa
        # de 6,14 m (60 cm de largura em cima, 30 sobre a laje da galeria), topo
        # a 2,57 m da soleira, 25 cm de mesa + 32 cm de alma.
        for s, sent in ((0, -1), (C, 1)):
            a, b, c = s, s + sent * .30, s - sent * .30
            pecas.append(prisma([(-.57, 2.0), (5.57, 2.0), (5.57, 2.57), (-.57, 2.57)], min(a, b), max(a, b)))
            pecas.append(prisma([(-.57, 2.32), (5.57, 2.32), (5.57, 2.57), (-.57, 2.57)], min(a, c), max(a, c)))
        P = np.vstack(pecas)
        k = len(m['p']) // 3
        m['p'] = np.concatenate([m['p'], P.astype(np.float32).reshape(-1)])
        m['i'] = np.concatenate([m['i'], np.arange(k, k + len(P), dtype=np.uint32)])
        m['info']['src'] = ('DE-VM-TV-01-5C-00-103-1 (forma da aduela, 06/07/2023) · 5C-00-102-1 (ala e testa) · '
                            '5H-00-554-1 perfil 4 (22/08/2024) · GEOMETRICO ATUAL (F-HZ-BUEIRO-GALERIA)')
    i = m['info']
    linha(i, 'Seção', '1 célula 5,00 × 2,00 m (interna) · 5,60 × 2,60 m externa · mísulas 0,20 × 0,20 (5C-103 rev. 1)')
    linha(i, 'Comprimento', 'C = 34,50 m (5H-554 rev. 1, 22/08/2024); a 5C-101 rev. 1 (06/07/2023) tem 35 aduelas de 1,00 m = 35,00 m')
    linha(i, 'Lajes e paredes', '0,30 m (5C-103 rev. 1), concreto fck ≥ 30 MPa')
    linha(i, 'Alas', 'viga de testa com topo a 2,57 m da soleira (5C-102 rev. 1). Na 5C-102 a ala tem 0,25 m, '
                     '4,70 m e topo de 2,57 a 0,65 m; aqui ela segue a planta do GEOMETRICO, com 0,30 m e topo no terreno (adotado)')
    linha(i, 'Berço', 'areia média a grossa 0,10 · brita 2 0,10 · rachão 0,50 (5C-103 rev. 1)')
    linha(i, 'Abertura', 'Ø0,50 m na laje de teto para a BLT da PE 124+0,51 (5C-101 rev. 1 e 5H-502 rev. 1) – não desenhada')
    # 5C-105 rev. 1 (06/07/2023): as cotas e as medidas da bacia e do dissipador
    # conferem com as do modelo; o revestimento passa a ter documento.
    d = malha(r, 'Dissipador e regularização')
    linha(d['info'], 'Revestimento', 'pedra marroada argamassada 0,30 m (5C-105 rev. 1); regularização em i = 0,2 %')
    b = malha(r, 'Bacia de captação')
    linha(b['info'], 'Revestimento', 'enrocamento de pedra argamassada, Ø médio 0,20 m, e = 0,30 m (5C-105 rev. 1)')


def muro_d(r):
    # 5C-108 rev. 1 (19/09/2024), DETALHE "1": o título diz "BARBACÃ C/2,0m" e
    # a chamada do tubo "Ø 3" C/1,5 m". Não há como escolher: vão os dois.
    linha(malha(r, 'Muro D')['info'], 'Barbacãs', 'Ø3" a cada 1,5 m na chamada do detalhe e 2,0 m no título dele (5C-108 rev. 1) – conferir com o projetista')


def bled(r):
    # 5H-502 rev. 1 (22/08/2024): a boca de leão é desenhada junto à PD 222 e o
    # rótulo diz "EST. 226+8,17", o mesmo da BLT do ponto baixo. As cotas do
    # rótulo (T 748,581) são as do greide na PD 222 (748,514, 5F-352-B).
    linha(malha(r, 'BLED-226+8,17')['info'], 'Estaca',
          'desenhada na PD 221+19; o rótulo da 5H-502 rev. 1 repete "226+8,17" da BLT do ponto baixo')


tam = {}
for arq, f in (('t02', muro_d), ('t03', bled), ('t04', bueiro)):
    c = os.path.join(pasta, 'tiles', arq + '.bin')
    r = ler(c)
    f(r)
    tam[arq] = gravar(c, r)

# ---------- o nome da capa no visor ----------
# 5P-105 rev. 1 e 5P-151 rev. 1 (FEV/2024), QUADRO I e TABELA II: a camada 1 é
# "CONCRETO ASFÁLTICO SMA - FAIXA III", 4 cm, sobre duas de CBUQ faixa III de
# 4 cm. A espessura total (12 cm) não muda.
visor = os.path.join(pasta, '..', '..', 'js', 'modelo3d', 'visor.js')
sma = False
if os.path.exists(visor):
    t0 = t = open(visor, encoding='utf-8').read()
    for a, b in (("[['CBUQ', '3 camadas × 4 cm']", "[['Capa', 'SMA faixa III 4 cm'], ['Binder', 'CBUQ faixa III 2 × 4 cm']"),
                 ('CBUQ – concreto asfáltico (3 × 4 cm)', 'Capa SMA 4 cm + CBUQ 2 × 4 cm'),
                 ("LCOL = { CBUQ:", "LCOL = { SMA: '#121314', CBUQ:")):
        if b not in t:
            t = t.replace(a, b)
    if t != t0:
        open(visor, 'w', encoding='utf-8').write(t)
    sma = "LCOL = { SMA:" in t

# ---------- index.json ----------
idx = os.path.join(pasta, 'index.json')
M = json.load(open(idx, encoding='utf-8'))
for t in M['tiles']:
    if t['id'] in tam:
        t['bytes'] = tam[t['id']]
if sma and M['greide_str']['asf'][0] == ['CBUQ', 0.12]:
    M['greide_str']['asf'][0:1] = [['SMA', 0.04], ['CBUQ', 0.08]]


def fonte(nome, estado, texto):
    s = next(x for x in M['sources'] if x[0] == nome)
    s[1], s[2] = estado, texto


def soma(nome, marca, texto):
    """acrescenta ao texto que está lá (outra bancada pode ter mexido nele)."""
    s = next(x for x in M['sources'] if x[0] == nome)
    if marca not in s[2]:
        s[2] = s[2].rstrip() + ' ' + texto


# 5F-351 rev. 1 e 353 rev. 1 (11/04/2024), 5F-352 rev. B (25/04/2024): todos os
# PIV do modelo da PD 211 e da PE 109 em diante são os da prancha; antes disso
# vale a revisão do sítio (25/09/2025).
soma('Eixos e greide', '141+11,818', 'Da PD 211+00 e da PE 109+00 em diante os PIV são os das pranchas 5F-351 rev. 1, 352 rev. B e 353 rev. 1 (abr/2024). '
     'O greide da PE acaba no PIV 141+11,818 (5F-353); os 2,01 m até o fim do eixo seguem a última rampa.')
soma('Divergências entre desenhos', '5C-101 rev. 1',
     'Paradas no perfil 5F-353 rev. 1: PD 232+03,353 → 233+11,753 e PE 130+04,301 → 131+14,301. '
     'Bueiro: C = 34,50 m (5H-554 rev. 1, ago/2024, adotado) × 35 aduelas de 1,00 m = 35,00 m (5C-101 rev. 1, jul/2023). '
     'O muro A (5C-106 rev. A, 18/03/2024: PE 103+12 → 106+10, 56,90 m) não está no modelo nem nas quantidades.')
p = next(x for x in M['sources'] if x[0] == 'Pavimento')
p[2] = p[2].replace('semirrígido CBUQ 3×4 cm', 'semirrígido (Quadro I da rev. 1, fev/2024) capa SMA faixa III 4 cm + CBUQ faixa III 2×4 cm')
soma('Muros', '5C-107 rev. 1', 'Conferidos na 5C-104 rev. 3, 5C-107 rev. 1 e 5C-108 rev. 1 (19/09/2024).')
# 5C-103 rev. 1 recebida: seção, paredes, lajes e mísulas deixam de ser adotadas.
# A ala continua estimada (planta e topo), por isso o estado fica "est".
fonte('Bueiro', 'est', 'BSCC 5,00 × 2,00 pela planta do GEOMETRICO; soleira do perfil 5H-554 rev. 1 (744,146 NW / 744,387 SE). '
      'De projeto: lajes e paredes 0,30 e mísulas 0,20 × 0,20 (5C-103 rev. 1, 06/07/2023) e viga de testa (5C-102 rev. 1, 06/07/2023). '
      'Adotado: as alas, com a planta do GEOMETRICO, 0,30 m e topo no terreno – a 5C-102 as desenha com 0,25 m, 4,70 m e topo de 2,57 a 0,65 m da soleira.')
# 5C-105 rev. 1: BACIA (744,996 · 744,542 · 744,421 · 744,387) e DISSIPADOR
# (744,146 · 744,144 · 744,141 · 744,132; 5,00 + 7,80 m). 5F-352 rev. B: fundo
# externo do canal 744,019 na PE e 743,943 na PD, ou seja, NW mais alto.
soma('Bacia e dissipador', '5C-105', 'A 5C-105 rev. 1 (06/07/2023) confirma as cotas e a pedra argamassada; a regularização tem nela 7,80 m, 1 cm a mais que na 5H-554. '
     'O perfil 5F-352 rev. B também põe o fundo mais alto a NW (canal 744,019 na PE × 743,943 na PD), contra a 5H-554 rev. 1, que é a mais nova.')


def obs(item, texto, un=None):
    for q in M['quant']:
        if q['i'] == item and (un is None or q['u'] == un):
            if texto not in q['o']:
                q['o'] = (q['o'] + '; ' if q['o'] else '') + texto


def renomeia(de, para):
    for q in M['quant']:
        if q['i'] == de:
            q['i'] = para


renomeia('CBUQ (3 × 4 cm)', 'Revestimento asfáltico (SMA 4 cm + CBUQ 2 × 4 cm)')
obs('Revestimento asfáltico (SMA 4 cm + CBUQ 2 × 4 cm)', '1/3 é a capa SMA faixa III e 2/3 CBUQ faixa III (5P-105/151 rev. 1)', 'm³')
obs('Guia 0,15 × 0,30 com sarjeta 0,45 (Detalhe C)', 'a planta só desenha a sarjeta em parte da extensão; a área está na linha Sarjetas')
obs('Guia 0,15 × 0,35 com sarjeta 0,30 (Detalhe D)', 'a planta só desenha a sarjeta em parte da extensão; a área está na linha Sarjetas')
obs('Bueiro BSCC 5,00 × 2,00', '5H-554 rev. 1; a 5C-101 rev. 1 soma 35,00 m')
novo = json.dumps(M, ensure_ascii=False, separators=(',', ':'))
if novo != open(idx, encoding='utf-8').read():
    open(idx, 'w', encoding='utf-8').write(novo)
print('pronto; rode agora ferramentas/modelo3d-malhas.py nos tiles/*.bin e o modelo3d-listar.py', pasta)
