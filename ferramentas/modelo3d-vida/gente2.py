# pessoas com esqueleto: malha de repouso com até 4 ossos por vértice e movimentos assados quadro a quadro.
# Corpo, roupas e pesos: MakeHuman (CC0). Quadro da pessoa, em metros: X frente, Y para cima, Z direita.
import numpy as np,math
import gente; from gente import BN,BI,PAI,al,rx,ry,rz
from pecas import P3,rot,un,A_
OS=['root','spine05','spine03','spine01','neck01','head','upperarm01.L','lowerarm01.L','wrist.L','upperarm01.R','lowerarm01.R','wrist.R','upperleg01.L','lowerleg01.L','foot.L','upperleg01.R','lowerleg01.R','foot.R']; NB=len(OS)+1; FER=NB-1
def dono():
    k={BI[n]:i for i,n in enumerate(OS)}; o=[]
    for i in range(len(BN)):
        j=i
        while j>=0 and j not in k: j=PAI[j]
        o.append(k.get(j,0))
    return np.array(o)
DN=dono(); ORD=[]; _v=set()
def _go(i):
    if i in _v: return
    if PAI[i]>=0: _go(PAI[i])
    _v.add(i); ORD.append(i)
for i in range(len(BN)): _go(i)
class Boneco:
    def __init__(s,sexo,roupa,sapato,cabelo,alvos,maos,alt,cap):
        p=gente.Pessoa(sexo,roupa,sapato,cabelo,alvos,alt) if maos is None else _pess(sexo,roupa,sapato,cabelo,alvos,alt,maos); s.p=p; s.J=p.J; s.e=p.e; s.y0=p.y0
        # dedos fechados na malha de repouso
        d={}
        for l,sg in(('L',1),('R',-1)):
            f2=p.J['finger2-1.'+l]; f5=p.J['finger5-1.'+l]; dr=un(f2[1]-f2[0]); ac=un(f5[0]-f2[0]); no=np.cross(dr,ac)*sg; ax=un(np.cross(dr,no)); 
            if no[1]>0: ax=-ax
            def R(a,x=ax): K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]); return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
            for f in '2345':
                for k,a in(('1',.95),('2',1.15),('3',.7)): d['R:finger%s-%s.%s'%(f,k,l)]=R(a)
            d['R:finger1-2.'+l]=R(.5); d['R:finger1-3.'+l]=R(.5)
        s.ad=d; R_,G_=s.fk(d); V=np.zeros_like(p.V)
        for i in range(len(BN)):
            w=p.W[:,i]; q=w>1e-4
            if q.any(): V[q]+=w[q,None]*(p.V[q]@R_[i].T+G_[i])
        V/=p.W.sum(1,keepdims=True); W=np.zeros((len(V),NB)); np.add.at(W.T,DN,p.W.T); F,R=p.F,p.R
        lum=p.lum; s.U=uv_roupa(sexo,roupa,p.V,F,R)
        if cap: q=R!=5; F,R,lum,s.U=F[q],R[q],lum[q],s.U[q]
        V=V.copy(); W=W.copy(); mao=(R==0)&(V[F].mean(1)[:,1]<p.J['neck01'][0][1]-.35); R=np.where(mao,8,R)
        s.C=np.repeat(np.clip(lum,.5,1.5)[:,None],3,1)*.6
        if cap: # capacete, jugular e óculos
            T,rg=_capacete(cap); T=T.reshape(-1,3); n=len(V); V=np.r_[V,T]; w=np.zeros((len(T),NB)); w[:,OS.index('head')]=1; W=np.r_[W,w]; F=np.r_[F,np.arange(len(T)).reshape(-1,3)+n]; R=np.r_[R,rg]; s.C=np.r_[s.C,np.full((len(rg),3),.6)]; s.U=np.r_[s.U,np.zeros((len(rg),3,2))]
        s.V,s.F,s.R=V,F,R; k=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,k,1); w/=w.sum(1,keepdims=True); s.K,s.S=k,w; s.W4=np.zeros_like(W); np.put_along_axis(s.W4,k,w,1)
        s.M0=np.array([[0,0,s.e,0],[0,s.e,0,-s.y0*s.e],[-s.e,0,0,0],[0,0,0,1.]]); s.I0=np.linalg.inv(s.M0); s.Vm=s.V@s.M0[:3,:3].T+s.M0[:3,3]
        s.ha=(s.J['foot.L'][0][1]-s.y0)*s.e; s.q0=(s.J['upperleg01.L'][0]+s.J['upperleg01.R'][0])/2; s.hq=(s.q0[1]-s.y0)*s.e; s.lz=abs(s.J['foot.L'][0][0])*s.e; s.fx=s.J['foot.L'][0][2]*s.e
    def c2r(s,p): p=A_(p); return np.array([-p[2]/s.e,p[1]/s.e+s.y0,p[0]/s.e])
    def fk(s,d):
        R=[None]*len(BN);G=[None]*len(BN)
        for i in ORD:
            p=PAI[i]; Rp,Tp=(R[p],G[p]) if p>=0 else (np.eye(3),np.zeros(3)); n=BN[i]; h=s.J[n][0]; Ri=Rp
            if n in d: Ri=al(Rp@(s.fim(n)-h),d[n])@Rp
            if 'R:'+n in d: Ri=Rp@d['R:'+n]
            if 'W:'+n in d: Ri=d['W:'+n]
            H=Rp@h+Tp; R[i]=Ri; G[i]=H-Ri@h
        return R,G
    def fim(s,n): ex=dict(upperarm01='lowerarm01',lowerarm01='wrist',upperleg01='lowerleg01',lowerleg01='foot'); b,l=(n.split('.')+[''])[:2]; return s.J[ex[b]+'.'+l][0] if b in ex else s.J[n][1]
    def ik(s,d,a,b,c,T,polo):
        R,G=s.fk(d); i=BI[a]; S=R[i]@s.J[a][0]+G[i]; l1=np.linalg.norm(s.J[b][0]-s.J[a][0]); l2=np.linalg.norm(s.J[c][0]-s.J[b][0]); v=A_(T)-S; D=np.linalg.norm(v); L=min(D,(l1+l2)*.998); v=v/D; h=(l1*l1-l2*l2+L*L)/(2*L); r=math.sqrt(max(l1*l1-h*h,0)); q=A_(polo); q=q-v*(q@v); q/=np.linalg.norm(q); E=S+v*h+q*r; d[a]=E-S; d[b]=S+v*L-E; return un(S+v*L-E),D*s.e-L*s.e
    def quadro(s,hip=(0,0,0),rq=None,col=(0,0,0),cab=(0,0),pe=None,mao=None,fer=None,dirs=None,joe=.12,cot=None,pun=None):
        """hip: desvio do quadril (m); rq matriz do quadril; col (inclina, gira, tomba) da coluna; cab (olha para baixo, gira);
        pe {L:(x,z,passo°,giro°[,y])}; mao {L:ponto,R:ponto} no quadro da pessoa ou da ferramenta (fer 4x4)"""
        d={'R:root':np.eye(3) if rq is None else rq}; i,g,t=col; m=rx(i/3)@ry(g/3)@rz(t/3); d['R:spine05']=m; d['R:spine03']=m; d['R:spine01']=m; d['R:neck01']=rx(cab[0]*.5)@ry(cab[1]*.5); d['R:head']=rx(cab[0]*.5)@ry(cab[1]*.5); tr=np.array([-hip[2],hip[1],hip[0]])/s.e; pe=pe or {'L':(0,-s.lz,0,0),'R':(0,s.lz,0,0)}; ex={}
        for l in 'LR':
            x,z,ps,gi,*y=pe[l]; Rf=ry(-math.radians(gi))@rx(-math.radians(ps)); ps_=math.radians(ps); calc,bola=(-.055,-s.ha),(.135,-s.ha); r2=lambda q:(q[0]*math.cos(ps_)-q[1]*math.sin(ps_),q[0]*math.sin(ps_)+q[1]*math.cos(ps_)); pv=calc if ps>0 else bola; a=r2(pv); ax=x+(pv[0]-a[0]); ay=-a[1]+(y[0] if y else 0)
            T=s.c2r((ax,ay,z))-tr; polo=np.array([-(z)*joe*4+(.18 if l=='L' else -.18),0,1.]); _,f=s.ik(d,'upperleg01.'+l,'lowerleg01.'+l,'foot.'+l,T,polo); ex['p'+l]=f; d['W:foot.'+l]=Rf
        for l in 'LR':
            if dirs and l in dirs: d['upperarm01.'+l],d['lowerarm01.'+l]=dirs[l]; continue
            if not mao or l not in mao: d['upperarm01.'+l]=(.16 if l=='L' else -.16,-1,.02); d['lowerarm01.'+l]=(.02 if l=='L' else -.02,-1,.22); continue
            T=A_(mao[l]); T=(A_(fer)@np.r_[T,1])[:3] if fer is not None else T; T=s.c2r(T)-tr; po=(cot or {}).get(l,((1 if l=='L' else -1)*.7,-.8,-.5)); dm=np.zeros(3)
            for _ in range(4): dm,f=s.ik(d,'upperarm01.'+l,'lowerarm01.'+l,'wrist.'+l,T-dm*.082/s.e,po)
            ex['m'+l]=f
            if pun and l in pun: d['W:wrist.'+l]=pun[l]
        R,G=s.fk(d); M=[]
        for n in OS: i=BI[n]; m=np.eye(4); m[:3,:3]=R[i]; m[:3,3]=G[i]+tr; M.append(s.M0@m@s.I0)
        M.append(np.eye(4) if fer is None else A_(fer)); s.ex=ex; return np.array(M)
    def pele(s,M): V=np.c_[s.Vm,np.ones(len(s.Vm))]; return np.einsum('vb,bij,vj->vi',s.W4,M,V)[:,:3]
    def passo(s,u,Ls=1.3,lz=.085,lev=.07):
        """pé do ciclo de caminhar; u=0 toca o calcanhar. Devolve (x,z,passo,giro,y): apoio travado no chão"""
        ap=.62
        if u<ap: k=u/ap; x=Ls*ap*(.5-k)+.03; ps=np.interp(k,[0,.10,.55,.8,1],[18,0,0,-14,-38]); y=0
        else: k=(u-ap)/(1-ap); k_=k*k*(3-2*k); x=Ls*ap*(-.5+k_)+.03; ps=np.interp(k,[0,.25,.6,1],[-38,-24,6,18]); y=lev*math.sin(math.pi*k)
        return x,ps,y
