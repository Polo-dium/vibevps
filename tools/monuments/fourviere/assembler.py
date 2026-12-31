import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
z=np.load('r.npz'); a11,a8,a9=[z[k].astype(np.float32) for k in('a11','a8','a9')]; o11,o8,o9=z['o11'],z['o8'],z['o9']
S=100;X0,X1,Y0,Y1=-10.4,10.4,-10.2,15.2; Hh,W=o11.shape
xs=X0+(np.arange(W)+.5)/S; ys=Y1-(np.arange(Hh)+.5)/S; XX,YY=np.meshgrid(xs,ys)
def gain(a,b,m): return (np.median(a[m],0)/np.median(b[m],0))
a8*=gain(a11,a8,o11&o8&(YY<-.2)&(YY>-1.6)); a9*=gain(a11,a9,o11&o9&(YY<-.2)&(YY>-1.6))
m8=a8[:,::-1]; mo8=o8[:,::-1]
def ramp(d,w): return np.clip(d/w,0,1)
w8=ramp(edt(o8),40)*ramp((XX-.45)*S+0,30)      # moitié droite
w9=ramp(edt(o9),25)*(1-ramp((XX-.45)*S,30))     # moitié gauche
wm=ramp(edt(mo8),40)*(1-ramp((XX-.45)*S,30))*1e-3      # miroir où il manque
wm=np.where(w9>.99,0,np.where(w9>0,(1-w9),1)*ramp(edt(mo8),10)*(XX<.75))
s=w8+w9+wm+1e-6; low=(a8*w8[...,None]+a9*w9[...,None]+m8*wm[...,None])/s[...,None]; okl=s>.02
t=ramp((YY+.62)*S,16)[...,None]*o11[...,None]
C=a11*t+low*(1-t); ok=(o11&(YY>-.62))|okl
C[~ok]=0
# lumière aplanie : l'ombre portée des tours s'en va, la pierre garde sa teinte
L=C.mean(-1); m=(L>95)&ok&~((C[...,2]>C[...,0]*1.15)); k=gf(L*m,140)/(gf(m.astype(np.float32),140)+1e-3); g=np.clip(205/np.maximum(k,60),.85,1.25); C*=g[...,None]
Image.fromarray(C.clip(0,255).astype('uint8')).save('facade.png'); Image.fromarray(C.clip(0,255).astype('uint8')).resize((W//2,Hh//2),Image.LANCZOS).save('c.jpg',quality=90)
