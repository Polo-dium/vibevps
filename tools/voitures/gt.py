# La GT (« Midnight Velocity », modèle Meshy de Polo, 24/12/2026) -> pièces du jeu :
# caisse, vitres (à part : on voit au travers), roue, garniture (l'envers de la caisse,
# vu de l'intérieur : montants et découpes tombent juste) et version de loin. Suite :
#   node tools/voitures/assembler.mjs <sortie> client/public/voitures --gt
#   python3 tools/voitures/gt.py <modele.glb> <sortie> [pièces…]
# Repère du jeu : avant en −z, sol à y = 0, mètres.
import sys,os,json,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele,rampe,norme
SRC,OUT=sys.argv[1:3]; quoi=sys.argv[3:] or ['caisse','vitres','roue','garniture','loin']
K=4.62/1.9037; Y0=-.297; m=lambda x,y,z:np.array([-z,y-Y0,x])*K
M=Modele(SRC,lambda v:np.c_[-v[:,2],v[:,1]-Y0,v[:,0]]*K)
X,Y,Z=M.V0[M.F].mean(1).T; c=M.couleurs(); r,g,b=c.T; l=c.mean(1); bleu=(b-r)>30
ESS=[(-.5757,-.1387,.1580),(.5777,-.1368,.1582)] # essieux (x, y, rayon) relevés sur le modèle
roue=np.zeros(len(X),bool); une=np.zeros(len(X),bool)
for i,(x,y,R) in enumerate(ESS):
    k=(np.hypot(X-x,Y-y)<R*1.012)&(abs(Z)>.283)&~bleu; roue|=k
    if i==0: une=k&(Z<0)
une=M.garder(une,.002)
ang=np.degrees(np.arctan2(Y-ESS[0][1],X-ESS[0][0]))[une&(np.hypot(X-ESS[0][0],Y-ESS[0][1])>ESS[0][2]*.93)]; print('pneu, triangles par quart',np.histogram(ang,bins=[-180,-90,0,90,180])[0])
verre=(Y>.115)&(l>60)&(l<215)&(abs(b-r)<34)&(X>-.4)&(X<.8)&~((abs(Z)>.355)&(Y<.2)&(X<-.02)); verre=M.garder(M.voisins(verre,2)&~bleu&(Y>.112),.03)
print('verre',verre.sum(),'roue',une.sum(),roue.sum())
# ce qu'on ne voit jamais du dehors (dessous, doublures) ne prend ni triangles ni texture
tour=[(d*np.sin(a),h,d*np.cos(a)) for h,d in ((.25,4.6),(1.1,4.6),(2.6,4.2)) for a in np.arange(0,2*np.pi,np.pi/6)]+[(0,6.5,.1)]
def dehors(sel): return M.voisins(M.vus(tour,sel,px=2600),3)&sel
# MATIÈRES FRANCHES : laque, cuivre, noir satiné ; la peinture garde sa teinte (le jeu la change)
def matieres(p,q,mr):
    r,g,b=q.T; l=q.mean(1); o=np.zeros_like(q); o[:,0]=255; o[:,1]=150
    lac=rampe(18,40,b-r)[:,None]; q=q*(1-lac)+lac*np.array([38,92,122.])*np.clip(l/84,.8,1.12)[:,None]; o=o*(1-lac)+lac*np.array([255,66,90.])
    cu=(r-b>45)&(r>95); o[cu]=(255,75,235); return q,o
