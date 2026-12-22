import * as THREE from 'three';
import { state } from '../state.js';
import { touchesXZ } from '../player/colShape.js';
import { SURVIE, dansLeDos, volBouteille, parLaPorte, regardBarre } from '../../../shared/survie.js';

// NUIT DE SURVIE (22/12/2026) : ce que le joueur peut faire contre l'invasion
// autrement qu'en tirant. Créé par world/invasion.js, tout est local.
//  - ÉLIMINATION DISCRÈTE : E dans le dos d'un zombie qui ne t'a pas repéré, sans
//    arme et sans un bruit ;
//  - BOUTEILLES (A sur un clavier français, bouton 🍾) : elles se brisent et
//    attirent ceux qui ne te voient pas ; sur une voiture garée, l'ALARME part ;
//  - REFUGES (`ctx.refuges`, posés par arcade.js, cathedrale…) : on cloue des
//    planches en travers de la porte, les zombies qui te cherchent les arrachent.
// Un refuge : { id, nom, x, y, z, nx, nz (vers dehors), w, h, dedans(x, z) }.
export function createSurvie(ctx, { zombies, tuer, bruit, notify, audio, impact, estActif }) {
  let bouteilles = 0, vol = null, coupT = 0, horloge = 0, clouT = 0, discrets = 0, compte = 0;
  const refuges = () => ctx.refuges ?? [];
  const joueurA = (r) => { const p = ctx.playerPos(); return r.dedans(p.x, p.z) && Math.abs(p.y - r.y) < 4; };

  // --- Bouton et compteur (le même au doigt et à la souris) ---------------------
  const el = document.createElement('button');
  el.id = 'survie-hud';
  el.type = 'button';
  el.style.display = 'none';
  document.body.appendChild(el);
  const tactile = matchMedia('(pointer: coarse)').matches;
  let vuB = -1;
  function hud() {
    const on = estActif() && !ctx.inHiFi && !state.driving;
    el.style.display = on ? '' : 'none';
    if (vuB !== bouteilles) { vuB = bouteilles; el.textContent = `🍾 ${bouteilles}${tactile ? '' : ' · A'}`; el.classList.toggle('vide', !bouteilles); }
  }
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); lancer(); });
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyQ' || e.repeat || !estActif() || ctx.inHiFi || state.driving || state.overlayOpen || state.chatOpen || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return;
    lancer();
  });

  // --- Bouteille ------------------------------------------------------------------
  const verre = new THREE.MeshLambertMaterial({ color: 0x2f6b3a, emissive: 0x0c2412 });
  const mesh = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.038, 0], [0.04, 0.02], [0.04, 0.17], [0.014, 0.23], [0.014, 0.3], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y - 0.12)), 10), verre);
  mesh.visible = false;
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true;
  ctx.scene.add(mesh);
  const _d = new THREE.Vector3();
  function lancer() {
    if (vol || !estActif()) return;
    if (!bouteilles) { notify?.('🍾 Plus de bouteille — une de plus tous les 4 zombies, ou à chaque élimination dans le dos.'); return; }
    bouteilles--;
    ctx.camera.getWorldDirection(_d);
    const o = ctx.camera.getWorldPosition(new THREE.Vector3());
    const a = Math.asin(Math.max(-1, Math.min(1, _d.y))) + SURVIE.monte, h = Math.atan2(_d.z, _d.x);
    vol = { x: o.x + _d.x * 0.5, y: o.y - 0.1, z: o.z + _d.z * 0.5, vx: Math.cos(a) * Math.cos(h) * SURVIE.jet, vy: Math.sin(a) * SURVIE.jet, vz: Math.cos(a) * Math.sin(h) * SURVIE.jet, t: 0 };
    mesh.visible = true;
    audio?.castWhoosh?.();
    hud();
  }
  function touche(x, y, z) {
    if (y <= (ctx.terrainHeight?.(x, z) ?? 0) + 0.03) return { sol: true };
    for (const b of ctx.colliders.nearby(x, z, 0.2)) {
      if (b.poly || b.maxY < y || b.minY > y) continue;
      if (touchesXZ(b, x, z, 0.03)) return b;
    }
    return null;
  }
  // alarmes : deux clignotants additifs, un seul lot réutilisé
  let alarme = null;
  const halo = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,190,90,1)'); r.addColorStop(0.3, 'rgba(255,130,20,.6)'); r.addColorStop(1, 'rgba(255,110,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const feux = [0, 1].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(1.5); s.visible = false; s.userData.noShadow = s.userData.noCull = true; ctx.scene.add(s); return s;
  });
  function briser(b, quoi) {
    mesh.visible = false;
    const pp = ctx.playerPos(), v = Math.max(0.1, 1 - Math.hypot(b.x - pp.x, b.z - pp.z) / 50);
    audio?.verre?.(v);
    for (let i = 0; i < 3; i++) impact?.([b.x, b.y, b.z]);
    bruit(b.x, b.z, SURVIE.verre, 0.05);
    if (quoi.car) {
      const [cx, cz, cap, hl] = quoi.obb ?? [(quoi.minX + quoi.maxX) / 2, (quoi.minZ + quoi.maxZ) / 2, 0, 1.9];
      alarme = { x: cx, z: cz, t: 0, bip: 0 };
      feux.forEach((s, i) => s.position.set(cx - Math.sin(cap) * (i ? hl : -hl), quoi.minY + 0.75, cz - Math.cos(cap) * (i ? hl : -hl)));
      notify?.('🚨 L’alarme hurle — ils y vont tous, file !');
    }
  }

  // --- Dans le dos ------------------------------------------------------------------
  let cible = null;
  const dos = { id: 'dos',
    x: 0, z: 0, r: 2.4, label: 'E — Lui tordre le cou 🤫',
    when: () => cible != null,
    action: () => {
      const zb = cible;
      if (!zb || zb.dead || coupT > 0) return;
      coupT = 0.5; cible = null; discrets++;
      if (!audio?.swingOf?.('couteau')) audio?.thud?.();
      tuer(zb);
      gagner(1);
    },
  };
  ctx.interactables.push(dos);
  function chercherDos() {
    cible = null;
    if (!estActif() || ctx.inHiFi || state.driving || coupT > 0) return;
    const p = ctx.playerPos();
    let best = 9;
    for (const zb of zombies) {
      if (zb.dead || zb.kind === 'boss' || zb.esprit.etat === 'chasser') continue;
      const g = zb.g.position;
      if (Math.abs(g.y - p.y) > 1 || !dansLeDos(g.x, g.z, zb.g.rotation.y, p.x, p.z)) continue;
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (d < best) { best = d; cible = zb; }
    }
    if (cible) { dos.x = p.x; dos.z = p.z; } // (à zéro mètre : passe devant toute autre invite)
  }
  function gagner(n) {
    const avant = bouteilles;
    bouteilles = Math.min(SURVIE.bouteillesMax, bouteilles + n);
    if (bouteilles > avant) hud();
  }

  // --- Planches ---------------------------------------------------------------------
  const MAX = 4 * SURVIE.planches;
  let planches = null;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function poser() {
    if (!planches) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 32;
      const g = c.getContext('2d'); g.fillStyle = '#8f6a40'; g.fillRect(0, 0, 256, 32);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${i % 3 ? '60,38,18' : '190,150,100'},.28)`; g.fillRect((i * 53) % 256 - 30, (i * 7) % 32, 60 + (i * 31) % 120, 1); }
      g.fillStyle = '#3a3a3a'; for (const x of [8, 16, 240, 248]) for (const y of [9, 22]) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      planches = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.24, 0.05), new THREE.MeshLambertMaterial({ map: t, emissive: 0x1c1208 }), MAX);
      planches.frustumCulled = false; planches.userData.noCull = true; planches.name = 'refuges-planches';
      ctx.scene.add(planches);
    }
    let n = 0;
    for (const r of refuges()) for (let i = 0; i < r.n && n < MAX; i++) {
      const h = Math.sin(i * 12.9 + r.x) * 0.5;
      _e.set(0, Math.atan2(r.nx, r.nz), h * 0.14);
      _p.set(r.x + r.nx * (0.06 + (i % 2) * 0.06), r.y + 0.35 + i * 0.4, r.z + r.nz * (0.06 + (i % 2) * 0.06));
      planches.setMatrixAt(n++, _m.compose(_p, _q.setFromEuler(_e), _s.set(r.w + 0.5, 1, 1)));
    }
    planches.count = n;
    planches.visible = n > 0;
    planches.instanceMatrix.needsUpdate = true;
  }
  const invites = new Map();
  function preparer() {
    for (const r of refuges()) {
      if (invites.has(r)) continue;
      r.n ??= 0;
      const it = { id: 'clouer',
        x: r.x, z: r.z, y0: r.y - 1.5, y1: r.y + 3, r: Math.max(2.2, r.w * 0.5 + 0.4), label: '',
        when: () => { const ok = estActif() && !ctx.inHiFi && joueurA(r) && r.n < SURVIE.planches; if (ok) it.label = `E — Clouer une planche (${r.n} / ${SURVIE.planches})`; return ok; },
        action: () => {
          if (clouT > 0 || r.n >= SURVIE.planches) return;
          clouT = SURVIE.clouer; r.n++;
          audio?.plank?.(true, 0.8);
          bruit(r.x, r.z, SURVIE.marteau);
          poser();
          if (r.n === SURVIE.planches) notify?.('🪵 Porte barricadée. Plus un bruit : ils finiront par t’oublier.');
        },
      };
      invites.set(r, it);
      ctx.interactables.push(it);
    }
  }

  return {
    debut() {
      bouteilles = SURVIE.bouteilles; discrets = 0; compte = 0; vuB = -1;
      preparer();
      const p = ctx.playerPos(), R = refuges().map((r) => [Math.hypot(r.x - p.x, r.z - p.z), r]).sort((a, b) => a[0] - b[0])[0];
      if (R && R[0] < 900) setTimeout(() => estActif() && notify?.(`🪵 Refuge le plus proche : ${R[1].nom}, à ${Math.round(R[0] / 10) * 10} m. Dans leur dos, E : pas un bruit. 🍾 pour les attirer ailleurs.`), 6000);
      hud();
    },
    fin() {
      vol = null; alarme = null; cible = null; mesh.visible = false;
      for (const s of feux) s.visible = false;
      for (const r of refuges()) r.n = 0;
      if (planches) poser();
      hud();
    },
    elimine() { if (++compte % SURVIE.tousLes === 0) gagner(1); },
    actif: estActif,
    get discrets() { return discrets; },
    get bouteilles() { return bouteilles; },
    get alarme() { return !!alarme; },
    lancer,
    // regard d'un zombie : une porte barricadée cache
    cache: (ax, az, bx, bz) => refuges().some((r) => r.n > 0 && regardBarre(r, ax, az, bx, bz)),
    refugeDe: (x, z, y) => refuges().find((r) => (y == null || Math.abs(y - r.y) < 4) && r.dedans(x, z)) ?? null,
    // déplacement d'un zombie dont le but est de l'autre côté d'une porte :
    // null = rien à faire ; 'va' = but remplacé (out) ; 'franchit' ; 'arrache'
    porte(zb, but, dt, vitesse, out) {
      const g = zb.g.position;
      // engagé dans la porte : il va jusqu'au bout, sans tâter les montants
      const f = zb.franchit;
      if (f) {
        const dx = f.x - g.x, dz = f.z - g.z, d = Math.hypot(dx, dz), pas = Math.max(1.2, vitesse) * dt;
        if (d <= pas || d > 5) zb.franchit = null;
        else { g.x += (dx / d) * pas; g.z += (dz / d) * pas; zb.g.rotation.y = Math.atan2(-dx, -dz); return 'franchit'; }
      }
      for (const r of refuges()) {
        if (Math.abs(g.y - r.y) > 4 || Math.hypot(g.x - r.x, g.z - r.z) > 90) continue;
        const c = parLaPorte(r, g.x, g.z, but.x, but.z);
        if (!c) continue;
        if (!c.seuil) { out.x = c.x; out.z = c.z; return 'va'; }
        zb.g.rotation.y = Math.atan2(-c.sx, -c.sz);
        if (r.n > 0) {
          zb.arracheT = (zb.arracheT ?? SURVIE.arracher) - dt;
          if (zb.arracheT <= 0 && horloge >= (r.prete ?? 0)) { // (la porte est étroite : ils se gênent)
            r.prete = horloge + SURVIE.entre;
            zb.arracheT = SURVIE.arracher * (zb.kind === 'bouchon' ? 0.5 : 1);
            r.n--; poser();
            zb.human.zombieSwipe?.();
            const p = ctx.playerPos();
            audio?.plank?.(false, Math.max(0.15, 1 - Math.hypot(p.x - r.x, p.z - r.z) / 40));
            if (joueurA(r) && r.n === 0) notify?.('🧟 La barricade a cédé !');
          }
          return 'arrache';
        }
        zb.franchit = { x: c.ox, z: c.oz };
        return 'franchit';
      }
      return null;
    },
    tick(dt) {
      horloge += dt;
      coupT = Math.max(0, coupT - dt); clouT = Math.max(0, clouT - dt);
      hud();
      chercherDos();
      if (vol) {
        vol.t += dt;
        const q = volBouteille(vol, dt, touche);
        mesh.position.set(vol.x, vol.y, vol.z);
        mesh.rotation.set(vol.t * 9, 0, vol.t * 6);
        if (q || vol.t > 6) { const b = vol; vol = null; briser(b, q ?? { sol: true }); }
      }
      if (alarme) {
        alarme.t += dt; alarme.bip -= dt;
        const on = Math.floor(alarme.t * 2.4) % 2 === 0;
        for (const s of feux) s.visible = on && alarme.t < SURVIE.alarmeDuree;
        if (alarme.bip <= 0) {
          alarme.bip = 0.83;
          const p = ctx.playerPos();
          audio?.alarme?.(Math.max(0, 1 - Math.hypot(alarme.x - p.x, alarme.z - p.z) / 90));
          bruit(alarme.x, alarme.z, SURVIE.alarme, 0.03);
        }
        if (alarme.t > SURVIE.alarmeDuree) { alarme = null; for (const s of feux) s.visible = false; }
      }
    },
  };
}
