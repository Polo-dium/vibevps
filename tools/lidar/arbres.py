#!/usr/bin/env python3
"""ARBRES RÉELS DE LYON d'après le LiDAR 2023 de la Métropole (17/12/2026,
« s'approcher du rendu de Google Earth, en plus net », Polo).

Lancé par .github/workflows/lidar.yml (les serveurs de la Métropole ne sont
pas joignables depuis la session de développement). Données ouvertes, Licence
Ouverte 2.0 — mention « Métropole de Lyon » (+ « CRAIG » pour le LiDAR) :
  - Modèle numérique de SURFACE 2023 (sol + bâti + végétation), 50 cm, COG ;
  - Modèle numérique de TERRAIN 2023 (sol nu), 50 cm, COG ;
  - (facultatif) orthophotographie INFRAROUGE 2023 : NDVI = végétation.

Hauteur de la végétation = MNS − MNT, sans les emprises des bâtiments OSM
(lyon-osm.json de la branche osm-data) ni ce qui n'est pas vert à
l'infrarouge quand on l'a. Cimes = maxima locaux du modèle lissé (fenêtre
qui grandit avec la hauteur), houppiers = bassins versants autour des
cimes → pour chaque arbre : position, hauteur, rayon de couronne.

Sorties (dossier passé en argument) :
  arbres.bin   'ARB1', uint32 n, puis n × [int16 x×5, int16 z×5, uint8
               h×4, uint8 r×10] (coordonnées JEU en mètres : x vers l'est,
               z vers le sud, origine Bellecour — même projection que
               tools/fetch-osm.mjs ; pas de 20 cm, hauteur au 1/4 de mètre,
               rayon au décimètre) ;
  canopee.png  couverture des houppiers (gris 0..255) au pas de 2 m sur
               l'emprise du jeu, avec canopee.json (origine, pas, taille) ;
  apercu-fourviere.png, stats.json : contrôle.

  python3 tools/lidar/arbres.py sortie/ [--osm lyon-osm.json] [--test]
"""
import io
import json
import math
import os
import struct
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
from scipy import ndimage as ndi

# --- Projection du jeu (tools/fetch-osm.mjs) ------------------------------------
LAT0, LON0 = 45.7578, 4.8320
M_PER_LON = 111320 * math.cos(math.radians(LAT0))
M_PER_LAT = 111132
BBOX = (45.7310, 4.8080, 45.7880, 4.8620)  # S, O, N, E (fetch-osm)
MARGE = 250  # m autour de la boîte
RES = 1.0  # m : pas de travail (cimes et houppiers)

DATASETS = {
    'mns': 'modele-numerique-de-surface-2023-de-la-metropole-de-lyon',
    'mnt': 'modele-numerique-de-terrain-2023-de-la-metropole-de-lyon',
}
IRC_QUERY = 'Orthophotographie infrarouge 5 cm Grand Lyon 2023'


def log(*a):
    print(*a, flush=True)


def jeu_vers_lonlat(x, z):
    return LON0 + np.asarray(x) / M_PER_LON, LAT0 - np.asarray(z) / M_PER_LAT


def lonlat_vers_jeu(lon, lat):
    return (np.asarray(lon) - LON0) * M_PER_LON, (LAT0 - np.asarray(lat)) * M_PER_LAT


