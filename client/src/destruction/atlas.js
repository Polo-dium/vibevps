import * as THREE from 'three';
import { graine } from './fracture.js';

// ATLAS PEINT des ouvrages destructibles (canvas, graine fixe) — bandes en v
// (0 = bas de l'image) : intérieur du béton (cassures), mur « GONES », QG,
// immeuble lyonnais. Banc (/destruction.html) et mode Démolition de l'arène.
export const BANDES = { int: [0.005, 0.085], mur: [0.1, 0.29], qg: [0.3, 0.5], imm: [0.52, 1] };
export function atlas({ qg = 'CAMP ROUGE — NE PAS FUMER', mur = 'ZONE 69 — DÉMOLITION AUTORISÉE' } = {}) {
  const S = 1024, SH = 2048, c = document.createElement('canvas');
  c.width = S; c.height = SH;
  const g = c.getContext('2d');
  const rnd = graine(69);
  const bande = ([v0, v1]) => [SH * (1 - v1), SH * (v1 - v0)]; // y canvas, hauteur
  const grain = (y, h, base, var_, n) => {
    g.fillStyle = base; g.fillRect(0, y, S, h);
    for (let i = 0; i < n; i++) {
      const l = (rnd() - 0.5) * var_;
      g.fillStyle = `rgba(${l > 0 ? 255 : 0},${l > 0 ? 255 : 0},${l > 0 ? 255 : 0},${Math.abs(l)})`;
      const r = 0.5 + rnd() * 2.2;
      g.fillRect(rnd() * S, y + rnd() * h, r, r);
    }
  };
  // intérieur du béton : granulats
  const [yi, hi] = bande(BANDES.int);
  grain(yi, hi, '#7d7a74', 0.5, 9000);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `hsl(${25 + rnd() * 20},${8 + rnd() * 10}%,${35 + rnd() * 30}%)`;
    g.beginPath(); g.arc(rnd() * S, yi + rnd() * hi, 1 + rnd() * 3.5, 0, 7); g.fill();
  }
  // mur central : béton banché, bandes de danger, gros tag
  const [ym, hm] = bande(BANDES.mur);
  grain(ym, hm, '#9a978f', 0.18, 14000);
  g.strokeStyle = 'rgba(40,38,34,0.35)'; g.lineWidth = 2;
  for (let x = 0; x <= S; x += S / 5) { g.beginPath(); g.moveTo(x, ym); g.lineTo(x, ym + hm); g.stroke(); }
  for (let k = 1; k < 3; k++) { const y = ym + (hm * k) / 3; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.fillStyle = 'rgba(30,28,26,0.55)';
  for (let x = S / 10; x < S; x += S / 5) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x, ym + hm * (k + 0.5) / 3, 3, 0, 7); g.fill(); }
  // traînées d'eau
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S, l = hm * (0.2 + rnd() * 0.5);
    const gr = g.createLinearGradient(0, ym, 0, ym + l);
    gr.addColorStop(0, 'rgba(50,45,40,0.25)'); gr.addColorStop(1, 'rgba(50,45,40,0)');
    g.fillStyle = gr; g.fillRect(x, ym, 2 + rnd() * 6, l);
  }
  const hz = hm * 0.11; // bande de danger au pied
  g.save(); g.beginPath(); g.rect(0, ym + hm - hz, S, hz); g.clip();
  g.fillStyle = '#e8b81c'; g.fillRect(0, ym + hm - hz, S, hz);
  g.fillStyle = '#1b1b1b';
  for (let x = -hz; x < S + hz; x += hz * 1.6) { g.beginPath(); g.moveTo(x, ym + hm); g.lineTo(x + hz * 0.8, ym + hm); g.lineTo(x + hz * 1.6, ym + hm - hz); g.lineTo(x + hz * 0.8, ym + hm - hz); g.fill(); }
  g.restore();
  g.font = `900 ${hm * 0.42}px Impact, 'Arial Black', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = hm * 0.05; g.strokeStyle = '#141414';
  g.strokeText('GONES', S / 2, ym + hm * 0.47);
  const gr = g.createLinearGradient(0, ym + hm * 0.25, 0, ym + hm * 0.7);
  gr.addColorStop(0, '#ff4fd8'); gr.addColorStop(1, '#27e0ff');
  g.fillStyle = gr; g.fillText('GONES', S / 2, ym + hm * 0.47);
  g.font = `700 ${hm * 0.07}px monospace`; g.fillStyle = 'rgba(20,20,20,0.8)';
  g.fillText(mur, S / 2, ym + hm * 0.78);
  // QG : béton kaki, bande rouge, pochoir
  const [yq, hq] = bande(BANDES.qg);
  grain(yq, hq, '#6f7258', 0.2, 12000);
  g.fillStyle = '#9b2a22'; g.fillRect(0, yq + hq * 0.08, S, hq * 0.07);
  g.font = `900 ${hq * 0.32}px 'Arial Black', sans-serif`;
  g.fillStyle = 'rgba(235,230,210,0.85)';
  g.fillText('QG', S / 2, yq + hq * 0.5);
  g.font = `700 ${hq * 0.06}px monospace`;
  g.fillText(qg, S / 2, yq + hq * 0.75);
  // immeuble lyonnais : enduit ocre, deux étages de fenêtres à persiennes,
  // cordon, corniche, rez-de-chaussée en pierre
  const [yb, hb] = bande(BANDES.imm);
  grain(yb, hb, '#d4a86a', 0.12, 16000);
  g.fillStyle = '#c9bfae'; g.fillRect(0, yb + hb * 0.52, S, hb * 0.48); // RDC pierre
  g.strokeStyle = 'rgba(90,80,65,0.35)'; g.lineWidth = 2;
  for (let k = 0; k < 6; k++) { const y = yb + hb * (0.56 + k * 0.08); g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.fillStyle = '#e8dcc4'; g.fillRect(0, yb, S, hb * 0.035); g.fillRect(0, yb + hb * 0.5, S, hb * 0.025);
  const fen = (x, y, w, h, vol) => {
    g.fillStyle = '#e8dcc4'; g.fillRect(x - w * 0.12, y - h * 0.08, w * 1.24, h * 1.16);
    g.fillStyle = '#2a3440'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(160,190,215,0.35)'; g.fillRect(x + w * 0.08, y + h * 0.06, w * 0.36, h * 0.4);
    g.strokeStyle = '#e8dcc4'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h * 0.45); g.lineTo(x + w, y + h * 0.45); g.stroke();
    if (vol) {
      g.fillStyle = '#4f7a5a'; g.fillRect(x - w * 0.55, y, w * 0.42, h); g.fillRect(x + w * 1.13, y, w * 0.42, h);
      g.strokeStyle = 'rgba(20,40,25,0.5)'; g.lineWidth = 2;
      for (let k = 1; k < 9; k++) { const yy = y + (h * k) / 9; g.beginPath(); g.moveTo(x - w * 0.55, yy); g.lineTo(x - w * 0.13, yy); g.moveTo(x + w * 1.13, yy); g.lineTo(x + w * 1.55, yy); g.stroke(); }
    }
  };
  for (let i = 0; i < 4; i++) {
    const x = S * (0.125 + i * 0.25) - 36;
    fen(x, yb + hb * 0.09, 72, hb * 0.3, true);
    if (i === 1) { g.fillStyle = '#3b2a1e'; g.fillRect(x - 6, yb + hb * 0.64, 84, hb * 0.36); }
    else fen(x, yb + hb * 0.62, 72, hb * 0.24, false);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; // (u > 1 : peinture répétée le long d'un long pan, `repU`)
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
