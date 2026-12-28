import * as THREE from 'three';
import { surCourse, troncFerme } from './routeFermee.js';
import { roadHalf } from './roadfit.js';
import { audio } from '../audio.js';
import { makeRand, riverCx, riverHalf } from './layout.js';
import { detail } from '../render/detail.js';
import { carGeometry, carSpec, carEye, makeCarMaterial, createCarRig, takeSharedRig, DRIVE_HELP } from './carModels.js';
import { laneLayout } from './lanes.js';
import { feu, doitSArreter, vitesseSure, trajetsEnConflit } from './reglesTrafic.js';
import { MAP } from './mapScale.js';
import { roadPose } from './roadPose.js';


// Circulation des quais : avenues le long des berges — qui SUIVENT le tracé
// courbe des fleuves —, trafic de voitures (modèles de carModels.js, UN
// InstancedMesh par modèle), voitures garées déterministes, et des berlines
// et décapotables qu'on peut vraiment conduire (voiture « en pièces » de
// createCarRig : roues qui tournent et braquent, caisse qui prend du roulis,
// animée par driveFx.js).
//
// La conduite passe par ctx.startDrive / ctx.stopDrive (branchés dans
// main.js sur controls.setVehicle). Les voitures ne sont pas synchronisées
// entre clients : chacun voit son propre trafic, comme les péniches.

const CAR_COLORS = [0xc0392b, 0x2c6ebb, 0xe8e6df, 0x5b6470, 0xd9a441, 0x3f7a4d, 0x8a4d9e];
const CABRIO_COLORS = [0xd9333f, 0x00b8a9, 0xffd23f, 0xff7a4d, 0x4da6ff, 0xc44dff];

const LANE = 1.7; // demi-écart des deux voies
const AVENUE_W = 7;

