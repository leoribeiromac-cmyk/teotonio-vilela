# ônibus articulado, caminhão basculante, betoneira e escavadeira. Frente em +x, y para cima, z+ = direita do veículo
import numpy as np,math
from pecas import *
from carros import laco,sub,roda,fe
G90=math.pi/2
class Casca:
    """corpo por laços de altura inteira (ônibus e cabine de caminhão); painel do lado direito e do esquerdo separados"""
    def __init__(s,L,W,y0,y1,df,dr,hw,Lf=.42,nf=5.,Lr=.42,nr=5.,co=.12,x0=0.):
        s.L,s.W,s.y0,s.y1,s.co,s.x0=L,W/2,y0,y1,co,x0; s.df,s.dr,s.hw=[pchip(*zip(*q)) for q in(df,dr,hw)]; s.a=(Lf,nf,Lr,nr); s.SS=np.linspace(0,3,1501); P=s.corpo(s.SS,np.full(1501,.4)); s.sc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; s.Cc=s.sc[-1]; s.Hc=y1-y0
    def corpo(s,S,v):
        S,v=np.broadcast_arrays(A_(S),A_(v)); Lf,nf,Lr,nr=s.a; d,z=laco(S,s.df(v),Lf,nf,s.dr(v),Lr,nr,s.W*s.hw(v),s.L,0.); return np.stack([s.x0-d,s.y0+(s.y1-s.y0)*v,z],-1)
    def pv(s,S,v): return np.stack([np.interp(S,s.SS,s.sc),A_(v)*s.Hc],-1)
    # em metros: lado(d,y), frente(z,y), tras(z,y)
    def _s(s,d): q=s.corpo(s.SS,np.full(1501,.4)); return np.interp(s.x0-d,q[::-1,0],s.SS[::-1])
    def lado(s,d,y): return [float(np.interp(s._s(d),s.SS,s.sc)),y-s.y0]
    def frente(s,z,y): q=s.corpo(s.SS[:501],np.full(501,.4)); return [float(np.interp(np.interp(z,q[:,2],s.SS[:501]),s.SS,s.sc)),y-s.y0]
    def tras(s,z,y): q=s.corpo(s.SS[1000:],np.full(501,.4)); return [float(np.interp(np.interp(z,q[::-1,2],s.SS[1000:][::-1]),s.SS,s.sc)),y-s.y0]
    def malha(s,g,at,nome,Sl,V,q=0,arcos=(),frente=True,tras=True,teto='#e9ebea',osso=0,mat='lataria',ambos=False,cu=None):
        Sf=([0,.2,.4,.55,.68,.78,.86,.93,1.],[0,.5,.75,.9,1.],[0,.7,1.])[q] if frente else [1.]; St=([2.,2.07,2.14,2.22,2.32,2.45,2.6,2.8,3.],[2.,2.1,2.25,2.5,3.],[2.,2.3,3.])[q] if tras else [2.]; S=np.r_[Sf,np.linspace(1,2,Sl)[1:-1],St]; V=A_(V); SS,VV=np.meshgrid(S,V,indexing='ij'); P=s.corpo(SS,VV); e=2e-3; n=un(np.cross(s.corpo(np.minimum(SS+e,3),VV)-s.corpo(np.maximum(SS-e,0),VV),s.corpo(SS,np.minimum(VV+e,1))-s.corpo(SS,np.maximum(VV-e,0)))); c=P-np.array([s.x0-s.L/2,0,0]); N=n*np.sign((n*c*[1,0,1]).sum(-1,keepdims=True)+1e-9)
        tt=A_(([1,.93,.8,.5,0,-.5,-.8,-.93,-1],[1,.85,0,-.85,-1],[1,0,-1])[q]); pe=P[:,-1]; Q=np.array([[[p[0],p[1]+s.co*(1-abs(t)**2.4),p[2]*t] for t in tt] for p in pe]); nq=un(np.cross(np.gradient(Q,axis=0),np.gradient(Q,axis=1))); nq*=np.sign(nq[...,1:2]+1e-9); w=np.abs(Q[:,0,2]-Q[:,-1,2])<.2; nq[w]=[0,1,0]; m=un(nq[:,0]+N[:,-1]); nq[:,0]=m; nq[:,-1]=m*[1,1,-1]; N[:,-1]=m; g.grade(Q,nq,'brilho',teto,None,osso)
        i,j=np.meshgrid(np.arange(len(S)-1),np.arange(len(V)-1),indexing='ij'); a=(i*len(V)+j).ravel(); ix=np.c_[a,a+len(V),a+len(V)+1,a,a+len(V)+1,a+1].reshape(-1,3)
        for sg,nm in((1,nome+'_r'),(-1,nome+('_r' if ambos else '_l'))):
            UV=at.uv(nm,*np.moveaxis(s.pv(SS,VV),-1,0)); X=np.concatenate([P*[1,1,sg],N*[1,1,sg],UV],-1).reshape(-1,8)[ix]
            for xx,r in arcos:
                na=(18,10,7)[q]; an=np.linspace(0,2*math.pi,na*2+1)[:-1]; k=(X[:,:,2]*sg).min(1)>s.W*.6; X=np.concatenate([X[~k],fora_de(X[k],np.c_[xx+r*np.cos(an),r-.06+r*np.sin(an)])]); an=np.linspace(-.25,math.pi+.25,na+1); ed=np.c_[xx+r*np.cos(an),r-.06+r*np.sin(an)]; ed[:,1]=np.maximum(ed[:,1],s.y0); bo=np.c_[ed,np.full(na+1,s.W*sg)]; de=np.c_[ed,np.full(na+1,(s.W-.55)*sg)]; ne=np.c_[-np.cos(an),-np.sin(an),0*an]; g.grade([bo,de],[ne,ne],'metal','#0c0c0d',None,osso); q==2 or g.tri([[[xx,r,(s.W-.55)*sg],de[t],de[t+1]] for t in range(na)],np.tile([0,0,sg],(na,3,1)),'metal','#070708',None,osso)
            g.tri(X[:,:,:3],X[:,:,3:6],mat,'#ffffff',X[:,:,6:],osso)
class Esp(Tela):
    """painel do lado direito: desenhado espelhado para o letreiro sair certo"""
    def _p(s,P): return [((s.w-float(x))*s.kx,(s.h-float(y))*s.ky) for x,y in P]
    def pronto(s): from PIL import ImageOps; s.rgb,s.al=ImageOps.mirror(s.rgb),ImageOps.mirror(s.al); return super().pronto()
AZ=(38,132,190); BR=(233,235,234)
def on_casca(parte):
    if parte=='F': return Casca(11.2,2.55,.30,2.96,[(0,.10),(.08,.03),(.25,0),(.45,.0),(.8,.05),(1,.12)],[(0,0),(1,0)],[(0,.985),(.1,1),(.85,1),(.95,.985),(1,.955)],.40,5.5,.02,30.,.13,5.6)
    return Casca(7.7,2.55,.30,2.96,[(0,0),(1,0)],[(0,.08),(.1,.02),(.3,0),(.7,.0),(1,.07)],[(0,.985),(.1,1),(.85,1),(.95,.985),(1,.955)],.02,30.,.34,5.5,.13,3.6)
