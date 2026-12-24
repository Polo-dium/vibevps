import * as THREE from 'three';
import { WATER_Y } from './city.js';
import { sculpt, paint } from '../render/sculpt.js';
import { handGeometry } from '../player/arms.js';
import { fleuveAt } from '../../../shared/quartiers.js';
import { rainAmount } from './weather.js';
import { state } from '../state.js';
import { EQ_CANNE } from '../player/enginCodes.js';

// LA PÊCHE 🎣 (v2, 17/12/2026, demande de Polo). On pêche PARTOUT au bord de
// l'eau : quais, bas-ports, ponts, berges du lac de la Tête d'Or. Canne en
// main (vue à la 1re personne), lancer, bouchon qui dérive, touches qui
// taquinent puis la vraie touche (le bouchon PLONGE) : on ferre dans la
// seconde, puis on FATIGUE le poisson en moulinant à petits coups (E ; en
// tactile, des RONDS avec le doigt n'importe où sur l'écran) sans faire monter la tension jusqu'à la casse — il part
// en rush, on laisse filer. Poissons selon l'eau (Saône, Rhône, lac), l'heure
// et la météo ; le silure du Rhône mord plus quand il est de sortie. Quelques
// trouvailles lyonnaises (un Vélo'v…). Carnet dans le navigateur
// (`lyon_peche`), le plus long poisson part au CONCOURS DE PÊCHE (cm, MAX).

const STRIKE = 0.95; // s pour ferrer après la touche

// [id, nom, emoji, cm min, cm max, K (poids g = K·cm³/100), force, forme]
// forme : h (hauteur / longueur), w (épaisseur), dos, ventre, nageoires,
// queue fourchue, barbillons, museau long
const ESPECES = {
  goujon: { nom: 'Goujon', cm: [8, 18], K: 1.0, f: 0.03, h: 0.2, w: 0.07, dos: 0x6f7a62, ventre: 0xd9d6c4, fin: 0x8a8a70, barb: 1, joke: 'Direction la friture.' },
  gardon: { nom: 'Gardon', cm: [10, 32], K: 1.1, f: 0.06, h: 0.27, w: 0.07, dos: 0x4f6a72, ventre: 0xe6e8e2, fin: 0xd2603a, joke: 'Les nageoires rouges, c’est bien lui.' },
  ablette: { nom: 'Ablette', cm: [8, 18], K: 0.8, f: 0.03, h: 0.22, w: 0.05, dos: 0x5f7f88, ventre: 0xf0f2f0, fin: 0xb8bcb8, joke: 'Ça brille comme une pièce de 2 euros.' },
  perche: { nom: 'Perche', cm: [14, 45], K: 1.3, f: 0.18, h: 0.3, w: 0.09, dos: 0x55703a, ventre: 0xe8dca0, fin: 0xd8682e, raies: 1, joke: 'Attention aux épines du dos, gone !' },
  breme: { nom: 'Brème', cm: [28, 65], K: 1.4, f: 0.25, h: 0.38, w: 0.07, dos: 0x5a5a48, ventre: 0xc9b98a, fin: 0x5a5448, joke: 'Plate comme une crêpe de la Chandeleur.' },
  chevesne: { nom: 'Chevesne', cm: [20, 55], K: 1.1, f: 0.28, h: 0.24, w: 0.09, dos: 0x4b5a5e, ventre: 0xe0ddd2, fin: 0xc05a3a, joke: 'Un chevesne, le goinfre des quais.' },
  barbeau: { nom: 'Barbeau', cm: [30, 75], K: 0.9, f: 0.42, h: 0.2, w: 0.09, dos: 0x7a6a48, ventre: 0xd8ccb0, fin: 0xa8704a, barb: 1, joke: 'Le barbeau du Rhône, costaud comme un mâchon.' },
  carpe: { nom: 'Carpe', cm: [40, 95], K: 1.6, f: 0.62, h: 0.33, w: 0.12, dos: 0x6a5a2e, ventre: 0xd9b860, fin: 0x7a5a30, barb: 1, joke: 'On la relâche : elle a l’air de te juger.' },
  sandre: { nom: 'Sandre', cm: [40, 85], K: 0.9, f: 0.48, h: 0.2, w: 0.09, dos: 0x5a6a58, ventre: 0xe4e4d8, fin: 0x8a8a78, raies: 1, joke: 'Le sandre, roi des quais à la nuit tombée.' },
  brochet: { nom: 'Brochet', cm: [50, 115], K: 0.7, f: 0.7, h: 0.17, w: 0.08, dos: 0x4e6a3a, ventre: 0xe6e2c0, fin: 0x8a7a40, museau: 1, taches: 1, joke: 'La Mère Brazier en aurait fait des quenelles.' },
  anguille: { nom: 'Anguille', cm: [40, 95], K: 0.17, f: 0.35, h: 0.07, w: 0.05, dos: 0x3a3a26, ventre: 0xb8b088, fin: 0x3a3a26, serpent: 1, joke: 'Elle se tortille comme un gone à la messe.' },
  silure: { nom: 'SILURE', cm: [120, 245], K: 0.9, f: 1, h: 0.15, w: 0.09, dos: 0x3a3a34, ventre: 0xb8b4a0, fin: 0x34342e, barb: 2, silure: 1, joke: 'Le monstre du Rhône existe… et il te regarde.' },
  tanche: { nom: 'Tanche', cm: [20, 55], K: 1.5, f: 0.3, h: 0.28, w: 0.11, dos: 0x3e4e28, ventre: 0xb8a848, fin: 0x34401e, barb: 1, joke: 'Verte et dorée, la reine des étangs.' },
  rotengle: { nom: 'Rotengle', cm: [12, 35], K: 1.2, f: 0.08, h: 0.32, w: 0.07, dos: 0x5a6a48, ventre: 0xe8d8a0, fin: 0xd8402a, joke: 'Le cousin chic du gardon.' },
  soleil: { nom: 'Perche-soleil', cm: [8, 18], K: 1.8, f: 0.04, h: 0.45, w: 0.07, dos: 0x4a7a5a, ventre: 0xe8a040, fin: 0x5a8a6a, joke: 'Plus colorée qu’un vitrail de Fourvière.' },
  bass: { nom: 'Black-bass', cm: [25, 55], K: 1.4, f: 0.4, h: 0.3, w: 0.1, dos: 0x4a5a2a, ventre: 0xd8d8b8, fin: 0x4a5a2a, joke: 'Un black-bass au parc, ça décoiffe.' },
  chat: { nom: 'Poisson-chat', cm: [15, 35], K: 1.2, f: 0.12, h: 0.22, w: 0.1, dos: 0x3a3428, ventre: 0xa89a7a, fin: 0x3a3428, barb: 2, joke: 'Il miaule pas, mais il pique.' },
};
// trouvailles : [id, texte, emoji, modèle]
const DECHETS = [
  ['velov', 'un Vélo’v (on le signale à la station…)', '🚲', 'velo'],
  ['trott', 'une trottinette électrique', '🛴', 'trott'],
  ['botte', 'une vieille godasse de gone', '🥾', 'botte'],
  ['bouteille', 'une bouteille de Beaujolais (vide, hélas)', '🍾', 'bouteille'],
  ['caddie', 'un caddie… qui l’a mis là ?', '🛒', 'caddie'],
];

