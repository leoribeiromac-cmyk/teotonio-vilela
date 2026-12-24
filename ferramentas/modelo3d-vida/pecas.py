# caixa de ferramentas da frota: sopa de triângulos com uv, osso e roda; curvas; recorte; tela de pintura do atlas
import numpy as np,math
from PIL import Image,ImageDraw
from geo import MAT,hexc
MAT.update(lataria=25,pessoa=26,atlas=27)
A_=lambda x:np.asarray(x,float)
def pchip(x,y):
    """cúbica monótona: não inventa barriga entre os pontos dados"""
    from scipy.interpolate import PchipInterpolator as P
    x,y=A_(x),A_(y); f=P(x,y,extrapolate=False); return lambda q:np.where(np.asarray(q)<=x[0],y[0],np.where(np.asarray(q)>=x[-1],y[-1],np.nan_to_num(f(np.clip(q,x[0],x[-1])))))
def un(v): v=A_(v); return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
class P3:
    def __init__(s): s.T=[];s.N=[];s.M=[];s.C=[];s.U=[];s.B=[];s.W=[]
    def tri(s,T,N,mat,cor='#ffffff',uv=None,osso=0,rel=None):
        T=A_(T).reshape(-1,3,3); k=len(T)
        if not k: return s
        g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); l=np.linalg.norm(g,axis=1); ok=l>1e-10
        if N is None: N=np.repeat((g/np.maximum(l,1e-12)[:,None])[:,None],3,1)
        N=A_(N).reshape(-1,3,3); uv=np.zeros((k,3,2)) if uv is None else A_(uv).reshape(-1,3,2); c=hexc(cor) if isinstance(cor,str) else A_(cor); c=np.broadcast_to(c if c.ndim==3 else c.reshape(1,1,3) if c.ndim==1 else c[:,None],(k,3,3)).copy(); rel=np.zeros((k,3,2)) if rel is None else A_(rel).reshape(-1,3,2)
        f=(g*N.mean(1)).sum(1)<0; T,N,uv,c,rel=[a.copy() for a in(T,N,uv,c,rel)]
        for a in(T,N,uv,c,rel): a[f]=a[f][:,::-1]
        s.T.append(T[ok]);s.N.append(un(N[ok]));s.M.append(np.full(ok.sum(),MAT[mat] if isinstance(mat,str) else mat));s.C.append(c[ok]);s.U.append(uv[ok]);s.B.append(np.full(ok.sum(),osso));s.W.append(rel[ok]); return s
    def grade(s,P,N,mat,cor='#ffffff',uv=None,osso=0,rel=None,cor_v=None):
        """malha (n,m,3) com normal por vértice"""
        P=A_(P); n,m=P.shape[:2]; i,j=np.meshgrid(np.arange(n-1),np.arange(m-1),indexing='ij'); a=(i*m+j).ravel(); q=np.c_[a,a+m,a+m+1,a,a+m+1,a+1].reshape(-1,3); f=lambda X,d:A_(X).reshape(-1,d)[q]
        return s.tri(f(P,3),f(N,3),mat,cor if cor_v is None else f(cor_v,3),None if uv is None else f(uv,2),osso,None if rel is None else f(rel,2))
    def quad(s,a,b,c,d,mat,cor='#ffffff',uv=None,osso=0,dois=False):
        a,b,c,d=[A_(v) for v in(a,b,c,d)]; u=None if uv is None else [[uv[0],uv[1],uv[2]],[uv[0],uv[2],uv[3]]]; n=un(np.cross(b-a,d-a)); s.tri([[a,b,c],[a,c,d]],np.tile(n,(2,3,1)),mat,cor,u,osso)
        if dois: s.tri([[a,c,b],[a,d,c]],np.tile(-n,(2,3,1)),mat,cor,None if u is None else [[uv[0],uv[2],uv[1]],[uv[0],uv[3],uv[2]]],osso)
        return s
    def caixa(s,a,b,mat,cor='#ffffff',ch=.02,osso=0,M=None,faces=None,uv=None):
        """caixa com quina chanfrada e normal que arredonda o brilho; M: 4x4; uv: ponto único do atlas ou {face:(u0,v0,u1,v1)}"""
        a,b=np.minimum(a,b),np.maximum(a,b); a,b=A_(a),A_(b); c=(a+b)/2; h=(b-a)/2; ch=min(ch,h.min()*.7); T=[];N=[];U=[]
        E=np.eye(3)
        for k in range(3):
            i,j=(k+1)%3,(k+2)%3
            for sg in(1,-1):
                nm='xyz'[k] if sg<0 else 'XYZ'[k]
                if faces and nm not in faces: continue
                q=[c+E[k]*sg*h[k]+E[i]*x*(h[i]-ch)+E[j]*y*(h[j]-ch) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))]; n=E[k]*sg; T+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]; N+=[[n]*3]*2
                if isinstance(uv,dict) and nm in uv:
                    u0,v0,u1,v1=uv[nm]; f=lambda p:(u0+(u1-u0)*((p[0 if k!=0 else 2]-a[0 if k!=0 else 2])/(b-a)[0 if k!=0 else 2]),v0+(v1-v0)*((p[1 if k!=1 else 2]-a[1 if k!=1 else 2])/(b-a)[1 if k!=1 else 2])); U+=[[f(q[0]),f(q[1]),f(q[2])],[f(q[0]),f(q[2]),f(q[3])]]
                else: U+=[[(0,0)]*3]*2 if not isinstance(uv,tuple) else [[uv]*3]*2
                # chanfro com a face i seguinte
                for s2 in(1,-1):
                    ed=[c+E[k]*sg*h[k]+E[i]*s2*(h[i]-ch)+E[j]*y*(h[j]-ch) for y in(-1,1)]; e2=[c+E[k]*sg*(h[k]-ch)+E[i]*s2*h[i]+E[j]*y*(h[j]-ch) for y in(-1,1)]; n1,n2=E[k]*sg,E[i]*s2; T+=[[ed[0],ed[1],e2[1]],[ed[0],e2[1],e2[0]]]; N+=[[n1,n1,n2],[n1,n2,n2]]; U+=[[uv if isinstance(uv,tuple) else(0,0)]*3]*2
        T,N,U=A_(T),A_(N),A_(U)
        if M is not None: M=A_(M); T=T@M[:3,:3].T+M[:3,3]; N=N@M[:3,:3].T
        return s.tri(T,N,mat,cor,U if uv is not None else None,osso)
    def tubo(s,pts,r,mat,cor='#ffffff',n=8,tampa=True,osso=0,uv=None):
        """tubo por uma linha de pontos; r pode variar"""
        P=A_(pts); k=len(P); r=np.broadcast_to(A_(r),(k,)); t=un(np.gradient(P,axis=0)); u=np.cross(t[0],[0,1,0] if abs(t[0][1])<.9 else [1,0,0]); u/=np.linalg.norm(u); R=[]; 
        for i in range(k): u=u-t[i]*(u@t[i]); u/=np.linalg.norm(u); v=np.cross(t[i],u); an=np.linspace(0,2*math.pi,n+1); R.append(np.outer(np.cos(an),u)+np.outer(np.sin(an),v))
        R=np.array(R); s.grade(P[:,None]+R*r[:,None,None],R,mat,cor,None if uv is None else np.broadcast_to(A_(uv),(k,n+1,2)),osso)
        if tampa:
            for i,sg in((0,-1),(k-1,1)):
                if r[i]>.003: q=P[i]+R[i]*r[i]; s.tri([[P[i],q[j],q[j+1]] for j in range(n)],np.tile(t[i]*sg,(n,3,1)),mat,cor,None if uv is None else np.broadcast_to(A_(uv),(n,3,2)),osso)
        return s
    def torno(s,perf,eixo,centro,mat,cor='#ffffff',n=16,osso=0,roda=False,uv=None,dobra=40,cor_p=None):
        """sólido de revolução: perf=[(raio, avanço no eixo)...]; roda grava o deslocamento ao centro para girar"""
        p=A_(perf); e=A_(eixo)/np.linalg.norm(eixo); u=np.cross(e,[0,1,0] if abs(e[1])<.9 else [1,0,0]); u/=np.linalg.norm(u); v=np.cross(e,u); an=np.linspace(0,2*math.pi,n+1); D=np.outer(np.cos(an),u)+np.outer(np.sin(an),v); c=A_(centro); d=np.diff(p,axis=0); nn=np.c_[d[:,1],-d[:,0]]; nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-12); g=p.mean(0); 
        if (nn*( (p[1:]+p[:-1])/2-g)).sum()<0: nn=-nn
        for i in range(len(p)-1):
            na=nn[i]+nn[i-1] if i>0 and nn[i]@nn[i-1]>math.cos(math.radians(dobra)) else nn[i]; nb=nn[i]+nn[i+1] if i+1<len(nn) and nn[i]@nn[i+1]>math.cos(math.radians(dobra)) else nn[i]; na,nb=un(na),un(nb); P=np.array([c+D*p[i,0]+e*p[i,1],c+D*p[i+1,0]+e*p[i+1,1]]); N=np.array([D*na[0]+e*na[1],D*nb[0]+e*nb[1]]); rel=(P-c)[:,:,:2] if roda else None; s.grade(P,N,mat,cor if cor_p is None else cor_p[i],None if uv is None else np.array([uv(D*0+np.c_[np.cos(an),np.sin(an)]*p[k,0]) for k in(i,i+1)]) if callable(uv) else np.broadcast_to(A_(uv),(2,n+1,2)),osso,rel)
        return s
    def placa(s,pol,z0,z1,mat,cor='#ffffff',ch=.0,osso=0,M=None,plano='xy',uv=None):
        """polígono (x,y) extrudado em z com chanfro nas bordas"""
        import mapbox_earcut as ec; p=A_(pol); a=((p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]).sum())/2; p=p if a>0 else p[::-1]; k=len(p); T=[];N=[]; d=un(np.roll(p,-1,0)-p); no=np.c_[d[:,1],-d[:,0]]; bi=un(no+np.roll(no,1,0)); co=np.maximum((bi*no).sum(1),.35); q=p-bi*(ch/co)[:,None]; f=ec.triangulate_float64(q,np.array([k],np.uint32)).reshape(-1,3)
        for z,sg in((z1,1),(z0,-1)): T+=[[[*q[i],z] for i in t] for t in f]; N+=[[[0,0,sg]]*3]*len(f)
        zi=[(q,z0,[0,0,-1]),(p,z0+ch,None),(p,z1-ch,None),(q,z1,[0,0,1])] if ch>0 else [(p,z0,None),(p,z1,None)]
        for (a_,za,na),(b_,zb,nb) in zip(zi[:-1],zi[1:]):
            for i in range(k):
                j=(i+1)%k; n=np.r_[no[i],0]; A,B,C,D=[*a_[i],za],[*a_[j],za],[*b_[j],zb],[*b_[i],zb]; n0=n if na is None else A_(na); n1=n if nb is None else A_(nb); T+=[[A,B,C],[A,C,D]]; N+=[[n0,n0,n1],[n0,n1,n1]]
        T,N=A_(T),A_(N); 
        if M is not None: M=A_(M); T=T@M[:3,:3].T+M[:3,3]; N=N@M[:3,:3].T
        return s.tri(T,N,mat,cor,None if uv is None else np.broadcast_to(A_(uv),(len(T),3,2)),osso)
    def soma(s,o,M=None,osso=None,esp=False):
        for T,N,m,c,u,b,w in zip(o.T,o.N,o.M,o.C,o.U,o.B,o.W):
            if esp: T=T*[1,1,-1]; N=N*[1,1,-1]; T,N,c,u,w=[a[:,::-1] for a in(T,N,c,u,w)]
            if M is not None: M=A_(M); T=T@M[:3,:3].T+M[:3,3]; N=un(N@np.linalg.inv(M[:3,:3]))
            s.T.append(T);s.N.append(N);s.M.append(m);s.C.append(c);s.U.append(u);s.B.append(b if osso is None else np.full(len(T),osso));s.W.append(w)
        return s
    def junta(s): return [np.concatenate(x) for x in(s.T,s.N,s.M,s.C,s.U,s.B,s.W)]
    @property
    def nt(s): return sum(map(len,s.T))