def on_pinta(at,ppm=92):
    for parte in 'FT':
        c=on_casca(parte)
        for ld,cl in(('r',Esp),('l',Tela)):
            t=at.poe(cl('on%s_%s'%(parte,ld),c.Cc,c.Hc,ppm,BR,TI)); L=c.L; P=lambda *q:[c.lado(d,y) for d,y in q]; R=lambda d0,y0,d1,y1,cor,a=FO,r=0.:t.ret(*c.lado(d0,y0),*c.lado(d1,y1),cor,a,r); VD=(16,20,23); K=(11,12,13); rg=np.random.default_rng(3 if parte=='F' else 5)
            a,b=(.30,L) if parte=='F' else (0,L-.20)
            # saia: branco com blocos azuis, friso escuro e emendas das tampas
            t.ret(0,0,c.Cc,.10,(40,43,46)); 
            for d0,d1 in(((3.45,5.0),(6.4,7.8),(9.15,11.2)) if parte=='F' else ((0,2.75),(6.1,7.7))): R(d0,.42,d1,1.12,AZ,TI)
            for d in np.arange(.45,L,.92): t.lin(P((d,.42),(d,1.06)),.010,(120,124,127),TI)
            t.lin(P((a,1.12),(b,1.12)),.018,(70,74,78)); t.lin(P((a,.78),(b,.78)),.008,(150,154,156),TI); R(a,2.74,b,2.80,AZ,TI); t.grad(0,0,c.Cc,.55,(.80,.76,.70),(1,1,1))
            # vidros: faixa contínua, passageiros e balaústres por trás
            w0,w1=(1.95 if ld=='r' else .62,L-.12) if parte=='F' else (.12,L-.55); R(w0,1.24,w1,2.66,K,VI,.06); n=int(round((w1-w0)/1.36)); dw=(w1-w0)/n
            for i in range(n):
                x0,x1=w0+i*dw+.035,w0+(i+1)*dw-.035; R(x0,1.28,x1,2.62,VD,VI,.05); 
                for x in(x0+.30,x0+.92): 
                    if x<x1-.2: R(x-.16,1.28,x+.14,1.66,(28,44,60),VI,.05); rg.random()<.62 and (t.eli(*c.lado(x-.02,1.80),.085,.115,(46,36,30) if rg.random()<.6 else (70,54,46),VI),R(x-.19,1.28,x+.15,1.68,[(44,48,60),(64,40,40),(52,56,50),(80,80,78)][int(rg.integers(4))],VI,.06))
                t.lin(P((x0+.62,1.28),(x0+.62,2.62)),.022,(150,120,24),VI); t.lin(P((x0,2.42),(x1,2.42)),.018,(140,112,22),VI); t.lin(P((x0,2.24),(x1,2.24)),.016,(30,33,36),FO)
            # portas do lado da calçada
            if ld=='r':
                for d0,d1 in(((.50,1.72),(4.92,6.28),(9.62,10.98)) if parte=='F' else ((2.92,4.28),)):
                    R(d0-.05,.36,d1+.05,2.70,(26,28,30)); m=(d0+d1)/2
                    for u,v in((d0+.03,m-.025),(m+.025,d1-.03)): R(u,.42,v,2.62,(58,62,65)); R(u+.05,.52,v-.05,2.55,(22,27,31),VI,.05); R(u+.05,.52,v-.05,.95,(30,34,37),VI,.04); t.lin(P((u+.13,1.0),(u+.13,1.9)),.025,(170,136,28),VI)
                    t.lin(P((d0-.05,2.74),(d1+.05,2.74)),.03,(210,150,30) ,FO)
            else:
                if parte=='F': R(.55,1.02,1.25,2.60,K,VI,.05); R(.60,1.08,1.20,2.55,VD,VI,.05)
                t.texto(*c.lado(L*.5,.96),'ACESSÍVEL',.09,(60,72,84))
            if parte=='F':
                F=lambda *q:[c.frente(z,y) for z,y in q]
                t.pol(F((0,.42),(1.02,.42),(1.06,.60),(1.10,1.16),(0,1.16)),AZ,TI); t.pol(F((0,.34),(1.10,.34),(1.10,.50),(0,.50)),(46,49,52)); t.pol(F((0,1.16),(1.10,1.16),(1.13,2.90),(0,2.90)),K,VI); t.pol(F((0,1.22),(1.04,1.24),(1.07,2.42),(0,2.42)),(23,29,33),VI); t.pol(F((0,1.22),(1.04,1.24),(1.04,1.42),(0,1.46)),(14,15,16),VI); t.lin(F((0,1.22),(0,2.42)),.014,(10,10,11),FO)
                if ld=='l': t.eli(*c.frente(.62,1.72),.10,.13,(70,52,42),VI); t.pol(F((.42,1.24),(.84,1.24),(.80,1.60),(.46,1.60)),(86,112,142),VI); t.lin(F((.44,1.42),(.80,1.42)),.03,(20,20,21),VI)
                t.pol(F((0,2.50),(.98,2.50),(.98,2.84),(0,2.84)),(8,8,9),VI)
                w=c.frente(.98,2.7)[0]; tx='CENTRO'; im_=.15; t.texto(0,2.67-c.y0,tx,im_,(255,168,32),VI)
                for z,y,rx in((.93,.80,.105),(.70,.80,.095)): t.eli(*c.frente(z,y),rx+.02,.12,(34,37,40),VI); t.eli(*c.frente(z,y),rx*.86,.092,(222,228,232),VI); t.eli(*c.frente(z,y),rx*.45,.05,(250,252,255),VI)
                t.eli(*c.frente(1.04,.98),.03,.05,(226,140,40),VI); t.pol(F((0,.66),(.44,.66),(.44,.92),(0,.92)),(24,26,28)); [t.lin(F((0,y),(.44,y)),.012,(60,64,68)) for y in(.72,.79,.86)]; t.pol(F((0,.52),(.21,.52),(.21,.62),(0,.62)),(196,60,50))
                for z in(.12,.62): t.lin(F((z,1.26),(z+.34,1.75)),.018,(12,12,13),FO)
            else:
                F=lambda *q:[c.tras(z,y) for z,y in q]; t.pol(F((0,.40),(1.24,.40),(1.24,1.30),(0,1.30)),AZ,TI); t.pol(F((0,.32),(1.24,.32),(1.24,.48),(0,.48)),(44,47,50)); t.pol(F((0,1.66),(.92,1.66),(.94,2.50),(0,2.50)),K,VI); t.pol(F((0,.60),(.80,.60),(.80,1.20),(0,1.20)),(30,96,140),TI); [t.lin(F((0,y),(.78,y)),.020,(20,40,56)) for y in np.arange(.66,1.18,.075)]
                for y,cr in((1.42,(196,22,18)),(1.22,(226,132,30)),(1.02,(196,22,18)),(.84,(232,232,226))): t.eli(*c.tras(1.08,y),.075,.075,(30,30,31),VI); t.eli(*c.tras(1.08,y),.064,.064,cr,VI)
                t.pol(F((0,1.40),(.22,1.40),(.22,1.52),(0,1.52)),(196,60,50)); t.pol(F((0,2.56),(.60,2.56),(.60,2.80),(0,2.80)),(8,8,9),VI); None
def onibus(parte,at,q=0):
    c=on_casca(parte); g=P3(); W=c.W; ax=(3.0,-2.9) if parte=='F' else (-1.6,); c.malha(g,at,'on'+parte,(10,5,3)[q],([0,.04,.09,.2,.5,.8,.90,.95,.98,1.],[0,.1,.5,.9,1.],[0,.5,1.])[q],q,[(x,.60) for x in ax],parte=='F',parte=='T','#dfe2e2')
    x0,x1=(-5.6,5.6) if parte=='F' else (-4.1,3.6)
    for x in ax:
        for s in(1,-1): roda(g,at,x,s*(W-.16),.49,.29,'pesada',q,x<0)
    g.quad([x0+.3,.33,W-.1],[x1-.3,.33,W-.1],[x1-.3,.33,-W+.1],[x0+.3,.33,-W+.1],'metal','#0b0b0c',dois=True)
    # ar-condicionado, escotilhas e sanfona
    a0,a1=(-1.4,1.3) if parte=='F' else (-2.6,-.2); g.caixa([a0,3.02,-.86],[a1,3.34,.86],'brilho','#d9dcdc',.10 if q<2 else 0)
    if q==0: [g.caixa([x-.35,3.05,-.35],[x+.35,3.14,.35],'metal','#b9bdbd',.03) for x in((3.6,-3.9) if parte=='F' else (1.8,))]; [g.caixa([a0+.35+i*.62,3.34,-.55],[a0+.80+i*.62,3.365,.55],'metal','#50565a',.01) for i in range(3)]
    xs=x0 if parte=='F' else x1; dr=-1 if parte=='F' else 1; n=(6,3,1)[q]; yb=[(.42,-1.18),(2.80,-1.18),(3.0,-1.02),(3.0,1.02),(2.80,1.18),(.42,1.18)]
    for i in range(n):
        for a,b,k0,k1,cr in((i/n,(i+.5)/n,.94,1.,'#2b2e30'),((i+.5)/n,(i+1)/n,1.,.94,'#3c4043')):
            for (y0_,z0_),(y1_,z1_) in zip(yb[:-1],yb[1:]): X=lambda u:xs+dr*u*.44; k=lambda y,z,f:[.42+(y-.42)*(f*.5+.5),z*f]; g.quad([X(a),*k(y0_,z0_,k0)],[X(b),*k(y0_,z0_,k1)],[X(b),*k(y1_,z1_,k1)],[X(a),*k(y1_,z1_,k0)],'metal',cr,dois=True)
    g.quad([xs+dr*.02,.42,-1.15],[xs+dr*.02,.42,1.15],[xs+dr*.02,2.95,1.15],[xs+dr*.02,2.95,-1.15],'metal','#17191a',dois=True)
    if parte=='F' and q<2:
        for s in(1,-1): g.tubo([[5.48,2.60,s*1.18],[5.86,2.66,s*1.30],[5.92,2.45,s*1.36]],.022,'metal','#1b1d1f',5); g.caixa([5.84,1.82,s*1.26],[5.96,2.44,s*1.48],'metal','#1b1d1f',.03); g.quad([5.835,1.88,s*1.29],[5.835,1.88,s*1.45],[5.835,2.38,s*1.45],[5.835,2.38,s*1.29],'brilho','#5d6a72',dois=True)
    return g
