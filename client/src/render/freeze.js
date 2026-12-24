import * as THREE from 'three';

// Matrices figées pour le décor immobile. Par défaut three.js recompose la
// matrice locale ET remultiplie la matrice monde de CHAQUE objet à chaque
// frame (~4 400 objets ici : ~1,4 ms sur PC, plusieurs ms sur mobile),
// alors que presque tout est immobile. On passe matrixAutoUpdate à false et
// on surveille position / quaternion / échelle (10 nombres par objet,
// comparés à chaque frame) : un objet qui bouge (PNJ, os d'un personnage,
// porte, cabine…) voit sa matrice recalculée dans la même frame, avant le
// rendu. Les objets ajoutés après le démarrage gardent la mise à jour auto.

//
// PARCOURS ÉLAGUÉ (21/12/2026) : figer les matrices ne suffisait plus. À chaque
// rendu three.js redescend TOUT l'arbre (17 000 objets, os compris) pour demander
// à chacun s'il a bougé, et recalculait les os d'avatars masqués : 40 % du temps
// processeur d'une image (tools/banc-cpu.mjs), sur la tablette de Polo la
// différence entre 60 et 30 images/s. `scene.updateMatrixWorld` ne visite plus que
// les objets figés qui ont bougé et ceux ajoutés après le démarrage.

// vrai pendant la mise à jour d'avant rendu (avatars.js y saute les squelettes masqués)
export const passe = { rendu: false };

export function createFreezer(scene) {
  const objs = [], figes = new WeakSet(), libres = new Set();
  let bouges = [];
  // la scène AUSSI : sinon sa propre mise à jour force celle de tout
  // l'arbre. Pas la caméra ni ce qu'elle porte (armes, bras : leur position
  // sert dans la frame même, ex. bouche du canon).
  (function walk(o) {
    if (o.isCamera) { libres.add(o); return; }
    if (o.matrixAutoUpdate) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
      objs.push(o);
      figes.add(o);
    } else if (o !== scene) libres.add(o); // matrice posée à la main : parcours normal
    for (const c of o.children) walk(c);
  })(scene);
  const n = objs.length;
  const snap = new Float32Array(n * 10);
  const save = (i, o) => {
    const k = i * 10, p = o.position, q = o.quaternion, s = o.scale;
    snap[k] = p.x; snap[k + 1] = p.y; snap[k + 2] = p.z;
    snap[k + 3] = q.x; snap[k + 4] = q.y; snap[k + 5] = q.z; snap[k + 6] = q.w;
    snap[k + 7] = s.x; snap[k + 8] = s.y; snap[k + 9] = s.z;
  };
  for (let i = 0; i < n; i++) save(i, objs[i]);
  // Comparaison en float32 (comme le cliché) : pas de faux « a bougé »
  const f = Math.fround;

  // Ce qui n'a JAMAIS bougé (murs, rues, mobilier : l'immense majorité) n'est
  // comparé qu'une image sur 4 ; au premier mouvement, l'objet passe dans la liste
  // suivie à chaque image et n'en sort plus.
  const suivis = [], dort = new Uint8Array(n).fill(1);
  let tour = 0;
  function update() {
    tour = (tour + 1) & 3;
    for (let j = 0; j < suivis.length; j++) verifier(suivis[j]);
    for (let i = tour; i < n; i += 4) if (dort[i] && verifier(i)) { dort[i] = 0; suivis.push(i); }
  }
  function verifier(i) {
    {
      const o = objs[i], k = i * 10, p = o.position, q = o.quaternion, s = o.scale;
      if (snap[k] !== f(p.x) || snap[k + 1] !== f(p.y) || snap[k + 2] !== f(p.z) ||
        snap[k + 3] !== f(q.x) || snap[k + 4] !== f(q.y) || snap[k + 5] !== f(q.z) || snap[k + 6] !== f(q.w) ||
        snap[k + 7] !== f(s.x) || snap[k + 8] !== f(s.y) || snap[k + 9] !== f(s.z)) {
        o.updateMatrix(); // → matrixWorldNeedsUpdate : la matrice monde suit
        save(i, o);
        bouges.push(o);
        return true;
      }
    }
    return false;
  }

  scene.updateMatrixWorld(true); // une fois en entier, puis seulement ce qui bouge
  const base = THREE.Object3D.prototype, entier = base.updateMatrixWorld;
  scene.updateMatrixWorld = function (force) {
    if (force) { entier.call(this, true); return; }
    passe.rendu = true;
    // un enfant déjà mis à jour avec son parent n'a plus son drapeau
    for (const o of bouges) if (o.matrixWorldNeedsUpdate) o.updateMatrixWorld();
    bouges = [];
    for (const o of libres) o.updateMatrixWorld();
    passe.rendu = false;
  };
  // objets ajoutés ou retirés ensuite sous un objet figé (`attach` compris : three y
  // range l'enfant sans passer par `add`, il gardait sa place à l'écran pour toujours)
  const add = base.add, remove = base.remove, attach = base.attach;
  figes.add(scene);
  const adopter = (parent, o) => {
    if (figes.has(o)) { o.matrixWorldNeedsUpdate = true; bouges.push(o); } else if (figes.has(parent)) libres.add(o);
  };
  base.add = function (...l) {
    const r = add.apply(this, l);
    for (const o of l) if (o?.isObject3D) adopter(this, o);
    return r;
  };
  base.attach = function (o) {
    const r = attach.call(this, o);
    adopter(this, o);
    return r;
  };
  base.remove = function (...l) {
    for (const o of l) libres.delete(o);
    return remove.apply(this, l);
  };
  return { update, count: n };
}
