// LE TÉLÉPHONE PLIABLE, EN MAIN (28/12/2026, idée de Polo : « un fold, le petit téléphone dans la main, qu'on puisse
// l'ouvrir en grand, le monter ou le descendre à plat devant nous »). Ici l'OBJET : deux moitiés sur charnière, les
// mains qui le tiennent, porté par la caméra. Son écran est du HTML (ui/telephone.js) : `calage()` donne la
// transformation CSS qui pose la page EXACTEMENT sur le verre, inclinaison comprise — texte net, vrais boutons, et rien à
// renvoyer à la carte graphique. On le place en PIXELS (centre, hauteur) : il s'installe entre les boutons tactiles.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withFill } from './arms.js';
import { viewmodelK } from './fov.js';
import { brasPose, suivreMains } from './mains.js';
import { detail } from '../render/detail.js';

export const TEL = { l: 0.088, h: 0.145, e: 0.0052, bord: 0.0034 }; // une moitié : largeur, hauteur, épaisseur, cadre (m)
export const PROPORTION = { ouvert: (2 * (TEL.l - TEL.bord)) / (TEL.h - 2 * TEL.bord), ferme: (TEL.l - 2 * TEL.bord) / (TEL.h - 2 * TEL.bord) };
const S = 3.5; // agrandi autant qu'éloigné : même image, loin du plan proche
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** transformation CSS (matrix3d) qui envoie le rectangle l × h (origine en haut à gauche) sur quatre points de l'écran */
export function matriceQuad(l, h, [a, b, c, d]) { // a haut-gauche, b haut-droite, c bas-droite, d bas-gauche
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dx3 = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], dy3 = a[1] - b[1] + c[1] - d[1];
  const D = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / D, i = (dx1 * dy3 - dx3 * dy1) / D;
  const m = [(b[0] - a[0] + g * b[0]) / l, (b[1] - a[1] + g * b[1]) / l, 0, g / l, (d[0] - a[0] + i * d[0]) / h, (d[1] - a[1] + i * d[1]) / h, 0, i / h, 0, 0, 1, 0, a[0], a[1], 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`;
}

export function creerPliable(camera) {
  const std = detail.level !== 'bas', G = new THREE.Group(); G.name = 'telephone'; G.scale.setScalar(S); G.visible = false; camera.add(G);
  const coque = std ? new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.75, roughness: 0.34 }) : new THREE.MeshLambertMaterial({ color: 0x3a3f48 });
  const dos = std ? new THREE.MeshStandardMaterial({ color: 0x31455c, metalness: 0.25, roughness: 0.4 }) : new THREE.MeshLambertMaterial({ color: 0x31455c });
  const verre = new THREE.MeshBasicMaterial({ color: 0x0b1118 }), noir = std ? new THREE.MeshStandardMaterial({ color: 0x07090c, metalness: 0.4, roughness: 0.15 }) : new THREE.MeshLambertMaterial({ color: 0x0a0c10 });
  const { l, h, e, bord } = TEL, boite = (w, hh, d, x, y, z, r) => new RoundedBoxGeometry(w, hh, d, 3, r).translate(x, y, z);
  const moitie = (signe) => { // signe +1 : la droite (celle qu'on tient), −1 : celle qui s'ouvre
    const g = new THREE.Group(), cx = (signe * l) / 2; g.add(new THREE.Mesh(boite(l, h, e, cx, 0, 0, 0.0025), coque));
    const plaque = (w, hh, x, z, mat, arr) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mat); m.position.set(x, 0, z); if (arr) m.rotation.y = Math.PI; g.add(m); return m; };
    plaque(l - bord, h - 2 * bord, signe * (l - bord) / 2, e / 2 + 0.0002, verre); // écran intérieur : il va jusqu'à la charnière
    if (signe > 0) {
      plaque(l - 0.004, h - 0.004, cx, -e / 2 - 0.0002, dos, true);
      const ilot = [boite(0.03, 0.062, 0.003, l - 0.022, h / 2 - 0.04, -e / 2 - 0.0012, 0.0014)]; g.add(new THREE.Mesh(mergeGeometries(ilot), coque));
      g.add(new THREE.Mesh(mergeGeometries([0, 1, 2].map((i) => new THREE.CylinderGeometry(0.0082, 0.0082, 0.0024, 24).rotateX(Math.PI / 2).translate(l - 0.022, h / 2 - 0.021 - i * 0.0195, -e / 2 - 0.0035))), noir));
    } else plaque(l - 2 * bord, h - 2 * bord, cx, -e / 2 - 0.0002, verre, true); // écran de couverture
    return g;
  };
  const droite = moitie(1), gauche = moitie(-1), pivot = new THREE.Group(); pivot.position.z = e / 2; gauche.position.z = -e / 2; pivot.add(gauche); G.add(droite, pivot);
  G.add(new THREE.Mesh(new THREE.CylinderGeometry(e * 0.62, e * 0.62, h - 0.004, 12).translate(0, 0, -e * 0.12), coque));
  // mains : paume derrière l'appareil, le pouce passe devant le bord
  const mains = {};
  function tenir(c) { // c : +1 main droite, −1 main gauche
    const g = new THREE.Group(), F = V(-c * 0.8, 0.6, 0).normalize(), z = F.clone().negate(), y = V(0, 0, -1), x = y.clone().cross(z); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const bordX = c * l, O = V(bordX, -0.03, -e / 2 - 0.017).addScaledVector(F, -0.052); g.position.copy(O); (c > 0 ? droite : gauche).add(g); mains[c] = g;
    const vers = V(c * 0.35, -0.8, 0.42).applyQuaternion(g.quaternion.clone().invert());
    suivreMains((scene) => { g.clear(); if (scene) { const b = brasPose(scene, c > 0, 'telephone', vers, withFill); g.add(b.groupe); b.groupe.traverse((o) => { o.castShadow = false; o.frustumCulled = false; }); } });
    return g;
  }
  tenir(1); tenir(-1); G.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });

  const P = { cx: 0, cy: 0, h: 100, pitch: 0, yaw: 0, roll: 0, ouv: 0 }, _c = V(0, 0, 0), _p = V(0, 0, 0); let te = 1, asp = 1;
  const lisse = (a, b, u) => { const t = Math.max(0, Math.min(1, (u - a) / (b - a))); return t * t * (3 - 2 * t); };
  function placer(q) {
    Object.assign(P, q); const W = innerWidth, H = innerHeight, o = P.ouv, a = lisse(0, 1, o) * Math.PI; asp = W / H; te = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1) / (viewmodelK() || 1);
    pivot.rotation.y = Math.PI - a; // 0 : à plat à gauche ; π : rabattue SUR la droite (l'écran de couverture vers nous)
    const z = -(TEL.h * S * H) / (2 * te * P.h); G.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
    _c.set((l / 2) * (1 - lisse(0, 1, o)), 0, 0).multiplyScalar(S).applyEuler(G.rotation);
    G.position.set(((P.cx / W) * 2 - 1) * asp * te * -z, (1 - (P.cy / H) * 2) * te * -z, z).sub(_c); mains[-1].visible = o > 0.72; G.updateMatrix();
  }
  const ecran = (x, y, z) => { _p.set(x, y, z).applyMatrix4(G.matrix); const w = -_p.z * te; return [(_p.x / (w * asp) + 1) * 0.5 * innerWidth, (1 - _p.y / w) * 0.5 * innerHeight]; };
  return {
    groupe: G, etat: P, placer,
    /** transformation CSS de la page posée sur le verre : écran intérieur (ouvert) ou de couverture */
    calage(pageL, pageH) {
      const y = h / 2 - bord, ouvert = P.ouv > 0.5, x0 = ouvert ? -(l - bord) : bord, x1 = ouvert ? l - bord : l - bord, z = ouvert ? e / 2 + 0.0004 : e * 1.5 + 0.0004;
      return matriceQuad(pageL, pageH, [ecran(x0, y, z), ecran(x1, y, z), ecran(x1, -y, z), ecran(x0, -y, z)]);
    },
    /** ce que l'appareil occupe à l'écran dans cette tenue (px) */
    mesurer(q) { const a = { ...P }; placer(q); const y = h / 2, C = [ecran(-l, y, 0), ecran(l, y, 0), ecran(l, -y, 0), ecran(-l, -y, 0)]; placer(a); return { haut: Math.min(...C.map((c) => c[1])), bas: Math.max(...C.map((c) => c[1])), g: Math.min(...C.map((c) => c[0])), d: Math.max(...C.map((c) => c[0])) }; },
    /** le verre s'éclaire quand la page n'est pas encore dessus */
    allumer(k) { verre.color.setRGB(0.003 + 0.004 * k, 0.005 + 0.012 * k, 0.008 + 0.024 * k); },
    get visible() { return G.visible; }, set visible(v) { G.visible = v; },
  };
}