# ---------- caminhões
def cb_casca(): return Casca(2.02,2.42,.62,2.74,[(0,.06),(.06,.02),(.2,0),(.42,.02),(.55,.06),(1,.30)],[(0,0),(1,.02)],[(0,.985),(.08,1),(.5,1),(.9,.955),(1,.90)],.34,5.,.10,8.,.09,4.12)
def cb_pinta(at,ppm=150):
    c=cb_casca(); t=at.poe(Tela('cab_r',c.Cc,c.Hc,ppm)); P=lambda *q:[c.lado(d,y) for d,y in q]; F=lambda *q:[c.frente(z,y) for z,y in q]; K=(12,12,13); DE=(22,22,23); CZ=(52,55,58)
    t.pol(P((.0,.5),(2.02,.5),(2.02,.80),(.0,.80)),CZ); t.lin(P((.36,1.28),(.40,1.60),(.62,2.52),(.72,2.58),(1.62,2.58),(1.66,2.5),(1.66,.98),(1.62,.92)),.011,DE); t.lin(P((.36,1.28),(.36,.95)),.011,DE)
    t.pol(P((.50,1.66),(.70,2.50),(1.58,2.50),(1.58,1.66)),K); t.pol(P((.56,1.70),(.74,2.45),(1.54,2.45),(1.54,1.70)),(19,24,28),VI); t.lin(P((.72,1.70),(.86,2.45)),.03,K); t.pol(P((1.12,1.72),(1.34,1.72),(1.36,2.25),(1.16,2.25)),(33,35,37),VI)
    x,y=c.lado(1.48,1.46); t.ret(x-.11,y-.022,x+.09,y+.022,(38,40,42),FO,.02); t.lin(P((.40,1.18),(1.66,1.18)),.010,(150,152,154),TI); t.lin(P((1.80,.95),(1.80,2.6)),.008,(120,122,124),TI); t.eli(*c.lado(.30,1.38),.035,.05,(228,146,46),VI)
    t.pol(F((0,1.66),(1.02,1.68),(.98,2.58),(0,2.62)),K); t.pol(F((0,1.72),(.97,1.74),(.93,2.50),(0,2.53)),(24,29,33),VI); t.pol(F((0,1.72),(.97,1.74),(.96,1.88),(0,1.90)),(13,14,15),VI)
    for z in(.05,.60): t.lin(F((z,1.74),(z+.36,2.06)),.020,(11,11,12))
    t.pol(F((0,1.06),(.84,1.08),(.90,1.52),(0,1.54)),(20,21,23)); [t.lin(F((0,y),(.86,y+.01)),.026,(66,70,74)) for y in(1.14,1.24,1.34,1.44)]; t.eli(*c.frente(0,1.29),.085,.085,(190,194,198),VI); t.eli(*c.frente(0,1.29),.060,.060,(40,44,50),VI)
    t.pol(F((0,.60),(1.21,.60),(1.21,.99),(0,1.0)),(96,100,104)); t.pol(F((0,.66),(.46,.66),(.46,.92),(0,.92)),(18,19,20)); t.pol(F((0,.74),(.20,.74),(.20,.865),(0,.865)),(214,215,212)); t.pol(F((0,.838),(.20,.838),(.20,.865),(0,.865)),(30,58,130))
    t.pol(F((.62,.68),(1.12,.70),(1.14,.92),(.62,.92)),(24,26,28),VI); t.eli(*c.frente(.74,.80),.092,.092,(218,224,228),VI); t.eli(*c.frente(.74,.80),.055,.055,(248,250,252),VI); t.eli(*c.frente(.95,.80),.080,.080,(206,212,216),VI); t.pol(F((1.05,.72),(1.12,.72),(1.13,.90),(1.05,.90)),(228,146,46),VI)
def cb_malha(g,at,q=0):
    c=cb_casca(); W=c.W; c.malha(g,at,'cab',(7,4,3)[q],([0,.04,.09,.2,.35,.5,.62,.75,.88,.95,1.],[0,.1,.45,.6,.95,1.],[0,.5,1.])[q],q,[(2.82,.63)],True,True,'#ffffff',0,'lataria',True)
    if q<2:
        g.caixa([3.98,2.58,-1.0],[4.12,2.66,1.0],'metal','#23272a',.02,M=None) if q==0 else None
        for s in(1,-1):
            g.tubo([[3.60,2.52,s*1.08],[3.86,2.50,s*1.34],[3.88,1.62,s*1.36],[3.62,1.60,s*1.18]],.016,'metal','#1b1d1f',4); g.caixa([3.80,1.92,s*1.30],[3.94,2.42,s*1.50],'metal','#17191b',.03); g.caixa([3.80,1.66,s*1.30],[3.94,1.86,s*1.48],'metal','#17191b',.03); g.quad([3.795,1.96,s*1.33],[3.795,1.96,s*1.47],[3.795,2.38,s*1.47],[3.795,2.38,s*1.33],'brilho','#5d6a72',dois=True); g.caixa([2.05,.50,s*1.02],[2.32,.60,s*1.22],'metal','#26292b',.02); g.caixa([3.35,.42,s*.98],[3.70,.48,s*1.22],'metal','#3a3e41',.01)
        g.caixa([1.86,.75,-.55],[2.05,2.45,.55],'metal','#1d2022',.03); g.tubo([[1.90,.9,-1.02],[1.90,2.75,-1.02],[1.78,2.92,-1.02]],.062,'metal','#8b8f92',8)
def chassi(g,at,q=0,xt=-4.05):
    W=1.23; B='#1c1e20'
    for s in(1,-1): g.caixa([xt,.72,s*.36],[3.9,.98,s*.46],'metal',B,.01)
    if q<2:
        for x in(-3.6,-2.2,-.8,.6): g.caixa([x,.74,-.36],[x+.12,.96,.36],'metal',B,.0)
        g.tubo([[.15,.66,-.98],[1.35,.66,-.98]],.27,'metal','#a9adb0',14 if q==0 else 8); g.caixa([.25,.42,.72],[1.0,.92,1.16],'metal','#2a2d30',.03); [g.tubo([[x,.56,.98],[x+.66,.56,.98]],.12,'metal','#26292b',10) for x in(1.06,)]
        for x in(.40,1.10): g.tubo([[x,.93,-1.26],[x,.66,-1.26],[x,.40,-.98]],.018,'metal','#3a3e41',4)
        for x in(2.82,): g.tubo([[x,.52,-1.],[x,.52,1.]],.06,'metal','#17181a',6)
        for x in(-1.48,-2.84): g.tubo([[x,.52,-1.],[x,.52,1.]],.09,'metal','#17181a',6); g.torno([(.02,-.2),(.21,-.12),(.21,.12),(.02,.2)],[1,0,0],[x,.52,0],'metal','#17181a',10)
        for s in(1,-1): g.caixa([xt+.02,.52,s*.62],[xt+.10,.68,s*1.18],'placa','#b8241c',.01); g.caixa([xt+.02,.30,s*.62],[xt+.05,.52,s*1.14],'metal','#151617',.0)
        g.caixa([xt,.42,-1.15],[xt+.08,.52,1.15],'placa','#d8d8d3',.01); [g.caixa([xt-.004,.42,z],[xt+.02,.52,z+.20],'placa','#b8241c',.0) for z in(-1.05,-.62,-.19,.24,.67)]
    for s in(1,-1):
        roda(g,at,2.82,s*(W-.17),.52,.29,'pesada',q)
        for x in(-1.48,-2.84): roda(g,at,x,s*(W-.14),.52,.26,'pesada',q,True); q<2 and roda(g,at,x,s*(W-.44),.52,.24,'pesada',2,True)
        if q<2: a=np.linspace(math.pi*.12,math.pi*.88,7); 
        for x in(-1.48,-2.84):
            if q<2: g.grade([[[x+.62*math.cos(t),.52+.62*math.sin(t),s*z] for z in(.66,1.24)] for t in a],[[[math.cos(t),math.sin(t),0]]*2 for t in a],'metal','#1a1c1d')
