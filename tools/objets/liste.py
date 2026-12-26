"""Catalogue de la bibliothèque SimReady de NVIDIA (CC BY 4.0) : noms des objets, taille et fichiers.
Lancé par .github/workflows/objets.yml (huggingface.co n'est joignable que de là)."""
import json, os, sys, urllib.request, collections
DEPOT = 'nvidia/simready-assets'; API = f'https://huggingface.co/api/datasets/{DEPOT}'
def lire(u, tete=False):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'vibe-lyon'}), timeout=120); return (r.read(), r.headers)
sortie = sys.argv[1]; os.makedirs(sortie, exist_ok=True)
brut, _ = lire(API); D = json.loads(brut); F = [s['rfilename'] for s in D['siblings']]
print('commit', D['sha'], 'fichiers', len(F), 'verrou', D.get('gated'), 'licence', (D.get('cardData') or {}).get('license'))
par = collections.defaultdict(list)
for f in F: par[f.split('/')[0]].append(f)
open(f'{sortie}/noms.txt', 'w').write(D['sha'] + '\n' + '\n'.join(f'{k}\t{len(v)}' for k, v in sorted(par.items())))
for f in F:
    if '/' not in f and f.lower().rsplit('.', 1)[-1] in ('md', 'txt', 'json') or 'licen' in f.lower() and '/' not in f:
        try: open(f'{sortie}/racine-{f}', 'wb').write(lire(f'https://huggingface.co/datasets/{DEPOT}/resolve/{D["sha"]}/{f}')[0][:400000])
        except Exception as e: print(f, e)
json.dump({k: v for k, v in par.items() if len(v) < 400}, open(f'{sortie}/fichiers.json', 'w'))
