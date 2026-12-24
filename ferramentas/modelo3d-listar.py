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
        # imagem feita de FOTO da obra não entra no repositório público: fica fora da lista também
        if r.startswith(('entorno-real/', 'escola/')) and r.endswith('.webp') and r != 'entorno-real/contato.webp':
            continue
        if r not in ('index.json', 'modulos.json'):
            arqs.append({'f': r, 'b': os.path.getsize(os.path.join(d, n))})
velha = {a['f']: k for k, a in enumerate(P.get('arquivos', []))}
arqs.sort(key=lambda a: (velha.get(a['f'], 1e9), a['f']))
P['arquivos'] = arqs
P['bytes'] = sum(a['b'] for a in arqs)
P['tex'] = {os.path.splitext(a['f'])[0].split('/', 1)[1]: a['f'] for a in arqs if a['f'].startswith('tex/')}
json.dump(M, open(idx, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
leve = sum(a['b'] for a in arqs if not a['f'].startswith(('tex/', 'entorno.', 'renders/', 'capa/aerea')))
print(f"{len(arqs)} arquivos, {sum(a['b'] for a in arqs) / 1e6:.2f} MB; no celular {leve / 1e6:.2f} MB (fora o index.json, {os.path.getsize(idx) / 1e6:.2f} MB)")
