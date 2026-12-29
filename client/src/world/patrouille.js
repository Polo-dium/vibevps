// DEUX RAFALE EN TANDEM (26/12/2026, idée de Polo) :
//  - LA RONDE : tous les trois ou quatre jours de jeu (un jour = 10 min), en pleine journée, deux Rafale de Bron font un
//    tour de Lyon, l'un dans l'aile de l'autre. Horaire calé sur l'horloge : les mêmes chez tout le monde, sans réseau.
//  - LA RÉPONSE DU ROI : cinq balles sur Louis XIV, la foudre… puis ils passent à fond, bas, dans l'axe de la
//    Presqu'île. Ils vont plus vite que le son : on les voit AVANT de les entendre, et le bang claque après.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { creerRafale } from './rafale.js';
import { JOUR, RONDE, FOND, rondeA, poseRonde, poseFond, emission, volumeSurvol } from './patrouilleTrace.js';

export function createPatrouille(ctx, { camera, notify }) {
  const E = { vol: null, avions: null }, P = [], Q = [], oeil = new THREE.Vector3(), droite = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  let son = null, dit = -1;
  function avions() {
    return E.avions ??= [0, 1].map((k) => { const g = creerRafale(); g.name = 'patrouille'; Object.assign(g.userData, { noCull: true, noTile: true, noShadow: true }); const c = cone(); g.add(c); g.userData.cone = c; g.visible = false; ctx.scene.add(g); return g; });
  }
  // disque de vapeur autour des ailes, à la vitesse du son
  function cone() {
    const m = new THREE.Mesh(new THREE.ConeGeometry(5.6, 5, 32, 1, true).rotateX(-Math.PI / 2).translate(0, 1.6, 2.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; uniform float uT; void main() { float z = clamp((vP.z + 0.3) / 5.0, 0.0, 1.0), a = atan(vP.y - 1.6, vP.x); gl_FragColor = vec4(vec3(0.96), 0.5 * z * (1.0 - z) * 3.0 * (0.75 + 0.25 * sin(a * 9.0 + uT * 23.0))); }' }));
    m.visible = false; m.renderOrder = 6; return m;
  }
  function lancer(genre, sens = 1, ici = 0) {
    if (E.vol?.genre === 'fond') return; avions(); E.vol = { genre, sens, s: ici, bang: false, pose: genre === 'fond' ? (s, o) => poseFond(s, sens, o) : poseRonde };
    if (genre === 'ronde') notify?.('✈️ Deux Rafale de Bron font leur ronde au-dessus de Lyon : lève la tête !', 6000);
  }
  /** la réponse du Roi : ils arrivent de face, dans l'axe du regard (nord ou sud) */
  function repondre() { const d = camera.getWorldDirection(new THREE.Vector3()); lancer('fond', d.z > 0 ? 1 : -1); }
  function finir() { for (const g of E.avions ?? []) g.visible = false; son?.fin(); son = null; E.vol = null; }
  ctx.updatables.push((dt) => {
    const cache = ctx.ville || ctx.inHiFi || ctx.dansCoco;
    if (!E.vol && !cache && !ctx.tournageSansFete) { const s = rondeA(Date.now()); if (s != null && s < 40) { const n = Math.floor(Date.now() / JOUR); if (n !== dit) { dit = n; lancer('ronde', 1, s); } } }
    const V = E.vol; if (!V) return; if (cache) { finir(); return; }
    V.s += dt; V.pose(V.s, P); camera.getWorldPosition(oeil);
    if (V.genre === 'fond' ? V.s > 30 : V.s >= RONDE.duree) { finir(); return; }
    const fond = V.genre === 'fond';
    E.avions.forEach((g, k) => {
      // l'ailier : une largeur d'aile à droite, un peu derrière et dessous
      const c = Math.cos(P[3]), s = Math.sin(P[3]), l = k ? 15 : 0, ar = k ? 15 : 0, tr = Math.sin(V.s * 0.9 + k * 2) * 0.35;
      g.position.set(P[0] + c * l + s * ar, P[1] - (k ? 1.5 : 0) + tr, P[2] - s * l + c * ar); eul.set(P[5] ?? 0.05, P[3], P[4] + tr * 0.03); g.quaternion.setFromEuler(eul);
      const d = g.position.distanceTo(oeil); g.visible = d < 9000; g.userData.animer(dt, { occupe: !fond, alt: 300, vitesse: fond ? FOND.v : RONDE.v, gaz: fond ? 1 : 0.62, tangage: 0, d });
      const vap = g.userData.cone; vap.visible = fond && d < 2500; vap.material.uniforms.uT.value = V.s % 100;
    });
    // le son, avec son retard
    son ??= audio.survol(); const e = emission(V.pose, V.s, oeil.x, oeil.y, oeil.z);
    if (!e) { son.maj(0, 0, 1, 1, dt); return; }
    if (fond && !V.bang) { V.bang = true; audio.bang(Math.min(1, 420 / Math.max(200, e.d)) * (ctx.sousVoute ? 0.35 : 1)); ctx.scareBirds?.(oeil.x, oeil.z, 60); ctx.kick?.(0.012, 0.006); navigator.vibrate?.([40, 70, 40]); }
    V.pose(e.e - 0.05, Q); const v = (Math.hypot(Q[0] - oeil.x, Q[1] - oeil.y, Q[2] - oeil.z) - e.d) / 0.05; // vitesse d'approche
    droite.set(1, 0, 0).applyQuaternion(camera.quaternion); const pan = ((e.p[0] - oeil.x) * droite.x + (e.p[2] - oeil.z) * droite.z) / Math.max(1, e.d);
    son.maj(volumeSurvol(e.d, fond) * (ctx.sousVoute ? 0.25 : 1), pan * 0.8, Math.max(0.6, Math.min(1.5, 340 / Math.max(204, 340 - v))), Math.min(1, e.d / 5000), dt, fond ? 1 : 0.15);
  });
  ctx.patrouille = { repondre, ronde: () => lancer('ronde'), finir, get vol() { return E.vol; }, get avions() { return E.avions; } };
  return ctx.patrouille;
}
