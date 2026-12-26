"""OBJETS SIMREADY (NVIDIA, CC BY 4.0) → JEU. MESHOPT=<…/meshopt_simplifier.js> python3 tools/objets/cuire.py <brut> <sortie> <lot>
Des modèles de 0,1 à 2,5 millions de triangles ; le jeu en garde quelques milliers et UNE image par lot :
 1. on ne garde que ce qui se voit de dehors (rayons), sans la visserie, puis allègement par quadriques ;
 2. dépliage commun à tout le lot (xatlas) ;
 3. chaque pixel va lire le modèle D'ORIGINE (rayon le long de la normale) : couleur de la matière, creux
    (occlusion), relief vu d'en haut ; alpha = brillance (moins de 0,5 : peinture, plastique ; plus : métal).
Sortie : <lot>.bin (en-tête JSON + sommets quantifiés) et <lot>.webp, lus par client/src/world/fort/objets.js."""
import glob, json, os, struct, subprocess, sys, tempfile, time
import numpy as np, trimesh, xatlas, fast_simplification
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade, Gf
LOTS = {
    # nom : (triangles, visserie retirée sous … m, tour en degrés autour de la verticale)
    'infirmerie': (1024, {'lit': ('bed_hospital_standard_a02', 6500, 0.030), 'radio': ('Xray_machine_XrayArmRack_a01', 7000, 0.030), 'table': ('Xray_machine_buckyTable_a01', 1500, 0.030)}),
    'atelier': (1024, {'leve': ('equipment_liftTable_scissorMobile_a01', 4800, 0.028), 'servante': ('equipment_rolling_tool_cabinet_a01', 3600, 0.022), 'moteur': ('engineAssembly_v12_engine_a01', 9500, 0.030)}),
}
rng = np.random.default_rng(26)
norm = lambda v: v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def matiere(mm, racine):
    """(image couleur linéaire, échelle uv, couleur moyenne, rugosité, métal, transparent)"""
    r = dict(img=None, ech=(1, 1), c=np.array([0.5, 0.5, 0.5]), rug=0.5, met=0.0, nom=mm.GetPath().name)
    ici = os.path.join(racine, 'payloads')
    for p in Usd.PrimRange(mm.GetPrim(), Usd.TraverseInstanceProxies()):
        if not p.IsA(UsdShade.Shader): continue
        s = UsdShade.Shader(p); I = {i.GetBaseName(): i.Get() for i in s.GetInputs()}; q = s.GetShaderId()
        if q == 'UsdPreviewSurface':
            if I.get('diffuseColor') is not None: r['c'] = np.array(I['diffuseColor'])
            if I.get('roughness') is not None: r['rug'] = float(I['roughness'])
            if I.get('metallic') is not None: r['met'] = float(I['metallic'])
        elif q == 'UsdTransform2d' and I.get('scale') is not None: r['ech'] = tuple(I['scale'])
        elif q == 'UsdUVTexture' and I.get('file') is not None:
            f = I['file'].resolvedPath or os.path.normpath(os.path.join(ici, I['file'].path)); f = f if os.path.exists(f) else os.path.join(racine, 'Textures', os.path.basename(f))
            if not os.path.exists(f): continue
            b = os.path.basename(f).lower(); a = np.asarray(Image.open(f).convert('RGB'), np.float32) / 255
            if '_alb' in b or 'albedo' in p.GetName().lower() or 'color' in p.GetName().lower(): r['img'] = lin(a); r['c'] = r['img'].mean((0, 1))
            elif '_orm' in b: m = a.mean((0, 1)); r['rug'] = float(m[1]); r['met'] = float(m[2])
    return r