// tirage du poisson selon l'eau, l'heure et le silure de sortie
function tirage(eau, nuit, silureDehors) {
  if (globalThis.__pecheForce) return globalThis.__pecheForce; // banc d'essai
  const T = eau === 'lac'
    ? { gardon: 24, soleil: 15, rotengle: 11, tanche: 9, carpe: 11, perche: 8, bass: 6, brochet: 3, chat: 4 + 6 * nuit, dechet: 7 }
    : {
      goujon: 18, gardon: 18, ablette: 11, perche: 11, breme: 9, chevesne: 8, carpe: 5,
      sandre: 3 + 7 * nuit, brochet: 3, anguille: 1 + 5 * nuit,
      barbeau: eau === 'rhone' ? 6 : 1,
      silure: (eau === 'rhone' ? 1.4 : 0.5) * (silureDehors ? 7 : 1),
      dechet: 7,
    };
  let tot = 0;
  for (const k in T) tot += T[k];
  let r = Math.random() * tot;
  for (const k in T) { r -= T[k]; if (r <= 0) return k; }
  return 'gardon';
}

// ------------------------------------------------------------ modèles
const FISH_CACHE = new Map();
function poissonGeo(id) {
  if (FISH_CACHE.has(id)) return FISH_CACHE.get(id);
  const e = ESPECES[id];
  const h = e.h / 2, w = e.w / 2;
  const P = [];
  if (e.serpent) {
    // anguille : corps en ondulation, une suite de cônes
    let px = 0.5, py = 0;
    for (let i = 1; i <= 8; i++) {
      const x = 0.5 - i / 8, y = Math.sin(i * 0.9) * 0.025, r = 0.034 * (1 - i / 11);
      P.push({ t: 'cone', a: [px, py, 0], b: [x, y, 0], r1: r + 0.004, r2: r, k: 0.01, slot: i % 2 ? 0 : 0 });
      px = x; py = y;
    }
    P.push({ t: 'ell', c: [0.0, -0.012, 0], r: [0.45, 0.022, 0.026], k: 0.02, slot: 1 });
  } else {
    P.push({ t: 'ell', c: [0.0, h * 0.18, 0], r: [0.5, h * 0.82, w], k: 0.03, slot: 0 }); // dos
    P.push({ t: 'ell', c: [0.02, -h * 0.2, 0], r: [0.44, h * 0.78, w * 0.92], k: 0.05, slot: 1 }); // ventre
    P.push({ t: 'cone', a: [-0.3, 0, 0], b: [-0.48, 0, 0], r1: Math.min(w, h * 0.42), r2: 0.018, k: 0.03, slot: 0 }); // pédoncule
    const fourche = !e.silure && !e.barb;
    for (const s of [1, -1]) {
      P.push({ t: 'ell', c: [-0.55, s * (fourche ? 0.06 : 0.04), 0], r: [0.085, 0.032, 0.006], rot: [0, 0, s * (fourche ? 0.75 : 0.5)], k: 0.012, slot: 2 });
    }
    // dorsale (en arrière chez le brochet), anale, pectorale
    P.push({ t: 'ell', c: [e.museau ? -0.3 : -0.02, h * 0.95, 0], r: [e.silure ? 0.04 : 0.13, 0.06 + h * 0.15, 0.005], rot: [0, 0, -0.35], k: 0.012, slot: 2 });
    P.push({ t: 'ell', c: [-0.25, -h * 0.85, 0], r: [e.silure ? 0.25 : 0.08, 0.04, 0.005], rot: [0, 0, 0.3], k: 0.012, slot: 2 });
    for (const s of [1, -1]) P.push({ t: 'ell', c: [0.24, -h * 0.35, s * (w + 0.004)], r: [0.06, 0.022, 0.004], rot: [0, 0, 0.5], k: 0.006, slot: 2 });
    if (e.museau) P.push({ t: 'ell', c: [0.46, -0.004, 0], r: [0.14, 0.035, w * 0.8], k: 0.03, slot: 0 }); // bec de canard
    if (e.silure) P.push({ t: 'ell', c: [0.36, -0.01, 0], r: [0.16, 0.07, w * 1.35], k: 0.05, slot: 0 }); // grosse tête plate
  }
  // barbillons (silure : 2 longs + 4 courts)
  if (e.barb) {
    const L = e.barb === 2 ? 0.2 : 0.05;
    for (const s of [1, -1]) {
      P.push({ t: 'cone', a: [0.49, -0.01, s * w * 0.6], b: [0.49 + L * 0.6, -0.04 - L * 0.4, s * (w + L * 0.6)], r1: 0.006, r2: 0.002, k: 0.002, slot: 2 });
      if (e.barb === 2) P.push({ t: 'cone', a: [0.46, -0.04, s * w * 0.3], b: [0.52, -0.09, s * w * 0.8], r1: 0.004, r2: 0.0015, k: 0.002, slot: 2 });
    }
  }
  // yeux
  const ex = e.serpent ? 0.47 : e.museau ? 0.36 : 0.38;
  for (const s of [1, -1]) P.push({ t: 'sphere', c: [ex, e.serpent ? 0.01 : h * 0.25, s * (e.serpent ? 0.022 : w * 0.78)], r: e.silure ? 0.012 : 0.02, k: 0.003, slot: 3 });
  const pal = [e.dos, e.ventre, e.fin, 0x0d0d0f].map((c) => new THREE.Color(c));
  const g = paint(sculpt(P, { cell: 0.009 }), pal);
  // raies / taches : assombrir le dos par bandes (couleurs de sommets)
  if (e.raies || e.taches) {
    const pos = g.attributes.position, col = g.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y < -h * 0.2) continue;
      const m = e.raies ? Math.sin(x * 38) > 0.55 : Math.sin(x * 60 + z * 90) * Math.sin(y * 70) > 0.5;
      if (m) col.setXYZ(i, col.getX(i) * 0.55, col.getY(i) * 0.55, col.getZ(i) * 0.55);
    }
  }
  FISH_CACHE.set(id, g);
  return g;
}

