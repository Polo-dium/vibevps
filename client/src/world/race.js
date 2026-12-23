import * as THREE from 'three';
import { BELLECOUR } from './layout.js';
import { MAP } from './mapScale.js';

// Le Grand Prix de Lyon 🏁 : course chrono à checkpoints, en solo contre le
// classement. Départ à Bellecour, boucle « Les Deux Fleuves » : quai de
// Saône, pont, Vieux Lyon, re-pont, traversée de la Presqu'île, quai du
// Rhône, pont, retour à la statue. À pied, en jetpack ou en voiture — les
// anneaux sont tous à hauteur d'homme, chacun sa stratégie.
//
// Le parcours est CALCULÉ depuis le vrai tracé des fleuves (ctx.waterBands),
// donc déterministe et identique pour tous — comme le reste du monde.
const RING_R = 3.2; // rayon de passage (m)
const TIMEOUT_MS = 8 * 60 * 1000; // au-delà, la course est abandonnée

function buildCourse(ctx) {
  const B = ctx.bellecourRect ?? BELLECOUR;
  const bands = [...(ctx.waterBands ?? [])].sort((a, b) => a.minX - b.minX);
  const saone = bands[0], rhone = bands[bands.length - 1];
  const cxOf = (b, z) => (b?.cx ? b.cx(z) : ((b?.minX ?? 0) + (b?.maxX ?? 0)) / 2);
  const halfOf = (b) => ((b?.w ?? 50) / 2);
  const pts = [];
  const ground = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const add = (x, z, y = null) => pts.push([x, y ?? ground(x, z) + 1.8, z]);

  if (saone && rhone && saone !== rhone) {
    // Boucle LOGIQUE, sans retour en arrière : ouest vers la Saône, remontée
    // du Vieux Lyon plein nord, re-traversée, diagonale de Presqu'île vers le
    // Rhône, redescente du quai plein sud, re-traversée, retour à la statue.
    add(B.minX + 20, B.minZ + 14); // sortie nord-ouest de la place
    add(cxOf(saone, 20) + halfOf(saone) + 5, 20); // quai est de la Saône
    add(cxOf(saone, 0), 0, 3.4); // pont de la Saône
    add(cxOf(saone, -80) - halfOf(saone) - 6, -80); // Vieux Lyon, plein nord
    add(cxOf(saone, -170), -170, 3.4); // re-pont, toujours vers le nord
    add((cxOf(saone, -140) + cxOf(rhone, -140)) / 2, -140); // Presqu'île, cap est
    add(cxOf(rhone, -90) - halfOf(rhone) - 5, -90); // quai ouest du Rhône
    add(cxOf(rhone, -40) - halfOf(rhone) - 5, -40); // on redescend plein sud
    add(cxOf(rhone, 0), 0, 3.4); // pont du Rhône
    add(B.maxX - 16, B.minZ + 20); // retour sur la place
  } else {
    // Monde minimal (tests) : petite boucle autour de Bellecour
    const m = 10 * MAP.k;
    add(B.minX + m, B.minZ + m);
    add(B.maxX - m, B.minZ + m);
    add(B.maxX - m, B.maxZ - m);
    add(B.minX + m, B.maxZ - m);
  }
  add(-2, 14); // arrivée : la statue de Louis XIV
  return pts;
}

