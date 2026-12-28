# Les deux FORMULE 1 de Polo (27/12/2026, modèles Meshy) -> pièces du jeu. `azur` = la
# première (belle carrosserie, intérieur raté), `rouge` = la troisième ; le baquet et son
# harnais viennent de la DEUXIÈME (intérieur réussi, pas d'aileron arrière), le volant de son
# modèle à part. Suite :  node tools/voitures/assembler.mjs <sortie> client/public/voitures --f1
#   python3 tools/voitures/f1.py <dossier des glb : f1a f1b f1c volant> <sortie> [pièces…]
# Repère du jeu : avant en −z, sol à y = 0, mètres. (les modèles regardent vers −x)
import sys,os,json,numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele,rampe
from PIL import Image,ImageDraw,ImageFont
SRC,OUT=sys.argv[1:3]; quoi=sys.argv[3:] or ['azur','rouge','baquet','volant']
K=2.45 # 1,9 unité -> 4,66 m
# essieux (x, y, rayon) relevés sur les modèles ; début du pneu (|z|)
AUTOS={'azur':('f1a',[(-.546,-.0971,.1287),(.7065,-.094,.1299)],.214),'rouge':('f1c',[(-.5613,-.09,.1392),(.6999,-.0923,.1371)],.214)}
SOL={n:min(y-r for _,y,r in e) for n,(f,e,z) in AUTOS.items()}
vers=lambda y0:(lambda v:np.c_[-v[:,2],v[:,1]-y0,v[:,0]]*K)
roues={}
for nom,(f,ess,zi) in AUTOS.items():
    y0=SOL[nom]; roues[nom]=[[round(-0.0,3),round((y-y0)*K,4),round(x*K,4),round(r*K,4)] for x,y,r in ess]
    if nom not in quoi and not (nom=='rouge' and 'roues' in quoi): continue
    M=Modele(f'{SRC}/{f}.glb',vers(y0)); X,Y,Z=M.V0[M.F].mean(1).T; c=M.couleurs(); r,g,b=c.T; aZ=abs(Z)
    # (le flanc intérieur du pneu commence plus près de la voiture que le moyeu : sans lui on voyait la route à travers)
    roue=[(np.hypot(X-x,Y-y)<R*1.02)&((aZ>zi)|((aZ>.2095)&(np.hypot(X-x,Y-y)>R*.48))) for x,y,R in ess]
    # l'intérieur raté s'en va : sangles fondues, siège et petit volant fondu
    if nom=='azur': raye=(X>-.29)&(X<.098)&(aZ<.075)&(Y<-.012)&(Y>-.1545)&~((aZ>.062)&(X<-.05))&(((b-r)>40)|((Y>-.147)&(X>-.2)&(aZ<.06)))
    else: raye=(X>-.225)&(X<.118)&(aZ<np.where(X>-.12,.1095,.093))&(Y>-.165)&(Y<np.where(X>.06,.012,np.where(aZ>.0885,-.014,-.004)))
    reste=~roue[0]&~roue[1]&~raye
    tour=[(d*np.sin(a),h,d*np.cos(a)) for h,d in ((.12,4.6),(.7,4.4),(2.2,4.)) for a in np.arange(0,2*np.pi,np.pi/6)]+[(0,6,.1),(0,6,1.4),(0,6,-1.4)]
    dedans=[(x,y,z) for x in(-.1,0,.1) for y in(.62,.85) for z in(-.35,-.05,.2)]
    vu=M.voisins(M.vus(tour+dedans,reste,px=2600),3)&reste
    def matieres(p,q,mr,nom=nom,y0=y0):
        x=p[:,2]/K; y=p[:,1]/K+y0; z=abs(p[:,0]/K); r,g,b=q.T; l=q.mean(1); o=np.zeros_like(q); o[:,0]=255; o[:,1]=np.clip(mr[:,1],120,225)
        vif=rampe(35,70,q.max(1)-q.min(1)); o[:,1]=o[:,1]*(1-vif)+72*vif # laque / carbone satiné
        # dans la coque : carbone noir (elle était jaune, azur ou rouge par taches)
        i=(z<np.interp(x,[-.18,-.1],[.1005,.1125 if nom=='rouge' else .1095]))&(x>-.2)&(x<.118)&(y<np.where(x>.03,.004,.0125 if nom=='azur' else -.004)); i&=y>-.19
        if nom=='azur': i|=(z<.075)&(x>.03)&(x<.112)&(y<.03)
        q=q.copy(); j=rampe(70,120,r-b)[:,None]*(nom=='azur'); q=q*(1-j+j*np.array([1.,.9,.3])) # (jaune : il pâlissait au soleil du jeu)
        n=np.clip(l*.16+17,14,46); q[i]=np.c_[n,n*1.02,n*1.06][i]; o[i]=(255,205,0); return q,o
    if nom in quoi: M.cuire(vu,46000,2048,nom,OUT,pts=8000000,part=.0004,retouche=matieres,ep=.012,cout=2,lisse=12)
    if nom in quoi: M.cuire(M.voisins(M.vus(tour,~raye,px=1600),2)&~raye,9000,1024,nom+'_loin',OUT,pts=4000000,part=.002,retouche=matieres,ep=.03)
    if nom=='rouge': # les mêmes roues pour les deux (jantes les mieux venues), à l'échelle de chacune
        for k,n in ((0,'roueAv'),(1,'roueAr')):
            x,y,R=ess[k]; une=M.garder(roue[k]&(Z<0),.001); ct=np.array([0,(y-y0)*K,x*K])
            oeil=[(X_,Y_,ct[2]+Z_) for X_ in(.05,.35,1.7,3.) for Y_ in(-1.2,.3,.9,1.8) for Z_ in(-1.6,-.5,0,.5,1.6)] # (d'en dessous aussi : la bande de roulement qui touchait le sol manquait, un trou qui tournait avec la roue)
            def gomme(p,q,mr): return np.repeat(q.mean(1,keepdims=True),3,1),mr # (des taches rouges, reflets de la carrosserie)
            M.cuire(M.voisins(M.vus(oeil,une,px=1800),3)&une,8000,1024,n,OUT,pts=2500000,part=.001,centre=ct,ep=.006,retouche=gomme)
