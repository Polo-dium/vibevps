import * as THREE from 'three';
import { creerBombe, orienterBombe } from './guidage.js';
import { pasBombe } from '../../../shared/guidage.js';
import { makeTextTexture } from './utils.js';
import { CAP, PLACES, Y as Y_BRON } from '../../../shared/bron.js';
import { presDuBord, retour, versLyon } from '../../../shared/alpes.js';
import { BORD, HELICE, RAFALE, mach } from '../player/vol.js';
import { MAP } from './mapScale.js';
import { sentinelle } from './sentinelles.js';
import { creerRafale, OEIL_RAFALE } from './rafale.js';
import { creerTigre, OEIL_TIGRE, PANIERS } from './tigre.js';
import { creerHelicoPolice, VUE_POLICE } from './helicoPolice.js';
import { creerPhare } from './phareAerien.js';
import { codePhare } from '../../../shared/gestes-reseau.js';
import { TIGRE } from '../player/volHelico.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { creerSouffle, majSouffle } from '../player/chargeG.js';
import { voileG } from '../ui/voileG.js';
import { audio } from '../audio.js';

// L'aviation lyonnaise ✈️
// - L'avion-banderole qui tourne au-dessus de la ville, calé sur Date.now()
//   (horloge partagée : même position chez tous les joueurs, zéro trafic
//   réseau — même motif que le silure et le cycle jour/nuit).
// - L'aérodrome de l'Est (le Lyon-Bron du pauvre) : piste, tour, hangar,
//   manche à air, et des avions PILOTABLES à quatre axes : gaz, lacet,
//   tangage et roulis (physique dans player/controls.js, branche `v.plane`).

// Clin d'œil au silure géant qui remonte le Rhône toutes les 4 minutes
const BANNER_TEXT = 'BAIGNADE INTERDITE : LE SILURE A ENCORE FAIM 🐟';

// Petit coucou low-poly en primitives, nez vers -z (comme les voitures).
// Réutilisé par remotes.js pour afficher les pilotes distants (veh: 2).
export function buildPlaneModel(color = 0xd23b3b) {
  const group = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color });
  const cream = new THREE.MeshLambertMaterial({ color: 0xf0ead8 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2e36 });

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  // Fuselage + capot + nez
  add(new THREE.CylinderGeometry(0.55, 0.4, 4.6, 8), body, 0, 1.15, 0.2, Math.PI / 2);
  add(new THREE.SphereGeometry(0.56, 8, 6), body, 0, 1.15, -2.05);
  // Verrière
  add(new THREE.SphereGeometry(0.42, 8, 6), dark, 0, 1.62, -0.7);
  // Aile parasol + haubans — montée haut exprès : depuis le siège (œil à
  // 1,74, bord d'attaque à ~31° au-dessus de l'axe), elle n'occupe que le
  // tout haut de l'écran, au niveau du bouton caméra, sans gêner l'horizon.
  add(new THREE.BoxGeometry(7.4, 0.14, 1.5), cream, 0, 2.26, -0.5);
  // Intrados teinté + bord d'attaque sombre : vus du siège à contre-jour,
  // ils empêchent l'aile de se fondre dans le bleu du ciel.
  const underside = add(
    new THREE.PlaneGeometry(7.4, 1.5),
    new THREE.MeshLambertMaterial({ color: 0xcfc8b4 }),
    0, 2.185, -0.5, Math.PI / 2
  );
  underside.userData.noShadow = true;
  add(new THREE.BoxGeometry(7.4, 0.06, 0.08), dark, 0, 2.21, -1.24);
  add(new THREE.BoxGeometry(0.09, 1.3, 0.09), cream, -1.6, 1.62, -0.5, 0, 0, 0.5);
  add(new THREE.BoxGeometry(0.09, 1.3, 0.09), cream, 1.6, 1.62, -0.5, 0, 0, -0.5);
  // Empennage : dérive + plan fixe
  add(new THREE.BoxGeometry(0.12, 1.05, 0.9), body, 0, 1.85, 2.25);
  add(new THREE.BoxGeometry(2.5, 0.1, 0.8), cream, 0, 1.45, 2.3);
  // Poste de pilotage, visible en vue embarquée (l'œil est DANS la
  // verrière : ses faces arrière sont éliminées, la vue reste dégagée) :
  // tableau de bord penché vers le pilote, trois cadrans et le manche.
  // (Le tableau dépasse du DOS du fuselage — dessous il serait invisible,
  // caché par la peau de la carlingue dont le haut culmine vers y=1,6.)
  const dash = add(new THREE.BoxGeometry(0.5, 0.14, 0.07), dark, 0, 1.58, -0.98, -0.3);
  const gaugeMat = new THREE.MeshLambertMaterial({ color: 0xd8e4d8, emissive: 0x2c4030 });
  for (const dx of [-0.14, 0, 0.14]) {
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), gaugeMat);
    gauge.position.set(dx, 1.62, -0.935);
    gauge.rotation.x = Math.PI / 2 - 0.3;
    group.add(gauge);
  }
  group.userData.dash = dash;
  // Hélice (tourne : voir les updatables) + casserole
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.06), dark);
  prop.position.set(0, 1.15, -2.55);
  group.add(prop);
  group.userData.prop = prop;
  add(new THREE.SphereGeometry(0.18, 6, 6), dark, 0, 1.15, -2.6);
  // Deux mitrailleuses de capot, derrière le disque de l'hélice. Les points
  // de sortie servent aussi à faire partir les traceurs exactement des tubes.
  for (const dx of [-0.23, 0.23]) {
    add(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 8), dark,
      dx, 1.42, -2.18, Math.PI / 2);
  }
  group.userData.gunMuzzles = [
    new THREE.Vector3(-0.23, 1.42, -2.58),
    new THREE.Vector3(0.23, 1.42, -2.58),
  ];
  // Train d'atterrissage
  for (const dx of [-0.85, 0.85]) {
    add(new THREE.BoxGeometry(0.08, 0.7, 0.08), dark, dx, 0.5, -0.9, 0, 0, dx > 0 ? -0.35 : 0.35);
    add(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 8), dark, dx * 1.1, 0.26, -0.9, 0, 0, Math.PI / 2);
  }
  add(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8), dark, 0, 0.16, 2.3, 0, 0, Math.PI / 2);

  return group;
}

