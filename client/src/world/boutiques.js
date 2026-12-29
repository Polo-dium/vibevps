import { state } from '../state.js';
import * as THREE from 'three';
import { atelier } from './restoBouchon.js';
import { MARQUES, TITRE, dessinerBoutiques } from './boutiquesAtlas.js';
import { HAUT } from './boutiquesPlan.js';
import { MEUBLES } from './boutiquesMeubles.js';
import { buildHuman } from './human.js';
import { buildAvatar, swapForAvatar } from './avatars.js';
import { donnerVisage } from './visages.js';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { DEMANDES, demande } from '../../../shared/boutiques-demandes.js';
import { ouvrirChoix } from '../ui/choix.js';
import { visageDe } from './visages.js';
import { REPLIQUES, VENDEURS } from '../../../shared/boutiques-textes.js';

// LES BOUTIQUES OÙ L'ON ENTRE (28/12/2026, demande de Polo : « des vraies échoppes, à la GTA ») : derrière une vraie
// devanture relevée dans OpenStreetMap (commerces.js), le mur est ouvert (boutiquesPlan.js) ; ici la devanture en
// volume, la porte ouverte, la salle, le vendeur. On entre à pied, sans chargement. Friperie (changer de tenue),
// Wagdo (commander, manger), coutellerie (choisir une lame), luthier (jouer). Enseignes et gens inventés.
//  Repère : x vers la DROITE vu de la rue, y depuis le sol de la salle, z vers la rue (la salle est en z < 0).
//  La devanture est bâtie avec la ville ; la salle à la première approche (PRES), dessinée à moins de VU mètres.
//  Ce que contient chaque salle : boutiquesMeubles.js. Bancs : ctx.boutiquesVille[id].
const EP = 0.3, PLAF = HAUT - 0.08, VU = 60, PRES = 150;
const STYLES = {
  mode: { bois: 0x3a3040, filet: 0xf3d7b2, porte: 0, sol: 'parquet', mur: 'enduit', teinteMur: 0xffffff },
  wagdo: { bois: 0x8f1f22, filet: 0xffc93a, porte: 1, sol: 'damier', mur: 'metro', teinteMur: 0xffffff },
  couteaux: { bois: 0x2c3436, filet: 0xb89a5a, porte: -1, sol: 'parquet', mur: 'bois', teinteMur: 0xd8c4a8, atelier: [0.75, 0.9, 2.05] },
  armes: { bois: 0x26302a, filet: 0xc9b27a, porte: 1, sol: 'parquet', mur: 'brique', teinteMur: 0xd8d2c6, atelier: [0.75, 0.9, 2.05] },
  // (atelier : porte d'arrière-boutique dans le mur du fond — milieu depuis la gauche, largeur, hauteur)
  musique: { bois: 0x1f3a34, filet: 0xf0c878, porte: 1, sol: 'parquet', mur: 'brique', teinteMur: 0xffffff },
};
const NOMS = { mode: ['La Friperie des Pentes', '👗'], wagdo: ['Wagdo', '🍔'], couteaux: ['À la Fine Lame, coutellerie', '🔪'], musique: ['Aux Six Cordes, luthier', '🎸'], armes: ['À la Bonne Mire, armurerie', '🎯'] };

let mats = null;
function matieres(ctx) {
  if (mats) return mats;
  const atlas = dessinerBoutiques(ctx.detail === 'bas' ? 1024 : 2048), sans = (m) => { m.defines = { ...m.defines, NO_SNOW: '' }; return m; };
  const dehors = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, emissive: 0, emissiveMap: atlas });
  dehors.userData.leger = true;
  const nuance = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  dehors.onBeforeCompile = nuance; dehors.customProgramCacheKey = () => 'boutique-dehors'; dehors.userData.shaderPatch = nuance; dehors.userData.shaderPatchKey = 'boutique-dehors';
  mats = {
    atlas, dehors,
    dedans: sans(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true })),
    vitre: sans(new THREE.MeshLambertMaterial({ map: atlas, transparent: true, opacity: 0.2, depthWrite: false })),
    verre: sans(new THREE.MeshBasicMaterial({ color: 0xdfeef4, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })),
  };
  return mats;
}

