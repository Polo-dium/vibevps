#!/usr/bin/env python3
"""Carrière de Couzon : du relevé LiDAR (branche `couzon-data`, tools/fetch-couzon.mjs) au fichier du jeu.

  python3 tools/lidar/couzon.py couzon.json client/public/couzon.bin [apercu.png]

- la FISSURE derrière le grand bloc est rouverte (le laser ne voit pas au fond d'une fente de 4 m :
  l'IGN y a tendu une nappe) ; le bloc retrouve des flancs droits d'après les photos de Polo ;
- le BORD DE FALAISE est relevé (ligne de niveau à mi-hauteur de la paroi, au mètre) ainsi que le tour
  du bloc : world/couzon.js y dresse ses parois, on les grimpe.
Format COU1 (petit boutiste) : 'COU1', int16 x0, z0, uint16 nx, nz, base, nFalaise, nBloc, 0 ;
hauteurs (uint16, 5 cm) en différences le long des rangées, octets bas puis octets hauts ; végétation
(uint8, 25 cm) un point sur deux ; lignes en float32 x, z.
"""
import base64, json, struct, sys
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
from matplotlib.path import Path

d = json.load(open(sys.argv[1]))
nx, nz, x0, z0 = d['nx'], d['nz'], d['x0'], d['z0']
H = np.frombuffer(base64.b64decode(d['sol']), '<u2').reshape(nz, nx).astype(float) / 20 + d['base']
V = np.frombuffer(base64.b64decode(d['veg']), 'u1').reshape(nz, nx)
X, Z = np.meshgrid(x0 + np.arange(nx) + 0.5, z0 + np.arange(nz) + 0.5)
P = np.c_[X.ravel(), Z.ravel()]
dedans = lambda poly: Path(poly).contains_points(P).reshape(nz, nx)

# --- le grand bloc (28 × 15 m) et sa fissure
BLOC = np.array([[2261.2, -1723.6], [2268, -1724.6], [2274.6, -1722.4], [2276.4, -1715], [2274.6, -1707], [2272.2, -1698.6],
                 [2267.8, -1695.2], [2260.6, -1695.6], [2258.4, -1699.4], [2259.8, -1710]])
FENTE = np.array([[2256.3, -1726.5], [2262.6, -1726.2], [2261.2, -1723.6], [2259.8, -1710], [2258.4, -1699.4], [2260.6, -1695.6],
                  [2256.0, -1693.0], [2249.0, -1697.5], [2253.6, -1704.5], [2255.0, -1714.0]])
b, f = dedans(BLOC), dedans(FENTE)
# dessus du bloc : plan ajusté sur les points sûrs du sommet (les bords du relevé fuient vers le pied)
s = b & (H > 234)
A = np.c_[X[s], Z[s], np.ones(s.sum())]
c, *_ = np.linalg.lstsq(A, H[s], rcond=None)
plan = c[0] * X + c[1] * Z + c[2]
haut = np.where(H > plan - 2.5, H, plan)
print('bloc : sommet %.1f à %.1f m, pente du dessus %.0f %%' % (haut[b].min(), haut[b].max(), 100 * np.hypot(c[0], c[1])))
sans = H.copy()                                     # la carrière sans le bloc (pour suivre la falaise)
pied = 212.0
autour = dedans(np.array([[2256, -1728], [2284, -1728], [2284, -1688], [2250, -1688], [2249, -1697]]))
sans[autour & (X > 2257)] = np.minimum(sans[autour & (X > 2257)], pied)
H[b] = haut[b]
# pied du bloc : le talus que le laser a étalé contre les flancs est ramené à une mince banquette d'éboulis
dist = ndi.distance_transform_edt(~b)
t = (~b) & (~f) & (dist < 7) & (X > 2259) & (Z > -1727)
H[t] = np.minimum(H[t], pied + np.clip(4.2 - dist[t], 0, 4) * 0.8)
# les trois dalles couchées au sud sont modelées à part (couzon.js) : ici, leur seul lit d'éboulis
dalles = dedans(np.array([[2244.5, -1676], [2266, -1676], [2266, -1628], [2244.5, -1628]]))
bord = np.clip(np.minimum.reduce([X - 2244.5, 2266 - X, Z + 1676, -1628 - Z]) / 3, 0, 1)
lit = 211.6 + 0.8 * np.sin(X * 0.7) * np.sin(Z * 0.55)
H[dalles] = np.where(H[dalles] > lit[dalles], H[dalles] * (1 - bord[dalles]) + lit[dalles] * bord[dalles], H[dalles])
print('bloc : %.1f m au-dessus du pied, %d m²' % (np.median(haut[b]) - pied, b.sum()))

