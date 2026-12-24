#!/usr/bin/env python3
"""Tira do pacote do entorno o que o visor nunca mostra: o chão, a mata e as casas SUPOSTOS
(a mesma lista do entorno-real.js; quem os desenha é a peça cidade.js). Não toca no medido nem no estimado.

    python3 -I ferramentas/modelo3d-suposto.py modelo3d/<obra>/entorno-real

Roda depois do modelo3d-entorno-importar.py e do modelo3d-arredor.mjs (que ainda lê essa mata), e antes do
modelo3d-celular.py. Pode rodar de novo sem efeito.
"""
import gzip, json, sys
import numpy as np, zopfli.gzip as z
R = sys.argv[1].rstrip('/') + '/'
M=json.load(open(R+'real.json')); H=[i for i,e in enumerate(M['elementos']) if e['id'] in('FU-R','FU-M','FU-B')]
for f in ('verde/fundo.bin','verde/fundo_mata.bin'):
    i=[k for k,a in enumerate(M['arquivos']) if a['f']==f][0]; raw=np.frombuffer(gzip.decompress(open(R+f,'rb').read()),np.uint8); out=bytearray(); fica=[]; T=[0,0]
    for b in M['blocos']:
        if b['a']!=i: fica.append(b); continue
        T[0]+=b['nt']
        if not b.get('k'):
            n=b['nv']; tam=n*6+n*3+n*4+n*4+n*2+b['nt']*6; o=b['o']; novo=len(out); els=raw[o+n*17:o+n*19]; el=np.cumsum(els[:n].astype(int)|els[n:].astype(int)<<8)&65535
            if all(b['eb']+e in H for e in el): continue
            out+=bytes(raw[o:o+tam]); b['o']=novo; fica.append(b); T[1]+=b['nt']; continue
        n=b['nv'];o=b['o'];C=[]
        larg=[2]*3+([0]*3 if b.get('sn') else [1]*3)+[2,2]+[1]*4+[2]
        # sem normal, as três posições de `u` não existem
        larg=[w for w in larg if w]; u=b['u']; assert len(u)==len(larg)
        for w,x in zip(larg,u):
            if x is not None: C.append(np.full(n,x)); continue
            if w==2:
                v=raw[o:o+n].astype(int)|raw[o+n:o+2*n].astype(int)<<8; v=np.cumsum((v>>1)^-(v&1))&65535
            else: v=np.cumsum(raw[o:o+n].astype(int))&255
            C.append(v); o+=w*n
        k=b['nt']*3; v=raw[o:o+k].astype(int)|raw[o+k:o+2*k].astype(int)<<8; idx=[];nv=0
        for x in v.tolist():
            idx.append(nv-x); nv+=x==0
        assert nv==n and min(idx)>=0
        idx=np.array(idx).reshape(-1,3); el=C[-1]+b['eb']; bom=~np.isin(el[idx[:,0]],H); assert bom.all() or not (b.get('cf') or b.get('cv')); idx=idx[bom]
        if not len(idx): continue
        _,pri=np.unique(idx.ravel(),return_index=True); ordem=idx.ravel()[np.sort(pri)]; de=np.zeros(n,int); de[ordem]=np.arange(len(ordem)); idx=de[idx].ravel()
        b['o']=len(out); b['nv']=len(ordem); b['nt']=len(idx)//3; T[1]+=b['nt']
        for j,(w,x) in enumerate(zip(larg,u)):
            if x is not None: continue
            c=C[j][ordem]; d=np.diff(c,prepend=0)
            if w==2:
                d=((d+32768)&65535)-32768; e=((d<<1)^(d>>31))&65535; out+=bytes((e&255).astype(np.uint8))+bytes((e>>8).astype(np.uint8))
            else: out+=bytes((d&255).astype(np.uint8))
        r=[];nv=0
        for x in idx.tolist(): r.append(nv-x); nv+=x==nv
        r=np.array(r); out+=bytes((r&255).astype(np.uint8))+bytes((r>>8).astype(np.uint8)); fica.append(b)
    M['blocos']=fica; g=z.compress(bytes(out),numiterations=8); print(f,T,'bruto',len(out),'gz',len(g))
    open(R+f,'wb').write(g); M['arquivos'][i]['b']=len(g); M['arquivos'][i]['bruto']=len(out)
open(R+'real.json','w').write(json.dumps(M,ensure_ascii=False,separators=(',',':')))
