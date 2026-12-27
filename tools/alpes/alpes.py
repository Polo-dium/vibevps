#!/usr/bin/env python3
"""DE LYON AU MONT BLANC (26/12/2026, Polo : « connecter Chamonix et les Alpes ») : relief et photo aérienne d'un
rectangle de 287 × 172 km, découpés en carreaux de 8 192 m que le jeu charge au fil du vol.

France : Géoplateforme de l'IGN (BD ORTHO, RGE ALTI ; Licence Ouverte 2.0). Suisse et Italie : Sentinel-2 cloudless 2016
(EOX, CC BY 4.0) et Terrarium (AWS Open Data). Lancé par .github/workflows/alpes.yml, publié sur `alpes-data`.

  python3 tools/alpes/alpes.py sortie/

alpes.pak : 'ALP1', u32 longueur du JSON d'index, JSON, puis les carreaux.
  carreau = u32 n, n octets (131 × 131 hauteurs, une maille de marge, u16 en décimètres + 1000 m, écarts ligne à ligne, zlib), puis webp 512 × 512
alpes-loin.bin : 'ALL1', u32 n, zlib des hauteurs tous les 512 m, puis webp de tout le rectangle
Repère du jeu : x = est, z = sud, origine Bellecour (couronne.py). Hauteurs NGF (le jeu retire les 168 m de Lyon).
"""
import io, json, math, os, struct, sys, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'couronne'))
import couronne as C

T, NX, NZ, X0, Z0 = 8192, 35, 21, -81920, -81920
PX, PH = 512, 128                       # pixels de photo et mailles de relief par carreau
FIN = 2                                 # relief relevé deux fois plus fin, puis réduit


def boite(i, j):
    N, W = C.ll(X0 + i * T, Z0 + j * T); S, E = C.ll(X0 + (i + 1) * T, Z0 + (j + 1) * T); return S, W, N, E


def ign_photo(i, j):
    S, W, N, E = boite(i, j)
    b = C.lire(f'{C.WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={PX*2}&HEIGHT={PX*2}&FORMAT=image/jpeg')
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGB').resize((PX, PX), Image.BOX))


def eox_photo(i, j):
    S, W, N, E = boite(i, j)
    b = C.lire(f'https://tiles.maps.eox.at/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=s2cloudless&STYLES=&SRS=EPSG:4326&BBOX={W},{S},{E},{N}&WIDTH={PX}&HEIGHT={PX}&FORMAT=image/jpeg')
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))


def ign_alt(i, j):
    n = PH * FIN; S, W, N, E = boite(i, j)
    b = C.lire(f'{C.WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={n}&HEIGHT={n}&FORMAT=image/x-bil;bits=32')
    a = np.frombuffer(b, '<f4')
    if a.size != n * n: raise RuntimeError(b[:200])
    a = a.reshape(n, n).copy(); a[~((a > 20) & (a < 5000))] = np.nan; return a


