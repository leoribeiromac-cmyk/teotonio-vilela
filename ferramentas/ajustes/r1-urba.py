#!/usr/bin/env python3
"""Ajustes da rodada 1, bancada "urba" (acessibilidade, urbanismo, abrigos,
gradil, sinalização, semafórico, iluminação, paisagismo).

    python3 ferramentas/ajustes/r1-urba.py <pasta do modelo>

Mexe SÓ no index.json: textos de fonte ("sources"), observações das
quantidades ("quant[].o") e a unidade de iluminação de cada poste
("feat.postes[].lum"). Nenhuma cota, posição, medida ou quantidade muda: nada
do que foi achado autoriza. Pode rodar quantas vezes for preciso.
A conferência número x geometria é o medidor-urba.py.
"""
import json
import sys
from pathlib import Path

avisos, feitos = [], []


def fonte(d, titulo, trocas=(), somar=(), estado=None):
    s = next((x for x in d['sources'] if x[0] == titulo), None)
    if s is None:
        avisos.append(f'fonte "{titulo}" não achada')
        return
    antes = list(s)
    for velho, novo in trocas:
        if novo in s[2]:
            continue
        if velho in s[2]:
            s[2] = s[2].replace(velho, novo, 1)
        else:
            avisos.append(f'fonte "{titulo}": trecho mudou, não troquei "{velho[:40]}"')
    for frase in somar:
        if frase not in s[2]:
            s[2] = s[2].rstrip() + ' ' + frase
    if estado:
        s[1] = estado
    if s != antes:
        feitos.append(f'fonte: {titulo}')


def obs(d, item, texto, trocar=None):
    q = next((x for x in d['quant'] if x['i'] == item), None)
    if q is None:
        avisos.append(f'quantidade "{item}" não achada')
        return
    o = q.get('o') or ''
    if texto in o:
        return
    if trocar and trocar in o:
        o = o.replace(trocar, texto, 1)
    else:
        o = f'{o}; {texto}' if o else texto
    q['o'] = o
    feitos.append(f'quantidade: {item}')


