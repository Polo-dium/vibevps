// MODE TOURNAGE (?tournage) : filme le jeu depuis l'appareil qui le fait tourner.
// La caméra suit un plan de tournage écrit ci-dessous, le canvas est enregistré
// par MediaRecorder (le HUD, en HTML, n'est donc pas dans l'image) : une vidéo
// par plan, proposée au téléchargement à la fin. Chargé à la demande : rien
// dans le paquet principal.
import * as THREE from 'three';
import { WEAPON_IDS } from './player/weapon.js';

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t);
const EYE = 1.62;
const DEBIT = 6.5e6; // bits/s : un plan de 9 s reste sous 10 Mo
const DEFINITION = 0.85; // part de la définition du palier, figée pendant la prise

// Plans simples : `d` durée filmée (s), `pose` temps d'installation avant de
// filmer (chargement du décor autour de la caméra), `vue(t)` avec t de 0 à 1.
// `phase` = heure du jour (0 = lever du soleil, 0,25 = midi, 0,75 = nuit).
// Plans écrits : `jouer(o)` reçoit les outils du tournage (voir plus bas).
const PLANS = [
  { nom: 'Fourvière au lever du soleil', d: 8, pose: 5, vue: (t) => ({
    pos: lerp3([-95, 6.5, -70], [-97, 17, -72], ease(t)), look: [-387, lerp(60, 72, t), -244], fov: lerp(58, 50, t), phase: lerp(0.0, 0.07, t) }) },
  { nom: 'Place Bellecour', d: 6, pose: 4, vue: (t) => {
    const a = lerp(0.59, 1.05, t), r = lerp(110, 96, t);
    return { pos: [Math.sin(a) * r, lerp(42, 34, t), Math.cos(a) * r], look: [0, 6, 0], fov: 60, phase: 0.2 };
  } },
  { nom: 'Cathédrale Saint-Jean', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([-238, 10, -202], [-226, 17, -194], t), look: [-176, lerp(20, 24, t), -162], fov: 65, phase: 0.23 }) },
  { nom: 'Quais du Rhône', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([262, 7, 14], [270, 5, -22], t), look: [300, 3, -120], fov: 60, phase: 0.41 }) },
  { nom: 'Arsenal', jouer: planArsenal },
  { nom: 'Concert au théâtre de Fourvière', d: 9, pose: 10, vue: (t) => {
    // demi-cercle côté gradins autour du centre du théâtre (-476, -99)
    const a = lerp(-0.5, 0.25, ease(t)), r = lerp(27, 21, t), fx = 0.837, fz = 0.547;
    return { pos: [-476 + (-fx * Math.cos(a) + fz * Math.sin(a)) * r, lerp(62, 57.5, t), -99 + (-fz * Math.cos(a) - fx * Math.sin(a)) * r],
      look: [-472, 54, -96.5], fov: lerp(66, 58, t), phase: 0.76 };
  } },
  // L'arène en dernier : les bots tirent sur le joueur, et une mort hors manche renvoie à Bellecour.
  { nom: 'Arène : vue d’ensemble', arene: true, d: 6, pose: 9, vue: (t) => {
    const a = lerp(0.75, 1.5, t), r = lerp(50, 26, t);
    return { pos: [20000 + Math.sin(a) * r, lerp(17, 5, t), Math.cos(a) * r * 0.75], look: [20000, 2.5, 3], fov: 66, phase: 0.25 };
  } },
  { nom: 'Arène : dans les pas d’un bot', arene: true, jouer: planPoursuite },
  { nom: 'Arène : la balle', arene: true, jouer: planBalle },
];

// --- Plans écrits -----------------------------------------------------------
// Défilé de tout l'arsenal, à la première personne, sur la place Bellecour.
async function planArsenal(o) {
  const x = 34, z = 46, y = (o.ctx.terrainHeight?.(x, z) ?? 0) + EYE;
  const vue = (t) => ({ pos: [x, y, z], look: [lerp(2, -6, t), y + 2.5, 0], fov: 72, phase: 0.3, bras: true });
  await o.tenir(4, vue);
  o.weapon.setLoadout([...WEAPON_IDS]);
  await o.tenir(0.6, vue);
  const pas = 0.5; // secondes par arme : le temps qu'elle sorte du bas de l'écran
  await o.filmer(WEAPON_IDS.length * pas, (t) => {
    const id = WEAPON_IDS[Math.min(WEAPON_IDS.length - 1, Math.floor(t * WEAPON_IDS.length))];
    if (o.weapon.id !== id) o.weapon.equip(id);
    return vue(t);
  });
  o.weapon.setLoadout(null);
}