# --- bord de falaise : où la paroi dépasse 14 m sur 12 m, niveau à mi-hauteur
g = ndi.gaussian_filter(sans, 0.7)
hi, lo = ndi.maximum_filter(g, 25), ndi.minimum_filter(g, 25)
hi, lo = ndi.gaussian_filter(hi, 6), ndi.gaussian_filter(lo, 6)
F = g - (hi + lo) / 2
F[hi - lo < 14] = np.nan
lignes = sorted(measure.find_contours(F, 0), key=len, reverse=True)
for l in lignes[:8]: print('  ligne', len(l), [round(v) for v in (x0 + l[0][1], z0 + l[0][0], x0 + l[-1][1], z0 + l[-1][0])])

def refait(p, pas=1.0, ferme=False):
    if ferme: p = np.vstack([p, p[:1]])
    q = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = int(round(q[-1] / pas)); u = np.linspace(0, q[-1], n + 1)
    if ferme: u = u[:-1]
    return np.c_[np.interp(u, q, p[:, 0]), np.interp(u, q, p[:, 1])]
L = lignes[0]; L = np.c_[x0 + L[:, 1] + 0.5, z0 + L[:, 0] + 0.5]
if L[0, 1] < L[-1, 1]: L = L[::-1]                   # du sud au nord : la paroi à main droite
for k in (0, 1): L[:, k] = ndi.gaussian_filter1d(L[:, k], 1.6, mode='nearest')
L = refait(L)
B = refait(BLOC, 0.7, True)
for k in (0, 1): B[:, k] = ndi.gaussian_filter1d(B[:, k], 0.7, mode='wrap')
print('falaise %d m, tour du bloc %d m' % (len(L), len(B) * 0.7))

# la fissure, au ras de la falaise
pierre = Path(np.vstack([L, [[1970, -2170]], [[1970, L[0, 1]]]])).contains_points(P + [1.6, 0]).reshape(nz, nx)          # (1,6 m gagnés sur la paroi : on doit y passer)
fond = 213.6 + np.clip((-1697 - Z) / 27, 0, 1) * 8.5 + 0.5 * np.sin(X * 1.7 + Z) * np.cos(Z * 0.9)  # éboulis qui monte vers le nord
vide = f & ~pierre
H[vide] = np.minimum(H[vide], fond[vide])
bout = f & pierre                                    # nappe tendue par l'IGN au-dessus du vide : rendue à la falaise
H[bout] = np.maximum(H[bout], 268)

base = int(np.floor(H.min())) - 1
h = np.round((H - base) * 20).astype(np.uint16)
delta = np.diff(np.c_[np.zeros((nz, 1), np.uint16), h].astype(np.int32), axis=1).astype(np.int16).astype('<u2')
o = delta.tobytes(); o = o[0::2] + o[1::2]
v = V[::2, ::2].copy()
with open(sys.argv[2], 'wb') as w:
    w.write(b'COU1' + struct.pack('<hhHHHHHH', x0, z0, nx, nz, base, len(L), len(B), 0) + o + v.tobytes())
    w.write(np.r_[L.ravel(), B.ravel()].astype('<f4').tobytes())
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    gz, gx = np.gradient(H); sh = np.clip(150 + 60 * (gx - gz) / np.sqrt(gx * gx + gz * gz + 1) * 1.6, 0, 255).astype('u1')
    K = 6; a, bb, c0, e = 2100, 2460, -1760, -1600
    I = Image.fromarray(sh[c0 - z0:e - z0, a - x0:bb - x0]).resize(((bb - a) * K // 1, (e - c0) * K)).convert('RGB'); D = ImageDraw.Draw(I)
    for p, col in ((L, (255, 40, 40)), (np.vstack([B, B[:1]]), (40, 90, 255))): D.line([((q[0] - a) * K, (q[1] - c0) * K) for q in p], fill=col, width=2)
    I.save(sys.argv[3])