function dechetModel(kind) {
  const g = new THREE.Group();
  const m = (c) => new THREE.MeshLambertMaterial({ color: c });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); };
  if (kind === 'velo' || kind === 'trott') {
    const roue = new THREE.TorusGeometry(kind === 'velo' ? 0.33 : 0.1, 0.025, 6, 20);
    const dx = kind === 'velo' ? 0.52 : 0.4;
    add(roue, m(0x1a1a1a), -dx, 0, 0); add(roue, m(0x1a1a1a), dx, 0, 0);
    if (kind === 'velo') {
      const cadre = m(0xc8ccd0);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.95), cadre, 0, 0.22, 0, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.6), cadre, -0.2, 0.25, 0, 0, 0, 0.6);
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.55), cadre, 0.42, 0.3, 0, 0, 0, -0.35);
      add(new THREE.BoxGeometry(0.4, 0.16, 0.26), m(0xc8102e), 0.55, 0.5, 0); // panier rouge
      add(new THREE.BoxGeometry(0.22, 0.05, 0.12), m(0x222222), -0.22, 0.55, 0); // selle
      add(new THREE.BoxGeometry(0.06, 0.02, 0.5), m(0x222222), 0.48, 0.62, 0); // guidon
    } else {
      add(new THREE.BoxGeometry(0.75, 0.05, 0.14), m(0x1e1e1e), 0, 0.06, 0);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.95), m(0x2a2a2a), 0.38, 0.5, 0, 0, 0, -0.12);
      add(new THREE.BoxGeometry(0.05, 0.03, 0.42), m(0x2a2a2a), 0.44, 0.97, 0);
      add(new THREE.BoxGeometry(0.2, 0.02, 0.1), m(0x7ad84a), 0, 0.09, 0);
    }
  } else if (kind === 'botte') {
    const cuir = m(0x5a3a22);
    add(new THREE.BoxGeometry(0.3, 0.05, 0.11), m(0x2a1a12), 0.03, -0.12, 0);
    add(new THREE.BoxGeometry(0.28, 0.1, 0.1), cuir, 0.04, -0.06, 0);
    add(new THREE.BoxGeometry(0.11, 0.26, 0.1), cuir, -0.07, 0.06, 0);
  } else if (kind === 'bouteille') {
    const verre = new THREE.MeshLambertMaterial({ color: 0x2e5a2a, transparent: true, opacity: 0.85 });
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 12), verre, 0, 0, 0, 0, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.014, 0.035, 0.1, 10), verre, 0.15, 0, 0, 0, 0, -Math.PI / 2);
    add(new THREE.BoxGeometry(0.1, 0.06, 0.082), m(0xe8dcc0), -0.01, 0, 0);
  } else {
    const fil = m(0x9aa0a6);
    add(new THREE.BoxGeometry(0.85, 0.05, 0.5), fil, 0, 0.35, 0);
    add(new THREE.BoxGeometry(0.85, 0.45, 0.04), fil, 0, 0.55, 0.25);
    add(new THREE.BoxGeometry(0.85, 0.45, 0.04), fil, 0, 0.55, -0.25);
    add(new THREE.BoxGeometry(0.04, 0.5, 0.5), fil, -0.42, 0.55, 0);
    for (const [x, z] of [[-0.35, -0.2], [0.35, -0.2], [-0.35, 0.2], [0.35, 0.2]]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), m(0x1a1a1a), x, 0.05, z, Math.PI / 2);
    add(new THREE.BoxGeometry(0.85, 0.3, 0.02), fil, 0, 0.2, 0);
  }
  return g;
}

