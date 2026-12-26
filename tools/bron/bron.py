#!/usr/bin/env python3
"""L'AÉRODROME DE LYON-BRON (26/12/2026, Polo : « l'aérodrome au milieu de la ville c'est bizarre, à voir si on pourra
le déplacer à l'aérodrome de Bron ») : le vrai, à 9 km à l'est de Bellecour, juste après le bord net de la couronne.

Photo aérienne à 2 m, pistes et voies de circulation, bâtiments de l'aérodrome à leur vrai contour (Géoplateforme de
l'IGN, Licence Ouverte 2.0), aires de stationnement et tour (OpenStreetMap, ODbL), et les maisons de la couronne
prolongées jusqu'à 12 km à l'est. Lancé par .github/workflows/bron.yml, publié sur `bron-data`.

  python3 tools/bron/bron.py sortie/
"""
import json, math, os, struct, sys, urllib.parse, urllib.request
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'couronne'))
import couronne as C
from shapely.geometry import box, shape, LineString, Polygon
from shapely import affinity
import io

CX, CZ = C.xz(4.9389, 45.7272)            # point de référence de l'aérodrome
CARRE = (6656, 1536, 10752, 5632)          # photo nette (m, repère du jeu) : 4 096 m de côté
EST = (8152, -8192, 12288, 8192)           # maisons à ajouter à la couronne
CHAMP = (CX - 1500, CZ - 1500, CX + 1500, CZ + 1500)


def wfs(couche, r, champs):
    x0, z0, x1, z1 = r; vus = {}; n = max(1, math.ceil((x1 - x0) / 2100)); m = max(1, math.ceil((z1 - z0) / 2100))
    for i in range(n):
        for j in range(m):
            a, b = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * j / m; N, W = C.ll(a, b); S, E = C.ll(a + (x1 - x0) / n, b + (z1 - z0) / m); d = 0
            while True:
                q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:' + couche, OUTPUTFORMAT='application/json',
                         SRSNAME='CRS:84', COUNT=5000, STARTINDEX=d, SORTBY='cleabs', BBOX=f'{W},{S},{E},{N},CRS:84')
                F = json.loads(C.lire(C.WFS + '?' + urllib.parse.urlencode(q)))['features']
                for f in F:
                    if f.get('geometry'): vus[f['properties']['cleabs']] = (f['geometry'], f['properties'] if champs is None else {k: f['properties'].get(k) for k in champs})
                d += len(F)
                if len(F) < 5000: break
    C.log(couche, len(vus)); return list(vus.values())


def photo(r, px, tuile=1024):
    x0, z0, x1, z1 = r; n = px // tuile; out = np.zeros((px, px, 3), 'u1')
    for j in range(n):
        for i in range(n):
            N, W = C.ll(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * j / n); S, E = C.ll(x0 + (x1 - x0) * (i + 1) / n, z0 + (z1 - z0) * (j + 1) / n)
            b = C.lire(f'{C.WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={tuile}&HEIGHT={tuile}&FORMAT=image/jpeg')
            out[j * tuile:(j + 1) * tuile, i * tuile:(i + 1) * tuile] = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
    return out


def plat(p): return [round(v, 1) for c in list(p.exterior.coords)[:-1] for v in c[:2]]


def osm():
    S, W = C.ll(CX - 1500, CZ + 1500); N, E = C.ll(CX + 1500, CZ - 1500)
    q = f'[out:json][timeout:120];(way[aeroway]({S},{W},{N},{E});relation[aeroway]({S},{W},{N},{E});node[aeroway]({S},{W},{N},{E});way["man_made"="tower"]({S},{W},{N},{E});way[building=hangar]({S},{W},{N},{E}););out tags geom;'
    for h in ('https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'):
        try:
            r = urllib.request.Request(h, data=('data=' + urllib.parse.quote(q)).encode(), headers={'User-Agent': 'lyon-arcade-bron'})
            return json.loads(urllib.request.urlopen(r, timeout=180).read())['elements']
        except Exception as e: C.log('overpass', h, str(e)[:120])
    return []