def aplicar(d):
    # 1. ACESSIBILIDADE. Prova: carimbo da DE-VM-TV-01-5U-00-101-H = 24/06/2026;
    #    102-H a 106-H = 23/06/2026. Tabela de pisos: rampas de pedestre e planos
    #    inclinados fck 15 MPa, 7 cm sobre brita 5 cm; passeio e rampa de
    #    veículos fck 20 MPa com tela Q92. Nota 3: "para detalhes de rampa ver
    #    folhas DE-VM-TV-01-4U-007-008", que não estão no acervo pesquisado.
    fonte(d, 'Acessibilidade',
          trocas=[('(101-H a 106-H, 23/06/2026)', '(101-H de 24/06/2026; 102-H a 106-H de 23/06/2026)')],
          somar=['Concreto: rampas de pedestre fck 15 MPa; passeio e rampas de veículos fck 20 MPa com tela Q92, 7 cm sobre brita de 5 cm.',
                 'As cotas impressas na 5A rev. 1 (16/07/2024) divergem do modelo, que segue a geometria mais nova: até 1,0 m na parada Satélite Ariel B-C.'])

    # 2. ILUMINAÇÃO. Prova: ILUMINASP / SP Regula, IPSP-8969/25, folha 01, R01 de
    #    16/02/2026, "unidades projetadas: 56 US-10-90L, 56x90 W", legenda "poste
    #    de aço flangeado projetado" e "unidade subterrânea projetada". A ALTURA
    #    não está escrita: o "10" do código pode ser 10 m, mas é leitura, não
    #    documento. Fica nos 9 m adotados até o engenheiro confirmar.
    fonte(d, 'Iluminação',
          trocas=[('altura do poste não consta (adotado 9 m).',
                   'quantidade e tipo conferem com o projeto ILUMINASP IPSP-8969/25 R01 (16/02/2026): 56 unidades US-10-90L de 90 W em poste de aço flangeado, alimentação subterrânea. A altura não está escrita (o "10" do código sugere 10 m, a confirmar); mantidos os 9 m adotados.')])
    obs(d, 'Postes de iluminação (Enel)',
        'LOC FINAL 13-05-2026; 56 × US-10-90L (90 W), IPSP-8969/25 R01 de 16/02/2026; altura não escrita (9 m adotados)',
        trocar='LOC FINAL 13-05-2026; altura não consta')
    n = 0
    for p in d['feat']['postes']:
        if p.get('lum') != 'US-10-90L · 90 W':
            p['lum'] = 'US-10-90L · 90 W'
            n += 1
    if n:
        feitos.append(f'postes: unidade em {n}')
    if len(d['feat']['postes']) != 56:
        avisos.append(f"postes: {len(d['feat']['postes'])} no modelo, 56 na prancha")

    # 3. PAISAGISMO. Prova: DE-VM-TV-01-5L-00-101-B a 104-B e 105-2/106-2, todas de
    #    20/09/2024 (185 mudas, tabela da 106-2; DAP mínimo 3 cm e altura 1,30 m).
    #    A 5U rev. H é de jun/2026 e mostra árvores sem espécie. TCA 588/2023,
    #    aditivo 01 de 07/01/2026, item 1.9.2: 185 mudas no entorno, mantidas.
    fonte(d, 'Paisagismo',
          somar=['O 5L é de 20/09/2024 e não foi revisto depois da 5U rev. H (jun/2026): por isso as 24 seguem sem espécie. O 5L e o TCA 588/2023 (aditivo 01, 07/01/2026) preveem 185 mudas; a 5U rev. H mostra 147.'])
    obs(d, 'Árvores (mudas)', '5L (20/09/2024) e TCA 588/2023: 185')
    obs(d, 'Forração – grama (área)', '5L (20/09/2024): 1.964,35 m²')

    # 4. URBANISMO. Prova: tabelas de pisos e materiais da 5U rev. H (TOTAL na
    #    106-H) e da 5A rev. 1 (101-1 a 104-1, 16/07/2024). Só a observação: a
    #    quantidade continua a medida no modelo.
    obs(d, 'Passeio e canteiro em concreto (área)', '5U rev. H: soma das folhas 5.219,68; TOTAL impresso 5.513,00')
    obs(d, 'Plataformas de ônibus (área)', '5A rev. 1: 349,33 m² de piso P-04')
    obs(d, 'Rampas de pedestre (área)', '5U rev. H: 329,89')
    obs(d, 'Rampas de acesso de veículos (área)', '5U rev. H: 242,92')
    obs(d, 'Piso tátil de alerta amarelo 40×40', '5U rev. H 25,19 + 5A rev. 1 38,08 = 63,27')
    obs(d, 'Piso tátil de alerta azul 25×25', '5U rev. H 10,14 + 5A rev. 1 1,24 = 11,38')
    obs(d, 'Piso tátil direcional azul 25×25', '5U rev. H 348,43 + 5A rev. 1 24,98 = 373,41')
    obs(d, 'Abrigos de ônibus', '2 por parada, 5A rev. 1 (101-1 a 104-1)')
    # a 5U rev. H remete o detalhe do gradil à DE-VM-TV-01-5S-153, não localizada
    obs(d, 'Gradil', 'detalhe na 5S-153, não localizada; altura 1,10 m típica')


    # 5. 2ª PARADA DA PD (Satélite Ariel B-C). Prova: coordenadas dos cantos na
    #    DE-VM-TV-01-5A-00-104-1 (16/07/2024), N 7369816,46 E 324693,92 em diante,
    #    projetadas no eixo PD = 236+01 a 237+10, igual ao polígono do DWG
    #    DE-VM-TV-01-5F-401_A2_NOVA_PARADA_20260310. O rótulo do mesmo DWG segue
    #    232+03,353 a 233+11,753. O modelo já está na posição das coordenadas.
    fonte(d, 'Divergências entre desenhos',
          somar=['Na 2ª parada da PD, as coordenadas da 5A-104 rev. 1 (16/07/2024) dão 236+01 → 237+10, como no modelo; só o rótulo diz 232+03.'])


def main():
    p = Path(sys.argv[1]) / 'index.json'
    bruto = p.read_text(encoding='utf-8')
    d = json.loads(bruto)
    aplicar(d)
    if feitos:
        # mesmo formato compacto do arquivo publicado
        p.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + ('\n' if bruto.endswith('\n') else ''), encoding='utf-8')
    print('\n'.join(feitos) or 'nada a fazer (já aplicado)')
    for a in avisos:
        print('AVISO:', a)


if __name__ == '__main__':
    main()
