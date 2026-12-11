// MARCHÉ DE NOËL DE LA PLACE CARNOT (calendar.js : du 20 novembre au
// 27 décembre). Quatre rangées de chalets de bois face à deux allées, un
// grand sapin au centre, guirlandes allumées à la nuit tombée. Budget :
// chalets = 1 InstancedMesh, sapin = 1 maillage, guirlandes + boules =
// 1 nuage de points additif (scintillement dans le shader) : 3 draw calls.
// Les chalets évitent le bâti (ctx.colliders) et l'eau ; on y achète un vin
// chaud (E) pour le plaisir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lyonXZ } from './squares.js';
import { makeGlowSprite } from './utils.js';

// Place Carnot (mêmes données que squares.js) : centre, 150 × 105 m, 20°
const CARNOT = { lat: 45.75065, lon: 4.82755, w: 150, d: 105, rot: 20 };

function colored(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo.index ? geo.toNonIndexed() : geo;
}

// Chalet : regard vers +z (comptoir), 3 × 2,2 m, toit à deux pans
function chaletGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z, hex) => parts.push(colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex));
  box(3, 2.3, 2.2, 0, 1.15, 0, 0x7a4b2a); // caisse en planches
  box(2.4, 1.0, 0.06, 0, 1.75, 1.11, 0x2a1a10); // ouverture (sombre)
  box(3.1, 0.12, 0.55, 0, 1.05, 1.3, 0x9a6438); // comptoir
  box(3.3, 0.08, 0.9, 0, 2.42, 1.45, 0xb8322a); // auvent rouge
  // toit : deux pans inclinés
  for (const s of [-1, 1]) {
    const pan = new THREE.BoxGeometry(3.4, 0.1, 1.55);
    pan.rotateX(s * 0.55).translate(0, 2.72, s * 0.62);
    parts.push(colored(pan, 0x5a3520));
  }
  box(0.12, 0.6, 0.12, -1.45, 2.65, 1.2, 0x7a4b2a);
  box(0.12, 0.6, 0.12, 1.45, 2.65, 1.2, 0x7a4b2a);
  return mergeGeometries(parts);
}

function treeGeometry() {
  const parts = [colored(new THREE.CylinderGeometry(0.35, 0.45, 1.6, 8).translate(0, 0.8, 0), 0x4a2e1a)];
  const tiers = [[3.6, 4.2, 1.4], [2.9, 3.8, 4.0], [2.1, 3.3, 6.3], [1.3, 2.8, 8.4]];
  for (const [r, h, y] of tiers) parts.push(colored(new THREE.ConeGeometry(r, h, 10).translate(0, y + h / 2, 0), 0x1d5a32));
  return mergeGeometries(parts);
}

