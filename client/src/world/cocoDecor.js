// Décor du local technique de coco.png (voir cocoPng.js) : tout est en
// MeshBasicMaterial à ombres CUITES (couleurs de sommets, textures canvas) —
// aucune lumière, la même pièce à tous les paliers. `contaminer(mat)` remplace
// les textures, case par case, par LE VRAI fichier coco.png (uniforme partagé
// `U.uCoco`, 0 → 1).
// Repère : x = v (gauche = v croissant quand on avance), z = u, y = 0 au sol.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as R from '../../../shared/coco-regles.js';

const { W, L, H, COLS, RANGS, DU, DV, ZONES } = R;
export const U = { uCoco: { value: 0 }, uCocoTex: { value: null }, uCocoO: { value: new THREE.Vector3() } };

function contaminer(mat, { grille = false } = {}) {
  mat.fog = false;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; uniform vec3 uCocoO;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCW = (modelMatrix * vec4(transformed, 1.0)).xyz - uCocoO;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCW; uniform float uCoco; uniform sampler2D uCocoTex;
      float cocoH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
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
      }`);
  };
  mat.customProgramCacheKey = () => `coco|${grille ? 1 : 0}`;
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

const MOTS = ['legacy', 'mardi', 'dette technique', 'TODO', 'undefined', 'null', 'à supprimer', 'v2_final', 'v2_final_VRAI', 'node_modules',
  'stagiaire', 'cookie', 'lundi', 'patch du vendredi', 'copie (3)', 'temporaire', 'ne pas lire', 'Internet Explorer', 'mot de passe', '404', 'ancien ancien', 'fax'];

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
  const TEINTES = [[-1, 0xffffff], [R.PORTE_U, 0xcfd4ff], [ZONES[0], 0xbfe2ff], [24, 0xfff0d8], [ZONES[1], 0xffc9dc], [39.5, 0xfff0c8], [L, 0xfff0c8]];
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
  for (const [z, ry] of [[-1, 0], [L, Math.PI]]) {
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
  for (let z = 1.5; z < L; z += 4) for (const x of [-3, 3]) neons.push(boite(x - 0.14, x + 0.14, H - 0.1, H - 0.03, z - 1.1, z + 1.1, 0xfffdf0, { lum: true }));
  maille(neons, lumi);
  const halo = garde(toile(64, 64, (g, w) => { const d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, 'rgba(255,250,225,0.55)'); d.addColorStop(1, 'rgba(255,250,225,0)'); g.fillStyle = d; g.fillRect(0, 0, w, w); }));
  const flaques = [];
  for (let z = 1.5; z < L; z += 4) for (const x of [-3, 3]) flaques.push(new THREE.PlaneGeometry(5, 5.4).rotateX(-Math.PI / 2).translate(x, 0.03, z));
  const matHalo = garde(new THREE.MeshBasicMaterial({ map: halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3, fog: false }));
  const fl = new THREE.Mesh(garde(mergeGeometries(flaques)), matHalo); fl.userData.noCull = fl.userData.noTile = true; groupe.add(fl);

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
  panneau(affiche('NE PAS APPUYER', ['(bouton n° 1)'], { fond: '#d8372c', encre: '#fff' }), 1.9, 1.1, 'd', -M, 2.3, 4);
  panneau(affiche('NE PAS APPUYER', ['non plus (bouton n° 2)'], { fond: '#d8372c', encre: '#fff' }), 1.9, 1.1, 'g', M, 2.3, 4);
  panneau(affiche('LOCAL TECHNIQUE', ['Personnel autorisé', 'et noix de coco uniquement'], { fond: '#f4f1e2' }), 2.4, 1.4, 'f', 0, 4.3, R.PORTE_U - 0.27);
  panneau(affiche('SURFACE PORTEUSE', ['coco.png — ne pas toucher', 'Si vous touchez : ne pas lâcher'], {}), 2.6, 1.5, 'd', -M, 2.5, 11);
  panneau(affiche('0', ['jour sans accident', 'de dépendance'], { fond: '#2c6e49', encre: '#fff', taille: 120 }), 1.9, 1.4, 'g', M, 2.5, 11);
  panneau(affiche('SOL EN COURS DE MIGRATION', ['Une seule personne sait où marcher.', 'Ce n’est pas celle qui porte.'], {}), 3, 1.6, 'd', -M, 2.7, 16.5);
  panneau(affiche('RELAIS SYNDICAL', ['Chacun son tour de noix', '(convention collective, art. 7)'], { fond: '#3f6fb0', encre: '#fff' }), 2.8, 1.5, 'd', -M, 2.6, 26.5);
  panneau(affiche('ATTENTION AU PLAFOND', ['Il est possible que ce soit le sol'], {}), 2.8, 1.4, 'g', M, 2.6, 28.3);
  panneau(affiche('DÉPOSER LA DÉPENDANCE ICI', ['Une dépendance critique se conserve AU FROID'], { fond: '#f4f1e2', w: 1024, h: 230, taille: 84 }), 8.4, 1.75, 'f', 0, 3.75, L - 0.02);
  // affichette collée de travers : l'indice
  panneau(toile(400, 300, (g) => {
    g.fillStyle = '#fff59a'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#26355c'; g.textAlign = 'center';
    g.font = 'italic 700 40px cursive, sans-serif'; g.fillText('Rappel :', 200, 70);
    ecrire(g, 'Stockage à froid', 200, 145, 360, 44, 'italic 700'); ecrire(g, '= le café de Riton', 200, 205, 360, 44, 'italic 700');
    ecrire(g, '(il est toujours froid)', 200, 258, 340, 30, 'italic 500');
  }), 1.5, 1.1, 'd', -M, 1.95, 41.6, 0.08);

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
    g.fillStyle = '#e8ecee'; g.textAlign = 'center'; ecrire(g, 'DEUX PERSONNES', w / 2, 225, 440, 54); ecrire(g, 'OU RIEN', w / 2, 290, 440, 54);
    ecrire(g, 'appuyez EN MÊME TEMPS', w / 2, 350, 440, 34, '600');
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
        const ok = ch[r].has(c);
        g.fillStyle = mode === 'guide' ? (ok ? '#2f9e5b' : '#7d3b3b') : (mode === 'aide' && ok ? '#8fb39a' : (r + c) % 2 ? '#8b919c' : '#9aa0aa');
        g.fillRect(x, y, tw, th);
        const d = g.createLinearGradient(x, y, x, y + th); d.addColorStop(0, 'rgba(255,255,255,0.16)'); d.addColorStop(1, 'rgba(0,0,0,0.16)');
        g.fillStyle = d; g.fillRect(x, y, tw, th);
        g.strokeStyle = '#23272d'; g.lineWidth = 8; g.strokeRect(x, y, tw, th);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        if (mode === 'guide') {
          g.fillStyle = ok ? '#eafff0' : '#ffd9d0';
          if (ok) { ecrire(g, 'STABLE', x + tw / 2, y + th / 2, tw - 50, 46); }
          else { ecrire(g, MOTS[(r * 5 + c * 3 + zone * 7 + graine) % MOTS.length], x + tw / 2, y + th / 2 - 14, tw - 44, 40); g.font = '700 30px system-ui'; g.fillText('✕', x + tw / 2, y + th / 2 + 40); }
        } else { g.fillStyle = 'rgba(30,34,40,0.35)'; g.font = '900 80px system-ui'; g.fillText('?', x + tw / 2, y + th / 2 + 4); }
      }
    });
    const cartes = { guide: garde(peint('guide')), neutre: garde(peint('neutre')), aide: garde(peint('aide')) };
    const mat = garde(contaminer(new THREE.MeshBasicMaterial({ map: cartes.neutre }), { grille: true }));
    const m = new THREE.Mesh(garde(new THREE.PlaneGeometry(W, RANGS * DU).rotateX(-Math.PI / 2).rotateY(Math.PI)), mat);
    m.position.set(0, 0.02, z0 + RANGS * DU / 2);
    m.userData.noCull = m.userData.noTile = true;
    groupe.add(m);
    return { montrer(mode) { mat.map = cartes[mode]; } };
  });
  // le trou de la dernière chute
  const trou = new THREE.Mesh(garde(new THREE.PlaneGeometry(DV - 0.1, DU - 0.1).rotateX(-Math.PI / 2)), garde(new THREE.MeshBasicMaterial({ color: 0x050308, fog: false })));
  trou.visible = false; trou.userData.noCull = true; groupe.add(trou);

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
  panneau(affiche('Corbeille (1)', ['définitif, comme au bureau'], { fond: '#e7eef4' }), 1.7, 0.8, 'f', rc.v, 2.25, rc.u + 1.3);
  // vieux PC et son porte-gobelet (le lecteur de CD)
  maille([boite(rg.v - 0.85, rg.v + 0.85, 0, 2.7, rg.u + 0.35, rg.u + 1.7, 0xd8d0b4), boite(rg.v - 0.7, rg.v + 0.7, 2.05, 2.4, rg.u + 0.32, rg.u + 0.36, 0xc4bb9c), boite(rg.v + 0.4, rg.v + 0.62, 0.35, 0.57, rg.u + 0.31, rg.u + 0.36, 0x57d08a),
    ...[0.9, 1, 1.1, 1.2].map((y) => boite(rg.v - 0.6, rg.v + 0.2, y - 0.6, y - 0.56, rg.u + 0.33, rg.u + 0.36, 0x8d8568)),
    boite(rg.v - 0.62, rg.v + 0.62, 1.16, 1.24, rg.u - 0.65, rg.u + 0.36, 0xb8ae8c), boite(rg.v - 0.64, rg.v + 0.64, 1.1, 1.38, rg.u + 0.31, rg.u + 0.36, 0x3a3830)]);
  panneau(affiche('porte-gobelet', ['(lecteur de CD-ROM)'], { fond: '#f4f1e2' }), 1.4, 0.6, 'f', rg.v, 1.72, rg.u + 0.33);
  const gobelet = new THREE.Group();
  const tasse = new THREE.CylinderGeometry(0.42, 0.33, 0.62, 28, 1, true); tasse.translate(0, 0.31, 0);
  const matTasse = texMat(toile(512, 128, (g) => { g.fillStyle = '#fbfaf4'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#8b2f2a'; g.fillRect(0, 0, 512, 14); g.textAlign = 'center'; for (const x of [0, 256, 512]) { ecrire(g, 'CAFÉ (froid)', x, 80, 220, 40); } }), { side: THREE.DoubleSide });
  const tm = new THREE.Mesh(garde(tasse), matTasse); tm.userData.noCull = tm.userData.noTile = true;
  gobelet.add(tm); maille([cylindre(0, 0.4, 0.46, 0, 0.36, 0.38, 0x3a2012)], uni, gobelet);
  gobelet.position.set(rg.v, 1.24, rg.u - 0.12);
  groupe.add(gobelet);

  // --- Collisions -------------------------------------------------------------
  const cols = [];
  const mur3 = (x0, x1, z0, z1, h = H + 1) => { const b = { minX: ox + x0, maxX: ox + x1, minZ: z0, maxZ: z1, minY: y0 - 1, maxY: y0 + h, noClimb: true }; cols.push(b); ctx.colliders.push(b); return b; };
  mur3(-W / 2 - 1, -W / 2, -2, L + 1); mur3(W / 2, W / 2 + 1, -2, L + 1);
  mur3(-W / 2, W / 2, -2, -1); mur3(-W / 2, W / 2, L, L + 1);
  mur3(-W / 2, -1.6, PU - 0.25, PU + 0.25); mur3(1.6, W / 2, PU - 0.25, PU + 0.25);
  const battant = mur3(-1.6, 1.6, PU - 0.2, PU + 0.2);
  for (const b of R.BOUTONS) mur3(b.v - 0.25, b.v + 0.25, b.u - 0.25, b.u + 0.25, 1);
  for (const s of R.SOCLES) mur3(s.v - 0.4, s.v + 0.4, s.u - 0.4, s.u + 0.4, 1.1);
  mur3(4.45, 5.55, 7.75, 9.05, 1.06); mur3(-5.3, -3.1, 8.1, 8.8, 1.1);
  mur3(rs.v - 0.75, rs.v + 0.75, rs.u + 0.05, rs.u + 1.2, 3); mur3(rc.v - 0.7, rc.v + 0.7, rc.u - 0.05, rc.u + 1.3, 1.5); mur3(rg.v - 0.85, rg.v + 0.85, rg.u - 0.6, rg.u + 1.7, 2.7);
  let ferme = true;

  const lisse = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  let kPorte = 0, kPlafond = 0;
  return {
    groupe, gobelet, dalles, COPIEUR, boutons,
    porte(on) { if (on === ferme) { ferme = !on; if (on) ctx.colliders.remove(battant); else ctx.colliders.push(battant); } },
    trou(zone, rang, col) { trou.visible = zone != null; if (zone != null) trou.position.set(-W / 2 + (col + 0.5) * DV, 0.03, ZONES[zone] + (rang + 0.5) * DU); },
    maj(dt, auPlafond) {
      kPorte += ((ferme ? 0 : 1) - kPorte) * Math.min(1, dt * 3);
      porte.position.y = 1.55 + kPorte * 3.05; porte.visible = kPorte < 0.97;
      kPlafond += Math.sign((auPlafond ? 1.4 : 0) - kPlafond) * Math.min(Math.abs((auPlafond ? 1.4 : 0) - kPlafond), dt * 0.55);
      for (const m of meubles) {
        const k = lisse(kPlafond - m.d), y = lisse((kPlafond - m.d) * 1.6);
        m.p.position.set(m.v + (m.v2 - m.v) * k, y * H, m.u + (m.u2 - m.u) * k);
        m.p.rotation.set(0, m.ry * (1 - k), Math.PI * y);
      }
    },
    detruire() {
      groupe.removeFromParent();
      for (const b of cols) if (b !== battant || ferme) ctx.colliders.remove(b);
      for (const j of jetables) j.dispose?.();
    },
  };
}
