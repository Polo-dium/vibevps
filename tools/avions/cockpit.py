# Cockpit du Rafale (deux modèles Meshy de Polo, 24/12/2026) -> pièces du poste de
# pilotage : cuve, minimanche, manette des gaz, siège. Suite :
#   node tools/voitures/assembler.mjs <sortie> client/public/avions --cockpit
#   python3 tools/avions/cockpit.py <planche.glb (102 Mo)> <siege.glb (63 Mo)> <sortie>
# Repère : celui du jeu (nez en −z, mètres) avec l'ŒIL DU PILOTE à l'origine — le
# groupe se pose sur OEIL_RAFALE. Seul ce que l'œil peut voir est gardé.
import sys,os,json,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from scipy.spatial import cKDTree
from meshy import Modele,rampe
SRC,SIEGE,OUT=sys.argv[1:4]; quoi=sys.argv[4:] or ['cuve','pieces','siege']
OEIL=np.array([0,.36,.72]) # l'œil, dans le repère du modèle (déjà à l'échelle 1)
HAUT=.09                   # l'arceau du modèle passait dans le champ : relevé d'autant
def vers(v): q=v.copy(); q[:,1]+=HAUT*rampe(.02,.5,v[:,1])*rampe(.1,.18,v[:,2]); return q-OEIL
yeux=[(x,y,z) for x in (-.1,0,.1) for y in (-.05,.05) for z in (-.1,.06)]+[(0,.12,-.05),(0,-.05,.12)]
if 'cuve' in quoi or 'pieces' in quoi:
    M=Modele(SRC,vers); c0=M.V0[M.F].mean(1); X,Y,Z=c0.T; col=M.couleurs(); l=col.min(1)
    # glace de la visée : rose pâle, peinte pleine -> retirée (le jeu y dessine sa visée)
    glace=(abs(X)<.135)&(Y>.225)&(Y<.53)&(Z<-.02)&(Z>-.36)&(l>np.where(Y<.3,85,120))
    glace=M.voisins(glace,2)&(abs(X)<.125)&(Y>.225)&(Y<.515)&(Z<-.02)
    manche=(X>.3)&(X<.47)&(Y>-.327)&(Y<-.1)&(Z>.19)&(Z<.37)
    manette=(X>-.505)&(X<-.312)&(Y>-.374)&(Y<-.24)&(Z>.235)&(Z<.4)&~((X>-.33)&(Y<-.345))
    manche,manette=M.garder(manche,.02),M.garder(manette,.02)
    # barre à droite devant le pare-brise : la perche de ravitaillement est déjà sur la cellule
    barre=np.nonzero((X>.255)&(X<.37)&(Y>.13)&(Z<-.31)&(Z>-.62))[0]
    g=(X<-.2)&(Y>.08)&(Z<-.25)&(Z>-.7); d,_=cKDTree(c0[g]*[-1,1,1]).query(c0[barre]); glace[barre[d>.012]]=True # (ce qui n'a pas son symétrique à gauche)
    print('glace',glace.sum(),'manche',manche.sum(),'manette',manette.sum())
    # vitres basses du collimateur : verre fumé au lieu du matelassé rose
    def retouche(p,c,m):
        q=p+OEIL; k=(abs(q[:,0])<.14)&(q[:,1]>.16)&(q[:,1]<.27)&(q[:,2]>-.13)&(q[:,2]<.14)&(c.min(1)>90); c[k]=(17,22,27); m[k]=(255,45,0)
        r=(abs(q[:,0])<.14)&(q[:,1]>.2)&(q[:,1]<.56)&(q[:,2]<.0)&(c.min(1)>105); c[r]=(44,48,52); return c,m # restes de rose sur le cadre
if 'cuve' in quoi:
    reste=~(glace|manche|manette); vu=M.voisins(M.vus(yeux,reste,px=3000),3)&reste; print('vus',vu.sum(),'/',len(M.F))
    M.cuire(vu,42000,2048,'cuve',OUT,pts=7000000,part=.0002,retouche=retouche,ep=.006)
if 'pieces' in quoi:
    P1=np.array([.40,-.375,.285])-OEIL; P2=np.array([-.40,-.36,.32])-OEIL
    M.cuire(manche,3200,512,'manche',OUT,pts=900000,centre=P1,ep=.003); M.cuire(manette,2600,512,'manette',OUT,pts=900000,centre=P2,ep=.003)
    json.dump({'manche':P1.round(4).tolist(),'manette':P2.round(4).tolist()},open(f'{OUT}/pivots.json','w'))
if 'siege' in quoi:
    # le siège du second modèle est monté à l'envers (dos aux écrans) : retourné, mis à l'échelle
    K=1.42; D=np.array([0,-.055,.335])
    S=Modele(SIEGE,lambda v:np.c_[-v[:,0],v[:,1]-.2,-(v[:,2]-.1)]*K+D); a,b,z=S.V0[S.F].mean(1).T
    corps=(abs(a)<.168)&(b>-.31)&(b<.36)&(z>-.1)&(z<.5)&~((abs(a)>.112)&(b>.115)&(z<.075))&~((abs(a)>.145)&(b<-.02)&(z>.23))
    vu=S.voisins(S.vus([(x,y,q) for x in (-.25,0,.25) for y in (-.12,.1) for q in (-.35,-.1,.02)],corps),1)&corps; vu=S.garder(vu,.02); print('siège',corps.sum(),vu.sum(),S.V[S.F[vu]].reshape(-1,3).min(0).round(2),S.V[S.F[vu]].reshape(-1,3).max(0).round(2))
    def cuir(p,c,m): # appuie-tête : le modèle y a peint une visée rose -> cuir noir
        l=c.mean(1); k=(l>105)&(p[:,1]>-.17); g=np.clip(30+(l[k]-190)*.06,22,36); c[k]=np.c_[g,g*1.02,g*1.05]; m[k]=(255,150,0); return c,m
    S.cuire(vu,9000,1024,'siege',OUT,pts=2500000,part=.01,retouche=cuir,ep=.008)
