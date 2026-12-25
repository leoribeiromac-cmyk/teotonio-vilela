#!/usr/bin/env python3
"""Compacta as malhas dos trechos do modelo 3D SEM PERDA (.bin "M3DP" versão 2).

Uso: python3 ferramentas/modelo3d-malhas.py modelo3d/<obra>/tiles/*.bin   (e depois o modelo3d-listar.py)

Roda DEPOIS do modelo3d-importar.py e dos ajustes; pode rodar de novo sem efeito.

Na versão 1 os índices dos triângulos eram 40% do peso. Aqui a malha é gravada andando de triângulo em
triângulo vizinho: cada um que divide uma aresta com outro já lido custa um byte e no máximo um vértice, e o
vértice novo é previsto pelo paralelogramo do vizinho. Muda a ORDEM dos vértices e dos triângulos (e por qual
vértice cada triângulo começa); posição, UV e sentido ficam os mesmos, no milímetro inteiro que já estava
gravado. O script CONFERE isso: abre o que gravou e compara o conjunto de triângulos com o de antes.

O cabeçalho ganha:
  malhas  [[p, i, uv ou -1, nº de vértices, nº de triângulos], …]   índices em `arrays` (que ficam null)
  fluxos  {op, rf, x, y, z, u, v: [início, quantos, largura]}        um fluxo por arquivo, em planos de byte
  op  0 = triângulo solto; k+1 = divide a k-ésima aresta mais recente
  rf  0 = vértice novo; r = o vértice lido r antes do próximo novo
  x…v resíduo do vértice novo, em zigue-zague, contra a previsão
O decodificador é `desempacotar()`, em js/modelo3d/visor.js: mudou um, mude o outro.
"""
import gzip, json, struct, sys
import numpy as np
try:
    from zopfli import gzip as _zg      # pip install zopfli: o mesmo gzip, uns 4% menor
    comprime = lambda b: _zg.compress(b, numiterations=15)
except ImportError:
    comprime = lambda b: gzip.compress(b, 9, mtime=0)
JANELA = 60
TIPO = {1: '<u1', 2: '<u2', 4: '<u4'}


def partes(b):
    assert b[:4] == b'M3DP'
    v, n = struct.unpack('<II', b[4:12])
    return v, json.loads(b[12:12 + n]), (12 + n + 7) & ~7


def _planos(u):
    m = int(u.max()) if u.size else 0
    w = 1 if m < 256 else 2 if m < 65536 else 4
    return u.astype(TIPO[w]).view(np.uint8).reshape(-1, w).T.tobytes(), w


def _le(b, o, n, w):
    s = np.frombuffer(b, np.uint8, n * w, o)
    return s.reshape(w, n).T.copy().view(TIPO[w]).reshape(-1).astype(np.int64)


_zz = lambda d: ((d << 1) ^ (d >> 63))
_uz = lambda u: (u >> 1) ^ -(u & 1)


def inteiro(b, base, a):
    """o vetor em inteiro (milímetro ou índice), sem passar por float"""
    d = _uz(_le(b, base + a['o'], a['n'], a['w']))
    return np.cumsum(d) if a['e'] == 'd' else np.cumsum(d.reshape(-1, a.get('c', 1)), axis=0)


def _ordena(L):
    """a ordem dos triângulos: sempre que dá, o próximo divide uma aresta com um dos últimos"""
    dono = {}
    for i, (a, b, c) in enumerate(L):
        for e in ((a, b), (b, c), (c, a)): dono.setdefault(e, []).append(i)
    feito, ordem, g, pilha = [False] * len(L), [], 0, []
    while len(ordem) < len(L):
        i = -1
        while pilha and i < 0:
            e = pilha.pop()
            i = next((k for k in dono.get((e[1], e[0]), ()) if not feito[k]), -1)
        if i < 0:
            while feito[g]: g += 1
            i, e = g, None
        feito[i] = True; ordem.append(i); a, b, c = L[i]
        pilha += [x for x in ((a, b), (b, c), (c, a)) if e is None or x != (e[1], e[0])]
    return ordem


def _malhas(o):
    if isinstance(o, list):
        for x in o: yield from _malhas(x)
    elif isinstance(o, dict):
        v = {k: x['@'] for k, x in o.items() if isinstance(x, dict) and '@' in x}
        if 'p' in v and 'i' in v: yield v
        for k, x in o.items():
            if k not in v: yield from _malhas(x)