// Bot vivant le plus proche d'un point, avec sa position ; null s'il n'y en a pas.
function botPres(o, de) {
  let best = null;
  for (const id of o.remotes.ids()) {
    const p = o.remotes.getPos(id);
    if (!p || Math.abs(p.x - 20000) > 90) continue;
    const d = Math.hypot(p.x - de[0], p.z - de[2]);
    if (!best || d < best.d) best = { id, p, d };
  }
  return best;
}

// Caméra à l'épaule derrière un bot qui court dans l'arène.
async function planPoursuite(o) {
  const b = botPres(o, [20000, 0, 0]);
  if (!b) return;
  const c = [b.p.x, b.p.y + 2.2, b.p.z + 4];
  await o.filmer(8, () => {
    const g = o.remotes.getGroup(b.id);
    if (!g) return { pos: c, look: [20000, 1.5, 0], fov: 68, phase: 0.25 };
    // derrière lui, dans l'axe de son regard, avec un peu de retard (caméra portée)
    const ry = g.rotation.y, p = g.position;
    const but = [p.x - Math.sin(ry) * 3.4 + Math.cos(ry) * 0.8, p.y + 2.1, p.z - Math.cos(ry) * 3.4 - Math.sin(ry) * 0.8];
    for (let i = 0; i < 3; i++) c[i] += (but[i] - c[i]) * 0.07;
    return { pos: [...c], look: [p.x + Math.sin(ry) * 4, p.y + 1.4, p.z + Math.cos(ry) * 4], fov: 68, phase: 0.25 };
  });
}

// Vrai si le segment (au sol) croise une boîte de collision à hauteur de balle.
function coupe(colliders, a, b) {
  for (const c of colliders) {
    if (c.maxX < Math.min(a[0], b[0]) || c.minX > Math.max(a[0], b[0]) || c.maxZ < Math.min(a[2], b[2]) || c.minZ > Math.max(a[2], b[2])) continue;
    if ((c.minY ?? 0) > 1.6 || (c.maxY ?? 9) < 1.2) continue;
    for (let i = 1; i < 24; i++) {
      const x = lerp(a[0], b[0], i / 24), z = lerp(a[2], b[2], i / 24);
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
    }
  }
  return false;
}

// On suit une balle jusqu'à un bot, puis on reste sur sa chute (ragdoll).
async function planBalle(o) {
  // un bot et un point de départ à ~24 m d'où la ligne de tir est dégagée
  let choix = null;
  for (const id of o.remotes.ids()) {
    const p = o.remotes.getPos(id);
    if (!p || Math.abs(p.x - 20000) > 90) continue;
    for (let k = 0; k < 12 && !choix; k++) {
      const a = (k / 12) * Math.PI * 2, d = [p.x + Math.sin(a) * 24, 1.45, p.z + Math.cos(a) * 24];
      if (Math.abs(d[0] - 20000) < 60 && Math.abs(d[2]) < 45 && !coupe(o.ctx.colliders, d, [p.x, 1.45, p.z])) choix = { id, d };
    }
    if (choix) break;
  }
  if (!choix) { const b = botPres(o, [20000, 0, 0]); if (!b) return; choix = { id: b.id, d: [b.p.x + 20, 1.45, b.p.z + 8] }; }

  const balle = new THREE.Group();
  const ogive = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.017, 0.085, 10), new THREE.MeshBasicMaterial({ color: 0xffc46a }));
  ogive.rotation.x = Math.PI / 2; // la pointe vers +z
  const sillage = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.011, 1.6, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  sillage.rotation.x = Math.PI / 2;
  sillage.position.z = -0.85;
  balle.add(ogive, sillage);
  o.scene.add(balle);

  const cible = () => { const g = o.remotes.getGroup(choix.id); return g ? [g.position.x, g.position.y + 1.3, g.position.z] : null; };
  let fin = cible() ?? [20000, 1.3, 0], touche = false, pb = [...choix.d];
  const vol = 3.2, reste = 3.4; // secondes : le vol au ralenti, puis la chute
  await o.filmer(vol + reste, (t) => {
    const s = t * (vol + reste);
    if (s < vol) {
      fin = cible() ?? fin; // le bot bouge : la balle le suit
      const k = (s / vol) ** 1.6; // elle part lentement, puis file
      pb = lerp3(choix.d, fin, k);
      balle.position.set(pb[0], pb[1], pb[2]);
      balle.lookAt(fin[0], fin[1], fin[2]);
      const dx = fin[0] - pb[0], dz = fin[2] - pb[2], l = Math.hypot(dx, dz) || 1;
      // caméra juste derrière la balle, un peu au-dessus et sur le côté
      return { pos: [pb[0] - (dx / l) * 0.55 + (dz / l) * 0.1, pb[1] + 0.09, pb[2] - (dz / l) * 0.55 - (dx / l) * 0.1],
        look: fin, fov: lerp(46, 58, k), phase: 0.25 };
    }
    if (!touche) {
      touche = true;
      balle.visible = false;
      o.remotes.fall(choix.id); // la chute tout de suite à l'image…
      o.net.send({ t: 'hit', target: choix.id, dmg: 100 }); // …et la vraie élimination côté serveur
    }
    // on s'arrête à 3 m et on tourne lentement autour du corps
    const u = (s - vol) / reste, dx = fin[0] - choix.d[0], dz = fin[2] - choix.d[2], l = Math.hypot(dx, dz) || 1;
    const a = Math.atan2(-dx / l, -dz / l) + u * 0.9, g = o.remotes.getGroup(choix.id);
    const c = g ? [g.position.x, g.position.y + 0.6, g.position.z] : fin;
    return { pos: [fin[0] + Math.sin(a) * 3.2, lerp(1.5, 1.1, u), fin[2] + Math.cos(a) * 3.2], look: c, fov: 56, phase: 0.25 };
  });
  o.scene.remove(balle);
  ogive.geometry.dispose(); ogive.material.dispose(); sillage.geometry.dispose(); sillage.material.dispose();
}