// Mirage 2000 low-poly : fuselage long, aile delta, entrées d'air latérales
// et tuyère. Le nez pointe vers -z, comme les autres véhicules du jeu.
// (n'est plus que le repli du Rafale, world/rafale.js, tant que son fichier n'est pas là)
export function buildMirageModel(color = 0xb8c5d2) {
  const group = new THREE.Group();
  const body = new THREE.MeshPhongMaterial({
    color, shininess: 65, specular: 0xdde8ef, side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshLambertMaterial({ color: 0x252d36 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x315a72, shininess: 95, specular: 0xccecff });
  const accent = new THREE.MeshLambertMaterial({ color: 0x6f7f8d });
  const exhaust = new THREE.MeshBasicMaterial({
    color: 0xff7b2f, transparent: true, opacity: 0.38,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6b20, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xb9eaff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  add(new THREE.CylinderGeometry(0.55, 0.82, 7.2, 12), body, 0, 0.92, -0.25, Math.PI / 2);
  // La base du nez reprend exactement le rayon avant (0,82) et rejoint le
  // fuselage à z=-3,85 : plus de disque plat ni de marche entre les deux.
  add(new THREE.ConeGeometry(0.82, 3.3, 12), body, 0, 0.92, -5.5, -Math.PI / 2);
  add(new THREE.CylinderGeometry(0.72, 0.62, 0.65, 12), dark, 0, 0.92, 3.7, Math.PI / 2);
  // Bulle du cockpit posée SUR le dos du fuselage (sommet ~1,65) : la tête
  // du pilote loge dans le verre, à l'extérieur du cylindre.
  const canopy = add(new THREE.SphereGeometry(0.5, 12, 8), glass, 0, 1.62, -1.45, 0.12, 0, 0);
  canopy.scale.set(0.78, 0.72, 1.55);
  // Poste de pilotage (vue embarquée : l'œil est dans la bulle, dont les
  // faces arrière sont éliminées) : casquette d'instruments au ras du
  // fuselage (le corps est DoubleSide : plus bas, le tableau serait noyé
  // dans la peau de la carlingue) + petite glace de HUD.
  add(new THREE.BoxGeometry(0.44, 0.12, 0.07), dark, 0, 1.68, -1.98, -0.35);
  const hudMat = new THREE.MeshLambertMaterial({ color: 0x9fe8c0, emissive: 0x1f5c38 });
  add(new THREE.PlaneGeometry(0.12, 0.09), hudMat, 0, 1.82, -1.92, -0.25);

  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -2.6,  -5.1, 0, 2.25,  0, 0, 1.25,
    0, 0, -2.6,   0, 0, 1.25,   5.1, 0, 2.25,
  ], 3));
  wingGeo.computeVertexNormals();
  add(wingGeo, body, 0, 0.83, 0);
  // Dérive en prisme triangulaire rectangle : base horizontale, bord de
  // fuite vertical et bord d'attaque incliné, au lieu de l'ancien pavé qui
  // se lisait comme un trapèze depuis l'arrière.
  const tailGeo = new THREE.BufferGeometry();
  const tx = 0.085, tailH = 2.15, tailL = 2.4;
  tailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -tx, 0, -tailL / 2,  -tx, 0, tailL / 2,  -tx, tailH, tailL / 2,
     tx, 0, -tailL / 2,   tx, 0, tailL / 2,   tx, tailH, tailL / 2,
  ], 3));
  tailGeo.setIndex([
    0, 2, 1,  3, 4, 5,
    0, 1, 4,  0, 4, 3,
    1, 2, 5,  1, 5, 4,
    2, 0, 3,  2, 3, 5,
  ]);
  tailGeo.computeVertexNormals();
  add(tailGeo, body, 0, 0.86, 2.2);
  add(new THREE.BoxGeometry(1.15, 0.42, 1.55), accent, -0.86, 0.82, -0.55, 0.08, 0, 0.04);
  add(new THREE.BoxGeometry(1.15, 0.42, 1.55), accent, 0.86, 0.82, -0.55, 0.08, 0, -0.04);
  // Bouches sombres des entrées d'air, lisibles de face.
  add(new THREE.BoxGeometry(0.72, 0.25, 0.035), dark, -0.86, 0.83, -1.34, 0, 0.05, 0.03);
  add(new THREE.BoxGeometry(0.72, 0.25, 0.035), dark, 0.86, 0.83, -1.34, 0, -0.05, -0.03);
  // Anneau de tuyère et cœur chaud visible depuis l'arrière.
  add(new THREE.TorusGeometry(0.43, 0.075, 8, 18), dark, 0, 0.92, 4.03);
  add(new THREE.CircleGeometry(0.35, 18), exhaust, 0, 0.92, 4.035);
  // Deux cônes additifs forment la postcombustion. Leur base est recalée sur
  // la tuyère pendant l'animation pour que la flamme s'allonge sans flotter.
  const flameOuter = add(
    new THREE.ConeGeometry(0.43, 2.2, 12, 1, true), flameOuterMat,
    0, 0.92, 5.135, Math.PI / 2
  );
  const flameInner = add(
    new THREE.ConeGeometry(0.25, 1.55, 10, 1, true), flameInnerMat,
    0, 0.92, 4.81, Math.PI / 2
  );
  flameOuter.visible = false;
  flameInner.visible = false;
  flameOuter.userData.noShadow = true;
  flameInner.userData.noShadow = true;
  group.userData.jetFlames = {
    outer: flameOuter, inner: flameInner, power: 0, time: Math.random() * 10,
  };
  // Feux de navigation aux extrémités de l'aile delta.
  add(new THREE.SphereGeometry(0.075, 7, 5), new THREE.MeshBasicMaterial({ color: 0x46ff74 }), -5.02, 0.86, 2.19);
  add(new THREE.SphereGeometry(0.075, 7, 5), new THREE.MeshBasicMaterial({ color: 0xff3b36 }), 5.02, 0.86, 2.19);
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.95, 8), dark, -0.44, 0.77, -4.0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.95, 8), dark, 0.44, 0.77, -4.0, Math.PI / 2);
  group.userData.gunMuzzles = [
    new THREE.Vector3(-0.44, 0.77, -4.55),
    new THREE.Vector3(0.44, 0.77, -4.55),
  ];
  return group;
}

export function updateMirageFlame(group, targetPower, dt) {
  const flame = group?.userData?.jetFlames;
  if (!flame) return;
  const target = THREE.MathUtils.clamp(Number(targetPower) || 0, 0, 1);
  flame.power += (target - flame.power) * (1 - Math.exp(-7 * Math.max(0, dt)));
  flame.time += Math.max(0, dt);
  const power = flame.power;
  const visible = power > 0.012;
  flame.outer.visible = visible;
  flame.inner.visible = visible;
  if (!visible) return;

  const flicker = 0.94 + Math.sin(flame.time * 31) * 0.035 + Math.sin(flame.time * 53) * 0.025;
  const outerLength = (0.1 + power * 0.9) * flicker;
  const innerLength = (0.13 + power * 0.87) * (1.02 - Math.sin(flame.time * 43) * 0.035);
  const outerRadius = 0.67 + power * 0.35;
  const innerRadius = 0.62 + power * 0.28;
  flame.outer.scale.set(outerRadius, outerLength, outerRadius);
  flame.inner.scale.set(innerRadius, innerLength, innerRadius);
  flame.outer.position.z = 4.035 + 1.1 * outerLength;
  flame.inner.position.z = 4.04 + 0.775 * innerLength;
  flame.outer.material.opacity = 0.12 + power * 0.5;
  flame.inner.material.opacity = 0.18 + power * 0.58;
}

// Modèle réduit d'environ un mètre d'envergure, lisible malgré sa petite
// taille grâce au contraste rouge/blanc. Ne possède aucun armement.
export function buildRcPlaneModel() {
  const group = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xe63832 });
  const white = new THREE.MeshLambertMaterial({ color: 0xf0eee5 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x20252b });
  const glass = new THREE.MeshPhongMaterial({ color: 0x4b768b, shininess: 80 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    group.add(mesh);
    return mesh;
  };
  add(new THREE.CylinderGeometry(0.065, 0.09, 0.68, 8), red, 0, 0.13, 0, Math.PI / 2);
  add(new THREE.SphereGeometry(0.07, 8, 6), red, 0, 0.13, -0.36);
  add(new THREE.BoxGeometry(1.0, 0.025, 0.18), white, 0, 0.18, -0.05);
  add(new THREE.BoxGeometry(0.34, 0.018, 0.12), white, 0, 0.17, 0.3);
  add(new THREE.BoxGeometry(0.025, 0.22, 0.16), red, 0, 0.27, 0.29);
  add(new THREE.SphereGeometry(0.055, 8, 5), glass, 0, 0.205, -0.13);
  const prop = add(new THREE.BoxGeometry(0.025, 0.32, 0.012), dark, 0, 0.13, -0.43);
  group.userData.prop = prop;
  for (const dx of [-0.16, 0.16]) {
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 8), dark, dx, 0.035, 0.05, 0, 0, Math.PI / 2);
  }
  return group;
}