def basculante(at,q=0):
    """ossos: 0 chassi, 1 caçamba (bascula no pino traseiro), 2 carga de terra"""
    g=P3(); cb_malha(g,at,q); chassi(g,at,q); c='#6d7479'; x0,x1,y0,y1,h=-4.18,1.70,1.10,2.42,1.23; e=.05
    pol=[(x0-.10,y1),(x0+.02,y0),(x1,y0),(x1+.05,y1+.12)]; ps=[(x0-.10,y1),(x0+.04,y0+.10),(x1-.02,y0+.10),(x1-.02,y1)]
    for s in(1,-1):
        z0,z1=sorted((s*h,s*(h-e))); g.placa(pol[:3]+[(x1,y1)],z0,z1,'metal',c,0,1); g.caixa([x0-.10,y1-.10,s*(h-.06)],[x1+.02,y1+.02,s*(h+.07)],'metal','#7b8287',.02,1); g.caixa([x0+.02,y0-.02,s*(h-.05)],[x1,y0+.12,s*(h+.05)],'metal','#5b6166',.02,1)
        if q<2:
            for x in np.linspace(x0+.62,x1-.12,(7,4)[q]): g.caixa([x-.05,y0+.10,s*(h-.01)],[x+.05,y1-.08,s*(h+.065)],'metal','#757c81',.02,1)
            for i,x in enumerate(np.arange(x0+.15,x1-.3,.42)): g.quad([x,y0+.005,s*(h+.053)],[x+.30,y0+.005,s*(h+.053)],[x+.30,y0+.055,s*(h+.053)],[x,y0+.055,s*(h+.053)],'placa','#c3261d' if i%2 else '#e4e4de',osso=1,dois=True)
    g.caixa([x0,y0-.08,-h+.03],[x1,y0+.04,h-.03],'metal','#3a3f43',.0,1); g.caixa([x1-.06,y0,-h+.02],[x1,y1+.16,h-.02],'metal',c,.01,1); g.placa([(x1-.05,y1+.10),(x1+.95,y1+.30),(x1+.95,y1+.36),(x1-.05,y1+.18)],-1.12,1.12,'metal',c,.0,1); 
    T=[[x0-.10,y1],[x0+.02,y0],[x0+.07,y0],[x0-.05,y1]]; g.placa(T,-h+.03,h-.03,'metal','#666d72',.0,1); [g.placa([[x0-.16,y1],[x0-.05,y0+.06],[x0+.0,y0+.06],[x0-.1,y1]],z-.04,z+.04,'metal','#757c81',.0,1) for z in(-.95,-.32,.32,.95)] if q<2 else None
    if q<2: g.tubo([[1.40,.95,0],[1.40,2.3,0]],.10,'metal','#55595c',8,osso=1)
    # carga: monte irregular; o osso sobe e achata
    n,m=((14,8),(8,5),(4,3))[q]; r=np.random.default_rng(2); X=np.linspace(x0+.02,x1-.08,n+1); Z=np.linspace(-h+e,h-e,m+1); Y=np.array([[1.30+.66*math.sin(math.pi*(i+.25)/(n+.5))**.8*math.sin(math.pi*(j+.3)/(m+.6))**.9+(r.normal(0,.035) if 0<i<n and 0<j<m else -.04) for j in range(m+1)] for i in range(n+1)]); P=np.array([[[X[i],Y[i,j],Z[j]] for j in range(m+1)] for i in range(n+1)]); N=un(np.cross(np.gradient(P,axis=0),np.gradient(P,axis=1))); N*=np.sign(N[...,1:2]); g.grade(P,N,'terra','#ffffff',None,2)
    return g
BAU=dict(x0=-3.32,x1=1.92,y0=1.0,y1=3.36,h=1.23)
def bau_pinta(at,ppm=70):
    """lateral e traseira do baú: chapa branca com nervura, faixa na cor da cabine, ferragem e lameira"""
    b=BAU; L=b['x1']-b['x0']; H=b['y1']-b['y0']; W=2*b['h']; CH=(222,224,222); t=at.poe(Tela('bau_l',L,H,ppm,CH,FO)); rg=np.random.default_rng(9)
    for x in np.arange(.22,L-.05,.31): t.lin([(x,.14),(x,H-.10)],.016,(196,199,198)); t.lin([(x+.018,.14),(x+.018,H-.10)],.010,(238,240,238))
    t.pol([(0,.62),(L,1.02),(L,1.40),(0,1.0)],(255,255,255),TI); t.pol([(0,.50),(L,.90),(L,.96),(0,.56)],(255,255,255),TI)
    for i in range(26): x=rg.uniform(.1,L-.1); h=rg.uniform(.25,1.0); t.lin([(x,H-.09),(x+rg.uniform(-.01,.01),H-.09-h)],rg.uniform(.012,.03),(205,204,198),None)
    for y0,y1 in((0,.13),(H-.09,H)): t.ret(0,y0,L,y1,(150,154,156),FO)
    [t.ret(x,.025,x+.30,.085,(196,34,26) if i%2 else (232,232,226),FO) for i,x in enumerate(np.arange(.15,L-.3,.42))]; t.grad(0,0,L,.75,(.74,.71,.66),(1,1,1))
    t=at.poe(Tela('bau_t',W,H,ppm,CH,FO)); [t.ret(*q,(150,154,156),FO) for q in((0,0,W,.14),(0,H-.12,W,H),(0,0,.09,H),(W-.09,0,W,H))]; t.lin([(W/2,.14),(W/2,H-.12)],.022,(40,42,44))
    for s in(-1,1):
        for d in(.16,.42): x=W/2+s*d; t.lin([(x,.10),(x,H-.08)],.035,(120,125,128)); t.lin([(x-.02,.95),(x+s*.16,.95)],.045,(60,64,67))
        for y in(.35,1.0,1.65,2.1): t.ret(W/2+s*(W/2-.17)-.09,y-.035,W/2+s*(W/2-.17)+.09,y+.035,(130,134,137),FO)
    [t.ret(x,.03,x+.22,.10,(196,34,26) if i%2 else (232,232,226),FO) for i,x in enumerate(np.arange(.14,W-.3,.30))]; t.grad(0,0,W,.9,(.66,.63,.58),(1,1,1))
def bau(at,q=0,e=.88):
    """caminhão baú leve (3/4), 6,55 m"""
    g=P3(); cb_malha(g,at,q); b=BAU; x0,x1,y0,y1,h=[b[k] for k in('x0','x1','y0','y1','h')]; B='#1c1e20'
    for s in(1,-1):
        g.caixa([x0+.05,.72,s*.36],[3.9,.96,s*.46],'metal',B,.01); roda(g,at,2.82,s*1.06,.50,.26,'pesada',q); roda(g,at,-1.75,s*1.07,.50,.26,'pesada',q,True)
        if q<2: roda(g,at,-1.75,s*.78,.50,.24,'pesada',2,True); g.caixa([x0+.25,.40,s*.66],[x0+.29,.86,s*1.18],'metal','#151617',.0); g.caixa([-.95,.50,s*1.10],[1.55,.58,s*1.16],'metal','#8d9296',.01); g.caixa([-.95,.74,s*1.10],[1.55,.82,s*1.16],'metal','#8d9296',.01)
        U=[at.uv('bau_l',a,c_) for a,c_ in((0,0),(x1-x0,0),(x1-x0,y1-y0),(0,y1-y0))]; g.quad([x0,y0,s*h],[x1,y0,s*h],[x1,y1,s*h],[x0,y1,s*h],'atlas','#ffffff',U,dois=False) if s>0 else g.quad([x1,y0,-h],[x0,y0,-h],[x0,y1,-h],[x1,y1,-h],'atlas','#ffffff',[U[1],U[0],U[3],U[2]])
    U=[at.uv('bau_t',a,c_) for a,c_ in((0,0),(2*h,0),(2*h,y1-y0),(0,y1-y0))]; g.quad([x0,y0,-h],[x0,y0,h],[x0,y1,h],[x0,y1,-h],'atlas','#ffffff',U)
    g.quad([x1,y0,h],[x1,y0,-h],[x1,y1,-h],[x1,y1,h],'metal','#cfd2d0'); g.quad([x0,y1,h],[x1,y1,h],[x1,y1,-h],[x0,y1,-h],'metal','#d6d8d5'); g.quad([x0,y0,-h],[x1,y0,-h],[x1,y0,h],[x0,y0,h],'metal','#17181a')
    if q<2:   # quinas de alumínio, para-choque, lanternas e tanque
        for s in(1,-1): g.caixa([x0-.03,y0-.02,s*(h-.03)],[x0+.05,y1+.02,s*(h+.02)],'metal','#a9adaf',.01); g.caixa([x1-.05,y0-.02,s*(h-.03)],[x1+.02,y1+.02,s*(h+.02)],'metal','#a9adaf',.01); g.caixa([x0,y1-.03,s*(h-.04)],[x1,y1+.02,s*(h+.015)],'metal','#a9adaf',.01); g.caixa([x0-.05,.74,s*.72],[x0+.02,.90,s*1.16],'placa','#b8241c',.01); g.caixa([x0-.055,.78,s*.72],[x0,.86,s*.84],'placa','#e0dcd0',.0)
        g.caixa([x0-.02,.46,-1.12],[x0+.06,.58,1.12],'placa','#d8d8d3',.01); [g.caixa([x0-.026,.46,z],[x0+.02,.58,z+.20],'placa','#b8241c',.0) for z in(-1.05,-.62,-.19,.24,.67)]; g.caixa([x0-.03,.62,-.24],[x0,.74,.24],'placa','#d6d7d4',.0); g.tubo([[.35,.62,-.86],[1.35,.62,-.86]],.23,'metal','#a9adb0',8)
        g.placa([(x1-.10,y1-.70),(x1+.9,y1-.70),(x1+.72,y1-.28),(x1+.05,y1-.02)],-.85,.85,'lataria','#ffffff',.03,uv=tuple(at.uv('cab_r',.0,2.0))) if False else None
    M=np.eye(4); M[:3,:3]*=e; o=P3(); o.soma(g,M); o.W=[w*e for w in o.W]; return o
