import * as THREE from 'three';
import { ARENA, CANS, arenaBoxes } from '../../../shared/arena-layout.js';
import { DEMO, demoPanneaux, construireDemo, rayonDemo } from '../../../shared/arena-demo.js';

// MODE DÉMOLITION DE L'ARÈNE — côté client (17/12/2026, demande de Polo).
// Les ouvrages de béton (mur central, QG de chaque camp : shared/arena-demo.js)
// sont des morceaux de Voronoï simulés par Jolt (destruction/structure.js),
// chargé À LA DEMANDE à la première manche de démolition (~3 Mo) : rien
// n'est téléchargé tant qu'on ne joue pas ce mode.
//
// Le SERVEUR décide de tout ce qui tombe (messages `dmo` : arrachés `f`,
// effondrés `c` ; `dmoAll` : rattrapage / reconstruction) ; le client fait
// voler les gravats et tient à jour les colliders des morceaux encore en
// place (marche, balles, roquettes, rebonds des grenades : ctx.nadeBoxes).
// Roquettes : `rkt` (client → serveur au départ du tir, serveur → autres
// joueurs pour voir la roquette voler).
//
// Conteneurs : cosmétique et local. Une explosion ou une rafale à portée
// remplace un conteneur posé au sol par sa version en TÔLE déformable
// (destruction/conteneur.js : bosses, pétales, portes arrachées), 10 au
// plus ; tout est remis à la manche suivante.

const OX = ARENA.OFFSET;
const MAX_CABOSSES = 10;

