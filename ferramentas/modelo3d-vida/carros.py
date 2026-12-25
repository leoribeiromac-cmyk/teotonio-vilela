# carros de passeio, picape e furgão: casca por laços (frente, lado, traseira) + cabine + rodas, com pintura desenrolada no atlas
# frente em +x, chão em y=0. d = distância medida do para-choque dianteiro
import numpy as np,math
from pecas import *
G90=math.pi/2
def laco(S,df,Lf,nf,dr,Lr,nr,hw,L,bar=.022):
    """meia volta: S 0..1 frente (centro->canto), 1..2 lado, 2..3 traseira (canto->centro)"""
    S=A_(S); f=np.clip(S,0,1)*G90; t=np.clip(3-S,0,1)*G90; c=lambda a,n:np.abs(np.cos(a))**(2/n); s=lambda a,n:np.abs(np.sin(a))**(2/n)
    d=np.where(S<1,df+Lf*(1-c(f,nf)),np.where(S>2,L-dr-Lr*(1-c(t,nr)),df+Lf+(np.clip(S,1,2)-1)*(L-dr-Lr-df-Lf))); z=np.where(S<1,hw*s(f,nf),np.where(S>2,hw*s(t,nr),hw)); return d,z*(1-bar*((d-L*.5)/(L*.5))**2)
CAR=dict(
 hatch=dict(L=3.98,W=1.72,H=1.475,r=.305,ax=(.80,3.33),sill=[(0,.21),(.25,.18),(.6,.20),(1.2,.225),(2.8,.225),(3.5,.21),(3.98,.27)],sh=[(0,.70),(.12,.745),(.35,.81),(.7,.875),(1.0,.905),(1.5,.935),(2.4,.965),(3.2,.995),(3.7,1.01),(3.98,1.0)],
   cap=[(0,.70),(.12,.77),(.35,.865),(.7,.945),(.98,.99),(1.2,1.0)],df=[(0,.13),(.12,.035),(.3,.0),(.5,.0),(.68,.025),(.84,.09),(1,.17)],dr=[(0,.10),(.12,.02),(.35,0),(.55,.01),(.75,.045),(1,.075)],hw=[(0,.90),(.1,.955),(.3,.985),(.55,1),(.78,1.0),(.92,.975),(1,.94)],
   vb=(.93,.42,2.4,.055,.30,3.0,.905),vt=(1.70,.20,2.6,.30,.12,3.2,.665),re=[(1.70,1.385),(2.0,1.432),(2.6,1.44),(3.2,1.415),(3.70,1.36)],co=.035,capo=1.05,ap=.055,portas=(1.16,2.13,2.97),dlo=(1.03,1.86),cor_b=0),
 sedan=dict(L=4.54,W=1.76,H=1.47,r=.315,ax=(.90,3.56),sill=[(0,.21),(.25,.17),(.7,.19),(1.3,.215),(3.0,.215),(3.9,.21),(4.54,.27)],sh=[(0,.68),(.12,.72),(.4,.79),(.8,.855),(1.15,.89),(1.7,.92),(2.7,.95),(3.5,.975),(4.1,1.0),(4.54,1.0)],
   cap=[(0,.68),(.12,.745),(.4,.835),(.8,.915),(1.12,.965),(1.4,.975),(3.7,1.03),(4.1,1.055),(4.42,1.075),(4.54,1.05)],df=[(0,.14),(.12,.035),(.3,0),(.5,.0),(.68,.03),(.84,.11),(1,.21)],dr=[(0,.12),(.12,.025),(.35,0),(.6,.03),(.8,.05),(1,.06)],hw=[(0,.90),(.1,.955),(.3,.985),(.55,1),(.78,1.0),(.92,.975),(1,.94)],
   vb=(1.06,.45,2.4,.62,.40,2.6,.895),vt=(1.90,.20,2.6,1.20,.16,2.8,.645),re=[(1.90,1.375),(2.2,1.425),(2.7,1.435),(3.1,1.42),(3.35,1.385)],co=.035,capo=1.15,ap=.055,portas=(1.28,2.28,3.15),dlo=(1.03,1.90),deck=1),
 suv=dict(L=4.27,W=1.79,H=1.62,r=.335,ax=(.84,3.44),sill=[(0,.29),(.25,.25),(.6,.26),(1.2,.27),(3.0,.27),(3.7,.27),(4.27,.33)],sh=[(0,.84),(.1,.88),(.35,.94),(.7,.985),(1.0,1.01),(1.6,1.035),(2.6,1.065),(3.4,1.10),(3.9,1.12),(4.27,1.11)],
   cap=[(0,.84),(.1,.905),(.35,.99),(.7,1.045),(.98,1.08),(1.2,1.09)],df=[(0,.12),(.12,.03),(.3,0),(.55,0),(.75,.015),(.88,.05),(1,.12)],dr=[(0,.10),(.12,.02),(.35,0),(.55,.01),(.75,.05),(1,.08)],hw=[(0,.91),(.1,.965),(.3,.99),(.55,1),(.78,1.0),(.92,.975),(1,.94)],
   vb=(.90,.38,2.5,.07,.28,3.2,.905),vt=(1.58,.20,2.7,.28,.12,3.4,.68),re=[(1.58,1.525),(1.9,1.572),(2.5,1.585),(3.3,1.57),(4.0,1.515)],co=.035,capo=1.02,ap=.055,portas=(1.18,2.18,3.03),dlo=(1.03,1.93),plast=1,rack=1),
 picape=dict(L=4.46,W=1.74,H=1.58,r=.32,ax=(.82,3.56),sill=[(0,.27),(.25,.23),(.6,.25),(1.2,.26),(3.0,.26),(3.8,.28),(4.46,.36)],sh=[(0,.77),(.1,.81),(.35,.87),(.7,.925),(1.0,.955),(1.6,.985),(2.8,1.01),(3.2,1.03),(4.46,1.045)],
   cap=[(0,.77),(.1,.835),(.35,.93),(.7,1.0),(.98,1.04),(1.2,1.05)],df=[(0,.12),(.12,.03),(.3,0),(.5,0),(.7,.02),(.86,.07),(1,.15)],dr=[(0,.05),(.12,.0),(.35,0),(.6,.02),(1,.025)],hw=[(0,.91),(.1,.96),(.3,.985),(.55,1),(.78,1),(.92,.98),(1,.955)],
   vb=(.92,.40,2.4,1.36,.12,5.,.905),vt=(1.62,.20,2.6,1.50,.10,5.,.675),re=[(1.62,1.475),(1.9,1.525),(2.4,1.54),(2.96,1.52)],co=.035,capo=1.04,ap=.055,portas=(1.18,2.16,2.86),dlo=(1.03,1.965),bed=(3.17,4.40),nrb=6.,plast=1),
 furgao=dict(L=5.55,W=2.02,H=2.46,r=.34,ax=(.92,4.35),sill=[(0,.30),(.25,.24),(.6,.27),(1.2,.29),(4.0,.29),(5.0,.31),(5.55,.36)],sh=[(0,.94),(.1,1.0),(.3,1.10),(.6,1.19),(.9,1.24),(1.5,1.26),(5.55,1.26)],
   cap=[(0,.94),(.1,1.03),(.3,1.15),(.6,1.26),(.85,1.33),(1.0,1.35)],df=[(0,.10),(.12,.02),(.3,0),(.55,.01),(.8,.05),(1,.14)],dr=[(0,.05),(.12,.0),(.35,0),(1,.012)],hw=[(0,.93),(.1,.975),(.3,.995),(.55,1),(.8,1),(1,.985)],
   vb=(.72,.34,2.6,.02,.10,6.,.975),vt=(1.42,.26,2.8,.06,.12,6.,.875),re=[(1.42,2.24),(1.9,2.36),(3.0,2.39),(5.5,2.38)],co=.05,capo=.90,ap=.02,portas=(1.02,2.05,3.35),dlo=(1.03,1.24),nrb=6.,fechado=1),
 # hatch quadrado dos anos 90: frente em pé, vidro em pé, para-choque preto
 popular=dict(L=3.72,W=1.61,H=1.42,r=.282,ax=(.70,3.02),sill=[(0,.25),(.25,.21),(.6,.21),(1.2,.225),(2.8,.225),(3.3,.23),(3.72,.29)],sh=[(0,.80),(.15,.83),(.5,.86),(1.0,.885),(1.6,.90),(2.6,.91),(3.3,.915),(3.72,.91)],
   cap=[(0,.80),(.12,.845),(.35,.885),(.7,.925),(1.05,.955),(1.3,.96)],df=[(0,.05),(.10,.0),(.36,.0),(.40,.035),(.75,.05),(1,.085)],dr=[(0,.05),(.10,.0),(.36,.0),(.40,.035),(.75,.05),(1,.06)],hw=[(0,.93),(.1,.975),(.36,.99),(.42,.985),(.6,1),(.8,.99),(1,.955)],
   vb=(1.02,.24,3.4,.07,.20,4.6,.915),vt=(1.55,.15,3.6,.42,.12,4.8,.74),re=[(1.55,1.365),(1.8,1.395),(2.4,1.405),(3.0,1.395),(3.4,1.355)],co=.025,capo=1.08,ap=.055,portas=(1.10,2.12,2.80),dlo=(1.03,1.90),nrb=4.6,nfr=4.4,Lfr=.42,velho=1),
 # utilitário grande, de sete lugares
 jipao=dict(L=4.74,W=1.86,H=1.76,r=.375,ax=(.90,3.72),sill=[(0,.36),(.25,.31),(.6,.32),(1.2,.33),(3.4,.33),(4.2,.34),(4.74,.40)],sh=[(0,.97),(.1,1.01),(.35,1.06),(.7,1.095),(1.0,1.11),(1.6,1.13),(3.0,1.15),(4.2,1.17),(4.74,1.165)],
   cap=[(0,.97),(.1,1.05),(.35,1.13),(.7,1.18),(1.05,1.205),(1.3,1.21)],df=[(0,.10),(.12,.02),(.3,0),(.6,0),(.8,.012),(.92,.04),(1,.09)],dr=[(0,.08),(.12,.015),(.35,0),(.6,.005),(1,.03)],hw=[(0,.92),(.1,.97),(.3,.99),(.55,1),(.78,1.0),(.92,.985),(1,.955)],
   vb=(1.02,.36,2.7,.04,.20,4.4,.915),vt=(1.66,.20,2.9,.16,.12,4.6,.74),re=[(1.66,1.655),(2.0,1.71),(2.8,1.725),(3.8,1.715),(4.5,1.68)],co=.035,capo=1.10,ap=.055,portas=(1.26,2.32,3.24),dlo=(1.03,1.955),plast=1,rack=1,nrb=4.4,nfr=3.4,Lfr=.62))