// roads (ville OSM) : les voitures roulent sur le VRAI réseau de rues, à
// droite, recyclées autour du joueur (comme les Vélo'v), et suivent le relief
// et les tabliers des ponts ; plus d'avenues de berge inventées.
export function buildTraffic(ctx, bands, maxHalf = 110, roads = null) {
  const rand = makeRand(4242);
  const net = roads ? buildRoadNet(ctx, roads) : null;
  ctx.trafficNet = net; // (réseau de voies, lu par les contrôles de concordance)
  ctx.trafficRoads = roads;
  const L = Math.min((ctx.worldBound ?? 134) - 6, maxHalf);

  // --- Avenues : une chaussée de chaque côté de chaque fleuve. Si les
  // contours RÉELS de berge existent (ctx.quayContours, mode OSM), l'avenue
  // suit la berge : promenade piétonne de 6 m au bord de l'eau, puis la
  // route — plus jamais de voitures qui roulent au-dessus de l'eau là où
  // la ligne médiane sous-estime la largeur réelle du fleuve.
  // side = côté immeubles (pour y ranger les voitures garées).
  const W0 = ctx.worldBound ?? 200;
  const bankLookup = (band, side) => {
    if (!ctx.quayContours?.length) return null;
    const res = 8;
    const n = Math.ceil((2 * W0) / res);
    const arr = new Float32Array(n).fill(NaN);
    const half = riverHalf(band);
    for (const { pts } of ctx.quayContours) {
      for (const [x, z] of pts) {
        const cx = riverCx(band, z);
        if (Math.abs(x - cx) > half + 50) continue; // autre bande / trop loin
        if (side > 0 ? x < cx : x > cx) continue; // mauvaise rive
        const i = Math.floor((z + W0) / res);
        if (i < 0 || i >= n) continue;
        // bord d'eau le plus EXTÉRIEUR à ce z : la route passe derrière
        if (Number.isNaN(arr[i]) || (side > 0 ? x > arr[i] : x < arr[i])) arr[i] = x;
      }
    }
    // bouche-trous : report avant/arrière
    for (let i = 1; i < n; i++) if (Number.isNaN(arr[i])) arr[i] = arr[i - 1];
    for (let i = n - 2; i >= 0; i--) if (Number.isNaN(arr[i])) arr[i] = arr[i + 1];
    if (Number.isNaN(arr[0])) return null;
    return (z) => arr[Math.max(0, Math.min(n - 1, Math.floor((z + W0) / res)))];
  };
  const avenues = [];
  for (const band of net ? [] : bands) {
    const half = riverHalf(band);
    const zLo = Math.max(band.zMin ?? -L, -L);
    const zHi = Math.min(band.zMax ?? L, L);
    if (zHi - zLo < 60) continue;
    for (const side of [-1, 1]) {
      const bank = bankLookup(band, side);
      avenues.push({
        side,
        zLo, zHi,
        ax: bank
          ? (z) => bank(z) + side * (6 + AVENUE_W / 2)
          : (z) => riverCx(band, z) + side * (half + 11.5),
      });
    }
  }
  const roadTex = makeAvenueTexture();
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, color: 0x6e7176 }); // enrobé sombre, vraie route noire
  for (const av of avenues) {
    // Ruban de chaussée tessellé le long de la courbe
    const STEP = 8, pos = [], uv = [];
    for (let z = av.zLo; z < av.zHi; z += STEP) {
      const za = z, zb = Math.min(z + STEP, av.zHi);
      const xa = av.ax(za), xb = av.ax(zb);
      pos.push(
        xa - AVENUE_W / 2, 0.019, za, xa + AVENUE_W / 2, 0.019, za, xb + AVENUE_W / 2, 0.019, zb,
        xa - AVENUE_W / 2, 0.019, za, xb + AVENUE_W / 2, 0.019, zb, xb - AVENUE_W / 2, 0.019, zb
      );
      const va = za / 14, vb = zb / 14;
      uv.push(0, va, 1, va, 1, vb, 0, va, 1, vb, 0, vb);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const strip = new THREE.Mesh(geo, roadMat);
    strip.userData.noShadow = true;
    ctx.scene.add(strip);
  }

  // --- Flotte instanciée : carrosseries, cabines, essieux -----------------
  // (trafic roulant + voitures garées dans les mêmes InstancedMesh)
  const moving = []; // { i, av, z, dir, speed }
  const parked = []; // { i, x, z, ry }

  for (const av of avenues) {
    const len = av.zHi - av.zLo;
    // Densité de trafic proportionnelle à la longueur d'avenue
    const perLane = Math.max(2, Math.min(8, Math.round(len / 110)));
    for (const dir of [1, -1]) {
      for (let k = 0; k < perLane; k++) {
        moving.push({
          av,
          z: av.zLo + rand() * len,
          dir,
          speed: 8 + rand() * 4,
        });
      }
    }
    // Stationnement le long du bord extérieur (côté immeubles)
    for (let z = av.zLo + 8; z < av.zHi - 8; z += 13) {
      if (Math.abs(z) < 9 || rand() < 0.4) continue; // ponts + trous
      const px = av.ax(z) + av.side * (AVENUE_W / 2 + 1.1);
      const box = {
        minX: px - 1.1, maxX: px + 1.1, minY: 0, maxY: 1.4,
        minZ: z - 2.2, maxZ: z + 2.2,
      };
      parked.push({ x: px, z: z + (rand() - 0.5) * 2, ry: rand() < 0.1 ? 0.2 : 0, box });
      // Les voitures garées sont solides (tant que personne ne les conduit)
      box.car = true;
      ctx.colliders.push(box);
    }
  }

  // Ville OSM : flotte recyclée sur les rues + voitures conduisibles garées
  // au bord des petites rues (celles où parked.js ne gare rien)
  if (net) {
    const pool = detail.level === 'eleve' ? 30 : detail.level === 'moyen' ? 20 : 12;
    for (let k = 0; k < pool; k++) {
      moving.push({ net: true, seg: null, t: 0, speed: 7 + rand() * 4, x: 0, z: 0, y: -60, ry: 0, wait: 0 });
    }
    parked.push(...net.parkSpots);
  }

  // Modèles tirés au sort (jamais la décapotable : elles ont leurs places)
  const FLEET = ['citadine', 'citadine', 'berline', 'suv', 'citadine', 'coupe', 'berline', 'citadine', 'utilitaire', 'suv', 'sport'];
  // (deux jeux de maillages : roulantes = phares la nuit, garées = éteintes)
  const slots = new Map(); // clé « modèle|m » ou « modèle|p » → nombre d'instances
  const assign = (rolling) => (car) => {
    car.type = FLEET[Math.floor(rand() * FLEET.length)];
    car.mkey = `${car.type}|${rolling ? 'm' : 'p'}`;
    car.slot = slots.get(car.mkey) ?? 0;
    slots.set(car.mkey, car.slot + 1);
  };
  moving.forEach(assign(true));
  parked.forEach(assign(false));
  // (les voitures qui roulent : roues qui tournent, braquent, caisse qui
  // penche — variante `roll` de la géométrie + attribut d'instance carRoll)
  const matOn = makeCarMaterial({ roll: true }), matOff = makeCarMaterial({ lights: 'off' });
  const rollGeo = (type, lod, count) => {
    const src = carGeometry(type, lod, true), g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a); // tampons partagés
    g.boundingSphere = src.boundingSphere;
    const att = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    att.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('carRoll', att);
    return g;
  };
  const meshes = new Map();
  for (const [key, count] of slots) {
    const [type, k] = key.split('|');
    const im = new THREE.InstancedMesh(k === 'm' ? rollGeo(type, 1, count) : carGeometry(type, 1), k === 'm' ? matOn : matOff, count);
    im.userData.auRetro = true; // (render/retros.js)
    // les voitures bougent : pas de sphère englobante figée (elle mentirait)
    im.frustumCulled = false;
    im.castShadow = true;
    im.receiveShadow = true;
    meshes.set(key, im);
  }

  // FINESSE COMPLÈTE DE PRÈS (15/12/2026) : les voitures qui ROULENT à
  // moins de NEAR_D m prennent la géométrie complète sans habitacle
  // (carGeometry 0, comme les voitures garées de parked.js) dans une petite
  // réserve par modèle (NEAR_CAP places, `count` = places prises) ; leur
  // instance allégée est rangée sous le sol. Pas au palier Bas.
  const NEAR_D = 22, NEAR_CAP = 4;
  const nearPools = new Map();
  if (detail.level !== 'bas') {
    for (const key of meshes.keys()) {
      if (!key.endsWith('|m')) continue;
      const im = new THREE.InstancedMesh(rollGeo(key.split('|')[0], 0, NEAR_CAP), matOn, NEAR_CAP);
      im.userData.auRetro = true;
      im.frustumCulled = false;
      im.castShadow = true;
      im.receiveShadow = true;
      im.count = 0;
      im.setColorAt(0, new THREE.Color());
      nearPools.set(key, { im, cars: [] });
      ctx.scene.add(im);
    }
  }
  ctx.trafficNear = nearPools; ctx.trafficMoving = moving; // (bancs d'essai)
  /** voiture du trafic détruite (missile) : elle ne revient que plus tard, ailleurs */
  ctx.detruireVoiture = (car) => { setCar(car, 0, 0, 0, -60); car.seg = null; car.wait = 9; car.speed = 0; car.y = -60; };
  // VOITURES QU'ON TAPE (heurts.js) : celles qui roulent ont un obstacle à la demande, autour de ma voiture
  const autour = [];
  const boite = (car) => {
    const S = carSpec(car.type), hl = S.L / 2 + 0.07, hw = S.W / 2, s = Math.abs(Math.sin(car.ry)), k = Math.abs(Math.cos(car.ry)), ex = s * hl + k * hw, ez = k * hl + s * hw, y = car.y ?? 0;
    const b = (car.box ??= { car: true, obb: [], vit: [0, 0], frole() { car.stun = 2.5; }, prendre: (b) => saisie(car, b) }); b.minX = car.x - ex; b.maxX = car.x + ex; b.minZ = car.z - ez; b.maxZ = car.z + ez; b.minY = y; b.maxY = y + S.roof[2]; b.obb.splice(0, 5, car.x, car.z, car.ry, hl, hw);
    b.vit[0] = -Math.sin(car.ry) * car.speed; b.vit[1] = -Math.cos(car.ry) * car.speed; return b;
  };
  ctx.traficProche = (p, r) => { autour.length = 0; for (const car of moving) if (!car.corps && (car.seg || !car.net) && Math.abs(car.x - p.x) + Math.abs(car.z - p.z) < r * 1.4 && Math.abs((car.y ?? 0) - p.y) < 6) autour.push(boite(car)); return autour; };
  /** elle quitte la circulation (car.corps), et la reprend plus tard ailleurs */
  function saisie(car, b) {
    car.corps = true; car.seg = null; car.speed = 0; car.pitch = car.roll = car.steer = 0; b.vit = null; car.box = null;
    const bouger = (x, y, z, yaw, pitch, roll) => { car.x = x; car.y = y; car.z = z; car.ry = yaw; car.sp = pitch; car.sr = roll; setCar(car, x, z, yaw, y); }, rendre = () => { ctx.detruireVoiture(car); car.corps = false; car.wait = 1; car.sp = car.sr = 0; };
    return { type: car.type, paint: car.paint, pitch: car.sp ?? 0, roll: car.sr ?? 0, bouger, poser() {}, cacher() { setCar(car, 0, 0, 0, -60); }, revenir: rendre, reprendre: rendre };
  }
  let eye = null; // position du joueur, posée à chaque tour
  const _hide = new THREE.Matrix4().makeTranslation(0, -60, 0), _tmp = new THREE.Matrix4(), _tc = new THREE.Color();
  function nearRelease(car) {
    const pool = nearPools.get(car.mkey), i = car.nearIdx;
    const last = pool.cars.pop();
    if (last !== car) {
      pool.cars[i] = last;
      last.nearIdx = i;
      pool.im.getMatrixAt(pool.cars.length, _tmp); pool.im.setMatrixAt(i, _tmp);
      pool.im.getColorAt(pool.cars.length, _tc); pool.im.setColorAt(i, _tc);
      const ra = pool.im.geometry.attributes.carRoll, j = pool.cars.length;
      ra.setXYZW(i, ra.getX(j), ra.getY(j), ra.getZ(j), ra.getW(j));
      ra.needsUpdate = true;
    }
    car.nearIdx = -1;
    pool.im.count = pool.cars.length;
    pool.im.instanceMatrix.needsUpdate = true;
    pool.im.instanceColor.needsUpdate = true;
  }
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _c = new THREE.Color();

  // (l'avant des modèles est en -z : ry = cap, comme les contrôles)
  function setCar(car, x, z, ry, y = 0) {
    _e.set(y > -50 ? car.sp ?? 0 : 0, ry, y > -50 ? car.sr ?? 0 : 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s);
    const pool = nearPools.get(car.mkey);
    if (pool) {
      const d = eye && y > -50 ? Math.hypot(eye.x - x, eye.z - z) : Infinity;
      const isNear = car.nearIdx >= 0;
      if (isNear && d > NEAR_D + 4) nearRelease(car);
      else if (!isNear && d < NEAR_D && pool.cars.length < NEAR_CAP) {
        car.nearIdx = pool.cars.length;
        pool.cars.push(car);
        pool.im.count = pool.cars.length;
        pool.im.setColorAt(car.nearIdx, _tc.setHex(car.paint ?? 0xffffff));
        pool.im.instanceColor.needsUpdate = true;
      }
      if (car.nearIdx >= 0) {
        pool.im.setMatrixAt(car.nearIdx, _m);
        pool.im.instanceMatrix.needsUpdate = true;
        meshes.get(car.mkey).setMatrixAt(car.slot, _hide);
        putRoll(pool.im, car.nearIdx, car);
        return;
      }
    }
    const im = meshes.get(car.mkey);
    im.setMatrixAt(car.slot, _m);
    putRoll(im, car.slot, car);
  }
  function putRoll(im, i, car) {
    const ra = im.geometry.attributes.carRoll;
    if (!ra) return;
    ra.setXYZW(i, car.spin ?? 0, car.steer ?? 0, car.pitch ?? 0, car.roll ?? 0);
    ra.needsUpdate = true;
  }
  // CONDUITE DU TRAFIC (16/12/2026) : rotation des roues d'après la distance
  // parcourue, braquage d'après la vitesse de lacet (empattement), caisse qui
  // plonge au freinage / se cabre à l'accélération et penche dans les virages
  // (lissés ; dessinés par le vertex shader, `carRoll`)
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  function dynamics(car, dt, still) {
    const S = carSpec(car.type);
    car.spin = ((car.spin ?? 0) + car.speed * dt / S.r) % (Math.PI * 2);
    if (still || dt <= 0) { car.vPrev = car.speed; car.ryPrev = car.ry; return; }
    const acc = (car.speed - (car.vPrev ?? car.speed)) / dt;
    let dy = car.ry - (car.ryPrev ?? car.ry);
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    car.vPrev = car.speed; car.ryPrev = car.ry;
    const k = Math.min(1, dt * 5);
    car.accS = (car.accS ?? 0) + (clampN(acc, -12, 6) - (car.accS ?? 0)) * k;
    car.yawS = (car.yawS ?? 0) + (clampN(dy / dt, -2, 2) - (car.yawS ?? 0)) * k;
    car.pitch = clampN(car.accS * 0.004, -0.035, 0.022);
    car.roll = clampN(-car.speed * car.yawS * 0.011, -0.045, 0.045);
    car.steer = clampN(Math.atan(Math.abs(S.wr - S.wf) * car.yawS / Math.max(car.speed, 1.5)), -0.55, 0.55);
  }

  // Position/orientation d'une voiture de trafic sur son avenue courbe :
  // x = chaussée à ce z + déport de voie ; cap = tangente de la courbe.
  function placeCar(car) {
    if (car.net) return;
    car.x = car.av.ax(car.z) + LANE * car.dir;
    const ahead = car.av.ax(car.z + car.dir * 4) + LANE * car.dir;
    car.ry = Math.atan2(ahead - car.x, car.dir * 4) + Math.PI;
  }

  moving.forEach((car, idx) => {
    car.i = idx;
    car.cruise = car.speed;
    car.allure = 0.86 + ((idx * 7) % 11) / 34; // chacun son tempérament (0,86 à 1,15)
    placeCar(car);
    car.paint = CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)];
    meshes.get(car.mkey).setColorAt(car.slot, _c.setHex(car.paint));
    setCar(car, car.x, car.z, car.ry, car.y ?? 0);
  });
  parked.forEach((car) => {
    car.paint = CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)];
    meshes.get(car.mkey).setColorAt(car.slot, _c.setHex(car.paint));
    setCar(car, car.x, car.z, car.ry, car.y ?? 0);
    // TOUTES les voitures garées de la flotte sont conduisibles (poursuite)
    makeBerline(ctx, car, setCar);
  });
  for (const im of meshes.values()) {
    im.instanceColor.needsUpdate = true;
    ctx.scene.add(im);
  }
  const touched = () => { for (const im of meshes.values()) im.instanceMatrix.needsUpdate = true; };

  // --- Trafic roulant + gare au piéton ------------------------------------
  let runOverCd = 0;
  let tick = 0;
  const bySeg = new Map();
  ctx.updatables.push((dt) => {
    runOverCd -= dt;
    tick++;
    const p = ctx.playerPos?.();
    eye = p;
    const drive = ctx.isDriving?.() ? ctx.drivenCar?.() : null; // { x, z, heading, vx, vz }
    // qui roule sur quel tronçon (espacement entre voitures)
    if (net) {
      bySeg.clear();
      for (const car of moving) if (car.net && car.seg) {
        if (!bySeg.has(car.seg)) bySeg.set(car.seg, []);
        bySeg.get(car.seg).push(car);
      }
    }
    for (const car of moving) {
      if (car.corps) continue; // percutée : heurts.js la bouge
      if (car.net) {
        if (!p) continue;
        if (!car.seg || Math.hypot(p.x - car.x, p.z - car.z) > (drive ? 240 : 210)) {
          car.wait -= dt;
          if (car.wait > 0) continue;
          car.wait = 1; // nouvel essai dans 1 s si aucune rue libre
          if (!net.spawn(car, p, tick < 3, rand, moving, drive, regard())) { setCar(car, 0, 0, 0, -60); continue; }
          car.speed = car.seg.pr.v * car.allure * 0.8;
          car.attente = 0;
          car.ryPrev = car.vPrev = undefined; car.accS = car.yawS = car.pitch = car.roll = car.steer = 0;
        }
        const far = Math.abs(p.x - car.x) + Math.abs(p.z - car.z) > 140;
        car.speed = followSpeed(car, dt, p, drive);
        if (!car.seg) continue;
        net.advance(car, dt, rand);
        if (far && (tick + car.i) % 6 !== 0) { car.spin = ((car.spin ?? 0) + car.speed * dt / 0.33) % 6.2832; continue; }
        net.place(car, far ? 1 : dt);
        dynamics(car, dt, far);
        setCar(car, car.x, car.z, car.ry, car.y);
        if (!far && runOverCd <= 0 && !drive && car.speed > 1.5 &&
          Math.hypot(p.x - car.x, p.z - car.z) < 1.8 && Math.abs(p.y - car.y) < 1.6) {
          runOverCd = 1.6;
          audio.horn();
          audio.crash();
          ctx.onRunOver?.();
        }
        if (drive && !far) bumpPlayer(car, p, drive);
        continue;
      }
      car.z += car.dir * car.speed * dt;
      if (car.z > car.av.zHi + 2) car.z = car.av.zLo - 2;
      if (car.z < car.av.zLo - 2) car.z = car.av.zHi + 2;
      // Veille au loin : à +160 m, la voiture avance mais son placement
      // (berge, cap, matrices) n'est recalculé qu'à ~6 Hz — invisible à
      // cette distance, et le CPU respire sur les grandes cartes.
      const far = p && Math.abs(p.x - car.x) + Math.abs(p.z - car.z) > 160;
      if (far && (tick + car.i) % 10 !== 0) continue;
      placeCar(car);
      dynamics(car, far ? 0 : dt, far);
      setCar(car, car.x, car.z, car.ry);
      if (drive && !far) bumpPlayer(car, p, drive);

      // Écrasé par un chauffard : dégâts (validés côté serveur) + klaxon
      if (p && !far && runOverCd <= 0 && !drive) {
        if (Math.abs(p.x - car.x) < 1.5 && Math.abs(p.z - car.z) < 2.5 && p.y < 1.6) {
          runOverCd = 1.6;
          audio.horn();
          audio.crash();
          ctx.onRunOver?.();
        }
      }
    }
    touched();
  });

  // où regarde le joueur (rien ne doit apparaître devant lui)
  const _reg = new THREE.Vector3();
  const regard = () => (ctx.camera ? ctx.camera.getWorldDirection(_reg) : null);

  // Vitesse d'une voiture du trafic (refaite le 22/12/2026, règles dans
  // reglesTrafic.js) : elle regarde son TRAJET sur ~60 m et prend la plus basse des
  // vitesses permises par la rue, le virage, la voiture de devant, le feu, le
  // carrefour (premier arrivé, premier passé, si les trajets se gênent), la ruelle
  // où l'on ne se croise pas (passage réservé), le joueur à pied ou au volant.
  function followSpeed(car, dt, p, drive) {
    if (car.stun > 0) { car.stun -= dt; return Math.max(0, car.speed - 20 * dt); }
    const v = car.speed, sg0 = car.seg;
    net.remplir(car, rand);
    let want = Math.min(sg0.pr.v * car.allure, net.turnCap(car)), motif = null;
    const borne = (x, m) => { if (x < want) { want = x; motif = m; } };
    // devant sur le même tronçon
    let lead = null, gap = Infinity;
    for (const o of bySeg.get(sg0) ?? []) if (o !== car && o.t > car.t && o.t - car.t < gap) { gap = o.t - car.t; lead = o; }
    let D = sg0.len - car.t, A = sg0;
    for (const B of car.path) {
      if (D > 62) break;
      const nd = net.noeud(A.kb), alt = B.tr && B.tr !== A.tr;
      if (nd || alt) {
        const ds = D - (nd ? nd.R + 1.6 : 0.8) - 2.3; // l'avant de la voiture à la ligne d'arrêt
        if (ds > -1) {
          // une course est en cours sur La Choulans : on n'y traverse pas
          if (ctx.choulansEnCours && nd && surCourse(A.b[0], A.b[1], 11)) { borne(vitesseSure(ds), 'course'); break; }
          const f = nd && net.feuDe(A, ctx.noeudsFeux);
          if (f && doitSArreter(f, ds, v)) { borne(vitesseSure(ds), 'feu'); break; }
          if (ds < 8 + (v * v) / 7) {
            if (nd && (car.attente ?? 0) < 9 && !net.passer(nd, car, A, B, bySeg)) { borne(vitesseSure(ds), 'priorité'); break; }
            if (alt && (car.attente ?? 0) < 30 && !net.reserver(B, car)) { borne(vitesseSure(ds), 'ruelle'); break; }
          }
        }
        // on aborde un carrefour sans feu au pas de sa rue, un peu moins vite
        if (nd && !f0(A)) borne(vitesseSure(Math.max(0, D - 4), 6.5, 3), 'approche');
      }
      if (!lead) for (const o of bySeg.get(B) ?? []) if (D + o.t < gap) { gap = D + o.t; lead = o; }
      borne(vitesseSure(D, B.pr.v * car.allure, 2.5), 'rue');
      D += B.len; A = B;
    }
    if (lead) borne(vitesseSure(gap - 6.2, Math.max(0, lead.speed - 0.3)), 'file');
    const fx = -Math.sin(car.ry), fz = -Math.cos(car.ry);
    // filet de sécurité : une voiture d'une AUTRE file dans le couloir, tout près
    for (const o of moving) {
      if (o === car || !o.seg || o === lead) continue;
      const dx = o.x - car.x, dz = o.z - car.z;
      if (Math.abs(dx) + Math.abs(dz) > 16 || Math.abs((o.y ?? 0) - (car.y ?? 0)) > 3) continue;
      const av = dx * fx + dz * fz, co = Math.abs(dx * fz - dz * fx);
      const dot = fx * -Math.sin(o.ry) + fz * -Math.cos(o.ry), large = 1.7 + 1.1 * (1 - Math.abs(dot));
      if (av < 0.5 || av > 6.5 + v * 0.9 || co > large) continue;
      // chacun voit l'autre : le plus petit numéro passe
      const av2 = dx * Math.sin(o.ry) + dz * Math.cos(o.ry), co2 = Math.abs(-dx * -Math.cos(o.ry) + dz * -Math.sin(o.ry));
      if (av2 > 0.5 && co2 < large && car.i < o.i) continue;
      if ((car.attente ?? 0) > 6) continue;
      borne(vitesseSure(av - 5.6, Math.max(0, o.speed * dot)), 'autre');
    }
    // une voiture accidentée ou poussée sur la chaussée
    for (const o of ctx.heurts?.obstacles() ?? []) {
      const dx = o.x - car.x, dz = o.z - car.z, av = dx * fx + dz * fz;
      if (av > 0.5 && av < 9 + (v * v) / 7 && Math.abs(dx * fz - dz * fx) < 1.9 && Math.abs(o.y - (car.y ?? 0)) < 2) borne(vitesseSure(av - 5.4, 0, 6), 'autre');
    }
    // le JOUEUR : sa voiture, ou lui à pied
    const J = drive ?? p, dx = J.x - car.x, dz = J.z - car.z;
    const av = dx * fx + dz * fz, co = Math.abs(dx * fz - dz * fx), dy = Math.abs((p.y ?? 0) - (car.y ?? 0));
    if (av > 0 && av < 10 + (v * v) / 6 && co < (drive ? 2.2 : 1.6) && dy < 2.2) {
      if (drive) borne(vitesseSure(av - 6, Math.max(0, drive.vx * fx + drive.vz * fz), 6), 'joueur');
      else borne(vitesseSure(av - 4.4, 0, 6), 'joueur');
      if (v < 1) car.blocked = (car.blocked ?? 0) + dt;
      if (car.blocked > 1.8 && av < 9) {
        car.blocked = -5; // pas plus d'un klaxon toutes les ~7 s
        if (Math.hypot(dx, dz) < 30) audio.horn();
      }
    } else if ((car.blocked ?? 0) > 0) car.blocked = 0;
    // DÉGAGEMENT : bloquée longtemps, elle change d'itinéraire, puis repart ailleurs
    // si personne ne la regarde (jamais de bouchon éternel)
    if (v < 0.3 && motif && motif !== 'feu' && motif !== 'joueur' && motif !== 'course') {
      car.attente = (car.attente ?? 0) + dt;
      if (motif === 'ruelle' && car.attente > 7 && !car.detour) { car.detour = true; net.detourner(car, rand); }
      if (car.attente > 22) {
        const g = regard(), d = Math.hypot(dx, dz);
        if (d > 90 || (d > 30 && g && (car.x - p.x) * g.x + (car.z - p.z) * g.z < 0)) { car.seg = null; car.wait = 0.5; setCar(car, 0, 0, 0, -60); return 0; }
      }
    } else if (v > 2) { car.attente = 0; car.detour = false; }
    car.motif = motif;
    return Math.max(0, v + THREE.MathUtils.clamp(want - v, -9 * dt, 3.2 * dt));
  }
  const f0 = (A) => net.feuDe(A, ctx.noeudsFeux);

  // Accrochage avec la voiture du joueur : deux cercles par voiture (avant /
  // arrière), on repousse le joueur (contrôles) et la voiture du trafic pile.
  function bumpPlayer(car, p, drive) {
    if (drive.char || ctx.heurts) return; // (chars.js l'écrase ; sinon heurts.js, par le contact de la caisse)
    if (Math.abs(p.x - car.x) + Math.abs(p.z - car.z) > 9 || Math.abs((p.y ?? 0) - (car.y ?? 0)) > 1.8) return;
    const ca = [-Math.sin(car.ry), -Math.cos(car.ry)], pa = [-Math.sin(drive.heading), -Math.cos(drive.heading)];
    let best = null;
    for (const a of [1.15, -1.15]) for (const b of [1.15, -1.15]) {
      const tx = car.x + ca[0] * a, tz = car.z + ca[1] * a;
      const px = drive.x + pa[0] * b, pz = drive.z + pa[1] * b;
      const d = Math.hypot(px - tx, pz - tz);
      if (d < 1.9 && (!best || d < best.d)) best = { d, nx: (px - tx) / (d || 1), nz: (pz - tz) / (d || 1) };
    }
    if (!best) return;
    ctx.bumpVehicle?.(best.nx, best.nz, 1.9 - best.d, car.speed);
    car.stun = 2.5;
  }

  // --- Décapotables conduisibles ------------------------------------------
  // Garées le long des accotements côté quai (jamais dans un bâtiment) :
  // plusieurs par avenue, réparties sur la longueur de la courbe.
  const spots = net ? net.cabrioSpots : [];
  for (const av of avenues) {
    const len = av.zHi - av.zLo;
    for (let k = 1; k <= 4; k++) {
      const z = av.zLo + (len * k) / 5 + 3; // décalé des ponts
      const sx = av.ax(z) - av.side * (AVENUE_W / 2 + 1.1); // accotement côté quai
      spots.push({ x: sx, z, ry: k % 2 ? Math.PI : 0 });
    }
  }
  spots.forEach((s, i) => {
    buildCabrio(ctx, s, CABRIO_COLORS[i % CABRIO_COLORS.length]);
  });
}

