import * as THREE from 'three';
import { ANNEAU } from './couteaux.js';

// JOUER AVEC SON COUTEAU (28/12/2026, Polo : « un mec qui joue avec son couteau, qu'il le fasse tourner sur ses
// doigts… ça aide à maintenir un peu de distraction pendant les déplacements »). Les mains libres, au bout de
// quelques secondes, un TOUR est tiré au sort ; la moindre action le coupe (0,09 s).
//
// Un tour = une fonction du temps u (0 → 1) qui remplit une POSE :
//   p, r   poignet : déplacement (m) et rotation (rad) du pivot de la lame, main comprise
//   main   [geste, dose] : de la prise vers 'ouverte' ou 'index' (mains.js)
//   index  dose : la lame quitte la paume et tourne autour de l'index ; phi = angle
//   vol    dose : elle est en l'air ; h = hauteur (m), phi = angle
//   retour prise inversée : angle du manche autour de la paume, fait en l'air (h)
//   theta, psi  papillon : lame et second manche (couteaux.js)
const TAU = Math.PI * 2;
const borne = (x) => Math.max(0, Math.min(1, x));
const rampe = (a, b, u) => { const k = borne((u - a) / (b - a)); return k * k * (3 - 2 * k); };
const fenetre = (a, b, c, d, u) => rampe(a, b, u) * (1 - rampe(c, d, u)); // monte de a à b, redescend de c à d
const elan = (a, b, u) => { const k = borne((u - a) / (b - a)); return k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2; }; // part et s'arrête en douceur
const rebond = (a, b, u, f = 0.05) => { const k = (u - a) / (b - a); return k <= 0 ? 0 : k < 1 ? k * k * (1.6 - 0.6 * k) : 1 - f * Math.exp(-(k - 1) * 5) * Math.abs(Math.sin((k - 1) * 9)); }; // le métal claque et rebondit

const lancer = (tours, haut = 0.26) => (u, P) => {
  const a = 0.26, b = 0.74, t = borne((u - a) / (b - a));
  P.p[1] = -0.05 * fenetre(0.06, 0.2, 0.22, 0.32, u) + 0.05 * fenetre(0.22, 0.32, 0.36, 0.6, u) - 0.045 * fenetre(0.7, 0.78, 0.8, 0.97, u);
  P.r[0] = 0.3 * fenetre(0.02, 0.2, 0.8, 1, u) - 0.25 * fenetre(0.08, 0.2, 0.22, 0.34, u); P.r[2] = -0.35 * fenetre(0.02, 0.2, 0.8, 1, u);
  P.main = ['ouverte', fenetre(0.23, 0.31, 0.68, 0.76, u)];
  P.vol = u > a && u < b ? 1 : 0; P.h = haut * 4 * t * (1 - t); P.phi = -TAU * tours * t;
};
/** papillon : une ouverture ou une fermeture en claquant du poignet ; sens 1 = ferme, −1 = ouvre */
const claque = (a, d, sens, u, P) => {
  const t = (u - a) / d; if (t < 0) return;
  if (sens > 0) { P.psi = Math.PI * rebond(0.02, 0.52, t); P.theta = Math.PI * rebond(0.4, 0.98, t); }
  else { P.theta = Math.PI * (1 - rebond(0.02, 0.6, t)); P.psi = Math.PI * (1 - rebond(0.48, 0.98, t)); }
};
const poignet = (P, u, f = 1) => { const e = fenetre(0, 0.12, 0.86, 1, u); P.r[0] += 0.42 * e; P.r[1] += 0.75 * e; P.r[2] += (0.25 + 0.3 * Math.sin(u * TAU * f)) * e; P.r[0] += 0.28 * Math.sin(u * TAU * f + 0.6) * e; P.p[1] += 0.03 * e; P.main = ['ouverte', 0.42 * e]; };

