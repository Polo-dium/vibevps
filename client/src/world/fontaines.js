// FONTAINES (21/12/2026, retour de Polo : « les fontaines, il faut les
// revoir ») — avant : des cylindres et des cônes empilés, des jets en cônes
// opaques. Ici, pierre TOURNÉE (profils moulurés en LatheGeometry : margelle,
// balustre, vasques à lèvre), eau qui retombe en NAPPES des vasques (surface
// de révolution, texture de filets d'eau qui défile), panaches fins.
//
//   'vasques'   : bassin rond, balustre, deux vasques superposées, pomme de
//                 pin (place Bellecour ; Jacobins avec `statues`)
//   'saintjean' : la fontaine de la place Saint-Jean — bassin OCTOGONAL sur
//                 emmarchement, piédestal à quatre vasques, ÉDICULE à quatre
//                 arcades coiffé d'un petit dôme, groupe sculpté dessous
//                 (silhouettes inventées, pas une copie de l'œuvre)
//
// Toute la pierre d'une fontaine = UN maillage en couleurs de sommets ; l'eau
// = le plan d'eau (matériau fourni) + UN maillage de nappes + les panaches
// (un Mesh chacun : squares.js les anime et tileBatches.js les regroupe).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { museGeometry, roundShape } from './monuments.js';

const PIERRE = 0xcfc4ad, PIERRE_CLAIRE = 0xded5c2, PIERRE_SOMBRE = 0xa9a08c, MARBRE = 0xe6e0d2;

// géométrie → position + normale + couleur (fusionnable avec les autres)
function teinte(geo, hex, facettes = false) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (facettes) g.computeVertexNormals();
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  const nor = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    // dessous des moulures un peu plus sombre (ombre propre cuite)
    const k = 0.86 + 0.14 * Math.max(-1, nor.getY(i));
    a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const tour = (pts, seg, hex, facettes = false) => teinte(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg), hex, facettes);
const bloc = (w, h, d, x, y, z, hex) => teinte(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

// filets d'eau : traits verticaux inégaux, alpha — défile vers le bas
let voile = null;
function texVoile() {
  if (voile) return voile;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  let s = 4711;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  g.clearRect(0, 0, 128, 128);
  // fond d'eau très léger + filets fins, clairs, qui s'interrompent
  g.fillStyle = 'rgba(232,244,248,0.10)';
  g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x++) {
    if (r() < 0.45) continue;
    const a = 0.12 + r() * 0.42;
    let y = Math.floor(r() * 128);
    for (let n = 0; n < 3; n++) {
      const len = 18 + Math.floor(r() * 60);
      const gr = g.createLinearGradient(0, y, 0, y + len);
      gr.addColorStop(0, 'rgba(240,248,251,0)');
      gr.addColorStop(0.3, `rgba(240,248,251,${a.toFixed(3)})`);
      gr.addColorStop(1, 'rgba(240,248,251,0)');
      g.fillStyle = gr;
      g.fillRect(x, y, 1, len);
      if (y + len > 128) { // raccord haut / bas
        const g2 = g.createLinearGradient(0, y - 128, 0, y - 128 + len);
        g2.addColorStop(0, 'rgba(240,248,251,0)');
        g2.addColorStop(0.3, `rgba(240,248,251,${a.toFixed(3)})`);
        g2.addColorStop(1, 'rgba(240,248,251,0)');
        g.fillStyle = g2;
        g.fillRect(x, y - 128, 1, len);
      }
      y = (y + len + 8 + Math.floor(r() * 40)) % 128;
    }
  }
  voile = new THREE.CanvasTexture(c);
  voile.colorSpace = THREE.SRGBColorSpace;
  voile.wrapS = voile.wrapT = THREE.RepeatWrapping;
  return voile;
}
let matVoile = null;
function materiauVoile() {
  matVoile ??= new THREE.MeshLambertMaterial({
    // (émissif fort : à l'ombre des vasques la nappe sortait en rayures noires)
    color: 0x9fb2b8, emissive: 0x8fa6ad, map: texVoile(), transparent: true, opacity: 0.9,
    depthWrite: false, side: THREE.DoubleSide,
  });
  return matVoile;
}
// à appeler à chaque image (une fois pour toutes les fontaines)
export function tickFontaines(dt) {
  // (24/12/2026, retour de Polo : « l'eau avait l'air de remonter ») une nappe est tournée du HAUT vers
  // le BAS, v y grandit donc en descendant : un filet lu à v + décalage descend quand le décalage
  // DIMINUE. Il augmentait. Toute pièce d'eau doit avoir v = 0 en haut (tools/test-fontaines.mjs).
  if (voile) voile.offset.y = (voile.offset.y - dt * 0.9) % 1;
}

