"""Moteur des Formule 1 (28/12/2026, Polo : « des V10, V12 de cette époque-là ») :
la Ferrari F2003-GA (V10) enregistrée au bord de Suzuka en 2003, et un V8 de 2012 pour les
régimes plus bas et le coup de gaz. Mêmes outils que hyper.py ; CC0, licence vérifiée.
    python3 tools/sons/f1.py
Hauteur de référence : la raie la plus forte (demi-ordre d'allumage), ~300 Hz au ralenti,
~760 Hz au rupteur."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hyper import aplatir, coudre, finir, SR, TMP
from recuperer import ecrire, lire
from scipy.signal import butter, sosfiltfilt

def piste(x, f0, f1, pas=0.01, n=0.06, saut=0.03):
    """raie la plus forte, suivie de proche en proche (somme sur trois harmoniques)"""
    N = int(n * SR); t = np.arange(0, len(x) / SR - n, pas); X = np.array([np.abs(np.fft.rfft(x[int(a * SR):int(a * SR) + N] * np.hanning(N), 1 << 16)) for a in t])
    g = np.arange(f0, f1, 1.0); k = lambda h: np.clip((g * h * (1 << 16) / SR).astype(int), 0, X.shape[1] - 1)
    S = np.log(X[:, k(1)] + 1e-3) + 0.8 * np.log(X[:, k(2)] + 1e-3) + 0.5 * np.log(X[:, k(3)] + 1e-3)
    # meilleur chemin (Viterbi) : la hauteur ne saute pas de plus de `saut` par pas
    C = S.copy(); D = np.zeros(S.shape, int); m = max(1, int(saut * f0 / 3))
    for i in range(1, len(t)):
        P = np.stack([np.roll(C[i - 1], j) - 0.02 * abs(j) for j in range(-m, m + 1)]); b = P.argmax(0); C[i] += P[b, np.arange(len(g))]; D[i] = np.arange(len(g)) - (b - m)
    j = int(C[-1].argmax()); out = [j]
    for i in range(len(t) - 1, 0, -1): j = int(np.clip(D[i][j], 0, len(g) - 1)); out.append(j)
    y = g[np.array(out[::-1])]; w = np.ones(7) / 7; y = np.convolve(np.pad(y, 3, 'edge'), w, 'valid')
    return lambda u: np.interp(u, t + n / 2, y)
# licence « publicdomain/zero/1.0 » lue sur la page de chaque son le 28/12/2026
SONS = {14830: ('MSchFerr.aif', 'https://cdn.freesound.org/previews/14/14830_21830-hq.mp3'), 181187: ('F-1raceCar-IdleAndRaceStartDemo.wav', None)}
def prendre(sid, a, b):
    from recuperer import page
    u = SONS[sid][1] or (None if os.path.exists(f'{TMP}/{sid}.mp3') else page(sid)[0])
    return lire(sid, u)[int(a * SR):int(b * SR)]
def passeHaut(x, hz): return sosfiltfilt(butter(4, hz, 'hp', fs=SR, output='sos'), x)

if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True)
    if 'v8' not in sys.argv:
        x = passeHaut(prendre(14830, 1.45, 3.1), 170); f = piste(x, 560, 960); print('  V10', [round(float(f(u))) for u in (0.05, 0.4, 0.8, 1.2, 1.6)])
        finir(coudre(aplatir(x, f, 700), graine=5, lo=0.3, hi=0.5), 'f1-gaz')
        x = passeHaut(prendre(181187, 7.6, 12.6), 120); f = piste(x, 420, 640); print('  V8', [round(float(f(u))) for u in (0.1, 1, 2, 3, 4, 4.9)])
        finir(coudre(aplatir(x, f, 500), graine=3), 'f1-mi')
    # la rouge, tout en V8 (28/12/2026, demande de Polo) : son ralenti et son départ pied au plancher
    x = passeHaut(prendre(181187, 0.2, 4.7), 70); f = piste(x, 245, 325); print('  V8 ralenti', [round(float(f(u))) for u in (0.1, 1, 2, 3, 4)])
    finir(coudre(aplatir(x, f, 285), graine=7), 'f1-v8-ralenti')
    x = passeHaut(prendre(181187, 6.95, 8.05), 130); f = piste(x, 470, 610); print('  V8 à fond', [round(float(f(u))) for u in (0.1, 0.3, 0.5, 0.7, 0.95)])
    finir(coudre(aplatir(x, f, 570), graine=9, lo=0.25, hi=0.4), 'f1-v8-gaz')
    if 'v8' in sys.argv: sys.exit()
    x = prendre(181187, 6.02, 8.3); n = int(0.6 * SR); x = x / np.abs(x).max() * 0.85; x[-n:] *= np.linspace(1, 0, n); x[:200] *= np.linspace(0, 1, 200); ecrire('f1-demarrage', x, 128)
