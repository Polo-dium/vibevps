# Modèle Meshy (hypersportive) -> voiture du jeu : caisse, deux roues, version
# de loin. Textures recuites depuis le modèle fin. Suite : assembler.mjs.
# pip install numpy scipy pillow trimesh xatlas fast-simplification
# python3 tools/voitures/cuire.py <modele-texture.glb> <dossier de sortie>
# Une seule pièce (planche de bord, volant) : ajouter --piece=nom,triangles,
# texture,largeur en mètres (face du modèle vers +z, recentrée) ; un 5e champ « dos »
# retire le revers plat d'un panneau (portière).
# Les essieux (R) sont relevés sur CE modèle : à refaire pour un autre.
import json,struct,io,sys,time,numpy as np,trimesh,xatlas,fast_simplification as fs
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
T0=time.time()
SRC,OUT=sys.argv[1],sys.argv[2]
PIECE=next((a[8:].split(',') for a in sys.argv if a.startswith('--piece=')),None)
b=open(SRC,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; dt={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    o=bv.get('byteOffset',0)+a.get('byteOffset',0); return np.frombuffer(B,dt,a['count']*c,o).reshape(-1,c) if c>1 else np.frombuffer(B,dt,a['count'],o)
p=j['meshes'][0]['primitives'][0]; print(p['attributes'],j['nodes'])
V=acc(p['attributes']['POSITION']).astype('f8'); UV=acc(p['attributes']['TEXCOORD_0']).astype('f8'); F=acc(p['indices']).reshape(-1,3).astype('i8')
def img(t):
    bv=j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]; return np.asarray(Image.open(io.BytesIO(B[bv.get('byteOffset',0):][:bv['byteLength']])).convert('RGB'))
mt=j['materials'][0]; COL=img(mt['pbrMetallicRoughness']['baseColorTexture']['index']); MR=img(mt['pbrMetallicRoughness']['metallicRoughnessTexture']['index'])
# repere du jeu : avant en -z, 4,6 m de long, sol a y = 0
K=4.6/(V[:,0].max()-V[:,0].min()); y0=V[:,1].min(); xm=(V[:,0].max()+V[:,0].min())/2; zm=(V[:,2].max()+V[:,2].min())/2
V=np.c_[-(V[:,2]-zm),V[:,1]-y0,V[:,0]-xm]*K
if PIECE: V=acc(p['attributes']['POSITION']).astype('f8'); K=float(PIECE[3])/np.ptp(V[:,0]); V=(V-(V.max(0)+V.min(0))/2)*K
Vs,first,inv=np.unique(np.round(V,6),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Fs=inv[F]
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); Ns=np.zeros_like(Vs)
for k in range(3): np.add.at(Ns,Fs[:,k],fn)
Ns/=np.linalg.norm(Ns,axis=1,keepdims=True)+1e-20
tree=cKDTree(Vs); UVs=UV[first]; print('charge',len(Vs),len(Fs),round(time.time()-T0,1),'s dims',np.ptp(Vs,axis=0).round(2))
R=[]  # x = cote gauche(-1) droite(+1)
for cx,cy,r in ((-.509,-.0824,.1595),(.5944,-.0857,.1541)): R.append(((cx-xm)*K,(cy-y0)*K,r*K))
print('essieux',R)
ZI=.27*K
Fn=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-20)
# SOURCE D'UN PIXEL (refait le 23/12/2026) : des points semés sur TOUTE la surface du
# modèle fin (~2 mm), pas ses seuls sommets — sur les grandes facettes (aileron,
# pare-brise) les sommets les plus proches étaient ceux d'une paroi intérieure, et la
# texture sortait en plaques. Parmi les points proches de même orientation, on garde
# le plus EXTÉRIEUR, puis on projette sur sa facette.
def semer(n=7000000):
    ar=np.linalg.norm(fn,axis=1); g=np.random.default_rng(1); f=np.sort(g.choice(len(Fs),n,p=ar/ar.sum())); a=np.sqrt(g.random(n)); b_=g.random(n)
    w=np.c_[1-a,a*(1-b_),a*b_]; return f.astype('i4'),cKDTree((Vs[Fs[f]]*w[:,:,None]).sum(1).astype('f4'))
