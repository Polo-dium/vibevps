// LES BÊTES, DANS LE MONDE (28/12/2026) : troupeaux des prés, sangliers, biches et renards des bois, chamois et
// bouquetins des hauteurs, chats sur les trottoirs, chiens en laisse avec les passants. `creerAnimaux(ctx, o)` est
// appelé une fois par région (Lyon, Monts d'Or, Chamonix, route des Alpes) avec sa façon de lire le terrain :
//   o = { region, H(x, z), milieu(x, z) → voir regles.js, saison, genres?, ville?, fixes?, dx, dz, dy }
// Rien sur le réseau, aucun fichier, aucune collision (elles s'écartent). `?noanimaux` coupe. `ctx.animaux` (bancs).
import * as THREE from 'three';
import { creerRendu, poseBroute, MOTIFS } from './rendu.js';
import { reperes } from './modeles.js';
import { CASE, PORTEE, ESPECES, ROBES, troupesDe, emploi, distanceFuite, capLibre, cadence, hache } from './regles.js';
import { touchesXZ } from '../../player/colShape.js';
import { currentSeason } from '../seasons.js';
import { state } from '../../state.js';
import { EN } from '../../i18n.js';

const NOMS = { vache: ['la vache', 'the cow'], charolaise: ['la charolaise', 'the Charolais cow'], mouton: ['le mouton', 'the sheep'], chevre: ['la chèvre', 'the goat'], cochon: ['le cochon', 'the pig'], chat: ['le chat', 'the cat'], chien: ['le chien', 'the dog'], teckel: ['le teckel', 'the dachshund'], bouledogue: ['le bouledogue', 'the bulldog'] };
const DITS = { vache: [['Elle te souffle dans la main. C’est chaud, et un peu humide.', 'She breathes into your hand. Warm, and a little damp.'], ['Elle te regarde comme si tu étais le train.', 'She looks at you as if you were the train.']],
  mouton: [['Ça colle un peu aux doigts : c’est la lanoline.', 'It sticks to your fingers a little: that’s lanolin.'], ['Les autres te jugent.', 'The others are judging you.']], cochon: [['Il pousse ta main du groin. Il pensait que c’était à manger.', 'He nudges your hand. He thought it was food.'], ['Il s’appelle Rosette. On n’en dira pas plus.', 'His name is Rosette. We’ll leave it at that.']],
  chevre: [['Elle mange ta manche. Doucement, mais elle la mange.', 'She is eating your sleeve. Gently, but she is.'], ['Elle fait du Mont d’Or. Elle est au courant.', 'She makes Mont d’Or cheese. She knows it.']],
  chat: [['Il ronronne. Trois secondes, puis il a autre chose à faire.', 'It purrs. Three seconds, then it has other things to do.'], ['Il accepte. C’est déjà beaucoup.', 'It allows it. That’s already a lot.']], chien: [['Bon chien. Oui, c’est un bon chien.', 'Good dog. Yes, a very good dog.'], ['Il a décidé que tu étais son meilleur ami.', 'It has decided you are its best friend.']] };
DITS.charolaise = DITS.vache; DITS.teckel = DITS.bouledogue = DITS.chien;
const tourne = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), vers = (v, c, k) => v + (c - v) * Math.min(1, k);

