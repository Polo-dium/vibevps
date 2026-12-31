"""Photos libres de Wikimedia Commons, comme références pour les modèles 3D.

Domaine public, CC0 et CC BY seulement : pas de CC BY-SA, dont la condition de
partage à l'identique s'étendrait au modèle tiré de l'image.
Écrit <sortie>/<monument>/<n>.jpg, <monument>.jpg (planche) et photos.json (auteur, licence, page).
"""
import html, io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw

API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'VibeLyon/1.0 (https://github.com/Polo-dium/vibevps) references 3D'}
SUJETS = {
    'saint-jean': {
        'cat': ['Cathédrale Saint-Jean-Baptiste de Lyon'],
        'mots': ['cathédrale Saint-Jean Lyon façade', 'cathédrale Saint-Jean Lyon portail', 'Lyon cathedral facade', 'Primatiale Saint-Jean Lyon'],
    },
    'fourviere': {
        'cat': ['Basilique Notre-Dame de Fourvière'],
        'mots': ['basilique Fourvière façade', 'Fourvière basilica exterior', 'Notre-Dame de Fourvière tour'],
    },
}
LIBRE = re.compile(r'^(cc0|public domain|pd\b|cc[ -]by[ -]\d|cc by \d|no restrictions|attribution$)', re.I)

def lire(url):
    for essai in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception as e:
            print('  nouvel essai', url[:90], e); time.sleep(4 * (essai + 1))
    return None

def api(**p):
    d = lire(API + '?' + urllib.parse.urlencode({'format': 'json', 'formatversion': 2, **p}))
    return json.loads(d) if d else {}

def categorie(nom, prof=3, vues=None):
    vues = vues if vues is not None else set()
    if nom in vues or len(vues) > 70: return []
    vues.add(nom); titres = []; suite = {}
    while True:
        r = api(action='query', list='categorymembers', cmtitle='Category:' + nom, cmlimit=500, cmtype='file|subcat', **suite)
        for m in r.get('query', {}).get('categorymembers', []):
            if m['ns'] == 6: titres.append(m['title'])
            elif prof: titres += categorie(m['title'].split(':', 1)[1], prof - 1, vues)
        suite = r.get('continue', {})
        if not suite: return titres

def texte(x): return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', x or ''))).strip()

def main(sortie):
    sortie = Path(sortie); tout = {}
    for nom, s in SUJETS.items():
        titres = []
        for c in s['cat']: titres += categorie(c)
        for m in s['mots']:
            r = api(action='query', list='search', srsearch=m, srnamespace=6, srlimit=200)
            titres += [x['title'] for x in r.get('query', {}).get('search', [])]
        titres = list(dict.fromkeys(titres)); print(nom, len(titres), 'fichiers'); refus = {}; L = []
        for i in range(0, len(titres), 50):
            r = api(action='query', prop='imageinfo', titles='|'.join(titres[i:i + 50]), iiprop='url|size|mime|extmetadata', iiurlwidth=500)
            for p in r.get('query', {}).get('pages', []):
                ii = (p.get('imageinfo') or [None])[0]
                if not ii or ii['mime'] != 'image/jpeg' or min(ii['width'], ii['height']) < 1100: continue
                m = ii.get('extmetadata', {}); lic = texte(m.get('LicenseShortName', {}).get('value'))
                if not LIBRE.match(lic): refus[lic] = refus.get(lic, 0) + 1; continue
                L.append({'titre': p['title'], 'licence': lic, 'auteur': texte(m.get('Artist', {}).get('value'))[:120],
                          'date': texte(m.get('DateTimeOriginal', {}).get('value'))[:20], 'page': ii['descriptionurl'],
                          'url': ii['url'], 'w': ii['width'], 'h': ii['height'], 'vignette': ii['thumburl']})
        print(nom, len(L), 'libres ; écartées :', refus)
        d = sortie / nom; d.mkdir(parents=True, exist_ok=True); cases = []
        for n, x in enumerate(L[:240]):
            b = lire(x['vignette']); time.sleep(.15)
            if not b: continue
            im = Image.open(io.BytesIO(b)).convert('RGB'); im.save(d / f'{n}.jpg', quality=80); x['n'] = n
            c = Image.new('RGB', (240, 260)); im.thumbnail((240, 240)); c.paste(im, ((240 - im.width) // 2, 0))
            ImageDraw.Draw(c).text((4, 244), f"{n}  {x['licence']}  {x['w']}x{x['h']}", fill='white'); cases.append(c)
        for k in range(0, len(cases), 48):
            pl = Image.new('RGB', (240 * 8, 260 * 6))
            for j, c in enumerate(cases[k:k + 48]): pl.paste(c, (240 * (j % 8), 260 * (j // 8)))
            pl.save(sortie / f'planche-{nom}-{k // 48}.jpg', quality=85)
        tout[nom] = L
    (sortie / 'photos.json').write_text(json.dumps(tout, ensure_ascii=False, indent=1))

main(sys.argv[1])
