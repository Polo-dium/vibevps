// VIGNETTES DU CARNET DES CRISTAUX (24/12/2026) : les vrais objets du jeu, photographiés
// une fois à l'ouverture du carnet (ui/cristaux.js), fond transparent. Aucun fichier.
import * as THREE from 'three';
import { bellePiece, matiereCristal } from './cristalModele.js';
import { pourEtal } from './bijoux.js';

const T = 224;
let faites = null;
/** { mineraux: [4 adresses], pieces: [5 adresses] } */
export function vignettes(renderer) {
  if (faites) return faites;
  const rt = new THREE.WebGLRenderTarget(T, T, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
  const s = new THREE.DirectionalLight(0xfff2dc, 2.4), bleu = new THREE.DirectionalLight(0x9fc4ff, 1.1);
  s.position.set(1.4, 2, 2.4); bleu.position.set(-2, 0.4, 1); sc.add(new THREE.HemisphereLight(0xdfeaff, 0x55504a, 1.4), s, bleu);
  const px = new Uint8Array(T * T * 4), lut = Uint8Array.from({ length: 256 }, (_, i) => 255 * (i < 1 ? 0 : 1.055 * (i / 255) ** (1 / 2.4) - 0.055));
  const av = { rt: renderer.getRenderTarget(), tm: renderer.toneMapping, c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), om: renderer.shadowMap.autoUpdate, ac: renderer.autoClear };
  const photo = (mailles, tourne = [0, 0], marge = 1.12) => {
    const g = new THREE.Group(); for (const [geo, mat] of mailles) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m); }
    g.rotation.set(tourne[0], tourne[1], 0, 'XYZ'); sc.add(g); g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g, true), c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3());
    const r = Math.max(d.x, d.y) * 0.5 * marge, z = r / Math.tan((14 * Math.PI) / 180);
    cam.position.set(c.x, c.y, b.max.z + z); cam.near = z * 0.2; cam.far = z + d.z * 2 + 1; cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, T, T, px);
    sc.remove(g);
    const cv = document.createElement('canvas'); cv.width = cv.height = T; const x = cv.getContext('2d'), im = x.createImageData(T, T);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const p = ((T - 1 - j) * T + i) * 4, q = (j * T + i) * 4; for (let k = 0; k < 3; k++) im.data[q + k] = lut[px[p + k]]; im.data[q + 3] = px[p + 3]; }
    x.putImageData(im, 0, 0);
    return cv.toDataURL('image/png');
  };
  try {
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    const mc = matiereCristal(), E = Object.fromEntries(pourEtal().map(([n, g, m]) => [n, [g, m]]));
    faites = {
      mineraux: [0, 1, 2, 3].map((k) => photo([[bellePiece(k), mc]], [0.12, 0.35])),
      pieces: [photo([E.bracelet], [0.75, 0.3]), photo([E.montre], [-0.25, 0.35], 1.2), photo([E.pendentif], [0, Math.PI + 0.2]), photo([E.cape, E.col], [0.05, 0.35], 1.06), photo([E.couronne], [0.38, Math.PI], 1.1)],
    };
  } finally {
    renderer.setRenderTarget(av.rt); renderer.toneMapping = av.tm; renderer.setClearColor(av.c, av.a); renderer.shadowMap.autoUpdate = av.om; renderer.autoClear = av.ac; rt.dispose();
  }
  return faites;
}