export function buildMarcheNoel(ctx, scale = 0.5) {
  const [cx, cz] = lyonXZ(CARNOT.lat, CARNOT.lon, scale);
  if (ctx.waterMask?.isWater(cx, cz)) return;
  const yaw = (CARNOT.rot * Math.PI) / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const W = CARNOT.w * scale, D = CARNOT.d * scale;
  const toWorld = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  const ground = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const near0 = (x, z, r) => (ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, r + 2) : [...(ctx.colliders ?? [])]);
  const blocked = (x, z, r) => near0(x, z, r).some((b) =>
    b.maxY - b.minY > 1.2 && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ);

  // Square réel (squares.js planPlacesLyon, 11/12/2026) : les chalets
  // bordent les deux allées en croix, comptoirs face à l'allée, entre les
  // pelouses ; le sapin au bout de la grande allée (le monument tient le
  // centre). Sinon, ancien gabarit : quatre rangées sur le rectangle GPS.
  const spots = [];
  const plan = ctx.placePlans?.['Place Carnot'];
  let treeAt = null;
  if (plan?.lawns) {
    const { ua, ub, va, vb } = plan.lawns;
    const st = Math.sin(plan.th), ct = Math.cos(plan.th);
    const faceV = (sv) => Math.atan2(-sv * -st, -sv * ct); // regard vers v = 0
    const faceU = (su) => Math.atan2(-su * ct, -su * st); // regard vers u = 0
    for (const su of [-1, 1]) {
      for (let u = ua + 2; u <= ub - 9; u += 3.7) {
        for (const sv of [-1, 1]) {
          const [x, z] = plan.toWorld(su * u, sv * 3.6);
          if (!blocked(x, z, 1.9)) spots.push({ x, z, ry: faceV(sv) });
        }
      }
    }
    for (const sv of [-1, 1]) {
      for (let v = va + 2; v <= vb - 3; v += 3.7) {
        for (const su of [-1, 1]) {
          const [x, z] = plan.toWorld(su * 3.6, sv * v);
          if (!blocked(x, z, 1.9)) spots.push({ x, z, ry: faceU(su) });
        }
      }
    }
    treeAt = plan.toWorld(ub - 4, 0);
  } else {
    const rows = [[-0.36, 1], [-0.14, -1], [0.14, 1], [0.36, -1]]; // [lz relatif, sens du comptoir]
    for (const [fz, dir] of rows) {
      for (let lx = -W / 2 + 4; lx <= W / 2 - 4; lx += 3.7) {
        if (Math.abs(lx) < 7) continue; // allée du sapin
        const [x, z] = toWorld(lx, fz * D);
        if (ctx.waterMask?.isWater(x, z) || blocked(x, z, 1.9)) continue;
        spots.push({ x, z, ry: yaw + (dir > 0 ? 0 : Math.PI) });
      }
    }
  }
  if (!spots.length) return;

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const chalets = new THREE.InstancedMesh(chaletGeometry(), mat, spots.length);
  chalets.name = 'noel-chalets';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  // guirlandes : 9 ampoules sous l'auvent de chaque chalet
  const lights = [], lightCol = [];
  const PAL = [0xffd27a, 0xff5a5a, 0x7ad0ff, 0xffffff, 0x9dff7a];
  spots.forEach((p, i) => {
    const y = ground(p.x, p.z);
    q.setFromAxisAngle(up, p.ry);
    m4.compose(new THREE.Vector3(p.x, y, p.z), q, one);
    chalets.setMatrixAt(i, m4);
    tint.setHSL(0.07, 0.25 + ((i * 37) % 10) / 40, 0.75 + ((i * 53) % 10) / 45);
    chalets.setColorAt(i, tint);
    const fx = Math.sin(p.ry), fz = Math.cos(p.ry), sx = Math.cos(p.ry), sz = -Math.sin(p.ry);
    for (let k = 0; k < 9; k++) {
      const u = -1.5 + (3 * k) / 8;
      const sag = 0.12 * Math.sin((k / 8) * Math.PI);
      lights.push(p.x + sx * u + fx * 1.88, y + 2.4 - sag, p.z + sz * u + fz * 1.88);
      lightCol.push(PAL[(i + k) % PAL.length]);
    }
    // collision : la caisse du chalet
    ctx.colliders?.push({ minX: p.x - 1.7, maxX: p.x + 1.7, minY: y, maxY: y + 2.8, minZ: p.z - 1.7, maxZ: p.z + 1.7 });
  });
  chalets.instanceMatrix.needsUpdate = true;
  chalets.computeBoundingSphere();
  chalets.castShadow = true;
  chalets.receiveShadow = true;
  ctx.scene.add(chalets);

  // Le grand sapin, au centre de l'allée transversale (square : au bout de
  // la grande allée)
  const [tx, tz] = treeAt ?? toWorld(0, 0);
  const ty = ground(tx, tz);
  const tree = new THREE.Mesh(treeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  tree.name = 'noel-sapin';
  tree.position.set(tx, ty, tz);
  tree.castShadow = true;
  ctx.scene.add(tree);
  ctx.colliders?.push({ minX: tx - 1.2, maxX: tx + 1.2, minY: ty, maxY: ty + 11, minZ: tz - 1.2, maxZ: tz + 1.2 });
  const star = makeGlowSprite(0xffe9a0, 2.2, 1);
  star.position.set(tx, ty + 11.5, tz);
  star.name = 'noel-etoile';
  ctx.scene.add(star);
  // boules et ampoules en spirale autour du sapin
  for (let k = 0; k < 110; k++) {
    const h = 1.6 + (k / 110) * 9;
    const r = 3.4 * (1 - (h - 1.4) / 10.2) + 0.15;
    const a = k * 2.4;
    lights.push(tx + Math.cos(a) * r, ty + h, tz + Math.sin(a) * r);
    lightCol.push(PAL[k % PAL.length]);
  }

  // Ampoules : points additifs qui scintillent (phase par ampoule), allumés
  // à la nuit tombée (uNight), plus discrets le jour
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  const col = new Float32Array(lightCol.length * 3);
  lightCol.forEach((hex, i) => { const cc = new THREE.Color(hex); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; });
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const U = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 300 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `uniform float uTime; uniform float uNight; uniform float uScale;
      varying vec3 vC; varying float vA; // (attribut color déclaré par vertexColors)
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float ph = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
        vA = (0.25 + 0.75 * uNight) * (0.65 + 0.35 * sin(uTime * 2.2 + ph));
        vC = color;
        gl_PointSize = clamp(uScale * (0.16 + 0.1 * uNight) / -mv.z, 1.5, 22.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float a = clamp(1.0 - dot(d, d) * 4.0, 0.0, 1.0);
        gl_FragColor = vec4(vC * a * a * vA * 1.6, 1.0);
      }`,
  }));
  pts.name = 'noel-lumieres';
  pts.frustumCulled = false;
  pts.userData.noShadow = true;
  ctx.scene.add(pts);
  ctx.updatables.push((dt) => {
    U.uTime.value += dt;
    U.uNight.value = Math.min(1, (ctx.env?.night ?? 0) * 1.6);
    star.material.opacity = 0.5 + 0.5 * U.uNight.value;
    // invisible au-delà de 400 m (on ne voit plus des ampoules)
    const cam = ctx.camera?.position;
    pts.visible = !ctx.inHiFi && (!cam || (cam.x - tx) ** 2 + (cam.z - tz) ** 2 < 400 * 400);
  });

  // Vin chaud au chalet le plus proche du sapin
  const VIN = ['🍷 Un vin chaud, un ! Ça réchauffe les gones.', '🥨 Bretzel et marrons chauds, régale-toi !',
    '🧣 Tu repars avec une écharpe de canut. Classe.', '🍪 Un pain d’épices de Dijon… à Lyon ? On ne dira rien.'];
  const near = spots.reduce((a, b) => ((b.x - tx) ** 2 + (b.z - tz) ** 2 < (a.x - tx) ** 2 + (a.z - tz) ** 2 ? b : a));
  let n = 0;
  ctx.interactables?.push({
    x: near.x + Math.sin(near.ry) * 2.2, z: near.z + Math.cos(near.ry) * 2.2, r: 2.6,
    label: '🍷 Vin chaud du marché de Noël',
    action: () => ctx.toast?.(VIN[n++ % VIN.length]),
  });
  ctx.pois?.push({ id: 'marche-noel', nom: 'Marché de Noël', emoji: '🎄', x: tx, z: tz });
}
