// EMOTES (24/12/2026) : captures de la Microsoft Rocketbox (MIT) → emo_f.glb /
// emo_m.glb, squelette seul, dans Node (ni navigateur, ni serveur Vite).
//   node tools/rocketbox/emotes.mjs <dossier>
// <dossier> : Female.fbx, Male.fbx (Assets/Avatars/Adults/<S>_Adult_01/Export/) et
// f_<capture>.fbx / m_<capture>.fbx (Assets/Animations/all_animations_max_motextr_static/),
// sortis d'un `git clone --depth 1 --filter=blob:none --no-checkout` par `git show HEAD:<chemin>`.
// Chaque capture dure 15 à 35 s : on garde la fenêtre la plus VIVANTE dont la fin
// retombe sur le début (elle tourne en boucle sans saut). Ni visage, ni bouts de doigts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } };
const THREE = await import('three');
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
const SRC = process.argv[2], OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/public/avatars');
// nom, capture, durée mini / maxi de la boucle, pas (30 images/s ÷ pas), vivacité recherchée
const LISTE = [
  ['salut', 'wave_01', 2.4, 5, 3, 0.3], ['bravo', 'claphands_01', 2.2, 4, 2, 0.6], ['rire', 'gestic_laugh_extreme', 4, 6.5, 3, 0.6],
  ['danse1', 'dancing_silly', 6, 9.5, 2, 1], ['danse2', 'dancing_cool', 6, 9.5, 2, 1], ['danse3', 'dancing_aggressive', 6, 9.5, 2, 1],
];
const FONDU = 12; // images fondues avec ce qui PRÉCÈDE le début : le raccord ne se voit pas
const lire = (f) => { const b = fs.readFileSync(path.join(SRC, f)); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const garder = (t) => {
  const os = t.name.slice(0, t.name.lastIndexOf('.'));
  if (t.name === 'Bip01.position') return true;
  return t.name.endsWith('.quaternion') && !/Finger\d\d|Toe|Nub|_M[A-Z]|Eye|Brow|Lip|Jaw|Tongue|Cheek|Mouth|Nose/i.test(os);
};
for (const [S, s] of [['Female', 'f'], ['Male', 'm']]) {
  const av = lire(`${S}.fbx`), os = new Set(), vires = [];
  av.traverse((o) => { if (o.isMesh || o.isLight || o.isCamera) vires.push(o); if (o.isBone || o.name.startsWith('Bip01')) os.add(o.name); });
  const clips = [];
  for (const [nom, capture, min, max, pas, vif] of LISTE) {
    const c = lire(`${s}_${capture}.fbx`).animations[0];
    const T = c.tracks.filter((t) => garder(t) && os.has(t.name.slice(0, t.name.lastIndexOf('.'))));
    const n = Math.min(...T.map((t) => t.times.length)), fps = (n - 1) / c.duration;
    const Q = T.filter((t) => t.getValueSize() === 4 && !/Finger/.test(t.name));
    // écart de pose et de mouvement entre deux images : 1 − |q·q'|, sommé sur les os
    const ecart = (a, b) => { let e = 0; for (const t of Q) { const v = t.values; let d = 0; for (let k = 0; k < 4; k++) d += v[a * 4 + k] * v[b * 4 + k]; e += 1 - Math.min(1, Math.abs(d)); } return e; };
    const vie = new Float64Array(n + 1);
    for (let i = 1; i < n; i++) vie[i + 1] = vie[i] + Math.sqrt(ecart(i - 1, i));
    const moy = vie[n] / n;
    let best = [1e9, 0, n - 1];
    const a0 = Math.round(min * fps), a1 = Math.min(n - 3, Math.round(max * fps));
    for (let a = FONDU; a + a0 < n - 2; a += 2) for (let b = a + a0; b <= Math.min(n - 3, a + a1); b += 2) {
      const e = ecart(a, b) + ecart(a + 2, b + 2) - vif * 0.12 * ((vie[b] - vie[a]) / (b - a) / moy - 1);
      if (e < best[0]) best = [e, a, b];
    }
    const [, a, b] = best;
    const pistes = T.map((t) => {
      const z = t.getValueSize(), k = [];
      for (let i = a; i < b; i += pas) k.push(i);
      k.push(b);
      const v = new Float32Array(k.length * z), src = t.values;
      k.forEach((i, j) => {
        const i2 = a - (b - i), w = i2 < 0 ? 0 : Math.max(0, 1 - (b - i) / FONDU); // (rien avant le début : pas de fondu)
        let sg = 1;
        if (w > 0 && z === 4) { let d = 0; for (let q = 0; q < 4; q++) d += src[i * 4 + q] * src[i2 * 4 + q]; sg = d < 0 ? -1 : 1; }
        let l = 0;
        for (let q = 0; q < z; q++) { const x = w > 0 ? src[i * z + q] * (1 - w) + sg * src[i2 * z + q] * w : src[i * z + q]; v[j * z + q] = x; l += x * x; }
        if (z === 4) for (let q = 0; q < 4; q++) v[j * z + q] /= Math.sqrt(l);
      });
      const u = new t.constructor(t.name, Float32Array.from(k, (i) => (i - a) / fps), v);
      return u;
    });
    clips.push(new THREE.AnimationClip(nom, (b - a) / fps, pistes));
    console.log(s, nom, `${(a / fps).toFixed(1)} → ${(b / fps).toFixed(1)} s`, 'raccord', ecart(a, b).toFixed(4), 'vivacité', ((vie[b] - vie[a]) / (b - a) / moy).toFixed(2));
  }
  vires.forEach((o) => o.removeFromParent());
  av.scale.setScalar(0.01);
  av.updateMatrixWorld(true);
  const sc = new THREE.Scene(); sc.add(av);
  const glb = await new GLTFExporter().parseAsync(sc, { binary: true, animations: clips, onlyVisible: false });
  fs.writeFileSync(path.join(OUT, `emo_${s}.glb`), Buffer.from(glb));
  console.log(`emo_${s}.glb`, (glb.byteLength / 1024).toFixed(0), 'Ko');
}
