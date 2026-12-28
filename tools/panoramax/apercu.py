#!/usr/bin/env python3
"""Quelques photos Panoramax de Lyon, sous Licence Ouverte (etalab-2.0) seulement, pour juger ce qu'on peut en tirer
(façades de la rue Saint-Jean, rue Mercière). Réduites à 1 600 px. Sortie : out/apercu/*.jpg + fiches.json."""
import json, os, time, urllib.parse, urllib.request
API = 'https://api.panoramax.xyz/api/search'; UA = {'User-Agent': 'LyonArcade/1.0 (releve)'}
LIEUX = {'saint-jean': (45.7612, 4.8271), 'merciere': (45.7620, 4.8335), 'republique': (45.7634, 4.8356)}
def lire(u):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read()
        except Exception as e: print('  ', e); time.sleep(4 * (k + 1))
os.makedirs('out/apercu', exist_ok=True); fiches = []
for nom, (la, lo) in LIEUX.items():
    b = (lo - 0.0008, la - 0.0006, lo + 0.0008, la + 0.0006)
    F = json.loads(lire(API + '?' + urllib.parse.urlencode({'bbox': ','.join(f'{v:.5f}' for v in b), 'limit': 1000})))['features']
    F = [f for f in F if (f['properties'].get('license') or f['properties'].get('geovisio:license')) == 'etalab-2.0' and (f['properties'].get('pers:interior_orientation') or {}).get('field_of_view') == 360]
    F.sort(key=lambda f: f['properties'].get('datetime', ''), reverse=True); print(nom, len(F))
    for i, f in enumerate(F[:: max(1, len(F) // 3)][:3]):
        A = f['assets']; h = (A.get('sd') or A.get('hd'))['href']; d = lire(h)
        if d: open(f'out/apercu/{nom}-{i}.jpg', 'wb').write(d); fiches.append({'fichier': f'{nom}-{i}', 'id': f['id'], 'date': f['properties'].get('datetime'), 'lonlat': f['geometry']['coordinates'], 'cap': f['properties'].get('view:azimuth'), 'cles': sorted(f['properties'])[:40], 'fournisseurs': f.get('providers')})
json.dump(fiches, open('out/apercu/fiches.json', 'w'), ensure_ascii=False, indent=1)
