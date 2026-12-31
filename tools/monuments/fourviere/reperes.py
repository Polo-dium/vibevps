import numpy as np
from scipy.optimize import least_squares
def rot(a,b,c):
    ca,sa,cb,sb,cc,sc=np.cos(a),np.sin(a),np.cos(b),np.sin(b),np.cos(c),np.sin(c)
    return np.array([[cc,-sc,0],[sc,cc,0],[0,0,1]])@np.array([[1,0,0],[0,ca,-sa],[0,sa,ca]])@np.array([[cb,0,sb],[0,1,0],[-sb,0,cb]])
def H(p,cx=1500,cy=997):
    f,a,b,c,tx,ty,tz=p; R=rot(a,b,c); D=np.diag([1,-1,1.])  # image y vers le bas
    M=np.column_stack([R[:,0],R[:,1],np.array([tx,ty,tz])]); return np.array([[f*1000,0,cx],[0,f*1000,cy],[0,0,1]])@D@M
def back(p,q):
    Hi=np.linalg.inv(H(p)); r=Hi@np.vstack([np.array(q,float).T,np.ones(len(q))]); return (r[:2]/r[2]).T
S6=lambda L:[(x/.6,y/.6) for x,y in L]
A11=lambda L:[(x/.66,y/.66+350) for x,y in L]
ped11=A11([(257,955),(423,950),(597,945),(768,937),(943,932),(1120,930),(1293,925),(1475,918)])
ros11=A11([(125,665),(313,652),(474,648),(635,640),(795,634),(957,630),(1117,625),(1281,620),(1447,612),(1645,608)])
hor11=[A11([(78,640),(500,626),(1000,607),(1400,591),(1703,578)]),A11([(240,470),(700,456),(1200,438),(1560,425)])]
def r11(q):
    p=q[:7];o=[]
    a=back(p,ped11); o+=list(a[:,0]-np.arange(-7,8,2)); o+=list(a[:,1]*2)
    b=back(p,ros11); o+=list(b[:,0]-np.arange(-9,10,2)); o+=list((b[:,1]-q[7]))
    for i,h in enumerate(hor11): h=back(p,h); o+=list(2*(h[:,1]-h[:,1].mean()))
    ap=back(p,A11([(915,165)])); o.append(ap[0,0])
    o.append((p[0]-3.5)*.02)
    return o
s=[least_squares(r11,[f,ang,0,0,0,y,z]+[5.],x_scale=[1,.1,.1,.1,1,1,10,1]) for f in(2.5,4,6) for ang in(-.6,.6) for y in(-10,10) for z in (30,)]
s=min(s,key=lambda t:t.cost); print('11',s.cost,np.round(s.x,3)); p11=s.x[:7]
print(np.round(back(p11,ped11),2).tolist()); print(np.round(back(p11,ros11),2).tolist()); print('apex',back(p11,A11([(915,165),(240,470),(1560,425),(78,640),(1703,578)])))
pal8=S6([(33,262),(125,262),(213,262),(306,263),(402,262),(493,262),(577,262),(663,262),(750,265),(840,265),(1010,265),(1096,265),(1184,267),(1275,267),(1365,265),(1452,265),(1540,265)]); k8=np.array([0,1,2,3,4,5,6,7,8,9,11,12,13,14,15,16,17])
ped8=S6([(113,238),(440,238),(765,238),(1075,237)])
R8=S6([(440,870),(520,775),(600,712),(700,655),(800,617),(1060,620),(1180,665),(1300,740),(1400,850),(1470,960),(1510,1080)])
r8=S6([(530,1080),(545,1000),(590,930),(680,830),(780,768),(1000,745),(1100,785),(1200,855),(1285,950),(1335,1060),(1350,1130)])
pal9=S6([(200,705),(275,685),(342,675),(415,660),(485,648),(555,635),(627,622),(700,608),(770,597),(838,585),(905,570),(982,557),(1052,543),(1125,528),(1198,518),(1280,500),(1350,485),(1425,475),(1505,460),(1583,445),(1665,430),(1748,420)]); k9=np.arange(22)
ped9=S6([(575,612),(830,562),(1090,512),(1363,460),(1643,407)])
R9a=S6([(300,1140),(400,1050),(500,985),(600,925),(850,905),(950,960),(1060,1070)]); R9b=S6([(1130,1060),(1200,985),(1300,890),(1400,825),(1500,780),(1600,750)])
def geo(q):
    # communs : a (entraxe des arcs), yc, R, r, pas des palmettes
    a,yc,R,r,dp,yp=q[14:20]; o=[]; p8,p9=q[:7],q[7:14]
    e=back(p8,ped8); o+=list(e[:,0]-[1,3,5,7]); o+=list(2*e[:,1])
    e=back(p8,pal8); x=e[:,0]-dp*k8; o+=list(2*(x-x.mean())); o+=list(2*(e[:,1]-yp))
    for L,rr in ((R8,R),(r8,r)): e=back(p8,L); o+=list(np.hypot(e[:,0]-a,e[:,1]-yc)-rr)
    e=back(p8,S6([(925,418),(428,650)])); o+=[2*(e[0,0]-a),(e[1,0]-a/2)]
    e=back(p9,ped9); o+=list(e[:,0]-[-7,-5,-3,-1,1]); o+=list(2*e[:,1])
    e=back(p9,pal9); x=e[:,0]-dp*k9; o+=list(2*(x-x.mean())); o+=list(2*(e[:,1]-yp))
    e=back(p9,R9a); o+=list(np.hypot(e[:,0]+a,e[:,1]-yc)-R); e=back(p9,R9b); o+=list(np.hypot(e[:,0],e[:,1]-yc)-R)
    e=back(p9,S6([(692,735),(1085,800),(1513,590)])); o+=[2*(e[0,0]+a),e[1,0]+a/2,2*e[2,0]]
    o+=[(p8[0]-4)*.02,(p9[0]-4)*.02]
    return o
best=None
sg=np.sign(p11[1])
for f in (3,5):
  for z in (20,35):
    for c in (0,.2,-.2):
        q0=[f,p11[1],0,0,-5,0,z, f,p11[1],0,c,2,0,z, 6.2,-9,5.,3.7,.556,-.4]
        t=least_squares(geo,q0,x_scale=[1,.1,.1,.1,1,1,10]*2+[1,1,1,1,.1,1],max_nfev=400)
        if best is None or t.cost<best.cost: best=t
q=best.x; print('8/9',best.cost,np.round(q,3)); np.savez('p.npz',p11=p11,p8=q[:7],p9=q[7:14],g=q[14:20])
