// « coco.png » VU DE LA VILLE (23/12/2026) : l'accroche de la première mission.
//  1. une cabine téléphonique de Bellecour SONNE quand on passe à portée ;
//     on décroche, le Gardien (voix enregistrée) donne rendez-vous ;
//  2. derrière la salle d'arcade, une porte de service et deux boutons trop
//     éloignés pour une seule personne. À deux, ils entrent ensemble ; seul,
//     l'interphone propose d'attendre quelqu'un ou de prendre le Stagiaire.
// RÈGLE DE POLO : la folie reste DANS la salle. Ici tout est banal : du mobilier
// urbain, un ton administratif, aucun effet. Le local (cocoPng.js) n'est chargé
// qu'en entrant, et on ressort exactement devant la porte.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state, apiFetch } from '../state.js';
import { makeGlowSprite } from './utils.js';
import { ouvrirChoix, fermerChoix } from '../ui/choix.js';
import { TEXTES } from '../../../shared/coco-textes.js';
import { SONNERIE, sonne, volumeSonnerie, APPEL, APPEL_UTILE } from '../../../shared/coco-ville.js';

const CLE = 'lyon_coco_appel';
const lireCle = () => { try { return localStorage.getItem(CLE) === '1'; } catch { return false; } };

// pièces fusionnées en couleurs de sommets : une cabine = 1 appel (+ vitres)
function atelier() {
  const g = [];
  const poser = (geo, couleur, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const q = geo.index ? geo.toNonIndexed() : geo;
    if (rx || ry || rz) q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    q.translate(x, y, z); q.deleteAttribute('uv');
    const c = new THREE.Color(couleur), n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.push(q);
  };
  return { boite: (c, w, h, d, x, y, z, ...r) => poser(new THREE.BoxGeometry(w, h, d), c, x, y, z, ...r), tube: (c, r, h, x, y, z, ...q) => poser(new THREE.CylinderGeometry(r, r, h, 14), c, x, y, z, ...q), fin: () => mergeGeometries(g) };
}
function toile(w, h, peindre) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const police = (px, gras = 700) => `${gras} ${px}px "Helvetica Neue", Arial, sans-serif`;

