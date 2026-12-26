"""Rapatrie quelques objets SimReady (USD + textures réduites à 1024 px) : sortie/brut/<objet>/…"""
import io, json, os, sys, urllib.request, urllib.parse
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
DEPOT = 'nvidia/simready-assets'; sortie = sys.argv[1]; NOMS = sys.argv[2:]
def lire(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'vibe-lyon'}), timeout=600).read()
D = json.loads(lire(f'https://huggingface.co/api/datasets/{DEPOT}')); sha = D['sha']; F = [s['rfilename'] for s in D['siblings']]
for n in NOMS:
    t = 0
    for f in F:
        if not f.startswith(n + '/') or '.thumbs' in f or '.metadata' in f and 'LICENSE' not in f: continue
        b = lire(f'https://huggingface.co/datasets/{DEPOT}/resolve/{sha}/' + urllib.parse.quote(f)); t += len(b)
        p = f'{sortie}/brut/{f}'; os.makedirs(os.path.dirname(p), exist_ok=True)
        if f.lower().endswith(('.png', '.jpg', '.jpeg')):
            im = Image.open(io.BytesIO(b))
            if im.mode.startswith('I'): im = im.point(lambda v: v / 257).convert('L')
            im.thumbnail((1024, 1024), Image.LANCZOS); im.save(p)
        else: open(p, 'wb').write(b)
    print(n, round(t / 1e6, 1), 'Mo')
open(f'{sortie}/brut/VERSION.txt', 'w').write(f'{DEPOT} {sha} CC BY 4.0\n')