class Carro:
    def __init__(s,k):
        s.k=k; p=s.p=CAR[k]; s.L=p['L']; s.hw0=p['W']/2; f=lambda n:pchip(*zip(*p[n])); s.sill,s.sh,s.cap,s.df,s.dr,s.hw,s.re=[f(n) for n in('sill','sh','cap','df','dr','hw','re')]; s.Hc=.74 if k!='furgao' else .95; s.nrb=p.get('nrb',3.2); s.nfr=p.get('nfr',2.7); s.Lfr=p.get('Lfr',.74)
        S=np.linspace(0,3,1201); s.SS=S; P=s.corpo(S,np.full_like(S,.55)); s.sc=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; P=s.vid(S,np.full_like(S,.4)); s.sv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; a,b=s.vid(np.array([1.4]),np.array([0.])),s.vid(np.array([1.4]),np.array([1.])); s.Hv=float(np.linalg.norm(a-b)); s.Cc,s.Cv=s.sc[-1],s.sv[-1]
    def corpo(s,S,v):
        S,v=np.broadcast_arrays(A_(S),A_(v)); hw=s.hw0*s.hw(v); d,z=laco(S,s.df(v),s.Lfr+.0*v,s.nfr,s.dr(v),.46,s.nrb,hw,s.L); y=s.sill(d)*(1-v)+s.sh(d)*v
        g=lambda c,w:np.exp(-((v-c)/w)**2); lado=np.clip((S-.95)/.12,0,1)*np.clip((2.08-S)/.12,0,1); z=z+lado*s.hw0*(.012*g(.80,.10)-.022*g(.40,.18)); return np.stack([s.L/2-d,y,z],-1)
    def vid(s,S,u):
        S,u=np.broadcast_arrays(A_(S),A_(u)); b,t=s.p['vb'],s.p['vt']; d0,z0=laco(S,b[0],b[1],b[2],b[3],b[4],b[5],s.hw0*b[6],s.L,.02); d1,z1=laco(S,t[0],t[1],t[2],t[3],t[4],t[5],s.hw0*t[6],s.L,.02); y0=s.sh(d0)-.015; 
        fr=np.clip((1-S)/.5,0,1); y0=y0+fr*(np.maximum(s.cap(d0),s.sh(d0))-s.sh(d0))*np.clip(1-z0/s.hw0,0,1); y1=s.re(d1); q=np.sin(np.pi*u); lado=np.clip((S-.8)/.25,0,1)*np.clip((2.2-S)/.25,0,1)
        return np.stack([s.L/2-(d0*(1-u)+d1*u-.035*q*(1-np.clip(S,0,1))+.03*q*np.clip(S-2,0,1)),y0*(1-u)+y1*u+.0*q,z0*(1-u)+z1*u+.028*q*lado],-1)
    @staticmethod
    def norm(f,S,v):
        e=2e-3; S,v=np.broadcast_arrays(A_(S),A_(v)); a=f(np.minimum(S+e,3),v)-f(np.maximum(S-e,0),v); b=f(S,np.minimum(v+e,1))-f(S,np.maximum(v-e,0)); n=np.cross(a,b); m=S<.004; n[m]=np.cross((f(np.full_like(S,.02),v)-f(np.zeros_like(S),v))*[0,0,1],b)[m]; m=S>2.996; n[m]=np.cross((f(np.full_like(S,3.),v)-f(np.full_like(S,2.98),v))*[0,0,1],b)[m]; n=un(n); c=f(S,v)-np.array([0,.6,0]); return n*np.sign((n*c*[1,.2,1]).sum(-1,keepdims=True)+1e-9)
    # ----- do mundo para o painel desenrolado
    def pv(s,S,v): return np.stack([np.interp(S,s.SS,s.sc),A_(v)*s.Hc],-1)
    def pg(s,S,u): return np.stack([np.interp(S,s.SS,s.sv),A_(u)*s.Hv],-1)
    def _v(s,d,y): return np.clip((y-s.sill(d))/(s.sh(d)-s.sill(d)),0,1)
    def lado(s,P,n=6):
        o=[]
        for d,y in sub(P,n): v=float(s._v(d,y)); q=s.corpo(s.SS,np.full_like(s.SS,v)); o.append(s.pv(np.interp(s.L/2-d,q[::-1,0],s.SS[::-1]),v))
        return o
    def frente(s,P,n=4,tras=False):
        o=[]
        for z,y in sub(P,n):
            v=.5
            for _ in range(4): i=s.SS>=2 if tras else s.SS<=1; q=s.corpo(s.SS[i],np.full(i.sum(),v)); S=np.interp(z,q[::-1,2],s.SS[i][::-1]) if tras else np.interp(z,q[:,2],s.SS[i]); d=s.L/2-float(s.corpo(np.array([S]),np.array([v]))[0,0]); v=float(s._v(d,y))
            o.append(s.pv(S,v))
        return o
    def tras(s,P,n=4): return s.frente(P,n,True)
    def vidro(s,P,n=5):
        """(d,y) na lateral da cabine"""
        o=[]
        for d,y in sub(P,n):
            u=.5
            for _ in range(5): q=s.vid(s.SS,np.full_like(s.SS,u)); S=np.interp(s.L/2-d,q[::-1,0],s.SS[::-1]); a,b=[s.vid(np.array([S]),np.array([k]))[0,1] for k in(0.,1.)]; u=np.clip((y-a)/(b-a),0,1)
            o.append(s.pg(S,u))
        return o
