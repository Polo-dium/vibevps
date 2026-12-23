import * as THREE from 'three';

// VISAGE ANIMÉ SUR LE CORPS (23/12/2026 ; qui en a un : visages.js) : les avatars
// Rocketbox ont déjà mâchoire, lèvres, paupières, sourcils et yeux articulés.
// Aucun fichier, aucun maillage, aucun appel de dessin de plus : on tourne et
// on déplace une vingtaine d'os après l'animation du corps.

// Expressions : part de chaque geste, de −1 à 1. Les noms sont ceux que le
// serveur a le droit d'envoyer (shared/emotions.js).
//   sourire (coins des lèvres), sourcils (haut / bas), fronce (rapprochés),
//   plisse (paupières), oeil (un sourcil plus haut), tete (penchée), ouvre
export const EXPRESSIONS = {
  neutre: { sourire: 0.12 },
  joie: { sourire: 1, sourcils: 0.3, plisse: 0.35 },
  rire: { sourire: 1, sourcils: 0.55, plisse: 0.6, ouvre: 0.3, tete: 0.3 },
  fierte: { sourire: 0.5, sourcils: 0.35, tete: -0.35, plisse: 0.2 },
  malice: { sourire: 0.65, oeil: 1, plisse: 0.3, tete: 0.25 },
  surprise: { sourcils: 1, plisse: -0.5, ouvre: 0.25 },
  tendresse: { sourire: 0.55, sourcils: 0.35, plisse: 0.25, tete: 0.35 },
  tristesse: { sourire: -0.7, sourcils: 0.3, fronce: 0.4, plisse: 0.25, tete: 0.2 },
  colere: { sourire: -0.55, sourcils: -1, fronce: 1, plisse: 0.3 },
};
const GESTES = ['sourire', 'sourcils', 'fronce', 'plisse', 'oeil', 'tete', 'ouvre'];

const lisser = (v, cible, dt, duree) => cible + (v - cible) * Math.exp(-dt / duree);

export function creerVisage(groupe) {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const inv = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const base = new THREE.Matrix4(), rot = new THREE.Matrix3();
  groupe.updateWorldMatrix(true, true);
  // Chaque os retient son repos et les axes DU PERSONNAGE (droite, haut,
  // arrière) dans le repère de son parent : rien n'est supposé des axes des os.
  const os = {};
  groupe.traverse((o) => {
    const nom = o.isBone && o.name.replace(/^Bip01_/, '');
    if (!nom || !/Jaw|Lip|lip|Mouth|brow|Eye|Cheek|^Head$|^Neck$/.test(nom)) return;
    base.multiplyMatrices(inv.copy(o.parent.matrixWorld).invert(), groupe.matrixWorld);
    rot.setFromMatrix4(base);
    const axes = [X, Y, Z].map((a) => a.clone().applyMatrix3(rot)); // (longueur = 1 m du personnage)
    os[nom] = { o, p: o.position.clone(), q: o.quaternion.clone(), axes, dirs: axes.map((a) => a.clone().normalize()) };
  });
  if (!os.MJaw || !os.Head || !os.LEye) return null;
  const bouger = (nom, x, y, z = 0) => {
    const b = os[nom];
    if (b) b.o.position.copy(b.p).addScaledVector(b.axes[0], x).addScaledVector(b.axes[1], y).addScaledVector(b.axes[2], z);
  };
  const tourner = (nom, ax, ay = 0, az = 0, depuis = null) => {
    const b = os[nom];
    if (!b) return;
    b.o.quaternion.copy(depuis ?? b.q);
    if (az) b.o.quaternion.premultiply(q.setFromAxisAngle(b.dirs[2], az));
    if (ax) b.o.quaternion.premultiply(q.setFromAxisAngle(b.dirs[0], ax));
    if (ay) b.o.quaternion.premultiply(q.setFromAxisAngle(b.dirs[1], ay));
  };
  const geste = Object.fromEntries(GESTES.map((g) => [g, 0]));
  let bouche = 0, regX = 0, regY = 0, teteX = 0, teteY = 0, temps = Math.random() * 10;
  let lecture = null, expression = EXPRESSIONS.neutre, regard = null, actif = 0;
  const cou = new THREE.Quaternion(), crane = new THREE.Quaternion();
  return {
    parler(fn) { lecture = fn; },
    exprimer(nom) { expression = EXPRESSIONS[nom] ?? EXPRESSIONS.neutre; },
    // fonction → point du monde à regarder (les yeux du joueur), ou null
    regarder(fn) { regard = fn; },
    // À appeler APRÈS l'animation du corps (elle repose tous les os).
    appliquer(dt) {
      temps += dt;
      const niveau = lecture ? lecture() : 0;
      bouche = lisser(bouche, niveau, dt, niveau > bouche ? 0.03 : 0.065);
      for (const g of GESTES) geste[g] = lisser(geste[g], expression[g] ?? 0, dt, 0.18);
      actif = lisser(actif, regard ? 1 : 0, dt, 0.3);
      // regard : d'abord les yeux, puis la tête suit
      let cx = 0, cy = 0;
      const but = regard?.();
      if (but) {
        os.Head.o.getWorldPosition(v);
        const dx = but.x - v.x, dy = but.y - v.y - 0.09, dz = but.z - v.z;
        v.set(dx, dy, dz).transformDirection(inv.copy(groupe.matrixWorld).invert());
        cx = Math.atan2(-v.x, -v.z); cy = Math.asin(Math.max(-1, Math.min(1, v.y)));
        if (Math.abs(cx) > 1.9) cx = cy = 0; // derrière lui
      }
      teteX = lisser(teteX, Math.max(-0.95, Math.min(0.95, cx * 0.8)), dt, 0.22);
      teteY = lisser(teteY, Math.max(-0.35, Math.min(0.35, cy * 0.7)), dt, 0.22);
      regX = lisser(regX, Math.max(-0.45, Math.min(0.45, cx - teteX)), dt, 0.04);
      regY = lisser(regY, Math.max(-0.3, Math.min(0.3, cy - teteY)), dt, 0.04);
      // hochements de la parole
      const hoche = bouche * 0.05 * Math.sin(temps * 4.3);
      cou.copy(os.Neck.o.quaternion); crane.copy(os.Head.o.quaternion);
      tourner('Neck', teteY * 0.4, teteX * 0.45, 0, cou);
      tourner('Head', teteY * 0.6 + hoche, teteX * 0.55, geste.tete * 0.16, crane);
      for (const c of ['L', 'R']) {
        const s = c === 'R' ? 1 : -1; // côté droit = +x
        tourner(`${c}Eye`, regY, regX);
        // paupières : clignement toutes les ~4 s, plus le plissement
        const phase = temps % 4.1;
        const clin = Math.max(0, 1 - Math.abs(phase - 2) / 0.1);
        const ferme = Math.max(clin, 0.3 * geste.plisse) - regY * 0.6 * (1 - clin);
        bouger(`${c}EyeBlinkTop`, 0, -0.013 * ferme, -0.002 * Math.max(0, ferme));
        bouger(`${c}EyeBlinkBottom`, 0, 0.004 * Math.max(clin * 0.6, geste.plisse * 0.8), 0);
        const haut = geste.sourcils * 0.009 + (c === 'R' ? geste.oeil * 0.009 : -geste.oeil * 0.002) + bouche * 0.0015;
        bouger(`${c}InnerEyebrow`, -s * geste.fronce * 0.004, haut + geste.fronce * (geste.sourire < 0 && geste.sourcils > 0 ? 0.005 : -0.004));
        bouger(`${c}OuterEyebrow`, 0, haut * 0.8);
        const so = geste.sourire;
        bouger(`${c}MouthCorner`, s * (0.006 * Math.max(0, so) - 0.0035 * bouche), 0.008 * so - 0.006 * bouche, 0.004 * Math.max(0, so));
        bouger(`${c}Upperlip`, 0, 0.002 * bouche + 0.0015 * Math.max(0, so));
        bouger(`${c}Cheek`, s * 0.002 * Math.max(0, so), 0.006 * Math.max(0, so));
      }
      bouger('MMiddleEyebrow', 0, geste.sourcils * 0.006 - geste.fronce * 0.002);
      bouger('MUpperLip', 0, 0.0025 * bouche);
      tourner('MJaw', -0.25 * Math.max(bouche, geste.ouvre));
    },
    get actif() { return actif; },
    etat: () => ({ bouche, ...geste, teteX, teteY, regX, regY }),
  };
}

