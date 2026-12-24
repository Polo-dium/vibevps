// Petit atelier commun (23/12/2026) : pièces simples fusionnées en UN maillage à couleurs de
// sommets (grande roue, stand de tir, kiosques, lustres), et collisions d'un objet tourné.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Y = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Atelier {
  constructor() { this.L = []; }
  // `bas` : assombrit les faces tournées vers le sol (ombre propre cuite)
  add(geo, hex, { bas = 0.16 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3), N = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      const k = 1 - bas * Math.max(0, -N.getY(i));
      a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.L.push(g);
    return this;
  }
  // pavé donné par ses bornes
  pave(x0, x1, y0, y1, z0, z1, hex) {
    return this.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex);
  }
  // tube droit de a vers b
  barre(a, b, r, hex, seg = 6, r2 = r) {
    _a.fromArray(a); _b.fromArray(b);
    const l = _a.distanceTo(_b), g = new THREE.CylinderGeometry(r2, r, l, seg, 1, true);
    g.applyQuaternion(_q.setFromUnitVectors(Y, _b.clone().sub(_a).normalize()));
    return this.add(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), hex);
  }
  tour(profil, seg, hex, x = 0, y = 0, z = 0) {
    return this.add(new THREE.LatheGeometry(profil.map(([r, h]) => new THREE.Vector2(Math.max(1e-4, r), h)), seg).translate(x, y, z), hex);
  }
  fin() { const g = mergeGeometries(this.L); this.L = []; g.computeBoundingSphere(); return g; }
}

export const matiereAtelier = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

// Collisions d'un volume donné dans un repère tourné de `cap` : cases de `pas` mètres (les tirs
// lisent la boîte droite) portant leur vraie forme `obb` (marche, voitures)
export function colliderTourne(ctx, monde, cap, [x0, x1, y0, y1, z0, z1], pas = 3.2) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / pas)), nz = Math.max(1, Math.ceil((z1 - z0) / pas));
  const hx = (x1 - x0) / nx / 2, hz = (z1 - z0) / nz / 2, c = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap));
  const ex = c * hx + s * hz, ez = s * hx + c * hz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [x, z] = monde(x0 + hx * (2 * i + 1), z0 + hz * (2 * j + 1));
    ctx.colliders.push({ minX: x - ex, maxX: x + ex, minY: y0, maxY: y1, minZ: z - ez, maxZ: z + ez, obb: [x, z, cap, hz, hx] });
  }
}
