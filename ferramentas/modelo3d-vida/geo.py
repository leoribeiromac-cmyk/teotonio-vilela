import numpy as np, math
MAT=dict(asfalto=0,rigido=1,passeio=2,ciclovia=3,grama=4,guia=5,faixa=6,tatil=7,terreno=8,parede=9,chapisco=10,tijolo=11,telha=12,fibro=13,vidro=14,metal=15,concreto=16,madeira=17,folha=18,placa=19,agua=20,terra=21,brilho=22,mata=23,fio=24,janela=25,foto=26,gasta=27,tela=28,chaoft=29,predft=30)
def hexc(h):
    h=h.lstrip('#'); h=h if len(h)==6 else ''.join(x*2 for x in h); c=np.array([int(h[i:i+2],16) for i in(0,2,4)])/255.; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
class G:
    """sopa de triângulos em (x leste, y alto, z sul)"""
    def __init__(s): s.t=[];s.n=[];s.m=[];s.c=[];s.p=[]
    def tri(s,T,mat,cor,par=None,N=None):
        T=np.asarray(T,float).reshape(-1,3,3); k=len(T)
        if not k: return
        if N is None:
            nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); l=np.linalg.norm(nn,axis=1,keepdims=True); ok=l[:,0]>1e-9; nn=nn/np.maximum(l,1e-12); N=np.repeat(nn[:,None],3,1); 
            if not ok.all(): T,N=T[ok],N[ok]; k=len(T); par=None if par is None else np.asarray(par).reshape(-1,3,2)[ok]; cor=cor if np.ndim(cor)==1 or isinstance(cor,str) else np.asarray(cor)[ok]
        s.t.append(T); s.n.append(np.asarray(N,float).reshape(-1,3,3)); s.m.append(np.full(k,MAT[mat] if isinstance(mat,str) else mat,np.int32))
        c=hexc(cor) if isinstance(cor,str) else np.asarray(cor,float); s.c.append(np.broadcast_to(c if c.ndim==3 else c.reshape((1,1,3)) if c.ndim==1 else c[:,None],(k,3,3)).copy())
        s.p.append(np.full((k,3,2),6. if (MAT[mat] if isinstance(mat,str) else mat) in(9,10,11,16,27) else 0.) if par is None else np.asarray(par,float).reshape(-1,3,2))
    def quad(s,a,b,c,d,mat,cor,par=None):
        a,b,c,d=[np.asarray(v,float) for v in(a,b,c,d)]; pr=None
        if par is not None: pr=[[par[0],par[1],par[2]],[par[0],par[2],par[3]]]
        s.tri([[a,b,c],[a,c,d]],mat,cor,pr)
    def grade(s,a,b,c,d,mat,cor,du=2.,dv=1.2,base=None,seed=0.,pe=0.):
        """parede/laje subdividida para a sombra de canto; a->b na horizontal, a->d subindo. Parâmetro: (altura do chão, distância do topo)"""
        a,b,c,d=[np.asarray(v,float) for v in(a,b,c,d)]; L=np.linalg.norm(b-a); Hh=np.linalg.norm(d-a); nu=max(1,min(24,int(math.ceil(L/du))))
        vs=[0]; 
        for x in(.25,.9): 
            if x<Hh*.45: vs.append(x/Hh)
        nv=max(1,int(math.ceil(Hh*(1-vs[-1])/max(dv,.4)/2))); v0=vs[-1]; vs+=[v0+(1-v0)*(i+1)/nv for i in range(nv)]
        us=np.linspace(0,1,nu+1); P=lambda u,v:(a*(1-u)+b*u)*(1-v)+(d*(1-u)+c*u)*v; T=[];pr=[]
        for i in range(nu):
            for j in range(len(vs)-1):
                q=[P(us[i],vs[j]),P(us[i+1],vs[j]),P(us[i+1],vs[j+1]),P(us[i],vs[j+1])]; T+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]; h=[(vs[j])*Hh,vs[j+1]*Hh]; w=[[h[0]-pe,Hh-h[0]],[h[0]-pe,Hh-h[0]],[h[1]-pe,Hh-h[1]],[h[1]-pe,Hh-h[1]]]; pr+=[[w[0],w[1],w[2]],[w[0],w[2],w[3]]]
        s.tri(T,mat,cor,pr)
    def caixa(s,x0,y0,z0,x1,y1,z1,mat,cor,rot=0.,org=None,faces='xXyYzZ',fino=True,seed=0.,pe=0.):
        P=np.array([[x,y,z] for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)],float)
        if rot: o=np.array(org if org is not None else[(x0+x1)/2,0,(z0+z1)/2]); ca,sa=math.cos(rot),math.sin(rot); q=P-o; P=np.c_[q[:,0]*ca+q[:,2]*sa,q[:,1],-q[:,0]*sa+q[:,2]*ca]+o
        F=dict(x=(0,1,3,2),X=(5,4,6,7),y=(0,4,5,1),Y=(3,7,6,2),z=(4,0,2,6),Z=(1,5,7,3))
        for f in faces:
            a,b,c,d=[P[i] for i in F[f]]
            if fino: s.quad(a,b,c,d,mat,cor,[[-pe,y1-y0]]*2+[[y1-y0-pe,0]]*2)
            else: s.grade(a,b,c,d,mat,cor,seed=seed,pe=pe)
    def cil(s,p,q,r0,r1,mat,cor,n=8,tampa=True,liso=True):
        p,q=np.asarray(p,float),np.asarray(q,float); e=q-p; e/=np.linalg.norm(e); u=np.cross(e,[0,1,0] if abs(e[1])<.9 else [1,0,0]); u/=np.linalg.norm(u); v=np.cross(e,u); T=[];N=[]
        an=np.linspace(0,2*np.pi,n+1); D=np.outer(np.cos(an),u)+np.outer(np.sin(an),v)
        for i in range(n):
            a,b=p+D[i]*r0,p+D[i+1]*r0; c,d=q+D[i+1]*r1,q+D[i]*r1; T+=[[a,c,b],[a,d,c]]; N+=[[D[i],D[i+1],D[i+1]],[D[i],D[i],D[i+1]]]
        T=np.array(T);N=np.array(N); 
        # orientação para fora
        g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); f=(g*N.mean(1)).sum(1)<0; T[f]=T[f][:,::-1]; N[f]=N[f][:,::-1]; s.tri(T,mat,cor,np.stack([T[:,:,1]-min(p[1],q[1]),np.full(T.shape[:2],9.)],2) if abs(e[1])>.9 else None,N)
        if tampa:
            for c,r,dr in((p,r0,-e),(q,r1,e)):
                if r<.004: continue
                T=[[c,c+D[i]*r,c+D[i+1]*r] for i in range(n)]; T=np.array(T); g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); f=(g@dr)<0; T[f]=T[f][:,::-1]; s.tri(T,mat,cor)
    def fio(s,p,q,flecha,r=.014,n=10,cor='#101112'):
        """catenária em fita: centro da linha, tangente na normal e (lado, raio em cm) no parâmetro; o shader abre a largura"""
        p,q=np.asarray(p,float),np.asarray(q,float); t=np.linspace(0,1,n+1); P=p*(1-t[:,None])+q*t[:,None]; P[:,1]-=flecha*4*t*(1-t); s.linha(P,r,cor)
    def linha(s,P,r,cor='#101112'):
        P=np.asarray(P,float); d=np.gradient(P,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; k=len(P)-1; i=np.arange(k); R=r*100
        T=np.concatenate([np.stack([P[i],P[i+1],P[i+1]],1),np.stack([P[i],P[i+1],P[i]],1)]); N=np.concatenate([np.stack([d[i],d[i+1],d[i+1]],1),np.stack([d[i],d[i+1],d[i]],1)]); a,b=[1,R],[-1,R]
        s.tri(T,'fio',cor,np.array([[a,a,b]]*k+[[a,b,b]]*k,float),N)
    def soma(s,o,M=None):
        for T,N,m,c,p in zip(o.t,o.n,o.m,o.c,o.p):
            if M is not None: T=T@M[:3,:3].T+M[:3,3]; N=N@np.linalg.inv(M[:3,:3]); N=N/np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-9)
            s.t.append(T);s.n.append(N);s.m.append(m);s.c.append(c);s.p.append(p)
    def junta(s): return np.concatenate(s.t),np.concatenate(s.n),np.concatenate(s.m),np.concatenate(s.c),np.concatenate(s.p)
