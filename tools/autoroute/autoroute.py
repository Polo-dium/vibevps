#!/usr/bin/env python3
"""L'AUTOROUTE DE LYON À CHAMONIX (28/12/2026, Polo : « faire au moins l'autoroute pour pouvoir faire le trajet réel en
voiture ») : le vrai tracé (A42, A40 « des Titans », N205), son vrai profil, le relief et la photo de ses bords, les
arbres et les maisons qu'on voit de la route.

Tout vient de la Géoplateforme de l'IGN (Licence Ouverte 2.0) : BD TOPO, RGE ALTI, BD ORTHO. Lancé par
.github/workflows/autoroute.yml, publié sur `autoroute-data`, recopié dans client/public/autoroute/.

  python3 tools/autoroute/autoroute.py sortie/

Repère de Lyon (couronne.py) : x = est, z = sud, mètres depuis Bellecour, altitudes NGF. Sens : Lyon → Chamonix ;
d = décalage à DROITE de l'axe de notre chaussée ; l'autre chaussée est à gauche, à d = -o.
"""
import heapq, io, json, math, os, struct, sys, urllib.parse, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'couronne'))
import couronne as C

PAS, KM = 16, 64                        # un profil tous les 16 m, 64 par morceau (1 024 m)
DEMI = 200                              # demi-largeur du ruban de terrain
T = np.array([0, .05, .09, .13, .18, .24, .32, .42, .55, .74, 1.0]) # rangs du profil : d = ±demi × t
RUPT = 1.35                             # la photo est plus fine près de la route : d = demi × t^RUPT
IMG = (1024, 256)
DEPART, ARRIVEE = (45.7566, 4.8372), (45.9225, 6.8655)
COULOIR = [(45.7578, 4.832), (45.79, 4.87), (45.82, 4.95), (45.85, 5.06), (45.89, 5.17), (45.96, 5.27), (46.04, 5.31), (46.08, 5.42), (46.12, 5.52), (46.15, 5.61), (46.15, 5.70),
           (46.11, 5.83), (46.10, 5.94), (46.14, 6.08), (46.16, 6.22), (46.12, 6.32), (46.07, 6.41), (46.06, 6.58), (45.99, 6.64), (45.93, 6.66), (45.905, 6.72), (45.895, 6.80), (45.922, 6.865)]
# deux boucles d'échangeur (rayon 35 m, à 6 et 7 km) coupées par une courbe douce : on ne quitte plus l'autoroute à 40 km/h
RACCOURCIS = [((4131, -3282), (4378, -3207)), ((4570, -2952), (4871, -2902))]
VITE = {'Type autoroutier': 130, 'Route à 2 chaussées': 90, 'Bretelle': 60}


def par(f, L, n=8):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(f, L))


def wfs(couche, w, s, e, n, champs):
    R, d = [], 0
    while True:
        q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:' + couche, OUTPUTFORMAT='application/json', SRSNAME='CRS:84', COUNT=5000, STARTINDEX=d, SORTBY='cleabs', BBOX=f'{w},{s},{e},{n},CRS:84')
        F = json.loads(C.lire(C.WFS + '?' + urllib.parse.urlencode(q)))['features']
        R += [(f['properties']['cleabs'], f['geometry'], {k: f['properties'].get(k) for k in champs}) for f in F if f.get('geometry')]; d += len(F)
        if len(F) < 5000: return R


def cases(L, marge, c=0.05):
    """cases de c degrés touchées par une ligne (lat, lon) élargie de `marge` degrés"""
    K = set()
    for (a, b), (p, q) in zip(L[:-1], L[1:]):
        n = max(1, int(max(abs(p - a), abs(q - b)) / 0.01))
        for i in range(n + 1):
            la, lo = a + (p - a) * i / n, b + (q - b) * i / n
            for y in np.arange(la - marge, la + marge + 1e-9, 0.01):
                for x in np.arange(lo - marge * 1.4, lo + marge * 1.4 + 1e-9, 0.01): K.add((math.floor(y / c), math.floor(x / c)))
    return [(k[1] * c, k[0] * c, (k[1] + 1) * c, (k[0] + 1) * c) for k in sorted(K)]