// canne : dans le repère de la caméra, +y le long du scion
function canneModel() {
  const root = new THREE.Group();
  const carbone = new THREE.MeshLambertMaterial({ color: 0x1c2430 });
  const liege = new THREE.MeshLambertMaterial({ color: 0xb08a5a });
  const metal = new THREE.MeshLambertMaterial({ color: 0x9aa2aa });
  const seg = (r0, r1, L, mat) => { const g = new THREE.CylinderGeometry(r1, r0, L, 8); g.translate(0, L / 2, 0); return new THREE.Mesh(g, mat); };
  root.add(seg(0.016, 0.014, 0.42, liege));
  const moulinet = new THREE.Group();
  moulinet.position.set(0, 0.3, 0.035);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 14), metal);
  bob.rotation.x = Math.PI / 2;
  moulinet.add(bob);
  const pied = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.035), metal);
  pied.position.z = -0.02;
  moulinet.add(pied);
  const manivelle = new THREE.Group();
  manivelle.position.set(0.026, 0, 0);
  const bras = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.04, 0.006), metal);
  bras.position.y = 0.02;
  const bouton = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6), liege);
  bouton.rotation.z = Math.PI / 2; bouton.position.set(0.012, 0.04, 0);
  manivelle.add(bras, bouton);
  moulinet.add(manivelle);
  root.add(moulinet);
  const j1 = new THREE.Group();
  j1.position.y = 0.42;
  j1.add(seg(0.011, 0.007, 1.0, carbone));
  const j2 = new THREE.Group();
  j2.position.y = 1.0;
  j2.add(seg(0.007, 0.0028, 1.05, carbone));
  const tip = new THREE.Object3D();
  tip.position.y = 1.05;
  j2.add(tip);
  j1.add(j2);
  root.add(j1);
  // main droite serrée sur la poignée (main sculptée des bras du jeu)
  const main = new THREE.Mesh(handGeometry(1, 'fist'), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const pivot = new THREE.Group();
  pivot.position.y = 0.16;
  pivot.rotation.y = 2.5; // poing fermé, jointures vers l'œil (banc de 5 angles)
  main.rotation.z = Math.PI / 2;
  main.position.set(-0.02, 0, 0.38);
  pivot.add(main);
  root.add(pivot);
  root.userData.pivot = pivot; // banc d'essai
  root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return { root, j1, j2, tip, manivelle };
}

function bouchonModel() {
  const g = new THREE.SphereGeometry(0.075, 10, 8); // gros flotteur : lisible à 10 m
  const c = new Float32Array(g.attributes.position.count * 3);
  const rouge = new THREE.Color(0xe02a2a), blanc = new THREE.Color(0xf4f4f0);
  for (let i = 0; i < g.attributes.position.count; i++) {
    const k = g.attributes.position.getY(i) > 0 ? rouge : blanc;
    c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const b = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x220000 }));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), new THREE.MeshBasicMaterial({ color: 0xff8a1a }));
  ant.position.y = 0.15;
  b.add(ant);
  return b;
}

// ------------------------------------------------------------ HUD
function hud() {
  let el = document.getElementById('peche-hud');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'peche-hud';
  el.style.cssText = 'position:fixed;left:50%;bottom:118px;transform:translateX(-50%);min-width:260px;max-width:86vw;padding:8px 12px;border-radius:12px;background:rgba(10,18,24,.72);color:#eef6f8;font:600 14px system-ui,sans-serif;text-align:center;pointer-events:none;z-index:30;display:none;box-shadow:0 2px 12px rgba(0,0,0,.35)';
  el.innerHTML = '<div class="ph-t"></div><div class="ph-bar" style="margin-top:6px;height:9px;border-radius:5px;background:rgba(255,255,255,.15);overflow:hidden;display:none"><div class="ph-v" style="height:100%;width:0%;border-radius:5px"></div></div><div class="ph-s" style="margin-top:4px;font:500 12px system-ui,sans-serif;opacity:.85"></div>';
  document.body.appendChild(el);
  return el;
}

// ------------------------------------------------------------ carnet
const CARNET = 'lyon_peche';
function carnet() {
  try { return JSON.parse(localStorage.getItem(CARNET) ?? '') ?? { n: 0, esp: {} }; } catch { return { n: 0, esp: {} }; }
}

