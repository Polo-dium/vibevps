// LYON ↔ CHAMONIX (18/12/2026, demande de Polo : « un trajet depuis le TER de
// Part-Dieu, Perrache, Gare de Vaise », « quand on vise le Mont Blanc :
// visitable… mettre une destination ? », « des jumelles »).
//   - GARES : à Lyon, E sur les quais de Part-Dieu, Perrache ou Vaise → train
//     pour Chamonix ; à Chamonix, E en gare → train pour Lyon. Le voyage est
//     un écran de trajet (fenêtre du train qui défile de la plaine aux Alpes,
//     arrêts réels de la ligne, ~8 s, « Passer ») puis la page se recharge
//     sur l'autre monde avec `?arrivee=` : on descend sur le quai d'arrivée.
//   - VISER LE MONT BLANC depuis Lyon (à l'épaule, à la lunette ou aux
//     jumelles, dans l'axe du vrai Mont Blanc à 158 km) : carte « Mont Blanc ·
//     4 807 m · visitable… 🎯 En faire ma destination ? » → E (ou toucher) :
//     choix du train, de l’arche ou du départ immédiat. À Chamonix : nom, altitude et
//     distance du sommet visé.
//   - JUMELLES (touche Z hors arène, bouton 🔭) : ×8, masque à deux oculaires,
//     regard ralenti (`state.lookScale`), arme rangée.
import { franchissement, entrerTunnel } from './raccordAlpes.js';
import { passable } from './machine.js';
import { buildTunnelLyon } from './tunnelLyon.js';
import * as THREE from 'three';
import { state } from '../state.js';
import { lyonXZ } from '../../../shared/quartiers.js';
import { ouvrirChoix } from '../ui/choix.js';

const GARES_LYON = [
  { id: 'part-dieu', nom: 'Lyon-Part-Dieu', ll: [45.7606, 4.8597] },
  { id: 'perrache', nom: 'Lyon-Perrache', ll: [45.7486, 4.8258] },
  { id: 'vaise', nom: 'Lyon-Vaise', ll: [45.7800, 4.8047] },
];
// trajet réel (TER puis Mont-Blanc Express depuis Saint-Gervais-Le Fayet)
const ARRETS = ['Lyon', 'Ambérieu-en-Bugey', 'Culoz', 'Aix-les-Bains', 'Annecy', 'La Roche-sur-Foron', 'Cluses', 'Sallanches', 'Saint-Gervais-Le Fayet', 'Chamonix-Mont-Blanc'];
// Mont Blanc vu de Lyon (direction et distance : Bellecour → sommet)
const MB_LL = [45.8326, 6.8652];
const BELLECOUR_LL = [45.7578, 4.8320];

