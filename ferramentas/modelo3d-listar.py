#!/usr/bin/env python3
"""Refaz a lista de arquivos do modelo (index.json › pacote.arquivos) a partir do disco.

Uso:  python3 ferramentas/modelo3d-listar.py modelo3d/teotonio
Rode depois de criar, trocar ou apagar arquivo na pasta do modelo (textura,
trecho, entorno): é essa lista que o botão "Offline" guarda no aparelho, e o
tests/modelo3d-manifesto.test.js confere que ela bate com o disco.
O que mora em cel/ vai para o celular (modo Leve); tex/ e entorno.* só para o
modo Alta. Também aponta cada textura de tex/ pelo nome sem extensão.
"""
import json, os, sys

pasta = sys.argv[1].rstrip('/')
idx = os.path.join(pasta, 'index.json')
M = json.load(open(idx, encoding='utf-8'))
P = M.setdefault('pacote', {})
arqs = []
for d, _, fs in os.walk(pasta):
    for n in fs:
        r = os.path.relpath(os.path.join(d, n), pasta).replace(os.sep, '/')
        if r not in ('index.json', 'modulos.json', 'CREDITOS.md'):
            arqs.append({'f': r, 'b': os.path.getsize(os.path.join(d, n))})
# imagem com versão de celular (_m, _g: modelo3d-celular.py): cada modo baixa e guarda a sua
tem = {a['f'] for a in arqs}
for a in arqs:
    if a['f'].endswith('verde/fundo_mata.bin'): a['q'] = 'a'   # os eucaliptos do fundo: só o modo Alta desenha
    b = a['f'][:-5]
    if not a['f'].endswith('.webp') or a['f'].startswith(('cel/', 'tex/', 'capa/')): continue
    if b.endswith(('_m', '_g')): a['q'] = 'l'
    elif (b[:-2] if b.endswith('_p') else b) + '_m.webp' in tem: a['q'] = 'a'
velha = {a['f']: k for k, a in enumerate(P.get('arquivos', []))}
arqs.sort(key=lambda a: (velha.get(a['f'], 1e9), a['f']))
P['arquivos'] = arqs
P['bytes'] = sum(a['b'] for a in arqs)
P['tex'] = {os.path.splitext(a['f'])[0].split('/', 1)[1]: a['f'] for a in arqs if a['f'].startswith('tex/')}
json.dump(M, open(idx, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
leve = sum(a['b'] for a in arqs if a.get('q') != 'a' and not a['f'].startswith(('tex/', 'entorno.', 'renders/')))
print(f"{len(arqs)} arquivos, {sum(a['b'] for a in arqs) / 1e6:.2f} MB; no celular {leve / 1e6:.2f} MB (fora o index.json, {os.path.getsize(idx) / 1e6:.2f} MB)")
