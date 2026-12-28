#!/usr/bin/env python3
"""Relevé des photos de rue libres (Panoramax) au-dessus de Lyon : combien, où, de quand, sous quelle licence.
Ne télécharge AUCUNE photo : seulement les fiches (position, cap, date, licence). Sortie : out/releve.json."""
import collections, json, os, time, urllib.parse, urllib.request
API = 'https://api.panoramax.xyz/api/search'
O, S, E, N, PAS = 4.795, 45.735, 4.865, 45.785, 0.005  # l'emprise de la carte du jeu, par cases d'environ 400 × 550 m
LIEUX = {'rue Saint-Jean': (45.7612, 4.8271), 'Bellecour': (45.7578, 4.8320), 'rue de la République': (45.7634, 4.8356), 'rue Mercière': (45.7620, 4.8335),
         'Terreaux': (45.7675, 4.8336), 'quai Saint-Antoine': (45.7625, 4.8316), 'montée de la Grande-Côte': (45.7712, 4.8330), 'Croix-Rousse': (45.7745, 4.8318),
         'Part-Dieu': (45.7606, 4.8595), 'Guillotière': (45.7553, 4.8425), 'Confluence': (45.7405, 4.8175), 'place Carnot': (45.7499, 4.8272)}
def lire(boite, limite=1000):
    u = API + '?' + urllib.parse.urlencode({'bbox': ','.join(f'{v:.5f}' for v in boite), 'limit': limite})
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'LyonArcade/1.0 (releve)'}), timeout=60) as r: return json.load(r)
        except Exception as e:
            print('  ', e); time.sleep(4 * (k + 1))
    return None
def resume(d):
    F = (d or {}).get('features', []); lic, an, fov = collections.Counter(), collections.Counter(), collections.Counter()
    for f in F:
        p = f.get('properties', {}); lic[str(p.get('license') or p.get('geovisio:license'))] += 1; an[str(p.get('datetime'))[:4]] += 1
        fov['360' if (p.get('pers:interior_orientation') or {}).get('field_of_view') == 360 else 'plate'] += 1
    return {'n': len(F), 'licences': dict(lic), 'annees': dict(an), 'type': dict(fov)}
os.makedirs('out', exist_ok=True); sortie = {'cases': [], 'lieux': {}}
for nom, (la, lo) in LIEUX.items():
    sortie['lieux'][nom] = r = resume(lire((lo - 0.0008, la - 0.0006, lo + 0.0008, la + 0.0006))); print(nom, r, flush=True); time.sleep(0.4)
d = lire((4.826, 45.7605, 4.8285, 45.7625), 3); sortie['exemple'] = (d or {}).get('features', [])[:2]
la = S
while la < N - 1e-9:
    lo = O; rang = []
    while lo < E - 1e-9:
        d = lire((lo, la, lo + PAS, la + PAS)); rang.append(len((d or {}).get('features', []))); lo += PAS; time.sleep(0.3)
    sortie['cases'].append({'lat': round(la, 4), 'n': rang}); print(f'{la:.3f}', rang, flush=True); la += PAS
json.dump(sortie, open('out/releve.json', 'w'), ensure_ascii=False, indent=1)