def _pess(sexo,roupa,sapato,cabelo,alvos,alt,maos):
    src=gente.fs.simplify
    o=gente.Pessoa.__init__.__code__
    # a classe antiga usa 150 triângulos para as duas mãos: troca só esse alvo
    import types; c=o.replace(co_consts=tuple(maos if k==150 and type(k) is int else k for k in o.co_consts)); f=types.FunctionType(c,gente.Pessoa.__init__.__globals__,'i',gente.Pessoa.__init__.__defaults__,gente.Pessoa.__init__.__closure__); p=gente.Pessoa.__new__(gente.Pessoa); f(p,sexo,roupa,sapato,cabelo,alvos,alt); return p
def _capacete(q):
    """casco com nervura e aba, carneira escura, jugular e óculos de segurança; regiões 6 casco, 9 escuro, 10 lente"""
    n,m=(13,5) if q==1 else (9,3); c=np.array([0,7.60,.40]); r=np.array([.94,1.03,1.16]); th=np.linspace(0,math.pi/2,m+1); T=[];rg=[]
    def P(i,a): t=th[i]; ner=1+.045*math.exp(-(math.cos(t)*math.sin(a)/.16)**2)*(1 if math.sin(t)>.15 else 0); return c+r*np.array([math.cos(t)*math.sin(a),math.sin(t)**.9,math.cos(t)*math.cos(a)])*ner
    A=np.linspace(0,2*math.pi,n+1)
    for i in range(m):
        for a,b in zip(A[:-1],A[1:]): T+=[[P(i,a),P(i,b),P(i+1,b)],[P(i,a),P(i+1,b),P(i+1,a)]]; rg+=[6,6]
    aba=lambda t:c+r*np.array([math.sin(t),0,math.cos(t)])*(1.10+.30*max(0,math.cos(t))**2)-[0,.09+.05*max(0,math.cos(t)),0]; b0=lambda t:c+r*np.array([math.sin(t),0,math.cos(t)])
    for a,b in zip(A[:-1],A[1:]): T+=[[b0(a),aba(a),aba(b)],[b0(a),aba(b),b0(b)],[aba(a),b0(a)-[0,.11,0],aba(b)],[aba(b),b0(a)-[0,.11,0],b0(b)-[0,.11,0]]]; rg+=[6]*4
    k=lambda t,y:np.array([.86*math.sin(t),y,.40+1.02*math.cos(t)])
    for a,b in zip(A[:-1],A[1:]): T+=[[k(a,7.62),k(b,7.62),k(b,7.38)],[k(a,7.62),k(b,7.38),k(a,7.38)]]; rg+=[9,9]
    if q==1:
        B=np.linspace(-1.05,1.05,9); g=lambda t,y:np.array([.80*math.sin(t),y,.36+1.16*math.cos(t)**.8])
        for a,b in zip(B[:-1],B[1:]): T+=[[g(a,7.13),g(b,7.13),g(b,6.86)],[g(a,7.13),g(b,6.86),g(a,6.86)]]; rg+=[10,10]
        for s in(1,-1):
            q_=[np.array(x) for x in([s*.86,7.4,.30],[s*.80,6.8,.42],[s*.55,6.32,.72],[0,6.16,.92])]
            for a,b in zip(q_[:-1],q_[1:]): w=np.array([0,0,.055]); T+=[[a-w,a+w,b+w],[a-w,b+w,b-w]]; rg+=[9,9]
    T=np.array(T); ok=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)>1e-6; return T[ok],np.array(rg)[ok]
