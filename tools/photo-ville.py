# Assemble les carreaux de tools/photo-ville.mjs : python3 tools/photo-ville.py <dossier> <sortie.webp> [côté]
import sys; from PIL import Image, ImageEnhance
d, out, S = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 3072
N = 12; k = S // N; W = Image.new('RGB', (k * N, k * N), (120, 118, 108))
for j in range(N):
    for i in range(N):
        try: W.paste(Image.open(f'{d}/{j}_{i}.jpg').convert('RGB').resize((k, k), Image.LANCZOS), (i * k, j * k))
        except FileNotFoundError: print('manque', j, i)
# hors de la ville bâtie, la vraie photo aérienne de la ville légère (client/public/couronne/sol-pres.webp, ±8 192 m)
from PIL import ImageDraw, ImageFilter
B = Image.open('client/public/couronne/sol-pres.webp').convert('RGB'); q = B.width / 16384; c = B.width / 2
B = B.crop((round(c - 3500 * q), round(c - 3500 * q), round(c + 3500 * q), round(c + 3500 * q))).resize(W.size, Image.LANCZOS)
VILLE = [(400, 0), (330, 62), (272, 132), (276, 290), (292, 330), (264, 420), (262, 900), (292, 1080), (372, 1146), (460, 1140), (500, 1112), (640, 1146), (700, 1106), (900, 1104), (1000, 1010), (1003, 66), (1120, 60), (1196, 12), (1196, 0)]
M = Image.new('L', W.size, 0); ImageDraw.Draw(M).polygon([(x * W.width / 1200, y * W.width / 1200) for x, y in VILLE], fill=255); M = M.filter(ImageFilter.GaussianBlur(W.width / 150)); W = Image.composite(W, ImageEnhance.Brightness(B).enhance(0.84), M)
W = ImageEnhance.Contrast(ImageEnhance.Color(W).enhance(1.12)).enhance(1.08); W.save(out, quality=72, method=6); print(out, W.size)
