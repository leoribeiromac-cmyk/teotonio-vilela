#!/usr/bin/env python3
"""Ajuste da rodada 1: tira os arbustos ILUSTRATIVOS que ficaram no ar.

    python3 ferramentas/ajustes/r1-boca-do-bueiro.py <pasta do modelo>

O r1-proj.py destapou as bocas do bueiro (o talude invadia a seção livre da
5C-103), e dois arbustos da camada ilustrativa estavam sobre o talude que saiu:
sobraram flutuando em frente à ala. Não é item de projeto (as mudas do
paisagismo estão em "arvores", intocadas). Pode rodar de novo sem efeito.
"""
import json
import sys
from pathlib import Path

NO_AR = [(-86.396, -56.519), (-82.658, -55.417)]
arq = Path(sys.argv[1]) / 'index.json'
d = json.loads(arq.read_text(encoding='utf-8'))
antes = d['feat']['arbustos']
fica = [a for a in antes if not any(abs(a['p'][0] - x) < .01 and abs(a['p'][1] - y) < .01 for x, y in NO_AR)]
if len(fica) == len(antes):
    print('nada a fazer (já aplicado)')
else:
    d['feat']['arbustos'] = fica
    arq.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'arbustos ilustrativos no ar retirados: {len(antes) - len(fica)}')
