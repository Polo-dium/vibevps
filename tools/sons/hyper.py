"""Moteur de l'hypersportive : trois boucles et un coup de gaz, tirés
d'enregistrements CC0 de freesound.org (python3 tools/sons/hyper.py).

Une montée en régime n'est pas une boucle : on suit sa hauteur, on la remet à
hauteur CONSTANTE (rééchantillonnage variable), puis on recoud des morceaux
pris au hasard (graine fixe), calés l'un sur l'autre par corrélation, pour que
l'oreille n'entende pas la répétition. Fichier = 0,25 s de fin + boucle +
0,25 s de début (le remplissage du MP3 ne compte pas), lu de 0,3 à 0,3 + durée.
"""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recuperer import page, lire, ecrire, TMP
SR, PAD, DUREE = 44100, 0.25, 6.0

def suivre(x, f0, rebours=False, pas=0.02, n=0.09):
    """hauteur au cours du temps : somme d'harmoniques, de proche en proche
    (à rebours : f0 = hauteur à la FIN, là où les harmoniques sont nettes)"""
    N, out, f = int(n * SR), [], f0
    t = np.arange(0, len(x) / SR - n, pas)
    for a in (t[::-1] if rebours else t):
        s = x[int(a * SR):int(a * SR) + N] * np.hanning(N)
        X = np.log(np.abs(np.fft.rfft(s, 1 << 17)) + 1e-3)
        c = f * np.linspace(0.96, 1.04, 81)
        k = (np.outer(c, np.arange(1, 7)) * (1 << 17) / SR).astype(int)
        f = c[(X[k] * [1, 1, 1, 0.8, 0.6, 0.5]).sum(1).argmax()]
        out.append(f)
    if rebours: out = out[::-1]
    c = np.polyfit(t + n / 2, np.log(out), 4)
    return lambda u: np.exp(np.polyval(c, np.clip(u, t[0] + n / 2, t[-1] + n / 2)))

def aplatir(x, f, cible):
    """relit x pour que sa hauteur f(t) devienne `cible`, et égalise son volume"""
    t = np.arange(len(x)) / SR
    ph = np.concatenate([[0], np.cumsum(f(t)[:-1] / SR)])
    y = np.interp(np.arange(0, ph[-1], cible / SR), ph, x)
    w = int(0.12 * SR); e = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, 'same') + 1e-9)
    return y / e * 0.2

def coudre(y, duree=DUREE, graine=7, fx=0.13, lo=0.34, hi=0.5):
    """boucle de `duree` s cousue de morceaux de y, raccords calés en phase"""
    r = np.random.default_rng(graine); F = int(fx * SR); n = int(duree * SR)
    marge = int(0.02 * SR); a = np.sin(np.linspace(0, np.pi / 2, F)) ** 2
    L = lambda: int(r.uniform(lo, hi) * SR)
    def cale(queue, i):  # décalage qui ressemble le plus à la queue déjà posée
        z = y[i:i + F + marge]
        c = np.correlate(z, queue, 'valid') / np.sqrt(np.convolve(z ** 2, np.ones(F), 'valid') + 1e-9)
        return i + int(c.argmax())
    l = L(); o = y[:l].copy()
    while len(o) < n + F:
        l = L(); i = cale(o[-F:], int(r.uniform(0, len(y) - l - F - marge - 1)))
        s = y[i:i + l + F]
        o = np.concatenate([o[:-F], o[-F:] * (1 - a) + s[:F] * a, s[F:]])
    # fermeture : la fin rejoint le début (cherche la longueur qui s'y raccorde)
    q = o[:F]; z = o[n - marge * 2:n + F]
    c = np.correlate(z, q, 'valid') / np.sqrt(np.convolve(z ** 2, np.ones(F), 'valid') + 1e-9)
    n = n - marge * 2 + int(c.argmax())
    b = o[:n].copy(); b[:F] = o[n:n + F] * (1 - a) + b[:F] * a
    return b

def finir(b, nom, crete=0.8):
    P = int(PAD * SR)
    b = b - b.mean(); b = b / np.sqrt((b ** 2).mean()) * 0.17
    b = np.tanh(b / crete) * crete
    ecrire(nom, np.concatenate([b[-P:], b, b[:P]]), 128)
    print(f'{nom} : {len(b) / SR:.4f} s')

def prendre(sid, t0, t1):
    mp3, titre, url = page(sid)  # (s'arrête si la page ne dit pas CC0)
    x = lire(sid, mp3); print(sid, titre, url)
    return x[int(t0 * SR):int(t1 * SR)]

if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True)
    # ralenti : supercar à l'arrêt, régime stable
    finir(coudre(prendre(478756, 1.2, 5.9)), 'hyper-ralenti')
    # mi-régime : un vrai V12 qui redescend
    x = prendre(484191, 1.4, 2.45); f = suivre(x, 126)
    print('  V12', [round(float(f(u))) for u in (0.05, 0.4, 0.7, 1.0)])
    finir(coudre(aplatir(x, f, 110), graine=3), 'hyper-mi')
    # plein gaz : première d'une supercar, jusqu'au passage de la seconde
    x = prendre(457560, 2.3, 3.52); f = suivre(x, 325, rebours=True)
    print('  gaz', [round(float(f(u))) for u in (0.05, 0.4, 0.8, 1.15)])
    finir(coudre(aplatir(x, f, 250), graine=5), 'hyper-gaz')
    # coup de gaz au démarrage : le même V12, tel quel
    x = prendre(484191, 0, 3.41); n = int(0.5 * SR); x = x / np.abs(x).max() * 0.85
    x[-n:] *= np.linspace(1, 0, n); ecrire('hyper-demarrage', x, 128)
