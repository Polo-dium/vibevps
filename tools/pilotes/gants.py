# Gants de pilote de Polo (28/12/2026, modèles Meshy, main gauche ouverte et bout de manche)
# -> client/public/avatars/gant_<nom>.glb : maillage léger, os des doigts, pose de repos ouverte.
#   python3 tools/pilotes/gants.py cuire <gant.glb> <rouge|bleu> <travail>
#   python3 tools/pilotes/gants.py os <rouge|bleu> <travail> [nom de sortie]   (« noir » : recoloré)
#   python3 tools/pilotes/gants.py prise <rouge|bleu> <travail>
#     -> angles des doigts refermés jusqu'au contact sur la poignée (à recopier dans client/src/world/gants.js)
# Repère commun : x vers le bout des doigts, y vers le pouce, z sort de la PAUME ; origine au poignet, mètres.
import sys,os,io,json,struct,numpy as np
ICI=os.path.dirname(os.path.abspath(__file__)); RAC=os.path.join(ICI,'..','..'); sys.path.insert(0,os.path.join(ICI,'..','modeles'))
from PIL import Image
from scipy.spatial import cKDTree
from meshy import Modele,norme,rampe
OU=sys.argv[1]
# relevé sur les modèles (vue de la paume, pouce en haut) : [racine, 1er pli, 2e pli, bout] de chaque doigt, 0 = pouce
G={'rouge':dict(ech=.200,poignet=(-.045,-.02),coupe=-.30,sens=1,etiquette=(-.31,-.03),
     D=[[(.115,.105),(.245,.215),(.330,.335),(.425,.60)],[(.405,.10),(.565,.140),(.705,.165),(.905,.195)],[(.430,-.015),(.610,-.015),(.765,-.008),(.965,0)],[(.405,-.13),(.575,-.143),(.720,-.150),(.925,-.165)],[(.340,-.235),(.470,-.265),(.590,-.295),(.775,-.330)]]),
   'bleu':dict(ech=.226,poignet=(.085,.03),coupe=-.16,sens=-1,etiquette=(-.16,.095),
     D=[[(.195,.125),(.330,.190),(.420,.232),(.670,.300)],[(.450,.095),(.620,.110),(.760,.118),(.925,.122)],[(.470,-.005),(.650,-.012),(.795,-.017),(.965,-.022)],[(.450,-.105),(.620,-.135),(.755,-.155),(.905,-.172)],[(.385,-.190),(.530,-.250),(.650,-.290),(.785,-.330)]])}
def vers(g):
    return lambda v:(v*[1,g['sens'],g['sens']]-[g['poignet'][0],g['poignet'][1],0])*g['ech']
def os_(g,V): # articulations : (x, y) relevés, z = milieu de la matière à cet endroit
    J=[]
    for d in g['D']:
        p=(np.array(d)-g['poignet'])*g['ech']; q=[]
        for i,(x,y) in enumerate(p):
            i3=min(i,2) if i<3 else 2; r=.007; e=p[i]-p[i-1] if i else p[1]-p[0]; e=e/np.linalg.norm(e); c=p[i]-e*(.012 if i==3 else 0)
            m=np.argsort(np.hypot(V[:,0]-c[0],V[:,1]-c[1]))[:24]; q.append((x,y,(V[m,2].min()+V[m,2].max())/2))
        J.append(np.array(q))
    J=np.array(J); J[1:,0,2]-=.004 # (la jointure est près du dos de la main)
    return J
def lire(t,n):
    rd=lambda k,ty,c:np.fromfile(f'{t}/{n}.{k}',ty).reshape(-1,c); return rd('P','<f4',3).astype(float),rd('N','<f4',3).astype(float),rd('U','<f4',2),rd('I','<u4',3).astype(int)
