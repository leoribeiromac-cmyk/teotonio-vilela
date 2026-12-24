# pessoas (malha e ossos do MakeHuman, CC0) vestidas, em poses de obra
import numpy as np,gzip,json,struct,math,trimesh,fast_simplification as fs
import os; A=os.environ.get('ARA3D_DATA','npm/package/assets').rstrip('/')+'/'   # os dados do ara3d-data, fora do repositório
DT=dict(Uint32Array=np.uint32,Uint8Array=np.uint8,Float32Array=np.float32,Uint16Array=np.uint16)
def le(f):
    b=gzip.decompress(open(A+f,'rb').read()); n=struct.unpack('<I',b[4:8])[0]; j=json.loads(b[8:8+n]); d=b[8+n:]; return j['meta'],{a['name']:np.frombuffer(d,DT[a['type']],a['length'],a['offset']) for a in j['arrays']}
BM,B=le('base.pack'); TM,TG=le('targets.pack')
def alvo(n):
    o,k,s=TM['targets'][n]; i=TG['idx'][o:o+k].astype(int); v=[(TG[a+'lo'][o:o+k].astype(np.int32)|(TG[a+'hi'][o:o+k].astype(np.int32)<<8)).astype(np.int16)*s for a in 'xyz']; return i,np.c_[tuple(v)]

from scipy.spatial import cKDTree
import cv2
BN=[b['name'] for b in BM['bones']]; BI={n:i for i,n in enumerate(BN)}; PAI=[BI.get(b['parent'],-1) for b in BM['bones']]
def tri4(fv,fs_=None):
    o=[];k=0
    if fs_ is None: q=fv.reshape(-1,4); a=q[:,[0,1,2]]; b=q[:,[0,2,3]]; m=q[:,2]!=q[:,3]; return np.r_[a,b[m]],np.r_[np.arange(len(q)),np.arange(len(q))[m]]
def corpo(tipo):
    P=B['positions'].reshape(-1,3).astype(float).copy()
    L=dict(h=[('macrodetails/caucasian-male-young',.4),('macrodetails/african-male-young',.6),('macrodetails/universal-male-young-averagemuscle-averageweight',1),('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions',.5)],
           m=[('macrodetails/caucasian-female-young',.5),('macrodetails/african-female-young',.5),('macrodetails/universal-female-young-averagemuscle-averageweight',1)])[tipo]
    for n,w in L: i,v=alvo(n); np.add.at(P,i,v*w)
    return P
W=np.zeros((len(B['wOff'])-1,len(BN)),np.float32)
for i in range(len(W)): a,b=B['wOff'][i],B['wOff'][i+1]; W[i,B['wBone'][a:b]]=B['wVal'][a:b]
W/=np.maximum(W.sum(1,keepdims=True),1e-6)
def prox(f,P):
    m,p=le('proxies/%s.pack'%f); r=p['refs'].reshape(-1,3).astype(int); w=p['weights'].reshape(-1,3); o=p['offsets'].reshape(-1,3).copy()
    for a,(i,j,d) in enumerate(m['scale']): o[:,a]*=abs(P[i,a]-P[j,a])/d
    V=(P[r]*w[:,:,None]).sum(1)+o; w2=np.clip(w,0,None); w2=w2/np.maximum(w2.sum(1,keepdims=True),1e-6); Wt=(W[r]*w2[:,:,None]).sum(1); F,q=tri4(p['faceVerts'].astype(int)); FU,_=tri4(p['faceUVs'].astype(int)); return V,F,FU,p['uvs'].reshape(-1,2),Wt,p['deleteVerts'].astype(int)
def al(a,b):
    a=a/np.linalg.norm(a); b=np.asarray(b,float); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b
    if c<-.999: u=np.cross(a,[1,0,0]); u/=np.linalg.norm(u); return 2*np.outer(u,u)-np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def rx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