// Voiture garée conduisible (berline, citadine, coupé) : garée,
// c'est une instance du trafic (zéro géométrie en plus). Au volant, l'instance
// disparaît et une voiture « en pièces » du même modèle et de la même teinte
// prend sa place (createCarRig : roues, roulis, feux stop — une seule à la
// fois, réutilisée). Caméra de poursuite.
function makeBerline(ctx, p, setCar) {
  const S = carSpec(p.type);
  const car = {
    heading: p.ry, speed: 0, thirdPerson: true, kind: p.type,
    maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
    halfL: S.L / 2 + 0.07, halfW: S.W / 2, rig: null, eye: carEye(p.type),
  };
  const name = { citadine: 'la citadine', berline: 'la berline', coupe: 'le coupé', sport: 'la sportive', suv: 'le SUV', utilitaire: 'l’utilitaire' }[p.type] ?? 'la voiture';
  // Pseudo-groupe : startDrive/stopDrive ne lisent que .position
  const anchor = { position: new THREE.Vector3(p.x, p.y ?? 0, p.z) };
  let driving = false;
  const hl = car.halfL, hw = car.halfW;

  // Repose la voiture là où elle s'est arrêtée (collider approché par le cap)
  function park() {
    driving = false;
    gate.label = `E — Conduire ${name}`;
    p.x = anchor.position.x;
    p.z = anchor.position.z;
    p.y = anchor.position.y;
    gate.x = p.x;
    gate.z = p.z;
    const s = Math.abs(Math.sin(car.heading)), c = Math.abs(Math.cos(car.heading));
    p.box = {
      minX: p.x - (hw * c + hl * s), maxX: p.x + (hw * c + hl * s),
      minY: anchor.position.y, maxY: anchor.position.y + 1.4,
      minZ: p.z - (hl * c + hw * s), maxZ: p.z + (hl * c + hw * s),
    };
    p.box.car = true;
    p.box.obb = [p.x, p.z, car.heading, hl, hw];
    p.box.prendre = () => {
      if (driving) return null; const chez = (p.chez ??= [p.x, p.z, p.y ?? 0, car.heading]); gate.x = gate.z = 1e9;
      const bouger = (x, y, z, yaw, pitch, roll) => { p.x = x; p.y = y; p.z = z; car.heading = yaw; p.sp = pitch; p.sr = roll; setCar(p, x, z, yaw, y); };
      return { type: p.type, paint: p.paint, chez, bouger, poser(b) { p.box = b; gate.x = p.x; gate.z = p.z; }, cacher() { setCar(p, 0, 0, 0, -60); }, revenir() { p.sp = p.sr = 0; anchor.position.set(chez[0], chez[2], chez[1]); car.heading = chez[3]; park(); } };
    };
    ctx.colliders.push(p.box);
    if (car.rig) { ctx.scene.remove(car.rig.group); car.rig = null; }
    setCar(p, p.x, p.z, car.heading, anchor.position.y);
  }

  const gate = {
    x: p.x, z: p.z, r: 2.9,
    label: `E — Conduire ${name}`,
    action: () => {
      if (!driving) {
        driving = true;
        ctx.colliders.remove?.(p.box); // plus un obstacle : c'est NOTRE voiture
        gate.label = 'E — Couper le moteur et sortir';
        anchor.position.set(p.x, p.y ?? 0, p.z);
        setCar(p, 0, 0, 0, -60); // l'instance s'efface, la voiture en pièces la remplace
        car.rig = takeSharedRig(ctx.scene, p.type, p.paint);
        car.rig.group.position.copy(anchor.position);
        car.rig.group.rotation.y = car.heading;
        ctx.startDrive?.(car, anchor);
        ctx.notify?.(`🚗 ${name[0].toUpperCase()}${name.slice(1)} est à toi ! ${DRIVE_HELP}`);
      } else {
        park();
        ctx.stopDrive?.(car, anchor);
      }
    },
  };
  ctx.interactables.push(gate);

  // Mort au volant : la voiture reste sur place, moteur coupé
  ctx.abortRides?.push(() => {
    if (driving) park();
  });

  // Tant qu'on conduit : l'interactable suit (la voiture, c'est driveFx.js)
  ctx.updatables.push(() => {
    if (!driving) return;
    const q = ctx.playerPos?.();
    if (!q) return;
    anchor.position.set(q.x, q.y, q.z);
    gate.x = q.x;
    gate.z = q.z;
  });
}