def compactar(b):
    v, H, base = partes(b)
    if v == 2: return b
    ar = H['arrays']; op, rf, res, resuv, malhas, novos = [], [], [], [], [], {}; ult = [0, 0, 0]; ultuv = [0, 0]
    for m in _malhas(H['root']):
        t, p = inteiro(b, base, ar[m['i']]).reshape(-1, 3), inteiro(b, base, ar[m['p']]); P, L = p.tolist(), t.tolist()
        uv = m.get('uv'); U = inteiro(b, base, ar[uv]).tolist() if uv is not None and ar[uv]['e'] == 'q' and ar[uv].get('c') == 2 else None
        if not L: continue
        idx, ordem, ed = {}, [], []
        def poe(c, prev):
            nonlocal ult, ultuv
            if c in idx: rf.append(len(ordem) - idx[c]); return
            rf.append(0); idx[c] = len(ordem); ordem.append(c)
            for Q, R, z0 in ((P, res, ult), (U, resuv, ultuv)):
                if Q is None: continue
                q = z0 if not prev else Q[prev[0]] if len(prev) == 1 else [i + j - k for i, j, k in zip(Q[prev[0]], Q[prev[1]], Q[prev[2]])]
                R.append([i - j for i, j in zip(Q[c], q)])
            ult = P[c]; ultuv = U[c] if U else ultuv
        for i in _ordena(L):
            T = L[i]; r = None
            for k, e in enumerate(ed):
                for j in range(3):
                    if T[j] == e[1] and T[(j + 1) % 3] == e[0]: r = (T[j], T[(j + 1) % 3], T[(j + 2) % 3]); break
                if r: break
            if r: A, B, C = r; op.append(k + 1); poe(C, (A, B, e[2])); ed[:0] = [(B, C, A), (C, A, B)]
            else: A, B, C = T; op.append(0); poe(A, ()); poe(B, (A,)); poe(C, (B,)); ed[:0] = [(A, B, C), (B, C, A), (C, A, B)]
            del ed[JANELA:]
        malhas.append([m['p'], m['i'], uv if U else -1, len(ordem), len(L)])
        # o que mais houver por vértice (UV fora da escala, marca de terreno extrapolado) segue a ordem nova, no formato que tinha
        for k, j in m.items():
            if k in ('p', 'i') or j == uv and U: continue
            a = ar[j]; n = a['n'] // len(p); assert n * len(p) == a['n'] and a['e'] in 'rf', (k, a)
            q = _le(b, base + a['o'], a['n'], a['w']).reshape(-1, n)[ordem].reshape(-1)
            novos[j] = q.astype(TIPO[a['w']]).view(np.uint8).reshape(-1, a['w']).T.tobytes()
    usado = {j for m in malhas for j in m[:3] if j >= 0}; dados, pos, arrays, fl = [], 0, [], {}
    def grava(x):
        nonlocal pos
        o = pos; x += b'\0' * (-len(x) % 4); dados.append(x); pos += len(x); return o
    R, Q = _zz(np.array(res, np.int64).reshape(-1, 3)), _zz(np.array(resuv, np.int64).reshape(-1, 2))
    for k, u in (('op', np.array(op, np.int64)), ('rf', np.array(rf, np.int64)), ('x', R[:, 0]), ('y', R[:, 1]), ('z', R[:, 2]), ('u', Q[:, 0]), ('v', Q[:, 1])):
        d, w = _planos(u); fl[k] = [grava(d), int(u.size), w]
    for j, a in enumerate(ar):
        if j in usado: arrays.append(None); continue
        d = novos.get(j, b[base + a['o']:base + a['o'] + a['n'] * a['w']]); arrays.append({**a, 'n': len(d) // a['w'], 'o': grava(d)})
    h = json.dumps({**H, 'arrays': arrays, 'malhas': malhas, 'fluxos': fl}, ensure_ascii=False, separators=(',', ':')).encode()
    c = struct.pack('<4sII', b'M3DP', 2, len(h)) + h
    return c + b'\0' * (-len(c) % 8) + b''.join(dados)


def expandir(b):
    """versão 2 -> versão 1 (é o que os ajustes e os medidores abrem); a versão 1 passa como está"""
    v, H, base = partes(b)
    if v == 1: return b
    F = {k: _le(b, base + o, n, w) for k, (o, n, w) in H['fluxos'].items()}
    op, rf = F['op'].tolist(), F['rf'].tolist(); X = np.stack([_uz(F[k]) for k in 'xyz'], 1).tolist(); Y = np.stack([_uz(F[k]) for k in 'uv'], 1).tolist()
    io = ir = ix = iu = 0; ult = [0, 0, 0]; ultuv = [0, 0]; fora = {}
    for ip, ii, iv, nv, nt in H['malhas']:
        P, U, I, E = [], [], [], []
        def poe(prev):
            nonlocal ir, ix, iu, ult, ultuv
            r = rf[ir]; ir += 1
            if r: return len(P) - r
            f = lambda Q, z0: z0 if not prev else Q[prev[0]] if len(prev) == 1 else [i + j - k for i, j, k in zip(Q[prev[0]], Q[prev[1]], Q[prev[2]])]
            if iv >= 0: ultuv = [i + j for i, j in zip(f(U, ultuv), Y[iu])]; iu += 1; U.append(ultuv)
            ult = [i + j for i, j in zip(f(P, ult), X[ix])]; ix += 1; P.append(ult); return len(P) - 1
        for _ in range(nt):
            k = op[io]; io += 1
            if k: B, A, o = E[-k]; C = poe((A, B, o)); E += [(C, A, B), (B, C, A)]
            else: A = poe(()); B = poe((A,)); C = poe((B,)); E += [(C, A, B), (B, C, A), (A, B, C)]
            I += (A, B, C)
        assert len(P) == nv
        fora[ip] = ('q', 3, np.array(P, np.int64)); fora[ii] = ('d', 1, np.array(I, np.int64).reshape(-1, 1))
        if iv >= 0: fora[iv] = ('q', 2, np.array(U, np.int64))
    dados, pos, arrays = [], 0, []
    for j, a in enumerate(H['arrays']):
        if j in fora:
            e, c, q = fora[j]; d, w = _planos(_zz(np.diff(q, axis=0, prepend=np.zeros((1, c), np.int64)).reshape(-1))); a = {'t': 'U' if e == 'd' else 'F', 'e': e, 'c': c, 'w': w, 'n': int(q.size)}
        else: d = b[base + a['o']:base + a['o'] + a['n'] * a['w']]
        d += b'\0' * (-len(d) % 4); arrays.append({**a, 'o': pos}); dados.append(d); pos += len(d)
    H = {k: x for k, x in H.items() if k not in ('malhas', 'fluxos')}; H['arrays'] = arrays
    h = json.dumps(H, ensure_ascii=False, separators=(',', ':')).encode(); c = struct.pack('<4sII', b'M3DP', 1, len(h)) + h
    return c + b'\0' * (-len(c) % 8) + b''.join(dados)


def _conjunto(b):
    """cada malha como o conjunto dos seus triângulos, com tudo o que cada vértice carrega"""
    _, H, base = partes(b); ar = H['arrays']; fora = []
    for m in _malhas(H['root']):
        cols = [inteiro(b, base, ar[j]) if ar[j]['e'] == 'q' else _le(b, base + ar[j]['o'], ar[j]['n'], ar[j]['w']) for k, j in sorted(m.items()) if k != 'i']; n = len(inteiro(b, base, ar[m['p']]))
        q = np.concatenate([c.reshape(n, -1) for c in cols], 1)[inteiro(b, base, ar[m['i']]).reshape(-1, 3)]
        s = []
        for t in q.tolist(): s.append(min(t, t[1:] + t[:1], t[2:] + t[:2]))      # o mesmo sentido, começando sempre pelo menor vértice
        fora.append(sorted(s))
    return json.dumps(H['root'], sort_keys=True), fora


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    A = D = 0
    for f in sys.argv[1:]:
        z = open(f, 'rb').read(); b = gzip.decompress(z); n = compactar(b); v1 = expandir(b)
        if _conjunto(v1) != _conjunto(expandir(n)): sys.exit(f + ': a malha não voltou igual; nada foi gravado')
        s = comprime(n); s = s if len(s) < len(z) or partes(b)[0] == 1 else z
        if s != z: open(f, 'wb').write(s)
        A += len(z); D += len(s); print(f'{f}: {len(z) // 1024} -> {len(s) // 1024} KB')
    print(f'{A / 1e6:.2f} -> {D / 1e6:.2f} MB, geometria conferida')
