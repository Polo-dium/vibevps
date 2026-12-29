# Hélicoptère de police (trois modèles Meshy de Polo, 28/12/2026) -> pièces du jeu. Suite :
#   node tools/voitures/assembler.mjs <sortie> client/public/avions --police
#   python3 tools/avions/helico-police.py <portes fermées.glb> <portes ouvertes.glb> <cockpit.glb (139 Mo)> <sortie> [fermee ouverte rotors loin cockpit]
# Repère du jeu : nez en −z, patins à y = 0, axe du rotor à x = z = 0, 1 unité = 1 m (13 m de long).
# VITRES : reconnues à leur couleur (gris sombre) et à leur place ; elles sont dans l'alpha de l'image (0,45), le jeu les
# efface ou les dessine en verre. COCKPIT : dans le repère de l'ŒIL du pilote (place droite, OEIL).
import sys,os,json,numpy as np
from PIL import Image,ImageDraw,ImageFont
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','modeles'))
from meshy import Modele,rampe
A,B,CK,OUT=sys.argv[1:5]; quoi=sys.argv[5:] or ['fermee','ouverte','rotors','loin','cockpit']; os.makedirs(OUT,exist_ok=True)
K=6.86; XR=-.25; YB=-.36
def vers(v): return np.c_[-v[:,2],v[:,1]-YB,v[:,0]-XR]*K
def retour(p): return p[:,2]/K+XR,p[:,1]/K+YB,-p[:,0]/K   # x, y, z du modèle
def vitre(x,y,z,c,ouvert):
    c=c.astype(float); g=(c.max(1)-c.min(1)<26)&(c.max(1)<112); h=(x>-.7)&(x<-.555) if ouvert else (x>-.76)&(x<-.565)
    avant=(x<-.565)&(y>-.183)&(y<.105)&(abs(z)>.011)&~((y<-.165)&(x>-.80))
    cote=(x>-.57)&(x<-.04)&(abs(z)>.125)&(abs(z)<.186)&(y>-.087)&(y<(.036 if ouvert else .056))
    if ouvert: cote&=x>-.33                                 # (entre les deux : la porte ouverte et ses sièges)
    return g&(avant|cote|((x>.075)&(x<.19)&(y>-.145)&(y<-.045)))
def est_rotor(x,y,z): r=np.hypot(x+.25,z); return (x<.45)&((y>.24)|((r<.16)&(y>.214))|((r<.075)&(y>.203))|((r>.28)&(y>.2))) # (les bouts de pales tombent un peu)
def est_queue(x,y,z): return (x>.9)&((y>.222)|(y<.176))
# le mot sur les portes : lu de chaque côté
im=Image.new('L',(1600,400),0); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',330); w=f.getlength('POLICE'); ImageDraw.Draw(im).text(((1600-w)/2,8),'POLICE',fill=255,font=f); MOT=np.asarray(im).astype(float)/255
def mot(p,c,m,zc,y0,h):
    L=h*4; u=np.where(p[:,0]>0,-(p[:,2]-zc),p[:,2]-zc)/L+.5; v=1-(p[:,1]-y0)/h; k=(u>0)&(u<1)&(v>0)&(v<1)&(abs(p[:,0])>.85); t=np.zeros(len(p)); t[k]=MOT[(v[k]*399).astype(int),(u[k]*1599).astype(int)]
    c[:]=c*(1-t[:,None])+np.array([238,240,242.])*t[:,None]; m[:,1]=m[:,1]*(1-t)+120*t; m[:,2]*=1-t
def alpha(nom): # vitres : rangées dans le canal rouge de la matière, puis dans l'alpha de la couleur
    c=Image.open(f'{OUT}/{nom}_c.png').convert('RGB'); m=Image.open(f'{OUT}/{nom}_m.png').convert('RGB'); r=np.asarray(m)[:,:,0]; c.putalpha(Image.fromarray(np.where(r<128,115,255).astype('u1'))); c.save(f'{OUT}/{nom}_c.png'); q=np.asarray(m).copy(); q[:,:,0]=255; Image.fromarray(q).save(f'{OUT}/{nom}_m.png')
rond=[(np.cos(a)*np.cos(e)*13,2+np.sin(e)*13,np.sin(a)*np.cos(e)*13) for e in (-.5,.05,.55,1.2) for a in np.arange(12)*np.pi/6+e]
dans=[(x,y,z) for x in (-.6,0,.6) for y in (1.7,2.4) for z in (-3.3,-2.4,-1.2,0.)]
def cellule(src,ouvert,n,tri,tex):
    M=Modele(src,vers); x,y,z=M.V0[M.F].mean(1).T; col=M.couleurs(); reste=~(est_rotor(x,y,z)|est_queue(x,y,z)); v=vitre(x,y,z,col,ouvert)&reste
    ext=M.voisins(M.vus(rond,reste,px=3000),2)&reste; peau=ext.copy()
    it=reste&~ext&~v; it=M.voisins(M.vus(dans+rond,ext&~v|it,px=2200),2)&it; it&=(z*0+y<.13)&(x<.12); print(n,'peau',peau.sum(),'intérieur',it.sum(),'vitres',(v&ext).sum())
    def peint(p,c,m):
        X,Y,Z=retour(p); g=vitre(X,Y,Z,c,ouvert); m[:,0]=np.where(g,0,255); b=(c[:,2]-c[:,0]>40)&~g; m[b,1]=np.clip(m[b,1],70,120); m[b,2]=np.minimum(m[b,2],40) # laque
        if not ouvert: mot(p,c,m,(-.372-XR)*K,(-.160-YB)*K,.42)
        else: mot(p,c,m,(-.235-XR)*K,(-.156-YB)*K,.36)
        return c,m
    def cabine(p,c,m): # garnissage gris clair, sombre en bas ; ce qui n'est pas bleu garde sa couleur
        l=c.mean(1,keepdims=True); b=((c[:,2]-c[:,0])>18)[:,None]; q=np.where(b,np.array([[104,107,110.]])*(.55+.45*np.clip(l/110,0,1.2)),c*1.05); m[:,1]=225; m[:,2]=0; m[:,0]=255; return q,m
    M.cuire(peau,tri,tex,n,OUT,pts=7000000,retouche=peint,part=.0002,ep=.02); alpha(n)
    M.cuire(it,9000 if ouvert else 5000,1024,n+'_dedans',OUT,pts=2500000,retouche=cabine,part=.002,ep=.02)
    return M
