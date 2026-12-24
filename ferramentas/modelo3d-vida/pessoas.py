# pessoas: corpo, roupa e cabelo do MakeHuman (CC0), esqueleto de 18 ossos, movimento assado quadro a quadro
import numpy as np,math
import gente,gente2 as G2; from gente import BI,rx,ry,rz
from gente2 import key,eixo,s2,andar
from pecas import *
_corpo=gente.corpo
MACRO=dict(h=[('macrodetails/caucasian-male-young',.5),('macrodetails/african-male-young',.5),('macrodetails/universal-male-young-averagemuscle-averageweight',1),('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions',.4)],
 hg=[('macrodetails/caucasian-male-old',.35),('macrodetails/caucasian-male-young',.25),('macrodetails/african-male-young',.4),('macrodetails/universal-male-young-averagemuscle-maxweight',.75),('macrodetails/universal-male-young-averagemuscle-averageweight',.25)],
 m=[('macrodetails/caucasian-female-young',.5),('macrodetails/african-female-young',.5),('macrodetails/universal-female-young-averagemuscle-averageweight',.7),('macrodetails/universal-female-young-averagemuscle-maxweight',.3)])
CORPO='h'
def corpo(t):
    P=gente.B['positions'].reshape(-1,3).astype(float).copy()
    for n,w in MACRO[CORPO]:
        if n not in gente.TM['targets']: print('falta',n); continue
        i,v=gente.alvo(n); np.add.at(P,i,v*w)
    return P
gente.corpo=corpo
def boneco(cp,sexo,roupa,sapato,cabelo,alvos,maos,alt,cap):
    global CORPO; CORPO=cp; b=G2.Boneco(sexo,roupa,sapato,cabelo,alvos,maos,alt,0); return b
# ---------- acessórios presos a um osso (regiões 6 capacete · 11 mochila ou bolsa)
def acess(b,q,quais):
    T=[];rg=[];os=[]
    if 'cap' in quais: t,r=G2._capacete(1 if q==0 else 2); ok=r!=10; T.append(t[ok]); rg.append(r[ok]); os.append(np.full(ok.sum(),G2.OS.index('head')))
    J=b.J; y=(J['spine03'][0][1]+J['spine01'][0][1])/2; I=np.linalg.inv(b.M0)
    if 'moc' in quais or 'bol' in quais:
        g=P3(); un_=1/b.e
        if 'moc' in quais:
            c=b.M0@np.r_[J['spine01'][0],1.]; g.caixa([c[0]-.29,c[1]-.30,-.145],[c[0]-.125,c[1]+.13,.145],'metal','#fff',.05); 
            if q==0: g.caixa([c[0]-.33,c[1]-.26,-.11],[c[0]-.28,c[1]-.05,.11],'metal','#fff',.03); [g.tubo([[c[0]-.12,c[1]+.10,s*.09],[c[0]-.03,c[1]+.165,s*.095],[c[0]+.075,c[1]+.08,s*.10],[c[0]+.085,c[1]-.06,s*.115],[c[0]-.0,c[1]-.18,s*.15],[c[0]-.10,c[1]-.2,s*.14]],.013,'metal','#fff',4) for s in(1,-1)]
            osso='spine01'
        else:
            c=b.M0@np.r_[J['root'][0],1.]; g.caixa([c[0]-.13,c[1]-.10,.20],[c[0]+.13,c[1]+.12,.29],'metal','#fff',.03)
            s_=b.M0@np.r_[J['upperarm01.R'][0],1.]; q==0 and g.tubo([[c[0]+.10,c[1]+.11,.235],[s_[0]+.09,s_[1]-.10,.17],[s_[0]+.01,s_[1]+.055,.125],[s_[0]-.09,s_[1]-.08,.155],[c[0]-.10,c[1]+.11,.235]],.009,'metal','#fff',4)
            osso='spine03'
        t=np.concatenate(g.T); t=(np.concatenate([t,np.ones((*t.shape[:2],1))],-1)@I.T)[:,:,:3]; T.append(t); rg.append(np.full(len(t),11)); os.append(np.full(len(t),G2.OS.index(osso)))
    if not T: return
    T=np.concatenate(T); rg=np.concatenate(rg); os=np.concatenate(os); n=len(b.Vm); V=T.reshape(-1,3); Vm=V@b.M0[:3,:3].T+b.M0[:3,3]; b.Vm=np.r_[b.Vm,Vm]; b.F=np.r_[b.F,np.arange(len(V)).reshape(-1,3)+n]; b.R=np.r_[b.R,rg]; b.C=np.r_[b.C,np.full((len(rg),3),.6)]; K=np.zeros((len(V),4),int); K[:,0]=np.repeat(os,3); S=np.zeros((len(V),4)); S[:,0]=1; b.K=np.r_[b.K,K]; b.S=np.r_[b.S,S]