def charger(brut, n):
    racine = f'{brut}/{n}/simready_usd'; st = Usd.Stage.Open(glob.glob(f'{racine}/sm_*.usd')[0]); xc = UsdGeom.XformCache(); V, T, UV, MA, mats, cle, base = [], [], [], [], [], {}, 0
    for p in Usd.PrimRange(st.GetPseudoRoot(), Usd.TraverseInstanceProxies()):
        if not p.IsA(UsdGeom.Mesh): continue
        m = UsdGeom.Mesh(p); v = np.array(m.GetPointsAttr().Get(), np.float64); c = np.array(m.GetFaceVertexCountsAttr().Get()); i = np.array(m.GetFaceVertexIndicesAttr().Get())
        X = np.array(xc.GetLocalToWorldTransform(p)); v = v @ X[:3, :3] + X[3, :3]
        pv = UsdGeom.PrimvarsAPI(p).GetPrimvar('st'); uv = np.array(pv.ComputeFlattened(), np.float32) if pv and pv.HasValue() else np.zeros((len(i), 2), np.float32)
        if len(uv) != len(i): uv = uv[i] if len(uv) == len(v) else np.zeros((len(i), 2), np.float32)
        deb = np.concatenate([[0], np.cumsum(c)[:-1]]); f = np.repeat(np.arange(len(c)), c - 2); k = np.concatenate([np.arange(x - 2) for x in c]) if c.max() > 4 else np.concatenate([np.arange(x - 2) for x in [0]]) if False else np.arange(len(f)) - np.repeat(np.concatenate([[0], np.cumsum(c - 2)[:-1]]), c - 2)
        co = np.stack([deb[f], deb[f] + k + 1, deb[f] + k + 2], 1)
        fm = np.zeros(len(c), int); subs = UsdShade.MaterialBindingAPI(p).GetMaterialBindSubsets()
        def num(q):
            mm = UsdShade.MaterialBindingAPI(q).ComputeBoundMaterial()[0]; nm = mm.GetPath().name if mm else ''
            if nm not in cle: cle[nm] = len(mats); mats.append(matiere(mm, racine) if mm else dict(img=None, ech=(1, 1), c=np.array([.5] * 3), rug=.5, met=0., nom=nm))
            return cle[nm]
        if subs:
            for s in subs: fm[np.array(s.GetIndicesAttr().Get())] = num(s.GetPrim())
        else: fm[:] = num(p)
        V.append(v); T.append(i[co] + base); UV.append(uv[co]); MA.append(fm[f]); base += len(v)
    V = np.concatenate(V); T = np.concatenate(T); UV = np.concatenate(UV); MA = np.concatenate(MA)
    V = V[:, [0, 2, 1]] * [1, 1, -1]  # (axe Z en haut → Y en haut)
    V -= [(V[:, 0].min() + V[:, 0].max()) / 2, V[:, 1].min(), (V[:, 2].min() + V[:, 2].max()) / 2]
    ok = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) > 1e-14
    # sommets confondus soudés (positions au dixième de millimètre)
    _, a, inv = np.unique(np.round(V * 1e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); T = inv.reshape(-1)[T]; V = V[a]
    ok &= (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    return V, T[ok], UV[ok], MA[ok], mats

def rayons(m, o, d, loin=1e9): return m.ray.intersects_first(o, d) if loin > 1e8 else m.ray.intersects_location(o, d, multiple_hits=False)

def visibles(m, n=140, g=420):
    """triangles touchés par des faisceaux parallèles venus de toutes parts (pas de dessous)"""
    vu = np.zeros(len(m.faces), bool); c = m.bounds.mean(0); R = np.linalg.norm(m.extents) / 2 * 1.02; i = np.arange(n) + 0.5
    y = 1 - 1.35 * i / n; a = i * np.pi * (3 - 5 ** .5); D = np.stack([np.cos(a) * np.sqrt(np.maximum(0, 1 - y * y)), y, np.sin(a) * np.sqrt(np.maximum(0, 1 - y * y))], 1)
    q = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + .5) / g * 2 - 1
    for d in D:
        u = norm(np.cross(d, [0.3, 0.1, 0.9])); v = np.cross(d, u); j = q + rng.uniform(-1, 1, q.shape) / g
        t = m.ray.intersects_first(c + d * R * 1.5 + (j[:, :1] * u + j[:, 1:] * v) * R, np.tile(-d, (len(q), 1))); vu[t[t >= 0]] = True
    return vu

def alleger(V, T, but, vis):
    m = trimesh.Trimesh(V, T, process=False); vu = visibles(m)
    # une pièce (composante) est gardée si elle se voit ; la visserie part
    lab = trimesh.graph.connected_component_labels(m.face_adjacency, node_count=len(T)); n = lab.max() + 1
    vue = np.bincount(lab, vu, n) > 0; lo = np.full((n, 3), 1e9); hi = -lo
    for k in range(3): np.minimum.at(lo, lab, V[T[:, k]]); np.maximum.at(hi, lab, V[T[:, k]])
    grand = np.linalg.norm(hi - lo, axis=1) > vis; gard = vue[lab] & grand[lab]
    # dans une pièce : les triangles cachés loin de tout triangle vu sont retirés (intérieurs)
    vs = np.zeros(len(V), bool); vs[T[vu]] = True
    for _ in range(2): t = vs[T].any(1); vs[T[t]] = True
    gard &= vs[T].any(1); G = T[gard]; u, inv = np.unique(G, return_inverse=True); P = V[u]; G = inv.reshape(-1, 3)
    print('   pièces', n, '→', int((vue & grand).sum()), '· triangles', len(T), '→', len(G), end=' ')
    if len(G) > but * 12: P, G = fast_simplification.simplify(P.astype(np.float32), G.astype(np.int32), target_count=int(but * 12), agg=3); P = P.astype(np.float64)
    print('→', len(G), end=' ')
    with tempfile.TemporaryDirectory() as d:
        n = np.zeros_like(P); f = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]])
        for k in range(3): np.add.at(n, G[:, k], f)
        P.astype('<f4').tofile(f'{d}/p.f32'); G.astype('<u4').tofile(f'{d}/i.u32'); norm(n).astype('<f4').tofile(f'{d}/n.f32')
        print(subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'simplifier.mjs'), os.environ['MESHOPT'], d, str(but)], capture_output=True, text=True, check=True).stdout.strip(), end=' ')
        G = np.fromfile(f'{d}/o.u32', '<u4').reshape(-1, 3).astype(np.int64)
    m2 = trimesh.Trimesh(P, G, process=False); A = m2.area; v = visibles(m2, 260, 520); print(f'· vus {v.sum()}, {A:.1f} → {m2.area_faces[v].sum():.1f} m²', end=' '); G = G[v] # (l'envers et l'intérieur prenaient l'essentiel de l'image)
    u, inv = np.unique(G, return_inverse=True); P = P[u]; G = inv.reshape(-1, 3)
    a = np.linalg.norm(np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]), axis=1); G = G[a > 1e-9]
    print('→', len(G)); return P, G, gard

