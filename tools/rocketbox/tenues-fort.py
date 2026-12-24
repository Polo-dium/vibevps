# Tenues du fort des Gones, peintes sur les textures Rocketbox (MIT) avant conversion :
#   ROOT=$(pwd) AVATARS="Professions/Military_Male_02 Professions/Business_Female_01 Professions/Medical_Male_03
#     Professions/Medical_Male_01 Professions/Construction_Female_01 Professions/Business_Male_03 Professions/Business_Male_07" bash tools/rocketbox/download.sh
#   python3 tools/rocketbox/tenues-fort.py && node tools/rocketbox/convert.cjs Fort_Male_01,Fort_Male_02,…
# Treillis bleu nuit sans camouflage ni drapeau, écusson du fort ; tailleur marine à galons ; cheveux gris.
import glob, os, shutil
import cv2, numpy as np
R = os.path.join(os.path.dirname(__file__), '../../client/public/_pv/rb/')

def neuf(a, b):
    shutil.rmtree(R + b, ignore_errors=True)
    shutil.copytree(R + a, R + b); os.rename(f'{R}{b}/Export/{a}.fbx', f'{R}{b}/Export/{b}.fbx')
    return R + b + '/Textures/'
rd = lambda f: cv2.imread(f).astype(np.float32)[:, :, ::-1] / 255
wr = lambda f, i: cv2.imwrite(f, (np.clip(i, 0, 1)[:, :, ::-1] * 255).astype(np.uint8))
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
OR = (0.88, 0.70, 0.26)

t = neuf('Military_Male_02', 'Fort_Male_01')
for f, corps in ((glob.glob(t + '*body*')[0], 1), (glob.glob(t + '*head*')[0], 0)):
    i = rd(f); h, s, _ = cv2.split(cv2.cvtColor(i, cv2.COLOR_RGB2HSV)); L = i.mean(2)
    lisse = cv2.bilateralFilter(cv2.medianBlur((L * 255).astype(np.uint8), 13).astype(np.float32) / 255, 9, 0.12, 6)
    fin = cv2.GaussianBlur(L, (0, 0), 1) - cv2.GaussianBlur(L, (0, 0), 5)
    n = (0.40 + 1.25 * lisse + 0.30 * fin)[..., None] * np.array([0.31, 0.39, 0.45])
    if corps:
        m = np.zeros_like(L); m[433:, :110] = 1; m[433:, 389:] = 1; m = m[..., None]  # les mains
        b = cv2.GaussianBlur(((h > 25) & (h < 48) & (s > 0.17) & (L > 0.42)).astype(np.float32), (0, 0), 2)[..., None]  # chaussures
        n = n * (1 - b) + L[..., None] * np.array([0.30, 0.25, 0.21]) * b
        o = np.ascontiguousarray((i * m + n * (1 - m)).astype(np.float32))
        for x, y in ((88, 283), (424, 283)):
            cv2.rectangle(o, (x - 15, y - 13), (x + 17, y + 36), tuple(float(v) for v in n[y + 44, x]), -1)
            cv2.circle(o, (x + 1, y + 6), 13, (0.93, 0.90, 0.82), -1, cv2.LINE_AA); cv2.circle(o, (x + 1, y + 6), 11, (0.86, 0.33, 0.13), -1, cv2.LINE_AA)
            r = [7.5, 3.1]; p = [(x + 1 + r[k % 2] * np.sin(k * np.pi / 5), y + 6 - r[k % 2] * np.cos(k * np.pi / 5)) for k in range(10)]
            cv2.fillPoly(o, [np.array(p, np.int32)], (0.96, 0.94, 0.88), cv2.LINE_AA)
            for d in (24, 29): cv2.rectangle(o, (x - 7, y + d), (x + 9, y + d + 2), OR, -1)
        cv2.rectangle(o, (248, 299), (264, 316), (0.10, 0.15, 0.19), -1)
        for y in (302, 307, 312): cv2.rectangle(o, (251, y), (262, y + 2), OR, -1)
    else:  # la casquette seule (gris-vert), pas le visage
        v = ((h > 44) & (h < 200) & (s < 0.35)).astype(np.float32)
        v = cv2.GaussianBlur(cv2.morphologyEx(v, cv2.MORPH_CLOSE, np.ones((15, 15))), (0, 0), 1.5)[..., None]
        o = i * (1 - v) + n * v
    wr(f, o)

