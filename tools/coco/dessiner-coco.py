# Dessine client/public/coco.png (dessin original, graine fixe) — la seule
# dépendance critique du local technique. python3 tools/coco/dessiner-coco.py
import math, random, sys
import cairocffi as cairo
N = 512
s = cairo.ImageSurface(cairo.FORMAT_ARGB32, N, N)
c = cairo.Context(s)
r = random.Random(1978)
cx, cy, R = 256, 262, 196

def forme(k=1.0):
    c.new_path()
    for i in range(181):
        a = i / 180 * 2 * math.pi
        q = R * k * (1 + 0.018 * math.sin(3 * a + 1) + 0.012 * math.sin(7 * a))
        x, y = cx + q * math.cos(a) * 1.02, cy + q * math.sin(a) * 0.97
        (c.line_to if i else c.move_to)(x, y)
    c.close_path()

c.set_line_cap(cairo.LINE_CAP_ROUND)
# fibres qui dépassent
for i in range(150):
    a = r.random() * 2 * math.pi
    l = r.uniform(8, 26)
    d = a + r.uniform(-0.5, 0.5)
    x, y = cx + R * 0.97 * math.cos(a), cy + R * 0.94 * math.sin(a)
    c.set_source_rgba(0.36, 0.22, 0.11, r.uniform(0.7, 1)); c.set_line_width(r.uniform(2, 4.5))
    c.move_to(x, y); c.line_to(x + l * math.cos(d), y + l * math.sin(d)); c.stroke()
forme()
g = cairo.RadialGradient(190, 180, 20, cx, cy, R * 1.1)
g.add_color_stop_rgb(0, 0.72, 0.49, 0.28); g.add_color_stop_rgb(0.55, 0.50, 0.31, 0.16); g.add_color_stop_rgb(1, 0.27, 0.15, 0.07)
c.set_source(g); c.fill_preserve(); c.save(); c.clip()
# fibres du dessus, en méridiens
for i in range(620):
    x0, y0 = r.uniform(50, 460), r.uniform(60, 460)
    dx, dy = x0 - cx, y0 - 60
    n = math.hypot(dx, dy) or 1
    l = r.uniform(14, 46)
    clair = r.random() < 0.45
    c.set_source_rgba(*((0.80, 0.60, 0.38) if clair else (0.24, 0.13, 0.06)), r.uniform(0.12, 0.42))
    c.set_line_width(r.uniform(1.2, 3.2)); c.move_to(x0, y0)
    c.curve_to(x0 + dx / n * l * .5 + r.uniform(-5, 5), y0 + dy / n * l * .5, x0 + dx / n * l * .8, y0 + dy / n * l * .8, x0 + dx / n * l + r.uniform(-6, 6), y0 + dy / n * l)
    c.stroke()
c.restore()
forme(); c.set_source_rgb(0.16, 0.08, 0.04); c.set_line_width(9); c.stroke()

def ovale(x, y, a, b, rot=0):
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(a, b); c.arc(0, 0, 1, 0, 2 * math.pi); c.restore()
# les trois trous d'une noix de coco : deux yeux inquiets et une bouche
for x, rot in ((190, 0.08), (322, -0.08)):
    ovale(x, 232, 40, 47, rot); c.set_source_rgb(0.13, 0.06, 0.03); c.fill()
    ovale(x, 236, 33, 39, rot); c.set_source_rgb(0.99, 0.97, 0.92); c.fill()
    ovale(x + 7, 246, 16, 19); c.set_source_rgb(0.09, 0.05, 0.04); c.fill()
    ovale(x + 1, 238, 6, 7); c.set_source_rgb(1, 1, 1); c.fill()
c.set_source_rgb(0.13, 0.06, 0.03); c.set_line_width(12)
c.move_to(140, 172); c.curve_to(160, 156, 190, 150, 216, 158); c.stroke()
c.move_to(372, 172); c.curve_to(352, 156, 322, 150, 296, 158); c.stroke()
ovale(256, 326, 24, 19); c.set_source_rgb(0.10, 0.04, 0.03); c.fill()
ovale(256, 335, 14, 8); c.set_source_rgb(0.75, 0.30, 0.27); c.fill()
# badge d'employée
c.save(); c.translate(352, 392); c.rotate(-0.2)
c.set_source_rgb(0.12, 0.12, 0.14); c.rectangle(-47, -31, 94, 62); c.fill()
c.set_source_rgb(0.97, 0.97, 0.94); c.rectangle(-42, -26, 84, 52); c.fill()
c.set_source_rgb(0.82, 0.13, 0.17); c.rectangle(-42, -26, 84, 14); c.fill()
c.set_source_rgb(0.1, 0.1, 0.12); c.select_font_face('DejaVu Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(30)
e = c.text_extents('CDI'); c.move_to(-e[2] / 2 - e[0], 21); c.show_text('CDI'); c.restore()
s.write_to_png(sys.argv[1] if len(sys.argv) > 1 else 'client/public/coco.png')
