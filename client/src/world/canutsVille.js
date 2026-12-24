import * as THREE from 'three';
import { quartierAt } from '../../../shared/quartiers.js';
import { lodInstances } from '../render/instlod.js';
import { getAudioGraph } from '../audio.js';
import { partyTest } from './balcons.js';

// LES ATELIERS VUS DE LA RUE (24/12/2026) : à la Croix-Rousse et dans les Pentes,
// quelques hautes fenêtres de canuts éclairées tard le soir, l'ombre du métier qui
// monte et descend derrière les carreaux, et son bistanclaque quand on passe dessous.
// UN maillage instancié de grandes fenêtres posées sur celles que peint la façade
// (mêmes travées), un seul son à la fois. Choix par hachage : les mêmes chez tous.
const FLOOR_M = 3, MAX = 64, ECART = 42;
const ih = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };

// deux cases : à gauche le jour, à droite la lueur de la nuit
function fenetreTexture() {
  const W = 128, H = 256, mk = (nuit) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = nuit ? '#000' : '#d9ccb0'; g.fillRect(0, 0, W, H); // encadrement de pierre
    g.save(); g.beginPath(); g.rect(13, 13, W - 26, H - 30); g.clip();
    const d = g.createLinearGradient(0, 0, 0, H);
    if (nuit) { d.addColorStop(0, '#8a5520'); d.addColorStop(0.45, '#ffc46a'); d.addColorStop(1, '#a8662a'); } else { d.addColorStop(0, '#5d6d78'); d.addColorStop(0.5, '#39444c'); d.addColorStop(1, '#2a3036'); }
    g.fillStyle = d; g.fillRect(0, 0, W, H);
    const o = nuit ? 'rgba(44,22,6,0.86)' : 'rgba(14,16,18,0.6)'; // la silhouette du métier
    g.fillStyle = o; g.fillRect(22, 52, 7, H); g.fillRect(W - 29, 52, 7, H); g.fillRect(16, 50, W - 32, 8); g.fillRect(40, 22, W - 80, 24); g.fillRect(16, 178, W - 32, 9);
    g.globalAlpha = 0.5; for (let x = 36; x < W - 34; x += 4) g.fillRect(x, 58, 1.4, 120); g.globalAlpha = 1;
    g.restore();
    g.fillStyle = nuit ? '#120a04' : '#efe7d6'; // petits bois
    g.fillRect(W / 2 - 3, 13, 6, H - 30); for (let i = 1; i < 6; i++) g.fillRect(13, 13 + ((H - 30) * i) / 6 - 1.5, W - 26, 3); for (const x of [38, W - 41]) g.fillRect(x, 13, 2.5, H - 30);
    if (!nuit) { g.strokeStyle = 'rgba(80,66,44,0.55)'; g.lineWidth = 2; g.strokeRect(12, 12, W - 24, H - 28); g.fillStyle = '#c9ba9a'; g.fillRect(0, H - 16, W, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  return [mk(false), mk(true)];
}

export function buildAteliersEclaires(ctx, { onRoad }) {
  const L = ctx.murDecor;
  if (!L?.length) return null;
  const party = partyTest(ctx), choix = [], tous = [];
  for (let i = 0; i < L.length; i += 16) {
    const x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3], y0 = L[i + 4], y1 = L[i + 5], et = L[i + 6], nx = L[i + 7], nz = L[i + 8];
    const len = Math.hypot(x2 - x1, z2 - z1), mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    if (len < 8 || len > 22 || et < 4 || L[i + 11] >= 0 || mz > -1150 || mz < -2500 || Math.abs(mx) > 520) continue;
    const q = quartierAt(mx, mz);
    if (q !== 'croix-rousse' && q !== 'pentes') continue;
    if (![4, 6, 8, 10].some((d) => onRoad(mx + nx * d, mz + nz * d)) || party(x1, z1, x2, z2)) continue;
    tous.push([ih(Math.round(mx * 10), Math.round(mz * 10)), i]);
  }
  tous.sort((a, b) => a[0] - b[0]);
  for (const [, i] of tous) {
    const mx = (L[i] + L[i + 2]) / 2, mz = (L[i + 1] + L[i + 3]) / 2;
    if (choix.length >= MAX) break;
    if (choix.some((c) => Math.hypot(c.x - mx, c.z - mz) < ECART)) continue;
    choix.push({ x: mx, z: mz, nx: L[i + 7], nz: L[i + 8], i });
  }
  // places des fenêtres
  const M = [], C = [], m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3();
  for (const c of choix) {
    const i = c.i, et = L[i + 6], fh = (L[i + 5] - L[i + 4]) / et, nx = L[i + 7], nz = L[i + 8];
    const len = Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]), n = Math.max(1, Math.round(len / FLOOR_M)), l = len / n;
    let fl = Math.max(1, et - 1 - Math.floor(ih(i, 3) * 2)); if (fl === 2 || fl === 5) fl -= 1; // (2e et 5e : balcons filants)
    const nb = Math.min(n, 2 + Math.floor(ih(i, 5) * 3)), k0 = Math.floor(ih(i, 7) * (n - nb + 1));
    X.set((L[i + 2] - L[i]) / len, 0, (L[i + 3] - L[i + 1]) / len); Z.set(nx, 0, nz);
    if (X.clone().cross(Y).dot(Z) < 0) X.negate();
    c.y = L[i + 4] + (fl + 0.55) * fh;
    for (let k = k0; k < k0 + nb; k++) {
      const t = (k + 0.5) / n, px = L[i] + (L[i + 2] - L[i]) * t + nx * 0.05, pz = L[i + 1] + (L[i + 3] - L[i + 1]) * t + nz * 0.05;
      m.makeBasis(X.clone().multiplyScalar(1.56 * (l / 3)), Y.clone().multiplyScalar(Math.min(2.62, fh * 0.86)), Z).setPosition(px, c.y, pz);
      M.push(m.clone()); C.push(ih(i, 11));
    }
    delete c.i;
  }
  if (!M.length) return null;
  const [jour, nuit] = fenetreTexture();
  const mat = new THREE.MeshLambertMaterial({ map: jour, emissiveMap: nuit, emissive: 0x000000 });
  const U = { uBat: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBat = U.uBat;
    // la teinte d'instance ne porte que le décalage du battement
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBat;').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vBat = instanceColor.r; vColor = vec3(1.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBat; uniform float uBat;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float t = fract(uBat * 0.5 + vBat * 7.0), h = 0.30 + 0.10 * step(0.5, t);
          float b = smoothstep(h - 0.02, h, vEmissiveMapUv.y) * (1.0 - smoothstep(h + 0.05, h + 0.07, vEmissiveMapUv.y));
          totalEmissiveRadiance *= (1.0 - 0.75 * b) * (0.88 + 0.12 * sin(uBat * 2.3 + vBat * 40.0)); }`);
  };
  mat.customProgramCacheKey = () => 'canut-fenetre';
  mat.userData.leger = true;
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, M.length), c = new THREE.Color();
  M.forEach((q, k) => { im.setMatrixAt(k, q); im.setColorAt(k, c.setRGB(C[k], C[k], C[k])); });
  im.name = 'ateliers-eclaires'; im.frustumCulled = false; im.userData.noShadow = true; im.castShadow = false;
  ctx.scene.add(im);
  lodInstances(im, { maxD: 320 });

  // --- le son : l'atelier le plus proche ---------------------------------------
  let son = null, attente = false, t = 0;
  const demarrer = async () => {
    const g = getAudioGraph();
    if (attente || g.ctx.state !== 'running') return;
    attente = true;
    const buf = await g.echantillon('metier-loin');
    if (!buf?.duration) return; // (fichier absent : on ne réessaie pas)
    const src = g.ctx.createBufferSource(), f = g.ctx.createBiquadFilter(), v = g.ctx.createGain(), p = g.ctx.createStereoPanner();
    src.buffer = buf; src.loop = true; src.loopStart = 0.3; src.loopEnd = buf.duration - 0.3; f.type = 'lowpass'; f.frequency.value = 1500; v.gain.value = 0;
    src.connect(f).connect(v).connect(p).connect(g.master); src.start(0, 0.3);
    son = { ac: g.ctx, f, v, p };
  };
  const etat = { fenetres: M.length, ateliers: choix, volume: 0 };
  ctx.updatables.push((dt) => {
    U.uBat.value = (U.uBat.value + dt) % 4096;
    if ((t -= dt) > 0) return;
    t = 0.25;
    const p = ctx.playerPos?.();
    if (!p) return;
    const n = ctx.env?.night ?? 0;
    mat.emissive.setScalar(1.15 * Math.min(1, n * 1.6));
    im.visible = !ctx.inHiFi;
    let best = null, bd = 46;
    if (!ctx.inHiFi && !ctx.inPocket?.(p.x, p.z) && !ctx.sousAtelier && p.z < -1000) for (const a of choix) { const d = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z); if (d < bd) { bd = d; best = a; } }
    if (best && !son) demarrer();
    if (!son) return;
    const k = best ? (1 - bd / 46) ** 1.6 : 0;
    etat.volume = +(k * 0.6).toFixed(3);
    son.v.gain.setTargetAtTime(etat.volume, son.ac.currentTime, 0.4);
    son.f.frequency.setTargetAtTime(700 + 1700 * k, son.ac.currentTime, 0.4);
    if (best) { const yaw = ctx.lookYaw?.() ?? 0, dx = best.x - p.x, dz = best.z - p.z; son.p.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, bd))), son.ac.currentTime, 0.2); }
  });
  return etat;
}