export function buildBoutiques(ctx, { notify } = {}) {
  const V = ctx.boutiquesVille = {};
  for (const b of ctx.boutiques ?? []) { try { V[b.id] = creer(ctx, b, notify); } catch (e) { console.warn('🛍️', b.id, e); (ctx.erreursDecor ??= []).push(`boutique ${b.id} : ${e.message}`); } }
  if (!Object.keys(V).length) return null;
  const M = matieres(ctx), jour = new THREE.Color(1, 0.985, 0.96), nuit = new THREE.Color(0.93, 0.82, 0.68), nv = new THREE.Color(0x5a6470);
  let dans = null;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.(); if (!p) return;
    const n = Math.min(1, ctx.env?.night ?? 0);
    M.dedans.color.copy(jour).lerp(nuit, n); M.dehors.emissive.setRGB(0.24 * n, 0.2 * n, 0.15 * n); M.vitre.color.setHex(0xffffff).lerp(nv, n);
    let ici = null, bati = false;
    for (const k in V) {
      const b = V[k], d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < PRES && !b.salle && !bati && !ctx.inHiFi) { bati = true; b.meubler(); }
      const vu = !!b.salle && d < VU && !ctx.inHiFi;
      if (b.salle) b.salle.visible = vu; b.fond.visible = !vu;
      if (vu) { b.animer?.(dt, d); b.gestes(dt); if (b.dedans(p)) ici = b; }
    }
    ctx.sousBoutique = !!ici; // ni pluie ni neige (basilique.js le combine)
    if (ici && ici !== dans && !ici.vue) { ici.vue = true; notify?.(`${NOMS[ici.id][1]} ${NOMS[ici.id][0]}`); }
    // on entre : le vendeur salue, à voix haute, sans qu'on ait rien à toucher (une fois par visite, deux minutes d'écart)
    if (ici && ici !== dans && !state.overlayOpen && performance.now() - (ici.salue ?? -1e9) > 12e4) { ici.salue = performance.now(); setTimeout(() => { if (ctx.boutiqueIci === ici && !state.overlayOpen) ici.dire?.('salut'); }, 700); }
    dans = ici; ctx.boutiqueIci = ici;
  });
  return V;
}

