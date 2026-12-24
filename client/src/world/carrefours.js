import * as THREE from 'three';
import { surCourse } from './routeFermee.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roadHalf, sidewalkDefault } from './roadfit.js';
import { CYCLE_FEU, VERT, ORANGE } from './reglesTrafic.js';
import { lodInstances } from '../render/instlod.js';
import { fiche, lier, leger } from './casse.js';

// MOBILIER DE CARREFOUR (10/12/2026, d'après la photo de Polo prise au-dessus
// de la fosse aux ours) : ce qui fait « vraie ville » au niveau de la rue.
//   - FEUX TRICOLORES aux grands carrefours, un par branche, sur le trottoir
//     de droite à la ligne d'arrêt, tournés vers les voitures qui arrivent.
//     Les couleurs sont calculées dans le SHADER depuis Date.now() : mêmes
//     feux chez tout le monde, zéro trafic réseau, zéro travail processeur.
//     Les branches d'un même carrefour sont réparties en deux phases
//     (perpendiculaires = décalées d'une demi-période).
//   - POTELETS en fonte le long des bordures, aux angles des carrefours.
//   - PANNEAUX DIRECTIONNELS vert et blanc vers les grands lieux (« LYON
//     CENTRE », « PART-DIEU », « VIEUX LYON »…), flèche dans le sens de la rue.
//   - GRANDS MÂTS D'ÉCLAIRAGE à plusieurs têtes sur les très grands
//     carrefours, allumés la nuit.
// Tout est en InstancedMesh (8 draw calls au plus) avec portée d'affichage
// (lodInstances). Les données propres à chaque instance passent par
// instanceColor : c'est le seul attribut que lodInstances réordonne.
// Déterministe (ordre du JSON) : même mobilier chez tout le monde.

const CYCLE = CYCLE_FEU; // vert, orange, rouge (reglesTrafic.js : le trafic les respecte)
const MAX_FEUX = 1600, MAX_POTELETS = 9000, MAX_PANNEAUX = 500, MAX_MATS = 120;