def fora_de(X,poly):
    """tira de X (k,3,D; x,y nas duas primeiras colunas) o que cai dentro do polígono convexo anti-horário; interpola o resto"""
    out=[]; dentro=X; p=A_(poly); lo,hi=p.min(0),p.max(0); q=(X[:,:,0].max(1)<lo[0])|(X[:,:,0].min(1)>hi[0])|(X[:,:,1].max(1)<lo[1])|(X[:,:,1].min(1)>hi[1]); out.append(X[q]); dentro=X[~q]
    def corta(X,a,n):
        d=(X[:,:,:2]-a)@n; e,d_=[],[]; 
        for t,h in zip(X,d):
            if (h>=-1e-9).all(): e.append(t); continue
            if (h<=1e-9).all(): d_.append(t); continue
            for sg,l in((1,e),(-1,d_)):
                pol=[]
                for i in range(3):
                    j=(i+1)%3
                    if h[i]*sg>=0: pol.append(t[i])
                    if h[i]*h[j]<0: k=h[i]/(h[i]-h[j]); pol.append(t[i]+(t[j]-t[i])*k)
                for i in range(1,len(pol)-1): l.append(np.array([pol[0],pol[i],pol[i+1]]))
        z=np.zeros((0,3,X.shape[2])); return np.array(e) if e else z,np.array(d_) if d_ else z
    for i in range(len(p)):
        if not len(dentro): break
        a,b=p[i],p[(i+1)%len(p)]; d=b-a; n=np.array([d[1],-d[0]]); f,dentro=corta(dentro,a,n/np.linalg.norm(n)); out.append(f)
    return np.concatenate(out)
