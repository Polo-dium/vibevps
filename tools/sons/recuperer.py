#!/usr/bin/env python3
"""Sons enregistrés du jeu : télécharge des sons CC0 de freesound.org (aperçu
MP3 haute qualité, sans compte), vérifie la licence sur la page du son, les
découpe (attaque repérée, fondu de fin), normalise, et écrit client/public/sons/
+ la table de SOURCES-ECHANTILLONS.md. Dépend de ffmpeg et numpy.
  python3 tools/sons/recuperer.py [nom ...]     (sans nom : tout le manifeste)
Manifeste : nom -> (id freesound, genre, options)
  genre 'coup'   : un son ponctuel — max = durée gardée, pre = avance sur l'attaque
  genre 'boucle' : boucle sans couture — t0 = début, dur = longueur ; le fichier
                   = 0,3 s de fin + boucle + 0,3 s de début (lire de 0,3 à 0,3 + dur)
  genre 'pas'    : n pas découpés dans un enregistrement de marche -> nom-0..n-1
"""
import os, re, subprocess, sys, html, json
import numpy as np
SR = 44100
ICI = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ICI, '..', '..', 'client', 'public', 'sons')
TMP = '/tmp/sons-brut'
M = {
  'tonnerre-proche-0': (2689, 'coup', dict(max=11)),
  'tonnerre-proche-1': (534023, 'coup', dict(max=11)),
  'tonnerre-loin-0': (581125, 'coup', dict(max=13, seuil=0.03, pre=0.4)),
  'tonnerre-loin-1': (486557, 'coup', dict(max=13, seuil=0.03, pre=0.4)),
  'passe-0': (171447, 'entier', dict(max=5.4)),
  'passe-1': (465397, 'entier', dict(max=9)),
  'passe-mouille': (462862, 'entier', dict(max=5.7)),
  'cloche': (378799, 'coup', dict(max=4.4)),
  'coq': (435508, 'coup', dict(max=2.2)),
  # les cristaux de Chamonix (world/cristaux.js, ui/cristaux.js)
  # la forêt des Veilleurs (world/foret, 31/12/2026)
  'foret-chute': (188295, 'boucle', dict(t0=5.0, dur=9.0)),
  'foret-torrent': (415151, 'boucle', dict(t0=4.0, dur=11.0)),
  'foret-sous-eau': (504641, 'boucle', dict(t0=8.0, dur=12.0)),
  'foret-gouttes': (234554, 'boucle', dict(t0=4.0, dur=14.0)),
  'foret-galop': (479704, 'boucle', dict(t0=2.0, dur=4.0)),
  'foret-plongeon': (637823, 'coup', dict(max=3.2)),
  'foret-brasse': (438845, 'pas', dict(n=3, dur=0.8)),
  'foret-grogne-0': (222523, 'coup', dict(max=4.2)),
  'foret-grogne-1': (368255, 'coup', dict(max=3.6)),
  'foret-rugit': (398908, 'coup', dict(max=4.5)),
  'foret-douce': (546761, 'coup', dict(max=3.6)),
  'foret-insecte': (760564, 'coup', dict(max=0.3)),
  'foret-visqueux': (751340, 'coup', dict(max=0.3)),
  'burin': (587904, 'pas', dict(n=3, dur=0.55)),
  'four-ouvre': (524312, 'coup', dict(max=2.4)),
  'cristal': (639429, 'coup', dict(max=2.8)),
  'eclat': (878614, 'coup', dict(max=1.7)),
  'tir-ak': (163457, 'coup', dict(max=0.6)),
  'tir-pompe': (163455, 'coup', dict(max=0.7)),
  'tir-pistolet': (163456, 'coup', dict(max=0.46)),
  'tir-sniper': (163460, 'coup', dict(max=0.67)),
  'tir-fusil': (427598, 'coup', dict(max=0.9)),
  'tir-smg': (258198, 'coup', dict(max=0.23)),
  'tir-kar': (49513, 'coup', dict(max=2.2)),
  'roquette': (521377, 'coup', dict(max=1.4)),
  'explosion-0': (235968, 'coup', dict(max=4.5)),
  'explosion-1': (136765, 'coup', dict(max=3.6)),
  'recharge': (256912, 'coup', dict(max=3.4, seuil=0.04)),
  'pompe-arme': (677662, 'coup', dict(max=0.62)),
  # gestes de rechargement (23/12/2026, client/src/player/recharges.js) : un bruit par geste
  'chargeur-ak-sort': (674742, 'extrait', dict(t0=0.0, dur=0.38)),
  'chargeur-ak-entre': (674742, 'extrait', dict(t0=0.84, dur=0.44)),
  'culasse-ak': (675008, 'extrait', dict(t0=0.2, dur=0.5)),
  'chargeur-sort': (379978, 'extrait', dict(t0=0.0, dur=0.32)),
  'chargeur-entre': (379977, 'extrait', dict(t0=0.0, dur=0.42)),
  'culasse-claque': (263513, 'extrait', dict(t0=3.0, dur=0.3)),
  'culasse-ar': (263513, 'extrait', dict(t0=3.4, dur=0.52)),
  'cartouche-tube': (108793, 'extrait', dict(t0=0.06, dur=0.32)),
  'pompe-recule': (449614, 'extrait', dict(t0=0.0, dur=0.2)),
  'pompe-avance': (449614, 'extrait', dict(t0=0.28, dur=0.2)),
  'roquette-enfile': (725401, 'extrait', dict(t0=3.95, dur=0.95)),
  'roquette-calee': (725401, 'extrait', dict(t0=5.95, dur=0.6)),
  # char Leclerc (world/chars.js)
  'char-ralenti': (572294, 'boucle', dict(t0=56.0, dur=6.0)),
  'char-roule': (329800, 'boucle', dict(t0=3.0, dur=8.0)),
  'char-tir': (127845, 'coup', dict(max=4.2)),
  'klaxon': (434878, 'coup', dict(max=0.85)),
  'choc': (237375, 'coup', dict(max=2.8)),
  # chocs en voiture (23/12/2026) : violents contre un mur, tôle contre tôle, petits coups, frottement
  'choc-fort-0': (592388, 'coup', dict(max=2.4)),
  'choc-fort-1': (332058, 'coup', dict(max=0.9)),
  'choc-fort-2': (332057, 'coup', dict(max=1.3)),
  'choc-tole-0': (329516, 'coup', dict(max=1.1)),
  'choc-tole-1': (726486, 'coup', dict(max=1.4)),
  'choc-tole-2': (321482, 'coup', dict(max=1.0)),
  'choc-petit-0': (340539, 'coup', dict(max=0.44)),
  'choc-petit-1': (332056, 'coup', dict(max=0.31)),
  'choc-frotte': (641048, 'coup', dict(max=1.2)),
  # décor qui casse (23/12/2026) : chaises et tables, tôle et vélo, arbre
  'casse-bois-0': (115919, 'coup', dict(max=1.8)),
  'casse-bois-1': (115924, 'coup', dict(max=1.8)),
  'casse-bois-2': (115918, 'coup', dict(max=1.5)),
  'casse-metal-0': (581596, 'coup', dict(max=1.9)),
  'casse-metal-1': (262927, 'coup', dict(max=1.3)),
  'casse-metal-2': (78483, 'coup', dict(max=1.7)),
  'arbre-craque': (520720, 'coup', dict(max=1.7)),
  'arbre-chute': (438343, 'coup', dict(max=2.6, seuil=0.5, pre=0.25)),
  'lame': (60024, 'coup', dict(max=0.5)),
  'lame-touche': (442769, 'coup', dict(max=0.75)),
  'pas': (459964, 'pas', dict(n=4, dur=0.32)),
  # neige : croûte dure qui craque (montagne), bottes dans une neige plus fine (ville)
  'pas-neige': (559459, 'pas', dict(n=8, dur=0.55, neige=True)),
  'pas-neige-fine': (613849, 'pas', dict(n=5, dur=0.42, neige=True)),
  # hélicoptère : passage de pales d'un UH-60 en stationnaire ; cabine d'un Robinson ; mise en route
  'helico-dehors': (854493, 'boucle', dict(t0=0.32, dur=1.9, fx=0.3)),
  'helico-bord': (862786, 'boucle', dict(t0=24, dur=9, fx=0.6)),
  'helico-demarre': (559340, 'extrait', dict(t0=2, dur=9)),
  'feuilles': (378725, 'boucle', dict(t0=8, dur=8)),
  'branches': (637566, 'boucle', dict(t0=15, dur=8)),
  'ville': (330427, 'boucle', dict(t0=60, dur=10)),
  'eau': (318064, 'boucle', dict(t0=15, dur=8)),
  'tel-cloche': (456433, 'coup', dict(max=3.2)),
  'tel-decroche': (616840, 'coup', dict(max=0.8)),
  'tel-raccroche': (513849, 'coup', dict(max=1.3)),
  'interphone': (479977, 'coup', dict(max=0.45)),
  # métier à bras (canuts) : un coup par temps du geste, et l'atelier entendu de la rue
  'metier-bis': (582994, 'extrait', dict(t0=3.93, dur=0.26)),
  'metier-tan': (582994, 'extrait', dict(t0=3.57, dur=0.26)),
  'metier-claque': (582994, 'extrait', dict(t0=4.25, dur=0.25)),
  'metier-pan': (582994, 'extrait', dict(t0=4.67, dur=0.42)),
  'metier-loin': (582994, 'boucle', dict(t0=2.5, dur=11.64, fx=0.25)),
  'roule': (320228, 'boucle', dict(t0=18, dur=6)),
  # repas chez Dédé (24/12/2026, world/repas.js)
  'repas-couvert-0': (463902, 'extrait', dict(t0=1.05, dur=0.6)),
  'repas-couvert-1': (463902, 'extrait', dict(t0=2.18, dur=0.5)),
  'repas-couvert-2': (463902, 'extrait', dict(t0=3.65, dur=0.6)),
  'repas-verse': (44775, 'extrait', dict(t0=3.5, dur=2.6)),
  'repas-verre': (218333, 'extrait', dict(t0=1.66, dur=0.4)),
  'repas-assiette': (370298, 'coup', dict(max=1.0)),
  'repas-gorgee': (320139, 'extrait', dict(t0=1.5, dur=0.8)),
  'repas-chaise': (219677, 'extrait', dict(t0=0.3, dur=1.0)),
}
def curl(u, dest=None):
    a = ['curl', '-s', '-m', '60', '-A', 'Mozilla/5.0', '-L', u]
    if dest: a += ['-o', dest]
    r = subprocess.run(a, capture_output=True)
    return r.stdout