// `surRue(x, z)` : sur la chaussée d'une rue quelconque — un nœud ne connaît que ses
// branches : aux chaussées doublées, feux et potelets tombaient sur celle d'à côté
export function buildCarrefours(ctx, data, surRue = null) {
  const roads = data.roads ?? [];
  const yAt = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const skip = (x, z) => ctx.waterMask?.isWater(x, z) || ctx.onBridge?.(x, z) ||
    ctx.theatre?.covers?.(x, z) || ctx.reservedAt?.(x, z);
  const pose = (x, z, r = 0) => !skip(x, z) && !solidAt(x, z) && !surCourse(x, z, 6.5 + r) &&
    !(surRue && (surRue(x, z) || (r && [[r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => surRue(x + a, z + b)))));
  const solidAt = (x, z) => ctx.colliders.nearby(x, z, 1).some((b) => {
    if (b.car || b.maxY - b.minY < 1.2) return false;
    if (b.seg) {
      const [ax, az, bx, bz] = b.seg, ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      return Math.hypot(x - ax - ex * t, z - az - ez * t) < 0.6;
    }
    return x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3;
  });

  // --- Carrefours : nœuds partagés, branches (direction qui S'ÉLOIGNE du nœud)
  const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const nodes = new Map();
  roads.forEach((r, ri) => {
    const p = r.p, n = p.length >> 1;
    for (let i = 0; i < n; i++) {
      const x = p[i * 2], z = p[i * 2 + 1];
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= n) continue;
        const dx = p[j * 2] - x, dz = p[j * 2 + 1] - z, l = Math.hypot(dx, dz);
        if (l < 0.5) continue;
        const k = key(x, z);
        let nd = nodes.get(k);
        if (!nd) nodes.set(k, (nd = { x, z, arms: [], roads: new Set() }));
        nd.arms.push({ r, ri, ux: dx / l, uz: dz / l, len: l });
        nd.roads.add(ri);
      }
    }
  });

  // branches à feu de chaque carrefour, lues par le trafic : « x,z » → [{ ux, uz, phase }]
  const noeudsFeux = (ctx.noeudsFeux = new Map());
  const feux = [], potelets = [], panneaux = [], mats = [];
  // destinations des panneaux (POI connus à ce moment de la construction)
  const DEST = [
    ['roi', 'LYON CENTRE'], ['crayon', 'PART-DIEU'], ['saint-jean', 'VIEUX LYON'],
    ['basilique', 'FOURVIÈRE'], ['hotel-de-ville', 'TERREAUX'], ['aeroport', 'AÉRODROME'],
  ].map(([id, label], k) => {
    const p = ctx.pois?.find((q) => q.id === id);
    return p ? { k, label, x: p.x, z: p.z } : null;
  }).filter(Boolean);

  for (const nd of nodes.values()) {
    if (nd.roads.size < 2 || nd.arms.length < 3) continue;
    const bigArms = nd.arms.filter((a) => a.r.w >= 7);
    const midArms = nd.arms.filter((a) => a.r.w >= 5.5);
    if (midArms.length < 3) continue; // simple jonction de deux tronçons
    if (skip(nd.x, nd.z)) continue;
    // deux directions qui se CROISENT vraiment (pas la même rue de part et
    // d'autre du nœud) : |cos| < 0,8 entre deux branches
    const crosses = (list) => list.some((a, i) => list.some((b, j) => j > i && Math.abs(a.ux * b.ux + a.uz * b.uz) < 0.8));
    const bigCross = crosses(bigArms);
    const halfMax = Math.max(...nd.arms.map((a) => roadHalf(a.r)));
    const a0 = Math.atan2(nd.arms[0].uz, nd.arms[0].ux);
    // feux : deux grands axes qui se croisent, ou un grand axe coupé par une
    // rue de quartier en croix complète (4 branches et plus)
    const withLights = bigCross || (bigArms.length >= 2 && midArms.length >= 4 && crosses(midArms));
    if (!withLights && midArms.length < 4) continue; // pas de mobilier aux petits « T »
    const big = bigArms.length;
    const phaseDe = (a) => (Math.abs(Math.cos(Math.atan2(a.uz, a.ux) - a0)) > 0.7071 ? 0 : 0.5);
    if (withLights) noeudsFeux.set(`${Math.round(nd.x)},${Math.round(nd.z)}`, nd.arms.filter((a) => a.r.w >= 5.5).map((a) => ({ ux: a.ux, uz: a.uz, phase: phaseDe(a) })));
    for (const a of nd.arms) {
      if (a.r.w < 5.5 || a.len < 8) continue;
      const h = roadHalf(a.r);
      const sw = sidewalkDefault();
      // droite du conducteur qui ARRIVE (direction −u) : (uz, −ux)
      const rx = a.uz, rz = -a.ux;
      const dStop = halfMax + 1.6;
      // feu à la ligne d'arrêt, sur le trottoir de droite
      if (withLights && feux.length < MAX_FEUX) {
        const x = nd.x + a.ux * dStop + rx * (h + 0.55), z = nd.z + a.uz * dStop + rz * (h + 0.55);
        if (pose(x, z)) {
          const phase = phaseDe(a);
          feux.push({ x, y: yAt(x, z), z, yaw: Math.atan2(a.ux, a.uz), phase });
        }
      }
      // potelets : le long des deux bordures, de la sortie du carrefour à +7 m
      if (potelets.length < MAX_POTELETS - 12 && sw > 0.9) {
        for (const s of [-1, 1]) {
          for (let d = dStop + 0.6; d < Math.min(a.len - 2, dStop + 7.5); d += 1.5) {
            const x = nd.x + a.ux * d + rx * s * (h + 0.32), z = nd.z + a.uz * d + rz * s * (h + 0.32);
            if (!pose(x, z)) continue;
            potelets.push({ x, y: yAt(x, z), z });
          }
        }
      }
      // panneau directionnel : un par grand carrefour, sur la branche qui
      // regarde le mieux vers une destination
      if (bigCross && panneaux.length < MAX_PANNEAUX - 2 && a === bigArms[0] &&
          panneaux.every((p) => Math.hypot(p.x - nd.x, p.z - nd.z) > 160)) {
        const cands = DEST.map((d) => {
          const dx = d.x - nd.x, dz = d.z - nd.z, l = Math.hypot(dx, dz);
          return l < 120 ? null : { d, l, dx: dx / l, dz: dz / l };
        }).filter(Boolean);
        // pour chacune des 2 meilleures destinations, la branche la plus alignée
        const scored = [];
        for (const c of cands) {
          let best = null;
          for (const b of nd.arms) {
            if (b.r.w < 5.5) continue;
            const dot = b.ux * c.dx + b.uz * c.dz;
            if (!best || dot > best.dot) best = { b, dot };
          }
          if (best && best.dot > 0.75) scored.push({ ...c, arm: best.b, dot: best.dot });
        }
        scored.sort((p, q) => q.dot - p.dot);
        const picked = scored.slice(0, 2);
        if (picked.length) {
          // mât à l'angle (branche a, côté droit), juste derrière le feu
          const x = nd.x + a.ux * (dStop + 2.4) + rx * (h + 0.9), z = nd.z + a.uz * (dStop + 2.4) + rz * (h + 0.9);
          if (pose(x, z)) {
            picked.forEach((c, i) => panneaux.push({
              x, y: yAt(x, z), z, k: c.d.k, level: i, dirx: c.arm.ux, dirz: c.arm.uz, pole: i === 0,
            }));
          }
        }
      }
    }
    // grand mât d'éclairage : très grands carrefours (≥ 3 grandes branches)
    if (bigCross && big >= 3 && mats.length < MAX_MATS) {
      // au centre d'un îlot si possible : à 45° entre deux branches, hors chaussée
      const a = nd.arms[0], b = nd.arms[1];
      let mx = a.ux + b.ux, mz = a.uz + b.uz;
      const ml = Math.hypot(mx, mz) || 1;
      mx /= ml; mz /= ml;
      const x = nd.x + mx * (halfMax + 4), z = nd.z + mz * (halfMax + 4);
      const far = mats.every((m) => Math.hypot(m.x - x, m.z - z) > 90);
      if (far && pose(x, z, 0.8)) mats.push({ x, y: yAt(x, z), z });
    }
  }
  nodes.clear(); // (17/12/2026) index de construction : les mises à jour plus bas gardaient tout le contexte en vie

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0);
  const place = (im, list, i, o, s = one) => {
    q.setFromAxisAngle(Y, o.yaw ?? 0);
    im.setMatrixAt(i, m4.compose(v.set(o.x, o.y, o.z), q, s));
  };
  const lambert = (color) => new THREE.MeshLambertMaterial({ color });
  const geoAt = (g, x, y, z, rx = 0) => { g.rotateX(rx); g.translate(x, y, z); return g; };

  // --- Feux tricolores : mât + caisson (1 draw call) et lentilles (1 draw call)
  if (feux.length) {
    const body = mergeGeometries([
      geoAt(new THREE.CylinderGeometry(0.055, 0.07, 3.0, 6), 0, 1.5, 0),
      geoAt(new THREE.BoxGeometry(0.3, 0.92, 0.2), 0, 2.75, 0.05),
      geoAt(new THREE.BoxGeometry(0.42, 1.04, 0.03), 0, 2.75, -0.06), // plaque de contraste
      // visières
      ...[3.03, 2.75, 2.47].map((y) => geoAt(new THREE.BoxGeometry(0.24, 0.02, 0.16), 0, y + 0.13, 0.22)),
    ]);
    const bodies = new THREE.InstancedMesh(body, lambert(0x1d2320), feux.length);
    // lentilles : 3 disques, attribut « lens » 0 rouge, 1 orange, 2 vert
    const discs = [3.03, 2.75, 2.47].map((y, i) => {
      const g = geoAt(new THREE.CircleGeometry(0.1, 12), 0, y, 0.152);
      g.setAttribute('lens', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(i), 1));
      return g;
    });
    const lensGeo = mergeGeometries(discs);
    const lensMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float lens;
        varying float vLens; varying float vPhase;
        void main() {
          vLens = lens;
          #ifdef USE_INSTANCING_COLOR
            vPhase = instanceColor.r;
          #else
            vPhase = 0.0;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uNight;
        varying float vLens; varying float vPhase;
        void main() {
          float t = fract(uTime / ${CYCLE.toFixed(1)} + vPhase);
          // 0 rouge, 1 orange, 2 vert
          float state = t < ${VERT} ? 2.0 : (t < ${ORANGE} ? 1.0 : 0.0);
          float on = 1.0 - step(0.5, abs(vLens - state));
          vec3 c = vLens < 0.5 ? vec3(1.0, 0.12, 0.06) : (vLens < 1.5 ? vec3(1.0, 0.62, 0.05) : vec3(0.15, 1.0, 0.45));
          float k = on * (1.6 + 1.4 * uNight); // HDR : le bloom du palier Élevé l'auréole
          gl_FragColor = vec4(mix(c * 0.12, c * k, on), 1.0);
        }`,
    });
    const lenses = new THREE.InstancedMesh(lensGeo, lensMat, feux.length);
    const col = new THREE.Color();
    feux.forEach((f, i) => {
      place(bodies, feux, i, f);
      place(lenses, feux, i, f);
      lenses.setColorAt(i, col.setRGB(f.phase, 0, 0));
      ctx.colliders.push({ minX: f.x - 0.12, maxX: f.x + 0.12, minZ: f.z - 0.12, maxZ: f.z + 0.12, minY: f.y, maxY: f.y + 3.2, casse: fiche('feu', f) });
    });
    for (const im of [bodies, lenses]) {
      im.frustumCulled = false;
      im.userData.noShadow = im === lenses;
      ctx.scene.add(im);
    }
    lodInstances(bodies, { maxD: 260 });
    lodInstances(lenses, { maxD: 260 });
    lier(feux, bodies); lier(feux, lenses);
    ctx.updatables.push(() => {
      lensMat.uniforms.uTime.value = (Date.now() % (CYCLE * 1000 * 1000)) / 1000;
      lensMat.uniforms.uNight.value = ctx.env?.night ?? 0;
    });
  }

  // --- Potelets (fonte vert sombre, tête bombée) : 1 draw call, sans collider
  if (potelets.length) {
    const g = mergeGeometries([
      geoAt(new THREE.CylinderGeometry(0.055, 0.07, 0.86, 6), 0, 0.43, 0),
      geoAt(new THREE.SphereGeometry(0.065, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.86, 0),
      geoAt(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 6), 0, 0.68, 0), // bague
    ]);
    const im = new THREE.InstancedMesh(g, lambert(0x23302a), potelets.length);
    potelets.forEach((p, i) => { place(im, potelets, i, p); leger(ctx, 'potelet', p, p.x, p.y, p.z, 0.08); });
    im.frustumCulled = false;
    ctx.scene.add(im);
    lodInstances(im, { maxD: 110 });
    lier(potelets, im);
  }

  // --- Panneaux directionnels : atlas de libellés (flèche à droite / à gauche)
  if (panneaux.length) {
    const labels = DEST.map((d) => d.label);
    const W = 512, H = 64, rows = labels.length * 2;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H * rows;
    const g2 = cv.getContext('2d');
    labels.forEach((txt, k) => {
      for (const side of [0, 1]) {
        const y0 = (k * 2 + side) * H;
        g2.fillStyle = '#f4f6f2'; g2.fillRect(0, y0, W, H);
        g2.fillStyle = '#1f6b3a'; g2.fillRect(4, y0 + 4, W - 8, H - 8);
        g2.fillStyle = '#f4f6f2';
        g2.font = 'bold 34px "Arial Narrow", Arial, sans-serif';
        g2.textBaseline = 'middle';
        const arrowR = side === 0;
        g2.textAlign = arrowR ? 'left' : 'right';
        g2.fillText(txt, arrowR ? 22 : W - 22, y0 + H / 2 + 1);
        // flèche en chevron vers le bout du panneau
        g2.beginPath();
        const ax = arrowR ? W - 16 : 16, s = arrowR ? -1 : 1;
        g2.moveTo(ax, y0 + H / 2); g2.lineTo(ax + s * 34, y0 + 10); g2.lineTo(ax + s * 34, y0 + H - 10); g2.closePath();
        g2.fill();
      }
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    // une lame = deux faces dos à dos ; v de l'atlas choisi par instance
    // (instanceColor.r = rang du libellé, .g = 1 pour le verso flèche à gauche)
    const blade = (back) => {
      const g = new THREE.PlaneGeometry(1.7, 0.24);
      if (back) g.rotateY(Math.PI);
      g.translate(0.85, 0, back ? -0.012 : 0.012); // la lame part du mât vers +x
      g.setAttribute('side', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(back ? 1 : 0), 1));
      return g;
    };
    const bladeGeo = mergeGeometries([blade(false), blade(true)]);
    const signMat = new THREE.MeshLambertMaterial({ map: tex });
    signMat.onBeforeCompile = (sh) => {
      sh.uniforms.uRows = { value: rows };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float side;\nuniform float uRows;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          #ifdef USE_INSTANCING_COLOR
            float row = instanceColor.r * 2.0 + side;
            vMapUv = vec2(uv.x, (uv.y + (uRows - 1.0 - row)) / uRows);
          #endif`)
        .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor = vec3(1.0);\n#endif');
    };
    signMat.customProgramCacheKey = () => 'panneau-dir';
    const blades = new THREE.InstancedMesh(bladeGeo, signMat, panneaux.length);
    const poles = new THREE.InstancedMesh(
      mergeGeometries([geoAt(new THREE.CylinderGeometry(0.045, 0.05, 3.0, 6), 0, 1.5, 0)]),
      lambert(0x8d9499), panneaux.filter((p) => p.pole).length
    );
    const col = new THREE.Color();
    let pi = 0, mat = null; // mat : fiche commune au mât et à ses lames (casse.js)
    panneaux.forEach((p, i) => {
      // la lame va du mât vers la destination : son +x local = direction de la rue
      const o = { x: p.x, y: p.y + 2.55 - p.level * 0.3, z: p.z, yaw: Math.atan2(-p.dirz, p.dirx) };
      place(blades, panneaux, i, o);
      blades.setColorAt(i, col.setRGB(p.k, 0, 0));
      if (p.pole) {
        mat = { parts: [[poles, pi]] };
        place(poles, panneaux, pi++, { x: p.x, y: p.y, z: p.z });
        ctx.colliders.push({ minX: p.x - 0.1, maxX: p.x + 0.1, minZ: p.z - 0.1, maxZ: p.z + 0.1, minY: p.y, maxY: p.y + 3, casse: fiche('panneau', mat) });
      }
      mat?.parts.push([blades, i]);
    });
    for (const im of [blades, poles]) { im.frustumCulled = false; ctx.scene.add(im); }
    lodInstances(blades, { maxD: 160 });
    lodInstances(poles, { maxD: 160 });
  }

  // --- Grands mâts d'éclairage (couronne de 4 projecteurs à ~22 m)
  if (mats.length) {
    const H = 22;
    const pole = mergeGeometries([
      geoAt(new THREE.CylinderGeometry(0.16, 0.32, H, 8), 0, H / 2, 0),
      geoAt(new THREE.TorusGeometry(0.9, 0.06, 4, 12), 0, H + 0.2, 0, Math.PI / 2),
      ...[0, 1, 2, 3].map((k) => {
        const g = new THREE.BoxGeometry(0.5, 0.22, 0.32);
        g.translate(0.95, H + 0.15, 0);
        g.rotateY((k * Math.PI) / 2 + 0.4);
        return g;
      }),
    ]);
    const poleMesh = new THREE.InstancedMesh(pole, lambert(0xb8bec4), mats.length);
    // faces lumineuses des projecteurs (dessous), allumées la nuit
    const lampGeo = mergeGeometries([0, 1, 2, 3].map((k) => {
      const g = new THREE.PlaneGeometry(0.44, 0.26);
      g.rotateX(Math.PI / 2);
      g.translate(0.95, H + 0.03, 0);
      g.rotateY((k * Math.PI) / 2 + 0.4);
      return g;
    }));
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide });
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, mats.length);
    const warm = new THREE.Color(0xfff0d0), off = new THREE.Color(0x3a3a3a);
    mats.forEach((m, i) => {
      place(poleMesh, mats, i, m);
      place(lamps, mats, i, m);
      ctx.colliders.push({ minX: m.x - 0.35, maxX: m.x + 0.35, minZ: m.z - 0.35, maxZ: m.z + 0.35, minY: m.y, maxY: m.y + H });
    });
    lamps.userData.noShadow = true;
    for (const im of [poleMesh, lamps]) { im.frustumCulled = false; ctx.scene.add(im); }
    lodInstances(poleMesh, { maxD: 900 });
    lodInstances(lamps, { maxD: 900 });
    ctx.updatables.push(() => {
      const n = ctx.env?.night ?? 0;
      lampMat.color.copy(off).lerp(warm, Math.min(1, n * 1.6)).multiplyScalar(1 + 2 * n);
    });
  }
  ctx.feuxSpots = feux; // (bancs d'essai)
  return { feux: feux.length, potelets: potelets.length, panneaux: panneaux.length, mats: mats.length };
}
