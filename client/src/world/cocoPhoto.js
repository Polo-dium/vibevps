// PHOTO D'UN PERSONNAGE pour coco.png (22/12/2026) : le vrai avatar, pris de
// face, détouré à la va-vite — avec le faux damier de transparence. Remplace la
// silhouette dessinée à la main. Sert à l'ami vu par le porteur et au Gardien.
import * as THREE from 'three';
import { toile, ecrire } from './cocoDecor.js';

const LW = 384, LH = 768;
export function photographier(renderer, groupe, nom, { damier = true, legende = true } = {}) {
  const rt = new THREE.WebGLRenderTarget(LW, LH, { samples: 4 });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.5, 0.5, 1.98, -0.02, 0.1, 10);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a4, 2.1)); const s = new THREE.DirectionalLight(0xffffff, 1.7); s.position.set(-1, 2, -3); sc.add(s);
  // la lueur des joueurs (nuit, équipe) les blanchissait sur la photo
  const lueurs = []; groupe.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (m.emissive && !m.emissiveMap && m.emissive.getHex()) { lueurs.push([m, m.emissive.clone()]); m.emissive.setScalar(0); } });
  const parent = groupe.parent, p = groupe.position.clone(), q = groupe.quaternion.clone(), e = groupe.scale.clone(), vus = [];
  groupe.traverse((o) => { if (!o.visible && (o.isMesh || o.children.length)) { vus.push(o); } });
  const modele = vus.filter((o) => o.parent === groupe); modele.forEach((o) => { o.visible = true; });
  sc.add(groupe); groupe.position.set(0, 0, 0); groupe.quaternion.identity(); groupe.scale.set(1, 1, 1);
  cam.position.set(0, 0, -4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); groupe.updateMatrixWorld(true);
  const av = { rt: renderer.getRenderTarget(), tm: renderer.toneMapping, c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), om: renderer.shadowMap.autoUpdate, ac: renderer.autoClear };
  const px = new Uint8Array(LW * LH * 4);
  try {
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, LW, LH, px);
  } finally {
    renderer.setRenderTarget(av.rt); renderer.toneMapping = av.tm; renderer.setClearColor(av.c, av.a); renderer.shadowMap.autoUpdate = av.om; renderer.autoClear = av.ac;
    for (const [m, c] of lueurs) m.emissive.copy(c);
    groupe.position.copy(p); groupe.quaternion.copy(q); groupe.scale.copy(e); parent?.add(groupe); modele.forEach((o) => { o.visible = false; });
    groupe.updateMatrixWorld(true); rt.dispose();
  }
  // linéaire → sRVB, lignes retournées
  const lut = Uint8Array.from({ length: 256 }, (_, i) => 255 * (i < 1 ? 0 : 1.055 * (i / 255) ** (1 / 2.4) - 0.055));
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; const g2 = cv.getContext('2d'), im = g2.createImageData(LW, LH);
  let n = 0;
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) { const a = ((LH - 1 - y) * LW + x) * 4, b = (y * LW + x) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = lut[px[a + k]]; im.data[b + 3] = px[a + 3]; if (px[a + 3] > 128) n++; }
  g2.putImageData(im, 0, 0);
  const t = toile(LW, LH, (g, w, h) => {
    if (damier) for (let i = 0; i < 16; i++) for (let j = 0; j < 32; j++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#c9c9c9'; g.fillRect(i * 24, j * 24, 24, 24); }
    // liseré blanc de découpage aux ciseaux
    const o = document.createElement('canvas'); o.width = w; o.height = h; const go = o.getContext('2d'); go.drawImage(cv, 0, 0); go.globalCompositeOperation = 'source-in'; go.fillStyle = '#fff'; go.fillRect(0, 0, w, h);
    for (let k = 0; k < 16; k++) g.drawImage(o, Math.cos(k * 0.3927) * 9, Math.sin(k * 0.3927) * 9);
    g.drawImage(cv, 0, 0);
    if (legende) { g.save(); g.translate(192, 380); g.rotate(-0.5); g.fillStyle = 'rgba(255,255,255,0.5)'; g.textAlign = 'center'; for (const y of [-230, 0, 230]) ecrire(g, 'APERÇU — NON ACHETÉ', 0, y, 420, 40); g.restore();
      g.fillStyle = '#1f2937'; g.fillRect(0, h - 58, w, 58); g.fillStyle = '#fff'; g.textAlign = 'center'; ecrire(g, `${nom}.png`, w / 2, h - 18, w - 30, 36); }
  });
  t.userData = { pixels: n }; // (banc : la photo n'est pas vide)
  return t;
}
