// LE VOL À PART (29/12/2026, Polo : « des nuages permanents entre Chamonix et Lyon pour le chargement ? c'est dommage, y a vraiment aucune
// autre solution ? »). Le même ciel, les mêmes Alpes, le même Rafale que la page du ciel — les MÊMES modules — mais dans un worker, sur un
// canevas qui n'appartient à aucune page du jeu : Lyon peut se construire et bloquer son fil autant qu'il veut, l'avion continue de voler.
//   esclave : l'état arrive de la page du ciel à chaque image (le temps du fondu) ; libre : pilote automatique (pilote.js), on tourne la tête.
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { createEnvMap } from '../render/envmap.js';
import { createPost } from '../render/post.js';
import { setAtmosphere, setFogCamera, setFogShape, snowState } from '../render/atmosphere.js';
import { initFov, setLoupe, updateViewmodelFov } from '../player/fov.js';
import { buildSky } from '../world/sky.js';
import { creerAstres } from '../world/astres.js';
import { createAlpes } from '../world/alpes.js';
import { createHauteCiel } from '../world/hauteCiel.js';
import { OEIL_RAFALE, creerRafale } from '../world/rafale.js';
import { cullAvatars } from '../world/avatars.js';
import { ambiance, pas } from './pilote.js';

const CAM = { back: 23, up: 6.8, vise: 2.3 }; // aviation.js, avion à réaction