function buildCabrio(ctx, spot, color) {
  const rig = createCarRig('cabrio', color);
  const group = rig.group;
  group.position.set(spot.x, spot.y ?? 0, spot.z);
  group.rotation.y = spot.ry;
  ctx.scene.add(group);
  const S = carSpec('cabrio');
  // garée, elle est solide comme les autres
  const prendre = () => {
    if (driving) return null; const c = (chez ??= [group.position.x, group.position.z, group.position.y, car.heading]); gate.x = gate.z = 1e9;
    const bouger = (x, y, z, yaw, pitch, roll) => { group.position.set(x, y, z); group.rotation.set(pitch, yaw, roll, 'YXZ'); car.heading = yaw; group.updateMatrix(); group.updateMatrixWorld(true); };
    return { type: 'cabrio', paint: color, chez: c, bouger, poser(b) { box = b; gate.x = group.position.x; gate.z = group.position.z; }, cacher() { group.visible = false; }, revenir() { group.visible = true; bouger(c[0], c[2], c[1], c[3], 0, 0); stop(); } };
  };
  let chez = null;
  const solid = () => {
    const s = Math.abs(Math.sin(car.heading)), c = Math.abs(Math.cos(car.heading));
    const hl = S.L / 2 + 0.07, hw = S.W / 2, x = group.position.x, z = group.position.z;
    const b = { minX: x - (hw * c + hl * s), maxX: x + (hw * c + hl * s), minY: group.position.y, maxY: group.position.y + 1.2,
      minZ: z - (hl * c + hw * s), maxZ: z + (hl * c + hw * s), car: true, obb: [x, z, car.heading, hl, hw], prendre };
    ctx.colliders.push(b);
    return b;
  };

  // 1re personne assumée : en décapotable on veut le vent dans les cheveux
  const car = {
    heading: spot.ry, speed: 0, thirdPerson: false, kind: 'cabrio', rig, eye: carEye('cabrio'),
    maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
    halfL: S.L / 2 + 0.07, halfW: S.W / 2,
  };
  let box = solid();
  let driving = false;

  const stop = () => {
    driving = false;
    gate.label = 'E — Conduire la décapotable';
    gate.x = group.position.x;
    gate.z = group.position.z;
    box = solid();
  };
  const gate = {
    x: spot.x, z: spot.z, r: 3,
    label: 'E — Conduire la décapotable',
    action: () => {
      if (!driving) {
        driving = true;
        ctx.colliders.remove?.(box);
        gate.label = 'E — Couper le moteur et sortir';
        ctx.startDrive?.(car, group);
        ctx.notify?.(`🚗 Vroum ! ${DRIVE_HELP}`);
      } else {
        ctx.stopDrive?.(car, group);
        stop();
      }
    },
  };
  ctx.interactables.push(gate);

  // Mort au volant (ou autre interruption) : la voiture reste sur place
  ctx.abortRides?.push(() => {
    if (driving) stop();
  });

  // Tant qu'on conduit : l'interactable suit (la carrosserie : driveFx.js)
  ctx.updatables.push(() => {
    if (!driving) return;
    const p = ctx.playerPos?.();
    if (!p) return;
    gate.x = p.x;
    gate.z = p.z;
  });
}