SEM=[None]
# CREUX (prises d'air, dessous des phares) : l'intérieur du modèle y est grossier et
# taché de blanc — tout ce qui est sous la peau (fermeture morphologique du relief vu de
# dessus, et vu de côté pour les flancs) devient noir
from scipy.ndimage import grey_closing,median_filter
def releve(P,a,b,h,lo,hi,r=.004,R=22):
    n=[int((hi[i]-lo[i])/r) for i in (0,1)]; i,j_=((P[:,a]-lo[0])/r).astype(int),((P[:,b]-lo[1])/r).astype(int); k=(i>=0)&(j_>=0)&(i<n[0])&(j_<n[1])
    H=np.full(n,-9.); np.maximum.at(H,(i[k],j_[k]),h[k]); H=median_filter(np.where(H<-8,0,H),3); y,x=np.mgrid[-R:R+1,-R:R+1]
    return grey_closing(H,footprint=x*x+y*y<=R*R),lo,r
RL=[]
def creux(pp):
    if not RL:
        S_=np.asarray(SEM[0][1].data); A=np.c_[abs(S_[:,0]),S_[:,1:]]; RL.extend([releve(A,0,2,A[:,1],(.2,-2.3),(1.,-.95)),releve(A,2,1,A[:,0],(-.1,.25),(1.35,.98),R=30)])
    A=np.c_[abs(pp[:,0]),pp[:,1:]]; o=np.zeros(len(pp),bool)
    for (H,lo,r),a,b,c,s_ in ((RL[0],0,2,1,.02),(RL[1],2,1,0,.06)):
        i,j_=((A[:,a]-lo[0])/r).astype(int),((A[:,b]-lo[1])/r).astype(int); k=(i>=0)&(j_>=0)&(i<H.shape[0])&(j_<H.shape[1]); m=np.zeros(len(pp),bool); m[k]=A[k,c]<H[i[k],j_[k]]-s_; o|=m
    # …seulement dans les ouïes du capot et la prise d'air des portes ; la bande blanche sous l'aileron aussi
    x,y,z=A.T; ouie=(x>.3)&(x<.62)&(z>-1.9)&(z<-1.18); flanc=(z>.42)&(z<1.02)&(y>.42)&(y<.72)&(x<.86)
    return (o&(ouie|flanc))|((z>1.95)&(x<.6)&(y>.62)&(y<.9))
def proche(pp,nq):
    if SEM[0] is None: SEM[0]=semer()
    fs_,T_=SEM[0]; H=np.zeros(len(pp),'i8'); W=np.zeros((len(pp),3))
    for a in range(0,len(pp),200000):
        P=pp[a:a+200000]; Q=nq[a:a+200000]; d,ii=T_.query(P,k=32,workers=-1); c=fs_[ii]; do=(Fn[c]*Q[:,None]).sum(2)
        h=((T_.data[ii]-P[:,None])*Q[:,None]).sum(2) # hauteur au-dessus du pixel : l'extérieur gagne
        m=(d-.7*np.clip(h,-.02,.02)+np.where(do<.35,.05,0.)+np.where(do<0,1.,0.)).argmin(1); z=np.arange(len(P)); f=c[z,m]
        A=Vs[Fs[f,0]]; e0=Vs[Fs[f,1]]-A; e1=Vs[Fs[f,2]]-A; q=P-A
        d00=(e0*e0).sum(1);d01=(e0*e1).sum(1);d11=(e1*e1).sum(1);d20=(q*e0).sum(1);d21=(q*e1).sum(1); D=d00*d11-d01*d01+1e-24
        v_=(d11*d20-d01*d21)/D; w_=(d00*d21-d01*d20)/D; w3=np.maximum(np.stack([1-v_-w_,v_,w_],1),0); w3/=w3.sum(1,keepdims=True)
        H[a:a+len(P)]=f; W[a:a+len(P)]=w3
    return H,W
