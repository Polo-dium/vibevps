import * as THREE from 'three';
import { state } from '../state.js';
import { buildGraph, astar } from './guideGraph.js';
import { creerBascule, texteVol, arrive } from './guideVol.js';

// GUIDAGE (« GPS » de la carte, 17/12/2026, demande de Polo) : on choisit un
// lieu sur la carte (recherche ou toucher) → itinéraire À PIED le long des
// rues, allées et escaliers (A* sur le graphe des tracés OSM empaquetés par
// ui/mapGeo.js), colonne de lumière dorée sur la destination, flèche + distance
// en haut de l'écran qui pointe vers le prochain virage de l'itinéraire.
// Recalculé quand on s'en écarte de plus de 35 m. En vol : cap direct et
// distance à vol d'oiseau (guideVol.js), les rues reprennent une fois posé.
// Local, rien sur le réseau.

const ARRIVE = 18;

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
  hud.innerHTML = '<i>➤</i><span></span><b></b><button aria-label="Arrêter le guidage">✕</button><canvas width="200" height="100" aria-label="Schéma du trajet"></canvas>';
  document.body.appendChild(hud);
  const arrow = hud.querySelector('i'), nameEl = hud.querySelector('span'), distEl = hud.querySelector('b');
  hud.querySelector('button').addEventListener('click', () => stop());
  const mini = hud.querySelector('canvas'), g = mini.getContext('2d');
  function setGlasses(on) {
    glasses = !!on;
    if (phone) hud.classList.toggle('phone-gps', !glasses);
    placer();
  }
  // Sous l'encart de quête et la mission d'intro s'ils sont là ; trop bas (téléphone couché) = compact.
  function placer() {
    if (!phone || glasses) { hud.style.top = ''; return; }
    let top = 0;
    for (const id of ['hud-quest', 'intro-mission']) {
      const q = document.getElementById(id)?.getBoundingClientRect();
      if (q?.height && q.left < 230) top = Math.max(top, Math.round(q.bottom + 8));
    }
    hud.style.top = top ? `${top}px` : '';
    hud.classList.toggle('compact', (top || 84) + 145 > window.innerHeight * 0.62);
  }
  function drawMini(p) {
    if (!g || !phone || glasses) return;
    const w=mini.width, h=mini.height, scale=.48;
    const X=x=>w/2+(x-p.x)*scale, Z=z=>h/2+(z-p.z)*scale;
    g.fillStyle='#132230'; g.fillRect(0,0,w,h);
    g.strokeStyle='#ffc23d'; g.lineWidth=3; g.lineJoin='round'; g.beginPath();
    g.moveTo(X(p.x), Z(p.z));
    for (let k=idx;k<Math.min(route.length,idx+120);k++) g.lineTo(X(route[k][0]),Z(route[k][1]));
    g.stroke();
    if (target) { g.fillStyle='#ffc23d'; g.beginPath(); g.arc(X(target.x),Z(target.z),4,0,Math.PI*2); g.fill(); }
    g.save(); g.translate(w/2,h/2); g.rotate(-(p.yaw ?? 0)); g.fillStyle='#e8f6ff';
    g.beginPath(); g.moveTo(0,-7); g.lineTo(-5,5); g.lineTo(5,5); g.closePath(); g.fill(); g.restore();
    g.fillStyle='#c9d8e6'; g.font='10px system-ui'; g.fillText(bascule.aerien ? 'N ↑ · cap direct' : 'N ↑ · trajet',5,12);
  }

  function plan() {
    const p = getPlayer();
    if (!p || !target) return;
    lastRoute = performance.now();
    if (bascule.aerien) { ctx.guideRoute = route = [[p.x, p.z], [target.x, target.z]]; idx = 0; return; }
    if (!G && ctx.mapGeo) G = buildGraph(ctx.mapGeo);
    route = null;
    if (G?.N) {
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
    target = { x: t.x, z: t.z, label: t.label ?? 'Destination', passage: t.passage };
    const y = Math.max(0, ctx.terrainHeight?.(t.x, t.z) ?? 0);
    solBut = y;
    beam.position.set(t.x, y + 45, t.z);
    beam.visible = true;
    Object.assign(mark, { x: t.x, z: t.z, label: target.label, hidden: false });
    nameEl.textContent = target.label;
    hud.classList.remove('hidden');
    placer();
    plan();
  }
  function stop(msg) {
    target = null; route = null; ctx.guideRoute = null;
    beam.visible = false;
    mark.hidden = true;
    hud.classList.add('hidden');
    if (msg) notify?.(msg);
  }

  // flèche : cap du point visé par rapport au regard (yaw 0 = −z)
  function viser(x, z, p, yaw) {
    const rel = Math.atan2(-(x - p.x), -(z - p.z)) - (yaw ?? 0);
    arrow.style.transform = `rotate(${(-rel * 180) / Math.PI - 90}deg)`;
  }

  let tk = 0, t = 0;
  ctx.updatables.push((dt) => {
    if (!target) return;
    t += dt;
    beam.material.opacity = 0.45 + Math.sin(t * 3) * 0.15;
    beam.visible = !ctx.inHiFi && !state.tournage; // la colonne dorée reste pour tous, lunettes ou pas
    if ((tk += dt) < 0.2) return;
    const pas = tk;
    tk = 0;
    const p = getPlayer();
    if (!p || !route) return;
    if (bascule.maj(p.vol, p.pieds - Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0), pas)) {
      plan();
    }
    const dy = (p.pieds ?? 0) - solBut;
    const dT = Math.hypot(target.x - p.x, target.z - p.z);
    if (!target.passage && arrive(dT, dy, bascule.aerien, ARRIVE)) { stop(`🏁 Tu es arrivé : ${target.label}`); return; }
    if (bascule.aerien) {
      // la flèche se lit sur l'image : cap de la caméra (en avion, on regarde ailleurs)
      route[0] = [p.x, p.z];
      placer();
      drawMini(p);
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
    placer();
    drawMini(p);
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
    viser(aim[0], aim[1], p, p.yaw);
  });

  ctx.guide = { go, stop, setGlasses, get active() { return target; }, get aerien() { return bascule.aerien; } };
  return ctx.guide;
}
