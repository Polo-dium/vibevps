#!/usr/bin/env python3
"""COULEURS DES TOITS DE LYON (18/12/2026, suite des vrais toits, « go » de
Polo) — d'après l'ORTHOPHOTOGRAPHIE 2023 de la Métropole de Lyon (Licence
Ouverte 2.0, « Métropole de Lyon ») : une seule dalle de 44 Go à 5 cm en
CC46 (EPSG:3946), lue PAR PLAGES (/vsicurl/) dans ses aperçus, à 0,8 m, sur
l'emprise du jeu seulement — jamais téléchargée en entier.

Pour chaque immeuble OSM : pixels de son emprise (rétrécie de 0,8 m : les
murs et la rue au pied ne comptent pas), ombres et reflets écartés (on garde
les luminances entre les quantiles 25 et 85), végétation qui déborde écartée
sauf toit végétalisé (vert majoritaire) → MÉDIANE RGB. L'orthophoto n'est pas
une « vraie ortho » : un toit haut est décalé vers l'extérieur de la prise de
vue. On cherche donc, par immeuble, le décalage (±6,4 m, pas de 0,8 m) qui
pose le mieux le contour sur les arêtes de l'image, puis on le lisse par
cases de 250 m (décalage par mètre de hauteur : il est radial et
proportionnel à la hauteur) avant de relever la couleur.

Sortie : couleurs-toits.json [[indice OSM, r, g, b, pixels], …] (sRGB 0-255),
apercus-ortho/*.jpg (contours sur l'image, contrôle), couleurs-stats.json.
Lancé par .github/workflows/toits.yml.

  python3 tools/lidar/toits-couleurs.py dossier/ --osm lyon-osm.json
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
from pyproj import Transformer

LAT0, LON0 = 45.7578, 4.8320
M_PER_LON = 111320 * math.cos(math.radians(LAT0))
M_PER_LAT = 111132
SLUG = 'orthophotographie-2023-de-la-metropole-de-lyon'
URL_CONNUE = ('https://data.grandlyon.com/files/grandlyon/imagerie/ortho2023/ortho/tiff/'
              'Vue_ensemble_5cm_CC46/Ortho2023_Dalle_unique_5cm_CC46.tiff')
RES = 0.8          # m par pixel (aperçu ×16 de la dalle à 5 cm : un toit de 6 m = 7 px)
MARGE = 60.0       # m autour de l'emprise des immeubles
CHERCHE = 8        # décalage cherché : ±8 px = ±6,4 m
CASE = 250.0       # lissage du décalage par mètre de hauteur

# zones de contrôle (coordonnées JEU : x est, z sud), demi-côté 110 m
APERCUS = {
    'cordeliers': (230, -620), 'bellecour': (0, 0), 'vieux-lyon': (-330, -180),
    'croix-rousse': (180, -1750), 'part-dieu': (1500, -420), 'guillotiere': (900, 500),
}


def log(*a):
    print(*a, flush=True)


def url_ortho():
    try:
        req = urllib.request.Request(f'https://www.data.gouv.fr/api/1/datasets/{SLUG}/',
                                     headers={'User-Agent': 'lyon-arcade-toits'})
        d = json.loads(urllib.request.urlopen(req, timeout=60).read())
        for r in d.get('resources', []):
            u = r.get('url') or ''
            log('  ressource :', r.get('title'), '|', u)
            if u.lower().endswith(('.tif', '.tiff')):
                return u
    except Exception as e:  # noqa: BLE001
        log('  API data.gouv.fr :', e)
    return URL_CONNUE


WMS = ['https://imagerie.data.grandlyon.com/geoserver/grandlyon/ows',
       'https://data.grandlyon.com/geoserver/metropole-de-lyon/ows',
       'https://download.data.grandlyon.com/wms/grandlyon']


def lire_ortho_wms(xmin, ymin, xmax, ymax, W, H, t0):
    """Même image par le WMS de la Métropole (le serveur rend lui-même les
    aperçus : une quinzaine de requêtes de 2 048 px au lieu de milliers de
    lectures par plages de la dalle de 44 Go, beaucoup trop lentes)."""
    import io
    import re
    from PIL import Image
    for base in WMS:
        try:
            req = urllib.request.Request(base + '?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.3.0',
                                         headers={'User-Agent': 'lyon-arcade-toits'})
            caps = urllib.request.urlopen(req, timeout=120).read().decode('utf8', 'replace')
        except Exception as e:  # noqa: BLE001
            log('  WMS', base, ':', e)
            continue
        noms = re.findall(r'<Name>([^<]+)</Name>', caps)
        cands = [n for n in noms if 'ortho' in n.lower() and '2023' in n and 'infra' not in n.lower()
                 and 'ir' != n.lower()[-2:] and 'dalle' not in n.lower() and 'tif500m' not in n.lower()]
        log('  WMS', base, ':', len(noms), 'couches, candidates', cands[:8])
        if not cands:
            continue
        couche = sorted(cands, key=len)[0]
        img = np.zeros((H, W, 3), np.uint8)
        T = 2048
        for r0 in range(0, H, T):
            for c0 in range(0, W, T):
                r1, c1 = min(H, r0 + T), min(W, c0 + T)
                bb = (xmin + c0 * RES, ymax - r1 * RES, xmin + c1 * RES, ymax - r0 * RES)
                q = urllib.parse.urlencode({
                    'SERVICE': 'WMS', 'VERSION': '1.3.0', 'REQUEST': 'GetMap', 'LAYERS': couche, 'STYLES': '',
                    'CRS': 'EPSG:3946', 'BBOX': ','.join(f'{v:.2f}' for v in bb), 'WIDTH': c1 - c0,
                    'HEIGHT': r1 - r0, 'FORMAT': 'image/jpeg'})
                t1 = time.time()
                for essai in range(4):
                    try:
                        brut = urllib.request.urlopen(urllib.request.Request(
                            base + '?' + q, headers={'User-Agent': 'lyon-arcade-toits'}), timeout=300).read()
                        im = Image.open(io.BytesIO(brut)).convert('RGB')
                        break
                    except Exception as e:  # noqa: BLE001
                        log('    échec', essai + 1, str(e)[:120], brut[:200] if 'brut' in dir() else '')
                        time.sleep(5 * (essai + 1))
                else:
                    raise RuntimeError('WMS : tuile refusée')
                img[r0:r1, c0:c1] = np.asarray(im)[:r1 - r0, :c1 - c0]
                log(f'    tuile {r0},{c0} en {time.time() - t1:.0f} s')
        log(f'  WMS {couche} lu en {time.time() - t0:.0f} s')
        return img
    raise RuntimeError('aucun WMS de l\'orthophoto 2023')


def lire_ortho(xmin, ymin, xmax, ymax, W, H, t0):
    import rasterio
    from rasterio.windows import from_bounds
    from rasterio.enums import Resampling
    url = url_ortho()
    env = dict(GDAL_HTTP_MAX_RETRY='6', GDAL_HTTP_RETRY_DELAY='4', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
               CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif,.tiff,', VSI_CACHE='TRUE', GDAL_CACHEMAX=512,
               GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES', GDAL_HTTP_MULTIPLEX='YES', GDAL_HTTP_VERSION='2',
               CPL_VSIL_CURL_CHUNK_SIZE='1048576', GDAL_NUM_THREADS='ALL_CPUS')
    with rasterio.Env(**env):
        with rasterio.open('/vsicurl/' + url) as src:
            ov = src.overviews(1)
            log(f'  {src.width}×{src.height}, {src.count} bandes, {src.crs}, pas {src.res}, aperçus {ov}, '
                f'blocs {src.block_shapes[:1]}, compression {src.compression}')
            # jamais de lecture plein format de 44 Go : il faut un aperçu proche de RES
            if not ov or src.res[0] * max(ov) < RES * 0.5:
                raise SystemExit('pas d\'aperçus utilisables : abandon (on ne télécharge pas 44 Go)')
            # par bandes de 600 lignes, chronométrées : au-delà de 45 min
            # prévues on s'arrête (le reste du pipeline garde ses couleurs
            # inventées)
            img = np.zeros((H, W, 3), np.uint8)
            BANDE = 600
            for r0 in range(0, H, BANDE):
                r1 = min(H, r0 + BANDE)
                yb0, yb1 = ymax - r1 * RES, ymax - r0 * RES
                win = from_bounds(xmin, yb0, xmax, yb1, src.transform)
                t1 = time.time()
                a = src.read([1, 2, 3], window=win, out_shape=(3, r1 - r0, W), boundless=True, fill_value=0,
                             resampling=Resampling.average)
                img[r0:r1] = np.transpose(a, (1, 2, 0))
                ecoule = time.time() - t0
                prevu = ecoule / (r1 / H)
                log(f'  lignes {r0}-{r1} / {H} en {time.time() - t1:.0f} s (prévu en tout {prevu / 60:.0f} min)')
                if prevu > 45 * 60 and r1 < H:
                    raise SystemExit('lecture trop lente : abandon')
    log(f'  lu en {time.time() - t0:.0f} s')
    return img



def principal(dossier, osm_chemin):
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    from PIL import Image, ImageDraw
    from scipy import ndimage

    t0 = time.time()
    os.makedirs(dossier, exist_ok=True)
    osm = json.load(open(osm_chemin))
    k = 1 / (osm.get('scale') or 1)
    B = osm['buildings']
    vers = Transformer.from_crs('EPSG:4326', 'EPSG:3946', always_xy=True)

    def jeu_vers_cc46(x, z):
        lon = LON0 + np.asarray(x) / M_PER_LON
        lat = LAT0 - np.asarray(z) / M_PER_LAT
        return vers.transform(lon, lat)

    # emprise des immeubles
    xs = np.concatenate([np.asarray(b['p'][0::2], float) * k for b in B])
    zs = np.concatenate([np.asarray(b['p'][1::2], float) * k for b in B])
    X, Y = jeu_vers_cc46([xs.min() - MARGE, xs.max() + MARGE, xs.min() - MARGE, xs.max() + MARGE],
                         [zs.min() - MARGE, zs.min() - MARGE, zs.max() + MARGE, zs.max() + MARGE])
    xmin, xmax, ymin, ymax = min(X), max(X), min(Y), max(Y)
    W, H = int((xmax - xmin) / RES), int((ymax - ymin) / RES)
    log(f'emprise CC46 {xmin:.0f} {ymin:.0f} {xmax:.0f} {ymax:.0f} → {W}×{H} px à {RES} m')

    # image à 0,8 m déjà relevée (branche toits-data, remise par le workflow) :
    # data.grandlyon.com est lent et parfois injoignable ; elle ne change pas
    cache_img, cache_meta = os.path.join(dossier, 'ortho-08m.jpg'), os.path.join(dossier, 'ortho-08m.json')
    if os.path.exists(cache_img) and os.path.exists(cache_meta) and \
            json.load(open(cache_meta)).get('cadre') == [round(xmin, 1), round(ymin, 1), W, H, RES]:
        img = np.asarray(Image.open(cache_img).convert('RGB'))
        log('orthophoto : copie déjà relevée', img.shape)
    else:
        try:
            img = lire_ortho_wms(xmin, ymin, xmax, ymax, W, H, t0)
        except Exception as e:  # noqa: BLE001
            log('  WMS impossible :', e, '→ lecture de la dalle par plages')
            img = lire_ortho(xmin, ymin, xmax, ymax, W, H, t0)
        Image.fromarray(img).save(cache_img, quality=92)
        json.dump({'cadre': [round(xmin, 1), round(ymin, 1), W, H, RES], 'crs': 'EPSG:3946',
                   'source': 'Orthophotographie 2023 de la Métropole de Lyon (Licence Ouverte 2.0)'},
                  open(cache_meta, 'w'))
        log('orthophoto enregistrée', os.path.getsize(cache_img) // 1024, 'Ko')
    log(f'  moyenne {img.reshape(-1, 3).mean(0).round(1)}')
    def vers_px(x, z):
        X, Y = jeu_vers_cc46(x, z)
        return (np.asarray(X) - xmin) / RES, (ymax - np.asarray(Y)) / RES

    # arêtes de l'image (pour poser les contours)
    lum = img.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    gx = ndimage.sobel(lum, 1)
    gy = ndimage.sobel(lum, 0)
    grad = np.hypot(gx, gy)
    grad = np.minimum(grad, np.percentile(grad, 99))

    # --- 1) décalage brut par immeuble ----------------------------------------
    polys = {}
    for bi, b in enumerate(B):
        p = b['p']
        if len(p) < 6:
            continue
        u, v = vers_px(np.asarray(p[0::2], float) * k, np.asarray(p[1::2], float) * k)
        polys[bi] = (u, v)
    # hauteur du HAUT du toit (gouttière + toit) d'après les volumes de toiture
    # (hauteurs.json de toits-jeu.py) ; sinon la hauteur OSM, souvent inventée
    hj = os.path.join(dossier, 'hauteurs.json')
    reelles = {int(i): v for i, v in json.load(open(hj)).items()} if os.path.exists(hj) else {}
    hauteurs = np.array([float(reelles.get(bi, B[bi].get('h') or 15)) for bi in polys])
    log(f'hauteurs réelles pour {sum(1 for bi in polys if bi in reelles)} / {len(polys)} immeubles')
    bruts = []
    for (bi, (u, v)), h in zip(polys.items(), hauteurs):
        if h < 8 or len(u) < 3:
            continue
        # contour échantillonné tous les ~0,5 m
        pts = []
        for i in range(len(u)):
            a0, b0, a1, b1 = u[i], v[i], u[(i + 1) % len(u)], v[(i + 1) % len(u)]
            n = max(1, int(math.hypot(a1 - a0, b1 - b0)))
            t = np.arange(n) / n
            pts.append(np.c_[a0 + (a1 - a0) * t, b0 + (b1 - b0) * t])
        pts = np.concatenate(pts)
        if len(pts) < 20:
            continue
        cu, cv = pts[:, 0].mean(), pts[:, 1].mean()
        if not (CHERCHE + 2 < cu < W - CHERCHE - 2 and CHERCHE + 2 < cv < H - CHERCHE - 2):
            continue
        best, bs, base = None, -1, None
        sc = np.zeros((2 * CHERCHE + 1, 2 * CHERCHE + 1))
        for dy in range(-CHERCHE, CHERCHE + 1):
            for dx in range(-CHERCHE, CHERCHE + 1):
                ui = np.clip((pts[:, 0] + dx).astype(int), 0, W - 1)
                vi = np.clip((pts[:, 1] + dy).astype(int), 0, H - 1)
                sc[dy + CHERCHE, dx + CHERCHE] = grad[vi, ui].mean()
        j = np.unravel_index(np.argmax(sc), sc.shape)
        base = sc[CHERCHE, CHERCHE]
        best = sc[j]
        if best > base * 1.15 and best > np.median(sc) * 1.3:
            bruts.append((cu, cv, (j[1] - CHERCHE) / h, (j[0] - CHERCHE) / h))
    bruts = np.array(bruts) if bruts else np.zeros((0, 4))
    log(f'décalages mesurés : {len(bruts)} immeubles, {time.time() - t0:.0f} s')

    # --- 2) décalage par mètre de hauteur, médiane par case -------------------
    C = CASE / RES
    champ = {}
    if len(bruts):
        cles = (bruts[:, 0] // C).astype(int) * 100000 + (bruts[:, 1] // C).astype(int)
        for c in np.unique(cles):
            s = bruts[cles == c]
            if len(s) >= 4:
                champ[int(c)] = (float(np.median(s[:, 2])), float(np.median(s[:, 3])), len(s))
    glob = (float(np.median(bruts[:, 2])), float(np.median(bruts[:, 3]))) if len(bruts) else (0.0, 0.0)
    log(f'cases {len(champ)}, décalage médian {glob[0] * 20 * RES:.2f}, {glob[1] * 20 * RES:.2f} m pour 20 m')

    def decalage(cu, cv, h):
        ci, cj = int(cu // C), int(cv // C)
        acc, wsum = [0.0, 0.0], 0.0
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                e = champ.get((ci + di) * 100000 + (cj + dj))
                if e:
                    w = e[2] * (1 if di == dj == 0 else 0.4)
                    acc[0] += e[0] * w; acc[1] += e[1] * w; wsum += w
        mx, my = (acc[0] / wsum, acc[1] / wsum) if wsum else glob
        return mx * h, my * h

    # --- 3) couleur ----------------------------------------------------------------
    sortie, ecarts = [], []
    for (bi, (u, v)), h in zip(polys.items(), hauteurs):
        dx, dy = decalage(u.mean(), v.mean(), h)
        uu, vv = u + dx, v + dy
        x0, x1 = int(max(0, uu.min() - 2)), int(min(W, uu.max() + 3))
        y0, y1 = int(max(0, vv.min() - 2)), int(min(H, vv.max() + 3))
        if x1 - x0 < 3 or y1 - y0 < 3:
            continue
        m = Image.new('L', (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(m).polygon(list(zip(uu - x0, vv - y0)), fill=1)
        m = np.asarray(m, bool)
        me = ndimage.binary_erosion(m, iterations=1)
        if me.sum() >= 6:
            m = me
        px = img[y0:y1, x0:x1][m].astype(np.float32)
        if len(px) < 4:
            continue
        r, g, b = px[:, 0], px[:, 1], px[:, 2]
        vert = (g > r * 1.08) & (g > b * 1.05)
        if vert.mean() < 0.6:
            px = px[~vert] if (~vert).sum() >= 4 else px
        L = px @ np.array([0.299, 0.587, 0.114], np.float32)
        lo, hi = np.percentile(L, 25), np.percentile(L, 85)
        sel = px[(L >= lo) & (L <= hi)]
        if len(sel) < 3:
            sel = px
        c = np.median(sel, axis=0)
        sortie.append([bi, int(round(c[0])), int(round(c[1])), int(round(c[2])), int(len(px))])
        ecarts.append(math.hypot(dx, dy) * RES)
    log(f'couleurs : {len(sortie)} immeubles, décalage appliqué médian {np.median(ecarts):.2f} m, '
        f'p90 {np.percentile(ecarts, 90):.2f} m, {time.time() - t0:.0f} s')
    json.dump(sortie, open(os.path.join(dossier, 'couleurs-toits.json'), 'w'), separators=(',', ':'))

    # --- 4) aperçus de contrôle ---------------------------------------------------
    os.makedirs(os.path.join(dossier, 'apercus-ortho'), exist_ok=True)
    teinte = {s[0]: tuple(s[1:4]) for s in sortie}
    for nom, (gx0, gz0) in APERCUS.items():
        cu, cv = vers_px(gx0, gz0)
        R = int(110 / RES)
        a0, b0 = int(cu) - R, int(cv) - R
        if a0 < 0 or b0 < 0 or a0 + 2 * R > W or b0 + 2 * R > H:
            continue
        crop = Image.fromarray(img[b0:b0 + 2 * R, a0:a0 + 2 * R]).resize((4 * R, 4 * R))
        flat = Image.new('RGB', crop.size, (70, 70, 70))
        d1, d2 = ImageDraw.Draw(crop), ImageDraw.Draw(flat)
        for bi, (u, v) in polys.items():
            if abs(u.mean() - cu) > R + 40 or abs(v.mean() - cv) > R + 40:
                continue
            h = float(reelles.get(bi, B[bi].get('h') or 15))
            dx, dy = decalage(u.mean(), v.mean(), h)
            brut = [((x - a0) * 2, (y - b0) * 2) for x, y in zip(u, v)]
            pose = [((x + dx - a0) * 2, (y + dy - b0) * 2) for x, y in zip(u, v)]
            d1.line(brut + brut[:1], fill=(255, 40, 40), width=1)
            d1.line(pose + pose[:1], fill=(40, 255, 255), width=1)
            if bi in teinte:
                d2.polygon(brut, fill=teinte[bi], outline=(30, 30, 30))
        out = Image.new('RGB', (crop.width * 2, crop.height))
        out.paste(crop, (0, 0)); out.paste(flat, (crop.width, 0))
        out.save(os.path.join(dossier, 'apercus-ortho', f'{nom}.jpg'), quality=82)
    json.dump({'immeubles': len(sortie), 'decalages_mesures': int(len(bruts)), 'cases': len(champ),
               'decalage_median_m': float(np.median(ecarts)) if ecarts else 0, 'secondes': round(time.time() - t0)},
              open(os.path.join(dossier, 'couleurs-stats.json'), 'w'), indent=1)


if __name__ == '__main__':
    args = sys.argv[1:]
    osm = args[args.index('--osm') + 1] if '--osm' in args else 'lyon-osm.json'
    principal(args[0], osm)