def sub(P,n):
    P=[A_(p) for p in P]; o=[]
    for a,b in zip(P[:-1],P[1:]): o+=[a+(b-a)*k/n for k in range(n)]
    return o+[P[-1]]
fe=lambda P:list(P)+[P[0]]
def pinta(c,at,ppm=170):
    """desenha a faixa do corpo e a da cabine"""
    k,p=c.k,c.p; t=at.poe(Tela(k+'_c',c.Cc,c.Hc,ppm)); g=at.poe(Tela(k+'_v',c.Cv,c.Hv,ppm)); velho=c.p.get('velho')
    # a chapa já nasce com volume: escurece para baixo, sob o vinco e sob o friso do vidro
    H_=c.Hc
    for y0_,y1_,a_,b_ in((0,.34,.70,.96),(.34,.52,.96,1.),(.60,.70,1.,.86),(.70,.735,.86,1.),(.955,1.,1.,.84)): t.grad(0,H_*y0_,c.Cc,H_*y1_,(a_,)*3,(b_,)*3)
    def vao(P,e_=.0135):
        for w_,k_ in((.075,.93),(.042,.80)): t.lin(P,w_,tuple(int(255*k_) for _ in range(3)),TI)
        t.lin([(x_+.008,y_-.004) for x_,y_ in P],.010,(255,255,255),TI); t.lin(P,e_,(10,10,11))
    velho=p.get("velho"); PR=(14,14,15); FR=(34,35,37); L=c.L; r=p['r']; W=c.hw0; sg=c.sill; sh=c.sh; Y=lambda d,v:float(sg(d)*(1-v)+sh(d)*v); pl=p.get('plast')
    # ---- parte de baixo escura (saia, para-choque)
    if pl:
        for x in p['ax']: a=np.linspace(-.12*math.pi,1.12*math.pi,26); t.pol(c.lado([(x+(r+.135)*math.cos(q),r+(r+.135)*math.sin(q)) for q in a],1),FR)
        t.pol(c.lado(fe([(p['ax'][0]+r,.12),(p['ax'][1]-r,.12),(p['ax'][1]-r,Y(2.4,.21)),(p['ax'][0]+r,Y(1.6,.21))])),FR); t.pol(c.frente(fe([(0,.1),(W,.1),(W,Y(.1,.26)),(0,Y(0,.24))])),FR); t.pol(c.tras(fe([(0,.1),(W,.1),(W,Y(L,.34)),(0,Y(L,.36))])),FR)
        if k=='furgao': t.pol(c.lado(fe([(1.3,Y(2,.40)),(5.3,Y(4,.40)),(5.3,Y(4,.50)),(1.3,Y(2,.50))])),FR)
    else: t.pol(c.lado(fe([(1.0,.1),(L-1.0,.1),(L-1.0,Y(2.4,.055)),(1.0,Y(1.6,.055))])),(20,20,21))
    # ---- frente
    yb,yt=Y(0,.0),Y(0,1.); h=yt-yb; fy=lambda q:yb+h*q
    if k=='hatch': gr=[(0,fy(.70)),(.40,fy(.71)),(.46,fy(.78)),(.42,fy(.82)),(0,fy(.80))]; bx=[(0,fy(.12)),(.40,fy(.12)),(.50,fy(.24)),(.44,fy(.46)),(0,fy(.48))]; fa=[(.46,.80),(.49,.665),(.66,.635),(.80,.70)]
    if k=='sedan': gr=[(0,fy(.56)),(.44,fy(.60)),(.50,fy(.72)),(.44,fy(.80)),(0,fy(.79))]; bx=[(0,fy(.10)),(.46,fy(.10)),(.60,fy(.20)),(.54,fy(.36)),(0,fy(.38))]; fa=[(.50,.79),(.53,.67),(.68,.645),(.82,.71)]
    if k=='suv': gr=[(0,fy(.52)),(.48,fy(.54)),(.55,fy(.70)),(.50,fy(.80)),(0,fy(.82))]; bx=[(0,fy(.10)),(.46,fy(.10)),(.56,fy(.22)),(.50,fy(.36)),(0,fy(.38))]; fa=[(.55,.80),(.56,.655),(.72,.63),(.84,.70)]
    if k=='picape': gr=[(0,fy(.55)),(.46,fy(.57)),(.52,fy(.70)),(.47,fy(.80)),(0,fy(.81))]; bx=[(0,fy(.10)),(.46,fy(.10)),(.56,fy(.22)),(.50,fy(.38)),(0,fy(.40))]; fa=[(.52,.80),(.54,.65),(.70,.62),(.82,.69)]
    if k=='jipao': gr=[(0,fy(.50)),(.50,fy(.51)),(.56,fy(.56)),(.56,fy(.80)),(.50,fy(.85)),(0,fy(.86))]; bx=[(0,fy(.10)),(.52,fy(.10)),(.62,fy(.22)),(.56,fy(.36)),(0,fy(.38))]; fa=[(.58,.82),(.58,.60),(.74,.585),(.87,.64)]
    if k=='popular': gr=[(0,fy(.56)),(.43,fy(.56)),(.43,fy(.60)),(.43,fy(.84)),(0,fy(.84))]; bx=[(0,fy(.10)),(.40,fy(.10)),(.42,fy(.14)),(.40,fy(.24)),(0,fy(.24))]; fa=[(.44,.84),(.44,.56),(.66,.56),(.72,.58)]
    if velho:   # para-choque preto de ponta a ponta, friso na porta e saia sem pintura
        PC=(33,34,36); t.pol([(0,H_*.02),(c.pv(1.12,0)[0],H_*.02),(c.pv(1.12,0)[0],H_*.40),(0,H_*.40)],PC); t.pol([(c.pv(1.93,0)[0],H_*.02),(c.Cc,H_*.02),(c.Cc,H_*.40),(c.pv(1.93,0)[0],H_*.40)],PC)
        for y_,q_ in((.40,(12,12,13)),(.30,(58,60,62)),(.22,(20,20,21))): t.lin([(0,H_*y_),(c.pv(1.12,0)[0],H_*y_)],.010,q_); t.lin([(c.pv(1.93,0)[0],H_*y_),(c.Cc,H_*y_)],.010,q_)
        t.lin(c.lado([(.98,Y(1,.47)),(2.72,Y(2.7,.47))]),.042,(26,27,28)); t.lin(c.lado([(.98,Y(1,.49)),(2.72,Y(2.7,.49))]),.008,(70,72,74))
    if k=='furgao': gr=[(0,fy(.42)),(.52,fy(.44)),(.60,fy(.56)),(.55,fy(.66)),(0,fy(.67))]; bx=[(0,fy(.08)),(.60,fy(.08)),(.70,fy(.18)),(.62,fy(.30)),(0,fy(.32))]; fa=[(.64,.86),(.62,.60),(.80,.56),(.95,.66)]
    for q,cr in((bx,0),(gr,1)):
        t.pol(c.frente(fe(q)),PR); y0,y1=min(a[1] for a in q),max(a[1] for a in q); xm=max(a[0] for a in q)
        for i in range(1,5): y=y0+(y1-y0)*i/5; x=xm*.90; t.lin(c.frente([(0,y),(x,y)]),.009,(46,48,50) if cr else (30,31,32))
        if cr: t.lin(c.frente(fe(q)),.014,(168,172,176) if k!='furgao' else (40,41,43),VI if k!='furgao' else FO)
    t.eli(*c.frente([(0,(gr[0][1]+gr[-1][1])/2),(0.01,(gr[0][1]+gr[-1][1])/2)],1)[0],.055,.036,(196,200,204),VI)
    t.pol(c.frente(fe([(0,fy(.40)),(.20,fy(.40)),(.20,fy(.40)+.125),(0,fy(.40)+.125)])),(214,215,212)); t.pol(c.frente(fe([(0,fy(.40)+.098),(.20,fy(.40)+.098),(.20,fy(.40)+.125),(0,fy(.40)+.125)])),(30,58,130)); [t.pol(c.frente(fe([(z,fy(.40)+.02),(z+.026,fy(.40)+.02),(z+.026,fy(.40)+.082),(z,fy(.40)+.082)]),1),(70,72,76)) for z in(.012,.058,.104,.150)]
    # farol: carcaça escura, refletor claro, projetor e luz diurna; dobra na lateral
    (z0,v0),(z1,v1),(z2,v2),(z3,v3)=fa; dc=.40 if k!='furgao' else .46; sf=lambda z:math.asin(min(1,z/W)**(c.nfr/2))/G90; F=[c.pv(q_,w_) for q_,w_ in sub([(sf(z0),v0),(sf(z1),v1),(sf(z2),v2),(.90,v3),(1.035,v3+.085),(1.03,v3+.135),(.88,v3+.17),(.70,v0+.055),(sf(z0),v0)],4)]
    if velho:
        x0_,x1_=c.pv(sf(.455),0)[0],c.pv(sf(.70),0)[0]; y0_,y1_=H_*.575,H_*.835; t.ret(x0_-.012,y0_-.012,x1_+.175,y1_+.012,(16,17,18),FO,.01); t.ret(x0_,y0_,x1_,y1_,(176,184,190),VI,.012); [t.lin([(x_,y0_+.008),(x_,y1_-.008)],.006,(120,128,134),VI) for x_ in np.arange(x0_+.022,x1_-.01,.024)]; t.eli((x0_+x1_)/2,(y0_+y1_)/2,.052,.050,(246,248,250),VI); t.eli((x0_+x1_)/2,(y0_+y1_)/2,.022,.022,(120,130,138),VI); t.ret(x1_+.012,y0_,x1_+.165,y1_,(222,132,38),VI,.012); [t.lin([(x_,y0_+.008),(x_,y1_-.008)],.005,(180,96,22),VI) for x_ in np.arange(x1_+.03,x1_+.16,.022)]
    else:
        t.pol(F,(22,24,27),VI); ce=np.mean(F,0); t.pol([ce+(A_(q)-ce)*[.88,.72] for q in F],(170,178,184),VI); t.pol([ce+(A_(q)-ce)*[.46,.44]+[-.075,-.004] for q in F],(236,240,243),VI); t.eli(*(ce+[-.085,-.004]),.040,.040,(60,68,76),VI); t.eli(*(ce+[-.085,-.004]),.028,.028,(240,246,250),VI); t.eli(*(ce+[.105,.012]),.026,.022,(214,150,60),VI); t.lin(F[2:14],.011,(250,252,255),VI)
        # refletor facetado e a moldura escura que dá profundidade
        for h_ in(.18,.34,.50,.66,.82): i_=min(int(h_*len(F)*.5),len(F)-1); t.lin([ce+(F[i_]-ce)*.80,ce+(F[i_]-ce)*.42],.005,(112,120,126),VI)
        t.lin(list(F)+[F[0]],.010,(12,13,14),FO)
    if not velho: t.eli(*c.frente([(.60 if k!='furgao' else .74,fy(.27))],1)[0],.050,.040,(20,21,22),VI); t.eli(*c.frente([(.60 if k!='furgao' else .74,fy(.27))],1)[0],.032,.028,(205,212,216),VI)
    t.lin(c.frente([(0,fy(.94) if k!='furgao' else fy(.80)),(z0*.9,fy(.94) if k!='furgao' else fy(.80)),(z0,fy(v0)+.01)]),.007,(26,27,28))
    t.lin(c.lado([(dc*.95,Y(dc,.78)),(p['ax'][0]-r-.03,Y(.4,.62)),(p['ax'][0]-r-.05,Y(.4,.5))]),.006,(26,27,28))
    # ---- portas, maçaneta, vinco
    a,b,d=p['portas']; ax=p['ax']; arc=ax[1]-r-.09; DE=(18,18,19); e=.0085; VB=.235 if pl else .075
    if k!='furgao':
        vao(c.lado([(a+.02,Y(a,1.)),(a-.02,Y(a,.72)),(a-.01,Y(a,.35)),(a+.05,Y(a,VB+.03)),(a+.12,Y(a,VB)),(b-.06,Y(b,VB)),(b,Y(b,VB+.05)),(b+.015,Y(b,.5)),(b,Y(b,1.))])); vao(c.lado([(b+.01,Y(b,VB+.04)),(b+.07,Y(b,VB)),(arc-.12,Y(d,VB)),(arc-.04,Y(d,VB+.07)),(arc+.02,Y(d,max(.34,VB+.12))),(arc+.12,Y(d,.58)),(d+.03,Y(d,.78)),(d,Y(d,1.))]))
        hs=[(b-.20,.80),(min(d-.16,arc+.05),.81)]
    else:
        vao(c.lado([(a+.05,Y(a,1.)),(a-.02,Y(a,.7)),(a+.05,Y(a,.40)),(a+.20,Y(a,.10)),(b-.05,Y(b,.09)),(b,Y(b,.2)),(b,Y(b,1.))])); vao(c.lado([(b+.03,Y(b,1.)),(b+.03,Y(b,.12)),(d,Y(d,.12)),(d,Y(d,1.))])); t.lin(c.lado([(b+.1,Y(b,.93)),(4.9,Y(4,.93))]),.02,(30,31,32)); hs=[(b-.17,.82),(b+.18,.82)]
    for x,v in hs: q=c.lado([(x-.105,Y(x,v)),(x+.105,Y(x,v))],1); m=(A_(q[0])+q[1])/2; t.eli(m[0],m[1]-.004,.078,.028,(120,120,122),TI); t.ret(m[0]-.10,m[1]-.012,m[0]+.10,m[1]+.012,(255,255,255) if k!='furgao' else (44,45,47),TI if k!='furgao' else FO,.011); t.lin([(m[0]-.095,m[1]-.016),(m[0]+.095,m[1]-.016)],.006,(60,60,62),TI)
    t.eli(*c.lado([(L-.62,Y(L-.6,.80))],1)[0],.072,.066,(205,205,206),TI); t.eli(*c.lado([(L-.62,Y(L-.6,.80))],1)[0],.066,.060,(255,255,255),TI)
    q=c.lado([(ax[0]+r+.10,Y(1.1,.70))],1)[0]; t.ret(q[0]-.03,q[1]-.009,q[0]+.03,q[1]+.009,(226,140,40),VI,.008)
    # ---- traseira
    yb,yt=Y(L,0),Y(L,1.); h=yt-yb; fy=lambda q:yb+h*q
    if k=='jipao': la=[(.90,.50),(.74,.50),(.70,.54),(.70,.95),(.90,.97)]; ds=.22
    if k=='popular': la=[(.80,.45),(.56,.45),(.55,.47),(.55,.80),(.80,.82)]; ds=.17
    if k in('hatch','suv'): la=[(.86,.62),(.60,.60),(.44,.66),(.46,.80),(.86,.90)]; ds=.40
    if k=='sedan': la=[(.86,.66),(.56,.66),(.36,.72),(.38,.84),(.86,.92)]; ds=.40
    if k=='picape': la=[(.86,.42),(.70,.42),(.68,.44),(.68,.92),(.86,.94)]; ds=.17
    if k=='furgao': la=[(1.0,.36),(.86,.36),(.85,.38),(.85,.96),(1.0,.98)]; ds=.10
    st=lambda z:3-math.asin(min(1,z/(W if k in('furgao','popular','jipao') else .86*1.0))**(s_nr/2))/G90; s_nr=c.nrb; so={'picape':2.22,'furgao':2.2,'jipao':1.955,'popular':1.985}.get(k,1.90); vm,vM=la[0][1],la[-1][1]
    F=[c.pv(q_,w_) for q_,w_ in sub([(so,vm+.05),(2.06,vm),*[(st(z),v) for z,v in la[1:-1]],(2.06,vM),(so,vM-.03),(so-.012,(vm+vM)/2),(so,vm+.05)],3)]
    t.pol(F,(92,8,8),VI); ce=np.mean(F,0); t.pol([ce+(A_(q)-ce)*[.90,.80] for q in F],(156,14,12),VI); t.pol([ce+(A_(q)-ce)*[.74,.26] for q in F],(214,40,30),VI); t.eli(*c.pv(st(la[2][0]+.07) if k not in('picape','furgao') else st(la[2][0]+.075),(la[1][1]+la[3][1])/2+.01),.028,.028,(226,222,214),VI)
    # gomos: divisas escuras, faixa acesa em cima, pisca âmbar e ré branca embaixo; moldura em volta
    x_a,x_b=min(q[0] for q in F),max(q[0] for q in F); y_a,y_b=min(q[1] for q in F),max(q[1] for q in F)
    if velho or k in('jipao','furgao','picape'):
        w_=x_b-x_a; h_=y_b-y_a; t.ret(x_a+w_*.12,y_a+h_*.10,x_b-w_*.10,y_a+h_*.30,(226,224,216),VI,.008); t.ret(x_a+w_*.12,y_a+h_*.34,x_b-w_*.10,y_a+h_*.52,(224,128,34),VI,.008); t.ret(x_a+w_*.12,y_a+h_*.58,x_b-w_*.10,y_a+h_*.90,(206,30,22),VI,.008); t.eli((x_a+x_b)/2,y_a+h_*.74,min(.05,w_*.26),min(.05,h_*.12),(244,92,70),VI)
    else:
        for f_ in(.30,.55,.78): x_=x_a+(x_b-x_a)*f_; t.lin([(x_,ce[1]-(y_b-y_a)*.30),(x_+.012,ce[1]+(y_b-y_a)*.32)],.006,(84,8,8),VI)
        t.lin([ce+(A_(q)-ce)*[.80,.55] for q in F],.012,(246,84,60),VI)
    t.lin(list(F)+[F[0]],.012,(14,12,12),FO)
    t.lin(c.tras([(0,fy(.60 if k!='sedan' else .56)),(la[2][0]*W/.86*.99,fy(.60 if k!='sedan' else .56)),(W*.98,fy(.58))] if k not in('picape','furgao') else [(0,fy(.36)),(W*.98,fy(.36))]),.014,DE)
    y0=fy(.54) if velho else fy(.60) if k=='jipao' else fy(.66) if k=='hatch' else fy(.69) if k=='sedan' else fy(.30) if k in('picape','furgao') else fy(.66); w_=.21; t.pol(c.tras(fe([(0,y0-.012),(w_+.05,y0-.012),(w_+.03,y0+.150),(0,y0+.150)])),(38,39,41)); t.pol(c.tras(fe([(0,y0),(.20,y0),(.20,y0+.125),(0,y0+.125)])),(214,215,212)); t.pol(c.tras(fe([(0,y0+.098),(.20,y0+.098),(.20,y0+.125),(0,y0+.125)])),(30,58,130)); [t.pol(c.tras(fe([(z,y0+.02),(z+.026,y0+.02),(z+.026,y0+.082),(z,y0+.082)]),1),(70,72,76)) for z in(.012,.058,.104,.150)]
    if not pl and not velho: t.pol(c.tras(fe([(0,fy(.0)),(.62,fy(.0)),(.55,fy(.17)),(0,fy(.19))])),(30,31,32))
    for z in(.62,): q=c.tras([(z,fy(.25))],1)[0]; t.ret(q[0]-.05,q[1]-.014,q[0]+.05,q[1]+.014,(170,22,18),VI,.01)
    q=c.tras([(0.0,fy(.90) if k not in('picape',) else fy(.72)),(.16,fy(.90) if k!='picape' else fy(.72))],1); t.lin(q,.018,(186,190,194),VI)
    # ---- cabine
    VD=(15,18,21); BO=(9,9,10); S=lambda P,n=6:[c.pg(a_,b_) for a_,b_ in sub(P,n)]
    g.pol(S(fe([(0,.045),(.90,.045),(.90,.5),(.88,.95),(0,.95)])),BO); g.pol(S(fe([(0,.075),(.86,.085),(.86,.5),(.845,.90),(0,.90)])),(15,17,18),VI)
    # por trás do para-brisa: o vão do vidro traseiro, os dois encostos com apoio de cabeça e o painel
    for P_,c_ in(([(0,.44),(.70,.42),(.66,.70),(0,.72)],(58,64,68)),([(.24,.18),(.62,.18),(.58,.54),(.29,.54)],(34,34,35)),([(.35,.56),(.53,.56),(.51,.74),(.37,.74)],(27,27,28)),([(0,.075),(.86,.085),(.86,.20),(0,.24)],(48,49,50)),([(0,.075),(.86,.085),(.86,.12),(0,.14)],(10,10,11))): g.pol(S(fe(P_)),c_,VI)
    for a0,a1 in(((.10,.055),(.62,.13)),((.02,.055),(.30,.16))): g.lin(S([a0,a1]),.012,(12,12,13),FO)
    g.pol(S(fe([(0,.80),(.10,.80),(.10,.88),(0,.88)])),(10,10,11),VI)
    if k=='furgao':
        q0,q1=p['dlo']; g.pol(S(fe([(1.035,.05),(q1,.05),(q1,.80),(1.05,.80)])),BO); g.pol(S(fe([(1.045,.075),(q1-.008,.075),(q1-.008,.76),(1.06,.76)])),VD,VI); g.pol(S(fe([(1.12,.10),(1.20,.10),(1.195,.62),(1.13,.62)])),(30,31,33),VI)
        yb,yt=float(sh(b)),2.30; g.lin(c.vidro([(b,yb),(b,yt)]),e,DE); g.lin(c.vidro([(b+.03,yb),(b+.03,yt)]),e,DE); g.lin(c.vidro([(d,yb),(d,yt)]),e,DE); g.lin(c.vidro([(b+.03,yt),(d,yt)]),e,DE); g.lin(c.vidro([(a+.1,yb+.0),(a+.25,yt-.12),(b,yt-.02)]),e,DE)
        g.lin(S([(3,0),(3,.95)]),.012,DE); g.pol(S(fe([(2.35,.08),(2.94,.08),(2.94,.62),(2.36,.62)])),BO); g.pol(S(fe([(2.39,.10),(2.91,.10),(2.91,.60),(2.40,.60)])),VD,VI)
    else:
        q0,q1=p['dlo']; tr={'popular':[(q0,.04),(q1,.04),(q1+.005,.35),(q1-.02,.90),(1.06,.93),(1.03,.55)],'jipao':[(q0,.03),(q1,.03),(q1,.45),(q1-.01,.91),(1.06,.945),(1.03,.55)],'hatch':[(q0,.03),(q1,.03),(q1+.02,.35),(q1-.03,.90),(1.06,.945),(1.03,.55)],'sedan':[(q0,.03),(q1-.04,.03),(q1+.02,.40),(q1-.06,.88),(1.06,.945),(1.03,.55)],'suv':[(q0,.03),(q1,.06),(q1+.01,.45),(q1-.02,.90),(1.06,.945),(1.03,.55)],'picape':[(q0,.03),(q1,.03),(q1,.90),(1.06,.945),(1.03,.55)]}[k]
        ce=np.mean(tr,0); g.pol(S(fe(tr)),BO); g.pol(S(fe([ce+(A_(q)-ce)*[.975,.90] for q in tr])),VD,VI)
        # bancos e encostos atrás do vidro: mancha pouco mais clara
        yb=float(sh(2)); 
        for x in(b-.18,d-.22): g.pol(c.vidro(fe([(x-.02,yb+.02),(x+.16,yb+.02),(x+.20,yb+.17),(x+.05,yb+.18)]),2),(33,35,37),VI); g.pol(c.vidro(fe([(x+.10,yb+.21),(x+.20,yb+.21),(x+.22,yb+.31),(x+.13,yb+.31)]),2),(38,40,42),VI)
        yt=float(c.re(b)); g.pol(c.vidro(fe([(b-.055,yb-.01),(b+.045,yb-.01),(b+.075,yt+.01),(b-.0,yt+.01)]),4),(12,12,13),VI if k!='hatch' else FO)
        if k!='picape': x=d+.05 if k in('popular',) else d+.10 if k!='sedan' else d+.02; g.lin(c.vidro([(x,yb+.03),(x-.08,yt-.02)],4),.030,(12,12,13),FO)
        g.lin(S([(1.0,.030),(q1+.03,.030)],16),.034,(30,31,33) if k!='sedan' else (170,174,178),FO if k!='sedan' else VI)
        a0=dict(popular=2.17,jipao=2.13,hatch=2.20,suv=2.16,sedan=2.10,picape=2.12)[k]; u0=dict(popular=.10,jipao=.12,hatch=.10,suv=.16,sedan=.08,picape=.10)[k]; g.pol(S(fe([(a0,u0),(3,u0-.02),(3,.90),(a0+.03,.88)])),BO); g.pol(S(fe([(a0+.06,u0+.04),(3,u0+.02),(3,.86),(a0+.08,.84)])),VD,VI)
        if k!='picape': [g.lin(S([(a0+.08,u),(3,u)]),.0035,(48,42,38),VI) for u in np.linspace(u0+.1,.8,8)]; g.pol(S(fe([(2.8,.86),(3,.86),(3,.93),(2.8,.93)])),(150,16,14),VI)
        if k in('hatch','suv','popular','jipao'): g.lin(S([(2.55,u0+.06),(3,u0+.10)]),.013,(12,12,13),FO)