export function createRace(ctx, { setBanner, notify, onFinish, audio }) {
  const course = buildCourse(ctx);
  // le premier anneau tombait derrière la salle d'arcade, d'où l'on part désormais
  if (ctx.arcadeRepere && course.length > 6) course.shift();

  // Anneaux : l'actif en orange vif, le suivant en fantôme — les autres
  // cachés. Matériaux additifs partagés, zéro vraie lumière.
  const ringGeo = new THREE.TorusGeometry(RING_R, 0.22, 8, 24);
  const matActive = new THREE.MeshBasicMaterial({
    color: 0xff9330, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const matNext = new THREE.MeshBasicMaterial({
    color: 0x53c8ff, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const rings = course.map(([x, y, z], i) => {
    const m = new THREE.Mesh(ringGeo, matActive);
    m.position.set(x, y, z);
    // face au checkpoint précédent (ou au départ) pour se traverser de face
    const [px, , pz] = course[Math.max(0, i - 1)];
    m.rotation.y = Math.atan2(x - px, z - pz);
    m.visible = false;
    m.userData.noShadow = true;
    ctx.scene.add(m);
    return m;
  });

  // Départ : la porte de la salle d'arcade (borne « Grand Prix », departs.js).
  // L'ancien portique doré était planté au bord de la place et, depuis
  // l'échelle réelle, traversait la façade de la salle.
  const B = ctx.bellecourRect ?? BELLECOUR, rep = ctx.arcadeRepere;
  const [startX, startZ] = rep ? rep.monde(0, rep.d / 2 + 4) : [B.minX + 26 * MAP.k, B.minZ + 26 * MAP.k];
  ctx.pois?.push({ id: 'grand-prix', nom: 'Grand Prix de Lyon', emoji: '🏁', x: startX, z: startZ });
  // ligne de départ : à côté de la salle, du côté du premier anneau, face à lui
  let gx = startX, gz = startZ;
  if (rep) {
    const [cx, cz] = rep.monde(0, 0), dx = course[0][0] - cx, dz = course[0][2] - cz, l = Math.hypot(dx, dz) || 1;
    gx = cx + (dx / l) * 24; gz = cz + (dz / l) * 24;
  }
  (ctx.courses ??= {}).grandPrix = {
    x: gx, z: gz, ry: Math.atan2(-(course[0][0] - gx), -(course[0][2] - gz)),
    partir: () => { if (!racing) start(); }, enCours: () => racing, abandonner: () => abort('🏁 Course abandonnée.'),
  };

  // Colonne de lumière vers le ciel au-dessus de l'anneau actif : visible
  // de loin par-dessus les toits — fini les anneaux introuvables.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 1.6, 160, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb050, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  beam.visible = false;
  beam.userData.noShadow = true;
  ctx.scene.add(beam);

  let reel=null, lastGate=0;
  let racing = false;
  let cp = 0;
  let t0 = 0;
  let best = null;

  function start() {
    reel=ctx.clips?.highlights?.begin('Grand Prix de Lyon');
    lastGate=0;
    racing = true;
    cp = 0;
    t0 = performance.now();
    showRings();
    notify('🏁 GRAND PRIX DE LYON ! Traverse les anneaux orange — à pied, en jetpack ou en voiture.');
    audio?.reward?.();
  }

  function abort(msg) {
    reel?.abort();
    reel=null;
    racing = false;
    rings.forEach((r) => { r.visible = false; });
    beam.visible = false;
    setBanner(null);
    if (msg) notify(msg);
  }

  function showRings() {
    rings.forEach((r, i) => {
      r.visible = i === cp || i === cp + 1;
      r.material = i === cp ? matActive : matNext;
    });
    const ring = rings[cp];
    if (ring) {
      beam.position.set(ring.position.x, ring.position.y + 80, ring.position.z);
      beam.visible = true;
    }
  }

  const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 100))}`;

  ctx.updatables.push((dt) => {
    if (!racing) return;
    const elapsed = performance.now() - t0;
    if (elapsed > TIMEOUT_MS) return abort('🏁 Trop long, gone — course abandonnée. Retente ta chance !');
    const ring = rings[cp];
    ring.rotation.z += dt * 1.2;
    const p = ctx.playerPos();
    const d = Math.hypot(ring.position.x - p.x, ring.position.y - (p.y + 1), ring.position.z - p.z);
    setBanner(`🏁 ${fmt(elapsed)} — anneau ${cp + 1}/${rings.length}<br><span style="font-size:13px;">distance : ${Math.round(d)} m</span>`);
    if (d < RING_R + 1.2) {
      if (cp>0 && elapsed>lastGate) {
        const kmh=Math.round(ring.position.distanceTo(rings[cp-1].position)*3600/(elapsed-lastGate));
        reel?.mark(kmh,'Passage express · anneau '+(cp+1));
      }
      lastGate=elapsed;
      cp++;
      audio?.hitmarker?.();
      if (cp >= rings.length) {
        racing = false;
        rings.forEach((r) => { r.visible = false; });
        beam.visible = false;
        setBanner(null);
        const ms = Math.round(elapsed);
        const record = best == null || ms < best;
        if (record) best = ms;
        reel?.finish(fmt(ms),record);
        reel=null;
        onFinish({ ms, timeText: fmt(ms), record });
      } else {
        showRings();
      }
    }
  });
}