def uv_roupa(sexo,roupa,V,F,R):
    """uv por canto de face, só para tronco, manga e calça do conjunto masculino; o resto fica em 0,0 (sem dobra)"""
    U=np.zeros((len(F),3,2))
    if roupa!='outfit_male_casualsuit02': return U
    P=gente.corpo(sexo); Vo,Fo,FU,uv,_,_=gente.prox(roupa,P); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    n=len(uv); e=np.r_[FU[:,[0,1]],FU[:,[1,2]]]; _,c=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); isl=c[FU[:,0]]; T=Vo[Fo]; C=T.mean(1); nf=un(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])); tr=cKDTree(C)
    def bar(p,k): a,b,c_=T[k]; v0,v1,v2=b-a,c_-a,p-a; d00,d01,d11,d20,d21=v0@v0,v0@v1,v1@v1,v2@v0,v2@v1; den=d00*d11-d01*d01+1e-12; v=(d11*d20-d01*d21)/den; w=(d00*d21-d01*d20)/den; return np.array([1-v-w,v,w])
    for i in np.where((R>=1)&(R<=3))[0]:
        t=V[F[i]]; m=t.mean(0); nn=un(np.cross(t[1]-t[0],t[2]-t[0])); _,q=tr.query(m,k=8); q=[k for k in q if nf[k]@nn>.2] or list(q[:1]); il=isl[q[0]]
        for j in range(3):
            p=t[j]*.97+m*.03; d,q=tr.query(p,k=24); o=None
            for k in q:
                if isl[k]!=il: continue
                b=bar(p,k); f=max(0,-b.min())
                if o is None or f<o[0]: o=(f,k,b)
                if f<1e-6: break
            if o is None: o=(0,tr.query(m)[1],np.ones(3)/3)
            b=np.clip(o[2],-.15,1.15); b/=b.sum(); U[i,j]=b@uv[FU[o[1]]]
    U[...,1]=1-U[...,1]; return np.clip(U,.002,.998)
