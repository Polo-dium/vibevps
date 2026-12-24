import * as THREE from 'three';
import { addInvisibleWall } from './utils.js';
import { Atelier, matiereAtelier } from './atelier.js';
import { RANGE } from './layout.js';
import { state } from '../state.js';

const SESSION_DURATION = 45;
const TARGET_UP_TIME = 2.2;
const SPAWN_INTERVAL = 0.85;
const MAX_UP = 3;

// STAND OUVERT (23/12/2026, demande de Polo : « juste des sacs de sable et des cibles, avec un pas
// de tir plus simple ») : butte de sacs au fond, trois parapets bas devant un plancher, piquets et
// fanions sur les côtés. Avant : quatre murs de bois et un auvent au milieu de la place. Les cibles
// n'ont pas bougé (même distance, même écartement : les records restent comparables).
export function buildRange(ctx, { onSessionEnd, onEquipWeapon }) {
  const { x: cx, width, counterZ, targetsZ, backZ } = RANGE;
  ctx.pois?.push({ id: 'stand', nom: 'Stand de tir', emoji: '🎯', x: cx, z: counterZ });
  const west = cx - width / 2, east = cx + width / 2;

  const sacs = []; // [x, y, z, cap, teinte]
  // mur de sacs en quinconce, le long de x : `rangs` couches, une de moins à chaque bout tous les deux rangs
  const mur = (x0, x1, z, rangs, epais = 1) => {
    for (let r = 0; r < rangs; r++) {
      const deb = x0 + (r % 2 ? 0.31 : 0) + Math.floor(r / 2) * 0.31, fin = x1 - Math.floor(r / 2) * 0.31;
      for (let e = 0; e < epais; e++) for (let x = deb + 0.3; x <= fin - 0.28; x += 0.62) sacs.push([x, 0.1 + r * 0.185, z + (e - (epais - 1) / 2) * 0.36, 0]);
    }
  };
  // butte pare-balles
  mur(west, east, backZ, 10, 1); mur(west - 0.3, east + 0.3, backZ - 0.36, 7, 1); mur(west, east, backZ + 0.36, 4, 1);
  addInvisibleWall(ctx, { x: cx, z: backZ, w: width, h: 1.95, d: 1.1 });
  // pas de tir : plancher et trois parapets à hauteur d'appui
  const D = new Atelier();
  // (lames de teintes voisines, bois grisé : des joints fins papillotaient de loin)
  const LAMES = [0x7d6c56, 0x6e5e4a, 0x86745c, 0x75644f];
  D.pave(west + 0.94, east - 0.94, 0.01, 0.055, counterZ - 0.56, counterZ + 2.76, 0x4e4335);
  for (let x = west + 1, i = 0; x < east - 1.01; x += 0.5, i++) D.pave(x + 0.012, Math.min(x + 0.488, east - 1), 0.03, 0.075, counterZ - 0.5, counterZ + 2.7, LAMES[(i * 7) % 4 ^ (i & 1)]);
  for (const x of [-8.2, 0, 8.2]) {
    mur(cx + x - 2.3, cx + x + 2.3, counterZ, 5, 2);
    addInvisibleWall(ctx, { x: cx + x, z: counterZ, w: 4.6, h: 1, d: 0.75 });
    D.pave(cx + x - 2.1, cx + x + 2.1, 0.98, 1.05, counterZ - 0.28, counterZ + 0.28, 0x7d5f3f); // tablette de tir
  }
  // caisses de munitions
  for (const [x, z, a] of [[west + 2.1, counterZ + 1.9, 0], [west + 3, counterZ + 2.1, 0], [west + 2.5, counterZ + 1.95, 1]]) {
    D.pave(x - 0.38, x + 0.38, 0.05 + a * 0.36, 0.41 + a * 0.36, z - 0.22, z + 0.22, 0x56603c);
    D.pave(x - 0.4, x + 0.4, 0.32 + a * 0.36, 0.36 + a * 0.36, z - 0.24, z + 0.24, 0x3c4429);
  }
  // piquets, corde et fanions rouges le long du champ de tir
  for (const x of [west - 0.6, east + 0.6]) {
    const n = 7, pas = (counterZ - backZ) / n;
    for (let i = 0; i <= n; i++) {
      const z = backZ + i * pas;
      D.barre([x, 0, z], [x, 1.05, z], 0.035, 0xe9e2d2, 6);
      D.add(new THREE.ConeGeometry(0.05, 0.08, 6).translate(x, 1.09, z), 0xb3262b);
      if (i === n) continue;
      for (const [a, b] of [[0, 0.5], [0.5, 1]]) D.barre([x, 0.98 - (a ? 0.12 : 0), z + a * pas], [x, 0.98 - (a ? 0 : 0.12), z + b * pas], 0.012, 0xd9cfb8, 4);
      const g = new THREE.BufferGeometry(), zz = z + pas / 2, F = [[x, 0.88, zz - 0.14], [x, 0.88, zz + 0.14], [x, 0.6, zz]];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...F[0], ...F[1], ...F[2], ...F[0], ...F[2], ...F[1]], 3));
      g.computeVertexNormals(); D.add(g, 0xc3302f, { bas: 0 });
    }
  }
  // portants des cibles : un chevron au sol, une planche peinte derrière chacune
  for (let i = 0; i < 6; i++) {
    const x = west + 3 + i * ((width - 6) / 5);
    D.pave(x - 0.55, x + 0.55, 0, 0.09, targetsZ - 0.3, targetsZ - 0.2, 0x6f5538);
    D.pave(x - 0.55, x + 0.55, 0, 0.09, targetsZ + 0.2, targetsZ + 0.3, 0x6f5538);
    mur(x - 0.95, x + 0.95, targetsZ + 0.62, 2, 1);
  }
  // panneau à l'entrée, en bois peint
  const px = west - 0.2, pz = counterZ + 3.1;
  for (const s of [-1.25, 1.25]) D.barre([px + s, 0, pz], [px + s, 2.75, pz], 0.06, 0x5f4731, 8);
  D.pave(px - 1.55, px + 1.55, 1.75, 2.62, pz - 0.05, pz + 0.05, 0x5f4731);
  const decor = new THREE.Mesh(D.fin(), matiereAtelier());
  decor.name = 'stand-decor'; decor.castShadow = decor.receiveShadow = true;
  ctx.scene.add(decor);
  const affiche = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.75), new THREE.MeshLambertMaterial({ map: textureStand() }));
  affiche.position.set(px, 2.185, pz + 0.056); affiche.name = 'stand-panneau';
  ctx.scene.add(affiche);
  const dos = affiche.clone(); dos.rotation.y = Math.PI; dos.position.z = pz - 0.056; ctx.scene.add(dos);
  // les sacs : UN InstancedMesh, posés un peu de travers (hachage, aucun tirage)
  const lot = new THREE.InstancedMesh(sacDeSable(), new THREE.MeshLambertMaterial({ color: 0xffffff }), sacs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), un = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), col = new THREE.Color();
  sacs.forEach(([x, y, z], i) => {
    const h = Math.imul(i + 1, 2654435761) >>> 0, a = ((h & 255) / 255 - 0.5), b = (((h >> 8) & 255) / 255 - 0.5), c = ((h >> 16) & 255) / 255;
    lot.setMatrixAt(i, m4.compose(v.set(x, y, z + b * 0.04), q.setFromEuler(e.set(b * 0.12, a * 0.16, a * 0.08)), un));
    lot.setColorAt(i, col.setRGB(0.5 + c * 0.12, 0.42 + c * 0.1, 0.27 + c * 0.07));
  });
  lot.name = 'stand-sacs'; lot.castShadow = lot.receiveShadow = true;
  ctx.scene.add(lot);

  // Cibles
  const targetTexture = makeTargetTexture();
  const targets = [];
  for (let i = 0; i < 6; i++) {
    const x = west + 3 + i * ((width - 6) / 5);
    const group = new THREE.Group();
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6),
      new THREE.MeshLambertMaterial({ color: 0x444a55 })
    );
    post.position.y = 0.55;
    group.add(post);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 24),
      new THREE.MeshBasicMaterial({ map: targetTexture, side: THREE.DoubleSide })
    );
    disc.position.y = 1.6;
    group.add(disc);

    group.position.set(x, 0, targetsZ);
    group.scale.y = 0.01; // baissée au départ
    ctx.scene.add(group);

    const target = { group, disc, up: false, timer: 0, anim: 0 };
    disc.userData.onHit = () => hitTarget(target);
    ctx.shootables.push(disc);
    targets.push(target);
  }

  let spawnTimer = 0;

  function startSession() {
    if (state.rangeSession) return;
    state.rangeSession = { timeLeft: SESSION_DURATION, hits: 0, shots: 0, score: 0 };
    spawnTimer = 0.3;
    for (const t of targets) { t.up = false; t.timer = 0; }
    onEquipWeapon();
  }

  function hitTarget(target) {
    const s = state.rangeSession;
    if (!s || !target.up) return;
    target.up = false;
    s.hits += 1;
    s.score += 100;
  }

  function endSession() {
    const s = state.rangeSession;
    state.rangeSession = null;
    for (const t of targets) t.up = false;
    const accuracy = s.shots > 0 ? Math.round((s.hits / s.shots) * 1000) / 10 : 0;
    onSessionEnd({ score: s.score, hits: s.hits, shots: s.shots, accuracy });
  }

  function update(dt) {
    const s = state.rangeSession;
    if (s) {
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) {
        endSession();
      } else {
        spawnTimer -= dt;
        const upCount = targets.filter((t) => t.up).length;
        if (spawnTimer <= 0 && upCount < MAX_UP) {
          spawnTimer = SPAWN_INTERVAL;
          const down = targets.filter((t) => !t.up);
          if (down.length > 0) {
            const t = down[Math.floor(Math.random() * down.length)];
            t.up = true;
            t.timer = TARGET_UP_TIME;
          }
        }
        for (const t of targets) {
          if (t.up) {
            t.timer -= dt;
            if (t.timer <= 0) t.up = false;
          }
        }
      }
    }
    // Animation lever/baisser
    for (const t of targets) {
      const targetScale = t.up ? 1 : 0.01;
      t.group.scale.y += (targetScale - t.group.scale.y) * Math.min(1, dt * 14);
    }
  }

  ctx.interactables.push({
    x: cx, z: counterZ + 1.5, r: 3.5,
    label: 'E — Démarrer le stand de tir (45 s)',
    action: startSession,
  });

  return { update };
}

function makeTargetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const rings = ['#ff3030', '#ffffff', '#ff3030', '#ffffff', '#ff3030'];
  for (let i = 0; i < rings.length; i++) {
    g.fillStyle = rings[i];
    g.beginPath();
    g.arc(64, 64, 62 - i * 12, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// sac de toile : ellipsoïde carré, un peu affaissé (64 triangles)
function sacDeSable() {
  const g = new THREE.SphereGeometry(1, 8, 5), p = g.attributes.position;
  const k = (t, n) => Math.sign(t) * Math.pow(Math.abs(t), n);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, k(p.getX(i), 0.62) * 0.32, k(p.getY(i), 0.7) * 0.105, k(p.getZ(i), 0.62) * 0.19);
  g.computeVertexNormals();
  return g;
}

// panneau de bois peint, lettres crème au pochoir
function textureStand() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 132;
  const g = c.getContext('2d');
  g.fillStyle = '#7c1f22'; g.fillRect(0, 0, 512, 132);
  for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(20,8,6,0.35)'; g.fillRect(0, i * 33, 512, 2); }
  g.strokeStyle = '#d9b36a'; g.lineWidth = 5; g.strokeRect(9, 9, 494, 114);
  g.fillStyle = '#f2e6c9'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 62px Georgia, serif'; g.fillText('STAND DE TIR', 256, 70, 460);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
