#!/usr/bin/env python3
# MATIÈRES « PHOTO » FABRIQUÉES HORS LIGNE (14/12/2026) — en attendant des
# scans CC0, des textures 1024 px raccordables (tuile répétée sans couture)
# avec leur carte de normales, écrites dans client/public/matieres/ :
#   <nom>_c.jpg  couleur (sRGB)      <nom>_n.jpg  normales (espace tangent)
# Graine fixe : le fichier ne change pas d'une génération à l'autre.
# Usage : python3 tools/matieres/gen.py [nom…]
import sys, os, math
import numpy as np
import cv2

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'public', 'matieres')
S = 1024


def tile_noise(rng, s, cells):
    """Bruit de valeur raccordable : grille aléatoire (cells × cells) agrandie
    en bicubique avec bouclage, octaves additionnées par l'appelant."""
    g = rng.random((cells, cells)).astype(np.float32)
    g = np.tile(g, (3, 3))
    big = cv2.resize(g, (s * 3, s * 3), interpolation=cv2.INTER_CUBIC)
    return big[s:2 * s, s:2 * s]


def fbm(rng, s, base=4, octaves=6, gain=0.5):
    out = np.zeros((s, s), np.float32)
    amp, tot, cells = 1.0, 0.0, base
    for _ in range(octaves):
        out += tile_noise(rng, s, cells) * amp
        tot += amp
        amp *= gain
        cells *= 2
        if cells > s // 2:
            break
    return out / tot


def wrap_blur(img, k):
    pad = int(math.ceil(k * 3)) + 1
    p = cv2.copyMakeBorder(img, pad, pad, pad, pad, cv2.BORDER_WRAP)
    p = cv2.GaussianBlur(p, (0, 0), k)
    return p[pad:-pad, pad:-pad]


