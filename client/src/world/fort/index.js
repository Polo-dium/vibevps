// LE FORT DES GONES, mise en marche (24/12/2026). Plan : plan.js ; salles : pieces.js ; dehors :
// dehors.js ; ce qui bouge : effets.js ; personnages : pnj.js ; histoire : histoire.js.
//   ctx.fort = l'interface dont se servent les missions (voir docs/FORT.md) : portes, ascenseurs, alerte,
//   lumière et mur-écran par salle, repères nommés, événements.
// Une seule règle de sol : `solFort` (plan.js) d'après la hauteur des pieds — dessus on est sur la
// montagne, dedans on est dans le fort, sans téléportation. Les salles sont bâties une par image quand
// on approche, et seules celles qu'on peut voir (portes ouvertes) sont dessinées.
import { meublerObjets } from './objets.js';
import * as THREE from 'three';
import * as P from './plan.js';
import { chargerTextures, Enseignes, horloge, matiereFort } from './bati.js';
import { creerOutils, imagesEcran } from './outils.js';
import * as SALLE from './pieces.js';
import * as FX from './effets.js';
import { batirDehors } from './dehors.js';
import { audio } from '../../audio.js';
import { state } from '../../state.js';
import { nomDuLieu } from './textes.js';
import { peuplerFort } from './gens.js';
import { creerHistoire } from './histoire.js';
import { creerAlerte } from './alerte.js';
import { garerRafale, vehiculesDuFort } from './rafaleFort.js';

const { YA, YB, YR, AX, CZ, SALLES, PORTES, LIEUX } = P;
// pièce bâtie → fonction ; voisines : [pièce, porte qui les sépare]
const PIECES = { haut: SALLE.haut, puits: SALLE.puits, galerie: SALLE.galerie, place: SALLE.place, sasHangar: SALLE.sasHangar, couloir: SALLE.couloir, commande: SALLE.commande, hangar: SALLE.hangar, piste: SALLE.piste, labo: SALLE.labo, infirmerie: SALLE.infirmerie, mess: SALLE.mess, chambree: SALLE.chambree, silo: SALLE.silo, cage: null, boule: SALLE.boule };
const VOISINS = { haut: [['puits', 'monteHaut']], puits: [['haut', 'monteHaut'], ['galerie', 'monteBas']], galerie: [['puits', 'monteBas'], ['place']], place: [['galerie'], ['sasHangar'], ['couloir'], ['cage'], ['commande', 'commande']], sasHangar: [['place'], ['hangar', 'hangar']], hangar: [['sasHangar', 'hangar'], ['piste']], piste: [['hangar']], couloir: [['place'], ['labo', 'labo'], ['infirmerie', 'infirmerie'], ['mess', 'mess'], ['chambree', 'chambree'], ['silo', 'silo']], labo: [['couloir', 'labo']], infirmerie: [['couloir', 'infirmerie']], mess: [['couloir', 'mess']], chambree: [['couloir', 'chambree']], silo: [['couloir', 'silo']], commande: [['place', 'commande']], cage: [['place']], boule: [['cage']] };
const PIECE_DE = { portail: 'haut', garde: 'haut', acces: 'haut', monte: 'puits', versCommande: 'commande', versHangar: 'sasHangar', passerelle: 'hangar', escalier: 'hangar', verre: 'cage', ronde: 'boule' };
const pieceDe = (s) => (s ? PIECE_DE[s.id] ?? s.id : null);

