# Poste avant du Tigre (deux modèles Meshy de Polo, 27/12/2026) -> cuve, manche, pas général, siège. Suite :
#   node tools/voitures/assembler.mjs <sortie> client/public/avions --cockpit-tigre
#   python3 tools/avions/cockpit-tigre.py <cockpit.glb (117 Mo)> <siege.glb (92 Mo)> <sortie> [cuve pieces siege]
# Repère : celui du jeu (nez en −z, mètres), l'ŒIL DU PILOTE à l'origine (OEIL_TIGRE de world/tigre.js).
import sys,os,json,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele,rampe
SRC,SIEGE,OUT=sys.argv[1:4]; quoi=sys.argv[4:] or ['cuve','pieces','siege']
K=.62; OEIL=np.array([0,.90,.62]) # l'œil et l'échelle, dans le repère du modèle
def tasse(y): return np.where(y>.2,.2+(y-.2)*.75,y)           # colonne du haut un peu tassée : on voit par-dessus
def fond(z): return np.where(z<-.42,-.42+(z+.42)*.4,z)         # casquette raccourcie : elle tient sous le pare-brise
def vers(v): q=v.copy(); q[:,1]=tasse(q[:,1]); q[:,2]=fond(q[:,2]); return (q-OEIL)*K
yeux=[(x,y,z) for x in (-.12,0,.12) for y in (-.06,.05) for z in (-.12,.06)]
def boite(X,Y,Z,x,y,z): return (X>x[0])&(X<x[1])&(Y>y[0])&(Y<y[1])&(Z>z[0])&(Z<z[1])
if 'cuve' in quoi or 'pieces' in quoi:
    M=Modele(SRC,vers); X,Y,Z=M.V0[M.F].mean(1).T; col=M.couleurs().astype(float); r,g,b=col.T
    olive=(g-b>18)&(r-b>10)&(Y<-.35)&(Z>.18)&(abs(X)<.4)
    olive=M.voisins(olive,3)&(Y<-.36)&(Z>.18)&(abs(X)<.4)     # coussins verts : le vrai siège les remplace
    arceau=(Y>.655)|((abs(X)>.36)&(Y>.33))|((abs(X)>.30)&(Y>.62))  # montants bruns : la verrière du Tigre a les siens
    dehors=boite(X,Y,Z,(-.8,-.60),(-.27,.13),(.10,.42))&((X<-.665)|(Y>-.10)) # levier posé hors de la cuve
    livre=boite(X,Y,Z,(.35,.5),(-.33,-.02),(-.36,.2))&(np.minimum(r,g)>70)
    livre=M.voisins(livre,4)&boite(X,Y,Z,(.35,.5),(-.33,-.02),(-.36,.2))
    manche=M.garder(boite(X,Y,Z,(-.25,.10),(-.60,-.2),(-.05,.45))&~olive,.05); pas=M.garder(boite(X,Y,Z,(-.52,-.335),(-.56,-.24),(.15,.46))&~olive&(Z<.46),.2)
    print('olive',olive.sum(),'arceau',arceau.sum(),'dehors',dehors.sum(),'livre',livre.sum(),'manche',manche.sum(),'pas',pas.sum())
    for n,m in dict(manche=manche,pas=pas).items(): print(n,np.c_[X,Y,Z][m].min(0).round(3),np.c_[X,Y,Z][m].max(0).round(3))
    def retouche(p,c,m): # restes blancs (papiers, chromes peints) : gris de cabine
        l=c.min(1); k=(l>150)&(p[:,1]<-.62); c[k]=(38,41,43); m[k]=(255,190,0)
        k=(c[:,2]-c[:,0]>38)&(p[:,0]>.12); c[k]=(30,33,35); m[k]=(255,170,0); return c,m # (reste du porte-carte bleu)
if 'cuve' in quoi:
    reste=~(olive|arceau|dehors|livre|manche|pas); vu=M.voisins(M.vus(yeux,reste,px=3000),3)&reste; print('vus',vu.sum(),'/',len(M.F))
    M.cuire(vu,44000,2048,'cuve',OUT,pts=7000000,part=.0002,retouche=retouche,ep=.006)
if 'pieces' in quoi:
    P1=vers(np.array([[.0,-.56,.30]]))[0]; P2=vers(np.array([[-.41,-.55,.42]]))[0]
    M.cuire(manche,3400,512,'manche',OUT,pts=900000,centre=P1,ep=.003); M.cuire(pas,2600,512,'pas',OUT,pts=900000,centre=P2,ep=.003)
    json.dump({'manche':P1.round(4).tolist(),'pas':P2.round(4).tolist()},open(f'{OUT}/pivots.json','w')); print(P1,P2)
if 'siege' in quoi:
    # il regarde +z : retourné ; seuls le siège, son blindage et la cloison du dos servent
    KS=.70; S=Modele(SIEGE,lambda v:np.c_[-v[:,0],v[:,1]-.60,-(v[:,2]+.10)]*KS); a,b,z=S.V0[S.F].mean(1).T
    corps=((abs(a)<.46)&(z>-.66)&(z<.33)&(b>-.75)&~((abs(a)>.415)&(z>-.3)&(b<-.2)))|((z<-.52)&(b>-.45))
    vu=S.voisins(S.vus([(x,y,q) for x in (-.3,0,.3) for y in (-.1,.12) for q in (-.4,-.12,.02)],corps),1)&corps; vu=S.garder(vu,.004)
    print('siège',corps.sum(),vu.sum(),S.V[S.F[vu]].reshape(-1,3).min(0).round(2),S.V[S.F[vu]].reshape(-1,3).max(0).round(2))
    S.cuire(vu,14000,1024,'siege',OUT,pts=3000000,part=.004,ep=.008)