def page(sid):
    p = os.path.join(TMP, f'{sid}.html')
    if not os.path.exists(p) or os.path.getsize(p) < 5000:
        curl(f'https://freesound.org/s/{sid}/', p)
    s = open(p, errors='replace').read()
    if 'publicdomain/zero/1.0' not in s: raise SystemExit(f'{sid} : licence CC0 non trouvée sur la page')
    mp3 = re.search(r'https://cdn\.freesound\.org/previews/[^"]*-hq\.mp3', s).group(0)
    titre = html.unescape(re.search(r'<title>([^<]*)', s).group(1)).replace('Freesound - ', '').strip()
    url = re.search(r'property="og:url" content="([^"]*)"', s)
    return mp3, titre, (url.group(1) if url else f'https://freesound.org/s/{sid}/')
def lire(sid, mp3):
    p = os.path.join(TMP, f'{sid}.mp3')
    if not os.path.exists(p) or os.path.getsize(p) < 2000: curl(mp3, p)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def ecrire(nom, x, kbps=96):
    x = np.clip(x, -1, 1).astype(np.float32)
    w = os.path.join(TMP, nom + '.f32'); x.tofile(w)
    dest = os.path.join(OUT, nom + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', w, '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', dest], check=True)
    return os.path.getsize(dest)
def env(x, n=441): # enveloppe (max par tranches de 10 ms)
    k = len(x) // n
    return np.abs(x[:k * n]).reshape(k, n).max(axis=1)
def fondu(x, fin=0.08, deb=0.003):
    x = x.copy(); a = int(deb * SR); b = min(len(x), int(fin * SR))
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 2
    return x
def coup(x, max=2, pre=0.012, seuil=0.08):
    e = env(x); pk = e.max()
    i = int(np.argmax(e > pk * seuil)) * 441
    i0 = int(i - pre * SR); i0 = 0 if i0 < 0 else i0
    y = x[i0:i0 + int(max * SR)]
    y = fondu(y, fin=min(0.35, max * 0.3))
    return y / (np.abs(y).max() + 1e-9) * 0.89
def entier(x, max=9):
    y = fondu(x[:int(max * SR)], fin=0.5, deb=0.25)
    return y / (np.abs(y).max() + 1e-9) * 0.89
def extrait(x, t0=0, dur=1): # un passage choisi dans un enregistrement plus long
    y = fondu(x[int(t0 * SR):int((t0 + dur) * SR)], fin=0.12, deb=0.01)
    return y / (np.abs(y).max() + 1e-9) * 0.89
def boucle(x, t0=5, dur=8, fx=0.8):
    n = int(dur * SR); f = int(fx * SR); i = int(t0 * SR)
    if i + n + f > len(x): i = len(x) - n - f - 1
    y = x[i:i + n].copy(); suite = x[i + n:i + n + f]
    k = np.linspace(0, 1, f)
    y[:f] = y[:f] * np.sqrt(k) + suite * np.sqrt(1 - k) # raccord à puissance égale
    y = y / (np.sqrt(np.mean(y * y)) + 1e-9) * 0.09 # même niveau efficace pour toutes les boucles
    p = int(0.3 * SR)
    return np.concatenate([y[-p:], y, y[:p]])
def coupeBas(x, hz=110): # sans le grondement du micro
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * np.clip((f - hz * 0.6) / (hz * 0.4), 0, 1), len(x))
def pasNeige(x, n, dur): # tous les pas de la prise, puis les plus craquants, ramenés au même niveau
    l = pas(coupeBas(x), 60, dur); note = []
    for y in l:
        S = np.abs(np.fft.rfft(y)) ** 2; f = np.fft.rfftfreq(len(y), 1 / SR); e = env(y)
        note.append(S[f > 1800].sum() / S.sum() + 0.5 * min(1, np.mean(e[8:30]) / 0.25)) # (un claquement sec sans craquement derrière : non)
    out = []
    for i in sorted(range(len(l)), key=lambda i: -note[i])[:n]:
        y = l[i] / (np.sqrt(np.mean(l[i] ** 2)) + 1e-9) * 0.095; out.append(np.tanh(y * 1.15) / 1.15)
    return out