// --- L'avion-banderole ----------------------------------------------------
export function buildBannerPlane(ctx) {
  const bound = ctx.worldBound ?? 140;
  const R = Math.max(110, Math.min(bound * 0.45, 430)); // rayon du circuit
  const ALT = bound > 600 ? 150 : 92;

  const plane = buildPlaneModel(0xe8b73a); // jaune poste, ça se voit de loin
  plane.scale.setScalar(1.7);
  ctx.scene.add(plane);

  // Deux faces séparées (et pas DoubleSide) : le texte se lit à l'endroit
  // des deux côtés de la banderole. Format GÉANT, lisible depuis Bellecour.
  const bannerGeo = new THREE.PlaneGeometry(80, 9.2);
  const bannerMat = new THREE.MeshBasicMaterial({ map: makeBannerTexture(BANNER_TEXT) });
  const banner = new THREE.Group();
  for (const s of [1, -1]) {
    const face = new THREE.Mesh(bannerGeo, bannerMat);
    face.position.z = s * 0.05;
    face.rotation.y = s > 0 ? 0 : Math.PI;
    face.userData.noShadow = true;
    banner.add(face);
  }
  ctx.scene.add(banner);
  // Corde entre la queue et la banderole
  const rope = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 12),
    new THREE.MeshBasicMaterial({ color: 0x333333 })
  );
  ctx.scene.add(rope);

  const PERIOD = 150000; // un tour de ville en 2 min 30
  ctx.updatables.push((dt) => {
    const now = Date.now();
    const t = ((now % PERIOD) / PERIOD) * Math.PI * 2;
    const x = Math.cos(t) * R, z = Math.sin(t) * R;
    const ry = Math.PI - t; // cap tangent au cercle (nez vers -z quand ry=0)
    const alt = ALT + Math.sin(now / 4000) * 3; // léger vol ondulé
    plane.position.set(x, alt, z);
    plane.rotation.set(0, ry, 0.16); // inclinaison dans le virage
    plane.userData.prop.rotation.z += dt * 32;

    // La banderole (géante) suit, 50 m derrière, avec un petit flottement
    const fx = -Math.sin(ry), fz = -Math.cos(ry); // direction de vol
    const flap = Math.sin(now / 700) * 0.05;
    banner.position.set(x - fx * 50, alt + 0.4 + Math.sin(now / 900) * 0.5, z - fz * 50);
    banner.rotation.set(0, ry + Math.PI / 2 + flap, 0);
    rope.position.set(x - fx * 7, alt + 0.9, z - fz * 7);
    rope.rotation.set(0, ry, 0);
  });
}

// --- L'aérodrome de l'Est + avions pilotables ------------------------------
/** vraie ville avec le pays autour (couronne.js) : l'aérodrome est à Bron, à sa vraie place (bron.js bâtit le décor) */
export const aBron = (ctx) => !ctx.ville && !!ctx.worldBound && !!ctx.terrainMesh && !new URLSearchParams(location.search).has('nocouronne');
function buildBron(ctx) {
  const [ax, az] = PLACES.arrivee; ctx.airport = { x: ax, z: az, bron: true, cap: CAP.est };
  ctx.pois?.push({ id: 'aeroport', nom: 'Aérodrome de Lyon-Bron', emoji: '✈️', x: ax, z: az });
  [0xd23b3b, 0x2e6fd8, 0x3da05a].forEach((c, i) => makeFlyablePlane(ctx, ...PLACES[`plane-${i}`], CAP.est, c, { id: `plane-${i}`, sol: Y_BRON }));
  makeFlyablePlane(ctx, ...PLACES.mirage, CAP.est, 0xb7c4cf, { id: 'mirage', jet: true, sol: Y_BRON });
  { // un pilote de chasse au pied de son avion, un soldat qui garde l'aérodrome (modèles de Polo, world/sentinelles.js)
    const [x, z] = PLACES.mirage, c = Math.cos(CAP.est), s = Math.sin(CAP.est), a = (avant, cote) => ({ x: x - s * avant + c * cote, y: Y_BRON, z: z - c * avant - s * cote });
    sentinelle(ctx, { nom: 'pilote-de-chasse', avatar: 'aviateur', ...a(5.6, -3.4), cap: CAP.est + 2.5, look: { shirt: 0x4a5540, pants: 0x4a5540, hair: 0x2a2320, style: 'casquette', veste: false } });
    sentinelle(ctx, { nom: 'soldat-de-garde', avatar: 'soldat', ...a(-9.5, 6.5), cap: CAP.est + 3.0, variante: 6, clips: [null, 'look', 'wait'], look: { shirt: 0x56603f, pants: 0x56603f, hair: 0x2a2320, style: 'casquette', veste: false } });
  }
  makeFlyablePlane(ctx, ...PLACES.tigre, CAP.est, 0x4c5a44, { id: 'tigre', helico: true, sol: Y_BRON });
  makeFlyablePlane(ctx, ...PLACES.police, CAP.est, 0x2458a8, { id: 'police', helico: true, police: true, sol: Y_BRON });
  makeRemoteControlPlane(ctx, ...PLACES.rc, CAP.est, Y_BRON);
}

export function buildAirport(ctx) {
  if (aBron(ctx)) { buildBron(ctx); return; }
  const bound = ctx.worldBound ?? 140;
  const big = bound > 600;
  const ax = big ? bound - 280 * MAP.k : 132; // bien à l'EST de la ville
  const az = big ? 280 * MAP.k : 60;
  const L = big ? 230 : 130; // longueur de piste (nord-sud)

  ctx.pois?.push({ id: 'aeroport', nom: "Aérodrome de l'Est", emoji: '✈️', x: ax, z: az });
  ctx.airport = { x: ax, z: az }; // consommé par le Grand Prix du ciel

  // Tarmac (plateforme légèrement surélevée : couvre l'herbe en dessous)
  const tarmac = new THREE.Mesh(
    new THREE.BoxGeometry(64, 0.16, L + 36),
    new THREE.MeshLambertMaterial({ color: 0x565b60 })
  );
  tarmac.position.set(ax - 8, 0.08, az);
  ctx.scene.add(tarmac);

  // Piste + ligne médiane pointillée + seuils
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(13, L),
    new THREE.MeshLambertMaterial({ color: 0x33373b })
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(ax, 0.18, az);
  ctx.scene.add(runway);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe8e8e0 });
  const dashGeo = new THREE.PlaneGeometry(0.6, 4);
  for (let z = az - L / 2 + 8; z < az + L / 2 - 8; z += 11) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(ax, 0.2, z);
    dash.userData.noShadow = true;
    ctx.scene.add(dash);
  }
  const seuilGeo = new THREE.PlaneGeometry(11, 2.2);
  for (const s of [-1, 1]) {
    const seuil = new THREE.Mesh(seuilGeo, dashMat);
    seuil.rotation.x = -Math.PI / 2;
    seuil.position.set(ax, 0.2, az + s * (L / 2 - 3));
    ctx.scene.add(seuil);
  }
  // Balisage : plots émissifs le long des bords (visibles de nuit)
  const lampGeo = new THREE.BoxGeometry(0.35, 0.3, 0.35);
  const lampMat = new THREE.MeshLambertMaterial({ color: 0xffc24d, emissive: 0xcc8a20 });
  for (let z = az - L / 2; z <= az + L / 2; z += 14) {
    for (const s of [-7.2, 7.2]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(ax + s, 0.3, z);
      ctx.scene.add(lamp);
    }
  }

  // Tour de contrôle
  const tx = ax - 26, tz = az - L / 2 + 26;
  const fut = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 2, 11, 8),
    new THREE.MeshLambertMaterial({ color: 0xd8d3c6 })
  );
  fut.position.set(tx, 5.5, tz);
  ctx.scene.add(fut);
  const vigie = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 2.2, 2.6, 8),
    new THREE.MeshPhongMaterial({ color: 0x7fb8d8, specular: 0xe8f4fa, shininess: 70 })
  );
  vigie.position.set(tx, 12, tz);
  ctx.scene.add(vigie);
  const toit = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 1.2, 8),
    new THREE.MeshLambertMaterial({ color: 0xb0432f })
  );
  toit.position.set(tx, 13.9, tz);
  ctx.scene.add(toit);
  ctx.colliders.push({ minX: tx - 2, maxX: tx + 2, minY: 0, maxY: 13, minZ: tz - 2, maxZ: tz + 2 });

  // Hangar en tôle + enseigne
  const hx = ax - 28, hz = az + 14;
  const hangar = new THREE.Mesh(
    new THREE.CylinderGeometry(6.5, 6.5, 18, 10, 1, false, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0x8a9099 })
  );
  hangar.rotation.x = Math.PI / 2; // demi-cylindre couché, axe nord-sud
  hangar.position.set(hx, 0.1, hz);
  ctx.scene.add(hangar);
  ctx.colliders.push({ minX: hx - 6.5, maxX: hx + 6.5, minY: 0, maxY: 6.5, minZ: hz - 9, maxZ: hz + 9 });
  const enseigne = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 1.6),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('AÉRO-GONES', { color: '#7fd8ff' }), transparent: true })
  );
  enseigne.position.set(hx + 6.6, 5, hz);
  enseigne.rotation.y = Math.PI / 2;
  enseigne.userData.noShadow = true;
  ctx.scene.add(enseigne);

  // Manche à air
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6, 6),
    new THREE.MeshLambertMaterial({ color: 0xcfd4da }));
  mat.position.set(ax + 12, 3, az - L / 2 + 10);
  ctx.scene.add(mat);
  const manche = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 8, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }));
  manche.rotation.z = Math.PI / 2;
  manche.position.set(ax + 13.2, 5.8, az - L / 2 + 10);
  ctx.scene.add(manche);
  ctx.updatables.push(() => {
    manche.rotation.y = Math.sin(Date.now() / 2600) * 0.5; // le vent tourne
  });

  // Les coucous pilotables, garés face à la piste. Chacun a un identifiant
  // stable (id) : c'est ce qui permet aux autres joueurs de voir où il a
  // été reposé et de le prendre à leur tour (voir onPlaneTake/onPlanePark).
  const colors = [0xd23b3b, 0x2e6fd8, 0x3da05a];
  colors.forEach((c, i) => {
    makeFlyablePlane(ctx, ax - 17, az - 22 + i * 22, -Math.PI / 2, c, { id: `plane-${i}` });
  });
  // Le Rafale est garé plus loin sur le tarmac pour rester accessible sans
  // bloquer les trois avions à hélice.
  makeFlyablePlane(ctx, ax - 18, az + 70, -Math.PI / 2, 0xb7c4cf, { id: 'mirage', jet: true });
  // Petit terrain d'aéromodélisme sur le bord du tarmac.
  makeRemoteControlPlane(ctx, ax - 29, az - 45, -Math.PI / 2);
}

