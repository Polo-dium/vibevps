// POSTE DE PILOTAGE DU RAFALE (24/12/2026), bâti seulement quand on monte à bord :
// cuve, casquette, trois écrans, manette et minimanche, arceau, verrière, et une
// VISÉE TÊTE HAUTE dont l'horizon et l'échelle de tangage tombent sur le vrai monde
// (calculés pour l'œil du pilote). Provisoire côté volumes : Polo prépare ses pièces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const VTH = { l: 0.5, h: 0.42, d: 0.62, px: 640 }; // glace : largeur, hauteur, distance à l'œil
const PX_M = VTH.px / VTH.l, PX_RAD = PX_M * VTH.d, VERT = '#2bff8e';
// rebord de verrière relevé sur le modèle : [z, demi-largeur, y]
const REBORD = [[-5.3, 0.2, 2.9], [-5.0, 0.31, 2.92], [-4.7, 0.38, 2.93], [-4.3, 0.44, 2.94], [-3.9, 0.48, 2.96], [-3.4, 0.5, 2.98], [-2.7, 0.5, 3.02], [-2.0, 0.44, 3.08], [-1.5, 0.34, 3.12]];

function peindre(g0, teinte) {
  const g = g0.index ? g0.toNonIndexed() : g0; g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const c = new THREE.Color(teinte), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const boite = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));

function structure() {
  const L = [], NOIR = 0x33373c, CUVE = 0x596069, GRIS = 0x8b939b;
  const v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < REBORD.length; i++) {
    const [z0, w0, y0] = REBORD[i], [z1, w1, y1] = REBORD[i + 1];
    for (const s of [-1, 1]) { // flanc de la cuve, tourné vers le pilote
      const A = [s * w0, y0, z0], B = [s * w1, y1, z1], C = [s * w1 * 0.92, 2.15, z1], D = [s * w0 * 0.92, 2.15, z0];
      if (s < 0) quad(A, D, C, B); else quad(A, B, C, D);
      // tablette sous le rebord : ferme le jour entre la cuve et la peau de l'avion
      const E = [s * (w0 + 0.12), y0 - 0.06, z0], F = [s * (w1 + 0.12), y1 - 0.06, z1];
      if (s < 0) quad(A, B, F, E); else quad(A, E, F, B);
    }
    quad([-w0 * 0.92, 2.15, z0], [-w1 * 0.92, 2.15, z1], [w1 * 0.92, 2.15, z1], [w0 * 0.92, 2.15, z0]);
  }
  const cuve = new THREE.BufferGeometry(); cuve.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); L.push(peindre(cuve, CUVE));
  for (const s of [-1, 1]) L.push(peindre(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(REBORD.map(([z, w, y]) => new THREE.Vector3(s * w, y, z))), 40, 0.024, 8), GRIS));
  const arc = (z, w, y, h, pente, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return new THREE.Vector3(Math.cos(a) * w, y + Math.sin(a) * h, z + Math.sin(a) * pente); })), 30, r, 8);
  L.push(peindre(arc(-3.98, 0.475, 2.95, 0.57, 0.14, 0.024), GRIS), peindre(arc(-2.35, 0.48, 3.05, 0.55, 0.02, 0.022), GRIS));
  // casquette, planche de bord, banquettes latérales
  L.push(peindre(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 20, 1, false, -0.95, 1.9).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateY(-Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeScale(0.88, 0.2, 1)).translate(0, 2.955, -4.72), NOIR));
  L.push(peindre(boite(0.76, 0.48, 0.05, 0, 2.755, -4.36, -0.16), NOIR));
  for (const s of [-1, 1]) L.push(peindre(boite(0.17, 0.05, 1.25, s * 0.36, 2.66, -3.65), NOIR), peindre(boite(0.13, 0.012, 0.3, s * 0.36, 2.69, -3.98), GRIS));
  // minimanche (droite), manette des gaz (gauche)
  L.push(peindre(new THREE.CapsuleGeometry(0.021, 0.085, 4, 10).rotateX(-0.18).translate(0.35, 2.76, -3.72), 0x0d0e10), peindre(boite(0.055, 0.02, 0.07, 0.35, 2.695, -3.71), GRIS));
  L.push(peindre(boite(0.05, 0.07, 0.11, -0.35, 2.745, -3.78, 0.25), 0x0d0e10), peindre(boite(0.018, 0.012, 0.2, -0.35, 2.69, -3.78), GRIS));
  // glace de la visée : pieds et tranche
  for (const s of [-1, 1]) L.push(peindre(boite(0.012, VTH.h * 0.75, 0.02, s * (VTH.l / 2 + 0.004), 3.3 - 0.075, -3.42 - VTH.d, -0.1), NOIR));
  L.push(peindre(boite(0.2, 0.05, 0.16, 0, 3.03, -4.3), NOIR));
  // boutons et interrupteurs des banquettes (rangs réguliers, trois teintes)
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) L.push(peindre(boite(0.017, 0.014, 0.017, s * (0.325 + k * 0.036), 2.692, -3.52 + i * 0.05), [0xb9c0c6, 0xd8b21f, 0x3fae7c, 0xb9c0c6, 0xc2483a][(i * 3 + k * 2 + (s > 0 ? 1 : 0)) % 5]));
  // siège éjectable : appuie-tête et montants
  L.push(peindre(boite(0.3, 0.3, 0.1, 0, 3.32, -3.02, 0.2), 0x23282c), peindre(boite(0.44, 0.75, 0.1, 0, 2.75, -2.98, 0.2), 0x3a4136), peindre(boite(0.1, 0.03, 0.03, -0.09, 3.49, -3.05), 0xd8b21f), peindre(boite(0.1, 0.03, 0.03, 0.09, 3.49, -3.05), 0xd8b21f));
  return mergeGeometries(L);
}

