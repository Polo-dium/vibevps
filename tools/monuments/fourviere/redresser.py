import numpy as np, sys
sys.argv=['x']; exec(open('cal.py').read().split("ped11=")[0])
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
P=np.load('p.npz'); S=100
X0,X1,Y0,Y1=-10.4,10.4,-10.2,15.2
W,Hh=int((X1-X0)*S),int((Y1-Y0)*S)
xs=X0+(np.arange(W)+.5)/S; ys=Y1-(np.arange(Hh)+.5)/S
XX,YY=np.meshgrid(xs,ys)
def rec(n,p):
    im=np.asarray(Image.open(f'photos/{n:02d}.jpg').convert('RGB')).astype(np.float32)
    r=H(p)@np.vstack([XX.ravel(),YY.ravel(),np.ones(XX.size)]); u,v=(r[0]/r[2]).reshape(XX.shape),(r[1]/r[2]).reshape(XX.shape)
    ok=(u>4)&(v>4)&(u<im.shape[1]-5)&(v<im.shape[0]-5)
    return np.stack([map_coordinates(im[...,c],[v,u],order=1,mode='nearest') for c in range(3)],-1),ok
a11,o11=rec(11,P['p11']);a8,o8=rec(8,P['p8']);a9,o9=rec(9,P['p9'])
for n,a,o in(('11',a11,o11),('8',a8,o8),('9',a9,o9)):
    Image.fromarray((a*o[...,None]).clip(0,255).astype('uint8')).resize((W//2,Hh//2)).save(f'r{n}.jpg')
np.savez_compressed('r.npz',a11=a11.astype('uint8'),a8=a8.astype('uint8'),a9=a9.astype('uint8'),o11=o11,o8=o8,o9=o9)
