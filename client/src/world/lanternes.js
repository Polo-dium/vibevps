// LANTERNES DES RUELLES (14/12/2026, « la ville au ras du sol ») : les rues
// étroites et piétonnes (classe < 5,5 : rue Saint-Jean, rue du Bœuf, rue
// Mercière, les pentes…) n'ont pas de lampadaires (lampSpotsOsm ne garde
// que les rues carrossables) et restaient noires la nuit. Comme en vrai,
// des lanternes à console accrochées aux façades, en quinconce tous les
// ~19 m, à 4,3 m (au-dessus des enseignes) :
//   - console de fer forgé + lanterne hexagonale (UN InstancedMesh fer, UN
//     pour les vitres : grises le jour, ambre allumé la nuit) ;
//   - flaque de lumière chaude sur les pavés et halo sur le mur derrière
//     (deux InstancedMesh additifs, aucune vraie lumière — règle perf).
// La façade est celle mesurée par roadfit.js (`road.fd` : distance brute de
// l'axe aux façades, par tronçon et par côté). Déterministe : tout vient du
// tracé (aucun rand()).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';

const SP = 19;          // pas le long de la rue (m)
const H = 4.3;          // hauteur de la console
const MAX = 4200;

function glowTexture(wall) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // sol : tache ronde ; mur : éventail plus haut que large, plus fort en haut
  const grad = g.createRadialGradient(64, wall ? 40 : 64, 0, 64, wall ? 52 : 64, 64);
  // sodium ambré franc : l'étalonnage de nuit (bleuté) blanchissait un ton pâle
  grad.addColorStop(0, 'rgba(255, 168, 78, 1)');
  grad.addColorStop(0.25, 'rgba(255, 150, 62, 0.55)');
  grad.addColorStop(0.6, 'rgba(240, 130, 50, 0.16)');
  grad.addColorStop(1, 'rgba(230, 120, 40, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Repère local : mur en z = 0, rue vers +z, console à y = 0
function ironGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    parts.push(g);
  };
  box(0.16, 0.36, 0.04, 0, -0.04, 0.02);          // platine scellée
  box(0.04, 0.04, 0.66, 0, 0.06, 0.33);           // bras
  box(0.03, 0.03, 0.52, 0, -0.16, 0.2, -0.72);    // jambe de force
  box(0.025, 0.14, 0.025, 0, 0.0, 0.64);          // crochet
  const roof = new THREE.ConeGeometry(0.19, 0.17, 6, 1).translate(0, -0.15, 0.64); parts.push(roof);
  const ball = new THREE.SphereGeometry(0.035, 6, 4).translate(0, -0.05, 0.64); parts.push(ball);
  const ring = new THREE.CylinderGeometry(0.16, 0.16, 0.035, 6).translate(0, -0.25, 0.64); parts.push(ring);
  const foot = new THREE.CylinderGeometry(0.12, 0.05, 0.09, 6).translate(0, -0.7, 0.64); parts.push(foot);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.018, 0.4, 0.018);
    g.rotateZ(Math.sin(a) * 0.1); g.rotateX(-Math.cos(a) * 0.1);
    g.translate(Math.sin(a) * 0.135, -0.46, 0.64 + Math.cos(a) * 0.135);
    parts.push(g);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

