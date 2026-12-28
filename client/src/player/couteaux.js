import * as THREE from 'three';
import { PBR, roundedRect } from '../render/materials.js';
import { kit } from './weaponModels.js';

// COUTEAUX À JOUER (28/12/2026, Polo : « des couteaux papillons, des karambits ») : dessins originaux, même atelier
// que le reste (u vers la pointe, v la hauteur). Les gestes sont dans jeuCouteau.js.

/** Papillon : deux manches à joues ajourées, qui tournent chacun sur son axe. Ouvert au repos.
 *  `userData.papillon` = { lame, manche } : lame.rotation.x = 0 ouvert → π rangé contre le manche tenu ;
 *  manche.rotation.x = 0 → π rabattu sur la lame (l'autre manche est fixe : c'est celui que la main tient). */
export const PIVOT_U = 0.078, ECART = 0.0076; // axes : à cette distance du poing, écartés de ±ECART
export function buildPapillonModel() {
  const acier = PBR.steel(0xc9ced6), fil = PBR.steel(0xeef1f5), noir = PBR.gunmetal(0x23262b), laiton = PBR.steel(0xc79a45), joue = PBR.steel(0x2f6f86);
  // une joue : bandeau effilé vers le talon, trois fenêtres
  const contour = [[-0.062, -0.0074], [-0.056, -0.0092], [0.02, -0.0098], [0.07, -0.0088], [0.086, -0.0052], [0.086, 0.0052], [0.07, 0.0088], [0.02, 0.0098], [-0.056, 0.0092], [-0.062, 0.0074]];
  const fenetres = [[-0.044, -0.02], [-0.012, 0.012], [0.02, 0.048]].map(([a, b]) => roundedRect(a, -0.0044, b, 0.0044, 0.004));
  const manche = () => {
    const k = kit();
    for (const s of [-1, 1]) k.prof(contour, 0.0036, joue, s * 0.0052, { bevel: 0.0011, holes: fenetres });
    k.box(-0.06, -0.048, -0.0072, 0.0072, 0.0078, noir); // entretoise du talon
    for (const u of [-0.054, PIVOT_U]) k.place(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0158, 14), laiton, 0, 0, -u, 0, 0, Math.PI / 2);
    return k;
  };
  const g = manche().bake(); for (const m of g.children) m.position.y = ECART; // le manche tenu, au-dessus
  // lame : axe du dessus à l'origine de son groupe
  const kl = kit();
  kl.prof([[0.066, -0.0125], [0.094, -0.0125], [0.1, -0.0098], [0.176, -0.0106], [0.204, -0.0035], [0.215, 0.0062], [0.168, 0.0118], [0.1, 0.0118], [0.094, 0.0125], [0.066, 0.0125]], 0.0042, acier, 0, { bevel: 0.0016 });
  kl.prof([[0.104, -0.0112], [0.175, -0.0121], [0.206, -0.0043], [0.213, 0.004], [0.174, -0.0072], [0.104, -0.0066]], 0.0022, fil, 0, { bevel: 0.0008 }); // fil poli
  kl.box(0.11, 0.155, 0.0042, 0.0064, 0.0047, noir); // gouttière
  const lame = kl.bake(); for (const m of lame.children) m.position.set(0, -ECART, PIVOT_U);
  const L = new THREE.Group(); L.position.set(0, ECART, -PIVOT_U); L.add(lame);
  const km = manche(); km.box(-0.076, -0.06, -0.0028, 0.0028, 0.005, laiton); // loquet
  const b = km.bake(), M = new THREE.Group(); for (const m of b.children) m.position.z = PIVOT_U;
  M.position.y = -2 * ECART; M.add(b); L.add(M); g.add(L);
  g.userData.papillon = { lame: L, manche: M };
  return g;
}

/** Karambit : griffe courbe, manche à creux pour les doigts, anneau pour l'index. Tenu lame vers le petit doigt. */
export const ANNEAU = [0, 0.0235, 0.0425]; // centre de l'anneau (repère du modèle)
export function buildKarambitModel() {
  const k = kit(), acier = PBR.steel(0xaeb6c0), fil = PBR.steel(0xf0f2f6), noir = PBR.gunmetal(0x1d1f23), gaine = PBR.polymer(0x7a2f22), laiton = PBR.steel(0xc79a45);
  k.prof([[0.046, -0.0155], [0.082, -0.0185], [0.114, -0.0105], [0.14, 0.012], [0.155, 0.043], [0.158, 0.078], [0.142, 0.053], [0.122, 0.033], [0.096, 0.019], [0.07, 0.0135], [0.046, 0.0135]], 0.0058, acier, 0, { bevel: 0.002 });
  k.prof([[0.07, 0.0142], [0.096, 0.0197], [0.122, 0.0337], [0.142, 0.0537], [0.156, 0.075], [0.146, 0.046], [0.127, 0.0255], [0.1, 0.0125], [0.07, 0.0078]], 0.0026, fil, 0, { bevel: 0.0009 }); // tranchant intérieur
  for (const [u, v] of [[0.079, -0.006], [0.096, -0.002], [0.111, 0.0065]]) k.place(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0066, 14), noir, 0, v, -u, 0, 0, Math.PI / 2);
  // manche : plate-semelle noire, plaquettes à trois creux
  const dos = [[0.056, -0.0165], [0.02, -0.0165], [-0.014, -0.0115], [-0.036, 0.002]], creux = [[-0.03, 0.021], [-0.02, 0.0125], [-0.008, 0.0165], [0.004, 0.0115], [0.016, 0.0155], [0.028, 0.0112], [0.04, 0.0155], [0.056, 0.0145]];
  k.prof([...dos, ...creux], 0.0066, noir, 0, { bevel: 0.0014 });
  for (const s of [-1, 1]) k.prof([...dos, ...creux].map(([u, v]) => [u * 0.94 + 0.001, v * 0.88]), 0.0074, gaine, s * 0.0066, { bevel: 0.003, segments: 4 });
  for (const [u, v] of [[0.044, -0.001], [-0.004, 0.001]]) k.place(new THREE.CylinderGeometry(0.0032, 0.0032, 0.0214, 12), laiton, 0, v, -u, 0, 0, Math.PI / 2);
  k.place(new THREE.TorusGeometry(0.0152, 0.0036, 12, 36), noir, 0, ANNEAU[1], ANNEAU[2], 0, Math.PI / 2, 0);
  return k.bake();
}