// --- Moteur ------------------------------------------------------------------
export function startTournage({ controls, camera, renderer, quality, freezer, hifi, killcam, weapon, remotes, net, ctx, scene, figerDefinition }) {
  const cam = { pos: [0, 30, 0], look: [0, 0, -100], fov: 60, yaw: 0, pitch: 0, joueur: null, bras: false };
  let actif = false;
  let visibles = null; // ce que la caméra portait de visible avant la prise (arme, bras… pas la bombe ni le volant)
  const montrerBras = () => { if (visibles) camera.children.forEach((e) => { e.visible = visibles.get(e) ?? e.visible; }); };

  const panneau = document.createElement('div');
  panneau.style.cssText = 'position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;'
    + 'background:rgba(10,14,24,.88);color:#fff;font:600 15px system-ui,sans-serif;padding:12px 16px;border-radius:12px;'
    + 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:92vw;text-align:center';
  const texte = document.createElement('span');
  const bouton = document.createElement('button');
  bouton.style.cssText = 'font:inherit;padding:10px 16px;border:0;border-radius:999px;background:#e0324b;color:#fff';
  panneau.append(texte, bouton);
  document.body.appendChild(panneau);
  const dire = (t) => { texte.textContent = t; };

  const pose = () => {
    if (!actif) return;
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(cam.pitch, cam.yaw, 0);
    if (Math.abs(camera.fov - cam.fov) > 1e-3) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    if (!cam.bras) for (const enfant of camera.children) enfant.visible = false; // bras et arme hors champ
    camera.updateMatrixWorld(true);
  };
  const majFreezer = freezer.update.bind(freezer);
  freezer.update = () => { pose(); majFreezer(); }; // juste avant chaque rendu
  const suivi = () => { const p = cam.joueur ?? cam.pos; return { x: p[0], y: p[1] - EYE, z: p[2] }; };

  function viser(v) {
    const bras = cam.bras;
    cam.bras = false;
    Object.assign(cam, v);
    if (cam.bras && !bras) montrerBras();
    const dx = cam.look[0] - cam.pos[0], dy = cam.look[1] - cam.pos[1], dz = cam.look[2] - cam.pos[2];
    cam.yaw = Math.atan2(-dx, -dz);
    cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    // les contrôles regardent du même côté (tri des objets, pluie, son)
    controls.kick(cam.pitch - camera.rotation.x, cam.yaw - controls.yaw);
    controls.setRideFollow(suivi); // (une mort ou un trajet du jeu peut l'avoir retiré)
    if (v.phase != null) globalThis.__forcePhase = v.phase;
  }
  const image = () => new Promise((r) => requestAnimationFrame(r));
  async function tenir(secondes, vue) { // joue `vue(t)` en temps réel, t de 0 à 1
    const t0 = performance.now();
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / (secondes * 1000));
      viser(vue(t));
      if (t >= 1) return;
      await image();
    }
  }

  function enregistreur() {
    const flux = renderer.domElement.captureStream(30);
    const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!type) return null;
    const morceaux = [];
    const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: DEBIT });
    rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const fin = new Promise((r) => { rec.onstop = () => r(new Blob(morceaux, { type })); });
    return { rec, fin, ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
  }

  async function tourner() {
    if (!enregistreur()) { dire('Ce navigateur ne sait pas enregistrer le canvas.'); return; }
    bouton.hidden = true;
    const prises = []; // une vidéo par plan : fichiers légers, faciles à envoyer et à monter
    // Palier Élevé le temps du tournage, sans que la garde de fluidité le redescende
    const avant = { fov: camera.fov, niveau: quality.level, manuel: localStorage.getItem('lyon_quality_manual') };
    localStorage.setItem('lyon_quality_manual', '1');
    quality.set('eleve');
    figerDefinition(DEFINITION);
    const kcStart = killcam.start;
    killcam.start = () => false; // pas de rejeu de mort : la caméra reste au plan
    visibles = new Map(camera.children.map((e) => [e, e.visible]));
    actif = true;
    let verrou = null;
    try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* écran non verrouillable : tant pis */ }

    let numero = 0;
    // filme `vue(t)` pendant `secondes` dans un fichier à part
    const filmer = async (secondes, vue) => {
      const e = enregistreur();
      e.rec.start(1000);
      await tenir(secondes, vue);
      e.rec.stop();
      prises.push({ blob: await e.fin, ext: e.ext, plan: numero });
    };
    const outils = { tenir, filmer, weapon, remotes, net, ctx, scene };

    for (let i = 0; i < PLANS.length; i++) {
      const p = PLANS[i];
      numero = i + 1;
      dire(`Plan ${i + 1}/${PLANS.length} : ${p.nom}`);
      try {
        if (p.arene && !hifi.active) {
          viser({ pos: [20000 + 34, 17, 26], look: [20000, 2.5, 3], fov: 66, phase: 0.25 });
          await tenir(1.5, () => ({ pos: [20000 + 34, 17, 26], look: [20000, 2.5, 3] }));
          if (hifi.enter('roue', 'Bellecour')) cam.joueur = [controls.position.x, controls.position.y + EYE, controls.position.z];
          await tenir(4, () => ({})); // le match démarre, les bots se déploient
        } else if (!p.arene && hifi.active) { cam.joueur = null; hifi.exit(); }
        if (!p.arene) cam.joueur = null;
        if (p.jouer) await p.jouer(outils);
        else { await tenir(p.pose, () => p.vue(0)); await filmer(p.d, p.vue); }
      } catch (err) {
        console.error('tournage, plan', i + 1, err); // un plan raté n'arrête pas les autres
      }
    }
    if (hifi.active) { cam.joueur = null; hifi.exit(); }

    actif = false;
    cam.bras = false;
    controls.setRideFollow(null);
    killcam.start = kcStart;
    globalThis.__forcePhase = null;
    camera.fov = avant.fov; camera.updateProjectionMatrix();
    montrerBras();
    figerDefinition(null);
    quality.set(avant.niveau);
    if (avant.manuel == null) localStorage.removeItem('lyon_quality_manual'); else localStorage.setItem('lyon_quality_manual', avant.manuel);
    try { await verrou?.release(); } catch { /* déjà relâché */ }

    const liens = document.createElement('div');
    liens.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%';
    for (const pr of prises) {
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(pr.blob);
      lien.download = `lyon-vibe-plan${pr.plan}.${pr.ext}`;
      lien.textContent = `Plan ${pr.plan} (${(pr.blob.size / 1e6).toFixed(1)} Mo)`;
      lien.style.cssText = 'padding:10px 14px;border-radius:999px;background:#e0324b;color:#fff;text-decoration:none';
      liens.appendChild(lien);
    }
    dire(`Tournage terminé : ${prises.length} plans sur ${PLANS.length}. Touche chaque plan pour l’enregistrer.`);
    panneau.appendChild(liens);
    bouton.hidden = false;
    bouton.textContent = 'Refaire';
    bouton.onclick = () => { liens.remove(); tourner(); };
  }

  dire(`Mode tournage : ${PLANS.length} plans, environ 2 minutes. Téléphone plié, en paysage ; ne touche à rien pendant la prise.`);
  bouton.textContent = 'Lancer le tournage';
  bouton.onclick = tourner;
}
