// POSTE AVANT DU TIGRE (27/12/2026, deux modèles de Polo : cockpit et siège → tools/avions/cockpit-tigre.py), téléchargé
// quand on s'installe à bord : cuve et planche de bord, manche entre les genoux, pas général à gauche, siège blindé.
// Vivant : les deux écrans (assiette ; rotor, couple, cap, armement), les commandes et le viseur de casque.
// Tout est exprimé depuis l'ŒIL (0, 0, 0), nez en −z, en mètres. creerCockpitTigre() → { groupe, maj(dt, e), mains() }
import * as THREE from 'three';
import { chargerGlb } from '../render/glb.js';
import { detail } from '../render/detail.js';
import { creerViseur } from './viseur.js';

let promesse = null;
const charger = () => (promesse ??= chargerGlb('/avions/tigre-cockpit.glb').catch((e) => { console.warn('🚁 Cockpit non chargé :', e?.message); promesse = null; return null; }));
// relevés sur le modèle (cockpit-tigre.py) : pivots des commandes ; écrans : demi-largeur, bas [y, z], haut [y, z]
const MANCHE = [0, -0.9052, -0.1984], PAS = [-0.2542, -0.899, -0.124];
const ECRANS = [[0.0806, [-0.4107, -0.597], [-0.2782, -0.6464]], [0.0806, [-0.5983, -0.5379], [-0.4557, -0.5852]]];
const uNuit = { value: 0 };