# ---------- movimentos
def anda(b,u): return andar(b,u,1.26,.078)
def parado(b,u): return b.quadro((.0,-.012+.003*s2(u,2),.026*s2(u)),rz(.035*s2(u)),(.02,.07*s2(u,1,.15),-.03*s2(u)),(.05,.45*s2(u,1,.3)),{'L':(.05,-.11,0,-10),'R':(-.04,.115,0,13)},None,None,{'L':((.15,-1,.03+.03*s2(u)),(.0,-1,.26)),'R':((-.17,-1,.02),(.06,-1,.34+.04*s2(u,1,.4)))})
def fone(b,u): return b.quadro((.0,-.014,.022*s2(u)),rz(.03*s2(u)),(.05,.04*s2(u,1,.1),0),(.50+.05*s2(u,1,.2),-.06),{'L':(.07,-.10,0,-8),'R':(-.05,.12,0,14)},{'R':(.27,1.16+.008*s2(u,2),.05)},None,{'L':((.16,-1,.02),(.0,-1,.22))},cot={'R':(-.6,-1,-.25)})
def espera(b,u): return b.quadro((.0,-.014,-.024*s2(u)),rz(-.03*s2(u)),(-.02,.05*s2(u,1,.1),0),(.0,.5*s2(u,1,.6)),{'L':(.03,-.13,0,-12),'R':(.0,.13,0,12)},{'L':(.20,1.10,.07),'R':(.215,1.13,-.06)},None,cot={'L':(.9,-.9,-.1),'R':(-.9,-.9,-.1)})
MOVS=[('anda',anda,16),('parado',parado,6),('espera',espera,6)]
C4=np.eye(4); C4[:3,:3]=[[0,0,1],[0,1,0],[-1,0,0]]
def exporta(G):
    Q=[((400,380,170,300,110,170),150),((96,110,56,96,40,56),36)]
    TIP=dict(h=('h','h','outfit_male_casualsuit02','shoes_shoes06','hair_short02',1.73,('cap','moc')),hg=('hg','h','outfit_male_casualsuit02','shoes_shoes06','hair_short04',1.71,()),m=('m','m','outfit_female_casualsuit01','shoes_shoes02','hair_ponytail01',1.62,('bol',)),v=('m','m','outfit_toigo_halter_dress_midi','shoes_shoes02','hair_bob01',1.61,()))
    LN=[]; MD={}; nl=0
    for n,(cp,sx,rp,sp,cb,alt,ac) in TIP.items():
        for q in(0,1):
            b=boneco(cp,sx,rp,sp,cb,Q[q][0],Q[q][1],alt,0)
            lv=np.zeros(len(b.Vm)); cv=np.zeros(len(b.Vm)); [(np.add.at(lv,b.F[:,i],b.C[:,0]),np.add.at(cv,b.F[:,i],1)) for i in range(3)]; b.C=np.repeat((lv/np.maximum(cv,1))[b.F].mean(1)[:,None],3,1) if 0 else b.C; LV=lv/np.maximum(cv,1)
            if n=='v': b.R=np.where((b.R==2)|(b.R==3),1,b.R); b.C[:]=.6
            if q==0 and n in('h','m'):
                md={}
                for nm,f,k in MOVS:
                    L=[C4@f(b,i/k)[:18]@C4.T for i in range(k)]; md[nm]=[nl,k]; nl+=k; LN+=L; print(n,nm,'ik',max(b.ex.values()) if b.ex else 0)
                MD[n]=md
            if q==0: olhos={k:[round(float(x),4) for x in (C4@b.M0@np.r_[b.J[k][0],1.])[:3]] for k in('head','neck01','eye.L','oris01','lowerarm01.L','lowerleg01.L','upperleg01.L','spine03')}
            acess(b,q,ac)
            T=b.Vm[b.F]; nf=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); N=np.zeros_like(b.Vm); [np.add.at(N,b.F[:,i],nf) for i in range(3)]
            # acessório: normal de face suavizada pela posição
            N=un(N)[b.F]; Vt=(T.reshape(-1,3))@C4[:3,:3].T; Nt=N.reshape(-1,3)@C4[:3,:3].T; f=b.F.ravel(); S=np.round(b.S*8).astype(int); S[:,0]+=8-S.sum(1); S=S[f]
            X=np.c_[np.round(Vt*2000),np.round(Nt*24),np.repeat(b.R,3),np.round(np.clip(np.r_[LV,np.full(len(b.Vm)-len(LV),.6)][f]/.6,.5,1.5)*12),b.K[f]*(S>0),S].astype(np.int64); F,g=G['une'](X)
            G['grava']('p_'+n+str(q),F,g,[F[:,:3],F[:,3:6],F[:,6:8],F[:,8:12],F[:,12:16]],dict(g=1,ol=olhos,mv='h' if sx=='h' else 'm'))
    M=np.array(LN)[:,:,:3,:]; Z=np.concatenate([np.round(M[...,:3]*3000),np.round(M[...,3:]*3000)],-1).astype(np.int64).reshape(len(M),-1); s=G['planos'](Z); G['EXTRA']=dict(mov=dict(o=sum(map(len,G['BUF'])),n=len(M),nb=18,d=MD)); G['BUF'].append(s); import gzip; print('mov',M.shape,len(gzip.compress(s,9)))