if 'caisse' in quoi: M.cuire(dehors(~roue)&~verre,40000,2048,'caisse',OUT,pts=7000000,part=.0006,retouche=matieres,ep=.012,cout=2,lisse=30)
if 'loin' in quoi: M.cuire(dehors(np.ones(len(X),bool)),7000,1024,'caisse_loin',OUT,pts=5000000,part=.002,retouche=matieres,ep=.03)
if 'roue' in quoi: M.cuire(M.voisins(M.vus([(x,y,z) for x in (1.6,3) for y in (.3,.9,1.7) for z in (-3.2,-1.9,-1.4,-.9,.4)],une),3)&une,9000,1024,'roue',OUT,pts=2500000,part=.002,centre=m(ESS[0][0],ESS[0][1],0),ep=.006)
def nue(sel,cible,nom,recul,part,ourlet=False): # sans texture : une peau décalée vers l'intérieur
    import fast_simplification as fs
    f=M.F[M.garder(sel,part)]; u,iv=np.unique(f,return_inverse=True); f=iv.reshape(-1,3); P=M.V[u].copy(); N=M.N[u]
    # contour des ouvertures : lissé (moyenne glissante le long du bord), sinon il suit les pixels de l'image
    e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; cle=np.sort(e,1); _,ix,n_=np.unique(cle,axis=0,return_index=True,return_counts=True); bd=e[ix[n_==1]]
    for _ in range(60):
        S=np.zeros_like(P); c_=np.zeros(len(P))
        for a,b in ((0,1),(1,0)): np.add.at(S,bd[:,a],P[bd[:,b]]); np.add.at(c_,bd[:,a],1)
        k=c_>1; P[k]=.5*P[k]+.5*S[k]/c_[k][:,None]
    D=P-N*recul
    if ourlet: # tranche du bord vers la caisse : épaisseur de la baie, et le contour tient à l'allègement
        bv,bi=np.unique(bd,return_inverse=True); bi=bi.reshape(-1,2)+len(D); f=np.r_[f,np.c_[bd[:,1],bd[:,0],bi[:,0]],np.c_[bd[:,1],bi[:,0],bi[:,1]]]; D=np.r_[D,P[bv]-N[bv]*.002]
    a,q=fs.simplify(D.astype('f4'),f.astype('i4'),target_count=cible,agg=2)
    fn=np.cross(a[q[:,1]]-a[q[:,0]],a[q[:,2]]-a[q[:,0]]).astype(float); l=np.linalg.norm(fn,axis=1); q,fn=q[l>1e-10],fn[l>1e-10]
    # arêtes franches entre peau et tranche : un sommet par orientation
    un=norme(fn); a2=a[q].reshape(-1,3); q2=np.arange(len(a2)).reshape(-1,3); nn=np.zeros((len(a),3))
    for i in range(3): np.add.at(nn,q[:,i],fn)
    nn=norme(nn)[q]; franc=(nn*un[:,None]).sum(2)<.8; n=np.where(franc[:,:,None],un[:,None],nn).reshape(-1,3)
    if nom=='garniture': q2=q2[:,::-1]; n=-n
    cl=np.round(np.c_[a2,n*20],4); _,pr,re=np.unique(cl,axis=0,return_index=True,return_inverse=True); a,n,q=a2[pr],n[pr],re.ravel()[q2]
    a.astype('f4').tofile(f'{OUT}/{nom}.P'); n.astype('f4').tofile(f'{OUT}/{nom}.N'); q.astype('u4').tofile(f'{OUT}/{nom}.I'); print(' ',nom,'triangles',len(q),'sommets',len(a),a.min(0).round(2),a.max(0).round(2))
if 'vitres' in quoi: nue(M.voisins(verre,3)&~bleu,3000,'vitres',.003,.02)
if 'garniture' in quoi:
    miroir=(abs(Z)>.352)&(Y>.09)&(X<-.02)&(X>-.3)
    nue(~verre&~roue&~miroir&(X>-.362)&(X<.77)&(Y>np.where(X>.40,.03,-.19))&~((X<-.33)&(abs(Z)<.3)&(Y<.13)),14000,'garniture',.022,.02,True)
json.dump({'essieux':[m(x,y,0).round(4).tolist()+[round(R*K,4)] for x,y,R in ESS]},open(f'{OUT}/roues.json','w')); print(open(f'{OUT}/roues.json').read())
