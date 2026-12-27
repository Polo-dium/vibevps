// LE PARAPENTE (27/12/2026, retour de Polo : « les fils sont pas connectés au perso ») : voile à
// caissons, deux rangs de suspentes qui descendent aux ÉLÉVATEURS, sangles, mousquetons et sellette où
// l'on est assis (postures.js `sellette`). Le même pour soi (glisse.js) et pour les autres
// (equipement.js). Origine : sous le pilote, ses pieds s'il était debout ; −z devant.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const OEIL = 1.55; // hauteur de l'œil dans la sellette (pivot du balancement)
const ATTACHE = [0.2, 1.08, -0.05], ELEV = [0.235, 1.74, -0.04]; // mousqueton → haut de l'élévateur
const N = 13, SPAN = 10, R = 6.2, HAUT = 7.2;

function peindre(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
// sangle plate d'un point à un autre
function sangle(a, b, l, e, hex) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.BoxGeometry(l, d.length(), e);
  g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
  return peindre(g, hex);
}
// point de la voile : k −1..1 en envergure, z en profondeur
const auVent = (k, z, dy = 0) => { const a = k * SPAN / R / 2; return [Math.sin(a) * R, HAUT + dy - (1 - Math.cos(a)) * R, z]; };

// le tissu laisse passer la lumière : vue d'en dessous, la voile était presque noire
export const JOUR = { value: 1 };
let geo = null, fils = null;
function geometries() {
  if (geo) return;
  const L = [], cols = [0xf2c230, 0xe8432a, 0xffffff, 0x2a6fd6];
  for (let i = 0; i < N; i++) { // caissons : bord d'attaque rond et épais, bord de fuite fin
    const k = ((i + 0.5) / N) * 2 - 1, a = k * SPAN / R / 2, corde = 2.5 * Math.sqrt(1 - 0.72 * k * k), s = new THREE.Shape();
    s.moveTo(corde * 0.62, 0); s.lineTo(-corde * 0.3, -0.06); s.quadraticCurveTo(-corde * 0.42, 0.02, -corde * 0.36, 0.2); s.quadraticCurveTo(-corde * 0.2, 0.36, corde * 0.1, 0.27); s.lineTo(corde * 0.62, 0.015);
    const l = SPAN / N + 0.03, g = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 5 });
    g.translate(0, 0, -l / 2).rotateY(-Math.PI / 2).rotateZ(-a).translate(...auVent(k, 0, -0.1));
    L.push(peindre(g, cols[i % cols.length]));
  }
  const S = [];
  for (const c of [-1, 1]) {
    const at = [c * ATTACHE[0], ATTACHE[1], ATTACHE[2]], el = [c * ELEV[0], ELEV[1], ELEV[2]];
    S.push(sangle(at, el, 0.026, 0.006, 0x1d2026), sangle([at[0], at[1], at[2] + 0.02], [el[0], el[1], el[2] + 0.05], 0.022, 0.005, 0xc8402c)); // élévateurs avant et arrière
    S.push(sangle([at[0], at[1] - 0.035, at[2]], [at[0], at[1] + 0.045, at[2]], 0.04, 0.018, 0xb9bec6)); // mousqueton
    S.push(sangle(at, [c * 0.21, 0.8, 0.12], 0.05, 0.012, 0x23262d)); // du mousqueton à l'assise
    S.push(sangle([c * 0.15, 1.42, 0.2], [c * 0.17, 1.02, 0.0], 0.05, 0.012, 0x23262d)); // bretelle
    S.push(sangle([c * 0.09, 0.93, -0.16], [c * 0.22, 0.79, 0.1], 0.045, 0.012, 0x23262d)); // cuissarde
  }
  S.push(sangle([-0.17, 1.1, -0.02], [0.17, 1.1, -0.02], 0.045, 0.012, 0x23262d).rotateX(0)); // ventrale
  const dos = new RoundedBoxGeometry(0.42, 0.72, 0.2, 3, 0.085); dos.rotateX(0.2).translate(0, 1.08, 0.4); S.push(peindre(dos, 0xd9462b));
  const bas = new RoundedBoxGeometry(0.42, 0.17, 0.62, 3, 0.075); bas.rotateX(0.12).translate(0, 0.7, 0.08); S.push(peindre(bas, 0x262a33));
  geo = { voile: mergeGeometries(L), sellette: mergeGeometries(S) };
  // suspentes : trois rangs, chaque moitié de voile à SON élévateur ; elles se rejoignent en deux étages
  const P = [];
  for (const c of [-1, 1]) for (const [z, dz] of [[-0.75, -0.03], [-0.05, 0], [0.75, 0.05]]) for (let i = 0; i < 3; i++) {
    const k0 = c * (0.14 + 0.29 * i), k1 = c * (0.27 + 0.29 * i), p0 = auVent(k0, z, -0.12), p1 = auVent(k1, z, -0.12), el = [c * ELEV[0], ELEV[1], ELEV[2] + dz];
    const m = [0, 1, 2].map((q) => el[q] + ((p0[q] + p1[q]) / 2 - el[q]) * 0.68);
    P.push(...p0, ...m, ...p1, ...m, ...m, ...el);
  }
  fils = new THREE.BufferGeometry(); fils.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}