RD=dict(popular='aco',jipao='aro10',hatch='aro5',sedan='aro10',suv='aroY',picape='calota',furgao='aco')
def rodas_pintadas(at,ppm=330):
    for nome in('aro5','aro10','aroY','calota','aco','pesada'):
        R=.27; t=at.poe(Tela('rd_'+nome,2*R,2*R,ppm if nome!='pesada' else 300,(17,17,18),FO)); c=R; t.eli(c,c,R*.985,R*.985,(26,26,27)); P=lambda a,q:(c+q*R*math.cos(a),c+q*R*math.sin(a)); AL=(176,180,184); ES=(28,29,31)
        t.eli(c,c,R*.98,R*.98,AL if nome!='aco' and nome!='pesada' else (88,91,94)); t.eli(c,c,R*.90,R*.90,(12,12,13)); t.eli(c,c,R*.66,R*.66,(58,56,54)); t.eli(c,c,R*.60,R*.60,(44,42,41))
        if nome in('aro5','aro10','aroY'):
            n=dict(aro5=5,aro10=10,aroY=5)[nome]
            for i in range(n):
                a=2*math.pi*i/n+.3; w0,w1=(.26,.17) if nome=='aro5' else (.12,.09) if nome=='aro10' else (.13,.10); col=AL if nome!='aroY' else (150,154,158)
                if nome!='aroY': t.pol([P(a-w0*1.6,.22),P(a-w1,.92),P(a+w1,.92),P(a+w0*1.6,.22)],col); t.pol([P(a-w0*.5,.24),P(a-w1*.35,.90),P(a+w1*.35,.90),P(a+w0*.5,.24)],(140,144,148))
                else: [t.pol([P(a-.30,.20),P(a+s*.30-.09,.92),P(a+s*.30+.09,.92),P(a+.30,.20)],col) for s in(1,-1)]
            t.eli(c,c,R*.24,R*.24,(150,154,158)); [t.eli(*P(2*math.pi*i/5,.165),R*.035,R*.035,(50,52,54)) for i in range(5)]; t.eli(c,c,R*.10,R*.10,(34,36,38))
        elif nome=='calota':
            t.eli(c,c,R*.94,R*.94,(168,171,174)); [t.pol([P(2*math.pi*i/9-.10,.40),P(2*math.pi*i/9-.16,.86),P(2*math.pi*i/9+.16,.86),P(2*math.pi*i/9+.10,.40)],(24,25,26)) for i in range(9)]; t.eli(c,c,R*.30,R*.30,(150,153,156)); t.eli(c,c,R*.13,R*.13,(70,73,76))
        elif nome=='aco':
            t.eli(c,c,R*.90,R*.90,(66,68,70)); [t.eli(*P(2*math.pi*i/10,.70),R*.10,R*.10,(12,12,13)) for i in range(10)]; t.eli(c,c,R*.42,R*.42,(92,95,98)); t.eli(c,c,R*.20,R*.20,(30,31,33)); [t.eli(*P(2*math.pi*i/5+.3,.32),R*.035,R*.035,(38,39,41)) for i in range(5)]
        else:
            t.eli(c,c,R*.92,R*.92,(150,152,152)); t.eli(c,c,R*.80,R*.80,(112,114,115)); [t.eli(*P(2*math.pi*i/10,.68),R*.105,R*.105,(14,14,15)) for i in range(10)]; t.eli(c,c,R*.50,R*.50,(138,140,140)); [t.eli(*P(2*math.pi*(i+.5)/10,.43),R*.038,R*.038,(60,62,63)) for i in range(10)]; t.eli(c,c,R*.27,R*.27,(70,72,73)); t.eli(c,c,R*.20,R*.20,(96,98,99))
        # poeira de freio e sombra no fundo