export function creerAnimaux(ctx, o) {
  if (new URLSearchParams(location.search).has('noanimaux')) return null;
  const monde = ctx.monde ?? ctx, { H, milieu, region = 'plaine' } = o, saison = o.saison ?? currentSeason(), palier = ctx.detail ?? 'moyen', dx = o.dx ?? 0, dz = o.dz ?? 0, dy = o.dy ?? 0; // (d… : ce repère = monde + d)
  const R = creerRendu(ctx.scene, { palier, ombres: palier !== 'bas' }), troupes = new Map(), vues = [], poses = new Map(), MAXI = palier === 'bas' ? 34 : palier === 'eleve' ? 110 : 70;
  const A = { region, troupes, vues, ms: 0, rendu: R, get pret() { return R.pret; } }; (monde.animaux ??= []).push(A);
  const pose = (nom) => { let p = poses.get(nom); if (!p) poses.set(nom, (p = { b: poseBroute(nom), R: reperes(nom), E: ESPECES[nom] })); return p; };
  const boites = (x, z, r) => ctx.colliders.nearby?.(x, z, r) ?? [];
  const libre = (x, z, y = H(x, z)) => { if (o.libre && !o.libre(x, z)) return false; for (const b of boites(x, z, 1.5)) if (b.maxY > y + 0.3 && b.minY < y + 1 && touchesXZ(b, x, z, 0.35)) return false; return true; };
  const naitre = (t, b, ms) => { const P = pose(b.nom), e = emploi(t, b, ms, nuit()); const rb = ROBES[b.petit ? 'marcassin' : b.nom]?.[b.robe] ?? {};
    Object.assign(b, { t, E: P.E, P, x: e.x, z: e.z, y: H(e.x, e.z), yaw: e.cap, v: 0, phase: b.graine, amp: 0, galop: 0, cou: 0, tete: 0, regard: 0, couche: 0, assis: 0, queue: 0.12, tang: 0, roul: 0, peur: 0, guet: 0, teinte: rb.teinte, teinte2: rb.teinte2, motif: MOTIFS[rb.motif ?? 'uni'], d: 1e9, penche: 0 });
    if (!libre(b.x, b.z, b.y)) { b.x = t.x; b.z = t.z; b.y = H(t.x, t.z); } return b; };
  const nuit = () => (ctx.env?.night ?? 0) > 0.55, V = new THREE.Vector3();
  const joueur = () => { const p = ctx.camera.position; return p; };

  const clairiere = (t) => { for (let k = 0; k < 24; k++) { const a = k * 0.2618, r = (t.r + 2.6) * (k % 2 ? 1 : 0.6), x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, y = H(x, z); if (!libre(x, z, y) || Math.abs(y - H(t.x, t.z)) > 2.2) return false; for (const b of boites(x, z, 3)) if (b.maxY > y + 0.3 && touchesXZ(b, x, z, 1.6)) return false; } return true; };

  // ---------- cases autour du joueur
  let ci0 = 1e9, cj0 = 1e9;
  function cases(p, ms) {
    const ci = Math.floor(p.x / CASE), cj = Math.floor(p.z / CASE); if (ci === ci0 && cj === cj0) return; ci0 = ci; cj0 = cj;
    const N = Math.ceil(PORTEE / CASE), garde = new Set();
    for (let j = cj - N; j <= cj + N; j++) for (let i = ci - N; i <= ci + N; i++) {
      const k = `${i},${j}`; garde.add(k); if (troupes.has(k)) continue;
      const L = milieu ? troupesDe(i, j, { milieu, libre: (x, z) => libre(x, z), saison, nuit: nuit(), region, genres: o.genres }) : [];
      for (let q = L.length - 1; q >= 0; q--) if (L[q].parc && !clairiere(L[q])) L.splice(q, 1); // (un parc ne traverse ni maison ni chemin)
      for (const t of L) { for (const b of t.betes) naitre(t, b, ms); if (t.parc) enclos(t); }
      troupes.set(k, L);
    }
    for (const [k, L] of troupes) if (!garde.has(k) && k[0] !== '!') { for (const t of L) t.defaire?.(); troupes.delete(k); }
  }
  for (const [k, f] of (o.fixes ?? []).entries()) { const t = { id: `!${k}`, genre: f.genre ?? 'vaches', x: f.x, z: f.z, r: f.r ?? 12, betes: f.betes.map((b, i) => ({ ech: 1, robe: 0, graine: hache(k, i, 3), k: i, ...b })) }; troupes.set(t.id, [t]); t.fixe = true; }

  // ---------- parc à cochons : clôture de bois, cabane de tôle, auge
  let mBois = null, gBarr = null, gCab = null;
  function enclos(t) {
    if (!mBois) {
      mBois = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); mBois.userData.noSeason = true;
      const boites = (L) => { const pos = [], nor = [], col = [], c = new THREE.Color(); for (const [w, h, l, x, y, z, hex] of L) { const g = new THREE.BoxGeometry(w, h, l).toNonIndexed().translate(x, y, z); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.setHex(hex); for (let i = 0; i < 36; i++) col.push(c.r, c.g, c.b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
      gBarr = boites([[0.12, 1.3, 0.12, 0, 0.5, 0, 0x5c4a38], [1, 0.12, 0.04, 0.5, 0.35, 0, 0x7d6850], [1, 0.12, 0.04, 0.5, 0.65, 0.01, 0x75614a], [1, 0.12, 0.04, 0.5, 0.95, 0, 0x826d55]]);
      const T = []; for (let k = 0; k <= 9; k++) { const a = Math.PI * (k + 0.5) / 10; T.push([0.42, 0.05, 2.6, Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0, k % 2 ? 0x8a9094 : 0x7c8286]); }
      gCab = boites([...T.map(([w, h, l, x, y, z, c]) => [w * Math.max(0.2, Math.abs(y) / 1.15), 0.05 + 0.34 * Math.abs(x) / 1.15, l, x, y, z, c]), [2.2, 1.0, 0.05, 0, 0.5, 1.28, 0x5c4a38], [1.6, 0.22, 0.4, -3, 0.11, -1.5, 0x6a6a66]]);
    }
    const G = new THREE.Group(), N = 12, rP = t.r + 2.2, cols = [], pts = []; G.name = 'parc-cochons'; G.userData.noCull = true;
    for (let k = 0; k < N; k++) { const a = (k / N) * 6.2832 + t.x, r = rP * (0.92 + 0.16 * hache(Math.floor(t.x), k, 5)); pts.push([t.x + Math.cos(a) * r, t.z + Math.sin(a) * r]); }
    const nb = pts.reduce((s, a, k) => s + Math.ceil(Math.hypot(pts[(k + 1) % N][0] - a[0], pts[(k + 1) % N][1] - a[1]) / 2.4), 0), im = new THREE.InstancedMesh(gBarr, mBois, nb), M = new THREE.Matrix4(); let q = 0;
    pts.forEach((a, k) => { const b = pts[(k + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 2.4); for (let i = 0; i < n; i++) { const xa = a[0] + (b[0] - a[0]) * (i / n), za = a[1] + (b[1] - a[1]) * (i / n), xb = a[0] + (b[0] - a[0]) * ((i + 1) / n), zb = a[1] + (b[1] - a[1]) * ((i + 1) / n), ya = H(xa, za), yb = H(xb, zb);
      M.set(xb - xa, 0, -(zb - za) / l, xa, yb - ya, 1, 0, ya, zb - za, 0, (xb - xa) / l, za, 0, 0, 0, 1); M.elements[8] *= n; M.elements[10] *= n; im.setMatrixAt(q++, M); const c = { minX: Math.min(xa, xb) - 0.1, maxX: Math.max(xa, xb) + 0.1, minZ: Math.min(za, zb) - 0.1, maxZ: Math.max(za, zb) + 0.1, minY: Math.min(ya, yb) - 0.4, maxY: Math.max(ya, yb) + 1.05, seg: [xa, za, xb, zb] }; cols.push(c); } });
    im.castShadow = palier !== 'bas'; im.receiveShadow = true; im.frustumCulled = false; G.add(im); const cab = new THREE.Mesh(gCab, mBois), cx = t.x + Math.cos(t.z) * t.r * 0.75, cz = t.z + Math.sin(t.z) * t.r * 0.75; cab.position.set(cx, H(cx, cz) - 0.1, cz); cab.rotation.y = Math.atan2(cx - t.x, cz - t.z); cab.castShadow = im.castShadow; G.add(cab);
    cols.push({ minX: cx - 1.2, maxX: cx + 1.2, minZ: cz - 1.2, maxZ: cz + 1.2, minY: cab.position.y, maxY: cab.position.y + 1.1 }); for (const c of cols) ctx.colliders.push(c); ctx.scene.add(G); t.parcG = G;
    t.defaire = () => { ctx.scene.remove(G); im.dispose(); for (const c of cols) ctx.colliders.remove?.(c); };
  }

  // ---------- chats des trottoirs et des villages ; chiens tenus en laisse
  const chats = { betes: [], t: 0 }, chiens = [];
  const rues = o.rues ?? []; let laisse = null, voisines = [], rx = 1e9, rz = 1e9;
  function semerChats(p, ms) {
    for (let k = chats.betes.length - 1; k >= 0; k--) { const b = chats.betes[k]; if (Math.hypot(b.x - p.x, b.z - p.z) > 110) chats.betes.splice(k, 1); }
    const max = palier === 'bas' ? 3 : 6; if (chats.betes.length >= max || !rues.length) return;
    if (Math.hypot(p.x - rx, p.z - rz) > 30) { rx = p.x; rz = p.z; voisines = []; for (const r of rues) if (!r.m && (r.w ?? 5) <= 7) for (let i = 0; i + 3 < r.p.length; i += 2) if (Math.abs(r.p[i] - rx) < 100 && Math.abs(r.p[i + 1] - rz) < 100) voisines.push([r, i]); }
    if (!voisines.length) return;
    for (let e = 0; e < 40 && chats.betes.length < max; e++) { // tronçon tiré au sort : son chat est toujours le même, au même endroit
      const [r, i] = voisines[Math.floor(Math.random() * voisines.length)], ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], d = Math.hypot(ax - p.x, az - p.z); if (d > 85 || d < 14) continue;
      const g = Math.floor(ax * 7) ^ Math.floor(az * 13), l = Math.hypot(bx - ax, bz - az); if (l < 6 || hache(g, i, 1) > 0.4 || chats.betes.some((c) => c.g === g)) continue;
      const u = 0.2 + 0.6 * hache(g, i, 2), s = hache(g, i, 3) < 0.5 ? 1 : -1, off = (r.rw ? r.rw / 2 : (r.w ?? 5) / 2) + 0.75, x = ax + (bx - ax) * u - ((bz - az) / l) * off * s, z = az + (bz - az) * u + ((bx - ax) / l) * off * s, m = milieu?.(x, z); if ((o.ville && !o.ville(x, z)) || (m && m.eau > 0.1) || !libre(x, z)) continue;
      const t = { x, z, r: 1.6, betes: [], parc: true }, b = naitre(t, { nom: 'chat', robe: Math.floor(hache(g, i, 4) * ROBES.chat.length), ech: 0.95 + 0.15 * hache(g, i, 5), graine: hache(g, i, 6), k: 0, g }, ms); chats.betes.push(b);
    }
  }
  const RACES = [['chien', 0], ['teckel', 0], ['chien', 3], ['bouledogue', 1], ['chien', 2], ['teckel', 1], ['bouledogue', 0], ['chien', 4], ['chien', 1], ['bouledogue', 2]];
  function promener(dt, p) { // un chien pour deux ou trois marcheurs : devant eux, côté chaussée
    const G = monde.passersby?.people; if (!G || o.laisses === false) return;
    if (!laisse) { laisse = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), new THREE.MeshLambertMaterial({ color: 0x2a2420 }), 4); laisse.frustumCulled = false; laisse.name = 'laisses'; laisse.userData.noCull = laisse.userData.noTile = true; ctx.scene.add(laisse); }
    const max = palier === 'bas' ? 1 : palier === 'eleve' ? 4 : 3; let n = 0;
    for (let k = 0; k < G.length && n < max; k++) {
      const h = G[k]; if (h.scene || h.buddy || k % 3 !== 1 || G.some((q) => q.buddy === h)) continue;
      const g = h.h.group; let b = chiens[n]; const [nom, robe] = RACES[k % RACES.length]; n++;
      if (!b || b.k !== k) b = chiens[n - 1] = naitre({ x: 0, z: 0, r: 0, betes: [] }, { nom, robe, ech: 1, graine: hache(k, 9), k, tenu: true }, 0);
      const c = g.rotation.y, fx = -Math.sin(c), fz = -Math.cos(c), tx = g.position.x + fx * 0.75 + fz * 0.55, tz = g.position.z + fz * 0.75 - fx * 0.55, ec = Math.hypot(tx - b.x, tz - b.z); b.vu = g.visible && ec < 400;
      if (!g.visible) continue; if (ec > 6) { b.x = tx; b.z = tz; b.yaw = c; }
      const arret = h.hold || ec < 0.12, v0 = Math.min(5, ec * 2.4); if (!arret) { const s = Math.min(1, (v0 * dt) / (ec || 1)); b.x += (tx - b.x) * s; b.z += (tz - b.z) * s; } b.v = vers(b.v, arret ? 0 : v0, dt * 6); b.yaw += tourne(b.yaw, b.v > 0.25 ? (ec > 0.8 ? Math.atan2(b.x - tx, b.z - tz) : c) : b.yaw) * Math.min(1, dt * 5); b.y = g.position.y; b.fait = h.hold ? 'assis' : 'debout';
      b.assis = vers(b.assis, b.v < 0.1 && h.hold ? 1 : 0, dt * 3); animer(b, dt, p); b.queue = 0.55;
      const oy = pose(nom).R, Lx = g.position.x + fz * 0.24 + fx * 0.12, Lz = g.position.z - fx * 0.24 + fz * 0.12, Ly = g.position.y + 0.92, Cx = b.x + Math.sin(b.yaw) * oy.cou[1], Cz = b.z + Math.cos(b.yaw) * oy.cou[1], Cy = b.y + oy.cou[0] + oy.p * 0.5;
      const u = new THREE.Vector3(Lx - Cx, Ly - Cy, Lz - Cz), l = u.length(); laisse.setMatrixAt(n - 1, new THREE.Matrix4().compose(new THREE.Vector3((Lx + Cx) / 2, (Ly + Cy) / 2, (Lz + Cz) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.normalize()), new THREE.Vector3(1, l, 1)));
    }
    chiens.length = n; laisse.count = n; laisse.visible = n > 0; laisse.instanceMatrix.needsUpdate = true;
  }

  // ---------- vie d'une bête
  const bruits = []; // coups de feu, klaxons, moteurs : { x, z, r, t }
  A.bruit = (x, z, r) => { bruits.push({ x: x + dx, z: z + dz, r: r * 1.6, t: 0.3 }); };
  function animer(b, dt, p) {
    const P = b.P, E = b.E, haut = P.R.hanche * b.ech, g = b.v > E.pas * 2.6 ? 1 : 0; b.galop = vers(b.galop, g, dt * 5); b.amp = vers(b.amp, b.v > 0.06 ? Math.min(1, 0.45 + b.v / (E.pas * 1.6)) : 0, dt * 7); b.phase = (b.phase + cadence(b.v, haut, b.galop) * dt) % 1;
    const br = b.fait === 'broute' && b.v < 0.12 && !b.guet && !b.peur ? 1 : 0, mache = br ? Math.sin(performance.now() * 0.004 + b.graine * 50) * 0.05 : 0; b.cou = vers(b.cou, br ? P.b[0] : b.guet ? 0.14 : b.fait === 'couche' ? 0.05 : -0.08 * b.amp, dt * 1.8); b.tete = vers(b.tete, br ? P.b[1] + mache : b.assis > 0.4 ? -0.35 : 0, dt * 2.4);
    let rg = Math.sin(performance.now() * 0.00023 * (1 + b.graine) + b.graine * 90) * 0.35 * (1 - br); if ((b.guet || (E.doux && b.d < 5)) && b.v < 1) { const a = tourne(b.yaw, Math.atan2(b.x - p.x, b.z - p.z)); rg = Math.max(-1.15, Math.min(1.15, a)); } b.regard = vers(b.regard, rg, dt * 3.2);
  }
  function vivre(b, dt, p, ms, J) {
    const E = b.E, d = b.d, sauvage = distanceFuite(E, J);
    if (b.peur <= 0) {
      let alerte = d < sauvage && !(b.caresse > 0); for (const s of bruits) if (E.fuite > 0 && Math.hypot(b.x - s.x, b.z - s.z) < s.r * (E.doux ? 0.45 : 1)) alerte = true;
      if (alerte) for (const q of b.t.betes) if (q.peur <= 0 && Math.hypot(q.x - b.x, q.z - b.z) < 30) { q.peur = (E.doux ? 1.6 : 5) + q.graine * 2.5; q.delai = q === b ? 0 : q.graine * 0.5; q.sens = null; }
      b.guet = !E.doux && d < sauvage * 1.9 && d > 0 ? 1 : 0;
    }
    if (b.caresse > 0) b.caresse -= dt;
    let vx = 0, cap = b.yaw, but = null;
    if (b.peur > 0) {
      b.peur -= dt; if (!E.doux && d < sauvage * 1.6) b.peur = Math.max(b.peur, 1.2); b.fait = 'debout'; if ((b.delai -= dt) <= 0) { b.sens ??= Math.atan2(p.x - b.x, p.z - b.z) + (b.graine - 0.5) * 0.7; const loin = Math.atan2(p.x - b.x, p.z - b.z); b.sens += tourne(b.sens, loin) * Math.min(1, dt * (d < sauvage ? 1.5 : 0.2)); vx = E.course * (0.85 + b.graine * 0.3) * (E.doux && !(d < sauvage * 0.6 && J.engin) && !E.calme ? 0.4 : 1); cap = b.sens; }
    } else {
      const e = emploi(b.t, b, ms, nuit()); but = e; const l = Math.hypot(e.x - b.x, e.z - b.z);
      if (b.bloque > 0) { b.bloque -= dt; b.fait = 'debout'; } else if (l > 0.7 + b.P.R.l * 0.4 && !b.guet && !(b.caresse > 0)) { b.fait = 'debout'; vx = E.pas * (l > 18 ? 2.2 : 1); cap = Math.atan2(b.x - e.x, b.z - e.z); } else b.fait = b.caresse > 0 ? (E.assis ? 'assis' : 'debout') : b.guet ? 'debout' : e.fait;
    }
    if (vx > 0 && (b.couche > 0.25 || b.assis > 0.4)) vx = 0; // (il faut d'abord se lever)
    b.couche = vers(b.couche, b.fait === 'couche' && b.v < 0.1 ? 1 : 0, dt * (b.peur > 0 ? 7 : 1.6)); b.assis = vers(b.assis, b.fait === 'assis' && b.v < 0.1 ? 1 : 0, dt * (b.peur > 0 ? 8 : 2.2));
    if (vx > 0) { const c = capLibre(b.x, b.z, cap, Math.max(0.8, vx * 0.3 + b.P.R.l * 0.5), libre); if (c == null) { vx = 0; if (but) b.bloque = 6; else b.sens = cap + 2; } else cap = c; }
    b.v = vers(b.v, vx, dt * (vx > b.v ? 3.2 : 5)); if (b.v < 0.03 && !vx) b.v = 0;
    if (b.v > 0) { const w = tourne(b.yaw, cap), m = (b.v > 3 ? 4.2 : 1.9) * dt; b.yaw += Math.max(-m, Math.min(m, w)); const f = Math.max(0.15, Math.cos(Math.min(1.4, Math.abs(w)))), x = b.x - Math.sin(b.yaw) * b.v * dt * f, z = b.z - Math.cos(b.yaw) * b.v * dt * f, y = H(x, z); if (Math.abs(y - b.y) < 0.6 + b.v * dt * 2.5 && libre(x, z, y)) { b.x = x; b.z = z; b.y = y; } else { b.v *= 0.5; if (but) b.bloque = 5; else if (b.sens != null) b.sens += 0.8; } b.penche = 0; }
    if ((b.penche -= dt) <= 0) { b.penche = b.v > 0 ? 0 : 9; const l = b.P.R.l * 0.4, s = Math.sin(b.yaw), c = Math.cos(b.yaw), q = b.P.R.e; b.tangB = Math.atan2(H(b.x - s * l, b.z - c * l) - H(b.x + s * l, b.z + c * l), 2 * l); b.roulB = Math.atan2(H(b.x + c * q, b.z - s * q) - H(b.x - c * q, b.z + s * q), 2 * q) * 0.5; if (b.tang === 0) { b.tang = b.tangB; b.roul = b.roulB; } }
    b.tang = vers(b.tang, Math.max(-0.8, Math.min(0.8, b.tangB)), dt * 6); b.roul = vers(b.roul, Math.max(-0.4, Math.min(0.4, b.roulB)), dt * 6); b.queue = b.caresse > 0 && b.E.fuite === 0 ? 0.7 : b.peur > 0 ? 0.05 : 0.22;
    animer(b, dt, p);
  }

  // ---------- caresser : UNE interaction, posée sur la bête douce la plus proche qu'on regarde
  const it = { x: 0, z: 0, y: 0, r: 2.1, label: '', when: () => !!it.b && !monde.isDriving?.(), action: () => { const b = it.b; if (!b) return; b.caresse = 5; b.peur = 0; for (const q of b.t.betes) if (q.nom === b.nom) q.peur = 0; const L = DITS[b.nom], d = L[Math.floor(Math.random() * L.length)]; monde.toast?.(EN ? d[1] : d[0], 4200); } }; ctx.interactables?.push(it);
  const viser = (p) => { let m = null, dm = 2.3; for (const b of vues) if (b.E.doux && b.d < dm && !(b.caresse > 0) && b.peur <= 0 && Math.abs(b.y + 1.3 - p.y) < 1.6) { dm = b.d; m = b; } it.b = m; if (!m) { it.x = it.z = -1e6; return; } const t = m.P.R; it.x = m.x - Math.sin(m.yaw) * t.l * 0.3; it.z = m.z - Math.cos(m.yaw) * t.l * 0.3; it.y = m.y + t.h * m.ech * 0.95; it.label = EN ? `Pet ${NOMS[m.nom]?.[1] ?? ''}` : `Caresser ${NOMS[m.nom]?.[0] ?? ''}`; };

  let px = 0, pz = 0, vit = 0, tSem = 0, branche = false;
  const image = (dt) => {
    const t0 = performance.now(), p = V.copy(joueur()), ms = Date.now(); dt = Math.min(dt, 0.1);
    if (!branche && monde.playerPos?.()) { branche = true; if (!monde.bruitBetes) { const av = monde.bruit; monde.bruitBetes = true; monde.bruit = (x, z, r, f) => { av?.(x, z, r, f); for (const a of monde.animaux) a.bruit(x, z, r); }; } }
    const la = (!o.dedans || o.dedans(p)) && (!o.pret || o.pret(p)), sol = la ? p.y - H(p.x, p.z) : 1e9, dehors = !la || state.tournageSansBetes || monde.inHiFi || monde.inPocket?.(p.x - dx, p.z - dz) || sol > 260 || sol < -12;
    R.groupe.visible = !dehors; if (laisse) laisse.visible = !dehors && chiens.length > 0; if (dehors) { px = p.x; pz = p.z; it.b = null; it.x = -1e6; return; }
    const v = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-3); px = p.x; pz = p.z; if (v < 300) vit = vers(vit, v, dt * 4);
    cases(p, ms); if ((tSem -= dt) <= 0) { tSem = 0.7; semerChats(p, ms); }
    const J = { vitesse: vit, accroupi: monde.accroupi?.() ?? false, engin: !!monde.isDriving?.() || vit > 9 };
    vues.length = 0; const voir = (b) => { b.d = Math.hypot(b.x - p.x, b.z - p.z, (b.y + 1 - p.y) * 0.8); if (b.d < Math.min(PORTEE, b.E.vue * (b.petit ? 0.6 : 1))) vues.push(b); };
    for (const [k, L] of troupes) for (const t of L) { if (Math.abs(t.x - p.x) > PORTEE + 60 || Math.abs(t.z - p.z) > PORTEE + 60) { if (t.fixe) t.ne = false; continue; } if (t.fixe && !t.ne) { t.ne = true; for (const b of t.betes) naitre(t, b, ms); } for (const b of t.betes) voir(b); }
    for (const b of chats.betes) voir(b);
    vues.sort((a, b) => a.d - b.d); if (vues.length > MAXI) vues.length = MAXI;
    const pas = A.n = (A.n ?? 0) + 1; for (let i = 0; i < vues.length; i++) { const b = vues[i], e = b.d < 45 ? 1 : b.d < 120 ? 2 : 4; b.att = (b.att ?? 0) + dt; if ((pas + i) % e) continue; vivre(b, Math.min(0.2, b.att), p, ms, J); b.att = 0; }
    for (let k = bruits.length - 1; k >= 0; k--) if ((bruits[k].t -= dt) <= 0) bruits.splice(k, 1);
    promener(dt, p); for (const b of chiens) if (b.vu) { voir(b); } vues.sort((a, b) => a.d - b.d); viser(p);
    R.poser(vues, dt, p); A.ms = A.ms * 0.95 + (performance.now() - t0) * 0.05;
  };
  /** la troupe de ce genre la plus proche (bancs, labo) */
  A.chercher = (genre, x, z, N = 24) => { let m = null, dm = 1e9; const ci = Math.floor(x / CASE), cj = Math.floor(z / CASE); for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) { if (!milieu || Math.hypot(i, j) * CASE - 340 > dm) continue; for (const t of troupesDe(ci + i, cj + j, { milieu, libre: (a, b) => libre(a, b), saison, nuit: nuit(), region, genres: o.genres })) if (t.genre === genre) { const d = Math.hypot(t.x - x, t.z - z); if (d < dm) { dm = d; m = t; } } } return m; };
  A.image = image; A.chats = chats; A.chiens = chiens; A.milieu = milieu;
  ctx.updatables.push(image);
  return A;
}
