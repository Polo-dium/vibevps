import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { makeGlowSprite } from './utils.js';
import { ARENA, ZEGG } from '../../../shared/arena-layout.js';

// QUÊTE CACHÉE DU MODE ZOMBIES — « LE RÉVEIL DU ROI » (règles : arena.js)
//  1. trois petits Guignols sont planqués en haut des plus hautes piles de
//     conteneurs : une balle chacun (test rayon / sphère sur chaque tir) ;
//     ils ricanent quand on passe à moins de 25 m
//  2. les trois trouvés, Louis XIV s'illumine : tenir au pied de la statue
//     (on y veille tout seul, sans touche) pendant que sa garde déboule
//  3. le Roi se réveille : la horde tombe, l'épée du Roi gratinée pour tous
// Instantané : `ze` [Guignols trouvés (bits), étape 0/1/2, veille 0-100].

const OX = ARENA.OFFSET;

function guignolGeometry() {
  const parts = [];
  const add = (g, c, x, y, z) => {
    g.translate(x, y, z);
    const col = new THREE.Color(c), n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  add(new THREE.CylinderGeometry(0.13, 0.19, 0.34, 10), 0xb3242a, 0, 0.17, 0);   // corps rouge
  add(new THREE.SphereGeometry(0.15, 12, 8), 0xf0c9a0, 0, 0.48, 0);              // tête
  add(new THREE.SphereGeometry(0.035, 6, 4), 0xc9303a, 0, 0.47, -0.145);          // nez
  add(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 12), 0x1d1a18, 0, 0.6, 0);  // bicorne (bas)
  add(new THREE.ConeGeometry(0.11, 0.14, 10), 0x1d1a18, 0, 0.69, 0);
  add(new THREE.SphereGeometry(0.08, 8, 6), 0x3a2416, 0, 0.5, 0.11);             // la queue de cheveux
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6).rotateZ(0.9), 0x7a5a32, 0.17, 0.32, -0.05); // le bâton
  return mergeGeometries(parts);
}

