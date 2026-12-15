import * as THREE from 'three';
import { lodInstances } from '../render/instlod.js';

// TAMPONS, AVALOIRS ET REGARDS (15/12/2026, la ville au ras du sol) : ce que
// le piéton a sous les yeux en marchant. Avant : un disque gris uni tous les
// 48 m au milieu des grandes rues. Maintenant, trois plaques de fonte peintes
// dans UN atlas (canvas à graine fixe) et posées à plat sur la chaussée :
//   0 tampon rond d'égout (chaussée, Ø 0,7 m),
//   1 avaloir — grille de caniveau le long de la bordure (0,9 × 0,42 m),
//   2 regard carré de trottoir (0,6 m).
// Un InstancedMesh par sorte (3 draw calls), inclinés sur la pente locale,
// `lodInstances` à 85 m. Les positions viennent de buildOsmRoads (cityReal.js).

const CELL = 256;

function plaqueAtlas() {
  const c = document.createElement('canvas');
  c.width = CELL * 3; c.height = CELL;
  const g = c.getContext('2d');
  // grain de fonte : taches claires et sombres à graine fixe
  let s = 1907;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grain = (x0, n) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * CELL, y = rnd() * CELL, r = 0.6 + rnd() * 1.8;
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(150,140,125,0.12)';
      g.fillRect(x, y, r, r);
    }
  };

  // --- 0 : tampon rond. Anneau du cadre, couronne de texte, damier de pavés
  // en relief (le dessus usé, plus clair), deux trous de levage.
  {
    const C = CELL / 2;
    g.fillStyle = '#34383a'; g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#2a2d2f';
    g.beginPath(); g.arc(C, C, 124, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#55585a'; g.lineWidth = 7;
    g.beginPath(); g.arc(C, C, 119, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#141617'; g.lineWidth = 3;
    g.beginPath(); g.arc(C, C, 113, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(C, C, 84, 0, Math.PI * 2); g.stroke();
    // texte en couronne (inventé)
    g.fillStyle = '#6b6e6f';
    g.font = 'bold 17px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const txt = 'VILLE DE LYON  ·  ASSAINISSEMENT  ·  ';
    const step = (Math.PI * 2) / txt.length;
    for (let i = 0; i < txt.length; i++) {
      const a = -Math.PI / 2 + i * step;
      g.save();
      g.translate(C + Math.cos(a) * 98, C + Math.sin(a) * 98);
      g.rotate(a + Math.PI / 2);
      g.fillText(txt[i], 0, 0);
      g.restore();
    }
    // damier de plots carrés dans le disque intérieur
    g.save();
    g.beginPath(); g.arc(C, C, 80, 0, Math.PI * 2); g.clip();
    for (let y = -84; y < 84; y += 14) {
      for (let x = -84; x < 84; x += 14) {
        const odd = ((x + y) / 14) & 1;
        g.fillStyle = odd ? '#5c5f60' : '#484b4d';
        g.fillRect(C + x + 2, C + y + 2, 10, 10);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(C + x + 2, C + y + 11, 10, 1.5);
      }
    }
    g.restore();
    g.fillStyle = '#0e0f10';
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(C + sx * 46, C, 7, 4, 0, 0, Math.PI * 2); g.fill(); }
    // usure : le centre poli par les pneus
    const ru = g.createRadialGradient(C, C, 10, C, C, 112);
    ru.addColorStop(0, 'rgba(160,155,145,0.16)'); ru.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ru; g.beginPath(); g.arc(C, C, 112, 0, Math.PI * 2); g.fill();
    grain(0, 900);
  }

  // --- 1 : avaloir. Cadre, barreaux en travers (fentes sombres sur le
  // regard d'eau), une traverse au milieu.
  {
    const x0 = CELL;
    g.fillStyle = '#3a3d3e'; g.fillRect(x0, 0, CELL, CELL);
    g.fillStyle = '#0b0c0c'; g.fillRect(x0 + 16, 22, CELL - 32, CELL - 44);
    // barreaux EN TRAVERS de la rue (les roues de vélo n'y tombent pas) :
    // la case est étirée sur 0,42 × 0,9 m, v = le long de la bordure
    for (let y = 26; y < CELL - 22; y += 13) {
      g.fillStyle = '#4a4d4e'; g.fillRect(x0 + 16, y, CELL - 32, 6);
      g.fillStyle = '#626566'; g.fillRect(x0 + 16, y, CELL - 32, 2);
    }
    g.fillStyle = '#4a4d4e'; g.fillRect(x0 + CELL / 2 - 10, 22, 20, CELL - 44);
    g.strokeStyle = '#5a5d5e'; g.lineWidth = 6; g.strokeRect(x0 + 8, 10, CELL - 16, CELL - 20);
    grain(x0, 700);
  }

  // --- 2 : regard carré de trottoir. Tôle larmée (losanges en relief),
  // cadre, deux trous de levage.
  {
    const x0 = CELL * 2;
    g.fillStyle = '#3e4142'; g.fillRect(x0, 0, CELL, CELL);
    for (let y = 22; y < CELL - 22; y += 16) {
      for (let x = 22; x < CELL - 22; x += 16) {
        const o = ((y / 16) & 1) * 8;
        g.save();
        g.translate(x0 + x + o, y);
        g.rotate(((y / 16) & 1) ? 0.6 : -0.6);
        g.fillStyle = '#5b5e5f'; g.fillRect(-6, -1.6, 12, 3.2);
        g.restore();
      }
    }
    g.strokeStyle = '#2a2c2d'; g.lineWidth = 4; g.strokeRect(x0 + 18, 18, CELL - 36, CELL - 36);
    g.strokeStyle = '#646768'; g.lineWidth = 10; g.strokeRect(x0 + 6, 6, CELL - 12, CELL - 12);
    g.fillStyle = '#0e0f10';
    for (const sy of [-1, 1]) g.fillRect(x0 + CELL / 2 - 9, CELL / 2 + sy * 70 - 4, 18, 8);
    grain(x0, 800);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// UV de la géométrie (0..1) ramenées dans la case `cell` de l'atlas
function toCell(g, cell) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (cell + uv.getX(i)) / 3);
  return g;
}

// items : [sorte, x, y, z, cap, nx, nz] — (nx, nz) = pente locale (dérivées
// du sol : la plaque se couche sur la chaussée en pente)
export function buildRegards(ctx, items) {
  if (!items.length) return null;
  const tex = plaqueAtlas();
  const mat = new THREE.MeshLambertMaterial({
    map: tex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const geos = [
    toCell(new THREE.CircleGeometry(0.36, 20), 0),
    toCell(new THREE.PlaneGeometry(0.42, 0.9), 1),
    toCell(new THREE.PlaneGeometry(0.6, 0.6), 2),
  ];
  // CircleGeometry : UV déjà en 0..1 sur le disque
  for (const g of geos) g.rotateX(-Math.PI / 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion();
  const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
  const names = ['tampons', 'avaloirs', 'regards-trottoir'];
  const out = {};
  for (let kind = 0; kind < 3; kind++) {
    const list = items.filter((it) => it[0] === kind);
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(geos[kind], mat, list.length);
    list.forEach(([, x, y, z, yaw, sx, sz], i) => {
      N.set(-sx, 1, -sz).normalize();
      q.setFromUnitVectors(UP, N).multiply(qy.setFromAxisAngle(UP, yaw));
      im.setMatrixAt(i, m.compose(v.set(x, y, z), q, one));
    });
    im.instanceMatrix.needsUpdate = true;
    im.name = names[kind];
    im.userData.noShadow = true;
    im.frustumCulled = false;
    ctx.scene.add(im);
    lodInstances(im, { maxD: kind === 0 ? 110 : 85 });
    out[names[kind]] = list.length;
  }
  ctx.plaquesRue = out;
  return out;
}
