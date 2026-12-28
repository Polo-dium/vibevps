# Bras et mains de la PREMIÈRE PERSONNE (28/12/2026), pris sur les personnages de Polo : le bras gauche du
# modèle Meshy d'origine, déplié (poignet et coude droits), allégé, texture recuite, doigts articulés.
#   python3 tools/pilotes/mains.py <modele.glb> <soldat|garde_royal|poilu> <travail>   (relevés : modeles.py)
#   -> client/public/avatars/mains_<nom>.glb   (lu par client/src/player/mains.js)
# Repère : x vers le bout des doigts, y vers le pouce, z sort de la PAUME ; origine au poignet, mètres.
# Os : Main, Bras, puis D<doigt><phalange> (0 = pouce) ; le bras droit est le miroir du gauche.
import sys,os,io,json,struct,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
ICI=os.path.dirname(os.path.abspath(__file__)); RAC=os.path.join(ICI,'..','..'); sys.path[:0]=[ICI,os.path.join(ICI,'..','modeles')]
SRC,NOM,T=sys.argv[1:4]
from meshy import Modele,norme,rampe
from gants import poids,reperes
from modeles import MODELES
CFG=MODELES[NOM]; P={k:np.array(v,float) for k,v in CFG['P'].items()}; H=P['Hand']
# réglages : pouce [racine, pli, pli] ; manche resserrée (les gros parements bouchaient la vue)
R=dict(soldat=dict(pouce=[(.024,.026,.010),(.054,.041,.027),(.084,.043,.042)],serre=.86,tri=10500,ray=.0118),
       garde_royal=dict(pouce=[(.022,.018,.008),(.058,.027,.016),(.092,.037,.036)],serre=.80,loin=-.23,tri=11500,ray=.0100),
       poilu=dict(pouce=[(.022,.020,.008),(.060,.033,.016),(.098,.044,.032)],serre=.84,tri=10000,ray=.0102))[NOM]
COUPE=-.40
n1=lambda v:v/np.linalg.norm(v)
x=n1(P['Finger2']-H); y=P['Finger1']-P['Finger4']; y=n1(y-x*(x@y)); RH=np.stack([x,y,np.cross(x,y)])
def axe(d): # rotation la plus courte de d vers -x -> (axe, angle)
    d=n1(d); a=np.cross(d,[-1,0,0]); s=np.linalg.norm(a); return a/max(s,1e-9),np.arctan2(s,-d[0])
def tourne(p,a,th): c,s=np.cos(th)[:,None],np.sin(th)[:,None]; return p*c+np.cross(a,p)*s+a*(p@a)[:,None]*(1-c)
co=RH@(P['Forearm']-H); ep=RH@(P['UpperArm']-H); A1,T1=axe(co); Lc=np.linalg.norm(co)
co_=tourne(co[None],A1,np.array([T1]))[0]; ep_=tourne(ep[None],A1,np.array([T1]))[0]; A2,T2=axe(ep_-co_)
def vers(v):
    p=(v*CFG['E']+[0,CFG['dy'],0]-H)@RH.T; d1=n1(co)
    p=tourne(p,A1,T1*rampe(-.005,.055,p@d1))                 # le poignet
    q=p-co_; w=rampe(Lc-.05,Lc+.05,-p[:,0]); p=np.where((w>0)[:,None],tourne(q,A2,T2*w)+co_,p) # le coude
    k=1+(R['serre']-1)*rampe(.0,.05,-p[:,0]); p[:,1:]*=k[:,None]; return p
