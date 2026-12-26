#!/usr/bin/env python3
"""LA COURONNE DE LYON (26/12/2026, Polo : « les jonctions de map sont un peu pauvres visuellement, notamment le
Rhône et la Saône qui s'arrêtent et reprennent ») : le vrai pays autour de la carte, au lieu d'une banlieue inventée.

Tout vient de la Géoplateforme de l'IGN (Licence Ouverte 2.0) : BD TOPO (bâtiments, eau, routes, bois), RGE ALTI
(relief) et BD ORTHO (photo aérienne). Lancé par .github/workflows/couronne.yml, publié sur `couronne-data`.

  python3 tools/couronne/couronne.py sortie/

Repère du jeu : x = est, z = sud, 1 unité = 1 m, origine Bellecour (lyonXZ, squares.js).
"""
import base64, io, json, math, os, struct, sys, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely import affinity
from shapely.geometry import Polygon, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

LAT0, LON0 = 45.7578, 4.8320
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132.0
PRES, LOIN = 8192, 16384            # demi-côtés (m) : bâti et photo nette ; relief, eau et photo floue
LYON = box(-3469.9, -3469.9, 3469.9, 3469.9)  # carré de la carte (`bound`) : il a déjà son eau
OSM = (45.7310, 4.8080, 45.7880, 4.8620)  # emprise déjà bâtie du jeu (fetch-osm) : S, O, N, E
WFS, WMS = 'https://data.geopf.fr/wfs/ows', 'https://data.geopf.fr/wms-r/wms'
T0 = time.time()


def log(*a): print(f'{time.time() - T0:5.0f}s', *a, flush=True)
def xz(lon, lat): return (lon - LON0) * KX, (LAT0 - lat) * KZ
def ll(x, z): return LAT0 - z / KZ, LON0 + x / KX


def lire(url, essais=6):
    for k in range(essais):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'lyon-arcade-couronne'}), timeout=240) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            log('  échec', k + 1, str(e)[:160]); time.sleep(4 * (k + 1))
    raise RuntimeError(url)


def wfs(couche, demi, champs, pas=4):
    """Toutes les entités d'un carré, case par case (les pages d'un WFS sans tri se recouvrent)."""
    vus = {}
    for i in range(pas):
        for j in range(pas):
            c = 2 * demi / pas; n, w = ll(-demi + i * c, -demi + j * c); s, e = ll(-demi + (i + 1) * c, -demi + (j + 1) * c); d = 0
            while True:
                q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:' + couche, OUTPUTFORMAT='application/json',
                         SRSNAME='CRS:84', COUNT=5000, STARTINDEX=d, SORTBY='cleabs', BBOX=f'{w},{s},{e},{n},CRS:84')
                F = json.loads(lire(WFS + '?' + urllib.parse.urlencode(q)))['features']
                for f in F:
                    if f.get('geometry'): vus[f['properties']['cleabs']] = (f['geometry'], {k: f['properties'].get(k) for k in champs})
                d += len(F)
                if len(F) < 5000: break
    log(couche, len(vus)); return list(vus.values())


def en_jeu(g):
    g = affinity.affine_transform(shape(g), [KX, 0, 0, -KZ, -LON0 * KX, LAT0 * KZ])
    return g if g.is_valid else make_valid(g)


def polys(g):
    if g.geom_type == 'Polygon': return [g]
    return [q for p in getattr(g, 'geoms', []) for q in polys(p)]


def wms(couche, demi, px, fmt, tuile=1024):
    n = math.ceil(px / tuile); out = None
    for j in range(n):
        for i in range(n):
            c = 2 * demi / n; N, W = ll(-demi + i * c, -demi + j * c); S, E = ll(-demi + (i + 1) * c, -demi + (j + 1) * c); t = px // n
            b = lire(f'{WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={t}&HEIGHT={t}&FORMAT={fmt}')
            if 'bil' in fmt:
                a = np.frombuffer(b, '<f4')
                if a.size != t * t: raise RuntimeError(b[:200])
                if not ((a > -500) & (a < 5000)).mean() > 0.5: a = np.frombuffer(b, '>f4')
                a = a.reshape(t, t)
            else: a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
            if out is None: out = np.zeros((px, px) + a.shape[2:], a.dtype)
            out[j * t:(j + 1) * t, i * t:(i + 1) * t] = a
    return out