// Moustache du rôle : deux pointes tombantes, posées sur l'os de la lèvre (elle
// suit la parole). ~200 triangles, un appel de dessin, aucun fichier.
export function moustache(groupe, teinte = 0xc2ab97) {
  const levre = groupe.getObjectByName('Bip01_MUpperLip');
  const g = groupe.getObjectByName('Bip01_LMouthCorner'), d = groupe.getObjectByName('Bip01_RMouthCorner');
  if (!levre || !g || !d) return null;
  groupe.updateWorldMatrix(true, true);
  const inv = groupe.matrixWorld.clone().invert();
  const pt = (o) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const c = pt(levre), a = pt(g), b = pt(d);
  const N = 16, M = 9, pos = [], idx = [], teintes = [], ton = new THREE.Color(teinte);
  for (const [bout, s] of [[a, -1], [b, 1]]) {
    const base = pos.length / 3;
    const pts = [
      new THREE.Vector3(c.x - s * 0.001, c.y + 0.0105, c.z - 0.006),
      new THREE.Vector3(c.x + s * 0.016, c.y + 0.0095, c.z - 0.0045),
      new THREE.Vector3(bout.x + s * 0.004, bout.y + 0.004, bout.z - 0.0045),
      new THREE.Vector3(bout.x + s * 0.009, bout.y - 0.009, bout.z + 0.002),
    ];
    const courbe = new THREE.CatmullRomCurve3(pts), p = new THREE.Vector3(), t = new THREE.Vector3();
    const n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), avant = new THREE.Vector3(0, 0, -1);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      courbe.getPoint(u, p); courbe.getTangent(u, t);
      n1.crossVectors(t, avant).normalize(); n2.crossVectors(n1, t).normalize();
      const r = 0.0066 * Math.pow(Math.sin(Math.PI * (0.2 + 0.78 * u)), 0.8) + 0.0004;
      for (let j = 0; j < M; j++) {
        const w = (j / M) * Math.PI * 2, meche = j % 2 ? 0.86 : 1.08; // mèches en long
        const k = (j % 2 ? 0.55 : 1) * (0.9 + 0.1 * Math.sin(i * 2.1 + j));
        teintes.push(ton.r * k, ton.g * k, ton.b * k);
        const x = Math.cos(w) * r * meche, y = Math.sin(w) * r * 0.62;
        pos.push(p.x + n1.x * x + n2.x * y, p.y + n1.y * x + n2.y * y, p.z + n1.z * x + n2.z * y);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const q0 = base + i * M + j, q1 = base + i * M + (j + 1) % M, q2 = q0 + M, q3 = q1 + M;
      idx.push(q0, q2, q1, q1, q2, q3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(teintes, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.material.defines = { NO_SNOW: '' };
  m.name = 'moustache';
  groupe.add(m);
  m.updateWorldMatrix(true, false);
  levre.attach(m);
  return m;
}