M=Modele(SRC,vers); C=M.C; brut=M.V0[M.F].mean(1)*CFG['E']+[0,CFG['dy'],0]
sel=(brut[:,0]>P['UpperArm'][0]+.02)&(C[:,0]>COUPE)&(np.hypot(C[:,1],C[:,2])<.105)
sel=M.garder(sel,.05); m=(C[:,0]>.078)&(C[:,0]<.094)&(abs(C[:,1])<.018)&sel; PAUME=np.percentile(C[m,2],90); M.V[:,2]-=PAUME-.0135; C=M.C
print('paume',round(PAUME,4),'dos',round(np.percentile(C[m,2],3),4),'rayon',[round(np.percentile(np.hypot(C[q,1],C[q,2]),95),3) for q in [sel&(abs(C[:,0]-a)<.006) for a in(-.02,-.05,-.08,-.12,-.2,-.3)]])
def teinte(p,q,mr):
    q=q.copy(); o=mr.copy(); o[:,0]=255
    if NOM!='garde_royal': o[:,2]=0
    if NOM=='soldat': # l'écusson serait à l'envers sur le bras droit (miroir) : du treillis à la place
        e=(p[:,0]<-.262)&(p[:,1]>-.02)&((q[:,2]-q[:,1]>14)|(q[:,0]-q[:,1]>45)|(q.min(1)>150))
        if e.any():
            e=cKDTree(p[e][::5]).query(p)[0]<.006; b=~e; c=p[e].copy(); a=2.3; c[:,1:]=np.c_[c[:,1]*np.cos(a)-c[:,2]*np.sin(a),c[:,1]*np.sin(a)+c[:,2]*np.cos(a)]; q[e]=q[b][cKDTree(p[b]).query(c)[1]]
    if NOM=='garde_royal': # bavures rouges sur la manchette de chemise
        rouge=(q[:,0]-q[:,1]>70)&(p[:,0]>-.06)&(p[:,0]<.01); blanc=(q.min(1)>150)&(p[:,0]<.02)&(p[:,0]>-.06); tb=cKDTree(p[blanc]); tr=cKDTree(p[rouge]); i=np.nonzero(rouge)[0]
        nb=np.array(tb.query_ball_point(p[i],.007,return_length=True)); nr=np.array(tr.query_ball_point(p[i],.007,return_length=True)); q[i[nb>nr*.8]]=np.median(q[blanc],0)
    return q,o
M.cuire(sel,R['tri'],1024,'mains_'+NOM,T,pts=3500000,part=.02,retouche=teinte,ep=.004,cout=3)
rd=lambda k,ty,c:np.fromfile(f'{T}/mains_{NOM}.{k}',ty).reshape(-1,c); V,N,U,I=rd('P','<f4',3).astype(float),rd('N','<f4',3).astype(float),rd('U','<f4',2),rd('I','<u4',3).astype(int)
# le bras se prolonge en miroir derrière la coupe : à bout de bras, on ne voit pas la manche s'ouvrir
bord=V[:,0]<COUPE+.007; V[bord,0]=COUPE; k=(V[I][:,:,0]<R.get('loin',-.13)).all(1)&~(V[I][:,:,0]<=COUPE+1e-6).all(1); u=np.unique(I[k]); mp=np.full(len(V),-1); mp[u]=np.arange(len(u))+len(V)
I=np.r_[I,mp[I[k]][:,[0,2,1]]]; V=np.r_[V,V[u]*[-1,1,1]+[2*COUPE,0,0]]; N=np.r_[N,N[u]*[-1,1,1]]; U=np.r_[U,U[u]]
def dans(v): return vers((v[None]-[0,CFG['dy'],0])/CFG['E'])[0]-[0,0,PAUME-.0135]
J=[]
for f in range(5):
    a,b=dans(P[f'Finger{f}']),dans(P[f'b{f}'])
    d=[np.array(p)-[0,0,PAUME-.0135] for p in R['pouce']]+[b] if f==0 else [a+(b-a)*t for t in(0,.44,.73,1)]
    if f:
        for i in(1,2): # recentré dans la matière
            e=n1(b-a); k=(abs((V-d[i])@e)<.005)&(np.linalg.norm(V-d[i],axis=1)<.017); c=(V[k].min(0)+V[k].max(0))/2; d[i]=c-e*((c-d[i])@e)
    J.append(np.array(d))
