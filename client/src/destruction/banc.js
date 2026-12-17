import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { chargerJolt, creerMonde, creerStructure } from './structure.js';
import { creerEffets } from './effets.js';
import { graine } from './fracture.js';

// BANC DE DESTRUCTION (17/12/2026, demande de Polo : « un mur au centre
// qu'on pourrait détruire à la grenade ou au lance-roquette », « un gros
// bâtiment dans chaque camp à détruire pour récupérer le drapeau »). Page à
// part (/destruction.html) : rien n'est chargé par le jeu. Un mur de béton
// au milieu, un QG au fond avec le drapeau dedans, des conteneurs.
// Toucher la scène = tirer avec l'arme choisie ; glisser = tourner autour.

// (dans une fonction : pas d'await au niveau du module, la cible de build
// de Vite ne l'accepte pas)
(async () => {
const P = new URLSearchParams(location.search);
const stats = document.getElementById('stats');
stats.textContent = 'Chargement du moteur physique…';

// ---------- rendu ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: P.has('banc') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c3df);
scene.fog = new THREE.FogExp2(0xc8d6e4, 0.012);
scene.add(new THREE.HemisphereLight(0xb8d0f0, 0x6e665a, 0.9));
const sun = new THREE.DirectionalLight(0xffe6c0, 2.4);
sun.position.set(-14, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
camera.position.set(7, 5.5, 17);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.8, -3);
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 3;
controls.maxDistance = 60;
controls.enableDamping = true;
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- atlas peint (bandes : intérieur du béton, mur, QG) ----------
function atlas() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rnd = graine(69);
  const bande = (v0, v1) => [S * (1 - v1), S * (v1 - v0)]; // y canvas, hauteur
  const grain = (y, h, base, var_, n) => {
    g.fillStyle = base; g.fillRect(0, y, S, h);
    for (let i = 0; i < n; i++) {
      const l = (rnd() - 0.5) * var_;
      g.fillStyle = `rgba(${l > 0 ? 255 : 0},${l > 0 ? 255 : 0},${l > 0 ? 255 : 0},${Math.abs(l)})`;
      const r = 0.5 + rnd() * 2.2;
      g.fillRect(rnd() * S, y + rnd() * h, r, r);
    }
  };
  // intérieur du béton : granulats
  const [yi, hi] = bande(0, 0.18);
  grain(yi, hi, '#7d7a74', 0.5, 9000);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `hsl(${25 + rnd() * 20},${8 + rnd() * 10}%,${35 + rnd() * 30}%)`;
    g.beginPath(); g.arc(rnd() * S, yi + rnd() * hi, 1 + rnd() * 3.5, 0, 7); g.fill();
  }
  // mur central : béton banché, bandes de danger, gros tag
  const [ym, hm] = bande(0.2, 0.58);
  grain(ym, hm, '#9a978f', 0.18, 14000);
  g.strokeStyle = 'rgba(40,38,34,0.35)'; g.lineWidth = 2;
  for (let x = 0; x <= S; x += S / 5) { g.beginPath(); g.moveTo(x, ym); g.lineTo(x, ym + hm); g.stroke(); }
  for (let k = 1; k < 3; k++) { const y = ym + (hm * k) / 3; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.fillStyle = 'rgba(30,28,26,0.55)';
  for (let x = S / 10; x < S; x += S / 5) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x, ym + hm * (k + 0.5) / 3, 3, 0, 7); g.fill(); }
  // traînées d'eau
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S, l = hm * (0.2 + rnd() * 0.5);
    const gr = g.createLinearGradient(0, ym, 0, ym + l);
    gr.addColorStop(0, 'rgba(50,45,40,0.25)'); gr.addColorStop(1, 'rgba(50,45,40,0)');
    g.fillStyle = gr; g.fillRect(x, ym, 2 + rnd() * 6, l);
  }
  const hz = hm * 0.11; // bande de danger au pied
  g.save(); g.beginPath(); g.rect(0, ym + hm - hz, S, hz); g.clip();
  g.fillStyle = '#e8b81c'; g.fillRect(0, ym + hm - hz, S, hz);
  g.fillStyle = '#1b1b1b';
  for (let x = -hz; x < S + hz; x += hz * 1.6) { g.beginPath(); g.moveTo(x, ym + hm); g.lineTo(x + hz * 0.8, ym + hm); g.lineTo(x + hz * 1.6, ym + hm - hz); g.lineTo(x + hz * 0.8, ym + hm - hz); g.fill(); }
  g.restore();
  g.font = `900 ${hm * 0.42}px Impact, 'Arial Black', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = hm * 0.05; g.strokeStyle = '#141414';
  g.strokeText('GONES', S / 2, ym + hm * 0.47);
  const gr = g.createLinearGradient(0, ym + hm * 0.25, 0, ym + hm * 0.7);
  gr.addColorStop(0, '#ff4fd8'); gr.addColorStop(1, '#27e0ff');
  g.fillStyle = gr; g.fillText('GONES', S / 2, ym + hm * 0.47);
  g.font = `700 ${hm * 0.07}px monospace`; g.fillStyle = 'rgba(20,20,20,0.8)';
  g.fillText('ZONE 69 — DÉMOLITION AUTORISÉE', S / 2, ym + hm * 0.78);
  // QG : béton kaki, bande rouge, pochoir
  const [yq, hq] = bande(0.6, 1);
  grain(yq, hq, '#6f7258', 0.2, 12000);
  g.fillStyle = '#9b2a22'; g.fillRect(0, yq + hq * 0.08, S, hq * 0.07);
  g.font = `900 ${hq * 0.32}px 'Arial Black', sans-serif`;
  g.fillStyle = 'rgba(235,230,210,0.85)';
  g.fillText('QG', S / 2, yq + hq * 0.5);
  g.font = `700 ${hq * 0.06}px monospace`;
  g.fillText('CAMP ROUGE — NE PAS FUMER', S / 2, yq + hq * 0.75);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------- décor fixe ----------
const sol = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x55534f, roughness: 0.95 }));
sol.rotation.x = -Math.PI / 2;
sol.receiveShadow = true;
scene.add(sol);
// marquage au sol : ligne médiane
const ligne = new THREE.Mesh(new THREE.PlaneGeometry(40, 0.25), new THREE.MeshBasicMaterial({ color: 0xd8d2c0 }));
ligne.rotation.x = -Math.PI / 2; ligne.position.y = 0.01;
scene.add(ligne);
const CONTENEURS = [[-11, 6, 0.3, 0xb5402f], [10, 7, -0.2, 0x2f6fb5], [-9, -8, 0.1, 0x3a8a4a], [11, -9, 0, 0xc98a1f], [-15, -1, 1.57, 0x7a4a9a], [16, 1, 1.57, 0x2f6fb5]];
const boites = [];
for (const [x, z, yaw, col] of CONTENEURS) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(6.06, 2.59, 2.44), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.3 }));
  m.position.set(x, 1.295, z); m.rotation.y = yaw;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  boites.push([x, z, yaw]);
}
// drapeau dans le QG
const QG = { x: 0, z: -15, w: 7, d: 5.5, h: 3.4, t: 0.4 };
const mat = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.9, metalness: 0.2 });
const mat2 = new THREE.MeshStandardMaterial({ color: 0xd42a2a, roughness: 0.7, side: THREE.DoubleSide });
const hampe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6), mat);
hampe.position.set(QG.x, 1.3, QG.z);
const etoffe = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7, 10, 1), mat2);
etoffe.position.set(QG.x + 0.57, 2.25, QG.z);
hampe.castShadow = etoffe.castShadow = true;
scene.add(hampe, etoffe);

// ---------- moteur physique et structures ----------
const Jolt = await chargerJolt();
const monde = creerMonde(Jolt);
monde.boite(0, -0.5, 0, 80, 0.5, 80);
for (const [x, z, yaw] of boites) {
  // conteneurs : boîtes droites (le banc tolère l'approximation des biais)
  const s = Math.abs(Math.sin(yaw)) > 0.7;
  monde.boite(x, 1.295, z, s ? 1.22 : 3.03, 1.295, s ? 3.03 : 1.22);
}
const panneaux = [];
const M = (x, y, z, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
// mur central : 14 × 4,2 m, 50 cm
panneaux.push({ w: 14, h: 4.2, t: 0.5, taille: 0.55, seed: 11, matrice: M(0, 0, 0, 0), sol: true, v0: 0.2, v1: 0.58 });
// QG : quatre murs + toit (le toit tient sur les murs)
const { x: qx, z: qz, w: qw, d: qd, h: qh, t: qt } = QG;
panneaux.push({ w: qw, h: qh, t: qt, taille: 0.6, seed: 21, matrice: M(qx, 0, qz + qd / 2 - qt / 2, 0), sol: true, v0: 0.6, v1: 1 });
panneaux.push({ w: qw, h: qh, t: qt, taille: 0.6, seed: 22, matrice: M(qx, 0, qz - qd / 2 + qt / 2, Math.PI), sol: true, v0: 0.6, v1: 1 });
panneaux.push({ w: qd - 2 * qt, h: qh, t: qt, taille: 0.6, seed: 23, matrice: M(qx + qw / 2 - qt / 2, 0, qz, Math.PI / 2), sol: true, v0: 0.6, v1: 1 });
panneaux.push({ w: qd - 2 * qt, h: qh, t: qt, taille: 0.6, seed: 24, matrice: M(qx - qw / 2 + qt / 2, 0, qz, -Math.PI / 2), sol: true, v0: 0.6, v1: 1 });
const toit = new THREE.Matrix4().makeTranslation(qx, qh + 0.15, qz)
  .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
  .multiply(new THREE.Matrix4().makeTranslation(0, -(qd + 0.3) / 2, 0));
// (toit : le haut de la bande du mur central, béton banché sans le tag)
panneaux.push({ w: qw + 0.3, h: qd + 0.3, t: 0.3, taille: 0.75, seed: 25, matrice: toit, sol: false, bas: 1, v0: 0.49, v1: 0.575 });

const materiau = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.92, metalness: 0 });
const t0 = performance.now();
const structure = creerStructure(monde, scene, panneaux, materiau);
const tConstruction = Math.round(performance.now() - t0);
const effets = creerEffets(scene);

// ---------- son (WebAudio, rien à télécharger) ----------
let ac = null;
function audio() {
  if (!ac) { try { ac = new AudioContext(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function bruit(dur, freq, vol, q = 0.7) {
  const a = audio(); if (!a) return;
  const n = a.sampleRate * dur, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
function boum(k = 1) {
  bruit(1.6, 900, 0.9 * k);
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.frequency.setValueAtTime(90, a.currentTime); o.frequency.exponentialRampToValueAtTime(30, a.currentTime + 0.5);
  g.gain.setValueAtTime(0.9 * k, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.7);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.8);
}

// ---------- armes ----------
let arme = 'roquette';
const projectiles = [];
let secousse = 0;
const ray = new THREE.Raycaster();
function viser(ndc) {
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([structure.mesh, sol], false);
  return hits[0] ? { p: hits[0].point.clone(), d: ray.ray.direction.clone() } : null;
}
function detoner(p, r, v, k) {
  effets.explosion(p, k);
  boum(k);
  const n = structure.exploser(p, r, v);
  if (n) setTimeout(() => bruit(1.2, 400, 0.5), 120);
  secousse = Math.max(secousse, 0.35 * k);
}
function tirer(cible) {
  if (!cible) return;
  const depart = camera.position.clone().add(new THREE.Vector3(0.4, -0.5, 0).applyQuaternion(camera.quaternion));
  if (arme === 'roquette') {
    const corps = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6), mat);
    corps.position.copy(depart);
    scene.add(corps);
    const dir = cible.p.clone().sub(depart).normalize();
    corps.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    projectiles.push({ k: 'roquette', o: corps, dir, but: cible.p.clone().addScaledVector(dir, -0.45), v: 48, tr: 0 });
    bruit(0.5, 2500, 0.4);
  } else if (arme === 'grenade') {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3d4a2c }));
    scene.add(g);
    projectiles.push({ k: 'grenade', o: g, a: depart, b: cible.p.clone().addScaledVector(cible.d, -0.25), t: 0, d: 1.1 });
  } else {
    // rafale : une balle par appel (le doigt tenu en tire 9 par seconde)
    effets.impact(cible.p);
    bruit(0.12, 3500, 0.35, 2);
    if (structure.balle(cible.p, cible.d)) effets.poussiere(cible.p);
  }
}
document.querySelectorAll('[data-arme]').forEach((b) => b.addEventListener('click', () => {
  arme = b.dataset.arme;
  document.querySelectorAll('[data-arme]').forEach((x) => x.classList.toggle('on', x === b));
}));
document.getElementById('rebatir').addEventListener('click', () => { if (structure.reconstruire()) bruit(1.4, 300, 0.35); });
// toucher bref = tirer ; glisser = tourner autour (OrbitControls)
let appui = null, rafale = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio();
  appui = { x: e.clientX, y: e.clientY, t: performance.now(), tenu: false };
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (appui && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 8) appui = null;
});
const ndcDe = (x, y) => new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
addEventListener('pointerup', (e) => {
  if (appui && !appui.tenu) tirer(viser(ndcDe(e.clientX, e.clientY)));
  appui = null;
});

// ---------- boucle ----------
const horloge = new THREE.Clock();
let msPhys = 0, fps = 60, txt = 0;
function boucle() {
  const dt = Math.min(horloge.getDelta(), 0.05);
  // rafale tenue : une balle toutes les 0,11 s là où le doigt est posé
  if (appui && arme === 'rafale' && performance.now() - appui.t > 180) {
    appui.tenu = true;
    rafale -= dt;
    if (rafale <= 0) { rafale = 0.11; tirer(viser(ndcDe(appui.x, appui.y))); }
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    if (pr.k === 'roquette') {
      const reste = pr.but.distanceTo(pr.o.position), pas = pr.v * dt;
      if (pas >= reste) { detoner(pr.but, 2.1, 12, 1); scene.remove(pr.o); projectiles.splice(i, 1); continue; }
      pr.o.position.addScaledVector(pr.dir, pas);
      if ((pr.tr -= dt) <= 0) { pr.tr = 0.025; effets.trainee(pr.o.position); }
    } else {
      pr.t += dt;
      const k = Math.min(1, pr.t / pr.d);
      pr.o.position.lerpVectors(pr.a, pr.b, k);
      pr.o.position.y += Math.sin(k * Math.PI) * 3.2;
      if (k >= 1 && (pr.t - pr.d) > 0.35) { detoner(pr.b, 1.5, 8, 0.75); scene.remove(pr.o); projectiles.splice(i, 1); }
    }
  }
  const t1 = performance.now();
  monde.step(dt);
  structure.update(dt);
  msPhys += (performance.now() - t1 - msPhys) * 0.1;
  effets.update(dt);
  // drapeau qui flotte
  const pa = etoffe.geometry.attributes.position, tt = performance.now() / 1000;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i) + 0.55; pa.setZ(i, Math.sin(x * 5 - tt * 6) * 0.08 * x); }
  pa.needsUpdate = true;
  controls.update();
  let dx = 0, dy = 0;
  if (secousse > 0) { secousse = Math.max(0, secousse - dt); dx = (Math.random() - 0.5) * secousse; dy = (Math.random() - 0.5) * secousse; camera.position.x += dx; camera.position.y += dy; }
  renderer.render(scene, camera);
  camera.position.x -= dx; camera.position.y -= dy;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  if ((txt -= dt) <= 0) {
    txt = 0.25;
    stats.textContent = `${structure.n} morceaux · ${structure.libres} détachés · ${structure.actifs()} en mouvement · physique ${msPhys.toFixed(1)} ms · ${fps.toFixed(0)} i/s · ${renderer.info.render.calls} appels`;
  }
  requestAnimationFrame(boucle);
}
boucle();
console.info(`🧱 Banc de destruction : ${structure.n} morceaux préparés en ${tConstruction} ms`);
// pour les bancs automatiques
window.__banc = { structure, monde, camera, controls, tirer: (x, y, z, a = 'roquette') => {
  arme = a;
  const p = new THREE.Vector3(x, y, z);
  tirer({ p, d: p.clone().sub(camera.position).normalize() });
}, renderer, scene, tConstruction };
})();