def tela_roupa(n=640):
    """RGB: normal x, normal y, luminância. Calça: mapa do MakeHuman (CC0). Colete e mangas: dobras próprias, zíper, bolso e vivo na costura"""
    import cv2; A=gente.A; N=cv2.resize(cv2.imread(A+'textures/outfit_male_casualsuit02_normal.jpg'),(n,n),interpolation=cv2.INTER_AREA)[:,:,::-1].astype(float)/255; D=cv2.resize(cv2.imread(A+'textures/outfit_male_casualsuit02.jpg'),(n,n),interpolation=cv2.INTER_AREA)[:,:,::-1].astype(float)/255
    P=gente.corpo('h'); V,F,FU,uv,_,_=gente.prox('outfit_male_casualsuit02',P); mk=np.zeros((n,n),np.uint8); t=uv[FU].copy(); t[...,1]=1-t[...,1]; [cv2.fillConvexPoly(mk,np.round(q*n).astype(np.int32),255) for q in t]
    yy,xx=np.mgrid[0:n,0:n]/n; rg=np.random.default_rng(4); base=lambda f:cv2.resize(rg.random((f,f)).astype(np.float32),(n,n),interpolation=cv2.INTER_CUBIC); w1,w2,w3=base(5),base(9),base(16)
    cr=lambda a,fr,wp:(1-np.abs(np.sin(math.pi*fr*(xx*math.sin(a)+yy*math.cos(a)+wp))))**2.4
    ce=t.mean(1); ca_=(ce[:,1]>.415)&(ce[:,0]<.80); mm=(~ca_)&(ce[:,0]>.70); mm_=np.zeros((n,n),np.uint8); mc_=np.zeros((n,n),np.uint8); [cv2.fillConvexPoly(mm_ if a else mc_,np.round(q*n).astype(np.int32),255) for q,a,b in zip(t,mm,ca_) if a or b]; dl=lambda m,k:cv2.dilate(m,np.ones((k,k)),1)>0; H=np.zeros((n,n)); man=dl(mm_,9)&(mc_==0); cy=np.where(yy<.5,.235,.76); hs=np.exp(-((yy-cy)/.085)**2); cot=(.25+1.2*hs)*(.35+.9*w2)
    H+=man*cot*(cr(.35,17,.11*w1+.05*w3)+cr(-.45,13,.12*w2+.04*w1))*.010
    tor=(xx<.705)&(yy<.405); H+=tor*(.30+.8*w1*w2*2.2)*(cr(.75,10,.16*w1+.05*w3)+cr(-.7,9,.15*w2+.05*w3)+.7*cr(.05,12,.10*w1))*.0075*(.4+1.1*np.clip((yy-.12)/.28,0,1))
    H=cv2.GaussianBlur(H,(0,0),1.6); gx=cv2.Sobel(H,cv2.CV_64F,1,0,ksize=3)/8*n; gy=cv2.Sobel(H,cv2.CV_64F,0,1,ksize=3)/8*n; cal=(yy>.415)&(~man)
    nx=np.where(cal,(N[...,0]-.5)*2*1.35,-gx); ny=np.where(cal,(N[...,1]-.5)*2*1.35,gy)
    L=np.full((n,n),.72); jl=D.mean(2); jl=np.clip(.72+(jl-np.median(jl[cal&(mk>0)]))*.9,.35,1); L=np.where(cal,jl,L); L+=np.where(~cal,np.clip(-ny*.22-np.abs(nx)*.10,-.25,.18),0)
    dt=cv2.distanceTransform(mk,cv2.DIST_L2,5)/n; L=np.where((~cal)&(dt<.009)&(mk>0),L*np.where(man,.72,.22),L)
    fr=tor&(xx>.41); L=np.where(fr&(np.abs(xx-.56)<.0045)&(yy>.05),.12,L)
    for cx in(.485,.635):
        b=np.maximum(np.abs(xx-cx)/.042,np.abs(yy-.315)/.040); L=np.where(tor&(np.abs(b-1)<.055),L*.45,L)
    f=mk==0; im=np.dstack([np.clip(.5+nx*.5,0,1),np.clip(.5+ny*.5,0,1),np.clip(L,0,1)]); im[f&~cv2.dilate(mk,np.ones((9,9)),1).astype(bool)]=(.5,.5,.72); im[:6,:6]=(.5,.5,.72); from PIL import Image; return Image.fromarray((im*255).round().astype(np.uint8))
# ---------------------------------------------------------------- ferramentas (malha própria, osso FER)
def _g(): return P3()
def f_pa():
    g=_g(); g.tubo([[0,0,0],[.35,0,0],[1.02,.015,0]],.0165,'madeira','#c7a274',7,osso=FER); g.tubo([[-.01,0,-.065],[-.01,0,.065]],.017,'metal','#22252a',6,osso=FER); [g.tubo([[-.01,0,z],[.09,0,0]],.010,'metal','#22252a',5,osso=FER) for z in(-.06,.06)]
    X=[1.0,1.06,1.2,1.32,1.38]; W=[.03,.105,.12,.105,.03]; Y=[.01,.0,-.025,-.015,.0]; P=[[[x,y+.030*abs(t)**2,w*t] for t in(-1,-.5,0,.5,1)] for x,y,w in zip(X,Y,W)]; g.grade(P,[[[0,1,-.3*t] for t in(-1,-.5,0,.5,1)]]*5,'metal','#6d7074',osso=FER); return g
def f_enxada(): g=_g(); g.tubo([[0,0,0],[1.35,0,0]],.016,'madeira','#c7a274',7,osso=FER); g.placa([(1.30,.02),(1.36,.02),(1.44,-.20),(1.42,-.20)],-.12,.12,'metal','#6d7074',0,FER); return g
def f_torques(): g=_g(); [g.tubo([[-.10,s*.022,0],[.06,s*.012,0],[.11,-s*.012,0]],.008,'metal','#b3271d' if s>0 else '#8e1f17',5,osso=FER) for s in(1,-1)]; g.caixa([.10,-.018,-.01],[.145,.018,.01],'metal','#55585c',.004,FER); return g
def f_martelo(): g=_g(); g.tubo([[-.05,0,0],[.27,0,0]],.013,'madeira','#b98a52',6,osso=FER); g.tubo([[.265,-.065,0],[.265,.045,0]],.017,'metal','#4c4f53',8,osso=FER); g.placa([(.255,.045),(.275,.045),(.24,.10),(.23,.095)],-.012,.012,'metal','#4c4f53',0,FER); return g
def f_colher(): g=_g(); g.tubo([[-.06,0,0],[.06,0,0]],.014,'madeira','#8a5a30',6,osso=FER); g.tubo([[.06,0,0],[.10,-.035,0]],.006,'metal','#8c9094',5,osso=FER); g.tri([[[.09,-.035,-.045],[.09,-.035,.045],[.25,-.04,0]],[[.09,-.039,.045],[.09,-.039,-.045],[.25,-.044,0]]],None,'metal','#a7abaf',osso=FER); g.tri([[[.10,-.03,-.03],[.10,-.03,.03],[.20,-.015,0]]],None,'concreto','#a9a59c',osso=FER); return g
def f_prancheta(): g=_g(); g.caixa([0,-.006,-.115],[.31,.0,.115],'madeira','#7c5a3a',.002,FER); g.caixa([.015,.0,-.105],[.285,.005,.105],'placa','#f1f0ea',0,FER); g.caixa([.27,.0,-.04],[.30,.018,.04],'metal','#9da1a5',.003,FER); [g.caixa([.04+i*.024,.0052,-.09],[.048+i*.024,.0056,.07-.03*(i%3)],'placa','#5a6066',0,FER) for i in range(9)]; return g
def f_pare():
    g=_g(); g.tubo([[0,0,0],[0,1.95,0]],.015,'metal','#dcdcd6',7,osso=FER); a=np.linspace(0,2*math.pi,9)+math.pi/8; o=[(1.99+.0,0)]; pol=lambda r:[(2.12+r*math.sin(t),r*math.cos(t)) for t in a[:-1]]
    def disco(x,r,cor,sg):
        q=pol(r); T=[[[x,2.12,0],[x,q[i][0],q[i][1]],[x,q[(i+1)%8][0],q[(i+1)%8][1]]] for i in range(8)]; g.tri(T,np.tile([sg,0,0],(8,3,1)),'placa',cor,osso=FER)
    disco(.012,.255,'#f2f2ee',1); disco(.014,.232,'#0f6b2f',1); disco(-.012,.255,'#f2f2ee',-1); disco(-.014,.232,'#b3140e',-1)
    # letras em barras: PARE e SIGA
    L=dict(P=[(0,0,0,1),(0,1,.6,1),(.6,.5,.6,1),(0,.5,.6,.5)],A=[(0,0,0,1),(.6,0,.6,1),(0,1,.6,1),(0,.5,.6,.5)],R=[(0,0,0,1),(0,1,.6,1),(.6,.5,.6,1),(0,.5,.6,.5),(.2,.5,.6,0)],E=[(0,0,0,1),(0,1,.6,1),(0,.5,.5,.5),(0,0,.6,0)],S=[(0,1,.6,1),(0,.5,0,1),(0,.5,.6,.5),(.6,0,.6,.5),(0,0,.6,0)],I=[(.3,0,.3,1)],G=[(0,0,0,1),(0,1,.6,1),(0,0,.6,0),(.6,0,.6,.5),(.35,.5,.6,.5)])
    for x,tx,sg in((.016,'SIGA',1),(-.016,'PARE',-1)):
        for k,ch in enumerate(tx):
            for a0,b0,a1,b1 in L[ch]:
                h=.13; ox=(-.18+k*.095)*1.; z0,z1=[-(ox+q*.105)*sg for q in(a0,a1)]; y0,y1=2.055+b0*h,2.055+b1*h; d=np.array([y1-y0,z1-z0]); l=np.linalg.norm(d); d=d/l; n=np.array([-d[1],d[0]])*.011; e=d*.011; q=[(y0-e[0]-n[0],z0-e[1]-n[1]),(y1+e[0]-n[0],z1+e[1]-n[1]),(y1+e[0]+n[0],z1+e[1]+n[1]),(y0-e[0]+n[0],z0-e[1]+n[1])]; g.tri([[[x,*q[0]],[x,*q[1]],[x,*q[2]]],[[x,*q[0]],[x,*q[2]],[x,*q[3]]]],np.tile([sg,0,0],(2,3,1)),'placa','#f6f6f2',osso=FER)
    return g
