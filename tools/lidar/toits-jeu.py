#!/usr/bin/env python3
"""VRAIS TOITS DE LYON — format du jeu (17/12/2026).

Entrées : toits-brut.json.gz (tools/lidar/toits.py : volumes de toiture 3D
2018 de la Métropole de Lyon, Lambert-93, Licence Ouverte 2.0) et
lyon-osm.json (branche osm-data : les emprises du jeu).

Pour chaque immeuble OSM : HAUTEUR DE FAÇADE réelle (gouttière), HAUTEUR DU
TOIT (faîtage − gouttière) et toit PLAT ou EN PENTE, d'après les volumes qui
recouvrent son emprise (médianes pondérées par l'aire). Pour les toits en
pente : les immeubles mitoyens de hauteur voisine sont réunis en ÎLOTS, dont
on calcule le SQUELETTE DROIT (tools/lidar/toits-squelette.cjs) — un pan par
gouttière, faîtages le long des rues, croupes aux angles, noues vers les
cours, et pas de croupe contre un mur mitoyen : le toit continue chez le
voisin. Chaque immeuble garde les pans de son îlot découpés par son emprise,
avec en chaque sommet d = distance à la gouttière ; le client en tire la
hauteur (y = gouttière + min(pente × d, hauteur du toit)).

Sortie toits.bin : format 'TOI4' décrit à l'écriture (fin de principal()).
  toits-jeu-stats.json : contrôle.

  python3 tools/lidar/toits-jeu.py dossier/ --osm lyon-osm.json
"""
import gzip
import json
import math
import os
import struct
import subprocess
import sys
import time

import numpy as np
from pyproj import Transformer
from shapely import make_valid
from shapely.geometry import Polygon, MultiPolygon, GeometryCollection
from shapely.ops import unary_union
from shapely.strtree import STRtree

LAT0, LON0 = 45.7578, 4.8320
M_PER_LON = 111320 * math.cos(math.radians(LAT0))
M_PER_LAT = 111132
ICI = os.path.dirname(os.path.abspath(__file__))


def log(*a):
    print(*a, flush=True)


def poly_valide(g):
    if g.is_valid:
        return g
    g = make_valid(g)
    if isinstance(g, (Polygon, MultiPolygon)):
        return g
    if isinstance(g, GeometryCollection):
        ps = [p for p in g.geoms if isinstance(p, (Polygon, MultiPolygon))]
        return unary_union(ps) if ps else Polygon()
    return Polygon()


def parties(g):
    if isinstance(g, Polygon):
        return [g] if not g.is_empty else []
    if isinstance(g, (MultiPolygon, GeometryCollection)):
        out = []
        for p in g.geoms:
            out += parties(p)
        return out
    return []


def mediane_ponderee(v, w):
    o = np.argsort(v)
    v, w = np.asarray(v)[o], np.asarray(w)[o]
    c = np.cumsum(w)
    return float(v[np.searchsorted(c, c[-1] / 2)])


def aire_xz(f):
    a = 0.0
    for i in range(len(f)):
        x1, z1, _ = f[i - 1]
        x2, z2, _ = f[i]
        a += x1 * z2 - x2 * z1
    return abs(a) / 2


def simplifier(f, tol=0.015):
    """Retire les sommets alignés (en 3D) et les doublons d'un pan."""
    f = list(f)
    change = True
    while change and len(f) > 3:
        change = False
        for i in range(len(f)):
            a, b, c = f[i - 1], f[i], f[(i + 1) % len(f)]
            ux, uz, uy = c[0] - a[0], c[1] - a[1], c[2] - a[2]
            L = math.sqrt(ux * ux + uz * uz + uy * uy)
            if L < 1e-6:
                f.pop(i); change = True; break
            vx, vz, vy = b[0] - a[0], b[1] - a[1], b[2] - a[2]
            t = (vx * ux + vz * uz + vy * uy) / (L * L)
            dx, dz, dy = vx - t * ux, vz - t * uz, vy - t * uy
            if -0.01 <= t <= 1.01 and dx * dx + dz * dz + dy * dy < tol * tol:
                f.pop(i); change = True; break
    return f


def charger_volumes(chemin):
    d = json.load(gzip.open(chemin))
    t = Transformer.from_crs('EPSG:2154', 'EPSG:4326', always_xy=True)
    polys, props = [], []
    for f in d['features']:
        c = np.array(f['geometry']['coordinates'][0], dtype=float)
        lon, lat = t.transform(c[:, 0], c[:, 1])
        x = (np.asarray(lon) - LON0) * M_PER_LON
        z = (LAT0 - np.asarray(lat)) * M_PER_LAT
        p = poly_valide(Polygon(list(zip(x, z))))
        if p.is_empty or p.area < 0.5:
            continue
        pr = f['properties']
        hf, ht = pr.get('hfacade'), pr.get('htotale')
        if hf is None or ht is None or hf <= 0:
            continue
        polys.append(p)
        props.append((float(hf), float(max(0.0, ht - hf)), 'non' not in str(pr.get('type', '')).lower()))
    return polys, props