TAMB=dict(c0=(-3.62,2.62,0),c1=(1.55,1.98,0))
def betoneira(at,q=0):
    """ossos: 0 chassi, 1 tambor (gira no eixo inclinado), 2 calha"""
    g=P3(); cb_malha(g,at,q); chassi(g,at,q); c0,c1=A_(TAMB['c0']),A_(TAMB['c1']); L=np.linalg.norm(c1-c0); e=(c1-c0)/L; u=np.array([0,0,1.]); v=np.cross(e,u); pr=pchip([0,.10,.35,.9,1.6,2.6,3.4,4.2,4.8,L-.05,L],[.52,.58,.72,.98,1.13,1.19,1.17,1.04,.80,.50,.42]); t=np.r_[0,.10,np.linspace(.35,4.8,(13,7,4)[q]),L]; k=(24,14,8)[q]; r=pr(t); dr=np.gradient(r,t); TH=np.linspace(0,2*math.pi,k+1); P=[];N=[];Cc=[]
    for a,ra,da in zip(t,r,dr): th=TH+a*.62; D=np.outer(np.cos(th),u)+np.outer(np.sin(th),v); P.append(c0+e*a+D*ra); N.append(un(D-e*da))
    P,N=A_(P),A_(N); fa=lambda j:(j*10//k)%5==0; 
    for j in range(k):
        cr='#c9552a' if fa(j) else '#e4e5e1'; a=P[:,j:j+2]; g.grade(a,N[:,j:j+2],'brilho',cr,None,1)
    g.torno([(.42,0),(.42,.25),(.60,.25),(.60,.0)],e,c1-e*.28,'metal','#3c4144',(18,10,6)[q],0); g.torno([(.0,0),(.50,-.0),(.40,.6)],e,c0,'metal','#121314',(18,10,6)[q],1)
    if q<2: # anel de rolagem, cavaletes, funil, calha, tanque, escada
        g.torno([(1.02,-.05),(1.06,-.05),(1.06,.05),(1.02,.05)],e,c0+e*.98,'metal','#8d9194',24 if q==0 else 14,1)
        for s in(1,-1): g.caixa([-3.05,.95,s*.80],[-2.75,1.75,s*.98],'metal','#30353a',.02); g.tubo([[-3.55,.95,s*.75],[-3.35,2.3,s*.72],[-3.9,3.05,s*.55]],.045,'metal','#3a3f43',6); g.tubo([[1.55,.95,s*.52],[1.55,1.98,s*.35]],.07,'metal','#30353a',6)
        g.caixa([1.30,1.0,-.40],[1.72,1.75,.40],'metal','#30353a',.03)
        for a,b in(((-4.35,3.55),(-3.78,3.02)),): 
            for s in(1,-1): g.quad([a[0],a[1],s*.58],[b[0]+.1,a[1],s*.58],[b[0]+.1,b[1],s*.30],[b[0]-.25,b[1],s*.30],'metal','#aeb2b4',dois=True)
            g.quad([a[0],a[1],-.58],[a[0],a[1],.58],[b[0]-.25,b[1],.30],[b[0]-.25,b[1],-.30],'metal','#a2a6a8',dois=True)
        an=np.linspace(math.pi*1.08,math.pi*1.92,7); a0,b0=A_([-4.05,2.22,0]),A_([-4.62,1.92,0]); S=lambda p,w:[[p[0],p[1]+w*(1+math.sin(t)),w*math.cos(t)] for t in an]
        # calha virada para o lado direito (calçada)
        Q0,Q1=A_([-4.12,2.18,.10]),A_([-4.42,1.02,2.55]); d=Q1-Q0; d/=np.linalg.norm(d); lx=un(np.cross(d,[0,1,0])); up=un(np.cross(lx,d)); PP=[];NN=[]
        for f,w in((0,.26),(1,.20)): c_=Q0+(Q1-Q0)*f; PP.append([c_+lx*w*math.cos(t)+up*w*(math.sin(t)+.4) for t in an]); NN.append([-lx*math.cos(t)-up*math.sin(t) for t in an])
        g.grade(PP,NN,'metal','#8f9497',None,2); g.grade(A_(PP)-un(NN)*.012,-A_(NN),'metal','#a7abad',None,2); g.tubo([[-3.95,1.0,.0],[-4.12,2.02,.06]],.05,'metal','#30353a',6)
        # concreto fresco descendo pela calha e caindo no carrinho
        nl=9 if q==0 else 4; f_=np.linspace(.05,1,nl); an2=np.linspace(math.pi*1.12,math.pi*1.88,5); W_=np.interp(f_,[0,1],[.22,.165]); rg=np.random.default_rng(3); PC=[[Q0+d*np.linalg.norm(Q1-Q0)*f+lx*w*.93*math.cos(t)+up*(w*(math.sin(math.pi*1.30)+.4)+.030*math.sin((k+.5)/5*math.pi)+rg.uniform(-.006,.010)) for k,t in enumerate(an2)] for f,w in zip(f_,W_)]
        for k,(dz_,dy) in enumerate(((.07,-.05),(.11,-.17),(.12,-.36))): PC.append([Q1+lx*(.15-.03*k)*math.cos(t)*.9+np.array([0,dy+.02*math.sin((j+.5)/5*math.pi),dz_+.04*math.sin((j+.5)/5*math.pi)]) for j,t in enumerate(an2)])
        PC=A_(PC); NC=un(np.cross(np.gradient(PC,axis=1),np.gradient(PC,axis=0))); NC*=np.where((NC@un(up+A_([0,0,.6])))[...,None]<0,-1,1); g.grade(PC,NC,'concreto','#8f8b82')
        g.tubo([[.62,1.42,-1.0],[1.34,1.42,-1.0]],.30,'brilho','#e4e5e1',14 if q==0 else 8)
        if q==0: [g.tubo([[-3.98,1.0,z],[-4.02,2.9,z]],.018,'metal','#d0a020',4) for z in(-.98,-.62)]; [g.tubo([[-3.99,y,-.98],[-3.99,y,-.62]],.014,'metal','#d0a020',4) for y in np.arange(1.2,2.8,.3)]
    return g
# ---------- escavadeira de 13 t (medidas de catálogo da classe: esteira 3,60 m, largura 2,49 m, lança 4,65 m, braço 2,50 m)
ESC=dict(P1=(.42,1.62),B=4.65,S=2.50,cb0=(1.02,1.30),cb1=(1.92,.52),cs0=(1.80,1.02),cs1=(-.55,.22),cc0=(.42,.42),rk=(2.10,.02),rl=.46,ear=(-.02,.34),ll=.44)
AM='#dc9a12'
def escavadeira(at,q=0):
    """ossos: 0 esteiras, 1 torre, 2 lança, 3 braço, 4 concha, 5/6 cilindro da lança (corpo/haste), 7/8 do braço, 9/10 da concha, 11 balancim, 12 biela, 13 terra na concha"""
    g=P3(); Q0=q==0; ES='#2a2825'
    for s in(1,-1): # esteiras
        zc,w,xa,r=s*1.0,.50,1.41,.385; pt=[(xa+r*math.cos(t),r+.03+r*math.sin(t)) for t in np.linspace(-G90,G90,(9,6,4)[q])]+[(-xa+r*math.cos(t),r+.03+r*math.sin(t)) for t in np.linspace(G90,3*G90,(9,6,4)[q])]; pt.append(pt[0]); P=A_(pt); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; n=(46,18,10)[q]; k=np.linspace(0,d[-1],n+1); P=np.c_[np.interp(k,d,P[:,0]),np.interp(k,d,P[:,1])]
        for i in range(n):
            a,b=P[i],P[i+1]; t=(b-a)/np.linalg.norm(b-a); no=np.array([t[1],-t[0]]); X=lambda p,o,z:[p[0]+no[0]*o,p[1]+no[1]*o,zc+z]; f=a+(b-a)*.94; m=a+(b-a)*.80; nn=[*no,0]
            if Q0: # sapata com garra
                g.tri([[X(a,.0,-w/2),X(a,.0,w/2),X(m,.0,w/2)],[X(a,.0,-w/2),X(m,.0,w/2),X(m,.0,-w/2)]],np.tile(nn,(2,3,1)),'metal',ES); g.tri([[X(m,.0,-w/2),X(m,.0,w/2),X(m,.032,w/2)],[X(m,.0,-w/2),X(m,.032,w/2),X(m,.032,-w/2)]],np.tile([*(-t),0],(2,3,1)),'metal','#1d1c1a'); g.tri([[X(m,.032,-w/2),X(m,.032,w/2),X(f,.032,w/2)],[X(m,.032,-w/2),X(f,.032,w/2),X(f,.032,-w/2)]],np.tile(nn,(2,3,1)),'metal','#55514b'); g.tri([[X(f,.032,-w/2),X(f,.032,w/2),X(f,-.02,w/2)],[X(f,.032,-w/2),X(f,-.02,w/2),X(f,-.02,-w/2)]],np.tile([*t,0],(2,3,1)),'metal','#1d1c1a')
            else: g.tri([[X(a,.02,-w/2),X(a,.02,w/2),X(b,.02,w/2)],[X(a,.02,-w/2),X(b,.02,w/2),X(b,.02,-w/2)]],np.tile(nn,(2,3,1)),'metal',ES if i%2 else '#3a3733')
            for sz in(-1,1): g.tri([[X(a,.03,sz*w/2),X(b,.03,sz*w/2),X(b,-.065,sz*w/2)],[X(a,.03,sz*w/2),X(b,-.065,sz*w/2),X(a,-.065,sz*w/2)]],np.tile([0,0,sz],(2,3,1)),'metal','#232120')
        for x,rr in((xa,.30),(-xa,.31)): g.torno([(.02,.20),(.10,.20),(.12,.10),(rr-.05,.08),(rr,.15),(rr,-.15),(rr-.05,-.08),(.02,-.1)],[0,0,s],[x,r+.03,zc],'metal','#3b3834',(18,12,7)[q])
        g.placa([(-1.20,.22),(1.20,.22),(1.15,.60),(-1.15,.60)],zc-.13,zc+.13,'metal','#3a3631',.03 if Q0 else 0)
        if q<2: [g.torno([(.05,.17),(.12,.15),(.12,-.15),(.05,-.17)],[0,0,1],[x,.165,zc],'metal','#2a2826',10 if Q0 else 6) for x in np.linspace(-1.0,1.0,6)]; [g.torno([(.07,.15),(.07,-.15)],[0,0,1],[x,.68,zc],'metal','#2a2826',8) for x in(-.5,.5)]
        g.placa([(-.55,.42),(.55,.42),(.42,.80),(-.42,.80)],*sorted((s*.40,s*.90)),'metal','#34312d',.02 if Q0 else 0)
    g.caixa([-.62,.46,-.52],[.62,.86,.52],'metal','#34312d',.06); g.torno([(.0,.10),(.62,.10),(.62,-.06),(0,-.06)],[0,1,0],[0,.92,0],'metal','#4a4742',(24,14,8)[q])
    # ---- torre
    O=1; PR='#1a1b1d'; h0,h1=1.02,1.98; g.caixa([-1.55,.98,-1.18],[1.10,1.10,1.18],'metal',PR,.02,O)
    # contrapeso curvo
    a=np.linspace(-.62,.62,(13,7,4)[q]); R_=2.12; arc=[(-R_*math.cos(t)*1.0,R_*math.sin(t)*.98) for t in a]; pol=[(-1.28,-1.20)]+arc[::1]+[(-1.28,1.20)]; M=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]]); q_=[(x,-z) for x,z in pol]; g.placa(q_,1.05,2.0,'brilho',AM,.09 if q<2 else 0,O,M)
    # face de trás do contrapeso: curva lisa, pintada
    Z=np.linspace(-.60,.60,(17,9,5)[q]); Y=[1.10,1.50,1.90]; Rk=2.128; P=[[[-Rk*math.cos(t),y,Rk*math.sin(t)*.98] for t in Z] for y in Y]; N=[[[-math.cos(t),0,math.sin(t)] for t in Z] for _ in Y]; g.grade(P,N,'atlas','#ffffff',[[at.uv('ect',(t+.60)*2.128,y-1.10) for t in Z] for y in Y],O)
    uvl=lambda n:at.R[n][:0] or None
    def painel(nm,x0,x1,y0,y1,z,sg): f=lambda x,y:at.uv(nm,x-x0 if sg<0 else x-x0,y-y0); p=[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]; g.tri([[p[0],p[1],p[2]],[p[0],p[2],p[3]]],np.tile([0,0,sg],(2,3,1)),'atlas','#ffffff',[[f(*p[0][:2]),f(*p[1][:2]),f(*p[2][:2])],[f(*p[0][:2]),f(*p[2][:2]),f(*p[3][:2])]],O)
    g.caixa([-1.36,1.08,-1.20],[-.42,2.0,1.20],'brilho',AM,.07,O); g.caixa([-.50,1.08,.36],[1.02,1.86,1.20],'brilho',AM,.07,O); painel('ed',-1.26,.96,1.16,1.78,1.203,1); painel('ee',-1.28,-.48,1.16,1.90,-1.203,-1)
    g.caixa([-1.20,1.98,-.62],[-.52,2.10,.92],'brilho',AM,.05,O); 
    if q<2: g.tubo([[-.92,2.05,.55],[-.92,2.46,.55],[-1.02,2.56,.55]],.055,'metal','#2a2c2e',8,osso=O); g.torno([(.12,0),(.16,.04),(.16,.14),(.04,.18)],[0,1,0],[-.70,2.08,-.25],'metal','#2a2c2e',10,O); g.caixa([.30,1.86,.46],[.86,1.90,1.10],'metal','#2a2c2e',.01,O)
    if Q0:
        for P_ in([[1.00,1.86,1.12],[1.00,2.42,1.12],[-.30,2.42,1.12],[-.40,1.98,1.12]],[[-1.25,2.0,1.12],[-1.25,2.36,1.12],[-1.75,2.36,.86],[-1.80,2.0,.84]],[[1.0,2.14,1.12],[-.34,2.14,1.12]],[[-.60,2.0,-1.12],[-.60,2.36,-1.12],[-1.25,2.36,-1.12],[-1.75,2.36,-.86],[-1.80,2.0,-.84]]): g.tubo(P_,.017,'metal','#2a2c2e',5,osso=O)
        g.caixa([1.02,1.10,.62],[1.10,1.62,1.14],'metal',PR,.01,O); g.tubo([[1.05,1.90,1.16],[1.12,2.3,1.26]],.012,'metal',PR,4,osso=O); g.caixa([1.07,2.25,1.19],[1.13,2.55,1.36],'metal',PR,.02,O)
    # mesa e olhal da lança
    for z in(-.24,.34): g.placa([(-.40,1.05),(1.12,1.05),(1.10,1.38),(.62,1.80),(.24,1.80),(-.10,1.40)],z-.035,z+.035,'metal','#26282a',.01 if Q0 else 0,O)
    g.tubo([[.42,1.62,-.32],[.42,1.62,.42]],.07,'metal','#77797a',10,osso=O)
    # cabine: colunas pretas, vidros e teto
    x0,x1,z0,z1=-.44,1.20,-1.21,-.33; yb,yt=1.10,2.74; e=.065; fr=[(x0,yb),(x1-.02,yb),(x1,1.55),(x1-.20,yt),(x0,yt)]
    for z in(z0,z1): 
        for a_,b_ in zip(fr,fr[1:]+fr[:1]):
            if a_[1]==yb and b_[1]==yb: continue
            g.tubo([[a_[0],a_[1],z],[b_[0],b_[1],z]],e*.55,'metal',PR,5,osso=O)
        g.tubo([[.30,yb,z],[.24,yt,z]],e*.55,'metal',PR,5,osso=O); sg=-1 if z==z0 else 1; f=[(x0+.03,1.50),(x1-.02,1.50),(x1-.005,1.56),(x1-.21,yt-.04),(x0+.03,yt-.04)]; g.tri([[[*f[0],z],[*f[1],z],[*f[2],z]],[[*f[0],z],[*f[2],z],[*f[3],z]],[[*f[0],z],[*f[3],z],[*f[4],z]]],np.tile([0,0,sg],(3,3,1)),'vidro','#141b20',None,O); b_=[(x0,yb),(x1-.02,yb),(x1-.02,1.52),(x0,1.52)]; g.quad(*[[*p,z+sg*.012] for p in b_],'brilho',AM if z==z0 else PR,None,O,True)
    g.quad([x1-.02,yb,z0],[x1-.02,yb,z1],[x1,1.40,z1],[x1,1.40,z0],'brilho',AM,None,O,True); g.quad([x1,1.42,z0],[x1,1.42,z1],[x1,1.55,z1],[x1,1.55,z0],'vidro','#141b20',None,O,True); g.quad([x1,1.55,z0],[x1,1.55,z1],[x1-.20,yt,z1],[x1-.20,yt,z0],'vidro','#18211f',None,O,True); g.quad([x0,1.50,z0],[x0,1.50,z1],[x0,yt,z1],[x0,yt,z0],'vidro','#141b20',None,O,True); g.quad([x0,yb,z0],[x0,yb,z1],[x0,1.50,z1],[x0,1.50,z0],'metal',PR,None,O,True)
    g.caixa([x0-.05,yt-.01,z0-.04],[x1-.14,yt+.09,z1+.04],'brilho',AM,.045,O); g.caixa([x0+.25,1.45,-.95],[x0+.42,2.18,-.58],'metal','#17181a',.05,O); g.caixa([x0+.42,1.55,-.95],[x0+.62,2.02,-.60],'placa','#c65f1c',.06,O); g.torno([(.02,-.12),(.10,-.06),(.11,.03),(.02,.12)],[0,1,0],[x0+.56,2.24,-.78],'placa','#6b4632',8,O); g.torno([(.115,0),(.10,.09),(.02,.13)],[0,1,0],[x0+.56,2.28,-.78],'placa','#e6e6e0',8,O)
    if Q0: g.caixa([x1-.34,yt+.09,z0+.10],[x1-.22,yt+.19,z0+.26],'metal',PR,.02,O); g.caixa([x1-.22,yt+.105,z0+.12],[x1-.215,yt+.175,z0+.24],'brilho','#eef2f3',.0,O); g.torno([(.05,0),(.05,.09),(.02,.12)],[0,1,0],[x0+.1,yt+.09,z1-.12],'placa','#e07a12',8,O); g.tubo([[x1-.02,1.62,z0-.02],[x1+.10,2.1,z0-.10]],.012,'metal',PR,4,osso=O); g.caixa([x1+.06,2.05,z0-.22],[x1+.12,2.38,z0-.04],'metal',PR,.02,O); g.tubo([[.36,1.9,z0-.03],[.36,2.35,z0-.03]],.014,'metal','#d9d9d4',4,osso=O); g.tubo([[1.21,1.6,-.95],[1.04,2.35,-.70]],.012,'metal','#0e0f10',4,osso=O)
    # ---- lança (quadro local: pino em 0, ponta em x=4.65)
    B,S=ESC['B'],ESC['S']; cu=pchip([0,.9,1.8,2.6,3.6,B],[0,.62,.86,.78,.44,0]); xs=np.linspace(0,B,(13,8,5)[q]); m_=cu(xs); al=np.interp(xs,[0,.5,1.8,3.2,B],[.17,.29,.37,.27,.16]); t=un(np.c_[np.gradient(xs),np.gradient(m_)]); no=np.c_[-t[:,1],t[:,0]]; up=np.c_[xs,m_]+no*al[:,None]; dn=np.c_[xs,m_]-no*al[:,None]; w=.17; cz=.05
    for z,sg in((cz+w,1),(cz-w,-1)): g.grade([np.c_[up,0*xs+z],np.c_[dn,0*xs+z]],np.tile([0,0,sg],(2,len(xs),1)),'brilho',AM,None,2)
    g.grade([np.c_[up,0*xs+cz-w],np.c_[up,0*xs+cz+w]],[np.c_[no,0*xs]]*2,'brilho',AM,None,2); g.grade([np.c_[dn,0*xs+cz-w],np.c_[dn,0*xs+cz+w]],[np.c_[-no,0*xs]]*2,'brilho',AM,None,2)
    for z,sg in((cz+w+.004,1),(cz-w-.004,-1)): p=[[2.15,.56],[3.25,.30],[3.25,.62],[2.15,.90]]; f=lambda i:at.uv('elg',[0,1.1,1.1,0][i] if sg>0 else [1.1,0,0,1.1][i]*1.,[0,0,.32,.32][i]); g.tri([[[*p[0],z],[*p[1],z],[*p[2],z]],[[*p[0],z],[*p[2],z],[*p[3],z]]],np.tile([0,0,sg],(2,3,1)),'atlas','#ffffff',[[f(0),f(1),f(2)],[f(0),f(2),f(3)]] if sg<0 else [[f(0),f(1),f(2)],[f(0),f(2),f(3)]],2)
    pino=lambda x,y,r,L,o,c='#77797a':g.tubo([[x,y,cz-L],[x,y,cz+L]],r,'metal',c,10 if Q0 else 6,osso=o)
    pino(B,0,.10,.24,2); pino(*ESC['cb1'],.075,.40,2,'#4b4d4e'); g.placa([(1.55,.98),(2.05,.98),(1.88,1.16),(1.72,1.16)],cz-.10,cz+.10,'brilho',AM,0,2)
    if q<2:
        for z in(cz-.07,cz+.07): g.tubo([[0.15,.40,z],[.75,.92,z],[1.35,1.19,z],[1.7,1.27,z]],.022,'metal','#141516',5,osso=2); g.tubo([[2.0,1.27,z+.06],[2.8,1.06,z+.06],[3.8,.66,z+.06],[4.5,.30,z+.06],[4.75,.32,z+.06]],.020,'metal','#141516',5,osso=2)
        g.caixa([1.18,.90,cz-.30],[1.32,1.06,cz-.20],'metal',PR,.02,2); g.quad([1.325,.92,cz-.29],[1.325,.92,cz-.21],[1.325,1.04,cz-.21],[1.325,1.04,cz-.29],'brilho','#eef2f3',None,2,True)
    # ---- braço (pino em 0, ponta em x=2.50)
    ps=[(-.62,.10),(-.60,.32),(-.42,.36),(.02,.44),(.50,.42),(1.4,.24),(2.42,.13),(2.60,.08),(2.60,-.10),(2.42,-.13),(1.2,-.16),(.10,-.20),(-.12,-.16),(-.35,.02)]; g.placa(ps,cz-.145,cz+.145,'brilho',AM,.012 if Q0 else 0,3)
    pino(*ESC['cs1'],.07,.17,3); pino(S,0,.075,.26,3); pino(*ESC['rk'],.06,.22,3); pino(*ESC['cc0'],.06,.16,3); g.placa([(.28,.38),(.56,.38),(.50,.52),(.34,.52)],cz-.09,cz+.09,'brilho',AM,0,3)
    if q<2: [g.tubo([[-.2,.40,cz+z],[.3,.50,cz+z],[.9,.40,cz+z],[1.5,.27,cz+z]],.017,'metal','#141516',5,osso=3) for z in(-.12,.12)]
    # ---- concha (pino em 0; boca para -y, dentes na ponta)
    wB=.46; pf=[(-.16,.34),(.10,.36),(.42,.26),(.74,-.02),(.90,-.42),(.86,-.80),(.70,-1.08)]; pp=[(-.16,.34),(-.16,-.04),(-.10,-.14)]; PB=pchip(range(7),[p[0] for p in pf]),pchip(range(7),[p[1] for p in pf]); k=np.linspace(0,6,(13,7,4)[q]); C=np.c_[PB[0](k),PB[1](k)]; tb=un(np.gradient(C,axis=0)); nb=np.c_[-tb[:,1],tb[:,0]]; nb*=np.sign((nb*(C-[.2,-.3])).sum(1))[:,None]; AÇ='#6a645c'
    g.grade([np.c_[C,0*k+cz-wB],np.c_[C,0*k+cz+wB]],[np.c_[nb,0*k]]*2,'metal',AÇ,None,4); g.grade([np.c_[C-nb*.025,0*k+cz-wB],np.c_[C-nb*.025,0*k+cz+wB]],[np.c_[-nb,0*k]]*2,'metal','#4a3a30',None,4)
    lado=[tuple(p) for p in C]+[(-.10,-.14)]
    for z,sg in((cz+wB,1),(cz-wB,-1)): z0_,z1_=sorted((z,z-sg*.03)); g.placa(lado,z0_,z1_,'metal','#655f57',.004 if Q0 else 0,4)
    g.caixa([-.18,-.12,cz-wB],[-.14,.34,cz+wB],'metal',AÇ,.0,4); g.placa([(.62,-1.06),(.90,-.72),(.93,-.72),(.72,-1.13)],cz-wB-.02,cz+wB+.02,'metal','#7c7872',.0,4)
    for z in np.linspace(-wB+.06,wB-.06,5): g.placa([(.60,-1.03),(.74,-.98),(.63,-1.30),(.58,-1.31)],cz+z-.035,cz+z+.035,'metal','#a39f98',.008 if Q0 else 0,4)
    for z in(-.17,.17): g.placa([(-.12,-.10),(.12,-.10),(.20,.34),(.06,.46),(-.12,.44)],cz+z-.03,cz+z+.03,'metal','#77716a',.0,4)
    pino(0,0,.085,.24,4); pino(*ESC['ear'],.06,.22,4)
    # terra na concha
    n=6; X=np.linspace(-.10,.72,n+1); T_=[[x,-.14-(x+.10)/.82*.80+.30*math.sin(math.pi*(i+.3)/(n+.6))*math.cos((j-2)*.62)] for i,x in enumerate(X) for j in range(5)]; P=A_([[*T_[i*5+j],cz+(j-2)*wB/2*.96] for i in range(n+1) for j in range(5)]).reshape(n+1,5,3); r=np.random.default_rng(4); P[1:-1,1:-1]+=r.normal(0,.025,(n-1,3,3)); nn=un(np.cross(np.gradient(P,axis=0),np.gradient(P,axis=1))); nn*=np.sign((nn*[-.7,-1,0]).sum(-1,keepdims=True)+1e-9)*-1; nn*=np.sign((nn@[-.7,-.7,0])[...,None]+1e-9); g.grade(P,nn,'terra','#ffffff',None,13)
    # ---- cilindros: corpo ao longo de +x a partir do pino; haste idem, da outra ponta
    HA='#d2d5d7'; PRr='#25272a'
    for (o0,o1,r,L0,L1,zs) in((5,6,.085,1.28,1.25,(cz-.33,cz+.33)),(7,8,.085,1.45,1.45,(cz,)),(9,10,.075,1.12,1.12,(cz,))):
        for z in zs: g.tubo([[0,0,z],[L0,0,z]],r,'metal' ,AM if o0==5 and False else PRr,12 if Q0 else 7,osso=o0); g.tubo([[L0-.06,0,z],[L0+.02,0,z]],r*1.15,'metal','#3a3d40',12 if Q0 else 7,osso=o0); g.tubo([[0,0,z],[L1,0,z]],r*.52,'brilho',HA,10 if Q0 else 6,osso=o1); q<2 and g.torno([(.05,-.06),(.10,-.06),(.10,.06),(.05,.06)],[0,0,1],[0,0,z],'metal','#3a3d40',10,o1)
    for z in(-.19,.19): g.placa([(-.04,-.05),(ESC['rl']+.04,-.045),(ESC['rl']+.04,.045),(-.04,.05)],cz+z-.02,cz+z+.02,'metal','#3a3d40',0,11)
    for z in(-.11,.11): g.placa([(-.05,-.06),(ESC['ll']+.05,-.06),(ESC['ll']+.05,.06),(-.05,.06)],cz+z-.03,cz+z+.03,'metal','#4a4d50',0,12)
    return g