def f_tabua(): g=_g(); g.caixa([-1.45,0,-.10],[1.45,.025,.12],'madeira','#c79a5c',.002,FER); g.caixa([-1.40,.026,-.09],[1.50,.051,.10],'madeira','#b98a4e',.002,FER); return g
def f_carrinhoc(): return f_carrinho(1)
def f_carrinho(conc=0):
    g=_g(); CH='#8d9294'
    for s in(1,-1): g.tubo([[.0,.70,s*.27],[.42,.56,s*.24],[1.10,.22,s*.07]],.017,'metal','#26292c',7,osso=FER); g.tubo([[-.05,.71,s*.27],[.10,.665,s*.262]],.022,'metal','#111214',7,osso=FER); g.tubo([[.36,.57,s*.24],[.28,.03,s*.25],[.42,.03,s*.24],[.60,.45,s*.20]],.013,'metal','#26292c',6,osso=FER)
    g.torno([(.13,.035),(.185,.035),(.20,.018),(.20,-.018),(.185,-.035),(.13,-.035)],[0,0,1],[1.12,.20,0],'metal','#141516',18,FER); g.torno([(.02,.03),(.13,.02),(.13,-.02),(.02,-.03)],[0,0,1],[1.12,.20,0],'metal','#b7301f',12,FER); g.tubo([[1.12,.2,-.08],[1.12,.2,.08]],.012,'metal','#777c80',6,osso=FER)
    b=[[.36,.50,-.15],[.86,.42,-.15],[.86,.42,.15],[.36,.50,.15]]; t=[[.20,.80,-.31],[1.20,.72,-.28],[1.20,.72,.28],[.20,.80,.31]]
    for i in range(4): j=(i+1)%4; g.quad(b[i],b[j],t[j],t[i],'metal',CH,None,FER,True)
    g.quad(*b,'metal',CH,None,FER,True); g.tubo(t+[t[0]],.010,'metal','#6d7274',5,False,FER)
    X=np.linspace(.24,1.14,7); Z=np.linspace(-.27,.27,6); P=[[[x,.735-(x-.2)*.075+.13*math.sin(math.pi*(i+.2)/6.4)*math.cos(z*4.6),z*(1-.04*i/6)] for z in Z] for i,x in enumerate(X)]; N=un(np.cross(np.gradient(A_(P),axis=1),np.gradient(A_(P),axis=0))); N*=np.sign(N[...,1:2]); g.grade(P,N,'concreto' if conc else 'terra','#8f8b82' if conc else '#ffffff',osso=FER); return g
def f_nivel(): # nível ótico no tripé; origem no chão, sob o aparelho
    g=_g(); [g.tubo([[.04*math.cos(a),1.36,.04*math.sin(a)],[.48*math.cos(a),0,.48*math.sin(a)]],[.026,.014],'madeira','#d8a43a',6,osso=FER) for a in(0.,2.2,4.08)]; g.torno([(.0,.03),(.075,.03),(.075,-.02),(0,-.02)],[0,1,0],[0,1.37,0],'metal','#3a3e42',14,FER); g.torno([(.0,.07),(.055,.06),(.055,0),(0,0)],[0,1,0],[0,1.40,0],'metal','#2f7a5a',12,FER); g.caixa([-.09,1.47,-.045],[.09,1.56,.045],'placa','#e7c51c',.015,FER); g.tubo([[-.12,1.515,0],[.13,1.515,0]],[.020,.030],'metal','#23272a',10,osso=FER); return g