def pas(x, n=4, dur=0.32):
    e = env(x); pk = np.sort(e)[-20:].mean(); out = []; j = 0
    while j < len(e) - 5 and len(out) < n + 2:
        if e[j] > pk * 0.45 and (j < 3 or e[j - 3:j].max() < pk * 0.2):
            i0 = max(0, j * 441 - int(0.01 * SR)); y = fondu(x[i0:i0 + int(dur * SR)], fin=0.1)
            out.append(y / (np.abs(y).max() + 1e-9) * 0.8); j += int(dur * 100)
        j += 1
    return out[1:n + 1] if len(out) > n else out[:n]
def main():
    os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    noms = sys.argv[1:] or list(M)
    infos = {}
    jp = os.path.join(ICI, 'sources.json')
    if os.path.exists(jp): infos = json.load(open(jp))
    for nom in noms:
        sid, genre, o = M[nom]
        mp3, titre, url = page(sid); x = lire(sid, mp3)
        if genre == 'pas':
            neige = o.pop('neige', False); l = pasNeige(x, **o) if neige else pas(x, **o); tailles = [ecrire(f'{nom}-{i}', y) for i, y in enumerate(l)]
            d = f'{len(l)} pas'; t = sum(tailles)
        else:
            y = {'coup': coup, 'extrait': extrait, 'entier': entier, 'boucle': boucle}[genre](x, **o)
            t = ecrire(nom, y, 80 if genre == 'boucle' else 96); d = f'{len(y) / SR:.2f} s'
        infos[nom] = dict(id=sid, titre=titre, url=url, genre=genre, duree=d, octets=t)
        print(f'{nom:20s} {d:>9s} {t / 1024:6.0f} Ko  {titre[:60]}')
    json.dump(infos, open(jp, 'w'), indent=1, ensure_ascii=False)
    with open(os.path.join(OUT, 'SOURCES-ECHANTILLONS.md'), 'w') as f:
        f.write('# Échantillons enregistrés (tools/sons/recuperer.py)\n\nTous en Creative Commons 0 (domaine public), pris sur freesound.org, licence vérifiée sur la page de chaque son.\n\n| Fichier | Son d\'origine | Découpe |\n| --- | --- | --- |\n')
        for nom in sorted(infos):
            v = infos[nom]; f.write(f"| `{nom}` | {v['titre']} — {v['url']} | {v['genre']}, {v['duree']} |\n")
    print('total', sum(v['octets'] for v in infos.values()) // 1024, 'Ko')
if __name__ == '__main__': main()