def principal(dossier, osm_chemin):
    t0 = time.time()
    polys, props = charger_volumes(os.path.join(dossier, 'toits-brut.json.gz'))
    log('volumes', len(polys), f'{time.time() - t0:.0f} s')
    arbre = STRtree(polys)
    osm = json.load(open(osm_chemin))
    k = 1 / (osm.get('scale') or 1)
    B = osm['buildings']
    bats = []  # (indice, polygone, centre, nombre de sommets)
    for bi, b in enumerate(B):
        p = b['p']
        pts = [(p[i] * k, p[i + 1] * k) for i in range(0, len(p) - 1, 2)]
        if len(pts) < 3:
            continue
        cx = sum(q[0] for q in pts) / len(pts)
        cz = sum(q[1] for q in pts) / len(pts)
        trous = []
        for h in b.get('holes') or []:
            r = [(h[i] * k, h[i + 1] * k) for i in range(0, len(h) - 1, 2)]
            if len(r) >= 3:
                trous.append(r)
        P = poly_valide(Polygon(pts, trous))
        if P.is_empty or P.area < 4:
            continue
        bats.append((bi, P, (cx, cz), len(pts)))

    # --- Hauteurs réelles -------------------------------------------------------
    info = {}
    for bi, P, _, _ in bats:
        hs, cs, fl, ws = [], [], [], []
        for j in arbre.query(P):
            a = P.intersection(polys[j]).area
            if a <= 0.3:
                continue
            hf, c, plat = props[j]
            hs.append(hf); cs.append(c); fl.append(plat); ws.append(a)
        if not ws or sum(ws) < 0.4 * P.area:
            continue
        hf = mediane_ponderee(hs, ws)
        c = mediane_ponderee(cs, ws)
        plat = sum(w for f, w in zip(fl, ws) if f) / sum(ws)
        pente = plat < 0.5 and c >= 0.8 and hf >= 2.5
        info[bi] = {'h': max(2.5, min(hf, 220.0)), 'c': min(c, 7.0) if pente else 0.0, 'pente': pente}
    log('immeubles avec hauteur réelle', len(info), '/', len(bats), f'{time.time() - t0:.0f} s')
    json.dump({bi: round(v['h'] + v['c'], 2) for bi, v in info.items()},
              open(os.path.join(dossier, 'hauteurs.json'), 'w'), separators=(',', ':'))
    # couleurs relevées sur l'orthophoto 2023 (tools/lidar/toits-couleurs.py)
    cj = os.path.join(dossier, 'couleurs-toits.json')
    couleurs = {int(c[0]): c[1:4] for c in json.load(open(cj))} if os.path.exists(cj) else {}
    log('couleurs de toit', len(couleurs))

    # --- Îlots de toits en pente ------------------------------------------------
    pentus = [(bi, P) for bi, P, _, _ in bats if info.get(bi, {}).get('pente')]
    poly_de = dict(pentus)
    geom = [P for _, P in pentus]
    gonfle = [P.buffer(0.3, join_style='mitre') for P in geom]
    t2 = STRtree(gonfle)
    parent = list(range(len(pentus)))

    def racine(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, G in enumerate(gonfle):
        for j in t2.query(G):
            if j <= i:
                continue
            if abs(info[pentus[i][0]]['h'] - info[pentus[j][0]]['h']) > 3.5:
                continue
            if G.intersection(geom[j].boundary).length < 1.0:
                continue
            parent[racine(i)] = racine(j)
    groupes = {}
    for i in range(len(pentus)):
        groupes.setdefault(racine(i), []).append(i)
    ilots, membres = [], {}
    for g in groupes.values():
        u = unary_union([gonfle[i] for i in g]).buffer(-0.3, join_style='mitre')
        u = poly_valide(u.simplify(0.04, preserve_topology=True))
        for part in parties(u):
            if part.area < 4:
                continue
            iid = len(ilots)
            ext = list(part.exterior.coords)[:-1]
            trous = [list(r.coords)[:-1] for r in part.interiors if Polygon(r).area > 6]
            ilots.append({'id': iid, 'o': ext, 'h': trous})
            membres[iid] = (part, [pentus[i][0] for i in g])
    log('îlots', len(ilots), 'pour', len(pentus), 'immeubles en pente', f'{time.time() - t0:.0f} s')

    # --- Squelette (Node) -------------------------------------------------------
    pans = {}
    echecs = 0
    LOT = 400
    for a in range(0, len(ilots), LOT):
        lot = ilots[a:a + LOT]
        r = subprocess.run(['node', os.path.join(ICI, 'toits-squelette.cjs')], input=json.dumps(lot),
                           capture_output=True, text=True, timeout=900)
        if r.returncode:
            log(r.stderr[-800:])
            raise SystemExit('squelette : échec')
        for s in json.loads(r.stdout):
            if 'err' in s:
                echecs += 1
            else:
                pans[s['id']] = s['f']
    # îlot qui fait échouer le squelette (contour trop tourmenté) : chaque
    # immeuble seul (croupes contre les mitoyens, mais un vrai toit)
    rattrapes = 0
    if echecs:
        seuls = []
        for il in ilots:
            if il['id'] in pans:
                continue
            for bi in membres[il['id']][1]:
                P = poly_valide(poly_de[bi].simplify(0.05, preserve_topology=True))
                for part in parties(P):
                    iid = len(ilots) + len(seuls)
                    seuls.append({'id': iid, 'o': list(part.exterior.coords)[:-1],
                                  'h': [list(r.coords)[:-1] for r in part.interiors if Polygon(r).area > 6]})
                    membres[iid] = (part, [bi])
        for a in range(0, len(seuls), LOT):
            r = subprocess.run(['node', os.path.join(ICI, 'toits-squelette.cjs')], input=json.dumps(seuls[a:a + LOT]),
                               capture_output=True, text=True, timeout=900)
            for s2 in json.loads(r.stdout or '[]'):
                if 'err' not in s2:
                    pans[s2['id']] = s2['f']
                    rattrapes += 1
    log('squelettes', len(pans), 'échecs', echecs, 'rattrapés immeuble par immeuble', rattrapes, f'{time.time() - t0:.0f} s')

    # --- Pans découpés par immeuble -------------------------------------------
    # Pente commune à l'îlot (médiane des pentes qui mettent le faîtage de
    # chaque immeuble à sa hauteur de toit) : deux voisins de même hauteur
    # se raccordent sans marche. Au-dessus de c / pente, le toit est plat
    # (terrasson, îlots profonds) : chaque pan est coupé à cette distance.
    par_bat, pente_de = {}, {}
    for iid, faces in pans.items():
        part, liste = membres[iid]
        prets = []
        for f in faces:
            a = np.array(f, dtype=float)
            if len(a) < 3:
                continue
            A = np.c_[a[:, 0], a[:, 1], np.ones(len(a))]
            coef, *_ = np.linalg.lstsq(A, a[:, 2], rcond=None)
            F = poly_valide(Polygon(a[:, :2]))
            if F.is_empty or F.area < 0.01:
                continue
            prets.append((F, coef))
        if not prets:
            continue
        arbre_f = STRtree([F for F, _ in prets])
        morceaux = {}
        for bi in liste:
            P = poly_de[bi]
            for j in arbre_f.query(P):
                F, coef = prets[j]
                for piece in parties(P.intersection(F)):
                    if piece.area >= 0.05:
                        morceaux.setdefault(bi, []).append((piece, coef))
        pentes = []
        for bi, ms in morceaux.items():
            dmax = max(max(coef[0] * x + coef[1] * z + coef[2] for x, z in pc.exterior.coords) for pc, coef in ms)
            if dmax > 0.5:
                pentes.append(min(1.0, max(0.35, info[bi]['c'] / dmax)))
        s_il = float(np.median(pentes)) if pentes else 0.6
        for bi, ms in morceaux.items():
            c = info[bi]['c']
            dcap = c / s_il
            pente_de[bi] = s_il
            for pc, coef in ms:
                a, b2, c0 = coef
                g = math.hypot(a, b2)
                bas, haut = pc, None
                if g > 1e-6:
                    # demi-plan a x + b z + c0 <= dcap : grand polygone du côté bas
                    cxp, czp = pc.centroid.x, pc.centroid.y
                    t = (dcap - (a * cxp + b2 * czp + c0)) / (g * g)
                    px, pz = cxp + a * t, czp + b2 * t  # point de la ligne d = dcap
                    ux, uz = -b2 / g, a / g             # le long de la ligne
                    nx, nz = -a / g, -b2 / g            # vers les d plus petits
                    R = 2000
                    demi = Polygon([(px + ux * R, pz + uz * R), (px - ux * R, pz - uz * R),
                                    (px - ux * R + nx * R, pz - uz * R + nz * R), (px + ux * R + nx * R, pz + uz * R + nz * R)])
                    bas = pc.intersection(demi)
                    haut = pc.difference(demi)
                for piece in parties(bas):
                    if piece.area >= 0.05:
                        par_bat.setdefault(bi, []).append([(x, z, min(c, max(0.0, s_il * (a * x + b2 * z + c0)))) for x, z in list(piece.exterior.coords)[:-1]])
                if haut is not None:
                    for piece in parties(haut):
                        if piece.area >= 0.05:
                            par_bat.setdefault(bi, []).append([(x, z, c) for x, z in list(piece.exterior.coords)[:-1]])

    # --- Écriture -----------------------------------------------------------------
    # 'TOI4', uint32 n, n × [int32 Σx×10, int32 Σz×10 (somme des sommets
    # du contour OSM), uint16 sommets du contour, uint16 façade (cm), uint8 toit (×3 cm), uint8 pente×100,
    # uint8 couleur relevée (0 / 1), uint8 r, g, b (sRGB, orthophoto 2023),
    # uint16 nv, nv × [int16 dx×50, int16 dz×50 (écart au sommet précédent,
    # le premier depuis le centre), uint8 hauteur au-dessus de la gouttière
    # ×3 cm], uint16 nf, nf × [uint8 k, k indices (uint8 si
    # nv < 256, sinon uint16)]]
    out = bytearray(b'TOI4')
    out += struct.pack('<I', 0)
    n = 0
    nv_tot = nf_tot = 0
    for bi, P, (cx, cz), npts in bats:
        if bi not in info:
            continue
        it = info[bi]
        verts, idx, fidx = [], {}, []
        for f in par_bat.get(bi, []) if it['pente'] else []:
            f = simplifier(f)
            if len(f) < 3 or aire_xz(f) < 0.15:
                continue
            ids = []
            for x, z, y in f:
                key = (round(x * 50), round(z * 50))
                if key not in idx:
                    idx[key] = len(verts)
                    verts.append((x, z, y))
                if not ids or ids[-1] != idx[key]:
                    ids.append(idx[key])
            if len(ids) > 2 and ids[0] == ids[-1]:
                ids.pop()
            if len(ids) >= 3:
                fidx.append(ids)
        pente = it['pente'] and len(fidx) > 0
        if len(verts) > 65000 or any(len(f) > 255 for f in fidx) or \
                any(abs(x - cx) > 650 or abs(z - cz) > 650 for x, z, _ in verts):
            pente, verts, fidx = False, [], []
        c = it['c'] if pente else 0.0
        # clé : SOMME des sommets au décimètre (entière : les coordonnées OSM
        # sont au décimètre) — la moyenne tombait sur des demis, arrondis
        # différemment par Python et JavaScript (7 % d'immeubles perdus)
        out += struct.pack('<iiHHBB', round(cx * npts * 10), round(cz * npts * 10), npts,
                           round(it['h'] * 100), min(255, round(c / 0.03)), round(pente_de.get(bi, 0) * 100) if pente else 0)
        rgb = couleurs.get(bi)
        out += struct.pack('<BBBB', 1 if rgb else 0, *(rgb or (0, 0, 0)))
        out += struct.pack('<H', len(verts))
        qx0, qz0 = 0, 0
        for x, z, y in verts:
            qx, qz = round((x - cx) * 50), round((z - cz) * 50)
            out += struct.pack('<hhB', qx - qx0, qz - qz0, min(255, round(y / 0.03)))
            qx0, qz0 = qx, qz
        out += struct.pack('<H', len(fidx))
        large = len(verts) >= 256
        for f in fidx:
            out += struct.pack('<B', len(f)) + struct.pack(f'<{len(f)}{"H" if large else "B"}', *f)
        nv_tot += len(verts); nf_tot += len(fidx)
        n += 1
    struct.pack_into('<I', out, 4, n)
    open(os.path.join(dossier, 'toits.bin'), 'wb').write(out)
    stats = {
        'immeubles': n, 'en_pente': sum(1 for v in info.values() if v['pente']), 'ilots': len(ilots),
        'echecs_squelette': echecs, 'rattrapes': rattrapes, 'sommets': nv_tot, 'pans': nf_tot, 'octets': len(out),
        'secondes': round(time.time() - t0),
    }
    log(json.dumps(stats))
    json.dump(stats, open(os.path.join(dossier, 'toits-jeu-stats.json'), 'w'), indent=1)


if __name__ == '__main__':
    args = sys.argv[1:]
    osm = args[args.index('--osm') + 1] if '--osm' in args else 'lyon-osm.json'
    principal(args[0], osm)