def main(out):
    os.makedirs(out, exist_ok=True); C.log('centre', round(CX), round(CZ))
    # ---------- photo
    P = photo(CARRE, 4096); Image.fromarray(P).resize((2048, 2048), Image.LANCZOS).save(f'{out}/sol-bron.webp', quality=74, method=6)
    r0 = (CX - 1100, CZ - 1100, CX + 1100, CZ + 1100); Image.fromarray(photo(r0, 2048)).save(f'{out}/apercu.jpg', quality=82)
    # ---------- la région vue de très haut (vol au-dessus de 1 500 m) : 131 km de côté
    try: Image.fromarray(photo((-65536, -65536, 65536, 65536), 4096, 512)).resize((2048, 2048), Image.LANCZOS).save(f'{out}/region.webp', quality=78, method=6)
    except Exception as e: C.log('région', str(e)[:200])
    # ---------- pistes
    J = dict(v=1, centre=[round(CX, 1), round(CZ, 1)], carre=CARRE, pistes=[], batis=[], osm=[], relief=None)
    for g, p in wfs('piste_d_aerodrome', CHAMP, None):
        C.log({k: v for k, v in p.items() if v and k in ('nature', 'fonction', 'cleabs')})
        for q in C.polys(C.en_jeu(g)): J['pistes'].append(dict(n=p.get('nature'), f=p.get('fonction'), p=plat(q.simplify(0.4)), trous=[[round(v, 1) for c in list(r.coords)[:-1] for v in c[:2]] for r in q.simplify(0.4).interiors]))
    # ---------- bâtiments de l'aérodrome (contours vrais, toits en couleur)
    x0, z0, x1, z1 = CARRE; ech = 4096 / (x1 - x0)
    for g, p in wfs('batiment', CHAMP, ['hauteur', 'usage_1', 'nature', 'construction_legere', 'nombre_d_etages']):
        for q in C.polys(C.en_jeu(g)):
            if q.area < 30: continue
            k = q.representative_point(); i, j = int((k.x - x0) * ech), int((k.y - z0) * ech); z_ = P[max(0, j - 2):j + 3, max(0, i - 2):i + 3].reshape(-1, 3); c = [int(v) for v in np.median(z_, axis=0)] if len(z_) else [120] * 3
            J['batis'].append(dict(h=round(p['hauteur'] or (p['nombre_d_etages'] or 2) * 3, 1), u=p['usage_1'], n=p['nature'], c=c, p=plat(q.simplify(0.5)))) 
    # ---------- OSM : aires, voies, tour
    for e in osm():
        t = e.get('tags', {}); d = dict(t={k: t[k] for k in ('aeroway', 'ref', 'width', 'surface', 'man_made', 'building', 'height', 'name') if k in t})
        if e['type'] == 'node': d['p'] = [round(v, 1) for v in C.xz(e['lon'], e['lat'])]
        elif e['type'] == 'way': d['p'] = [round(v, 1) for g in e['geometry'] for v in C.xz(g['lon'], g['lat'])]; d['ferme'] = e['geometry'][0] == e['geometry'][-1]
        else: d['p'] = [round(v, 1) for m in e.get('members', []) if m.get('role') == 'outer' for g in m.get('geometry', []) for v in C.xz(g['lon'], g['lat'])]
        J['osm'].append(d)
    C.log('osm', len(J['osm']))
    # ---------- relief (contrôle)
    n = 61; N, W = C.ll(CX - 1500, CZ - 1500); S, E = C.ll(CX + 1500, CZ + 1500)
    b = C.lire(f'{C.WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={n}&HEIGHT={n}&FORMAT=image/x-bil;bits=32')
    a = np.frombuffer(b, '<f4'); J['relief'] = [round(float(v), 1) for v in a] if a.size == n * n else None
    # ---------- maisons de la couronne, plus à l'est
    L = []; ph = photo((8192, -8192, 16384, 0), 2048); ph2 = photo((8192, 0, 16384, 8192), 2048)
    for g, p in wfs('batiment', EST, ['hauteur', 'usage_1', 'nombre_d_etages', 'construction_legere']):
        if p['construction_legere'] in (True, 'true'): continue
        G = C.en_jeu(g); k = G.centroid
        if not (EST[0] < k.x < EST[2] and abs(k.y) < 8152): continue
        h = p['hauteur'] or (p['nombre_d_etages'] or 2) * 3; u = p['usage_1'] or ''; genre = 1 if 'Résidentiel' in u else 2 if u in ('Commercial et services', 'Industriel', 'Agricole') else 0
        for q in C.polys(G):
            if q.area < 22: continue
            for mx, mz, a_, b_, an in C.morceaux(q):
                I = ph if mz < 0 else ph2; i, j = int((mx - 8192) / 4), int((mz + (8192 if mz < 0 else 0)) / 4); z_ = I[max(0, j - 1):j + 2, max(0, i - 1):i + 2].reshape(-1, 3)
                if not len(z_): continue
                L.append((mx, mz, a_, b_, an % math.pi, h, genre | (1 if q.area < 420 and h < 13 else 0) << 2, np.median(z_, axis=0)))
    L.sort(key=lambda t: -t[2] * t[3] * t[5]); C.log('maisons à l\'est', len(L))
    with open(f'{out}/bati-est.bin', 'wb') as f:
        f.write(b'COU1' + struct.pack('<I', len(L)))
        for x, z, a_, b_, an, h, g, r in L:
            f.write(struct.pack('<hhBBBBBBBB', round(x * 2), round(z * 2), min(255, round(a_)), min(255, max(3, round(b_ * 2))), int(an / math.pi * 256) & 255, min(255, max(5, round(h * 2))), g, *[int(v) for v in r]))
    json.dump(J, open(f'{out}/bron.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    C.log({f: os.path.getsize(f'{out}/{f}') for f in sorted(os.listdir(out))}, len(J['pistes']), len(J['batis']))


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'sortie')
