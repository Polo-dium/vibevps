// LA GARDE ROYALE (28/12/2026, demande de Polo) : le garde et l'épée sont ses modèles (tools/pilotes/, tools/
// armes/epee.py). Deux hommes en faction devant Louis XIV ; cinq balles dans le bronze (`ctx.onRoi`) et ils
// tirent l'épée, rejoints par deux autres sortis de derrière le piédestal. Avant, c'étaient les passants qui se
// teintaient en rouge et criaient avec la voix du navigateur. Répliques : shared/garde-textes.js, enregistrées,
// entendues de là où est celui qui parle (audio.parole), lèvres comprises. Palier Bas : gardes sculptés.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { GARDE } from '../../../shared/garde-textes.js';
import { avatarsEnabled, buildAvatar, garderVisage } from './avatars.js';
import { buildHuman } from './human.js';
import { visageDe } from './visages.js';
import { varier } from './variantes.js';
import { touchesXZ } from '../player/colShape.js';
import { buildWeaponModel } from '../player/weaponModels.js';
import { habillerArme } from '../player/armesGlb.js';

const AVATAR = garderVisage('garde_royal');
const HOMMES = [0, 1, 2, 5]; // La Tulipe, La Violette, et deux renforts qui ne leur ressemblent pas (variantes.js)
const PV = 75, VITESSE = 5.0, PORTEE = 1.75, COUP = 0.62, PAUSE = 1.15, LAISSE = 80;
// GESTES : poignet (repère du garde : −z devant, +x à droite), direction de la lame. en garde → armé → frappe
const EN_GARDE = [[0.27, 1.13, -0.36], [-0.12, 0.78, -0.62]];
const COUPS = [
  [[[0.4, 1.6, -0.02], [0.4, 0.8, 0.45]], [[-0.06, 1.02, -0.54], [-0.62, -0.28, -0.74]]], // taille, de haut en bas
  [[[-0.08, 1.36, -0.24], [-0.85, 0.35, 0.1]], [[0.34, 1.2, -0.5], [0.72, 0.1, -0.7]]], // revers
  [[[0.32, 1.18, -0.12], [-0.05, 0.12, -1]], [[0.1, 1.24, -0.62], [-0.05, 0.02, -1]]], // estoc
];
const V3 = (a) => new THREE.Vector3(...a);

