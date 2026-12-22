// Décor du local technique de coco.png (voir cocoPng.js) : tout est en
// MeshBasicMaterial à ombres CUITES (couleurs de sommets, textures canvas) —
// aucune lumière, la même pièce à tous les paliers. `contaminer(mat)` remplace
// les textures, case par case, par LE VRAI fichier coco.png (uniforme partagé
// `U.uCoco`, 0 → 1).
// ÉCLAIRAGE calculé dans ce même shader, sans aucune vraie lumière : une teinte
// par section de 7 m (`U.uLampes`, allumées une à une), les nappes des
// réglettes, et la lueur chaude de Coco (`U.uSpot`).
// Repère : x = v (gauche = v croissant quand on avance), z = u, y = 0 au sol.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as R from '../../../shared/coco-regles.js';
import { batirMaquette, reduire } from './cocoMaquette.js';

const { W, L, H, COLS, RANGS, DU, DV, ZONES, FOND } = R;
export const PAS_LAMPE = 7, NB_LAMPES = 11;
export const FOND_H = 11; // hauteur de l'alcôve
export const U = { uCoco: { value: 0 }, uCocoTex: { value: null }, uCocoO: { value: new THREE.Vector3() },
  uLampes: { value: Array.from({ length: NB_LAMPES }, () => new THREE.Color(0, 0, 0)) }, uSpot: { value: new THREE.Vector4(0, 1.7, 11, 0) }, uVille: { value: 0 },
  uTrou: { value: new THREE.Vector4(0, -99, 0, 0) } }; // trou dans le sol : milieu (v, u), demi-côtés
const LUM = `uniform vec3 uLampes[${NB_LAMPES}]; uniform vec4 uSpot;
  vec3 cocoLum(vec3 p) {
    float s = clamp(p.z / ${PAS_LAMPE}.0 - 0.5, 0.0, ${NB_LAMPES - 1}.0); int i = int(floor(s)); int j = min(i + 1, ${NB_LAMPES - 1});
    vec3 l = mix(uLampes[i], uLampes[j], smoothstep(0.3, 0.7, fract(s)));
    float rx = abs(abs(p.x) - 3.0), rz = abs(mod(p.z + 0.5, 4.0) - 2.0);
    float nappe = exp(-(rx * rx * 0.16 + rz * rz * 0.2)) * (0.55 + 0.45 * clamp(p.y / ${H}, 0.0, 1.0));
    vec3 d = p - uSpot.xyz; float sp = uSpot.w * exp(-dot(d, d) * 0.085);
    return l * (0.56 + 0.72 * nappe) + vec3(1.0, 0.72, 0.42) * sp;
  }`;

function contaminer(mat, { grille = false, noix = true } = {}) {
  mat.fog = false;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; uniform vec3 uCocoO;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCW = (modelMatrix * vec4(transformed, 1.0)).xyz - uCocoO;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCW; uniform float uCoco; uniform vec4 uTrou; uniform sampler2D uCocoTex; ${LUM}
      float cocoH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (abs(vCW.y) < 0.06 && abs(vCW.x - uTrou.x) < uTrou.z && abs(vCW.z - uTrou.y) < uTrou.w) discard;
      ${noix ? '' : '/*'}
      if (uCoco > 0.0) {
        vec3 cn = abs(normalize(cross(dFdx(vCW), dFdy(vCW))));
        vec2 cu = (cn.y > 0.6 ? vCW.xz : (cn.x > 0.6 ? vCW.zy : vCW.xy)) / 0.75;
        vec2 cc = floor(cu); float ch = cocoH(cc + 7.0);
        float ck = clamp((uCoco * 1.12 - ch) * 9.0, 0.0, 1.0);
        ${grille ? 'vec2 cg = abs(fract(vMapUv * 5.0) - 0.5); if (max(cg.x, cg.y) > 0.475) ck = 0.0;' : ''}
        if (ck > 0.0) {
          float ca = (cocoH(cc + 91.0) - 0.5) * 1.4;
          vec2 cf = mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * (fract(cu) - 0.5) / (0.2 + 0.86 * ck);
          vec3 cb = cocoH(cc + 40.0) > 0.5 ? vec3(0.80, 0.69, 0.47) : vec3(0.32, 0.55, 0.42);
          vec4 ct = texture2D(uCocoTex, clamp(cf + 0.5, 0.0, 1.0));
          float ci = step(max(abs(cf.x), abs(cf.y)), 0.5) * ct.a;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(cb, ct.rgb, ci), smoothstep(0.0, 0.35, ck));
        }
      }
      ${noix ? '' : '*/'}