// Chaussée d'avenue : bitume + ligne centrale discontinue + bandes de rive
function makeAvenueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#383d47';
  g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 260; i++) {
    const v = 60 + Math.random() * 36;
    g.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.4)`;
    g.fillRect(Math.random() * 64, Math.random() * 128, 1.5, 1.5);
  }
  g.fillStyle = '#cdd2b8';
  g.fillRect(30, 10, 4, 46); // pointillés centraux
  g.fillRect(30, 74, 4, 46);
  g.fillStyle = 'rgba(210, 214, 200, 0.7)';
  g.fillRect(2, 0, 2, 128); // rives
  g.fillRect(60, 0, 2, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// --- Réseau de rues OSM pour la circulation --------------------------------
// Tronçons orientés : les deux sens (voie de droite), ou un seul sur deux
// voies pour les sens uniques OSM (road.o = ±1, champ facultatif des JSON
// récents) ; enchaînement aux carrefours, index spatial pour recycler les
// voitures autour du joueur.
function buildRoadNet(ctx, roads) {
  const _pose = {}, groundH = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const CELL = 50;
  const segs = [], grid = new Map(), ends = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  const nk = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  const wet = (x, z) => ctx.waterMask?.isWater(x, z) && !ctx.onBridge?.(x, z);
  // VOIES (ticket voitures) : la chaussée libre est ce qui reste entre les
  // files de STATIONNEMENT (parked.js, mêmes côtés : parkingSides) — avant,
  // la voie à 1,45 m de l'axe passait à travers les voitures garées des rues
  // moyennes (12 % des points de voie). Repère : coordonnée le long de la
  // normale gauche du tracé (p1 → p2) ; un sens = la voie de sa moitié.
  roads.forEach((road, roadIdx) => {
    // rues carrossables : grands axes (et, à l'échelle réelle, rues de
    // quartier dont la chaussée laisse passer — voir les seuils de voie)
    if (road.w < (MAP.k > 1 ? 5.5 : 7)) return;
    // files de circulation : même profil que le marquage peint (lanes.js) ;
    // aucune si trop étroit pour se croiser entre les voitures garées
    const { ways, profil } = laneLayout(road, roadIdx + 1);
    if (!ways.length) return;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.5 || wet((x1 + x2) / 2, (z1 + z2) / 2)) continue;
      if (MAP.k > 1 && troncFerme(x1, z1, x2, z2)) continue; // La Choulans : route fermée au trafic
      for (const [dir, ln] of ways) {
        const a = dir > 0 ? [x1, z1] : [x2, z2], b = dir > 0 ? [x2, z2] : [x1, z1];
        const sg = {
          a, b, len, lane: ln, ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, w: road.w, oneway: Boolean(road.o), ri: roadIdx + 1, ps: Boolean(road.ps), pr: profil, sens: dir, half: roadHalf(road),
          ka: nk(a[0], a[1]), kb: nk(b[0], b[1]),
        };
        const idx = segs.push(sg) - 1;
        const k = key(Math.floor((a[0] + b[0]) / 2 / CELL), Math.floor((a[1] + b[1]) / 2 / CELL));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(idx);
        if (!ends.has(sg.ka)) ends.set(sg.ka, []);
        ends.get(sg.ka).push(sg);
      }
    }
  });

  // CARREFOURS : nœuds où au moins trois directions se rejoignent
  // { R : demi-largeur de la plus grosse branche, tenants : voitures engagées }
  const noeuds = new Map(), voisins = new Map();
  for (const sg of segs) for (const [k, v] of [[sg.ka, sg.kb], [sg.kb, sg.ka]]) {
    let o = voisins.get(k);
    if (!o) voisins.set(k, (o = { v: new Set(), R: 0 }));
    o.v.add(v); o.R = Math.max(o.R, sg.half);
  }
  for (const [k, o] of voisins) if (o.v.size >= 3) noeuds.set(k, { k, R: Math.min(9, o.R), tenants: [] });
  voisins.clear();
  // RUELLES À DOUBLE SENS : tronçon `tr` d'un carrefour à l'autre, tenu par un seul sens à la fois
  {
    const parRue = new Map();
    for (const sg of segs) if (sg.pr.alterne) { if (!parRue.has(sg.ri)) parRue.set(sg.ri, []); parRue.get(sg.ri).push(sg); }
    for (const list of parRue.values()) for (const sens of [1, -1]) {
      // (dans l'ordre du tracé : un tronçon change à chaque carrefour)
      const L = list.filter((g) => g.sens === sens);
      if (sens < 0) L.reverse();
      let tr = null;
      L.forEach((g, i) => {
        if (!tr || noeuds.has(g.ka) || L[i - 1].kb !== g.ka) tr = { tenants: new Map() };
        g.tr = tr;
      });
      if (sens < 0) { // les deux sens partagent le même tronçon
        const m = new Map();
        for (const g of list) if (g.sens > 0) m.set(`${g.ka}>${g.kb}`, g.tr);
        for (const g of L) g.tr = m.get(`${g.kb}>${g.ka}`) ?? g.tr;
      }
    }
  }

  function near(px, pz, rMin, rMax) {
    const out = [], R = Math.ceil(rMax / CELL);
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      for (const idx of grid.get(key(cx + i, cz + j)) ?? []) {
        const sg = segs[idx];
        if (sg.len < 6) continue;
        const d = Math.hypot((sg.a[0] + sg.b[0]) / 2 - px, (sg.a[1] + sg.b[1]) / 2 - pz);
        if (d >= rMin && d <= rMax) out.push(sg);
      }
    }
    return out;
  }

  // Voitures conduisibles : bord des petites rues (5,5 m, là où parked.js ne
  // gare rien et où la circulation ne passe pas), réparties sur toute la
  // ville, hors eau / ponts / obstacles. Déterministe (ordre du JSON).
  const blocked = (x, z) => ctx.waterMask?.isWater(x, z) || ctx.onBridge?.(x, z) || ctx.theatre?.covers?.(x, z) ||
    (ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 3) : []).some((b) =>
      x + 2.4 > b.minX && x - 2.4 < b.maxX && z + 2.4 > b.minZ && z - 2.4 < b.maxZ && b.maxY - b.minY > 0.5);
  const cands = [];
  roads.forEach((road, ri) => {
    if (road.w < 5 || road.w >= 7 || (MAP.k > 1 && roadHalf(road) >= 3.6)) return; // (à 1:1 : rues sans trafic seulement)
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 16) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len, sd = (ri + i) % 4 < 2 ? 1 : -1;
      const off = roadHalf(road) - 1.1;
      cands.push({
        x: (x1 + x2) / 2 - uz * off * sd, z: (z1 + z2) / 2 + ux * off * sd,
        ry: Math.atan2(ux, uz) + (sd > 0 ? Math.PI : 0),
      });
    }
  });
  const parkSpots = [], cabrioSpots = [];
  const step = Math.max(1, Math.floor(cands.length / 60));
  for (let i = 0; i < cands.length && parkSpots.length + cabrioSpots.length < 48; i += step) {
    const c = cands[i];
    if (blocked(c.x, c.z) || surCourse(c.x, c.z, 12)) continue;
    c.y = Math.max(0, ctx.terrainHeight?.(c.x, c.z) ?? 0);
    if ((parkSpots.length + cabrioSpots.length) % 5 === 4) { cabrioSpots.push(c); continue; }
    const s = Math.abs(Math.sin(c.ry)), co = Math.abs(Math.cos(c.ry));
    c.box = {
      minX: c.x - (1.1 * co + 2.1 * s), maxX: c.x + (1.1 * co + 2.1 * s), minY: c.y, maxY: c.y + 1.4,
      minZ: c.z - (2.1 * co + 1.1 * s), maxZ: c.z + (2.1 * co + 1.1 * s),
    };
    c.box.car = true;
    c.box.obb = [c.x, c.z, c.ry, 2.1, 1.1];
    ctx.colliders.push(c.box);
    parkSpots.push(c);
  }

  const lanePt = (sg, t) => [sg.a[0] + sg.ux * t - sg.uz * sg.lane, sg.a[1] + sg.uz * t + sg.ux * sg.lane];
  function pickNext(sg, rand) {
    const outs = ends.get(sg.kb) ?? [];
    const fwd = outs.filter((o) => o.kb !== sg.ka); // pas de demi-tour
    const pick = fwd.length ? fwd : outs;
    if (!pick.length) return null;
    // une rue tirée au sort, puis SA file la plus proche de la nôtre (une rue
    // à sens unique à deux files : on garde sa file — avant, la voiture
    // sautait de biais d'une file à l'autre à chaque nœud)
    const end = lanePt(sg, sg.len), best = new Map();
    for (const o of pick) {
      const st = lanePt(o, 0), d = Math.hypot(st[0] - end[0], st[1] - end[1]);
      const b = best.get(o.ri);
      if (!b || d < b.d) best.set(o.ri, { o, d });
    }
    // les grands axes attirent, les ruelles peu ; on évite les épingles
    let tot = 0;
    const list = [...best.values()].map(({ o }) => {
      const dot = o.ux * sg.ux + o.uz * sg.uz;
      tot += o.pr.poids * (dot > 0.8 ? 2 : dot < -0.6 ? 0.04 : 1);
      return [tot, o];
    });
    const r = rand() * tot;
    return (list.find(([c]) => r < c) ?? list[list.length - 1])[1];
  }
  // courbe de raccord entre deux tronçons (mise en cache sur le tronçon)
  function corner(A, B) {
    if (!A || !B || B.kb === A.ka) return null; // demi-tour : pas de courbe
    A.cn ??= new Map();
    if (A.cn.has(B)) return A.cn.get(B);
    let r = null;
    const dot = Math.max(-1, Math.min(1, A.ux * B.ux + A.uz * B.uz));
    const th = Math.acos(dot), cr = A.ux * B.uz - A.uz * B.ux;
    const c = Math.min(7, A.len * 0.45, B.len * 0.45, 1.2 + 9 * th);
    if (th > 0.06 && c > 0.5) {
      const P0 = lanePt(A, A.len - c), P2 = lanePt(B, c), E = lanePt(A, A.len), F = lanePt(B, 0);
      let C = [(E[0] + F[0]) / 2, (E[1] + F[1]) / 2];
      if (Math.abs(cr) > 0.15) {
        // intersection des deux lignes de voie (le coin de la courbe)
        const sI = ((F[0] - E[0]) * B.uz - (F[1] - E[1]) * B.ux) / cr;
        if (Math.abs(sI) < c) C = [E[0] + A.ux * sI, E[1] + A.uz * sI];
      }
      r = { c, th, P0, C, P2 };
    }
    A.cn.set(B, r);
    return r;
  }
  // points du passage d'une voiture dans un carrefour (comparés deux à deux)
  function trajet(nd, A, B) {
    const T = [], R = nd.R + 1;
    for (let k = 0; k <= 4; k++) T.push(lanePt(A, A.len - R * (1 - k / 4)));
    const cn = corner(A, B);
    if (cn) for (const s of [0.35, 0.65]) { const u = 1 - s; T.push([0, 1].map((i) => u * u * cn.P0[i] + 2 * u * s * cn.C[i] + s * s * cn.P2[i])); }
    for (let k = 0; k <= 4; k++) T.push(lanePt(B, (R * k) / 4));
    return T;
  }
  let choix = null; // rues autour du joueur, rang cumulé (apparitions)
  return {
    segs, parkSpots, cabrioSpots,
    noeud: (k) => noeuds.get(k),
    // trajet prévu : toujours au moins 65 m d'avance
    remplir(car, rand) {
      car.path ??= [];
      let L = car.seg.len - car.t;
      for (const q of car.path) L += q.len;
      while (L < 65 && car.path.length < 9) {
        const n = pickNext(car.path[car.path.length - 1] ?? car.seg, rand);
        if (!n) break;
        car.path.push(n); L += n.len;
      }
      car.next = car.path[0] ?? null;
    },
    // couleur du feu au bout du tronçon A (null : pas de feu)
    feuDe(A, carte) {
      if (A.feu === undefined || A.feuDe !== carte) {
        A.feuDe = carte; A.feu = null;
        let bd = 0.9; // (la branche qui s'éloigne du nœud, à l'opposé du sens de marche)
        for (const b of carte?.get(A.kb) ?? []) { const d = -(b.ux * A.ux + b.uz * A.uz); if (d > bd) { bd = d; A.feu = b.phase; } }
      }
      return A.feu == null ? null : feu(A.feu, Date.now());
    },
    // s'engager dans un carrefour : refusé si le trajet coupe celui d'une voiture déjà engagée
    passer(nd, car, A, B, bySeg) {
      nd.tenants = nd.tenants.filter((h) => h.car.seg && (h.car.seg === h.A || (h.car.seg === h.B ? h.car.t < nd.R + 3 : h.car.path?.includes(h.B) && h.car !== car)));
      const mien = nd.tenants.find((h) => h.car === car);
      if (mien && mien.B === B) return true;
      // la sortie est bouchée : on ne reste pas au milieu
      for (const o of bySeg.get(B) ?? []) if (o !== car && o.speed < 0.6 && o.t < nd.R + 7) return false;
      const T = trajet(nd, A, B);
      for (const h of nd.tenants) if (h.car !== car && h.A !== A && trajetsEnConflit(T, h.T)) return false;
      if (mien) nd.tenants.splice(nd.tenants.indexOf(mien), 1);
      nd.tenants.push({ car, A, B, T });
      return true;
    },
    // ruelle où l'on ne se croise pas : au premier sens arrivé, les suivants du même sens passent
    reserver(B, car) {
      const m = B.tr.tenants;
      for (const [c] of m) if (!c.seg || (c.seg.tr !== B.tr && !c.path?.some((q) => q.tr === B.tr))) m.delete(c);
      for (const [c, sens] of m) if (c !== car && sens !== B.sens) return false;
      m.set(car, B.sens);
      return true;
    },
    // la ruelle ne se libère pas : une autre rue
    detourner(car, rand) {
      const i = car.path.findIndex((q, k) => q.tr && q.tr !== (car.path[k - 1] ?? car.seg).tr);
      if (i < 0) return;
      const avant = car.path[i - 1] ?? car.seg, interdit = car.path[i].tr;
      for (let k = 0; k < 6; k++) {
        const n = pickNext(avant, rand);
        if (n && n.tr !== interdit) { car.path.length = i; car.path.push(n); this.remplir(car, rand); return; }
      }
    },
    // APPARITION : rue tirée selon la longueur ET la densité de sa classe (les ruelles
    // sont presque vides), jamais sur une autre voiture, ni devant les yeux du joueur
    spawn(car, p, first, rand, autres = [], drive = null, vue = null) {
      car.seg = null; car.path = []; car.next = null; car.prev = null; car.shift = 0;
      if (!choix || Math.hypot(p.x - choix.x, p.z - choix.z) > 25) {
        const list = near(p.x, p.z, 0, drive ? 210 : 180);
        let tot = 0, km = 0;
        for (const g of list) { km += (g.len / 1000) * g.pr.densite; g.cumul = tot += g.len * g.pr.densite; }
        // assez de voitures pour les rues d'ici, pas plus
        choix = { x: p.x, z: p.z, list, tot, cible: Math.max(2, Math.round(km)) };
      }
      const { list, tot, cible } = choix;
      let n = 0;
      for (const o of autres) if (o.seg) n++;
      if (!list.length || n >= cible) return false;
      const vj = drive ? Math.hypot(drive.vx ?? 0, drive.vz ?? 0) : 0;
      for (let e = 0; e < 10; e++) {
        const r = rand() * tot;
        let a = 0, b = list.length - 1;
        while (a < b) { const m = (a + b) >> 1; if (list[m].cumul < r) a = m + 1; else b = m; }
        const g = list[a], t = rand() * g.len, [x, z] = lanePt(g, t);
        const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < (first ? 12 : 60)) continue;
        if (!first) {
          if (vj > 3 && (dx * drive.vx + dz * drive.vz) / (d * vj) > 0.3 && d < 60 + 5 * vj && d < 200) continue;
          if (vue && dx * vue.x + dz * vue.z > 0.5 * d && d < 130 && e < 8) continue;
        }
        if (autres.some((o) => o.seg && Math.abs(o.x - x) + Math.abs(o.z - z) < 16)) continue;
        const nd = noeuds.get(g.kb), na = noeuds.get(g.ka);
        if ((nd && g.len - t < nd.R + 3) || (na && t < na.R + 3)) continue; // pas au milieu d'un carrefour
        if (g.tr && !this.reserver(g, { seg: g, path: [] })) continue;
        car.seg = g; car.t = t; car.ry = null;
        if (g.tr) this.reserver(g, car);
        this.remplir(car, rand);
        this.place(car, 1);
        return true;
      }
      return false;
    },
    advance(car, dt, rand) {
      car.t += car.speed * dt;
      let guard = 0;
      while (car.seg && car.t > car.seg.len && guard++ < 9) {
        car.t -= car.seg.len;
        if (!car.path.length) this.remplir(car, rand);
        if (!car.path.length) { car.seg = null; return; }
        car.prev = car.seg;
        car.seg = car.path.shift();
        this.remplir(car, rand); // (choisi d'avance : le virage se prépare)
        // tout droit mais d'une file décalée (voie élargie, autre rue dans
        // l'alignement) : écart rattrapé en douceur, comme un changement de file
        car.shift = 0;
        if (!corner(car.prev, car.seg) && car.prev.kb === car.seg.ka) {
          const e = lanePt(car.prev, car.prev.len), st = lanePt(car.seg, 0);
          const d = (e[0] - st[0]) * -car.seg.uz + (e[1] - st[1]) * car.seg.ux;
          if (Math.abs(d) > 0.05 && Math.abs(d) < 8) { car.shift = d; car.shiftL = Math.max(10, Math.abs(d) * 6); }
        }
      }
    },
    // VIRAGES EN COURBE (16/12/2026) : aux carrefours la voiture suit une
    // courbe de Bézier entre la voie qu'elle quitte et celle qu'elle prend
    // (cap = tangente) — avant, sa position glissait de biais vers la
    // nouvelle voie, comme un crabe, et son nez pivotait après coup.
    place(car, k) {
      const sg = car.seg;
      if (!sg) return;
      const t = Math.min(car.t, sg.len);
      let cn = car.next ? corner(sg, car.next) : null, s = 0;
      if (cn && t > sg.len - cn.c) s = (t - (sg.len - cn.c)) / (2 * cn.c);
      else {
        cn = car.prev ? corner(car.prev, sg) : null;
        if (cn && t < cn.c) s = 0.5 + t / (2 * cn.c);
        else cn = null;
      }
      let x, z, dx = sg.ux, dz = sg.uz;
      if (cn) {
        const u = 1 - s, { P0, C, P2 } = cn;
        x = u * u * P0[0] + 2 * u * s * C[0] + s * s * P2[0];
        z = u * u * P0[1] + 2 * u * s * C[1] + s * s * P2[1];
        dx = u * (C[0] - P0[0]) + s * (P2[0] - C[0]);
        dz = u * (C[1] - P0[1]) + s * (P2[1] - C[1]);
      } else {
        [x, z] = lanePt(sg, t);
        if (car.shift && t < car.shiftL) {
          // décalage latéral qui s'efface en S (smoothstep), cap tangent
          const q = t / car.shiftL, off = car.shift * (1 - q * q * (3 - 2 * q));
          const dOff = -car.shift * 6 * q * (1 - q) / car.shiftL;
          x += -sg.uz * off; z += sg.ux * off;
          dx = sg.ux - sg.uz * dOff; dz = sg.uz + sg.ux * dOff;
        }
      }
      // (saut de voie sans courbe — demi-tour, voie voisine : rejoint en douceur)
      const jump = car.ry == null ? 0 : Math.abs(x - car.x) + Math.abs(z - car.z);
      if (car.ry == null || k >= 1 || jump < 0.6 || jump > 6) { car.x = x; car.z = z; }
      else { const f = Math.min(1, k * 8); car.x += (x - car.x) * f; car.z += (z - car.z) * f; }
      const target = Math.atan2(dx, dz) + Math.PI;
      if (car.ry == null || k >= 1) car.ry = target;
      else {
        const d = Math.atan2(Math.sin(target - car.ry), Math.cos(target - car.ry));
        car.ry += d * Math.min(1, k * (cn ? 18 : 9));
      }
      // posée sur la chaussée : hauteur, tangage et roulis de la pente
      // (roadPose.js), lissés pour ne pas trembler sur les mailles du relief ;
      // rue du dessous d'un échangeur / pont sur les voies : le sol, pas le tablier
      ctx.solY = car.seg?.ps ? undefined : -1e9;
      roadPose(groundH, car.x, car.z, car.ry, _pose);
      ctx.solY = undefined;
      const first = car.sp == null || k >= 1 || jump > 6 || Math.abs(_pose.y - car.y) > 2;
      const f = first ? 1 : Math.min(1, k * 10);
      car.y = first ? _pose.y : car.y + (_pose.y - car.y) * Math.max(f, 0.5);
      car.sp = first ? _pose.pitch : car.sp + (_pose.pitch - car.sp) * f;
      car.sr = first ? _pose.roll : car.sr + (_pose.roll - car.sr) * f;
    },
    // vitesse permise par le virage à venir (accélération latérale ~3 m/s²,
    // freinage anticipé à ~3 m/s²) et pendant le virage
    turnCap(car) {
      let cap = Infinity;
      const vOf = (cn) => Math.sqrt(3.2 * Math.max(1.2, cn.c / Math.tan(cn.th / 2)));
      const cn = car.seg && car.next ? corner(car.seg, car.next) : null;
      if (cn) {
        const v = vOf(cn), dist = Math.max(0, car.seg.len - cn.c - car.t);
        cap = Math.sqrt(v * v + 6 * dist);
      }
      const cp = car.prev && car.seg ? corner(car.prev, car.seg) : null;
      if (cp && car.t < cp.c) cap = Math.min(cap, vOf(cp) + 1.5 * car.t / cp.c);
      return cap;
    },
  };
}