def poids(V,I,J):
    """0 : main ; 1 : manchette ; 2 + 3·doigt + phalange"""
    W=np.zeros((len(V),17)); a=rampe(-.030,.004,V[:,0]); W[:,1]=1-a; W[:,0]=a; dist=[]
    for d in J:
        D=[]
        for i in range(3): e=d[i+1]-d[i]; u=np.clip((V-d[i])@e/(e@e),0,1); D.append(np.linalg.norm(V-d[i]-u[:,None]*e,axis=1))
        dist.append(np.min(D,0))
    dist=np.stack(dist,1); q=dist.argmin(1)
    for f in range(5):
        d=J[f]; m=q==f; e=[(d[i+1]-d[i])/np.linalg.norm(d[i+1]-d[i]) for i in range(3)]; bi=lambda i:norme((e[i-1]+e[i])[None])[0]
        larg=.013 if f else .018; t0=(V-d[0])@e[0]; t1=(V-d[1])@bi(1); t2=(V-d[2])@bi(2); k0=rampe(-larg,larg*.9,t0); k1=rampe(-.009,.009,t1); k2=rampe(-.008,.008,t2)
        if f==0: k0=k0*(1-rampe(.022,.036,dist[:,0]))
        h=W[m,0].copy(); W[m]=W[m]*(1-k0[m])[:,None]; W[m,2+3*f]+=(k0*(1-k1))[m]; W[m,3+3*f]+=(k0*k1*(1-k2))[m]; W[m,4+3*f]+=(k0*k1*k2)[m]
    W/=W.sum(1,keepdims=True)
    _,re=np.unique(np.round(V,5),axis=0,return_inverse=True); re=re.ravel(); nb=re.max()+1; ed=np.unique(np.sort(np.r_[re[I[:,[0,1]]],re[I[:,[1,2]]],re[I[:,[2,0]]]],1),axis=0); X=np.zeros((nb,17)); X[re]=W
    for _ in range(5): # lissé le long du tissu (entre les doigts surtout)
        s=np.zeros_like(X); c=np.zeros(nb)
        for a_,b_ in((0,1),(1,0)): np.add.at(s,ed[:,a_],X[ed[:,b_]]); np.add.at(c,ed[:,a_],1)
        X=.5*X+.5*s/np.maximum(c,1)[:,None]
    W=X[re]; o=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,o,1); return o,w/w.sum(1,keepdims=True)
PERE=[-1,0]+[p for f in range(5) for p in(0,2+3*f,3+3*f)]
def reperes(J):
    """axes de repos de chaque os : x le long de la phalange, y = axe du pli (plier = tourner autour de +y local vers la paume)"""
    B=[np.eye(4),np.eye(4)]
    for f in range(5):
        d=J[f]; e=[norme((d[i+1]-d[i])[None])[0] for i in range(3)]
        n=np.array([0,0,1.]) if f else norme(np.array([[.15,-.80,.62]]))[0] # sens vers lequel le doigt se plie
        for i in range(3):
            x=e[i]; z=norme((n-x*(n@x))[None])[0]; y=np.cross(z,x); M=np.eye(4); M[:3,:3]=np.stack([x,y,z],1); M[:3,3]=d[i]; B.append(M)
    return np.array(B)
def rot(ax,a): c,s=np.cos(a),np.sin(a); M=np.eye(4); i,j=[(1,2),(2,0),(0,1)][ax]; M[i,i]=M[j,j]=c; M[i,j]=-s; M[j,i]=s; return M
def poser(B,A):
    """A : 17 × (plier, écarter, vriller) en radians -> matrices de peau"""
    G_=[None]*17
    for k in range(17):
        L=np.linalg.inv(B[PERE[k]])@B[k] if PERE[k]>=0 else B[k]; p,e,v=A[k]; L=L@rot(2,e)@rot(1,-p)@rot(0,v); G_[k]=G_[PERE[k]]@L if PERE[k]>=0 else L
    return np.array([G_[k]@np.linalg.inv(B[k]) for k in range(17)])
def peau(V,o,w,S): H=np.c_[V,np.ones(len(V))]; return sum(w[:,k:k+1]*np.einsum('nij,nj->ni',S[o[:,k]],H)[:,:3] for k in range(4))

if OU=='cuire':
    src,nom,T=sys.argv[2:5]; g=G[nom]; M=Modele(src,vers(g)); X=M.C[:,0]/g['ech']+g['poignet'][0]; sel=X>g['coupe']; q=(X<g['poignet'][0]-.04)&sel; c=np.array([(M.C[q,k].min()+M.C[q,k].max())/2 for k in(1,2)]); sel&=~(q&(((M.C[:,1:]-c)*M.Fn[:,1:]).sum(1)<-.45*np.linalg.norm(M.C[:,1:]-c,axis=1))) # (doublure de la manchette)
    a,b=[(v-g['poignet'][0])*g['ech'] for v in g['etiquette']]
    def neutre(p,q,mr): # étiquettes : écritures gribouillées -> pièce unie, sans mot ni marque
        q=q.copy(); o=mr.copy(); o[:,0]=255; l=q.mean(1); sat=q.max(1)-q.min(1); z=(p[:,0]>a)&(p[:,0]<b)
        if nom=='rouge': e=z&(sat<60); q[e]=(30,31,34); o[e]=(255,120,0)
        else: e=z&(sat<70)&(l>45); q[e]=np.median(q[z&(sat>70)&(q[:,2]>q[:,0])],0); o[e]=(255,190,0)
        o[:,1]=np.clip(o[:,1],120,235); o[:,2]=0; return q,o
    M.cuire(sel,7000,1024,nom,T,pts=3000000,part=.04,retouche=neutre,ep=.004,cout=3)