export function createDemolition(ctx, { net, audio, getMyId }) {
  const D = construireDemo();
  const enPlace = new Uint8Array(D.n).fill(1); // miroir de l'état du serveur
  let mode = null, st = null, actif = false;
  let M = null, chargement = null;
  // COLLIDERS : un par case de ~1 m × 1,15 m de chaque pan de mur (union des
  // morceaux dont le centre y tombe), retiré quand sa case est vide — un par
  // morceau en faisait ~950 dans la grille (marche de rayon et collisions
  // qui parcourent des centaines de boîtes). Balles et roquettes testent les
  // morceaux exacts (rayExtra). `noClimb` : ni marche automatique ni
  // escalade sur le béton (17/12/2026, retour de Polo : les cases d'un pan
  // ne sont pas à la même hauteur, on montait le mur du QG comme un escalier
  // puis on tombait dedans par le toit) ; le TOIT a ses cases lui aussi :
  // on peut s'y poser depuis un conteneur, on ne passe au travers qu'une
  // fois qu'il est cassé.
  const cases = new Map(), caseDe = new Int32Array(D.n).fill(-1), liste = [];
  D.pieces.forEach((P, i) => {
    const pn = D.panneaux[P.panneau];
    const key = P.panneau * 10000 + Math.floor((P.cell.cx + pn.w / 2) / 1.0) * 100 + Math.floor(P.cell.cy / 1.15);
    let c = cases.get(key);
    if (!c) { c = { n: 0, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], col: null, membres: [] }; cases.set(key, c); liste.push(c); }
    for (let k = 0; k < 3; k++) { c.b[k] = Math.min(c.b[k], P.b[k]); c.b[k + 3] = Math.max(c.b[k + 3], P.b[k + 3]); }
    c.membres.push(i);
    caseDe[i] = liste.length - 1;
  });
  const pending = []; // impacts à jouer sur les conteneurs : { at, p, d }
  const fusees = [];  // roquettes des autres en vol

  // ---------- construction (une fois) ----------
  async function construire() {
    const [{ chargerJolt, creerMonde, creerStructure }, { creerEffets }, { creerConteneur }, { BANDES, atlas }] = await Promise.all([
      import('../destruction/structure.js'), import('../destruction/effets.js'),
      import('../destruction/conteneur.js'), import('../destruction/atlas.js'),
    ]);
    const Jolt = await chargerJolt();
    const groupe = new THREE.Group();
    groupe.name = 'demolition';
    const monde = creerMonde(Jolt);
    monde.boite(0, -0.5, 0, ARENA.W / 2, 0.5, ARENA.D / 2); // dalle
    // décor fixe de l'arène : les gravats rebondissent dessus
    for (const b of arenaBoxes()) {
      monde.boite((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2,
        Math.max(0.02, (b.x1 - b.x0) / 2), Math.max(0.02, (b.y1 - b.y0) / 2), Math.max(0.02, (b.z1 - b.z0) / 2));
    }
    const materiau = new THREE.MeshStandardMaterial({
      map: atlas({ qg: 'QG — DRAPEAU À L’INTÉRIEUR', mur: 'ZONE 69 — DÉMOLITION AUTORISÉE' }), roughness: 0.92, metalness: 0,
    });
    const _q = new THREE.Quaternion(), _e = new THREE.Euler();
    const panneaux = demoPanneaux().map((pn) => {
      const [v0, v1] = BANDES[pn.bande];
      return {
        w: pn.w, h: pn.h, t: pn.t, taille: pn.taille, seed: pn.seed, bas: 1.6, sol: pn.sol, portee: pn.portee, v0, v1,
        // la peinture garde ses proportions : répétée le long du mur central (55 m)
        repU: pn.bande === 'mur' ? Math.max(1, Math.round(pn.w / (pn.h * 2.6))) : 1,
        matrice: new THREE.Matrix4().compose(new THREE.Vector3(...pn.o), _q.setFromEuler(_e.set(pn.pitch, pn.yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)),
      };
    });
    const structure = creerStructure(monde, groupe, panneaux, materiau, { bandeInt: BANDES.int });
    if (structure.n !== D.n) console.warn('[démolition] numérotation différente du serveur', structure.n, D.n);
    const effets = creerEffets(groupe);
    // la roquette des autres (corps + flamme), recyclée
    const fuseeGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.75, 8).rotateX(Math.PI / 2);
    const fuseeMat = new THREE.MeshLambertMaterial({ color: 0x7f8b75 });
    const flammeMat = new THREE.SpriteMaterial({ color: 0xffb23e, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    return { Jolt, monde, structure, effets, groupe, creerConteneur, fuseeGeo, fuseeMat, flammeMat, cabosses: new Map() };
  }

  // ---------- colliders des morceaux en place ----------
  // (re)compte les cases : collider posé tant qu'un morceau y tient
  function majColliders() {
    for (const c of liste) {
      let n = 0;
      if (actif) for (const i of c.membres) n += enPlace[i];
      c.n = n;
      if (n && !c.col) {
        const b = c.b;
        c.col = { minX: OX + b[0], maxX: OX + b[3], minY: b[1], maxY: b[4], minZ: b[2], maxZ: b[5], demo: true, noClimb: true };
        ctx.colliders.push(c.col);
      } else if (!n && c.col) { ctx.colliders.remove?.(c.col); c.col = null; }
    }
  }
  function retirer(i) {
    const k = caseDe[i];
    if (k < 0) return;
    const c = liste[k];
    if (c.col && --c.n <= 0) { ctx.colliders.remove?.(c.col); c.col = null; }
  }
  // balles et roquettes : premier morceau en place touché (repère monde)
  ctx.rayExtra = (o, d, max) => {
    if (!actif) return Infinity;
    const a = [o.x - OX, o.y, o.z], b = [a[0] + d.x * max, a[1] + d.y * max, a[2] + d.z * max];
    const h = rayonDemo(D, enPlace, a, b);
    return h.i < 0 ? Infinity : h.t * max;
  };
  // boîtes des grenades (décor + béton en place) recalculées à chaque changement
  let baseBoxes = null;
  function majNades() {
    if (!actif) { ctx.nadeBoxes = null; return; }
    baseBoxes ??= arenaBoxes();
    const out = baseBoxes.slice();
    for (let i = 0; i < D.n; i++) {
      if (!enPlace[i]) continue;
      const b = D.pieces[i].b;
      out.push({ x0: b[0], x1: b[3], y0: b[1], y1: b[4], z0: b[2], z1: b[5] });
    }
    ctx.nadeBoxes = out;
  }

  function activer(on) {
    if (on === actif) return;
    actif = on;
    if (on) {
      majColliders();
      if (M) { M.groupe.visible = true; (ctx.arenaGroup ?? ctx.scene).add(M.groupe); }
      else if (!chargement) {
        chargement = construire().then((m) => {
          M = m;
          // état reçu pendant le chargement : retiré d'un coup
          const t = [];
          for (let i = 0; i < D.n; i++) if (!enPlace[i]) t.push(i);
          M.structure.cacher(t);
          if (actif) (ctx.arenaGroup ?? ctx.scene).add(M.groupe);
        }).catch((err) => {
          console.warn('[démolition] moteur physique indisponible', err);
          chargement = null;
        });
      }
    } else {
      actif = false;
      majColliders();
      if (M) { M.groupe.removeFromParent(); remettreConteneurs(); }
    }
    majNades();
  }

  // ---------- conteneurs en tôle ----------
  // tous les conteneurs, étages compris (leur pose exacte, un peu de biais,
  // est relue dans l'instance : ctx.arenaCans.matrice)
  const POSES = CANS.map(([x, z, q, lv], i) => ({
    i, x, z, y0: ARENA.GROUND + lv * ARENA.CH,
    hx: (q ? ARENA.CW : ARENA.CL) / 2, hz: (q ? ARENA.CL : ARENA.CW) / 2,
  }));
  const distBoite = (c, x, y, z) => Math.hypot(Math.max(0, Math.abs(x - c.x) - c.hx),
    Math.max(0, c.y0 - y, y - c.y0 - ARENA.CH), Math.max(0, Math.abs(z - c.z) - c.hz));
  const _pm = new THREE.Vector3(), _qm = new THREE.Quaternion(), _sm = new THREE.Vector3();
  function cabosse(c) {
    if (!M) return null;
    let k = M.cabosses.get(c.i);
    if (k) return k;
    if (M.cabosses.size >= MAX_CABOSSES || !ctx.arenaCans) return null;
    // même atlas et même couleur que l'instance remplacée, à sa pose exacte
    ctx.arenaCans.matrice(c.i).decompose(_pm, _qm, _sm);
    ctx.arenaCans.cacher(c.i);
    k = M.creerConteneur(M.groupe, M.monde, { x: c.x, z: c.z, atlas: { map: ctx.arenaCans.map, couleur: ctx.arenaCans.couleur(c.i) } });
    k.groupe.position.set(_pm.x, _pm.y - ARENA.CH / 2, _pm.z);
    k.groupe.quaternion.copy(_qm);
    k.groupe.updateMatrixWorld(true);
    M.cabosses.set(c.i, k);
    return k;
  }
  function remettreConteneurs() {
    if (!M) return;
    for (const k of M.cabosses.values()) {
      k.reconstruire();
      k.groupe.removeFromParent();
      k.groupe.traverse((o) => { o.geometry?.dispose(); });
    }
    M.cabosses.clear();
    ctx.arenaCans?.remettre();
  }
  const ray = new THREE.Raycaster();
  // explosion en p (repère de l'arène) : roquette directe (d donné) ou souffle
  function souffleConteneurs(p, r, force, d = null) {
    if (!M) return;
    const pw = p.clone(); pw.x += OX; // (la tôle se déforme en coordonnées monde)
    for (const c of POSES) {
      const db = distBoite(c, p.x, p.y, p.z);
      if (db > r) continue;
      const k = cabosse(c);
      if (!k) continue;
      if (d && db < 0.8) {
        ray.set(pw.clone().addScaledVector(d, -1.5), d);
        ray.far = 3;
        const hit = ray.intersectObjects(k.meshes(), false)[0];
        if (hit?.object.userData.plaque) { k.roquette(hit.object.userData.plaque, hit.point, d); continue; }
      }
      k.souffle(pw, r, force * (1 - db / (r + 0.5)));
    }
  }

  // ---------- réseau ----------
  net.on('arena', (m) => {
    mode = m.mode; st = m.st;
  });
  net.on('dmoAll', (m) => {
    const tomb = new Set(m.e ?? []);
    let remet = false;
    const cache = [];
    for (let i = 0; i < D.n; i++) {
      const v = tomb.has(i) ? 0 : 1;
      if (v && !enPlace[i]) remet = true;
      if (!v && enPlace[i]) cache.push(i);
      enPlace[i] = v;
    }
    majColliders();
    if (M) {
      if (remet) { M.structure.toutRemettre(); remettreConteneurs(); audio?.reward?.(); }
      M.structure.cacher(cache);
    }
    majNades();
  });
  net.on('dmo', (m) => {
    const f = m.f ?? [], c = m.c ?? [];
    for (const i of [...f, ...c]) { if (enPlace[i] && actif) retirer(i); enPlace[i] = 0; }
    majNades();
    if (!M || !actif) return;
    const p = new THREE.Vector3(m.p[0] - OX, m.p[1], m.p[2]);
    const R = DEMO.rayon[m.w] ?? DEMO.rayonDefaut;
    M.structure.tomber(f, c, p, R);
    // poussière de béton : sur les morceaux arrachés, plus un nuage
    M.effets.explosion(p, 0.7);
    for (let k = 0; k < f.length; k += 3) M.effets.poussiere(new THREE.Vector3(...D.pieces[f[k]].c));
    const dist = ctx.camera ? ctx.camera.position.distanceTo(new THREE.Vector3(m.p[0], m.p[1], m.p[2])) : 0;
    if (dist < 70) audio?.rubble?.(Math.min(1, (f.length + c.length) / 40), dist);
  });
  // roquette d'un autre joueur (ou d'un bot) : on la voit voler
  net.on('rkt', (m) => {
    if (m.id === getMyId() || !M || !actif) return;
    const a = new THREE.Vector3(m.a[0] - OX, m.a[1], m.a[2]), b = new THREE.Vector3(m.b[0] - OX, m.b[1], m.b[2]);
    const mesh = new THREE.Mesh(M.fuseeGeo, M.fuseeMat);
    mesh.position.copy(a);
    mesh.lookAt(b);
    const fl = new THREE.Sprite(M.flammeMat);
    fl.scale.setScalar(0.55);
    fl.position.set(0, 0, -0.45);
    mesh.add(fl);
    M.groupe.add(mesh);
    const t0 = performance.now(), dur = Math.max(60, m.in ?? 500);
    fusees.push({ mesh, a, b, t0, dur, trail: 0 });
    pending.push({ at: t0 + dur, p: b, d: b.clone().sub(a).normalize() });
    audio?.rocket?.(Math.max(0.15, 1 - (ctx.camera?.position.distanceTo(new THREE.Vector3(m.a[0], m.a[1], m.a[2])) ?? 0) / 90));
  });
  // les autres explosions (grenades, fûts, mortier, roquettes) cabossent la tôle
  net.on('boom', (m) => {
    if (!actif || !M || !m.p || !'fxbmqr'.includes(m.k)) return;
    const at = performance.now() + (m.k === 'm' || m.k === 'q' ? m.in ?? 900 : 0);
    if (m.k === 'r') return; // (déjà prévue au départ de la roquette : `rkt`)
    pending.push({ at, p: new THREE.Vector3(m.p[0] - OX, m.p[1], m.p[2]), d: null, r: m.k === 'b' ? 5 : 4, force: m.k === 'q' ? 0.5 : 0.8 });
  });
  // ma roquette part : le serveur la fait exploser à l'arrivée (dégâts,
  // béton) ; ici les conteneurs qu'elle va frapper
  ctx.onRocketFired = (a, b) => {
    if (!actif) return;
    net.send({ t: 'rkt', a: a.map((v) => Math.round(v * 100) / 100), b: b.map((v) => Math.round(v * 100) / 100) });
    const A = new THREE.Vector3(a[0] - OX, a[1], a[2]), B = new THREE.Vector3(b[0] - OX, b[1], b[2]);
    pending.push({ at: performance.now() + (A.distanceTo(B) / DEMO.roquette.vitesse) * 1000, p: B, d: B.clone().sub(A).normalize() });
  };
  // mes balles cabossent la tôle (ctx.bulletHooks, appelé par onBullet de main.js)
  (ctx.bulletHooks ??= []).push((o, d, dist) => {
    if (!actif || !M) return;
    const e = o.clone().addScaledVector(d, dist);
    const x = e.x - OX;
    for (const c of POSES) {
      if (distBoite(c, x, e.y, e.z) > 0.25) continue;
      const k = cabosse(c);
      if (!k) return;
      ray.set(o, d);
      ray.far = dist + 1;
      const hit = ray.intersectObjects(k.meshes(), false)[0];
      if (hit?.object.userData.plaque) k.balle(hit.object.userData.plaque, hit.point, d);
      return;
    }
  });

  // ---------- boucle ----------
  ctx.updatables.push((dt) => {
    activer(Boolean(ctx.inHiFi) && mode === 'demolition');
    if (!actif || !M) return;
    const now = performance.now();
    for (let i = pending.length - 1; i >= 0; i--) {
      const e = pending[i];
      if (now < e.at) continue;
      pending.splice(i, 1);
      souffleConteneurs(e.p, e.r ?? 3.2, e.force ?? 1, e.d);
    }
    for (let i = fusees.length - 1; i >= 0; i--) {
      const f = fusees[i];
      const k = Math.min(1, (now - f.t0) / f.dur);
      f.mesh.position.lerpVectors(f.a, f.b, k);
      if ((f.trail += dt) > 0.03) { f.trail = 0; M.effets.trainee(f.mesh.position); }
      if (k >= 1) { f.mesh.removeFromParent(); fusees.splice(i, 1); }
    }
    M.monde.step(Math.min(dt, 0.05));
    M.structure.update(dt);
    for (const k of M.cabosses.values()) k.update();
    M.effets.update(dt);
  });

  // part du béton encore debout dans le QG d'un camp (0 à 100)
  const integrite = (t) => {
    const s = D.structs[1 + t];
    let n = 0;
    for (let i = s.i0; i < s.i1; i++) n += enPlace[i];
    return Math.round((100 * n) / (s.i1 - s.i0));
  };
  return {
    integrite,
    get actif() { return actif; },
    get pret() { return Boolean(M); },
    // bancs d'essai
    get etat() { return { tombes: enPlace.reduce((n, v) => n + (v ? 0 : 1), 0), n: D.n, cabosses: M?.cabosses.size ?? 0, libres: M?.structure.libres ?? 0, st } ; },
    __M: () => M,
  };
}
