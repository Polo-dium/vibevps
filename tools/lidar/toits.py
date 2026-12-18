#!/usr/bin/env python3
"""VRAIS TOITS DE LYON — récupération (17/12/2026, suite des arbres LiDAR :
« s'approcher de Google Earth, en plus net », Polo).

Couche WFS « Volumes de toiture 3D 2018 du bâti de la Métropole de Lyon »
(metropole-de-lyon:fpc_fond_plan_communaut.fpctoit_2018, Licence Ouverte 2.0,
« Métropole de Lyon ») : un volume fermé par toiture (pans de toit + côtés
verticaux jusqu'à la gouttière), type de toit plan / non plan, z mini, z maxi,
hauteur totale, hauteur de façade.

Lancé par .github/workflows/lidar.yml (data.grandlyon.com n'est joignable que
d'ici). On ne télécharge que l'emprise du jeu (BBOX de tools/fetch-osm.mjs +
marge), en Lambert-93, par pages. Sortie : toits-brut.json.gz (GeoJSON tel
quel, coordonnées Lambert-93 + altitude NGF) et toits-stats.json. Le
traitement vers le format du jeu est fait par tools/lidar/toits-jeu.py.

  python3 tools/lidar/toits.py sortie/
"""
import gzip
import json
import os
import sys
import time
import urllib.parse
import urllib.request

from pyproj import Transformer

BBOX = (45.7310, 4.8080, 45.7880, 4.8620)  # S, O, N, E (fetch-osm)
MARGE = 0.003  # degrés (~250 m)
SLUG = 'volumes-de-toiture-3d-2018-du-bati-de-la-metropole-de-lyon'
COUCHE = 'metropole-de-lyon:fpc_fond_plan_communaut.fpctoit_2018'
WFS = 'https://data.grandlyon.com/geoserver/metropole-de-lyon/ows'
PAGE = 5000


def log(*a):
    print(*a, flush=True)


def lire(url, essais=4):
    for k in range(essais):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'lyon-arcade-toits'})
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            log('  échec', k + 1, e)
            time.sleep(5 * (k + 1))
    raise RuntimeError('WFS injoignable : ' + url)


def url_wfs():
    """Adresse du WFS d'après data.gouv.fr (repli : valeurs connues)."""
    try:
        d = json.loads(lire(f'https://www.data.gouv.fr/api/1/datasets/{SLUG}/'))
        for r in d.get('resources', []):
            u = r.get('url') or ''
            if 'typename' in u.lower() or 'typenames' in u.lower():
                p = urllib.parse.urlsplit(u)
                q = dict(urllib.parse.parse_qsl(p.query))
                tn = q.get('typename') or q.get('typeName') or q.get('TYPENAME') or q.get('typenames')
                log('ressource :', u[:160])
                return f'{p.scheme}://{p.netloc}{p.path}', tn or COUCHE
    except Exception as e:  # noqa: BLE001
        log('API data.gouv.fr :', e)
    return WFS, COUCHE


def principal(sortie):
    os.makedirs(sortie, exist_ok=True)
    # volumes de 2018 : ils ne changent plus. Copie de la branche toits-data
    # (remise par le workflow) réutilisée, data.grandlyon.com n'est pas
    # toujours joignable ; TOITS_WFS=1 force une nouvelle récupération
    deja = os.path.join(sortie, 'toits-brut.json.gz')
    if os.path.exists(deja) and os.path.getsize(deja) > 1_000_000 and os.environ.get('TOITS_WFS') != '1':
        log('volumes de toiture : copie déjà récupérée', os.path.getsize(deja) // 1024, 'Ko')
        return
    base, couche = url_wfs()
    log('WFS', base, couche)
    t = Transformer.from_crs('EPSG:4326', 'EPSG:2154', always_xy=True)
    s, o, n, e = BBOX
    xs, ys = zip(*[t.transform(lon, lat) for lon in (o - MARGE, e + MARGE) for lat in (s - MARGE, n + MARGE)])
    box = (min(xs), min(ys), max(xs), max(ys))
    log('emprise L93', [round(v) for v in box])
    commun = {
        'SERVICE': 'WFS', 'VERSION': '2.0.0', 'REQUEST': 'GetFeature',
        'TYPENAMES': couche, 'SRSNAME': 'EPSG:2154',
        'BBOX': ','.join(f'{v:.1f}' for v in box) + ',EPSG:2154',
    }
    try:
        hits = lire(base + '?' + urllib.parse.urlencode({**commun, 'RESULTTYPE': 'hits'}))
        log('compte :', hits[:400])
    except Exception as e:  # noqa: BLE001
        log('compte impossible', e)
    feats = []
    debut = 0
    t0 = time.time()
    while True:
        q = {**commun, 'OUTPUTFORMAT': 'application/json', 'COUNT': PAGE, 'STARTINDEX': debut}
        brut = lire(base + '?' + urllib.parse.urlencode(q))
        try:
            d = json.loads(brut)
        except Exception:
            log('réponse non JSON :', brut[:600])
            raise
        f = d.get('features', [])
        feats += f
        log(f'  page {debut}: {len(f)} (total {len(feats)}, {time.time() - t0:.0f} s)')
        if len(f) < PAGE:
            break
        debut += PAGE
    # Statistiques de contrôle
    types, props, nv, dims = {}, {}, 0, set()
    for f in feats:
        g = f.get('geometry') or {}
        types[g.get('type')] = types.get(g.get('type'), 0) + 1
        for k in (f.get('properties') or {}):
            props[k] = props.get(k, 0) + 1

        def compte(c):
            nonlocal nv
            if c and isinstance(c[0], (int, float)):
                nv += 1
                dims.add(len(c))
            else:
                for x in c:
                    compte(x)
        compte(g.get('coordinates') or [])
    stats = {
        'volumes': len(feats), 'types': types, 'champs': props, 'sommets': nv,
        'dimensions': sorted(dims), 'exemples': feats[:3], 'emprise': box,
        'secondes': round(time.time() - t0),
    }
    log(json.dumps({k: v for k, v in stats.items() if k != 'exemples'}, ensure_ascii=False))
    log(json.dumps(feats[:2], ensure_ascii=False)[:3000])
    json.dump(stats, open(os.path.join(sortie, 'toits-stats.json'), 'w'), ensure_ascii=False, indent=1)
    with gzip.open(os.path.join(sortie, 'toits-brut.json.gz'), 'wt') as fo:
        json.dump({'type': 'FeatureCollection', 'crs': 'EPSG:2154', 'features': feats}, fo, separators=(',', ':'))
    log('écrit', os.path.getsize(os.path.join(sortie, 'toits-brut.json.gz')) // 1024, 'Ko')


if __name__ == '__main__':
    principal(sys.argv[1] if len(sys.argv) > 1 else 'out')
