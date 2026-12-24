# Modèles Meshy (glb, 1 à 3 millions de triangles, d'un seul tenant) -> pièces du jeu.
# Commun aux recettes tools/avions/cockpit.py et tools/voitures/gt.py ; la suite est
# tools/voitures/assembler.mjs (GLB compressés).
# pip install numpy scipy pillow trimesh xatlas fast-simplification   (et gcc pour visible.c)
import json,struct,io,os,subprocess,tempfile,time,numpy as np,trimesh,xatlas,fast_simplification as fs
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
T0=time.time(); ICI=os.path.dirname(os.path.abspath(__file__))
def norme(a): return a/(np.linalg.norm(a,axis=1,keepdims=True)+1e-20)
class Modele:
    """V : sommets soudés (N,3) ; F : triangles ; UV par coin ; COL, MR : images"""
    def __init__(s,src,vers): # vers(positions) -> positions dans le repère du jeu (peut déformer)
        b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
        def acc(i):
            a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; dt={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
            q=np.frombuffer(B,dt,a['count']*c,bv.get('byteOffset',0)+a.get('byteOffset',0)); return q.reshape(-1,c) if c>1 else q
        def img(t):
            bv=j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]; return np.asarray(Image.open(io.BytesIO(B[bv.get('byteOffset',0):][:bv['byteLength']])).convert('RGB'))
        p=j['meshes'][0]['primitives'][0]; mt=j['materials'][0]['pbrMetallicRoughness']
        s.COL=img(mt['baseColorTexture']['index']); s.MR=img(mt['metallicRoughnessTexture']['index'])
        V0=acc(p['attributes']['POSITION']).astype('f8'); uv=acc(p['attributes']['TEXCOORD_0']).astype('f8'); F=acc(p['indices']).reshape(-1,3).astype('i8')
        Vs,inv=np.unique(np.round(V0,6),axis=0,return_inverse=True); inv=inv.ravel(); Fs=inv[F]
        ok=(Fs[:,0]!=Fs[:,1])&(Fs[:,1]!=Fs[:,2])&(Fs[:,0]!=Fs[:,2])
        s.V0=Vs; s.V=vers(Vs); s.F=Fs[ok]; s.UV=uv[F[ok]].astype('f4'); s.normales()
        print(os.path.basename(src),len(s.V),'sommets',len(s.F),'triangles, boîte',s.V.min(0).round(3),s.V.max(0).round(3),round(time.time()-T0,1),'s',flush=True)
    def normales(s):
        a=s.V[s.F[:,0]]; fn=np.cross(s.V[s.F[:,1]]-a,s.V[s.F[:,2]]-a); s.aire=np.linalg.norm(fn,axis=1); N=np.zeros_like(s.V)
        for k in range(3): np.add.at(N,s.F[:,k],fn)
        s.N=norme(N); s.Fn=norme(fn)
    def ajouter(s,V,F,UV): # pièces fabriquées (demi-roue retournée…) : mêmes textures
        n=len(s.V); s.V=np.r_[s.V,V]; s.F=np.r_[s.F,F+n]; s.UV=np.r_[s.UV,UV]; s.normales(); return np.r_[np.zeros(len(s.F)-len(F),bool),np.ones(len(F),bool)]
    @property
    def C(s): return s.V[s.F].mean(1)
    def couleurs(s): # couleur au centre de chaque triangle
        u=s.UV.mean(1); h,w=s.COL.shape[:2]; return s.COL[np.clip((u[:,1]*h).astype(int),0,h-1),np.clip((u[:,0]*w).astype(int),0,w-1)].astype(int)
    def garder(s,m,part=.05): # morceaux d'un seul tenant : jette les miettes
        q=np.nonzero(m)[0]
        if not len(q): return m
        t=trimesh.Trimesh(s.V,s.F[q],process=False); l=trimesh.graph.connected_component_labels(t.face_adjacency,node_count=len(q)); c=np.bincount(l); o=np.zeros_like(m); o[q[c[l]>=part*c.max()]]=True; return o
    def voisins(s,m,tours=1): # étend une sélection aux triangles qui touchent ses sommets
        for _ in range(tours): v=np.zeros(len(s.V),bool); v[s.F[m]]=True; m=v[s.F].any(1)
        return m
    def vus(s,yeux,m=None,px=1500): # triangles vus depuis ces points, dans toutes les directions
        m=np.ones(len(s.F),bool) if m is None else m; q=np.nonzero(m)[0]; d=tempfile.mkdtemp(); exe=os.path.join(tempfile.gettempdir(),'meshy-visible')
        subprocess.run(['gcc','-O3','-march=native','-o',exe,os.path.join(ICI,'visible.c'),'-lm'],check=True)
        s.V.astype('f4').tofile(d+'/v'); s.F[q].astype('i4').tofile(d+'/f'); np.asarray(yeux,'f4').tofile(d+'/y')
        subprocess.run([exe,d+'/v',d+'/f',d+'/y',str(len(q)),str(len(yeux)),str(px),d+'/o'],check=True); o=np.zeros(len(s.F),bool); o[q[np.fromfile(d+'/o','u1')>0]]=True; return o
    def semer(s,sel,n):
        ar=s.aire[sel]; g=np.random.default_rng(1); f=np.sort(sel[g.choice(len(sel),n,p=ar/ar.sum())]); a=np.sqrt(g.random(n)); q=g.random(n); w=np.c_[1-a,a*(1-q),a*q]
        return f.astype('i4'),cKDTree((s.V[s.F[f]]*w[:,:,None]).sum(1).astype('f4'))
    def proche(s,sem,pp,nq,ep=.03): # facette du modèle fin la plus proche, de même sens, la plus extérieure
        fs_,T=sem; H=np.zeros(len(pp),'i8'); W=np.zeros((len(pp),3))
        for a in range(0,len(pp),200000):
            P=pp[a:a+200000]; Q=nq[a:a+200000]; d,ii=T.query(P,k=24,workers=-1); c=fs_[ii]; do=(s.Fn[c]*Q[:,None]).sum(2); h=((T.data[ii]-P[:,None])*Q[:,None]).sum(2)
            m=(d-.7*np.clip(h,-ep,ep)+np.where(do<.35,ep*2.5,0.)+np.where(do<0,1.,0.)).argmin(1); z=np.arange(len(P)); f=c[z,m]
            A=s.V[s.F[f,0]]; e0=s.V[s.F[f,1]]-A; e1=s.V[s.F[f,2]]-A; q=P-A
            d00=(e0*e0).sum(1);d01=(e0*e1).sum(1);d11=(e1*e1).sum(1);d20=(q*e0).sum(1);d21=(q*e1).sum(1); D=d00*d11-d01*d01+1e-24
            v=(d11*d20-d01*d21)/D; w=(d00*d21-d01*d20)/D; w3=np.maximum(np.stack([1-v-w,v,w],1),0); w3/=w3.sum(1,keepdims=True); H[a:a+len(P)]=f; W[a:a+len(P)]=w3
        return H,W
    def cuire(s,sel,cible,taille,nom,out,pts=4000000,centre=None,agg=4,part=.004,retouche=None,ep=.03,source=None,cout=4,lisse=0):
        """allège la sélection, déplie, recuit couleur / matière / relief ; retouche(points, couleur, matière)"""
        sel=np.nonzero(s.garder(sel,part))[0]; fc=s.F[sel]; u=np.unique(fc); mp=np.full(len(s.V),-1); mp[u]=np.arange(len(u))
        a,q=fs.simplify(s.V[u].astype('f4'),mp[fc].astype('i4'),target_count=cible,agg=agg) if cible<len(fc) else (s.V[u].astype('f4'),mp[fc])
        g=np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]).astype(float); k=np.linalg.norm(g,axis=1)>1e-10; q,g=q[k],g[k]; ln=np.zeros((len(a),3))
        for k in range(3): np.add.at(ln,q[:,k],g)
        ln=norme(ln); Nu=s.N[u]
        for _ in range(lisse): # normales lissées : une tôle, pas une peau (reflets sans marbrures)
            S_=np.zeros_like(Nu); f_=mp[fc]
            for i in range(3): np.add.at(S_,f_[:,i],Nu[f_[:,(i+1)%3]]+Nu[f_[:,(i+2)%3]])
            S_=norme(S_); Nu=np.where((S_*s.N[u]).sum(1,keepdims=True)>.9,S_,s.N[u])
        d,ix=cKDTree(s.V[u]).query(a,k=12); do=(Nu[ix]*ln[:,None]).sum(2); sc=np.where(do>.55,d,9.); z=np.arange(len(a)); mm=sc.argmin(1); na=np.where((sc[z,mm]<9)[:,None],Nu[ix[z,mm]],ln)
        at=xatlas.Atlas(); at.add_mesh(a.astype('f4'),q.astype('u4'),na.astype('f4')); co=xatlas.ChartOptions(); co.max_cost=cout; po=xatlas.PackOptions(); po.resolution=taille; po.padding=4; po.bilinear=True
        at.generate(chart_options=co,pack_options=po); vm,idx,uv=at[0]; idx=idx.astype(int); P=a[vm].astype(float); nn=na[vm]
        if at.width!=at.height: uv=uv*(at.width/max(at.width,at.height),at.height/max(at.width,at.height))
        e1=P[idx[:,1]]-P[idx[:,0]];e2=P[idx[:,2]]-P[idx[:,0]];d1=uv[idx[:,1]]-uv[idx[:,0]];d2=uv[idx[:,2]]-uv[idx[:,0]]; dt=(d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]); dt=np.where(abs(dt)<1e-14,1e-14,dt)[:,None]
        Tg=(e1*d2[:,1:]-e2*d1[:,1:])/dt; Bt=-(e2*d1[:,:1]-e1*d2[:,:1])/dt; t=np.zeros_like(P);bt=np.zeros_like(P)
        for k in range(3): np.add.at(t,idx[:,k],norme(Tg)); np.add.at(bt,idx[:,k],norme(Bt))
        t-=nn*(t*nn).sum(1,keepdims=True); l=np.linalg.norm(t,axis=1,keepdims=True); t=np.where(l>1e-6,t/(l+1e-12),np.cross(nn,[.3,.9,.2])); t=norme(t); w=np.where((np.cross(nn,t)*bt).sum(1)<0,-1.,1.)
        S=taille; tid=np.full((S,S),-1,'i4'); ba=np.zeros((S,S,2),'f4'); px=uv*S-.5
        for i,tr in enumerate(idx):
            A,Bb,Cc=px[tr]; x0,y0=np.maximum(np.floor(px[tr].min(0)-.6),0).astype(int); x1,y1=np.minimum(np.ceil(px[tr].max(0)+.6),S-1).astype(int); X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); D=(Bb[0]-A[0])*(Cc[1]-A[1])-(Cc[0]-A[0])*(Bb[1]-A[1])
            if abs(D)<1e-9: continue
            b1=((X-A[0])*(Cc[1]-A[1])-(Cc[0]-A[0])*(Y-A[1]))/D; b2=((Bb[0]-A[0])*(Y-A[1])-(X-A[0])*(Bb[1]-A[1]))/D; k=(b1>=-1e-4)&(b2>=-1e-4)&(b1+b2<=1.0001); tid[Y[k],X[k]]=i; ba[Y[k],X[k],0]=b1[k]; ba[Y[k],X[k],1]=b2[k]
        yy,xx=np.nonzero(tid>=0); tr=idx[tid[yy,xx]]; b1,b2=ba[yy,xx].T[:,:,None]; b0=1-b1-b2; I=lambda q:q[tr[:,0]]*b0+q[tr[:,1]]*b1+q[tr[:,2]]*b2
        pp=I(P); np_=norme(I(nn)); tp=I(t); tp-=np_*(tp*np_).sum(1,keepdims=True); tp=norme(tp); bp=np.cross(np_,tp)*w[tr[:,0]][:,None]
        hf,hw=s.proche(s.semer(sel if source is None else np.nonzero(source)[0],pts),pp,np_,ep); uvh=(s.UV[hf]*hw[:,:,None]).sum(1); hn=norme((s.N[s.F[hf]]*hw[:,:,None]).sum(1))
        def lit(im,q):
            n=im.shape[0]; x=q[:,0]*n-.5; y=q[:,1]*n-.5; x0=np.floor(x).astype(int); y0=np.floor(y).astype(int); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]; g=lambda a,b:im[np.clip(b,0,n-1),np.clip(a,0,n-1)].astype('f4')
            return (g(x0,y0)*(1-fx)+g(x0+1,y0)*fx)*(1-fy)+(g(x0,y0+1)*(1-fx)+g(x0+1,y0+1)*fx)*fy
        cq,mq=lit(s.COL,uvh),lit(s.MR,uvh)
        if retouche: cq,mq=retouche(pp,cq,mq)
        loc=np.stack([(hn*tp).sum(1),(hn*bp).sum(1),(hn*np_).sum(1)],1); loc[:,2]=np.maximum(loc[:,2],.2); loc=norme(loc); ou=distance_transform_edt(tid<0,return_distances=False,return_indices=True)
        def carte(v): m=np.zeros((S,S,3),'u1'); m[yy,xx]=np.clip(np.round(v),0,255); return Image.fromarray(m[ou[0],ou[1]])
        if centre is not None: P=P-centre
        os.makedirs(out,exist_ok=True)
        for k_,v_ in dict(P=P.astype('f4'),N=nn.astype('f4'),T=np.c_[t,w].astype('f4'),U=uv.astype('f4'),I=idx.astype('u4')).items(): v_.tofile(f'{out}/{nom}.{k_}')
        carte(cq).save(f'{out}/{nom}_c.png'); carte(mq).save(f'{out}/{nom}_m.png'); carte((loc*.5+.5)*255).save(f'{out}/{nom}_n.png')
        print(' ',nom,'triangles',len(idx),'sommets',len(P),'îles',at.chart_count,'remplissage',round((tid>=0).mean(),2),'px/m',round(np.sqrt((tid>=0).sum()/max(1e-9,np.linalg.norm(np.cross(e1,e2),axis=1).sum()/2))),round(time.time()-T0,1),'s',flush=True)
def rampe(a,b,x): k=np.clip((x-a)/(b-a),0,1); return k*k*(3-2*k)