export function createGarde(ctx, { onHit = null, onCoup = null, onVictoire = null } = {}) {
  const R = ctx.statueRoi; if (!R) return null;
  const c = Math.cos(R.yaw), s = Math.sin(R.yaw), monde = (x, z) => [R.x + c * x + s * z, R.z - s * x + c * z]; // (repère de la place : −z = nord)
  // deux postes devant le Roi (au nord), deux cachettes contre le piédestal
  const gens = [['S', -1.7, -5.1], ['V', 1.7, -5.1], ['S', -0.6, 0], ['V', 0.6, 0]].map(([voix, x, z], i) => ({ i, voix, poste: [x, z], renfort: i > 1, pv: PV, etat: 'faction', v: 0, t: 0, phase: i * 2.1, coup: -1, pause: 0 }));
  let age = 0, alerte = 0, calme = 0, parle = null, numero = 0, dernier = -1e9, prochainCri = 0, charge = false, hourra = false;

  // --- bulle (une seule : un seul parle à la fois) -------------------------------------------------
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 176; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const bulle = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); bulle.center.set(0.5, 0); bulle.scale.set(3.3, 0.756, 1); bulle.visible = false; bulle.userData.noShadow = bulle.userData.repereJeu = true; bulle.name = 'garde-bulle'; ctx.scene.add(bulle);
  function ecrire(texte) {
    const g = cv.getContext('2d'); g.clearRect(0, 0, 768, 176); g.font = '600 34px system-ui, sans-serif'; const L = ['']; for (const m of texte.split(' ')) { if (g.measureText(L.at(-1) + m).width > 690) L.push(''); L[L.length - 1] += m + ' '; }
    const w = Math.max(...L.map((l) => g.measureText(l.trim()).width)) + 48, h = 22 + L.length * 42, y = 150 - h; g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.roundRect(384 - w / 2, y, w, h, 22); g.moveTo(370, 149); g.lineTo(384, 172); g.lineTo(400, 149); g.fill();
    g.fillStyle = '#1b2340'; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((l, i) => g.fillText(l.trim(), 384, y + 33 + i * 42)); tex.needsUpdate = true;
  }
  const oreille = new THREE.Vector3(), fwd = new THREE.Vector3();
  function situation(G) { // volume et côté, d'après la caméra
    const p = G.corps.group.position, cam = ctx.camera ?? null; if (cam) { cam.getWorldDirection(fwd); oreille.setFromMatrixPosition(cam.matrixWorld); } else oreille.copy(ctx.playerPos());
    const dx = p.x - oreille.x, dz = p.z - oreille.z, d = Math.hypot(dx, dz) || 1, n = Math.hypot(fwd.x, fwd.z) || 1;
    return [Math.min(1, 3.4 / d) * Math.max(0, 1 - d / 55), 0.8 * (dz * fwd.x - dx * fwd.z) / (d * n)];
  }
  function taire() { if (!parle) return; parle.son?.couper(); parle.G.visage?.parler(null); parle.G.visage?.exprimer(alerte ? 'colere' : 'neutre'); parle = null; bulle.visible = false; }
  const dites = {};
  /** `qui` = garde précis, ou null : le plus proche des deux voix possibles ; `coupe` : interrompt celui qui parle */
  function dire(moment, qui = null, coupe = false) {
    if (parle && !coupe) return false;
    const vifs = gens.filter((G) => G.corps?.group.visible && (G.etat !== 'tombe' || G === qui)); const L = GARDE[moment].map((l, i) => [l, i]).filter(([l]) => (qui ? l[0] === qui.voix : vifs.some((G) => G.voix === l[0]))); if (!L.length) return false;
    let k = Math.floor(Math.random() * L.length); if (L.length > 1 && L[k][1] === dites[moment]) k = (k + 1) % L.length; const [l, i] = L[k]; dites[moment] = i;
    const p = ctx.playerPos(), G = qui ?? vifs.filter((q) => q.voix === l[0]).sort((a, b) => a.corps.group.position.distanceTo(p) - b.corps.group.position.distanceTo(p))[0];
    taire(); ecrire(EN ? l[2] : l[1]); const n = ++numero; parle = { G, reste: 1.6 + l[1].length * 0.055, son: null }; bulle.visible = true; G.visage?.exprimer(l[3]); dernier = performance.now();
    if (!EN) audio.parole(`garde/${moment}_${i}`, ...situation(G)).then((o) => { if (!o) return; if (n !== numero || !parle) { o.couper(); return; } parle.son = o; parle.reste = o.duree + 0.35; G.visage?.parler(o.signal); }).catch(() => {});
    return true;
  }

  // --- corps -----------------------------------------------------------------------------------
  function epee() { const g = new THREE.Group(), m = buildWeaponModel('epee'); m.rotation.set(0, 0, 0); habillerArme(m, 'epee', { loin: false }); g.add(m); g.visible = false; g.traverse((o) => { o.userData.noCull = true; }); return g; }
  async function charger() {
    charge = true; const av = avatarsEnabled();
    for (const G of gens) {
      const h = av ? await buildAvatar(AVATAR).catch(() => null) : null;
      G.corps = h ?? buildHuman({ shirt: 0x23345f, pants: 0xa32a2c, hair: 0x2a2018, veste: false }); const g = G.corps.group; g.name = `garde-royal-${G.i}`; g.userData.noTile = g.userData.noCull = true;
      G.epee = epee(); if (h) g.add(G.epee); else { G.epee.position.set(0.02, -0.5, -0.06); G.epee.rotation.set(-1.15, 0, 0); G.corps.armR.add(G.epee); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.23, 0.1, 3), new THREE.MeshLambertMaterial({ color: 0x14141a })); t.position.y = 1.8; t.rotation.y = Math.PI; g.add(t); }
      ctx.scene.add(g); placer(G); if (h) varier(h, AVATAR, HOMMES[G.i]).catch(() => {}); if (h) visageDe(g).then((v) => { G.visage = v; v?.regarder(() => (calme || ctx.playerPos().distanceTo(g.position) < 9 ? ctx.camera?.position ?? ctx.playerPos() : null)); }).catch(() => {});
      for (const m of G.corps.hitMeshes) { m.userData.onHit = () => touche(G); ctx.shootables.push(m); }
      G.corps.hitMeshes[0].userData.aimPoint = (o) => (g.visible && G.etat !== 'tombe' ? o.copy(g.position).setY(g.position.y + 1.15) : null);
    }
  }
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  function placer(G) { const [x, z] = monde(...G.poste), g = G.corps.group; G.corps.ragdollStop?.(); g.rotation.set(0, R.yaw, 0); g.position.set(x, sol(x, z), z); g.userData.baseY = g.position.y; g.visible = !G.renfort; G.pv = PV; G.v = 0; G.coup = -1; G.etat = 'faction'; g.userData.mains = null; if (G.epee) G.epee.visible = false; }

  function touche(G) {
    if (G.etat === 'tombe' || !G.corps.group.visible) return;
    onHit?.(); G.pv -= 25; G.eclair = 1; if (!alerte) alerter(20);
    if (G.pv > 0) { if (Math.random() < 0.6) dire('blesse', G, true); return; }
    dire('tombe', G, true); tomber(G);
  }
  function tomber(G) {
    if (gens.every((q) => q === G || q.etat === 'tombe')) setTimeout(() => onVictoire?.(), 1800); // les quatre à terre
    const g = G.corps.group, p = ctx.playerPos(), dx = g.position.x - p.x, dz = g.position.z - p.z, l = Math.hypot(dx, dz) || 1; G.etat = 'tombe'; G.t = 0; g.userData.mains = null; G.epee.visible = false; G.rag = Boolean(G.corps.ragdollStart?.(dx / l, dz / l));
  }

  /** la chasse au régicide, `duree` secondes au plus */
  function alerter(duree = 24) {
    const t = age; if (!charge) charger(); alerte = t + duree; calme = 0; prochainCri = t + 4.2; hourra = true;
    const p = ctx.playerPos(), a = Math.atan2(R.x - p.x, R.z - p.z);
    for (const G of gens) { if (!G.corps || G.etat === 'tombe') continue; G.etat = 'chasse'; G.pause = 0.5 + G.i * 0.25; G.depart = t + (G.renfort ? 1.5 + G.i * 0.35 : 0.7 + G.i * 0.3); if (G.renfort) { const g = G.corps.group, r = a + (G.i === 2 ? 0.55 : -0.55); g.position.set(R.x + Math.sin(r) * 5.4, 0, R.z + Math.cos(r) * 5.4); g.position.y = sol(g.position.x, g.position.z); g.userData.baseY = g.position.y; G.cache = true; } }
    dire('alerte', null, true);
  }
  function finir(moment) { alerte = 0; for (const G of gens) if (G.etat === 'chasse') { G.etat = 'retour'; G.coup = -1; } setTimeout(() => dire(moment, null, true), 500); }
  /** le régicide y est resté */
  const vengee = () => { if (alerte) finir('vengee'); };

  // --- marche : droit au but, on contourne ce qui dépasse --------------------------------------
  function gene(x, z, y) { const L = ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1.2) : ctx.colliders; for (const b of L) if (b.maxY > y + 0.62 && b.minY < y + 1.5 && touchesXZ(b, x, z, 0.34)) return true; return Math.abs(sol(x, z) - y) > 0.75; }
  function avancer(G, bx, bz, v, dt) {
    const g = G.corps.group, p = g.position, dx = bx - p.x, dz = bz - p.z, d = Math.hypot(dx, dz); if (d < 0.05) return d; const cap = Math.atan2(dx, dz), pas = Math.min(d, v * dt); G.cote ??= G.i % 2 ? 1 : -1;
    for (const e of [0, 0.5, -0.5, 1.05, -1.05, 1.6, -1.6, 2.2, -2.2]) { const a = cap + e * G.cote, sx = Math.sin(a), cz = Math.cos(a); if (gene(p.x + sx * 0.55, p.z + cz * 0.55, p.y) || gene(p.x + sx * pas, p.z + cz * pas, p.y)) continue; let e2 = 0; for (const q of gens) if (q !== G && q.corps?.group.visible && q.etat !== 'tombe') { const ex = p.x + sx * pas - q.corps.group.position.x, ez = p.z + cz * pas - q.corps.group.position.z, l = Math.hypot(ex, ez); if (l < 0.8 && l > 1e-3) { p.x += ex / l * 0.02; p.z += ez / l * 0.02; e2 = 1; } }
      p.x += sx * pas * (e2 ? 0.7 : 1); p.z += cz * pas * (e2 ? 0.7 : 1); p.y += (sol(p.x, p.z) - p.y) * Math.min(1, dt * 12); g.userData.baseY = p.y; tourner(g, a, dt); if (Math.abs(e) > 1) G.cote = -G.cote * (Math.random() < 0.02 ? 1 : -1); return d; }
    return d;
  }
  function tourner(g, a, dt) { const b = a + Math.PI; let d = (b - g.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; g.rotation.y += d * Math.min(1, dt * 9); }

  // --- l'épée : le poignet et la lame suivent le geste, la main se referme dessus ----------------
  const p0 = new THREE.Vector3(), d0 = new THREE.Vector3(), f0 = new THREE.Vector3(), n0 = new THREE.Vector3(), M = new THREE.Matrix4();
  const melange = (a, b, k) => { p0.copy(V3(a[0])).lerp(V3(b[0]), k); d0.copy(V3(a[1])).normalize().lerp(V3(b[1]).normalize(), k).normalize(); };
  function brandir(G) {
    const g = G.corps.group; G.epee.visible = true;
    if (!G.corps.isAvatar) return; // (sculpté : bras levé après l'animation)
    if (G.coup < 0) melange(EN_GARDE, EN_GARDE, 0);
    else { const t = G.coup / COUP, [arme, bout] = COUPS[G.geste]; if (t < 0.4) melange(EN_GARDE, arme, Math.sin(t / 0.4 * Math.PI / 2)); else if (t < 0.62) melange(arme, bout, ((t - 0.4) / 0.22) ** 1.6); else melange(bout, EN_GARDE, (t - 0.62) / 0.38); }
    f0.set(-0.08, -0.12, -1).normalize(); f0.addScaledVector(d0, -f0.dot(d0) * 0.94).normalize(); // les doigts restent en travers de la fusée
    n0.crossVectors(d0, f0).normalize(); // côté de la paume (main droite)
    const m = (g.userData.mains ??= { r: new Array(9) }); m.r[0] = p0.x; m.r[1] = p0.y; m.r[2] = p0.z; f0.toArray(m.r, 3); d0.toArray(m.r, 6);
    const e = G.epee; e.position.copy(p0).addScaledVector(f0, 0.082).addScaledVector(n0, 0.03); const y = f0.clone().addScaledVector(d0, -f0.dot(d0)).normalize().negate(), z = d0.clone().negate(), x = y.clone().cross(z); e.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z));
  }

  const salut = { x: 0, y: 1.3, z: 0, r: 2.4, label: 'E — Saluer la garde', when: () => !alerte && !parle && Boolean(gens[0].corps), action: () => dire('repos') }; [salut.x, salut.z] = monde(0, -5.6); ctx.interactables?.push(salut);

  function update(dt) {
    age += dt; const p = ctx.playerPos?.(); if (!p) return; const dR = Math.hypot(p.x - R.x, p.z - R.z), t = age;
    if (!charge) { if (age > 5 && dR < 95 && !ctx.inHiFi) charger(); return; }
    if (parle) { parle.reste -= dt; const g = parle.G.corps.group; bulle.position.set(g.position.x, g.position.y + 2.02, g.position.z); if (parle.son) parle.son.situer(...situation(parle.G)); bulle.visible = p.distanceTo(g.position) < 45; if (parle.reste <= 0 || parle.son?.finie) taire(); }
    if (alerte && (t > alerte || dR > LAISSE || ctx.inHiFi)) finir('seme');
    if (alerte && t > prochainCri) { if (dire(hourra ? 'vive' : 'course')) hourra = false; prochainCri = t + (hourra ? 0.6 : 4.5 + Math.random() * 3); } // (d'abord « Vive le Roi ! »)
    if (!alerte && !parle && dR < 11 && performance.now() - dernier > 26000 && age > 12) dire('repos');
    for (const G of gens) {
      if (!G.corps) continue; const g = G.corps.group, q = g.position, dist = Math.hypot(p.x - q.x, p.z - q.z);
      if (G.eclair) { G.eclair = Math.max(0, G.eclair - dt * 6); G.corps.setHitFx?.(G.eclair); }
      if (G.etat === 'tombe') {
        G.t += dt; if (G.rag && G.t < 3) G.corps.ragdollStep(Math.min(0.1, dt), sol(q.x, q.z)); else if (!G.rag && G.t < 0.5) g.rotation.x = -Math.PI * G.t;
        if (G.t > 5) { g.visible = false; if (G.t > 14 && !alerte) placer(G); } continue;
      }
      if (G.etat === 'faction') { if (!g.visible || dist > 70) continue; G.phase += dt; g.userData.clip = null; G.corps.animate(G.phase, 0); continue; }
      let v = 0;
      if (G.etat === 'chasse') {
        if (t < G.depart) { G.phase += dt; if (!G.renfort) { tourner(g, Math.atan2(p.x - q.x, p.z - q.z), dt); brandir(G); } G.corps.animate(G.phase, 0); continue; }
        g.visible = true; const voiture = ctx.drivenCar?.(); if (voiture && dist < 2.4 && Math.hypot(voiture.vx ?? 0, voiture.vz ?? 0) > 4) { dire('tombe', G, true); tomber(G); continue; }
        if (G.coup < 0 && dist > PORTEE - 0.35) { avancer(G, p.x, p.z, VITESSE - G.i * 0.22, dt); v = VITESSE; } else tourner(g, Math.atan2(p.x - q.x, p.z - q.z), dt);
        G.pause -= dt;
        if (G.coup < 0 && G.pause <= 0 && dist < PORTEE + 0.25 && Math.abs(p.y - q.y) < 1.6) { G.coup = 0; G.geste = Math.floor(Math.random() * COUPS.length); G.porte = false; audio.swingOf?.('epee'); }
      } else { // retour au poste, l'épée au fourreau
        const [x, z] = G.renfort ? monde(0, 6.6) : monde(...G.poste); G.epee.visible = false; g.userData.mains = null; const d = avancer(G, x, z, 1.9, dt); v = 1.9; if (d < 0.35 || (G.t += dt) > 40) { G.t = 0; const ry = R.yaw; if (G.renfort) placer(G); else { G.etat = 'faction'; G.pv = PV; q.set(x, sol(x, z), z); g.rotation.y = ry; } continue; }
      }
      if (G.coup >= 0) { G.coup += dt; if (!G.porte && G.coup > COUP * 0.55) { G.porte = true; if (dist < PORTEE + 0.35 && !ctx.drivenCar?.()) { onCoup?.(); if (Math.random() < 0.5) dire('touche', G); } } if (G.coup >= COUP) { G.coup = -1; G.pause = PAUSE + Math.random() * 0.5; } }
      if (G.etat === 'chasse') { G.t = 0; brandir(G); }
      G.v += (v - G.v) * Math.min(1, dt * 8); G.phase += dt * (G.corps.isAvatar ? 1 : 3 + G.v * 2.2); G.corps.animate(G.phase, G.corps.isAvatar ? G.v * 2.6 : G.v);
      if (!G.corps.isAvatar && G.etat === 'chasse') G.corps.armR.rotation.x = G.coup >= 0 ? 2.3 - 1.9 * Math.min(1, G.coup / COUP) : 0.9;
    }
  }
  const G = { update, alerter, vengee, dire, gens, get enChasse() { return alerte > 0; } }; ctx.garde = G; return G;
}