def morceaux(p, prof=0):
    """Rectangles tournés qui couvrent une emprise (une aile après l'autre quand elle n'est pas rectangulaire)."""
    r = p.minimum_rotated_rectangle
    if r.geom_type != 'Polygon' or p.area < 12: return []
    c = list(r.exterior.coords); u = (c[1][0] - c[0][0], c[1][1] - c[0][1]); v = (c[2][0] - c[1][0], c[2][1] - c[1][1]); a, b = math.hypot(*u), math.hypot(*v)
    if b > a: u, v, a, b = v, u, b, a
    if b < 1.5: return []
    plein = p.area / r.area
    if (plein > 0.8 or prof >= 3 or p.area < 120) and a <= 250:
        k = math.sqrt(min(1, plein / 0.97)); m = r.centroid if plein > 0.8 else p.centroid
        return [(m.x, m.y, a * k, b * k, math.atan2(u[1], u[0]))]
    m, d, n = r.centroid, (u[0] / a, u[1] / a), (v[0] / b, v[1] / b); L = []
    for s in (-1, 1):
        q = [(m.x + d[0] * s * e + n[0] * f, m.y + d[1] * s * e + n[1] * f) for e, f in ((0, -b), (a, -b), (a, b), (0, b))]
        for w in polys(p.intersection(Polygon(q))): L += morceaux(w, prof + 1)
    return L