export function creerVol(I, dire) { // I : canevas, taille, palier, fov, ambiances, etat (vol/passage.js)
  detail.level = I.palier;
  const renderer = new THREE.WebGLRenderer({ canvas: I.canvas, antialias: !I.postfx && I.palier !== 'bas', powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = !!I.debug; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(I.fov, 1, 1, 240000); scene.background = new THREE.Color(); scene.fog = new THREE.FogExp2(0xffffff, 0.000025); scene.add(camera); initFov(camera, I.fov); camera.fov = I.fov;
  const envMap = createEnvMap(renderer, scene), post = createPost(renderer, scene, camera); post.setAO(false); post.setEnabled(!!I.postfx);
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(); scene.add(hemi, sun, sun.target, fill, fill.target);
  const env = { daylight: 1, night: 0, dusk: 0, overcast: 0, storm: 0, sunDir: new THREE.Vector3(0, 1, 0) }, P = new THREE.Vector3(), Q = new THREE.Quaternion();
  const ctx = { ville: 'ciel', scene, camera, worldBound: 12000, updatables: [], env, cielBrut: { overcast: 0, storm: 0 }, playerPos: () => P, terrainHeight: () => 0 };
  const vehicule = { plane: true, jet: true, thirdPerson: true, groupe: null }, controls = { vehicle: vehicule, position: P, skydiving: false };
  const sky = buildSky(scene, 70000), astres = creerAstres(scene); ctx.cielTeinte = sky.uniforms.sunTint.value; ctx.cielHorizon = sky.uniforms.horizonColor.value;
  ctx.alpes = createAlpes(ctx, { renderer, scene, camera, controls, qualite: () => I.palier }); createHauteCiel(ctx, { scene, camera, renderer });
  const avion = creerRafale(); vehicule.groupe = avion; scene.add(avion); avion.rotation.order = 'YXZ';
  const taille = (o) => { renderer.setPixelRatio(o.pr); renderer.setSize(o.w, o.h, false); camera.aspect = o.w / o.h; camera.updateProjectionMatrix(); post.setSize(o.w, o.h, o.sortie ?? null); };

  // ---------- état
  let e = null, libre = false, bord = false, tete = [0, 0], orb = [0, 0], vise = [0, 0], recu = 0, ambs = I.ambiances; const E = new THREE.Euler(0, 0, 0, 'YXZ'), vel = new THREE.Vector3(), H = new THREE.Quaternion(), up = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Vector3();
  const poser = (s) => { P.fromArray(s.p); Q.fromArray(s.o); E.setFromQuaternion(Q, 'YXZ'); e = { p: [...s.p], cap: E.y, tang: E.x, roul: E.z, v: s.v, g: s.g ?? 0.9 }; bord = !s.tp; if (!libre) { tete = [...s.tete]; orb = [...s.orb]; vise = bord ? [...tete] : [...orb]; } recu++; };
  poser(I.etat); ctx.alpes.charger(); let modele = false; avion.userData.charger().then(() => (bord ? avion.userData.chargerBord() : 0)).then(() => { modele = true; });

  function lumiere() {
    const a = ambiance(ambs, Date.now()), u = sky.uniforms; u.topColor.value.fromArray(a.haut); u.midColor.value.fromArray(a.mid); u.horizonColor.value.fromArray(a.hor); u.sunTint.value.fromArray(a.teinte); u.starAmount.value = a.etoiles[0]; u.moonDir.value.fromArray(a.lune); u.sunDir.value.fromArray(a.sun);
    [env.daylight, env.night, env.dusk, env.overcast, env.storm, ctx.cielBrut.overcast, ctx.cielBrut.storm, renderer.toneMappingExposure] = a.e; env.sunDir.fromArray(a.sun); u.dayAmount.value = env.daylight;
    hemi.color.fromArray(a.hemi); hemi.groundColor.fromArray(a.sol); sun.color.fromArray(a.soleil); fill.color.fromArray(a.rebond); [hemi.intensity, sun.intensity, fill.intensity] = a.i; scene.fog.color.fromArray(a.brume); scene.background.fromArray(a.fond); scene.fog.density = a.dens[0]; [snowState.x, snowState.y] = a.neige;
    C.fromArray(a.cle); sun.target.position.copy(P); sun.position.copy(P).addScaledVector(C, 260); fill.target.position.copy(P); fill.position.set(-C.x, 0.35, -C.z).normalize().multiplyScalar(100).add(P);
    envMap.update(u.topColor.value, u.horizonColor.value, C, env.daylight); setAtmosphere(env.sunDir, u.sunTint.value, env.daylight * (0.75 + 0.5 * env.dusk)); setFogShape(1); post.setNight(env.night); post.setStorm(env.storm); return a.e[8];
  }
  function cadrer(dt) {
    const k = 1 - Math.exp(-10 * dt), A = bord ? tete : orb; for (const i of [0, 1]) A[i] += (vise[i] - A[i]) * k; up.set(0, 1, 0).applyQuaternion(Q);
    if (bord) { camera.position.copy(S.set(OEIL_RAFALE.x, OEIL_RAFALE.y, OEIL_RAFALE.z).applyQuaternion(Q)).add(P); camera.quaternion.copy(Q).multiply(H.setFromEuler(E.set(tete[1], tete[0], 0, 'YXZ'))); } else {
      const { back, up: ht, vise: vz } = CAM, ar = Math.max(0, Math.cos(orb[0])) ** 2 * Math.max(0, Math.cos(orb[1])) ** 2, R = Math.hypot(back, ht - vz), el = Math.max(-1.45, Math.min(1.45, Math.atan2(ht - vz, back) - orb[1]));
      camera.up.copy(up); camera.position.set(Math.sin(orb[0]) * Math.cos(el) * R, vz + Math.sin(el) * R, Math.cos(orb[0]) * Math.cos(el) * R).applyQuaternion(Q).add(P); camera.lookAt(C.set(0, 0, -1).applyQuaternion(Q).multiplyScalar(8 * ar).add(P).addScaledVector(up, vz)); }
    const nv = bord ? 1 : 3; setLoupe(bord ? 10 : 1, avion, bord); if (camera.near !== nv) { camera.near = nv; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  }

  // ---------- chaque image
  const R = { n: 0, s: 0, pire: 0, lentes: 0, perdu: 0 }; let vu = false, saut = 0, avant = 0, n = 0, dernier = 0, pret = false, fin = false, lent = 0; const debut = performance.now();
  function image(t) {
    if (fin) return; requestAnimationFrame(image); if (!vu && pret && ++saut % 4) return; // (prêt mais caché : un souffle, pour ne pas peser sur le vol qu'on voit encore)
    const dt = Math.min(0.1, avant ? (t - avant) / 1000 : 0.016); if (avant) { const d = t - avant; lent = Math.max(lent, d); if (vu) { R.n++; R.s += d / 1000; R.pire = Math.max(R.pire, d); if (d > 70) { R.lentes++; R.perdu += d / 1000; } } } avant = t; n++;
    if (libre) { const s = (q) => { const x = P.x - Math.sin(e.cap) * q, z = P.z - Math.cos(e.cap) * q; return ctx.alpes.hauteur(x, z) ?? 0; }; pas(e, dt, Math.max(s(0), s(1500), s(3500), s(6000))); P.fromArray(e.p); Q.setFromEuler(E.set(e.tang, e.cap, e.roul, 'YXZ')); }
    const elev = lumiere(), sol = ctx.alpes.hauteur(P.x, P.z) ?? 0, alt = Math.max(0, P.y - sol); vehicule.thirdPerson = !bord; avion.position.copy(P); avion.quaternion.copy(Q);
    cadrer(dt); sky.update(dt, env.daylight, P, Math.max(env.overcast, env.storm), ctx.auDessus ?? 0, ctx.cumulusPeints ?? 1); for (const f of ctx.updatables) f(dt); astres.placer(camera.position, env, elev, 18600);
    const U = avion.userData; vel.set(0, 0, -1).applyQuaternion(Q).multiplyScalar(e.v); U.setInterieur(bord, true); U.animer(dt, { occupe: !bord, alt, vitesse: e.v, gaz: 0.06 + e.g * 0.94, tangage: 0, nuit: env.night, d: bord ? 0 : 23 });
    if (bord) U.tableau(dt, { cap: e.cap, tangage: e.tang, roulis: e.roul, nuit: env.night, q: Q, p: P, vitesse: e.v, alt, gaz: e.g, vel, tir: false, bombe: true, regard: camera.quaternion, G: 1, pois: [], avions: [] });
    avion.updateMatrixWorld(true); cullAvatars(camera, 130, 5); ctx.nuages?.rendre(I.palier, dt); setFogCamera(camera.position); updateViewmodelFov(); post.render();
    const A = ctx.alpes.stats(); if (!pret && A.etat === 'pret' && A.prets > 3 && !A.enCours && modele && (!bord || U.corps?.() || t - debut > 14000) && n > 25) { pret = true; dire({ t: 'pret', ms: Math.round(performance.now() - debut) }); }
    if (A.etat === 'echec' && !pret) { fin = true; dire({ t: 'erreur', e: 'Alpes absentes' }); }
    if (t - dernier > 60) { dire({ t: 'etat', libre, recu, p: P.toArray(), o: Q.toArray(), v: e.v, g: e.g, tp: !bord, cap: e.cap, tete: [...tete], orb: [...orb], n, lent: Math.round(lent), releve: { ...R }, date: Date.now() }); dernier = t; if (n % 20 === 0) lent = 0; }
  }
  taille(I); requestAnimationFrame(image);
  I.canvas.addEventListener?.('webglcontextlost', () => { fin = true; dire({ t: 'erreur', e: 'carte graphique perdue' }); });
  return {
    poser: (s) => { if (!libre) poser(s); }, taille, ambiances: (L) => { ambs = L; },
    vu: () => { vu = true; }, attacher: (s) => { libre = false; poser(s); },
    libre: () => { if (libre) return; libre = true; E.setFromQuaternion(Q, 'YXZ'); Object.assign(e, { cap: E.y, tang: E.x, roul: E.z }); },
    regard: (dx, dy) => { if (!libre) return; if (bord) vise = [Math.max(-2.7, Math.min(2.7, vise[0] - dx * 0.0023)), Math.max(-1.2, Math.min(1.2, vise[1] - dy * 0.0021))]; else vise = [vise[0] - dx * 0.0032, Math.max(-1.3, Math.min(1.1, vise[1] - dy * 0.0026))]; },
    fermer: () => { fin = true; renderer.dispose(); renderer.forceContextLoss?.(); },
  };
}
