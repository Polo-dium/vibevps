// CE QU'IL Y A DANS LES BOUTIQUES (boutiques.js) : une fonction par salle. `K` = l'atelier de la salle (repère : x à
// droite vu de la rue, z négatif vers le fond). Rend une fonction d'animation (dt, distance) ou rien.
import * as THREE from 'three';
import { ouvrirChoix } from '../ui/choix.js';
import { ouvrirEssayage } from '../ui/essayage.js';
import { tablier } from './restoBouchon.js';
import { creerSertissage } from './sertissage.js';
import { geoPierre } from './pierre.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeByMaterial } from './arenaFob.js';
import { buildWeaponModel } from '../player/weaponModels.js';
import { CATALOGUE, euros } from '../../../shared/argent.js';
import { ouvrirArmurerie } from '../ui/armurerie.js';
import { EN } from '../i18n.js';
import { bellePiece, matiereCristal } from './cristalModele.js';

const cyl = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
const tour = (pts, n = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
const forme = (pts, e, biseau = 0) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 1 }).translate(0, 0, -e / 2); };
const mat = (x, y, z, ry = 0, rz = 0, rx = 0, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(k, k, k));
const hasard = (g) => () => ((g = (g * 48271) % 2147483647) / 2147483647);

// un comptoir plein, dessus en bois ou en métal
function comptoir(K, xa, xb, za, zb, h, teinte, dessus, marque) {
  K.D.boite(xa, xb, 0, h, za, zb, teinte, { marque: marque && K.MARQUES[marque], sans: 'B' }); K.D.boite(xa - 0.04, xb + 0.04, h, h + 0.05, za - 0.04, zb + 0.06, dessus); K.D.boite(xa + 0.02, xb - 0.02, 0, 0.1, zb, zb + 0.012, 0x1c1814); K.bloc(xa, xb, za, zb, h + 0.05);
}
function caisse(K, x, y, z, ry = 0) { const F = mat(x, y, z, ry); K.D.boite(-0.17, 0.17, 0, 0.1, -0.17, 0.17, 0x2b2d31, { F }); K.D.boite(-0.15, 0.15, 0.12, 0.34, -0.02, 0.0, 0x1b1c20, { F: F.clone().multiply(mat(0, 0, 0, 0, 0, 0.25)) }); K.D.boite(-0.13, 0.13, 0.14, 0.32, -0.025, -0.021, 0x9fd4e8, { F: F.clone().multiply(mat(0, 0, 0, 0, 0, 0.25)), k: 1.5 }); }

// l'arrière-boutique (coutelier, armurière) : la porte de bois à lucarne au fond de la salle, et derrière, un bout d'atelier
function arriereBoutique(K, nom) {
  const { D, Z, MARQUES } = K;
    const [pa, pc, ph] = K.at, W = K.atelier(null, MARQUES.blanc), P = K.atelier(null, MARQUES.blanc), E = [0x8a6a4a, 0x5a4636];
    W.boite(pa - 0.35, pc + 1.0, -0.02, 0, Z - 1.35, Z - 0.1, 0x6a5540, { marque: MARQUES.bois, k: 0.6 }); W.boite(pa - 0.35, pc + 1.0, 0, 2.4, Z - 1.4, Z - 1.35, E[0], { marque: MARQUES.bois, k: 0.85 }); W.boite(pa - 0.4, pa - 0.35, 0, 2.4, Z - 1.35, Z - 0.04, E[0], { k: 0.6 }); W.boite(pc + 0.95, pc + 1.0, 0, 2.4, Z - 1.35, Z - 0.04, E[0], { k: 0.6 }); W.boite(pa - 0.35, pc + 1.0, 2.4, 2.45, Z - 1.4, Z - 0.04, E[1], { k: 0.45 });
    W.boite(pa - 0.3, pc + 0.2, 0.82, 0.88, Z - 1.35, Z - 0.98, 0x9a6a42, { marque: MARQUES.bois }); W.boite(pa - 0.05, pa + 0.12, 0.88, 1.0, Z - 1.25, Z - 1.1, 0x4a5058); for (let i = 0; i < 6; i++) W.boite(pa - 0.15 + i * 0.17, pa - 0.12 + i * 0.17, 1.35, 1.6 + (i % 3) * 0.05, Z - 1.35, Z - 1.33, [0xb8bec6, 0x7a2a24, 0xc98a3c][i % 3]); W.geo(cyl(0.11, 0.1, 16, 0.04), 0xe8c890, mat((pa + pc) / 2, 2.1, Z - 0.8));
    for (const [a, b, y2, y3] of [[pa - 0.09, pa, 0, ph + 0.09], [pc, pc + 0.09, 0, ph + 0.09], [pa, pc, ph, ph + 0.09]]) D.boite(a, b, y2, y3, Z - 0.1, Z + 0.035, 0x5a3a24, { marque: MARQUES.bois });
    { const l = pc - pa - 0.02; for (const [a, b, y2, y3, d] of [[0, l, 0.02, 1.25, 0.04], [0, 0.17, 1.25, 1.75, 0.04], [l - 0.17, l, 1.25, 1.75, 0.04], [0, l, 1.75, ph - 0.01, 0.04], [0.12, l - 0.12, 0.2, 1.08, 0.055]]) P.boite(a, b, y2, y3, -d / 2, d / 2, d > 0.05 ? 0x7a5234 : 0x6b4428, { marque: MARQUES.bois }); P.geo(new THREE.SphereGeometry(0.03, 10, 8), 0xd8b45a, mat(l - 0.08, 1.0, 0.055)); }
    const feuille = new THREE.Group(), lueur = new THREE.MeshBasicMaterial({ color: 0xffffff }), verre = new THREE.Mesh(new THREE.PlaneGeometry(pc - pa - 0.35, 0.5), lueur); { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), q = g.createRadialGradient(16, 12, 2, 16, 16, 24); q.addColorStop(0, '#ffe2a8'); q.addColorStop(1, '#8a5a28'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); lueur.map = new THREE.CanvasTexture(c); lueur.map.colorSpace = THREE.SRGBColorSpace; lueur.side = THREE.DoubleSide; lueur.defines = { NO_SNOW: '' }; }
    verre.position.set((pc - pa - 0.02) / 2, 1.5, 0); feuille.position.set(pa + 0.01, 0, Z - 0.03); feuille.add(K.mesh(P.fin(), K.mats.dedans, `${nom}-porte`), verre); K.salle.add(feuille, K.mesh(W.fin(), K.mats.dedans, `${nom}-atelier`));
  return { x: (pa + pc) / 2, z: Z, feuille, lueur };
}