function partir(vers, depuis) {
  if (document.getElementById('voyage-ecran')) return;
  const route = vers === 'route'; // en voiture jusqu'au départ de la course
  state.overlayOpen = true;
  const ecran = document.createElement('div');
  ecran.id = 'voyage-ecran';
  ecran.style.cssText = 'position:fixed;inset:0;z-index:200;background:#0b1320;color:#fff;font:600 16px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px';
  const arrets = route ? [depuis, 'A43', 'Chambéry', 'Albertville', 'Route des Alpes']
    : vers === 'chamonix' ? ARRETS.map((a, i) => (i ? a : depuis)) : [...ARRETS].reverse().map((a, i, t) => (i === t.length - 1 ? 'Lyon-Part-Dieu' : a));
  ecran.innerHTML = `<div style="font-size:22px">${route ? '🚗' : '🚆'} ${arrets[0]} → ${arrets.at(-1)}</div>
    <canvas width="960" height="400" style="width:min(92vw,960px);border-radius:18px;border:10px solid #2b3442;box-shadow:0 10px 40px #000"></canvas>
    <div id="voyage-arret" style="opacity:.9">Départ…</div>
    <div id="voyage-info" style="min-height:2.6em;max-width:min(92vw,900px);text-align:center;font:500 15px system-ui,sans-serif;color:#cfe2f5"></div>
    <div style="width:min(92vw,960px);height:8px;background:#253043;border-radius:4px;overflow:hidden"><div id="voyage-barre" style="height:100%;width:0;background:#f2c230"></div></div>
    <div style="opacity:.6;font-size:13px">${route ? 'Liaison vers le départ de la course Lyon → Mont Blanc (≈ 3 min de chrono)' : '3 h 40 de train en vrai (TER puis Mont-Blanc Express) — ici quelques secondes'}</div>
    <button id="voyage-passer" style="padding:8px 18px;border-radius:12px;border:0;background:#f2c230;color:#1b1b1b;font:700 15px system-ui">Passer ▶</button>`;
  document.body.appendChild(ecran);
  const cv = ecran.querySelector('canvas'), g = cv.getContext('2d');
  const W = cv.width, Hc = cv.height, DUR = route ? 4000 : 8000, t0 = performance.now();
  const arreter = ecran.querySelector('#voyage-arret'), barre = ecran.querySelector('#voyage-barre');
  // ce qui attend à l'arrivée, pendant le trajet (et le chargement qui suit)
  const INFOS = vers === 'lyon' ? [
    '🏙️ Retour à Lyon : tags, arène, bornes d’arcade, avions…',
    '🚆 Le train arrive en gare de la Part-Dieu.',
  ] : route ? [
    '🏁 Course chronométrée : 5 points de passage, record personnel.',
    '🏎️ Ta voiture t’attend sur la grille — le panneau à côté permet d’en changer, ou de prendre une moto 🏍️.',
    '🏔️ Au bout de la vallée : le Mont Blanc, puis Chamonix.',
  ] : [
    '🏔️ Chamonix, 1 035 m, au pied du Mont Blanc (4 807 m) — le relief est le vrai (IGN).',
    '🚡 E en gare : téléphérique de l’Aiguille du Midi, Brévent, Flégère…',
    '🎿 K : skis puis snowboard. SAUT maintenu = plus haut ; en l’air, salto et cork.',
    '🪂 Y en haut d’une pente : parapente. 🔭 Jumelles : vise un sommet.',
    '⛰️ Gravis le Mont Blanc : il devient un point de départ pour tes descentes.',
  ];
  const info = ecran.querySelector('#voyage-info');
  // relief des plans successifs (bruit fixe)
  const ridge = (x, seed, amp) => {
    let y = 0;
    for (let k = 1; k <= 4; k++) y += Math.sin(x * 0.004 * k * 1.7 + seed * k * 3.1 + Math.sin(x * 0.0013 * k + seed)) * amp / k;
    return y;
  };
  let fini = false;
  const go = () => {
    if (fini) return;
    fini = true;
    const q = new URLSearchParams(location.search);
    if (route) { q.set('ville', 'route'); q.delete('arrivee'); }
    else if (vers === 'chamonix') { q.set('ville', 'chamonix'); q.set('arrivee', 'gare'); }
    else { q.delete('ville'); q.set('arrivee', 'part-dieu'); }
    try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ }
    location.search = q.toString();
  };
  ecran.querySelector('#voyage-passer').onclick = go;
  const frame = () => {
    if (fini) return;
    const u = Math.min(1, (performance.now() - t0) / DUR);
    const alpes = vers !== 'lyon' ? u * (route ? 0.6 : 1) : 1 - u; // les montagnes grandissent en approchant
    const off = (performance.now() - t0) * 0.35;
    const sky = g.createLinearGradient(0, 0, 0, Hc);
    sky.addColorStop(0, '#5a84bc'); sky.addColorStop(1, '#c9d9ea');
    g.fillStyle = sky; g.fillRect(0, 0, W, Hc);
    // plans : Alpes lointaines (neige), collines, plaine, poteaux
    const plans = [
      { v: 0.05, base: 250 - alpes * 120, amp: 30 + alpes * 150, c: '#e8eef6', s: 1.3, neige: true },
      { v: 0.15, base: 280 - alpes * 60, amp: 25 + alpes * 70, c: '#56687a', s: 2.2 },
      { v: 0.45, base: 320, amp: 18 + alpes * 30, c: alpes > 0.5 ? '#203a2a' : '#4d6b3a', s: 3.7 },
      { v: 1.0, base: 360, amp: 6, c: '#3c5230', s: 5.1 },
    ];
    // le massif du Mont Blanc se dessine au fond en approchant (dôme, aiguilles)
    const dessinerMB = () => {
      if (vers === 'lyon' || alpes <= 0.25) return;
      const k = Math.min(1, (alpes - 0.25) / 0.6), cx = W * 0.62 - off * 0.01, base = 270;
      g.globalAlpha = k;
      g.fillStyle = '#eef4fb';
      g.beginPath();
      g.moveTo(cx - 330, base);
      for (const [dx, dy] of [[-250, -70], [-190, -55], [-120, -120], [-60, -150], [0, -175], [50, -168], [95, -150], [130, -160], [150, -205], [162, -150], [200, -132], [230, -150], [250, -130], [330, -60], [400, -20]]) g.lineTo(cx + dx, base + dy * (0.6 + 0.4 * k));
      g.lineTo(cx + 420, base); g.fill();
      g.fillStyle = '#8fa6bf';
      g.beginPath(); g.moveTo(cx + 150, base - 205 * (0.6 + 0.4 * k)); g.lineTo(cx + 175, base - 120); g.lineTo(cx + 135, base - 110); g.fill();
      g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.font = '700 16px system-ui'; g.textAlign = 'center';
      if (k > 0.6) g.fillText('Mont Blanc 4 807 m', cx, base - 175 * (0.6 + 0.4 * k) - 12);
    };
    for (const p of plans) {
      if (p === plans[1]) dessinerMB(); // derrière les collines, devant les Alpes lointaines
      g.fillStyle = p.c;
      g.beginPath(); g.moveTo(0, Hc);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, p.base - Math.abs(ridge(x + off * p.v, p.s, p.amp)));
      g.lineTo(W, Hc); g.fill();
      if (p.neige) {
        g.fillStyle = '#9fb3c8';
        g.beginPath(); g.moveTo(0, Hc);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, p.base + 30 - Math.abs(ridge(x + off * p.v, p.s, p.amp)) * 0.55);
        g.lineTo(W, Hc); g.fill();
      }
    }
    if (route) {
      // glissière et balises de l'autoroute qui défilent
      g.fillStyle = '#9aa0a6'; g.fillRect(0, 368, W, 9);
      g.fillStyle = '#eee';
      for (let x = -(off * 2.4) % 140; x < W; x += 140) { g.fillRect(x, 340, 7, 40); g.fillStyle = '#111'; g.fillRect(x, 346, 7, 8); g.fillStyle = '#eee'; }
    } else {
      // poteaux de caténaire qui défilent
      g.fillStyle = '#222';
      for (let x = -(off * 1.8) % 260; x < W; x += 260) { g.fillRect(x, 120, 6, 280); g.fillRect(x - 30, 130, 70, 4); }
      g.fillStyle = 'rgba(30,30,30,.9)'; g.fillRect(0, 140, W, 1.5);
    }
    info.textContent = INFOS[Math.min(INFOS.length - 1, Math.floor(u * INFOS.length * 0.999))];
    const i = Math.min(arrets.length - 1, Math.floor(u * arrets.length));
    arreter.textContent = route ? (u < 1 ? `Direction : ${arrets[Math.min(arrets.length - 1, i + 1)]}` : 'Au départ de la course !')
      : u < 1 ? `Prochain arrêt : ${arrets[Math.min(arrets.length - 1, i + 1)]}` : `Terminus : ${arrets.at(-1)}`;
    barre.style.width = `${u * 100}%`;
    if (u >= 1) setTimeout(go, 400);
    else requestAnimationFrame(frame);
  };
  frame();
}