ATLAS=dict(cabine=(0,0,512,736),arvore=(512,0,256,480),ee=(768,0,640,192),cel=(1408,0,640,96),frase=(1408,96,640,96),figuras=(768,192,320,288),v40=(512,480,128,128),est=(640,480,128,128),onibus=(768,480,128,128),seta=(896,480,128,128),bici=(1024,480,128,128),sema=(1152,480,128,128),lombada=(1280,480,128,128),pare=(1408,480,128,128),terrenos=(1536,480,128,128),compro=(1664,480,128,128),ponto=(1792,480,128,128),destino=(1920,480,128,128),pixo0=(512,608,384,128),pixo1=(896,608,384,128),pixo2=(1280,608,384,128),pixo3=(1664,608,384,128),porta0=(0,736,128,288),porta1=(128,736,128,288),porta2=(256,736,128,288),porta3=(384,736,128,288),ac=(512,736,192,128),medidor=(704,736,96,128),quadra=(800,736,640,176),caminhao=(1440,736,128,128),bicireg=(1568,736,128,128),rua=(1440,864,256,72),anuncio=(768,192,160,240),anuncio2=(928,192,160,240),enrolar=(1696,736,176,200),portaog=(1872,736,176,200),azulejo=(512,864,160,160))
for _i in range(8): ATLAS['loja%d'%_i]=(1088+480*(_i%2),192+72*(_i//2),480,72)
JAN=dict(esc_cima=0,esc_baixo=1,correr=2,quatro=3,vitro=4,veneziana=5,grade=6,vent=7,vitrine=8,vao=9,alambrado=10,gradil=11)
def _reg(nome,m=.8):
    x,y,w,h=ATLAS[nome] if isinstance(nome,str) else nome; return (x+m)/20.48,(1024-y-h+m)/10.24,(x+w-m)/20.48,(1024-y-m)/10.24
def foto(g,a,b,c,d,nome,cor='#ffffff',esp=False):
    """retângulo com um pedaço do atlas: a = baixo à esquerda de quem olha, b = baixo à direita, c, d em cima"""
    u0,v0,u1,v1=_reg(nome); 
    if esp: u0,u1=u1,u0
    g.quad(a,b,c,d,'foto',cor,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]])
