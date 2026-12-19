// Décor commun des tunnels routiers (route des Alpes, sortie est de Lyon) :
// même gabarit, mêmes textures peintes, même pas des luminaires — on passe
// d'un monde à l'autre dans le tube sans voir de couture.
import * as THREE from 'three';

export const TUN_HW = 5.6, TUN_MUR = 3.4, TUN_CLE = 6.6; // demi-largeur, piédroit, clé de voûte
export const TUN_PAS = 12; // un luminaire tous les 12 m

let cache = null;
export function tunnelDecor(HALFW = 3.5) {
  if (cache) return cache;
  const NV = 10, prof = [[-TUN_HW, 0], [-TUN_HW, TUN_MUR]];
  for (let k = 1; k < NV; k++) { const a = Math.PI * (1 - k / NV); prof.push([Math.cos(a) * TUN_HW, TUN_MUR + Math.sin(a) * (TUN_CLE - TUN_MUR)]); }
  prof.push([TUN_HW, TUN_MUR], [TUN_HW, 0]);
  const perim = [0];
  for (let k = 1; k < prof.length; k++) perim.push(perim[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  const PT = perim.at(-1);
  // textures (peintes : l'intérieur ne dépend ni du soleil ni de l'heure)
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const vMur = TUN_MUR / PT;
  const texVoute = cv(512, 512, (g, w, h) => {
    // v = 0 au pied gauche → 1 au pied droit (canvas : y = (1 − v) h)
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#77746c'); grad.addColorStop(0.5, '#4d4c49'); grad.addColorStop(1, '#77746c');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + rnd() * 0.04})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2); }
    for (const [y0, y1] of [[h * (1 - vMur * 0.78), h], [0, h * vMur * 0.78]]) {
      // piédroits carrelés clairs, salis au ras du trottoir
      g.fillStyle = '#d4cfbd'; g.fillRect(0, y0, w, y1 - y0);
      g.strokeStyle = 'rgba(70,66,58,.35)'; g.lineWidth = 1;
      for (let x = 0; x <= w; x += w / 16) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
      for (let k = 1; k < 4; k++) { const y = y0 + ((y1 - y0) * k) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      const pied = y0 > h / 2 ? g.createLinearGradient(0, y1, 0, y1 - 26) : g.createLinearGradient(0, y0, 0, y0 + 26);
      pied.addColorStop(0, 'rgba(30,28,24,.75)'); pied.addColorStop(1, 'rgba(30,28,24,0)');
      g.fillStyle = pied; g.fillRect(0, y0, w, y1 - y0);
      // bande verte de jalonnement
      g.fillStyle = '#2f7d4f'; const yb = y0 > h / 2 ? y0 + 3 : y1 - 9; g.fillRect(0, yb, w, 6);
    }
    // joints de voussoirs
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2;
    for (const x of [2, w / 2]) { g.beginPath(); g.moveTo(x, h * vMur); g.lineTo(x, h * (1 - vMur)); g.stroke(); }
    // luminaires à la naissance de la voûte, des deux côtés, et leur halo
    for (const v of [vMur * 1.22, 1 - vMur * 1.22]) {
      const y = h * (1 - v), x = w / 2;
      const halo = g.createRadialGradient(x, y, 4, x, y, w * 0.42);
      halo.addColorStop(0, 'rgba(255,214,150,.6)'); halo.addColorStop(0.4, 'rgba(255,200,130,.18)'); halo.addColorStop(1, 'rgba(255,200,130,0)');
      g.fillStyle = halo; g.fillRect(0, y - w * 0.42, w, w * 0.84);
      g.fillStyle = '#2a2a2c'; g.fillRect(x - 62, y - 9, 124, 18);
      g.fillStyle = '#fff3d6'; g.fillRect(x - 56, y - 5, 112, 10);
    }
  });
  const texSol = cv(256, 256, (g, w, h) => {
    g.fillStyle = '#2a2b2e'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 1800; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '200,200,200'},${0.03 + rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    const tr = ((TUN_HW - HALFW) / (2 * TUN_HW)) * h; // trottoirs de service
    for (const y of [0, h - tr]) { g.fillStyle = '#5b5a58'; g.fillRect(0, y, w, tr); }
    g.fillStyle = '#8d8a84'; g.fillRect(0, tr - 3, w, 3); g.fillRect(0, h - tr, w, 3);
    for (const y of [tr + 6, h - tr - 6]) {
      const p = g.createRadialGradient(w / 2, y, 2, w / 2, y, w * 0.46);
      p.addColorStop(0, 'rgba(255,205,140,.34)'); p.addColorStop(1, 'rgba(255,205,140,0)');
      g.fillStyle = p; g.fillRect(0, 0, w, h);
    }
  });
  texSol.wrapT = THREE.ClampToEdgeWrapping;
  const mVoute = new THREE.MeshBasicMaterial({ map: texVoute, side: THREE.BackSide, fog: false }); // (sans brume : même teinte dans tous les mondes)
  const mSol = new THREE.MeshBasicMaterial({ map: texSol, side: THREE.DoubleSide, fog: false });
  const mBeton = new THREE.MeshLambertMaterial({ color: 0x9c9993, side: THREE.DoubleSide });
  const mNoir = new THREE.MeshBasicMaterial({ color: 0x050607, side: THREE.DoubleSide });
  return (cache = { prof, perim, PT, mVoute, mSol, mBeton, mNoir });
}