diffuseColor.rgb *= cocoLum(vCW);`);
  };
  mat.customProgramCacheKey = () => `coco3|${grille ? 1 : 0}${noix ? 1 : 0}`;
  return mat;
}

export function toile(w, h, peindre) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// texte centré qui rétrécit pour tenir
export function ecrire(g, txt, x, y, max, taille, police = '900') {
  let t = taille;
  do { g.font = `${police} ${t}px system-ui, sans-serif`; t -= 1; } while (g.measureText(txt).width > max && t > 8);
  g.fillText(txt, x, y);
}

const _c = new THREE.Color();
const FACES = [0.78, 0.7, 1, 0.42, 0.86, 0.62]; // px nx py ny pz nz
function boite(x0, x1, y0, y1, z0, z1, hex, { lum = false } = {}) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  teindre(g, hex, (i) => {
    const y = g.attributes.position.getY(i);
    return lum ? 1 : FACES[Math.floor(i / 4)] * (0.72 + 0.28 * Math.min(1, y / 1.2));
  });
  return g;
}
function teindre(g, hex, f = () => 1) {
  _c.set(hex);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = f(i); a[i * 3] = _c.r * k; a[i * 3 + 1] = _c.g * k; a[i * 3 + 2] = _c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function cylindre(x, y0, y1, z, r0, r1, hex, seg = 20) {
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg);
  const nn = g.attributes.normal;
  g.translate(x, (y0 + y1) / 2, z);
  return teindre(g, hex, (i) => 0.74 + 0.2 * nn.getX(i) + 0.26 * nn.getY(i));
}

const MOTS = [
  ['non certifiée', 'dépend de Coco', 'legacy', 'à vérifier', 'TODO', 'temporaire (2009)', 'ne pas lire', 'copie (3)', 'fissurée', 'v2_final', 'sans garantie'],
  ['mardi', 'undefined', 'fax', 'v2_final_VRAI', 'Internet Explorer', 'mot de passe', 'stagiaire', 'lundi (bis)', 'ancien ancien', 'dignité', 'patch du vendredi', 'null', 'l’autre gauche'],
];

// Les quatre symboles se distinguent par leur FORME
export function dessinerSymbole(g, k, x, y, r, teinte) {
  g.save(); g.translate(x, y); g.fillStyle = g.strokeStyle = teinte; g.lineWidth = r * 0.34; g.lineCap = g.lineJoin = 'round'; g.beginPath();
  if (k === 0) { g.moveTo(0, -r); g.lineTo(r, r * 0.8); g.lineTo(-r, r * 0.8); g.closePath(); g.fill(); }
  else if (k === 1) { g.arc(0, 0, r * 0.92, 0, 7); g.fill(); }
  else if (k === 2) { for (const d of [-0.42, 0.42]) { g.moveTo(-r, d * r); g.quadraticCurveTo(-r / 2, d * r - r * 0.7, 0, d * r); g.quadraticCurveTo(r / 2, d * r + r * 0.7, r, d * r); } g.stroke(); }
  else { g.moveTo(0, -r); g.lineTo(0, r); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); }
  g.restore();
}

export function batirDecor(ctx, { graine, cocoTex, y0, ox }) {
  const groupe = new THREE.Group();
  groupe.name = 'coco-local';
  groupe.position.set(ox, y0, 0);
  U.uCocoTex.value = cocoTex;
  U.uCocoO.value.set(ox, y0, 0);
  const jetables = [];
  const garde = (x) => { jetables.push(x); return x; };
  const uni = garde(contaminer(new THREE.MeshBasicMaterial({ vertexColors: true })));
  const lumi = garde(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  const neon = garde(contaminer(new THREE.MeshBasicMaterial({ vertexColors: true }), { noix: false }));
  const maille = (geos, mat = uni, parent = groupe) => {
    const m = new THREE.Mesh(garde(Array.isArray(geos) ? mergeGeometries(geos.map((g) => { g.deleteAttribute('uv'); return g; })) : geos), mat);
    m.userData.noCull = true; m.userData.noTile = true;
    parent.add(m);
    return m;
  };
  const texMat = (tex, o = {}) => garde(contaminer(new THREE.MeshBasicMaterial({ map: garde(tex), ...o }), o.grille ? { grille: true } : {}));

  // --- Murs : peinture d'administration, tuyaux, plinthe, prises -----------
  const mur = toile(1024, 444, (g, w, h) => {
    const m = h / H;
    const d = g.createLinearGradient(0, 0, 0, h);
    d.addColorStop(0, '#b9bda9'); d.addColorStop(0.25, '#dcdcc6'); d.addColorStop(1, '#c9cbb6');
    g.fillStyle = d; g.fillRect(0, 0, w, h);
    const b = g.createLinearGradient(0, h - 1.5 * m, 0, h);
    b.addColorStop(0, '#5f9186'); b.addColorStop(1, '#3a625a');
    g.fillStyle = b; g.fillRect(0, h - 1.5 * m, w, 1.5 * m);
    g.fillStyle = '#e9e2c0'; g.fillRect(0, h - 1.56 * m, w, 0.07 * m);
    g.fillStyle = '#26312f'; g.fillRect(0, h - 0.14 * m, w, 0.14 * m);
    // joints de panneaux et salissures à motif fixe
    g.fillStyle = 'rgba(40,50,45,0.16)';
    for (let i = 0; i < 6; i++) g.fillRect(i * w / 6, 0, 2, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,55,35,${0.02 + (i % 5) * 0.008})`; g.fillRect((i * 397) % w, (i * 211) % h, 3 + (i * 7) % 26, 2 + (i * 5) % 40); }
    // tuyaux
    for (const [y, e, c1, c2] of [[0.62, 0.2, '#e7b23c', '#8c5f12'], [0.95, 0.13, '#cf4a3c', '#74201a'], [1.16, 0.09, '#5b8fc4', '#274a70']]) {
      const q = g.createLinearGradient(0, y * m, 0, (y + e) * m);
      q.addColorStop(0, c2); q.addColorStop(0.3, c1); q.addColorStop(1, c2);
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, (y + e) * m, w, 0.12 * m);
      g.fillStyle = q; g.fillRect(0, y * m, w, e * m);
      g.fillStyle = '#4b4f4c'; for (let i = 0; i < 4; i++) g.fillRect(60 + i * 256, (y - 0.03) * m, 16, (e + 0.06) * m);
    }
    // prises et boîtier
    g.fillStyle = '#efeee4'; for (const x of [150, 210, 800]) { g.fillRect(x, h - 0.6 * m, 30, 24); g.fillStyle = '#333'; g.fillRect(x + 8, h - 0.6 * m + 10, 4, 5); g.fillRect(x + 18, h - 0.6 * m + 10, 4, 5); g.fillStyle = '#efeee4'; }
  });
  mur.wrapS = THREE.RepeatWrapping;
  const matMur = texMat(mur, { vertexColors: true });
  const TEINTES = [[-1, 0xffffff], [R.PORTE_U, 0xcfd4ff], [ZONES[0], 0xbfe2ff], [24, 0xfff0d8], [ZONES[1], 0xffc9dc], [39.5, 0xe9ffd8], [R.TIMIDE_U, 0xfff0c8], [L, 0xfff0c8]];
  const murs = [];
  for (let i = 0; i + 1 < TEINTES.length; i++) {
    const [a, hex] = TEINTES[i], b = TEINTES[i + 1][0];
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(b - a, H);
      g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.translate(s * W / 2, H / 2, (a + b) / 2);
      const uv = g.attributes.uv, p = g.attributes.position;
      for (let j = 0; j < uv.count; j++) uv.setX(j, p.getZ(j) / 12 * s);
      murs.push(teindre(g, hex));
    }
  }
  for (const [z, ry] of [[-1, 0]]) {
    const g = new THREE.PlaneGeometry(W, H); g.rotateY(ry); g.translate(0, H / 2, z); murs.push(teindre(g, 0xf4f1e2));
  }
  const mm = new THREE.Mesh(garde(mergeGeometries(murs)), matMur); mm.userData.noCull = mm.userData.noTile = true; groupe.add(mm);

  // --- Sol et plafond ------------------------------------------------------
  const lino = toile(512, 512, (g, w) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#8f9a94' : '#a9b3aa'; g.fillRect(i * w / 4, j * w / 4, w / 4, w / 4); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(20,30,30,0.10)'; g.fillRect((i * 193) % w, (i * 331) % w, 2 + i % 4, 2); }
  });
  lino.wrapS = lino.wrapT = THREE.RepeatWrapping; lino.repeat.set(W / 4, (L + 1) / 4);
  const sol = new THREE.Mesh(garde(new THREE.PlaneGeometry(W, L + 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, (L - 1) / 2)), texMat(lino));
  const faux = toile(256, 256, (g, w) => {
    g.fillStyle = '#c8c9bf'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 420; i++) { g.fillStyle = 'rgba(70,70,60,0.35)'; g.fillRect((i * 97) % w, (i * 173) % w, 2, 2); }
    g.strokeStyle = '#7f8278'; g.lineWidth = 5; g.strokeRect(0, 0, w, w);
  });
  faux.wrapS = faux.wrapT = THREE.RepeatWrapping; faux.repeat.set(W / 1.5, (L + 1) / 1.5);
  const plafond = new THREE.Mesh(garde(new THREE.PlaneGeometry(W, L + 1).rotateX(Math.PI / 2).translate(0, H, (L - 1) / 2)), texMat(faux));
  for (const m of [sol, plafond]) { m.userData.noCull = m.userData.noTile = true; groupe.add(m); }
  // réglettes + leur reflet doux au sol
  const neons = [];
  for (let z = 1.5; z < L; z += 4) for (const x of [-3, 3]) neons.push(boite(x - 0.14, x + 0.14, H - 0.1, H - 0.03, z - 1.1, z + 1.1, 0xffffff, { lum: true }));
  const mNeons = maille(neons, neon);

  // --- Panneaux ------------------------------------------------------------
  // (côté : 'g' mur de gauche v = +W/2, 'd' droite, 'f' face à soi, 'r' dos)
  function panneau(tex, w, h, cote, v, y, u, incline = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    g.rotateZ(incline);
    g.rotateY({ g: -Math.PI / 2, d: Math.PI / 2, f: Math.PI, r: 0 }[cote]);
    const m = new THREE.Mesh(garde(g), texMat(tex));
    m.position.set(v, y, u);
    m.userData.noCull = m.userData.noTile = true;
    groupe.add(m);
    return m;
  }
  const affiche = (titre, lignes, { fond = '#f3c533', encre = '#1a1a1a', w = 512, h = 300, taille = 62 } = {}) => toile(w, h, (g) => {
    g.fillStyle = fond; g.fillRect(0, 0, w, h);
    g.strokeStyle = encre; g.lineWidth = 9; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = encre; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lignes.length, p = (h - 60) / (n + 1.4);
    ecrire(g, titre, w / 2, 30 + p * 0.75, w - 70, taille);
    lignes.forEach((l, i) => ecrire(g, l, w / 2, 30 + p * (i + 1.75), w - 70, taille * 0.56, '700'));
  });
  const M = W / 2 - 0.02;
  panneau(affiche('NE PAS APPUYER', ['(poste n° 1)'], { fond: '#d8372c', encre: '#fff' }), 1.9, 1.1, 'd', -M, 2.3, 4);
  panneau(affiche('NE PAS APPUYER', ['non plus (poste n° 2)'], { fond: '#d8372c', encre: '#fff' }), 1.9, 1.1, 'g', M, 2.3, 4);
  panneau(affiche('LABORATOIRE MUNICIPAL', ['DES DÉPENDANCES', 'Niveau −7 · accès à deux opérateurs'], { fond: '#f4f1e2', taille: 50 }), 2.6, 1.45, 'f', 0, 4.25, R.PORTE_U - 0.27);
  panneau(affiche('CONSIGNES', ['1. Ne rien débrancher.', '2. Si c’est débranché, rebrancher.', '3. Il n’y a pas de 3.'], { fond: '#f4f1e2', h: 360 }), 1.7, 1.2, 'd', -M, 2.35, 1.6);
  panneau(affiche('PIÈCE À DÉPLACER', ['coco.png — tenir à deux mains', 'Celui qui la porte ne voit plus qu’elle.', 'L’autre a la carte.'], { h: 360 }), 2.6, 1.8, 'd', -M, 2.5, 11.4);
  panneau(affiche('SOL PARTIELLEMENT DÉPENDANT', ['✓  dalle autonome : tient toute seule', '✕  dalle qui a besoin de Coco'], {}), 3, 1.6, 'd', -M, 2.7, 16.5);
  panneau(affiche('RELAIS SYNDICAL', ['Chacun son tour de noix', '(convention collective, art. 7)'], { fond: '#3f6fb0', encre: '#fff' }), 2.8, 1.5, 'd', -M, 2.6, 26.5);
  panneau(affiche('ATTENTION AU PLAFOND', ['Certains jours, c’est le sol'], {}), 2.8, 1.4, 'd', -M, 2.6, 31);
  panneau(affiche('CONTRÔLE VISUEL', ['Seul le porteur voit le symbole.', 'Seul l’autre atteint les leviers.'], { fond: '#f4f1e2' }), 2.6, 1.4, 'g', M, 3.6, 31.4);
  const enseigne = panneau(affiche('CONSERVATION AU FROID', ['Déposer la dépendance ici. Pas là : ici.'], { fond: '#e7eef4', w: 1024, h: 230, taille: 84 }), 8.4, 1.75, 'f', 0, 3.95, L - 0.06);
  // affichette collée de travers : l'indice
  panneau(toile(400, 300, (g) => {
    g.fillStyle = '#fff59a'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#26355c'; g.textAlign = 'center';
    g.font = 'italic 700 40px cursive, sans-serif'; g.fillText('Rappel :', 200, 70);
    ecrire(g, 'Stockage à froid', 200, 145, 360, 44, 'italic 700'); ecrire(g, '= le café du Gardien', 200, 205, 360, 44, 'italic 700');
    ecrire(g, '(il est toujours froid)', 200, 258, 340, 30, 'italic 500');
  }), 1.5, 1.1, 'd', -M, 1.95, 49.2, 0.08);

  // --- Sas : cloison, porte, boutons --------------------------------------
  const PU = R.PORTE_U;
  maille([
    boite(-W / 2, -1.6, 0, H, PU - 0.25, PU + 0.25, 0xb8b29a), boite(1.6, W / 2, 0, H, PU - 0.25, PU + 0.25, 0xb8b29a),
    boite(-1.6, 1.6, 3.1, H, PU - 0.25, PU + 0.25, 0xb8b29a),
    boite(-1.75, -1.6, 0, 3.2, PU - 0.32, PU + 0.32, 0xe0a81e), boite(1.6, 1.75, 0, 3.2, PU - 0.32, PU + 0.32, 0xe0a81e), boite(-1.75, 1.75, 3.1, 3.25, PU - 0.32, PU + 0.32, 0xe0a81e),
  ]);
  const porte = panneau(toile(512, 512, (g, w) => {
    g.fillStyle = '#6d7780'; g.fillRect(0, 0, w, w);
    g.save(); g.beginPath(); g.rect(0, 0, w, 90); g.rect(0, w - 90, w, 90); g.clip();
    for (let i = -10; i < 24; i++) { g.fillStyle = i % 2 ? '#f3c533' : '#22262a'; g.beginPath(); g.moveTo(i * 44, 0); g.lineTo(i * 44 + 44, 0); g.lineTo(i * 44 - 200, w); g.lineTo(i * 44 - 244, w); g.fill(); }
    g.restore();
    g.fillStyle = '#e8ecee'; g.textAlign = 'center'; ecrire(g, 'DEUX OPÉRATEURS', w / 2, 225, 440, 54); ecrire(g, 'OU RIEN', w / 2, 290, 440, 54);
    ecrire(g, 'EN MÊME TEMPS', w / 2, 350, 440, 34, '600');
  }), 3.2, 3.1, 'f', 0, 1.55, PU);
  const boutons = R.BOUTONS.map((b) => {
    maille([cylindre(b.v, 0, 0.95, b.u, 0.28, 0.22, 0xe0a81e), cylindre(b.v, 0.95, 1.03, b.u, 0.3, 0.3, 0x2a2d30)]);
    const cap = maille([cylindre(0, 0, 0.14, 0, 0.2, 0.17, 0xe2231a)], lumi);
    cap.position.set(b.v, 1.03, b.u);
    return cap;
  });

  // --- Socles ---------------------------------------------------------------
  const cone = garde(toile(8, 64, (g) => { const d = g.createLinearGradient(0, 0, 0, 64); d.addColorStop(0, 'rgba(255,244,200,0.55)'); d.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = d; g.fillRect(0, 0, 8, 64); }));
  const matCone = garde(new THREE.MeshBasicMaterial({ map: cone, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.35, fog: false }));
  R.SOCLES.forEach((s, i) => {
    maille([cylindre(s.v, 0, 0.12, s.u, 0.8, 0.75, 0x9a9484, 28), cylindre(s.v, 0.12, 1, s.u, 0.42, 0.36, 0xf4efe2, 28), cylindre(s.v, 1, 1.08, s.u, 0.5, 0.5, i ? 0x3f6fb0 : 0xd8b04a, 28)]);
    const c = new THREE.Mesh(garde(new THREE.CylinderGeometry(0.35, 1.1, H - 1, 24, 1, true)), matCone);
    c.position.set(s.v, 1 + (H - 1) / 2, s.u); c.userData.noCull = c.userData.noTile = true;
    groupe.add(c);
  });

  // --- Dalles (vue du guide, vue neutre, vue « aide » après trois chutes) ---
  const dalles = ZONES.map((z0, zone) => {
    const ch = R.chemin(graine, zone);
    const peint = (mode) => toile(1200, 1000, (g, w, h) => {
      for (let r = 0; r < RANGS; r++) for (let c = 0; c < COLS; c++) {
        const x = (COLS - 1 - c) * w / COLS, y = (RANGS - 1 - r) * h / RANGS, tw = w / COLS, th = h / RANGS;
        const ok = ch[r].has(c), guide = mode === 'guide';
        g.save(); g.beginPath(); g.rect(x, y, tw, th); g.clip();
        g.fillStyle = guide ? (ok ? '#d9f2df' : '#3b1f24') : (r + c) % 2 ? '#8b919c' : '#9aa0aa';
        g.fillRect(x, y, tw, th);
        // Lisible SANS la couleur : stable = clair, cadre plein, coche ;
        // instable = sombre, hachures, croix. (Et deux mots différents.)
        if (guide && !ok) { g.strokeStyle = 'rgba(226,120,104,0.42)'; g.lineWidth = 13; for (let k = -th; k < tw; k += 46) { g.beginPath(); g.moveTo(x + k, y + th); g.lineTo(x + k + th, y); g.stroke(); } }
        if (guide && ok) { g.strokeStyle = '#176b3a'; g.lineWidth = 16; g.strokeRect(x + 20, y + 20, tw - 40, th - 40); }
        const d = g.createLinearGradient(x, y, x, y + th); d.addColorStop(0, 'rgba(255,255,255,0.12)'); d.addColorStop(1, 'rgba(0,0,0,0.12)');
        g.fillStyle = d; g.fillRect(x, y, tw, th);
        g.restore();
        g.strokeStyle = '#1b1e23'; g.lineWidth = 8; g.strokeRect(x, y, tw, th);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
        const mx = x + tw / 2, my = y + th / 2;
        const coche = (e, l, teinte) => { g.strokeStyle = teinte; g.lineWidth = l; g.beginPath(); g.moveTo(mx - 34 * e, my - 22); g.lineTo(mx - 8 * e, my + 4 * e - 22); g.lineTo(mx + 38 * e, my - 42 * e - 12); g.stroke(); };
        if (guide && ok) { coche(1, 17, '#0f5a2e'); g.fillStyle = '#0c3f21'; ecrire(g, 'STABLE', mx, my + 44, tw - 80, 40); }
        else if (guide) {
          g.strokeStyle = '#ffd9d0'; g.lineWidth = 15; g.beginPath(); g.moveTo(mx - 25, my - 52); g.lineTo(mx + 25, my - 8); g.moveTo(mx + 25, my - 52); g.lineTo(mx - 25, my - 8); g.stroke();
          g.fillStyle = 'rgba(28,12,15,0.8)'; g.fillRect(x + 14, my + 14, tw - 28, 54); g.fillStyle = '#ffe9e3'; ecrire(g, MOTS[zone][(r * 5 + c * 3 + graine) % MOTS[zone].length], mx, my + 42, tw - 50, 36);
        } else {
          g.fillStyle = 'rgba(30,34,40,0.35)'; g.font = '900 80px system-ui'; g.fillText('?', mx, my + 4);
          if (mode === 'aide' && ok) { g.setLineDash([16, 14]); g.strokeStyle = '#f4fff6'; g.lineWidth = 9; g.strokeRect(x + 24, y + 24, tw - 48, th - 48); g.setLineDash([]); }
        }
      }
    });
    const cartes = { guide: garde(peint('guide')), neutre: garde(peint('neutre')), aide: garde(peint('aide')) };
    const mat = garde(contaminer(new THREE.MeshBasicMaterial({ map: cartes.neutre }), { grille: true }));
    const m = new THREE.Mesh(garde(new THREE.PlaneGeometry(W, RANGS * DU).rotateX(-Math.PI / 2).rotateY(Math.PI)), mat);
    m.position.set(0, 0.02, z0 + RANGS * DU / 2);
    m.userData.noCull = m.userData.noTile = true;
    groupe.add(m);
    return { montrer(mode) { mat.map = cartes[mode]; }, eclat(k) { mat.color.setScalar(k); } }; // (0,5 = endormies)
  });
  // --- Mobilier qui change de plafond --------------------------------------
  const meubles = [];
  const meuble = (v, u, ry, geos, h) => {
    const p = new THREE.Group();
    maille(geos, uni, p);
    p.position.set(v, 0, u); p.rotation.y = ry;
    groupe.add(p);
    const i = meubles.length;
    meubles.push({ p, v, u, ry, h, v2: ((i * 5) % 9 - 4) * 1.15, u2: ZONES[1] + 0.9 + (i * 1.27) % 8.6, d: (i * 0.137) % 0.4 });
  };
  const bureau = () => [boite(-0.8, 0.8, 0.7, 0.76, -0.4, 0.4, 0xc79a5b), boite(-0.78, -0.7, 0, 0.7, -0.36, 0.36, 0x6f7780), boite(0.36, 0.78, 0.05, 0.7, -0.36, 0.36, 0x7f8790),
    boite(-0.35, 0.25, 0.82, 1.24, -0.12, -0.06, 0x23272c), boite(-0.31, 0.21, 0.86, 1.2, -0.06, -0.05, 0x4db3e8), boite(-0.1, 0, 0.76, 0.84, -0.14, -0.04, 0x23272c), boite(-0.35, 0.15, 0.76, 0.785, 0.08, 0.25, 0xe5e2d6)];
  const chaise = () => [cylindre(0, 0.05, 0.45, 0, 0.04, 0.04, 0x333333, 8), boite(-0.25, 0.25, 0.45, 0.53, -0.25, 0.25, 0xb23a48), boite(-0.23, 0.23, 0.6, 1.05, 0.2, 0.27, 0xb23a48), boite(-0.28, 0.28, 0.03, 0.08, -0.04, 0.04, 0x333333), boite(-0.04, 0.04, 0.03, 0.08, -0.28, 0.28, 0x333333)];
  const plante = () => [cylindre(0, 0, 0.42, 0, 0.18, 0.25, 0xc4683c, 14), ...[0, 1, 2, 3, 4, 5, 6].map((k) => { const g = new THREE.ConeGeometry(0.13, 1.1, 5); g.translate(0, 0.55, 0); g.rotateZ(0.35 + (k % 3) * 0.17); g.rotateY(k * 0.9); g.translate(0, 0.4, 0); return teindre(g, k % 2 ? 0x3d8b4f : 0x5aa85f, (i) => 0.75 + 0.25 * ((i * 7) % 5) / 5); })];
  const classeur = () => [boite(-0.3, 0.3, 0, 1.4, -0.3, 0.3, 0x5d7fa3), ...[0.1, 0.45, 0.8, 1.12].map((y) => boite(-0.27, 0.27, y, y + 0.27, 0.3, 0.32, 0x7fa0c2)), ...[0.2, 0.55, 0.9, 1.22].map((y) => boite(-0.08, 0.08, y, y + 0.04, 0.32, 0.36, 0xe8e8e8))];
  const M2 = Math.PI / 2;
  meuble(5.2, 25.2, -M2, bureau(), 1.3); meuble(4.2, 25.2, M2, chaise(), 1.1);
  meuble(5.2, 27.6, -M2, bureau(), 1.3); meuble(4.2, 27.7, M2 + 0.4, chaise(), 1.1);
  meuble(-5.4, 24.6, M2, classeur(), 1.4); meuble(-5.4, 25.3, M2, classeur(), 1.4); meuble(-5.3, 28.6, 0, plante(), 1.6);
  meuble(5.3, 40.6, 0, plante(), 1.6); meuble(-5.4, 40.4, M2, classeur(), 1.4); meuble(5.2, 42.2, -M2, bureau(), 1.3); meuble(4.2, 42.3, M2, chaise(), 1.1);
  // photocopieuse (reste au sol : elle est louée)
  const COPIEUR = { u: 8.4, v: 5 };
  maille([boite(4.5, 5.5, 0, 0.95, 7.8, 9, 0xd9d8cf), boite(4.45, 5.55, 0.95, 1.06, 7.75, 9.05, 0x3b4046), boite(4.2, 4.5, 0.55, 0.6, 8, 8.8, 0xf4f4ee), boite(4.6, 4.8, 1.06, 1.12, 7.9, 8.4, 0x57d08a)]);
  // comptoir du Gardien
  maille([boite(-5.2, -3.2, 0, 1.05, 8.2, 8.7, 0x8a5a33), boite(-5.3, -3.1, 1.05, 1.12, 8.1, 8.8, 0xd9b67c), cylindre(-3.6, 1.12, 1.24, 8.45, 0.05, 0.06, 0xf5f5f5, 12), boite(-4.9, -4.4, 1.12, 1.4, 8.35, 8.4, 0x23272c)]);

  // --- Tableau des dépendances : la raison d'être de la pièce -------------
  // (UNE toile, reposée à trois endroits, repeinte à chaque changement)
  const tCv = document.createElement('canvas'); tCv.width = 1024; tCv.height = 640;
  const tTex = garde(new THREE.CanvasTexture(tCv)); tTex.colorSpace = THREE.SRGBColorSpace; tTex.anisotropy = 4;
  const matT = garde(new THREE.MeshBasicMaterial({ map: tTex, fog: false }));
  for (const [u, v, w, cote] of [[10.6, M, 3.7, 'g'], [26.4, M, 3.1, 'g'], [54, M, 3.1, 'g']]) {
    const g = new THREE.PlaneGeometry(w, w * 0.625); g.rotateY(cote === 'g' ? -Math.PI / 2 : Math.PI / 2);
    const m = new THREE.Mesh(garde(g), matT); m.position.set(v - 0.05, 2.55, u); m.userData.noCull = m.userData.noTile = true; groupe.add(m);
    maille([boite(v - 0.04, v + 0.02, 2.55 - w * 0.3125 - 0.08, 2.55 + w * 0.3125 + 0.08, u - w / 2 - 0.08, u + w / 2 + 0.08, 0x23282d)]);
  }
  function tableau(lignes, bas) {
    const g = tCv.getContext('2d');
    g.fillStyle = '#081410'; g.fillRect(0, 0, 1024, 640);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#9dffc4'; g.font = '700 40px ui-monospace, monospace'; g.fillText('LYON — DÉPENDANCES CRITIQUES', 36, 50);
    g.fillRect(36, 82, 952, 4);
    lignes.forEach(([nom, etat, n], k) => {
      const y = 132 + k * 70;
      g.fillStyle = '#7fd8a4'; g.textAlign = 'left'; g.font = '700 37px ui-monospace, monospace'; g.fillText(nom, 96, y);
      // niveau : forme ET couleur (rond plein, triangle, croix)
      g.fillStyle = g.strokeStyle = ['#7dffb0', '#ffd257', '#ff7a66'][n]; g.lineWidth = 9; g.beginPath();
      if (n === 0) { g.arc(58, y, 13, 0, 7); g.fill(); } else if (n === 1) { g.moveTo(58, y - 17); g.lineTo(76, y + 14); g.lineTo(40, y + 14); g.fill(); } else { g.moveTo(45, y - 13); g.lineTo(71, y + 13); g.moveTo(71, y - 13); g.lineTo(45, y + 13); g.stroke(); }
      g.textAlign = 'right'; ecrire(g, etat, 988, y, 500, 37, '700');
    });
    g.fillStyle = '#7dffb0'; g.fillRect(36, 548, 952, 3); g.textAlign = 'left'; g.fillStyle = '#ffe3a1'; ecrire(g, bas, 36, 594, 952, 34, '700');
    tTex.needsUpdate = true;
  }
  // calendrier mural (le mardi n'y est déjà plus)
  const cal = (j, n) => toile(256, 320, (g) => { g.fillStyle = '#fdfbf2'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#b5302a'; g.fillRect(0, 0, 256, 74); g.textAlign = 'center'; g.fillStyle = '#fff'; ecrire(g, j, 128, 52, 230, 42); g.fillStyle = '#222'; g.font = '900 150px system-ui'; g.fillText(n, 128, 235); });
  const cals = [cal('LUNDI', '21'), cal('MERCREDI', '23')].map(garde);
  const mCal = panneau(cals[0], 0.62, 0.78, 'd', -M, 2.2, 8.9);
  // câbles : du socle vers le plafond, chacun à son étiquette
  const CABLES = [['Saône', 0x3f7fd0, -1.6], ['feux rouges', 0xd8372c, -0.8], ['quenelles', 0xe7b23c, 0.8], ['mardi', 0x8b5fc4, 1.6]];
  const cab = [];
  CABLES.forEach(([, hex, v], k) => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(v * 0.2, 0.5, 11.4), new THREE.Vector3(v * 0.7, 0.06, 12), new THREE.Vector3(v * 1.8, 0.05, 12.5), new THREE.Vector3(Math.sign(v) * (5.7 - (k % 2) * 0.18), 0.1, 12.9), new THREE.Vector3(Math.sign(v) * (5.86 - (k % 2) * 0.18), 1.5, 13), new THREE.Vector3(Math.sign(v) * (5.86 - (k % 2) * 0.18), H, 13)]);
    const g = new THREE.TubeGeometry(c, 40, 0.055, 6); const nn = g.attributes.normal; cab.push(teindre(g, hex, (i) => 0.7 + 0.3 * nn.getY(i)));
  });
  maille(cab);
  panneau(affiche('→ Saône', ['→ feux rouges'], { fond: '#fff', h: 200, taille: 60 }), 0.9, 0.36, 'd', -M, 1.9, 13.55);
  panneau(affiche('→ quenelles', ['→ mardi'], { fond: '#fff', h: 200, taille: 60 }), 0.9, 0.36, 'g', M, 1.9, 13.55);
  // registre sur le comptoir
  maille([boite(-4.15, -3.75, 1.12, 1.17, 8.28, 8.62, 0x7a2f2a), boite(-4.13, -3.77, 1.17, 1.19, 8.3, 8.6, 0xf6f1df)]);

  // le bord arraché de la dalle qui s'ouvre
  const margelle = new THREE.Group(); margelle.visible = false; groupe.add(margelle);
  { const a = DV / 2 - 0.05, b = DU / 2 - 0.05, h = [0x3a3f47, 0x565c66]; maille([boite(-a, a, -0.16, -0.01, -b, -b + 0.05, h[0]), boite(-a, a, -0.16, -0.01, b - 0.05, b, h[1]), boite(-a, -a + 0.05, -0.16, -0.01, -b, b, h[1]), boite(a - 0.05, a, -0.16, -0.01, -b, b, h[0])], uni, margelle); }

  // --- LA PORTE TIMIDE : cloison, deux battants, un visage qui regarde ailleurs
  const TU = R.TIMIDE_U, cloi = 0xc7cdb4;
  maille([boite(-W / 2, -1.7, 0, H, TU - 0.2, TU + 0.2, cloi), boite(1.7, W / 2, 0, H, TU - 0.2, TU + 0.2, cloi), boite(-1.7, 1.7, 2.95, H, TU - 0.2, TU + 0.2, cloi), boite(-1.85, -1.7, 0, 3.05, TU - 0.27, TU + 0.27, 0x6f9a7d), boite(1.7, 1.85, 0, 3.05, TU - 0.27, TU + 0.27, 0x6f9a7d), boite(-1.85, 1.85, 2.95, 3.1, TU - 0.27, TU + 0.27, 0x6f9a7d)]);
  const visage = (vue) => toile(512, 448, (g, w, h) => {
    g.fillStyle = '#e9d9b4'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,90,50,0.16)'; for (let i = 0; i < 26; i++) g.fillRect((i * 71) % w, 0, 3, h);
    g.strokeStyle = '#8d6f42'; g.lineWidth = 9; g.strokeRect(14, 14, w / 2 - 24, h - 28); g.strokeRect(w / 2 + 10, 14, w / 2 - 24, h - 28);
    for (const s of [-1, 1]) { const x = w / 2 + s * 96; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 150, 38, vue ? 44 : 30, 0, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#3a2c1a'; g.stroke();
      g.fillStyle = '#2a1e12'; g.beginPath(); g.arc(x + (vue ? 0 : 17), 150 + (vue ? 0 : -10), 15, 0, 7); g.fill();
      if (vue) { g.fillStyle = 'rgba(232,90,80,0.55)'; g.beginPath(); g.ellipse(x + s * 34, 214, 34, 18, 0, 0, 7); g.fill(); } }
    g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); if (vue) g.arc(w / 2, 262, 13, 0, 7); else g.arc(w / 2, 236, 30, 0.35, Math.PI - 0.35); g.stroke();
    g.fillStyle = '#b98a2f'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 26, 330, 11, 0, 7); g.fill(); }
  });
  const visages = [garde(visage(false)), garde(visage(true))], matV = garde(contaminer(new THREE.MeshBasicMaterial({ map: visages[0], side: THREE.DoubleSide }), { noix: false }));
  const vantaux = [-1, 1].map((c) => { const g = new THREE.PlaneGeometry(1.7, 2.95); g.rotateY(Math.PI); g.translate(c * 0.85, 1.475, TU); const uv = g.attributes.uv, q = g.attributes.position; for (let k = 0; k < 4; k++) uv.setX(k, 0.5 - q.getX(k) / 3.4); const m = new THREE.Mesh(garde(g), matV); m.userData.noCull = m.userData.noTile = true; groupe.add(m); return m; });
  panneau(affiche('PORTE TIMIDE', ['Merci de ne pas la regarder.', 'Elle fait ce qu’elle peut.'], { fond: '#f4f1e2' }), 2.4, 1.25, 'f', 0, 4.0, TU - 0.24);
  // l'interrupteur du plafond (il ne sert que la pièce à l'envers)
  { const q = R.INTERRUPTEUR; maille([boite(-q.v - 0.32, -q.v + 0.32, H - 0.12, H - 0.03, q.u - 0.32, q.u + 0.32, 0x3a4149)]); maille([boite(-q.v - 0.17, -q.v + 0.17, H - 0.26, H - 0.12, q.u - 0.2, q.u + 0.2, 0xf3c533)], lumi);
    const g = new THREE.PlaneGeometry(1.5, 0.7).rotateZ(Math.PI).rotateX(Math.PI / 2); const m = new THREE.Mesh(garde(g), texMat(affiche('BAS / HAUT', ['appuyer une fois'], { fond: '#f3c533', h: 240 }))); m.position.set(-q.v, H - 0.02, q.u - 0.85); m.userData.noCull = m.userData.noTile = true; groupe.add(m); }

  // --- Leviers et barrière (dalles B) --------------------------------------
  const plaques = R.LEVIERS.map((l, k) => {
    maille([boite(5.7, 5.98, 0.8, 1.75, l.u - 0.28, l.u + 0.28, 0x3a4149)]);
    panneau(toile(128, 128, (g) => { g.fillStyle = '#f4f1e2'; g.fillRect(0, 0, 128, 128); g.lineWidth = 8; g.strokeStyle = '#1a1a1a'; g.strokeRect(5, 5, 118, 118); dessinerSymbole(g, k, 64, 64, 38, '#1a1a1a'); }), 0.5, 0.5, 'g', 5.68, 2.08, l.u);
    const manche = new THREE.Group(); maille([boite(-0.03, 0.03, 0, 0.5, -0.03, 0.03, 0xd8dde0), cylindre(0, 0.46, 0.6, 0, 0.065, 0.065, 0xd8372c, 12)], uni, manche);
    manche.position.set(5.66, 1.25, l.u); manche.rotation.z = 0.5; groupe.add(manche);
    return manche;
  });
  const barriere = new THREE.Mesh(garde(new THREE.PlaneGeometry(W, 2.6)), garde(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, opacity: 0.85, map: garde(toile(1024, 224, (g, w, h) => {
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? 'rgba(255,214,120,0.75)' : 'rgba(255,120,90,0.75)'; g.fillRect(0, 12 + i * 32, w, 5); }
    g.fillStyle = 'rgba(20,14,10,0.82)'; g.fillRect(w / 2 - 210, 62, 420, 96); g.fillStyle = '#ffe3a1'; g.textAlign = 'center'; ecrire(g, 'CONTRÔLE VISUEL', w / 2, 106, 390, 40); ecrire(g, 'montrez le symbole à l’autre', w / 2, 142, 390, 26, '600');
  })) })));
  barriere.rotation.y = Math.PI; barriere.position.set(0, 1.3, R.VERROU_U); barriere.userData.noCull = barriere.userData.noTile = true; groupe.add(barriere);

  // --- Réceptacles ----------------------------------------------------------
  const [rs, rc, rg] = R.RECEPTACLES;
  // baie de serveurs
  const dev = toile(256, 512, (g, w, h) => {
    g.fillStyle = '#14181d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = '#262d35'; g.fillRect(12, 12 + i * 35, w - 24, 29); for (let k = 0; k < 9; k++) { g.fillStyle = ['#46e07c', '#46e07c', '#f3c533', '#e8483c', '#3a424c'][(i * 5 + k * 3) % 5]; g.fillRect(24 + k * 13, 22 + i * 35, 7, 7); } g.fillStyle = '#0c0f12'; g.fillRect(150, 20 + i * 35, 82, 12); }
    g.fillStyle = '#eee'; g.fillRect(40, 190, 176, 60); g.fillStyle = '#111'; g.textAlign = 'center'; ecrire(g, 'SERVEUR', 128, 215, 160, 34); ecrire(g, 'chaud', 128, 242, 160, 24, '600');
  });
  maille([boite(rs.v - 0.75, rs.v + 0.75, 0, 3, rs.u + 0.05, rs.u + 1.2, 0x1c2229)]);
  panneau(dev, 1.5, 3, 'f', rs.v, 1.5, rs.u + 0.04);
  // corbeille
  const seau = new THREE.CylinderGeometry(0.75, 0.58, 1.5, 24, 1, true); seau.translate(rc.v, 0.75, rc.u + 0.6);
  const grillage = toile(256, 128, (g) => { g.clearRect(0, 0, 256, 128); g.strokeStyle = '#8fa0ad'; g.lineWidth = 5; for (let i = -8; i < 24; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 128, 128); g.moveTo(i * 16 + 128, 0); g.lineTo(i * 16, 128); g.stroke(); } });
  grillage.wrapS = THREE.RepeatWrapping; grillage.repeat.set(3, 1);
  const seauM = new THREE.Mesh(garde(seau), texMat(grillage, { alphaTest: 0.4, side: THREE.DoubleSide })); seauM.userData.noCull = seauM.userData.noTile = true; groupe.add(seauM);
  maille([cylindre(rc.v, 0, 0.05, rc.u + 0.6, 0.6, 0.6, 0x6d7a85), ...[0, 1, 2, 3, 4].map((k) => { const g = new THREE.IcosahedronGeometry(0.2 + k * 0.02, 0).toNonIndexed(); const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); q.setAttribute('normal', g.attributes.normal); q.setAttribute('uv', g.attributes.uv); q.setIndex([...Array(g.attributes.position.count).keys()]); q.translate(rc.v + Math.cos(k * 2.4) * 0.3, 0.25 + k * 0.12, rc.u + 0.6 + Math.sin(k * 2.4) * 0.3); return teindre(q, 0xf1efe6, (i) => 0.7 + 0.3 * ((Math.floor(i / 3) * 7) % 10) / 10); })]);
  panneau(affiche('Corbeille (1)', ['définitif, comme au bureau'], { fond: '#e7eef4' }), 1.05, 0.5, 'f', rc.v, 1.02, rc.u - 0.14); // accrochée au grillage : elle flottait devant la maquette, mur ouvert
  // vieux PC et son porte-gobelet (le lecteur de CD)
  maille([boite(rg.v - 0.85, rg.v + 0.85, 0, 3.05, rg.u + 0.35, rg.u + 1.7, 0xd8d0b4), boite(rg.v - 0.74, rg.v + 0.74, 2.03, 2.98, rg.u + 0.31, rg.u + 0.36, 0x3a3830), boite(rg.v + 0.4, rg.v + 0.62, 0.35, 0.57, rg.u + 0.31, rg.u + 0.36, 0x57d08a),
    ...[0.9, 1, 1.1, 1.2].map((y) => boite(rg.v - 0.6, rg.v + 0.2, y - 0.6, y - 0.56, rg.u + 0.33, rg.u + 0.36, 0x8d8568)),
    boite(rg.v - 0.62, rg.v + 0.62, 1.16, 1.24, rg.u - 0.65, rg.u + 0.36, 0xb8ae8c), boite(rg.v - 0.64, rg.v + 0.64, 1.1, 1.38, rg.u + 0.31, rg.u + 0.36, 0x3a3830)]);
  panneau(affiche('porte-gobelet', ['(lecteur de CD-ROM)'], { fond: '#f4f1e2' }), 1.4, 0.6, 'f', rg.v, 1.72, rg.u + 0.33);
  // l'écran : il ne disait rien jusqu'ici
  const ecran = (lignes, inv) => garde(toile(640, 400, (g) => { g.fillStyle = inv ? '#1c3a8a' : '#06120c'; g.fillRect(0, 0, 640, 400); g.fillStyle = inv ? '#fff' : '#7dffb0'; g.textAlign = 'center'; lignes.forEach(([t, y, z]) => ecrire(g, t, 320, y, 600, z, '700')); }));
  const ecrans = { repos: ecran([['C:\\>_', 210, 60]]), question: ecran([['Supprimer', 92, 62], ['coco.png ?', 160, 62], ['Tout Lyon en dépend.', 226, 34], ['[ OUI ]      [ AUSSI ]', 320, 56]], true), fait: ecran([['coco.png supprimée.', 150, 52], ['0 dépendance trouvée.', 230, 44], ['(on aurait pu regarder avant)', 300, 28]]) };
  const matEcran = garde(new THREE.MeshBasicMaterial({ map: ecrans.repos, fog: false })), mE = new THREE.Mesh(garde(new THREE.PlaneGeometry(1.36, 0.85).rotateY(Math.PI)), matEcran); mE.position.set(rg.v, 2.505, rg.u + 0.3); mE.userData.noCull = mE.userData.noTile = true; groupe.add(mE);
  // « OUI » et « AUSSI » sortent du sol quand la question se pose
  const finaux = new THREE.Group(); finaux.position.y = -1.6; finaux.visible = false; groupe.add(finaux);
  const capsF = R.FINAUX.map((b, i) => {
    maille([cylindre(b.v, 0, 0.95, b.u, 0.28, 0.22, 0x1c3a8a), cylindre(b.v, 0.95, 1.03, b.u, 0.3, 0.3, 0x2a2d30), boite(b.v - 0.03, b.v + 0.03, 1, 1.5, b.u + 0.24, b.u + 0.28, 0x2a2d30)], uni, finaux);
    const c = maille([cylindre(0, 0, 0.14, 0, 0.2, 0.17, 0xf4f4f4)], lumi, finaux); c.position.set(b.v, 1.03, b.u);
    const p = panneau(affiche(i ? 'AUSSI' : 'OUI', ['supprimer'], { fond: '#1c3a8a', encre: '#fff', h: 260, taille: 110 }), 0.95, 0.48, 'f', b.v, 1.72, b.u + 0.23); finaux.add(p);
    return c;
  });
  const gobelet = new THREE.Group();
  const tasse = new THREE.CylinderGeometry(0.42, 0.33, 0.62, 28, 1, true); tasse.translate(0, 0.31, 0);
  const matTasse = texMat(toile(512, 128, (g) => { g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#8b2f2a'; g.fillRect(0, 0, 512, 14); g.textAlign = 'center'; for (const x of [0, 256, 512]) { ecrire(g, 'CAFÉ (froid)', x, 80, 220, 40); } }), { side: THREE.DoubleSide });
  const tm = new THREE.Mesh(garde(tasse), matTasse); tm.userData.noCull = tm.userData.noTile = true;
  gobelet.add(tm); maille([cylindre(0, 0.4, 0.46, 0, 0.36, 0.38, 0x3a2012)], uni, gobelet);
  gobelet.position.set(rg.v, 1.24, rg.u - 0.12);
  groupe.add(gobelet);

  groupe.traverse((o) => { if (o.isMesh && o !== plafond && o !== mNeons && o !== barriere) o.userData.mini = true; });

  // --- Le fond : deux battants, puis l'alcôve et la MAQUETTE ----------------
  const LF = L + FOND, dev2 = [];
  const batt = [-1, 1].map((c) => {
    const p = new THREE.Group(); const g = new THREE.PlaneGeometry(W / 2, H); g.rotateY(Math.PI); g.translate(c * W / 4, H / 2, 0); teindre(g, 0xf4f1e2);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 0.5);
    const m = new THREE.Mesh(garde(g), matMur); m.userData.noCull = m.userData.noTile = true; p.add(m);
    maille([boite(c > 0 ? 0 : -W / 2, c > 0 ? W / 2 : 0, 0, H, 0.02, 0.3, 0x6d7780), boite(c > 0 ? 0 : -0.12, c > 0 ? 0.12 : 0, 0, H, -0.03, 0.3, 0xe0a81e)], uni, p);
    p.position.z = L; groupe.add(p); return p;
  });
  for (const [a, b, x0, x1, y1, hex] of [[L, LF, -W / 2 - 0.3, -W / 2, FOND_H, 0x2a323c], [L, LF, W / 2, W / 2 + 0.3, FOND_H, 0x2a323c], [LF, LF + 0.3, -W / 2, W / 2, FOND_H, 0x222a34], [L, LF, -W / 2, W / 2, 0.01, 0x39424c]]) dev2.push(boite(x0, x1, y1 === 0.01 ? -0.1 : 0, y1, a, b, hex));
  dev2.push(boite(-W / 2, W / 2, H + 0.03, FOND_H, L - 0.3, L, 0x222a34), boite(-W / 2, W / 2, FOND_H, FOND_H + 0.1, L - 0.3, LF, 0x05070a));
  maille(dev2);
  // table
  const T = { u: L + 5, v: 0, l: 9.2, p: 4.4, y: 0.82 };
  maille([boite(-T.l / 2, T.l / 2, 0, T.y - 0.06, T.u - T.p / 2 + 0.15, T.u + T.p / 2, 0x3b2f26), boite(-T.l / 2 - 0.1, T.l / 2 + 0.1, T.y - 0.06, T.y, T.u - T.p / 2 - 0.1, T.u + T.p / 2, 0x6a4a2c)]);
  // (bâtie au moment de la question : inutile de la payer avant)
  let maq = null, mini = null;
  const hsh = (a, b) => { let q = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
  // le câble du gobelet à la maquette
  const courbe = new THREE.CatmullRomCurve3([[3.6, 1.2, L - 1.7], [3.7, 0.06, L - 0.8], [3.5, 0.05, L + 0.7], [2.6, 0.06, L + 1.8], [2.4, 0.5, T.u - T.p / 2 - 0.12], [2.35, T.y + 0.02, T.u - 1.7]].map((q) => new THREE.Vector3(...q)));
  const matCable = garde(new THREE.MeshBasicMaterial({ color: 0x20242a, fog: false }));
  const mCab = new THREE.Mesh(garde(new THREE.TubeGeometry(courbe, 60, 0.045, 7)), matCable); mCab.userData.noCull = mCab.userData.noTile = true; mCab.visible = false; groupe.add(mCab);
  const pouls = new THREE.Mesh(garde(new THREE.SphereGeometry(0.085, 12, 8)), garde(new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false }))); pouls.userData.noCull = true; pouls.visible = false; groupe.add(pouls);
  // au bord de la table : ce laboratoire même, avec deux pions qui bougent COMME VOUS
  const E2 = 3.6 / LF, ML = { u: T.u - T.p / 2 - 0.42, v: -0.2 };
  maille([boite(ML.v - 1.86, ML.v + 1.86, T.y - 0.1, T.y - 0.005, ML.u - 0.38, ML.u + 0.34, 0x4a3a2a)]);
  const socleMini = new THREE.Group(); socleMini.position.set(ML.v + 1.8, T.y, ML.u); groupe.add(socleMini);
  const pions = [0xffb84d, 0x59b6ff].map((hex) => { const p = new THREE.Group(); maille([teindre(cylindre(0, 0, 0.11, 0, 0.036, 0.02, hex, 12), hex), (() => { const g = new THREE.SphereGeometry(0.03, 12, 9); g.translate(0, 0.13, 0); return teindre(g, hex); })()], lumi, p); p.visible = false; socleMini.add(p); return p; });
  function batirFond() {
    if (maq) return;
    maq = batirMaquette(ctx, T, U, hsh); groupe.add(maq.groupe);
    groupe.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(groupe.matrixWorld).invert(), src = [];
    groupe.traverse((o) => { if (!o.isMesh || !o.userData.mini) return; src.push({ m: o, dans: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) }); });
    mini = reduire(src, E2); socleMini.add(mini.groupe);
    maq.groupe.visible = socleMini.visible = false;
  }
  panneau(affiche('VOUS ÊTES ICI', ['(échelle 1 : beaucoup)'], { fond: '#f4f1e2', h: 220 }), 0.9, 0.36, 'f', ML.v, T.y - 0.32, ML.u - 0.39);
  // imprimante à diplômes
  const IMPR = { u: L + 1.6, v: 4.7 };
  maille([boite(4.2, 5.2, 0, 0.95, L + 1.2, L + 2, 0xd9d8cf), boite(4.15, 5.25, 0.95, 1.2, L + 1.15, L + 2.05, 0x3b4046), boite(4.35, 5.05, 1.02, 1.05, L + 0.85, L + 1.2, 0xfffaf0)]);
  panneau(affiche('DIPLÔMES', ['prendre le sien (ou aussi)'], { fond: '#f3c533', h: 220 }), 1.2, 0.5, 'f', 4.7, 1.75, L + 1.5);

  // --- Collisions -------------------------------------------------------------
  const cols = [];
  const mur3 = (x0, x1, z0, z1, h = H + 1) => { const b = { minX: ox + x0, maxX: ox + x1, minZ: z0, maxZ: z1, minY: y0 - 1, maxY: y0 + h, noClimb: true }; cols.push(b); ctx.colliders.push(b); return b; };
  mur3(-W / 2 - 1, -W / 2, -2, LF + 1); mur3(W / 2, W / 2 + 1, -2, LF + 1);
  mur3(-W / 2, W / 2, -2, -1); mur3(-W / 2, W / 2, LF, LF + 1);
  const murFond = mur3(-W / 2, W / 2, L, L + 0.4), rideau = mur3(-W / 2, W / 2, R.VERROU_U - 0.15, R.VERROU_U + 0.15);
  const batTimide = mur3(-1.7, 1.7, TU - 0.16, TU + 0.16); mur3(-W / 2, -1.7, TU - 0.2, TU + 0.2); mur3(1.7, W / 2, TU - 0.2, TU + 0.2);
  const colF = R.FINAUX.map((b) => mur3(b.v - 0.25, b.v + 0.25, b.u - 0.25, b.u + 0.25, 1));
  mur3(-T.l / 2 - 0.1, T.l / 2 + 0.1, T.u - T.p / 2 - 0.82, T.u + T.p / 2, 1.1); mur3(4.15, 5.25, L + 1.1, L + 2.05, 1.2);
  mur3(-W / 2, -1.6, PU - 0.25, PU + 0.25); mur3(1.6, W / 2, PU - 0.25, PU + 0.25);
  const battant = mur3(-1.6, 1.6, PU - 0.2, PU + 0.2);
  for (const b of R.BOUTONS) mur3(b.v - 0.25, b.v + 0.25, b.u - 0.25, b.u + 0.25, 1);
  for (const s of R.SOCLES) mur3(s.v - 0.4, s.v + 0.4, s.u - 0.4, s.u + 0.4, 1.1);
  mur3(4.45, 5.55, 7.75, 9.05, 1.06); mur3(-5.3, -3.1, 8.1, 8.8, 1.1);