class Pessoa:
    """partes simplificadas em repouso; regioes: 0 pele 1 tronco 2 manga 3 calca 4 sapato 5 cabelo"""
    def __init__(s,sexo,roupa,sapato,cabelo,alvo_=(420,150,420,150,150,110),alt=1.72):
        P=corpo(sexo); s.J={n:(P[BM['joints'][b['head']]].mean(0),P[BM['joints'][b['tail']]].mean(0)) for n,b in zip(BN,BM['bones'])}
        pr=[]; de=set(); V,F,FU,uv,Wt,dv=prox(roupa,P); de|=set(dv.tolist()); u=uv[FU].mean(1); x,y=u[:,0],1-u[:,1]
        im=cv2.imread(A+'textures/%s.jpg'%roupa)[:,:,::-1].astype(float)/255; h=im.shape[0]; lum=lambda U:cv2.blur(im,(9,9))[np.clip(((1-U[:,1])*h).astype(int),0,h-1),np.clip((U[:,0]*h).astype(int),0,h-1)].mean(1)
        cal=(y>.415)&(x<.80); cal=cal if sexo=='h' else (y>.43)&(x<.76); man=(~cal)&((x>.70) if sexo=='h' else (x>.72)&(y>.5)); reg=np.where(cal,3,np.where(man,2,1)); 
        for r in(1,2,3): pr.append((r,V,F[reg==r],Wt,None))
        s.jeans=(V[F[reg==3]].mean(1),lum(uv[FU[reg==3]].mean(1)))
        V,F,_,_,Wt,dv=prox(sapato,P); de|=set(dv.tolist()); pr.append((4,V,F,Wt,None))
        V,F,_,_,Wt,dv=prox(cabelo,P); pr.append((5,V,F,Wt,None))
        q=B['faceVerts'].reshape(-1,4).astype(int); q=q[(q<13380).all(1)]; dm=np.ones(len(P),bool); dm[list(de)]=False; ok=dm[q].any(1); F,_=tri4(q[ok].reshape(-1)); pr.append((0,P,F,W,None))
        s.V=[];s.F=[];s.W=[];s.R=[];o=0
        for r,V,F,Wt,_ in pr:
            m=trimesh.Trimesh(V,F,process=False); u,i=np.unique(F,return_inverse=True); v=V[u]; f=i.reshape(-1,3); w=Wt[u]; k=alvo_[r] if r else None
            if r==0:
                # maos e cabeca separadas
                cy=v[f].mean(1)[:,1]; hd=v[f].mean(1)[:,1]>s.J['neck01'][0][1]-.35; grp=[(hd,alvo_[0]),(~hd,150)]
            else: grp=[(np.ones(len(f),bool),k)]
            for g,k in grp:
                if not g.any(): continue
                uu,ii=np.unique(f[g],return_inverse=True); vv=v[uu]; ff=ii.reshape(-1,3); 
                if len(ff)>k: v2,f2=fs.simplify(vv.astype(np.float32),ff.astype(np.int32),target_count=k,agg=9)
                else: v2,f2=vv,ff
                v2=np.asarray(v2,float); _,n=cKDTree(vv).query(v2); s.V.append(v2); s.F.append(np.asarray(f2)+o); s.W.append(w[uu][n]); s.R.append(np.full(len(f2),r)); o+=len(v2)
        s.V=np.concatenate(s.V);s.F=np.concatenate(s.F);s.W=np.concatenate(s.W);s.R=np.concatenate(s.R); s.y0=s.V[:,1].min(); s.H=s.V[:,1].max()-s.y0; s.e=alt/s.H
        t=cKDTree(s.jeans[0]); s.lum=np.ones(len(s.F)); q=s.R==3; _,n=t.query(s.V[s.F[q]].mean(1),k=4); s.lum[q]=s.jeans[1][n].mean(1); s.lum[q]/=s.lum[q].mean()
    def pose(s,d):
        """d: direcoes por osso (mundo) ou matrizes locais 'R:osso'"""
        G=[None]*len(BN); R=[None]*len(BN); ordem=[]; vis=set()
        def go(i):
            if G[i] is not None: return
            p=PAI[i]
            if p>=0: go(p); Rp,Tp=R[p],G[p]
            else: Rp,Tp=np.eye(3),np.zeros(3)
            n=BN[i]; h,t=s.J[n]; Ri=Rp
            if n in d: Ri=al(Rp@(fim(n)-h),d[n])@Rp
            if 'R:'+n in d: Ri=Rp@d['R:'+n]
            H=Rp@h+Tp; R[i]=Ri; G[i]=H-Ri@h
        def fim(n):
            ex=dict(upperarm01='lowerarm01',lowerarm01='wrist',upperleg01='lowerleg01',lowerleg01='foot'); b,l=(n.split('.')+[''])[:2]; return s.J[ex[b]+'.'+l][0] if b in ex else s.J[n][1]
        for i in range(len(BN)): go(i)
        V=np.zeros_like(s.V)
        for i in range(len(BN)):
            w=s.W[:,i]; q=w>1e-4
            if q.any(): V[q]+=w[q,None]*(s.V[q]@R[i].T+G[i])
        ws=s.W.sum(1,keepdims=True); V/=ws; s.G,s.Rm=G,R; pt=lambda n,k=0:(R[BI[n]]@s.J[n][k]+G[BI[n]]); mao={l:pt('wrist.'+l,1) for l in 'LR'}; pe=min(V[s.F[s.R==4].ravel(),1].min(),1e9); f=lambda q:np.stack([(q[...,2])*s.e,(q[...,1]-pe)*s.e,-(q[...,0])*s.e],-1)
        s.f=f; s.preso=lambda n,q:f(np.asarray(q,float)@R[BI[n]].T+G[BI[n]]); s.jun=lambda n,k=0:pt(n,k); return f(V),{k:f(v) for k,v in mao.items()},f(pt('head',0)),f