wm=np.zeros(len(Fs),int); cf=Vs[Fs].mean(1); uc=UV[F].mean(1); lum=COL[np.clip((uc[:,1]*len(COL)).astype(int),0,len(COL)-1),np.clip((uc[:,0]*len(COL)).astype(int),0,len(COL)-1)].mean(1)
for i,(cz,cy,r) in enumerate(R):
    d=np.hypot(Vs[:,2]-cz,Vs[:,1]-cy)
    for s in (1,-1):
        ok=(d<r*1.004)&(Vs[:,0]*s>ZI); m=ok[Fs].all(1); dc=np.hypot(cf[:,2]-cz,cf[:,1]-cy); m&=~((lum>120)&(dc>r*.85)); wm[m]=1+i*2+(s<0)
def nettoie(fc,frac=.02):
    m=trimesh.Trimesh(Vs,fc,process=False); lab=trimesh.graph.connected_component_labels(m.face_adjacency,node_count=len(fc)); c=np.bincount(lab); print('   composantes',sorted(c)[::-1][:6]); return fc[c[lab]>=frac*c.max()]
# MATIÈRES FRANCHES : laque blanche, noir satiné, rouge des feux — ni métal ni rugosité
# en taches (Meshy les tire au jugé), chacune la sienne partout sur la voiture
def matieres(m,c):
    c=c.astype('f4'); l=c.mean(1); k=np.clip((l-70)/90,0,1); k=k*k*(3-2*k); rouge=(c[:,0]>90)&(c[:,1]<.55*c[:,0])
    noir=np.array([27,28,31.])+np.clip(l-28,-10,14)[:,None]*.35; blanc=np.array([228,228,221.])+np.clip(l-222,-26,10)[:,None]*.6
    q=noir*(1-k[:,None])+blanc*k[:,None]; rose=(c[:,0]>150)&(c[:,1]<.78*c[:,0]); rouge|=rose; q[rouge]=c[rouge]; q[rose]=(206,26,20)
    o=np.zeros_like(q); o[:,0]=255; o[:,1]=np.where(rouge,60,92*(1-k)+72*k); return np.clip(o,0,255).astype('u1'),np.clip(q,0,255).astype('u1')
