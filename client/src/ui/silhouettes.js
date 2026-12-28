import * as THREE from 'three';
import { buildWeaponModel } from '../player/weaponModels.js';

// SILHOUETTES DES ARMES (bouton d'armes, roue) : le vrai modèle, vu de profil et aplati en blanc dans un canvas 2D —
// aucun rendu WebGL, une fois par arme, gardées. Canon vers la gauche.
const cache = new Map(), W = 220, H = 110;
const PENCHE = { bazooka: 0, lance: 0 }, _a = new THREE.Vector3(), _m = new THREE.Matrix4();
export function silhouette(id) {
  if (cache.has(id)) return cache.get(id);
  const c = document.createElement('canvas'); c.width = W; c.height = H; cache.set(id, c);
  let g; try { g = buildWeaponModel(id); } catch { return c; }
  g.updateMatrixWorld(true);
  // une seule arme quand il y en a deux ; de travers, pour remplir la vignette
  const blanche = ['couteau', 'papillon', 'karambit', 'epee', 'dagues', 'marteau', 'baton', 'lance'].includes(id), incl = PENCHE[id] ?? (blanche ? 0.32 : 0.12), ca = Math.cos(incl), sa = Math.sin(incl);
  const pts = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const racine = id === 'dagues' ? g.children[0] : g.userData.sides?.[1] ?? g;
  _m.copy(racine.matrixWorld).invert();
  racine.traverse((o) => {
    const p = o.geometry?.attributes?.position; if (!p || o.material?.transparent) return;
    const ix = o.geometry.index, n = ix ? ix.count : p.count, M = (id === 'dagues' ? _m.clone().multiply(o.matrixWorld) : o.matrixWorld);
    for (let i = 0; i < n; i++) {
      _a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M);
      const u = _a.z, v = -_a.y, x = u * ca - v * sa, y = u * sa + v * ca;
      pts.push(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  });
  const k = Math.min((W - 14) / (x1 - x0), (H - 14) / (y1 - y0)), ox = (W - (x0 + x1) * k) / 2, oy = (H - (y0 + y1) * k) / 2, d = c.getContext('2d');
  d.fillStyle = d.strokeStyle = '#f4ede0'; d.lineWidth = 0.8; d.beginPath();
  for (let i = 0; i < pts.length; i += 6) {
    const ax = pts[i] * k + ox, ay = pts[i + 1] * k + oy, bx = pts[i + 2] * k + ox, by = pts[i + 3] * k + oy, cx = pts[i + 4] * k + ox, cy = pts[i + 5] * k + oy, s = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(s) < 0.02) continue;
    d.moveTo(ax, ay); if (s > 0) { d.lineTo(bx, by); d.lineTo(cx, cy); } else { d.lineTo(cx, cy); d.lineTo(bx, by); } d.closePath(); // (même sens : pas de trou)
  }
  d.fill('nonzero'); d.stroke();
  g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  return c;
}
/** la dessine dans un canevas affiché */
export function poserSilhouette(cv, id) {
  if (!cv || cv.dataset.arme === id) return; cv.dataset.arme = id; cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); if (id) g.drawImage(silhouette(id), 0, 0);
}