// DÉPART DE LA COURSE à l'est de Lyon : sur la grande rue est-ouest la plus à
// l'est de la carte (hors voie rapide), arche gonflable bleue en travers ;
// E dessous → la route des Alpes (?ville=route).
function departCourse(ctx, H) {
  const B = (ctx.worldBound ?? 3400) - 260;
  let best = null;
  for (const r of ctx.streetRoads ?? []) {
    if (r.t || r.m || r.b || (r.w ?? 0) < 7) continue;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x = p[i], z = p[i + 1];
      if (x > B || Math.abs(z) > B) continue;
      const dx = p[i + 2] - x, dz = p[i + 3] - z, l = Math.hypot(dx, dz);
      if (l < 12 || Math.abs(dx) / l < 0.85) continue;
      const score = x - Math.abs(z) * 0.3;
      if (!best || score > best.score) best = { score, x: x + dx / 2, z: z + dz / 2, ux: Math.sign(dx) * dx / l, uz: Math.sign(dx) * dz / l, rw: r.rw ?? 9 };
    }
  }
  if (!best) return null;
  const { x, z, ux, uz } = best, y = H(x, z);
  const R = Math.min(14, best.rw / 2 + 2.6);
  const g = new THREE.Group();
  const pts = [];
  for (let a = 0; a <= 24; a++) { const t = (a / 24) * Math.PI; pts.push(new THREE.Vector3(Math.cos(t) * R, Math.sin(t) * R * 0.85, 0)); }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.7, 10), new THREE.MeshLambertMaterial({ color: 0x1f6fd6 }));
  tube.castShadow = true;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 200;
  const q = c.getContext('2d');
  q.fillStyle = '#fff'; q.fillRect(0, 0, 1024, 200);
  q.fillStyle = '#121212'; q.textAlign = 'center'; q.textBaseline = 'middle';
  q.font = '800 86px system-ui, sans-serif'; q.fillText('🏁 LYON → MONT BLANC', 512, 72);
  q.font = '700 52px system-ui, sans-serif'; q.fillText('course chrono — E pour partir', 512, 152);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.3, 1.6), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
  ban.position.y = R * 0.85 - 0.7 - 0.9; // sous le sommet du tube
  g.add(tube, ban);
  g.position.set(x, y - 0.2, z);
  g.rotation.y = Math.atan2(ux, uz);
  g.name = 'arche-course';
  ctx.scene.add(g);
  for (const sg of [1, -1]) {
    const px = x + uz * sg * R, pz = z - ux * sg * R;
    ctx.colliders.push({ minX: px - 0.8, maxX: px + 0.8, minZ: pz - 0.8, maxZ: pz + 0.8, minY: y - 1, maxY: y + 3 });
  }
  ctx.interactables.push({ x, z, r: Math.max(10, R), label: 'E — 🏁 Course Lyon → Mont Blanc (ou passe sous l’arche en voiture)', action: () => partir('route', 'Lyon') });
  ctx.pois?.push({ id: 'course-mont-blanc', nom: 'Départ de la course Lyon → Mont Blanc', emoji: '🏁', x, z });
  return { x, z, y, ux, uz, largeur: R - 1 };
}