def ik(p,d,lado,alvo,polo,perna=False):
    """direcoes dos dois ossos para levar o punho (ou o tornozelo) ao alvo, em unidades do repouso, relativo ao ombro"""
    a,b,c=('upperleg01.','lowerleg01.','foot.') if perna else('upperarm01.','lowerarm01.','wrist.'); p.pose(d); S=p.jun(a+lado); T=S+np.asarray(alvo,float); l1=np.linalg.norm(p.J[b+lado][0]-p.J[a+lado][0]); l2=np.linalg.norm(p.J[c+lado][0]-p.J[b+lado][0]); v=T-S; L=min(np.linalg.norm(v),(l1+l2)*.995); v=v/np.linalg.norm(v); h=(l1*l1-l2*l2+L*L)/(2*L); r=math.sqrt(max(l1*l1-h*h,0)); q=np.asarray(polo,float); q=q-v*(q@v); q/=np.linalg.norm(q); E=S+v*h+q*r; d=dict(d); d[a+lado]=E-S; d[b+lado]=S+v*L-E; return d
def andar(s_,br=1.): s=s_; return {'upperarm01.L':(.14,-1,-.45*s*br),'lowerarm01.L':(.02,-1,.25-.35*s*br),'upperarm01.R':(-.14,-1,.45*s*br),'lowerarm01.R':(-.02,-1,.25+.35*s*br),'upperleg01.L':(.02,-1,.42*s),'lowerleg01.L':(0,-1,-.12+.25*min(s,0)+.15*s),'upperleg01.R':(-.02,-1,-.42*s),'lowerleg01.R':(0,-1,-.12+.25*min(-s,0)-.15*s)}
def maos(p,d,L,R,pl=(.6,-.6,-.4),pr=(-.6,-.6,-.4)):
    d=ik(p,d,'L',L,pl); return ik(p,d,'R',R,pr)