def lignes(g):
    if g['type'] == 'LineString': return [g['coordinates']]
    if g['type'] == 'MultiLineString': return g['coordinates']
    return []


def jeu(c):
    a = np.array([[p[0], p[1], p[2] if len(p) > 2 else np.nan] for p in c], 'f8'); return np.stack([(a[:, 0] - C.LON0) * C.KX, (C.LAT0 - a[:, 1]) * C.KZ, a[:, 2]], 1)


# ---------- le tracé
def routes():
    Q = cases(COULOIR, 0.035); C.log('cases', len(Q)); vus = {}
    ch = ['nature', 'importance', 'position_par_rapport_au_sol', 'nombre_de_voies', 'largeur_de_chaussee', 'sens_de_circulation', 'cpx_numero', 'nom_1_droite', 'acces_vehicule_leger', 'vitesse_moyenne_vl', 'cpx_toponyme_route_nommee']
    for R in par(lambda b: wfs('troncon_de_route', *b, ch), Q):
        for k, g, p in R: vus[k] = (g, p)
    C.log('tronçons', len(vus)); S = []; global DESSUS
    DESSUS = [(jeu(l), p) for g, p in vus.values() if nombre(p['position_par_rapport_au_sol'], 0) > 0 and p['nature'] not in ('Sentier', 'Chemin', 'Escalier') for l in lignes(g)]
    for g, p in vus.values():
        if str(p['importance']) not in '1234' and p['nature'] not in VITE: continue
        for l in lignes(g): S.append((jeu(l), p))
    C.log('retenus', len(S), {n: sum(1 for _, p in S if p['nature'] == n) for n in VITE}); return S


def chemin(S):
    N, A, P = {}, {}, []
    def noeud(q):
        k = (round(q[0] * 2), round(q[1] * 2))
        if k not in N: N[k] = len(P); P.append(q[:2])
        return N[k]
    for i, (l, p) in enumerate(S):
        a, b = noeud(l[0]), noeud(l[-1]); L = float(np.hypot(*np.diff(l[:, :2], axis=0).T).sum()); v = VITE.get(p['nature'], {'1': 70, '2': 60, '3': 45}.get(str(p['importance']), 25)); num = p['cpx_numero'] or ''
        if any(t in num for t in ('A42', 'A40', 'N205')): v *= 1.15
        c = L / v; s = p['sens_de_circulation'] or ''
        if 'inverse' not in s: A.setdefault(a, []).append((b, c, i, 1))
        if 'direct' not in s: A.setdefault(b, []).append((a, c, i, -1))
    P = np.array(P); K = cKDTree(P); rel = lambda ll: K.query([(ll[1] - C.LON0) * C.KX, (C.LAT0 - ll[0]) * C.KZ])[1]
    a, b = rel(DEPART), rel(ARRIVEE); D, pred, q = {a: 0}, {}, [(0, a)]
    while q:
        d, n = heapq.heappop(q)
        if n == b: break
        if d > D[n]: continue
        for m, c, i, s in A.get(n, []):
            if d + c < D.get(m, 1e18): D[m] = d + c; pred[m] = (n, i, s); heapq.heappush(q, (d + c, m))
    if b not in pred: raise RuntimeError(f'pas de chemin ({len(D)} nœuds atteints)')
    R = []
    while b != a: n, i, s = pred[b]; R.append((i, s)); b = n
    return R[::-1]


