#!/usr/bin/env python3
"""IMMEUBLES DE LYON TELS QU'ILS SONT (30/12/2026, Polo : « continuer de se rapprocher de la vraie ville en gardant les meilleures perfs »).

Pour chaque immeuble de la carte OSM : NOMBRE D'ÉTAGES, MATIÈRE DES MURS, année et usage, lus dans la BD TOPO de l'IGN (Géoplateforme, Licence
Ouverte 2.0 ; ces champs viennent des fichiers fonciers). Avant, le jeu comptait un étage tous les 3 m et tirait le style au hasard : les ateliers
de canuts (4 m sous plafond) avaient deux étages de trop. Aucun triangle de plus : seules les façades dessinées changent.

  python3 tools/batiments/batiments.py dossier/ --osm lyon-osm.json
Sortie : batiments.bin (format BAT1, client/src/world/immeubles.js), stats.json. Lancé par .github/workflows/batiments.yml.
"""
import json, math, os, struct, sys, time, urllib.parse, urllib.request
from collections import Counter
import numpy as np
from shapely.geometry import Polygon, shape
from shapely import affinity, STRtree, make_valid

LAT0, LON0 = 45.7578, 4.8320
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
WFS = 'https://data.geopf.fr/wfs/ows'
CHAMPS = ['nature', 'usage_1', 'usage_2', 'construction_legere', 'etat_de_l_objet', 'date_d_apparition', 'nombre_de_logements', 'nombre_d_etages', 'materiaux_des_murs', 'materiaux_de_la_toiture', 'hauteur']


def log(*a): print(*a, flush=True)


def lire(url, essais=6):
    for k in range(essais):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'lyon-arcade-batiments'}), timeout=240) as r: return r.read()
        except Exception as e:  # noqa: BLE001
            log('  échec', k + 1, str(e)[:160]); time.sleep(4 * (k + 1))
    raise RuntimeError(url)


def bdtopo(x0, z0, x1, z1, pas=6):
    vus = {}
    for i in range(pas):
        for j in range(pas):
            a, b = x0 + (x1 - x0) * i / pas, z0 + (z1 - z0) * j / pas; c, e = a + (x1 - x0) / pas, b + (z1 - z0) / pas; d = 0
            while True:
                q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:batiment', OUTPUTFORMAT='application/json', SRSNAME='CRS:84', COUNT=5000, STARTINDEX=d, SORTBY='cleabs',
                         BBOX=f'{LON0 + a / KX},{LAT0 - e / KZ},{LON0 + c / KX},{LAT0 - b / KZ},CRS:84')
                F = json.loads(lire(WFS + '?' + urllib.parse.urlencode(q)))['features']
                if not vus and F: log(json.dumps(F[0]['properties'], ensure_ascii=False)[:900])
                for f in F:
                    if f.get('geometry'): vus[f['properties']['cleabs']] = (f['geometry'], {k: f['properties'].get(k) for k in CHAMPS})
                d += len(F)
                if len(F) < 5000: break
        log('  colonne', i + 1, '/', pas, len(vus))
    return list(vus.values())


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); osm = json.load(open(sys.argv[sys.argv.index('--osm') + 1])); k = 1 / (osm.get('scale') or 1)
    B = [[round(v * k, 1) for v in b['p']] for b in osm['buildings']]; P = []
    for p in B:
        g = Polygon(list(zip(p[::2], p[1::2]))); P.append(g if g.is_valid else make_valid(g))
    X = [v for p in B for v in p[::2]]; Z = [v for p in B for v in p[1::2]]
    brut = f'{out}/bdtopo.json'
    if os.path.exists(brut): T = json.load(open(brut))
    else:
        T = bdtopo(min(X), min(Z), max(X), max(Z)); json.dump(T, open(brut, 'w'), ensure_ascii=False)
    log('BD TOPO', len(T), 'OSM', len(B))
    G = []
    for g, _ in T:
        s = affinity.affine_transform(shape(g), [KX, 0, 0, 0, -KZ, 0, 0, 0, 0, -LON0 * KX, LAT0 * KZ, 0]) if shape(g).has_z else affinity.affine_transform(shape(g), [KX, 0, 0, -KZ, -LON0 * KX, LAT0 * KZ])
        s = s if s.is_valid else make_valid(s); G.append(Polygon([(c[0], c[1]) for c in s.exterior.coords]) if s.geom_type == 'Polygon' else s)
    arbre = STRtree(G); S = {c: Counter() for c in CHAMPS}; R = []; trouves = 0; hauteur_etage = []
    for i, g in enumerate(P):
        best = {}; aire = g.area
        if aire < 4: R.append(None); continue
        for j in arbre.query(g):
            try: a = g.intersection(G[j]).area
            except Exception: continue
            if a > 1: best[int(j)] = a
        if sum(best.values()) < 0.35 * aire: R.append(None); continue
        trouves += 1; r = {}
        # une emprise OSM peut couvrir plusieurs corps : chaque champ prend la valeur qui couvre le plus de surface parmi ceux qui le renseignent
        for c in CHAMPS:
            v = Counter()
            for j, a in best.items():
                x = T[j][1][c]
                if x not in (None, '', 'Indifférencié'): v[x] += a
            r[c] = v.most_common(1)[0][0] if v else None
            S[c][str(r[c])[:12] if c in ('date_d_apparition',) else str(r[c])] += 1
        R.append(r)
        if r['nombre_d_etages'] and r['hauteur']: hauteur_etage.append(r['hauteur'] / r['nombre_d_etages'])
    log('retrouvés', trouves, '/', len(P))
    for c in CHAMPS: log(c, S[c].most_common(26))
    if hauteur_etage: log('hauteur / étages', np.percentile(hauteur_etage, [2, 10, 25, 50, 75, 90, 98]).round(2).tolist(), len(hauteur_etage))
    # BAT1 : n × [int32 somme x ×10, int32 somme z ×10, uint16 sommets, uint8 étages (0 = inconnu), uint8 mur (1er chiffre × 16 + 2e), uint8 (année − 1780) / 1 borné (0 = inconnue), uint8 usage]
    USAGES = {'Résidentiel': 1, 'Commercial et services': 2, 'Industriel': 3, 'Annexe': 4, 'Religieux': 5, 'Sportif': 6, 'Agricole': 7}
    L = []
    for p, r in zip(B, R):
        if not r: continue
        n = len(p) // 2; m = (r['materiaux_des_murs'] or '00').ljust(2, '0'); an = int((r['date_d_apparition'] or '0')[:4] or 0)
        e = int(r['nombre_d_etages'] or 0); m1, m2 = (int(c) if c.isdigit() else 0 for c in m[:2])
        if not (e or m1 or an): continue
        L.append(struct.pack('<iiHBBBB', round(sum(round(v * 10) for v in p[::2])), round(sum(round(v * 10) for v in p[1::2])), n, min(60, e), m1 * 16 + m2, max(1, min(255, an - 1780)) if an > 1000 else 0, USAGES.get(r['usage_1'], 0)))
    open(f'{out}/batiments.bin', 'wb').write(b'BAT1' + struct.pack('<I', len(L)) + b''.join(L)); log('batiments.bin', len(L), 'immeubles')
    json.dump({'trouves': trouves, 'osm': len(P), **{c: S[c].most_common(40) for c in CHAMPS}}, open(f'{out}/stats.json', 'w'), ensure_ascii=False, indent=1)


main()
