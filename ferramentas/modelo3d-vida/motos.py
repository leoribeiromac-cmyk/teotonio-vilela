# moto de rua 160 cc com baú de entrega (sem marca). Frente +x; piloto entra em vida.py
import numpy as np,math
from pecas import *
def bolha(g,c,r,mat,cor,n=12,m=7,p=2.):
    c,r=A_(c),A_(r); th=np.linspace(-math.pi/2,math.pi/2,m+1); ph=np.linspace(0,2*math.pi,n+1); f=lambda x:np.sign(x)*abs(x)**(2/p); P=np.array([[[f(math.cos(a))*f(math.cos(b)),f(math.sin(a)),f(math.cos(a))*f(math.sin(b))] for b in ph] for a in th]); N=un(np.sign(P)*abs(P)**(p-1)/r+1e-9); g.grade(c+P*r,N,mat,cor)
def moto(at,q=0,bau=True):
    g=P3(); n=(20,12,7)[q]; PT='#141516'; CZ='#8d9296'
    for x,w in((.66,.045),(-.65,.055)):
        R=.305; pf=[(R-.075,w),(R-.02,w*.95),(R,w*.35),(R,-w*.35),(R-.02,-w*.95),(R-.075,-w)]; g.torno(pf,[0,0,1],[x,R,0],'metal','#111112',n,0,True,dobra=60); g.torno([(R-.075,w*.8),(R-.115,w*.4),(R-.115,-w*.4),(R-.075,-w*.8)],[0,0,1],[x,R,0],'metal','#9a9fa3',n,0,True)
        if q<2:
            for i in range(6):
                a=i*math.pi/3
                for s in(1,-1): k0=np.array([x,R,s*.028])+.045*np.array([math.cos(a),math.sin(a),0]); k1=np.array([x,R,s*.010])+(R-.11)*np.array([math.cos(a+.10),math.sin(a+.10),0]); u=np.array([-math.sin(a),math.cos(a),0])*.018; T=np.array([k0-u*1.4,k0+u*1.4,k1+u,k1-u]); g.tri([[T[0],T[1],T[2]],[T[0],T[2],T[3]]],np.tile([0,0,s],(2,3,1)),'metal','#2a2c2e',None,0,[[t[:2]-[x,R] for t in(T[0],T[1],T[2])],[t[:2]-[x,R] for t in(T[0],T[2],T[3])]])
            g.torno([(.105,.045),(.055,.045),(.055,.052),(.105,.052)],[0,0,1],[x,R,0],'metal','#a7abae',12,0,True); g.torno([(.0,.07),(.05,.07),(.05,-.07),(0,-.07)],[0,0,1],[x,R,0],'metal','#55595c',10,0,True)
    t6=(7,5,4)[q]
    for s in(1,-1):
        g.tubo([[.66,.305,s*.095],[.50,.80,s*.085],[.43,1.02,s*.075]],[.026,.026,.021],'metal','#b4b8bb',t6); g.tubo([[-.65,.305,s*.105],[-.10,.38,s*.10]],.022,'metal',PT,t6); g.tubo([[-.58,.36,s*.135],[-.44,.70,s*.125]],.034,'metal','#8c1d16' if q==0 else '#33373a',t6); q<2 and g.tubo([[.40,1.05,0],[.36,1.09,s*.16],[.26,1.10,s*.36]],.013,'metal',PT,5); q<2 and g.tubo([[.35,1.10,s*.22],[.32,1.24,s*.30]],.007,'metal',PT,4); q<2 and g.caixa([.30,1.22,s*.30-.055],[.33,1.31,s*.30+.055],'metal',PT,.012); g.tubo([[-.05,.36,s*.15],[-.05,.36,s*.27]],.013,'metal','#26282a',5)
        q<2 and g.tubo([[.30,.95,s*.13],[.38,.95,s*.19]],.010,'metal','#26282a',4); q<2 and bolha(g,[.40,.95,s*.215],[.032,.024,.03],'placa','#e07f12',8,4); q<2 and bolha(g,[-.80,.70,s*.17],[.032,.024,.03],'placa','#e07f12',8,4)
    g.placa([(-.18,.28),(.20,.28),(.27,.50),(.14,.66),(-.05,.64),(-.20,.50)],-.115,.115,'metal','#3d4246',.03 if q<2 else 0)
    if q<2: [g.placa([(.02,.54+i*.028),(.22,.56+i*.028),(.21,.572+i*.028),(.01,.552+i*.028)],-.105,.105,'metal','#6b7074',0) for i in range(5)]; g.torno([(.0,.16),(.10,.155),(.105,.12)],[0,0,1],[-.02,.38,0],'metal','#7c8185',14); g.torno([(.0,-.16),(.10,-.155),(.105,-.12)],[0,0,1],[-.02,.38,0],'metal','#7c8185',14)
    g.tubo([[.20,.50,.05],[.31,.36,.10],[.10,.25,.16],[-.30,.27,.17]],.020,'metal','#a4a8ab',t6); g.tubo([[-.28,.27,.17],[-.92,.40,.20]],[.040,.056],'metal','#34373a',(12,8,5)[q]); 
    g.tubo([[.40,.98,0],[.10,.66,0],[-.02,.40,0]],.024,'metal',PT,t6); g.tubo([[.36,.92,0],[-.30,.80,0],[-.84,.80,0]],.022,'metal',PT,t6)
    n2,m2=(14,9,6)[q],(8,5,4)[q]; bolha(g,[.16,.86,0],[.30,.155,.145],'lataria','#ffffff',n2,m2,2.6); bolha(g,[-.36,.845,0],[.46,.060,.135],'metal','#17181a',n2,m2,3.); bolha(g,[-.55,.72,0],[.33,.085,.115],'lataria','#ffffff',n2,m2,2.6)
    bolha(g,[.52,.95,0],[.10,.115,.105],'brilho','#1c1e20',n2,m2); bolha(g,[.565,.95,0],[.065,.085,.082],'brilho','#eef2f3',n2,m2); q<2 and g.placa([(.44,1.05),(.53,1.05),(.44,1.20),(.40,1.18)],-.10,.10,'brilho','#23272a',.01)
    a=np.linspace(.25,2.2,(8,5,3)[q]); fe_=lambda x,R,a0,da,w,mat,cor:g.grade([[[x+R*math.cos(a0+t),.305+R*math.sin(a0+t),z] for z in(-w,0,w)] for t in da],[[un([math.cos(a0+t),math.sin(a0+t),z]) for z in(-.6,0,.6)] for t in da],mat,cor); fe_(.66,.335,.0,a,.062,'lataria','#ffffff'); fe_(-.65,.345,.9,a,.070,'metal','#1a1c1e')
    g.caixa([-.93,.70,-.07],[-.86,.78,.07],'placa','#b01510',.012 if q<2 else 0); g.caixa([-.965,.50,-.10],[-.95,.66,.10],'placa','#cfd1ce',.0); g.tubo([[-.88,.72,0],[-.955,.58,0]],.012,'metal',PT,4)
    if bau: g.caixa([-1.00,.90,-.24],[-.52,1.40,.24],'placa','#a51f16',.035 if q<2 else 0); q<2 and g.caixa([-1.006,1.30,-.246],[-.514,1.325,.246],'metal','#1a1b1c',.0); q<2 and g.caixa([-1.012,1.05,-.16],[-1.0,1.16,.16],'placa','#e6e6e0',.0); g.caixa([-.98,.87,-.16],[-.55,.905,.16],'metal',PT,0)
    return g