export const MEUBLES = {
  // ================================================================ LA FRIPERIE
  mode(K) {
    const { D, x0, x1, Z, bloc, MARQUES } = K, r = hasard(77), TEINTES = [0xb8443c, 0x2f4a6b, 0xe6dcc4, 0x3a3a40, 0x7a8a5a, 0xc98a3c, 0x8a5a7a, 0x4a7a8a, 0xd8b0a8, 0x5a3a2a, 0xf2efe8, 0x26323a];
    const cintre = (x, y, z, ry, i) => { // vêtement sur cintre : épaules, manches ou bretelles, longueur au hasard
      const lg = [0.62, 0.72, 0.98, 1.12][Math.floor(r() * 4)], ev = 0.02 + r() * 0.05, l = 0.2, c = TEINTES[Math.floor(r() * TEINTES.length)], m = lg < 0.8;
      const P = m ? [[-l, -0.05], [-0.06, 0], [0.06, 0], [l, -0.05], [l + 0.075, -0.45], [l + 0.005, -0.47], [l - 0.03, -0.2], [l - 0.02 + ev, -lg], [-l + 0.02 - ev, -lg], [-l + 0.03, -0.2], [-l - 0.005, -0.47], [-l - 0.075, -0.45]] : [[-0.13, -0.02], [-0.07, 0], [0.07, 0], [0.13, -0.02], [0.13, -0.38], [0.17 + ev * 2, -lg], [-0.17 - ev * 2, -lg], [-0.13, -0.38]];
      D.geo(forme(P, 0.022, 0.006), c, mat(x, y - 0.1, z, ry, 0)); D.geo(new THREE.TorusGeometry(0.03, 0.004, 4, 8, 4.2), 0xb9bdc2, mat(x, y - 0.03, z, ry)); void i;
    };
    const portant = (xa, za, xb, zb, n) => { const y = 1.62, ry = Math.atan2(xb - xa, zb - za); for (const [x, z] of [[xa, za], [xb, zb]]) { D.geo(cyl(0.018, y, 8), 0x2a2a2e, mat(x, y / 2, z)); D.geo(cyl(0.2, 0.02, 14), 0x2a2a2e, mat(x, 0.01, z)); } const l = Math.hypot(xb - xa, zb - za); D.geo(cyl(0.014, l, 8), 0x2a2a2e, new THREE.Matrix4().multiplyMatrices(mat((xa + xb) / 2, y, (za + zb) / 2, ry), mat(0, 0, 0, 0, 0, Math.PI / 2))); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; cintre(xa + (xb - xa) * k, y, za + (zb - za) * k, ry + (r() - 0.5) * 0.3, i); } bloc(Math.min(xa, xb) - 0.25, Math.max(xa, xb) + 0.25, Math.min(za, zb), Math.max(za, zb), 1.65); };
    portant(x0 + 0.45, -1.4, x0 + 0.45, -4.1, 24); portant(x0 + 0.45, -4.6, x0 + 0.45, -6.9, 20); portant(x1 - 0.45, -1.4, x1 - 0.45, -3.9, 22);
    // rayonnages de pulls pliés sur le mur de droite
    for (let e = 0; e < 5; e++) { const y = 0.35 + e * 0.42; D.boite(x1 - 0.42, x1, y - 0.03, y, -7.4, -4.4, 0x8a5c38, { marque: MARQUES.bois }); for (let i = 0; i < 6; i++) { const z = -7.15 + i * 0.5; if (r() < 0.12) continue; const n = 2 + Math.floor(r() * 4); for (let k = 0; k < n; k++) D.boite(x1 - 0.38 + r() * 0.02, x1 - 0.06, y + k * 0.055, y + 0.05 + k * 0.055, z - 0.17, z + 0.17, TEINTES[Math.floor(r() * TEINTES.length)], { sans: 'B' }); } }
    D.boite(x1 - 0.44, x1, 0, 2.35, -7.45, -7.41, 0x6b4428); D.boite(x1 - 0.44, x1, 0, 2.35, -4.39, -4.35, 0x6b4428); bloc(x1 - 0.44, x1, -7.45, -4.35, 2.3);
    // table du milieu : piles, chapeaux, souliers
    D.nappe; K.nappe([-1.3, 0.012, -3.4], [2.6, 0, 0], [0, 0, -2.0], 'tapis', 3);
    D.boite(-0.85, 0.85, 0.74, 0.79, -4.95, -3.85, 0x9a6a42, { marque: MARQUES.bois }); for (const a of [-0.78, 0.78]) for (const c of [-4.88, -3.92]) D.boite(a - 0.03, a + 0.03, 0, 0.74, c - 0.03, c + 0.03, 0x6b4428); bloc(-0.85, 0.85, -4.95, -3.85, 0.8);
    for (let i = 0; i < 6; i++) { const x = -0.62 + (i % 3) * 0.6, z = -4.65 + Math.floor(i / 3) * 0.5, n = 3 + Math.floor(r() * 3); if (i === 4) { D.geo(tour([[0.17, 0], [0.17, 0.008], [0.1, 0.015], [0.098, 0.09], [0.07, 0.115], [0, 0.11]], 22).scale(1, 1, 1.12), 0x5a4030, mat(x, 0.79, z, 0.5)); D.geo(cyl(0.101, 0.024, 22).scale(1, 1, 1.12), 0x1f1a18, mat(x, 0.822, z, 0.5)); continue; } for (let k = 0; k < n; k++) D.boite(x - 0.17, x + 0.17, 0.79 + k * 0.045, 0.832 + k * 0.045, z - 0.15, z + 0.15, TEINTES[(i * 3 + k * 5) % 12], { sans: 'B' }); }
    // cabines au fond : rideaux, tringle, grand miroir
    const zc = Z + 1.35, xm = (x0 + x1) / 2 - 0.6; for (let i = 0; i < 2; i++) { const a = x0 + 0.1 + i * 1.35, b = a + 1.25; D.boite(b, b + 0.06, 0, 2.3, Z, zc, 0xe6ddcc); const F = MARQUES.rideau; D.quad([[a, 0.08, zc], [b - i * 0.45, 0.08, zc], [b - i * 0.45, 2.15, zc], [a, 2.15, zc]], F, 0xffffff, 1.15); D.quad([[b - i * 0.45, 0.08, zc - 0.01], [a, 0.08, zc - 0.01], [a, 2.15, zc - 0.01], [b - i * 0.45, 2.15, zc - 0.01]], F); D.boite(a, b + 0.06, 2.15, 2.19, zc - 0.03, zc + 0.03, 0xb89a5a); bloc(a, b, Z, zc, 2.2); }
    // l'estrade : la tenue choisie y tourne devant le miroir
    const ex = x0 + 2.85 + Math.max(0, (x1 - x0 - 9) / 2), ez = Z + 1.05; D.geo(cyl(0.62, 0.16, 32), 0xe9e2d2, mat(ex, 0.08, ez)); D.geo(cyl(0.64, 0.03, 32), 0xb89a5a, mat(ex, 0.03, ez)); bloc(ex - 0.55, ex + 0.55, ez - 0.55, ez + 0.55, 0.16); K.cadre('miroir', 'fond', ex, 1.3, 1.15, 2.15, 0xb89a5a, 1.35);
    // comptoir et caisse
    comptoir(K, x1 - 2.4, x1 - 0.95, Z + 1.35, Z + 1.95, 0.98, 0x5a4a5c, 0x9a6a42); caisse(K, x1 - 1.35, 1.03, Z + 1.65, Math.PI); D.geo(tour([[0, 0], [0.07, 0], [0.09, 0.09], [0.05, 0.17], [0.06, 0.2]], 12), 0x4a7a8a, mat(x1 - 2.15, 1.03, Z + 1.6)); for (let i = 0; i < 7; i++) D.geo(new THREE.SphereGeometry(0.035, 7, 5), [0xe8557a, 0xf2c94c, 0xf2efe8][i % 3], mat(x1 - 2.15 + Math.cos(i * 2.4) * 0.07, 1.3 + (i % 3) * 0.045, Z + 1.6 + Math.sin(i * 2.4) * 0.07));
    K.cadre('aff_mode0', 'fond', x1 - 0.95, 1.95, 0.62, 0.93); K.cadre('aff_mode1', 'g', -7.6, 1.85, 0.62, 0.93); K.cadre('miroir', 'd', -8.2, 1.35, 0.7, 1.75, 0xb89a5a, 1.3);
    K.vendeur(x1 - 1.7, Z + 0.95, Math.PI); K.parler(x1 - 1.7, Z + 2.3);
    // deux tenues en vitrine (de vraies tenues du magasin, immobiles)
    const [va, vb] = K.baies[0] ?? [-2, -1]; K.mannequins = [];
    [['male_adult_03', va + 0.55], [vb - va > 1.8 ? 'female_adult_04' : null, vb - 0.5]].forEach(([nom, x]) => { if (!nom) return; D.geo(cyl(0.36, 0.1, 24), 0xe9e2d2, mat(x, 0.05, -0.95)); K.bloc(x - 0.3, x + 0.3, -1.25, -0.65, 1.8); K.poser({ shirt: 0x6a4a3a, pants: 0x2b2b30, fem: /^fe/.test(nom) }, nom, x, -0.95, Math.PI + (x < 0 ? -0.15 : 0.2), { y: 0.1 }); });
    const essai = { group: null, nom: null, tour: 0 };
    K.O.essayer = async (nom) => { essai.nom = nom; if (!nom) { if (essai.group) K.salle.remove(essai.group.group); essai.group = null; return; } const a = await K.buildAvatar(nom, { exact: true }).catch(() => null); if (!a || essai.nom !== nom) return; if (essai.group) K.salle.remove(essai.group.group); essai.group = a; a.group.position.set(ex, 0.16, ez); a.group.userData.baseY = 0.16; a.group.traverse((m) => { for (const q of [m.material].flat()) if (q?.emissive && q.map) { q.emissive.setRGB(0.5, 0.44, 0.36); q.emissiveMap = q.map; q.needsUpdate = true; } }); K.salle.add(a.group); };
    K.O.estrade = K.O.monde(ex, ez);
    K.O.lieux.estrade = [ex, 1.9, ez];
    K.O.point(ex, 1.2, ez + 0.4, 2.4, 'E — Essayer des vêtements', () => ouvrirEssayage(K.ctx, K.O, K.dire));
    return (dt) => { if (!essai.group) return; essai.tour += dt * 0.7; essai.group.group.rotation.y = Math.PI + Math.sin(essai.tour) * 1.1; essai.group.animate(dt, 0); };
  },

  // ================================================================ LE WAGDO
  wagdo(K) {
    const { D, x0, x1, Z, bloc, MARQUES } = K, zc = Z + 2.7, ROUGE = 0xa5282b, OR = 0xffc93a, ACIER = 0xc3c7cb;
    // bandeau rouge et or tout autour
    for (const [a, b, c, d] of [[x0, x1, Z, Z + 0.015], [x0, x0 + 0.015, Z, -K.EP], [x1 - 0.015, x1, Z, -K.EP]]) { D.boite(a, b, 0.12, 1.0, c, d, ROUGE); D.boite(a, b, 1.0, 1.05, c, d + 0.004, OR); }
    comptoir(K, x0 + 1.05, x1, zc - 0.65, zc, 1.02, ROUGE, 0xefe9dc); D.boite(x0 + 1.05, x1, 0.55, 0.62, zc, zc + 0.02, OR); bloc(x1 - 0.1, x1, Z, zc, 1.1); bloc(x0 + 1.0, x0 + 1.1, Z, zc - 0.6, 1.1); D.boite(x0 + 1.03, x0 + 1.09, 0, 1.0, Z, zc - 0.6, ROUGE);
    for (const k of [0.3, 0.62]) caisse(K, x0 + 1.05 + (x1 - x0 - 1.05) * k, 1.07, zc - 0.32, Math.PI);
    // menus lumineux
    const lm = Math.min(1.45, (x1 - x0 - 0.6) / 4), xc = (x0 + x1) / 2; D.boite(xc - 2 * lm - 0.06, xc + 2 * lm + 0.06, 2.0, 2.0 + lm * 0.667 + 0.12, zc - 1.42, zc - 1.34, 0x1c1514); for (let i = 0; i < 4; i++) { const a = xc + (i - 2) * lm + 0.03; D.quad([[a, 2.06, zc - 1.335], [a + lm - 0.06, 2.06, zc - 1.335], [a + lm - 0.06, 2.06 + lm * 0.667, zc - 1.335], [a, 2.06 + lm * 0.667, zc - 1.335]], MARQUES[`menu${i}`], 0xffffff, 1.7); } for (const s of [-1, 1]) D.boite(xc + s * lm * 1.6 - 0.02, xc + s * lm * 1.6 + 0.02, 2.0 + lm * 0.667, K.PLAF, zc - 1.4, zc - 1.36, 0x1c1514);
    // cuisine : hotte, plaque, friteuses, passe où attendent les boîtes
    D.boite(x0 + 1.3, x1 - 0.2, 0, 0.9, Z, Z + 0.72, ACIER, { k: 0.8 }); D.boite(x0 + 1.3, x1 - 0.2, 0.9, 0.94, Z, Z + 0.75, 0xe4e6e8); D.geo(new THREE.BoxGeometry(x1 - x0 - 2, 0.5, 0.8).toNonIndexed(), ACIER, mat(xc + 0.5, 2.2, Z + 0.4)); bloc(x0 + 1.3, x1, Z, Z + 0.75, 1);
    for (let i = 0; i < 2; i++) { const x = x0 + 1.75 + i * 0.6; D.boite(x - 0.22, x + 0.22, 0.94, 0.95, Z + 0.15, Z + 0.62, 0xb8801f); for (let k = 0; k < 14; k++) D.boite(x - 0.18 + (k % 7) * 0.052, x - 0.15 + (k % 7) * 0.052, 0.95, 1.0 + (k % 3) * 0.015, Z + 0.2 + Math.floor(k / 7) * 0.2, Z + 0.36 + Math.floor(k / 7) * 0.2, OR); D.boite(x - 0.012, x + 0.012, 1.02, 1.05, Z + 0.6, Z + 0.86, 0x2a2a2e); }
    D.boite(x0 + 3.1, x1 - 0.5, 0.94, 0.952, Z + 0.1, Z + 0.65, 0x3a3634); for (let i = 0; i < 6; i++) D.geo(cyl(0.06, 0.018, 14), 0x5a2f1a, mat(x0 + 3.4 + (i % 3) * 0.28, 0.962, Z + 0.24 + Math.floor(i / 3) * 0.24));
    D.boite(xc - 0.9, xc + 1.3, 1.32, 1.36, zc - 1.75, zc - 1.35, ACIER); for (let i = 0; i < 6; i++) { const x = xc - 0.7 + i * 0.36; D.geo(new THREE.CylinderGeometry(0.075, 0.095, 0.075, 4).rotateY(Math.PI / 4), i % 2 ? 0xc9302f : 0xf2c94c, mat(x, 1.4, zc - 1.55)); } for (const s of [xc - 0.85, xc + 1.25]) D.boite(s - 0.02, s + 0.02, 0.94, 1.32, zc - 1.6, zc - 1.56, ACIER);
    // deux bornes de commande
    const bx = x0 + 0.55, bz = [-3.0, -4.3]; for (const z of bz) { D.boite(bx - 0.4, bx - 0.24, 0, 2.05, z - 0.36, z + 0.36, ROUGE); const f = bx - 0.236; D.quad([[f, 0.72, z + 0.31], [f, 0.72, z - 0.31], [f, 1.92, z - 0.31], [f, 1.92, z + 0.31]], MARQUES.borne, 0xffffff, 1.75); D.boite(bx - 0.5, bx - 0.05, 0, 0.05, z - 0.4, z + 0.4, 0x2a2a2e); bloc(bx - 0.5, bx - 0.2, z - 0.36, z + 0.36, 2.05); }
    // tables et banquettes
    const T = []; for (let i = 0; i < 3; i++) T.push([x1 - 1.15, -1.75 - i * 1.75]); T.push([-0.3, -2.4]);
    for (const [x, z] of T) { if (z < zc + 1.3) continue; K.nappe([x - 0.55, 0.76, z + 0.38], [1.1, 0, 0], [0, 0, -0.76], 'table', 3); D.boite(x - 0.55, x + 0.55, 0.72, 0.76, z - 0.38, z + 0.38, 0xc9b98f, { sans: 'H' }); D.geo(cyl(0.04, 0.72, 10), 0x2a2a2e, mat(x, 0.36, z)); D.geo(cyl(0.26, 0.03, 18), 0x2a2a2e, mat(x, 0.015, z)); bloc(x - 0.55, x + 0.55, z - 0.38, z + 0.38, 0.77);
      for (const s of [-1, 1]) { const c = z + s * 0.72; D.boite(x - 0.55, x + 0.55, 0.12, 0.44, c - 0.2, c + 0.2, ROUGE); D.boite(x - 0.55, x + 0.55, 0.44, 0.5, c - 0.21, c + 0.21, 0xc9383a); D.boite(x - 0.55, x + 0.55, 0.5, 1.02, c + (s > 0 ? 0.13 : -0.21), c + (s > 0 ? 0.21 : -0.13), 0xc9383a); bloc(x - 0.55, x + 0.55, c - 0.21, c + 0.21, s ? 0.5 : 0.5); }
      D.geo(cyl(0.035, 0.1, 10), 0xc9302f, mat(x - 0.4, 0.81, z)); D.geo(cyl(0.035, 0.1, 10), OR, mat(x - 0.31, 0.81, z)); }
    K.cadre('aff_baron', 'g', -1.5, 1.75, 0.95, 1.42, OR, 1.35); K.cadre('aff_baron', 'd', zc + 0.9, 1.85, 0.62, 0.93, OR, 1.25);
    const v = K.vendeur(xc + 0.2, zc - 1.0, Math.PI, { pret: (a) => { casquette(a.group); tablier(a.group, 0x7a1a1d, 0x35090b); } }); K.parler(xc + 0.2, zc + 0.5, 1.9); void v;
    // commander → la commande arrive sur le comptoir → on mange
    const px = x0 + 1.6, plateau = new THREE.Group(); plateau.position.set(px, 1.07, zc - 0.3); plateau.visible = false; K.salle.add(plateau); let modele = null, commande = null;
    const PLATS = [['Le Grand Gone', 'grand'], ['Les Quenuggets', 'nuggets'], ['Les frites du Rhône', 'frites'], ['Le shake praline', 'shake']];
    const commander = () => ouvrirChoix({ titre: '🍔 Que veux-tu commander ?', texte: 'Tout est offert par la maison.', annuler: 'Rien, je regarde', options: PLATS.map(([n, id]) => ({ label: n, action: () => { commande = id; K.audio.pop?.(); K.notify?.(`🧾 ${n} : ta commande se prépare au comptoir.`); setTimeout(() => { if (commande !== id) return; if (modele) plateau.remove(modele); modele = repasWagdo(id, K.mats); plateau.add(modele); plateau.visible = true; K.dire('pret'); }, 4200); } })) });
    K.O.lieux.borne = [bx - 0.1, 2.0, bz.at(-1)];
    for (const z of bz) K.O.point(bx - 0.2, 1.35, z, 1.7, 'E — Commander', commander, () => !plateau.visible);
    K.O.point(px, 1.2, zc - 0.2, 2.0, 'E — Manger', () => { plateau.visible = false; const id = commande; commande = null; import('./wagdoRepas.js').then(({ manger }) => manger(K.ctx, id, K.notify)); }, () => plateau.visible);
    K.O.servir = (id) => { commande = id; if (modele) plateau.remove(modele); modele = repasWagdo(id, K.mats); plateau.add(modele); plateau.visible = true; };
  },

  // ================================================================ LA COUTELLERIE
  couteaux(K) {
    const { D, Ve, x0, x1, Z, bloc, MARQUES } = K, r = hasard(41), zc = Z + 2.1;
    // panneaux de feutre où sont accrochées les lames
    const LAMES = [[[0, 0.016], [0.13, 0.014], [0.175, -0.004], [0.13, -0.016], [0, -0.016]], [[0, 0.02], [0.2, 0.02], [0.24, 0.002], [0.2, -0.022], [0, -0.022]], [[0, 0.011], [0.1, 0.012], [0.15, 0.004], [0.1, -0.011], [0, -0.011]], [[0, 0.03], [0.17, 0.03], [0.17, -0.03], [0, -0.03]], [[0, 0.013], [0.27, 0.014], [0.29, 0.004], [0.27, -0.013], [0, -0.013]]];
    const MANCHES = [0x5a3420, 0x1f1a18, 0xd8c8a0, 0x7a2a24, 0x3a4a3a, 0x8a6a40];
    const couteau = (F, i) => { const L = LAMES[i % 5], m = MANCHES[Math.floor(r() * 6)], h = 0.1 + (i % 3) * 0.012, e = i % 5 === 3 ? 0.02 : 0.013; D.geo(forme(L, 0.003), 0xdfe5e8, F); D.geo(forme([[0.02, L[0][1] * 0.2], [L[1][0], L[1][1] * 0.2], [L[1][0], L[1][1] * 0.75], [0.02, L[0][1] * 0.75]], 0.0036), 0xffffff, F); D.boite(-0.012, 0, -e - 0.004, e + 0.004, -0.009, 0.009, 0xc9a548, { F }); D.geo(forme([[-0.012, e], [-0.05, e + 0.003], [-h, e - 0.001], [-h - 0.012, 0], [-h, -e - 0.004], [-0.05, -e + 0.002], [-0.012, -e]], 0.013, 0.0025), m, F); for (const q of [-0.035, -h * 0.78]) D.geo(cyl(0.0028, 0.021, 6).rotateX(Math.PI / 2), 0xe3c777, F.clone().multiply(mat(q, 0, 0))); };
    const panneau = (mur, c, l) => { const g = mur === 'g', X = g ? x0 + 0.03 : x1 - 0.03, q = g ? [[X, 0.95, c + l / 2], [X, 0.95, c - l / 2], [X, 2.3, c - l / 2], [X, 2.3, c + l / 2]] : [[X, 0.95, c - l / 2], [X, 0.95, c + l / 2], [X, 2.3, c + l / 2], [X, 2.3, c - l / 2]]; D.quad(q, MARQUES.feutre, 0xffffff, 1.15); const e = g ? [x0, x0 + 0.06] : [x1 - 0.06, x1]; for (const [a, b, y2, y3] of [[c - l / 2 - 0.06, c + l / 2 + 0.06, 2.3, 2.37], [c - l / 2 - 0.06, c + l / 2 + 0.06, 0.88, 0.95], [c - l / 2 - 0.06, c - l / 2, 0.95, 2.3], [c + l / 2, c + l / 2 + 0.06, 0.95, 2.3]]) D.boite(e[0], e[1], y2, y3, a, b, 0x7a4e2c, { marque: MARQUES.bois });
      const n = Math.floor(l / 0.46), m = 6; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const z = c - l / 2 + (l * (i + 0.5)) / n, y = 1.1 + j * 0.21; couteau(new THREE.Matrix4().multiplyMatrices(mat(g ? X + 0.014 : X - 0.014, y, z + (g ? 0.06 : -0.06), g ? Math.PI / 2 : -Math.PI / 2, 0, 0, 1.12), mat(0, 0, 0, 0, 0.08 * ((i + j) % 2 ? 1 : -1))), i * 7 + j * 3 + (g ? 1 : 0)); } };
    const lg = -Z - 3.6; panneau('g', -1.0 - lg / 2, lg); panneau('d', -1.0 - lg / 2, lg);
    // vitrines basses : velours, couteaux couchés, verre
    const vitrine = (xa, xb, za, zb) => { D.boite(xa, xb, 0, 0.72, za, zb, 0x6b4226, { marque: MARQUES.bois }); D.quad([[xa + 0.03, 0.745, zb - 0.03], [xb - 0.03, 0.745, zb - 0.03], [xb - 0.03, 0.745, za + 0.03], [xa + 0.03, 0.745, za + 0.03]], MARQUES.feutre, 0xffffff, 1.3); const H = 0.98; for (const [a, b] of [[xa, za], [xb, za], [xa, zb], [xb, zb]]) D.boite(a - 0.014, a + 0.014, 0.72, H, b - 0.014, b + 0.014, 0xb89a5a); for (const [a, b, c, d] of [[xa, xb, za, za], [xa, xb, zb, zb], [xa, xa, za, zb], [xb, xb, za, zb]]) { D.boite(a - 0.014, b + 0.014, H - 0.012, H + 0.012, c - 0.014, d + 0.014, 0xb89a5a); Ve.quad([[a, 0.75, d], [b, 0.75, c], [b, H, c], [a, H, d]]); } Ve.quad([[xa, H + 0.013, zb], [xb, H + 0.013, zb], [xb, H + 0.013, za], [xa, H + 0.013, za]]); const n = Math.floor((zb - za) / 0.13); for (let i = 0; i < n; i++) couteau(new THREE.Matrix4().multiplyMatrices(mat((xa + xb) / 2 - 0.05, 0.76, za + 0.1 + ((zb - za - 0.2) * (i + 0.5)) / n), mat(0, 0, 0, 0, 0, -Math.PI / 2)), i * 3 + 1); bloc(xa, xb, za, zb, 1); };
    vitrine(-0.42, 0.42, -4.5, -1.9);
    comptoir(K, x0 + 1.2, x1, zc - 0.6, zc, 0.96, 0xc8a27a, 0x8a5c38, 'bois'); caisse(K, x1 - 0.6, 1.01, zc - 0.32, Math.PI);
    // la meule du rémouleur, à gauche du comptoir
    const mx = x0 + 0.62, mz = zc + 0.35; D.geo(cyl(0.3, 0.08, 28).rotateZ(Math.PI / 2), 0xb7a98c, mat(mx, 0.86, mz)); D.geo(cyl(0.035, 0.42, 10).rotateZ(Math.PI / 2), 0x2a2a2e, mat(mx, 0.86, mz)); for (const s of [-0.16, 0.16]) for (const t of [-0.32, 0.32]) D.geo(new THREE.BoxGeometry(0.05, 0.95, 0.06).toNonIndexed(), 0x6b4226, mat(mx + s, 0.45, mz + t * 0.62, 0, 0, t * 0.62)); D.boite(mx - 0.22, mx + 0.22, 0.4, 0.54, mz - 0.22, mz + 0.22, 0x4a5a5c); bloc(mx - 0.25, mx + 0.25, mz - 0.4, mz + 0.4, 1.1);
    K.cadre('aff_couteau', 'g', Z + 0.75, 1.75, 0.66, 0.99); // établi derrière le comptoir : manches, outils
    D.boite(x0 + 1.6, x1 - 0.3, 0.86, 0.92, Z, Z + 0.55, 0x8a5c38, { marque: MARQUES.bois }); D.boite(x0 + 1.65, x1 - 0.35, 0, 0.86, Z, Z + 0.5, 0x4a3220); bloc(x0 + 1.6, x1, Z, Z + 0.55, 0.95); for (let i = 0; i < 9; i++) { const x = x0 + 1.85 + i * 0.32; if (x > x1 - 0.5) break; if (i % 3 === 1) D.boite(x - 0.06, x + 0.06, 0.92, 0.95 + r() * 0.05, Z + 0.15, Z + 0.4, MANCHES[i % 6]); else D.geo(cyl(0.05, 0.13, 12), 0x9a8a6a, mat(x, 0.985, Z + 0.22)), [0, 1, 2].forEach((k) => D.geo(cyl(0.008, 0.2, 6), [0x7a2a24, 0xc98a3c, 0x2f4a6b][k], mat(x + k * 0.025 - 0.025, 1.1, Z + 0.22, 0, (k - 1) * 0.15))); }
    for (let e = 0; e < 2; e++) { D.boite(x0 + 1.6, x1 - 0.3, 1.5 + e * 0.5, 1.53 + e * 0.5, Z, Z + 0.24, 0x8a5c38); for (let i = 0; i < 10; i++) { const x = x0 + 1.8 + i * 0.36; if (x > x1 - 0.5) break; D.boite(x - 0.13, x + 0.13, 1.53 + e * 0.5, 1.59 + e * 0.5 + (i % 3) * 0.035, Z + 0.04, Z + 0.2, [0x2c3a34, 0x5a2a24, 0xc9b88a, 0x23303f][(i + e) % 4]); } }
    const vx = (x0 + x1) / 2 + 0.5, vz = zc - 1.0, sx = vx - 1.25, vend = K.vendeur(vx, vz, Math.PI); K.parler(vx + 0.35, zc + 0.5, 1.5);
    const arriere = arriereBoutique(K, 'coutellerie');
    // le plateau de velours du sertisseur, sur le comptoir : les quatre cristaux, et leur taille
    D.boite(sx - 0.24, sx + 0.24, 1.01, 1.03, zc - 0.44, zc - 0.12, 0x6b4226, { marque: MARQUES.bois }); D.quad([[sx - 0.22, 1.031, zc - 0.14], [sx + 0.22, 1.031, zc - 0.14], [sx + 0.22, 1.031, zc - 0.42], [sx - 0.22, 1.031, zc - 0.42]], MARQUES.feutre, 0xffffff, 1.3);
    for (let i = 0; i < 4; i++) { const b = K.mesh(bellePiece(i), matiereCristal(), 'plateau-cristal'), g = K.mesh(geoPierre(i), matiereCristal(), 'plateau-pierre'); b.position.set(sx - 0.16 + i * 0.107, 1.03, zc - 0.35); b.scale.setScalar(i === 3 ? 0.07 : 0.085); g.position.set(sx - 0.16 + i * 0.107, 1.032, zc - 0.2); g.rotation.x = -Math.PI / 2; g.scale.setScalar(0.021); K.salle.add(b, g); }
    const serti = creerSertissage(K, vend, { poste: [vx, vz], porte: arriere, comptoir: [sx + 0.3] }); K.O.sertir = serti.ouvrir; K.O.serti = serti;
    K.O.lieux.mur = [0, 1.35, -3.2]; K.O.lieux.comptoir = [sx, 1.35, zc - 0.28];
    K.O.point(sx, 1.15, zc + 0.45, 1.25, 'E — Faire sertir un cristal', () => serti.ouvrir());
    K.O.point(0, 1.0, -3.2, 1.9, 'E — Choisir une lame', () => { const A = [{ id: 'couteau', nom: '🔪 Le couteau droit' }, { id: 'papillon', nom: '🦋 Le couteau papillon' }, { id: 'karambit', nom: '🪝 Le karambit' }, { id: 'dagues', nom: '⚔️ Les deux dagues' }, { id: 'epee', nom: '🗡️ L’épée' }]; ouvrirChoix({ titre: '🔪 Quelle lame ?', texte: 'C’est la maison qui offre. Une fois en main, garde les mains libres trois secondes : tu joues avec.', annuler: 'Je regarde seulement', options: A.map((a) => ({ label: a.nom, action: () => { K.ctx.prendreArme?.(a.id); K.dire('pris'); } })) }); });
    return (dt) => serti.animer(dt);
  },

  // ================================================================ L'ARMURERIE (29/12/2026)
  armes(K) {
    const { D, Ve, x0, x1, Z, bloc, MARQUES, ctx } = K, zc = Z + 2.1;
    // les armes au mur, sur deux panneaux de bois : du moins cher en bas au plus cher en haut, étiquette dessous
    const A = [{ arme: 'pistolet', prix: 0, nom: 'Le pistolet', en: 'The pistol' }, { arme: 'ak', prix: 0, nom: 'La kalachnikov', en: 'The Kalashnikov' }, ...CATALOGUE.filter((a) => a.arme)].sort((a, b) => a.prix - b.prix);
    const lg = Math.min(-Z - 3.5, 5.2), z0 = -1.1, h0 = 1.0, dh = 0.335, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'); g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 1024, 512);
    const etiq = [], racines = [];
    for (const [mur, X] of [['g', x0 + 0.03], ['d', x1 - 0.03]]) { const s = mur === 'g' ? 1 : -1; D.boite(Math.min(X, X + s * 0.05), Math.max(X, X + s * 0.05), 0.72, 2.62, z0 - lg, z0, 0xe0c49c, { marque: MARQUES.bois, k: 1.25 }); for (const y of [0.7, 2.62]) D.boite(Math.min(X, X + s * 0.08), Math.max(X, X + s * 0.08), y, y + 0.05, z0 - lg - 0.03, z0 + 0.03, 0x2e2620); }
    A.forEach((a, i) => { // en alternance d'un mur à l'autre
      const s = i % 2 ? -1 : 1, r = Math.floor(i / 2), X = (s > 0 ? x0 : x1) + s * 0.11, y = h0 + r * dh, z = z0 - lg * (r % 2 ? 0.7 : 0.29);
      const m = buildWeaponModel(a.arme), src = m.userData.sides?.[1] ?? m, G = new THREE.Group(), I = new THREE.Group(); if (src !== m) src.removeFromParent();
      const bb = new THREE.Box3().setFromObject(src), c = bb.getCenter(new THREE.Vector3()); I.position.sub(c); I.add(src); G.add(I); G.scale.setScalar(a.arme === 'pistolet' || a.arme === 'akimbo' ? 1.5 : 1.28); G.position.set(X, y + 0.06, z); racines.push(G);
      for (const e of [-0.13, 0.13]) D.boite(X - s * 0.075, X + s * 0.01, y - 0.0, y + 0.02, z + e - 0.008, z + e + 0.008, 0x1c1a18);
      const u = (i % 4) * 256, v = Math.floor(i / 4) * 128; g.fillStyle = '#efe6cf'; g.fillRect(u + 4, v + 4, 248, 120); g.strokeStyle = '#7a5a34'; g.lineWidth = 5; g.strokeRect(u + 8, v + 8, 240, 112); g.textAlign = 'center'; g.fillStyle = '#2a2018'; g.font = '700 27px Georgia, serif'; g.fillText(EN ? a.en : a.nom, u + 128, v + 48, 224); g.fillStyle = a.prix ? '#8f2a22' : '#3a6a3a'; g.font = '700 40px Georgia, serif'; g.fillText(a.prix ? euros(a.prix, EN) : EN ? 'yours' : 'à toi', u + 128, v + 96, 224);
      const w = 0.17, h = 0.085, yy = y - 0.05, xx = (s > 0 ? x0 : x1) + s * 0.088, zz = z + lg * 0.2 * (r % 2 ? 1 : -1), q = new THREE.PlaneGeometry(w * 2, h * 2), uv = q.attributes.uv; for (let n = 0; n < 4; n++) uv.setXY(n, (u + 6 + uv.getX(n) * 244) / 1024, 1 - (v + 6 + (1 - uv.getY(n)) * 116) / 512); q.rotateY(s * Math.PI / 2); q.scale(1, 0.95, 0.95); q.translate(xx, yy + 0.02, zz); etiq.push(q);
    });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    K.salle.add(K.mesh(mergeGeometries(etiq), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8d2c4 }), 'armurerie-prix'));
    for (const m of bakeByMaterial(racines)) { const c = m.material.clone(); if (c.emissive) c.emissive.copy(c.color).multiplyScalar(0.42); c.defines = { ...c.defines, NO_SNOW: '' }; K.salle.add(K.mesh(m.geometry, c, 'armurerie-armes')); }
    // présentoir du milieu : feutre, silencieux, chargeurs, optiques, sous verre
    const vit = (xa, xb, za, zb) => { D.boite(xa, xb, 0, 0.78, za, zb, 0xa9b498, { marque: MARQUES.bois }); D.quad([[xa + 0.03, 0.805, zb - 0.03], [xb - 0.03, 0.805, zb - 0.03], [xb - 0.03, 0.805, za + 0.03], [xa + 0.03, 0.805, za + 0.03]], MARQUES.feutre, 0xffffff, 1.3); const H = 1.02; for (const [a, b] of [[xa, za], [xb, za], [xa, zb], [xb, zb]]) D.boite(a - 0.012, a + 0.012, 0.78, H, b - 0.012, b + 0.012, 0xb8ab8c); for (const [a, b, c, d] of [[xa, xa, za, zb], [xb, xb, za, zb], [xa, xb, za, za], [xa, xb, zb, zb]]) Ve.quad([[a, 0.78, c], [b, 0.78, d], [b, H, d], [a, H, c]], MARQUES.blanc); Ve.quad([[xa, H, zb], [xb, H, zb], [xb, H, za], [xa, H, za]], MARQUES.blanc); bloc(xa, xb, za, zb, H); };
    vit(-0.42, 0.42, -4.3, -1.9);
    for (let i = 0; i < 6; i++) { const z = -2.15 - i * 0.36; D.geo(cyl(0.021, 0.17, 14).rotateZ(Math.PI / 2), [0x24262a, 0x5a5e64][i % 2], mat(-0.22, 0.83, z)); D.geo(forme([[-0.02, -0.09], [0.02, -0.09], [0.035, 0.09], [-0.005, 0.09]], 0.022, 0.002).rotateX(-Math.PI / 2), [0x2a2c30, 0x6a4a2a, 0x3a3d43][i % 3], mat(0.02, 0.81, z, 0.2)); D.boite(0.17, 0.25, 0.81, 0.845, z - 0.045, z + 0.045, 0x202226); D.geo(cyl(0.019, 0.05, 14).rotateX(Math.PI / 2), 0x2c2f34, mat(0.21, 0.868, z)); D.geo(new THREE.CircleGeometry(0.012, 12).toNonIndexed(), 0xc4302a, mat(0.21, 0.868, z + 0.0255)); }
    // comptoir, caisse, coffre-fort, affiche ; la porte de l'atelier au fond à gauche
    comptoir(K, x0 + 1.2, x1, zc - 0.6, zc, 0.96, 0xb9c4a8, 0xa87a4e, 'bois'); caisse(K, x1 - 0.6, 1.01, zc - 0.32, Math.PI);
    D.boite(x1 - 1.0, x1 - 0.25, 0, 1.25, Z + 0.05, Z + 0.65, 0x3a444a); D.boite(x1 - 0.95, x1 - 0.3, 0.06, 1.19, Z + 0.65, Z + 0.68, 0x4a565e); D.geo(cyl(0.075, 0.05, 20).rotateX(Math.PI / 2), 0xb9bec2, mat(x1 - 0.62, 0.72, Z + 0.7)); for (let k = 0; k < 3; k++) D.geo(cyl(0.009, 0.24, 6).rotateZ((k * Math.PI) / 3), 0xb9bec2, mat(x1 - 0.62, 0.72, Z + 0.735)); bloc(x1 - 1.0, x1 - 0.25, Z, Z + 0.7, 1.25);
    K.cadre('aff_armes', 'fond', (x0 + x1) / 2 + 0.35, 1.85, 0.62, 0.93);
    const vx = (x0 + x1) / 2 + 0.35, vz = zc - 1.0, sx = vx - 0.95, vend = K.vendeur(vx, vz, Math.PI); K.parler(vx + 0.35, zc + 0.5, 1.4);
    D.boite(sx - 0.3, sx + 0.3, 1.01, 1.018, zc - 0.46, zc - 0.1, 0x26352c); for (let i = 0; i < 4; i++) D.geo(cyl(0.008, 0.13 + (i % 2) * 0.04, 8).rotateZ(Math.PI / 2), [0xc98a3c, 0x8a2a24][i % 2], mat(sx - 0.12 + (i % 2) * 0.05, 1.028, zc - 0.4 + i * 0.03, 0.05 * i));
    const serti = creerSertissage(K, vend, { poste: [vx, vz], porte: arriereBoutique(K, 'armurerie'), comptoir: [sx + 0.25], rattrape: () => (EN ? '🎯 Mauricette caught up with you: your weapon is back in your bag, fitted.' : '🎯 Mauricette t’a rattrapé : ton arme est dans ton sac, montée.') });
    K.O.serti = serti; K.O.lieux.mur = [x0 + 0.5, 1.5, z0 - lg * 0.5]; K.O.lieux.comptoir = [sx, 1.35, zc - 0.28];
    // la vitrine à l'écran (ui/armurerie.js) : le serveur encaisse, puis l'arme arrive, ou part se faire monter
    K.O.vitrine = (sur) => ouvrirArmurerie(ctx, { sur, dire: K.dire, notify: K.notify, monter: (a) => serti.confier(a) });
    K.O.point(sx, 1.15, zc + 0.45, 1.2, 'E — Améliorer une arme', () => K.O.vitrine('pistolet'));
    for (const s of [-1, 1]) K.O.point((s < 0 ? x0 : x1) - s * 0.75, 1.4, z0 - lg * 0.45, 1.5, 'E — Choisir une arme', () => K.O.vitrine(null));
    return (dt) => serti.animer(dt);
  },

  // ================================================================ LE LUTHIER
  musique(K) {
    const { D, x0, x1, Z, bloc, MARQUES } = K, zc = Z + 1.9;
    K.nappe([x0 + 1.2, 0.012, -1.6], [2.7, 0, 0], [0, 0, -2.0], 'tapis', 3);
    const corps = (k, elec) => { const p = []; const S = elec ? [[-0.05, 0.17], [-0.13, 0.215], [-0.165, 0.1], [-0.125, 0.0], [-0.17, -0.13], [-0.1, -0.215], [0, -0.225], [0.1, -0.215], [0.17, -0.13], [0.125, 0.0], [0.16, 0.12], [0.11, 0.235], [0.05, 0.15]] : [[0, 0.235], [-0.07, 0.23], [-0.13, 0.18], [-0.135, 0.11], [-0.108, 0.05], [-0.115, -0.01], [-0.175, -0.08], [-0.185, -0.16], [-0.13, -0.235], [0, -0.255], [0.13, -0.235], [0.185, -0.16], [0.175, -0.08], [0.115, -0.01], [0.108, 0.05], [0.135, 0.11], [0.13, 0.18], [0.07, 0.23]]; const c = new THREE.CatmullRomCurve3(S.map(([x, y]) => new THREE.Vector3(x * k, y * k, 0)), true); for (const q of c.getPoints(elec ? 40 : 44)) p.push([q.x, q.y]); p.pop(); return p; };
    const guitare = (F, teinte, elec = false, k = 1) => { const e = elec ? 0.035 : 0.085; D.geo(forme(corps(k, elec), e * k, 0.004), teinte, F); const z = (e / 2 + 0.006) * k, P = (y0, y1, w, d, t, z2 = z) => D.boite(-w * k, w * k, y0 * k, y1 * k, z2, z2 + d * k, t, { F }); if (!elec) { D.geo(new THREE.CircleGeometry(0.045 * k, 22), 0x120c08, F.clone().multiply(mat(0, 0.06 * k, z + 0.001))); D.geo(new THREE.RingGeometry(0.046 * k, 0.056 * k, 24), 0xe8d8a8, F.clone().multiply(mat(0, 0.06 * k, z + 0.0012))); } else { P(-0.02, 0.0, 0.035, 0.008, 0x17171a); P(0.07, 0.09, 0.035, 0.008, 0x17171a); }
      P(0.1, 0.6, 0.026, 0.016, 0x2a1a10, z - 0.004); D.geo(forme([[-0.032, 0.6], [-0.042, 0.76], [0.042, 0.76], [0.032, 0.6]].map(([x, y]) => [x * k, y * k]), 0.016 * k), elec ? teinte : 0x4a2a18, F); P(-0.115, -0.1, 0.055, 0.012, 0x2a1a10); for (let i = 0; i < 6; i++) D.boite((-0.0195 + i * 0.0078) * k, (-0.0182 + i * 0.0078) * k, -0.1 * k, 0.62 * k, z + 0.016 * k, z + 0.0172 * k, 0xe9ecee, { F, sans: 'NHB' }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) D.boite(s > 0 ? 0.04 * k : -0.06 * k, s > 0 ? 0.06 * k : -0.04 * k, (0.63 + i * 0.045) * k, (0.645 + i * 0.045) * k, -0.004, 0.004, 0xd9dde0, { F }); };
    const TEINTES = [0xc98a4a, 0x8a3a1c, 0xe0b878, 0x5a2a16, 0xb8662c, 0x2a1a14, 0xd8a058], ELEC = [0xb8302c, 0x2f6a8a, 0x17171a, 0xe8dcc0, 0x3a7a5a];
    // guitares au mur : acoustiques à gauche sur deux rangs, électriques à droite
    for (let i = 0; i < 8; i++) { const z = -1.5 - i * 0.72; if (z < zc + 0.6) break; for (const y of [1.0, 1.98]) guitare(mat(x0 + 0.1, y, z, Math.PI / 2, 0.02 * ((i % 3) - 1), 0, 0.98), TEINTES[(i * 3 + (y > 1.5 ? 2 : 0)) % 7]); }
    for (let i = 0; i < 5; i++) guitare(mat(x1 - 0.07, 1.95, -1.4 - i * 0.62, -Math.PI / 2, 0, 0, 0.98), ELEC[i], true);
    // amplis sous les électriques
    for (let i = 0; i < 3; i++) { const z = -1.5 - i * 0.95, h = 0.5 + (i % 2) * 0.16; D.boite(x1 - 0.42, x1 - 0.08, 0.04, h, z - 0.3, z + 0.3, 0x1c1c1f); D.quad([[x1 - 0.424, 0.09, z - 0.26], [x1 - 0.424, 0.09, z + 0.26], [x1 - 0.424, h - 0.13, z + 0.26], [x1 - 0.424, h - 0.13, z - 0.26]], MARQUES.grille, 0xffffff, 1.3); D.boite(x1 - 0.426, x1 - 0.42, h - 0.11, h - 0.03, z - 0.27, z + 0.27, 0xc9b27a); bloc(x1 - 0.42, x1, z - 0.3, z + 0.3, h); }
    // piano droit et son tabouret
    const pz = Math.max(zc + 1.6, -5.6), X = x1 - 0.32; D.boite(X - 0.28, x1 - 0.03, 0, 1.24, pz - 0.75, pz + 0.75, 0x2a1712, { marque: MARQUES.bois, k: 1.1 }); D.boite(X - 0.31, x1 - 0.02, 1.24, 1.28, pz - 0.78, pz + 0.78, 0x3a2018); D.boite(X - 0.62, X - 0.28, 0.6, 0.72, pz - 0.75, pz + 0.75, 0x2a1712); K.D.quad([[X - 0.6, 0.724, pz - 0.68], [X - 0.6, 0.724, pz + 0.68], [X - 0.44, 0.728, pz + 0.68], [X - 0.44, 0.728, pz - 0.68]], MARQUES.clavier, 0xffffff, 1.35); for (const s of [-0.72, 0.72]) D.boite(X - 0.62, X - 0.55, 0, 0.6, pz + s - 0.04, pz + s + 0.04, 0x2a1712); D.boite(X - 0.32, X - 0.28, 0.86, 1.12, pz - 0.36, pz + 0.36, 0x4a2a1c); D.quad([[X - 0.325, 0.88, pz - 0.2], [X - 0.325, 0.88, pz + 0.2], [X - 0.325, 1.12, pz + 0.2], [X - 0.325, 1.12, pz - 0.2]], MARQUES.enduit, 0xffffff, 1.2); D.geo(cyl(0.19, 0.07, 20), 0x7a2430, mat(X - 0.98, 0.52, pz)); D.geo(cyl(0.03, 0.48, 8), 0x2a1712, mat(X - 0.98, 0.25, pz)); D.geo(cyl(0.18, 0.03, 16), 0x2a1712, mat(X - 0.98, 0.015, pz)); bloc(X - 0.62, x1, pz - 0.75, pz + 0.75, 1.25);
    // batterie dans la vitrine
    const [ba, bb] = K.baies.reduce((q, s) => (s[1] - s[0] > q[1] - q[0] ? s : q), K.baies[0] ?? [-2, 0]), bx = (ba + bb) / 2, F = (x, y, z, rx = 0) => mat(bx + x, y, -1.15 + z, 0, 0, rx), fut = (x, y, z, R, h, rx) => { D.geo(cyl(R, h, 26), 0x9a2a28, F(x, y, z, rx)); D.geo(cyl(R + 0.006, 0.02, 26), 0xd9dde0, F(x, y, z, rx).multiply(mat(0, h / 2, 0))); D.geo(cyl(R - 0.004, 0.004, 26), 0xf4f0e6, F(x, y, z, rx).multiply(mat(0, h / 2 + 0.011, 0))); };
    fut(0, 0.29, 0.1, 0.28, 0.38, Math.PI / 2); fut(-0.17, 0.78, 0.0, 0.14, 0.15, -0.35); fut(0.17, 0.78, 0.0, 0.15, 0.16, -0.35); fut(0.52, 0.42, -0.3, 0.2, 0.32, 0); fut(-0.5, 0.58, -0.32, 0.17, 0.12, 0); for (const [x, y, z, R] of [[-0.62, 1.12, 0.12, 0.23], [0.62, 1.18, 0.12, 0.25], [-0.86, 0.88, -0.28, 0.17]]) { D.geo(tour([[0, 0.018], [0.03, 0.016], [0.05, 0.006], [R, 0]], 26), 0xe0b84a, F(x, y, z, 0.2)); D.geo(tour([[R, -0.002], [0.05, 0.003], [0, 0.012]], 26), 0xa8842c, F(x, y, z, 0.2)); D.geo(cyl(0.01, y, 6), 0xb9bdc2, F(x, y / 2, z)); } bloc(bx - 0.95, bx + 0.9, -1.75, -0.6, 1.1);
    // établi du luthier : violons en construction, outils, pots de vernis
    comptoir(K, x0 + 1.3, x1 - 0.9, zc - 0.7, zc, 0.92, 0xc8a27a, 0x9a6a42, 'bois'); D.geo(forme(corps(0.78, false), 0.05, 0.004), 0xe8cf9a, new THREE.Matrix4().multiplyMatrices(mat(x0 + 2.1, 1.0, zc - 0.35, 0.4), mat(0, 0, 0, 0, 0, -Math.PI / 2))); for (let i = 0; i < 4; i++) D.geo(cyl(0.035, 0.09, 12), [0xb8662c, 0x5a2a16, 0xd8a058, 0x7a2a1c][i], mat(x0 + 2.75 + i * 0.1, 1.015, zc - 0.5)); D.boite(x0 + 2.7, x0 + 3.05, 0.97, 0.985, zc - 0.3, zc - 0.26, 0xb9bdc2); D.boite(x0 + 3.05, x0 + 3.17, 0.965, 0.995, zc - 0.295, zc - 0.265, 0x7a4a2a);
    for (let i = 0; i < 6; i++) { const x = x0 + 0.7 + i * 0.44; if (x > x1 - 1.6) break; guitare(mat(x, 1.75, Z + 0.09, 0, 0, 0, 0.62), [0xa8481f, 0x8a3a1c, 0xc98a4a, 0xd8a058, 0x6b2a14, 0xb8662c][i]); }
    K.cadre('aff_musique0', 'fond', x1 - 0.6, 1.85, 0.62, 0.93); K.cadre('aff_musique1', 'd', zc + 0.55, 1.85, 0.62, 0.93);
    K.vendeur((x0 + x1) / 2, zc - 1.1, Math.PI); K.parler((x0 + x1) / 2, zc + 0.5, 1.9);
    K.O.piano = { x: X - 0.98, z: pz }; K.O.mur = [x0 + 0.3, 1.3, -2.9];
    K.O.lieux.piano = [X - 0.2, 1.4, pz]; K.O.lieux.guitare = [x0 + 0.3, 1.75, -2.9];
    K.O.point(X - 0.5, 0.95, pz, 1.7, 'E — Jouer du piano', () => K.ctx.jouerInstrument?.('piano'), () => !!K.ctx.jouerInstrument);
    K.O.point(x0 + 0.35, 1.25, -2.9, 2.0, 'E — Prendre une guitare', () => { K.ctx.jouerInstrument?.('guitare'); K.dire('pris'); }, () => !!K.ctx.jouerInstrument);
  },
};

