// STAND DE TIR DE LA MONTÉE (24/12/2026, demande de Polo) : à la sortie de la grande épingle de la
// route du Mont Verdun, là où il y en a un vrai. On tire vers l'ouest, dans le talus : le terrain est
// mis à plat (`terrain`, orRelief.js) et la colline fait butte. Le stand lui-même est celui de
// Bellecour (range.js : mêmes distances, même classement), posé ici par `rotatedCtx`.
import * as THREE from 'three';

const X = -1775, Z = -312;
export const STAND = {
  terrain: { x: X, z: Z, ux: 1, uz: 0, hl: 21, hw: 15.5, talus: 9 },
  range: { x: X, width: 26, backZ: Z - 15, targetsZ: Z - 9, counterZ: Z + 13, z: Z + 7, rot: { yaw: Math.PI / 2, cx: X, cz: Z } },
  dedans: (x, z, m = 2) => Math.abs(x - X) < 21 + m && Math.abs(z - Z) < 15.5 + m,
};

// panneau au bord de la route, visible en sortie d'épingle
export function buildPanneauStand(ctx, H, bord) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6d4a2a'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#ead9b5'; g.lineWidth = 10; g.strokeRect(14, 14, 484, 228);
  g.fillStyle = '#f4e8cb'; g.textAlign = 'center'; g.font = '900 74px Georgia, serif'; g.fillText('STAND DE TIR', 256, 106, 450);
  g.font = '700 50px Georgia, serif'; g.fillText('🎯  ouvert à tous', 256, 190, 450);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const bois = new THREE.MeshLambertMaterial({ color: 0x5c4229 }), face = new THREE.MeshLambertMaterial({ map: t });
  const G = new THREE.Group(); G.name = 'panneau-stand';
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.07), [bois, bois, bois, bois, face, face]); m.position.y = 1.75; G.add(m);
  for (const s of [-0.85, 0.85]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.1), bois); p.position.set(s, 1.15, -0.02); G.add(p); }
  G.position.set(bord.x, H(bord.x, bord.z) - 0.05, bord.z); G.rotation.y = bord.yaw;
  G.traverse((o) => { o.castShadow = true; });
  ctx.scene.add(G);
}