function matiere(src) {
  const std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale }); if (std) m.envMapIntensity = 0.5;
  m.side = THREE.DoubleSide; m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNuit = uNuit;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNuit;')
      // peinture noire relevée (sinon noir sur noir devant le ciel) ; inscriptions et voyants éclairés
      .replace('#include <map_fragment>', `#include <map_fragment>\nvec3 ckC = diffuseColor.rgb; diffuseColor.rgb = pow(ckC, vec3(0.82)) * ${std ? '1.15' : '2.2'};`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float hi = max(ckC.r, max(ckC.g, ckC.b)), lo = min(ckC.r, min(ckC.g, ckC.b)); totalEmissiveRadiance += ckC * (smoothstep(0.12, 0.35, hi - lo) * 0.7 + ${std ? '0.08' : '0.16'} + uNuit * smoothstep(0.25, 0.6, lo) * 0.35); }`)
      .replace('#include <opaque_fragment>', 'if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * 0.3; outgoingLight = clamp(outgoingLight, 0.0, 9.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `tigre-cockpit|${std}`; return m;
}

export function creerCockpitTigre() {
  const g = new THREE.Group(); g.name = 'tigre-cockpit'; const marquer = (o) => { o.frustumCulled = false; Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true }); };
  const manche = new THREE.Group(), pas = new THREE.Group(); manche.position.set(...MANCHE); pas.position.set(...PAS); g.add(manche, pas); let pret = false;
  const charge = charger().then((M) => { if (!M?.cuve) return false; for (const [n, ou] of [['cuve', g], ['siege', g], ['manche', manche], ['pas', pas]]) { const o = M[n].clone(); o.material = matiere(M[n].material); ou.add(o); } g.traverse(marquer); pret = true; return true; });
  const E = ECRANS.map(([l, b, h]) => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 352; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-l, b[0], b[1], l, b[0], b[1], l, h[0], h[1], -l, h[0], h[1]].map((v, i) => (i % 3 === 2 ? v + 0.0025 : v)), 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); G.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: t, toneMapped: false, fog: false })); m.material.defines = { NO_SNOW: '' }; g.add(m); return { x: c.getContext('2d'), t };
  });
  const viseur = creerViseur({ arme: 'ROQ.', seuil: 0.06 }); g.add(viseur.groupe); g.traverse(marquer);

  const VERT = '#69f0ae', mono = (n, p = 700) => `${p} ${n}px ui-monospace, Menlo, monospace`;
  const fond = (X) => { X.setTransform(1, 0, 0, 1, 0, 0); X.fillStyle = '#04100c'; X.fillRect(0, 0, 384, 352); X.textAlign = 'center'; X.textBaseline = 'middle'; };
  function assiette(X, e) { // écran du haut : horizon, échelle de cap, vitesse et hauteur
    fond(X); X.save(); X.beginPath(); X.rect(74, 52, 236, 250); X.clip(); X.translate(192, 177); X.rotate(e.roulis ?? 0); X.translate(0, (e.tangage ?? 0) * 260);
    X.fillStyle = '#2f78c4'; X.fillRect(-400, -700, 800, 700); X.fillStyle = '#7d5128'; X.fillRect(-400, 0, 800, 700); X.fillStyle = '#fff'; X.fillRect(-400, -1.5, 800, 3); X.font = mono(15);
    for (const d of [-40, -30, -20, -10, 10, 20, 30, 40]) { const y = -d * 4.54; X.fillRect(-30, y - 1, 60, 2); X.fillText(Math.abs(d), -46, y); } X.restore();
    X.strokeStyle = '#ffd34d'; X.lineWidth = 5; X.beginPath(); X.moveTo(130, 177); X.lineTo(166, 177); X.lineTo(174, 188); X.moveTo(254, 177); X.lineTo(218, 177); X.lineTo(210, 188); X.stroke(); X.fillStyle = '#ffd34d'; X.fillRect(189, 174, 6, 6);
    const cap = ((-(e.cap ?? 0) * 180) / Math.PI % 360 + 360) % 360; X.fillStyle = VERT; X.save(); X.beginPath(); X.rect(74, 0, 236, 48); X.clip(); X.font = mono(17);
    for (let a = Math.ceil((cap - 40) / 10) * 10; a < cap + 40; a += 10) { const x = 192 + (a - cap) * 3.4; X.fillRect(x - 1, 36, 2, 10); if (a % 30 === 0) X.fillText(({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' })[(a + 360) % 360] ?? String(((a + 360) % 360) / 10), x, 20); } X.restore(); X.beginPath(); X.moveTo(192, 48); X.lineTo(184, 58); X.lineTo(200, 58); X.fill();
    X.font = mono(27); X.fillText(Math.round((e.vitesse ?? 0) * 3.6), 37, 177); X.fillText(Math.round(e.alt ?? 0), 347, 177); X.font = mono(14, 500); X.fillText('KM/H', 37, 205); X.fillText('M SOL', 347, 205); X.font = mono(20); X.fillText(`CAP ${String(Math.round(cap) % 360).padStart(3, '0')}`, 192, 328);
  }
  function machine(X, e) { // écran du bas : rotor, couple, armement
    fond(X); X.fillStyle = VERT; X.font = mono(18); X.fillText('ROTOR', 105, 26); X.fillText('COUPLE', 279, 26);
    for (const [x, k, chaud] of [[105, e.rotor ?? 0, 9], [279, e.gaz ?? 0, 0.93]]) { X.lineWidth = 17; X.strokeStyle = '#12382a'; X.beginPath(); X.arc(x, 118, 62, 2.4, 7.0); X.stroke(); X.strokeStyle = k > chaud ? '#ffb040' : VERT; X.beginPath(); X.arc(x, 118, 62, 2.4, 2.4 + 4.6 * Math.max(0, Math.min(1, k))); X.stroke(); X.fillStyle = VERT; X.font = mono(34); X.fillText(Math.round(k * 100), x, 120); }
    X.strokeStyle = '#1f6d4c'; X.lineWidth = 2; X.strokeRect(20, 206, 344, 128); X.textAlign = 'left'; X.font = mono(21);
    for (const [y, a, b, ok] of [[232, 'CANON', 'PRÊT', true], [270, 'ROQUETTES', e.bombe ? 'PRÊTES' : 'ATTENTE', e.bombe], [308, 'MISSILES', e.missiles ?? 'GUIDÉS', true]]) { X.fillStyle = '#9fe9d3'; X.textAlign = 'left'; X.fillText(a, 34, y); X.textAlign = 'right'; X.fillStyle = ok ? VERT : '#ffb040'; X.fillText(b, 350, y); }
  }
  let te = 9, n = 0; const v = new THREE.Vector3(), prise = { l: [0, 0, 0], r: [0, 0, 0], axe: [1, 0, 0], axeR: [0, 1, 0] };
  return {
    groupe: g, charge, get pret() { return pret; }, dehors(on) { viseur.groupe.visible = !on; },
    maj(dt, e) {
      const k = Math.min(1, dt * 9), c = e.cmd ?? {}; uNuit.value = e.nuit ?? 0; manche.rotation.x += ((c.tangage ?? 0) * 0.16 - manche.rotation.x) * k; manche.rotation.z += (-(c.roulis ?? 0) * 0.16 - manche.rotation.z) * k; pas.rotation.x += ((c.collectif ?? 0) * 0.2 - pas.rotation.x) * Math.min(1, dt * 6);
      viseur.maj(dt, e); if ((te += dt) < 0.05) return; te = 0; const i = n++ % 3 ? 0 : 1; (i ? machine : assiette)(E[i].x, e); E[i].t.needsUpdate = true; // (un écran par image, l'assiette deux fois sur trois)
    },
    mains() {
      if (!pret) return null; g.updateWorldMatrix(true, true);
      v.set(...PRISE_PAS).applyMatrix4(pas.matrixWorld).toArray(prise.l); v.set(...PRISE_MANCHE).applyMatrix4(manche.matrixWorld).toArray(prise.r);
      v.set(0.15, 0.85, -0.5).transformDirection(pas.matrixWorld).toArray(prise.axe); v.set(-0.42, 0.75, -0.5).transformDirection(manche.matrixWorld).toArray(prise.axeR); return prise;
    },
  };
}
const PRISE_MANCHE = [-0.062, 0.135, -0.125], PRISE_PAS = [-0.02, 0.11, -0.085]; // milieu des poignées, depuis leur pivot