CACHE = {}
def terrarium(lat, lon, z=11):
    """altitudes (m) aux points demandés, bilinéaire dans les tuiles Web Mercator"""
    n = 256 * 2 ** z; x = (lon + 180) / 360 * n - 0.5; s = np.radians(lat); y = (1 - np.log(np.tan(s) + 1 / np.cos(s)) / math.pi) / 2 * n - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - x0, y - y0; tx0, ty0, tx1, ty1 = x0.min() // 256, y0.min() // 256, (x0.max() + 1) // 256, (y0.max() + 1) // 256
    G = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), 'f4')
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            k = (z, tx, ty)
            if k not in CACHE:
                a = np.asarray(Image.open(io.BytesIO(C.lire(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png'))).convert('RGB')).astype('f4'); CACHE[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
            G[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = CACHE[k]
    X, Y = x0 - tx0 * 256, y0 - ty0 * 256
    return G[Y, X] * (1 - fx) * (1 - fy) + G[Y, X + 1] * fx * (1 - fy) + G[Y + 1, X] * (1 - fx) * fy + G[Y + 1, X + 1] * fx * fy


def par(f, quoi):
    with ThreadPoolExecutor(8) as ex: r = dict(zip(quoi, ex.map(lambda t: f(*t), quoi)))
    C.log(f.__name__, len(r)); return r


def coder(h):
    """hauteurs → u16 (décimètres, +1000 m), écart avec la voisine de gauche puis du dessus : zlib y gagne moitié"""
    u = np.clip(np.round((h + 1000) * 10), 0, 65535).astype('<u2'); d = u.copy(); d[:, 1:] = u[:, 1:] - u[:, :-1]; d[1:, 0] = u[1:, 0] - u[:-1, 0]
    b = d.astype('<u2').tobytes(); a = np.frombuffer(b, 'u1'); return zlib.compress(a[0::2].tobytes() + a[1::2].tobytes(), 9)


def main(out):
    os.makedirs(out, exist_ok=True); tous = [(i, j) for j in range(NZ) for i in range(NX)]; n = PH * FIN
    # ---------- relief
    A = par(ign_alt, tous); H = np.zeros((NZ * n, NX * n), 'f4')
    for (i, j), a in A.items(): H[j * n:(j + 1) * n, i * n:(i + 1) * n] = a
    fr = np.isfinite(H); C.log('relief IGN', round(float(fr.mean()), 3))
    zs = Z0 + (np.arange(NZ * n) + 0.5) * T / n; xs = X0 + (np.arange(NX * n) + 0.5) * T / n; lat, lon = C.LAT0 - zs / C.KZ, C.LON0 + xs / C.KX
    d = ndimage.distance_transform_edt(fr); w = np.clip(d / 12, 0, 1).astype('f4') # fondu sur ~400 m à la frontière
    if (~fr).any() or True:
        for j in range(0, NZ * n, 512):
            for i in range(0, NX * n, 512):
                s = np.s_[j:j + 512, i:i + 512]
                if w[s].min() >= 1: continue
                la, lo = np.meshgrid(lat[s[0]], lon[s[1]], indexing='ij'); t = terrarium(la, lo); H[s] = np.where(fr[s], np.nan_to_num(H[s]) * w[s] + t * (1 - w[s]), t)
    C.log('relief', float(H.min()), float(H.max()))
    # sommets de la grille : moyenne et maximum du voisinage (les aiguilles gardent leur pointe)
    P = np.pad(H, FIN // 2, mode='edge'); k = FIN; h = P[:P.shape[0] // k * k, :P.shape[1] // k * k].reshape(P.shape[0] // k, k, P.shape[1] // k, k); G = 0.5 * h.mean((1, 3)) + 0.5 * h.max((1, 3))
    assert G.shape == (NZ * PH + 1, NX * PH + 1), G.shape
    # ---------- photo
    I = par(ign_photo, tous); R = np.zeros((NZ * PX, NX * PX), 'bool')
    # la photo de l'IGN s'arrête à la frontière, en blanc pur (les glaciers aussi sont blancs : on ne prend que les grands aplats)
    for (i, j), p in I.items(): R[j * PX:(j + 1) * PX, i * PX:(i + 1) * PX] = p.min(-1) >= 252
    lab, nb = ndimage.label(ndimage.binary_opening(R, iterations=2)); t_ = np.bincount(lab.ravel()); t_[0] = 0; vide = ndimage.binary_dilation((t_ > 20000)[lab], iterations=6); C.log('hors photo', round(float(vide.mean()), 3), 'aplats', int((t_ > 20000).sum()))
    M_ = np.clip(ndimage.distance_transform_edt(~vide) / 40, 0, 1).astype('f4'); M = {t: M_[t[1] * PX:(t[1] + 1) * PX, t[0] * PX:(t[0] + 1) * PX] for t in tous}; dehors = [t for t in tous if M[t].min() < 1]
    S2 = par(eox_photo, sorted(set(dehors) | {(i, j) for i, j in tous if 20 < i < 30 and j % 4 == 0})); a, b = [], []
    for t in S2:
        m = (M[t] > 0.99) & (I[t].min(-1) < 235) & (S2[t].min(-1) < 235)
        if m.sum() > 2000: a.append(S2[t][m][::17]); b.append(I[t][m][::17])
    # couleurs du satellite ramenées à celles de la photo aérienne : moyenne et écart, canal par canal (un étalement par rangs brûlait les vallées)
    a, b = np.concatenate(a).astype('f4'), np.concatenate(b).astype('f4'); k = np.clip(b.std(0) / a.std(0), 0.6, 1.6); C.log('couleurs', a.mean(0), b.mean(0), k)
    for t in dehors:
        q = S2[t].astype('f4'); s = b.mean(0) + (q - a.mean(0)) * k; h_ = np.clip((q.min(-1, keepdims=True) - 170) / 60, 0, 1); s = s * (1 - h_) + q * h_; m = M[t][..., None]; I[t] = np.clip(I[t] * m + s * (1 - m), 0, 255).astype('u1')
    # ---------- carreaux
    idx, corps, pos = [], [], 0; GP = np.pad(G, 1, mode='edge')
    for i, j in tous:
        if -2 <= i - 10 <= 1 and -2 <= j - 10 <= 1: idx.append([pos, 0]); continue # (la couronne : 16 km autour de Bellecour)
        z = coder(GP[j * PH:(j + 1) * PH + 3, i * PH:(i + 1) * PH + 3]); f = io.BytesIO(); Image.fromarray(I[(i, j)]).save(f, 'webp', quality=58, method=6)
        c = struct.pack('<I', len(z)) + z + f.getvalue(); corps.append(c); idx.append([pos, len(c)]); pos += len(c)
    J = json.dumps(dict(v=1, t=T, nx=NX, nz=NZ, x0=X0, z0=Z0, px=PX, ph=PH, lat0=C.LAT0, lon0=C.LON0, kx=C.KX, kz=C.KZ, idx=idx), separators=(',', ':')).encode()
    with open(f'{out}/alpes.pak', 'wb') as f: f.write(b'ALP1' + struct.pack('<I', len(J)) + J); [f.write(c) for c in corps]
    # ---------- tout le rectangle, de loin
    q = 8; R = np.zeros((NZ * PX // 4, NX * PX // 4, 3), 'u1')
    for (i, j), p in I.items(): R[j * PX // 4:(j + 1) * PX // 4, i * PX // 4:(i + 1) * PX // 4] = np.asarray(Image.fromarray(p).resize((PX // 4, PX // 4), Image.BOX))
    im = Image.fromarray(R).resize((4096, round(4096 * NZ / NX)), Image.LANCZOS); f = io.BytesIO(); im.save(f, 'webp', quality=72, method=6)
    Gm = 0.4 * ndimage.uniform_filter(G, q) + 0.6 * ndimage.maximum_filter(G, q); z = coder(np.where(Gm - G > 60, Gm, G)[::q, ::q]); open(f'{out}/alpes-loin.bin', 'wb').write(b'ALL1' + struct.pack('<I', len(z)) + z + f.getvalue())
    im.resize((1500, 900)).save(f'{out}/apercu.jpg', quality=85); g = np.clip(G[::2, ::2] / 4800 * 255, 0, 255).astype('u1'); Image.fromarray(g).resize((1500, 900)).save(f'{out}/relief.jpg', quality=85)
    i, j = int((157600 - X0) // T), int((-8400 - Z0) // T); Image.fromarray(np.hstack([I[(i - 1, j)], I[(i, j)], I[(i + 1, j)], I[(i + 2, j)]])).save(f'{out}/montblanc.jpg', quality=88)
    gx, gz = (157600 - X0) / 64, (-8400 - Z0) / 64; s = G[int(gz) - 40:int(gz) + 40, int(gx) - 40:int(gx) + 40]; stats = dict(montblanc=float(s.max()), fr=float(fr.mean()), dehors=len(dehors), taille={f_: os.path.getsize(f'{out}/{f_}') for f_ in os.listdir(out)})
    json.dump(stats, open(f'{out}/stats.json', 'w')); C.log(stats)
    if not 4700 < stats['montblanc'] < 4830: raise SystemExit('Mont Blanc introuvable')


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'sortie')