function makeRemoteControlPlane(ctx, px, pz, ry, sol = null) {
  const group = buildRcPlaneModel();
  group.scale.setScalar(1.5); // envergure ~1,5 m : le modèle se voit de loin
  const ground = sol ?? ctx.terrainHeight?.(px, pz) ?? 0;
  const launch = new THREE.Vector3(px, ground + 0.04, pz);
  let launchHeading = ry;
  group.position.copy(launch);
  group.rotation.y = ry;
  ctx.scene.add(group);

  // Pupitre de radiocommande placé à côté du modèle.
  const consoleGroup = new THREE.Group();
  const consoleMat = new THREE.MeshLambertMaterial({ color: 0x303944 });
  const screenMat = new THREE.MeshLambertMaterial({ color: 0x4dd9ca, emissive: 0x0b514c });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.46), consoleMat);
  panel.position.y = 1.05;
  panel.rotation.x = -0.22;
  consoleGroup.add(panel);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.025, 0.22), screenMat);
  screen.position.set(0, 1.15, -0.03);
  screen.rotation.x = -0.22;
  consoleGroup.add(screen);
  for (const x of [-0.24, 0.24]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.0, 0.07), consoleMat);
    leg.position.set(x, 0.5, 0);
    consoleGroup.add(leg);
  }
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.75, 6),
    new THREE.MeshLambertMaterial({ color: 0xd7dde3 })
  );
  antenna.position.set(0.28, 1.48, 0.12);
  antenna.rotation.z = -0.22;
  consoleGroup.add(antenna);
  consoleGroup.position.set(px - 1.6, ground, pz + 0.4);
  ctx.scene.add(consoleGroup);

  const car = {
    heading: ry, speed: 0, pitch: 0, roll: 0, throttle: 0,
    plane: true, rcPlane: true, remoteControl: true,
    position: launch.clone(), velocity: new THREE.Vector3(),
    thirdPerson: false, camMode: 'sol', camBack: 3.8, camUp: 1.5,
    // Vue embarquée : caméra reculée derrière la dérive, tout le modèle
    // (carlingue + ailes) reste visible devant, solidaire de la cellule.
    // (Cotes ×1,5 : le modèle fait maintenant 1,5 m d'envergure.)
    cockpit: { x: 0, y: 0.78, z: 1.85 },
    maxSpeed: 14, acceleration: 1.6, ceiling: 180,
    controlSpeed: 5, takeoffSpeed: 4, groundPitchMax: 0.42,
    stallSpeed: 2.5, liftRange: 5.5, velocityResponse: 3.2,
    collisionRadius: 0.55,
  };
  let controlling = false;

  // École de pilotage, étape 1 : le premier vol valide chaque commande puis
  // le décollage. Le brevet RC ouvre ensuite les avions grandeur nature.
  const training = { gaz: false, lacet: false, tangage: false, roulis: false, decollage: false };
  const trainingDone = () => Object.values(training).every(Boolean);

  function resetModel() {
    car.speed = 0;
    car.throttle = 0;
    car.velocity.set(0, 0, 0);
    car.position.copy(launch);
    car.heading = launchHeading;
    car.pitch = car.roll = 0;
    car.orientation = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, launchHeading, 0, 'YXZ')
    );
    car.thirdPerson = false;
    car.camMode = 'sol'; // on redécolle toujours avec la vue du pilote au sol
    group.position.copy(launch);
    group.quaternion.copy(car.orientation);
  }

  function refreshGateLabel() {
    gate.label = controlling
      ? 'E — Ranger la radiocommande'
      : ctx.hasInventoryItem?.('rc-plane')
        ? 'E — Piloter l’avion radiocommandé'
        : 'E — Récupérer l’avion radiocommandé';
  }

  function startAt(x = px, z = pz, heading = ry) {
    if (controlling) return;
    launchHeading = heading;
    launch.set(x, (sol != null && x === px && z === pz ? sol : ctx.terrainHeight?.(x, z) ?? 0) + 0.04, z);
    controlling = true;
    resetModel();
    refreshGateLabel();
    ctx.startDrive?.(car, group);
    ctx.notify?.(ctx.hasInventoryItem?.('brevet-rc')
      ? '📡 Avion RC : mêmes manches, 50 km/h max · H/CAM change de vue (pilote au sol, poursuite, embarquée) · SAUTER pour revenir au joueur.'
      : '🎓 Leçon de pilotage — GAZ : Z/S (manche gauche ↕) · LACET : Q/D (manche gauche ↔) · TANGAGE/ROULIS : flèches (manche droit). Décolle et essaie chaque commande pour obtenir ton brevet !');
  }

  function stop() {
    if (!controlling) return;
    controlling = false;
    ctx.stopDrive?.(car, group);
    resetModel();
    refreshGateLabel();
  }

  const gate = {
    x: consoleGroup.position.x, z: consoleGroup.position.z, r: 4.5,
    label: '',
    action: () => {
      if (!controlling) {
        if (!ctx.hasInventoryItem?.('rc-plane')) ctx.onRcPlanePickup?.();
        startAt(px, pz, ry);
      } else {
        stop();
      }
    },
  };
  refreshGateLabel();
  // L'inventaire peut déployer le modèle devant le joueur sans qu'il ait à
  // retourner au pupitre de l'aéroport. Il reste toutefois nécessaire de le
  // découvrir une première fois sur place.
  ctx.rcPlaneController = {
    startAt,
    stop,
    get active() { return controlling; },
  };
  ctx.interactables.push(gate);
  ctx.pois?.push({ id: 'avion-rc', nom: 'Avion radiocommandé', emoji: '📡', x: px, z: pz });
  ctx.abortRides?.push(() => {
    if (!controlling) return;
    controlling = false;
    resetModel();
    refreshGateLabel();
  });

  ctx.updatables.push((dt) => {
    group.userData.prop.rotation.z += dt * (controlling ? 12 + car.speed * 4 : 2);
    if (!controlling) return;
    group.position.copy(car.position);
    if (car.orientation) group.quaternion.copy(car.orientation);

    // Validation de la leçon : les taux ne montent que sous une vraie
    // commande, l'élève doit donc réellement toucher à tout pour valider.
    if (!ctx.hasInventoryItem?.('brevet-rc') && !trainingDone()) {
      const check = (key, ok, label) => {
        if (training[key] || !ok) return;
        training[key] = true;
        if (!trainingDone()) ctx.notify?.(`✅ ${label}`);
      };
      check('gaz', car.throttle > 0.3, 'Gaz maîtrisés');
      check('lacet', Math.abs(car.yawRate ?? 0) > 0.22, 'Lacet testé');
      check('tangage', Math.abs(car.pitchRate ?? 0) > 0.3, 'Tangage testé');
      check('roulis', Math.abs(car.rollRate ?? 0) > 0.5, 'Roulis testé');
      check('decollage', car.position.y > launch.y + 6, 'Décollage réussi');
      if (trainingDone()) ctx.onBrevet?.('rc');
    }
  });
}