J=np.array(J); o,w=poids(V,I,J); B=reperes(J); PERE=[-1,-1]+[p for f in range(5) for p in(0,2+3*f,3+3*f)]
ray=[[round(R['ray']*a*b,4) for b in(1,.95,.88)] for a in(1.2,1,1.03,1,.9)] # (pouce, index…)
print('articulations',J.round(3).tolist())
ims=[];bufs=[];views=[];accs=[]
def aj(a,ct,ty,cible=None,mm=False,norm=False):
    d=a.tobytes(); off=sum(map(len,bufs)); bufs.append(d+b'\0'*(-len(d)%4)); v={'buffer':0,'byteOffset':off,'byteLength':len(d)}
    if cible: v['target']=cible
    if ct==5120: v['byteStride']=4
    views.append(v); q={'bufferView':len(views)-1,'componentType':ct,'count':a.size if ty=='SCALAR' else len(a),'type':ty}
    if mm: q['min']=a.min(0).tolist(); q['max']=a.max(0).tolist()
    if norm: q['normalized']=True
    accs.append(q); return len(accs)-1
w8=np.round(w*255); w8[:,0]+=255-w8.sum(1)
at={'POSITION':aj(V.astype('<f4'),5126,'VEC3',34962,True),'NORMAL':aj(np.pad(np.round(norme(N)*127),((0,0),(0,1))).astype('i1'),5120,'VEC3',34962,norm=True),'TEXCOORD_0':aj(np.round(np.clip(U,0,1)*65535).astype('<u2'),5123,'VEC2',34962,norm=True),'JOINTS_0':aj(o.astype('u1'),5121,'VEC4',34962),'WEIGHTS_0':aj(w8.astype('u1'),5121,'VEC4',34962,norm=True)}
ii=aj(I.reshape(-1).astype('<u2'),5123,'SCALAR',34963); ibm=aj(np.linalg.inv(B).transpose(0,2,1).reshape(17,16).astype('<f4'),5126,'MAT4')
def image(im,qq): f=io.BytesIO(); im.save(f,'WEBP',quality=qq,method=6); d=f.getvalue(); off=sum(map(len,bufs)); bufs.append(d+b'\0'*(-len(d)%4)); views.append({'buffer':0,'byteOffset':off,'byteLength':len(d)}); ims.append({'bufferView':len(views)-1,'mimeType':'image/webp'})
image(Image.open(f'{T}/mains_{NOM}_c.png').convert('RGB'),84); image(Image.open(f'{T}/mains_{NOM}_n.png').convert('RGB').resize((512,512),Image.LANCZOS),82)
noms=['Main','Bras']+[f'D{f}{i}' for f in range(5) for i in range(3)]; nodes=[]
for k in range(17):
    L=np.linalg.inv(B[PERE[k]])@B[k] if PERE[k]>=0 else B[k]; nodes.append({'name':noms[k],'matrix':L.T.reshape(-1).round(7).tolist()}); c=[i for i in range(17) if PERE[i]==k]
    if c: nodes[-1]['children']=c
nodes[0]['extras']={'J':J.round(5).tolist(),'r':ray}; nodes.append({'name':'mains','mesh':0,'skin':0})
j={'asset':{'version':'2.0','generator':'tools/pilotes/mains.py'},'extensionsUsed':['EXT_texture_webp','KHR_mesh_quantization'],'extensionsRequired':['EXT_texture_webp','KHR_mesh_quantization'],'scene':0,'scenes':[{'nodes':[0,1,17]}],'nodes':nodes,'skins':[{'joints':list(range(17)),'inverseBindMatrices':ibm}],'meshes':[{'name':'mains','primitives':[{'attributes':at,'indices':ii,'material':0}]}],
 'materials':[{'name':'mains','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.85 if NOM!='garde_royal' else .75},'normalTexture':{'index':1}}],'textures':[{'sampler':0,'extensions':{'EXT_texture_webp':{'source':i}}} for i in(0,1)],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':ims,'bufferViews':views,'accessors':accs}
bi=b''.join(bufs); j['buffers']=[{'byteLength':len(bi)}]; t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4)
s=os.path.join(RAC,f'client/public/avatars/mains_{NOM}.glb'); open(s,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(bi))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(bi),0x4E4942)+bi); print(s,round(os.path.getsize(s)/1e3),'Ko',len(I),'triangles')