def tracer(S, R):
    pts, att = [], []
    for i, s in R:
        l, p = S[i]; l = l if s > 0 else l[::-1]; pts.append(l if not pts else l[1:]); att += [i] * (len(l) if len(pts) == 1 else len(l) - 1)
    P = np.concatenate(pts); att = np.array(att); L = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]; ok = np.r_[True, np.diff(L) > 1e-3]; P, L, att = P[ok], L[ok], att[ok]
    C.log('longueur brute', round(L[-1] / 1000, 1), 'km')
    z = P[:, 2]; bon = np.isfinite(z) & (z > 100) & (z < 2500); z = np.interp(L, L[bon], z[bon])
    q = 4; n = int(L[-1] / q); s = np.arange(n) * q; X = np.stack([np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])], 1); y = np.interp(s, L, z); a = att[np.minimum(np.searchsorted(L, s, side='left'), len(L) - 1)]
    pr = [S[i][1] for i in range(len(S))]; rapide = np.array([pr[i]['nature'] in ('Type autoroutier', 'Route à 2 chaussées') for i in a]); k = ndimage.gaussian_filter1d(rapide.astype('f8'), 30)[:, None]
    f = lambda sig: np.stack([ndimage.gaussian_filter1d(X[:, c], sig / q, mode='nearest') for c in (0, 1)], 1)
    X = f(9) * (1 - k) + f(26) * k
    for A, B in RACCOURCIS:
        i, j = (int(np.argmin(np.hypot(*(X - np.array(p)).T))) for p in (A, B))
        if not (2 < i < j < len(X) - 3 and np.hypot(*(X[i] - A)) < 60 and np.hypot(*(X[j] - B)) < 60): C.log('raccourci introuvable', A, B); continue
        ta, tb = (v / np.hypot(*v) for v in (X[i] - X[i - 2], X[j + 2] - X[j])); D = np.hypot(*(X[j] - X[i])); m = max(8, int(D / q)); t = np.linspace(0, 1, m + 1)[:, None]
        N = (2 * t**3 - 3 * t**2 + 1) * X[i] + (t**3 - 2 * t**2 + t) * D * 1.1 * ta + (-2 * t**3 + 3 * t**2) * X[j] + (t**3 - t**2) * D * 1.1 * tb
        X = np.concatenate([X[:i], N, X[j + 1:]]); y = np.concatenate([y[:i], np.linspace(y[i], y[j], m + 1), y[j + 1:]]); a = np.concatenate([a[:i], np.full(m + 1, a[j + 3]), a[j + 1:]]); C.log('raccourci', i * q, j * q, round(D))
    # abscisses refaites sur la courbe lissée, profils tous les PAS mètres
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(X, axis=0).T))]; n = int(L[-1] / PAS); u = np.arange(n) * PAS; X = np.stack([np.interp(u, L, X[:, 0]), np.interp(u, L, X[:, 1])], 1); y = np.interp(u, L, y); a = a[np.minimum(np.searchsorted(L, u), len(a) - 1)]
    return X, y, a, pr


def nombre(v, d):
    try: return float(str(v).replace(',', '.'))
    except (TypeError, ValueError): return d


def lisser(v, sig): return ndimage.gaussian_filter1d(np.asarray(v, 'f8'), sig / PAS, mode='nearest')


def plages(m):
    e = np.diff(np.r_[0, m.astype(int), 0]); return list(zip(np.nonzero(e > 0)[0], np.nonzero(e < 0)[0]))


# ---------- images et relief le long de la route
def boite(x0, z0, x1, z1): N, W = C.ll(x0, z0); S_, E = C.ll(x1, z1); return f'{S_},{W},{N},{E}'


def grille(couche, x0, z0, x1, z1, m, fmt):
    w, h = max(2, int(round((x1 - x0) / m))), max(2, int(round((z1 - z0) / m)))
    b = C.lire(f'{C.WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:4326&BBOX={boite(x0, z0, x1, z1)}&WIDTH={w}&HEIGHT={h}&FORMAT={fmt}')
    if 'bil' in fmt:
        a = np.frombuffer(b, '<f4')
        if a.size != w * h: raise RuntimeError(b[:200])
        a = a.reshape(h, w).copy(); a[~((a > 50) & (a < 5000))] = np.nan; return a
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))


def prendre(a, x0, z0, x1, z1, x, z, ordre=1):
    h, w = a.shape[:2]; c = [(z - z0) / (z1 - z0) * h - 0.5, (x - x0) / (x1 - x0) * w - 0.5]
    if a.ndim == 2: return ndimage.map_coordinates(a, c, order=ordre, mode='nearest')
    return np.stack([ndimage.map_coordinates(a[..., k].astype('f4'), c, order=ordre, mode='nearest') for k in range(a.shape[2])], -1)


def boucher(a):
    t = np.isnan(a)
    if t.all(): return None
    return a[tuple(ndimage.distance_transform_edt(t, return_distances=False, return_indices=True))] if t.any() else a