def roda(g,at,x,z,r,w,aro,q=0,dupla=False,osso=0):
    """pneu com flanco arredondado, sulcos e disco com a roda pintada; gira em torno do eixo"""
    sg=1 if z>0 else -1; n=(22,12,8)[q]; c=[x,r,z]; h=w/2; R=.27; ra=r*(.66 if aro!='pesada' else .60); at_=lambda p:at.uv('rd_'+aro,R+p[:,0]/ra*R*.985,R+p[:,1]/ra*R*.985); BR='#1b1b1c'; PN='#111112'
    pf=[(ra*1.02,h*.86),(r*.90,h),(r*.975,h*.82),(r,h*.55),(r,-h*.55),(r*.975,-h*.82),(r*.90,-h),(ra,-h*.9)] if q==0 else [(ra*1.02,h*.9),(r*.96,h*.95),(r,h*.5),(r,-h*.5),(r*.94,-h)] if q==1 else [(ra,h*.9),(r,h*.8),(r,-h*.8)]
    g.torno(pf,[0,0,sg],c,'metal',BR,n,osso,True,dobra=60,cor_p=[BR,BR,PN,PN,PN,BR,BR][:len(pf)-1])
    pr=[(ra*1.02,h*.86),(ra*.93,h*.62),(ra*.30,h*(.74 if aro!='pesada' else .30)),(0,h*(.78 if aro!='pesada' else .34))] if q==0 else [(ra*1.02,h*.88),(0,h*.70)]
    if aro=='pesada' and dupla: pr=[(ra*1.02,h*.90),(ra*.94,h*.5),(ra*.55,h*.05),(ra*.40,h*.45),(0,h*.50)] if q==0 else [(ra*1.02,h*.88),(0,h*.3)]
    for i in range(len(pr)-1):
        (r0,a0),(r1,a1)=pr[i],pr[i+1]; an=np.linspace(0,2*math.pi,n+1); D=np.c_[np.cos(an),np.sin(an)]; P=np.array([np.c_[D*q_+[x,r],np.full(n+1,z+sg*a)] for q_,a in((r0,a0),(r1,a1))]); nn=np.array([a0-a1,r0-r1]); nn=nn/np.linalg.norm(nn)*(1 if r0>=r1 else -1); N=np.stack([np.c_[D*(-nn[0])*1.,np.full(n+1,abs(nn[1])*sg)]]*2); g.grade(P,N,'atlas','#ffffff',np.array([at_(D*r0),at_(D*r1)]),osso,P[:,:,:2]-[x,r])
