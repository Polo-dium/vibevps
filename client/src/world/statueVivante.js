// LA STATUE VIVANTE (28/12/2026, idée de Polo) : Fernand, un comédien peint en bronze des pieds au tricorne, sur
// sa caisse, face au Roi. On lui donne une pièce (E, autant qu'on veut) : il s'anime par crans, comme un
// automate, puis de plus en plus fou, et quand le chapeau est plein : « C'est bon, je peux aller m'acheter une
// quille de rouge, ciao ! » — il attrape chapeau et sous et file en courant. Il revient un moment après.
// Corps : le garde royal de Polo ; le bronze est un maquillage posé par le shader, les yeux restent ceux d'un
// homme. Répliques enregistrées : shared/artistes-textes.js. Rien n'est chargé avant qu'on approche.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { avatarsEnabled, buildAvatar, garderVisage } from './avatars.js';
import { relever } from './variantes.js';
import { visageDe } from './visages.js';
import { codeEmote } from '../../../shared/emotes.js';
import { ARTISTES } from '../../../shared/artistes-textes.js';
import { lancerPiece } from './musiciens.js';
import { rainAmount } from './weather.js';
import { touchesXZ } from '../player/colShape.js';

const NB = ARTISTES.piece.length, ABSENCE = 75, V = (x, y, z) => new THREE.Vector3(x, y, z), H = 0.44; // hauteur de la caisse
const sm = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
// POSES : poignet [x, y, z], doigts, auriculaire → index (−z devant, +x à sa droite) ; tête [lacet, tangage] ; buste
const HANCHE = [-0.3, 1.06, -0.05, 0.75, -0.35, -0.55, 0.1, 0.85, -0.4];
const POSES = {
  roi: { r: [0.36, 1.5, -0.44, 0.25, 0.12, -1, -1, 0, -0.25], l: HANCHE, tete: [-0.25, 0.06], buste: 0 }, // le bras tendu vers l'horizon
  coeur: { r: [0.1, 1.34, -0.29, -0.95, 0.12, 0.05, 0.1, 1, 0], l: HANCHE, tete: [0, -0.35], buste: 0.32 },
  leve: { r: [0.36, 1.98, -0.06, 0.05, 1, 0, -1, 0.05, 0], l: HANCHE, tete: [0.1, 0.12], buste: 0 },
  profil: { r: [0.24, 1.6, -0.3, -0.65, 0.4, -0.35, 0.2, 0.9, 0.4], l: HANCHE, tete: [0, 0.2], buste: -0.06 },
  toupie: { r: [0.7, 1.52, -0.02, 1, 0.1, 0, 0, 0, -1], l: [-0.7, 1.52, -0.02, -1, 0.1, 0, 0, 0, -1], tete: [0, 0.1], buste: 0 },
  compte: { r: [0.13, 1.16, -0.4, -0.5, -0.7, -0.4, -0.3, 0.3, -0.9], l: [-0.13, 1.1, -0.38, 0.9, -0.1, -0.3, 0, 0.1, -1], tete: [0, -0.55], buste: 0.3 },
};
const mele = (a, b, k) => ({ r: a.r.map((v, i) => v + (b.r[i] - v) * k), l: a.l.map((v, i) => v + (b.l[i] - v) * k), tete: a.tete.map((v, i) => v + (b.tete[i] - v) * k), buste: a.buste + (b.buste - a.buste) * k });