export function createZEgg(ctx, { net, ui, controls, match, audio, getMyId }) {
  const snap = () => match.snap;
  const on = () => Boolean(ctx.inHiFi && snap()?.mode === 'zombie');
  const ze = () => snap()?.ze ?? [0, 0, 0];

  const geo = guignolGeometry();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a1a10 });
  const gones = ZEGG.gones.map(([x, y, z], i) => {
    const g = new THREE.Group();
    g.position.set(OX + x, y, z);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    const glow = makeGlowSprite(0xffd27a, 1.1, 0.35); // faible : on le trouve si on cherche
    glow.position.y = 0.4;
    g.add(m, glow);
    g.visible = false;
    g.userData = { m, glow, i, laughAt: 0 };
    ctx.scene.add(g);
    return g;
  });

  // le Roi illuminé pendant le rituel : anneau au sol + colonne de lumière
  const ring = new THREE.Mesh(new THREE.RingGeometry(ZEGG.king.r - 0.35, ZEGG.king.r, 48), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 1.15, 0.4), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(OX + ZEGG.king.x, 0.12, ZEGG.king.z);
  ring.userData.noShadow = true;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 30, 20, 1, true), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.4, 1.0, 0.35), transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  pillar.position.set(OX + ZEGG.king.x, 15, ZEGG.king.z);
  pillar.userData.noShadow = true;
  ring.visible = pillar.visible = false;
  ctx.scene.add(ring, pillar);

  // une balle dans un Guignol (ctx.bulletHooks, appelé par onBullet de main.js)
  const sentAt = new Map();
  const _c = new THREE.Vector3(), _v = new THREE.Vector3();
  (ctx.bulletHooks ??= []).push((o, d, dist) => {
    if (!on() || ze()[1] !== 0) return;
    for (const g of gones) {
      if (!g.visible) continue;
      _c.copy(g.position); _c.y += 0.38;
      _v.subVectors(_c, o);
      const t = _v.dot(d);
      if (t < 0 || t > dist + 0.5) continue;
      if (_v.lengthSq() - t * t > 0.42 * 0.42) continue;
      const now = performance.now();
      if (now - (sentAt.get(g.userData.i) ?? 0) < 1500) continue;
      sentAt.set(g.userData.i, now);
      net.send({ t: 'zegg', i: g.userData.i });
    }
  });

  // --- HUD du rituel ----------------------------------------------------------------
  const ritEl = document.createElement('div');
  ritEl.id = 'zking';
  ritEl.innerHTML = '<div class="zk-t">👑 Veillez le Roi</div><div class="zd-bar"><i></i></div><div class="zk-s">restez au pied de Louis XIV</div>';
  ritEl.style.display = 'none';
  document.body.appendChild(ritEl);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    if (msg.k === 'zwave' && msg.n === 2 && ze()[1] === 0) {
      match.feed('🎭 On raconte que trois Guignols se planquent tout là-haut, sur les piles du dépôt…');
    } else if (msg.k === 'zegg') {
      const left = ZEGG.gones.length - msg.n;
      match.banner(`<small>${esc(msg.name)} a trouvé un Guignol</small>🎭 ${msg.n} / ${ZEGG.gones.length}<small>${left ? `encore ${left} à dénicher` : 'le Roi s’agite…'}</small>`, 2600);
      audio.announce?.(left ? 'Hé hé hé ! Tu m’as eu !' : 'Le Roi s’agite !');
      audio.reward?.();
    } else if (msg.k === 'zking' && msg.st === 1) {
      match.banner('<small>les trois Guignols sont trouvés</small>👑 Le Roi s’agite<small>tenez 30 s au pied de Louis XIV — sa garde va sortir</small>', 3600);
      audio.zWave?.();
    } else if (msg.k === 'zking' && msg.st === 'garde') {
      match.feed('⚔️ La garde du Roi sort de toutes les portes !');
      audio.zombieGroan?.(1);
    } else if (msg.k === 'zking' && msg.st === 2) {
      match.banner(`<small>${esc(msg.by ?? '')} et la place entière</small>👑 Le Roi se réveille !<small>la horde tombe — l’épée du Roi est à vous, +${ZEGG.reward} pts</small>`, 4200);
      audio.explosion?.();
      audio.reward?.();
      audio.announce?.('Le Roi se réveille !');
      if (!state.arenaOut) match.giveSpecial('epee');
    }
  });

  let kingAt = 0;
  ctx.updatables.push(() => {
    const active = on();
    const [bits, st, prog] = ze();
    const t = performance.now() / 1000, now = performance.now();
    const me = controls.position;
    for (const g of gones) {
      g.visible = active && st === 0 && !(bits & (1 << g.userData.i));
      if (!g.visible) continue;
      g.userData.m.rotation.y = Math.sin(t * 0.8 + g.userData.i) * 0.6;
      g.userData.m.position.y = Math.abs(Math.sin(t * 3 + g.userData.i)) * 0.04;
      g.userData.glow.material.opacity = 0.22 + 0.12 * Math.sin(t * 2.3 + g.userData.i);
      // il ricane quand on passe tout près (un indice à l'oreille)
      const d = Math.hypot(me.x - g.position.x, me.z - g.position.z);
      if (d < 25 && now - g.userData.laughAt > 14000) {
        g.userData.laughAt = now;
        audio.announce?.('Hé hé hé…');
      }
    }
    const rit = active && st === 1;
    ring.visible = pillar.visible = rit;
    if (rit) {
      ring.material.opacity = 0.4 + 0.2 * Math.sin(t * 4);
      pillar.material.opacity = 0.08 + 0.12 * (prog / 100);
      const inside = Math.hypot(me.x - (OX + ZEGG.king.x), me.z - ZEGG.king.z) < ZEGG.king.r && me.y < 1.6;
      if (inside && !state.arenaOut && !state.zDown && now - kingAt > 250) { kingAt = now; net.send({ t: 'zking' }); }
      ritEl.querySelector('i').style.width = `${prog}%`;
      ritEl.querySelector('.zk-s').textContent = inside ? 'tenez bon, le Roi se réveille…' : 'restez au pied de Louis XIV';
    }
    ritEl.style.display = rit ? '' : 'none';
  });
}