def main(out):
    os.makedirs(out, exist_ok=True); S = routes(); R = chemin(S); X, z0, a, pr = tracer(S, R); n = len(X); C.log('profils', n, 'soit', round(n * PAS / 1000, 1), 'km')
    g = np.gradient(X, axis=0); g /= np.hypot(*g.T)[:, None]; dr = np.stack([-g[:, 1], g[:, 0]], 1) # à droite
    cap = np.unwrap(np.arctan2(g[:, 1], g[:, 0])); courb = np.abs(lisser(np.gradient(cap) / PAS, 24)); ray = 1 / np.maximum(courb, 1e-5)
    P = [pr[i] for i in a]; pos = np.array([int(nombre(p['position_par_rapport_au_sol'], 0)) for p in P]); num = [p['cpx_numero'] or '' for p in P]; nat = np.array([p['nature'] in ('Type autoroutier', 'Route à 2 chaussées') for p in P])
    voies = np.array([max(1, min(5, nombre(p['nombre_de_voies'], 2))) for p in P]); bret = np.array([p['nature'] == 'Bretelle' for p in P]); double = np.array(['Double' in (p['sens_de_circulation'] or '') for p in P])
    tun, pont = pos < 0, pos > 0
    for i, j in plages(~tun):
        if j - i < 4 and i > 0 and j < n: tun[i:j] = True
    for i, j in plages(tun):
        if j - i < 3: tun[i:j] = False
    # ---------- profil en long : BD TOPO au sol, corde entre les têtes des tunnels et des ponts, puis lissage
    y = lisser(z0, 40)
    for m in (tun, pont):
        for i, j in plages(m):
            p, q = max(0, i - 1), min(n - 1, j); u = np.arange(p, q + 1); t = (u - p) / max(1, q - p); s0 = (y[p] - y[max(0, p - 6)]) / 6; s1 = (y[min(n - 1, q + 6)] - y[q]) / 6; L = q - p; s0, s1 = np.clip(s0, -.06 * PAS, .06 * PAS), np.clip(s1, -.06 * PAS, .06 * PAS)
            y[p:q + 1] = (2 * t**3 - 3 * t**2 + 1) * y[p] + (t**3 - 2 * t**2 + t) * L * s0 + (-2 * t**3 + 3 * t**2) * y[q] + (t**3 - t**2) * L * s1
    y = lisser(y, 70); C.log('pente max', round(float(np.abs(np.gradient(y) / PAS).max() * 100), 1), '%', 'altitudes', round(y.min()), round(y.max()))
    # ---------- l'autre chaussée : à gauche, en sens inverse
    pris = set(a.tolist()); Q, Qd, Qz = [], [], []
    for i, (l, p) in enumerate(S):
        if i in pris or p['nature'] not in ('Type autoroutier', 'Route à 2 chaussées'): continue
        s = p['sens_de_circulation'] or ''; m = l if 'inverse' not in s else l[::-1]
        for u, v in zip(m[:-1], m[1:]):
            d = v[:2] - u[:2]; L = np.hypot(*d)
            if L < 0.5: continue
            for k in range(int(L // 8) + 1): Q.append(u[:2] + d * min(1, k * 8 / L)); Qd.append(d / L); Qz.append(u[2] + (v[2] - u[2]) * min(1, k * 8 / L))
    Q, Qd, Qz = np.array(Q), np.array(Qd), np.array(Qz); K = cKDTree(Q); o = np.full(n, np.nan); oy = np.full(n, np.nan)
    for i in np.nonzero(nat)[0]:
        for k in K.query_ball_point(X[i], 62):
            e = Q[k] - X[i]; lat = -(e @ dr[i]); lon = abs(e @ g[i])
            if lon < 9 and 6 < lat < 60 and Qd[k] @ g[i] < -0.85 and abs(Qz[k] - y[i]) < 14 and not (o[i] <= lat): o[i], oy[i] = lat, Qz[k] - y[i]
    vu = np.isfinite(o); C.log('autre chaussée vue sur', round(float(vu.mean()), 2)); dbl = nat & ~double
    for i, j in plages(~dbl):
        if j - i < 20 and i > 0 and j < n: dbl[i:j] = True
    for i, j in plages(dbl):
        if j - i < 20: dbl[i:j] = False
    o_ = np.interp(np.arange(n), np.nonzero(vu)[0], np.clip(o[vu], 11.5, 34)); oy_ = np.interp(np.arange(n), np.nonzero(vu)[0], np.clip(oy[vu], -4, 4)); o_[tun] = np.maximum(o_[tun], 17); oy_[tun | ndimage.binary_dilation(tun, iterations=5)] = 0
    v_ = np.clip(voies, 2, 4); v_ = lisser(ndimage.median_filter(np.where(dbl, v_, np.where(double, 2, np.maximum(1, voies))), 25), 60)
    ch = v_ * 3.5                                            # largeur des voies (les nôtres ; à double sens : les deux)
    dbl_ = lisser(dbl, 60); o_ = lisser(o_, 110); oy_ = lisser(oy_, 110) * dbl_; ec = o_ * dbl_
    droite = ch / 2 + 0.6 + 2.6 * dbl_                      # bord de plate-forme, à droite ; à gauche : l'autre chaussée comprise
    gauche = np.where(dbl_ > 0.02, ec + ch / 2 + 0.6 + 2.6 * dbl_, droite); gauche = np.maximum(gauche, droite)
    demi = lisser(np.minimum(DEMI, np.maximum(gauche + 14, 0.72 * ndimage.minimum_filter1d(np.minimum(ray, 3000), 15))), 60)
    # ---------- les routes qui passent par-dessus : [abscisse, angle avec la nôtre, largeur, hauteur du tablier]
    from shapely.geometry import LineString as Ligne; axe = Ligne(X); AU = []
    for l, p in DESSUS:
        if len(l) < 2 or np.hypot(*(l[-1, :2] - l[0, :2])) < 6: continue
        e = Ligne(l[:, :2]).intersection(axe)
        for pt_ in ([] if e.is_empty else [e] if e.geom_type == 'Point' else [w for w in getattr(e, 'geoms', []) if w.geom_type == 'Point']):
            i = int(np.argmin(np.hypot(X[:, 0] - pt_.x, X[:, 1] - pt_.y))); k_ = int(np.argmin(np.hypot(l[:, 0] - pt_.x, l[:, 1] - pt_.y))); k_ = min(max(k_, 1), len(l) - 1); v = l[k_, :2] - l[k_ - 1, :2]; v /= np.hypot(*v) or 1; si = float(v @ dr[i])
            if abs(si) < 0.4 or tun[i] or pont[i]: continue
            z_ = l[k_, 2]; h_ = z_ - y[i] if np.isfinite(z_) and 4 < z_ - y[i] < 40 else 7.0; AU.append([round(i * PAS + float((np.array([pt_.x, pt_.y]) - X[i]) @ g[i]), 1), round(math.atan2(si, float(v @ g[i])), 3), round(max(4.0, nombre(p['largeur_de_chaussee'], 5) + 2.4), 1), round(float(np.clip(h_, 5.9, 22)), 1)])
    AU.sort(); AU = [w for n_, w in enumerate(AU) if n_ == 0 or w[0] - AU[n_ - 1][0] > 7]; C.log('ponts par-dessus', len(AU))
    # ---------- morceau par morceau : relief, photo, arbres, maisons
    nk = math.ceil(n / KM); veg, bat = {}, {}
    pll = [C.ll(*X[min(n - 1, i)]) for i in range(0, n + 60, 60)]; Q = cases(pll, 0.006, 0.02); C.log('cases du bord', len(Q))
    for R_ in par(lambda b: wfs('zone_de_vegetation', *b, ['nature']), Q):
        for k, ge, p in R_: veg[k] = (ge, p['nature'] or '')
    for R_ in par(lambda b: wfs('batiment', *b, ['hauteur', 'usage_1', 'nature', 'construction_legere']), Q):
        for k, ge, p in R_:
            if not p.get('construction_legere'): bat[k] = (ge, p)
    C.log('végétation', len(veg), 'bâtiments', len(bat)); from shapely.strtree import STRtree; from shapely.geometry import box
    VG = [(C.en_jeu(ge), nt) for ge, nt in veg.values()]; VT = STRtree([v[0] for v in VG]); BG = [(C.en_jeu(ge), p) for ge, p in bat.values()]; BT = STRtree([v[0] for v in BG])
    RL = [(l, nombre(p['largeur_de_chaussee'], 5)) for l, p in S]; from shapely.geometry import LineString; RG = [LineString(l[:, :2]) for l, _ in RL]; RT = STRtree(RG)
    rng = np.random.default_rng(40); COUPE = np.zeros((n, 21), 'f4'); D = np.r_[-T[:0:-1], T]; mns_ok = [None]
    def morceau(k):
        i0, i1 = k * KM, min(n - 1, (k + 1) * KM); ii = np.arange(i0, i1 + 1); c = X[ii]; r = np.random.default_rng(1000 + k)
        x0, z0_, x1, z1 = c[:, 0].min() - 240, c[:, 1].min() - 240, c[:, 0].max() + 240, c[:, 1].max() + 240; B = (x0, z0_, x1, z1)
        alt = boucher(grille('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', *B, 4, 'image/x-bil;bits=32')); im = grille('ORTHOIMAGERY.ORTHOPHOTOS', *B, 1, 'image/jpeg')
        try: mns = grille('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS', *B, 2, 'image/x-bil;bits=32')
        except Exception: mns = None
        dd = D[None] * demi[ii][:, None]; px, pz = c[:, :1] + dr[ii][:, :1] * dd, c[:, 1:] + dr[ii][:, 1:] * dd
        H = prendre(ndimage.gaussian_filter(alt, 0.7), *B, px, pz) if alt is not None else np.repeat(y[ii][:, None], 21, 1)
        # photo déroulée
        W, Hh = IMG; u = (np.arange(W) + 0.5) / W * KM; t = ((np.arange(Hh) + 0.5) / Hh) * 2 - 1; ff = i0 + u; f = np.minimum(n - 1.001, ff); a0 = np.floor(f).astype(int); fr = (f - a0)[:, None]
        cx = X[a0] * (1 - fr) + X[a0 + 1] * fr; dx = dr[a0] * (1 - fr) + dr[a0 + 1] * fr; de = demi[a0] * (1 - fr[:, 0]) + demi[a0 + 1] * fr[:, 0]; dv = np.sign(t) * np.abs(t) ** RUPT
        qx, qz = cx[:, 0][None] + dx[:, 0][None] * de[None] * dv[:, None], cx[:, 1][None] + dx[:, 1][None] * de[None] * dv[:, None]
        img = np.clip(prendre(im, *B, qx, qz), 0, 255).astype('u1'); Image.fromarray(img).save(f'{out}/p{k:03d}.webp', quality=62, method=6)
        # arbres : là où la BD TOPO met du bois ou une haie, hauteur relevée si on l'a
        F = (x0 - 260, z0_ - 260, x1 + 260, z1 + 260); m = 2.0; w, h = int((F[2] - F[0]) / m), int((F[3] - F[1]) / m); ma = Image.new('L', (w, h)); q = ImageDraw.Draw(ma); pt = lambda co: [((p[0] - F[0]) / m, (p[1] - F[1]) / m) for p in co]; bx = box(*F)
        for v in VT.query(bx):
            ge, nt = VG[v]
            if nt in ('Vigne', 'Lande ligneuse', 'Verger'): continue
            for p in C.polys(ge):
                q.polygon(pt(p.exterior.coords), fill=2 if 'conif' in nt.lower() else 3 if 'mixte' in nt else 1)
                for i_ in p.interiors: q.polygon(pt(i_.coords), fill=0)
        for v in RT.query(bx): q.line(pt(RL[v][0]), fill=0, width=max(2, int((RL[v][1] + 5) / m)))
        for v in BT.query(bx):
            for p in C.polys(BG[v][0]): q.polygon(pt(p.exterior.coords), fill=0)
        ma = np.asarray(ma); kd = cKDTree(X[max(0, i0 - 40):i1 + 41]); b0 = max(0, i0 - 40); AR = []
        for pas, d0, d1 in ((8.5, 0, 48), (13, 48, 120), (22, 120, 440)):
            gx, gz = np.meshgrid(np.arange(F[0], F[2], pas), np.arange(F[1], F[3], pas)); p = np.stack([gx.ravel(), gz.ravel()], 1) + r.uniform(-.42, .42, (gx.size, 2)) * pas; dn, ix = kd.query(p, distance_upper_bound=d1 + 30); ok = np.isfinite(dn); p, ix = p[ok], ix[ok] + b0
            e = p - X[ix]; lon = (e * g[ix]).sum(1); lat = (e * dr[ix]).sum(1); ok = (ix >= i0) & (ix < i0 + KM) & (np.abs(lon) < PAS) & (np.abs(lat) >= d0) & (np.abs(lat) < d1) & ((lat > droite[ix] + 5) | (lat < -gauche[ix] - 5)); p, lon, lat, ix = p[ok], lon[ok], lat[ok], ix[ok]
            c_, l_ = ((p[:, 0] - F[0]) / m).astype(int).clip(0, w - 1), ((p[:, 1] - F[1]) / m).astype(int).clip(0, h - 1); v = ma[l_, c_]; ok = v > 0; ok &= ~(pont[ix] & (np.abs(lat) < gauche[ix] + 9)); p, lon, lat, ix, v = p[ok], lon[ok], lat[ok], ix[ok], v[ok]
            ht = r.uniform(8, 17, len(p))
            if mns is not None and alt is not None and len(p):
                hs = prendre(np.nan_to_num(mns, nan=-1e4), *B, p[:, 0], p[:, 1]) - prendre(alt, *B, p[:, 0], p[:, 1]); bon = (hs > 3) & (hs < 42) & (p[:, 0] > x0) & (p[:, 0] < x1) & (p[:, 1] > z0_) & (p[:, 1] < z1); ht = np.where(bon, hs, ht)
            con = (v == 2) | ((v == 3) & (r.random(len(p)) < .5)) | ((v == 1) & (r.random(len(p)) < np.clip((y[ix] - 500) / 700, .04, .55)))
            AR.append(np.stack([(ix - i0) * PAS + lon, lat, ht, con], 1))
        AR = np.concatenate(AR); AR = AR[np.argsort(np.abs(AR[:, 1]))]
        # maisons
        BA = []; cc = c[len(c) // 2]
        for v in BT.query(bx):
            ge, p = BG[v]; ce = ge.centroid; dn, ix = kd.query([ce.x, ce.y]); ix += b0
            if ix < i0 or ix >= i0 + KM or dn > 430: continue
            lat = (np.array([ce.x, ce.y]) - X[ix]) @ dr[ix]; us = 2 if p['usage_1'] in ('Industriel', 'Commercial et services', 'Agricole') or 'ndustriel' in (p['nature'] or '') else 1 if p['usage_1'] in ('Religieux',) or p['nature'] in ('Eglise', 'Chapelle', 'Église') else 0
            for q_ in C.polys(ge):
                for (mx, mz, L_, l_, an) in C.morceaux(q_):
                    if L_ * l_ < 25 or (-gauche[ix] - 4 - L_ / 2 < lat < droite[ix] + 4 + L_ / 2 and dn < 40): continue
                    he = nombre(p['hauteur'], 5) or 5; rvb = prendre(im, *B, np.array([mx]), np.array([mz]))[0] if x0 < mx < x1 and z0_ < mz < z1 else np.array([150, 105, 80])
                    BA.append((mx - cc[0], mz - cc[1], min(L_, 120), min(l_, 120), an % math.pi, min(he, 60), us, *rvb))
        if k % 10 == 0: C.log('morceau', k, '/', nk, len(AR), 'arbres', len(BA), 'corps de bâtiment', 'mns' if mns is not None else 'sans mns')
        return ii, H, AR, BA, cc
    M = par(morceau, range(nk), 6)
    for ii, H, *_ in M: COUPE[ii] = H
    # ---------- le sol épouse la route : plate-forme, talus, tranchées ; sous un pont le vrai fond, sur un tunnel la montagne
    dd = D[None] * demi[:, None]; dg, dd_ = -gauche[:, None], droite[:, None]; dehors = np.maximum(np.maximum(dg - dd, dd - dd_), 0); base = y[:, None] + np.where(dd < -droite[:, None], oy_[:, None], 0) - 0.35
    sol = np.where(dehors <= 0.01, base, np.clip(COUPE, base - 0.75 * dehors - 0.2, base + 1.9 * dehors + 0.2)); vide = np.minimum(COUPE, y[:, None] - np.where(dehors < 6, 1.6, 0)); toit = np.maximum(COUPE, y[:, None] + np.where(dehors < 5, 9.5, 0))
    kp = lisser(pont, 14)[:, None]; sol = np.where(tun[:, None], toit, np.where(pont[:, None], vide, sol)); fond = y - np.nanmin(np.where(np.abs(dd) < 25, COUPE, 1e9), 1)
    # ---------- écriture
    E = [struct.pack('<4sIfHH', b'AUT1', n, PAS, KM, 21), X.astype('<f4').tobytes(), y.astype('<f4').tobytes()]
    E += [np.round(v * 100).clip(-32768, 32767).astype('<i2').tobytes() for v in (ec, oy_, ch, droite, gauche, demi)]
    E.append((tun * 1 + pont * 2 + dbl * 4 + bret * 8).astype('u1').tobytes()); E.append(np.round((sol - y[:, None]) * 10).clip(-32768, 32767).astype('<i2').tobytes())
    with open(f'{out}/trace.bin', 'wb') as f: f.write(zlib.compress(b''.join(E), 9))
    E, ix = [], []; p = 0
    for ii, H, AR, BA, cc in M:
        A_ = np.zeros(len(AR), dtype=[('s', '<u2'), ('d', '<i2'), ('h', 'u1'), ('c', 'u1')])
        if len(AR): A_['s'] = np.round(AR[:, 0].clip(0, 1040) * 60); A_['d'] = np.round(AR[:, 1] * 60); A_['h'] = np.round(AR[:, 2].clip(0, 50) * 5); A_['c'] = AR[:, 3]
        B_ = np.zeros(len(BA), dtype=[('x', '<i2'), ('z', '<i2'), ('L', 'u1'), ('l', 'u1'), ('a', 'u1'), ('h', 'u1'), ('u', 'u1'), ('c', 'u1', 3)])
        for q_, b in enumerate(BA): B_[q_] = (round(b[0] * 10), round(b[1] * 10), round(b[2] * 2), round(b[3] * 2), int(b[4] / math.pi * 256) & 255, round(b[5] * 4), b[6], tuple(int(v) for v in np.clip(b[7:10], 0, 255)))
        z = zlib.compress(struct.pack('<IIff', len(A_), len(B_), *cc) + A_.tobytes() + B_.tobytes(), 9); E.append(z); ix.append([p, len(z)]); p += len(z)
    with open(f'{out}/decor.bin', 'wb') as f: f.write(b''.join(E))
    pl = lambda m, mn: [[int(i * PAS), int(j * PAS), round(float(fond[i:j].max())), round(float(X[(i + j) // 2][0])), round(float(X[(i + j) // 2][1])), num[(i + j) // 2]] for i, j in plages(m) if (j - i) * PAS >= mn]
    J = dict(v=1, n=n, pas=PAS, km=KM, morceaux=nk, decor=ix, tunnels=pl(tun, 32), ponts=pl(pont, 48), arbres=sum(len(m[2]) for m in M), batiments=sum(len(m[3]) for m in M), dessus=AU, rayonMin=round(float(ray[60:-60].min())), numeros=[[int(i * PAS), num[i]] for i in range(n) if i == 0 or num[i] != num[i - 1]])
    json.dump(J, open(f'{out}/index.json', 'w'), separators=(',', ':')); C.log('fini', J['arbres'], J['batiments'], 'tunnels', len(J['tunnels']), 'ponts', len(J['ponts']))
    # contrôle : un plan et un profil
    im = Image.new('RGB', (1800, 1100), 'white'); q = ImageDraw.Draw(im); x0, x1, a0, a1 = X[:, 0].min(), X[:, 0].max(), X[:, 1].min(), X[:, 1].max(); e = min(1760 / (x1 - x0), 680 / (a1 - a0)); q.line([(20 + (p[0] - x0) * e, 20 + (p[1] - a0) * e) for p in X[::4]], fill=(200, 40, 30), width=2)
    for i in range(0, n - 1, 4): u = 20 + i / n * 1760; q.line([(u, 1080 - y[i] / 4), (u, 1080 - COUPE[i][10] / 4)], fill=(60, 160, 60)); q.point((u, 1080 - y[i] / 4), fill=(200, 0, 0) if not tun[i] else (0, 0, 220))
    im.save(f'{out}/controle.png')


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'sortie')