export function createFishing(ctx, { notify, onCatch, audio, isTouch = false }) {
  const cam = ctx.camera;
  const mask = ctx.waterMask;
  const isWater = (x, z) => !!mask?.isWater(x, z) && !ctx.onBridge?.(x, z);
  const stillAt = (x, z) => {
    if (!mask?.still) return false;
    const c = Math.floor((x + mask.bound) / mask.res), r = Math.floor((z + mask.bound) / mask.res);
    return c >= 0 && r >= 0 && c < mask.n && r < mask.n && !!mask.still[r * mask.n + c];
  };
  const eauDe = (x, z) => (stillAt(x, z) ? 'lac' : fleuveAt(x, z));
  const NOM_EAU = { lac: 'le lac', saone: 'la Saône', rhone: 'le Rhône' };

  // POI : un bon coin de pêche (bas-port ou berge proche de Bellecour)
  {
    let best = null, bd = Infinity;
    for (const ch of ctx.quayContours ?? []) {
      const pts = ch.pts ?? ch;
      const m = pts?.[Math.floor(pts.length / 2)];
      if (!m) continue;
      const x = m[0] ?? m.x, z = m[1] ?? m.z, d = Math.hypot(x, z);
      if (d < bd) { bd = d; best = { x, z }; }
    }
    if (best) ctx.pois?.push({ id: 'peche', nom: 'Coin de pêche', emoji: '🎣', x: best.x, z: best.z });
  }

  // ---------------------------------------------------- objets
  const canne = canneModel();
  canne.root.visible = false;
  cam.add(canne.root);
  const bouchon = bouchonModel();
  bouchon.visible = false;
  ctx.scene.add(bouchon);
  const NL = 14;
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NL * 3), 3));
  const ligne = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0.75 }));
  ligne.frustumCulled = false;
  ligne.visible = false;
  ctx.scene.add(ligne);
  const ronds = [];
  const rondGeo = new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(rondGeo, new THREE.MeshBasicMaterial({ color: 0xe6f2f4, transparent: true, opacity: 0, depthWrite: false }));
    r.visible = false; r.userData.t = 9;
    ctx.scene.add(r);
    ronds.push(r);
  }
  const rond = (x, z, k = 1) => {
    const r = ronds.reduce((a, b) => (b.userData.t > a.userData.t ? b : a));
    r.position.set(x, WATER_Y + 0.03, z);
    r.userData.t = 0; r.userData.k = k;
    r.visible = true;
  };
  let tenu = null; // poisson / trouvaille montré au bout du bras

  // ---------------------------------------------------- état
  // phase : 'off' | 'lancer' | 'attente' | 'touche' | 'combat' | 'prise'
  let phase = 'off', t = 0, anim = 0, origine = null, cible = null;
  let prochaine = 0, taquin = 0, toucheLeft = 0;
  let poisson = null; // { id, cm, g, f, D, D0, endu, rush, rushT, cap }
  let tension = 0, dernierTour = 0, cran = 0;
  const gate = { x: 1e9, z: 1e9, r: 3, label: '', action: () => appui() };
  ctx.interactables.push(gate);
  const el = hud();
  const show = (titre, sous = '', barre = null) => {
    el.style.display = 'block';
    el.querySelector('.ph-t').textContent = titre;
    el.querySelector('.ph-s').textContent = sous;
    const b = el.querySelector('.ph-bar');
    b.style.display = barre == null ? 'none' : 'block';
    if (barre != null) {
      const v = el.querySelector('.ph-v');
      v.style.width = `${Math.round(Math.min(1, barre) * 100)}%`;
      v.style.background = barre > 0.8 ? '#ff4a3a' : barre > 0.55 ? '#ffb02e' : '#4cd97b';
    }
  };
  const hide = () => { el.style.display = 'none'; };

  // ---------------------------------------------------- moulinet tactile
  // Pendant le combat, un doigt posé n'importe où sur l'écran (hors boutons)
  // mouline en traçant des RONDS : on cumule le changement de CAP du trait
  // (indépendant du centre et de la taille du rond), un tiers de rond = un
  // tour de moulinet (deux ronds par seconde ≈ six appuis sur E) ; un va-et-vient s'annule. Le doigt ne tourne pas la
  // caméra (touchstart arrêté en capture avant les écouteurs de touch.js) et
  // la manivelle suit le doigt. Le bouton E marche toujours.
  const rouet = document.createElement('div');
  rouet.style.cssText = 'position:fixed;right:22px;top:50%;width:112px;height:112px;margin-top:-80px;border-radius:50%;border:3px dashed rgba(238,246,248,.55);background:rgba(10,18,24,.35);pointer-events:none;z-index:30;display:none';
  rouet.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:0;height:0"><div class="rq" style="position:absolute;left:-14px;top:-56px;width:28px;height:28px;border-radius:50%;background:#ffb02e;box-shadow:0 0 10px rgba(255,176,46,.7)"></div></div><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 30px system-ui;color:#eef6f8;opacity:.85">↻</div>';
  document.body.appendChild(rouet);
  const rq = rouet.firstChild;
  let rouetVu = false;
  const TIERS = (2 * Math.PI) / 3;
  const doigt = { id: null, x: 0, y: 0, cap: null, acc: 0 };
  if (isTouch) {
    window.addEventListener('touchstart', (e) => {
      if (phase !== 'combat' || doigt.id !== null || state.overlayOpen) return;
      const t = e.changedTouches[0];
      if (!t || t.target?.closest?.('.tbtn, button, a, input, [role=button]')) return;
      doigt.id = t.identifier; doigt.x = t.clientX; doigt.y = t.clientY; doigt.cap = null; doigt.acc = 0;
      e.stopPropagation(); // ni regard ni joystick pour ce doigt
    }, { capture: true, passive: true });
    window.addEventListener('touchmove', (e) => {
      if (doigt.id === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== doigt.id) continue;
        const dx = t.clientX - doigt.x, dy = t.clientY - doigt.y;
        if (dx * dx + dy * dy < 64) return; // pas de 8 px : le cap reste lisible
        doigt.x = t.clientX; doigt.y = t.clientY;
        const cap = Math.atan2(dy, dx);
        if (doigt.cap !== null) {
          let d = cap - doigt.cap;
          d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
          // un aller-retour (le doigt fait demi-tour) ne compte pas ; un
          // virage brusque est borné
          if (Math.abs(d) > 2.4) d = 0;
          d = Math.max(-1.2, Math.min(1.2, d));
          doigt.acc += d;
          cran += Math.abs(d); // la manivelle suit le doigt
          const now = performance.now() / 1000;
          while (doigt.acc >= TIERS) { doigt.acc -= TIERS; unTour(now, 0); }
          while (doigt.acc <= -TIERS) { doigt.acc += TIERS; unTour(now, 0); }
        }
        doigt.cap = cap;
      }
    }, { capture: true, passive: true });
    const fin = (e) => { for (const t of e.changedTouches) if (t.identifier === doigt.id) doigt.id = null; };
    window.addEventListener('touchend', fin, { capture: true, passive: true });
    window.addEventListener('touchcancel', fin, { capture: true, passive: true });
  }
  const majRouet = () => {
    const vu = isTouch && phase === 'combat';
    if (vu !== rouetVu) { rouetVu = vu; rouet.style.display = vu ? 'block' : 'none'; if (!vu) doigt.id = null; }
    if (vu) rq.style.transform = `rotate(${(cran * 180 / Math.PI).toFixed(1)}deg)`;
  };

  const silureDehors = () => !!ctx.silure?.active;
  const attente = () => {
    const nuit = ctx.env?.night ?? 0;
    const crepu = nuit > 0.15 && nuit < 0.85 ? 0.65 : 1; // à la brune, ça mord
    const pluie = rainAmount() > 0.2 ? 0.75 : 1;
    return (4 + Math.random() * 10) * crepu * pluie * (cible?.eau === 'lac' ? 0.85 : 1);
  };

  // eau devant soi : direction du regard ± 23°, de 1 à 5 m
  const eauDevant = (p) => {
    const yaw = Math.atan2(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[10]);
    for (const off of [0, -0.4, 0.4]) {
      const a = yaw + off, dx = Math.sin(a), dz = Math.cos(a);
      for (let d = 1; d <= 5; d += 0.8) {
        const x = p.x + dx * d, z = p.z + dz * d;
        if (isWater(x, z)) return { x, z, d, dx, dz };
      }
    }
    return null;
  };
  const peutPecher = () => !(ctx.inHiFi || ctx.inPocket?.() || ctx.isDriving?.() || ctx.terRide || (state.engin && state.engin.eq !== EQ_CANNE) || state.weaponEquipped || state.overlayOpen);

  function commencer(e) {
    const p = ctx.playerPos();
    if (p.y - WATER_Y < 0.3 || p.y - WATER_Y > 22) return notify('🎣 Trop haut ou trop bas pour lancer d’ici.');
    // point de chute : 5 à 13 m au-delà du bord, tant que c'est de l'eau
    const loin = 5 + Math.random() * 8;
    let x = e.x, z = e.z;
    for (let s = 0.5; s <= loin; s += 0.5) {
      const nx = e.x + e.dx * s, nz = e.z + e.dz * s;
      if (!isWater(nx, nz)) break;
      x = nx; z = nz;
    }
    ctx.rangerArme?.();
    ctx.hideSelfBody = true;
    origine = { x: p.x, z: p.z };
    cible = { x, z, eau: eauDe(x, z) };
    phase = 'lancer'; anim = 0;
    canne.root.visible = true;
    audio?.castWhoosh?.();
    state.engin = { eq: EQ_CANNE }; // les autres voient la canne (equipement.js)
    state.peche = true; state.pecheAppui = appui;
  }
  function arreter(msg) {
    phase = 'off';
    state.peche = false; state.pecheFin = performance.now(); // (touch.js : TIR ne sort pas l'arme juste après)
    canne.root.visible = false;
    bouchon.visible = false;
    ligne.visible = false;
    if (tenu) { cam.remove(tenu); tenu = null; }
    poisson = null; tension = 0;
    ctx.hideSelfBody = false;
    if (state.engin?.eq === EQ_CANNE) state.engin = null;
    hide();
    if (msg) notify(msg);
  }
  ctx.abortRides?.push(() => { if (phase !== 'off') arreter(); });

  function appui() {
    const now = performance.now() / 1000;
    if (phase === 'off') {
      const e = peutPecher() && eauDevant(ctx.playerPos());
      if (e) commencer(e);
      return;
    }
    if (phase === 'lancer' || phase === 'prise') return;
    if (phase === 'attente') {
      if (taquin > 0) {
        taquin = 0;
        prochaine = attente();
        notify('🎣 Trop tôt ! Il ne faisait que goûter… patience.');
        return;
      }
      return arreter('🎣 Ligne remontée.');
    }
    if (phase === 'touche') {
      // FERRÉ !
      const id = tirage(cible.eau, ctx.env?.night ?? 0, silureDehors());
      if (id === 'dechet') {
        const d = DECHETS[Math.floor(Math.random() * DECHETS.length)];
        poisson = { dechet: d, f: 0.15, D: dist(), endu: 2, rush: 0, rushT: 3, cap: 0 };
      } else {
        const E = ESPECES[id];
        const u = Math.pow(Math.random(), 1.8); // les petits sont plus nombreux
        const cm = Math.round(E.cm[0] + (E.cm[1] - E.cm[0]) * u);
        const g = Math.round((E.K * cm ** 3) / 100);
        const f = Math.min(1, E.f * (0.7 + 0.6 * u));
        poisson = { id, cm, g, f, D: dist(), endu: 2 + f * 16, rush: 0, rushT: 1 + Math.random() * 2, cap: 0 };
      }
      poisson.D0 = poisson.D;
      phase = 'combat'; anim = 0; tension = 0.25;
      audio?.fishSplash?.(0.6);
      navigator.vibrate?.(40);
      return;
    }
    if (phase === 'combat') unTour(now, 1.3);
  }
  // un tour de moulinet (E, ou un demi-rond du doigt en tactile)
  function unTour(now, vis) {
    if (phase !== 'combat') return;
    if (now - dernierTour < 0.1) return;
    dernierTour = now;
    cran += vis;
    {
      const P = poisson;
      tension += 0.07 + 0.22 * P.f * (P.rush > 0 ? 1.7 : 0.55);
      P.D -= 0.7 * (1 - 0.35 * P.f) * (P.rush > 0 ? 0.25 : 1);
      P.endu -= 0.25;
      audio?.reelClick?.();
      if (tension >= 1) {
        audio?.lineSnap?.();
        return arreter(P.dechet ? '🎣 Crac ! C’était trop lourd… la ligne a cassé.' : `🎣 CRAC ! La ligne a cassé — ${P.f > 0.6 ? 'un gros, un très gros…' : 'trop de tension, gone.'}`);
      }
    }
  }
  const dist = () => Math.hypot(cible.x - origine.x, cible.z - origine.z);

  function prendre() {
    const P = poisson;
    phase = 'prise'; anim = 0;
    audio?.fishSplash?.(1);
    const c = carnet();
    let msg;
    if (P.dechet) {
      const [id, txt, emo, kind] = P.dechet;
      tenu = dechetModel(kind);
      const s = kind === 'velo' || kind === 'caddie' ? 0.55 : 1;
      tenu.scale.setScalar(s);
      tenu.position.set(0.05, -0.12, kind === 'velo' || kind === 'caddie' ? -1.25 : -0.6);
      c.dechets = (c.dechets ?? 0) + 1;
      msg = `🎣 Tu sors… ${txt} ${emo}`;
      void id;
    } else {
      const E = ESPECES[P.id];
      const L = P.cm / 100;
      tenu = new THREE.Mesh(poissonGeo(P.id), new THREE.MeshLambertMaterial({ vertexColors: true }));
      tenu.scale.setScalar(L);
      tenu.position.set(-0.04, -0.06 - Math.min(0.25, L * 0.12), -(0.38 + L * 0.85));
      tenu.rotation.set(0.1, 0, P.id === 'silure' ? 0.15 : 0.35);
      const r = c.esp[P.id] ?? { n: 0, cm: 0, g: 0 };
      const record = P.cm > r.cm;
      r.n++; r.cm = Math.max(r.cm, P.cm); r.g = Math.max(r.g, P.g);
      c.esp[P.id] = r; c.n++;
      const poids = P.g >= 1000 ? `${(P.g / 1000).toFixed(P.g >= 10000 ? 0 : 1).replace('.', ',')} kg` : `${P.g} g`;
      msg = `🎣 ${P.id === 'silure' ? '🐟 UN SILURE !' : `${E.nom} !`} ${P.cm} cm, ${poids} — ${E.joke}${record ? ' 🏅 Record perso !' : ''}`;
      onCatch?.({ nom: E.nom, cm: P.cm, g: P.g, id: P.id });
    }
    try { localStorage.setItem(CARNET, JSON.stringify(c)); } catch { /* quota */ }
    tenu.traverse((o) => { o.frustumCulled = false; });
    cam.add(tenu);
    canne.root.visible = false; // on montre la prise à deux mains
    notify(msg, 7000);
    const nEsp = Object.keys(c.esp).length;
    show(P.dechet ? '♻️ Trouvaille repêchée' : '🐟 Belle prise !', `Carnet : ${c.n} poisson${c.n > 1 ? 's' : ''}, ${nEsp} espèce${nEsp > 1 ? 's' : ''} sur ${Object.keys(ESPECES).length}`);
  }

  // ---------------------------------------------------- boucle
  const tipW = new THREE.Vector3(), base = new THREE.Quaternion(), qx = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  base.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.14, 0.72, -0.68).normalize());
  canne.root.position.set(0.2, -0.3, -0.42);
  // avant-bras : du poignet de la main vers le bas de l'écran (manche du
  // treillis, comme les bras du jeu), porté par la canne
  {
    canne.root.updateMatrixWorld(true);
    const poignet = canne.root.worldToLocal(canne.root.userData.pivot.children[0].localToWorld(new THREE.Vector3(0, 0, -0.27)));
    const vers = new THREE.Vector3(0.55, -0.75, 0.35).normalize().applyQuaternion(base.clone().invert());
    const L = 0.75, g = new THREE.CylinderGeometry(0.05, 0.042, L, 10);
    g.translate(0, L / 2, 0);
    const manche = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x3c4a5e }));
    manche.position.copy(poignet);
    manche.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vers);
    manche.frustumCulled = false;
    canne.root.add(manche);
  }
  let timer = 0, calme = 0;
  const la = { x: 0, y: 0, z: 0 }; // dernière position relevée
  const fishPos = { x: 0, z: 0 };
  ctx.updatables.push((dt) => {
    majRouet();
    // rides qui s'élargissent
    for (const r of ronds) {
      if (!r.visible) continue;
      r.userData.t += dt;
      const k = r.userData.t / 1.1;
      if (k >= 1) { r.visible = false; continue; }
      r.scale.setScalar((0.15 + k * 0.9) * r.userData.k);
      r.material.opacity = 0.55 * (1 - k);
    }
    if (phase === 'off') {
      timer -= dt;
      if (timer > 0) return;
      timer = 0.25;
      gate.x = gate.z = 1e9; gate.basse = true;
      const p = ctx.playerPos?.();
      // DISCRET (24/12/2026, Polo : « à chaque fois qu'on se déplace, ils gênent ») :
      // l'invite n'apparaît qu'à l'arrêt depuis une demi-seconde, au bord même, les
      // pieds posés — jamais en marchant ni en volant le long de la berge
      if (p) { const bouge = Math.hypot(p.x - la.x, p.y - la.y, p.z - la.z) > 0.12; la.x = p.x; la.y = p.y; la.z = p.z; calme = bouge ? 0 : calme + 1; }
      if (calme < 2 || state.flying) return;
      if (!p || !peutPecher() || p.y - WATER_Y < 0.3 || p.y - WATER_Y > 22) return;
      const e = eauDevant(p);
      if (!e) return;
      // posée SUR l'eau, au pied du quai : bas dans l'image ; `basse` = tout le reste passe devant
      gate.x = e.x + e.dx * 1.2; gate.z = e.z + e.dz * 1.2; gate.y = WATER_Y + 0.2;
      gate.r = e.d + 1.8;
      gate.label = 'E — Pêcher 🎣';
      return;
    }
    const p = ctx.playerPos();
    gate.x = p.x; gate.z = p.z; gate.r = 3; gate.basse = false; gate.y = null;
    t += dt; anim += dt;
    if (!peutPecher() || Math.hypot(p.x - origine.x, p.z - origine.z) > 6) return arreter('🎣 Ligne remontée.');
    // pose de la canne : lancer (armé, fouetté), ferrage, combat
    let a = 0, bend = 0;
    if (phase === 'lancer') {
      a = anim < 0.25 ? (anim / 0.25) * 0.75 : anim < 0.42 ? 0.75 - ((anim - 0.25) / 0.17) * 1.3 : -0.55 + Math.min(1, (anim - 0.42) / 0.5) * 0.55;
    } else if (phase === 'combat') {
      bend = tension * 0.55 + (poisson?.rush > 0 ? 0.15 : 0);
      a = -0.25 * tension + (anim < 0.25 ? Math.sin((anim / 0.25) * Math.PI) * 0.6 : 0) + Math.sin(t * 23) * 0.012 * tension;
    } else if (phase === 'touche') a = 0.04 * Math.sin(t * 30);
    else if (phase === 'prise') a = Math.max(0, 0.5 - anim) * 0.4;
    canne.root.quaternion.copy(base).multiply(qx.setFromAxisAngle(X, a));
    canne.j1.rotation.x = -bend * 0.35;
    canne.j2.rotation.x = -bend * 0.7;
    canne.manivelle.rotation.x = -cran;
    // bouchon
    const yB = WATER_Y + 0.02;
    if (phase === 'lancer') {
      const k = Math.min(1, Math.max(0, (anim - 0.38) / 0.75));
      canne.tip.getWorldPosition(tipW);
      if (k <= 0) bouchon.position.copy(tipW);
      else {
        const h = Math.hypot(cible.x - tipW.x, cible.z - tipW.z) * 0.25;
        bouchon.position.set(tipW.x + (cible.x - tipW.x) * k, tipW.y + (yB - tipW.y) * k + Math.sin(k * Math.PI) * h, tipW.z + (cible.z - tipW.z) * k);
      }
      bouchon.visible = true;
      if (k >= 1) {
        phase = 'attente'; anim = 0;
        prochaine = attente(); taquin = 0;
        audio?.plouf?.(0.7);
        rond(cible.x, cible.z, 1.2);
        show(`🎣 Bouchon à l’eau — ${NOM_EAU[cible.eau]}`, 'Quand il PLONGE : E pour ferrer. E avant = remonter.');
      }
    } else if (phase === 'attente') {
      prochaine -= dt;
      // touches qui taquinent : le bouchon tremble, il ne faut pas ferrer
      if (taquin > 0) taquin -= dt;
      else if (prochaine > 1.4 && Math.random() < dt * 0.18) { taquin = 0.45; audio?.plouf?.(0.12); rond(cible.x, cible.z, 0.4); }
      const dy = taquin > 0 ? -0.025 * Math.sin(taquin * 40) : Math.sin(t * 2.1) * 0.012;
      bouchon.position.set(cible.x, yB + dy, cible.z);
      if (prochaine <= 0) {
        phase = 'touche'; toucheLeft = STRIKE;
        audio?.plouf?.(0.5);
        audio?.hitmarker?.();
        navigator.vibrate?.(35);
        rond(cible.x, cible.z, 0.9);
        show('❗ ÇA MORD ! E — FERRE !', 'T’as une seconde, pas deux.');
      }
    } else if (phase === 'touche') {
      toucheLeft -= dt;
      bouchon.position.set(cible.x, yB - 0.3, cible.z);
      if (toucheLeft <= 0) {
        phase = 'attente'; prochaine = attente(); taquin = 0;
        notify('🎣 Trop lent, il a volé l’appât ! On réamorce…');
        show(`🎣 Bouchon à l’eau — ${NOM_EAU[cible.eau]}`, 'Quand il PLONGE : E pour ferrer.');
      }
    } else if (phase === 'combat') {
      const P = poisson;
      // rushs : le poisson tire, la ligne file (frein) ; fatigué, il cède
      P.rushT -= dt;
      if (P.rush > 0) {
        P.rush -= dt;
        P.D += (0.6 + 2.2 * P.f) * dt;
        tension += 0.12 * P.f * dt;
        P.endu -= dt * 0.8;
        if (Math.random() < dt * 3) rond(fishPos.x, fishPos.z, 0.5 + P.f);
      } else {
        P.D += 0.15 * P.f * dt;
        if (P.rushT <= 0 && P.endu > 0) {
          P.rush = 0.7 + Math.random() * (0.5 + 1.0 * P.f);
          P.rushT = P.rush + 1.2 + Math.random() * (3.5 - 2 * P.f);
          P.cap = (Math.random() - 0.5) * 1.2;
          if (P.f > 0.2) { audio?.fishSplash?.(0.35 + 0.4 * P.f); navigator.vibrate?.(25); }
        }
      }
      tension = Math.max(0, tension - (0.32 + 0.2 * (1 - P.f)) * dt);
      if (P.D <= 1.2) { prendre(); return; }
      if (P.D > P.D0 + 20) return arreter('🎣 Il a pris le large… décroché !');
      // position du poisson : sur l'axe du lancer, il vire de bord en rush
      const ax = cible.x - origine.x, az = cible.z - origine.z, L = Math.hypot(ax, az) || 1;
      const ux = ax / L, uz = az / L, cap = P.cap * (P.rush > 0 ? 1 : 0.4) + Math.sin(t * 0.7) * 0.15;
      const vx = ux * Math.cos(cap) - uz * Math.sin(cap), vz = uz * Math.cos(cap) + ux * Math.sin(cap);
      let fx = origine.x + vx * P.D, fz = origine.z + vz * P.D;
      if (!isWater(fx, fz)) { fx = origine.x + ux * P.D; fz = origine.z + uz * P.D; }
      fishPos.x += (fx - fishPos.x) * Math.min(1, dt * 4);
      fishPos.z += (fz - fishPos.z) * Math.min(1, dt * 4);
      if (anim < 0.05) { fishPos.x = fx; fishPos.z = fz; }
      bouchon.position.set(fishPos.x, yB - 0.25 + (P.D < 3 ? 0.2 : 0), fishPos.z);
      if (P.D < 3 && Math.random() < dt * 2) { rond(fishPos.x, fishPos.z, 0.6); audio?.fishSplash?.(0.25); }
      const nom = P.dechet ? 'Quelque chose de lourd…' : P.f > 0.6 ? 'UN GROS !' : P.f > 0.25 ? 'Ça tire bien !' : 'Ça frétille…';
      show(`🎣 ${nom} ${P.rush > 0 ? '⚠️ IL TIRE, LAISSE FILER !' : ''}`, `${isTouch ? 'Fais des ronds avec le doigt pour mouliner' : 'E à petits coups pour mouliner'} · ${Math.max(0, P.D - 1.2).toFixed(0)} m`, tension);
    } else if (phase === 'prise') {
      if (tenu) tenu.rotation.y = Math.sin(t * 9) * 0.12 * Math.max(0, 1 - anim / 3);
      bouchon.visible = false;
      if (anim > 3.2) {
        cam.remove(tenu); tenu = null;
        canne.root.visible = true;
        // on relance : la canne reste en main
        const e = eauDevant(ctx.playerPos());
        arreter();
        if (e && peutPecher()) commencer(e);
        return;
      }
    }
    // la ligne : du scion au bouchon, un peu de ventre quand elle est molle
    canne.tip.getWorldPosition(tipW);
    const pos = lineGeo.attributes.position;
    const bx = bouchon.position.x, by = bouchon.position.y + (phase === 'combat' ? 0 : 0.05), bz = bouchon.position.z;
    const sag = phase === 'combat' ? (1 - tension) * 0.4 : phase === 'lancer' ? 0 : 0.5;
    for (let i = 0; i < NL; i++) {
      const k = i / (NL - 1);
      pos.setXYZ(i, tipW.x + (bx - tipW.x) * k, tipW.y + (by - tipW.y) * k - Math.sin(k * Math.PI) * sag, tipW.z + (bz - tipW.z) * k);
    }
    pos.needsUpdate = true;
    ligne.visible = phase !== 'prise';
  });
}
