# Alcantara raccordable (512 px = 0,5 m) recousue (« image quilting ») depuis la planche
# de bord cuite (cuire.py --piece=planche) : zones propres relevées à l'œil sur l'atlas.
# python3 tools/voitures/alcantara.py <dossier de cuire.py> <sortie.webp>
import sys,numpy as np,scipy.ndimage as nd
from PIL import Image
C=np.asarray(Image.open(sys.argv[1]+'/planche_c.png').convert('RGB')).astype('f4');N=np.asarray(Image.open(sys.argv[1]+'/planche_n.png').convert('RGB')).astype('f4')
s=2048/900
zones=[(8,82,246,134),(722,440,800,610),(400,95,482,165),(110,765,215,822),(570,90,640,170),(80,650,200,700)] # x0,y0,x1,y1 sur l'aperçu
P=[]
for x0,y0,x1,y1 in zones:
    a=[int(v*s) for v in (x0,y0,x1,y1)];p=np.concatenate([C[a[1]:a[3],a[0]:a[2]],N[a[1]:a[3],a[0]:a[2]]],2)
    c=p[...,:3];r=nd.binary_dilation((c[...,0]>1.45*c[...,1]+4)|(c.mean(2)>58),iterations=7);print(p.shape,'hors matiere',r.mean().round(3),c.mean((0,1)).round(1),c.std((0,1)).round(1))
    P.append((p,r))
B,O,S=96,28,512;g=np.random.default_rng(5);n=S//(B-O)+1
st=(B-O);n=int(np.ceil(S/st));st=S/n
out=np.zeros((S,S,6),'f4');fait=np.zeros((S,S),bool)
def cand():
    while 1:
        p,r=P[g.integers(len(P))]
        if p.shape[0]<=B or p.shape[1]<=B: continue
        y,x=g.integers(p.shape[0]-B),g.integers(p.shape[1]-B)
        if r[y:y+B,x:x+B].mean()<.001 and abs(p[y:y+B,x:x+B,:3].mean()-27)<9: 
            q=p[y:y+B,x:x+B]
            return q
def coupe(E): # chemin de moindre écart, axe vertical ; rend l'indice par ligne
    D=E.copy()
    for i in range(1,len(D)):
        l=np.r_[9e9,D[i-1,:-1]];r=np.r_[D[i-1,1:],9e9];D[i]+=np.minimum(np.minimum(l,D[i-1]),r)
    k=int(D[-1].argmin());o=[k]
    for i in range(len(D)-2,-1,-1):
        a=max(0,k-1);k=a+int(D[i,a:k+2].argmin());o.append(k)
    return np.array(o[::-1])
for j in range(n):
    for i in range(n):
        yy=(int(j*st)+np.arange(B))%S;xx=(int(i*st)+np.arange(B))%S;cur=out[np.ix_(yy,xx)];f=fait[np.ix_(yy,xx)]
        best=None
        for _ in range(400):
            q=cand();e=(((q[...,:3]-cur[...,:3])**2).sum(2)*f).sum()/max(1,f.sum())
            if best is None or e<best[0]: best=(e,q)
        q=best[1];E=((q[...,:3]-cur[...,:3])**2).sum(2);m=np.ones((B,B),bool)
        if f[B//2:-O or None,0].any() or f[B//2,0]:
            c=coupe(E[:,:O]);m&=np.arange(B)[None]>=c[:,None]
        if f[0,B//2]:
            c=coupe(E[:O].T);m&=(np.arange(B)[None]>=c[:,None]).T
        if f[B//2,-1]:
            c=coupe(E[:,-O:]);m&=np.arange(B)[None]<=(B-O+c)[:,None]
        if f[-1,B//2]:
            c=coupe(E[-O:].T);m&=(np.arange(B)[None]<=(B-O+c)[:,None]).T
        m|=~f
        a=m.astype('f4')
        cur=np.where(m[...,None],q,cur);out[np.ix_(yy,xx)]=cur;fait[np.ix_(yy,xx)]=True
import scipy.ndimage as nd
c=out[...,:3];bas=nd.gaussian_filter(c,(70,70,0),mode='wrap');c=c-nd.gaussian_filter(c,(34,34,0),mode='wrap');l=np.sqrt(nd.gaussian_filter((c**2).mean(2),45,mode='wrap'))[...,None];c=c/l*4.6+[24.5,25,25.5] # pas de tache qui se répète
Image.fromarray(np.clip(c,0,255).astype('u1')).save(sys.argv[2],quality=92)
