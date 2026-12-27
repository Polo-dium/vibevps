# AK de Polo (Meshy, 27/12/2026) -> pièces du jeu : corps, levier d'armement, chargeur, douille, ogive ; versions de loin.
#   python3 tools/armes/ak.py <dossier : ak.glb chargeur.glb douille.glb ogive.glb> <sortie>
#   node tools/voitures/assembler.mjs <sortie> client/public/armes --ak
# Repère des armes (weaponModels.js) : canon vers −z, axe du canon à x = y = 0, u = −z ; l'arme fait 1 m, comme l'ancienne.
import sys,os,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele
SRC,OUT=sys.argv[1:3]; quoi=sys.argv[3:] or ['corps','chargeur','balle']
K,DX,DY,DU=.527,.0047,-.052,.255
if 'corps' in quoi:
    M=Modele(f'{SRC}/ak.glb',lambda v:np.c_[-v[:,2]*K+DX,v[:,1]*K+DY,v[:,0]*K-DU])
    # cran de mire : la hausse du modèle est pleine, on ne verrait pas le guidon
    x,y,u=M.V[:,0],M.V[:,1],-M.V[:,2]; h=(u>DU+.026)&(u<DU+.046)&(abs(x)<.0028)&(y>.051); M.V[h,1]=np.minimum(M.V[h,1],.0525+(np.abs(x[h])/.0028)**3*.005); M.normales(); print('cran',h.sum())
    x,y,z=M.C.T; u=-z-DU; y=y-DY; x=x-DX; l=M.couleurs().mean(1)
    zone=(u>-.062)&(u<.043)&(y>.06)&(y<.0845)&(x>.002); lev=zone&((l>150)|((x>.0105)&(u>.018)&(y<.075))); lev=M.voisins(lev)&zone; print('levier',lev.sum())
    M.cuire(~lev,21000,2048,'corps',OUT,pts=5000000,part=.0002,ep=.004); M.cuire(lev,900,256,'levier',OUT,pts=400000,part=.02,ep=.003)
    M.cuire(np.ones(len(M.F),bool),2600,512,'loin',OUT,pts=1500000,part=.02,ep=.006)
if 'chargeur' in quoi:
    # tourné de 28° : ses lèvres deviennent parallèles au canon, il part vers l'avant
    a=np.radians(28); S=.128
    def vers(v):
        X,Y=v[:,0]*S,v[:,1]*S; r=X*np.cos(a)+Y*np.sin(a); h=-X*np.sin(a)+Y*np.cos(a); return np.c_[v[:,2]*S*.88,h,r]
    M=Modele(f'{SRC}/chargeur.glb',vers); haut=M.V[:,1].max(); q=M.V[M.V[:,1]>haut-.006]; print('lèvres : z',q[:,2].min(),q[:,2].max(),'haut',haut)
    arr=M.V[M.V[:,1]>haut-.05][:,2].max(); T=np.array([0,-.020-haut,-(.178)-arr]); M.V+=T; print('chargeur',M.V.min(0).round(3),M.V.max(0).round(3)) # tenon arrière contre l'arrêtoir
    M.cuire(np.ones(len(M.F),bool),5200,1024,'chargeur',OUT,pts=3000000,part=.002,ep=.004); M.cuire(np.ones(len(M.F),bool),420,256,'chargeur_loin',OUT,pts=600000,part=.02,ep=.006)
if 'balle' in quoi:
    # douille de 44 mm (échelle de l'arme), culot en +z ; ogive : pointe en −z, sertie dans le collet
    D=.0444/1.903; M=Modele(f'{SRC}/douille.glb',lambda v:v*D*[1,1,1]); print('douille z',M.V.min(0),M.V.max(0)); r=lambda s:np.hypot(*M.V[s][:,:2].T).max(); av,ar=r(M.V[:,2]<M.V[:,2].min()+.004),r(M.V[:,2]>M.V[:,2].max()-.004); print('rayons',av,ar)
    if av>ar: M.V=M.V*[-1,1,-1]; M.normales()
    M.cuire(np.ones(len(M.F),bool),560,256,'douille',OUT,pts=600000,part=.02,ep=.001)
    O=.0300/1.902; B=Modele(f'{SRC}/ogive.glb',lambda v:np.c_[v[:,2],v[:,1],-v[:,0]]*O); r=lambda s:np.hypot(*B.V[s][:,:2].T).max(); av,ar=r(B.V[:,2]<B.V[:,2].min()+.003),r(B.V[:,2]>B.V[:,2].max()-.003); print('ogive rayons',av,ar,B.V.min(0),B.V.max(0))
    if av>ar: B.V=B.V*[-1,1,-1]; B.normales()
    B.V[:,2]+=-.0222-.0045; B.normales(); B.cuire(np.ones(len(B.F),bool),420,256,'ogive',OUT,pts=500000,part=.02,ep=.001)