export function createCocoVille(ctx, { net, ui, controls, camera, audio, remotes, renderer }) {
  const rep = ctx.arcadeRepere;
  if (!rep) return null;
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // la nuit, la lampe de la cabine et celle de la porte éclairent ce qu'elles
  // couvrent : la couleur des pièces s'ajoute (aucune vraie lumière)
  const uLampe = { value: 0 };
  mat.userData.shaderPatch = (sh) => {
    sh.uniforms.uLampe = uLampe;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uLampe;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor * uLampe;');
  };
  mat.onBeforeCompile = mat.userData.shaderPatch; mat.userData.shaderPatchKey = 'coco-ville'; mat.customProgramCacheKey = () => 'coco-ville';
  const halos = [];
  const nappe = toile(128, 128, (g) => { const d = g.createRadialGradient(64, 64, 4, 64, 64, 63); d.addColorStop(0, 'rgba(255,226,180,.9)'); d.addColorStop(0.45, 'rgba(255,205,140,.34)'); d.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
  function eclairer(parent, yLampe, z, r) {
    const s = makeGlowSprite(0xffe0b0, 1.5, 0); s.position.set(0, yLampe, z); parent.add(s); halos.push([s.material, 0.42]);
    const m = new THREE.MeshBasicMaterial({ map: nappe, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m); o.position.set(0, 0.07, z); o.userData.noShadow = true; parent.add(o); halos.push([m, 0.5]);
  }
  const mesh = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const lumieres = []; // [matériau, intensité jour, intensité nuit]
  const plaque = (t) => { const m = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0 }); lumieres.push([m, 0, 0.4]); return m; };
  const lampe = (couleur, jour, nuit) => { const m = new THREE.MeshLambertMaterial({ color: couleur, emissive: couleur, emissiveIntensity: jour }); lumieres.push([m, jour, nuit]); return m; };

  // ---- LA CABINE ------------------------------------------------------------
  // sur le chemin de la statue à la salle d'arcade, ouverture vers la place
  const [bx, bz] = rep.monde(rep.w / 2 + 3.5, rep.d / 2 + 7);
  const cabine = new THREE.Group(), by = sol(bx, bz), cap = rep.yaw - 0.35;
  cabine.position.set(bx, by, bz); cabine.rotation.y = cap; ctx.scene.add(cabine);
  const L = 0.98, H = 2.3, ALU = 0x9aa3a8, GRIS = 0x5b646a;
  {
    const k = atelier();
    k.boite(0x6d7073, L, 0.06, L, 0, 0.03, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.boite(ALU, 0.055, H, 0.055, sx * (L / 2 - 0.028), H / 2, sz * (L / 2 - 0.028));
    k.boite(0x2c5a7c, L + 0.06, 0.3, L + 0.06, 0, H + 0.12, 0); // bandeau
    k.boite(GRIS, L + 0.1, 0.04, L + 0.1, 0, H + 0.29, 0);
    for (const [w, d, x, z] of [[L, 0.03, 0, -L / 2 + 0.03], [0.03, L, -L / 2 + 0.03, 0], [0.03, L, L / 2 - 0.03, 0]]) { k.boite(GRIS, w, 0.16, d, x, 0.14, z); k.boite(ALU, w, 0.05, d, x, 1.02, z); }
    // l'appareil, au fond : caisse d'acier, écran, clavier, crochet, tablette
    k.boite(0x3a4045, 0.44, 0.7, 0.05, 0, 1.38, -L / 2 + 0.075);
    k.boite(0xb3b9bc, 0.36, 0.58, 0.13, 0.02, 1.4, -L / 2 + 0.16);
    k.boite(0x18231c, 0.17, 0.05, 0.01, 0.07, 1.61, -L / 2 + 0.228);
    for (let i = 0; i < 12; i++) k.boite(0x2b3034, 0.034, 0.028, 0.014, 0.025 + (i % 3) * 0.045, 1.52 - Math.floor(i / 3) * 0.04, -L / 2 + 0.23);
    k.boite(0x22272a, 0.1, 0.012, 0.012, 0.07, 1.31, -L / 2 + 0.226); // fente à carte
    for (const y of [1.53, 1.33]) k.boite(0x22272a, 0.05, 0.035, 0.06, -0.115, y, -L / 2 + 0.24);
    k.boite(GRIS, 0.6, 0.03, 0.24, 0, 0.98, -L / 2 + 0.16);
    mesh(k.fin(), mat, cabine);
  }
  {
    const v = [];
    for (const [ry, x, z] of [[0, 0, -L / 2 + 0.025], [Math.PI / 2, -L / 2 + 0.025, 0], [Math.PI / 2, L / 2 - 0.025, 0]]) v.push(new THREE.PlaneGeometry(L - 0.1, H - 0.24).rotateY(ry).translate(x, H / 2 + 0.1, z));
    const m = new THREE.Mesh(mergeGeometries(v), new THREE.MeshLambertMaterial({ color: 0xa9c4cc, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    cabine.add(m);
    const t = toile(512, 128, (g) => { g.fillStyle = '#2c5a7c'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#f4f7f8'; g.font = police(62); g.textAlign = 'center'; g.fillText('TÉLÉPHONE', 256, 86); });
    const mt = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.1 }); lumieres.push([mt, 0.12, 0.75]);
    const q = [];
    for (let i = 0; i < 4; i++) q.push(new THREE.PlaneGeometry(0.94, 0.235).translate(0, H + 0.12, L / 2 + 0.034).rotateY((i * Math.PI) / 2));
    cabine.add(new THREE.Mesh(mergeGeometries(q), mt));
    mesh(new THREE.BoxGeometry(0.5, 0.03, 0.5).translate(0, H - 0.05, 0), lampe(0xfff1d0, 0.25, 1), cabine).castShadow = false;
  }
  const temoin = lampe(0xd8301c, 0.05, 0.05); lumieres.pop(); // (piloté par la sonnerie)
  mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10).rotateX(Math.PI / 2).translate(0.16, 1.61, -L / 2 + 0.232), temoin, cabine);
  eclairer(cabine, H - 0.12, 0, 2.6);
  // le combiné : raccroché, il est dans la cabine ; décroché, dans la main gauche
  const combine = (() => {
    const k = atelier();
    k.boite(0x1c1f22, 0.034, 0.17, 0.028, 0, 0, 0.012);
    for (const s of [-1, 1]) { k.tube(0x1c1f22, 0.031, 0.034, 0, s * 0.098, -0.004, Math.PI / 2); k.tube(0x34393d, 0.024, 0.004, 0, s * 0.098, -0.023, Math.PI / 2); }
    return mesh(k.fin(), mat, cabine);
  })();
  const CROCHET = new THREE.Vector3(-0.115, 1.43, -L / 2 + 0.285);
  combine.position.copy(CROCHET);
  // câble blindé : petits maillons le long d'une chaînette
  const N = 22, cable = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8d9498 }), N);
  cable.frustumCulled = false; cable.userData.noCull = true; ctx.scene.add(cable);
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), un = new THREE.Vector3(1, 1, 1), qq = new THREE.Quaternion(), mm = new THREE.Matrix4(), zz = new THREE.Vector3(0, 0, 1);
  const depart = new THREE.Vector3(-0.08, 1.13, -L / 2 + 0.22);
  function tirerCable() {
    cabine.updateMatrixWorld(true); combine.updateMatrixWorld(true);
    pa.copy(depart).applyMatrix4(cabine.matrixWorld); pb.set(0, -0.12, 0).applyMatrix4(combine.matrixWorld);
    const creux = Math.max(0.02, 0.17 - pa.distanceTo(pb) * 0.06);
    const point = (t, o) => { o.lerpVectors(pa, pb, t); o.y -= creux * 4 * t * (1 - t); return o; };
    point(0, p0);
    for (let i = 0; i < N; i++) {
      point((i + 1) / N, p1); const d = p1.distanceTo(p0) || 1e-4;
      qq.setFromUnitVectors(zz, un.subVectors(p1, p0).divideScalar(d)); un.set(1, 1, d * 1.08);
      cable.setMatrixAt(i, mm.compose(p0.lerp(p1, 0.5), qq, un)); p0.copy(p1);
    }
    cable.instanceMatrix.needsUpdate = true;
  }
  tirerCable();
  const mur = (ax, az, cx, cz, h, y) => ctx.colliders.push({ minX: Math.min(ax, cx) - 0.03, maxX: Math.max(ax, cx) + 0.03, minZ: Math.min(az, cz) - 0.03, maxZ: Math.max(az, cz) + 0.03, minY: y, maxY: y + h, seg: [ax, az, cx, cz] });
  const c0 = Math.cos(cap), s0 = Math.sin(cap), local = (x, z) => [bx + x * c0 + z * s0, bz - x * s0 + z * c0];
  { const e = L / 2, A = local(-e, e), B = local(-e, -e), C = local(e, -e), D = local(e, e); mur(...A, ...B, H + 0.3, by); mur(...B, ...C, H + 0.3, by); mur(...C, ...D, H + 0.3, by); }
  const [px, pz] = local(-0.05, -L / 2 + 0.3);

  // ---- LA PORTE DE SERVICE --------------------------------------------------
  const porte = new THREE.Group(), [dx, dz] = rep.monde(0, -rep.d / 2), dy = sol(dx, dz);
  porte.position.set(dx, dy, dz); porte.rotation.y = rep.yaw + Math.PI; ctx.scene.add(porte); // +z : vers l'extérieur
  const ECART = 2.6;
  {
    const k = atelier();
    k.boite(0x8b8d8c, 1.5, 2.55, 0.1, 0, 1.275, 0.02); // dormant de béton
    k.boite(0x54605f, 1.06, 2.16, 0.07, 0, 1.12, 0.08); // vantail
    k.boite(0x3f4948, 0.86, 0.24, 0.02, 0, 0.3, 0.12); // plaque de propreté
    for (let i = 0; i < 6; i++) k.boite(0x39423f, 0.5, 0.018, 0.03, 0, 1.86 + i * 0.035, 0.12, 0.5); // ouïes
    k.boite(0xb9bdbb, 0.05, 0.16, 0.03, 0.42, 1.06, 0.125); k.tube(0xc9cdca, 0.011, 0.13, 0.37, 1.09, 0.165, 0, 0, Math.PI / 2);
    for (const y of [0.35, 1.1, 1.9]) k.tube(0x2f3634, 0.018, 0.12, -0.53, y, 0.12);
    k.boite(0x77797a, 1.7, 0.05, 0.42, 0, 2.62, 0.2); // auvent
    k.boite(0x6f716f, 1.7, 0.08, 0.7, 0, 0.0, 0.36); // seuil
    for (const s of [-1, 1]) {
      k.boite(0xa7aca9, 0.2, 0.36, 0.09, s * ECART, 1.28, 0.05);
      k.tube(0x3a3f3e, 0.052, 0.03, s * ECART, 1.2, 0.1, Math.PI / 2);
      k.tube(0x6c706e, 0.013, 1.6, s * ECART, 2.26, 0.03);
    }
    k.tube(0x6c706e, 0.013, ECART * 2, 0, 3.06, 0.03, 0, 0, Math.PI / 2); // la goulotte relie les deux
    k.boite(0xa7aca9, 0.17, 0.26, 0.06, 0.98, 1.42, 0.05); // interphone
    for (let i = 0; i < 5; i++) k.boite(0x2c3130, 0.1, 0.009, 0.01, 0.98, 1.49 - i * 0.022, 0.083);
    mesh(k.fin(), mat, porte);
    const t = toile(512, 256, (g) => {
      g.fillStyle = '#e9e6da'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#3a3f3e'; g.lineWidth = 6; g.strokeRect(9, 9, 494, 238);
      g.fillStyle = '#26302f'; g.textAlign = 'center'; g.font = police(29, 600); g.fillText('LABORATOIRE MUNICIPAL', 256, 58); g.font = police(30); g.fillText('SERVICE DES DÉPENDANCES', 256, 102);
      g.fillStyle = '#9c2415'; g.font = police(44); g.fillText('NE PAS APPUYER', 256, 170); g.fillStyle = '#26302f'; g.font = police(25, 500); g.fillText('sauf à deux, en même temps', 256, 212);
    });
    porte.add(new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36).translate(0, 1.55, 0.118), plaque(t)));
    const n = [toile(128, 48, (g) => etiq(g, '1')), toile(128, 48, (g) => etiq(g, '2'))];
    [-1, 1].forEach((s, i) => porte.add(new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.064).translate(s * ECART, 1.4, 0.097), plaque(n[i]))));
    mesh(new THREE.BoxGeometry(0.26, 0.05, 0.12).translate(0, 2.56, 0.2), lampe(0xffd9a0, 0.2, 1), porte).castShadow = false;
  }
  eclairer(porte, 2.46, 0.4, 3);
  function etiq(g, n) { g.fillStyle = '#e9e6da'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#26302f'; g.font = police(20); g.textAlign = 'center'; g.fillText(`OPÉRATEUR ${n}`, 64, 31); }
  const boutons = [-1, 1].map((s) => {
    const m = new THREE.MeshLambertMaterial({ color: 0xc23a22, emissive: 0xc23a22, emissiveIntensity: 0.1 });
    const o = mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.035, 18).rotateX(Math.PI / 2), m, porte); o.position.set(s * ECART, 1.2, 0.125);
    return { o, m, t: -1e9 };
  });
  const c1 = Math.cos(porte.rotation.y), s1 = Math.sin(porte.rotation.y), devant = (x, z) => [dx + x * c1 + z * s1, dz - x * s1 + z * c1];

  // ---- VOIX DEHORS : combiné ou interphone, sous-titre de film --------------
  const sous = document.createElement('div');
  sous.style.cssText = 'position:fixed;left:50%;bottom:calc(14% + env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:min(680px,60vw);z-index:40;pointer-events:none;color:#fff;font:500 20px/1.35 system-ui,sans-serif;text-align:center;text-wrap:balance;text-shadow:0 0 3px #000,0 1px 3px #000,0 0 12px rgba(0,0,0,.8)';
  sous.hidden = true; document.body.append(sous);
  let file = [], finDit = 0, enCours = null, apresFile = null;
  function dire(ids, fin = null) { audio.taire(); file = [...ids]; finDit = 0; enCours = null; apresFile = fin; }
  function taire() { audio.taire(); file = []; enCours = null; apresFile = null; sous.hidden = true; }
  function parler(now) {
    if (now < finDit || (!file.length && !enCours && !apresFile)) return;
    enCours = file.shift() ?? null;
    if (!enCours) { sous.hidden = true; const f = apresFile; apresFile = null; f?.(); return; }
    const texte = TEXTES[enCours][1], d = audio.voix(`coco/${enCours}`, { tel: true });
    sous.textContent = texte; sous.hidden = false;
    finDit = now + (d ? d * 1000 + 380 : 1100 + texte.length * 55);
    if (enCours === APPEL_UTILE) apprendre();
  }
  let charge = false;
  const charger = () => { if (charge) return; charge = true; for (const id of Object.keys(TEXTES)) if (/^[vi]_/.test(id)) audio.chargerVoix(`coco/${id}`); for (const n of ['cloche', 'decroche', 'raccroche']) audio.tel(n, 0); };

  // ---- L'APPEL --------------------------------------------------------------
  let entree = false;
  let connu = lireCle(), resolu = false, appel = false, t0 = performance.now(), sonnerie = { prochaine: 0, n: 0 }, tremble = 0;
  const marque = { emoji: '🚪', color: '#ffb36b', label: 'Porte de service', hidden: !connu };
  [marque.x, marque.z] = devant(0, 1.2);
  (ctx.mapMarks ??= []).push(marque);
  function apprendre() {
    if (connu) return;
    connu = true; marque.hidden = resolu;
    try { localStorage.setItem(CLE, '1'); } catch { /* navigation privée : il rappellera */ }
  }
  const lireEtat = () => apiFetch('/quests').then((r) => { resolu = r.coco > 0; marque.hidden = !connu || resolu; }).catch(() => {});
  net.on('hello', () => setTimeout(lireEtat, 1500)); setTimeout(lireEtat, 4000);
  function decrocher() {
    if (appel) return raccrocher();
    appel = true; ctx.rangerArme?.(); audio.tel('decroche', 0.8); temoin.emissiveIntensity = 0.05;
    const premier = !connu && !resolu;
    dire(resolu ? ['v_apres'] : premier ? APPEL : ['v_rappel'], () => { raccrocher(); proposer(premier); });
    finDit = performance.now() + 700; // (le temps de porter le combiné à l'oreille)
  }
  // l'appel fini, on enchaîne : y aller tout de suite, ou s'y faire guider
  function proposer(premier) {
    if (entree || ctx.dansCoco) return;
    const [x, z] = devant(0, 1.2);
    ouvrirChoix({
      titre: resolu ? 'Refaire la mission ?' : 'On y va ?',
      texte: premier ? 'La porte de service est notée sur ta carte.' : '',
      options: [
        { label: 'Y aller à pied (guide-moi)', action: () => ctx.guide?.go({ x, z, label: 'Porte de service', phone: true }) },
        { label: 'Commencer tout de suite avec le Stagiaire', action: () => entrer('solo') },
        { label: 'Commencer tout de suite et inviter quelqu’un', action: () => entrer('') },
      ],
      annuler: 'Échap — Plus tard',
    });
  }
  function raccrocher() {
    if (!appel) return;
    appel = false; taire(); audio.tel('raccroche', 0.75); ctx.armsHold = null;
    cabine.add(combine); combine.position.copy(CROCHET); combine.rotation.set(0, 0, 0); tirerCable();
    sonnerie.prochaine = performance.now() + 9000; // raccroché au nez : il insiste
  }
  const itTel = { x: px, z: pz, y: by + 1.45, r: 1.7, label: 'E — Décrocher', action: decrocher, when: () => !ctx.dansCoco && !controls.vehicle && Math.abs(controls.position.y - by) < 2 };
  ctx.interactables.push(itTel);

  // ---- LES DEUX BOUTONS -----------------------------------------------------
  let essai = 0;
  const presDeMoi = () => { const p = controls.position; return remotes.list().some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 14); };
  function appuyer(b) {
    if (entree) return;
    const now = performance.now();
    if (now - boutons[b].t < 350) return;
    boutons[b].t = now; audio.interphone(0.5); charger();
    net.send({ t: 'coco', a: 'porte', b });
    const n = ++essai;
    setTimeout(() => {
      if (n !== essai || entree || ctx.dansCoco) return;
      if (presDeMoi()) { dire(['g_presque']); return; }
      const mot = resolu ? 'i_apres' : connu ? 'i_seul' : 'i_inconnu';
      dire([mot]); parler(performance.now()); sous.hidden = true; // (sa phrase est écrite dans le panneau)
      ouvrirChoix({
        titre: 'Interphone', texte: TEXTES[mot][1],
        options: [
          { label: 'Entrer et inviter quelqu’un', action: () => entrer('') },
          { label: 'Entrer avec le Stagiaire', action: () => entrer('solo') },
        ],
        annuler: 'Échap — Revenir plus tard',
      });
    }, 1900);
  }
  [-1, 1].forEach((s, b) => {
    const [x, z] = devant(s * ECART, 0.15);
    ctx.interactables.push({ x, z, y: dy + 1.2, r: 1.5, label: 'E — Appuyer', action: () => appuyer(b), when: () => !entree && !ctx.dansCoco && !controls.vehicle && Math.abs(controls.position.y - dy) < 2 });
  });
  const voile = document.createElement('div');
  voile.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:39';
  document.body.append(voile);
  const lever = () => { voile.style.opacity = 0; };
  // demande : '' (rejoindre quelqu'un ou ouvrir un local), 'solo', ou un code
  function entrer(demande) {
    if (entree || ctx.dansCoco) return;
    entree = true; fermerChoix(); raccrocher(); audio.trainDoors?.(); voile.style.opacity = 1;
    const secours = setTimeout(lever, 12_000);
    const fini = () => { clearTimeout(secours); lever(); };
    import('./cocoPng.js').then((m) => m.startCoco(ctx, {
      net, ui, controls, camera, audio, remotes, renderer, demande,
      surEntree: () => { taire(); setTimeout(fini, 500); },
      surSortie: () => { entree = false; fini(); setTimeout(lireEtat, 800); },
    })).catch((e) => { console.error('[coco]', e); entree = false; fini(); ui.toast('La porte est coincée. Réessaie dans un instant.'); });
  }
  net.on('coco', (m) => {
    if (!m.porte) return;
    if (m.porte.code) { essai++; fermerChoix(); dire(['i_deux']); boutons.forEach((q) => { q.t = performance.now(); }); setTimeout(() => entrer(m.porte.code), 1500); }
    else if (boutons[m.porte.b]) { boutons[m.porte.b].t = performance.now(); if (Math.hypot(controls.position.x - dx, controls.position.z - dz) < 25) audio.interphone(0.25); }
  });

  // ---- À CHAQUE IMAGE -------------------------------------------------------
  const v = new THREE.Vector3(), droite = new THREE.Vector3(), haut = new THREE.Vector3(), av = new THREE.Vector3(), main = [0, 0, 0], axe = [0, 1, 0], tour = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 1.15, -0.22));
  let loin = 0;
  ctx.updatables.push((dt) => {
    const now = performance.now();
    parler(now);
    if (appel) {
      const p = controls.position;
      if (Math.hypot(p.x - px, p.z - pz) > 4.5 || controls.vehicle || ctx.dansCoco) raccrocher();
      else {
        // contre l'oreille gauche, en bord d'image ; la main le tient
        droite.set(1, 0, 0).applyQuaternion(camera.quaternion); haut.set(0, 1, 0).applyQuaternion(camera.quaternion); camera.getWorldDirection(av);
        v.copy(camera.position).addScaledVector(droite, -0.215).addScaledVector(haut, -0.05).addScaledVector(av, 0.33);
        if (combine.parent !== ctx.scene) ctx.scene.add(combine);
        combine.position.copy(v); combine.quaternion.copy(camera.quaternion).multiply(tour); combine.updateMatrixWorld(true);
        haut.set(0, 1, 0).applyQuaternion(combine.quaternion); haut.toArray(axe);
        v.addScaledVector(haut, -0.02).toArray(main);
        ctx.armsHold = { l: main, r: null, axe };
        tirerCable();
      }
    }
    itTel.r = appel ? 5 : 1.7;
    itTel.label = appel ? 'E — Raccrocher' : 'E — Décrocher';
    if (tremble > 0 && !appel) { tremble -= dt; combine.rotation.z = tremble > 0 ? 0.035 * Math.sin(now * 0.09) : 0; }
    boutons.forEach((b, i) => { const k = Math.max(0, 1 - (now - b.t) / 1600); b.o.position.z = 0.125 - 0.016 * Math.min(1, k * 3); b.m.emissiveIntensity = 0.1 + 1.5 * k; });
    if ((loin -= dt) > 0) return;
    loin = 0.12;
    const nuit = Math.min(1, (ctx.env?.night ?? 0) * 1.4);
    uLampe.value = 0.34 * nuit; for (const [m, k] of halos) { m.opacity = k * nuit; m.visible = nuit > 0.02; }
    for (const [m, a, b] of lumieres) m.emissiveIntensity = a + (b - a) * nuit;
    if (ctx.dansCoco || ctx.inHiFi) return;
    const p = controls.position, d = Math.hypot(p.x - px, p.y - by, p.z - pz);
    cabine.visible = cable.visible = d < 260; porte.visible = Math.hypot(p.x - dx, p.z - dz) < 260;
    if (d < 60 || Math.hypot(p.x - dx, p.z - dz) < 30) charger();
    if (!sonne({ connu, resolu, appel, occupe: state.overlayOpen, depuis: now - t0, d })) return;
    if (now < sonnerie.prochaine) { temoin.emissiveIntensity = tremble > 0 ? 1.6 : 0.05; return; }
    v.set(px - p.x, 0, pz - p.z).normalize(); droite.set(1, 0, 0).applyQuaternion(camera.quaternion);
    if (!audio.tel('cloche', volumeSonnerie(d), v.dot(droite) * 0.8)) { sonnerie.prochaine = now + 700; return; }
    tremble = 2; sonnerie.n++;
    sonnerie.prochaine = now + (sonnerie.n % SONNERIE.coups ? SONNERIE.pas : SONNERIE.pause);
  });
  const etat = { cabine: [bx, by, bz, cap], porte: [dx, dy, dz, porte.rotation.y], devant, local, decrocher, raccrocher, appuyer, entrer, get appel() { return appel; }, get connu() { return connu; }, get resolu() { return resolu; }, get dit() { return enCours; }, get sonneries() { return sonnerie.n; }, set depuis(ms) { t0 = performance.now() - ms; } };
  if (window.__game) window.__game.cocoVille = etat;
  return etat;
}