def aretes(P, G, angle=42):
    """sommets dédoublés aux arêtes vives, normales pondérées par l'aire et l'angle"""
    fn = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]); fu = norm(fn); co = np.cos(np.radians(angle)); N = np.zeros((len(G), 3, 3)); par = [[] for _ in range(len(P))]
    for f, t in enumerate(G):
        for k in range(3): par[t[k]].append((f, k))
    for L in par:
        if not L: continue
        f = np.array([a for a, _ in L]); s = (fu[f] @ fu[f].T) > co
        nn = norm(s.astype(float) @ fn[f] + fu[f] * 1e-9)
        for j, (a, k) in enumerate(L): N[a, k] = nn[j]
    q = np.concatenate([np.round(P[G].reshape(-1, 3) * 1e5), np.round(N.reshape(-1, 3) * 200)], 1).astype(np.int64); _, a, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return P[G].reshape(-1, 3)[a], N.reshape(-1, 3)[a], inv.reshape(-1, 3)

def pixels(uv, G, S):
    """pour chaque pixel couvert (avec un liseré) : triangle et poids"""
    tri = np.full((S, S), -1, int); W = np.zeros((S, S, 3)); D = np.full((S, S), 1e9); X = uv[G] * S
    for f, t in enumerate(X):
        x0, y0 = np.floor(t.min(0) - 2).astype(int).clip(0); x1, y1 = np.ceil(t.max(0) + 2).astype(int).clip(max=S - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
        if abs(d) < 1e-9: continue
        a = ((t[1, 1] - t[2, 1]) * (gx - t[2, 0]) + (t[2, 0] - t[1, 0]) * (gy - t[2, 1])) / d; b = ((t[2, 1] - t[0, 1]) * (gx - t[2, 0]) + (t[0, 0] - t[2, 0]) * (gy - t[2, 1])) / d; w = np.stack([a, b, 1 - a - b], -1)
        wc = np.maximum(w, 0); wc /= wc.sum(-1, keepdims=True); p = wc @ t; e = np.hypot(p[..., 0] - gx, p[..., 1] - gy); z = D[y0:y1 + 1, x0:x1 + 1]; ok = (e < 2.2) & (e < z)
        z[ok] = e[ok]; tri[y0:y1 + 1, x0:x1 + 1][ok] = f; W[y0:y1 + 1, x0:x1 + 1][ok] = wc[ok]
    return tri, W

def cuire(P, N, G, uv, S, H, HT, HUV, HMA, mats, tri, W, img):
    hm = trimesh.Trimesh(H, HT, process=False); fn = hm.face_normals; j, i = np.nonzero(tri >= 0); f = tri[j, i]; w = W[j, i][:, :, None]
    p = (P[G[f]] * w).sum(1); n = norm((N[G[f]] * w).sum(1)); ep = 0.018 + 0.012 * np.linalg.norm(hm.extents)
    q = np.zeros_like(p); dist = np.full(len(p), 1e9); t = np.full(len(p), -1); o = p + n * ep
    def plan(t, o, d): a = H[HT[t, 0]]; nn = fn[t]; return ((a - o) * nn).sum(1) / np.where(np.abs((d * nn).sum(1)) < 1e-9, 1e-9, (d * nn).sum(1))
    for e in (0.12 * ep, 0.35 * ep, ep): # (de tout près d'abord : de loin le rayon partait parfois d'une autre pièce)
        r = np.nonzero(t < 0)[0]
        if not len(r): break
        oo = p[r] + n[r] * e; a = hm.ray.intersects_first(oo, -n[r]); g = np.nonzero(a >= 0)[0]; d = plan(a[g], oo[g], -n[r][g]); bon = (d < 2.4 * e) & ((fn[a[g]] * n[r][g]).sum(1) > 0.15); g = g[bon]; t[r[g]] = a[g]; dist[r[g]] = d[bon] + (ep - e)
    raté = t < 0
    if raté.any(): # le plus proche, à défaut
        from scipy.spatial import cKDTree
        cen = H[HT].mean(1); t[raté] = cKDTree(cen).query(p[raté])[1]; dist[raté] = ep
    q = o - n * dist[:, None]; hn = fn[t] * np.sign((fn[t] * n).sum(1))[:, None]; hn[raté] = n[raté]
    # couleur : image de la matière au point touché
    A, B, C = H[HT[t, 0]], H[HT[t, 1]], H[HT[t, 2]]; v0, v1, v2 = B - A, C - A, q - A; d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1); d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1); de = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    b1 = ((d11 * d20 - d01 * d21) / de).clip(0, 1); b2 = ((d00 * d21 - d01 * d20) / de).clip(0, 1); st = HUV[t, 0] * (1 - b1 - b2)[:, None] + HUV[t, 1] * b1[:, None] + HUV[t, 2] * b2[:, None]
    col = np.zeros((len(p), 3)); br = np.zeros(len(p))
    for k, m in enumerate(mats):
        s = HMA[t] == k
        if not s.any(): continue
        if m['img'] is not None: h, l = m['img'].shape[:2]; x = (st[s] * m['ech']); col[s] = m['img'][((1 - x[:, 1] % 1) * h).astype(int) % h, (x[:, 0] % 1 * l).astype(int) % l] * 0.6 + m['c'] * 0.4
        else: col[s] = m['c']
        poli = float(np.clip(1 - m['rug'], 0.05, 0.95)); br[s] = 0.52 + 0.46 * poli if m['met'] > 0.5 else 0.46 * poli
        if m['met'] > 0.5: col[s] = col[s] * 0.62 + 0.03  # (un métal réfléchit plus qu'il ne diffuse)
        if 'glass' in m['nom'] or 'trans' in m['nom']: col[s] = [0.05, 0.07, 0.08]; br[s] = 0.45
    # creux : 40 rayons courts, et le sol
    K = 40; oc = np.zeros(len(p)); r = 0.16 + 0.10 * np.linalg.norm(hm.extents)
    for k in range(K):
        d = norm(rng.normal(size=p.shape)); d = norm(d + hn * 1.02); oo = q + hn * 0.0025; t2 = hm.ray.intersects_first(oo, d); h = t2 >= 0; x = np.full(len(p), 1e9)
        if h.any(): x[h] = np.maximum(0, plan(t2[h], oo[h], d[h]))
        s = np.where(d[:, 1] < -1e-3, oo[:, 1] / np.maximum(1e-3, -d[:, 1]), 1e9); oc += np.clip(1 - np.minimum(x, s + 0.05) / r, 0, 1) ** 0.7
    ao = 1 - 0.86 * oc / K
    # relief : ce que la vraie normale reçoit d'en haut, rapporté à celle du modèle allégé (éclairée par le jeu)
    rel = ((0.62 + 0.38 * hn[:, 1]) / (0.62 + 0.38 * n[:, 1])).clip(0.55, 1.6); lat = 1 + 0.16 * ((hn - n) @ norm(np.array([0.55, 0.0, 0.83])))
    img[j, i, :3] = (col * (ao * rel * lat)[:, None]).clip(0, 1); img[j, i, 3] = br

