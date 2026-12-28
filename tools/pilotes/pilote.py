# Pilotes de course de Polo (27/12/2026, modèles Meshy en A, sans squelette) -> avatars du
# jeu : mêmes os que les Rocketbox, donc toutes leurs animations (marcher, courir, s'asseoir,
# tenir un volant). On prend un avatar du jeu comme gabarit, on l'amène dans la pose du
# pilote, on lit ses poids au plus près, puis on RAMÈNE le pilote dans la pose de repos.
#   python3 tools/pilotes/pilote.py <pilote.glb> <nom> <dossier de travail> [dz des mains]
#   -> client/public/avatars/<nom>.glb
import sys,os,io,json,struct,numpy as np
ICI=os.path.dirname(os.path.abspath(__file__)); RAC=os.path.join(ICI,'..','..'); sys.path.insert(0,os.path.join(ICI,'..','modeles'))
from meshy import Modele,norme,rampe
from PIL import Image
from scipy.spatial import cKDTree
SRC,NOM,TMP=sys.argv[1:4]; DM=np.array([float(x) for x in sys.argv[4].split(',')]) if len(sys.argv)>4 else np.zeros(3)
GAB=os.path.join(RAC,'client/public/avatars/military_male_02.glb')
# --- gabarit
CT={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
b=open(GAB,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; J=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; c=NC[a['type']]; return np.frombuffer(B,CT[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c)
S=J['skins'][0]; noms=[J['nodes'][i]['name'].replace('Bip01_','') for i in S['joints']]; iB={n:k for k,n in enumerate(noms)}
par={c:i for i,q in enumerate(J['nodes']) for c in q.get('children',[])}
nm=next(i for i,q in enumerate(J['nodes']) if 'mesh' in q); loc=lambda i:np.array(J['nodes'][i].get('matrix',np.eye(4).ravel())).reshape(4,4).T
def monde(i):
    m=loc(i)
    while i in par: i=par[i]; m=loc(i)@m
    return m
WM=monde(nm); IB=acc(S['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float); R={n:(WM@np.linalg.inv(IB[k]))[:3,3] for n,k in iB.items()}
pr=J['meshes'][J['nodes'][nm]['mesh']]['primitives'][0]['attributes']; GP=acc(pr['POSITION'])@WM[:3,:3].T+WM[:3,3]; GJ=acc(pr['JOINTS_0']).astype(int); GW=acc(pr['WEIGHTS_0']).astype(float); GW/=GW.sum(1,keepdims=True)
visage=[k for n,k in iB.items() if any(s in n for s in('Eye','Lip','lip','Mouth','Cheek','Tongue','Masseter','Caninus','Nose','Jaw'))]; corr=np.arange(len(noms)); corr[visage]=iB['Head']; GJ=corr[GJ]
# --- articulations du pilote (mètres, côté gauche = x > 0), relevées sur les modèles
Pg={'Thigh':(.094,.895,-.012),'Calf':(.117,.49,-.02),'Foot':(.140,.105,-.045),'Toe0':(.155,.03,.06),'Clavicle':(.06,1.44,-.045),'UpperArm':(.200,1.385,-.048),'Forearm':(.405,1.270,-.040)}
Hg={'Hand':(.602,1.213,.040),'Finger1':(.688,1.203,.094),'Finger2':(.692,1.205,.073),'Finger3':(.688,1.203,.050),'Finger4':(.682,1.198,.026),
    'b1':(.736,1.166,.116),'b2':(.753,1.162,.087),'b3':(.747,1.160,.056),'b4':(.731,1.163,.030),'Finger0':(.625,1.192,.078),'b0':(.660,1.163,.133)}
Pg|={k:tuple(np.array(v)+DM) for k,v in Hg.items()}
for f in '01234':
    a,c=np.array(Pg['Finger'+f]),np.array(Pg['b'+f])
    for i,t in ((1,.42),(2,.72)): Pg[f'Finger{f}{i}']=tuple(a+(c-a)*t)
P={}
for k,v in Pg.items(): P['L_'+k]=np.array(v); P['R_'+k]=np.array(v)*[-1,1,1]
centre={'Pelvis':0,'Spine':0,'Spine1':0,'Spine2':0,'Neck':-.012,'Head':-.02}
for k,d in centre.items(): P[k]=R[k]+[0,d,0]
bout={'UpperArm':'Forearm','Forearm':'Hand','Hand':'Finger2','Thigh':'Calf','Calf':'Foot','Foot':'Toe0','Clavicle':'UpperArm'}
for f in '01234': bout|={'Finger'+f:f'Finger{f}1',f'Finger{f}1':f'Finger{f}2'}
T={} # os -> (rotation et étirement pilote -> repos, origine pilote, origine repos)
def repere(d,ref): z=d/np.linalg.norm(d); x=np.cross(ref,z); x/=np.linalg.norm(x); return np.stack([x,np.cross(z,x),z],1)
for c in 'LR':
    for k,e in bout.items():
        a,b_=P[f'{c}_{k}'],P[f'{c}_{e}']; ra,rb=R[f'{c}_{k}'],R[f'{c}_{e}']
        ref=lambda Q: (Q[f'{c}_Finger1']-Q[f'{c}_Finger4']) if k.startswith(('Hand','Finger','Forearm')) else np.array([0,0,1.]) # (main : du petit doigt vers l'index)
        if k=='Foot': ref=lambda Q: np.array([0,1.,0])
        if k=='Forearm': rp=rr=np.array([0,0,1.])
        else: rp,rr=ref(P),ref(R)
        e_=np.linalg.norm(rb-ra)/np.linalg.norm(b_-a); T[f'{c}_{k}']=(repere(rb-ra,rr)@np.diag([1,1,e_])@repere(b_-a,rp).T,a,ra)
    for f in '01234': T[f'{c}_Finger{f}2']=(T[f'{c}_Finger{f}1'][0],P[f'{c}_Finger{f}2'],R[f'{c}_Finger{f}2'])
    T[f'{c}_Toe0']=(np.eye(3),P[f'{c}_Toe0'],R[f'{c}_Toe0'])
for k in centre: T[k]=(np.eye(3),P[k],R[k])
A=np.zeros((len(noms),3,3)); D=np.zeros((len(noms),3)); A[:]=np.eye(3)
for k,(M_,a,ra) in T.items(): A[iB[k]]=M_; D[iB[k]]=ra-M_@a
Ai=np.linalg.inv(A); Di=-np.einsum('nij,nj->ni',Ai,D)
def peau(V,j,w,A,D): return sum(w[:,k:k+1]*(np.einsum('nij,nj->ni',A[j[:,k]],V)+D[j[:,k]]) for k in range(j.shape[1]))
GQ=peau(GP,GJ,GW,Ai,Di) # le gabarit dans la pose du pilote
# --- modèle allégé, texture recuite
E=.955; M=Modele(SRC,lambda v:v*E+[0,.9085,0])
def teinte(p,q,mr): # chaussures unies (la bande rappelait une marque)
    k=(p[:,1]<.118); l=q.mean(1); q=q.copy(); bas=np.median(q[k&(p[:,1]>.04)],0); q[k]=(bas*np.clip(l[k,None]/max(20,np.median(l[k])),.75,1.2)[:]); o=mr.copy(); o[:,0]=255; return q,o
M.cuire(np.ones(len(M.F),bool),11000,1024,NOM,TMP,pts=3000000,part=.0005,retouche=teinte,ep=.006,cout=3)
rd=lambda k,t,c:np.fromfile(f'{TMP}/{NOM}.{k}',t).reshape(-1,c); V=rd('P','f4',3).astype(float); N=rd('N','f4',3).astype(float); U=rd('U','f4',2); I=rd('I','u4',3).astype(int)
# --- poids : le corps d'après le gabarit, casque / HANS / mains à part
Wt=np.zeros((len(V),len(noms))); d,ix=cKDTree(GQ).query(V,k=10); w=1/(d+.004)**2; w/=w.sum(1,keepdims=True)
for k in range(10):
    for q in range(4): np.add.at(Wt,(np.arange(len(V)),GJ[ix[:,k],q]),w[:,k]*GW[ix[:,k],q])
x,y,z=V.T; col=np.asarray(Image.open(f'{TMP}/{NOM}_c.png').convert('RGB')).astype(float); cv=col[np.clip((U[:,1]*1024).astype(int),0,1023),np.clip((U[:,0]*1024).astype(int),0,1023)]
casque=(y>1.585-.42*(z+.1))&(y>1.49)&(np.hypot(x/.15,(z-.01)/.2)<1.02)&~((z<-.128)&(y<1.672)); hans=(~casque)&(y>1.36)&(abs(x)<.18)&((z<-.125)|((cv.max(1)<62)&(cv.max(1)-cv.min(1)<26)))
cou=(~casque)&(~hans)&(y>1.475)&(abs(x)<.085)&(z>-.09)
def seul(m,k): Wt[m]=0; Wt[m,iB[k]]=1
seul(hans,'Spine2'); seul(cou,'Neck'); seul(casque,'Head')
lisses=~(casque|hans)
for c,s in (('L',1),('R',-1)):
    p=V*[s,1,1]; Q={k[2:]:P[f'L_{k[2:]}'] for k in P if k.startswith('L_')}; o,kn=Q['Hand'],Q['Finger2']; f=norme((kn-o)[None])[0]; t=(p-o)@f; L=np.linalg.norm(kn-o); lat=norme((Q['Finger1']-Q['Finger4'])[None])[0]
    m=(p[:,0]>.52)&(p[:,1]>1.0); a=rampe(-.030,.022,t); W0=np.zeros((len(V),len(noms))); W0[:,iB[f'{c}_Forearm']]=1-a; W0[:,iB[f'{c}_Hand']]=a
    # doigts : la chaîne la plus proche ; plis étalés sur ~8 mm
    dist=[]; 
    for g in '01234':
        a_,b_=Q['Finger'+g],Q['b'+g]; e=b_-a_; u=np.clip((p-a_)@e/(e@e),0,1); dist.append(np.linalg.norm(p-a_-u[:,None]*e,axis=1))
    dist=np.stack(dist,1); g_=dist[:,1:].argmin(1)+1; s_=(p-Q['Finger4'])@lat; si=(Q['Finger1']-Q['Finger4'])@lat
    pouce=(dist[:,0]<dist[:,1:].min(1))&(dist[:,0]<.024)&(s_>si*.72)&(t<L*1.0)
    for g in range(5):
        q=pouce if g==0 else (~pouce)&(g_==g); a_,b_=Q[f'Finger{g}'],Q[f'b{g}']; e=b_-a_; le=np.linalg.norm(e); tt=(p-a_)@e/le; r_=.010 if g else .012
        k0=rampe(-r_,r_,tt); k1=rampe(le*.42-r_*.7,le*.42+r_*.7,tt); k2=rampe(le*.72-r_*.6,le*.72+r_*.6,tt); q=q&(k0>0)&(t>-.005); h=iB[f'{c}_Hand']
        W0[q]=0; W0[q,h]=(1-k0)[q]; W0[q,iB[f'{c}_Finger{g}']]=(k0*(1-k1))[q]; W0[q,iB[f'{c}_Finger{g}1']]=(k0*k1*(1-k2))[q]; W0[q,iB[f'{c}_Finger{g}2']]=(k0*k1*k2)[q]
    Wt[m]=W0[m]; lisses&=~(m&(t>-.05))
# lissage le long du tissu (sommets soudés)
_,re=np.unique(np.round(V,5),axis=0,return_inverse=True); re=re.ravel(); nb=re.max()+1; ed=np.unique(np.sort(np.r_[re[I[:,[0,1]]],re[I[:,[1,2]]],re[I[:,[2,0]]]],1),axis=0)
X=np.zeros((nb,len(noms))); X[re]=Wt; li=np.ones(nb,bool); li[re]=lisses
for _ in range(6):
    s=np.zeros_like(X); c_=np.zeros(nb)
    for a_,b_ in((0,1),(1,0)): np.add.at(s,ed[:,a_],X[ed[:,b_]]); np.add.at(c_,ed[:,a_],1)
    X[li]=(.5*X+.5*s/np.maximum(c_,1)[:,None])[li]
Wt=X[re]; o=np.argsort(-Wt,1)[:,:4]; w=np.take_along_axis(Wt,o,1); w/=w.sum(1,keepdims=True)
np.savez(f'{TMP}/{NOM}_w.npz',V=V,I=I,W=Wt,n=noms)
# --- retour dans la pose de repos ; normales refaites sur la forme obtenue, relief gardé
Vr=peau(V,o,w,A,D); An=np.linalg.inv(A).transpose(0,2,1); Nr=norme(sum(w[:,k:k+1]*np.einsum('nij,nj->ni',An[o[:,k]],N) for k in range(4)))
print('repos',Vr.min(0).round(3),Vr.max(0).round(3),'casque',casque.sum(),'hans',hans.sum(),'cou',cou.sum(),'os employés',sorted({noms[i] for i in np.unique(o[w>.05])}))
Mi=np.linalg.inv(WM); Pm=Vr@Mi[:3,:3].T+Mi[:3,3]; Nm=norme(Nr@WM[:3,:3]); I=I.reshape(-1)
# --- fichier : l'arbre des os du gabarit, un seul maillage
bufs=[];views=[];accs=[]
def aj(a,ct,ty,cible=None,mm=False):
    d=a.tobytes(); off=sum(len(x) for x in bufs); bufs.append(d+b'\0'*(-len(d)%4)); v={'buffer':0,'byteOffset':off,'byteLength':len(d)}
    if cible: v['target']=cible
    views.append(v); q={'bufferView':len(views)-1,'componentType':ct,'count':len(a) if a.ndim>1 else a.size,'type':ty}
    if mm: q['min']=a.min(0).tolist(); q['max']=a.max(0).tolist()
    accs.append(q); return len(accs)-1
at={'POSITION':aj(Pm.astype('<f4'),5126,'VEC3',34962,True),'NORMAL':aj(Nm.astype('<f4'),5126,'VEC3',34962),'TEXCOORD_0':aj(U.astype('<f4'),5126,'VEC2',34962),'JOINTS_0':aj(np.pad(o,((0,0),(0,0))).astype('<u2'),5123,'VEC4',34962),'WEIGHTS_0':aj(w.astype('<f4'),5126,'VEC4',34962)}
ii=aj(I.astype('<u2') if len(V)<65536 else I.astype('<u4'),5123 if len(V)<65536 else 5125,'SCALAR',34963); ibm=aj(acc(S['inverseBindMatrices']).astype('<f4'),5126,'MAT4')
ims=[]
for suf,ta,qq in (('_c',1024,88),('_n',512,86)):
    f=io.BytesIO(); Image.open(f'{TMP}/{NOM}{suf}.png').convert('RGB').resize((ta,ta),Image.LANCZOS).save(f,'JPEG',quality=qq,subsampling=0 if suf=='_n' else 2); d=f.getvalue(); off=sum(len(x) for x in bufs); bufs.append(d+b'\0'*(-len(d)%4)); views.append({'buffer':0,'byteOffset':off,'byteLength':len(d)}); ims.append({'bufferView':len(views)-1,'mimeType':'image/jpeg'})
for q in J['nodes']: q.pop('extras',None)
J['nodes'][nm]|={'mesh':0,'skin':0,'name':NOM}; S['inverseBindMatrices']=ibm
g={'asset':{'version':'2.0','generator':'tools/pilotes/pilote.py'},'scene':0,'scenes':J['scenes'],'nodes':J['nodes'],'skins':[S],'meshes':[{'name':NOM,'primitives':[{'attributes':at,'indices':ii,'material':0}]}],
   'materials':[{'name':NOM,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.72},'normalTexture':{'index':1}}],'textures':[{'source':0,'sampler':0},{'source':1,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':ims,'bufferViews':views,'accessors':accs}
bi=b''.join(bufs); g['buffers']=[{'byteLength':len(bi)}]; t=json.dumps(g,separators=(',',':')).encode(); t+=b' '*(-len(t)%4)
s=os.path.join(RAC,f'client/public/avatars/{NOM}.glb'); open(s,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(bi))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(bi),0x4E4942)+bi); print(s,round(os.path.getsize(s)/1e3),'Ko',len(I)//3,'triangles')
