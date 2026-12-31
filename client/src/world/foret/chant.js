// LE CERCLE QUI CHANTE : quatre pierres levées jouent l'air de Zéphyrin (la fleur de Couzon le fredonne), on le leur
// rejoue. Trois tours de 3, 4 puis 5 notes ; une fausse note et le tour recommence. Chaque pierre a sa note, sa
// couleur ET sa rune : on s'y retrouve sans distinguer les couleurs, et sans le son (31/12/2026, Polo : « qu'on soit pas
// bloqué même si on n'a pas de son ») : un rayon part de celle qui chante, les signes s'écrivent à l'écran dans l'ordre
// (et y restent après une erreur), et on les fait sonner de loin, dedans ou dehors, en les regardant. Règles : shared/foret-quete.js.
import * as THREE from 'three';
import * as P from '../../../../shared/foret-plan.js';
import * as Q from '../../../../shared/foret-quete.js';
import { audio } from '../../audio.js';

const COUL = [0x8dfff0, 0xffc46b, 0xc79bff, 0xff8f9d], NOTE = [2, 2.52, 3, 4]; // (hauteurs de l'air de la fleur)
const RUNES = [(g) => { g.beginPath(); g.arc(64, 64, 30, 0, 7); g.stroke(); }, (g) => { g.beginPath(); g.moveTo(64, 28); g.lineTo(98, 94); g.lineTo(30, 94); g.closePath(); g.stroke(); }, (g) => { for (const y of [40, 64, 88]) { g.beginPath(); g.moveTo(30, y); g.quadraticCurveTo(47, y - 16, 64, y); g.quadraticCurveTo(81, y + 16, 98, y); g.stroke(); } }, (g) => { g.beginPath(); g.moveTo(64, 24); g.lineTo(64, 104); g.moveTo(30, 50); g.lineTo(98, 78); g.moveTo(98, 50); g.lineTo(30, 78); g.stroke(); }];
export function creerChant({ G, O, decor, betes, ctx, dit, sons, etat, joueur, fini }) {
  const degrade = new THREE.CanvasTexture((() => { const a = document.createElement('canvas'); a.width = 4; a.height = 64; const k = a.getContext('2d'), d = k.createLinearGradient(0, 0, 0, 64); d.addColorStop(0, '#000'); d.addColorStop(1, '#fff'); k.fillStyle = d; k.fillRect(0, 0, 4, 64); return a; })());
  const signe = (i, n = 128) => { const a = document.createElement('canvas'); a.width = a.height = n; const k = a.getContext('2d'); k.scale(n / 128, n / 128); k.lineWidth = 9; k.lineCap = k.lineJoin = 'round'; k.strokeStyle = '#fff'; k.shadowColor = '#fff'; k.shadowBlur = 14; RUNES[i](k); return a; };
  const C = P.CLAIRIERE, pierres = P.PIERRES.map((p, i) => {
    const y = P.sol(p.x, p.z), g = betes.groupe(G, p.x, y, p.z), cap = Math.atan2(C.x - p.x, C.z - p.z); g.rotation.y = cap;
    betes.piece(g, 0x59616b, 0, 1.7, 0, 0.92, 2.65, 0.5, new THREE.DodecahedronGeometry(1, 0)); betes.piece(g, 0x3f6b4c, 0, 3.95, -0.05, 0.5, 0.26, 0.4);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signe(i)), color: COUL[i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(0, 1.95, 0.56); g.add(m); const dos = m.clone(); dos.position.z = -0.56; dos.rotation.y = Math.PI; g.add(dos); /* (le signe se lit aussi du dehors) */
    const rayon = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.5, 26, 14, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ map: degrade, color: COUL[i], transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: 0 })); g.add(rayon);
    const h = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: decor.halo, color: COUL[i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); h.position.set(0, 1.95, 0.7); g.add(h);
    g.traverse((o) => { o.userData.noCull = true; }); return { ...p, i, g, m, h, rayon, y, k: 0 };
  });
  let S = { tour: 0, note: 0 }, demo = -1, tD = 0, attente = 1.2, entre = false, dernier = 0, descend = 0; const ici = () => { const j = joueur(); return !j.monte && Math.hypot(j.x - C.x, j.z - C.z) < 17; };
  // LA SUITE À L'ÉCRAN : les signes s'écrivent quand la pierre chante ; à toi de jouer, il reste les cases (et les signes, après une erreur)
  const file = document.createElement('div'); file.id = 'foret-air'; document.body.append(file); let faux = 0, cle = '';
  const urls = COUL.map((_, i) => signe(i, 64).toDataURL());
  function ecrire(on) {
    const n = Q.TOURS[S.tour] ?? 0, c = on ? `${S.tour}|${S.note}|${demo}|${faux}` : ''; if (c === cle) return; cle = c; file.classList.toggle('v', on); if (!on) return;
    file.innerHTML = Array.from({ length: n }, (_, j) => { const i = Q.AIR[j], su = demo >= 0 ? j < demo : j < S.note || faux > 0, l = demo === -1 && j === S.note; return `<i class="${l ? 'l ' : ''}${demo === -1 && j < S.note ? 'ok' : ''}" style="--c:#${COUL[i].toString(16).padStart(6, '0')}">${su ? `<img src="${urls[i]}">` : '?'}</i>`; }).join('');
  }
  /** la pierre qu'on regarde, jusqu'à 18 m, d'où qu'on soit */
  function visee(cap = joueur().cap, loin = 18) { const j = joueur(); let b = -1, m = 0.93; for (const p of pierres) { const dx = p.x - j.x, dz = p.z - j.z, d = Math.hypot(dx, dz); if (d > loin) continue; const c = (-dx * Math.sin(cap) - dz * Math.cos(cap)) / (d || 1) + (d < 3 ? 0.35 : 0); if (c > m) { m = c; b = p.i; } } return b; }
  const sonne = (i, vol = 0.3) => { const p = pierres[i], j = joueur(); p.k = 1; audio.cloche?.(vol, Math.max(-1, Math.min(1, (p.x - j.x) / 8)), NOTE[i], 0); };
  function frapper(i) {
    if (etat() !== Q.E.CHANTER || demo >= 0 || performance.now() - dernier < 260) return; dernier = performance.now(); sonne(i, 0.4); navigator.vibrate?.(18); const r = Q.chanter(S, i); S = { tour: r.tour, note: r.note };
    if (r.fait === 'faux') { faux++; dit('Raté. Regarde encore : la suite reste écrite en bas.', 2.6); attente = 1.5; demo = 0; tD = 0; } else if (r.fait === 'tour') { faux = 0; dit(r.tour === 2 ? 'Le dernier tour…' : 'Oui ! La suite…', 1.8); attente = 1.6; demo = 0; tD = 0; } else if (r.fait === 'fini') { Q.AIR.forEach((n, k) => setTimeout(() => sonne(n, 0.35), 500 + k * 210)); dit('Quelque chose s’est ouvert, à l’ouest. Suis la flèche.', 5); setTimeout(fini, 1700); demo = -2; ecrire(false); }
  }
  for (const p of pierres) ctx.interactables.push({ x: p.x + O.x, z: p.z + O.z, r: 18, y: p.y + 1.95, label: 'E — Faire sonner la pierre', when: () => etat() === Q.E.CHANTER && demo === -1 && !joueur().monte && ici() && visee() === p.i, action: () => frapper(p.i) });
  return {
    pres: ici, frapper, get demo() { return demo; }, get S() { return S; },
    /** au bâton : la pierre qu'on regarde, à portée */
    frapperDevant(cap) { const b = visee(cap); if (b >= 0) frapper(b); },
    maj(dt, t) {
      const j = joueur(), d = Math.hypot(j.x - C.x, j.z - C.z), vu = d < 90, actif = etat() === Q.E.CHANTER;
      for (const p of pierres) { p.g.visible = vu; if (!vu) continue; p.k = Math.max(0, p.k - dt * 1.7); p.rayon.visible = p.k > 0.01; p.rayon.material.opacity = 0.75 * p.k; const b = etat() > Q.E.CHANTER ? 0.75 : actif ? 0.62 + 0.14 * Math.sin(t * 1.6 + p.i) : 0.2; p.m.material.opacity = Math.min(1, b + p.k); p.h.material.opacity = p.k * 0.9 + (b - 0.2) * 0.25; p.g.position.y = p.y + 0.05 * p.k * Math.sin(t * 40); }
      if (!actif || demo === -2) { ecrire(false); return; } ecrire(ici() && attente < 1.2);
      if (j.monte && d < 16 && (descend -= dt) < 0) { descend = 9; dit('Descends du Veilleur (E) : les pierres ne chantent que pour toi.', 3); }
      if (!ici()) { entre = false; if (d < 60 && (attente -= dt) < 0) { attente = 7; sonne(Q.AIR[Math.floor(Math.random() * 3)], 0.12 * (1 - d / 70)); } return; }
      if (!entre) { entre = true; S = { tour: S.tour, note: 0 }; demo = 0; tD = 0; attente = 1; dit('Regarde quelle pierre s’allume, puis refais la suite : vise une pierre, E.', 5); }
      if (demo >= 0) { if ((attente -= dt) > 0) return; if ((tD -= dt) <= 0) { if (demo >= Q.TOURS[S.tour]) { demo = -1; dit(`À toi : ${Q.TOURS[S.tour]} notes`, 2.4); return; } sonne(Q.AIR[demo++]); tD = 0.72; } }
    },
  };
}