// nappe qui tombe du bord d'une vasque (r0, y0) jusqu'à l'eau (r1, y1)
function nappe(r0, y0, r1, y1, seg = 28) {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector2(r0 + (r1 - r0) * Math.sqrt(t), y0 + (y1 - y0) * t * t)); // chute : part à plat, finit droit
  }
  const g = new THREE.LatheGeometry(pts, seg);
  const uv = g.attributes.uv;
  // filets : ~7 par mètre de tour, une répétition par 1,6 m de chute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(2, Math.round(r0 * 3.2)), uv.getY(i) * Math.max(0.5, (y0 - y1) / 1.6));
  return g;
}
// panache : origine au pied (l'échelle en y l'anime sans le décoller)
export function panache(h, r) {
  return new THREE.LatheGeometry([[r * 0.3, 0], [r * 0.42, h * 0.45], [r * 0.8, h * 0.8], [r, h * 0.93], [r * 0.55, h], [0.0001, h * 1.03]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
}

// Bâtit une fontaine dans son repère (origine au sol, au centre).
// Renvoie { group, jets (maillages à animer), rayon (emprise au sol) }.
export function batirFontaine(kind, { pool, jet }, o = {}) {
  const P = [], N = [], jets = [];
  const group = new THREE.Group();
  const eau = (r, y, seg = 28) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2), pool);
    m.position.y = y;
    group.add(m);
  };
  const jaillir = (x, y, z, h, r) => {
    const m = new THREE.Mesh(panache(h, r), jet);
    m.position.set(x, y, z);
    m.userData.cityPart = 'jet';
    group.add(m);
    jets.push(m);
  };
  let rayon = 3;

  if (kind === 'saintjean') {
    const R = 3.1; // bassin octogonal (rayon au sommet)
    rayon = R + 1.2;
    // emmarchement de deux degrés, margelle moulurée (8 pans francs)
    P.push(tour([[R + 1.2, 0], [R + 1.2, 0.17], [R + 0.75, 0.17], [R + 0.75, 0.34], [R + 0.2, 0.34]], 8, PIERRE_SOMBRE, true));
    P.push(tour([[R + 0.2, 0.34], [R + 0.24, 0.44], [R + 0.1, 0.5], [R + 0.1, 0.86], [R + 0.26, 0.93], [R + 0.26, 1.03], [R - 0.08, 1.03], [R - 0.14, 0.95], [R - 0.14, 0.4]], 8, PIERRE, true));
    eau(R - 0.14, 0.9, 8);
    // piédestal carré : socle, dé à panneaux, corniche
    P.push(bloc(2.0, 0.5, 2.0, 0, 0.65, 0, PIERRE));
    P.push(bloc(1.7, 1.25, 1.7, 0, 1.5, 0, PIERRE_CLAIRE));
    P.push(bloc(2.05, 0.14, 2.05, 0, 2.2, 0, PIERRE));
    P.push(bloc(2.25, 0.1, 2.25, 0, 2.32, 0, PIERRE_CLAIRE));
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2, cx = Math.sin(a), cz = Math.cos(a);
      // panneau en creux, mascaron, vasque en demi-coupe et son filet d'eau
      P.push(teinte(new THREE.BoxGeometry(1.1, 0.8, 0.05).translate(0, 1.55, 0.86).rotateY(a), PIERRE_SOMBRE));
      P.push(teinte(new THREE.SphereGeometry(0.15, 10, 8).scale(1, 1.1, 0.6).translate(0, 1.72, 0.9).rotateY(a), PIERRE));
      P.push(teinte(new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 0.8).translate(0, 1.42, 1.05).rotateY(a), PIERRE_CLAIRE));
      P.push(teinte(new THREE.TorusGeometry(0.6, 0.05, 6, 18).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 1.42, 1.05).rotateY(a), PIERRE));
      P.push(teinte(new THREE.CylinderGeometry(0.1, 0.16, 0.5, 8).translate(0, 1.0, 1.0).rotateY(a), PIERRE));
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2).scale(1, 1, 0.8), pool);
      m.position.set(cx * 1.05, 1.4, cz * 1.05);
      m.rotation.y = a;
      group.add(m);
      // filet du mascaron à la vasque, nappe de la vasque au bassin
      const filet = new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6, 1, true), fuv = filet.attributes.uv;
      for (let i = 0; i < fuv.count; i++) fuv.setY(i, 1 - fuv.getY(i)); // (un cylindre a v = 1 en haut)
      N.push(filet.translate(0, 1.56, 0.98).rotateY(a));
      N.push(nappe(0.58, 1.42, 0.7, 0.9, 16).scale(1, 1, 0.8).translate(0, 0, 1.05).rotateY(a));
    }
    // ÉDICULE : stylobate, quatre piles à colonnettes, arcades, entablement
    const Y0 = 2.37, HP = 1.75, D = 0.74; // pied, hauteur des piles, demi-entraxe
    P.push(bloc(1.95, 0.16, 1.95, 0, Y0 + 0.08, 0, PIERRE));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      P.push(bloc(0.26, HP, 0.26, sx * D, Y0 + 0.16 + HP / 2, sz * D, PIERRE_CLAIRE));
      P.push(bloc(0.34, 0.1, 0.34, sx * D, Y0 + 0.21, sz * D, PIERRE));
      P.push(bloc(0.34, 0.1, 0.34, sx * D, Y0 + 0.16 + HP * 0.62, sz * D, PIERRE)); // imposte (naissance de l'arc)
      // colonnette engagée sur chaque face extérieure
      P.push(teinte(new THREE.CylinderGeometry(0.055, 0.065, HP * 0.6, 8).translate(sx * (D + 0.14), Y0 + 0.26 + HP * 0.3, sz * D), MARBRE));
      P.push(teinte(new THREE.CylinderGeometry(0.055, 0.065, HP * 0.6, 8).translate(sx * D, Y0 + 0.26 + HP * 0.3, sz * (D + 0.14)), MARBRE));
    }
    // tympans percés d'un arc en plein cintre (une plaque par face)
    const ouv = 2 * D - 0.26, yN = Y0 + 0.16 + HP * 0.62, hArc = HP * 0.38 + 0.02;
    const plaque = new THREE.Shape();
    plaque.moveTo(-ouv / 2, 0); plaque.lineTo(ouv / 2, 0); plaque.lineTo(ouv / 2, hArc); plaque.lineTo(-ouv / 2, hArc); plaque.closePath();
    const trou = new THREE.Path();
    trou.absarc(0, 0, ouv / 2 - 0.04, 0, Math.PI, false);
    trou.closePath();
    plaque.holes.push(trou);
    for (let q = 0; q < 4; q++) {
      P.push(teinte(new THREE.ExtrudeGeometry(plaque, { depth: 0.2, bevelEnabled: false, curveSegments: 10 }).translate(0, yN, D - 0.1).rotateY((q * Math.PI) / 2), PIERRE_CLAIRE));
      // clef d'arc
      P.push(teinte(new THREE.BoxGeometry(0.14, 0.22, 0.06).translate(0, yN + ouv / 2 + 0.02, D + 0.12).rotateY((q * Math.PI) / 2), PIERRE));
    }
    const yE = Y0 + 0.16 + HP;
    P.push(bloc(1.86, 0.16, 1.86, 0, yE + 0.08, 0, PIERRE));
    P.push(bloc(2.0, 0.09, 2.0, 0, yE + 0.2, 0, PIERRE_CLAIRE));
    P.push(bloc(2.16, 0.08, 2.16, 0, yE + 0.29, 0, PIERRE));
    // petits frontons cintrés sur chaque face, pots à feu aux angles
    for (let q = 0; q < 4; q++) {
      P.push(teinte(new THREE.ExtrudeGeometry(roundShape(1.1, 0.42), { depth: 0.12, bevelEnabled: false, curveSegments: 8 }).translate(0, yE + 0.33, 0.9).rotateY((q * Math.PI) / 2), PIERRE_CLAIRE));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      P.push(tour([[0.1, 0], [0.13, 0.06], [0.07, 0.12], [0.15, 0.26], [0.1, 0.4], [0.04, 0.46], [0.07, 0.56], [0, 0.66]], 8, PIERRE).translate(sx * 0.95, yE + 0.33, sz * 0.95));
    }
    // dôme à pans coupés (galbe en doucine), lanternon et épi
    const yD = yE + 0.33;
    P.push(tour([[0.9, 0], [0.92, 0.1], [0.84, 0.34], [0.66, 0.6], [0.44, 0.8], [0.3, 0.92], [0.24, 1.0]], 8, PIERRE_SOMBRE, true).translate(0, yD, 0));
    P.push(tour([[0.26, 0], [0.3, 0.05], [0.2, 0.1], [0.2, 0.36], [0.3, 0.42], [0.22, 0.5], [0.1, 0.6], [0.14, 0.7], [0.05, 0.8], [0, 0.95]], 10, PIERRE).translate(0, yD + 1.0, 0));
    // groupe sculpté sous les arcades : deux figures face à face
    const fig = museGeometry(0.05);
    for (const [dx, ry, k] of [[-0.24, 0.5, 0.74], [0.26, -2.4, 0.66]]) {
      P.push(teinte(fig.clone().scale(k, k, k).rotateY(ry).translate(dx, Y0 + 0.16, 0), MARBRE));
    }
    P.push(tour([[0.3, 0], [0.34, 0.06], [0.22, 0.12], [0.26, 0.3], [0.36, 0.36], [0.3, 0.4], [0, 0.4]], 10, PIERRE).translate(0.02, Y0 + 0.16, 0.3)); // cuve baptismale
  } else {
    // VASQUES SUPERPOSÉES
    const R = o.R ?? 3.4, k = R / 3.4;
    rayon = R + 0.9;
    P.push(tour([[R + 0.9, 0], [R + 0.9, 0.16], [R + 0.5, 0.16], [R + 0.5, 0.32], [R + 0.22, 0.32]], 40, PIERRE_SOMBRE));
    P.push(tour([[R + 0.22, 0.32], [R + 0.27, 0.42], [R + 0.12, 0.5], [R + 0.1, 0.8], [R + 0.26, 0.88], [R + 0.3, 0.98], [R + 0.2, 1.04], [R - 0.06, 1.04], [R - 0.13, 0.94], [R - 0.13, 0.4]], 40, PIERRE));
    eau(R - 0.13, 0.9, 40);
    // socle, balustre, grande vasque
    const y1 = 2.5 * k + 0.7; // dessous de la grande vasque
    P.push(tour([[1.05 * k, 0.4], [1.05 * k, 1.08], [0.92 * k, 1.16], [0.7 * k, 1.22], [0.58 * k, 1.34], [0.46 * k, 1.5],
      [0.6 * k, y1 * 0.62], [0.66 * k, y1 * 0.74], [0.42 * k, y1 * 0.9], [0.4 * k, y1 - 0.12], [0.56 * k, y1 - 0.04], [0.5 * k, y1]], 20, PIERRE_CLAIRE));
    const R1 = 1.95 * k;
    P.push(tour([[0.5 * k, y1], [R1 * 0.5, y1 + 0.1 * k], [R1 * 0.86, y1 + 0.34 * k], [R1, y1 + 0.58 * k], [R1 + 0.06, y1 + 0.66 * k], [R1, y1 + 0.71 * k],
      [R1 - 0.1, y1 + 0.66 * k], [R1 * 0.8, y1 + 0.42 * k], [R1 * 0.3, y1 + 0.26 * k]], 36, PIERRE));
    eau(R1 - 0.08, y1 + 0.63 * k, 36);
    N.push(nappe(R1 + 0.05, y1 + 0.67 * k, R1 + 0.5 * k, 0.9, 40));
    // tige, petite vasque, pomme de pin
    const y2 = y1 + 0.3 * k, y3 = y2 + 1.5 * k;
    P.push(tour([[0.34 * k, y2], [0.4 * k, y2 + 0.2 * k], [0.26 * k, y2 + 0.4 * k], [0.34 * k, y2 + 0.9 * k], [0.22 * k, y3 - 0.1 * k], [0.3 * k, y3]], 16, PIERRE_CLAIRE));
    const R2 = 1.0 * k;
    P.push(tour([[0.3 * k, y3], [R2 * 0.55, y3 + 0.07 * k], [R2 * 0.9, y3 + 0.24 * k], [R2, y3 + 0.4 * k], [R2 + 0.04, y3 + 0.45 * k], [R2 - 0.06, y3 + 0.45 * k],
      [R2 * 0.75, y3 + 0.28 * k], [R2 * 0.25, y3 + 0.2 * k]], 28, PIERRE));
    eau(R2 - 0.06, y3 + 0.41 * k, 28);
    N.push(nappe(R2 + 0.03, y3 + 0.45 * k, R2 + 0.34 * k, y1 + 0.63 * k, 30));
    P.push(tour([[0.2 * k, 0], [0.24 * k, 0.06 * k], [0.12 * k, 0.14 * k], [0.24 * k, 0.34 * k], [0.26 * k, 0.5 * k], [0.16 * k, 0.72 * k], [0, 0.84 * k]], 12, PIERRE_CLAIRE).translate(0, y3 + 0.2 * k, 0));
    jaillir(0, y3 + 1.0 * k, 0, 0.9 * k, 0.16 * k);
    // couronne de petits jets dans le bassin
    const nj = o.jets ?? 8;
    for (let q = 0; q < nj; q++) {
      const a = ((q + 0.5) / nj) * Math.PI * 2;
      jaillir(Math.cos(a) * (R - 0.75), 0.9, Math.sin(a) * (R - 0.75), 0.75, 0.09);
    }
    if (o.statues) {
      // quatre figures de marbre adossées au balustre, sur des consoles
      const fig = museGeometry(0.05);
      for (let q = 0; q < 4; q++) {
        const a = (q * Math.PI) / 2 + Math.PI / 4;
        P.push(teinte(new THREE.BoxGeometry(0.7, 0.9, 0.7).translate(0, 0.85, 1.25 * k).rotateY(a), PIERRE));
        P.push(teinte(fig.clone().scale(1.05, 1.05, 1.05).translate(0, 1.3, 1.25 * k).rotateY(a), MARBRE));
      }
    }
  }

  const pierre = new THREE.Mesh(mergeGeometries(P), new THREE.MeshLambertMaterial({ vertexColors: true }));
  pierre.castShadow = true;
  pierre.name = `fontaine-${kind}`;
  group.add(pierre);
  if (N.length) {
    const g = mergeGeometries(N.map((x) => {
      const y = x.index ? x.toNonIndexed() : x;
      for (const n of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(n)) y.deleteAttribute(n);
      return y;
    }));
    const m = new THREE.Mesh(g, materiauVoile());
    m.renderOrder = 2;
    group.add(m);
  }
  return { group, jets, rayon };
}
