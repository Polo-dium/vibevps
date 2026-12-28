# Assemble les carreaux de tools/photo-ville.mjs : python3 tools/photo-ville.py <dossier> <sortie.webp> [côté]
import sys; from PIL import Image, ImageEnhance
d, out, S = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 3072
N = 12; k = S // N; W = Image.new('RGB', (k * N, k * N), (120, 118, 108))
for j in range(N):
    for i in range(N):
        try: W.paste(Image.open(f'{d}/{j}_{i}.jpg').convert('RGB').resize((k, k), Image.LANCZOS), (i * k, j * k))
        except FileNotFoundError: print('manque', j, i)
W = ImageEnhance.Contrast(ImageEnhance.Color(W).enhance(1.12)).enhance(1.08); W.save(out, quality=72, method=6); print(out, W.size)