// MAQUILLAGE DE BRONZE : la lumière de la texture d'origine devient un métal patiné, vert dans les creux
export function bronzer(h, C) {
  h.model.traverse((o) => { if (!o.isMesh || o.name === 'barbe') return; for (const m of [].concat(o.material)) {
    const prev = m.onBeforeCompile, cle = m.customProgramCacheKey?.bind(m), uT = { value: C.Mi };
    if ('metalness' in m) { m.metalness = 0.55; m.roughness = 0.42; m.metalnessMap = null; m.roughnessMap = null; }
    m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.uTeteM = uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTeteM; varying vec3 vBz; varying vec3 vBn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBz = (uTeteM * vec4(position, 1.0)).xyz;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvBn = normalize(transformedNormal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vBz; varying vec3 vBn; float bzh(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0973)); p += dot(p, p.yzx + 33.3); return fract((p.x + p.y) * p.z); }
        float bzn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(bzh(i), bzh(i + vec3(1, 0, 0)), f.x), mix(bzh(i + vec3(0, 1, 0)), bzh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(bzh(i + vec3(0, 0, 1)), bzh(i + vec3(1, 0, 1)), f.x), mix(bzh(i + vec3(0, 1, 1)), bzh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c0 = diffuseColor.rgb; float L = pow(clamp(dot(c0, vec3(0.45, 0.45, 0.1)), 0.0, 1.0), 0.42), n = bzn(vBz * 0.16) * 0.6 + bzn(vBz * 0.55) * 0.4;
          vec3 br = mix(vec3(0.075, 0.042, 0.02), vec3(0.33, 0.185, 0.076), smoothstep(0.1, 1.0, L)) * (0.84 + 0.32 * n);
          float vert = smoothstep(0.45, 0.85, bzn(vBz * vec3(0.55, 0.1, 0.55) + 4.0) * 0.6 + bzn(vBz * 1.3) * 0.4) * (1.0 - smoothstep(0.3, 0.7, L)) * 0.5; br = mix(br, vec3(0.075, 0.125, 0.09), vert);
          float oeil = (1.0 - smoothstep(0.75, 1.15, length(vec2((abs(vBz.x) - 3.15) / 1.35, (vBz.y - 6.95) / 0.52)))) * smoothstep(-5.0, -3.5, vBz.z);
          diffuseColor.rgb = mix(br, c0, oeil); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifndef STANDARD
        { vec3 bV = normalize(vViewPosition), bN = normalize(normal), bR = reflect(-bV, bN); float bF = 0.12 + 0.88 * pow(1.0 - max(dot(bN, bV), 0.0), 4.0); // (hors palier Élevé : le reflet du ciel et du soleil sur le métal)
          totalEmissiveRadiance += diffuseColor.rgb * (0.55 * smoothstep(-0.1, 0.9, bR.y)) * uCielBz + vec3(1.0, 0.8, 0.5) * bF * 0.12 * smoothstep(0.0, 0.8, bR.y) * uCielBz;
          #if NUM_DIR_LIGHTS > 0
            totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * pow(max(dot(bR, directionalLights[0].direction), 0.0), 26.0) * directionalLights[0].color * 0.16;
          #endif
        }
        #endif`).replace('#include <common>', '#include <common>\nuniform float uCielBz;'); s.uniforms.uCielBz = ciel; };
    m.customProgramCacheKey = () => `${cle ? cle() : ''}|bronze`; m.needsUpdate = true; } });
}
const ciel = { value: 1 };

function caisse() { // la caisse de scène, son écriteau, le chapeau aux pièces
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#4a3a2a'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 5; i++) { x.fillStyle = ['#57452f', '#4e3d2b', '#5c4932', '#524130', '#594731'][i]; x.fillRect(0, i * 52, 512, 50); x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, i * 52 + 50, 512, 2); } let r = 5; for (let i = 0; i < 420; i++) { r = (r * 48271) % 2147483647; x.fillStyle = `rgba(${r % 2 ? '20,12,6' : '150,120,84'},0.1)`; x.fillRect(r % 512, (r >> 9) % 260, 30 + (r % 90), 1.5); }
  x.fillStyle = '#e9dfc6'; x.fillRect(96, 62, 320, 146); x.strokeStyle = '#2b1d10'; x.lineWidth = 4; x.strokeRect(104, 70, 304, 130); x.fillStyle = '#2b1d10'; x.textAlign = 'center'; x.font = '700 44px Georgia, serif'; x.fillText('FERNAND', 256, 122); x.font = 'italic 25px Georgia, serif'; x.fillText('Une pièce, et il bouge.', 256, 158); x.font = '18px Georgia, serif'; x.fillText('Bronze garanti d’époque', 256, 187); x.fillStyle = '#6a5236'; x.fillRect(0, 262, 512, 250); for (let i = 1; i < 5; i++) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(i * 102, 262, 2, 250); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const b = new THREE.BoxGeometry(0.92, H, 0.8), uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, i >= 8 && i < 16 ? uv.getY(i) * 0.48 : 0.49 + uv.getY(i) * 0.51); const m = new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map: t })); m.position.y = H / 2; m.castShadow = true; g.add(m); return g;
}
function chapeau() {
  const g = new THREE.Group(), P = [[0.001, 0.005], [0.085, 0.005], [0.092, 0.02], [0.088, 0.17], [0.098, 0.185], [0.15, 0.178], [0.152, 0.184], [0.098, 0.192], [0.083, 0.18], [0.082, 0.03], [0.001, 0.03]].map(([a, b]) => new THREE.Vector2(a, b)), m = new THREE.MeshPhongMaterial({ color: 0x4a2b13, specular: 0x9a6a34, shininess: 38, side: THREE.DoubleSide }); g.add(new THREE.Mesh(new THREE.LatheGeometry(P, 26), m));
  const tas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.0025, 9), new THREE.MeshPhongMaterial({ color: 0xd9a63f, specular: 0xfff0c0, shininess: 80 }), 90), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 0.068 * Math.sqrt(((i * 7) % 30) / 30); e.set(Math.sin(i * 3) * 0.35, i, Math.cos(i * 5) * 0.35); tas.setMatrixAt(i, M.compose(V(Math.cos(a) * d, 0.034 + i * 0.0014, Math.sin(a) * d), q.setFromEuler(e), V(1, 1, 1))); } tas.count = 6; tas.name = 'sous'; g.add(tas); g.userData.sous = tas; return g;
}