def janela(g,p,d,n,w,y0,y1,tipo,cor='#c9ccce',sorte=0,o=.006):
    """vão de janela: p = (x,z) do canto, d = direção (x,z), n = normal (x,z). O vão, o caixilho e a sala são do shader"""
    q=lambda s,y:[p[0]+d[0]*s+n[0]*o,y,p[1]+d[1]*s+n[1]*o]; t=JAN[tipo]; k=int(sorte)%24; U,V=4*t+1,4*k+1; X=[q(0,y0),q(w,y0),q(w,y1),q(0,y1)]; pr=[[U,V],[U+1,V],[U+1,V+1],[U,V+1]]; nn=np.cross(np.subtract(X[1],X[0]),np.subtract(X[3],X[0]))
    if nn[0]*n[0]+nn[2]*n[1]<0: X=[X[1],X[0],X[3],X[2]]; pr=[pr[1],pr[0],pr[3],pr[2]]
    g.quad(*X,'tela' if t>9 else 'janela',cor,pr)
def corta(T,A,a,b,c):
    """divide triângulos (k,3,3) e atributos (k,3,m) pela reta a*x+b*z=c, sem jogar nada fora"""
    X=np.concatenate([T,A],2); d=a*X[:,:,0]+b*X[:,:,2]-c; lo=(d<-1e-6).any(1); hi=(d>1e-6).any(1); cr=lo&hi; out=[X[~cr]]; R=[]
    for t,e in zip(X[cr],d[cr]):
        for sg in(1,-1):
            pol=[]
            for i in range(3):
                j=(i+1)%3; p,q,u,v=t[i],t[j],e[i]*sg,e[j]*sg
                if u>=0: pol.append(p)
                if u*v<0: k=u/(u-v); pol.append(p+(q-p)*k)
            for i in range(1,len(pol)-1): R.append([pol[0],pol[i],pol[i+1]])
    if R: out.append(np.array(R))
    X=np.concatenate(out); return X[:,:,:3],X[:,:,3:]