export function buildFort(ctx, H) {
  const e = { monte: YA, verre: YB }; // hauteurs des deux ascenseurs
  const O = creerOutils(ctx), E = new Enseignes(); O.images = imagesEcran(E);
  const dehors = batirDehors(ctx, H, O), G = new THREE.Group(); G.name = 'fort-dedans'; G.userData.dansInterieur = true; G.userData.noCull = G.userData.noTile = true; ctx.scene.add(G);
  const ecoute = {}, emettre = (evt, d) => { for (const f of ecoute[evt] ?? []) { try { f(d); } catch (err) { console.error('[fort]', evt, err); } } };
  const fort = { P, e, lieux: LIEUX, salle: null, piece: null, dedans: false, badge: 0, alerte: 0, pieces: {}, portes: {}, echos: [], ecran: { titre: 'VEILLE', lignes: [] } };
  const nuitDuFort = {}; // pièce → { r, g, b, k } réglages de lumière posés par l'histoire
  const pos = () => ctx.playerPos?.();

  // ---------- sol : à qui demande sans donner sa hauteur (objets posés, voiture), celle du joueur
  const natif = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    if (x > -377 && x < -102 && z > -329 && z < 105) { const y = ctx.solY ?? pos()?.y; if (y != null && y > -1e8) { const s = P.solFort(x, y, z, e); if (s != null) return s; } }
    return natif(x, z);
  };
  const base = (x, z) => natif(x, z);

  // ---------- salles, à la demande
  // centre du balayage des gyrophares, et pas où il se répète dans une salle longue (bati.js)
  const foyer = (id) => { const L = Object.values(SALLES).filter((s) => pieceDe(s) === id && s.id !== 'versHangar' && s.id !== 'versCommande'), s = L.length ? L : [SALLES.versHangar], a = Math.min(...s.map((q) => q.x0)), b = Math.max(...s.map((q) => q.x1)), c = Math.min(...s.map((q) => q.z0)), d = Math.max(...s.map((q) => q.z1)), pas = (l) => (l > 44 ? l / Math.round(l / 28) : 1e4); const px = pas(b - a), pz = pas(d - c); return [px > 1e3 ? (a + b) / 2 : a + px / 2, pz > 1e3 ? (c + d) / 2 : c + pz / 2, px, pz]; };
  const faire = (id) => {
    if (fort.pieces[id]) return fort.pieces[id];
    const t = performance.now(); let r;
    E.debut();
    if (id === 'cage') { const mat = matiereFort({ mur: [0.1, 0.09, 0.08] }); r = { mesh: FX.creerCage(mat), mat }; } else r = PIECES[id](ctx, O, E);
    r.g = new THREE.Group(); r.g.name = `fort-${id}`; r.g.visible = false; for (const m of [r.mesh, r.enseignes, r.secours]) if (m) r.g.add(m);
    r.ms = performance.now() - t; r.tri = r.mesh.geometry.index.count / 3; r.lum = [1, 1, 1]; r.vise = [1, 1, 1]; G.add(r.g); r.mat.userData.U.uGy?.value.set(...foyer(id));
    fort.pieces[id] = r; meubler[id]?.(r); meublerObjets(ctx, id, r, O); emettre('piece', id);
    return r;
  };

  // ---------- portes : elles s'ouvrent à l'approche (badge suffisant), se ferment derrière
  const PASSE = 0.02;
  for (const [id, d] of Object.entries(PORTES)) {
    const vue = FX.creerPorte(d, E), hx = d.axe === 'x' ? 0.35 : d.l / 2, hz = d.axe === 'x' ? d.l / 2 : 0.35;
    const col = { minX: d.x - hx, maxX: d.x + hx, minZ: d.z - hz, maxZ: d.z + hz, minY: d.y - 0.5, maxY: d.y + d.h, noClimb: true, porte: id };
    G.add(vue.g); vue.poser(0);
    fort.portes[id] = { ...d, id, vue, col, pleine: false, k: 0, force: null, dehorsLoin: true,
      genre: d.genre, ouvrir() { this.force = true; }, fermer() { this.force = false; }, libre() { this.force = null; } };
  }
  const poserMur = (p, plein) => { if (p.pleine === plein) return; p.pleine = plein; if (plein) ctx.colliders.push(p.col); else ctx.colliders.remove?.(p.col); };
  let refus = 0;
  const veut = (p, q, dt) => { // faut-il qu'elle soit ouverte ?
    if (p.niveau) return Math.abs(e.monte - (p.niveau === 'haut' ? YA : YB)) < 0.02 && monte.v === 0;
    if (fort.rouge?.passe(p)) return true; // (la garde passe : alerte.js)
    if (p.force !== null) return p.force;
    if (!q || Math.abs(q.y - p.y) > 9) return false;
    const u = p.axe === 'x' ? q.x - p.x : q.z - p.z, v = p.axe === 'x' ? q.z - p.z : q.x - p.x, roule = ctx.drivenCar?.() || state.driving, portee = p.genre === 'vitree' ? 3.6 : p.genre === 'roche' ? (roule ? 260 : 26) : roule ? 26 : 11;
    if (Math.abs(u) > portee || Math.abs(v) > p.l / 2 + 3) return false;
    if (fort.badge < p.badge) { refus -= dt; if (Math.abs(u) < 3.2 && refus <= 0) { refus = 6; emettre('refus', p.id); } return false; }
    return true;
  };

  // ---------- ascenseurs
  const monte = { v: 0, cible: YA, attente: 0 }, verre = { v: 0, cible: YB, attente: 0 };
  fort.monte = monte; fort.verre = verre;
  const aller = (A, y) => { if (Math.abs(A.cible - y) < 0.01) return; A.cible = y; audio.reward && sons.clac(0.7); emettre('ascenseur', { quel: A === monte ? 'monte' : 'verre', vers: y }); };
  fort.appeler = (quel, y) => aller(quel === 'monte' ? monte : verre, y);
  const bouger = (A, cle, y0, y1, vmax, acc, dt) => { // rampe douce, arrêt exact
    const d = A.cible - e[cle]; if (d === 0) { A.v = 0; return 0; }
    const s = Math.sign(d), frein = Math.sqrt(2 * acc * Math.abs(d)); A.v += Math.max(-acc * dt * 1.6, Math.min(acc * dt, s * Math.min(vmax, frein) - A.v)) || 0;
    if (Math.abs(A.v) < 0.12) A.v = s * 0.12; let pas = A.v * dt; if (Math.abs(pas) >= Math.abs(d)) { pas = d; A.v = 0; sons.clac(0.8); }
    e[cle] = A.v === 0 ? A.cible : e[cle] + pas; return pas / Math.max(1e-4, dt);
  };
  const plateau = SALLE.plateau(O, E); plateau.matrixAutoUpdate = true; plateau.position.set(-284, YA, CZ); G.add(plateau);
  const cabine = FX.creerCabine(); cabine.position.set(AX, YB, CZ); cabine.name = 'fort-cabine'; G.add(cabine);
  { // autour de la cabine : anneau fermé entre les deux paliers, portes aux paliers
    const pan = (a0, a1, y0, y1) => ({ minX: AX + Math.min(Math.cos(a0), Math.cos(a1)) * 2.75 - 0.2, maxX: AX + Math.max(Math.cos(a0), Math.cos(a1)) * 2.75 + 0.2, minZ: CZ + Math.min(Math.sin(a0), Math.sin(a1)) * 2.75 - 0.2, maxZ: CZ + Math.max(Math.sin(a0), Math.sin(a1)) * 2.75 + 0.2, minY: y0, maxY: y1, noClimb: true, seg: [AX + Math.cos(a0) * 2.75, CZ + Math.sin(a0) * 2.75, AX + Math.cos(a1) * 2.75, CZ + Math.sin(a1) * 2.75] });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + Math.PI / 8, b = a + Math.PI / 4; if (i === 3) ctx.colliders.push(pan(a, b, YB + 3.6, YR + 4)); else ctx.colliders.push(pan(a, b, YB - 0.5, i === 7 ? YR - 0.4 : YR + 4)); }
    const Q = Math.PI / 8; fort.portes.verreBas = { id: 'verreBas', col: pan(Math.PI - Q, Math.PI + Q, YB - 0.5, YB + 3.6), pleine: false, palier: YB }; fort.portes.verreHaut = { id: 'verreHaut', col: pan(-Q, Q, YR - 0.4, YR + 4), pleine: false, palier: YR };
  }
  const sons = FX.creerSons(); fort.sons = sons;

  // ---------- ce que chaque salle reçoit en plus de ses murs
  let holo = null, mur = null, cuve = null, antenne = null, balises = null, pont = null, gyros = null, vitres = null;
  const verreMat = new THREE.MeshBasicMaterial({ color: 0x9fd0d8, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const vitre = (g, l, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), verreMat); m.position.set(x, y, z); m.rotation.y = ry; m.userData.noShadow = true; m.renderOrder = 4; g.add(m); };
  const meubler = {
    haut: ({ g }) => { vitre(g, 13.4, 1.9, -332.8, YA + 2.05, CZ + 6.27, 0); vitre(g, 3, 1.9, -326.07, YA + 2.05, CZ + 7.7, Math.PI / 2); },
    place: ({ g }) => { vitres = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 2.72, 20, 40, 1, true), verreMat); vitres.position.set(AX, YB + 13.6, CZ); vitres.userData.noShadow = true; vitres.renderOrder = 4; g.add(vitres); const bas = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 2.72, 3.6, 36, 1, true, -Math.PI / 2 + 0.4, Math.PI * 2 - 0.8), verreMat); bas.position.set(AX, YB + 1.8, CZ); bas.renderOrder = 4; bas.userData.noShadow = true; g.add(bas); },
    commande: ({ g }) => { holo = FX.creerHologramme(base, ctx.worldBound ?? 4500); g.add(holo.m); mur = FX.creerMurEcran(base, ctx.worldBound ?? 4500); g.add(mur.mesh); },
    labo: ({ g }) => { cuve = FX.creerCuve(); g.add(cuve.g); },
    silo: ({ g }) => { vitre(g, 12, 4.1, -103.02, YB + 2.95, CZ, Math.PI / 2); },
    hangar: ({ g }) => { pont = FX.creerPont(); g.add(pont); vitre(g, 22, 1.75, -211.55, YB + 7.02, -179, Math.PI / 2); },
    piste: ({ g }) => { balises = FX.creerBalises(); g.add(balises.m); },
    boule: ({ g }) => { antenne = FX.creerAntenne(); g.add(antenne.g); },
  };
  { const y = YB; gyros = FX.creerGyros([[-290.5, YA + 5.6, CZ - 5.4], [-318, YA + 5.6, CZ], [-275, y + 6.9, CZ - 3], [-215, y + 6.9, CZ + 3], [AX - 14, y + 9.9, CZ - 11], [AX + 14, y + 9.9, CZ + 11], [AX + 13, y + 9.9, CZ - 12], [AX - 5.6, y + 7, -243], [AX - 7, y + 8.3, -205.6], [AX + 7, y + 8.3, -205.6], [AX - 10.4, y + 11, -130.8], [AX + 10.4, y + 11, -130.8], [-114, y + 4.4, CZ - 2.6], [-218, y + 8.6, -300], [-172, y + 8.6, -300], [AX - 8.6, y + 8, 60], [AX + 8.6, y + 8, 60], [AX - 8.6, y + 8, -40], [AX + 8.6, y + 8, -40],
    [-329, YA + 5.7, CZ + 4], [-352, YA + 5.7, CZ - 4.4], [-245, y + 6.9, CZ + 4.6], [-150, y + 4.3, CZ + 2.8], [-155, y + 4.9, -278], [-157, y + 4.3, -249], [-126, y + 4.9, -278], [-127, y + 3.9, -249], [-107, y + 5.9, CZ + 4]]);
    G.add(gyros.m, gyros.f); gyros.m.visible = gyros.f.visible = false; }

  // ---------- interactions : ascenseurs, caillou, vue
  const quand = (f) => () => { const q = pos(); return !!q && f(q); };
  const inter = (x, y, z, r, label, action, when) => { const it = { x, z, y: y + 1.15, y0: y - 1, y1: y + 3, r, label, action, when }; ctx.interactables.push(it); return it; };
  const surPlateau = (q) => Math.abs(q.x + 284) < 8 && Math.abs(q.z - CZ) < 8 && Math.abs(q.y - e.monte) < 1.5, dansCabine = (q) => Math.hypot(q.x - AX, q.z - CZ) < 2.7 && Math.abs(q.y - e.verre) < 1.5;
  const boutonM = inter(-280.4, YA, CZ + 5.7, 4.2, 'E — Descendre au fort', () => aller(monte, e.monte > YB + 15 ? YB : YA), quand((q) => surPlateau(q) && monte.v === 0));
  const appelH = inter(-293.6, YA, CZ + 4.4, 2.4, 'E — Appeler le monte-charge', () => aller(monte, YA), quand((q) => q.y > YA - 2 && monte.v === 0 && e.monte < YA - 1));
  const appelB = inter(-274.4, YB, CZ + 5.2, 2.4, 'E — Appeler le monte-charge', () => aller(monte, YB), quand((q) => q.y < YB + 4 && monte.v === 0 && e.monte > YB + 1));
  const boutonV = inter(AX, YB, CZ + 2.05, 2.3, 'E — Monter à la boule', () => aller(verre, e.verre > YB + 50 ? YB : YR), quand((q) => dansCabine(q) && verre.v === 0));
  inter(AX - 3.4, YB, CZ, 2.2, 'E — Appeler l’ascenseur de verre', () => aller(verre, YB), quand((q) => q.y < YB + 4 && verre.v === 0 && e.verre > YB + 1));
  inter(AX + 3.6, YR, CZ, 2.2, 'E — Appeler l’ascenseur de verre', () => aller(verre, YR), quand((q) => q.y > YR - 3 && verre.v === 0 && e.verre < YR - 1));
  inter(AX + 9.5 - 1.9, YB, CZ + 9.5 - 2.0, 1.9, 'E — Toucher le Caillou (ça porte bonheur)', () => { audio.thud?.(); emettre('caillou'); }, undefined);
  inter(P.RADOME.x + Math.cos(1.25) * 14.2, YR, P.RADOME.z + Math.sin(1.25) * 14.2, 1.7, 'E — Regarder Lyon', () => { ctx.setLook?.(Math.atan2(-(2559 - AX), -(8968 - CZ)), -0.035); ctx.notify?.('🔭 Tout au fond, entre les deux fleuves : Lyon. C’est elle qu’on garde.'); emettre('longue-vue'); }, undefined);
  let autoM = 0; // en voiture ou à moto : le plateau part tout seul

  // ---------- lumière : dedans, ni soleil ni nuit (main.js lit ctx.lieuClos) ; de dehors, rien ne change
  ctx.lieuClos = { k: 0, expo: 1.18, hemi: new THREE.Color(0.95, 0.93, 0.88), sol: new THREE.Color(0.36, 0.36, 0.36), i: 1.5, cle: new THREE.Color(1, 0.95, 0.86), cleI: 1.5, dir: new THREE.Vector3(0.35, 1, 0.25).normalize() };
  const AMB = { commande: [0.42, 0.62, 0.78, 0.8], haut: [1, 0.88, 0.7, 1.15], puits: [1, 0.85, 0.65, 0.9], mess: [1, 0.82, 0.6, 1.1], labo: [0.95, 1, 1, 1.7], infirmerie: [1, 1, 0.97, 1.6], boule: [0.9, 0.97, 1, 1.6], piste: [0.9, 0.93, 1, 1.0], silo: [1, 0.8, 0.6, 1] };
  // le jour ne se voit que par une ouverture (render/interieurs.js) — ou pas du tout
  let ouverture = null;
  (ctx.interieurs ??= []).push({ nom: 'fort', dedans: (q) => fort.dedans && fort.cache(q), get porte() { return ouverture?.p ?? null; }, get nx() { return ouverture?.nx ?? 0; }, get nz() { return ouverture?.nz ?? 0; }, get demi() { return ouverture?.demi ?? 1; }, get h() { return ouverture?.h ?? 1; } });
  const OUV = { haut: { p: [P.PORTAIL.x - 0.9, YA, CZ], nx: -1, nz: 0, demi: 5.4, h: 6.6, porte: 'portail' }, piste: { p: [AX, YB, P.BOUCHE.z + 0.5], nx: 0, nz: 1, demi: 9.4, h: 10.8, porte: 'piste' }, boule: { p: [P.RADOME.x - 11.2, YR, CZ], nx: -1, nz: 0, demi: 1.3, h: 2.7, porte: null } };
  const dansBoule = (q) => Math.hypot(q.x - P.RADOME.x, q.y - P.RADOME.y, q.z - P.RADOME.z) < 12.3 && q.y > YR - 0.5;
  fort.cache = (q) => { const s = P.salleA(q.x, q.y - 1.3, q.z, e); return !!s && (s.id === 'ronde' ? dansBoule(q) : true); };

  // ---------- chaque image
  let temps = 0, prochaine = 0, vuAvant = null, texte = 0, sorti = true;
  const veille = ['RAS sur la Saône', 'RAS sur le Rhône', 'boule : 6 tours/min', 'pigeons : 28', 'café : critique'];
  ctx.updatables.push((dt) => {
    const q = pos(); if (!q) return;
    temps += dt; horloge.value = temps % 1000;
    const loin = Math.min(Math.hypot(q.x - P.PORTAIL.x, q.z - CZ), Math.hypot(q.x - P.BOUCHE.x, q.z - P.BOUCHE.z), Math.hypot(q.x - AX, q.z - CZ, (q.y - YR) * 0.5));
    // où est-on ?
    const s = P.salleA(q.x, q.y, q.z, e), avant = fort.salle; fort.salle = s; fort.dedans = !!s && !s.dehors || !!s && dansBoule({ x: q.x, y: q.y + 1.3, z: q.z }); fort.piece = pieceDe(s);
    if ((avant?.nom ?? null) !== (s?.nom ?? null)) emettre('salle', s?.id ?? null);
    ctx.fortDedans = fort.dedans; if (fort.dedans || !sorti) ctx.sousVoute = fort.dedans; sorti = !fort.dedans;
    // ascenseurs
    const vM = bouger(monte, 'monte', YB, YA, 4.2, 2.2, dt), vV = bouger(verre, 'verre', YB, YR, 11, 3.2, dt); plateau.position.y = e.monte; cabine.position.y = e.verre;
    state.plancher = surPlateau(q) ? vM : dansCabine(q) ? vV : 0;
    if ((state.driving || ctx.drivenCar?.()) && surPlateau(q) && monte.v === 0 && Math.abs(q.x + 284) < 7.7) { const v = ctx.drivenCar?.(); autoM = !v || Math.hypot(v.vx ?? 0, v.vz ?? 0) < 1.2 ? autoM + dt : 0; if (autoM > 1.1) { autoM = -8; aller(monte, e.monte > YB + 15 ? YB : YA); } } else if (!surPlateau(q)) autoM = 0;
    if ((state.driving || ctx.drivenCar?.()) && monte.v === 0) { if (q.y > YA - 2 && q.x > -312 && q.x < -292.5 && Math.abs(q.z - CZ) < 5 && e.monte < YA - 1) aller(monte, YA); if (q.y < YB + 4 && q.x > -275.5 && q.x < -258 && Math.abs(q.z - CZ) < 6 && e.monte > YB + 1) aller(monte, YB); }
    boutonM.label = e.monte > YB + 15 ? 'E — Descendre au fort' : 'E — Remonter au jour'; boutonM.y = e.monte + 1; boutonM.y0 = e.monte - 1; boutonM.y1 = e.monte + 3; boutonV.label = e.verre > YB + 50 ? 'E — Redescendre au fort' : 'E — Monter à la boule'; boutonV.y = e.verre + 1.05; boutonV.y0 = e.verre - 1; boutonV.y1 = e.verre + 3;
    // portes
    for (const p of Object.values(fort.portes)) {
      if (p.palier) { poserMur(p, !(Math.abs(e.verre - p.palier) < 0.05 && verre.v === 0)); continue; }
      const o = veut(p, q, dt) ? 1 : 0, v = p.genre === 'vitree' ? 3.2 : p.genre === 'grille' ? 0.9 : p.genre === 'roche' ? (state.driving ? 0.9 : 0.4) : 0.62, k = p.k + Math.sign(o - p.k) * Math.min(Math.abs(o - p.k), v * dt);
      if (o !== p.vise && Math.abs(q.y - p.y) < 14 && Math.hypot(q.x - p.x, q.z - p.z) < 45) sons.porte(p.genre !== 'vitree', Math.max(0.15, 1 - Math.hypot(q.x - p.x, q.z - p.z) / 45)); p.vise = o;
      if (k !== p.k) { p.k = k; p.vue.poser(k * k * (3 - 2 * k)); if (k === 1) emettre('porte', p.id); }
      poserMur(p, k < 0.72);
    }
    // salles à bâtir : une par image, la plus utile d'abord ; à dessiner : par les portes ouvertes
    const ici = fort.piece, vues = new Set();
    if (loin < 260 || ici) {
      chargerTextures(ctx.detail === 'bas' ? 2 : 4);
      const file = ici ? [ici] : loin < 60 && q.z < 0 && q.y < YR - 20 ? ['haut'] : q.z > 60 ? ['piste'] : ['haut'];
      for (let i = 0; i < file.length; i++) for (const [n] of VOISINS[file[i]] ?? []) if (!file.includes(n)) file.push(n);
      if ((prochaine -= dt) <= 0) { const n = file.find((id) => !fort.pieces[id]); if (n) { faire(n); prochaine = 0.03; } }
      if (ici && !fort.pieces[ici]) faire(ici);
      const ouverte = (p) => !p || fort.portes[p].k > PASSE || fort.portes[p].genre === 'vitree'; // (une porte vitrée laisse voir)
      const voir = (id, prof) => { if (vues.has(id) && prof < 2) return; vues.add(id); if (prof <= 0) return; for (const [n, p] of VOISINS[id] ?? []) if (ouverte(p) || (p === 'monteHaut' || p === 'monteBas')) voir(n, prof - 1); };
      if (ici) voir(ici, ici === 'cage' ? 1 : 2); else { if (q.x < -330 && loin < 170) voir('haut', 1); if (q.z > 60 && ouverte('piste')) voir('piste', 1); }
      if (ici === 'cage' || ici === 'boule') { if (e.verre < YB + 26) vues.add('place'); if (e.verre > YR - 30 || ici === 'boule') vues.add('boule'); }
    }
    for (const id in fort.pieces) {
      const r = fort.pieces[id]; r.g.visible = vues.has(id);
      if (!r.g.visible) continue;
      const U = r.mat.userData.U, n = nuitDuFort[id]; for (let i = 0; i < 3; i++) { r.vise[i] = n ? n[i] : 1; r.lum[i] += (r.vise[i] - r.lum[i]) * (1 - Math.exp(-dt * 5)); } U.uLum.value.setRGB(...r.lum); U.uAl.value = fort.alerteK; U.uJus.value = 0.35 + 0.65 * Math.max(0, Math.sin(temps * 3.7)) ** 2;
    }
    fort.vues = vues;
    const cote = (p) => vues.size && [...vues].some((id) => (VOISINS[id] ?? []).some(([, k]) => k === p.id) || (p.id === 'portail' && id === 'haut') || (p.id === 'sas' && id === 'haut') || (p.id === 'piste' && id === 'piste'));
    for (const p of Object.values(fort.portes)) if (p.vue) { p.vue.g.visible = (p.k < 0.995 || p.genre === 'vitree') && (cote(p) || (!ici && loin < 220 && (p.id === 'portail' || p.id === 'piste'))); const U = p.vue.mat.userData.U; U.uAl.value = fort.alerteK; }
    plateau.visible = vues.has('puits'); cabine.visible = vues.has('cage') || vues.has('place') || (q.y > YR - 12 && Math.hypot(q.x - AX, q.z - CZ) < 60);
    fort.alerteK = (fort.alerteK ?? 0) + (fort.alerte - (fort.alerteK ?? 0)) * (1 - Math.exp(-dt * 3)); gyros.m.visible = fort.alerteK > 0.02 && vues.size > 0; gyros.f.visible = fort.alerteK > 0.5 && vues.size > 0; gyros.U.uK.value = fort.alerteK; gyros.U.uT.value = temps % 1000; gyros.U.uE.value = (ctx.camera ? innerHeight / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360)) : 700);
    for (const m of [plateau, cabine.children[0]]) if (m) m.material.userData.U.uAl.value = fort.alerteK;
    // ce qui tourne
    if (antenne && vues.has('boule')) { antenne.tour.rotation.y = -(Date.now() % 10000) / 10000 * Math.PI * 2 * (fort.antenneArret ? 0 : 1) + (fort.antenneCap ?? 0); }
    if (holo && vues.has('commande')) { holo.U.uT.value = temps % 1000; holo.U.uAl.value = fort.alerteK; mur.maj(dt, temps, { image: fort.ecran.image, alerte: fort.alerte > 0.5, titre: fort.ecran.titre, lignes: fort.ecran.lignes.length ? fort.ecran.lignes : veille, echos: [...fort.echos, ...(ctx.autresAvions?.() ?? []).slice(0, 5).map((a) => [a.x ?? a[0], a.z ?? a[2], 'AMI', '#66c8ff'])], salles: [['PORTAIL', 1], ['MONTE-CHARGE', monte.v === 0], ['HANGAR', 1], ['PISTE', fort.portes.piste.k < 0.5], ['ÉNERGIE', 1], ['SOUCHE 0', fort.alerte < 0.5], ['CAILLOU', 1], ['CAFÉ', 0]] }); }
    if (cuve && vues.has('labo')) { cuve.U.uT.value = temps % 1000; const d = Math.hypot(q.x + 146.5, q.z + 285.5); cuve.U.uK.value += ((fort.valse ? (Math.floor(temps * 2.4) % 3 ? 0.15 : 1.2) : d < 4 ? 1 : fort.alerteK) - cuve.U.uK.value) * dt * (fort.valse ? 7 : 1.2); }
    if (balises) { balises.U.uT.value = temps % 1000; balises.U.uAl.value = fort.alerteK; balises.U.uV.value = fort.envol ? 1.5 : 0.35; }
    if (pont && vues.has('hangar')) pont.position.z = -178 + 22 * Math.sin(Date.now() / 21000);
    dehors.maj(dt, Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.15) * 1.4)), gyros.U.uE.value, ici === 'boule' && dansBoule(ctx.camera?.position ?? q));
    // lumière du lieu
    const L = ctx.lieuClos, A = AMB[ici] ?? [1, 0.95, 0.86, 1.25], pres = ici === 'haut' ? Math.max(0, Math.min(1, (q.x - P.PORTAIL.x) / 14)) : ici === 'piste' ? Math.max(0, Math.min(1, (P.BOUCHE.z - q.z) / 26)) : 1, k = fort.dedans && !(state.driving && !ctx.drivenCar?.() && q.z > P.BOUCHE.z) ? pres : 0;
    L.k += (k - L.k) * (1 - Math.exp(-dt * 6)); if (k > 0) { const a = 1 - Math.exp(-dt * 4), r = fort.alerteK, n = fort.pieces[ici]?.lum ?? [1, 1, 1]; L.hemi.lerp(CT.setRGB(A[0] * n[0], A[1] * (1 - 0.7 * r) * n[1], A[2] * (1 - 0.75 * r) * n[2]), a); L.cle.copy(L.hemi); L.i += (A[3] * 1.2 - L.i) * a; L.cleI = L.i * 0.95; }
    const o = OUV[ici]; ouverture = o && (!o.porte || fort.portes[o.porte].k > PASSE) ? o : null; if (ici === 'hangar' && fort.portes.piste.k > PASSE) ouverture = OUV.piste;
    sons.maj(dt, { dedans: fort.dedans, vaste: ici === 'place' || ici === 'hangar' || ici === 'piste' ? 1 : 0, moteur: Math.min(1, Math.max(Math.abs(vM) / 4.2 * (Math.abs(q.x + 284) < 20 ? 1 : 0.2), Math.abs(vV) / 11 * (Math.hypot(q.x - AX, q.z - CZ) < 12 ? 0.7 : 0))) * (fort.dedans ? 1 : 0), alerte: fort.sirene ? 1 : 0, rouge: fort.rouge?.sirene && fort.sirene ? 1 : 0, temps });
    // nom de la salle, une fois en y entrant
    if (s && !s.dehors && s.nom !== vuAvant && fort.dedans && (texte -= dt) <= 0 && s.id !== 'versCommande') { vuAvant = s.nom; texte = 2.5; nomDuLieu(s.nom); } if (!s) vuAvant = null;
  });
  const CT = new THREE.Color();

  Object.assign(fort, {
    faire, base,
    sur: (evt, f) => { (ecoute[evt] ??= []).push(f); return () => { ecoute[evt] = ecoute[evt].filter((g) => g !== f); }; }, emettre,
    /** lumière d'une salle : [r, g, b] (1 = normale, 0 = noir), ou null pour rendre la main */
    lumiere: (piece, rvb) => { if (rvb) nuitDuFort[piece] = rvb; else delete nuitDuFort[piece]; },
    /** alerte générale : lumière rouge, gyrophares ; `sirene` : la corne en plus */
    alarme: (on, { sirene = on } = {}) => { fort.alerte = on ? 1 : 0; fort.sirene = !!sirene; emettre('alarme', on); },
    /** place le joueur à un repère nommé */
    aller: (lieu) => { const [x, y, z, cap] = LIEUX[lieu]; if (lieu === 'monteHaut') e.monte = monte.cible = YA; if (lieu === 'monteBas') e.monte = monte.cible = YB; ctx.teleport?.(x, y + 0.05, z, cap); },
    stats: () => ({ pieces: Object.fromEntries(Object.entries(fort.pieces).map(([k, r]) => [k, [Math.round(r.tri), Math.round(r.ms), r.g.visible]])), collisions: O.blocs.length }),
  });
  ctx.pois?.push({ id: 'fort', nom: 'Le fort des Gones — l’entrée', emoji: '🛡️', x: -386, z: CZ }, { id: 'boule-radar', nom: 'La boule du Mont Thou', emoji: '📡', x: P.RADOME.x, z: P.RADOME.z });
  const dansAvant = ctx.dansTunnel; ctx.dansTunnel = (x, z) => fort.dedans || !!dansAvant?.(x, z);
  const pocheAvant = ctx.inPocket; ctx.inPocket = (x, z) => fort.dedans || !!pocheAvant?.(x, z);
  ctx.fort = fort;
  fort.gens = peuplerFort(ctx, fort);
  fort.histoire = creerHistoire(ctx, fort, fort.gens);
  fort.rouge = creerAlerte(ctx, fort, fort.gens);
  fort.rafale = null; fort.sur('piece', (id) => { if (id === 'hangar') { fort.rafale = garerRafale(ctx, fort); vehiculesDuFort(ctx, fort, O); } });
  return fort;
}