def ex_pinta(at):
    A=(220,154,18); K=(20,21,23)
    t=at.poe(Tela('ed',2.22,.62,150,A,TI)); [t.lin([(x,.01),(x,.61)],.009,(60,44,10)) for x in(.74,1.46)]; t.ret(.08,.10,.66,.46,(30,31,32),FO,.03); [t.lin([(.10,y),(.64,y)],.014,(70,72,74)) for y in np.arange(.14,.45,.045)]; t.ret(1.55,.10,2.14,.16,K); t.eli(1.40,.32,.025,.025,K); t.eli(.70,.32,.025,.025,K); t.texto(1.10,.34,'313',.20,K); t.ret(1.60,.30,1.76,.50,(236,232,210),FO,.01); t.pol([(1.68,.47),(1.62,.33),(1.74,.33)],(230,150,20))
    t=at.poe(Tela('ee',.80,.74,150,A,TI)); t.ret(.08,.08,.72,.60,(30,31,32),FO,.03); [t.lin([(.10,y),(.70,y)],.014,(70,72,74)) for y in np.arange(.12,.60,.045)]
    t=at.poe(Tela('ect',2.56,.80,130,A,TI)); K2=(26,26,27)
    for i in range(-2,15): x=i*.20; t.pol([(x,.0),(x+.10,.0),(x+.24,.14),(x+.14,.14)],K2)
    t.lin([(0,.145),(2.56,.145)],.008,(60,44,10)); [t.lin([(x,.15),(x,.80)],.008,(120,84,10)) for x in(.42,2.14)]; t.texto(1.28,.44,'GESTOR',.23,K); [t.ret(x,.20,x+.16,.26,(170,22,16),FO,.01) for x in(.12,2.28)]; [t.eli(x,.70,.035,.035,K) for x in(.80,1.76)]; t.grad(0,0,2.56,.80,(255,255,255),(255,255,255)) if False else None
    t=at.poe(Tela('elg',1.10,.32,150,A,TI)); t.ret(.02,.05,1.08,.27,K); t.texto(.55,.16,'GESTOR',.15,(236,236,230))
