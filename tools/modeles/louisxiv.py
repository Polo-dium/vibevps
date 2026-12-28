# Louis XIV à cheval, bronze de Polo (Meshy, 28/12/2026) -> client/public/objets/louisxiv.glb et -loin.glb.
#   python3 tools/modeles/louisxiv.py <statue.glb> <sortie> ; node tools/voitures/assembler.mjs <sortie> client/public/objets --louisxiv
# Repère de world/statue.js : le cheval regarde vers +x, plaque de bronze posée à y = 0, mètres.
# 5,70 m de haut, comme le vrai (visiterlyon.com).
import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from meshy import Modele
SRC,OUT=sys.argv[1:3]; S=3.0
M=Modele(SRC,lambda v:np.c_[v[:,2],v[:,1]+.952,-v[:,0]]*S); tout=M.C[:,1]>.12 # (sans la plaque de bronze : le jeu la pose à part, le cheval peut se cabrer)
def bronze(p,q,mr): # patine : plus brune en creux et en haut, coulures vertes dans les plis bas ; le métal reste mat
    q=q*np.array([1.12,1.08,.98]); o=mr.copy(); o[:,0]=255; o[:,1]=np.clip(o[:,1],95,190); return q,o
M.cuire(tout,30000,2048,'louis',OUT,pts=8000000,part=.0005,ep=.02,cout=3,retouche=bronze)
M.cuire(tout,3500,512,'louis_loin',OUT,pts=2000000,part=.002,ep=.05,retouche=bronze)