/** `S` = { x, y, z, cap } : la place ; `dire(moment, groupe, rang)` : artistes.js */
export function poserStatue(ctx, S, { dire, parle = () => false } = {}) {
  const racine = new THREE.Group(); racine.name = 'statue-vivante'; racine.userData.noTile = racine.userData.noCull = true; racine.visible = false; ctx.scene.add(racine); const boite = caisse(); boite.position.set(S.x, S.y, S.z); boite.rotation.y = S.cap; racine.add(boite);
  const cs = Math.cos(S.cap), sn = Math.sin(S.cap), devant = (d) => V(S.x - sn * d, 0, S.z - cs * d), ch = chapeau(), poseCh = devant(1.0); poseCh.y = ctx.terrainHeight?.(poseCh.x, poseCh.z) ?? S.y; ch.position.copy(poseCh); racine.add(ch);
  let h = null, demande = false, visage = null, pieces = 0, attente = 0, seq = null, u = 0, pose = POSES.roi, etat = 'pose', absent = 0, dernier = -1e9, cran = 0, prevCran = 0, v = 0, cote = 1, crie = 0, base = null, present = true, tour = 0; const fwd = V(), ici = V(S.x, S.y + H, S.z);
  ctx.pois?.push({ id: 'statue-vivante', nom: 'Fernand, la statue vivante', emoji: '🗿', x: S.x, z: S.z });
  ctx.interactables?.push({ x: poseCh.x, y: poseCh.y + 0.25, z: poseCh.z, r: 2.7, label: 'E — Donner une pièce', when: () => racine.visible && h && etat === 'pose' && !parle(), action: donner });
  if (ctx.colliders) { const k = 0.44; ctx.colliders.push({ minX: S.x - 0.6, maxX: S.x + 0.6, minY: S.y, maxY: S.y + H, minZ: S.z - 0.6, maxZ: S.z + 0.6, obb: [S.x, S.z, S.cap, k, 0.42] }); }
  function donner() { audio.piece(); lancerPiece(ctx, ch.position); ch.userData.sous.count = Math.min(90, ch.userData.sous.count + 9); if (pieces + attente < NB) attente++; }
  // --- os penchés par rapport à la pose de repos relevée une fois
  const os = {}, q1 = new THREE.Quaternion(), qg = new THREE.Quaternion(), qp = new THREE.Quaternion(), ax = V();
  const tourner = (nom, x, y, z, a) => { const b = (os[nom] ??= h.bone(nom)); if (!b) return; b.parent.updateWorldMatrix(true, false); h.group.getWorldQuaternion(qg); ax.set(x, y, z).applyQuaternion(qg); q1.setFromAxisAngle(ax, a); b.getWorldQuaternion(qg).premultiply(q1); b.parent.getWorldQuaternion(qp).invert(); b.quaternion.copy(qp.multiply(qg)); };
  function figer(P) { // sans `animate` : pas un souffle
    for (const [b, q, p] of base) { b.quaternion.copy(q); b.position.copy(p); } if (P.buste) { tourner('Bip01_Spine', 1, 0, 0, -P.buste * 0.6); tourner('Bip01_Spine1', 1, 0, 0, -P.buste * 0.6); } tourner('Bip01_Head', 0, 1, 0, P.tete[0]); tourner('Bip01_Head', 1, 0, 0, P.tete[1]);
    h.group.updateMatrixWorld(true); for (const c of ['r', 'l']) { const m = P[c]; h.reachArm(c, m[0], m[1], m[2], [1, -0.35, 0.3]); h.orientHand(c, ...m.slice(3)); h.gripHand(c, 0.22); } h.group.userData.apres?.();
  }
  const cap = (a) => { h.group.rotation.set(0, S.cap + a, 0); };
  const marche = (k, n = 9) => { cran = Math.floor(k * n); if (cran !== prevCran && k > 0 && k < 1) { prevCran = cran; audio.cliquet(0.22 * proche()); } return sm(Math.floor(k * n) / n + Math.min(1, (k * n % 1) * 3) / n); }; // par crans
  const proche = () => Math.max(0, 1 - ctx.playerPos().distanceTo(ici) / 22);
  const vivre = (dt, o = {}) => { const d = h.group.userData; d.emote = o.emote ?? 0; d.posture = o.posture ?? null; d.mains = o.mains ?? null; h.animate(0, o.v ?? 0); };
  // --- ce qu'il fait pour chaque pièce : (temps, dt) → vrai quand c'est fini
  const aller = (P, t, T = 0.9) => figer(mele(pose, P, marche(t / T)));
  const SUITES = [
    (t) => { t < 1.1 ? aller(POSES.coeur, t, 1) : figer(mele(POSES.coeur, POSES.roi, marche((t - 1.6) / 0.9))); return t > 2.6; }, // il salue de la tête
    (t) => { if (t < 1.4) aller(POSES.leve, t, 1.2); else if (t < 3.4) { const w = Math.sin((t - 1.4) * 9) * 0.35, P = { ...POSES.leve, r: [...POSES.leve.r] }; P.r[3] = w; P.r[0] += w * 0.12; figer(P); } else figer(mele(POSES.leve, POSES.roi, marche((t - 3.4) / 0.9))); return t > 4.4; },
    (t) => { const k = t < 2.8 ? marche(t / 1.3, 12) : 1 - marche((t - 2.8) / 1.2, 12); cap(-k * Math.PI / 2); figer(mele(POSES.roi, POSES.profil, k)); return t > 4.1; },
    (t, dt) => { const k = sm(t / 0.4) * sm((4 - t) / 0.4), b = Math.abs(Math.sin(t * 8.5)), c = 0.16 + 0.12 * b; cap(0.5 * Math.sin(t * 2.2)); vivre(dt, { posture: { bas: (c + 0.06) * k, recul: 0.05 * k, dos: 0.25, tete: -0.1, pieds: { l: [-0.17, 0.09 + 0.12 * k * Math.max(0, Math.sin(t * 8.5)), -0.02], r: [0.17, 0.09 + 0.12 * k * Math.max(0, -Math.sin(t * 8.5)), 0.05] }, genou: [0.4, 0.2, -1] }, mains: { r: [0.07, 1.16 + 0.1 * b, -0.4, -0.2, 0, -1, -1, 0, 0.1], l: [-0.07, 1.16 + 0.1 * b, -0.4, 0.2, 0, -1, 1, 0, 0.1] } }); return t > 4; }, // le cheval du Roi, au galop
    (t, dt) => { cap(0); vivre(dt, { emote: codeEmote('danse1') }); return t > 5.2; },
    (t, dt) => { const k = sm(t / 0.3) * sm((3.8 - t) / 0.4), w = t * 15; cap(0.15 * Math.sin(t * 5)); vivre(dt, { posture: { bas: 0.09 * k, recul: 0, dos: 0.12, tete: 0.5 * k, pieds: { l: [-0.12 - 0.09 * k * Math.sin(w), 0.09 + 0.14 * k * Math.max(0, Math.cos(w)), -0.05 * k * Math.cos(w)], r: [0.12 + 0.09 * k * Math.sin(w), 0.09 + 0.14 * k * Math.max(0, -Math.cos(w)), 0.05 * k * Math.cos(w)] }, genou: [0.5 * Math.sin(w), 0.2, -1] }, mains: { r: [0.42, 1.2 + 0.1 * Math.sin(w), -0.3, 0.6, 0.2, -0.7, -0.5, 0.4, -0.5], l: [-0.42, 1.2 - 0.1 * Math.sin(w), -0.3, -0.6, 0.2, -0.7, 0.5, 0.4, -0.5], prise: 0.2 } }); return t > 3.8; }, // des claquettes dont il s'étonne
    (t) => { const a = t < 1 ? 0 : Math.min(3.6, t - 1); tour = 3.1 * a * a * (1 - a / 5.4); const net = Math.round((3.1 * 3.6 * 3.6 * (1 - 3.6 / 5.4)) / 6.2832) * 6.2832, k = net / (3.1 * 3.6 * 3.6 * (1 - 3.6 / 5.4)); cap(tour * k); if (t < 1) figer(mele(POSES.roi, POSES.toupie, sm(t))); else { figer(t < 4.6 ? POSES.toupie : mele(POSES.toupie, POSES.roi, sm((t - 5.6) / 0.8))); const e = t > 4.6 ? 0.16 * Math.exp(-(t - 4.6) * 1.5) * Math.sin((t - 4.6) * 7) : 0; h.group.rotation.set(e, S.cap + tour * k, e * 0.7); } return t > 6.5; },
    (t) => { cap(0); const k = sm(t / 0.8); figer(mele(POSES.roi, POSES.compte, k)); if (t > 0.5) { h.group.updateMatrixWorld(true); const m = h.group.localToWorld(V(0, 1.0, -0.44)), d = sm((t - 0.5) / 0.5); ch.position.lerpVectors(poseCh, m, d); ch.position.y += 0.4 * d * (1 - d) * 4 * 0.3; } if (t > 1.3 && Math.floor(t * 5) !== cran) { cran = Math.floor(t * 5); audio.piece(0.16 * proche()); } return t > 3.4; },
  ];
  const mines = (m) => visage?.exprimer(m);
  function finir() { seq = null; pose = POSES.roi; h.group.userData.posture = h.group.userData.mains = null; h.group.userData.emote = 0; cap(0); mines('neutre'); if (pieces >= NB) { etat = 'annonce'; u = 0; mines('joie'); dire('depart', h.group, 0); } }
  const gene = (x, z, y) => { for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1.2) : ctx.colliders) if (b.maxY > y + 0.62 && b.minY < y + 1.5 && touchesXZ(b, x, z, 0.36)) return true; return Math.abs((ctx.terrainHeight?.(x, z) ?? 0) - y) > 0.75; };
  function fuir(dt) { // loin du donneur, en contournant ce qui dépasse
    const g = h.group, p = g.position, j = ctx.playerPos(), a0 = v === 0 ? Math.atan2(p.x - j.x, p.z - j.z) : g.rotation.y + Math.PI; v = Math.min(5.4, v + dt * 6); const pas = v * dt; let a = a0;
    for (const e of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, 2.1, -2.1, 3.1]) { const q = a0 + e * cote, X = Math.sin(q), Z = Math.cos(q); if (!gene(p.x + X * 0.8, p.z + Z * 0.8, p.y) && !gene(p.x + X * pas, p.z + Z * pas, p.y)) { a = q; if (e < 0) cote = -cote; p.x += X * pas; p.z += Z * pas; break; } }
    p.y += ((ctx.terrainHeight?.(p.x, p.z) ?? p.y) - p.y) * Math.min(1, dt * 12); g.userData.baseY = p.y; g.rotation.set(0, a + Math.PI, 0); vivre(dt, { v: v * 2.6 }); h.group.updateMatrixWorld(true); h.reachArm('l', -0.4, 1.12, -0.16, [1, -0.5, 0.5]); h.orientHand('l', 0.5, -0.5, -0.6, -0.4, 0.3, -0.8); ch.position.copy(g.localToWorld(V(-0.34, 1.0, -0.2))); ch.rotation.y = g.rotation.y;
  }
  async function installer() {
    demande = true; garderVisage('garde_royal'); try { const a = await buildAvatar('garde_royal'); const C = relever('garde_royal', a.model); bronzer(a, C); a.group.name = 'fernand'; a.group.userData.noTile = a.group.userData.noCull = true; racine.add(a.group); a.group.position.copy(ici); a.group.userData.baseY = ici.y; a.group.rotation.y = S.cap; a.animate(0, 0); await new Promise((r) => setTimeout(r, 60)); a.animate(0, 0); base = []; a.model.traverse((b) => { if (b.isBone) base.push([b, b.quaternion.clone(), b.position.clone()]); }); h = a;
      for (const m of a.hitMeshes) { m.userData.onHit = () => { if (etat === 'pose' && performance.now() - dernier > 2500) { dernier = performance.now(); mines('colere'); dire('tir', a.group); setTimeout(() => mines('neutre'), 3000); } }; ctx.shootables?.push(m); } visageDe(a.group).then((w) => { visage = w; w?.regarder(() => (etat === 'pose' && ctx.playerPos().distanceTo(ici) < 6 ? ctx.camera?.position : null)); }).catch(() => {}); figer(POSES.roi); } catch (e) { console.warn('Statue vivante indisponible :', e?.message ?? e); }
  }
  ctx.updatables?.push((dt0) => {
    const p = ctx.playerPos?.(); if (!p || !avatarsEnabled()) return; const dt = Math.min(0.1, dt0), d = Math.hypot(p.x - S.x, p.z - S.z, p.y - S.y);
    if (!demande && d < 70 && performance.now() > 9000) installer(); if (!h) return; ciel.value = 0.12 + 0.88 * (1 - Math.min(1, ctx.env?.night ?? 0));
    const sec = rainAmount() < 0.12, vu = () => { ctx.camera?.getWorldDirection(fwd); return d < 70 && (S.x - p.x) * fwd.x + (S.z - p.z) * fwd.z > 0; }; if (present !== sec && etat === 'pose' && !seq && (!vu() || d > 45)) present = sec;
    racine.visible = present && !ctx.inHiFi && (d < 140 || etat === 'fuite'); if (!racine.visible) return;
    if (etat === 'absent') { absent -= dt; if (absent <= 0 && (!vu() || d > 40)) { etat = 'pose'; pieces = attente = 0; ch.userData.sous.count = 6; ch.position.copy(poseCh); ch.rotation.y = 0; ch.visible = h.group.visible = true; h.group.position.copy(ici); h.group.userData.baseY = ici.y; pose = POSES.roi; cap(0); figer(POSES.roi); crie = 1; } return; }
    if (etat === 'fuite') { u += dt; fuir(dt); if (crie < 2 && u > 1.8 + crie * 3.2) dire('course', h.group, crie++); const e = h.group.position.distanceTo(p); ctx.camera?.getWorldDirection(fwd); const cache = (h.group.position.x - p.x) * fwd.x + (h.group.position.z - p.z) * fwd.z < 0; if (u > 5 && (e > 75 || (e > 25 && cache) || u > 40)) { etat = 'absent'; absent = ABSENCE; ch.visible = h.group.visible = false; crie = 0; } return; }
    if (etat === 'annonce') { u += dt; figer({ ...POSES.compte, tete: [0.15 * Math.sin(u * 3), 0.1], buste: 0 }); ch.position.copy(h.group.localToWorld(V(0, 1.02, -0.42))); if (u > 3.9) { const k = Math.min(1, (u - 3.9) / 0.5), b = devant(-1.3 * k), y = ctx.terrainHeight?.(b.x, b.z) ?? S.y; h.group.position.set(b.x, S.y + H + (y - S.y - H) * k + 1.4 * k * (1 - k), b.z); if (k >= 1) { etat = 'fuite'; u = v = 0; crie = 0; audio.stepAt?.(0.5, 0); } } return; }
    if (d > 60) return;
    if (!seq) { if (attente > 0) { attente--; seq = SUITES[pieces]; u = 0; prevCran = -1; const l = ARTISTES.piece[pieces]; mines(l[3]); dire('piece', h.group, pieces); pieces++; } else { if (d < 16) figer(pose); if (d < 7 && performance.now() - dernier > (crie === 1 ? 0 : 32000)) { dernier = performance.now(); dire(crie === 1 ? 'retour' : 'repos', h.group); crie = 0; } return; } }
    u += dt; if (seq(u, dt)) finir();
  });
  return { racine, get corps() { return h; }, get etat() { return { etat, pieces, attente, u, seq: !!seq, absent }; }, donner, S, POSES, figer, SUITES, chapeau: ch };
}