def pose_esc(a1,a2,a3,sw=0):
    E=ESC; R=lambda a,p:rot('z',a,(p[0],p[1],0)); H=rot('y',sw); L=H@R(a1,E['P1']); S=L@R(a2,(E['B'],0)); C=S@R(a3,(E['S'],0)); p=lambda M,q:(M@np.array([*q,0,1]))
    Hi=np.linalg.inv(H); loc=lambda M,q:(Hi@M@np.array([*q,0,1]))[:2]; d=dict(); d[1]=H;d[2]=L;d[3]=S;d[4]=C;d[13]=C
    def cil(a,b,i,j): t=math.atan2(b[1]-a[1],b[0]-a[0]); d[i]=H@R(t,a); d[j]=H@R(t+math.pi,b)
    cil(E['cb0'],loc(L,E['cb1']),5,6); cil(loc(L,E['cs0']),loc(S,E['cs1']),7,8); k=loc(S,E['rk']); e=loc(C,E['ear']); D=e-k; r,l=E['rl'],E['ll']; q=min(np.linalg.norm(D),r+l-.001); h=(r*r-l*l+q*q)/(2*q); w=math.sqrt(max(r*r-h*h,0)); u=D/np.linalg.norm(D); n=np.array([-u[1],u[0]]); 
    J=[k+u*h+n*w*s for s in(1,-1)]; w0=loc(S,(1.2,.8)); J=min(J,key=lambda j:np.linalg.norm(j-w0)); d[11]=H@R(math.atan2(*(J-k)[::-1]),k); d[12]=H@R(math.atan2(*(e-J)[::-1]),J); cil(loc(S,E['cc0']),J,9,10); return d
if __name__=='__main__':
    at=Atlas(2048); on_pinta(at); cb_pinta(at); ex_pinta(at); from carros import rodas_pintadas; rodas_pintadas(at); at.monta(); at.im.save('atlas2.png'); print(at.im.size); print('onF',[onibus('F',at,q).nt for q in(0,1,2)],'onT',[onibus('T',at,q).nt for q in(0,1,2)],'basc',[basculante(at,q).nt for q in(0,1,2)],'bet',[betoneira(at,q).nt for q in(0,1,2)],'esc',[escavadeira(at,q).nt for q in(0,1,2)])
