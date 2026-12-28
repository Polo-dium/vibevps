// LE MUR DES PIONNIERS (28/12/2026, demande de Polo : « pour dire merci, une sorte d'hommage ; comme ça, tu restes
// inscrit dans la map ») : un vrai mur à graffitis à côté de la salle d'arcade, dans le prolongement de sa façade (un
// passage reste libre entre les deux). Chacun de ceux qui ont proposé une idée ou signalé un bug, du plus ancien au plus
// récent, y a son dernier tag encore visible en ville — à défaut son pseudo bombé (tags/signature.js) — et, en petit, sa
// proposition réalisée. Liste : GET /api/pionniers (server/src/pionniers.js) ; emprise et interdit de taguer :
// shared/salle-reservee.js. Un maillage de pierre, deux faces peintes dans des canvas (refaites quand la liste change).
import * as THREE from 'three';
import { apiFetch } from '../state.js';
import { EN, tr } from '../i18n.js';
import { bomber } from '../tags/signature.js';
import { ouvrirChoix } from '../ui/choix.js';
import { Atelier, matiereAtelier } from './atelier.js';
import { detail } from '../render/detail.js';
import { MUR, REFUS, reserve, versLocal } from '../../../shared/salle-reservee.js';

const BAS = 0.42, HAUT = MUR.h - 0.12, L = MUR.x1 - MUR.x0 - 0.5, H = HAUT - BAS; // face peinte, en mètres
const hasard = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const mois = (t) => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'fr-FR', { month: 'long', year: 'numeric' });

