import * as THREE from 'three';
import { state } from '../state.js';
import { buildGraph, astar } from './guideGraph.js';
import { creerBascule, texteVol, arrive } from './guideVol.js';
import { creerMiniGps } from '../ui/miniGps.js';

// GUIDAGE (« GPS » de la carte, 17/12/2026, demande de Polo) : on choisit un
// lieu sur la carte (recherche ou toucher) → itinéraire À PIED le long des
// rues, allées et escaliers (A* sur le graphe des tracés OSM empaquetés par
// ui/mapGeo.js), colonne de lumière dorée sur la destination, flèche + distance
// en haut de l'écran qui pointe vers le prochain virage de l'itinéraire.
// Recalculé quand on s'en écarte de plus de 35 m. En vol : cap direct et
// distance à vol d'oiseau (guideVol.js), les rues reprennent une fois posé.
// Local, rien sur le réseau.

const ARRIVE = 18, LOINTAIN = 15000; // (un but à plus de 15 km : on y est à 2 km près, pas besoin de se poser dessus)

export function createGuide(ctx, { getPlayer, notify }) {
  let G = null, target = null, route = null, lastRoute = 0, idx = 0, phone = false, glasses = false;
  const bascule = creerBascule();
  let solBut = 0;
  // colonne de lumière sur la destination
  const tex = (() => {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 64);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 90, 12, 1, true), new THREE.MeshBasicMaterial({
    map: tex, color: 0xffc23d, transparent: true, opacity: 0.6, fog: false,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  beam.frustumCulled = false;
  beam.visible = false;
  beam.userData.noShadow = beam.userData.noCull = true; // (masquée par culling.js, elle clignotait de loin)
  beam.userData.repereJeu = true;
  ctx.scene.add(beam);
  const mark = { emoji: '🏁', color: '#ffc23d', hidden: true };
  (ctx.mapMarks ??= []).push(mark);

  // bandeau : flèche + nom + distance (toucher = arrêter)
  const hud = document.createElement('div');
  hud.id = 'guide-hud';
  hud.className = 'hidden';
  hud.innerHTML = '<i>➤</i><span></span><b></b><button aria-label="Arrêter le guidage">✕</button><canvas width="300" height="372" aria-label="Carte du trajet"></canvas>';
  document.body.appendChild(hud);
  const arrow = hud.querySelector('i'), nameEl = hud.querySelector('span'), distEl = hud.querySelector('b');
  hud.querySelector('button').addEventListener('click', () => stop());
  const mini = creerMiniGps(hud.querySelector('canvas'), ctx);
  function setGlasses(on) {
    glasses = !!on;
    placer();
  }
  // LE TÉLÉPHONE EST DANS LA MAIN DROITE (22/12/2026, Polo) : en bas, un peu à
  // droite du centre, juste à gauche des boutons tactiles. Sans la place (écran
  // en hauteur), il remonte sous le haut de l'écran.
  function placer() {
    // le téléphone pliable (ui/telephone.js) prend le bandeau et sa carte sur son petit écran
    const pl = ctx.telephone && phone && !glasses && !!target && !getPlayer()?.avion; hud.classList.toggle('dans-tel', !!pl); if (ctx.telephone?.gps(hud, !!pl)) { hud.style.cssText = ''; hud.classList.remove('phone-gps', 'en-avion'); document.body.classList.add('gps-tel'); return; }
    // aux commandes d'un avion : ni téléphone devant le viseur ni carte des rues — une ligne en haut à gauche, sa croix
    // au-dessus de la zone qui tourne la caméra (elle prenait le doigt : on ne pouvait plus l'enlever, 26/12/2026)
    const avion = !!getPlayer()?.avion; hud.classList.toggle('en-avion', avion); hud.classList.toggle('phone-gps', phone && !glasses && !avion);
    const tel = phone && !glasses && !avion && !hud.classList.contains('hidden');
    document.body.classList.toggle('gps-tel', tel);
    if (!tel) { // en avion : sous l'encart de quête quand il y en a un (la ligne le recouvrait)
      hud.style.cssText = ''; const r = avion ? document.getElementById('hud-quest')?.getBoundingClientRect() : null; if (r?.height && r.left < innerWidth * 0.4) hud.style.top = `${Math.round(r.bottom + 6)}px`;
      return;
    }
    const W = innerWidth, H = innerHeight, h = Math.min(236, H * 0.5), w = Math.round(h * 0.66);
    let lim = W - 12;
    for (const b of document.querySelectorAll('#touch-ui button, .car-pedals button, .moto-btn, .vtt-btn')) {
      const r = b.getBoundingClientRect();
      if (r.width && r.left > W * 0.42 && r.bottom > H - h - 20 && r.top < H - 8) lim = Math.min(lim, r.left);
    }
    const x = Math.min(W * 0.62 - w / 2, lim - w - 12);
    const enBas = x > W * 0.36;
    hud.style.cssText = `width:${w}px;left:${Math.round(enBas ? x : W * 0.5 - w / 2)}px;top:${Math.round(enBas ? H - h - 10 : 76)}px;`;
  }

  function plan() {
    const p = getPlayer();
    if (!p || !target) return;
    lastRoute = performance.now();
    if (bascule.aerien) { ctx.guideRoute = route = [[p.x, p.z], [target.x, target.z]]; idx = 0; return; }
    if (!G && ctx.mapGeo) G = buildGraph(ctx.mapGeo);
    route = null;
    const b = ctx.mapGeo?.bound ?? 0, ville = (q) => Math.max(Math.abs(q.x), Math.abs(q.z)) < b * 1.2; // (hors de la carte des rues : tout droit)
    if (G?.N && ville(p) && ville(target)) {
      const s = G.nearest(p.x, p.z), t = G.nearest(target.x, target.z);
      if (s >= 0 && t >= 0) {
        const r = astar(G, s, t);
        if (r) route = [[p.x, p.z], ...r, [target.x, target.z]];
      }
    }
    route ??= [[p.x, p.z], [target.x, target.z]];
    idx = 0;
    ctx.guideRoute = route;
  }
  function go(t) {
    phone = t.phone === true;
    glasses = t.glasses === true;
    hud.classList.toggle('phone-gps', phone && !glasses);
    target = { x: t.x, z: t.z, label: t.label ?? 'Destination', passage: t.passage, suivre: t.suivre, rayon: 0 };
    { const p = getPlayer(); if (p && Math.hypot(t.x - p.x, t.z - p.z) > LOINTAIN) target.rayon = 2000; }
    const y = Math.max(0, ctx.terrainHeight?.(t.x, t.z) ?? 0);
    solBut = y;
    beam.position.set(t.x, y + 45, t.z);
    beam.visible = true;
    Object.assign(mark, { x: t.x, z: t.z, label: target.label, hidden: false });
    nameEl.textContent = target.label;
    hud.classList.remove('hidden');
    placeT = 0;
    placer();
    plan();
  }
  function stop(msg) {
    target = null; route = null; ctx.guideRoute = null;
    beam.visible = false;
    mark.hidden = true;
    hud.classList.add('hidden');
    placer();
    if (msg) notify?.(msg);
  }

  // flèche : cap du point visé par rapport au regard (yaw 0 = −z)
  function viser(x, z, p, yaw) {
    const rel = Math.atan2(-(x - p.x), -(z - p.z)) - (yaw ?? 0);
    arrow.style.transform = `rotate(${(-rel * 180) / Math.PI - 90}deg)`;
  }

  let tk = 0, t = 0, tm = 0, placeT = 0;
  ctx.updatables.push((dt) => {
    if (!target) return;
    t += dt;
    beam.material.opacity = 0.45 + Math.sin(t * 3) * 0.15;
    beam.visible = !ctx.inHiFi && !state.tournage; // la colonne dorée reste pour tous, lunettes ou pas
    // l'écran suit le regard : 20 fois par seconde (le reste du guidage : 5)
    if (phone && !glasses && route && !hud.classList.contains('en-avion') && (tm += dt) > 0.05) {
      const p = getPlayer();
      if (p) mini.dessiner(p, p.regard ?? p.yaw ?? 0, route, idx, target, tm);
      tm = 0;
    }
    if ((placeT -= dt) < 0) { placeT = 1; placer(); }
    if ((tk += dt) < 0.2) return;
    const pas = tk;
    tk = 0;
    const p = getPlayer();
    if (!p || !route) return;
    if (bascule.maj(p.vol, p.pieds - Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0), pas)) {
      plan();
    }
    // quelqu'un qu'on rejoint (ui/telephone.js) : la destination marche avec lui
    const q = target.suivre?.(); if (q && Math.hypot(q.x - target.x, q.z - target.z) > 12) { target.x = mark.x = q.x; target.z = mark.z = q.z; solBut = Math.max(0, ctx.terrainHeight?.(q.x, q.z) ?? 0); beam.position.set(q.x, solBut + 45, q.z); if (performance.now() - lastRoute > 2500) { plan(); return; } }
    const dy = (p.pieds ?? 0) - solBut;
    const dT = Math.hypot(target.x - p.x, target.z - p.z);
    if (!target.passage && (target.rayon ? dT < target.rayon : arrive(dT, dy, bascule.aerien, ARRIVE))) { stop(target.suivre ? `🤝 Tu as rejoint ${target.label} !` : `🏁 Tu es arrivé : ${target.label}`); return; }
    if (bascule.aerien) {
      // la flèche se lit sur l'image : cap de la caméra (en avion, on regarde ailleurs)
      route[0] = [p.x, p.z];
      distEl.textContent = texteVol(dT, dy);
      viser(target.x, target.z, p, p.regard ?? p.yaw);
      return;
    }
    // point de l'itinéraire le plus proche (on n'avance que vers l'avant)
    let best = idx, bd = Infinity;
    for (let i = idx; i < Math.min(route.length, idx + 60); i++) {
      const d = Math.hypot(route[i][0] - p.x, route[i][1] - p.z);
      if (d < bd) { bd = d; best = i; }
    }
    idx = best;
    if (bd > 35 && performance.now() - lastRoute > 2500) { plan(); return; }
    // reste à parcourir + point visé ~25 m plus loin
    let rest = bd, aim = route[route.length - 1], acc = 0;
    let found = false;
    for (let i = idx; i + 1 < route.length; i++) {
      const l = Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
      rest += l;
      acc += l;
      if (!found && acc > 25) { aim = route[i + 1]; found = true; }
    }
    distEl.textContent = rest > 1000 ? `${(rest / 1000).toFixed(1)} km` : `${Math.round(rest / 5) * 5} m`;
    viser(aim[0], aim[1], p, p.regard ?? p.yaw);
  });

  /** le chemin à pied d'un point à un autre (les jumeaux y emmènent) ; null sans rues */
  function chemin(ax, az, bx, bz) { if (!G && ctx.mapGeo) G = buildGraph(ctx.mapGeo); if (!G?.N) return null; const s = G.nearest(ax, az), t = G.nearest(bx, bz), r = s >= 0 && t >= 0 ? astar(G, s, t) : null; return r && [...r, [bx, bz]]; }
  ctx.guide = { go, stop, chemin, setGlasses, get active() { return target; }, get aerien() { return bascule.aerien; } };
  return ctx.guide;
}