# --- Téléchargement --------------------------------------------------------------
def api(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'lyon-arcade-lidar'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def ressource_cog(slug):
    """URL du fichier raster d'un jeu data.gouv.fr (le plus gros .tif / COG)."""
    d = api(f'https://www.data.gouv.fr/api/1/datasets/{slug}/')
    res = d.get('resources', [])
    log(f'  {slug} : {len(res)} ressource(s)')
    for r in res:
        log(f"    - {r.get('title')} | {r.get('format')} | {r.get('filesize')} | {r.get('url')}")
    def score(r):
        t = f"{r.get('title', '')} {r.get('format', '')} {r.get('url', '')}".lower()
        s = 0
        if 'cog' in t or '.tif' in t or 'tiff' in t:
            s += 10
        if 'zip' in t or 'asc' in t or 'ecw' in t or 'laz' in t:
            s -= 20
        return s + math.log10((r.get('filesize') or 1) + 1)
    res = sorted(res, key=score, reverse=True)
    return res[0]['url'] if res else None


def chercher_irc():
    d = api('https://www.data.gouv.fr/api/1/datasets/?q=' + urllib.parse.quote(IRC_QUERY) + '&page_size=10')
    for ds in d.get('data', []):
        titre = ds.get('title', '').lower()
        if 'infrarouge' in titre and '2023' in titre and ('lyon' in titre or 'grand lyon' in titre):
            log(f"  infrarouge : {ds.get('title')} ({ds.get('slug')})")
            return ressource_cog(ds['slug'])
    return None


def lire_fenetre(url, l93_box, res, resampling='average', bands=None):
    """Lit la fenêtre (xmin, ymin, xmax, ymax en Lambert-93) au pas `res`, par
    lectures partielles du COG (/vsicurl/) ; sinon télécharge tout le fichier."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    xmin, ymin, xmax, ymax = l93_box
    W, H = int(round((xmax - xmin) / res)), int(round((ymax - ymin) / res))
    env = dict(GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='3', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
               CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif,.tiff,', GDAL_HTTP_UNSAFESSL='NO', VSI_CACHE='TRUE')

    def lire(src_path):
        with rasterio.Env(**env):
            with rasterio.open(src_path) as src:
                log(f'    {src.width}×{src.height}, {src.count} bande(s), {src.crs}, pas {src.res}, '
                    f'aperçus {src.overviews(1)}')
                if src.crs and src.crs.to_epsg() not in (2154, None):
                    log(f'    ⚠ projection {src.crs} (attendu Lambert-93)')
                win = from_bounds(xmin, ymin, xmax, ymax, src.transform)
                idx = bands or list(range(1, src.count + 1))[:1]
                a = src.read(idx, window=win, out_shape=(len(idx), H, W), boundless=True,
                             fill_value=src.nodata if src.nodata is not None else 0,
                             resampling=getattr(Resampling, resampling))
                nod = src.nodata
        a = a.astype(np.float32)
        if nod is not None:
            a[a == nod] = np.nan
        return a if bands else a[0]

    t0 = time.time()
    try:
        a = lire('/vsicurl/' + url)
        log(f'    lu par plages en {time.time() - t0:.0f} s')
        return a
    except Exception as e:  # serveur sans lectures partielles : on télécharge
        log(f'    lecture partielle impossible ({e}) : téléchargement complet')
    chemin = '/tmp/lidar-source.tif'
    os.system(f"curl -L --fail --retry 5 -o {chemin} '{url}'")
    try:
        return lire(chemin)
    finally:
        os.remove(chemin)


# --- Détection ------------------------------------------------------------------
def masque_batiments(osm, l93_box, res, transformer_ll_l93):
    """Emprises OSM (coordonnées jeu, échelle `scale` du fichier) → masque."""
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    xmin, ymin, xmax, ymax = l93_box
    W, H = int(round((xmax - xmin) / res)), int(round((ymax - ymin) / res))
    k = 1 / (osm.get('scale') or 0.5)
    formes = []
    for b in osm.get('buildings', []):
        p = np.asarray(b['p'], dtype=np.float64).reshape(-1, 2) * k
        if len(p) < 3:
            continue
        lon, lat = jeu_vers_lonlat(p[:, 0], p[:, 1])
        X, Y = transformer_ll_l93.transform(lon, lat)
        formes.append(({'type': 'Polygon', 'coordinates': [list(zip(X.tolist(), Y.tolist()))]}, 1))
    if not formes:
        return np.zeros((H, W), bool)
    m = rasterize(formes, out_shape=(H, W), transform=from_origin(xmin, ymax, res, res), fill=0, dtype='uint8')
    return ndi.binary_dilation(m > 0, iterations=1)


def detecter(chm, veg, res):
    """chm : hauteur de végétation (m), veg : masque où un arbre peut être.
    Renvoie (lignes, colonnes, hauteurs, rayons) des cimes."""
    from skimage.segmentation import watershed
    h = np.where(veg, chm, 0).astype(np.float32)
    hs = ndi.gaussian_filter(h, 1.0 / res)
    # maxima locaux : fenêtre de 5 m, puis tri par hauteur et suppression
    # des cimes trop proches d'une plus haute (rayon qui grandit avec h)
    mx = ndi.maximum_filter(hs, size=max(3, int(round(5 / res))) | 1)
    cand = np.argwhere((hs == mx) & (hs >= 3.0) & veg)
    hc = hs[cand[:, 0], cand[:, 1]]
    ordre = np.argsort(-hc)
    cand, hc = cand[ordre], hc[ordre]
    G = 8.0 / res
    grille = {}
    garde = []
    for (r, c), hh in zip(cand, hc):
        rad = max(2.0, 0.16 * hh + 1.0) / res
        gr, gc = int(r // G), int(c // G)
        ok = True
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                for (r2, c2) in grille.get((gr + dr, gc + dc), ()):
                    if (r - r2) ** 2 + (c - c2) ** 2 < rad * rad:
                        ok = False
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            grille.setdefault((gr, gc), []).append((r, c))
            garde.append((r, c, hh))
    if not garde:
        return np.zeros(0, int), np.zeros(0, int), np.zeros(0), np.zeros(0)
    g = np.array(garde)
    rr, cc, hh = g[:, 0].astype(int), g[:, 1].astype(int), g[:, 2]
    # houppiers : bassins versants du modèle inversé, limités à la
    # végétation de plus de 2 m
    marques = np.zeros(h.shape, np.int32)
    marques[rr, cc] = np.arange(1, len(rr) + 1)
    lab = watershed(-hs, marques, mask=veg & (hs > 2.0))
    aire = np.bincount(lab.ravel(), minlength=len(rr) + 1)[1:] * res * res
    rayon = np.sqrt(aire / math.pi)
    rayon = np.clip(np.minimum(rayon, 0.45 * hh + 1.5), 1.2, 12.0)
    return rr, cc, hh, rayon


def ecrire_bin(chemin, x, z, h, r):
    n = len(x)
    with open(chemin, 'wb') as f:
        f.write(b'ARB1')
        f.write(struct.pack('<I', n))
        rec = np.zeros(n, dtype=[('x', '<i2'), ('z', '<i2'), ('h', 'u1'), ('r', 'u1')])
        rec['x'] = np.clip(np.round(x * 5), -32767, 32767)
        rec['z'] = np.clip(np.round(z * 5), -32767, 32767)
        rec['h'] = np.clip(np.round(h * 4), 0, 255)
        rec['r'] = np.clip(np.round(r * 10), 0, 255)
        f.write(rec.tobytes())


def lire_bin(chemin):
    with open(chemin, 'rb') as f:
        assert f.read(4) == b'ARB1'
        (n,) = struct.unpack('<I', f.read(4))
        rec = np.frombuffer(f.read(), dtype=[('x', '<i2'), ('z', '<i2'), ('h', 'u1'), ('r', 'u1')], count=n)
    return rec['x'] / 5, rec['z'] / 5, rec['h'] / 4, rec['r'] / 10


def png_gris(chemin, a):
    from PIL import Image
    Image.fromarray(a.astype(np.uint8), 'L').save(chemin)


def apercu(chemin, chm, rr, cc, box_px):
    """Image de contrôle : hauteur de végétation + cimes en rouge."""
    from PIL import Image, ImageDraw
    r0, c0, r1, c1 = box_px
    sub = np.nan_to_num(chm[r0:r1, c0:c1])
    g = np.clip(sub / 30 * 255, 0, 255).astype(np.uint8)
    im = Image.fromarray(np.stack([g, g, g], -1), 'RGB')
    d = ImageDraw.Draw(im)
    for r, c in zip(rr, cc):
        if r0 <= r < r1 and c0 <= c < c1:
            d.point((c - c0, r - r0), fill=(255, 40, 40))
    im.save(chemin)


# --- Programme --------------------------------------------------------------------
def principal(sortie, osm_chemin=None, test=False):
    os.makedirs(sortie, exist_ok=True)
    t0 = time.time()
    stats = {'date': time.strftime('%Y-%m-%d'), 'source': 'LiDAR 2023 Métropole de Lyon / CRAIG (Licence Ouverte 2.0)'}
    if test:
        # données inventées : un sol en pente, un bois, un immeuble
        H, W = 600, 800
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        mnt = 170 + xx * 0.2
        rng = np.random.default_rng(1)
        veg = np.zeros((H, W), np.float32)
        for _ in range(300):
            cy, cx, hh, rr_ = rng.uniform(0, H), rng.uniform(0, 500), rng.uniform(6, 25), rng.uniform(2, 6)
            veg = np.maximum(veg, hh * np.clip(1 - ((yy - cy) ** 2 + (xx - cx) ** 2) / rr_ ** 2, 0, 1) ** 0.5)
        mns = mnt + veg
        mns[100:200, 600:700] = mnt[100:200, 600:700] + 18  # immeuble
        bati = np.zeros((H, W), bool)
        bati[99:201, 599:701] = True
        l93_box = (842000.0, 6518000.0, 842000.0 + W, 6518000.0 + H)
        x0, z0 = 0.0, 0.0
        def pix_vers_jeu(r, c):
            return x0 + c * RES, z0 + r * RES
        irc = None
    else:
        from pyproj import Transformer
        ll_l93 = Transformer.from_crs('EPSG:4326', 'EPSG:2154', always_xy=True)
        l93_ll = Transformer.from_crs('EPSG:2154', 'EPSG:4326', always_xy=True)
        S, O, N, E = BBOX
        X, Y = ll_l93.transform([O, E, O, E], [S, S, N, N])
        l93_box = (math.floor(min(X) - MARGE), math.floor(min(Y) - MARGE), math.ceil(max(X) + MARGE), math.ceil(max(Y) + MARGE))
        stats['l93'] = l93_box
        log('Fenêtre Lambert-93 :', l93_box)
        urls = {k: ressource_cog(v) for k, v in DATASETS.items()}
        log('MNS…')
        mns = lire_fenetre(urls['mns'], l93_box, RES, 'max')
        log('MNT…')
        mnt = lire_fenetre(urls['mnt'], l93_box, RES, 'average')
        H, W = mns.shape
        osm = json.load(open(osm_chemin)) if osm_chemin else {}
        log('Emprises des bâtiments…')
        bati = masque_batiments(osm, l93_box, RES, ll_l93)
        irc = None
        try:
            u = chercher_irc()
            if u:
                log('Infrarouge…')
                irc = lire_fenetre(u, l93_box, RES, 'average', bands=[1, 2, 3])
        except Exception as e:
            log('  infrarouge indisponible :', e)
        xmin, ymin, xmax, ymax = l93_box
        def pix_vers_jeu(r, c):
            X = xmin + (np.asarray(c) + 0.5) * RES
            Y = ymax - (np.asarray(r) + 0.5) * RES
            lon, lat = l93_ll.transform(X, Y)
            return lonlat_vers_jeu(lon, lat)

    chm = np.nan_to_num(mns - mnt, nan=0.0)
    chm[(chm < 0) | (chm > 60)] = 0
    veg = (chm > 1.5) & ~bati
    if irc is not None:
        # IRC : bande 1 = proche infrarouge, 2 = rouge, 3 = vert
        nir, red = irc[0], irc[1]
        ndvi = (nir - red) / np.maximum(nir + red, 1)
        vert = ndi.binary_dilation(ndi.gaussian_filter(ndvi, 1) > 0.18, iterations=1)
        stats['ndvi_vert'] = float(vert.mean())
        # garde-fou : ordre des bandes inattendu → l'image est inutilisable
        part = float((vert & veg).sum() / max(1, veg.sum()))
        stats['ndvi_part_veg'] = part
        if 0.15 < part < 0.97:
            veg &= vert
            stats['infrarouge'] = True
        else:
            log(f'  infrarouge écarté (part verte de la végétation {part:.2f})')
            irc = None
    if irc is None:
        # sans infrarouge : un toit plat a une surface lisse, un houppier non
        rug = ndi.generic_filter(chm, np.std, size=3) if test else ndi.uniform_filter(chm * chm, 3) - ndi.uniform_filter(chm, 3) ** 2
        veg &= np.sqrt(np.maximum(rug, 0)) > 0.25
        stats['infrarouge'] = False
    veg = ndi.binary_opening(veg, iterations=1)
    log(f'Végétation : {veg.mean() * 100:.1f} % de la fenêtre')

    log('Cimes et houppiers…')
    rr, cc, hh, rayon = detecter(chm, veg, RES)
    x, z = pix_vers_jeu(rr, cc)
    x, z = np.asarray(x), np.asarray(z)
    stats.update(arbres=int(len(x)), hauteur_mediane=float(np.median(hh)) if len(hh) else 0,
                 rayon_median=float(np.median(rayon)) if len(rayon) else 0,
                 hauteurs={f'{a}-{b}': int(((hh >= a) & (hh < b)).sum()) for a, b in [(3, 6), (6, 10), (10, 15), (15, 20), (20, 30), (30, 99)]})
    log(f'{len(x)} arbres, hauteur médiane {stats["hauteur_mediane"]:.1f} m, rayon médian {stats["rayon_median"]:.1f} m')
    ecrire_bin(os.path.join(sortie, 'arbres.bin'), x, z, hh, rayon)

    # couverture des houppiers au pas de 2 m, dans le repère du JEU (nord en
    # haut : z croissant vers le bas) — ré-échantillonnée depuis la fenêtre
    if test:
        cov = ndi.zoom((veg & (chm > 2)).astype(np.float32), 0.5, order=1)
        cj = {'x0': 0, 'z0': 0, 'pas': 2.0, 'w': cov.shape[1], 'h': cov.shape[0]}
    else:
        gx0, gz0 = lonlat_vers_jeu(BBOX[1], BBOX[2])
        gx1, gz1 = lonlat_vers_jeu(BBOX[3], BBOX[0])
        pas = 2.0
        Wc, Hc = int((gx1 - gx0) / pas), int((gz1 - gz0) / pas)
        zz, xx_ = np.mgrid[0:Hc, 0:Wc]
        lon, lat = jeu_vers_lonlat(gx0 + (xx_ + 0.5) * pas, gz0 + (zz + 0.5) * pas)
        X, Y = ll_l93.transform(lon, lat)
        cs, rs = (X - xmin) / RES - 0.5, (ymax - Y) / RES - 0.5
        haut = ndi.uniform_filter((veg & (chm > 2)).astype(np.float32), 2)
        cov = ndi.map_coordinates(haut, [rs, cs], order=1, mode='constant')
        cj = {'x0': float(gx0), 'z0': float(gz0), 'pas': pas, 'w': Wc, 'h': Hc}
    png_gris(os.path.join(sortie, 'canopee.png'), np.clip(cov * 255, 0, 255))
    json.dump(cj, open(os.path.join(sortie, 'canopee.json'), 'w'))

    # aperçu de Fourvière (balmes sous la basilique), ~900 m de côté
    if test:
        box = (0, 0, H, W)
    else:
        from pyproj import Transformer as T2
        cx, cy = T2.from_crs('EPSG:4326', 'EPSG:2154', always_xy=True).transform(4.8215, 45.7622)
        c0, r0 = int((cx - xmin) / RES) - 450, int((ymax - cy) / RES) - 450
        box = (max(0, r0), max(0, c0), min(H, r0 + 900), min(W, c0 + 900))
    apercu(os.path.join(sortie, 'apercu-fourviere.png'), chm, rr, cc, box)
    stats['secondes'] = round(time.time() - t0)
    json.dump(stats, open(os.path.join(sortie, 'stats.json'), 'w'), indent=1, ensure_ascii=False)
    log(json.dumps(stats, ensure_ascii=False))
    return stats


if __name__ == '__main__':
    import urllib.parse  # noqa: F401 (chercher_irc)
    args = sys.argv[1:]
    out = next((a for a in args if not a.startswith('--')), 'out')
    osm = None
    if '--osm' in args:
        osm = args[args.index('--osm') + 1]
        out = next((a for a in args if not a.startswith('--') and a != osm), 'out')
    principal(out, osm, '--test' in args)