def f_sapo(): # compactador de percussão; origem na sapata
    g=_g(); g.caixa([-.13,0,-.14],[.20,.045,.14],'metal','#55585b',.012,FER); g.tubo([[.03,.045,0],[-.02,.22,0]],[.075,.085],'metal','#1a1b1d',12,osso=FER); [g.torno([(.088,-.010),(.10,0),(.088,.010)],[-.28,1,0],[.027-.05*k/4,.07+.035*k,0],'metal','#26282a',12,FER) for k in range(5)]; g.caixa([-.13,.24,-.10],[.10,.50,.10],'placa','#d8a012',.03,FER); g.caixa([-.02,.40,-.15],[.20,.66,.15],'metal','#2c2f32',.03,FER); g.caixa([-.18,.62,-.13],[.02,.80,.13],'placa','#d8a012',.04,FER)
    g.tubo([[-.05,.70,-.17],[-.30,.93,-.19],[-.58,.96,-.17],[-.62,.96,0],[-.58,.96,.17],[-.30,.93,.19],[-.05,.70,.17]],.017,'metal','#1b1d1f',8,False,FER); return g
def f_vibrador(): g=_g(); g.tubo([[0,1.02,.0],[.0,.55,.02],[.02,.0,0],[.02,-.35,0]],.022,'metal','#17181a',8,osso=FER); g.tubo([[0,1.02,0],[-.20,1.25,.22],[-.75,.55,.55],[-1.3,.05,.75],[-2.2,.03,.55]],.021,'metal','#17181a',7,osso=FER); return g
def f_regua(): g=_g(); g.caixa([-.03,0,-1.1],[.03,.10,1.1],'metal','#aeb3b6',.006,FER); return g
def f_bloco(): g=_g(); g.caixa([-.095,-.095,-.195],[.095,.095,.195],'concreto','#aeaaa0',.004,FER); [g.caixa([-.06,.0952,z-.075],[.06,.0958,z+.075],'metal','#2c2a28',0,FER) for z in(-.095,.095)]; return g
def f_vassoura():
    g=_g(); g.tubo([[0,0,0],[1.38,0,0]],.0125,'madeira','#c7a274',6,osso=FER); g.caixa([1.36,-.03,-.19],[1.42,.03,.19],'madeira','#8a5a30',.008,FER); g.caixa([1.42,-.035,-.185],[1.52,.035,.185],'metal','#1f3a26',.01,FER); return g
FERR=dict(vassoura=f_vassoura,pa=f_pa,torques=f_torques,martelo=f_martelo,colher=f_colher,prancheta=f_prancheta,pare=f_pare,tabua=f_tabua,carrinho=f_carrinho,carrinhoc=f_carrinhoc,nivel=f_nivel,sapo=f_sapo,vibrador=f_vibrador,regua=f_regua,bloco=f_bloco)
# ---------------------------------------------------------------- movimentos: u de 0 a 1
S_=lambda x:x*x*(3-2*x)
def key(u,K):
    """K [(u, vetor)...] com entrada e saída suaves; fecha o ciclo"""
    K=[(a,A_(v)) for a,v in K]; K=K+[(K[0][0]+1,K[0][1])]; u=u if u>=K[0][0] else u+1
    for (a,x),(b,y) in zip(K[:-1],K[1:]):
        if a<=u<=b: k=S_((u-a)/(b-a)); return x*(1-k)+y*k
def eixo(p,q,cima=(0,1,0)):
    """matriz com x de p para q"""
    p,q=A_(p),A_(q); x=un(q-p); z=un(np.cross(x,cima)); y=np.cross(z,x); M=np.eye(4); M[:3,0],M[:3,1],M[:3,2],M[:3,3]=x,y,z,p; return M
s2=lambda u,k=1,f=0:math.sin(2*math.pi*(u*k+f))
def andar(b,u,Ls=1.30,lz=.085,maos=None,fer=None,inc=.04,bal=1.,**kw):
    xl,pl,yl=b.passo(u,Ls); xr,pr,yr=b.passo((u+.5)%1,Ls); hip=(0,-.043+.034*math.cos(4*math.pi*(u-.31)),-.018*s2(u,1,-.05)); g=.10*s2(u,1,.25)*(Ls/1.3); a=.42*bal*(Ls/1.3)*math.cos(2*math.pi*u); d={}
    if not maos: d={'L':((.13,-1,-a),(.02,-1,.28-a*.75)),'R':((-.13,-1,a),(-.02,-1,.28+a*.75))}
    return b.quadro(hip,ry(-g)@rz(.03*s2(u,1,.1)),(inc,g*1.7,0),(.02,-g*.7),{'L':(xl,-lz,pl,-5,yl),'R':(xr,lz,pr,5,yr)},maos,fer,d,**kw)
def m_anda(b,u): return andar(b,u)
def m_tabua(b,u): F=eixo([.10,1.50+.012*math.cos(4*math.pi*u),.20],[1.1,1.60,.20]); return andar(b,u,1.15,maos={'R':(.34,-.02,.05)},fer=F,cot={'R':(-.9,-.6,.1)})
def m_carrinho(b,u): F=rot('z',-.075,(.18-.015,.085,0)); return andar(b,u,1.10,maos={'L':(.02,.705,-.27),'R':(.02,.705,.27)},fer=F,inc=.16,cot={'L':(.5,-.1,-1),'R':(-.5,-.1,-1)})
def m_espera(b,u): F=rot('z',0,(.13,0,0)); return b.quadro((-.03,-.02,.022*s2(u)),None,(.14,.05*s2(u,1,.2),0),(.16,.10*s2(u,1,.3)),{'L':(.06,-.12,0,-8),'R':(-.08,.13,0,12)},{'L':(.02,.705,-.27),'R':(.02,.705,.27)},F,cot={'L':(.6,-.3,-1),'R':(-.6,-.3,-1)})
def m_pa(b,u):
    # crava, levanta, gira e joga para a esquerda
    p=key(u,[(0,(1.20,.10,.05)),(.12,(1.18,.02,.05)),(.24,(1.10,.14,.03)),(.42,(1.02,.66,-.15)),(.56,(.75,.90,-.95)),(.64,(.70,1.0,-1.05)),(.82,(1.02,.60,-.30))]); h=key(u,[(0,(.26,.92,.26)),(.12,(.32,.76,.25)),(.24,(.20,.66,.27)),(.42,(.10,.86,.30)),(.56,(.12,.98,.16)),(.64,(.14,.98,.12)),(.82,(.18,.96,.28))]); v=key(u,[(0,(0,)),(.5,(0,)),(.62,(1.3,)),(.80,(0,))])[0]
    F=eixo(h,p,(0,1,0))@rot('x',v); c=key(u,[(0,(.70,-.05,0)),(.12,(1.0,-.02,0)),(.24,(.92,.02,0)),(.42,(.50,.12,0)),(.58,(.30,.62,0)),(.82,(.48,.15,0))]); hp=key(u,[(0,(.0,-.12,0)),(.14,(.06,-.22,-.02)),(.26,(.02,-.24,.02)),(.45,(-.02,-.09,.02)),(.6,(0,-.05,-.03)),(.85,(0,-.09,0))])
    return b.quadro(hp,rx(.12)@ry(.25*c[1]),c,(-.10,c[1]*.3),{'L':(.34,-.13,0,-6),'R':(-.18,.15,0,22)},{'R':(.0,0,0),'L':(.46,.03,0)},F,cot={'L':(.9,-.5,-.2),'R':(-.9,-.2,-.6)})
