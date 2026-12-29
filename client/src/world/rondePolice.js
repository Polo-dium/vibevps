// LA RONDE DE L'HÉLICOPTÈRE DE POLICE (29/12/2026) : posé à Bron portes ouvertes, il décolle, fait des boucles au-dessus
// de Lyon et rentre. Tout est calé sur Date.now() : la même ronde chez tous, sans réseau. Quand la police de quartier
// donne l'alerte (policeQuartier.js), il quitte sa route, tourne au-dessus de l'endroit et l'éclaire (chacun la sienne).
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { CAP, PLACES, Y as Y_BRON } from '../../../shared/bron.js';
import { creerHelicoPolice } from './helicoPolice.js';
import { creerPhare } from './phareAerien.js';
import { CYCLE, DEPART, FIN, piste } from './rondePoliceTrace.js';

export function createRondePolice(ctx, { camera, notify }) {
  const G = creerHelicoPolice(); G.name = 'helico-ronde'; G.rotation.order = 'YXZ'; Object.assign(G.userData, { noCull: true, noTile: true }); ctx.scene.add(G); const phare = creerPhare(ctx, { nom: 'phare-ronde' });
  const base = [PLACES['police-ronde'][0], Y_BRON, PLACES['police-ronde'][1]], sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0, P = new THREE.Vector3(), V = new THREE.Vector3(), but = new THREE.Vector3(), a = [0, 0, 0], b = [0, 0, 0], oeil = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3(), dir = new THREE.Vector3(0, -1, 0), droite = new THREE.Vector3();
  let pret = false, cap = CAP.est, roulis = 0, tang = 0, son = null, mission = null, dit = 0, vire = 0, force = null, sirene = 0, tS = 0;
  const alerte = () => { const q = ctx.policeQuartier; if (q?.scene && !q.scene.fin) return { x: q.scene.lieu.x, z: q.scene.lieu.z, k: `s${q.scene.i}` }; const l = q?.alerte; return l && Date.now() < l.fin ? { x: l.x, z: l.z, k: `a${l.x}|${l.z}` } : null; };
  function finir() { G.visible = false; phare.couper(); son?.fin(); son = null; pret = false; }
  ctx.updatables.push((dt) => {
    if (ctx.ville || ctx.inHiFi || ctx.dansCoco || ctx.tournageSansFete) { if (pret) finir(); return; } G.visible = true; dt = Math.min(dt, 0.1);
    const t = force ?? (Date.now() / 1000) % CYCLE; if (force != null) force += dt; piste(t, base, a); piste(t + 0.5, base, b); const enVol = t > DEPART && t < FIN, enVille = enVol && Math.hypot(a[0], a[2]) < 3200, nuit = ctx.env?.night ?? 0;
    // une alerte, et il est là-haut : il y va. Au bout de 75 s, ou l'alerte passée, il reprend sa route
    const l = enVille ? alerte() : null; if (l && l.k !== mission?.k && Math.hypot(l.x - P.x, l.z - P.z) < 3500) { mission = { ...l, t: 0 }; if (Date.now() - dit > 60000) { dit = Date.now(); notify?.(EN ? '🚁 The police helicopter is on its way.' : '🚁 L’hélicoptère de police est prévenu : il arrive.', 5000); } }
    if (mission && ((mission.t += dt) > 75 || !enVol)) mission = mission.t < 1e8 ? { k: mission.k, t: 1e9 } : mission; const M = mission?.t < 100 ? mission : null; if (!l && mission && !M && mission.t > 1e8) mission = null;
    if (M) { vire += dt * 0.2; but.set(M.x + Math.cos(vire) * 52, sol(M.x, M.z) + 82, M.z + Math.sin(vire) * 52); } else but.fromArray(a);
    if (!pret || (!M && P.distanceTo(but) > 6000)) { pret = true; P.fromArray(a); V.set(0, 0, 0); cap = CAP.est; }
    if (!enVol) { P.copy(but); V.set(0, 0, 0); } else { // il rattrape son point à 62 m/s au plus : pas de saut quand il quitte sa route ou la reprend
      o.copy(but).sub(P); if (M) o.multiplyScalar(0.55); else o.multiplyScalar(0.8).add(d.set((b[0] - a[0]) * 2, (b[1] - a[1]) * 2, (b[2] - a[2]) * 2)); o.clampLength(0, 66); d.copy(o).sub(V).multiplyScalar(Math.min(1, dt * 1.1)); const acc = (d.x * Math.cos(cap) - d.z * Math.sin(cap)) / Math.max(dt, 1e-3), av = (-d.x * Math.sin(cap) - d.z * Math.cos(cap)) / Math.max(dt, 1e-3);
      V.add(d); P.addScaledVector(V, dt); P.y = Math.max(P.y, enVille ? sol(P.x, P.z) + 45 : Y_BRON); const k = Math.min(1, dt * 1.6), v = Math.hypot(V.x, V.z);
      const vise = M ? Math.atan2(P.x - M.x, P.z - M.z) : v > 4 ? Math.atan2(-V.x, -V.z) : cap; let e = vise - cap; e = Math.atan2(Math.sin(e), Math.cos(e)); cap += Math.max(-0.7 * dt, Math.min(0.7 * dt, e * dt * 1.4));
      roulis += (Math.max(-0.45, Math.min(0.45, -acc * 0.08 - (M ? 0 : e * 0.5))) - roulis) * k; tang += (Math.max(-0.3, Math.min(0.25, -v * 0.0016 - av * 0.05)) - tang) * k;
    }
    if (!enVol) { cap = CAP.est; roulis += -roulis * Math.min(1, dt * 3); tang += -tang * Math.min(1, dt * 3); }
    G.position.copy(P); G.rotation.set(tang, cap, roulis); camera.getWorldPosition(oeil); const dist = P.distanceTo(oeil), rotor = t > DEPART - 14 && t < FIN + 3 ? 1 : 0;
    G.visible = dist < 5000; G.userData.gyro = !!M; if (G.visible) G.userData.animer(dt, { rotor, d: dist, occupe: rotor > 0, nuit });
    // le phare : sur l'endroit de l'alerte, sinon il balaie la rue devant lui
    const eclaire = enVille && nuit > 0.25 && dist < 1600; if (M) d.set(M.x + Math.sin(M.t * 0.9) * 7, sol(M.x, M.z), M.z + Math.cos(M.t * 0.7) * 7); else { const s = t * 0.35; d.set(P.x - Math.sin(cap) * 85 + Math.sin(s) * 55, 0, P.z - Math.cos(cap) * 85 + Math.cos(s * 1.3) * 55); d.y = sol(d.x, d.z); }
    if (eclaire || phare.k > 0.01) { G.userData.projecteur(o); d.sub(o).normalize(); dir.lerp(d, Math.min(1, dt * 3)).normalize(); phare.maj(dt, o, dir, eclaire, nuit); }
    if (M && dist < 700 && M.t < 16 && (tS -= dt) <= 0) { tS = 3.6; audio.siren(Math.min(1, 160 / Math.max(120, dist)) * 0.7, 3.6); }
    // son : volume, côté, étouffé au loin
    if (rotor && dist < 1500) { son ??= audio.rotorLoin(); droite.set(1, 0, 0).applyQuaternion(camera.quaternion); const k = Math.min(1, 26 / Math.max(26, dist)) ** 0.85 * (1 - dist / 1500); son.maj(k * (ctx.sousVoute ? 0.25 : 1) * (ctx.isDriving?.() ? 0.6 : 1), ((P.x - oeil.x) * droite.x + (P.z - oeil.z) * droite.z) / Math.max(1, dist) * 0.8, 1, dist / 1500); } else if (son) { son.fin(); son = null; }
  });
  return ctx.rondePolice = { groupe: G, phare, get mission() { return mission; }, aller(s) { force = s; pret = false; }, get t() { return force ?? (Date.now() / 1000) % CYCLE; } };
}