// Avion pilotable : même recette que les voitures (ctx.startDrive/stopDrive,
// caméra de poursuite), mais la branche `plane` de controls.js donne les gaz
// et l'altitude. Le modèle suit le joueur pendant le vol.
// `sol` : hauteur du parking quand il est SOUS le relief (hangar du fort) ; `libre` : pas de brevet
// demandé ; `plafond` ; `label` ; `pilote(car, groupe, dt)` : appelé à chaque image de vol (aide au
// décollage). → { groupe, car, auVol(), ramener() }
export function makeFlyablePlane(ctx, px, pz, ry, color, { jet = false, helico = false, police = false, id, sol = null, libre = false, plafond = null, label = null, pilote = null, discret = false } = {}) {
  const group = police ? creerHelicoPolice() : helico ? creerTigre() : jet ? creerRafale({ repli: buildMirageModel(color) }) : buildPlaneModel(color);
  const boite = helico ? heliBox : jet ? jetBox : planeBox, R_PORTE = jet || helico ? 6 : 4.2;
  const gy = sol ?? ctx.terrainHeight?.(px, pz) ?? 0, INVITE = label ?? (police ? 'E — Piloter l’hélicoptère de police' : helico ? 'E — Piloter le Tigre' : jet ? 'E — Piloter le Rafale' : "E — Piloter l'avion");
  const solEn = (x, z) => (sol != null && Math.hypot(x - px, z - pz) < 12 ? sol : ctx.terrainHeight?.(x, z) ?? 0);
  group.position.set(px, gy, pz);
  group.rotation.y = ry;
  ctx.scene.add(group);

  let box = boite(px, pz, gy, ry);
  ctx.colliders.push(box);

  const car = {
    heading: ry, speed: 0,
    pitch: 0, roll: 0, throttle: 0,
    plane: true, jet, helico, police, thirdPerson: true,
    onFigure: helico ? (n) => { audio?.ping?.(); ctx.notify?.(`🚁 ${n} !`, 2200); } : undefined,
    camBack: helico ? 19 : jet ? 23 : 13, camUp: helico ? 7.2 : jet ? 6.8 : 5.2, camVise: helico ? 4.9 : jet ? 2.3 : 1.1,
    sortie: jet || helico ? { cote: -2.6, avant: 4.2 } : undefined, // au pied du cockpit, à gauche
    groundPitchMax: jet ? 0.2 : undefined, // plus cabré, les tuyères touchent la piste
    // Siège du pilote, dans la verrière : capot/nez visibles devant, ailes
    // sur les côtés, tableau de bord au premier plan (vue embarquée).
    // L'œil reste DANS la verrière (faces arrière éliminées → vue dégagée)
    // et sous l'aile haute du coucou pour la garder visible en plafond.
    // Rafale : siège sous la verrière (world/rafaleCockpit.js, visée tête haute).
    cockpit: police ? VUE_POLICE : helico ? OEIL_TIGRE : jet ? OEIL_RAFALE : { x: 0, y: 1.74, z: -0.5 },
    pencher: police ? [[0.1, 0.2], 0.05] : helico ? [0.2, 0.05] : jet ? [0.2, 0.05] : [0.12, 0.03], // la tête, en regardant de côté [m vers la vitre (à gauche, à droite), m vers l'avant]
    maxSpeed: jet ? RAFALE.sol : 68, // (Rafale : la vraie, selon l'altitude — player/vol.js)
    acceleration: jet ? 1.05 : 0.72,
    ceiling: plafond ?? (helico ? TIGRE.plafond : jet ? RAFALE.plafond : HELICE.plafond),
  };
  let driving = false, tenu = false, voilait = false, prevenu = false, classe = false;
  const souffle = creerSouffle(), mur = jet ? murDuSon(group) : null; let bordDit = 0;
  let gunCooldown = 0;
  let lastBombAt = -Infinity;
  const bombs = [];
  const gunDirection = new THREE.Vector3(), vraie = new THREE.Vector3(), avant = new THREE.Vector3(), _v = new THREE.Vector3(), _pas = new THREE.Vector3();
  // Avion abandonné en plein vol : il continue seul sur sa trajectoire
  // (balistique) puis explose à l'impact, comme la bombe du jet.
  let ditch = null;

  function park() {
    driving = false; rendu();
    car.trigger = false;
    ctx.ejectPlane = null;
    gate.label = INVITE;
    // L'avion se pose là où on l'a laissé (au sol, même si on saute en vol)
    const gx = group.position.x, gz = group.position.z;
    const ground = ctx.terrainHeight?.(gx, gz) ?? 0;
    group.position.y = Math.max(0, ground); poserBorne(group.position.y);
    group.rotation.set(0, car.heading, 0);
    gate.x = gx;
    gate.z = gz;
    box = boite(gx, gz, group.position.y, car.heading);
    ctx.colliders.push(box);
    // Les autres joueurs doivent voir l'avion à son nouvel endroit et
    // pouvoir le prendre à leur tour.
    if (id) ctx.onPlanePark?.(id, gx, gz, car.heading);
  }

  // --- Écho réseau : un AUTRE joueur a pris/reposé cet avion --------------
  // (rien à faire si c'est MOI qui le pilote — mon propre état fait foi).
  let remoteHeld = false;
  function applyRemoteTake() {
    if (driving) return;
    remoteHeld = true;
    // forceHidden : le masquage par distance ne doit pas le réafficher quand
    // on s'approche — il est en vol chez quelqu'un d'autre (voir culling.js).
    group.userData.forceHidden = true;
    group.visible = false;
    ctx.colliders.remove?.(box);
    gate.r = 0; // injoignable tant qu'il est entre d'autres mains
  }
  function applyRemotePark(x, z, heading) {
    if (driving) return;
    remoteHeld = false;
    group.userData.forceHidden = false;
    group.visible = true;
    gate.r = R_PORTE;
    const gx = x ?? px, gz = z ?? pz, gry = heading ?? ry;
    const ground = solEn(gx, gz);
    group.position.set(gx, ground, gz); poserBorne(ground);
    group.rotation.set(0, gry, 0);
    car.heading = gry;
    gate.x = gx;
    gate.z = gz;
    gate.label = INVITE;
    ctx.colliders.remove?.(box);
    box = boite(gx, gz, ground, gry);
    ctx.colliders.push(box);
  }
  if (id) {
    ctx.planes ??= {};
    ctx.planes[id] = { applyRemoteTake, applyRemotePark };
    // reposé dans la campagne avant que son relief ne soit chargé : remis au niveau du sol (bron.js)
    const avant = ctx.recalerAvions; ctx.recalerAvions = () => { avant?.(); if (!driving && !ditch && !remoteHeld) applyRemotePark(group.position.x, group.position.z, group.rotation.y); };
  }

  const rendu = () => { if (ctx.monAppareil?.groupe === group) ctx.monAppareil = null; };
  const gate = {
    x: px, z: pz, r: R_PORTE,
    label: INVITE,
    action: () => {
      if (!driving) {
        // École de pilotage : RC → avion à hélice → Rafale. Les brevets sont
        // des objets d'inventaire persistants (suivent le compte).
        if (!libre && !jet && !helico && !ctx.hasInventoryItem?.('brevet-rc')) {
          ctx.notify?.('🎓 Apprends d’abord à voler : décolle l’avion radiocommandé du terrain d’aéromodélisme (bord du tarmac) et essaie toutes les commandes.');
          return;
        }
        if (!libre && jet && !ctx.hasInventoryItem?.('brevet-avion')) {
          ctx.notify?.('🎓 Le Rafale ne se prête pas aux débutants : décolle d’abord un avion à hélice pour obtenir ton brevet de pilote.');
          return;
        }
        driving = true; car.groupe = group; group.userData.mien = true; if (helico) ctx.monAppareil = { groupe: group, vjet: police ? 3 : 2 }; if (sol != null) { gate.y0 = -1e9; gate.y1 = 1e9; }
        ctx.colliders.remove?.(box);
        // Éjection d'urgence (avion criblé en dogfight) : main.js appelle
        // ce hook, qui rejoue exactement le saut en plein vol.
        ctx.ejectPlane = (urgence = false) => { if (driving) { gate.urgence = urgence; try { gate.action(); } finally { gate.urgence = false; } } };
        gate.label = helico ? 'E — Sauter de l’hélicoptère' : 'E — Sauter de l’avion';
        car.speed = 0; car.rotor = 0;
        ctx.startDrive?.(car, group); if (discret) setTimeout(() => { car.dejaDit = true; }, 5000); // (il volait déjà dans la page d'avant : pas de mode d'emploi à chaque échange)
        // Les autres joueurs doivent le voir disparaître (je l'emmène) et ne
        // plus pouvoir le prendre tant que je l'ai.
        if (id) ctx.onPlaneTake?.(id);
        if (!discret || car.dejaDit) ctx.notify?.(police ? `🚁 Police : attends que le rotor prenne ses tours. ${'ontouchstart' in window ? 'Gauche : monter, descendre, pivoter · droite : pencher pour avancer ou virer' : 'Z/S : monter, descendre · Q/D : pivoter · flèches : pencher pour avancer ou virer'}. ${'ontouchstart' in window ? 'PHARE' : 'K'} : projecteur, il suit ton regard · TIR : sirène et gyrophares · H/CAM : à bord.` : helico ? `🚁 Tigre : attends que le rotor prenne ses tours. ${'ontouchstart' in window ? 'Gauche : monter, descendre, pivoter · droite : pencher pour avancer ou virer' : 'Z/S : monter, descendre · Q/D : pivoter · flèches : pencher pour avancer ou virer'}. Manche TIRÉ À FOND : salto arrière, looping si tu files · à fond de côté : tonneau. Lâche tout : il se redresse, s’arrête et tient sa place. TIR : le canon suit ton regard · ${'ontouchstart' in window ? 'ROQ.' : 'K'} : roquettes · H/CAM : à bord.` : jet
          ? `✈️ Rafale : gaz au-delà de 85 % = postcombustion, tu passes le mur du son · double TIR · BOMBE · H/CAM : cockpit ou poursuite · ${'ontouchstart' in window ? 'glisse en haut de l’écran : tourner la caméra, double appui : la remettre' : 'souris : tourner la caméra, clic droit : la remettre'}. Tire le manche vers toi pour monter !`
          : '🛩️ Gauche : gaz/lacet · droite : tangage/roulis · double TIR · H/CAM : vue cockpit ou poursuite. Tire le manche vers toi après 60 km/h !');
      } else {
        car.reprise = null; const groundHere = ctx.terrainHeight?.(group.position.x, group.position.z) ?? 0;
        if (group.position.y > groundHere + 5) {
          // Saut en plein vol : le pilote part en chute libre (voir
          // controls.startSkydive côté main.js) et l'avion, livré à
          // lui-même, poursuit sa trajectoire jusqu'au crash.
          // Rafale : siège éjectable (ejection.js), qui rappellera cette fonction quand le siège quittera l'avion
          if (jet && !gate.ejecte && ctx.ejection?.lancer({ car, group, urgence: gate.urgence, sortir: () => { gate.ejecte = true; try { gate.action(); } finally { gate.ejecte = false; } } })) return;
          if (ctx.ejection?.enCours && !gate.ejecte) return; // (déjà en train)
          ctx.stopDrive?.(car, group); // téléporte le joueur À L'ALTITUDE actuelle
          driving = false; rendu();
          car.trigger = false;
          ctx.ejectPlane = null;
          ditch = {
            vel: new THREE.Vector3(0, 0, -1)
              .applyQuaternion(group.quaternion)
              .multiplyScalar(Math.max(8, car.speed)),
          };
          ditch.D = ctx.degats?.quitter(group, police ? 3 : helico ? 2 : jet ? 1 : 0, ditch.vel); // (les autres le voient tomber, en feu s'il est abattu)
          gate.r = 0; // borne injoignable le temps du crash
        } else {
          // Au sol : l'avion se gare simplement là où on le laisse.
          park();
          ctx.stopDrive?.(car, group);
          if (ctx.appareilAbattu) { applyRemotePark(); if (id) ctx.onPlanePark?.(id, px, pz, ry); } // (détruit au sol : un neuf à sa place)
        }
      }
    },
  };
  const poserBorne = (y) => { if (sol != null) { gate.y0 = y - 2; gate.y1 = y + 5; } }; // (sinon on l'emprunterait du haut de la montagne)
  poserBorne(gy);
  ctx.interactables.push(gate);

  ctx.abortRides?.push(() => { // (mort, voyage du menu : lâché en vol, il rentre à sa place au lieu de tomber dans la ville)
    if (!driving) return; const haut = group.position.y > (ctx.terrainHeight?.(group.position.x, group.position.z) ?? 0) + 5;
    park(); if (haut) { applyRemotePark(); if (id) ctx.onPlanePark?.(id, px, pz, ry); }
  });

  // roquettes du Tigre : une par panier, tour à tour, là où pointe la caméra
  const roquettes = []; let panier = 0, tourelle = 0;
  // hélicoptère de police : projecteur et sirène à la place des armes
  const phare = police ? creerPhare(ctx) : null, dirPhare = new THREE.Vector3(0, -0.6, -0.8), oPhare = new THREE.Vector3(); let phareOn = false, sirene = false, tSirene = 0, tir0 = false;
  function tirerRoquette() {
    const now = performance.now(); if (now - lastBombAt < 420) return; lastBombAt = now; group.updateMatrix(); group.updateMatrixWorld(true);
    const o = group.localToWorld(new THREE.Vector3(...PANIERS[panier = 1 - panier])), d = pointer(o, _v), m = new THREE.Mesh(geoRoquette(), matRoquette); m.position.copy(o); m.quaternion.setFromUnitVectors(_avant, d); ctx.scene.add(m);
    Object.assign(m.userData, { noShadow: true, noCull: true }); roquettes.push({ m, d: d.clone(), v: 90 + car.speed, t: 0 }); audio.rocket?.(0.55);
  }
  // direction du tir : ce que vise le milieu de l'écran (la caméra n'est pas dans l'axe de l'arme)
  function pointer(o, out) {
    const cam = ctx.camera; if (!cam) return out.copy(_avant).applyQuaternion(group.quaternion); cam.getWorldDirection(out); const vu = ctx.degats?.aimant(cam.position, out, 900, 0.085) || 0; if (vu) return out.multiplyScalar(vu).add(cam.position).sub(o).normalize(); // (la caméra est 7 m plus haut : sans cela, à 70 m, on tirait par-dessus un appareil pourtant au milieu de l'écran)
    const D = Math.min(700, ctx.worldHit?.(_cam.copy(cam.position).addScaledVector(out, car.thirdPerson ? 26 : 9), out, 700) ?? 700);
    return out.multiplyScalar(D).add(_cam).sub(o).normalize();
  }
  car.dropBomb = () => {
    if (police) { if (driving && performance.now() - lastBombAt > 250) { lastBombAt = performance.now(); phareOn = !phareOn; audio.click?.(); } return; }
    if (driving && helico) return tirerRoquette();
    if (!driving || !jet) return;
    const now = performance.now();
    if (now - lastBombAt < 3000) {
      ctx.notify?.('Bombe en rechargement…');
      return;
    }
    lastBombAt = now;
    const mesh = creerBombe();
    mesh.position.copy(group.localToWorld(new THREE.Vector3(0, 1.1, 0.4)));
    const velocity = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(group.quaternion)
      .multiplyScalar(Math.max(35, car.speed * 0.96));
    velocity.y -= 5;
    ctx.scene.add(mesh);
    // guidée si un laser de son crew est à portée (world/guidage.js), sinon chute libre
    const p = mesh.position.toArray(), v = velocity.toArray(), c = ctx.guidage?.larguer(p, v) ?? null;
    bombs.push({ mesh, p, v, c, life: 14, age: 0 });
  };

  ctx.updatables.push((dt) => {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i], o = _v.copy(bomb.mesh.position);
      bomb.life -= dt; bomb.age += dt;
      pasBombe(bomb.p, bomb.v, bomb.c, dt);
      bomb.mesh.position.fromArray(bomb.p);
      orienterBombe(bomb.mesh, bomb.v);
      // un toit ou une façade arrête la bombe (la marche de rayon part 1 m en arrière)
      const pas = o.distanceTo(bomb.mesh.position), dir = _pas.copy(bomb.mesh.position).sub(o).divideScalar(pas || 1);
      const mur = bomb.age > 0.4 && pas > 0 ? ctx.worldHit?.(o.addScaledVector(dir, -1), dir, pas + 1) ?? Infinity : Infinity;
      if (mur <= pas + 1) bomb.mesh.position.copy(o).addScaledVector(dir, mur);
      const ground = ctx.terrainHeight?.(bomb.mesh.position.x, bomb.mesh.position.z) ?? 0;
      if (mur <= pas + 1 || bomb.mesh.position.y <= ground + 0.22 || bomb.life <= 0) {
        const impact = bomb.mesh.position.clone();
        impact.y = Math.max(ground + 0.25, impact.y);
        ctx.scene.remove(bomb.mesh);
        bombs.splice(i, 1);
        ctx.guidage?.fini();
        if (bomb.life > 0) ctx.onPlaneBomb?.(impact);
      }
    }
    for (let i = roquettes.length - 1; i >= 0; i--) {
      const R = roquettes[i], p = R.m.position; R.t += dt; R.v += (330 - R.v) * Math.min(1, dt * 2.6); R.d.y -= 0.012 * dt; R.d.normalize(); const L = R.v * dt, mur0 = ctx.worldHit?.(p, R.d, L + 1) ?? Infinity, air = ctx.degats?.rayon(p, R.d, Math.min(L + 1, mur0)), mur = air ? Math.max(0, air.d - 0.3) : mur0, g0 = ctx.terrainHeight?.(p.x, p.z) ?? 0; /* (un appareil l'arrête aussi) */
      p.addScaledVector(R.d, Math.min(L, mur)); R.m.material.color.setHex(0xffffff);
      if (mur <= L + 1 || p.y <= g0 + 0.2 || R.t > 6) { ctx.scene.remove(R.m); roquettes.splice(i, 1); if (R.t <= 6) { p.y = Math.max(p.y, g0 + 0.3); ctx.onRocketExplosion?.(p.clone()); audio.explosion?.(0.7); toucher(ctx, p, 5, { roquette: true }); } }
    }
    // Hélice : ralenti au sol, plein régime en vol
    if (group.userData.prop) {
      group.userData.prop.rotation.z += dt * (driving ? 10 + car.speed : 1.2);
    }
    if (jet || helico) {
      // Postcombustion d'après la manette, train qui rentre en montant ; à bord,
      // l'habitacle et sa visée tête haute (world/rafale.js, rafaleCockpit.js).
      const U = group.userData, G = group.position, oeil = ctx.camera?.position;
      const gaz = driving ? 0.06 + car.throttle * 0.94 : 0, alt = driving ? Math.max(0, G.y - (ctx.terrainHeight?.(G.x, G.z) ?? 0)) : 0;
      if (jet) updateMirageFlame(group.children[0]?.children[0], gaz, dt);
      if (group.visible) U.animer(dt, { occupe: driving && !!car.thirdPerson, rotor: driving ? car.rotor ?? 0 : ditch ? 0.8 : 0, alt, vitesse: driving ? car.speed : 0, gaz, tangage: driving ? car.pitch ?? 0 : 0, nuit: ctx.env?.night ?? 0, d: driving ? 0 : oeil ? Math.hypot(oeil.x - G.x, oeil.y - G.y, oeil.z - G.z) : 1e9 });
      const bord = driving && !car.thirdPerson;
      U.setInterieur(bord, driving);
      if (bord !== classe) document.body.classList.toggle('jet-bord', classe = bord); // (la croix du canon remplace le réticule)
      if (driving) { // vitesse réelle, d'une image à l'autre (vecteur de la visée)
        if (dt > 1e-4) vraie.lerp(_v.copy(G).sub(avant).divideScalar(dt), 1 - Math.exp(-8 * dt));
        avant.copy(G);
      }
      if (police) {
        if (driving) {
          if (car.trigger && !tir0) { sirene = !sirene; tSirene = 0; } tir0 = !!car.trigger; if (sirene && (tSirene -= dt) <= 0) { tSirene = 3.6; audio.siren(bord ? 0.55 : 0.9, 3.6); }
          U.projecteur(oPhare); if (ctx.camera) { pointer(oPhare, avant2); U.viser(avant2); } dirPhare.lerp(avant2, Math.min(1, dt * 7)).normalize(); audio.engineCabine(bord, 1);
        } else { phareOn = sirene = tir0 = false; } U.gyro = driving && sirene; car.phareCode = driving && (phareOn || sirene) ? codePhare(phareOn, sirene, dirPhare) : 0; if (phareOn || phare.k > 0.01) phare.maj(dt, oPhare, dirPhare, phareOn, ctx.env?.night ?? 0);
      }
      if (helico && !police && driving && (tourelle += dt) > 0.1) { tourelle = 0; if (!ctx.equipage?.visee(group)) { avant2.copy(_avant); ctx.camera && pointer(_cam2.copy(G).setY(G.y + 1), avant2); U.viser(avant2); } audio.engineCabine(bord, 1); }
      if (bord) U.tableau(dt, { phare: phareOn, sirene, cmd: car.cmd, rotor: car.rotor, cap: car.heading, tangage: car.pitch, roulis: car.roll, nuit: ctx.env?.night, q: car.orientation ?? group.quaternion, p: G, vitesse: car.speed, alt, gaz: car.throttle, vel: vraie, tir: car.trigger, bombe: performance.now() - lastBombAt > (helico ? 420 : 3000), regard: ctx.camera?.quaternion, tete: car.tete, G: car.pilote?.G, alerte: car.pilote?.sang < 0.72 && performance.now() % 500 < 320, pois: ctx.pois, avions: ctx.autresAvions?.() });
      // charge : voile devant les yeux (les deux vues), ouïe et respiration (à bord)
      if (driving && car.pilote) {
        voileG(car.pilote); voilait = true;
        if (car.pilote.evanoui > 0 && !prevenu) { prevenu = true; ctx.notify?.('⚫ Voile noir : virage trop serré. Relâche le manche ou réduis les gaz avant que ta vue se ferme.'); }
        audio.engineCabine(bord, car.pilote.sang);
        const s = bord && majSouffle(souffle, dt, car.pilote);
        if (s) audio.masque(s);
      } else if (voilait) { voileG(null); voilait = false; }
      // les deux mains du pilote, sur le manche et la manette
      if (bord) { const p = ctx.playerPos?.(); if (p && car.orientation) { G.set(p.x, p.y, p.z); group.quaternion.copy(car.orientation); group.updateMatrix(); } ctx.armsHold = U.mains(); if (ctx.armsHold) ctx.armsHold.corps = !!U.corps?.(); tenu = true; } else if (tenu) { ctx.armsHold = null; tenu = false; } // (l'avion d'abord : ses mains avaient une image de retard)
    }
    if (ditch) {
      // Balistique simple : l'avion garde son élan, pique sous la gravité,
      // et le nez suit doucement la trajectoire de chute.
      if (ditch.D) ctx.degats.chute(ditch.D, group, dt); // (shared/coque.js : la même chute que chez les autres)
      else {
        ditch.vel.y -= 9.81 * dt;
        group.position.addScaledVector(ditch.vel, dt);
        group.rotateX(-Math.min(0.25 * dt, 0.02)); // rotation.x négative = nez qui pique
      }
      const groundHere = ctx.terrainHeight?.(group.position.x, group.position.z) ?? 0;
      if (group.position.y <= groundHere + 0.4) {
        // Impact : même champignon (et même rayon létal serveur) que la
        // bombe du jet, puis l'avion réapparaît à son parking d'origine.
        ctx.onPlaneBomb?.(new THREE.Vector3(
          group.position.x, groundHere + 0.3, group.position.z
        ));
        ctx.degats?.colonne([group.position.x, groundHere + 1, group.position.z]);
        ditch = null; group.userData.poste?.(false);
        car.heading = ry;
        group.position.set(px, gy, pz);
        group.rotation.set(0, ry, 0);
        gate.x = px;
        gate.z = pz;
        gate.r = R_PORTE;
        gate.label = INVITE; poserBorne(gy);
        box = boite(px, pz, gy, ry);
        ctx.colliders.push(box);
        if (id) ctx.onPlanePark?.(id, px, pz, ry);
      }
      return;
    }
    if (!driving) return;
    const q = ctx.playerPos?.();
    if (!q) return;
    // Brevet de pilote : délivré au premier vrai décollage en avion à hélice
    // (12 m sol), il ouvre l'accès au Rafale.
    if (!jet && !helico && !ctx.hasInventoryItem?.('brevet-avion') &&
        q.y > (ctx.terrainHeight?.(q.x, q.z) ?? 0) + 12) {
      ctx.onBrevet?.('avion');
    }
    pilote?.(car, group, dt);
    // bord du pays : prévenu, puis ramené (vol.js)
    const r = Math.hypot(q.x, q.z), al = ctx.alpes?.etat === 'pret' ? ctx.alpes.repere : null; // (avec les Alpes, le pays va du Forez au Cervin)
    if (al) {
      const [lx, lz] = versLyon(al, q.x, q.z), cap = retour(lx, lz);
      if (presDuBord(lx, lz) && performance.now() - bordDit > 20000) { bordDit = performance.now(); ctx.notify?.('🧭 Le pays s’arrête par là : fais demi-tour, ou l’avion le fera pour toi.'); }
      if (cap != null && car.orientation) { let e = cap - car.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); car.orientation.premultiply(_tour.setFromAxisAngle(_haut, Math.sign(e) * Math.min(Math.abs(e), 0.55 * dt))); }
    } else if (r > BORD.dit && ctx.worldBound && !ctx.ville) {
      if (performance.now() - bordDit > 20000) { bordDit = performance.now(); ctx.notify?.('🧭 Tu sors du pays de Lyon : fais demi-tour, ou l’avion le fera pour toi.'); }
      if (r > BORD.tourne && car.orientation) { let e = Math.atan2(q.x, q.z) - car.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); car.orientation.premultiply(_tour.setFromAxisAngle(_haut, Math.sign(e) * Math.min(Math.abs(e), 0.55 * dt))); }
    }
    mur?.maj(dt, mach(car.speed, Math.max(0, q.y)), car.thirdPerson, ctx, car.reprise != null);
    group.position.set(q.x, q.y, q.z);
    if (car.orientation) group.quaternion.copy(car.orientation);
    else group.rotation.set(car.pitch ?? 0, car.heading, car.roll ?? 0, 'YXZ');
    gate.x = q.x;
    gate.z = q.z;

    gunCooldown -= dt;
    if (helico && !police && car.trigger && ctx.equipage?.visee(group)) { // le canon est à son tireur ; au pilote les roquettes et les missiles
      if (gunCooldown <= 0) { gunCooldown = 4; ctx.notify?.(`🎯 Le canon est à ${ctx.equipage.tireur(group) ?? 'ton tireur'} : à toi les roquettes et les missiles.`, 2600); }
    } else if (car.trigger && gunCooldown <= 0 && !police) {
      gunCooldown = jet ? 0.075 : 0.09;
      group.updateMatrix(); group.updateMatrixWorld(true); // (matrices figées : render/freeze.js)
      const origins = helico ? group.userData.bouches() : group.userData.gunMuzzles.map((p) => group.localToWorld(p.clone()));
      if (helico) group.userData.viser(pointer(origins[0], gunDirection)); else { gunDirection.set(0, 0, -1).applyQuaternion(group.quaternion).normalize(); ctx.degats?.aimant(origins[0], gunDirection, 900, 0.045); }
      ctx.onPlaneVolley?.(origins, gunDirection, car);
    }
  });
  return { groupe: group, car, auVol: () => driving || !!ditch, piloter: () => { if (!driving && !ditch) gate.action(); }, ramener: () => { if (!driving && !ditch) applyRemotePark(); } };
}