export const TOURS = {
  couteau: {
    index: { d: 1.9, sons: [0.2, 0.36, 0.52, 0.68], f(u, P) { const e = fenetre(0, 0.17, 0.83, 1, u); P.r[0] = 1.3 * e; P.r[1] = 0.12 * e; P.p[0] = -0.03 * e; P.p[1] = 0.03 * e + 0.008 * Math.sin(u * TAU * 3) * e; P.main = ['index', fenetre(0.07, 0.19, 0.8, 0.92, u)]; P.index = fenetre(0.1, 0.22, 0.78, 0.9, u); P.phi = -TAU * 3 * elan(0.14, 0.88, u); } },
    lance: { d: 1.35, sons: [0.28, 0.5], f: lancer(2) },
    inverse: { d: 2.1, sons: [0.14, 0.72], f(u, P) { const e = fenetre(0, 0.2, 0.8, 1, u); P.r[0] = 0.7 * e; P.r[2] = -0.5 * e; P.p[1] = 0.03 * e; P.main = ['ouverte', fenetre(0.12, 0.17, 0.32, 0.38, u) + fenetre(0.62, 0.67, 0.82, 0.88, u)]; const a = borne((u - 0.15) / 0.23), b = borne((u - 0.65) / 0.23); P.h = 0.21 * 4 * (a * (1 - a) + b * (1 - b)); P.retour = Math.PI * (elan(0.17, 0.36, u) - elan(0.67, 0.86, u)); P.p[1] -= 0.04 * (fenetre(0.07, 0.13, 0.14, 0.2, u) + fenetre(0.35, 0.39, 0.4, 0.47, u) + fenetre(0.57, 0.63, 0.64, 0.7, u) + fenetre(0.85, 0.89, 0.9, 0.97, u)); } },
  },
  papillon: {
    ouvre: { d: 0.75, hors: true, sons: [0.3, 0.72], f(u, P) { poignet(P, u, 0.8); claque(0.05, 0.75, -1, u, P); if (u < 0.05) P.psi = P.theta = Math.PI; } },
    flip: { d: 1.7, sons: [0.18, 0.4, 0.6, 0.84], f(u, P) { poignet(P, u, 2); if (u < 0.5) claque(0.1, 0.34, 1, u, P); else claque(0.52, 0.34, -1, u, P); } },
    double: { d: 2.5, sons: [0.14, 0.28, 0.42, 0.56, 0.7, 0.86], f(u, P) { poignet(P, u, 3); if (u < 0.3) P.psi = Math.PI * (rebond(0.08, 0.17, u) - rebond(0.19, 0.28, u)); else if (u < 0.45) claque(0.31, 0.17, 1, u, P); else if (u < 0.63) claque(0.49, 0.15, -1, u, P); else if (u < 0.78) claque(0.65, 0.12, 1, u, P); else claque(0.78, 0.14, -1, u, P); } },
    index: { d: 1.8, sons: [0.2, 0.4, 0.6, 0.84], f(u, P) { TOURS.couteau.index.f(u, P); P.phi *= 2 / 3; claque(0.24, 0.24, 1, u, P); if (u > 0.5) claque(0.54, 0.26, -1, u, P); } },
    lance: { d: 1.3, sons: [0.28, 0.5], f: lancer(2, 0.22) },
  },
  karambit: {
    tour: { d: 0.95, sons: [0.3], f(u, P) { P.r[0] = -0.55 * fenetre(0, 0.25, 0.72, 1, u); P.p[1] = 0.02 * fenetre(0, 0.25, 0.72, 1, u); P.main = ['index', fenetre(0.06, 0.24, 0.7, 0.9, u)]; P.index = fenetre(0.08, 0.26, 0.72, 0.94, u); P.phi = -TAU * elan(0.12, 0.9, u); } },
    helice: { d: 2.2, sons: [0.16, 0.3, 0.44, 0.58, 0.72], f(u, P) { const e = fenetre(0, 0.16, 0.86, 1, u); P.r[0] = -0.78 * e; P.r[1] = -0.25 * e; P.p[0] = -0.04 * e; P.p[1] = (0.035 + 0.012 * Math.sin(u * TAU * 2.5)) * e; P.main = ['index', fenetre(0.03, 0.13, 0.84, 0.95, u)]; P.index = fenetre(0.04, 0.14, 0.84, 0.96, u); P.phi = -TAU * 5 * elan(0.05, 0.94, u); } },
    allerRetour: { d: 2.0, sons: [0.2, 0.4, 0.62, 0.8], f(u, P) { const e = fenetre(0, 0.16, 0.84, 1, u); P.r[0] = (-0.6 + 0.2 * Math.sin(u * TAU)) * e; P.r[1] = 0.22 * Math.sin(u * TAU) * e; P.p[1] = 0.03 * e; P.main = ['index', fenetre(0.04, 0.15, 0.82, 0.95, u)]; P.index = fenetre(0.05, 0.16, 0.82, 0.96, u); P.phi = -TAU * 2.25 * (elan(0.07, 0.5, u) - elan(0.52, 0.93, u)); } },
  },
};
export const JOUABLES = new Set(Object.keys(TOURS));
/** pose d'un tour à l'instant u (PUR) */
export function poseTour(id, nom, u) {
  const P = { p: [0, 0, 0], r: [0, 0, 0], main: null, index: 0, vol: 0, h: 0, phi: 0, retour: 0, theta: 0, psi: 0 };
  TOURS[id]?.[nom]?.f(borne(u), P); return P;
}