t = neuf('Business_Female_01', 'Fort_Female_01'); f = glob.glob(t + '*body*')[0]
i = rd(f); L = i.mean(2); S = i.max(2) - i.min(2)
k = ((1 - ss(0.20, 0.32, L)) * (1 - ss(0.08, 0.15, S)))[..., None]; k[:145, :155] = 0; k[:145, 350:] = 0
o = np.ascontiguousarray((i * (1 - k) + k * ((0.055 + L[..., None] * 1.35) * np.array([0.62, 0.86, 1.45]))).astype(np.float32))
for x in (36, 43, 50, 473, 466, 459): cv2.rectangle(o, (x, 140), (x + 3, 256), OR, -1)
for a, c in enumerate(((0.80, 0.25, 0.15), (0.93, 0.90, 0.82), (0.15, 0.55, 0.62), OR)): cv2.rectangle(o, (303 + a * 8, 318), (310 + a * 8, 325), c, -1)
cv2.circle(o, (200, 322), 7, OR, -1, cv2.LINE_AA); wr(f, o)

# le général : costume marine à étoiles, et le visage marqué d'un autre modèle (même dépliage), cheveux ras blancs
t = neuf('Business_Male_03', 'Fort_Male_04'); f = glob.glob(t + '*body*')[0]
i = rd(f); L = i.mean(2); S = i.max(2) - i.min(2)
k = ((1 - ss(0.24, 0.36, L)) * (1 - ss(0.10, 0.18, S)))[..., None]; k[425:] = 0
o = np.ascontiguousarray((i * (1 - k) + k * ((0.05 + L[..., None] * 1.25) * np.array([0.62, 0.86, 1.45]))).astype(np.float32))
g = o[428:512, 180:330]; o[428:512, 180:330] = np.where((g.max(2) - g.min(2) > 0.05)[..., None], g.mean(2, keepdims=True) * np.array([0.22, 0.22, 0.26]), g)  # cravate noire
for y in (400, 408, 416):
    for x0, x1 in ((6, 128), (384, 506)): cv2.rectangle(o, (x0, y), (x1, y + 3), OR, -1)
def etoile(x, y, r):
    cv2.fillPoly(o, [np.array([(x + (r if q % 2 == 0 else r * 0.42) * np.sin(q * np.pi / 5), y - (r if q % 2 == 0 else r * 0.42) * np.cos(q * np.pi / 5)) for q in range(10)], np.int32)], OR, cv2.LINE_AA)
for x in (52, 68, 84, 428, 444, 460): etoile(x, 388, 6)
C = ((0.80, 0.25, 0.15), (0.93, 0.90, 0.82), (0.15, 0.45, 0.62), OR, (0.25, 0.5, 0.3), (0.55, 0.12, 0.2))
for r in range(3):
    for a in range(4): cv2.rectangle(o, (304 + a * 9, 292 + r * 6), (311 + a * 9, 296 + r * 6), C[(a * 5 + r * 3) % 6], -1)
cv2.circle(o, (196, 300), 7, OR, -1, cv2.LINE_AA); wr(f, o)
h = glob.glob(t + '*head*')[0]; wr(h, rd(glob.glob(R + 'Business_Male_07/Textures/*head*')[0]))
for q in glob.glob(t + '*opacity*'): m = cv2.imread(q, cv2.IMREAD_UNCHANGED); m[..., 3] = 0; cv2.imwrite(q, m)

for a, b in (('Medical_Male_03', 'Fort_Male_02'), ('Medical_Male_01', 'Fort_Male_03')):
    f = glob.glob(neuf(a, b) + '*head*')[0]; i = rd(f)
    L = cv2.GaussianBlur(i.mean(2), (0, 0), 1.2); k = 1 - ss(0.30, 0.50, L); k[317:] = 0
    m = np.ones_like(k)  # ni les yeux, ni les lèvres, ni les oreilles
    for y0, y1, x0, x1 in ((131, 163, 190, 335), (163, 192, 225, 300), (200, 213, 222, 296), (150, 216, 104, 140), (150, 216, 370, 404)): m[y0:y1, x0:x1] = 0
    k = (k * cv2.GaussianBlur(m, (0, 0), 2.5))[..., None]
    g = 0.50 + 0.75 * L[..., None] + 1.5 * (i.mean(2) - L)[..., None]
    wr(f, i * (1 - k) + k * g * np.array([1.0, 0.985, 0.96]))
    for q in glob.glob(R + b + '/Textures/*opacity*'):  # mèches
        m = cv2.imread(q, cv2.IMREAD_UNCHANGED); v = m[..., :3].astype(np.float32).mean(2, keepdims=True); m[..., :3] = np.clip(118 + v * 0.95, 0, 235) * np.array([0.96, 0.985, 1.0]); cv2.imwrite(q, m)
neuf('Construction_Female_01', 'Fort_Female_02')