def m_armador(b,u):
    # joelho no chão, amarra o ferro com a torquês e muda de ponto
    c=key(u,[(0,(.44,.13,.10)),(.42,(.44,.13,.10)),(.52,(.48,.14,-.08)),(.92,(.48,.14,-.08))]); tw=1.0*s2(u*6)*(1 if .06<u<.40 or .56<u<.88 else .2); R=c+[0,.13,.03]; F=eixo(R,c+[.0,.02,-.0],(1,0,0))@rot('x',tw); L=c+[.03,.09,-.14]
    return b.quadro((-.06,-.475+.008*s2(u*2),0),rx(.28),(.88,(-c[2])*1.2,0),(-.05,0),{'L':(.24,-.14,0,-4),'R':(-.40,.13,-62,6)},{'R':(-.02,0,0),'L':np.linalg.inv(F)@np.r_[L,1.] @np.eye(4)[:, :3]},F,joe=.06,cot={'L':(.9,-.3,0),'R':(-.9,-.3,0)})
def m_carpinteiro(b,u):
    # três marteladas e ajeita
    k=(u*4)%1; bate=u<.75; a=(np.interp(k,[0,.55,.80,.86,1],[.2,1.25,-.12,-.05,.2]) if bate else .2+.25*math.sin(math.pi*(u-.75)*4)); N=A_([.56,1.18,.0]); cb=N+[-.10-.0,.0,.03]; Hh=N+[-.27,-.03,.05]+[-.04*a,.16*max(a,0),.06*a]; F=eixo(Hh,Hh+[math.cos(a),math.sin(a),-.10])
    return b.quadro((0,-.04+.004*s2(u*4),.0),None,(.12,.06,0),(.12,.05),{'L':(.12,-.14,0,-8),'R':(-.12,.14,0,14)},{'R':(.0,0,0),'L':np.linalg.inv(F)@np.r_[N+[-.045,.01,-.05],1.]@np.eye(4)[:,:3]},F,cot={'L':(.8,-.7,-.1),'R':(-.9,-.6,-.4)})
def m_pedreiro(b,u):
    # espalha a massa com a colher, bate e alinha o bloco
    p=key(u,[(0,(.34,.98,.34)),(.14,(.52,1.06,.24)),(.30,(.50,1.03,-.16)),(.40,(.52,1.05,.22)),(.55,(.50,1.12,.05)),(.62,(.50,1.06,.05)),(.68,(.50,1.12,.0)),(.75,(.50,1.06,.0)),(.88,(.34,.98,.36))]); F=eixo(p,p+[.7,-.12,-.35]); L=key(u,[(0,(.50,1.06,-.22)),(.45,(.52,1.06,-.24)),(.55,(.50,1.10,-.12)),(.80,(.50,1.08,-.12))])
    return b.quadro((0,-.05,.02*s2(u)),None,(.26,-.10*p[2]+.06,0),(.30,0),{'L':(.10,-.15,0,-10),'R':(-.10,.15,0,16)},{'R':(0,0,0),'L':np.linalg.inv(F)@np.r_[L,1.]@np.eye(4)[:,:3]},F,cot={'L':(.8,-.8,-.2),'R':(-.8,-.8,-.4)})
def m_prancheta(b,u):
    o=key(u,[(0,(.42,0)),(.42,(.42,0)),(.52,(-.05,.55)),(.72,(-.05,.45)),(.82,(.35,0))]); F=rot('z',.55,(.24,1.10,-.06)); w=key(u,[(0,(.13,.03,.06)),(.12,(.15,.03,-.04)),(.24,(.12,.03,.05)),(.36,(.17,.03,-.03)),(.5,(.10,.05,.14)),(.8,(.10,.05,.14))])
    return b.quadro((.0,-.012,.018*s2(u)),rz(.02*s2(u)),(.05,.05*s2(u,1,.1),0),o,{'L':(.06,-.12,0,-10),'R':(-.06,.13,0,14)},{'L':(.03,-.012,-.07),'R':w},F,cot={'L':(.6,-1,-.2),'R':(-.7,-1,-.2)})
def m_sinal(b,u):
    F=np.eye(4)@rot('z',.02*s2(u)); F[:3,3]=[.26,.02,.27]; m=key(u,[(0,(.30,1.30,-.50)),(.13,(.16,1.62,-.34)),(.26,(.30,1.30,-.50)),(.39,(.16,1.62,-.34)),(.52,(.30,1.28,-.50)),(.66,(.10,.92,-.30)),(.86,(.10,.92,-.30))]); return b.quadro((0,-.012,.02*s2(u)),None,(.02,.10*s2(u,1,.2),0),(.02,.30*s2(u,1,.3)),{'L':(.05,-.13,0,-12),'R':(-.04,.13,0,14)},{'R':(0,1.12,0),'L':m-F[:3,3]},F,cot={'R':(-.8,-1,-.2),'L':(.7,-1,-.1)})