// où la lame tourne sur l'index, dans le repère du modèle ; le manche ROULE sur le doigt (écart), l'anneau l'enfile
export const CENTRE = { couteau: [0, -0.027 - 0.019, -0.066], papillon: [0, -0.02, -0.066], karambit: ANNEAU };

// La pose sur laquelle les tours sont écrits : la lame droit devant (karambit : tournée vers l'intérieur). Au repos la lame est
// dressée (REPOS, melee.js) : un tour sur l'index l'amène à son socle et l'y rend ; les autres (lancer, claquements) partent de
// la lame dressée, sinon le poignet se casse.
const SOCLE = { karambit: [-0.12, 0.42, 0.12] };
export const versSocle = (id, nom, u) => (id === 'karambit' || nom === 'index' ? fenetre(0, 0.15, 0.85, 1, u) : 0);
export function socle(id, out) { const s = SOCLE[id] ?? [0, 0, 0]; for (let j = 0; j < 3; j++) out[j] = s[j]; return out; }

export function createJeu({ son } = {}) {
  let cur = null, u = 0, K = 0, repos = 0, attente = 2.6, id = null, dernier = '', P = null, coupe = false, prec = 0, n = 0;
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
  const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Vector3(), _pos = new THREE.Vector3(), _x = new THREE.Vector3();
  const etat = { prise: null, apres }, _so = [0, 0, 0];
  function rester(L) { // la lame telle qu'elle a été rangée dans son pivot (melee.js)
    L.userData.home ??= { p: L.position.clone(), q: L.quaternion.clone() }; return L.userData.home;
  }
  function start(nom, pose = id) { if (!TOURS[pose]?.[nom]) return false; id = pose; cur = nom; n++; u = prec = 0; coupe = false; K = 1; return true; }
  function tirer() { const l = Object.keys(TOURS[id]).filter((n) => !TOURS[id][n].hors && n !== dernier); dernier = l[Math.floor(Math.random() * l.length)]; return start(dernier); }
  /** à chaque image, après la pose de melee.js. `calme` : rien d'autre en cours ; `prise` : GRIPS[id].r */
  function update(dt, arme, pv, prise, calme) {
    if (arme !== id) { finir(); id = arme; repos = 0; attente = 2.6; }
    if (!JOUABLES.has(id) || !pv) { etat.prise = null; return null; }
    if (globalThis.__jeu) { if (cur !== globalThis.__jeu[0]) start(globalThis.__jeu[0]); u = globalThis.__jeu[1]; K = 1; calme = true; } // (banc : tour figé)
    else if (cur) {
      if (!calme) coupe = true;
      if (coupe) K = Math.max(0, K - dt / 0.09);
      prec = u; u += dt / TOURS[id][cur].d;
      if (!coupe) for (const t of TOURS[id][cur].sons ?? []) if (prec < t && u >= t) son?.(id, cur);
      if (K <= 0 || u >= 1) { finir(); repos = 0; attente = 1.4 + Math.random() * 2.8; }
    } else if (calme) { repos += dt; if (repos > attente) tirer(); }
    else { repos = 0; attente = 2.6; }
    const L = pv.userData.lame, H = rester(L);
    L.position.copy(H.p); L.quaternion.copy(H.q);
    if (!cur) { plier(L, 0, 0); P = null; etat.prise = null; return null; }
    P = poseTour(id, cur, u);
    plier(L, P.theta * K, P.psi * K);
    pv.quaternion.slerp(_q.setFromEuler(_e.set(...socle(id, _so), 'YXZ')), versSocle(id, cur, u) * K);
    pv.position.x += P.p[0] * K; pv.position.y += P.p[1] * K; pv.position.z += P.p[2] * K;
    pv.quaternion.multiply(_q.setFromEuler(_e.set(P.r[0] * K, P.r[1] * K, P.r[2] * K, 'YXZ')));
    const { sabre, ...t } = prise.tient, k = P.main ? P.main[1] * K : 0;
    etat.prise = { ...prise, tient: { ...t, fixe: true, doigts: k > 0.01 ? `${t.pose}>${P.main[0]}@${k.toFixed(2)}` : t.pose } };
    return etat;
  }
  function plier(L, theta, psi) { const b = L.userData.papillon; if (b) { b.lame.rotation.x = theta; b.manche.rotation.x = psi; } }
  function finir() { cur = null; K = 0; P = null; coupe = false; etat.prise = null; }

  // La main est posée : la lame suit ses doigts. Repère du pivot.
  function apres(pv, bras) {
    if (!P) return;
    const L = pv.userData.lame, H = L.userData.home;
    pv.updateWorldMatrix(true, false); _inv.copy(pv.matrixWorld).invert();
    if (P.retour) { // la prise s'inverse EN L'AIR, main ouverte (31/12/2026, Polo : « le manche traverse complètement la main ») : lancé d'un demi-tour, rattrapé pointe vers soi
      _q.setFromAxisAngle(_d.set(1, 0, 0), P.retour * K); L.position.applyQuaternion(_q); L.quaternion.premultiply(_q);
      _q2.copy(pv.getWorldQuaternion(_q2)).invert(); _y.set(0, P.h, 0).applyQuaternion(_q2); L.position.addScaledVector(_y, K);
    }
    if (P.vol) { // en l'air : elle tourne autour de son milieu, au-dessus de la main
      _q.setFromAxisAngle(_x.set(1, 0, 0), P.phi); _c.set(0, 0, -0.075); L.position.sub(_c).applyQuaternion(_q).add(_c); L.quaternion.premultiply(_q);
      _q2.copy(pv.getWorldQuaternion(_q2)).invert(); _y.set(0, P.h, 0).applyQuaternion(_q2); L.position.addScaledVector(_y, K);
    }
    if (P.index > 0) {
      const D = bras.rig?.doigts[1], k = P.index * K;
      if (D) { D[2].updateWorldMatrix(true, false); _p.setFromMatrixPosition(D[1].matrixWorld); _z.setFromMatrixPosition(D[2].matrixWorld); }
      else { bras.hand.updateWorldMatrix(true, false); _p.set(-0.0285, -0.006, -0.44).applyMatrix4(bras.hand.matrixWorld); _z.set(-0.0285, -0.014, -0.466).applyMatrix4(bras.hand.matrixWorld); }
      _p.applyMatrix4(_inv); _z.applyMatrix4(_inv); _d.subVectors(_z, _p).normalize(); _p.lerp(_z, 0.55); // au milieu de la deuxième phalange
      _u.set(0, 0, -1); _u.addScaledVector(_d, -_u.dot(_d)).normalize().applyAxisAngle(_d, P.phi); // vers où pointe la lame
      _y.crossVectors(_u, _d);
      _q.setFromRotationMatrix(_m.makeBasis(_x.copy(_d).negate(), _y, _z.copy(_u).negate()));
      _pos.fromArray(CENTRE[id]).applyQuaternion(_q).negate().add(_p);
      _q.multiply(H.q); L.position.lerp(_pos, k); L.quaternion.slerp(_q, k);
    }
  }
  return { update, start, tirer, get actif() { return Boolean(cur); }, get tour() { return cur; }, get numero() { return n; } };
}