if 'baquet' in quoi:
    y0=SOL['azur']; dx,dy=-.155,.008 # pris dans la deuxième voiture, posé dans la coque de la première
    def v2(v): return np.c_[-v[:,2]*.80,v[:,1]+dy-y0,v[:,0]+dx]*K
    M=Modele(f'{SRC}/f1b.glb',v2); X,Y,Z=M.V0[M.F].mean(1).T; c=M.couleurs(); aZ=abs(Z)
    zone=(X>-.17)&(X<.262)&(aZ<.118)&(Y<np.where(X>.14,-.012,-.086))&(Y>-.165)
    yeux=[(a,b,d) for a in(-.12,0,.12) for b in(.55,.8,1.1) for d in(-.35,-.1,.1)]
    s=M.vus(yeux,None,px=2600)&zone
    def noir(p,q,mr): l=q.mean(1,keepdims=True); o=mr.copy(); o[:,0]=255; o[:,1]=np.clip(o[:,1],110,230); return np.clip(l*.9+4,8,150)*np.array([1,1.01,1.03]),o
    M.cuire(M.voisins(s,2)&zone,9000,1024,'baquet',OUT,pts=2500000,part=.002,retouche=noir,ep=.01)
if 'volant' in quoi:
    k=.285/1.904; M=Modele(f'{SRC}/volant.glb',lambda v:v*k)
    # l'écusson d'une vraie marque devient le nôtre (devant) ; dos en carbone nu, écran éteint
    # (le jeu y peint rapport, vitesse et régime)
    H=512; em=Image.new('RGB',(H,H),(24,25,28)); d=ImageDraw.Draw(em); pts=[(256+236*np.cos(a),256+236*np.sin(a)) for a in np.arange(6)*np.pi/3+np.pi/6]
    d.polygon(pts,fill=(196,30,42)); d.polygon([(256+(x-256)*.9,256+(y-256)*.9) for x,y in pts],fill=(18,20,26))
    F_=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',196); d.text((256,232),'VL',font=F_,fill=(238,240,242),anchor='mm'); d.rectangle((150,352,362,372),fill=(196,30,42))
    em=np.asarray(em).astype('f4')
    def peint(p,q,mr):
        x,y,z=(p/k).T; q=q.copy(); o=mr.copy(); o[:,0]=255
        e=(z>0)&(abs(x)<.135)&(y>-.2)&(y<.125); u=np.clip((x/.27+.5)*H,0,H-1).astype(int); w=np.clip((.5-(y+.035)/.27)*H,0,H-1).astype(int)
        ds=e&(np.hypot(x,(y+.035)*.98)<.132); q[e]=(25,26,29); q[ds]=em[w[ds],u[ds]]; o[e]=(255,120,0)
        dos=z<.0; l=q.mean(1); n=np.clip(l*.25+18,16,44); q[dos]=np.c_[n,n,n*1.05][dos]; o[dos]=(255,170,0); return q,o
    M.cuire(np.ones(len(M.F),bool),9000,1024,'volant',OUT,pts=2500000,part=.0008,retouche=peint,ep=.002)
json.dump({'K':K,'roues':roues},open(f'{OUT}/f1.json','w')); print(open(f'{OUT}/f1.json').read())
