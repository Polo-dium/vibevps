# Sonde du photomaillage 3D de la Métropole de Lyon (3D Tiles, Licence Ouverte 2.0) : structure, formats, tailles.
import json, sys, time, urllib.request, urllib.parse, struct
R = 'https://data.grandlyon.com/files/grandlyon/2023/mesh/tileset.json'
def lire(u, n=None):
    q = urllib.request.Request(u, headers={'User-Agent': 'LyonArcade/1.0 (github.com/Polo-dium/vibevps)', **({'Range': f'bytes=0-{n}'} if n else {})})
    t = time.time(); r = urllib.request.urlopen(q, timeout=60); d = r.read(); print('  ', r.status, len(d), f'{time.time()-t:.1f}s', u[-90:], r.headers.get('content-type'), r.headers.get('content-length')); return d
def voir(t, base, p=0, max_p=4):
    c = t.get('content') or {}; u = c.get('uri') or c.get('url')
    print('  ' * p, 'err', t.get('geometricError'), 'ref', t.get('refine'), 'bv', json.dumps(t.get('boundingVolume'))[:160], 'tr', json.dumps(t.get('transform'))[:140] if t.get('transform') else '', 'enf', len(t.get('children', [])), u)
    return u
T = json.loads(lire(R)); print(json.dumps({k: T[k] for k in T if k != 'root'})[:600])
t, base = T['root'], R
for p in range(14):
    u = voir(t, base, p)
    if u and u.split('?')[0].endswith('.json'):
        base = urllib.parse.urljoin(base, u); t = json.loads(lire(base))['root']; continue
    if u:
        d = lire(urllib.parse.urljoin(base, u))
        g = d
        if d[:4] == b'b3dm':
            v, n, a, b, c, e = struct.unpack('<6I', d[4:28]); print('   b3dm', v, n, a, b, c, e, d[28:28 + a][:300]); g = d[28 + a + b + c + e:]
        if g[:4] == b'glTF':
            L = struct.unpack('<I', g[12:16])[0]; j = json.loads(g[20:20 + L]); print('   gltf', {k: len(v) if isinstance(v, list) else v for k, v in j.items()}); print('   ', json.dumps(j.get('images'))[:300], json.dumps(j.get('extensionsUsed')), json.dumps(j.get('nodes'))[:300], json.dumps(j.get('accessors'))[:400])
    ch = t.get('children') or []
    if not ch: break
    t = ch[len(ch) // 2]
