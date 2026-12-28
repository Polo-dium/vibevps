# Épée de cour de Polo (Meshy, 28/12/2026) -> client/public/armes/epee.glb et epee-loin.glb.
#   python3 tools/armes/epee.py <sabre.glb> <sortie> ; node tools/voitures/assembler.mjs <sortie> client/public/armes --epee
# Repère des armes blanches (weaponModels2.js, buildEpeeModel avant sa bascule) : lame vers −z, fusée à l'origine,
# branche de garde vers −y (devant les doigts).
import sys,os,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele
SRC,OUT=sys.argv[1:3]; S=.56
M=Modele(SRC,lambda v:np.c_[-v[:,2],-(v[:,0]+.009),v[:,1]-.735]*S+[0,0,.013])
tout=np.ones(len(M.F),bool)
M.cuire(tout,6000,1024,'epee',OUT,pts=3000000,part=.002,ep=.003); M.cuire(tout,900,256,'epee_loin',OUT,pts=900000,part=.02,ep=.005)