if 'fermee' in quoi: cellule(A,False,'fermee',27000,2048)
if 'ouverte' in quoi: cellule(B,True,'ouverte',27000,2048)
if 'rotors' in quoi or 'loin' in quoi:
    M=Modele(A,vers); x,y,z=M.V0[M.F].mean(1).T; col=M.couleurs(); r,q=est_rotor(x,y,z),est_queue(x,y,z)
    ar=np.array([[-.25,.262,0]]); aq=np.array([[.9275,.197,.018]]); AX={'rotor':vers(ar)[0],'queue':vers(aq)[0]}; print({k:v.round(3).tolist() for k,v in AX.items()},'pales',np.hypot(*(M.C[r][:,[0,2]].T)).max(),'queue',np.hypot(M.C[q][:,1]-AX['queue'][1],M.C[q][:,2]-AX['queue'][2]).max())
    if 'rotors' in quoi: M.cuire(r,6000,1024,'rotor',OUT,pts=2500000,centre=AX['rotor'],part=.001,ep=.01); M.cuire(q,1800,512,'queue',OUT,pts=800000,centre=AX['queue'],part=.01,ep=.01)
    if 'loin' in quoi:
        def peint(p,c,m): X,Y,Z=retour(p); m[:,0]=np.where(vitre(X,Y,Z,c,False),0,255); mot(p,c,m,(-.372-XR)*K,(-.160-YB)*K,.42); return c,m
        reste=~(r|q); M.cuire(M.voisins(M.vus(rond,reste),2)&reste,4600,1024,'loin',OUT,pts=3000000,retouche=peint,part=.0005,ep=.03); alpha('loin')
if 'cockpit' in quoi:
    KC=1.12; OE=np.array([-.5,.25,-.42]) # l'œil, dans le modèle (il regarde +z : retourné)
    vc=lambda v:np.c_[-(v[:,0]-OE[0]),v[:,1]-OE[1],-(v[:,2]-OE[2])]*KC
    M=Modele(CK,vc); x,y,z=M.V0[M.F].mean(1).T; col=M.couleurs().astype(float)
    socle=(y<-.612)|((z>.395)&(y<-.25))|((abs(x)>.80)&(y<-.60)&(z<-.17)) # estrade du présentoir
    cadre=((y>.36)|(z>.462)|(abs(x)>.775)|((abs(x)>.73)&(y>-.6)&(z>-.2)&(y>-.05)))&~socle
    m1=(abs(abs(x)-.33)<.075)&(y>-.45)&(y<-.115)&(z>.02)&(z<.235)&~((abs(x)<.30)&(y<-.3)) ; 
    m1=M.garder(m1&(x>0),.05)|M.garder(m1&(x<0),.05); reste=~(socle|cadre|m1)
    yeux=[(a+b,c,d) for a in (0,-1.12) for b in (-.18,0,.18) for c in (-.1,.06) for d in (-.22,.1)]+[(-.56,.1,1.1),(-1.3,.2,.9),(.3,.2,.9),(-.56,.6,.4)]
    def peint(p,c,m): return np.clip(c*1.12+4,0,255),m
    def dos(p,c,m): # faux écrans derrière la planche : peints en noir de casquette
        g=(p[:,2]<-(.36+.42)*KC)&(p[:,1]>-.6*KC)&(p[:,1]<.02); c[g]=(40,41,43); m[g]=(255,215,0); return peint(p,c,m)
    for n,s,t,px,q in (('poste',reste,52000,2048,dos),('cadre',cadre,15000,1024,peint)):
        vu=M.voisins(M.vus(yeux,reste|cadre|m1,px=3000),2)&s
        if n=='poste': dehors=[(X,Y,Z) for X in (-2.6,1.4) for Y in (.2,.8) for Z in (-2.,-.6,.8)]+[(-.56,.5,-2.6),(-.56,1.2,-1.8)]; vu|=M.voisins(M.vus(dehors,reste|m1,px=2500),1)&s
        print(n,s.sum(),vu.sum()); M.cuire(vu,t,px,n,OUT,pts=7000000,part=.0001,retouche=q,ep=.006)
    P=vc(np.array([[-.33,-.42,.13],[.33,-.42,.13]])); print('manches',P.round(4),np.c_[x,y,z][m1&(x<0)].min(0).round(3),np.c_[x,y,z][m1&(x<0)].max(0).round(3))
    M.cuire(m1&(x<0),2600,512,'manche',OUT,pts=900000,centre=P[0],part=.05,ep=.004)