def rot(eixo,a,p=(0,0,0)):
    c,s=math.cos(a),math.sin(a); M=np.eye(4); M[:3,:3]={'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[eixo]; M[:3,3]=p; return M
# ---------- pintura: cada painel é desenhado em metros; alfa diz o que é: 255 tinta (recebe a cor do carro), 170 fosco, 85 vidro ou lente
TI,FO,VI=255,170,85
class Tela:
    S=3
    def __init__(s,nome,w,h,ppm,cor=(255,255,255),a=TI): s.nome,s.w,s.h,s.k=nome,w,h,ppm*Tela.S; s.px=(max(2,round(w*ppm)),max(2,round(h*ppm))); z=(s.px[0]*Tela.S,s.px[1]*Tela.S); s.kx,s.ky=z[0]/w,z[1]/h; s.rgb=Image.new('RGB',z,cor); s.al=Image.new('L',z,a); s.dr=ImageDraw.Draw(s.rgb); s.da=ImageDraw.Draw(s.al)
    def _p(s,P): return [(float(x)*s.kx,(s.h-float(y))*s.ky) for x,y in P]
    def pol(s,P,cor,a=FO): q=s._p(P); s.dr.polygon(q,fill=cor); a is None or s.da.polygon(q,fill=a); return s
    def lin(s,P,e,cor,a=FO,fecha=False): q=s._p(list(P)+([P[0]] if fecha else [])); w=max(1,round(e*s.k)); s.dr.line(q,fill=cor,width=w,joint='curve'); a is None or s.da.line(q,fill=a,width=w,joint='curve'); return s
    def ret(s,x0,y0,x1,y1,cor,a=FO,r=0.):
        (u0,v1),(u1,v0)=s._p([(x0,y0),(x1,y1)]); q=[min(u0,u1),min(v0,v1),max(u0,u1),max(v0,v1)]; r=r*s.k; s.dr.rounded_rectangle(q,r,fill=cor); a is None or s.da.rounded_rectangle(q,r,fill=a); return s
    def eli(s,x,y,rx,ry,cor,a=FO): (u,v),=s._p([(x,y)]); q=[u-rx*s.kx,v-ry*s.ky,u+rx*s.kx,v+ry*s.ky]; s.dr.ellipse(q,fill=cor); a is None or s.da.ellipse(q,fill=a); return s
    def grad(s,x0,y0,x1,y1,c0,c1,m=None):
        """degradê vertical (y0 embaixo) multiplicado só na cor, dentro do alfa atual"""
        (u0,v1),(u1,v0)=s._p([(x0,y0),(x1,y1)]); u0,u1=min(u0,u1),max(u0,u1); u0,u1,v0,v1=[int(round(t)) for t in(u0,u1,v0,v1)]; b=s.rgb.crop((u0,v0,u1,v1)); 
        if b.size[0]<1 or b.size[1]<1: return s
        g=np.linspace(1,0,b.size[1])[:,None,None]; k=A_(c0)*(1-g)+A_(c1)*g; s.rgb.paste(Image.fromarray(np.clip(np.asarray(b,float)*k,0,255).astype(np.uint8)),(u0,v0)); return s
    def texto(s,x,y,t,h,cor,a=None,fonte='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',an='mm'):
        from PIL import ImageFont; f=ImageFont.truetype(fonte,max(4,int(h*s.k*1.35))); (u,v),=s._p([(x,y)]); s.dr.text((u,v),t,fill=cor,font=f,anchor=an); a is None or s.da.text((u,v),t,fill=a,font=f,anchor=an); return s
    def borra(s,r):
        from PIL import ImageFilter; s.rgb=s.rgb.filter(ImageFilter.GaussianBlur(r*s.k)); s.dr=ImageDraw.Draw(s.rgb); return s
    def pronto(s): a=s.rgb.resize(s.px,Image.LANCZOS); b=s.al.resize(s.px,Image.BOX); a.putalpha(b); return a
class Atlas:
    """prateleiras; borda de 3 px repetida para o mipmap não puxar a cor do vizinho"""
    def __init__(s,W): s.W=W; s.P=[]; s.R={}
    def poe(s,t): s.P.append(t); return t
    def monta(s,B=4):
        L=sorted(s.P,key=lambda t:-t.px[1]); x=y=h=0; pos=[]
        for t in L:
            w_,h_=t.px[0]+2*B,t.px[1]+2*B
            if x+w_>s.W: x=0;y+=h;h=0
            pos.append((x,y)); x+=w_; h=max(h,h_)
        H=int(math.ceil((y+h)/128)*128); s.H=H; im=np.zeros((H,s.W,4),np.uint8); im[:,:,:3]=128; im[:,:,3]=FO
        for t,(x,y) in zip(L,pos): a=np.pad(np.asarray(t.pronto()),((B,B),(B,B),(0,0)),'edge'); im[y:y+a.shape[0],x:x+a.shape[1]]=a; s.R[t.nome]=((x+B)/s.W,(y+B)/H,t.px[0]/s.W,t.px[1]/H,t.w,t.h)
        s.im=Image.fromarray(im,'RGBA'); return s
    def uv(s,nome,x,y):
        """metros do painel -> atlas (v para baixo)"""
        x0,y0,w,h,W,H=s.R[nome]; return np.stack([x0+np.clip(A_(x)/W,0,1)*w,y0+(1-np.clip(A_(y)/H,0,1))*h],-1)