def poses(p):
    P={}; pe={'upperleg01.L':(.10,-1,.10),'lowerleg01.L':(.02,-1,-.06),'upperleg01.R':(-.12,-1,-.04),'lowerleg01.R':(-.02,-1,-.10)}
    par=lambda a,b,c:{'upperleg01.L':a,'lowerleg01.L':b,'upperleg01.R':(-a[0],a[1],a[2]) if c is None else c[0],'lowerleg01.R':(-b[0],b[1],b[2]) if c is None else c[1]}
    # pa
    d=par((.22,-1,.62),(.05,-1,-.28),((-.25,-1,-.15),(-.05,-1,-.40)))
    A=dict(d,**{'R:spine05':rx(.38),'R:spine03':rx(.30),'R:neck01':rx(.15)}); A=maos(p,A,(-1.6,-2.9,2.6),(.2,-1.7,1.6)); Bb=dict(d,**{'R:spine05':rx(.22),'R:spine03':rx(.20)@ry(.35),'R:neck01':rx(.1)}); Bb=maos(p,Bb,(-1.5,-2.3,2.9),(.3,-1.9,1.4)); P['pa']=(A,Bb)
    # agachado, amarrando
    d=par((.45,-.10,1),(-.05,-1,-.42),((-.50,-.35,1),(.05,-1,-.75))); A=dict(d,**{'R:spine05':rx(.35),'R:spine03':rx(.30),'R:neck01':rx(.25)}); P['agacha']=(maos(p,A,(-1.1,-3.1,2.3),(1.1,-3.2,2.2)),maos(p,A,(-1.3,-2.8,2.5),(1.3,-3.3,2.1)))
    # parede
    A=dict(pe,**{'R:spine05':rx(.06),'R:neck01':rx(-.05)}); P['parede']=(maos(p,A,(-.5,-.9,3.4),(.4,-.3,3.4)),maos(p,A,(-.6,.6,3.3),(.4,1.1,3.0)))
    # prancheta
    A=dict(pe,**{'R:neck01':rx(.38)}); P['prancheta']=(maos(p,A,(-1.2,-2.0,2.3),(1.0,-1.6,2.3)),maos(p,dict(pe,**{'R:neck01':rx(-.02)@ry(.5)}),(-1.2,-2.0,2.3),(1.0,-1.8,2.2)))
    # sinaleiro
    A=dict(pe); P['sinal']=(maos(p,A,(.5,-4.0,.6),(-1.0,2.6,2.2)),maos(p,A,(.5,-4.0,.6),(-2.6,1.2,2.6)))
    # andando, carregando tabua no ombro
    P['anda']=(andar(1),andar(-1)); q=lambda s:maos(p,andar(s),(.4,-3.6,-1.2*s),(.35,1.3,1.6),pr=(-.5,-1,.3)); P['tabua']=(q(1),q(-1))
    q=lambda s:maos(p,dict(andar(s),**{'R:spine05':rx(.12)}),(.6,-4.1,1.2),(-.6,-4.1,1.2),pl=(.5,-.2,-.8),pr=(-.5,-.2,-.8)); P['carrinho']=(q(1),q(-1))
    return P
def sentado(p,moto=True,fase=0.):
    if moto: d={'upperleg01.L':(.42,-.42,1),'lowerleg01.L':(-.12,-1,-.52),'upperleg01.R':(-.42,-.42,1),'lowerleg01.R':(.12,-1,-.52),'R:spine05':rx(.16),'R:spine03':rx(.12)}; return maos(p,d,(.9,-2.2,3.3),(-.9,-2.2,3.3),pl=(1,-.4,-.2),pr=(-1,-.4,-.2))
    d={'R:spine05':rx(.34),'R:spine03':rx(.18),'R:neck01':rx(-.25)}
    for l,f in(('L',fase),('R',fase+math.pi)): d=ik(p,d,l,(-.35 if l=='L' else .35,-6.1+1.55*math.sin(f),1.3+1.55*math.cos(f)),(0,.2,1),True)
    return maos(p,d,(.5,-2.6,3.6),(-.5,-2.6,3.6),pl=(1,-.6,-.2),pr=(-1,-.6,-.2))
def capacete(moto=False):
    """casca em unidades do repouso, presa ao osso da cabeca"""
    T=[];n,m=14,5; c=np.array([0,7.62 if not moto else 7.45,.42]); r=np.array([.90,.98,1.12]) if not moto else np.array([1.02,1.12,1.25]); lo=0. if not moto else -.62; th=np.linspace(lo,math.pi/2,m+1 if not moto else m+3); q=lambda i,a:c+r*np.array([math.cos(th[i])*math.sin(a),math.sin(th[i]),math.cos(th[i])*math.cos(a)])
    for i in range(len(th)-1):
        for j in range(n): a,b=2*math.pi*j/n,2*math.pi*(j+1)/n; T+=[[q(i,a),q(i,b),q(i+1,b)],[q(i,a),q(i+1,b),q(i+1,a)]]
    if not moto:
        for j in range(n):
            a,b=2*math.pi*j/n,2*math.pi*(j+1)/n; w=lambda t:1.10+.20*max(0,math.cos(t))**3; o=lambda t:c+r*np.array([math.sin(t),0,math.cos(t)])*w(t)-[0,.07,0]; T+=[[q(0,a),o(a),o(b)],[q(0,a),o(b),q(0,b)],[o(a),q(0,a)-[0,.12,0],q(0,b)-[0,.12,0]],[o(a),q(0,b)-[0,.12,0],o(b)]]
    T=np.array(T); return T[np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)>1e-6]
