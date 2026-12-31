// Modèles venus d'un fichier (voitures, avions) : lecteur chargé à la demande, une fois,
// et réparation des sommets que l'allègement a laissés sans normale.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { reessayer } from './reessai.js';

let chargeur = null;
const outil = () => (chargeur ??= Promise.resolve(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)));
const lire = (url) => reessayer(async () => (await outil()).loadAsync(url)); // (un fichier raté pendant une mise à jour est redemandé)

// quelques sommets du modèle allégé ont une normale ou une tangente NULLE :
// normalisée par la carte graphique, elle donne un pixel invalide que le bloom
// du palier Élevé étale en écran noir. On la refait d'après les triangles.
export function reparer(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.tangent, I = geo.index;
  const court = (a, i) => Math.hypot(a.getX(i), a.getY(i), a.getZ(i)) < 0.5;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), somme = new Map();
  for (let i = 0; i < N.count; i++) if (court(N, i)) somme.set(i, new THREE.Vector3());
  if (somme.size && I) {
    for (let t = 0; t < I.count; t += 3) {
      const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
      if (!v.some((i) => somme.has(i))) continue;
      a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); c.fromBufferAttribute(P, v[2]).sub(a);
      b.cross(c);
      for (const i of v) somme.get(i)?.add(b);
    }
  }
  for (const [i, n] of somme) { if (n.lengthSq() < 1e-16) n.set(0, 1, 0); n.normalize(); N.setXYZ(i, n.x, n.y, n.z); }
  if (T) for (let i = 0; i < T.count; i++) if (court(T, i)) {
    a.fromBufferAttribute(N, i); b.set(Math.abs(a.y) > 0.9 ? 1 : 0, Math.abs(a.y) > 0.9 ? 0 : 1, 0).cross(a).normalize();
    T.setXYZW(i, b.x, b.y, b.z, 1);
  }
}

/** fichier → scène du modèle (os compris) */
export async function chargerScene(url) {
  const g = await lire(url);
  g.scene.traverse((o) => { if (o.isMesh) reparer(o.geometry); });
  return g.scene;
}
/** fichier → { nom : maillage } */
export async function chargerGlb(url) {
  const g = await lire(url), m = {};
  g.scene.traverse((o) => { if (o.isMesh) { reparer(o.geometry); m[o.name] = o; } });
  return m;
}

/** géométrie en mètres d'un maillage du fichier : la compression range les positions en entiers, avec une échelle sur le nœud */
export function geometriePlate(o) {
  o.updateWorldMatrix(true, false); const g = new THREE.BufferGeometry(), s = o.geometry; g.setIndex(s.index);
  for (const k of ['position', 'normal', 'uv', 'tangent']) { const a = s.attributes[k]; if (!a) continue; const t = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) t[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(t, a.itemSize)); }
  return g.applyMatrix4(o.matrixWorld);
}