def cuire(fc,cible,taille,nom,centre=None):
    u=np.unique(fc); mp=np.full(len(Vs),-1); mp[u]=np.arange(len(u)); a,q=fs.simplify(Vs[u].astype('f4'),mp[fc].astype('i4'),target_count=cible,agg=4)
    ar=np.linalg.norm(np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]),axis=1); q=q[ar>1e-9]
    gq=np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]).astype(float); ln=np.zeros((len(a),3))
    for k in range(3): np.add.at(ln,q[:,k],gq)
    ln/=np.linalg.norm(ln,axis=1,keepdims=True)+1e-20
    d,ix=tree.query(a,k=12); do=(Ns[np.minimum(ix,len(Ns)-1)]*ln[:,None]).sum(2); sc=np.where(do>.55,d,9.); z=np.arange(len(a)); m=sc.argmin(1); na=np.where((sc[z,m]<9)[:,None],Ns[ix[z,m]],ln)
    at=xatlas.Atlas(); at.add_mesh(a.astype('f4'),q.astype('u4'),na.astype('f4'))
    co=xatlas.ChartOptions(); co.max_cost=4; po=xatlas.PackOptions(); po.resolution=taille; po.padding=4; po.bilinear=True
    at.generate(chart_options=co,pack_options=po); vm,idx,uv=at[0]; idx=idx.astype(int)
    P=a[vm].astype(float); nn=na[vm]; uv=uv*(at.width/max(at.width,at.height),at.height/max(at.width,at.height)) if at.width!=at.height else uv
    # tangentes (glTF : v vers le bas, bitangente = -dP/dv)
    e1=P[idx[:,1]]-P[idx[:,0]];e2=P[idx[:,2]]-P[idx[:,0]];d1=uv[idx[:,1]]-uv[idx[:,0]];d2=uv[idx[:,2]]-uv[idx[:,0]]
    dt=(d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]); dt=np.where(abs(dt)<1e-14,1e-14,dt)[:,None]
    Tg=(e1*d2[:,1:]-e2*d1[:,1:])/dt; Bt=-(e2*d1[:,:1]-e1*d2[:,:1])/dt
    t=np.zeros_like(P);bt=np.zeros_like(P)
    for k in range(3): np.add.at(t,idx[:,k],Tg/(np.linalg.norm(Tg,axis=1,keepdims=True)+1e-12)); np.add.at(bt,idx[:,k],Bt/(np.linalg.norm(Bt,axis=1,keepdims=True)+1e-12))
    t-=nn*(t*nn).sum(1,keepdims=True); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-12; w=np.where((np.cross(nn,t)*bt).sum(1)<0,-1.,1.)
    S=taille; tid=np.full((S,S),-1,'i4'); ba=np.zeros((S,S,2),'f4'); px=uv*S-.5
    for i,tr in enumerate(idx):
        A,Bb,C=px[tr]; x0,y0_=np.maximum(np.floor(px[tr].min(0)-.6),0).astype(int); x1,y1=np.minimum(np.ceil(px[tr].max(0)+.6),S-1).astype(int)
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0_,y1+1)); D=(Bb[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(Bb[1]-A[1])
        if abs(D)<1e-9: continue
        b1=((X-A[0])*(C[1]-A[1])-(C[0]-A[0])*(Y-A[1]))/D; b2=((Bb[0]-A[0])*(Y-A[1])-(X-A[0])*(Bb[1]-A[1]))/D
        k=(b1>=-1e-4)&(b2>=-1e-4)&(b1+b2<=1.0001); tid[Y[k],X[k]]=i; ba[Y[k],X[k],0]=b1[k]; ba[Y[k],X[k],1]=b2[k]
    yy,xx=np.nonzero(tid>=0); tr=idx[tid[yy,xx]]; b1,b2=ba[yy,xx].T[:,:,None]; b0=1-b1-b2
    I=lambda q:q[tr[:,0]]*b0+q[tr[:,1]]*b1+q[tr[:,2]]*b2
    pp=I(P); np_=I(nn); np_/=np.linalg.norm(np_,axis=1,keepdims=True)+1e-12; tp=I(t); tp-=np_*(tp*np_).sum(1,keepdims=True); tp/=np.linalg.norm(tp,axis=1,keepdims=True)+1e-12; bp=np.cross(np_,tp)*w[tr[:,0]][:,None]
    hf,hw=proche(pp,np_); uvh=(UV[F[hf]]*hw[:,:,None]).sum(1); hn0=(Ns[Fs[hf]]*hw[:,:,None]).sum(1); hn0/=np.linalg.norm(hn0,axis=1,keepdims=True)+1e-12
    def lit(im,q):
        s=im.shape[0]; x=q[:,0]*s-.5; y=q[:,1]*s-.5; x0=np.floor(x).astype(int); y0=np.floor(y).astype(int); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]; g=lambda a,b:im[np.clip(b,0,s-1),np.clip(a,0,s-1)].astype('f4')
        return np.round((g(x0,y0)*(1-fx)+g(x0+1,y0)*fx)*(1-fy)+(g(x0,y0+1)*(1-fx)+g(x0+1,y0+1)*fx)*fy).astype('u1')
    hn=hn0; loc=np.stack([(hn*tp).sum(1),(hn*bp).sum(1),(hn*np_).sum(1)],1); loc[:,2]=np.maximum(loc[:,2],.15); loc/=np.linalg.norm(loc,axis=1,keepdims=True)
    ou=distance_transform_edt(tid<0,return_distances=False,return_indices=True)
    def carte(val): m=np.zeros((S,S,3),'u1'); m[yy,xx]=val; return Image.fromarray(m[ou[0],ou[1]])
    cq,mq=lit(COL,uvh),lit(MR,uvh)
    if not PIECE and not nom.startswith('roue'): 
        mq,cq=matieres(mq,cq); cr=creux(pp); cr&=~((cq[:,0]>90)&(cq[:,1]<.55*cq[:,0])); cq[cr]=(13,14,16); mq[cr]=(255,190,0)
    C,M,NM=carte(cq),carte(mq),carte(np.round((loc*.5+.5)*255))
    if centre is not None: P=P-centre
    g=trimesh.Trimesh(P,idx,vertex_normals=nn,process=False); [v_.tofile(f'{OUT}/{nom}.{k_}') for k_,v_ in dict(P=P.astype('f4'),N=nn.astype('f4'),T=np.c_[t,w].astype('f4'),U=uv.astype('f4'),I=idx.astype('u4')).items()]
    C.save(f'{OUT}/{nom}_c.png');M.save(f'{OUT}/{nom}_m.png');NM.save(f'{OUT}/{nom}_n.png'); print(nom,'triangles',len(idx),'sommets',len(P),'iles',at.chart_count,'remplissage',round((tid>=0).mean(),2),round(time.time()-T0,1),'s')
if PIECE and len(PIECE)>4: # 'dos' : retire le revers plat (tourné vers +z), jamais vu — toute la texture va au côté visible
    c_=Vs[Fs].mean(1); k_=(Fn[:,2]>.6)&(c_[:,1]<Vs[:,1].max()-.13*np.ptp(Vs[:,1])); Fs,F,fn,Fn=Fs[~k_],F[~k_],fn[~k_],Fn[~k_]
if PIECE: cuire(nettoie(Fs,.0002),int(PIECE[1]),int(PIECE[2]),PIECE[0]); sys.exit()
caisse=Fs[wm==0]
cuire(nettoie(caisse,.0005),42000,2048,'caisse')
cuire(nettoie(Fs,.0005),9000,1024,'caisse_loin')
for i,nm in enumerate(('roueAv','roueAr')):
    cz,cy,r=R[i]; fc=Fs[wm==1+2*i]; c=Vs[fc].mean(1); dc=np.hypot(c[:,2]-cz,c[:,1]-cy)
    pneu=(dc>r*.80)&(c[:,1]<cy); jante=(dc<=r*.80)&(c[:,0]>.305*K)
    # le haut du pneu touchait l'aile : on reprend la moitie basse, tournee d'un demi-tour
    n0=len(Vs); q=fc[pneu]; u,iv=np.unique(q,return_inverse=True); W2=Vs[u].copy(); W2[:,2]=2*cz-W2[:,2]; W2[:,1]=2*cy-W2[:,1]; N2=Ns[u]*[1,-1,-1]
    sel=np.nonzero(wm==1+2*i)[0]
    P0=(Vs,Fs,Ns,fn,F,tree,Fn)
    f2=iv.reshape(-1,3)+n0; Vs=np.r_[Vs,W2]; Ns=np.r_[Ns,N2]; Fs=np.r_[Fs,f2]; F=np.r_[F,F[sel[pneu]]]; fn=np.r_[fn,fn[sel[pneu]]*[1,-1,-1]]; Fn=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-20)
    # seule la roue sert de source
    g=np.r_[fc[pneu],f2,fc[jante]]; keep=np.zeros(len(Vs),bool); keep[g]=True; T_=Vs.copy(); T_[~keep]+=1000; tree=cKDTree(T_)
    V0,Fs0=Vs,Fs; m_=keep[Fs].all(1); Fs,F,fn,Fn=Fs[m_],F[m_],fn[m_],Fn[m_]; SEM[0]=semer(1500000)
    cuire(nettoie(g,.01),7000,1024,nm,np.array([0,cy,cz]))
    Vs,Fs,Ns,fn,F,tree,Fn=P0
json.dump([list(map(float,r)) for r in R],open(f'{OUT}/roues.json','w'))
