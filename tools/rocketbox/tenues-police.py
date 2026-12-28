# Agents de la police de quartier, repeints sur les textures Rocketbox (MIT) avant conversion :
#   ROOT=$(pwd) AVATARS="Professions/Police_Male_01 Professions/Security_Female_01" bash tools/rocketbox/download.sh
#   python3 tools/rocketbox/tenues-police.py && node tools/rocketbox/convert.cjs Police_Male_Q1,Police_Female_Q1
# Tenue bleu marine, bande bleue à liserés blancs, POLICE dans le dos et sur la poitrine ; ni drapeau ni écusson d'origine.
import glob, os, shutil
import cv2, numpy as np
R = os.path.join(os.path.dirname(__file__), '../../client/public/_pv/rb/')
def neuf(a, b):
    shutil.rmtree(R + b, ignore_errors=True); shutil.copytree(R + a, R + b); os.rename(f'{R}{b}/Export/{a}.fbx', f'{R}{b}/Export/{b}.fbx'); return R + b + '/Textures/'
rd = lambda f: cv2.imread(f).astype(np.float32)[:, :, ::-1] / 255
wr = lambda f, i: cv2.imwrite(f, (np.clip(i, 0, 1)[:, :, ::-1] * 255).astype(np.uint8))
MARINE = np.array([0.20, 0.27, 0.46], np.float32); BANDE = np.array([0.16, 0.40, 0.86], np.float32)

def texte(i, mot, cx, cy, h, envers=False, k=0.92):
    """mot blanc centré, net (peint 4 × plus grand), lu à l'endroit ou tête en bas (le dos est à l'envers dans l'atlas)"""
    S = 4; f = cv2.FONT_HERSHEY_DUPLEX; (w, hh), _ = cv2.getTextSize(mot, f, 1, 2); e = h * S / hh
    m = np.zeros((int(h * S * 1.5), int(w * e * 1.08) + 8), np.uint8); cv2.putText(m, mot, (4, int(h * S * 1.2)), f, e, 255, max(2, int(e * 3.2)), cv2.LINE_AA)
    if envers: m = m[::-1, ::-1]
    m = cv2.resize(m, (m.shape[1] // S, m.shape[0] // S), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255 * k
    y, x = int(cy - m.shape[0] / 2), int(cx - m.shape[1] / 2); z = i[y:y + m.shape[0], x:x + m.shape[1]]; z[:] = z * (1 - m) + np.array([0.93, 0.95, 0.97]) * m
def bande(i, x0, x1, y, h):
    z = i[y:y + h, x0:x1]; L = z.mean(2, keepdims=True); L = 0.75 + 0.6 * (L - L.mean()) / (L.mean() + 0.02) * 0.5; z[:] = np.clip(BANDE * L, 0, 1)
    for q in (y - 2, y + h): i[q:q + 2, x0:x1] = i[q:q + 2, x0:x1] * 0.2 + 0.72

# --- lui : chemise et casquette bleu clair → marine
t = neuf('Police_Male_01', 'Police_Male_Q1')
for f in (glob.glob(t + '*body*')[0], glob.glob(t + '*head*')[0]):
    i = rd(f); H, s, _ = cv2.split(cv2.cvtColor(i, cv2.COLOR_RGB2HSV)); L = i.mean(2)
    b = ((H > 190) & (H < 235) & (s > 0.16)).astype(np.float32); b = cv2.GaussianBlur(cv2.morphologyEx(b, cv2.MORPH_CLOSE, np.ones((3, 3))), (0, 0), 0.7)[..., None]
    corps = 'body' in f
    if corps:  # écussons et pattes d'épaule recouverts par le tissu voisin
        for x0, y0, x1, y1 in ((56, 254, 94, 282), (418, 252, 452, 288), (198, 186, 228, 202), (284, 186, 314, 202)):
            i[y0:y1, x0:x1] = i[y1:y1 + (y1 - y0), x0:x1][::-1]; b[y0:y1, x0:x1] = 1; L = i.mean(2)
    n = (L[..., None] / 0.42) * MARINE * 0.86
    i = i * (1 - b) + n * b
    if corps:
        bande(i, 172, 340, 268, 11); texte(i, 'POLICE', 300, 243, 11); texte(i, 'POLICE', 254, 100, 20, True); bande(i, 176, 332, 128, 11)
        for x in (74, 436): texte(i, 'POLICE', x, 268, 6)
    wr(f, i)

# --- elle : tenue noire → marine, SECURITY recouvert
t = neuf('Security_Female_01', 'Police_Female_Q1')
f = glob.glob(t + '*body*')[0]; i = rd(f); L = i.mean(2); s = i.max(2) - i.min(2)
mains = np.zeros_like(L); mains[418:, :132] = 1; mains[418:, 384:] = 1
i[116:142, 216:296] = i[142:168, 216:296][::-1]; i[240:256, 192:224] = i[256:272, 192:224][::-1]; L = i.mean(2)
clair = cv2.GaussianBlur(((L > 0.45) & (mains < 1)).astype(np.float32), (0, 0), 1); m = ((1 - mains) * (1 - clair))[..., None]
i = i * (1 - m) + (0.13 + 3.0 * L[..., None]) * MARINE * 1.25 * m
texte(i, 'POLICE', 256, 128, 17, True); bande(i, 186, 326, 152, 10); bande(i, 172, 236, 278, 10); bande(i, 276, 342, 278, 10); texte(i, 'POLICE', 205, 254, 11)
wr(f, i)
f = glob.glob(t + '*hat*')[0]; i = rd(f); i[384:428, 268:350] = i[336:380, 268:350]; L = i.mean(2, keepdims=True); i = (0.14 + 3.0 * L) * MARINE * 1.25; texte(i, 'POLICE', 308, 406, 16); wr(f, i)
