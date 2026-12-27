# Modèle Meshy (hélicoptère Tigre de Polo, 27/12/2026) -> jeu : cellule, rotor, rotor de queue, tourelle du canon,
# version de loin. Reprend la lecture et la cuisson de cuire.py (mêmes fonctions). Suite : assembler.mjs … --tigre
#   python3 tools/avions/tigre.py <modele.glb> <dossier de sortie> [cellule loin pieces]
# Repère du jeu : nez en −z, roues à y = 0, axe du rotor à x = z = 0, 1 unité = 1 m (rotor de 13 m).
import os,re
s=open(os.path.join(os.path.dirname(__file__),'cuire.py')).read(); a=s.index('C=Vs[Fs].mean(1)'); b=s.index('def semer('); c=s.index('corps=~(')
s=re.sub(r'K=LONG/.*?\n',"K=13/1.752; ym=V0[:,1].min(); xm=-.135\n",s[:a]+s[b:c],count=1)
exec(compile(s,'cuire','exec'))
C=Vs[Fs].mean(1)/K; x,y,z=C[:,2]+xm,C[:,1]+ym,-C[:,0]
rotor=(y>.187)&(x<.6)
queue=(z<-.055)&(z>-.105)&(np.hypot(x-.802,y-.122)<.2)&(x>.6)
canon=(x<-.822)|((x<-.70)&(y<-.168))|((x<-.675)&(y<-.182))
def centre(m,X,Y,Z): return np.array([-Z,Y-ym,X-xm])*K
tq=C[queue]; qx,qy=tq[:,2]+xm,tq[:,1]+ym; r=np.hypot(qx-.802,qy-.122)
# moyeu de queue : moyenne des quatre bouts de pales
an=np.arctan2(qy-.122,qx-.802); bouts=[]
for k in range(4):
    if not len(an): break
    i=r.argmax(); d=np.abs(np.angle(np.exp(1j*(an-an[i]))))<.5; bouts.append((qx[i],qy[i],an[i],r[i])); r=np.where(d,0,r)
print('bouts',np.round(bouts,3)); from scipy.optimize import least_squares
B=np.array(bouts); f=least_squares(lambda p:np.hypot(B[:,0]-p[0],B[:,1]-p[1])-p[2],[.802,.122,.18]).x; print('moyeu de queue',f)
AX={'rotor':centre(0,-.135,.2,0.),'queue':centre(0,f[0],f[1],-.078),'canon':centre(0,-.737,-.168,0.)}
json.dump({k:v.round(3).tolist() for k,v in AX.items()},open(f'{OUT}/axes.json','w')); print({k:v.round(3).tolist() for k,v in AX.items()},'K',round(K,3),'bas',Vs.min(0).round(2),Vs.max(0).round(2))
quoi=sys.argv[3:] or ['pieces','loin','cellule']
if 'pieces' in quoi: cuire(rotor,6000,1024,'rotor',2500000,AX['rotor']); cuire(queue,2200,512,'queue',800000,AX['queue']); cuire(canon,2600,512,'canon',800000,AX['canon'])
if 'loin' in quoi: cuire(~(rotor|queue),4600,1024,'loin',3000000)
if 'cellule' in quoi: cuire(~(rotor|queue|canon),30000,2048,'cellule',6000000)