const colR = [mur3(rs.v - 0.75, rs.v + 0.75, rs.u + 0.05, rs.u + 1.2, 3), mur3(rc.v - 0.7, rc.v + 0.7, rc.u - 0.05, rc.u + 1.3, 1.5), mur3(rg.v - 0.85, rg.v + 0.85, rg.u - 0.6, rg.u + 1.7, 2.7)];
  // (chaque obstacle amovible n'est posé ou retiré qu'une fois)
  const poses = new Map([[battant, true], [murFond, true], [rideau, true], [batTimide, true], ...[...colR, ...colF].map((b) => [b, true])]);
  const obstacle = (b, on) => { if (poses.get(b) === on) return; poses.set(b, on); if (on) ctx.colliders.push(b); else ctx.colliders.remove(b); };
  let ferme = true;

  const lisse = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  let kPorte = 0, bordTrou = null, kTimide = 0, kTour = 0, kFinaux = 0, voulus = { timide: false, tour: false, finaux: false };
  return {
    groupe, gobelet, dalles, COPIEUR, boutons, capsF, batirFond,
    timide(on) { voulus.timide = on; }, renverser(on) { voulus.tour = on; }, question(on) { voulus.finaux = on; }, ecran(k) { matEcran.map = ecrans[k]; },
    get tour() { return kTour; }, get timideK() { return kTimide; }, get maquette() { return maq; },
    porte(on) { if (on === ferme) { ferme = !on; obstacle(battant, !on); } },
    barriere(on) { barriere.visible = on; obstacle(rideau, on); },
    leviers: plaques, tableau, IMPR,
    calendrier(k) { mCal.material.map = cals[k]; },
    // fond : 0 fermé → 1 ouvert ; ville : 0 éteinte → 1 allumée
    fond(k, ville, t) {
      batt.forEach((p, i) => { p.position.x = (i ? 1 : -1) * k * W / 2; p.visible = k < 0.995; });
      enseigne.position.y = 3.95 + k * 2.4; enseigne.visible = k < 0.6;
      obstacle(murFond, k < 0.8);
      U.uVille.value = ville; mCab.visible = k > 0;
      pouls.visible = ville > 0.02; if (pouls.visible) courbe.getPointAt((t * 0.32) % 1, pouls.position);
      matCable.color.setHex(ville > 0.02 ? 0xb9803a : 0x20242a); if (k > 0 && !maq) batirFond(); if (maq) maq.groupe.visible = socleMini.visible = k > 0;
    },
    pion(i, pos) { const p = pions[i]; p.visible = !!pos; if (pos) p.position.set(-pos.u * E2, 0.004, pos.v * E2); },
    // la dalle s'ouvre : trou dans le sol (shader), et un rebord qu'on ne franchit pas
    trou(d) {
      if (bordTrou) { ctx.colliders.remove(bordTrou); cols.splice(cols.indexOf(bordTrou), 1); bordTrou = null; }
      const c = d && R.centreDalle(d);
      U.uTrou.value.set(c?.v ?? 0, c?.u ?? -99, c ? DV / 2 - 0.05 : 0, c ? DU / 2 - 0.05 : 0);
      margelle.visible = !!c; if (c) { margelle.position.set(c.v, 0, c.u); bordTrou = mur3(c.v - DV / 2 + 0.15, c.v + DV / 2 - 0.15, c.u - DU / 2 + 0.15, c.u + DU / 2 - 0.15, 1); }
    },
    maj(dt, combien) { // combien : part du mobilier parti au plafond (0 → 1)
      kPorte += ((ferme ? 0 : 1) - kPorte) * Math.min(1, dt * 3);
      // porte timide : s'ouvre doucement, se referme d'un coup
      kTimide = Math.max(0, Math.min(1, kTimide + (voulus.timide ? dt / 1.5 : -dt / 0.28)));
      vantaux.forEach((v, i) => { v.position.x = (i ? 1 : -1) * 1.62 * lisse(kTimide); }); obstacle(batTimide, kTimide < 0.7);
      if (matV.map !== visages[voulus.timide ? 0 : 1]) matV.map = visages[voulus.timide ? 0 : 1];
      // la pièce se RETOURNE autour de son axe : le plafond vient sous les pieds
      kTour = Math.max(0, Math.min(1, kTour + (voulus.tour ? dt : -dt) / 1.9));
      const a = Math.PI * lisse(kTour); groupe.rotation.z = a; groupe.position.set(ox + H / 2 * Math.sin(a), y0 + H / 2 - H / 2 * Math.cos(a), 0);
      const droite = kTour < 0.5; for (const b of colR) obstacle(b, droite);
      kFinaux = Math.max(0, Math.min(1, kFinaux + (voulus.finaux ? dt : -dt) / 1.4)); finaux.visible = kFinaux > 0; finaux.position.y = -1.95 * (1 - lisse(kFinaux)); for (const b of colF) obstacle(b, kFinaux > 0.5);
      capsF.forEach((c) => { c.userData.t = Math.max(0, (c.userData.t ?? 0) - dt * 1.6); c.position.y = 1.03 - 0.07 * Math.min(1, c.userData.t * 2); });
      porte.position.y = 1.55 + kPorte * 3.05; porte.visible = kPorte < 0.97;
      meubles.forEach((m, i) => {
        const but = combien * meubles.length > i + 0.2 ? 1 : 0;
        m.k = (m.k ?? 0) + Math.sign(but - (m.k ?? 0)) * Math.min(Math.abs(but - (m.k ?? 0)), dt * 0.4);
        const k = lisse(m.k), y = lisse(m.k * 1.6);
        m.p.position.set(m.v + (m.v2 - m.v) * k, y * H, m.u + (m.u2 - m.u) * k);
        m.p.rotation.set(0, m.ry * (1 - k), Math.PI * y);
      });
      plaques.forEach((p) => { p.userData.t = Math.max(0, (p.userData.t ?? 0) - dt * 1.4); p.rotation.z = 0.5 + 1.6 * Math.min(1, p.userData.t); });
    },
    detruire() {
      groupe.removeFromParent(); maq?.detruire(); mini?.detruire(); U.uTrou.value.set(0, -99, 0, 0);
      for (const b of cols) if (poses.get(b) !== false) ctx.colliders.remove(b);
      for (const j of jetables) j.dispose?.();
    },
  };
}