def normals_from_height(h, strength):
    """Carte de normales (espace tangent, +Y = vers le haut de l'image) à
    partir d'une hauteur raccordable (différences centrales bouclées)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def stones(rng, s, n, rmin, rmax, h, col, tones, jitter=0.12):
    """Granulats : petits polygones irréguliers posés en relief (hauteur
    bombée vers le centre), dessinés avec bouclage aux bords."""
    for _ in range(n):
        cx, cy = rng.random() * s, rng.random() * s
        r = rmin + (rmax - rmin) * rng.random() ** 2
        k = 5 + int(rng.random() * 4)
        ang0 = rng.random() * math.tau
        pts = []
        for i in range(k):
            a = ang0 + i * math.tau / k + (rng.random() - 0.5) * 0.6
            rr = r * (0.65 + 0.5 * rng.random())
            pts.append((math.cos(a) * rr, math.sin(a) * rr))
        pts = np.array(pts, np.float32)
        t = tones[int(rng.random() * len(tones))]
        shade = 1 + (rng.random() - 0.5) * 2 * jitter
        c = tuple(float(min(255, v * shade)) for v in t)
        top = 0.55 + 0.45 * rng.random()
        for ox in (-s, 0, s):
            for oy in (-s, 0, s):
                x, y = cx + ox, cy + oy
                if x < -rmax * 2 or y < -rmax * 2 or x > s + rmax * 2 or y > s + rmax * 2:
                    continue
                p = np.round((pts + (x, y)) * 4).astype(np.int32)  # sous-pixel (shift=2)
                cv2.fillPoly(col, [p], c, lineType=cv2.LINE_AA, shift=2)
                cv2.fillPoly(h, [p], top, lineType=cv2.LINE_AA, shift=2)


def asphalte():
    """Enrobé de chaussée (tuile de 4 m) : bitume patiné, granulats gris et
    quelques quartz clairs, bandes plus usées, rapiéçages et fissures, taches."""
    rng = np.random.default_rng(1971)
    col = np.zeros((S, S, 3), np.float32)
    base = fbm(rng, S, 3, 7)
    big = fbm(rng, S, 2, 3)
    col[:] = np.stack([base] * 3, -1) * 22 + np.array([48, 47, 45])
    h = (base * 0.15).astype(np.float32)
    # liant sombre, puis granulats serrés (≈ 75 % de la surface)
    col *= 0.62
    stones(rng, S, 70000, 1.3, 3.4, h, col, [(70, 70, 71), (82, 81, 79), (94, 92, 88), (62, 63, 65), (104, 101, 96)], 0.1)
    stones(rng, S, 3500, 1.2, 2.8, h, col, [(150, 146, 138), (132, 129, 124), (168, 163, 153)], 0.06)
    # micro-pores du liant (1 à 2 px, très sombres)
    pores = (fbm(rng, S, 256, 2) > 0.74).astype(np.float32)
    col *= (1 - pores[..., None] * 0.5)
    h -= pores * 0.3
    # rapiéçages : plaques d'enrobé plus sombre aux bords nets
    for _ in range(3):
        x0, y0 = rng.random() * S, rng.random() * S
        w, hh = 120 + rng.random() * 220, 90 + rng.random() * 160
        m = np.zeros((S, S), np.float32)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                cv2.rectangle(m, (int(x0 + ox), int(y0 + oy)), (int(x0 + ox + w), int(y0 + oy + hh)), 1.0, -1)
        m = wrap_blur(m, 1.2)
        col *= 1 - m[..., None] * 0.18
    # fissures : marches aléatoires sombres, fines
    crack = np.zeros((S, S), np.float32)
    for _ in range(10):
        x, y = rng.random() * S, rng.random() * S
        a = rng.random() * math.tau
        for _ in range(int(80 + rng.random() * 220)):
            a += (rng.random() - 0.5) * 0.7
            nx, ny = x + math.cos(a) * 2.2, y + math.sin(a) * 2.2
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    cv2.line(crack, (int(x + ox), int(y + oy)), (int(nx + ox), int(ny + oy)), 1.0, 1, cv2.LINE_AA)
            x, y = nx % S, ny % S
    col *= 1 - crack[..., None] * 0.55
    h -= crack * 0.5
    # usure et salissures à grande échelle, taches d'huile
    col *= (0.88 + 0.24 * big)[..., None]
    for _ in range(6):
        x, y, r = rng.random() * S, rng.random() * S, 20 + rng.random() * 60
        m = np.zeros((S, S), np.float32)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                cv2.circle(m, (int(x + ox), int(y + oy)), int(r), 1.0, -1, cv2.LINE_AA)
        m = wrap_blur(m, r * 0.5)
        col *= 1 - m[..., None] * 0.22
    return col, h, 5.0


def trottoir():
    """Trottoir lyonnais : asphalte coulé plus fin et plus clair que la
    chaussée (gravillons serrés), poussière, joints de reprise espacés."""
    rng = np.random.default_rng(2610)
    col = np.zeros((S, S, 3), np.float32)
    base = fbm(rng, S, 3, 7)
    big = fbm(rng, S, 2, 3)
    col[:] = np.stack([base] * 3, -1) * 20 + np.array([86, 85, 82])
    h = (base * 0.1).astype(np.float32)
    col *= 0.7
    stones(rng, S, 120000, 0.9, 2.3, h, col, [(98, 97, 94), (112, 110, 106), (126, 124, 118), (88, 88, 87)])
    stones(rng, S, 4000, 0.9, 2.2, h, col, [(170, 166, 158), (150, 146, 140)], 0.08)
    col *= (0.9 + 0.2 * big)[..., None]
    # poussière claire dans les creux
    dust = wrap_blur((fbm(rng, S, 48, 3) > 0.62).astype(np.float32), 1.0)
    col = col * (1 - dust[..., None] * 0.25) + dust[..., None] * 0.25 * np.array([150, 146, 138])
    # un joint de reprise en travers de la tuile
    j = np.zeros((S, S), np.float32)
    cv2.line(j, (0, S // 2), (S, S // 2), 1.0, 2, cv2.LINE_AA)
    col *= 1 - j[..., None] * 0.35
    h -= j * 0.4
    return col, h, 4.0


def sol():
    """Sol nu des places, berges et terrains : stabilisé (terre battue et
    gravier fin), cailloux épars plus gros, plaques de poussière, rigoles.
    Neutre : il module la couleur du terrain (pelouse, dallage, sable)."""
    rng = np.random.default_rng(1871)
    base = fbm(rng, S, 3, 7)
    big = fbm(rng, S, 2, 3)
    col = np.zeros((S, S, 3), np.float32)
    col[:] = np.stack([base] * 3, -1) * 34 + np.array([118, 112, 102])
    h = (base * 0.25).astype(np.float32)
    stones(rng, S, 60000, 0.8, 1.8, h, col, [(132, 125, 113), (104, 99, 91), (146, 140, 128)], 0.1)
    stones(rng, S, 2600, 2.2, 5.5, h, col, [(150, 144, 133), (120, 114, 105), (96, 92, 86), (164, 158, 146)], 0.18)
    col *= (0.86 + 0.28 * big)[..., None]
    # plaques de poussière tassée (lisses, plus claires)
    dust = wrap_blur((fbm(rng, S, 10, 4) > 0.6).astype(np.float32), 4.0)
    col = col * (1 - dust[..., None] * 0.35) + dust[..., None] * 0.35 * np.array([160, 152, 138])
    h = h * (1 - dust * 0.7)
    # rigoles laissées par la pluie
    ri = wrap_blur((np.abs(fbm(rng, S, 6, 4) - 0.5) < 0.012).astype(np.float32), 1.5)
    col *= 1 - ri[..., None] * 0.07
    h -= ri * 0.12
    return col, h, 3.5


def write(name, col, h, strength):
    os.makedirs(OUT, exist_ok=True)
    c = np.clip(col, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(OUT, f'{name}_c.webp'), c[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 82])
    n = normals_from_height(wrap_blur(h, 0.7), strength)
    cv2.imwrite(os.path.join(OUT, f'{name}_n.webp'), cv2.resize(n[..., ::-1], (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 90])
    for suf in ('c', 'n'):
        print(name, suf, os.path.getsize(os.path.join(OUT, f'{name}_{suf}.webp')) // 1024, 'Ko')


ALL = {'asphalte': asphalte, 'trottoir': trottoir, 'sol': sol}
for k in (sys.argv[1:] or ALL):
    write(k, *ALL[k]())