def lot(brut, sortie, nom):
    S, OBJ = LOTS[nom]; t0 = time.time(); L = []; at = xatlas.Atlas()
    for n, (src, but, vis) in OBJ.items():
        print(nom, n); V, T, UV, MA, mats = charger(brut, src); P, G, g = alleger(V, T, but, vis); P2, N2, G2 = aretes(P, G); L.append((n, P2, N2, G2, V, T[g], UV[g], MA[g], mats)); at.add_mesh(P2.astype(np.float32), G2.astype(np.uint32), N2.astype(np.float32))
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.0; co.max_cost = 5.0; co.normal_seam_weight = 0.4; po = xatlas.PackOptions(); po.resolution = S; po.padding = 2; po.bilinear = True; po.create_image = False
    # densité : la plus forte qui tient dans UNE image
    a, b = 40.0, 700.0
    for _ in range(9):
        po.texels_per_unit = (a + b) / 2; at.generate(co, po); ok = at.atlas_count == 1 and at.width <= S and at.height <= S; a, b = (po.texels_per_unit, b) if ok else (a, po.texels_per_unit)
    po.texels_per_unit = a; at.generate(co, po); print(f'{a:.0f} px/m, {at.width}×{at.height}, remplissage {at.utilization:.2f}'); img = np.zeros((S, S, 4)); tete = {}; octets = b''
    for k, (n, P, N, G, V, T, UV, MA, mats) in enumerate(L):
        vm, g, uv = at[k]; P, N = P[vm], N[vm]; uv = uv * [at.width / S, at.height / S] if uv.max() <= 1.0001 else uv / S; tri, W = pixels(uv, g, S); cuire(P, N, g, uv, S, V, T, UV, MA, mats, tri, W, img); print('  ', n, len(P), 'sommets', len(g), 'triangles', f'{time.time() - t0:.0f} s')
        lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2'); e = np.round(N * 127).astype('i1'); u = np.round(uv.clip(0, 1) * 65535).astype('<u2'); I = g.astype('<u2' if len(P) < 65536 else '<u4')
        assert len(P) < 65536; bl = q.tobytes(); bl += b'\0' * (-len(bl) % 4); e4 = np.concatenate([e, np.zeros((len(e), 1), 'i1')], 1).tobytes(); bi = I.tobytes(); bi += b'\0' * (-len(bi) % 4)
        tete[n] = dict(o=len(octets), v=len(P), i=int(g.size), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi]); octets += bl + e4 + u.tobytes() + bi
    # pixels vides : couleur des voisins (sinon un liseré noir revient avec les réductions)
    from scipy.ndimage import distance_transform_edt
    vide = img[..., :3].sum(-1) == 0; ij = distance_transform_edt(vide, return_distances=False, return_indices=True); img = img[tuple(ij)]
    import cv2
    m8 = (srgb(img[..., :3]) * 255 + .5).astype(np.uint8); m8 = cv2.medianBlur(m8, 3) # (points isolés)
    im = np.concatenate([m8 / 255, img[..., 3:]], -1); os.makedirs(sortie, exist_ok=True)
    Image.fromarray((im * 255 + .5).astype(np.uint8), 'RGBA').save(f'{sortie}/{nom}.webp', quality=86, alpha_quality=80, method=6, exact=True)
    h = json.dumps(tete, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{sortie}/{nom}.bin', 'wb').write(struct.pack('<4sI', b'OBJ1', len(h)) + h + octets)
    print(nom, os.path.getsize(f'{sortie}/{nom}.bin') // 1024, 'Ko +', os.path.getsize(f'{sortie}/{nom}.webp') // 1024, 'Ko')
if __name__ == '__main__':
    for n in sys.argv[3:] or LOTS: lot(sys.argv[1], sys.argv[2], n)
