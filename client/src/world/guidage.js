// GUIDAGE LASER DU RAFALE (24/12/2026, idée de Polo) : au sol, un gone sort ses
// jumelles et pose un point laser ; tout son crew le voit, et le Rafale d'un allié
// peut y larguer une bombe qui se guide dessus. Règles et vol de la bombe :
// shared/guidage.js (pur) ; validation et relais : server/src/laser.js.
// Lyon seulement (ni montagne, ni arène). Son propre laser sert aussi au Rafale.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LASER, fenetre, pasBombe, tempsChute } from '../../../shared/guidage.js';
import { QUARTIER, quartierAt } from '../../../shared/quartiers.js';
import '../ui/guidage.css';

let geoBombe = null, matBombe = null;
/** bombe guidée : corps tourné, optique de verre, gouvernes en croix ; nez en −z, 3 m */
export function creerBombe() {
  if (!geoBombe) {
    const parts = [], col = new THREE.Color();
    const piece = (g, hex) => {
      const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, t = new Float32Array(n * 3);
      col.set(hex); for (let i = 0; i < n; i++) col.toArray(t, i * 3);
      for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
      q.setAttribute('color', new THREE.BufferAttribute(t, 3)); parts.push(q);
    };
    const tour = (pts) => new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), 16).rotateX(-Math.PI / 2);
    piece(tour([[-1.15, 0.13], [-0.9, 0.2], [-0.4, 0.23], [0.45, 0.23], [0.85, 0.17], [1.0, 0.15]]), 0x4b5648); // corps kaki (z compté vers le nez)
    piece(tour([[-1.4, 0], [-1.4, 0.15], [-1.12, 0.15]]), 0x2f3533);
    piece(tour([[1.0, 0.15], [1.28, 0.14], [1.38, 0.1], [1.45, 0]]), 0x1c2226); // autodirecteur
    piece(tour([[0.6, 0.212], [0.68, 0.2]]), 0xe0b13a); // bague jaune
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      piece(new THREE.BoxGeometry(0.02, 0.24, 0.2).translate(0, 0.24, -1.1).rotateZ(a), 0x39413b);
      piece(new THREE.BoxGeometry(0.024, 0.42, 0.42).translate(0, 0.33, 1.12).rotateZ(a), 0x39413b);
    }
    geoBombe = mergeGeometries(parts);
    matBombe = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    matBombe.defines = { NO_SNOW: '' };
  }
  const m = new THREE.Mesh(geoBombe, matBombe);
  m.frustumCulled = false; m.userData.noShadow = true;
  return m;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), AV = new THREE.Vector3(0, 0, -1);
export function orienterBombe(mesh, v) { mesh.quaternion.setFromUnitVectors(AV, _d.set(...v).normalize()); }

