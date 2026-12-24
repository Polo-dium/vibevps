# Modèle Meshy (Rafale, train sorti) -> avion du jeu : cellule, train avant, train
# principal gauche (le droit est son miroir), version de loin. Couleur et relief
# recuits depuis le modèle fin. Suite : assembler.mjs.
# pip install numpy scipy pillow trimesh xatlas fast-simplification
#   python3 tools/avions/cuire.py <modele.glb> <dossier de sortie>
# Repère du jeu : nez en −z, sol des roues à y = 0, 1 unité = 1 m (15,27 m de long).
import json,struct,io,sys,time,numpy as np,trimesh,xatlas,fast_simplification as fs
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
T0=time.time(); SRC,OUT=sys.argv[1],sys.argv[2]; LONG=15.27
b=open(SRC,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; dt={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    o=bv.get('byteOffset',0)+a.get('byteOffset',0); q=np.frombuffer(B,dt,a['count']*c,o); return q.reshape(-1,c) if c>1 else q
p=j['meshes'][0]['primitives'][0]; V0=acc(p['attributes']['POSITION']).astype('f8'); UV=acc(p['attributes']['TEXCOORD_0']).astype('f8'); F=acc(p['indices']).reshape(-1,3).astype('i8')
def img(t):
    bv=j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]; return np.asarray(Image.open(io.BytesIO(B[bv.get('byteOffset',0):][:bv['byteLength']])).convert('RGB'))
mt=j['materials'][0]; COL=img(mt['pbrMetallicRoughness']['baseColorTexture']['index']); MR=img(mt['pbrMetallicRoughness']['metallicRoughnessTexture']['index'])
# modèle : nez en −x, haut +y → jeu : nez en −z
K=LONG/np.ptp(V0[:,0]); ym=V0[:,1].min(); xm=(V0[:,0].max()+V0[:,0].min())/2
V=np.c_[-V0[:,2],V0[:,1]-ym,V0[:,0]-xm]*K
Vs,first,inv=np.unique(np.round(V,5),axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Fs=inv[F]
ok=(Fs[:,0]!=Fs[:,1])&(Fs[:,1]!=Fs[:,2])&(Fs[:,0]!=Fs[:,2]); Fs,F=Fs[ok],F[ok]
fn=np.cross(Vs[Fs[:,1]]-Vs[Fs[:,0]],Vs[Fs[:,2]]-Vs[Fs[:,0]]); Ns=np.zeros_like(Vs)
for k in range(3): np.add.at(Ns,Fs[:,k],fn)
Ns/=np.linalg.norm(Ns,axis=1,keepdims=True)+1e-20; Fn=fn/(np.linalg.norm(fn,axis=1,keepdims=True)+1e-20)
C=Vs[Fs].mean(1); my=lambda y:(y-ym)*K; mx=lambda x:(x-xm)*K
# trains : ce qui dépasse sous le ventre, autour de chaque jambe
avant=(C[:,1]<my(-.158))&(C[:,2]>mx(-.44))&(C[:,2]<mx(-.2))&(abs(C[:,0])<.07*K)
gauche=(C[:,1]<my(-.176))&(C[:,2]>mx(.14))&(C[:,2]<mx(.42))&(C[:,0]<-.05*K)
droite=(C[:,1]<my(-.176))&(C[:,2]>mx(.14))&(C[:,2]<mx(.42))&(C[:,0]>.05*K)
print('triangles',len(Fs),'train avant',avant.sum(),'gauche',gauche.sum(),'droite',droite.sum(),'K',round(K,3),round(time.time()-T0,1),'s')
# débris du découpage (bouts d'antennes, plis du ventre) : rendus à la cellule
def garder(m):
    q=np.nonzero(m)[0]; t=trimesh.Trimesh(Vs,Fs[q],process=False); l=trimesh.graph.connected_component_labels(t.face_adjacency,node_count=len(q)); c=np.bincount(l); o=np.zeros_like(m); o[q[c[l]>=.05*c.max()]]=True; return o
avant,gauche,droite=garder(avant),garder(gauche),garder(droite)
def boite(m): q=Vs[np.unique(Fs[m])]; return q.min(0).round(2).tolist(),q.max(0).round(2).tolist()
print('avant',boite(avant)); print('gauche',boite(gauche)); print('droite',boite(droite))
def semer(sel,n):
    ar=np.linalg.norm(fn[sel],axis=1); g=np.random.default_rng(1); f=np.sort(sel[g.choice(len(sel),n,p=ar/ar.sum())]); a=np.sqrt(g.random(n)); q=g.random(n)
    w=np.c_[1-a,a*(1-q),a*q]; return f.astype('i4'),cKDTree((Vs[Fs[f]]*w[:,:,None]).sum(1).astype('f4'))
def proche(sem,pp,nq):
    fs_,T_=sem; H=np.zeros(len(pp),'i8'); W=np.zeros((len(pp),3))
    for a in range(0,len(pp),200000):
        P=pp[a:a+200000]; Q=nq[a:a+200000]; d,ii=T_.query(P,k=24,workers=-1); c=fs_[ii]; do=(Fn[c]*Q[:,None]).sum(2); h=((T_.data[ii]-P[:,None])*Q[:,None]).sum(2)
        m=(d-.7*np.clip(h,-.03,.03)+np.where(do<.35,.08,0.)+np.where(do<0,1.,0.)).argmin(1); z=np.arange(len(P)); f=c[z,m]
        A=Vs[Fs[f,0]]; e0=Vs[Fs[f,1]]-A; e1=Vs[Fs[f,2]]-A; q=P-A
        d00=(e0*e0).sum(1);d01=(e0*e1).sum(1);d11=(e1*e1).sum(1);d20=(q*e0).sum(1);d21=(q*e1).sum(1); D=d00*d11-d01*d01+1e-24
        v_=(d11*d20-d01*d21)/D; w_=(d00*d21-d01*d20)/D; w3=np.maximum(np.stack([1-v_-w_,v_,w_],1),0); w3/=w3.sum(1,keepdims=True); H[a:a+len(P)]=f; W[a:a+len(P)]=w3
    return H,W
def cuire(sel,cible,taille,nom,pts,centre=None,agg=4):
    sel=np.nonzero(sel)[0]; fc=Fs[sel]; m=trimesh.Trimesh(Vs,fc,process=False); lab=trimesh.graph.connected_component_labels(m.face_adjacency,node_count=len(fc)); c=np.bincount(lab); fc=fc[c[lab]>=.004*c.max()]
    u=np.unique(fc); mp=np.full(len(Vs),-1); mp[u]=np.arange(len(u)); a,q=fs.simplify(Vs[u].astype('f4'),mp[fc].astype('i4'),target_count=cible,agg=agg)
    q=q[np.linalg.norm(np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]),axis=1)>1e-8]
    gq=np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]).astype(float); ln=np.zeros((len(a),3))
    for k in range(3): np.add.at(ln,q[:,k],gq)
    ln/=np.linalg.norm(ln,axis=1,keepdims=True)+1e-20
    tr_=cKDTree(Vs[u]); d,ix=tr_.query(a,k=12); do=(Ns[u][ix]*ln[:,None]).sum(2); sc=np.where(do>.55,d,9.); z=np.arange(len(a)); mm=sc.argmin(1); na=np.where((sc[z,mm]<9)[:,None],Ns[u][ix[z,mm]],ln)
    at=xatlas.Atlas(); at.add_mesh(a.astype('f4'),q.astype('u4'),na.astype('f4')); co=xatlas.ChartOptions(); co.max_cost=4; po=xatlas.PackOptions(); po.resolution=taille; po.padding=4; po.bilinear=True
    at.generate(chart_options=co,pack_options=po); vm,idx,uv=at[0]; idx=idx.astype(int); P=a[vm].astype(float); nn=na[vm]
    if at.width!=at.height: uv=uv*(at.width/max(at.width,at.height),at.height/max(at.width,at.height))
    e1=P[idx[:,1]]-P[idx[:,0]];e2=P[idx[:,2]]-P[idx[:,0]];d1=uv[idx[:,1]]-uv[idx[:,0]];d2=uv[idx[:,2]]-uv[idx[:,0]]; dt=(d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]); dt=np.where(abs(dt)<1e-14,1e-14,dt)[:,None]
    Tg=(e1*d2[:,1:]-e2*d1[:,1:])/dt; Bt=-(e2*d1[:,:1]-e1*d2[:,:1])/dt; t=np.zeros_like(P);bt=np.zeros_like(P)
    for k in range(3): np.add.at(t,idx[:,k],Tg/(np.linalg.norm(Tg,axis=1,keepdims=True)+1e-12)); np.add.at(bt,idx[:,k],Bt/(np.linalg.norm(Bt,axis=1,keepdims=True)+1e-12))
    t-=nn*(t*nn).sum(1,keepdims=True); l=np.linalg.norm(t,axis=1,keepdims=True); t=np.where(l>1e-6,t/(l+1e-12),np.cross(nn,[.3,.9,.2])); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-12; w=np.where((np.cross(nn,t)*bt).sum(1)<0,-1.,1.)
    S=taille; tid=np.full((S,S),-1,'i4'); ba=np.zeros((S,S,2),'f4'); px=uv*S-.5
    for i,tr in enumerate(idx):
        A,Bb,Cc=px[tr]; x0,y0_=np.maximum(np.floor(px[tr].min(0)-.6),0).astype(int); x1,y1=np.minimum(np.ceil(px[tr].max(0)+.6),S-1).astype(int); X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0_,y1+1)); D=(Bb[0]-A[0])*(Cc[1]-A[1])-(Cc[0]-A[0])*(Bb[1]-A[1])
        if abs(D)<1e-9: continue
        b1=((X-A[0])*(Cc[1]-A[1])-(Cc[0]-A[0])*(Y-A[1]))/D; b2=((Bb[0]-A[0])*(Y-A[1])-(X-A[0])*(Bb[1]-A[1]))/D; k=(b1>=-1e-4)&(b2>=-1e-4)&(b1+b2<=1.0001); tid[Y[k],X[k]]=i; ba[Y[k],X[k],0]=b1[k]; ba[Y[k],X[k],1]=b2[k]
    yy,xx=np.nonzero(tid>=0); tr=idx[tid[yy,xx]]; b1,b2=ba[yy,xx].T[:,:,None]; b0=1-b1-b2; I=lambda q:q[tr[:,0]]*b0+q[tr[:,1]]*b1+q[tr[:,2]]*b2
    pp=I(P); np_=I(nn); np_/=np.linalg.norm(np_,axis=1,keepdims=True)+1e-12; tp=I(t); tp-=np_*(tp*np_).sum(1,keepdims=True); tp/=np.linalg.norm(tp,axis=1,keepdims=True)+1e-12; bp=np.cross(np_,tp)*w[tr[:,0]][:,None]
    hf,hw=proche(semer(sel,pts),pp,np_); uvh=(UV[F[hf]]*hw[:,:,None]).sum(1); hn=(Ns[Fs[hf]]*hw[:,:,None]).sum(1); hn/=np.linalg.norm(hn,axis=1,keepdims=True)+1e-12
    def lit(im,q):
        s=im.shape[0]; x=q[:,0]*s-.5; y=q[:,1]*s-.5; x0=np.floor(x).astype(int); y0=np.floor(y).astype(int); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]; g=lambda a,b:im[np.clip(b,0,s-1),np.clip(a,0,s-1)].astype('f4')
        return np.round((g(x0,y0)*(1-fx)+g(x0+1,y0)*fx)*(1-fy)+(g(x0,y0+1)*(1-fx)+g(x0+1,y0+1)*fx)*fy).astype('u1')
    loc=np.stack([(hn*tp).sum(1),(hn*bp).sum(1),(hn*np_).sum(1)],1); loc[:,2]=np.maximum(loc[:,2],.2); loc/=np.linalg.norm(loc,axis=1,keepdims=True); ou=distance_transform_edt(tid<0,return_distances=False,return_indices=True)
    def carte(val): m=np.zeros((S,S,3),'u1'); m[yy,xx]=val; return Image.fromarray(m[ou[0],ou[1]])
    if centre is not None: P=P-centre
    for k_,v_ in dict(P=P.astype('f4'),N=nn.astype('f4'),T=np.c_[t,w].astype('f4'),U=uv.astype('f4'),I=idx.astype('u4')).items(): v_.tofile(f'{OUT}/{nom}.{k_}')
    carte(lit(COL,uvh)).save(f'{OUT}/{nom}_c.png'); carte(lit(MR,uvh)).save(f'{OUT}/{nom}_m.png'); carte(np.round((loc*.5+.5)*255)).save(f'{OUT}/{nom}_n.png')
    print(nom,'triangles',len(idx),'sommets',len(P),'îles',at.chart_count,'remplissage',round((tid>=0).mean(),2),round(time.time()-T0,1),'s',flush=True)
corps=~(avant|gauche|droite)
# charnière de chaque jambe : en haut, au milieu (le train se replie autour d'elle)
def charniere(m): q=Vs[np.unique(Fs[m])]; h=q[q[:,1]>q[:,1].max()-.25]; return np.array([h[:,0].mean(),q[:,1].max(),h[:,2].mean()])
CH={'avant':charniere(avant),'gauche':charniere(gauche)}
json.dump({k:v.round(3).tolist() for k,v in CH.items()},open(f'{OUT}/charnieres.json','w')); print('charnières',CH)
quoi=sys.argv[3:] or ['cellule','loin','trains']
if 'trains' in quoi: cuire(avant,2600,512,'trainAv',600000,CH['avant']); cuire(gauche,3000,512,'trainG',600000,CH['gauche'])
if 'loin' in quoi: cuire(corps,4200,1024,'loin',3000000)
if 'cellule' in quoi: cuire(corps,26000,2048,'cellule',6000000)