// béton banché déjà peint et repeint : fantômes de couleurs, coulures, trous de banche
function beton(g, W, HH, graine) {
  const r = hasard(graine);
  g.fillStyle = '#b8b2a7'; g.fillRect(0, 0, W, HH);
  for (let i = 0; i < 26; i++) { // repeints en aplats au rouleau
    const l = W * (0.08 + r() * 0.2), h = HH * (0.1 + r() * 0.25), k = 168 + Math.floor(r() * 34);
    g.fillStyle = `rgba(${k + 6},${k},${k - 10},0.5)`; g.fillRect(r() * W - l / 2, r() * HH - h / 2, l, h);
  }
  for (const c of ['#d86a4a', '#4a90b8', '#e2b84a', '#5a9a72', '#9a6ab0']) { // vieux tags presque effacés
    g.save(); g.globalAlpha = 0.09; g.strokeStyle = c; g.lineWidth = HH * 0.045; g.lineCap = g.lineJoin = 'round';
    g.translate(r() * W, HH * (0.3 + r() * 0.5)); g.beginPath(); g.moveTo(0, 0);
    for (let i = 0; i < 5; i++) g.quadraticCurveTo((r() - 0.2) * W * 0.2, (r() - 0.5) * HH * 0.7, (i + 1) * W * 0.05, (r() - 0.5) * HH * 0.3);
    g.stroke(); g.restore();
  }
  g.strokeStyle = 'rgba(70,62,50,0.28)'; g.lineWidth = Math.max(1, W / 900);
  for (let x = W / 5; x < W - 4; x += W / 5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, HH); g.stroke(); }
  g.fillStyle = 'rgba(60,54,46,0.5)';
  for (let i = 0; i < 5; i++) for (const y of [0.24, 0.78]) { g.beginPath(); g.arc(W * (i + 0.5) / 5, HH * y, W / 330, 0, 7); g.fill(); }
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,54,44,0.10)' : 'rgba(255,250,238,0.10)'; g.fillRect(r() * W, r() * HH, 1 + r() * 3, 1 + r() * 3); }
  const s = g.createLinearGradient(0, HH * 0.8, 0, HH); s.addColorStop(0, 'rgba(70,60,46,0)'); s.addColorStop(1, 'rgba(70,60,46,0.35)'); g.fillStyle = s; g.fillRect(0, 0, W, HH);
}
// cadre utile d'une image à fond transparent (un tag ne remplit pas toujours son carré)
function utile(img) {
  const c = document.createElement('canvas'), n = 64; c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
  let x0 = n, x1 = 0, y0 = n, y1 = 0; const d = g.getImageData(0, 0, n, n).data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return [0, 0, img.width, img.height];
  const k = img.width / n, q = img.height / n; return [x0 * k, y0 * q, (x1 - x0 + 1) * k, (y1 - y0 + 1) * q];
}
const coupe = (g, t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(`${t}…`).width > w) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
const image = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export function creerMur(ctx, rep, { surIdees } = {}) {
  const G = new THREE.Group(); G.name = 'mur-pionniers';
  const [ox, oz] = rep.monde(0, 0); G.position.set(ox, 0, oz); G.rotation.y = rep.yaw; ctx.scene.add(G);
  ctx.tagInterdit = (x, y, z) => { const z0 = reserve(...((q) => [q[0], y, q[1]])(versLocal(x, z, { cx: ox, cz: oz, yaw: rep.yaw }))); return z0 && REFUS[z0]; };
  const { x0, x1, z, e, h } = MUR, A = new Atelier(), PIERRE = 0xd9c9a4, CLAIR = 0xe6d9b8;
  // assise, deux piles, couvertine, deux appliques de laiton
  A.pave(x0, x1, 0, BAS, z - e / 2 - 0.08, z + e / 2 + 0.08, 0xb6a684); A.pave(x0 + 0.2, x1 - 0.2, BAS, HAUT, z - e / 2, z + e / 2, 0x9c968b);
  for (const x of [x0 + 0.13, x1 - 0.13]) { A.pave(x - 0.2, x + 0.2, 0, h + 0.05, z - e / 2 - 0.1, z + e / 2 + 0.1, PIERRE); A.pave(x - 0.25, x + 0.25, h + 0.05, h + 0.14, z - e / 2 - 0.15, z + e / 2 + 0.15, CLAIR); A.add(new THREE.SphereGeometry(0.14, 14, 10).translate(x, h + 0.27, z), CLAIR); }
  A.pave(x0 + 0.3, x1 - 0.3, HAUT, h, z - e / 2 - 0.09, z + e / 2 + 0.09, CLAIR);
  for (const s of [-1, 1]) for (const k of [0.28, 0.72]) { const x = x0 + (x1 - x0) * k; A.barre([x, h - 0.04, z + s * 0.2], [x, h + 0.12, z + s * 0.5], 0.016, 0xb98d3a); A.barre([x, h + 0.15, z + s * 0.44], [x, h + 0.04, z + s * 0.6], 0.05, 0x2c4034, 8, 0.075); }
  const corps = new THREE.Mesh(A.fin(), matiereAtelier()); corps.castShadow = corps.receiveShadow = true; corps.name = 'mur-pionniers-pierre'; G.add(corps);
  ctx.taggables?.push(corps); // (la bombe le « voit », et refuse : ctx.tagInterdit)
  { // une vraie forme tournée
    const [cx, cz] = rep.monde((x0 + x1) / 2, z), hl = (x1 - x0) / 2, hw = e / 2 + 0.1, c = Math.abs(Math.cos(rep.yaw)), s = Math.abs(Math.sin(rep.yaw));
    ctx.colliders.push({ minX: cx - hl * c - hw * s, maxX: cx + hl * c + hw * s, minZ: cz - hl * s - hw * c, maxZ: cz + hl * s + hw * c, minY: 0, maxY: h + 0.1, obb: [cx, cz, rep.yaw, hw, hl] });
  }
  const W = detail.level === 'bas' ? 1024 : 1536, HH = Math.round((W * H) / L);
  const faces = [1, -1].map((s, i) => {
    const c = document.createElement('canvas'); c.width = W; c.height = HH;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffe2b8, emissiveMap: t, emissiveIntensity: 0.12 }));
    m.position.set((x0 + x1) / 2, BAS + H / 2, z + s * (e / 2 + 0.006)); if (s < 0) m.rotation.y = Math.PI;
    m.name = `mur-pionniers-${i ? 'dos' : 'face'}`; m.receiveShadow = true; m.userData.noShadow = true; G.add(m); ctx.taggables?.push(m);
    return { c, t, m };
  });
  ctx.updatables.push(() => { const n = ctx.env?.night ?? 0; for (const f of faces) f.m.material.emissiveIntensity = 0.12 + 0.5 * n; }); // (les appliques, le soir)

  let liste = [], numero = 0;
  const cadres = new Map(); // id du tag → image (null : introuvable)
  const tagDe = async (id) => { if (!cadres.has(id)) { const r = await apiFetch(`/pionniers/tag/${encodeURIComponent(id)}`).catch(() => null); cadres.set(id, r?.image ? await image(r.image) : null); } return cadres.get(id); };

  function titre(g, t, sous) {
    const y = HH * 0.105;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b2722'; g.font = `900 ${Math.round(HH * 0.1)}px Impact, "Arial Black", sans-serif`;
    try { g.letterSpacing = `${Math.round(HH * 0.016)}px`; } catch { /* vieux navigateur */ }
    g.fillText(t, W / 2, y); const l = Math.min(W * 0.8, g.measureText(t).width); try { g.letterSpacing = '0px'; } catch { /* */ }
    g.fillStyle = 'rgba(43,39,34,0.75)'; g.fillRect(W / 2 - l / 2, y + HH * 0.062, l, HH * 0.006);
    g.fillStyle = '#3a342b'; g.font = `600 italic ${Math.round(HH * 0.044)}px Georgia, serif`; g.fillText(sous, W / 2, y + HH * 0.1);
  }
  async function peindre() {
    const moi = ++numero, moitie = liste.length <= 10 ? [liste, []] : [liste.slice(0, Math.ceil(liste.length / 2)), liste.slice(Math.ceil(liste.length / 2))];
    for (const [i, f] of faces.entries()) {
      const g = f.c.getContext('2d'), L2 = moitie[i], tags = [];
      for (const p of L2) tags.push(p.tag ? await tagDe(p.tag) : null); // (une à la fois : le mur peut attendre)
      if (moi !== numero) return;
      beton(g, W, HH, 1899 + i * 71);
      titre(g, tr(i && !L2.length ? 'LA SUITE, C’EST VOUS' : 'MERCI AUX PREMIERS'), tr(i && !L2.length ? 'Une idée, un bug ? Écris-le à la salle d’arcade : ton nom viendra ici.' : 'Ils ont proposé, le jeu a grandi.'));
      if (!L2.length) { if (!i) { g.font = `600 ${Math.round(HH * 0.05)}px Georgia, serif`; g.fillStyle = '#4c463d'; g.fillText(tr('La première place est libre.'), W / 2, HH * 0.56); } f.t.needsUpdate = true; continue; }
      const cols = L2.length <= 3 ? L2.length : L2.length <= 8 ? Math.ceil(L2.length / 2) : L2.length <= 15 ? 5 : 6, rangs = Math.ceil(L2.length / cols);
      const cw = (W * 0.96) / cols, hy = HH * 0.235, ch = (HH * 0.75) / rangs, r = hasard(77 + i);
      L2.forEach((p, k) => {
        const reste = L2.length - Math.floor(k / cols) * cols, n = Math.min(cols, reste), cx = W / 2 + ((k % cols) - (n - 1) / 2) * cw, cy = hy + Math.floor(k / cols) * ch;
        const u = Math.min(ch * 0.115, HH * 0.05, cw * 0.1), bas = u * 3.6, zw = cw * 0.92, zh = ch - bas - ch * 0.03, img = tags[k] ?? bomber(p.nom).c, [sx, sy, sw, sh] = utile(img), q = Math.min((zw * 0.94) / sw, zh / sh); // (u : corps du nom)
        g.save(); g.translate(cx + (r() - 0.5) * cw * 0.04, cy + zh / 2); g.rotate((r() - 0.5) * 0.12);
        g.shadowColor = 'rgba(30,24,16,0.35)'; g.shadowBlur = HH * 0.008; g.drawImage(img, sx, sy, sw, sh, (-sw * q) / 2, (-sh * q) / 2, sw * q, sh * q); g.restore();
        g.textAlign = 'center'; g.fillStyle = '#241f19'; g.font = `700 ${Math.round(u)}px Georgia, serif`; g.fillText(coupe(g, p.nom, zw), cx, cy + zh + u * 0.75);
        if (p.idee) { // son idée, sur deux lignes au plus
          g.fillStyle = '#3f5230'; g.font = `italic 600 ${Math.round(u * 0.8)}px Georgia, serif`; const mots = `✔ ${p.idee}`.split(' '); let l1 = ''; while (mots.length && g.measureText(`${l1} ${mots[0]}`).width <= zw) l1 += `${l1 ? ' ' : ''}${mots.shift()}`;
          g.fillText(l1 || coupe(g, mots.join(' '), zw), cx, cy + zh + u * 1.75); if (l1 && mots.length) g.fillText(coupe(g, mots.join(' '), zw), cx, cy + zh + u * 2.65);
        }
      });
      f.t.needsUpdate = true;
    }
  }
  async function relire() {
    let r; try { r = await apiFetch('/pionniers'); } catch { return; }
    const s = JSON.stringify(r.liste); if (s === relire.dernier) return; relire.dernier = s; liste = r.liste; await peindre();
  }
  const lire = () => ouvrirChoix({
    titre: `🙏 ${tr('Merci aux premiers')}`, lecture: true, brut: true,
    texte: liste.length ? liste.map((p, i) => `${i + 1}. ${p.nom} — ${mois(p.depuis)}${p.n > 1 ? ` · ${p.n} ${tr('propositions')}` : ''}${p.idee ? `\n     ✔ ${p.idee}` : ''}`).join('\n') : tr('La première place est libre.'),
    options: [{ label: 'Proposer une idée ou signaler un bug', action: () => surIdees?.() }], annuler: 'Fermer',
  });
  for (const s of [1, -1]) { const [px, pz] = rep.monde((x0 + x1) / 2, z + s * 1.2); ctx.interactables.push({ x: px, z: pz, y: 1.6, r: 2.6, label: 'E — 🙏 Lire les noms des premiers', action: lire }); }
  { const [px, pz] = rep.monde((x0 + x1) / 2, z + 1.4); ctx.pois?.push({ id: 'pionniers', nom: 'Le mur des premiers', emoji: '🙏', x: px, z: pz }); }
  peindre();
  return { relire, lire, G, faces, get liste() { return liste; } };
}
