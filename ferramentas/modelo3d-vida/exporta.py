# Gera modelo3d/<obra>/cel/vida.bin e vida.webp: carros, ônibus, caminhão, moto e pessoas do visor.
# Uso:  npm pack ara3d-data@1.4.0 && mkdir -p npm && tar xzf ara3d-data-1.4.0.tgz -C npm      (dados CC0; não entram no repositório)
#       pip install numpy scipy shapely pillow trimesh fast-simplification opencv-python-headless mapbox_earcut
#       ARA3D_DATA=npm/package/assets python3 ferramentas/modelo3d-vida/exporta.py modelo3d/teotonio/cel
#       python3 ferramentas/modelo3d-listar.py modelo3d/teotonio      e subir o VERSAO_MODELO3D do sw.js
# Quem lê é o ler() do js/modelo3d/vida.js: mudou o formato aqui, mude lá.
# carros/pesados/motos: malhas e pintura por código. gente/gente2/pessoas: corpo e roupa do MakeHuman (CC0), postura e movimento por código.
import sys,json,gzip,struct,math,numpy as np
import carros,pesados,motos,gente; from pecas import *
from PIL import Image
OUT=sys.argv[1]; PPM=float(sys.argv[2]) if len(sys.argv)>2 else 140
C3=np.array([[0,0,1],[0,1,0],[-1,0,0.]])   # quadro das peças (x frente, z direita) -> do visor (−z frente, x direita)
def encaixa(P,x0=0): return (A_(P)-[x0,0,0])@C3.T
# ---------- atlas
W=2048; at=Atlas(W); [carros.pinta(carros.Carro(k),at,PPM) for k in carros.CAR]; carros.rodas_pintadas(at,PPM*1.3); pesados.on_pinta(at,PPM*.54); pesados.cb_pinta(at,PPM*.70); pesados.bau_pinta(at,PPM*.5); at.monta()
im=np.asarray(at.im).copy(); AM={}; faixa=np.zeros((16,W,4),np.uint8); faixa[:,:,3]=FO; H0=im.shape[0]; H=H0+16
def amostra(cor,cl):
    k=(tuple(np.round(np.asarray(cor)*255).astype(int)),cl)
    if k not in AM: i=len(AM); AM[k]=i; assert i<W//8*2,'amostras'; x,y=(i%(W//8))*8,(i//(W//8))*8; faixa[y:y+8,x:x+8]=[*k[0],cl]
    i=AM[k]; return ((i%(W//8))*8+4)/W,(H0+(i//(W//8))*8+4)/H
from geo import MAT
NM={v:k for k,v in MAT.items()}
def malha(g,x0=0,meia=False):
    T,N,M,C,U,B,R=g.junta(); T=T-[x0,0,0]
    U=U.copy(); U[...,1]*=H0/H
    for i in np.where(~np.isin(M,(25,27)))[0]:
        c=C[i].mean(0); c=np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,1)**(1/2.4)-.055); U[i]=amostra(np.clip(c,0,1),VI if NM[M[i]]=='brilho' else FO)
    if meia: q=T[:,:,2].mean(1)>-1e-6; q&=T[:,:,2].min(1)>-.02; T,N,U,R=T[q],N[q],U[q],R[q]
    return T@C3.T,N@C3.T,U,R
def z8(a): return a.astype(np.uint8).tobytes()
def planos(a):   # diferença por coluna, zigue-zague de 16 bits e bytes separados
    a=a.astype(np.int64); d=np.diff(a,axis=0,prepend=a[:1]*0); d=(d+32768)%65536-32768; z=((d<<1)^(d>>63))&65535; z=z.astype(np.uint16).T.ravel(); return z8(z&255)+z8(z>>8)
def indice(f):   # quanto falta para o próximo vértice novo: quase tudo vira número pequeno
    o=[];m=0
    for i in f: o.append(m-i); m=max(m,i+1)
    a=np.array(o,np.uint16); return z8(a&255)+z8(a>>8)
def aperta(d):   # zopfli (pip install zopfli), se houver: o mesmo gzip, uns 5% menor
    try: import zopfli.gzip as zg; return zg.compress(d,numiterations=15)
    except ImportError: return gzip.compress(d,9)
ITENS={}; BUF=[]; 
def grava(nome,V,F,cols,extra=None):
    s=b''.join(planos(c) for c in cols)+indice(F); ITENS[nome]=dict(o=sum(map(len,BUF)),n=len(V),t=len(F)//3,c=[c.shape[1] for c in cols],**(extra or {})); BUF.append(s); print(nome,len(V),len(F)//3,'gz',len(gzip.compress(s,9)))
def une(X):
    F,inv=np.unique(X,axis=0,return_inverse=True); f=inv.ravel(); _,i0=np.unique(f,return_index=True); od=f[np.sort(i0)]; pr=np.empty(len(F),int); pr[od]=np.arange(len(od)); return F[od],pr[f]
def poe(nome,g,x0=0,meia=False,extra=None):
    T,N,U,R=malha(g,x0,meia); T,N,U,R=[a.reshape(-1,a.shape[-1]) for a in(T,N,U,R)]
    X=np.c_[np.round(T*1000),np.round(N*50),np.round(U*[W,H]*4),np.round(R*200)].astype(np.int64); F,f=une(X); roda=(F[:,8:10]!=0).any(); e=dict(m=int(meia),r=int(roda)); e.update(extra or {})
    grava(nome,F,f,[F[:,:3],F[:,3:6],F[:,6:8]]+([F[:,8:10]] if roda else []),e)
# ---------- veículos
CORTE=None
def fora(g,x0,x1):   # tira do pedaço tudo o que cai entre x0 e x1
    o=P3(); q=A_([[x0,-1],[x1,-1],[x1,5],[x0,5]])
    for T,N,M,C,U,B,R in zip(g.T,g.N,g.M,g.C,g.U,g.B,g.W):
        for m in np.unique(M):
            k=M==m; X=np.concatenate([T[k],N[k],C[k],U[k],R[k]],-1); 
            Y=fora_de(X,q)
            if len(Y): o.T.append(Y[:,:,:3]);o.N.append(Y[:,:,3:6]);o.C.append(Y[:,:,6:9]);o.U.append(Y[:,:,9:11]);o.W.append(Y[:,:,11:13]);o.M.append(np.full(len(Y),m));o.B.append(np.zeros(len(Y),int))
    return o
def rigido(q):   # frente do articulado até a segunda porta + traseira do reboque: ônibus de 12,6 m
    a=fora(pesados.onibus('F',at,q),-9,5.6-CX); b=fora(pesados.onibus('T',at,q),3.6-(7.7-(12.6-CX)),9); g=P3(); g.soma(a); M=np.eye(4); M[0,3]=5.6-12.6-(3.6-7.7); g.soma(b,M); return g
CX=7.3
if __name__=='__main__':
    for k in carros.CAR:
        for q in(0,1,2): g=carros.carro(k,at,q); c=carros.Carro(k); z=c.hw0*.88; [g.quad([c.L/2-.2,.24,a],[c.L/2-.2,.24,b],[.2-c.L/2,.26,b],[.2-c.L/2,.26,a],'metal','#0a0a0b') for a,b in((z,0),)]; poe(k+str(q),g,0,True)
        poe(k+'3',carros.longe(k,at),0,True)
    for q in(0,1,2): poe('onibus%d'%q,rigido(q),5.6-6.3)
    import pessoas
    for q in(0,1): g=motos.moto(at,q+1); g.soma(pessoas.piloto(at,q)); poe('moto%d'%q,g)
    poe('moto2',motos.longe(at))
    for q,k in((0,1),(1,1),(2,2)): k==q and poe('cacamba%d'%q,pesados.basculante(at,q))
    for q in(1,2): poe('bau%d'%q,pesados.bau(at,q),.36)
    pessoas.exporta(globals())
    im=np.r_[im,faixa]; Image.fromarray(im,'RGBA').save(OUT+'/vida.webp',quality=38,method=6,exact=True)
    cab=json.dumps(dict(w=W,h=H,itens=ITENS,**globals().get('EXTRA',{})),separators=(',',':')).encode(); cab+=b' '*(-len(cab)%4); d=struct.pack('<I',len(cab))+cab+b''.join(BUF); z=aperta(d); open(OUT+'/vida.bin','wb').write(z); import os; print('bin',len(z),'webp',os.path.getsize(OUT+'/vida.webp'),im.shape,'amostras',len(AM))