export function createGuidage(ctx, { camera, controls, net, notify, audio, isTouch, getMyId }) {
  const PRES = 12; // m
  const lasers = new Map(), chutes = []; // id → { p, name, fin, sprite, marque } ; bombes des autres
  const moi = (id) => id === getMyId();

  // ---------- le point rouge, posé sur le monde
  const toile = document.createElement('canvas'); toile.width = toile.height = 64;
  { const g = toile.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.16, '#ff9a86'); r.addColorStop(0.34, 'rgba(255,40,20,.75)'); r.addColorStop(1, 'rgba(255,20,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const tex = new THREE.CanvasTexture(toile); tex.colorSpace = THREE.SRGBColorSpace;
  const matPoint = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const point = (p) => { const s = new THREE.Sprite(matPoint); s.position.set(...p); s.userData.noCull = true; ctx.scene.add(s); return s; };
  // faisceau du poseur, une seconde
  const ligne = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  ligne.frustumCulled = false; ligne.visible = false; ctx.scene.add(ligne);

  const lieu = (p) => QUARTIER[quartierAt(p[0], p[2])]?.nom ?? 'Lyon';
  const dit = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`);

  function retirer(id) {
    const l = lasers.get(id); if (!l) return null;
    ctx.scene.remove(l.sprite); const k = ctx.mapMarks.indexOf(l.marque); if (k >= 0) ctx.mapMarks.splice(k, 1);
    lasers.delete(id); return l;
  }
  function ajouter({ id, name, p, ms }) {
    const avant = retirer(id), marque = { emoji: '🎯', color: '#ff5a4a', x: p[0], z: p[2], label: moi(id) ? 'Mon laser' : `Laser ${name}` };
    (ctx.mapMarks ??= []).push(marque);
    lasers.set(id, { id, name, p, fin: performance.now() + ms, sprite: point(p), marque });
    if (moi(id)) notify(ctx.myCrew?.() ? '🎯 Laser posé : ton crew le voit. Le premier Rafale allié peut larguer dessus.' : '🎯 Laser posé. Sans crew, toi seul le vois : prends le Rafale, ou choisis un crew (☰ → Social).', 6000);
    else if (!avant) { notify(`🎯 ${name} a posé un laser : ${lieu(p)}${controls.vehicle?.jet ? '. Suis le losange et largue !' : '. Il faut un Rafale !'}`, 6000); audio.bipLaser?.(1); }
  }
  net.on('laser', ajouter);
  net.on('laserFin', (m) => {
    const l = retirer(m.id); if (!l) return;
    if (m.but) notify(`💥 COUP AU BUT ! ${m.par}${m.par === l.name ? '' : ` sur le laser de ${moi(m.id) ? 'toi' : l.name}`}${m.elim ? ` · ${m.elim} élimination${m.elim > 1 ? 's' : ''}` : ''}`, 6000);
    else if (moi(m.id)) notify('🎯 Ton laser s’est éteint.', 3000);
  });
  net.on('laserVu', ({ p }) => {
    const s = point(p); notify('🔴 Un point laser danse à côté de toi… cours !', 5000); audio.bipLaser?.(1);
    setTimeout(() => ctx.scene.remove(s), 25000);
  });

  // ---------- au sol : viser aux jumelles et poser
  const visee = document.createElement('div'); visee.id = 'laser-visee';
  const bouton = document.createElement('button'); bouton.id = 'bt-laser'; bouton.textContent = '🎯 LASER';
  // (à Lyon, au doigt, rien ne permettait de ranger les jumelles sans rouvrir le menu)
  const ranger = document.createElement('button'); ranger.id = 'bt-laser-fin'; ranger.textContent = '✕'; ranger.title = 'Ranger les jumelles';
  document.body.append(visee, bouton, ranger);
  let but = null, dernier = -1e9, tv = 0;
  const possible = () => !ctx.ville && !ctx.inHiFi && !ctx.dansCoco && !ctx.inPocket?.(controls.position.x, controls.position.z);
  const actif = () => Boolean(ctx.voyage?.jumellesOn) && possible();
  function mesurer() {
    camera.getWorldPosition(_o); camera.getWorldDirection(_d);
    let d = ctx.worldHit?.(_o, _d, LASER.portee) ?? Infinity;
    // une balustrade, un muret : sa boîte de collision monte plus haut que la pierre. On passe
    // par-dessus, sauf si c'est un vrai mur (encore plein 2,5 m plus haut)
    if (d < PRES) {
      _e.copy(_o).y += 2.5;
      if ((ctx.worldHit(_e, _d, PRES) ?? Infinity) >= PRES) d = PRES + (ctx.worldHit(_e.copy(_o).addScaledVector(_d, PRES), _d, LASER.portee - PRES) ?? Infinity);
    }
    but = d < LASER.portee ? { d, p: _o.clone().addScaledVector(_d, d - 0.15).toArray().map((v) => Math.round(v * 10) / 10) } : null;
    return but;
  }
  function poser() {
    if (!actif()) return false;
    const now = performance.now();
    if (now - dernier < LASER.delai) return true;
    if (!mesurer()) { notify('🎯 Rien à cette distance : vise un mur, un toit ou le sol, à moins de 1,6 km.', 3000); return true; }
    dernier = now; net.send({ t: 'laser', p: but.p }); audio.bipLaser?.(0);
    const a = ligne.geometry.attributes.position; a.setXYZ(0, _o.x + 0.12, _o.y - 0.12, _o.z); a.setXYZ(1, ...but.p); a.needsUpdate = true; ligne.material.opacity = 0.7; ligne.visible = true;
    return true;
  }
  // (en capture : dans les jumelles, le clic pose le laser et ne sort pas l'arme)
  addEventListener('mousedown', (e) => { if (e.button === 0 && actif() && !e.target?.closest?.('#jumelles-zoom, button, input') && poser()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  bouton.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); poser(); });
  ranger.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ctx.voyage?.jumelles(false); });
  for (const q of [bouton, ranger]) for (const ev of ['touchstart', 'pointerdown']) q.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  // ---------- en l'air : le losange du pilote
  const vol = document.createElement('div'); vol.id = 'laser-vol'; vol.innerHTML = '<i></i><b></b><span></span>';
  document.body.append(vol);
  const [, gros, petit] = vol.children;
  let etat = '', bip = 0, enVol = null; // enVol : sa propre bombe { p, v, c }
  /** vitesse qu'aurait la bombe larguée maintenant (même calcul que aviation.js) */
  const vBombe = (v) => { _e.copy(AV).applyQuaternion(v.orientation).multiplyScalar(Math.max(35, v.speed * 0.96)); return [_e.x, _e.y - 5, _e.z]; };
  /** le laser que suivrait une bombe : dans la fenêtre d'abord, sinon le plus proche devant */
  function choisir(p, v) {
    let best = null;
    for (const l of lasers.values()) {
      const dx = l.p[0] - p[0], dz = l.p[2] - p[2], d = Math.hypot(dx, dz) || 1, devant = (dx * v[0] + dz * v[2]) / d / (Math.hypot(v[0], v[2]) || 1);
      const f = fenetre(p, v, l.p), note = (f.etat === 'larguer' ? 1e6 : 0) + (devant > 0.5 ? 1e5 : 0) - d;
      if (!best || note > best.note) best = { l, f, d, devant, note };
    }
    return best;
  }
  function pilote(dt) {
    const v = controls.vehicle;
    if (!v?.jet || !v.orientation || (!lasers.size && !enVol)) { if (etat !== null) { vol.style.display = 'none'; etat = null; } return; }
    const p = controls.position.toArray(), b = enVol?.c ? null : choisir(p, vBombe(v)), c = enVol?.c ?? b?.l.p;
    if (!c) { vol.style.display = 'none'; etat = null; return; }
    camera.updateMatrixWorld(); // (la pose de cette image)
    _e.set(...c); const loin = Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]);
    const derriere = _d.copy(_e).applyMatrix4(camera.matrixWorldInverse).z > -0.1;
    _e.project(camera); let x = _e.x, y = _e.y; if (derriere) { x = -x; y = -Math.abs(y) - 1; }
    const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.72), bord = derriere || k > 1; if (bord) { x /= k || 1; y /= k || 1; }
    vol.style.display = 'block'; vol.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - y) / 2 * innerHeight).toFixed(1)}px) translateX(-50%)`;
    const e = enVol ? 'chute' : b.f.etat;
    vol.classList.toggle('bord', bord); vol.classList.toggle('larguer', e === 'larguer');
    const mot = e === 'chute' ? `IMPACT ${tempsChute(enVol.p[1], enVol.v[1], c[1]).toFixed(0)} s` : e === 'larguer' ? (isTouch ? 'LARGUE !' : 'LARGUE ! [K]') : e === 'bas' ? 'PLUS HAUT' : e === 'depasse' ? 'DÉPASSÉ' : 'APPROCHE';
    if (gros.textContent !== mot) gros.textContent = mot;
    const bas = `${enVol ? 'BOMBE' : `LASER ${b.l.name}`} · ${dit(loin)}`; if (petit.textContent !== bas) petit.textContent = bas;
    bip -= dt; if (e === 'larguer' && (bip <= 0 || etat !== e)) { audio.bipLaser?.(2); bip = 0.42; }
    etat = e;
  }

  /** une bombe des autres tombe : même calcul que chez le pilote */
  net.on('largue', ({ p, v, c }) => { const mesh = creerBombe(); ctx.scene.add(mesh); chutes.push({ mesh, p: [...p], v: [...v], c, t: 14, siffle: false }); });
  net.on('explosion', ({ p }) => { for (let i = chutes.length - 1; i >= 0; i--) if (Math.hypot(chutes[i].p[0] - p[0], chutes[i].p[2] - p[2]) < 90) { ctx.scene.remove(chutes[i].mesh); chutes.splice(i, 1); } });

  ctx.updatables.push((dt) => {
    const now = performance.now(), A = actif();
    if (visee.style.display !== (A ? 'block' : 'none')) { visee.style.display = A ? 'block' : 'none'; bouton.style.display = ranger.style.display = A && isTouch ? 'block' : 'none'; }
    if (A && (tv -= dt) <= 0) {
      tv = 0.2; mesurer(); const att = Math.ceil((LASER.delai - (now - dernier)) / 1000);
      visee.innerHTML = but ? `${dit(but.d)}<small>${att > 0 ? `laser prêt dans ${att} s` : isTouch ? '🎯 pose le laser pour le Rafale' : 'CLIC : poser un laser pour le Rafale'}</small>` : '– – –';
      bouton.disabled = att > 0;
    }
    if (ligne.visible) { ligne.material.opacity -= dt * 0.7; if (ligne.material.opacity <= 0) ligne.visible = false; }
    for (const l of lasers.values()) {
      if (now > l.fin + 4000) { retirer(l.id); continue; }
      const d = camera.position.distanceTo(l.sprite.position); l.sprite.scale.setScalar(Math.max(0.5, d * 0.011 / (camera.zoom || 1)) * (0.8 + 0.2 * Math.sin(now * 0.02)));
    }
    for (let i = chutes.length - 1; i >= 0; i--) {
      const b = chutes[i]; pasBombe(b.p, b.v, b.c, Math.min(dt, 0.05)); b.t -= dt;
      b.mesh.position.set(...b.p); orienterBombe(b.mesh, b.v);
      const sol = ctx.terrainHeight?.(b.p[0], b.p[2]) ?? 0;
      if (!b.siffle && tempsChute(b.p[1], b.v[1], sol) < 1.1) { b.siffle = true; const d = Math.hypot(b.p[0] - controls.position.x, b.p[2] - controls.position.z); if (d < 320) audio.whistle(1 - d / 340); }
      if (b.p[1] < sol - 1 || b.t <= 0) { ctx.scene.remove(b.mesh); chutes.splice(i, 1); }
    }
    pilote(dt);
  });

  return (ctx.guidage = {
    lasers, poser, mesurer,
    /** largage : rend le point visé (ou null) et prévient ceux d'en dessous */
    larguer(p, v) {
      const b = choisir(p, v), l = b && (b.f.etat === 'larguer' || b.devant > 0.5) ? b.l : null;
      net.send({ t: 'largue', p, v, ...(l && { c: l.p }) });
      enVol = { p, v, c: l?.p ?? null, id: l?.id }; // (mêmes tableaux que la bombe : aviation.js les fait avancer)
      return l?.p ?? null;
    },
    fini() { enVol = null; },
    injecter: ajouter, // (bancs)
  });
}