export function createVoyage(ctx, { camera, controls, weapon, notify, isTouch }) {
  const ville = ctx.ville;
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const arrivee = new URLSearchParams(location.search).get('arrivee');
  const quais = (ctx.quaisInfo ?? []).map((q) => {
    let x = 0, z = 0;
    for (const [a, b] of q.pts) { x += a; z += b; }
    return { x: x / q.pts.length, z: z / q.pts.length, top: q.top };
  });
  const gares = [];
  let depart = null; // départ de la course Lyon → Mont Blanc (est de Lyon)
  if (!ville) {
    for (const gr of GARES_LYON) {
      const [x, z] = lyonXZ(...gr.ll);
      const proches = quais.filter((q) => Math.hypot(q.x - x, q.z - z) < 380);
      gares.push({ ...gr, x, z, quais: proches });
      for (const q of [{ x, z, top: null }, ...proches]) {
        ctx.interactables.push({
          x: q.x, z: q.z, r: q.top == null ? 30 : 22,
          label: `E — 🏔️ Train pour Chamonix-Mont-Blanc (depuis ${gr.nom})`,
          action: () => partir('chamonix', gr.nom),
        });
      }
      ctx.pois?.push({ id: 'train-chamonix-' + gr.id, nom: `${gr.nom} · train pour Chamonix`, emoji: '🏔️', x, z });
    }
    // (19/12/2026) un vrai tunnel où l'on roule ; l'arche reste en repli si
    // aucune grande rue dégagée ne file vers l'est au bord de la carte
    try { depart = buildTunnelLyon(ctx, { controls, state }); } catch (e) { console.warn('[tunnel de l’Est]', e); depart = null; }
    depart ??= departCourse(ctx, H);
  } else if (ville === 'chamonix') {
    // gare de Chamonix-Mont-Blanc : sur la ligne Saint-Gervais – Vallorcine
    const data = ctx.montagne?.data;
    let best = null, bd = Infinity, dir = [1, 0];
    const [gx, gz] = [216, 67];
    for (const r of data?.rails ?? []) {
      if (!/Saint-Gervais/i.test(r.n ?? '')) continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((gx - ax) * dx + (gz - az) * dz) / l2));
        const d = Math.hypot(ax + dx * t - gx, az + dz * t - gz);
        if (d < bd) { bd = d; best = [ax + dx * t, az + dz * t]; const l = Math.sqrt(l2); dir = [dx / l, dz / l]; }
      }
    }
    const [sx, sz] = best ?? [gx, gz];
    const x = sx - dir[1] * 5, z = sz + dir[0] * 5; // quai à 5 m de la voie
    gares.push({ id: 'gare', nom: 'Chamonix-Mont-Blanc', x, z, quais: [], yaw: Math.atan2(-dir[0], -dir[1]) });
    // quai et Mont-Blanc Express à quai (rouge et blanc, 3 voitures)
    {
      const yaw = Math.atan2(dir[0], dir[1]);
      const grp = new THREE.Group();
      const y0 = H(sx, sz);
      const quai = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 70), new THREE.MeshLambertMaterial({ color: 0x9a968e }));
      quai.position.set(x - sx, H(x, z) - y0 + 0.27, z - sz);
      grp.add(quai);
      const rouge = new THREE.MeshLambertMaterial({ color: 0xc0262d }), blanc = new THREE.MeshLambertMaterial({ color: 0xeeeeea }), vitre = new THREE.MeshLambertMaterial({ color: 0x1e2a36 });
      for (let i = -1; i <= 1; i++) {
        const caisse = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 16), rouge); caisse.position.set(0, 1.4, i * 16.6);
        const haut = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.9, 15.8), vitre); haut.position.set(0, 2.65, i * 16.6);
        const toit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 16), blanc); toit.position.set(0, 3.25, i * 16.6);
        grp.add(caisse, haut, toit);
        const cx = sx + Math.sin(yaw) * i * 16.6, cz = sz + Math.cos(yaw) * i * 16.6;
        ctx.colliders.push({ minX: cx - 8.2, maxX: cx + 8.2, minZ: cz - 8.2, maxZ: cz + 8.2, minY: y0, maxY: y0 + 3.4, obb: [cx, cz, yaw, 8, 1.3] });
      }
      grp.position.set(sx, y0, sz);
      grp.rotation.y = yaw;
      quai.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
      ctx.scene.add(grp);
      // le quai porte le joueur
      const prevH = ctx.terrainHeight, qTop = H(x, z) + 0.55;
      ctx.terrainHeight = (px, pz) => {
        const g = prevH(px, pz), lx = (px - x) * Math.cos(yaw) - (pz - z) * Math.sin(yaw), lz = (px - x) * Math.sin(yaw) + (pz - z) * Math.cos(yaw);
        return Math.abs(lx) < 1.6 && Math.abs(lz) < 35 ? Math.max(g, qTop) : g;
      };
    }
    ctx.interactables.push({ x, z, r: 26, label: 'E — 🚆 Train pour Lyon (Part-Dieu)', action: () => partir('lyon', 'Chamonix-Mont-Blanc') });
    ctx.pois?.push({ id: 'gare-chamonix', nom: 'Gare de Chamonix · train pour Lyon', emoji: '🚆', x, z });
  }
  // arrivée par le train : sur le quai
  if (arrivee === 'route') {
    setTimeout(() => notify?.('🏁 Arrivé par la route ! Bienvenue à Chamonix, au pied du Mont Blanc. Le train ramène à Lyon (gare).', 7000), 600);
  } else if (arrivee) {
    const gr = gares.find((g) => g.id === arrivee) ?? gares[0];
    if (gr) {
      const q = gr.quais?.length ? gr.quais.reduce((a, b) => (Math.hypot(a.x - gr.x, a.z - gr.z) < Math.hypot(b.x - gr.x, b.z - gr.z) ? a : b)) : null;
      const x = q ? q.x : gr.x, z = q ? q.z : gr.z, y = q ? q.top : H(x, z);
      controls.teleport(x, y + 0.2, z, gr.yaw);
      setTimeout(() => notify?.(`🚉 Terminus : ${gr.nom}. ${ville ? 'Bienvenue au pied du Mont Blanc !' : 'Bon retour à Lyon, gone !'}`, 7000), 600);
    }
  }
  if (arrivee) {
    const q = new URLSearchParams(location.search);
    q.delete('arrivee');
    history.replaceState(null, '', `${location.pathname}${q.toString() ? '?' + q : ''}${location.hash}`);
  }

  // ---------- jumelles
  const masque = document.createElement('div');
  masque.id = 'jumelles';
  masque.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;display:none;background:radial-gradient(circle at 36% 50%, transparent 0 27vmin, rgba(0,0,0,.0) 27vmin) , radial-gradient(circle at 64% 50%, transparent 0 27vmin, #000 27.4vmin)';
  // deux oculaires : on perce deux cercles dans un fond noir (masque CSS)
  masque.style.background = '#000';
  masque.style.webkitMaskImage = masque.style.maskImage = 'radial-gradient(circle at 37% 50%, transparent 0 26vmin, #000 26.6vmin), radial-gradient(circle at 63% 50%, transparent 0 26vmin, #000 26.6vmin)';
  masque.style.webkitMaskComposite = 'source-in';
  masque.style.maskComposite = 'intersect';
  document.body.appendChild(masque);
  // (z-index 60 : le masque passe AU-DESSUS du HUD et des boutons tactiles — on
  // les voyait dans les oculaires ; il ne prend aucun toucher)
  // réticule fin au centre + curseur de grossissement (×4 à ×12)
  const mire = document.createElement('div');
  mire.style.cssText = 'position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;z-index:61;pointer-events:none;display:none;background:linear-gradient(#fff,#fff) center/100% 1px no-repeat,linear-gradient(#fff,#fff) center/1px 100% no-repeat;opacity:.75';
  document.body.appendChild(mire);
  const reglage = document.createElement('label');
  reglage.id = 'jumelles-zoom';
  reglage.innerHTML = '🔭 <input type="range" min="4" max="12" step="1" value="8"> <span>×8</span>';
  document.body.appendChild(reglage);
  const J = { on: false, zoom: 8 };
  const curseur = reglage.querySelector('input'), lu = reglage.querySelector('span');
  const appliquerZoom = () => {
    camera.zoom = J.on ? J.zoom : 1;
    camera.updateProjectionMatrix();
    state.lookScale = J.on ? 1.6 / J.zoom : 1;
    lu.textContent = `×${J.zoom}`;
  };
  curseur.addEventListener('input', () => { J.zoom = Math.max(4, Math.min(12, +curseur.value || 8)); appliquerZoom(); });
  for (const ev of ['touchstart', 'touchmove', 'pointerdown', 'mousedown', 'click']) reglage.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  window.addEventListener('wheel', (e) => { if (!J.on) return; J.zoom = Math.max(4, Math.min(12, J.zoom + (e.deltaY < 0 ? 1 : -1))); curseur.value = J.zoom; appliquerZoom(); }, { passive: true });
  function jumelles(on = !J.on) {
    if (ctx.inHiFi && on) return;
    J.on = on;
    if (on && state.weaponEquipped) weapon?.toggle?.(false);
    appliquerZoom();
    masque.style.display = mire.style.display = on ? 'block' : 'none';
    document.body.classList.toggle('jumelles', on);
    if (on) notify?.('🔭 Jumelles — vise un sommet' + (ville ? '' : ' (le Mont Blanc est à l\'est, au-dessus de l\'horizon)') + '. Z : ranger.', 4500);
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.matches?.('input,textarea,[contenteditable]') || state.overlayOpen || ctx.inHiFi || state.driving) return;
    if (e.code === 'KeyZ') jumelles();
  });
  // en montagne, les jumelles ont leur bouton à l'écran (Polo ne les trouvait
  // pas dans le menu) : sous le bouton ☰
  if (ville) {
    const b = document.createElement('button');
    b.id = 'bt-jumelles';
    b.textContent = '🔭';
    b.title = 'Jumelles (Z)';
    b.style.cssText = 'position:fixed;right:max(14px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 96px);z-index:27;width:54px;height:54px;border-radius:50%;border:2px solid #3fae9a;background:rgba(20,26,34,.72);font-size:26px;line-height:1;cursor:pointer;touch-action:manipulation';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); jumelles(); });
    b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(b);
  }

  // ---------- viser un sommet : carte d'information (+ destination depuis Lyon)
  const carte = document.createElement('div');
  carte.id = 'vise-sommet';
  carte.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:26;padding:10px 16px;border-radius:14px;background:rgba(10,18,30,.78);color:#fff;font:600 15px system-ui,sans-serif;text-align:center;display:none;pointer-events:auto;cursor:pointer;max-width:90vw';
  document.body.appendChild(carte);
  let cible = null; // { nom, alt, d, dest }
  const fwd = new THREE.Vector3();
  // Mont Blanc dans le repère de Lyon : direction horizontale + angle apparent
  // (courbure et réfraction, k = 0,13), même calcul que tools/horizon.mjs
  const [mbx, mbz] = lyonXZ(...MB_LL), [bx, bz] = lyonXZ(...BELLECOUR_LL);
  const mbDist = Math.hypot(mbx - bx, mbz - bz);
  const sommetsCham = () => (ctx.montagne?.data?.peaks ?? []).filter((p) => p[2] >= 2400 && p[3]);
  function viser() {
    const aiming = J.on || (weapon && (weapon.aiming || (weapon.ads > 0.5 && state.weaponEquipped)));
    cible = null;
    if (aiming && !state.overlayOpen && !ctx.inHiFi) {
      camera.getWorldDirection(fwd);
      const yaw = Math.atan2(fwd.x, fwd.z), pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y)));
      const p = camera.position;
      if (!ville) {
        const dx = mbx - p.x, dz = mbz - p.z, d = Math.hypot(dx, dz);
        const az = Math.atan2(dx, dz);
        let da = Math.abs(((yaw - az + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        // l'horizon dessine le massif rehaussé : on prend large en hauteur
        if (da < 0.045 && pitch > -0.02 && pitch < 0.12) cible = { nom: 'Mont Blanc', alt: 4807, d: d, dest: true };
      } else {
        let best = null, bda = 0.03;
        for (const [x, z, alt, nom] of sommetsCham()) {
          const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
          if (d < 200) continue;
          const y0 = ctx.terrainHeight?.(x, z) ?? alt;
          const az = Math.atan2(dx, dz), el = Math.atan2(y0 - p.y, d);
          const da = Math.hypot(((yaw - az + Math.PI * 3) % (Math.PI * 2)) - Math.PI, pitch - el);
          if (da < bda) { bda = da; best = { nom: String(nom).split(' / ')[0], alt, d }; }
        }
        cible = best;
      }
    }
    if (!cible) { carte.style.display = 'none'; return; }
    const km = cible.d > 2000 ? `${Math.round(cible.d / 1000)} km` : `${Math.round(cible.d)} m`;
    carte.innerHTML = cible.dest
      ? `🏔️ <b>Mont Blanc</b> · 4 807 m · ${Math.round(mbDist / 1000)} km<br><span style="opacity:.85">visitable…</span> 🎯 En faire ma destination ? <b>${isTouch ? '(toucher)' : '[E]'}</b>`
      : `🏔️ <b>${cible.nom}</b> · ${cible.alt.toLocaleString('fr-FR')} m · ${km}`;
    carte.style.display = 'block';
  }
  function destination() {
    if (!cible?.dest) return false;
    const p = camera.position;
    if (J.on) jumelles(false);
    const gr = gares.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
    const km = (o) => `${(Math.hypot(o.x - p.x, o.z - p.z) / 1000).toFixed(1).replace('.', ',')} km`;
    const options = [{
      label: `🚆 Par le train — gare de ${gr.nom} (${km(gr)})`,
      action: () => {
        ctx.guide?.go?.({ x: gr.x, z: gr.z, label: `🚆 ${gr.nom} — train pour Chamonix` });
        notify?.(`🎯 Destination : Chamonix-Mont-Blanc ! Prends le train en gare de ${gr.nom} (suis la colonne dorée).`, 7000);
      },
    }];
    if (depart) {
      options.push({
        label: `🏁 Par la route — course chrono (départ à l'est de Lyon, ${km(depart)})`,
        action: () => {
          ctx.guide?.go?.({ x: depart.x, z: depart.z, label: '🏁 Traverse l’arche en voiture · Mont Blanc', passage: true });
          notify?.('🚗 Traverse l’arche bleue en voiture pour partir automatiquement. À pied, utilise E sous l’arche. ✕ annule le guidage.', 7000);
        },
      }, { label: '🏁 Partir tout de suite sur la route des Alpes', action: () => partir('route', 'Lyon') });
    }
    ouvrirChoix({ titre: '🏔️ Mont Blanc · 4 807 m', texte: 'Comment y aller ?', options });
    return true;
  }
  carte.addEventListener('click', destination);
  // E pris en premier quand la carte du Mont Blanc est affichée
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && !e.repeat && cible?.dest && carte.style.display !== 'none' && destination()) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  if (depart && !depart.tunnel) {
    let precedent = null;
    ctx.updatables.push(() => {
      const v = controls.vehicle;
      // (19/12/2026, Polo : « partir directement de Lyon ») sans guidage aussi,
      // mais alors seulement en SORTANT de la ville (l'arche franchie vers l'extérieur)
      const guide = !!ctx.guide?.active?.passage;
      if (!state.driving || !passable(v) || ctx.inHiFi || state.overlayOpen ||
          state.chatOpen || state.photoMode || state.killcam || state.tournage) {
        precedent = null;
        return;
      }
      const p = controls.position;
      const passe = precedent?.v === v && franchissement(depart, precedent, p);
      precedent = { v, x: p.x, y: p.y, z: p.z };
      if (!passe) return;
      if (!guide) {
        const dehors = Math.sign(depart.x * depart.ux + depart.z * depart.uz) || 1;
        if (((p.x - depart.x) * depart.ux + (p.z - depart.z) * depart.uz) * dehors <= 0) return;
      }
      if (guide) ctx.guide.stop();
      state.overlayOpen = true;
      entrerTunnel(v.kind);
    });
  }
  let tv = 0;
  ctx.updatables.push((dt) => {
    tv -= dt;
    if (tv <= 0) { tv = 0.12; viser(); }
    if (J.on && (ctx.inHiFi || state.driving)) jumelles(false);
  });
  ctx.voyage = { gares, depart, partir, jumelles, get jumellesOn() { return J.on; }, get cible() { return cible; } };
  return ctx.voyage;
}