def main(out):
    os.makedirs(out, exist_ok=True); stats = {}
    # ---------- relief et niveau de l'eau
    alt = wms('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', LOIN, 2048, 'image/x-bil;bits=32')
    alt = np.where((alt > 50) & (alt < 2000), alt, np.nan); trou = np.isnan(alt)
    if trou.any(): alt = alt[tuple(ndimage.distance_transform_edt(trou, return_distances=False, return_indices=True))]
    log('relief', np.nanmin(alt), np.nanmax(alt))
    eau = [en_jeu(g) for g, p in wfs('surface_hydrographique', LOIN, ['nature', 'persistance'], 4) if (p['persistance'] or '') != 'Intermittent' and p['nature'] not in ('Réservoir-bassin', 'Réservoir-bassin d’orage')]
    eau = [q.simplify(1.5) for g in eau for q in polys(g)]
    carre = box(-LOIN, -LOIN, LOIN, LOIN)
    E = [q for q in polys(unary_union([p.buffer(0.6) for p in eau if p.area > 500])) if q.area > 9000]
    E = [q for p in E for q in polys(p.intersection(carre))]; E.sort(key=lambda p: -p.area)
    log('eau', len(E), [round(p.area / 1e6, 2) for p in E[:6]])
    N2, m2 = 4096, 2 * LOIN / 4096
    im = Image.new('L', (N2, N2)); dr = ImageDraw.Draw(im); pt = lambda c: [((x + LOIN) / m2, (z + LOIN) / m2) for x, z in c]
    for p in E:
        dr.polygon(pt(p.exterior.coords), fill=255)
        for r in p.interiors: dr.polygon(pt(r.coords), fill=0)
    M = np.asarray(im) > 0
    sd = (ndimage.distance_transform_edt(~M) - ndimage.distance_transform_edt(M)) * m2
    sd2 = (sd[::2, ::2] + sd[1::2, ::2] + sd[::2, 1::2] + sd[1::2, 1::2]) / 4
    Image.fromarray(np.clip(np.round(sd2 + 127.5), 0, 255).astype('u1')).save(f'{out}/eau.png', optimize=True)
    n = 321; pas = 2 * LOIN / (n - 1); c = (np.arange(n) * pas) / (2 * LOIN) * 2048 - 0.5
    J, I = np.meshgrid(c, c, indexing='ij'); R = ndimage.map_coordinates(ndimage.gaussian_filter(alt, 1.6), [J, I], order=1, mode='nearest')
    dedans = sd2 < -6; prox = ndimage.distance_transform_edt(~dedans, return_distances=False, return_indices=True)
    niv = ndimage.gaussian_filter(np.where(dedans, alt, 0)[tuple(prox)], 14); Nv = ndimage.map_coordinates(niv, [J, I], order=1, mode='nearest')
    b64 = lambda a: base64.b64encode(np.clip(np.round((a - 100) * 20), 0, 65535).astype('<u2').tobytes()).decode()
    simple = [[[round(v) for xy in list(r.coords)[:-1] for v in xy] for r in [q.exterior, *q.interiors]] for p in E for q in polys(p.buffer(10).simplify(4 if p.area < 3e5 else 7).difference(LYON)) if q.area > 60]
    # ---------- photo aérienne
    photo = wms('ORTHOIMAGERY.ORTHOPHOTOS', PRES, 8192, 'image/jpeg'); log('photo', photo.shape)
    Image.fromarray(photo).resize((3072, 3072), Image.LANCZOS).save(f'{out}/sol-pres.webp', quality=72, method=6)
    Image.fromarray(wms('ORTHOIMAGERY.ORTHOPHOTOS', LOIN, 2048, 'image/jpeg')).resize((1024, 1024), Image.LANCZOS).save(f'{out}/sol-loin.webp', quality=74, method=6)
    # ---------- bois (de quoi y planter des arbres)
    im = Image.new('L', (2048, 2048)); dr = ImageDraw.Draw(im); m = 2 * PRES / 2048
    for g, p in wfs('zone_de_vegetation', PRES, ['nature'], 4):
        v = 128 if p['nature'] in ('Haie', 'Lande ligneuse', 'Verger', 'Vigne') else 255
        if p['nature'] in ('Verger', 'Vigne', 'Lande ligneuse'): continue
        for q in polys(en_jeu(g)):
            dr.polygon([((x + PRES) / m, (z + PRES) / m) for x, z in q.exterior.coords], fill=v)
            for r in q.interiors: dr.polygon([((x + PRES) / m, (z + PRES) / m) for x, z in r.coords], fill=0)
    im.save(f'{out}/bois.png', optimize=True)
    # ---------- bâtiments hors de l'emprise du jeu
    s, w, nn, e = OSM; x0, z1 = xz(w, s); x1, z0 = xz(e, nn); L = []; nb = 0
    for g, p in wfs('batiment', PRES, ['hauteur', 'usage_1', 'nature', 'nombre_d_etages', 'construction_legere'], 8):
        if p['construction_legere'] in (True, 'true'): continue
        G = en_jeu(g); k = G.centroid
        if x0 <= k.x <= x1 and z0 <= k.y <= z1 or max(abs(k.x), abs(k.y)) > PRES - 40: continue
        h = p['hauteur'] or (p['nombre_d_etages'] or 2) * 3; u = p['usage_1'] or ''
        genre = 1 if 'Résidentiel' in u else 2 if u in ('Commercial et services', 'Industriel', 'Agricole') else 0
        nb += 1
        for q in polys(G):
            if q.area < 22: continue
            for mx, mz, a, b, an in morceaux(q):
                i, j = (mx + PRES) / 2, (mz + PRES) / 2; ii, jj = int(i), int(j); z_ = photo[max(0, jj - 1):jj + 2, max(0, ii - 1):ii + 2].reshape(-1, 3)
                if not len(z_): continue
                r = np.median(z_, axis=0); pente = 1 if q.area < 420 and h < 13 else 0
                L.append((mx, mz, a, b, an % math.pi, h, genre | pente << 2, r))
    log('bâtiments', nb, 'morceaux', len(L)); L.sort(key=lambda t: -t[2] * t[3] * t[5])
    with open(f'{out}/bati.bin', 'wb') as f:
        f.write(b'COU1' + struct.pack('<I', len(L)))
        for x, z, a, b, an, h, g, r in L:
            f.write(struct.pack('<hhBBBBBBBB', round(x * 2), round(z * 2), min(255, round(a)), min(255, max(3, round(b * 2))), int(an / math.pi * 256) & 255, min(255, max(5, round(h * 2))), g, *[int(v) for v in r]))
    # ---------- routes (marquées sur le sol, éclairées la nuit)
    V = []
    for g, p in wfs('troncon_de_route', PRES, ['importance', 'largeur_de_chaussee', 'nature', 'position_par_rapport_au_sol'], 6):
        imp = int(p['importance'] or 9)
        if imp > 5 or str(p['position_par_rapport_au_sol'] or '0').startswith('-'): continue
        l = en_jeu(g).simplify(2.5)
        for q in [l] if l.geom_type == 'LineString' else getattr(l, 'geoms', []):
            C = list(q.coords); mil = C[len(C) // 2]
            if x0 <= mil[0] <= x1 and z0 <= mil[1] <= z1: continue
            V.append([imp, round((p['largeur_de_chaussee'] or 5) * 2)] + [round(v) for c_ in C for v in c_[:2]])
    log('routes', len(V), sum(len(v) for v in V))
    json.dump(dict(v=1, pres=PRES, loin=LOIN, n=n, relief=b64(R), niveau=b64(Nv), eau=simple, routes=V, credit='IGN — BD TOPO, RGE ALTI, BD ORTHO (Licence Ouverte 2.0)'), open(f'{out}/couronne.json', 'w'), separators=(',', ':'))
    stats.update(batiments=nb, morceaux=len(L), routes=len(V), eau=len(simple), fichiers={f: os.path.getsize(f'{out}/{f}') for f in sorted(os.listdir(out))})
    json.dump(stats, open(f'{out}/stats.json', 'w'), indent=1, ensure_ascii=False); log(stats)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'sortie')