def carro(k,at,q=0):
    """q 0 perto, 1 meio, 2 longe"""
    c=Carro(k); p=c.p; g=P3(); L=c.L; r=p['r']; br=np.array([1,1,1.])
    Sf=([0,.10,.22,.34,.45,.56,.67,.79,.90,1.],[0,.24,.45,.67,.88,1.],[0,.45,.80,1.])[q]; St=([2.,2.12,2.25,2.38,2.52,2.66,2.82,3.],[2.,2.2,2.45,2.72,3.],[2.,2.35,3.])[q]; Sl=np.linspace(1,2,(17,7,4)[q])[1:-1]; S=np.r_[Sf,Sl,St]; V=([0,.06,.13,.24,.36,.48,.60,.70,.78,.85,.92,.965,1.],[0,.10,.28,.55,.80,.94,1.],[0,.18,.60,1.])[q]; V=A_(V)
    SS,VV=np.meshgrid(S,V,indexing='ij'); P=c.corpo(SS,VV); N=Carro.norm(c.corpo,SS,VV); UV=at.uv(k+'_c',*np.moveaxis(c.pv(SS,VV),-1,0))
    # tampa: capô, porta-malas (e o que fica embaixo da cabine some)
    d=L/2-P[:,-1,0]; pe=P[:,-1]; bed=p.get('bed'); tt=A_(([1,.93,.80,.55,.28,0,-.28,-.55,-.80,-.93,-1],[1,.88,.5,0,-.5,-.88,-1],[1,0,-1])[q]); cr=np.maximum(c.cap(d)-c.sh(d),0); 
    def tampa(i0,i1,yf=None,mat='lataria'):
        ii=np.arange(i0,i1); Q=np.array([[[pe[i,0],(c.sh(d[i])+cr[i]*(1-abs(t)**2.6)) if yf is None else yf,pe[i,2]*t] for t in tt] for i in ii]); return Q
    def nor(Q):
        a=np.gradient(Q,axis=0); b=np.gradient(Q,axis=1); n=un(np.cross(a,b)); n=n*np.sign(n[...,1:2]+1e-9); w=np.abs(Q[:,0,2]-Q[:,-1,2])<.12; j=np.where(~w)[0]
        if len(j): n[w]=n[j[np.argmin(abs(np.where(w)[0][:,None]-j[None]),1)]]
        return n
    faixas=[(0,int(np.searchsorted(d[:len(Sf)+len(Sl)],p['capo']))+1)]; 
    if p.get('deck'): i0=int(np.searchsorted(d,L-p['vb'][3]-.10))-1; faixas.append((i0,len(S)))
    for a,b in faixas:
        Q=tampa(a,b); 
        if len(Q)<2: continue
        nq=nor(Q); m=un(nq[:,0]+N[a:b,-1]*.9); nq[:,0]=m; nq[:,-1]=m*[1,1,-1]; N[a:b,-1]=m; g.grade(Q,nq,'lataria','#ffffff',np.broadcast_to(at.uv(k+'_c',*c.lado([(1.7,float(c.sh(1.7)-.10))],1)[0]),(*Q.shape[:2],2)))
    # corpo com as caixas de roda recortadas
    n_,m_=P.shape[:2]; i,j=np.meshgrid(np.arange(n_-1),np.arange(m_-1),indexing='ij'); a=(i*m_+j).ravel(); ix=np.c_[a,a+m_,a+m_+1,a,a+m_+1,a+1].reshape(-1,3); X=np.concatenate([P,N,UV],-1).reshape(-1,8)[ix]; ra=r+.05; na=(20,12,8)[q]
    for e in p['ax']: xx=L/2-e; an=np.linspace(0,2*math.pi,na*2+1)[:-1]; k_=(X[:,:,2].min(1)>.5*c.hw0); X=np.concatenate([X[~k_],fora_de(X[k_],np.c_[xx+ra*np.cos(an),r+ra*np.sin(an)])])
    for sg in(1,-1): Y=X if sg>0 else X[:,::-1]*np.array([1,1,-1,1,1,-1,1,1]); g.tri(Y[:,:,:3],Y[:,:,3:6],'lataria','#ffffff',Y[:,:,6:])
    zc=lambda x,y:float(c.corpo(np.interp(L/2-x if False else x,c.corpo(c.SS,np.full_like(c.SS,.5))[::-1,0],c.SS[::-1]),np.clip((y-c.sill(L/2-x))/(c.sh(L/2-x)-c.sill(L/2-x)),0,1))[2])
    for sg in(1,-1):
        for e in p['ax']:
            xx=L/2-e; an=np.linspace(-.22,math.pi+.22,na+1); ed=A_([[xx+ra*math.cos(t),r+ra*math.sin(t)] for t in an]); zz=A_([zc(x,y) for x,y in ed]); bo=np.c_[ed,zz*sg]; de=np.c_[ed,(np.full(len(ed),c.hw0-.30))*sg]; ne=np.c_[-np.cos(an),-np.sin(an),0*an]; g.grade([bo,de],[ne,ne],'metal','#0b0b0c')
            if q<2: g.tri([[[xx,r,(c.hw0-.30)*sg],de[t],de[t+1]] for t in range(na)],np.tile([0,0,sg],(na,3,1)),'metal','#070708')
            if q==0 and not p.get('plast'): lb=np.c_[xx+(ra-.012)*np.cos(an),r+(ra-.012)*np.sin(an),(zz-.006)*sg]; g.grade([bo,lb],[np.c_[0*an,0*an,0*an+sg]]*2,'metal','#202022')
            roda(g,at,xx,sg*(c.hw0-.075-(.19 if k!='furgao' else .20)/2),r,.19 if k!='furgao' else .20,RD[k],q)
    # fundo
    zf=c.hw0*.88; g.quad([L/2-.2,.22,zf],[L/2-.2,.22,-zf],[-L/2+.2,.25,-zf],[-L/2+.2,.25,zf],'metal','#0a0a0b') ; g.quad([L/2-.2,.22,-zf],[L/2-.2,.22,zf],[-L/2+.2,.25,zf],[-L/2+.2,.25,-zf],'metal','#0a0a0b')
    # cabine
    U=A_(([0,.08,.22,.38,.54,.70,.84,.93,1.],[0,.25,.6,.88,1.],[0,.5,1.])[q]); Sf=([0,.2,.38,.55,.70,.80,.88,.94,1.],[0,.35,.65,.86,1.],[0,.55,1.])[q]; St=([2.,2.08,2.16,2.26,2.4,2.6,2.8,3.],[2.,2.15,2.4,3.],[2.,2.3,3.])[q]; Sl=np.linspace(1,2,(10,5,3)[q])[1:-1]; S=np.r_[Sf,Sl,St]; SS,UU=np.meshgrid(S,U,indexing='ij'); P=c.vid(SS,UU); N=Carro.norm(c.vid,SS,UU); UV=at.uv(k+'_v',*np.moveaxis(c.pg(SS,UU),-1,0))
    e_=P[:,-1]; dd=L/2-e_[:,0]; cz=p['co']+p['H']-float(np.max(c.re(np.linspace(1.4,L-.2,60))))-p['co']; cz=max(.02,p['H']-float(np.max(c.re(np.linspace(1.4,L-.2,60))))); ce=cz*np.clip((dd-dd[0])/.35,0,1)**.6*np.clip((dd[-1]-dd)/.35,0,1)**.6
    Q=np.array([[[e_[i,0],e_[i,1]+ce[i]*(1-abs(t)**2.2),e_[i,2]*t] for t in tt] for i in range(len(S))]); nq=nor(Q); m=un(nq[:,0]*1.0+N[:,-1]); nq[:,0]=m; nq[:,-1]=m*[1,1,-1]; N[:,-1]=m; cu=at.uv(k+'_c',*c.lado([(1.7,float(c.sh(1.7)-.10))],1)[0]); g.grade(Q,nq,'lataria','#ffffff',np.broadcast_to(cu,(*Q.shape[:2],2)))
    for sg in(1,-1): z=np.array([1,1,sg]); g.grade(P*z,N*z,'lataria','#ffffff',UV)
    # retrovisor, antena, racks
    if q<2:
        xm=L/2-(p['vb'][0]+p['vb'][1]+(.16 if k!='furgao' else .02)); ym=float(c.sh(L/2-xm))+(.075 if k!='furgao' else .30)
        for sg in(1,-1):
            zb=c.hw0*p['vb'][6]; hh=.075 if k!='furgao' else .15; g.caixa([xm-.055,ym-hh,sg*(zb+.055)],[xm+.055,ym+hh-.01,sg*(zb+.055+(.165 if k!='furgao' else .17))],'lataria' if k not in('furgao',) else 'metal','#ffffff' if k!='furgao' else '#1b1c1d',.035,uv=tuple(cu)); 
            if q==0: g.caixa([xm-.02,ym-hh-.0,sg*(zb-.05)],[xm+.035,ym-hh+.045,sg*(zb+.08)],'metal','#161718',.01); g.quad(*[[xm-.0565,ym+a*(hh-.018),sg*(zb+.075+b)] for a,b in((-1,0),(-1,.12),(1,.12),(1,0))],'brilho','#5d6a72',dois=True)
    if q==0: g.placa([(-.16,0),(.02,0),(-.10,.055),(-.15,.06)],-.012,.012,'lataria','#ffffff',.004,M=rot('y',0,(L/2-(dd[-1]-.24),p['H']-.035,0)),uv=tuple(cu)) if k!='furgao' else None
    if p.get('rack') and q<2:
        for sg in(1,-1): xs=np.linspace(1.95,L-.52,7 if q==0 else 3); g.tubo([[L/2-x,float(c.re(x))+.022+.045*min(1,(x-1.95)/.12,(L-.52-x)/.12),sg*c.hw0*.61] for x in xs],.016,'metal','#26282a',5 if q==0 else 3)
    if bed:
        b0,b1=L/2-bed[0],L/2-bed[1]; yb,yt=.62,float(c.sh(3.8)); zi=c.hw0*.84; ze=c.hw0*.925; b1+=.03; K='#1a1b1c'; g.quad([b0,yb,zi],[b1,yb,zi],[b1,yb,-zi],[b0,yb,-zi],'metal',K,dois=True); g.quad([b0+.2,yt+.006,ze],[b1,yt+.006,ze],[b1,yt+.006,zi],[b0+.2,yt+.006,zi],'metal','#232425',dois=True); g.quad([b0+.2,yt+.006,-ze],[b1,yt+.006,-ze],[b1,yt+.006,-zi],[b0+.2,yt+.006,-zi],'metal','#232425',dois=True); g.quad([b1,yt+.006,ze],[b1-.06,yt+.006,ze],[b1-.06,yt+.006,-ze],[b1,yt+.006,-ze],'metal','#232425',dois=True)
        for sg in(1,-1): g.quad([b0+.2,yb,sg*zi],[b1,yb,sg*zi],[b1,yt+.006,sg*zi],[b0+.2,yt+.006,sg*zi],'metal',K,dois=True)
        g.quad([b1,yb,zi],[b1,yb,-zi],[b1,yt+.006,-zi],[b1,yt+.006,zi],'metal',K,dois=True); g.quad([b0+.03,yb,zi],[b0+.03,yb,-zi],[b0+.03,yt+.006,-zi],[b0+.03,yt+.006,zi],'metal',K,dois=True)
    return g