export function creerCockpit(oeil) {
  const groupe = new THREE.Group(); groupe.name = 'rafale-cockpit';
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x15171a }); mat.defines = { NO_SNOW: '' };
  groupe.add(new THREE.Mesh(structure(), mat));
  // verrière : à peine un reflet, plus franc en rasant
  const bulle = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.5, 0.63, 1.95).translate(0, 2.99, -3.45), new THREE.MeshBasicMaterial({ color: 0xbcd6e6, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false }));
  bulle.material.defines = { NO_SNOW: '' };
  bulle.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vB;').replace('#include <project_vertex>', '#include <project_vertex>\nvB = 1.0 - abs( dot( normalize( normalMatrix * normal ), normalize( mvPosition.xyz ) ) );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vB;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 0.03 + 0.5 * pow( vB, 4.0 );');
  };
  bulle.renderOrder = 4; groupe.add(bulle);

  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; return { c, g, x }; };
  // visée tête haute : droite devant l'œil, traits verts sur fond transparent
  const V = toile(VTH.px, Math.round(VTH.px * VTH.h / VTH.l));
  const vth = new THREE.Mesh(new THREE.PlaneGeometry(VTH.l, VTH.h), new THREE.MeshBasicMaterial({ map: V.x, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  vth.position.set(oeil.x, oeil.y, oeil.z - VTH.d); vth.renderOrder = 6; vth.material.defines = { NO_SNOW: '' }; groupe.add(vth);
  // écrans : une seule toile, trois morceaux
  const E = toile(1024, 512), ecrans = [];
  for (const [w, h, x, y, z, ry, u0, v0, u1, v1] of [[0.26, 0.26, 0, 2.835, -4.32, 0, 0.25, 0, 0.75, 1], [0.2, 0.2, -0.26, 2.81, -4.295, 0.22, 0, 0, 0.25, 0.5], [0.2, 0.2, 0.26, 2.81, -4.295, -0.22, 0.75, 0, 1, 0.5]]) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    ecrans.push(g.rotateX(-0.16).rotateY(ry).translate(x, y, z));
  }
  const me = new THREE.Mesh(mergeGeometries(ecrans), new THREE.MeshBasicMaterial({ map: E.x, fog: false, toneMapped: false })); me.material.defines = { NO_SNOW: '' }; groupe.add(me);
  groupe.traverse((o) => { Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true }); o.frustumCulled = false; });

  let tv = 1, te = 1;
  const eul = new THREE.Euler(), inv = new THREE.Quaternion(), vl = new THREE.Vector3();
  const nb = (n, k = 3) => String(Math.max(0, Math.round(n))).padStart(k, '0');

  function dessinerVth({ q, vitesse, alt, gaz, vel, bombe, tir }) {
    const { g, c } = V, W = c.width, H = c.height, X = W / 2, Y = H / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = VERT; g.lineWidth = 3; g.shadowColor = 'rgba(0,40,20,0.55)'; g.shadowBlur = 3; g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    eul.setFromQuaternion(q, 'YXZ');
    const tang = eul.x, roul = eul.z, cap = ((-eul.y * 180 / Math.PI) % 360 + 360) % 360;
    // échelle de tangage : 0° tombe sur l'horizon réel
    g.save(); g.beginPath(); g.rect(W * 0.14, H * 0.13, W * 0.72, H * 0.76); g.clip();
    g.translate(X, Y); g.rotate(roul); g.font = '700 21px ui-monospace, Menlo, monospace';
    for (let d = -90; d <= 90; d += 5) {
      const y = (tang - (d * Math.PI) / 180) * PX_RAD;
      if (Math.abs(y) > H) continue;
      const w = d === 0 ? 210 : d % 10 ? 46 : 84, trou = d === 0 ? 46 : 40;
      g.setLineDash(d < 0 ? [9, 7] : []);
      g.beginPath(); for (const s of [-1, 1]) { g.moveTo(s * trou, y); g.lineTo(s * (trou + w), y); if (d) g.lineTo(s * (trou + w), y + Math.sign(d) * 8); } g.stroke();
      if (d && d % 10 === 0) for (const s of [-1, 1]) g.fillText(String(Math.abs(d)), s * (trou + w + 20), y);
    }
    g.setLineDash([]); g.restore();
    // vecteur vitesse : là où l'avion va vraiment
    if (vitesse > 8 && vel) {
      vl.copy(vel).applyQuaternion(inv.copy(q).invert());
      if (vl.z < -1) {
        const fx = X + Math.max(-150, Math.min(150, (vl.x / -vl.z) * PX_RAD)), fy = Y - Math.max(-150, Math.min(150, (vl.y / -vl.z) * PX_RAD));
        g.beginPath(); g.arc(fx, fy, 9, 0, 7); g.moveTo(fx - 9, fy); g.lineTo(fx - 25, fy); g.moveTo(fx + 9, fy); g.lineTo(fx + 25, fy); g.moveTo(fx, fy - 9); g.lineTo(fx, fy - 18); g.stroke();
      }
    }
    // canon : réticule de tir
    g.beginPath(); g.moveTo(X - 7, Y); g.lineTo(X + 7, Y); g.moveTo(X, Y - 7); g.lineTo(X, Y + 7); g.stroke();
    if (tir) { g.beginPath(); g.arc(X, Y, 32, 0, 7); g.stroke(); }
    // cap
    g.save(); g.beginPath(); g.rect(W * 0.24, 0, W * 0.52, 64); g.clip(); g.font = '700 22px ui-monospace, Menlo, monospace';
    for (let k = -4; k <= 4; k++) {
      const d = Math.round(cap / 10) * 10 + k * 10, x = X + (d - cap) * 7.4, v = ((d % 360) + 360) % 360;
      g.beginPath(); g.moveTo(x, 44); g.lineTo(x, v % 30 ? 38 : 33); g.stroke();
      if (v % 30 === 0) g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[v] ?? String(v / 10).padStart(2, '0'), x, 20);
    }
    g.restore(); g.beginPath(); g.moveTo(X, 48); g.lineTo(X - 7, 58); g.lineTo(X + 7, 58); g.closePath(); g.stroke();
    // vitesse (km/h) à gauche, altitude (m) à droite
    g.font = '700 31px ui-monospace, Menlo, monospace';
    g.strokeRect(6, Y - 64, 88, 42); g.fillText(nb(vitesse * 3.6), 50, Y - 41);
    g.strokeRect(W - 94, Y - 64, 88, 42); g.fillText(nb(alt), W - 50, Y - 41);
    g.font = '700 19px ui-monospace, Menlo, monospace';
    g.fillText('KM/H', 53, Y - 10); g.fillText('M', W - 53, Y - 10);
    g.fillText(gaz > 0.9 ? 'PC' : `GAZ ${Math.round(gaz * 100)}`, 62, H - 104); g.fillText(bombe ? 'BOMBE' : 'BOMBE ···', W - 66, H - 104);
    V.x.needsUpdate = true;
  }

  function dessinerEcrans({ q, p, gaz, pois, avions, bombe, vitesse, alt }) {
    const { g } = E;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04080c'; g.fillRect(0, 0, 1024, 512);
    eul.setFromQuaternion(q, 'YXZ');
    // centre : carte tournante, 3 km de rayon
    const R = 3000, k = 236 / R, C = Math.cos(eul.y), S = Math.sin(eul.y);
    g.save(); g.translate(512, 296); g.beginPath(); g.rect(-254, -294, 508, 508); g.clip();
    g.strokeStyle = '#1d5b52'; g.lineWidth = 2; for (const r of [1 / 3, 2 / 3, 1]) { g.beginPath(); g.arc(0, 0, 236 * r, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(0, -240); g.lineTo(0, 240); g.moveTo(-240, 0); g.lineTo(240, 0); g.stroke();
    const place = (x, z) => { const dx = x - p.x, dz = z - p.z; return [(dx * C - dz * S) * k, (dx * S + dz * C) * k]; };
    g.font = '600 17px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const vus = [];
    for (const o of pois ?? []) {
      const [x, y] = place(o.x, o.z);
      if (Math.hypot(x, y) > 232 || vus.some(([a, b]) => Math.abs(a - x) < 46 && Math.abs(b - y) < 28)) continue;
      vus.push([x, y]); if (vus.length > 16) break;
      g.font = '20px system-ui, sans-serif'; g.fillText(o.emoji ?? '•', x, y);
      if (vus.length < 7) { g.font = '600 14px system-ui, sans-serif'; g.fillStyle = '#9fe9d3'; g.fillText(String(o.nom ?? '').slice(0, 18), x, y + 20); }
    }
    for (const a of avions ?? []) { const [x, y] = place(a.x, a.z); if (Math.hypot(x, y) > 236) continue; g.fillStyle = '#ff6a5a'; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 7, y + 7); g.lineTo(x - 7, y + 7); g.fill(); }
    g.fillStyle = '#e9fff6'; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 12); g.lineTo(0, 6); g.lineTo(-10, 12); g.fill();
    g.restore();
    g.fillStyle = '#6fe0c0'; g.font = '700 19px ui-monospace, Menlo, monospace'; g.textAlign = 'left'; g.fillText('SITUATION · 3 KM', 268, 22);
    // gauche : moteurs
    const cadre = (x, titre) => { g.fillStyle = '#071017'; g.fillRect(x, 256, 256, 256); g.fillStyle = '#6fe0c0'; g.textAlign = 'left'; g.font = '700 18px ui-monospace, Menlo, monospace'; g.fillText(titre, x + 14, 280); };
    cadre(0, 'MOTEURS M88');
    for (const [i, x] of [[0, 74], [1, 182]]) {
      const n = Math.min(1, 0.22 + 0.78 * gaz + 0.006 * Math.sin(performance.now() / 90 + i));
      g.lineWidth = 11; g.strokeStyle = '#17313a'; g.beginPath(); g.arc(x, 372, 42, 2.4, 7.0); g.stroke();
      g.strokeStyle = gaz > 0.9 ? '#ff9a3c' : '#5fe6b4'; g.beginPath(); g.arc(x, 372, 42, 2.4, 2.4 + 4.6 * n); g.stroke();
      g.fillStyle = '#e9fff6'; g.textAlign = 'center'; g.font = '700 25px ui-monospace, Menlo, monospace'; g.fillText(String(Math.round(n * 100)), x, 374);
    }
    g.font = '600 17px ui-monospace, Menlo, monospace'; g.fillStyle = gaz > 0.9 ? '#ff9a3c' : '#5b7d78'; g.fillText('POSTCOMBUSTION', 128, 452);
    g.fillStyle = '#9fe9d3'; g.fillText(`${nb(vitesse * 3.6)} KM/H`, 128, 484);
    // droite : armement, train
    cadre(768, 'ARMEMENT');
    g.textAlign = 'left'; g.font = '600 18px ui-monospace, Menlo, monospace';
    const ligne = (y, a, b, ok) => { g.fillStyle = '#9fe9d3'; g.fillText(a, 784, y); g.textAlign = 'right'; g.fillStyle = ok ? '#5fe6b4' : '#ff9a3c'; g.fillText(b, 1008, y); g.textAlign = 'left'; };
    ligne(326, 'CANON 30', 'PRÊT', true); ligne(362, 'BOMBE', bombe ? 'PRÊTE' : 'ATTENTE', bombe); ligne(398, 'TRAIN', alt < 9 || (alt < 45 && vitesse < 75) ? 'SORTI' : 'RENTRÉ', true); ligne(434, 'SOL', `${nb(alt)} M`, alt > 60);
    E.x.needsUpdate = true;
  }

  return {
    groupe,
    maj(dt, e) {
      tv += dt; te += dt;
      if (tv > 1 / 24) { tv = 0; dessinerVth(e); }
      if (te > 0.2) { te = 0; dessinerEcrans(e); }
    },
  };
}