// { userData.freiner(gauche, droite) } : poignées de frein, 0 = en haut, 1 = tirées ; `mains` = où elles sont
export function makeParapente() {
  geometries();
  const g = new THREE.Group(); g.name = 'parapente';
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const tissu = mat.clone();
  tissu.onBeforeCompile = (sh) => { sh.uniforms.uJour = JOUR; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uJour;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * 0.42 * uJour;'); };
  tissu.customProgramCacheKey = () => 'voile-parapente';
  const voile = new THREE.Mesh(geo.voile, tissu), sel = new THREE.Mesh(geo.sellette, mat);
  const trait = new THREE.LineBasicMaterial({ color: 0x2a2d33 }), sus = new THREE.LineSegments(fils, trait);
  // commandes de frein : du bord de fuite à la main, de chaque côté
  const fp = new Float32Array(2 * 3 * 6), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const freins = new THREE.LineSegments(fg, trait);
  const poignees = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 6, 14), new THREE.MeshLambertMaterial({ color: 0xe8432a })); g.add(m); return m; });
  g.add(voile, sel, sus, freins);
  for (const o of [voile, sel, sus, freins, ...poignees]) { o.frustumCulled = false; o.userData.noCull = true; }
  g.userData.mains = { l: [0, 0, 0], r: [0, 0, 0] };
  g.userData.freiner = (l, r) => {
    [[-1, l, 'l'], [1, r, 'r']].forEach(([c, k, n], i) => {
      const m = [c * (0.27 + 0.02 * k), 1.6 - 0.36 * k, -0.4 + 0.12 * k]; g.userData.mains[n] = m;
      poignees[i].position.set(m[0], m[1] + 0.045, m[2]);
      const a = auVent(c * 0.45, 1.25), b = auVent(c * 0.8, 0.85), q = [c * 0.34, 3.4, 0.35];
      fp.set([...a, ...q, ...b, ...q, ...q, m[0], m[1] + 0.08, m[2]], i * 18);
    });
    fg.attributes.position.needsUpdate = true;
  };
  g.userData.freiner(0, 0);
  g.visible = false;
  return g;
}
// mains de l'avatar sur les poignées (repère du corps) : poignet sous la poignée, doigts vers le haut
export const mainsFreins = (m) => ({ l: [m.l[0], m.l[1] - 0.09, m.l[2] + 0.05, 0, 0.9, -0.4, -1, 0, 0], r: [m.r[0], m.r[1] - 0.09, m.r[2] + 0.05, 0, 0.9, -0.4, 1, 0, 0] });