// la casquette du Wagdo, sur la tête de l'équipier
function casquette(g) {
  const tete = g.getObjectByName('Bip01_Head'); if (!tete) return;
  const m = new THREE.MeshLambertMaterial({ color: 0xa5282b, emissive: 0x4a1012 }), o = new THREE.Group(); m.defines = { NO_SNOW: '' };
  o.add(new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 10, 0, 7, 0, 1.45).scale(1, 0.82, 1.16), m)); const v = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.15), m); v.position.set(0, 0.018, 0.075); v.rotation.x = 0.12; o.add(v);
  g.updateWorldMatrix(true, true); const p = tete.getWorldPosition(new THREE.Vector3()); g.worldToLocal(p); o.rotation.y = Math.PI; o.position.set(p.x, p.y + 0.115, p.z - 0.012); o.name = 'casquette'; g.add(o); g.updateWorldMatrix(true, true); tete.attach(o);
}
/** ce qu'on mange : modèles bâtis à la main, couleurs de sommets */
export function repasWagdo(id, mats) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true }), g = new THREE.Group(); m.defines = { NO_SNOW: '' }; void mats;
  const add = (geo, teinte, x = 0, y = 0, z = 0) => { const q = geo.index ? geo.toNonIndexed() : geo, n = q.attributes.normal, c = new THREE.Color(teinte), a = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const l = 0.72 + 0.34 * n.getY(i) + 0.08 * n.getX(i); a[i * 3] = c.r * l; a[i * 3 + 1] = c.g * l; a[i * 3 + 2] = c.b * l; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); const o = new THREE.Mesh(q, m); o.position.set(x, y, z); g.add(o); return o; };
  const manger = new THREE.Group(); manger.name = 'manger'; const dans = (...a) => { const o = add(...a); manger.add(o); return o; };
  add(new THREE.BoxGeometry(0.42, 0.014, 0.3), 0x7a4a2c, 0, 0.007); add(new THREE.BoxGeometry(0.38, 0.003, 0.26), 0xf4ead0, 0, 0.016);
  if (id === 'grand') { dans(tour([[0, 0], [0.052, 0], [0.06, 0.012], [0.056, 0.02], [0, 0.02]], 24), 0xc98238, 0, 0.018); for (let e = 0; e < 2; e++) { const y = 0.038 + e * 0.032; dans(cyl(0.061, 0.013, 24), 0x4a2616, 0, y + 0.006); dans(new THREE.BoxGeometry(0.102, 0.003, 0.102).rotateY(0.5 + e), 0xffc93a, 0, y + 0.015); dans(cyl(0.063, 0.004, 9), 0x6fae3a, 0, y + 0.019); dans(cyl(0.05, 0.004, 20), 0xd23c2c, 0, y + 0.024); } dans(new THREE.SphereGeometry(0.061, 24, 10, 0, 7, 0, Math.PI / 2).scale(1, 0.72, 1), 0xd9953e, 0, 0.104); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.01 + 0.04 * Math.sqrt(i / 22); dans(new THREE.SphereGeometry(0.0022, 5, 4).scale(1.6, 0.8, 1), 0xfff0cc, Math.cos(a) * r, 0.105 + 0.0435 * Math.sqrt(Math.max(0, 1 - (r / 0.061) ** 2)), Math.sin(a) * r); } }
  if (id === 'nuggets') { add(new THREE.BoxGeometry(0.15, 0.03, 0.11), 0xc9302f, 0, 0.033); for (let i = 0; i < 6; i++) dans(new THREE.SphereGeometry(0.024, 12, 8).scale(1.45, 0.75, 0.95).rotateY(i), i % 2 ? 0xd9983e : 0xc27e2a, -0.045 + (i % 3) * 0.045, 0.058, i < 3 ? -0.022 : 0.024); }
  if (id === 'frites') { add(new THREE.CylinderGeometry(0.058, 0.042, 0.09, 4).rotateY(Math.PI / 4).scale(1, 1, 0.55), 0xc9302f, 0, 0.062); for (let i = 0; i < 22; i++) { const o = dans(new THREE.BoxGeometry(0.008, 0.1, 0.008), i % 3 ? 0xf2c94c : 0xe0ae30, -0.042 + (i % 11) * 0.0084, 0.1 + (i % 4) * 0.007, i < 11 ? -0.011 : 0.011); o.rotation.set((i % 5 - 2) * 0.06, i, (i % 11 - 5) * 0.035); } }
  if (id === 'shake') { dans(tour([[0, 0], [0.032, 0], [0.043, 0.13], [0, 0.13]], 22), 0xe8557a, 0, 0.018); dans(new THREE.SphereGeometry(0.043, 20, 8, 0, 7, 0, Math.PI / 2).scale(1, 0.7, 1), 0xfff4f0, 0, 0.148); dans(cyl(0.0045, 0.12, 8).rotateZ(0.16), 0xc9302f, 0.012, 0.2); for (let i = 0; i < 9; i++) dans(new THREE.SphereGeometry(0.0045, 6, 5), 0xc42058, Math.cos(i * 2.2) * 0.026, 0.171, Math.sin(i * 2.2) * 0.026); }
  g.add(manger); return g;
}