const _avant = new THREE.Vector3(0, 0, -1), avant2 = new THREE.Vector3(), _cam = new THREE.Vector3(), _cam2 = new THREE.Vector3(); let _geoR = null;
const matRoquette = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
function geoRoquette() { // corps sombre et flamme derrière
  if (_geoR) return _geoR; const peindre = (g, c) => { const n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; };
  return (_geoR = mergeGeometries([peindre(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8).rotateX(Math.PI / 2), [0.12, 0.13, 0.12]), peindre(new THREE.ConeGeometry(0.13, 2.6, 8).rotateX(Math.PI / 2).translate(0, 0, 1.9), [3, 1.5, 0.45])]));
}
/** souffle d'une roquette : ce qui se tient à moins de 5 m est touché */
export function toucher(ctx, p, R = 5, plus = null) { const w = new THREE.Vector3(), vus = new Set(); for (const o of ctx.shootables ?? []) { if (!o.userData?.onHit || vus.size > 6 || (o.userData.distance?.(p) ?? o.getWorldPosition(w).distanceTo(p)) > R || vus.has(o.userData.onHit)) continue; vus.add(o.userData.onHit); o.userData.onHit({ object: o, point: o.getWorldPosition(w).clone(), distance: 0, aircraft: true, jet: true, ...plus }); } }
const _tour = new THREE.Quaternion(), _haut = new THREE.Vector3(0, 1, 0);
// LE MUR DU SON : un disque de vapeur se forme autour des ailes en approchant de Mach 1, claque et se dissout derrière
function murDuSon(group) {
  const g = new THREE.ConeGeometry(5.2, 6.5, 40, 6, true).rotateX(-Math.PI / 2).translate(0, 1.6, 1.4), U = { uK: { value: 0 }, uT: { value: 0 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-v.xyz); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec3 vP, vN, vV; uniform float uK, uT; void main() { float z = clamp((vP.z + 1.85) / 6.5, 0.0, 1.0), a = atan(vP.y - 1.6, vP.x), f = 0.75 + 0.25 * sin(a * 9.0 + uT * 23.0) * sin(a * 5.0 - uT * 31.0); float bord = 1.0 - abs(dot(vN, vV)); gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), uK * f * smoothstep(0.0, 0.25, z) * (1.0 - smoothstep(0.45, 1.0, z)) * (0.35 + 0.65 * bord)); }' }));
  m.name = 'mur-du-son'; m.visible = false; m.renderOrder = 6; Object.assign(m.userData, { noShadow: true, noCull: true }); group.add(m);
  let sup = null, t = 9;
  return { maj(dt, M, dehors, ctx, repris) {
    sup ??= repris && M >= 1; // (déjà supersonique dans le monde d'avant : le mur est passé)
    if (!sup && M >= 1) { sup = true; t = 0; audio.mur?.(!dehors); ctx.notify?.('💥 MACH 1 — tu passes le mur du son.'); } else if (sup && M < 0.96) sup = false;
    t += dt; const k = Math.max(0, 1 - Math.abs(M - 0.985) / 0.05) * (sup ? Math.exp(-t * 1.6) : 1) + (t < 0.5 ? 1 - t * 2 : 0);
    U.uK.value = Math.min(1, k); U.uT.value = performance.now() / 1000 % 100; m.visible = dehors && k > 0.02;
  } };
}

