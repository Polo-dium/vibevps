"""Rafale : moteurs, postcombustion et respiration dans le masque, tirés
d'enregistrements CC0 de freesound.org (python3 tools/sons/rafale.py).

Boucles : 0,3 s de fin + boucle + 0,3 s de début, lues de 0,3 à 0,3 + durée.
Prises du masque : bruit de fond retiré (profil relevé dans les pauses).
"""
import os, sys, numpy as np, scipy.signal as S
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recuperer import page, lire, ecrire, SR, TMP
PAD = 0.3

def prendre(sid, t0, t1):
    mp3, titre, url = page(sid)  # (s'arrête si la page ne dit pas CC0)
    print(f'{sid} | {titre} | {url}')
    return lire(sid, mp3)[int(t0 * SR):int(t1 * SR)]

def egal(x, w=0.5, k=1.0):
    """volume rendu constant (k = 1 : tout à fait)"""
    n = int(w * SR); e = np.sqrt(np.convolve(np.pad(x, n, mode='reflect') ** 2, np.hanning(n) / np.hanning(n).sum(), 'same')[n:-n] + 1e-9)
    return x * (e.mean() / e) ** k

def boucle(x, duree, nom, fx=0.7, kbps=112):
    """la tranche de x dont la fin ressemble le plus au début, en fondu à puissance égale"""
    n, F, P = int(duree * SR), int(fx * SR), int(PAD * SR)
    spec = lambda a: np.log(np.abs(np.fft.rfft(x[a:a + F] * np.hanning(F)))[20:9000].reshape(-1, 20).mean(1) + 1e-6)
    a = min(range(0, len(x) - n - F, int(0.1 * SR)), key=lambda i: np.abs(spec(i) - spec(i + n)).mean())
    y = x[a:a + n + F]; b = y[:n].copy(); u = np.linspace(0, np.pi / 2, F)
    b[:F] = y[n:] * np.cos(u) + b[:F] * np.sin(u)
    b = b / np.sqrt((b ** 2).mean()) * 0.17; b = np.tanh(b / 0.8) * 0.8
    o = ecrire(nom, np.concatenate([b[-P:], b, b[:P]]), kbps)
    print(f'  {nom} : boucle {n / SR:.2f} s, {o // 1024} Ko')

def constant(x, duree, nom, kbps=112, graine=30):
    """GRONDEMENT TENU (30/12/2026, Polo : « tiré d'un avion qu'on voit passer… remis en boucle, une répétition du même son »).
    La prise vient d'un passage : le timbre montait de 390 à 1 200 Hz puis retombait, toutes les 4 s. 1) on rend le timbre le même
    d'un bout à l'autre (enveloppe spectrale lissée ramenée à sa moyenne) ; 2) on retisse une longue boucle avec des morceaux
    pris au hasard dans la prise, en fondus : le grain et les claquements restent, plus rien ne revient à heure fixe."""
    N = 2048; _, _, X = S.stft(x, SR, nperseg=N, noverlap=N * 3 // 4); A = np.log(np.abs(X) + 1e-7)
    B = np.zeros_like(A); m = A.shape[0]
    for i in range(m): w = max(2, i // 6); B[i] = A[max(0, i - w):i + w + 1].mean(0)   # tiers d'octave
    t = 31; noyau = np.hanning(t) / np.hanning(t).sum(); B = np.apply_along_axis(lambda l: np.convolve(np.pad(l, t // 2, mode='reflect'), noyau, 'valid'), 1, B)
    X *= np.exp(np.clip(B.mean(1, keepdims=True) - B, -2.6, 2.6)); x = egal(S.istft(X, SR, nperseg=N, noverlap=N * 3 // 4)[1], 0.15, 0.9)
    r = np.random.default_rng(graine); n, P, g = int(duree * SR), int(PAD * SR), int(0.42 * SR); pas = g // 2; k = round(n / pas); b = np.zeros(k * pas); f = np.sin(np.linspace(0, np.pi, g, endpoint=False)); avant = -1e9
    for i in range(k):
        while True:
            a = int(r.integers(0, len(x) - g))
            if abs(a - avant) > 0.5 * SR: break
        avant = a; b[(np.arange(g) + i * pas) % len(b)] += x[a:a + g] * f
    b = egal(np.tile(b, 3), 0.2, 0.8)[len(b):2 * len(b)]; b = b / np.sqrt((b ** 2).mean()) * 0.17; b = np.tanh(b / 0.8) * 0.8
    print(f'  {nom} : boucle {len(b) / SR:.3f} s, {ecrire(nom, np.concatenate([b[-P:], b, b[:P]]), kbps) // 1024} Ko')

def unique(x, nom, deb=0.02, fin=0.6, crete=0.8, kbps=96):
    x = x / np.abs(x).max() * crete; a, b = int(deb * SR), int(fin * SR)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    print(f'  {nom} : {len(x) / SR:.2f} s, {ecrire(nom, x, kbps) // 1024} Ko')

def nettoyer(x, bruit, k=1.7, fond=0.06):
    N = 2048; _, _, B = S.stft(bruit, SR, nperseg=N); b = np.sqrt((np.abs(B) ** 2).mean(1, keepdims=True))
    _, _, X = S.stft(x, SR, nperseg=N); g = np.maximum(fond, 1 - k * b / (np.abs(X) + 1e-9))
    g = S.medfilt2d(g, (5, 3)); return S.istft(X * g, SR, nperseg=N)[1][:len(x)]

if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True)
    # dans l'habitacle, en vol (F/A-18F) ; un sifflement électrique à 7 kHz retiré
    x = prendre(162445, 44, 56.6)
    for f in (6985, 7010): x = S.filtfilt(*S.iirnotch(f, 18, SR), x)
    boucle(egal(x, 0.8), 8, 'rafale-bord')
    # au sol, ralenti (F-16), puis sa mise en route
    boucle(egal(prendre(322178, 31, 50), 0.8), 6, 'rafale-ralenti')
    unique(prendre(322178, 0.25, 9.5), 'rafale-demarre', 0.25, 2.5)
    # plein régime, à côté de l'avion (F-22 avant le décollage)
    boucle(prendre(187734, 1, 18.6), 7, 'rafale-plein')
    # postcombustion (Eurofighter) : l'allumage, puis le grondement tenu
    x = prendre(162242, 7.6, 14.2)
    unique(x[int(0.4 * SR):int(5.6 * SR)].copy(), 'rafale-allume', 0.12, 2.2)
    constant(x[int(1.2 * SR):], 12.6, 'rafale-pc-tenu')
    # respiration dans un masque, une prise par geste
    x = prendre(426298, 0, 62); fond = np.concatenate([x[int(a * SR):int(b * SR)] for a, b in ((6.55, 7.2), (13.4, 14.4), (17.1, 17.9))])
    x = nettoyer(x, fond)
    for nom, a, b, f in (('masque-inspire-0', 3.45, 6.35, 0.35), ('masque-inspire-1', 10.6, 12.95, 0.3), ('masque-inspire-2', 18.05, 20.75, 0.3), ('masque-expire-0', 1.2, 3.05, 0.25), ('masque-expire-1', 7.35, 9.6, 0.4), ('masque-expire-2', 14.7, 16.95, 0.4)):
        y = x[int(a * SR):int(b * SR)].copy(); y = y / np.sqrt((y ** 2).mean()) * 0.15
        y = np.tanh(y / 0.8) * 0.8; unique(y, nom, 0.03, f, min(0.85, np.abs(y).max()), 80)