function creer(ctx, b, notify) {
  const M = matieres(ctx), S = STYLES[b.id], L = b.w / 2, ux = b.nz, uz = -b.nx;
  const G = new THREE.Group(); G.position.set(b.x, b.sol, b.z); G.rotation.y = Math.atan2(b.nx, b.nz); G.name = `boutique-${b.id}`; ctx.scene.add(G);
  const monde = (x, z) => [b.x + ux * x + b.nx * z, b.z + uz * x + b.nz * z];
  const local = (x, z) => [(x - b.x) * ux + (z - b.z) * uz, (x - b.x) * b.nx + (z - b.z) * b.nz];
  const mesh = (g, m, nom, o = {}) => { const q = new THREE.Mesh(g, m); q.name = nom; for (const k of ['noCull', 'noTile', 'noShadow']) q.userData[k] = true; Object.assign(q, o); return q; };

  // --- devanture : pilastres, bandeau, une porte ouverte, des vitrines -----------------------------------------
  const X = atelier(null, MARQUES.blanc), Vi = atelier(null, MARQUES.blanc), PI = 0.3, VB = 0.5, VH = 2.42, PW = 1.7;
  const cp = S.porte * (L - PI - PW / 2 - (S.porte ? 0.1 : 0)), porte = [cp - PW / 2, cp + PW / 2];
  const baies = []; for (const [a, c] of [[-L + PI, porte[0] - 0.12], [porte[1] + 0.12, L - PI]]) if (c - a > 0.7) baies.push([a, c]);
  const B = S.bois, F = S.filet;
  for (const s of [-1, 1]) { const a = s < 0 ? -L : L - PI; X.boite(a, a + PI, -0.7, HAUT, -EP, 0.1, B, { sans: 'N' }); X.boite(a + 0.06, a + PI - 0.06, 0.3, 2.3, 0.1, 0.112, B, { k: 1.5 }); X.boite(a - 0.02, a + PI + 0.02, -0.7, 0.2, 0.08, 0.14, B, { k: 0.7 }); }
  X.boite(-L, L, 2.5, HAUT, -EP, 0.08, B, { sans: 'N' }); X.boite(-L - 0.05, L + 0.05, HAUT - 0.1, HAUT, -0.02, 0.3, B, { k: 1.25 }); X.boite(-L - 0.02, L + 0.02, 2.44, 2.5, -0.1, 0.14, F, { k: 0.8 });
  const lt = Math.min(2 * L - 0.7, 0.5 * TITRE), ht = lt / TITRE, y0 = 2.5 + (HAUT - 0.1 - 2.5 - ht) / 2; X.quad([[-lt / 2, y0, 0.095], [lt / 2, y0, 0.095], [lt / 2, y0 + ht, 0.095], [-lt / 2, y0 + ht, 0.095]], MARQUES[`ens_${b.id}`]);
  X.boite(-L + PI, L - PI, -0.7, 0, -EP, 0.02, 0x8d887d, { sans: 'N' });
  for (const [a, c] of baies) {
    X.boite(a, c, 0, VB, -EP, 0.05, B, { sans: 'N' }); const n = Math.max(1, Math.round((c - a) / 0.9)); for (let i = 0; i < n; i++) X.boite(a + ((c - a) * i) / n + 0.08, a + ((c - a) * (i + 1)) / n - 0.08, 0.1, VB - 0.08, 0.05, 0.062, B, { k: 1.5, sans: 'N' });
    for (const [p, q, y2, y3] of [[a, c, VB, VB + 0.05], [a, c, VH - 0.05, VH + 0.02], [a, a + 0.05, VB, VH], [c - 0.05, c, VB, VH]]) X.boite(p, q, y2, y3, -0.12, 0, F, { k: 0.75 });
    const m = Math.round((c - a) / 1.9); for (let i = 1; i < m; i++) { const x = a + ((c - a) * i) / m; X.boite(x - 0.02, x + 0.02, VB, VH, -0.1, -0.02, F, { k: 0.75 }); }
    Vi.quad([[a, VB, -0.06], [c, VB, -0.06], [c, VH, -0.06], [a, VH, -0.06]], MARQUES.vitre);
  }
  for (const [x, s] of [[porte[0], -1], [porte[1], 1]]) X.boite(Math.min(x, x + s * 0.12), Math.max(x, x + s * 0.12), 0, 2.5, -EP, 0.06, B, { sans: 'N' });
  X.boite(porte[0], porte[1], VH - 0.01, 2.5, -EP + 0.02, 0.04, B); X.boite(porte[0], porte[1], -0.06, 0.012, -EP, 0.2, 0xb9b2a2);
  const pente = b.sol - b.seuil, marches = pente > 0.3 ? Math.ceil(pente / 0.17) - 1 : 0, MP = 0.3; // marches de pierre devant la porte
  for (let i = 0; i < marches; i++) X.boite(porte[0] - 0.05, porte[1] + 0.05, -pente - 0.3, -(pente * (i + 1)) / (marches + 1), 0.05 + i * MP, 0.2 + (i + 1) * MP, 0xb9b2a2, { sans: 'NB' });
  const dehors = mesh(X.fin(), M.dehors, `boutique-${b.id}-devanture`, { castShadow: true, receiveShadow: true }); dehors.userData.noShadow = false;
  G.add(dehors, mesh(Vi.fin(), M.vitre, `boutique-${b.id}-vitres`));
  const fond = mesh(new THREE.PlaneGeometry(2 * L - 2 * PI, 2.6), new THREE.MeshBasicMaterial({ color: 0x241d18 }), `boutique-${b.id}-fond`); fond.position.set(0, 1.25, -0.2); fond.material.defines = { NO_SNOW: '' }; G.add(fond);

  // --- obstacles : façade (sauf la porte), murs de la salle ----------------------------------------------------
  const Z = -b.prof, x0 = b.a0, x1 = b.a1;
  const seg = (a, c, bas = -1.5, haut = HAUT) => { const [ax, az] = monde(...a), [bx, bz] = monde(...c), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); for (let i = 0; i < n; i++) { const P = (k) => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], [px, pz] = P(i), [qx, qz] = P(i + 1); ctx.colliders.push({ minX: Math.min(px, qx) - 0.2, maxX: Math.max(px, qx) + 0.2, minZ: Math.min(pz, qz) - 0.2, maxZ: Math.max(pz, qz) + 0.2, minY: b.sol + bas, maxY: b.sol + haut, seg: [px, pz, qx, qz], noClimb: true }); } };
  seg([x0, -EP / 2], [porte[0] - 0.05, -EP / 2]); seg([porte[1] + 0.05, -EP / 2], [x1, -EP / 2]);
  seg([x0 - 0.12, 0], [x0 - 0.12, Z]); seg([x1 + 0.12, 0], [x1 + 0.12, Z]); seg([x0, Z - 0.12], [x1, Z - 0.12]);
  const cap = Math.atan2(-ux, -uz);
  const bloc = (xa, xb, za, zb, h) => { const [cx, cz] = monde((xa + xb) / 2, (za + zb) / 2), hl = Math.abs(xb - xa) / 2, hw = Math.abs(zb - za) / 2, ex = Math.abs(ux) * hl + Math.abs(b.nx) * hw, ez = Math.abs(uz) * hl + Math.abs(b.nz) * hw; ctx.colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: b.sol, maxY: b.sol + h, obb: [cx, cz, cap, hl, hw] }); };
  // sol plat pour qui a les pieds à ce niveau
  const dansRect = (x, z, m = 0.1) => { const [a, c] = local(x, z); return c < 0.22 && c > Z - m && a > (c > -EP ? porte[0] : x0) - m && a < (c > -EP ? porte[1] : x1) + m; };
  const marche = (x, z) => { if (!marches) return 0; const [a, c] = local(x, z); if (c < 0.2 || a < porte[0] - 0.1 || a > porte[1] + 0.1) return 0; const i = Math.floor((c - 0.2) / MP); return i < marches ? b.sol - (pente * (i + 1)) / (marches + 1) : 0; };
  const avant = ctx.terrainHeight, R = Math.hypot(Math.max(-x0, x1), b.prof) + 1;
  ctx.terrainHeight = (x, z) => (Math.abs(x - b.x) < R && Math.abs(z - b.z) < R && (ctx.solY == null || (ctx.solY > b.sol - 1.2 && ctx.solY < b.sol + HAUT - 0.3)) ? (dansRect(x, z) ? b.sol : Math.max(marche(x, z), avant(x, z))) : avant(x, z));
  const dedans = (p) => p.y > b.sol - 0.6 && p.y < b.sol + HAUT && dansRect(p.x, p.z, 0) && local(p.x, p.z)[1] < -0.1;

  const [dx, dz] = monde(cp, 1.2); ctx.pois?.push({ id: `boutique-${b.id}`, nom: NOMS[b.id][0], emoji: NOMS[b.id][1], x: dx, z: dz });

  // --- parole ----------------------------------------------------------------------------------------------------
  const W = VENDEURS[b.id], dernier = {};
  const replique = (cle) => { const l = REPLIQUES[`${b.id}_${cle}`]; let i; do i = Math.floor(Math.random() * l.length); while (l.length > 1 && i === dernier[cle]); dernier[cle] = i; return { texte: EN ? l[i][1] : l[i][0], voix: EN ? null : `boutiques/${b.id}_${cle}_${i}`, mine: l[i][2] }; };
  let tour = 0;
  const dire = (cle) => {
    if (ctx.causerie?.()) return;
    const q = replique(cle), moi = ++tour; notify?.(`${W.emoji} « ${q.texte} »`, 2200 + q.texte.length * 55);
    if (q.voix) audio.chargerVoix(q.voix)?.then?.(() => { if (moi !== tour || !audio.voix(q.voix)) return; ctx.visages?.[`boutique_${b.id}`]?.().then((v) => { v.montrer(); v.exprimer(q.mine); v.parler(audio.signalVoix()); setTimeout(() => { if (moi === tour) { v.parler(null); v.masquer(); } }, 9000); }).catch(() => {}); }).catch?.(() => {});
  };
  // --- « vous avez des armes ? » : il répond, tend le bras vers l'endroit, et un repère doré y attend -------------
  let vend = null, geste = null;
  const corps = () => vend?.userData.avatar?.group ?? vend;
  function orienter(d) {
    if (b.id === 'armes' && O.vitrine && !O.occupe && (d.id === 'voir' || d.id === 'modifier')) { dire(d.dire); if (d.vers) montrer(O.lieux[d.vers]); setTimeout(() => { if (ctx.boutiqueIci === O && !O.occupe) O.vitrine(d.id === 'modifier' ? 'pistolet' : null); }, 1400); return; }
    if (d.id === 'cristaux' && O.sertir) { if (!O.occupe) O.sertir(); return; } // (il parle lui-même : world/sertissage.js)
    dire(d.dire); const l = d.vers && O.lieux[d.vers]; if (l) montrer(l);
  }
  function montrer([x, y, z]) {
    marque ??= (() => { const m = mesh(new THREE.OctahedronGeometry(0.075).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 }), `boutique-${b.id}-repere`); m.material.defines = { NO_SNOW: '' }; O.salle.add(m); return m; })();
    marque.position.set(x, y + 0.3, z); marque.userData.y = y + 0.3; marque.userData.t = 0; marque.visible = true;
    const g = corps(); if (!g || O.occupe) return;
    const dx = x - g.position.x, dz = z - g.position.z, cap0 = vend.rotation.y, vise = Math.atan2(-dx, -dz), e = Math.atan2(Math.sin(vise - cap0), Math.cos(vise - cap0));
    geste = { t: 0, cap0, cap: cap0 + Math.max(-1.1, Math.min(1.1, e)), but: new THREE.Vector3(x, y, z) };
    visageDe(vend.userData.avatar?.group).then((v) => { if (!v) return; const w = O.salle.localToWorld(new THREE.Vector3(x, y, z)); setTimeout(() => v.regarder(() => w), 250); setTimeout(() => v.regarder(() => ctx.camera?.position ?? null), 2300); }).catch(() => {});
  }
  let marque = null; const _d = new THREE.Vector3(), _s = new THREE.Vector3();
  const gestes = (dt) => {
    if (marque?.visible) { const u = marque.userData, p = ctx.playerPos(), [a, c] = local(p.x, p.z); u.t += dt; marque.rotation.y += dt * 2; marque.position.y = u.y + 0.05 * Math.sin(u.t * 3); if (u.t > 25 || (u.t > 1.5 && Math.hypot(a - marque.position.x, c - marque.position.z) < 1.1) || ctx.boutiqueIci !== O) marque.visible = false; }
    if (!geste) return; const g = corps(), G0 = geste; if (O.occupe) { geste = null; return; } // (il a les mains prises)
    G0.t += dt; const fin = G0.t > 3.4, k = Math.min(1, dt * 7); g.rotation.y += ((fin ? G0.cap0 : G0.cap) - g.rotation.y) * k;
    if (fin) { g.userData.mains = null; if (G0.t > 4.4) { g.rotation.y = G0.cap0; geste = null; } return; }
    if (G0.t < 0.25) return;
    g.updateMatrix(); _d.copy(G0.but).applyMatrix4(g.matrix.clone().invert()); const s = _d.x >= 0 ? 1 : -1; _d.sub(_s.set(0.19 * s, 1.42, 0)).normalize();
    const m = [0.19 * s + _d.x * 0.54, 1.42 + _d.y * 0.54, _d.z * 0.54, _d.x, _d.y, _d.z], h = -_d.y, n = Math.hypot(_d.x * h, 1 + _d.y * h, _d.z * h); // (pouce en l'air)
    g.userData.mains = { [s > 0 ? 'r' : 'l']: [...m, (_d.x * h) / n, (1 + _d.y * h) / n, (_d.z * h) / n], ouvertes: true };
  };
  const O = { id: b.id, lieux: {}, gestes, x: b.x, z: b.z, b, G, fond, monde, local, dedans, porte: { c: cp, w: PW }, dire, salle: null };
  /** point d'interaction dans la salle */
  O.montrer = montrer; O.demander = orienter;
  O.point = (x, y, z, r, label, action, when, libre = false) => { const [wx, wz] = monde(x, z), it = { x: wx, z: wz, y: b.sol + y, r, label, action, when: () => { if (O.occupe && !libre) return false; const p = ctx.playerPos?.(); return !!p && dedans(p) && (!when || when()); } }; ctx.interactables.push(it); return it; };
  O.meubler = () => {
    const salle = O.salle = new THREE.Group(); salle.name = `boutique-${b.id}-salle`;
    const lampes = []; { const nx = Math.max(2, Math.round((x1 - x0) / 2.6)), nz = Math.max(2, Math.round(b.prof / 2.4)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) lampes.push([x0 + ((x1 - x0) * (i + 0.5)) / nx, PLAF - 0.05, -EP + ((Z + EP) * (j + 0.5)) / nz]); }
    const lum = ([x, y, z], n) => { // jour de la rue + coins plus sombres, cuit dans les couleurs de sommets
      const rue = 0.34 * Math.exp(z / 3.2) * (0.5 + 0.5 * Math.max(0, n[2])), coin = 0.76 + 0.24 * Math.min(1, Math.min(Math.max(0, y), Math.max(0, PLAF - y)) / 0.45 + 0.1) * Math.min(1, Math.min(x - x0, x1 - x, z - Z) / 0.5 + 0.55);
      return (0.4 + rue) * coin * (n[1] > 0.5 ? 1.06 : n[1] < -0.5 ? 0.6 : 0.86 + 0.09 * n[0] + 0.05 * n[2]);
    };
    lum.chaud = ([x, y, z]) => { let s = 0; for (const [a, c, d] of lampes) s += Math.exp(-((x - a) ** 2 + (y - c) ** 2 * 0.22 + (z - d) ** 2) / 1.6); return 0.4 * Math.min(1.25, s); };
    const D = atelier(lum, MARQUES.blanc), Ve = atelier(null, MARQUES.blanc);
    // un plan carrelé par cases d'environ `pas` mètres : a, u et v = vecteurs (longueurs réelles)
    const nappe = (a, u, v, marque, pas = 1.25, t = 0xffffff, k = 1) => { const lu = Math.hypot(...u), lv = Math.hypot(...v), n = Math.max(1, Math.round(lu / pas)), m = Math.max(1, Math.round(lv / pas)), P = (i, j) => [0, 1, 2].map((q) => a[q] + (u[q] * i) / n + (v[q] * j) / m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) D.quad([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], MARQUES[marque], t, k); };
    const l = x1 - x0, p = b.prof, h = PLAF;
    nappe([x0, 0, -0.16], [l, 0, 0], [0, 0, -p + 0.16], S.sol, S.sol === 'damier' ? 1.6 : 1.5); nappe([x0, h, Z], [l, 0, 0], [0, 0, p - 0.16], 'enduit', 1.6, 0xffffff, 1.15);
    const at = S.atelier && [x0 + S.atelier[0] - S.atelier[1] / 2, x0 + S.atelier[0] + S.atelier[1] / 2, S.atelier[2]];
    for (const [a, c, y] of at ? [[x0, at[0], 0], [at[1], x1, 0], [at[0], at[1], at[2]]] : [[x0, x1, 0]]) nappe([a, y, Z], [c - a, 0, 0], [0, h - y, 0], S.mur, 1.25, S.teinteMur); nappe([x0, 0, -0.16], [0, 0, -p + 0.16], [0, h, 0], S.mur, 1.25, S.teinteMur); nappe([x1, 0, Z], [0, 0, p - 0.16], [0, h, 0], S.mur, 1.25, S.teinteMur);
    const face = (a, c, y2, y3) => { if (c - a > 0.02 && y3 - y2 > 0.02) nappe([c, y2, -EP], [a - c, 0, 0], [0, y3 - y2, 0], 'enduit', 1.25, S.teinteMur, 0.9); };
    let t = x0; for (const [a, c, bas] of [...baies.map(([a, c]) => [a, c, VB]), [porte[0], porte[1], 0]].sort((q, r) => q[0] - r[0])) { face(t, a, 0, h); face(a, c, VH, h); if (bas) { face(a, c, 0, bas); D.boite(a, c, bas - 0.03, bas, -EP - 0.16, -0.1, S.bois, { k: 1.3 }); } t = c; } face(t, x1, 0, h);
    for (const [xx, s] of [[porte[0], 1], [porte[1], -1]]) { const e = xx + s * 0.05; for (const [q, r, y2, y3] of [[-EP - 0.8, -EP, 0.02, 0.32], [-EP - 0.8, -EP, 2.2, 2.32], [-EP - 0.8, -EP - 0.72, 0.32, 2.2], [-EP - 0.08, -EP, 0.32, 2.2]]) D.boite(e - 0.02, e + 0.02, y2, y3, q, r, S.bois, { k: 1.4 }); Ve.quad([[e, 0.32, -EP - 0.05], [e, 0.32, -EP - 0.75], [e, 2.2, -EP - 0.75], [e, 2.2, -EP - 0.05]]); D.boite(e + s * 0.05 - 0.012, e + s * 0.05 + 0.012, 0.95, 1.35, -EP - 0.72, -EP - 0.69, 0xc9a548); }
    for (const [a, , c] of lampes) { D.boite(a - 0.34, a + 0.34, PLAF - 0.05, PLAF, c - 0.06, c + 0.06, 0xffffff, { k: 3, sans: 'H' }); }
    for (const [q, r, s2, t2] of [...(at ? [[x0, at[0], Z, Z + 0.02], [at[1], x1, Z, Z + 0.02]] : [[x0, x1, Z, Z + 0.02]]), [x0, x0 + 0.02, Z, -EP], [x1 - 0.02, x1, Z, -EP]]) D.boite(q, r, 0, 0.12, s2, t2, S.bois, { k: 1.2 });

    const poser = (look, avatar, x, z, yaw, opt = {}) => { const hum = buildHuman(look), g = hum.group; g.userData.hum = hum; g.position.set(x, opt.y ?? 0, z); g.rotation.y = yaw; salle.add(g); swapForAvatar(ctx, g, avatar, { interieur: true, exact: true, ...opt }); return g; };
    const kit = { THREE, ctx, O, D, Ve, bloc, nappe, MARQUES, x0, x1, Z, EP, PLAF, salle, mats: M, audio, notify, mesh, baies, porte, VB, dire, atelier, lum, buildAvatar,
      // un tableau / une affiche : centre, largeur, hauteur, sur quel mur ('fond', 'g', 'd')
      cadre(marque, mur, c, y, w, hh, bord = 0x2a201a, k = 1.2) { for (const [e, d, m, tt] of [[0.035, 0.02, 'blanc', bord], [0, 0.028, marque, 0xffffff]]) { const a = w / 2 + e, y2 = y - hh / 2 - e, y3 = y + hh / 2 + e; D.quad(mur === 'fond' ? [[c - a, y2, Z + d], [c + a, y2, Z + d], [c + a, y3, Z + d], [c - a, y3, Z + d]] : mur === 'g' ? [[x0 + d, y2, c + a], [x0 + d, y2, c - a], [x0 + d, y3, c - a], [x0 + d, y3, c + a]] : [[x1 - d, y2, c - a], [x1 - d, y2, c + a], [x1 - d, y3, c + a], [x1 - d, y3, c - a]], MARQUES[m], tt, k); } },
      at, visage: () => visageDe(vend?.userData.avatar?.group),
      vendeur(x, z, yaw, opt = {}) { const g = vend = poser({ shirt: 0x7a5a48, pants: 0x2b2b30, fem: /^fe/.test(W.avatar), ...W.look }, W.avatar, x, z, yaw, opt); const id = `boutique_${b.id}`; donnerVisage(ctx, id, () => g.userData.avatar?.group); return g; },
      parler(x, z, r = 2.1) {
        const boutons = (DEMANDES[b.id] ?? []).filter((d) => d.bouton).map((d) => ({ label: d.bouton[EN ? 1 : 0], run: () => orienter(d) }));
        O.point(x, 1.35, z, r, `E — Parler à ${W.nom.split(',')[0]}`, () => {
          if (ctx.talkTo?.(`boutique_${b.id}`, { title: W.nom, emoji: W.emoji, timbre: W.timbre, sansMission: true, salut: () => replique('salut'), fallback: () => replique('salut').texte, demandes: boutons, demande: (t) => { const d = demande(b.id, t); return d && (() => orienter(d)); } })) return;
          if (state.overlayOpen) return; // sans modèle de langue : les demandes, au bouton
          dire('salut'); ouvrirChoix({ titre: `${W.emoji} ${W.nom}`, options: boutons.map((d) => ({ label: d.label, action: d.run })), annuler: EN ? 'Just looking' : 'Je regarde seulement' });
        });
      },
      poser };
    O.dire = dire; O.animer = MEUBLES[b.id](kit) ?? null;
    salle.add(mesh(D.fin(), M.dedans, `boutique-${b.id}-dedans`)); const gv = Ve.fin(); if (gv.attributes.position.count) salle.add(mesh(gv, M.verre, `boutique-${b.id}-verre`, { renderOrder: 2 }));
    G.add(salle);
  };
  return O;
}
