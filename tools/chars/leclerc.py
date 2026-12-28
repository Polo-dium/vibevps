# Char Leclerc (modèle Meshy de Polo, 27/12/2026) -> caisse, tourelle, canon, un galet, un maillon de chenille, version lointaine :
#   python3 tools/chars/leclerc.py <char.glb (72 Mo)> <sortie> [pièces]
#   node tools/voitures/assembler.mjs <sortie> client/public/chars --leclerc
# Repère du jeu : nez en −z, chenilles à y = 0, axe de la tourelle à x = z = 0, 1 unité = 1 m (caisse de 6,88 m).
import sys,os,json,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele
SRC,OUT=sys.argv[1:3]; quoi=sys.argv[3:] or ['caisse','tourelle','canon','galet','maillon','loin']
K=4.86; AXE=.08; SOL=-.3835 # échelle, tourelle (x du modèle), bas des chenilles
def vers(v): return np.c_[-v[:,2],v[:,1]-SOL,v[:,0]-AXE]*K
pt=lambda x,y,z: vers(np.array([[x,y,z]],float))[0]
M=Modele(SRC,vers); C=M.V0[M.F].mean(1); X,Y,Z=C.T; A=abs(Z)
# joint tourelle / caisse, relevé de profil
joint=np.interp(X,[-.25,.26,.36,.50,.53,.64],[-.0675,-.0675,-.053,-.0475,-.040,-.036])
haut=((X>-.25)&(X<.64)&(Y>joint))|((X<=-.25)&(Y>-.052))
haut&=~((X<-.17)&(Y<-.05)&(A>.02)&(X<-.25))
canon=haut&(X<-.235)&(A<.045)&(Y<np.where(X>-.36,.0135,.05)); tourelle=haut&~canon
train=(A>.203)&(A<.334)&((Y<-.225)|((Y<-.15)&(((X>.655)&(X<.838))|((X>-.52)&(X<-.36)))))&~haut                    # chenilles et galets : refaits en pièces mobiles
galet=(Z>.20)&(Z<.335)&(np.hypot(X-.0625,Y+.302)<.0665)&(Y>-.362)
PAS=.0522; x0=.110; maillon=(Z>.2)&(Z<.335)&(Y<-.355)&(X>x0)&(X<x0+PAS)
caisse=~haut&~train
P=dict(tourelle=[0,0,0],canon=pt(-.2,-.012,0).tolist(),galet=pt(.0625,-.302,.267).tolist(),maillon=pt(x0+PAS/2,-.3835,.267).tolist(),bout=pt(-.967,-.012,0).tolist(),mitr=pt(-.075,.187,-.142).tolist(),
  galets=[pt(x,-.302,.267)[2].round(4) for x in (-.281,-.108,.0625,.231,.4085,.5905)],pas=PAS*K)
os.makedirs(OUT,exist_ok=True); json.dump(P,open(OUT+'/reperes.json','w'),indent=1); print(json.dumps(P))
dehors=[(x,y,z) for x in (-6,6) for y in (1.2,5) for z in (-9,-3,3,9)]+[(0,9,0),(0,2,-11),(0,2,11),(0,.7,-9),(0,.7,9)]
vu=lambda m,px=2600: M.voisins(M.vus(dehors,m,px=px),2)&m
if 'caisse' in quoi: M.cuire(vu(caisse),17000,2048,'caisse',OUT,pts=6000000,part=.001,ep=.02)
if 'tourelle' in quoi: M.cuire(vu(tourelle),17000,2048,'tourelle',OUT,pts=6000000,part=.001,ep=.02)
if 'canon' in quoi: M.cuire(canon,1500,512,'canon',OUT,pts=900000,centre=np.array(P['canon']),part=.02,ep=.02)
if 'galet' in quoi: M.cuire(galet,700,512,'galet',OUT,pts=700000,centre=np.array(P['galet']),part=.01,ep=.02)
if 'maillon' in quoi: M.cuire(maillon,260,256,'maillon',OUT,pts=400000,centre=np.array(P['maillon']),part=.01,ep=.02)
if 'loin' in quoi:
    M.cuire(vu(~haut),3400,1024,'loin-caisse',OUT,pts=3000000,part=.02,ep=.05,agg=8); M.cuire(vu(haut),2400,512,'loin-tourelle',OUT,pts=3000000,part=.02,ep=.05,agg=8)