// Rafale : le fuselage tourné (on passe sous les ailes, on tourne autour du nez)
function jetBox(x, z, y, cap) {
  const L = 6.6, W = 1.15, c = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap)), ex = L * s + W * c, ez = L * c + W * s;
  return { minX: x - ex, maxX: x + ex, minY: y, maxY: y + 3.3, minZ: z - ez, maxZ: z + ez, obb: [x, z, cap, L, W] };
}
function heliBox(x, z, y, cap) { // fuselage du Tigre, du nez à la queue (on passe sous la poutre)
  const b = jetBox(x, z, y, cap); b.maxY = y + 3.2; b.obb = [x + Math.sin(cap) * -0.6, z + Math.cos(cap) * -0.6, cap, 4.6, 0.8]; return b;
}
function planeBox(x, z, y) {
  return { minX: x - 3.2, maxX: x + 3.2, minY: y, maxY: y + 2.3, minZ: z - 3.2, maxZ: z + 3.2 };
}

// Banderole en canvas : toile claire, liseré et texte rouge, police adaptée
// à la longueur pour que tout tienne.
function makeBannerTexture(text) {
  const c = document.createElement('canvas');
  c.width = 4096;
  c.height = 470;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f2e2';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#c22030';
  g.lineWidth = 26;
  g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = '#c22030';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 210;
  do {
    g.font = `900 ${size}px system-ui, sans-serif`;
    size -= 6;
  } while (g.measureText(text).width > c.width - 160 && size > 40);
  g.fillText(text, c.width / 2, c.height / 2 + 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
