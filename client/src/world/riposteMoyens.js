// LES MOYENS DE LA RIPOSTE (riposte.js) : voiture de la police municipale, fourgon des gendarmes, hélicoptère, chars
// Leclerc. Ils arrivent par les VRAIES rues (petit graphe des rues autour du joueur, guideGraph.js), jamais sous ses
// yeux. Voitures de l'atelier (carModels.js), hélicoptère de helicoPolice.js, chars de leclerc.js. Local.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { chance, degatsObus, PV, TIR } from '../../../shared/riposte.js';
import { carGeometry, carSpec, makeCarMaterial } from './carModels.js';
import { astar, buildGraph } from './guideGraph.js';
import { creerHelicoPolice } from './helicoPolice.js';
import { creerLeclerc, GABARIT } from './leclerc.js';
import { creerPhare } from './phareAerien.js';
import { roadPose } from './roadPose.js';
import { makeGlowSprite } from './utils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), UN = new THREE.Vector3(1, 1, 1);
const tourne = (x) => Math.atan2(Math.sin(x), Math.cos(x)), borne = (x, m) => Math.max(-m, Math.min(m, x));

export function createMoyens(ctx, T, { bas, joueur, coup, onTouche, tracer, souffle }) {
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  // --- par où arriver ---------------------------------------------------------------------------
  let G = null, Gx = 1e9, Gz = 0;
  function graphe(p) {
    if (G && Math.hypot(p.x - Gx, p.z - Gz) < 90) return G; Gx = p.x; Gz = p.z; const st = [0], xy = [], R = 330;
    for (const r of ctx.streetRoads ?? []) { if (r.m || r.t || (r.w ?? 0) < 5.5 || r.p.length < 4) continue; let pres = false; for (let i = 0; i < r.p.length && !pres; i += 2) pres = Math.abs(r.p[i] - p.x) < R && Math.abs(r.p[i + 1] - p.z) < R; if (pres) { xy.push(...r.p); st.push(xy.length); } }
    return (G = st.length > 1 ? buildGraph({ roads: { n: st.length - 1, st, xy, f: new Uint8Array(st.length) } }) : null);
  }
  /** un trajet de `min` à `max` mètres de rues qui s'arrête à `arret` m du joueur ; [] si rien ne convient */
  function trajet(p, min, max, arret, pris = []) {
    const g = graphe(p); if (!g) return null; const but = g.nearest(p.x, p.z); if (but < 0) return null; ctx.camera.getWorldDirection(a); let mieux = null, ms = 1e9;
    for (let essai = 0, i = Math.floor(Math.random() * g.N); essai < 400 && essai < g.N; essai++, i = (i + 7) % g.N) {
      const dx = g.xs[i] - p.x, dz = g.zs[i] - p.z, d = Math.hypot(dx, dz); if (d < min || d > max || pris.some((q) => Math.hypot(q.x - g.xs[i], q.z - g.zs[i]) < 12)) continue; const vu = (dx * a.x + dz * a.z) / d > 0.3; let s = Math.random() * 40; if (vu) s += 60; if (s < ms) { ms = s; mieux = i; }
    }
    if (mieux == null) return null; const r = astar(g, mieux, but); if (!r || r.length < 2) return null; return couper(r, p, arret);
  }
  /** le tracé jusqu'au premier point à moins de `arret` mètres du joueur (il s'arrête devant lui, il ne le dépasse pas) */
  function couper(r, p, arret) {
    const L = [r[0]], cum = [0]; for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [bx, bz] = r[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 4)); for (let k = 1; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (Math.hypot(x - p.x, z - p.z) < arret) return L.length > 1 ? { L, cum, fin: cum.at(-1) } : null; L.push([x, z]); cum.push(cum.at(-1) + l / n); } }
    return L.length > 1 ? { L, cum, fin: cum.at(-1) } : null;
  }
  const surTrajet = (R, s, out) => { s = Math.max(0, Math.min(R.fin, s)); let i = 1; while (i < R.cum.length - 1 && R.cum[i] < s) i++; const k = (s - R.cum[i - 1]) / (R.cum[i] - R.cum[i - 1] || 1), A = R.L[i - 1], B = R.L[i]; out[0] = A[0] + (B[0] - A[0]) * k; out[1] = A[1] + (B[1] - A[1]) * k; return out; };
  const p0 = [0, 0], p1 = [0, 0];
  /** avance `o` { R, s, x, y, z, cap, pitch, roll, v } sur son trajet ; vrai = arrivé */
  function rouler(o, dt, vmax, hl, hw) {
    const reste = o.R.fin - o.s; o.v += borne(Math.min(vmax, Math.sqrt(Math.max(0, 2 * 5 * reste)) + 0.3) * (1 - 0.55 * Math.min(1, Math.abs(o.braque ?? 0) * 1.6)) - o.v, 9 * dt); o.s = Math.min(o.R.fin, o.s + o.v * dt); surTrajet(o.R, o.s - 1.4, p0); surTrajet(o.R, o.s + 3.2, p1);
    const cap = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.3 ? Math.atan2(p0[0] - p1[0], p0[1] - p1[1]) : o.cap, e = tourne(cap - o.cap); o.braque = e; o.cap = tourne(o.cap + borne(e * Math.min(1, dt * 5), 2.2 * dt)); surTrajet(o.R, o.s, p0); const k = Math.min(1, dt * 6); o.x += (p0[0] - o.x) * k; o.z += (p0[1] - o.z) * k; assise(o, hl, hw, dt); return reste < 0.5;
  }
  const pose = {}; function assise(o, hl, hw, dt = 1) { ctx.solY = -1e9; roadPose(H, o.x, o.z, o.cap, pose, hl, hw); ctx.solY = undefined; const k = Math.min(1, dt * 9); o.y = dt === 1 ? pose.y : o.y + (pose.y - o.y) * k; o.pitch = (o.pitch ?? 0) + (pose.pitch - (o.pitch ?? 0)) * k; o.roll = (o.roll ?? 0) + (pose.roll - (o.roll ?? 0)) * k; }
  const boite = (o, hl, hw, haut) => { const s = Math.abs(Math.sin(o.cap)), k = Math.abs(Math.cos(o.cap)), ex = s * hl + k * hw, ez = k * hl + s * hw; return { minX: o.x - ex, maxX: o.x + ex, minY: o.y, maxY: o.y + haut, minZ: o.z - ez, maxZ: o.z + ez, obb: [o.x, o.z, o.cap, hl, hw], car: true }; };

  // --- voitures ---------------------------------------------------------------------------------
  let textes = {}; const ecrit = (t, fond, encre) => (textes[t] ??= (() => { const v = document.createElement('canvas'); v.width = 512; v.height = 96; const g = v.getContext('2d'); g.fillStyle = fond; g.fillRect(0, 0, 512, 96); g.fillStyle = encre; g.font = '900 72px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 51, 490); const x = new THREE.CanvasTexture(v); x.colorSpace = THREE.SRGBColorSpace; return x; })());
  const ROBE = { police: ['berline', 0xf0f3f8, 'POLICE', '#1d3f9a', '#ffffff'], gendarme: ['utilitaire', 0x1c2f63, 'GENDARMERIE', '#1c2f63', '#ffffff'] };
  const voitures = [];
  function voiture(genre, p) {
    const R = trajet(p, 75, 190, 15, voitures.map((v) => v.o)); if (!R) return null; const [type, teinte, mot, fond, encre] = ROBE[genre], S = carSpec(type), g = new THREE.Group(); g.name = `riposte-voiture-${genre}`; g.rotation.order = 'YXZ'; Object.assign(g.userData, { noCull: true, noTile: true });
    const m = new THREE.InstancedMesh(carGeometry(type, bas ? 1 : 0), makeCarMaterial({ lights: 'global' }), 1); m.setMatrixAt(0, _m.identity()); m.setColorAt(0, new THREE.Color(teinte)); m.frustumCulled = false; m.castShadow = true; m.userData.noCull = true; g.add(m);
    const toit = S.roof[2], zt = (S.roof[0] + S.roof[1]) / 2, noir = new THREE.MeshLambertMaterial({ color: 0x15181f }), rampe = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.24), noir); rampe.position.set(0, toit + 0.05, zt - 0.15); g.add(rampe);
    const mat = new THREE.MeshLambertMaterial({ map: ecrit(mot, fond, encre), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), haut = genre === 'police' ? 0.2 : 0.26, y = genre === 'police' ? S.belt - 0.2 : S.belt + 0.14, l = haut * (512 / 96); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(l, haut), mat); q.position.set(s * (S.W / 2 + (genre === 'police' ? 0.012 : 0.004)), y, genre === 'police' ? 0.1 : 1.22); q.rotation.y = s * Math.PI / 2; g.add(q); }
    const gyro = [-1, 1].map((s) => { const x = makeGlowSprite(0x3a72ff, 1.9, 0); x.position.set(s * 0.36, toit + 0.12, zt - 0.15); x.userData.noShadow = true; g.add(x); return x; }); ctx.scene.add(g);
    const o = { R, s: 0, v: 9, x: R.L[0][0], z: R.L[0][1], y: 0, cap: Math.atan2(R.L[0][0] - R.L[1][0], R.L[0][1] - R.L[1][1]) }; assise(o, S.L * 0.3, 0.78); const V = { genre, g, o, S, gyro, t: 0, arrivee: false, box: null, sirene: 0 }; voitures.push(V); return V;
  }
  /** les portières, d'où descendent ses occupants */
  const portieres = (V) => [[-1, -0.3], [1, -0.3], [-1, 0.8], [1, 0.8], [0, 1.6]].map(([s, dz]) => { const L = V.S, x = s * (L.W / 2 + 0.55), z = dz * (s ? 1 : L.L / 2 / 1.6 + 0.4), C = Math.cos(V.o.cap), n = Math.sin(V.o.cap); return [V.o.x + x * C + z * n, V.o.z - x * n + z * C]; });
  function ticVoitures(dt, p, actif) {
    for (let i = voitures.length - 1; i >= 0; i--) {
      const V = voitures[i], o = V.o; V.t += dt; if (!V.arrivee) { if (rouler(o, dt, 17, V.S.L * 0.3, 0.78) || V.t > 26) { V.arrivee = true; V.box = boite(o, V.S.L / 2, V.S.W / 2, V.S.roof[2]); ctx.colliders.push(V.box); T.oublier(); V.descend?.(V); } }
      V.g.position.set(o.x, o.y, o.z); V.g.rotation.set(o.pitch, o.cap, o.roll); const d = Math.hypot(o.x - p.x, o.z - p.z), f = V.t * 2.3 % 1; V.gyro[0].material.opacity = actif && (f < 0.12 || (f > 0.2 && f < 0.32)) ? 0.95 : 0; V.gyro[1].material.opacity = actif && (f > 0.5 && (f < 0.62 || (f > 0.7 && f < 0.82))) ? 0.95 : 0;
      if (actif && !V.arrivee && V.t > V.sirene && d < 160) { V.sirene = V.t + 3.4; audio.siren?.(Math.max(0.06, (1 - d / 160) * 0.75), 3.4); }
      if (!actif) { ctx.camera.getWorldDirection(a); const vu = ((o.x - p.x) * a.x + (o.z - p.z) * a.z) / (d || 1) > 0.25; if (d > 130 || (!vu && d > 25)) { if (V.box) ctx.colliders.remove?.(V.box); ctx.scene.remove(V.g); voitures.splice(i, 1); T.oublier(); } }
    }
  }

  // --- l'hélicoptère ----------------------------------------------------------------------------
  let helico = null; const cibleTir = (r, nom, onHit, o) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial()); m.visible = false; m.name = nom; m.userData.onHit = onHit; m.userData.noCull = true; ctx.scene.add(m); ctx.shootables.push(m); m.userData.suivre = (x, y, z) => { m.position.set(x, y, z); m.updateMatrix(); m.updateMatrixWorld(true); }; m.userData.oter = () => { const i = ctx.shootables.indexOf(m); if (i >= 0) ctx.shootables.splice(i, 1); ctx.scene.remove(m); }; o?.push(m); return m; };
  function appelerHelico(p) {
    if (helico) return; const A = Math.random() * Math.PI * 2, g = creerHelicoPolice(); g.name = 'riposte-helico'; g.rotation.order = 'YXZ'; Object.assign(g.userData, { noCull: true, noTile: true, gyro: true }); ctx.scene.add(g);
    const E = helico = { g, P: new THREE.Vector3(p.x + Math.cos(A) * 520, H(p.x, p.z) + 130, p.z + Math.sin(A) * 520), V: new THREE.Vector3(), cap: 0, t: 0, a: A, pv: PV.helico, son: null, phare: creerPhare(ctx, { nom: 'riposte-phare' }), dir: new THREE.Vector3(0, -1, 0), pause: 4, balles: 0, cad: 0, part: false, roulis: 0, tang: 0 };
    E.zone = cibleTir(2.6, 'riposte-cible-helico', (hit) => { if (E.part) return; E.pv -= onTouche('helico', hit); if (E.pv <= 0) { E.part = true; E.fume = true; onTouche('helico', hit, true); } });
  }
  function ticHelico(dt, joueurP, actif, vu, niveau, vus) {
    const E = helico; if (!E) return; const p = vu ? joueurP : vus; /* perdu de vue : il fouille là où il t'a vu */ if (!actif) E.part = true; E.t += dt; E.a += dt * 0.24; const y = H(p.x, p.z), O = ctx.camera.position; if (E.part) c.set(E.P.x + E.V.x * 4 + 30, y + 190, E.P.z + E.V.z * 4 + 10); else c.set(p.x + Math.cos(E.a) * 40, Math.max(y + 34, H(E.P.x, E.P.z) + 30), p.z + Math.sin(E.a) * 40);
    b.copy(c).sub(E.P).multiplyScalar(0.55).clampLength(0, 52).sub(E.V).multiplyScalar(Math.min(1, dt * 1.2)); E.V.add(b); E.P.addScaledVector(E.V, dt); const v = Math.hypot(E.V.x, E.V.z), dist = E.P.distanceTo(O), k = Math.min(1, dt * 1.8), vise = E.part || dist > 150 ? Math.atan2(-E.V.x, -E.V.z) : Math.atan2(E.P.x - p.x, E.P.z - p.z) + 0.9, e = tourne(vise - E.cap); // (de flanc : le tireur est à la porte)
    E.cap = tourne(E.cap + borne(e * dt * 1.6, 0.9 * dt)); E.roulis += (borne(-e * 0.4, 0.3) - E.roulis) * k; E.tang += (borne(-v * 0.004, 0.2) - E.tang) * k; if (E.fume) E.cap += dt * 0.7; E.g.position.copy(E.P); E.g.rotation.set(E.tang, E.cap, E.roulis); const nuit = ctx.env?.night ?? 0; E.g.userData.animer(dt, { rotor: 1, d: dist, occupe: true, nuit }); E.zone.userData.suivre(E.P.x, E.P.y + 2, E.P.z);
    // le phare suit celui qu'il cherche, en retard
    E.g.userData.projecteur(a); b.set(p.x - a.x, p.y + 0.4 - a.y, p.z - a.z).normalize(); if (!vu) { b.x += Math.sin(E.t * 0.8) * 0.3; b.z += Math.cos(E.t * 0.63) * 0.3; b.normalize(); } E.dir.lerp(b, Math.min(1, dt * 2.2)).normalize(); E.phare.maj(dt, a, E.dir, !E.part && dist < 260, nuit);
    E.son ??= audio.rotorLoin?.(); if (E.son) { b.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion); E.son.maj(Math.min(1, 26 / Math.max(26, dist)) ** 0.85 * Math.max(0, 1 - dist / 1200) * (ctx.sousVoute ? 0.25 : 1), ((E.P.x - O.x) * b.x + (E.P.z - O.z) * b.z) / Math.max(1, dist) * 0.8, 1, Math.min(1, dist / 1200)); }
    // le tireur
    if (!E.part && dist < 95 && vu && !ctx.auTapis) { if ((E.pause -= dt) <= 0) { if (E.balles <= 0) E.balles = TIR.bord.rafale[0] + Math.floor(Math.random() * 4); if ((E.cad -= dt) <= 0) { E.cad = TIR.bord.cadence; a.set(1.35, 1.7, -0.6).applyEuler(E.g.rotation).add(E.P); const ok = Math.random() < chance('bord', dist, joueur()); tracer(a.toArray(), ok ? [p.x, p.y + 1.1, p.z] : [p.x + (Math.random() - 0.5) * 5, p.y + 0.1, p.z + (Math.random() - 0.5) * 5]); audio.shotOf?.('ak', Math.max(0.08, 1 - dist / 140) * 0.7); if (ok) coup(TIR.bord.dmg, 'helico', false, E.P); if (--E.balles <= 0) E.pause = 2.6 - niveau * 0.15 + Math.random() * 1.6; } } }
    if (E.fume && Math.random() < dt * 14) ctx.fumeeLegere?.(E.P.x, E.P.y + 2.6, E.P.z);
    if (E.part && (dist > 420 || E.t > 400)) { E.son?.fin(); E.phare.couper(); for (const o of E.phare.objets) ctx.scene.remove(o); E.zone.userData.oter(); ctx.scene.remove(E.g); helico = null; }
  }

  // --- les chars --------------------------------------------------------------------------------
  const chars = [];
  function appelerChar(p) {
    const R = trajet(p, 90, 260, 30 + chars.length * 8, chars.map((k) => k.o)); if (!R) return false; const g = creerLeclerc(); g.name = 'riposte-char'; g.rotation.order = 'YXZ'; Object.assign(g.userData, { noCull: true, noTile: true }); ctx.scene.add(g);
    const o = { R, s: 0, v: 4, x: R.L[0][0], z: R.L[0][1], y: 0, cap: Math.atan2(R.L[0][0] - R.L[1][0], R.L[0][1] - R.L[1][1]) }; assise(o, 2.2, 1.3); const C = { g, o, t: 0, pv: PV.char, charge: 5, lock: 0, but: new THREE.Vector3(), box: null, tB: 0, mort: 0, tR: 4 };
    C.zone = cibleTir(2.2, 'riposte-cible-char', (hit) => { if (C.mort) return; const d = onTouche('char', hit); toucherChar(C, d > 60 ? d : d * 0.05); }); chars.push(C); return true;
  }
  function toucherChar(C, d) { if (C.mort || d <= 0) return; C.pv -= d; if (C.pv <= 0) { C.mort = 0.01; onTouche('char', null, true); ctx.fumeeLegere?.(C.o.x, C.o.y + 2.2, C.o.z); } }
  const obus = [], tombes = [];
  function ticChars(dt, p, actif, voit) {
    for (let i = chars.length - 1; i >= 0; i--) {
      const C = chars[i], o = C.o, U = C.g.userData, dist = Math.hypot(o.x - p.x, o.z - p.z), cap0 = o.cap, s0 = o.s; C.t += dt; if (C.mort) C.mort += dt;
      if (!C.mort && actif) { // il se rapproche tant qu'il est loin, par les rues
        const arr = rouler(o, dt, dist < 26 ? 0.1 : 8.5, 2.2, 1.3); if ((C.tR -= dt) < 0 && (arr || C.t > 60) && dist > 48) { C.tR = 5; const g = graphe(p), n = g?.nearest(o.x, o.z) ?? -1, m = g?.nearest(p.x, p.z) ?? -1; if (n >= 0 && m >= 0 && n !== m) { const r = astar(g, n, m); if (r?.length > 1) { const Rn = couper([[o.x, o.z], ...r], p, 28); if (Rn && Rn.fin > 6) Object.assign(o, { R: Rn, s: 0 }); } } }
      } else o.v = 0;
      const av = o.s >= s0 ? o.s - s0 : 0, w = tourne(o.cap - cap0) * 1.3; U.avancer(av - w, av + w); C.g.position.set(o.x, o.y, o.z); C.g.rotation.set(o.pitch, o.cap, o.roll); C.zone.userData.suivre(o.x, o.y + 1.5, o.z);
      if ((C.tB -= dt) < 0 && (av > 0.001 || !C.box)) { C.tB = 0.2; if (C.box) ctx.colliders.remove?.(C.box); ctx.colliders.push(C.box = boite(o, GABARIT.L, GABARIT.W, GABARIT.H)); }
      if (!C.mort && actif && !ctx.auTapis) { // la tourelle te suit ; verrouillé, il annonce le coup, puis tire LÀ OÙ TU ÉTAIS
        const but = C.lock ? C.but : a.set(p.x, p.y + 0.9, p.z), rel = tourne(Math.atan2(o.x - but.x, o.z - but.z) - o.cap - U.tourelle); U.tourelle = tourne(U.tourelle + borne(rel, 0.75 * dt)); const el = Math.atan2(but.y - o.y - 1.9, Math.max(6, dist)); U.elevation += borne(Math.max(-0.15, Math.min(0.36, el)) - U.elevation, 0.4 * dt); C.charge -= dt;
        if (!C.lock && C.charge <= 0 && Math.abs(rel) < 0.05 && dist < 130 && (C.vu = voit(o.x, o.y + 2, o.z, p))) { C.lock = 1.5; const J = joueur(); C.but.set(p.x + J.vx * 0.35, p.y + 0.5, p.z + J.vz * 0.35); audio.bipVerrou?.(1); }
        else if (C.lock) { const l0 = C.lock; C.lock = Math.max(0, C.lock - dt); if (Math.floor(l0 * 3) !== Math.floor(C.lock * 3)) audio.bipVerrou?.(C.lock < 0.5 ? 3 : 2); if (!C.lock) tirer(C, dist); }
      } else if (C.mort) U.elevation += (-0.12 - U.elevation) * Math.min(1, dt * 2);
      U.animer(dt, Math.hypot(ctx.camera.position.x - o.x, ctx.camera.position.z - o.z)); if (C.mort && Math.random() < dt * 5 && dist < 120) ctx.fumeeLegere?.(o.x, o.y + 2.3, o.z);
      if (!actif || C.mort > 45) { ctx.camera.getWorldDirection(a); const vu = ((o.x - p.x) * a.x + (o.z - p.z) * a.z) / (dist || 1) > 0.2; if (dist > 160 || (!vu && dist > 30)) { if (C.box) ctx.colliders.remove?.(C.box); C.zone.userData.oter(); ctx.scene.remove(C.g); chars.splice(i, 1); } }
    }
    for (let i = obus.length - 1; i >= 0; i--) if ((obus[i].t -= dt) <= 0) { const [O] = obus.splice(i, 1); tombes.push([O.p, performance.now()]); if (tombes.length > 4) tombes.shift(); const d = O.p.distanceTo(a.set(p.x, p.y + 0.8, p.z)), D = degatsObus(d); if (D) { coup(D, 'char', true, O.p); ctx.kick?.(0.05, (Math.random() - 0.5) * 0.08); } souffle(O.p, 6, 160, false); }
  }
  function tirer(C, dist) {
    const U = C.g.userData; C.charge = 6.5 + Math.random() * 2.5; C.g.updateMatrixWorld(true); U.bouche(a, b); c.copy(C.but).sub(a); const L0 = c.length(); c.normalize(); if (c.dot(b) < 0.9) c.copy(b); const L = Math.min(L0 + 6, ctx.worldHit?.(a.clone().addScaledVector(c, 1), c, L0 + 6) ?? L0) ; U.recul(); const fin = a.clone().addScaledVector(c, Math.max(4, L)); if (L > L0) fin.copy(C.but);
    if (ctx.obusDesAutres) ctx.obusDesAutres(a.toArray(), fin.toArray()); else audio.tirChar?.(1); ctx.eclairChar?.(a, c); obus.push({ p: fin, t: a.distanceTo(fin) / 420 + 0.02 }); if (dist < 60) navigator.vibrate?.([50, 20, 30]);
  }

  return {
    voiture, portieres, appelerHelico, appelerChar, voitures, chars, get helico() { return helico; }, graphe, trajet,
    tic(dt, p, { actif, vu, vus, niveau, voit }) { ticVoitures(dt, p, actif); ticHelico(dt, p, actif && niveau >= 4, vu, niveau, vus); ticChars(dt, p, actif && niveau >= 5, voit); },
    /** cette explosion est-elle celle d'un obus qu'ils m'envoient ? */
    vientDe: (q) => obus.some((o) => o.p.distanceTo(q) < 9) || tombes.some(([o, t]) => performance.now() - t < 700 && o.distanceTo(q) < 9),
    /** une explosion à moi : les chars encaissent */
    souffler(q, r, dmg) { for (const C of chars) { const d = Math.hypot(C.o.x - q.x, C.o.y + 1 - q.y, C.o.z - q.z); if (d < r + 2) toucherChar(C, dmg); } if (helico && helico.P.distanceTo(q) < r + 3) helico.zone.userData.onHit({ dmg: dmg * 2 }); },
  };
}