if OU in('os','prise'):
    nom,T=sys.argv[2:4]; g=G[nom]; V,N,U,I=lire(T,nom); J=os_(g,V); o,w=poids(V,I,J); B=reperes(J)
if OU=='os':
    sortie=sys.argv[4] if len(sys.argv)>4 else nom; ims=[]; bufs=[];views=[];accs=[]
    def aj(a,ct,ty,cible=None,mm=False,brut=False):
        d=a.tobytes(); off=sum(len(x) for x in bufs); bufs.append(d+b'\0'*(-len(d)%4)); v={'buffer':0,'byteOffset':off,'byteLength':len(d)}
        if cible: v['target']=cible
        if ct==5120: v['byteStride']=4
        views.append(v); q={'bufferView':len(views)-1,'componentType':ct,'count':len(a) if a.ndim>1 else a.size,'type':ty}
        if mm: q['min']=a.min(0).tolist(); q['max']=a.max(0).tolist()
        if ct in(5120,5121,5123) and ty!='SCALAR' and not brut: q['normalized']=True
        accs.append(q); return len(accs)-1
    w8=np.round(w*255); w8[:,0]+=255-w8.sum(1)
    at={'POSITION':aj(V.astype('<f4'),5126,'VEC3',34962,True),'NORMAL':aj(np.pad(np.round(norme(N)*127),((0,0),(0,1))).astype('i1'),5120,'VEC3',34962),'TEXCOORD_0':aj(np.round(np.clip(U,0,1)*65535).astype('<u2'),5123,'VEC2',34962),'JOINTS_0':aj(o.astype('u1'),5121,'VEC4',34962,brut=True),'WEIGHTS_0':aj(w8.astype('u1'),5121,'VEC4',34962)}
    ii=aj(I.reshape(-1).astype('<u2'),5123,'SCALAR',34963); ibm=aj(np.linalg.inv(B).transpose(0,2,1).reshape(17,16).astype('<f4'),5126,'MAT4')
    for suf,ta,qq in(('_c',1024,82),('_n',512,82)):
        im=Image.open(f'{T}/{nom}{suf}.png').convert('RGB').resize((ta,ta),Image.LANCZOS)
        if sortie=='noir' and suf=='_c': # cuir noir : la teinte s'en va, le dessin reste
            q=np.asarray(im).astype('f4'); l=q.max(2); s=q.max(2)-q.min(2); teint=np.clip((s-40)/50,0,1); n=l*.13+9; n=np.where(teint>.5,n,np.clip(q.mean(2)*.8+4,0,120)); im=Image.fromarray(np.clip(np.stack([n,n*1.01,n*1.05],2),0,255).astype('u1'))
        f=io.BytesIO(); im.save(f,'WEBP',quality=qq,method=6); d=f.getvalue(); off=sum(len(x) for x in bufs); bufs.append(d+b'\0'*(-len(d)%4)); views.append({'buffer':0,'byteOffset':off,'byteLength':len(d)}); ims.append({'bufferView':len(views)-1,'mimeType':'image/webp'})
    noms=['Main','Manchette']+[f'D{f}{i}' for f in range(5) for i in range(3)]; nodes=[]
    for k in range(17):
        L=np.linalg.inv(B[PERE[k]])@B[k] if PERE[k]>=0 else B[k]; nodes.append({'name':noms[k],'matrix':L.T.reshape(-1).round(7).tolist()}); c=[i for i in range(17) if PERE[i]==k]
        if c: nodes[-1]['children']=c
    nodes.append({'name':'gant','mesh':0,'skin':0})
    j={'asset':{'version':'2.0','generator':'tools/pilotes/gants.py'},'extensionsUsed':['EXT_texture_webp','KHR_mesh_quantization'],'extensionsRequired':['EXT_texture_webp','KHR_mesh_quantization'],'scene':0,'scenes':[{'nodes':[0,17]}],'nodes':nodes,'skins':[{'joints':list(range(17)),'skeleton':0,'inverseBindMatrices':ibm}],'meshes':[{'name':'gant','primitives':[{'attributes':at,'indices':ii,'material':0}]}],
       'materials':[{'name':'gant','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.7},'normalTexture':{'index':1}}],'textures':[{'sampler':0,'extensions':{'EXT_texture_webp':{'source':i}}} for i in(0,1)],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':ims,'bufferViews':views,'accessors':accs}
    bi=b''.join(bufs); j['buffers']=[{'byteLength':len(bi)}]; t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4)
    s=os.path.join(RAC,f'client/public/avatars/gant_{sortie}.glb'); open(s,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(bi))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(bi),0x4E4942)+bi); print(s,round(os.path.getsize(s)/1e3),'Ko',len(I),'triangles')
