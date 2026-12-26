#!/usr/bin/env python3
"""Allège bron.json (branche bron-data) pour le jeu : pistes, voies, aires, bâtiments du terrain.
  python3 tools/bron/plan.py /tmp/bron/bron.json client/public/bron/bron.json"""
import json, math, sys
J = json.load(open(sys.argv[1])); O, A = (8487.6, 2624.8), (0.28441, 0.95870)
def loc(x, z): a, b = x - O[0], z - O[1]; return a * A[0] + b * A[1], a * A[1] - b * A[0]
def pts(p): return list(zip(p[::2], p[1::2]))
r = lambda p: [round(v, 1) for v in p]
out = dict(v=1, carre=J['carre'], piste=[], voies=[], aires=[], batis=[], credit='IGN — BD TOPO, BD ORTHO (Licence Ouverte 2.0) ; OpenStreetMap (ODbL)')
for p in J['pistes']: out['piste'].append([r(p['p']), *[r(t) for t in p.get('trous', [])]])
for d in J['osm']:
    a = d['t'].get('aeroway')
    if a == 'taxiway' and not d.get('ferme'): out['voies'].append(r(d['p']))
    elif a == 'apron': out['aires'].append(r(d['p'][:-2]))
noms = [(pts(d['p']), d['t']) for d in J['osm'] if d['t'].get('aeroway') in ('hangar', 'terminal') or d['t'].get('building') == 'hangar']
def dedans(x, z, P):
    c = False
    for i in range(len(P)):
        (x1, z1), (x2, z2) = P[i], P[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c
for b in J['batis']:
    P = pts(b['p']); cx, cz = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P); u, v = loc(cx, cz)
    if not (-430 < u < 1800 and -640 < v < 190): continue
    k = 0
    for Q, t in noms:
        if dedans(cx, cz, Q): k = 2 if t.get('aeroway') == 'terminal' else 1
    if not k and b['u'] in ('Industriel',) or b['n'].startswith('Industriel') and not k: k = 3
    out['batis'].append([k, b['h'], *b['c'], r(b['p'])])
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'), ensure_ascii=False)
print({k: len(v) for k, v in out.items() if isinstance(v, list)}, 'trous', sum(len(p) - 1 for p in out['piste']))