def rotY(a,p=(0,0,0),e=1.):
    M=np.eye(4); c,s=math.cos(a)*e,math.sin(a)*e; M[:3,:3]=[[c,0,s],[0,e,0],[-s,0,c]]; M[:3,3]=p; return M

def local(org,d,n):
    """eixos da parede: s ao longo, y alto, o para fora"""
    return lambda s,y,o:[org[0]+d[0]*s+n[0]*o,y,org[1]+d[1]*s+n[1]*o]
def pris(g,P,s0,s1,y0,y1,o0,o1,mat,cor,faces='oselbt',pe=-9.,H=None):
    """caixa nos eixos da parede; faces: o frente, i fundo, s e e lados, b baixo, t topo"""
    C=np.array(P((s0+s1)/2,(y0+y1)/2,(o0+o1)/2)); Q=dict(o=[(s0,y0,o1),(s1,y0,o1),(s1,y1,o1),(s0,y1,o1)],i=[(s0,y0,o0),(s1,y0,o0),(s1,y1,o0),(s0,y1,o0)],s=[(s0,y0,o0),(s0,y0,o1),(s0,y1,o1),(s0,y1,o0)],e=[(s1,y0,o0),(s1,y0,o1),(s1,y1,o1),(s1,y1,o0)],b=[(s0,y0,o0),(s1,y0,o0),(s1,y0,o1),(s0,y0,o1)],t=[(s0,y1,o0),(s1,y1,o0),(s1,y1,o1),(s0,y1,o1)])
    H=H if H is not None else y1
    for f in faces:
        if f not in Q: continue
        X=[np.array(P(*q),float) for q in Q[f]]; pr=[[q[1]-y0-pe,max(0,H-q[1])] for q in Q[f]]; n=np.cross(X[1]-X[0],X[3]-X[0])
        if n@(sum(X)/4-C)<0: X=[X[1],X[0],X[3],X[2]]; pr=[pr[1],pr[0],pr[3],pr[2]]
        g.quad(*X,mat,cor,pr)
def pano(g,P,L,y0,y1,mat,cor,du=3.,dv=1.6,pe=0.,s0=0.,o=0.,topo=None):
    """parede inteira com altura do chão e distância do topo certas, voltada para fora"""
    X=[np.array(P(*q),float) for q in((s0,y0,o),(L,y0,o),(L,y1,o),(s0,y1,o))]; f=np.array(P(0,0,1.))-np.array(P(0,0,0.)); n=np.cross(X[1]-X[0],X[3]-X[0]); X=X if n@f>0 else [X[1],X[0],X[3],X[2]]
    k=len(g.p); g.grade(*X,mat,cor,du=du,dv=dv,pe=pe)
    if topo is not None: g.p[k][...,1]+=topo-y1
