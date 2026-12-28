#!/usr/bin/env python3
"""LES MUSICIENS DE RUE (28/12/2026) : partitions ORIGINALES écrites ici, jouées par des instruments
synthétisés (cordes pincées de Karplus-Strong, caisse de résonance, anches d'accordéon). Une piste par
instrument : client/public/sons/musique-<morceau>-<instrument>.mp3, et les gestes (instant de chaque note,
place de la main gauche) dans client/src/world/musiciensPartitions.js.
    python3 tools/sons/musiciens.py          (numpy, scipy, ffmpeg ; graines fixes)"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve

SR = 44100
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.join(ICI, '..', '..')
rng = np.random.default_rng(1978)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
NOM = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(s):
    o = NOM[s[0]]; k = 1
    while s[k] in '#b': o += 1 if s[k] == '#' else -1; k += 1
    return o + 12 * (int(s[k:]) + 1)

# ---------------------------------------------------------------- cordes
def corde(m, dur, vel, brillant=0.5, chevalet=0.16, soutien=1.0, etouffe=0.0, desaccord=0.0):
    """une corde pincée : boucle à retard (Karplus-Strong) avec perte dans l'aigu, retard fractionnaire, deux
    polarisations à peine désaccordées ; `etouffe` : la main lève la pression (pompe manouche)"""
    n = int((dur + 0.35) * SR); f = hz(m + desaccord / 100); out = np.zeros(n)
    for pol, (cts, amp, dec) in enumerate([(-0.7, 0.6, 1.0), (0.9, 0.4, 0.55)]):
        P = SR / (f * 2 ** (cts / 1200)); ex = np.zeros(n); L = int(P)
        b = rng.standard_normal(L); b = lfilter([1 - (0.78 - 0.5 * brillant * vel)], [1, -(0.78 - 0.5 * brillant * vel)], np.concatenate([b, b]))[L:]
        tri = np.minimum(np.arange(L) / (L * chevalet), (L - np.arange(L)) / (L * (1 - chevalet))); ex[:L] = 0.55 * b / (np.abs(b).max() + 1e-9) + 0.75 * (np.diff(tri, prepend=0) * L * chevalet * 0.6)
        k = max(1, int(P * chevalet)); e2 = ex.copy(); e2[k:] -= ex[:-k]; ex = e2 # (point d'attaque : creux dans les harmoniques)
        a = 0.5 * (0.32 - 0.16 * brillant) * min(1, 260 / f) ** 0.8; T60 = max(0.25, soutien * dec * (5.2 - 0.042 * (m - 40) * 1.6)); g = 10 ** (-3 / (T60 * f))
        # boucle : filtre symétrique [a, 1-2a, a] (retard 1) et retard fractionnaire linéaire
        D = P - 1; N = int(D); fr = D - N; h = np.convolve([a, 1 - 2 * a, a], [1 - fr, fr]) * g
        den = np.zeros(N + 4); den[0] = 1; den[N:N + 4] -= h
        out += amp * lfilter([1], den, ex)
    t = np.arange(n) / SR; env = np.ones(n); rel = int(dur * SR); q = 0.035 if etouffe else 0.09
    env[rel:] = np.exp(-(t[rel:] - dur) / q)
    if etouffe: env *= np.exp(-t * etouffe)
    return out * env * vel

def caisse(x, modes, direct=0.55, graine=3):
    """la table et l'air de la caisse : quelques modes amortis, plus un nuage de modes serrés dans l'aigu"""
    r = np.random.default_rng(graine); n = int(0.22 * SR); t = np.arange(n) / SR; ir = np.zeros(n)
    for f, a, q in modes: ir += a * np.sin(2 * np.pi * f * t) * np.exp(-t * np.pi * f / q)
    for _ in range(70): f = r.uniform(550, 5200); ir += 0.05 * (900 / f) ** 0.6 * r.choice([-1, 1]) * np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t * np.pi * f / 34)
    ir /= np.sqrt((ir ** 2).sum()); return direct * x + 0.5 * fftconvolve(x, ir)[:len(x)]

GUITARE = [(98, 1.0, 14), (196, 0.8, 22), (236, 0.5, 26), (392, 0.35, 30), (520, 0.22, 30)]
BASSE = [(62, 1.0, 9), (104, 0.9, 14), (172, 0.5, 18), (262, 0.3, 22), (410, 0.15, 24)]

def bruit(n, bas, haut, t, amp):
    s = butter(2, [bas, haut], 'band', fs=SR, output='sos'); return amp * sosfilt(s, rng.standard_normal(n)) * np.exp(-np.arange(n) / SR / t)

# ---------------------------------------------------------------- accordéon
def anche(m, dur, vel, rouge=(-13, 0, 14)):
    """trois anches (registre musette) : le battement lent fait le son de guinguette"""
    n = int((dur + 0.12) * SR); t = np.arange(n) / SR; out = np.zeros(n)
    env = np.minimum(1, t / 0.028) ** 1.4 * np.clip((dur + 0.05 - t) / 0.05, 0, 1); env *= 0.86 + 0.14 * np.exp(-t / 0.12)
    for c, a in zip(rouge, (0.8, 1.0, 0.75)):
        f = hz(m + c / 100); ph = 2 * np.pi * f * t + rng.uniform(0, 6.28); s = np.zeros(n)
        for h in range(1, 26):
            if f * h > 11000: break
            w = h ** -0.72 * (0.55 if h % 2 == 0 else 1) * (1 + 1.1 * np.exp(-((f * h - 1350) / 520) ** 2) + 0.7 * np.exp(-((f * h - 2900) / 700) ** 2)) * np.exp(-f * h / (3600 + 2600 * vel))
            s += w * np.sin(h * ph + 0.35 * h * h * 0.1)
        out += a * s
    k = bruit(min(n, 1200), 900, 5200, 0.004, 0.32); out[:len(k)] += k # le bouton
    return out * env * vel * 0.3

# ---------------------------------------------------------------- pose sur la bande
class Piste:
    def __init__(s, duree): s.x = np.zeros(int((duree + 2) * SR)); s.jeu = []
    def pose(s, t, son, geste=None):
        i = int(max(0, t) * SR); n = min(len(son), len(s.x) - i); s.x[i:i + n] += son[:n]
        if geste is not None: s.jeu.append([round(t, 3), *geste])
hum = lambda k: float(rng.normal(0, k))

# ============================================== 1. « QUAI DU SOIR », guitare seule (la mineur, picking)
ACC = { # basse, basse alternée, cordes du milieu, case de la main gauche
 'Am': (45, 52, [52, 57, 60], 1), 'F': (41, 48, [53, 57, 60], 1), 'C': (48, 43, [52, 55, 60], 2), 'G': (43, 50, [50, 55, 59], 2), 'Dm': (50, 45, [57, 62, 57], 2),
 'E7': (40, 47, [50, 56, 59], 1), 'Em': (40, 47, [52, 55, 59], 2), 'G/B': (47, 43, [50, 55, 59], 2), 'Am7': (45, 52, [55, 60, 55], 5), 'Fmaj': (41, 48, [52, 57, 60], 3)}
A = [('Am', 'E5:1.5 C5:.5 D5:1 E5:1'), ('F', 'C5:2 A4:1 B4:.5 C5:.5'), ('C', 'G4:1.5 C5:.5 E5:1.5 D5:.5'), ('G', 'D5:3 B4:1'),
     ('Am', 'C5:1 B4:.5 A4:1.5 E5:1'), ('F', 'F5:1.5 E5:.5 C5:2'), ('Dm', 'D5:1 F5:1 E5:1 D5:1'), ('E7', 'B4:2 G#4:1 B4:1')]
A2 = [('Am', 'E5:1 A5:1 G5:.5 E5:.5 D5:1'), ('Fmaj', 'C5:1.5 E5:.5 A4:2'), ('C', 'G4:1 C5:1 E5:.5 G5:.5 E5:1'), ('G', 'D5:2 E5:1 D5:1'),
      ('Am', 'C5:1 E5:1 A5:1.5 G5:.5'), ('Dm', 'F5:1 E5:1 D5:2'), ('E7', 'E5:.5 D5:.5 B4:1 G#4:2'), ('Am', 'A4:4')]
B = [('C', 'E5:1 G5:2 E5:1'), ('G/B', 'D5:1.5 B4:.5 D5:2'), ('Am7', 'C5:1 E5:1 A5:2'), ('Em', 'G5:1.5 F#5:.5 E5:2'),
     ('F', 'A5:1 G5:.5 F5:.5 E5:1 C5:1'), ('C', 'E5:2 G4:1 C5:1'), ('Dm', 'F5:1 E5:.5 D5:.5 A4:2'), ('E7', 'G#4:1 B4:1 E5:2')]
def guitare_seule():
    bpm = 96; T = 60 / bpm; forme = A + A2 + B + A2[:7] + [('Am', 'A4:4')]; p = Piste((len(forme) * 4 + 4) * T); t0 = 0.4
    for b, (acc, mel) in enumerate(forme):
        bas, alt, mil, cas = ACC[acc]; t = t0 + b * 4 * T; fin = b == len(forme) - 1; ral = 1 + (0.05 * max(0, b - len(forme) + 3))
        u, chante = 0, {}
        for q in mel.split():
            n, d = q.split(':'); chante[round(u, 2)] = (midi(n), float(d)); u += float(d)
        nu = 0.86 + 0.14 * np.sin(b * 0.8)
        for k in range(8):
            q = k / 2; tt = t + q * T * ral + hum(0.006)
            if q in chante:
                m, d = chante[q]; p.pose(tt + 0.008, corde(m, min(3.4, d * T * 1.25), 0.92 * nu + hum(0.04), 0.62, 0.2, 1.1), ('m', cas + max(0, (m - 69) // 3)))
            if k in (0, 4): p.pose(tt, corde(bas if k == 0 else alt, 1.9 * T, 0.72 * nu, 0.35, 0.22, 0.9), ('b', cas))
            elif q not in chante and not fin: p.pose(tt, corde(mil[[0, 0, 1, 2, 0, 1, 2, 1][k]], 1.4 * T, 0.4 * nu + hum(0.05), 0.45, 0.24, 0.9), ('i', cas))
        if b and forme[b - 1][0] != acc and rng.random() < 0.4: p.pose(t - 0.07, bruit(3000, 1500, 5000, 0.02, 0.012)) # (les doigts glissent sur les cordes filées)
    for i, m in enumerate([45, 52, 57, 60, 64, 69, 76]): p.pose(t0 + ((len(forme) - 1) * 4 + 2) * T + i * 0.075, corde(m, 4, 0.6, 0.5, 0.2, 1.2), ('i', 1))
    p.x = caisse(p.x, GUITARE); return p, T, len(forme) * 4 * T + 4.5

# ============================================== 2. « LA VALSE DES TRABOULES », accordéon, guitare, contrebasse
VA = [('Dm', 'A4 - D5 - F5 -'), ('Dm', 'A5 - - G#5 A5 F5'), ('Gm', 'G5 - D5 - Bb4 -'), ('Gm', 'G4 - - - A4 Bb4'), ('A7', 'C#5 - E5 - G5 -'), ('A7', 'Bb5 A5 G5 E5 C#5 A4'), ('Dm', 'D5 - F5 E5 D5 C#5'), ('Dm', 'D5 - - - A4 -'),
      ('Dm', 'D5 E5 F5 G5 A5 B5'), ('D7', 'C6 - A5 - F#5 -'), ('Gm', 'Bb5 - - A5 G5 F#5'), ('Gm', 'G5 - D5 - Bb4 -'), ('Dm', 'A4 D5 F5 A5 F5 D5'), ('A7', 'C#5 E5 G5 Bb5 A5 G5'), ('Dm', 'F5 E5 D5 C#5 D5 -'), ('Dm', 'D5 - - - . .')]
VB = [('F', 'C5 - F5 - A5 -'), ('F', 'A5 - - Bb5 A5 G5'), ('C7', 'G5 - E5 - C5 -'), ('C7', 'Bb5 - - A5 G5 E5'), ('Gm', 'D5 G5 Bb5 D6 Bb5 G5'), ('C7', 'E5 G5 Bb5 C6 Bb5 G5'), ('F', 'A5 - F5 - C5 -'), ('F', 'F5 - - - - -'),
      ('D7', 'F#5 - A5 - C6 -'), ('D7', 'C6 Bb5 A5 F#5 D5 C5'), ('Gm', 'Bb4 - D5 - G5 -'), ('Gm', 'Bb5 - - - G5 -'), ('Dm', 'F5 A5 D6 A5 F5 D5'), ('A7', 'E5 G5 C#6 G5 E5 C#5'), ('Dm', 'D5 - - C#5 D5 E5'), ('A7', 'C#5 - - - - -')]
# le chorus de guitare, sur la grille de la première partie
VS = ['D4 F4 A4 D5 F5 E5', 'D5 A4 F4 A4 D5 F5', 'G5 F5 D5 Bb4 G4 Bb4', 'D5 - Bb4 A4 G4 -', 'E4 G4 Bb4 C#5 E5 G5', 'A5 G5 E5 C#5 Bb4 G4', 'F4 A4 D5 F5 E5 D5', 'A4 - - G#4 A4 -',
      'D5 F5 A5 F5 D5 A4', 'C5 F#4 A4 C5 Eb5 D5', 'Bb4 D5 G5 A5 Bb5 A5', 'G5 D5 Bb4 G4 F#4 G4', 'A4 D5 F5 A5 G#5 A5', 'G5 E5 C#5 A4 G4 E4', 'F4 E4 D4 F4 A4 C#5', 'D5 - - - - -']
GRILLE = { # basse, quinte, pompe, case
 'Dm': (38, 33, [57, 62, 65], 5), 'Gm': (31, 38, [58, 62, 67], 3), 'A7': (33, 40, [55, 61, 64], 5), 'D7': (38, 33, [54, 60, 66], 5), 'F': (29, 36, [57, 60, 65], 5), 'C7': (36, 31, [58, 64, 67], 8)}
def valse():
    bpm = 178; T = 60 / bpm; intro = [('Dm', ''), ('Dm', ''), ('A7', ''), ('A7', '')]
    forme = [(a, '', 'i') for a, _ in intro] + [(a, m, 'A') for a, m in VA] + [(a, m, 'B') for a, m in VB] + [(a, VS[i], 'S') for i, (a, _) in enumerate(VA)] + [(a, m, 'B2') for a, m in VB[8:]] + [(a, m, 'A2') for a, m in VA]
    D = (len(forme) * 3 + 6) * T; acd, gui, cb = Piste(D), Piste(D), Piste(D); t0 = 0.3
    for b, (acc, mel, ou) in enumerate(forme):
        bas, qui, pom, cas = GRILLE[acc]; t = t0 + b * 3 * T; fin = b == len(forme) - 1; swing = 0.012
        # contrebasse : un temps par mesure, fondamentale puis quinte ; chromatisme pour amener l'accord suivant
        prem = b == 0 or forme[b - 1][0] != acc; m = bas if prem else qui
        cb.pose(t + hum(0.005), corde(m + 0, (2.6 if fin else 1.7) * T, 0.95, 0.12, 0.3, 0.42) , ('b', m)); cb.pose(t, bruit(2500, 60, 900, 0.012, 0.16))
        if not fin and forme[b + 1][0] != acc and b % 2: n = GRILLE[forme[b + 1][0]][0]; cb.pose(t + 2 * T, corde(n + (1 if n < m else -1), 0.8 * T, 0.6, 0.12, 0.3, 0.4), ('b', n))
        # guitare : pompe sur 2 et 3, ou le chorus
        if ou == 'S': jouer = [(k, q) for k, q in enumerate(mel.split()) if q not in '-.']
        else: jouer = []
        for k, q in jouer:
            L = 1
            while k + L < 6 and mel.split()[k + L] == '-': L += 1
            n = midi(q); gui.pose(t + k * T / 2 + (swing if k % 2 else 0) + hum(0.004), corde(n, L * T / 2 * 1.05, 0.95 + hum(0.05), 0.85, 0.12, 0.8), ('m', max(1, min(12, (n - 62) // 2 + 3))))
        if ou != 'S':
            for k in ((1, 2) if not fin else (1,)):
                for i, n in enumerate(pom): gui.pose(t + k * T + i * 0.007 + hum(0.003), corde(n, 0.2 * T if not fin else 1.6, 0.62 - 0.06 * i, 0.62, 0.16, 0.8, etouffe=0 if fin else 9), ('p', cas) if i == 0 else None)
        # accordéon
        if ou not in ('S', 'i') and mel:
            L = mel.split(); k = 0
            while k < 6:
                if L[k] in '-.': k += 1; continue
                e = 1
                while k + e < 6 and L[k + e] == '-': e += 1
                m = midi(L[k]); d = e * T / 2 * (0.93 if e < 3 else 0.97) * (3 if fin else 1); tt = t + k * T / 2 + hum(0.004); v = 0.8 + 0.12 * (k == 0) + 0.1 * (ou[0] == 'B') + hum(0.02)
                if ou == 'A2' and e >= 2 and k == 0 and b % 2 == 0: acd.pose(tt - 0.045, anche(m + 1, 0.05, 0.5)) # (petite note de guinguette)
                acd.pose(tt, anche(m, d, v), ('m', m))
                if ou in ('B2', 'A2') and e >= 2: # à la tierce ou à la sixte, dans l'accord
                    ch = [x + o for x in GRILLE[acc][2] for o in (-12, 0, 12)]; s = [x for x in ch if 3 <= m - x <= 9]; s and acd.pose(tt, anche(max(s), d, v * 0.55))
                k += e
        elif ou == 'S': # il laisse la place : deux accords posés
            for n in pom[:2]: acd.pose(t + T, anche(n, 1.7 * T, 0.24), ('m', n) if n == pom[0] else None)
    cb.x = caisse(sosfilt(butter(2, 1500, 'low', fs=SR, output='sos'), cb.x), BASSE, 0.5, 5); gui.x = caisse(gui.x, GUITARE, 0.6, 4); return {'accordeon': acd, 'guitare': gui, 'contrebasse': cb}, T, len(forme) * 3 * T + 2.5

def ecrire(nom, x, duree, lufs):
    n = int(duree * SR); x = x[:n] - x[:n].mean(); f = int(0.8 * SR); x[-f:] *= np.linspace(1, 0, f) ** 1.5; x = np.tanh(x / (np.percentile(np.abs(x), 99.7) + 1e-9) * 0.75) * 0.9
    w = '/tmp/_m.wav'; from scipy.io import wavfile; wavfile.write(w, SR, (x * 32000).astype(np.int16)); s = os.path.join(RACINE, 'client/public/sons', f'musique-{nom}.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=11', '-ar', '32000', '-ac', '1', '-b:a', '56k', s], check=True); print(nom, round(duree, 1), 's', os.path.getsize(s) // 1024, 'Ko')

if __name__ == '__main__':
    g, tg, dg = guitare_seule(); v, tv, dv = valse()
    ecrire('quai-guitare', g.x, dg, -18)
    for k, l in (('accordeon', -18), ('guitare', -19), ('contrebasse', -18)): ecrire(f'valse-{k}', v[k].x, dv, l)
    jeu = {'quai': {'titre': 'Quai du soir', 'duree': round(dg, 2), 'temps': round(tg, 4), 'mesure': 4, 'debut': 0.4, 'pistes': {'guitare': g.jeu}},
           'valse': {'titre': 'La valse des traboules', 'duree': round(dv, 2), 'temps': round(tv, 4), 'mesure': 3, 'debut': 0.3, 'pistes': {k: p.jeu for k, p in v.items()}}}
    for m in jeu.values():
        for k, l in m['pistes'].items(): l.sort(key=lambda q: q[0]); m['pistes'][k] = ' '.join(f"{int(round(q[0] * 100))}{q[1]}{int(q[2])}" for q in l)
    open(os.path.join(RACINE, 'client/src/world/musiciensPartitions.js'), 'w').write('// GÉNÉRÉ par tools/sons/musiciens.py : ne pas modifier à la main. Notes : « centièmes de seconde, geste, place ».\nexport const MORCEAUX = ' + json.dumps(jeu, ensure_ascii=False, indent=1) + ';\n')

# ============================================== petits bruits de la rue : pièce qui tombe, cran de la statue
def petits():
    from scipy.io import wavfile
    def sauver(nom, x):
        wavfile.write('/tmp/_p.wav', SR, (np.clip(x / np.abs(x).max() * 0.8, -1, 1) * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_p.wav', '-ac', '1', '-b:a', '80k', os.path.join(RACINE, 'client/public/sons', nom + '.mp3')], check=True)
    for k in range(3): # une pièce dans le chapeau : elle tinte, rebondit, s'assoit sur les autres
        n = int(1.1 * SR); t = np.arange(n) / SR; x = np.zeros(n); f0 = [5150, 5820, 6480][k]
        for q, (d, a) in enumerate([(0, 1), (0.115, 0.55), (0.19, 0.4), (0.238, 0.27), (0.268, 0.18), (0.288, 0.12)]):
            i = int(d * SR); u = t[:n - i]; s = sum(w * np.sin(2 * np.pi * f0 * r * (1 + 0.004 * q) * u + rng.uniform(0, 6)) * np.exp(-u * e) for r, w, e in ((1, 1, 16), (1.37, 0.7, 22), (1.94, 0.5, 30), (2.51, 0.3, 40), (0.52, 0.18, 34)))
            x[i:] += a * s; b = bruit(900, 2500, 9000, 0.003, 0.7 * a); x[i:i + 900] += b
        sauver(f'piece-{k}', x)
    n = int(0.12 * SR); x = np.zeros(n) # un cran d'automate
    for d, a in ((0, 1), (0.022, 0.6)): i = int(d * SR); b = bruit(2600, 700, 4200, 0.006, 1); x[i:i + 2600] += a * b; u = np.arange(n - i) / SR; x[i:] += 0.5 * a * np.sin(2 * np.pi * 1240 * u) * np.exp(-u * 160)
    sauver('cliquet', x)

if __name__ == '__main__': petits()