def piloto(at,q):
    """quem pilota, na mesma malha da moto"""
    global CORPO; CORPO='h'; p=gente.Pessoa('h','outfit_male_casualsuit02','shoes_shoes06','hair_short02',(200,260,170,240,90,30) if q==0 else (40,70,50,70,30,20),1.72); V,mao,cab,_=p.pose(gente.sentado(p)); hip=p.f(p.jun('upperleg01.L')*.5+p.jun('upperleg01.R')*.5); V=V-hip+np.array([-.30,.93,0]); k=p.R!=5; F,R=p.F[k],p.R[k]; nv=np.zeros_like(V); nf=np.cross(V[p.F[:,1]]-V[p.F[:,0]],V[p.F[:,2]]-V[p.F[:,0]]); [np.add.at(nv,p.F[:,i],nf) for i in range(3)]; nv=un(nv); g=P3()
    for r,c in((0,'#6b4430'),(1,'#1d2126'),(2,'#1d2126'),(3,'#26334a'),(4,'#121213')):
        for lum in(0,1):
            j=(R==r)&((np.round(p.lum[k]>1.0))==lum); j.any() and g.tri(V[F[j]],nv[F[j]],'metal',np.clip(hexc(c)*(1.25 if lum else .85),0,1))
    c=p.preso('head',[[0,7.45,.42]])[0]-hip+np.array([-.30,.93,0]); import motos; motos.bolha(g,c+[.01,.0,0],[.165,.158,.135],'lataria','#ffffff',(16,9)[q],(10,5)[q],2.2)
    an=np.linspace(-1.0,1.0,(9,4)[q]); P=[[[c[0]+.01+.172*math.cos(a)*k_,c[1]+y,c[2]+.142*math.sin(a)*k_] for a in an] for y,k_ in((-.045,.985),(.01,1.),(.055,.965))]; g.grade(P,un(A_(P)-c),'brilho','#0b0d10'); return g