def longe(at):
    """moto e piloto a mais de 75 m: rodas, tanque, corpo, capacete e baú em poucas faces"""
    g=P3(); PT='#141516'
    for x in(.66,-.65): g.torno([(.30,.05),(.30,-.05),(.0,-.06),(.0,.06)],[0,0,1],[x,.305,0],'metal','#111112',8)
    bolha(g,[.05,.62,0],[.62,.22,.13],'lataria','#ffffff',6,3); bolha(g,[-.10,1.12,0],[.17,.36,.20],'metal','#2b3440',6,4); bolha(g,[.03,1.52,0],[.14,.15,.13],'brilho','#c9ccce',6,4); g.tubo([[.62,.40,0],[.40,1.08,0]],.05,'metal',PT,4,False)
    for s in(1,-1): g.tubo([[-.12,.86,s*.12],[.24,.80,s*.17],[.05,.38,s*.17]],.075,'metal','#1c2230',4,False); g.tubo([[-.04,1.36,s*.20],[.36,1.09,s*.28]],.05,'metal','#2b3440',4,False)
    g.quad([-.84,.92,.20],[-.44,.92,.20],[-.44,1.26,.20],[-.84,1.26,.20],'metal','#7d1512'); g.quad([-.44,.92,-.20],[-.84,.92,-.20],[-.84,1.26,-.20],[-.44,1.26,-.20],'metal','#7d1512'); g.quad([-.84,.92,-.20],[-.84,.92,.20],[-.84,1.26,.20],[-.84,1.26,-.20],'metal','#7d1512'); g.quad([-.84,1.26,.20],[-.44,1.26,.20],[-.44,1.26,-.20],[-.84,1.26,-.20],'metal','#8f1a16')
    return g