def m_nivel(b,u):
    F=np.eye(4); F[:3,3]=[.36,0,0]; o=key(u,[(0,(.12,0)),(.55,(.12,0)),(.66,(-.12,.25)),(.88,(-.12,.2))]); q=key(u,[(0,(.30,)),(.55,(.30,)),(.66,(.10,)),(.88,(.10,))])[0]; return b.quadro((-.02,-.05,0),None,(q,0,0),o,{'L':(.02,-.20,0,-14),'R':(-.12,.20,0,16)},{'R':(.05,1.47,.07),'L':(-.02,1.36,-.09)},F,cot={'L':(.9,-.7,-.2),'R':(-.9,-.7,-.2)})
def m_sapo(b,u):
    j=abs(math.sin(math.pi*u*8)); F=rot('z',-.03+.03*j,(.62,.075*j,0)); return andar(b,u,.34,.11,maos={'L':(-.60,.965,-.13),'R':(-.60,.965,.13)},fer=F,inc=.20,cot={'L':(.8,-.4,-.6),'R':(-.8,-.4,-.6)})
def m_vibrador(b,u):
    y=.18*(.5-.5*math.cos(2*math.pi*u)); F=rot('z',.05*s2(u),(.42,.02+y,.02)); return b.quadro((.0,-.06+.25*y*.3,0),None,(.34-.5*y,.02,0),(.25,0),{'L':(.16,-.14,0,-8),'R':(-.16,.15,0,18)},{'R':(0,1.02,0),'L':(.0,.80,0)},F,cot={'L':(.9,-.5,-.2),'R':(-.9,-.4,-.4)})
def m_regua(b,u):
    x=.50+.04*s2(u); z=.10*s2(u*2); F=np.eye(4); F[:3,3]=[x,.01,z]; return b.quadro((-.24,-.33,0),rx(.85),(.85,z*.6,0),(-.45,0),{'L':(.10,-.19,0,-10),'R':(-.12,.20,0,12)},{'L':(-.0,.12,-.24),'R':(0,.12,.24)},F,joe=.2,cot={'L':(.9,-.3,-.2),'R':(-.9,-.3,-.2)})
def m_varre(b,u):
    k=key(u,[(0,(0,)),(.42,(1,)),(.55,(1,)),(1.0,(0,))])[0]; le=.10*math.sin(math.pi*min(1,max(0,(u-.55)/.45))); p=np.array([.62+.42*k,.012+le,.34-.62*k]); h=np.array([.14+.10*k,1.24,.10-.04*k]); d=un(p-h); h=p-d*1.52; F=eixo(h,p,(0,0,1) if abs(d[1])>.99 else (0,1,0))
    return b.quadro((.02+.03*k,-.03,.02-.03*k),ry(.10-.22*k),(.24+.06*k,.05-.18*k,0),(.18,.05-.1*k),{'L':(.16,-.13,0,-8),'R':(-.12,.14,0,16)},{'R':(.06,0,0),'L':(.50,0,0)},F,cot={'L':(.9,-.6,-.2),'R':(-.9,-.3,-.4)})
def m_bloco(b,u): F=rot('z',.02*s2(u,2),(.40,1.00+.01*math.cos(4*math.pi*u),0)); return andar(b,u,1.05,maos={'L':(-.02,-.02,-.205),'R':(-.02,-.02,.205)},fer=F,inc=-.03,cot={'L':(.6,-.7,-.7),'R':(-.6,-.7,-.7)})
# nome: (função, quadros, segundos ou metros por ciclo (negativo = anda), ferramenta)
MOV=dict(espera=(m_espera,10,4.6,'carrinhoc'),varre=(m_varre,20,2.2,'vassoura'),anda=(m_anda,20,-1.30,None),tabua=(m_tabua,20,-1.15,'tabua'),carrinho=(m_carrinho,20,-1.10,'carrinho'),bloco=(m_bloco,20,-1.05,'bloco'),sapo=(m_sapo,32,-.34,'sapo'),pa=(m_pa,24,3.0,'pa'),armador=(m_armador,40,4.4,'torques'),carpinteiro=(m_carpinteiro,40,3.0,'martelo'),pedreiro=(m_pedreiro,24,5.5,'colher'),prancheta=(m_prancheta,24,8.,'prancheta'),sinal=(m_sinal,24,5.,'pare'),nivel=(m_nivel,16,7.,'nivel'),vibrador=(m_vibrador,16,2.6,'vibrador'),regua=(m_regua,16,2.0,'regua'))
def assa(b,nomes=None):
    """-> linhas (k,NB,12), dicionário nome: [primeira linha, quadros, ciclo, ferramenta]"""
    L=[];D={}
    for n in(nomes or MOV):
        f,q,c,fe=MOV[n]; D[n]=[len(L),q,c,fe]; pior=0; mn=9
        for i in range(q): M=f(b,i/q); pior=max(pior,*[v for v in b.ex.values()]); y=b.pele(M)[:,1].min(); mn=min(mn,y); L.append(M[:,:3,:].reshape(NB,12))
        L.append(L[D[n][0]]); print('mov',n,'folga ik %.3f'%pior,'ponto mais baixo %.3f'%mn)
    return np.array(L),D
def operario(q): return Boneco('h','outfit_male_casualsuit02','shoes_shoes06','hair_short02',(620,760,620,760,300,10),560,1.73,1) if q==0 else Boneco('h','outfit_male_casualsuit02','shoes_shoes06','hair_short02',(110,150,130,170,60,10),70,1.73,2)
def pedestre(t,q): a=((420,520,420,460,180,320),260) if q==0 else ((90,120,110,120,40,70),50); return Boneco('h','outfit_male_casualsuit02','shoes_shoes06','hair_short02',a[0],a[1],1.72,0) if t=='h' else Boneco('m','outfit_female_casualsuit01','shoes_shoes02','hair_ponytail01',a[0],a[1],1.62,0)