export function buildLanternes(ctx, data) {
  const inWater = (x, z) => ctx.waterMask?.isWater(x, z);
  const spots = []; // [x, y, z, yaw, x sol, z sol]
  for (const road of data.roads ?? []) {
    if (road.w >= 5.5 || !road.fd) continue;
    const p = road.p;
    let acc = SP * 0.5, side = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x1 = p[i], z1 = p[i + 1], x2 = p[i + 2], z2 = p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.01) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      const nx = -uz, nz = ux; // gauche (convention de roadfit / buildOsmRoads)
      const fd = road.fd[Math.min(i >> 1, road.fd.length - 1)] ?? [Infinity, Infinity];
      for (let t = SP - acc; t < len; t += SP) {
        // côté en quinconce ; s'il n'a pas de façade, l'autre côté
        let s = side;
        side ^= 1;
        if (!(fd[s] < 7.5)) s ^= 1;
        const d = fd[s];
        if (!(d < 7.5) || d < 1.2) continue;
        const sg = s === 0 ? 1 : -1;
        const ax = x1 + ux * t, az = z1 + uz * t;
        const wx = ax + nx * sg * (d - 0.06), wz = az + nz * sg * (d - 0.06);
        const gx = ax + nx * sg * (d - 1.2), gz = az + nz * sg * (d - 1.2);
        if (inWater(gx, gz) || ctx.theatre?.covers(gx, gz)) continue;
        const gy = Math.max(0, ctx.terrainHeight?.(gx, gz) ?? 0);
        // la lanterne regarde la rue (+z local → vers l'axe)
        spots.push([wx, gy + H, wz, Math.atan2(-nx * sg, -nz * sg), gx, gz, gy]);
      }
      acc = (acc + len) % SP;
    }
  }
  if (!spots.length) return null;
  // plafond réparti sur toute la ville (pas dans l'ordre du fichier)
  let list = spots;
  if (spots.length > MAX) {
    const k = MAX / spots.length;
    let a = 0;
    list = spots.filter(() => ((a += k) >= 1 ? (a -= 1, true) : false));
  }
  const n = list.length;

  const iron = new THREE.InstancedMesh(ironGeometry(), new THREE.MeshLambertMaterial({ color: 0x1c1d20 }), n);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x6f6a60 });
  const glass = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.115, 0.4, 6, 1, true).translate(0, -0.46, 0.64), glassMat, n);
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTexture(false), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-Math.PI / 2), poolMat, n);
  const wallMat = new THREE.MeshBasicMaterial({
    map: glowTexture(true), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const walls = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.2, 5.2).translate(0, -0.9, 0.05), wallMat, n);

  // halo de la vitre (UN nuage de points additif, taille en mètres)
  const hp = new Float32Array(n * 3);
  list.forEach(([x, y, z, yaw], i) => {
    hp[i * 3] = x + Math.sin(yaw) * 0.64; hp[i * 3 + 1] = y - 0.46; hp[i * 3 + 2] = z + Math.cos(yaw) * 0.64;
  });
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  const haloMat = new THREE.PointsMaterial({
    map: glowTexture(false), size: 1.7, sizeAttenuation: true, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const halos = new THREE.Points(hg, haloMat);
  halos.name = 'lanternes-halos';
  halos.userData.noShadow = true;
  halos.frustumCulled = false;
  ctx.scene.add(halos);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  list.forEach(([x, y, z, yaw, gx, gz, gy], i) => {
    q.setFromAxisAngle(up, yaw);
    m.compose(v.set(x, y, z), q, one);
    iron.setMatrixAt(i, m);
    glass.setMatrixAt(i, m);
    walls.setMatrixAt(i, m);
    // flaque centrée un peu dans la rue, sous la lanterne
    const ox = Math.sin(yaw) * 1.0, oz = Math.cos(yaw) * 1.0;
    m.makeTranslation(x + ox, gy + 0.1, z + oz);
    pools.setMatrixAt(i, m);
  });
  for (const im of [iron, glass, pools, walls]) {
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.userData.noShadow = true;
    im.userData.noCull = true;
    ctx.scene.add(im);
  }
  iron.name = 'lanternes-fer'; glass.name = 'lanternes-vitres';
  pools.name = 'lanternes-sol'; walls.name = 'lanternes-murs';
  pools.renderOrder = 2; walls.renderOrder = 2;
  lodInstances(iron, { maxD: 140 });
  lodInstances(glass, { maxD: 260 });
  lodInstances(pools, { maxD: 200 });
  lodInstances(walls, { maxD: 200 });

  const day = new THREE.Color(0x6f6a60), lit = new THREE.Color(0xffb35a);
  ctx.updatables.push(() => {
    const night = ctx.env?.night ?? 0;
    const k = Math.max(0, Math.min(1, night * 1.25 - 0.2));
    const on = k > 0.01 && !ctx.inHiFi;
    glassMat.color.copy(day).lerp(lit, k);
    poolMat.opacity = 1.1 * k;
    wallMat.opacity = 0.9 * k;
    haloMat.opacity = 0.85 * k;
    pools.visible = walls.visible = halos.visible = on;
  });
  ctx.lanternes = n;
  return n;
}