def longe(k,at):
    """a mais de 230 m: a silhueta e as cores, em menos de cem triângulos"""
    c=Carro(k); p=c.p; g=P3(); L=c.L; cu=at.uv(k+'_c',*c.lado([(1.7,float(c.sh(1.7)-.10))],1)[0])
    S,V=np.meshgrid([0,.45,1.,1.5,2.,2.5,3.],[0,.55,1.],indexing='ij'); P=c.corpo(S,V); N=Carro.norm(c.corpo,S,V); UV=at.uv(k+'_c',*np.moveaxis(c.pv(S,V),-1,0))
    S2,U=np.meshgrid([0,.6,1.,2.,2.4,3.],[0,1.],indexing='ij'); Q=c.vid(S2,U); M=Carro.norm(c.vid,S2,U); W=at.uv(k+'_v',*np.moveaxis(c.pg(S2,U),-1,0))
    for sg in(1,-1):
        z=np.array([1,1,sg]); g.grade(P*z,N*z,'lataria','#ffffff',UV); g.grade(Q*z,M*z,'lataria','#ffffff',W)
        for X,alto in((P[:,-1],lambda q:float(c.cap(L/2-q[0]))),(Q[:,-1],lambda q:p['H'])): T=A_([[q*z,[q[0],alto(q),0]] for q in X]); g.grade(T,np.tile([0,1.,0],(*T.shape[:2],1)),'lataria','#ffffff',np.broadcast_to(cu,(*T.shape[:2],2)))
        for e in p['ax']: r=p['r']; x=L/2-e; h=(c.hw0+.012)*sg; o=[[x+r*math.cos(t),r+r*math.sin(t),h] for t in np.linspace(0,2*math.pi,7)[:-1]]; g.tri([[o[0],o[i],o[i+1]] for i in range(1,5)],np.tile([0,0,sg],(4,3,1)),'metal','#1a1a1b')
    return g
if __name__=='__main__':
    import sys,time; at=Atlas(2048); C={k:Carro(k) for k in CAR}; [pinta(C[k],at) for k in CAR]; rodas_pintadas(at); at.monta(); at.im.save('atlas.png'); print(at.im.size)
    for k in CAR: print(k,[carro(k,at,q).nt for q in(0,1,2)])