if OU=='prise':
    from scipy.optimize import minimize
    # poignée relevée sur le volant (f1.py) : barreau rond de 3,1 cm, à gauche ; bord extérieur x selon y
    AXE=lambda y:np.interp(y,[-.07,-.05,-.03,-.01,.01,.03,.05,.07],[-.125,-.134,-.140,-.142,-.142,-.139,-.132,-.122])+.0155; ZP,RP=.012,.0155
    def ecart(p): return np.hypot(p[:,0]-AXE(p[:,1]),p[:,2]-ZP)-RP # < 0 : dans la poignée
    # la main dans le repère du volant (x à droite, y en haut, z vers le pilote)
    ex=norme(np.array([[.36,.16,-.92]]))[0]; ey=norme((np.array([.10,1,.10])-ex*(np.array([.10,1,.10])@ex))[None])[0]; R_=np.stack([ex,ey,np.cross(ex,ey)],1); p0=np.array([.086,-.004,.034]); O=np.array([-.126,.002,ZP])
    vol=lambda P:O+(P-p0)@R_.T
    fort=o[:,0]; main=fort==0
    for _ in range(12): # la paume vient toucher la poignée (2 mm de cuir écrasé)
        e=np.percentile(ecart(vol(V[main])),.6); p0[2]-=(e+.002)*.7
    A=np.zeros((17,3)); ec=[.10,.02,-.04,-.14] # (doigts resserrés) ; souple : refermés de même, chacun jusqu'au contact
    voulu=np.array([.95,1.25,.75])
    for f in range(1,5):
        A[2+3*f,1]=-ec[f-1]; mm=[fort==2+3*f+i for i in range(3)]
        def doigt(x):
            A[2+3*f:5+3*f,0]=x; S=poser(B,A); c=0
            for i in range(3): e=ecart(vol(peau(V[mm[i]],o[mm[i]],w[mm[i]],S))); p=np.percentile(e,4); c+=(max(0,p-.001)*1e3)**2*(.05,.04,.02)[i]+(max(0,-.003-p)*1e3)**2*.12
            return c+3*(((x-voulu)*[1.2,1.4,1.])**2).sum()
        x=minimize(doigt,voulu,method='Powell',bounds=[(.3,1.5),(.5,1.7),(.2,1.1)],options={'maxiter':8}); doigt(x.x)
    cible=np.array([-.100,.042,.041]); m=np.isin(fort,(2,3,4)); bout=J[0][3]
    def pouce(x):
        A[2]=x[0],x[1],x[4]; A[3]=x[2],0,0; A[4]=x[3],0,0; S=poser(B,A); e=ecart(vol(peau(V[m],o[m],w[m],S))); t=vol((S[4]@np.r_[bout,1])[None,:3])[0]
        return ((t-cible)**2).sum()*4e3+(np.clip(-.001-e,0,1)**2).mean()*3e6+.03*(x**2).sum()+2*np.clip(-x[2:4],0,9).sum()**2
    x=min((minimize(pouce,x0,method='Powell',bounds=[(-.7,1.2),(-.9,.9),(-.05,1),(-.05,1),(-.8,.8)],options={'maxiter':12}) for x0 in([.3,0,.3,.3,0],[.1,.4,.2,.2,0],[.6,-.4,.3,.2,0],[-.6,.47,.66,1.,-.06])),key=lambda r:r.fun); pouce(x.x)
    e=ecart(vol(peau(V,o,w,poser(B,A)))); print('pouce',round(x.fun,3),'enfoncement max',round(-e.min()*1e3,1),'mm, sommets à plus de 3 mm dedans',int((e<-.003).sum()))
    M4=np.eye(4); M4[:3,:3]=R_; M4[:3,3]=O-R_@p0; print(json.dumps({'pose':M4.T.reshape(-1).round(4).tolist(),'doigts':A[2:].round(2).tolist()}))
