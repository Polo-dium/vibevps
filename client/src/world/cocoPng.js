// « DÉPENDANCE : coco.png » (22/12/2026, prototype demandé par Polo) — énigme
// coopérative à deux, ISOLÉE du jeu principal : adresse secrète `?coco`
// (rejoint quelqu'un qui attend, sinon ouvre un local), `?coco=CODE` (lien
// d'invitation), `?coco=solo` (le Stagiaire guide). Chargé à la demande.
// Le serveur décide (server/src/coco.js, règles shared/coco-regles.js) ; ici :
// décor (cocoDecor.js), interface (ui/cocoUi.js), et ce que chacun VOIT :
// le porteur de Coco ne voit plus que des noix de coco et son ami en PNG,
// l'autre voit les bonnes dalles et le guide à coups de flèches.
// LOGIQUE DU LIEU : le Laboratoire municipal des dépendances. Tout Lyon renvoie
// à une image de test que personne n'ose retirer ; son socle chauffe, il faut la
// mettre au frais. Une dalle qui « dépend de Coco » ne porte pas quand on la
// déplace ; une dalle autonome tient. L'absurde suit l'AVANCÉE (R.absurdite).
import * as THREE from 'three';
import * as R from '../../../shared/coco-regles.js';
import { state } from '../state.js';
import { makePocket } from './traboules.js';
import { buildAvatar } from './avatars.js';
import { visageDe } from './visages.js';
import { batirFosse, chuteY, CHUTE_S, SORTIE_S } from './cocoFosse.js';
import { photographier } from './cocoPhoto.js';
import { batirDecor, toile, ecrire, dessinerSymbole, U, NB_LAMPES } from './cocoDecor.js';
import { creerCocoUi } from '../ui/cocoUi.js';
import { creerSonCoco } from '../cocoSon.js';

const DIR = { avance: 0, droite: 1, recule: 2, gauche: 3 }; // quarts de tour horaires, vus d'en haut face à +u
const NOMS_SYM = ['le triangle', 'le rond', 'les vagues', 'la croix'];
const REFUS = { serveur: ['c_serveur', 'g_negatif'], corbeille: ['c_corbeille', 'g_renverse'] };
const VU_TOMBER = ['g_tombe1', 'g_tombe2', 'g_tombe3'];
const APRES = ['g_corde', 'c_mardi', null];
const T_ATT = R.FOSSE_MS.attaque / 1000;
// Le Gardien meuble les silences (même réplique chez les deux, le serveur donne le numéro)
const BANAL = [['g_mots', 'g_png'], ['g_chaise', 'g_plat']];
const BAVARDAGE = ['g_png', 'g_gif', 'g_mots'];
// Avatars de la salle : les mêmes personnages réalistes que dans la ville
const GARDIEN = 'male_adult_08', STAGIAIRE = 'male_adult_03';

// image de Coco : le vrai fichier ; absent ou effacé, on dessine le trou
function chargerCoco() {
  return new Promise((ok) => {
    const img = new Image();
    const rendre = (src, manque) => { const t = src.isTexture ? src : new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; ok({ tex: t, image: manque ? t.image : img, manque }); };
    img.onload = () => rendre(img, false);
    img.onerror = () => rendre(toile(256, 256, (g) => {
      g.fillStyle = '#efe6d0'; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fill(); g.lineWidth = 8; g.setLineDash([18, 12]); g.strokeStyle = '#8a5a2b'; g.stroke();
      g.fillStyle = '#5a3a1c'; g.textAlign = 'center'; ecrire(g, 'coco.png', 128, 112, 190, 40); ecrire(g, 'INTROUVABLE', 128, 152, 190, 30); ecrire(g, '(vexée)', 128, 186, 190, 24, '500');
    }), true);
    img.src = '/coco.png';
  });
}

export async function startCoco(ctx, { net, ui, controls, camera, audio, remotes, demande = (new URLSearchParams(location.search).get('coco') ?? '').trim(), surEntree, surSortie }) {
  const { tex, image, manque } = await chargerCoco();
  const poche = (ctx.pocheCoco ??= makePocket(ctx, R.W, R.L + R.FOND)); // (on peut revenir : une seule poche)
  const { ox, y: y0 } = poche;

  let s = null, moi = null, decor = null, iface = null, son = null, code = '', gardien = null;
  let coco = null, front = null, geante = null, photo = null, photoDe = null, stagiaire = null, fosse = null, plat = null, platDepuis = 0;
  let chute = null, saut = 0; // { moi, t0, corde } : quelqu'un est dans la fosse
  let armee = false, armeDit = false, tArme = 0, levierS = -1, n0 = 0, piste = [], legerDit = false;
  let kCoco = 0, tStagiaire = 0, attente = 0, dehors = false, penche = 0, bavard = 0, rangVu = '', idBouche = null;
  let depuis = 0, tFin = 0, faitsFin = new Set(), lampesOn = 0, quartier = 0; // mise en scène
  const avant = { p: controls.position.clone(), yaw: controls.yaw, far: camera.far };
  const inter = [];
  const envoyer = (a, plus = {}) => net.send({ t: 'coco', a, ...plus });
  const ami = () => s?.joueurs.find(([id]) => id !== moi) ?? null;
  const porteur = () => s?.coco.par ?? null;
  const jePorte = () => moi != null && porteur() === moi;
  const pos = () => ({ u: controls.position.z, v: controls.position.x - ox });
  // Tout ce qui est différé s'annule quand on recommence ou qu'on sort : sans
  // ça, une chute juste avant « recommencer » téléportait dans la nouvelle partie.
  let minuteurs = [];
  const apres = (ms, fn) => { minuteurs.push(setTimeout(() => { if (!dehors && decor) fn(); }, ms)); };
  const annuler = () => { minuteurs.forEach(clearTimeout); minuteurs = []; };
  const E = (u, v, r, label, action, when, h = 1.1) => {
    const it = { x: ox + v, z: u, y: y0 + h, r, label, action, when: () => !!s && !dehors && !chute?.moi && when() };
    inter.push(it); ctx.interactables.push(it); return it;
  };
  const enJeu = () => s.phase === 'coco';

  R.BOUTONS.forEach((b, i) => E(b.u, b.v, R.PORTEE - 0.3, 'E — Appuyer', () => { envoyer('bouton', { i }); audio.thud(); decor.boutons[i].userData.t = 1; }, () => s.phase === 'sas'));
  R.SOCLES.forEach((p, i) => E(p.u, p.v, R.PORTEE - 0.3, 'E — Prendre Coco', () => envoyer('prendre'), () => s.phase === 'coco' && s.tour === i && s.coco.lieu === 'socle', 1.7));
  E(R.SOCLES[1].u, R.SOCLES[1].v, R.PORTEE - 0.3, 'E — Poser Coco', () => envoyer('poser', { ou: 'relais' }), () => enJeu() && s.tour === 0 && jePorte());
  R.LEVIERS.forEach((l, i) => E(l.u, l.v, 1.75, `E — Tirer : ${NOMS_SYM[i]}`, () => envoyer('levier', { i }), () => enJeu() && s.tour === 1 && !s.ouvert && porteur() != null && !jePorte(), 1.5));
  for (const r of R.RECEPTACLES) E(r.u - 0.6, r.v, 1.9, 'E — La ranger là', () => envoyer('poser', { ou: r.id }), () => enJeu() && s.tour === 1 && jePorte() && s.effet !== 'renverse', r.id === 'gobelet' ? 1.6 : r.id === 'corbeille' ? 1.3 : 1.9);
  R.FINAUX.forEach((b, i) => E(b.u, b.v, R.PORTEE - 0.3, 'E — Appuyer', () => { envoyer('bouton', { i }); audio.thud(); decor.capsF[i].userData.t = 1; }, () => s.phase === 'choix'));
  E(R.INTERRUPTEUR.u, R.INTERRUPTEUR.v, 2, 'E — Remettre le bas en bas', () => envoyer('interrupteur'), () => s.effet === 'renverse' && decor.tour > 0.9, 0.3);
  // au bord du trou : le point suit la dalle ouverte
  const itCorde = E(0, 0, 3.2, 'E — Lancer la corde', () => envoyer('corde'), () => !!chute && !chute.moi && !chute.corde && !s.solo && !chute.mort && performance.now() - chute.t0 > R.FOSSE_MS.corde, -0.1);
  let copies = 0, penchee = 0;
  E(8.4, 4, 1.7, 'E — Photocopier Coco', () => {
    audio.neonPop(0.5);
    iface.dire([['c_copie', 'c_copie2', 'g_copie'][Math.min(copies++, 2)]]);
  }, () => s.phase === 'coco' && !jePorte());
  E(8.1, -3.6, 1.7, 'E — Lire le registre', () => iface.registre(), () => s.phase === 'coco' && !jePorte());
  E(8.9, -4.4, 1.7, 'E — Parler au Gardien', () => iface.dire([BAVARDAGE[bavard++ % BAVARDAGE.length]]), () => s.phase === 'coco' && s.tour === 0 && !jePorte(), 1.5);
  E(R.L + 1.1, 4.7, 2.1, 'E — Prendre son diplôme', () => montrerFin(), () => s.phase === 'fini' && tFin > 24, 1.1);

  function construire(etat) {
    decor?.detruire();
    decor = batirDecor(ctx, { graine: etat.graine, cocoTex: tex, y0, ox });
    decor.graine = etat.graine;
    ctx.scene.add(decor.groupe);
    if (coco) return;
    const plan = (mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.userData.noCull = true; m.frustumCulled = false; ctx.scene.add(m); return m; };
    coco = plan(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, fog: false }));
    front = plan(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, fog: false })); front.renderOrder = 5; front.visible = false;
    front.userData.cartes = R.SYMBOLES.map((_, k) => toile(128, 128, (g) => { g.fillStyle = 'rgba(255,250,235,0.96)'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#3a2412'; g.stroke(); dessinerSymbole(g, k, 64, 64, 33, '#3a2412'); }));
    geante = plan(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, fog: false, side: THREE.DoubleSide })); geante.scale.set(5, 10, 1); geante.visible = false;
    photo = plan(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })); photo.scale.set(0.98, 1.96, 1); photo.visible = false;
    plat = plan(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })); plat.scale.set(1, 2, 1); plat.visible = false;
    fosse = batirFosse(ctx, { ox, y0 });
    const venir = (nom, prop) => buildAvatar(nom).then((a) => { if (dehors) return; a.group.userData.baseY = y0; a.hitMeshes?.forEach((m) => { m.userData.noCull = true; }); prop(a); ctx.scene.add(a.group); visageDe(a.group).then((v) => { a.visage = v; v?.regarder(() => ctx.camera?.position ?? controls.position); }).catch(() => {}); }).catch((e) => console.warn('coco.png : personnage absent', e));
    venir(GARDIEN, (a) => { gardien = a; });
    if (etat.solo) venir(STAGIAIRE, (a) => { stagiaire = a; });
  }
  function majTableau() {
    const n = s.chutes[0] + s.chutes[1], bouge = porteur() != null, froid = s.phase === 'fini', demande = s.phase === 'choix';
    decor.calendrier(froid ? 1 : 0);
    decor.tableau([
      ['GRAVITÉ', froid ? 'NORMALE' : s.tour && bouge ? 'PAR ENDROITS' : 'NORMALE', !froid && s.tour && bouge ? 1 : 0],
      ['SAÔNE', froid ? 'COULE' : bouge ? 'HÉSITE' : 'COULE', !froid && bouge ? 1 : 0],
      ['FEUX ROUGES', froid ? 'ROUGES' : s.tour ? 'PLUTÔT ROUGES' : 'ROUGES', !froid && s.tour ? 1 : 0],
      ['MARDI', froid ? 'REVENU' : n ? 'INTROUVABLE' : bouge ? 'EN RETARD' : 'DEMAIN', froid ? 0 : n ? 2 : bouge ? 1 : 0],
      ...(froid ? [] : [['QUENELLES', 'EXCELLENTES', 0]]),
      ['coco.png', froid ? 'SUPPRIMÉE' : demande ? 'SUPPRIMER ?' : bouge ? 'EN MAINS' : s.phase === 'sas' ? '29 °C' : '31 °C — SOCLE CHAUD', froid || bouge ? 0 : 1], ...(platDepuis || (froid && tFin > 24) ? [['GARDIEN', 'IMAGE DE TEST', 2]] : []),
    ], froid ? 'Lyon tient. Toute seule.' : 'Consigne : mettre coco.png au frais. Ne pas demander pourquoi.');
  }
  function placer(etat) {
    const rang = Math.max(0, etat.joueurs.findIndex(([id]) => id === moi));
    ctx.rangerArme?.();
    controls.teleport(ox + (rang ? 1.4 : -1.4), y0 + 1.75, 1.2, Math.PI);
    ctx.setLook?.(Math.PI, 0);
  }

  function evenement(ev, etat) {
    const par = etat.joueurs.find(([id]) => id === ev.par)?.[1] ?? 'Quelqu’un';
    const solo = etat.solo, vider = { vider: true }, mienne = ev.par === moi;
    switch (ev.ev) {
      case 'arrivee':
        if (!mienne) { iface.dire([etat.phase === 'sas' ? 'g_bonsoir' : 'g_revoila']); audio.trainDoors(); }
        else if (solo) iface.dire(['s_bonjour']);
        else if (etat.joueurs.length === 1) iface.dire(['g_seul']);
        else iface.dire(['g_entrez']);
        break;
      case 'depart': if (etat.phase !== 'fini') iface.dire(['g_depart'], vider); break;
      case 'bouton': if (mienne && etat.phase === 'sas') iface.dire(['g_presque'], vider); break;
      case 'porte':
        depuis = performance.now(); lampesOn = 0;
        son.coupure(); apres(500, () => audio.trainDoors());
        iface.dire([3.4, 'g_voila', 0.7, 'g_test', 'g_supprimer', 'c_fruit', 'g_froid'], vider);
        break;
      case 'refus':
        if (ev.motif === 'seul') { if (mienne) iface.dire(['c_seule'], vider); }
        else if (ev.motif === 'echange') { if (mienne) iface.dire(['c_encore'], vider); }
        else { if (ev.motif === 'serveur') son.negatif(true); else son.tourne(); iface.dire([0.4, ...REFUS[ev.motif]], vider); }
        break;
      case 'endroit': if (ev.k === 'negatif') son.negatif(false); else { son.tourne(); iface.dire([1.6, 'g_endroit'], vider); } break;
      case 'prise':
        audio.powerUp();
        iface.dire([mienne ? (etat.tour ? 'c_montrer' : 'c_bonsoir') : etat.tour ? 'g_leviers' : 'g_guidez', ...(solo && !etat.tour && !n0 ? ['s_derriere'] : [])], vider);
        n0++;
        break;
      case 'chute': tomber(etat.fosse, mienne); break;
      case 'corde': remonter(ev); break;
      case 'mort': mourir(); break;
      case 'relais': audio.reward(); armee = false; iface.dire(solo ? ['s_pause', 'c_loin'] : ['g_relais', 'c_suivant'], vider); break;
      case 'levier': levierS = ev.i; decor.leviers[ev.i].userData.t = 1; son.levier(false); iface.dire([ev.i % 2 ? 'g_faux1' : 'g_faux2'], vider); break;
      case 'verrou': levierS = ev.i; decor.leviers[ev.i].userData.t = 1; son.levier(true); iface.dire(['g_valide'], vider); break;
      case 'insouciant': if (mienne) iface.dire(['g_insouciant']); break;
      case 'timide': son.timide(etat.timide); break;
      case 'gardien': if (iface.muet) iface.dire([BANAL[etat.tour][ev.n % 2]]); break;
      case 'signe':
        if (R.SYMBOLES.includes(ev.k)) { if (!jePorte()) { iface.symbole(R.SYMBOLES.indexOf(ev.k)); son.signe(); } }
        else if (jePorte() && !mienne) montrerSigne(ev.k);
        break;
      case 'gobelet': // la bonne réponse… et l'ordinateur l'avale
        iface.dire(['c_cafe', 1.1, 'g_ecran', 'g_boutons'], vider);
        avale = performance.now(); apres(2600, () => son.avale()); apres(4600, () => { decor.ecran('question'); son.question(); });
        break;
      case 'supprimer': finir(false); break;
      case 'vote':
        if (!mienne) iface.vote(par, () => envoyer('rejouer'), () => envoyer('refuser'));
        break;
      case 'refusVote': break;
      case 'rejouer': iface.dire(['g_recommence'], vider); break;
      default:
    }
  }

  // ---- LA CHUTE : on tombe pour de vrai, l'autre se penche --------------------
  function tomber(f, cestMoi) {
    if (!f) return;
    const c = R.centreDalle(f), n = Math.min(2, s.chutes[0] + s.chutes[1] - 1);
    chute = { moi: cestMoi, t0: performance.now(), corde: null, mort: null, c, sons: new Set(), cap: controls.yaw, coup: 0, rate: s.solo && n === 0, degats: 0 };
    fosse.placer(c); decor.trou(f); son.dalleCede();
    itCorde.x = ox + c.v; itCorde.z = c.u;
    iface.dire([], { vider: true });
    if (cestMoi) {
      son.chute(CHUTE_S); son.regler({ mus: 0 });
      ctx.rideFollow(() => {
        if (!chute?.moi) return null;
        const a = (performance.now() - chute.t0) / 1000, k = chute.corde == null ? null : (performance.now() - chute.corde) / 1000;
        let y = chuteY(a), pitch = 0, roll = 0;
        if (k != null && k > 0.75) y = chuteY(99) * (1 - lisse((k - 0.75) / SORTIE_S));
        else if (a < CHUTE_S) { roll = 0.22 * Math.sin(a * 4.2) * Math.min(1, a); pitch = 0.1 * Math.sin(a * 5.3); }
        else { const q = a - CHUTE_S; pitch = -0.5 * Math.exp(-q * 3) * Math.cos(q * 9); }
        const h = Math.max(0, chute.coup); pitch += 0.16 * h * Math.sin(a * 31); roll += 0.13 * h * Math.sin(a * 23 + 1);
        if (chute.mort) roll += 1.15 * lisse((performance.now() - chute.mort) / 700);
        return { x: ox + c.v, y: y0 + y, z: c.u, pitch, roll, eye: a < CHUTE_S ? 1.62 : 1.62 - 1.05 * Math.exp(-Math.max(0, a - CHUTE_S - 0.35) * 2.4) - (chute.degats ? 1 : 0) * lisse((a - R.MORSURES[0] / 1000) / 0.3) * (1 - lisse(((k ?? 0) - 0.75) / 0.8)) }; // (la première morsure renverse)
      });
      apres((CHUTE_S + 0.3) * 1000, () => iface.dire([['c_pardon', 'c_tigre'], ['c_serpents'], ['c_pardon']][n].slice(0, s.solo ? 1 : 2)));
    } else { apres(1200, () => iface.dire([VU_TOMBER[n]])); apres(R.FOSSE_MS.attaque - 300, () => iface.dire(['g_vite'], { vider: true })); }
    // Seul : le Stagiaire lance d'abord TOUTE la corde, puis la bonne
    if (chute.rate) apres(4800, () => iface.dire(['s_corde', 's_bout'], { vider: true }));
    else if (s.solo) apres(R.FOSSE_MS.solo - 900, () => iface.dire(['s_corde'], { vider: true }));
  }
  function remonter() {
    if (!chute) { fosse?.cacher(); decor?.trou(null); return; }
    const n = Math.min(2, s.chutes[0] + s.chutes[1] - 1), ch = chute;
    ch.corde = performance.now(); son.corde();
    apres((0.75 + SORTIE_S) * 1000, () => {
      if (chute !== ch) return;
      finChute();
      if (ch.moi) { const p = R.SOCLES[s.tour]; controls.teleport(ox + p.v, y0 + 1.75, p.u - 1.9, Math.PI); ctx.setLook?.(Math.PI, 0); }
      if (APRES[n]) iface.dire([APRES[n]], { vider: true });
    });
  }
  // Trop tard : le noir, puis tout le monde au début
  function mourir() {
    const ch = chute;
    if (ch) ch.mort = performance.now();
    son.mort(); iface.dire([], { vider: true });
    apres(450, () => iface.noir(true));
    apres(1500, () => { if (chute === ch) finChute(); armee = false; kCoco = 0; placer(s); });
    apres(2100, () => { iface.noir(false); iface.dire(['g_mort'], { vider: true }); });
  }
  function finChute() {
    if (chute?.moi) ctx.rideFollow(null);
    iface.sang(0);
    chute = null; fosse?.cacher(); decor?.trou(null);
  }

  // ---- LA FIN, minutée depuis la suppression (la même chez les deux) --------
  // noir, silence → la lumière revient : RIEN n'a changé → le Gardien se
  // félicite… et se fige, à plat : l'image de test, c'était lui. Il tombe.
  // Puis le mur s'ouvre sur Lyon, qui tient toute seule, avec CE laboratoire et
  // deux pions qui bougent comme les joueurs. Et quelqu'un de plat se lève derrière la table.
  const T_ADIEU = 71; // le grand Gardien redescend
  const SCENE = [
    [0.05, () => { son.coupure(); son.regler({ mus: 0, coco: 0, mach: 0 }); kCoco = 0; iface.dire([], { vider: true }); decor.ecran('fait'); decor.question(false); }],
    [5.4, () => { son.regler({ mach: 0.35 }); }],
    [8.4, () => iface.dire(['g_bon', 0.5, 'g_rien', 'g_indis'])],
    [18, () => { if (!platDepuis) figer(); }], // (filet : la réplique coupée a pu ne pas jouer)
    [25.5, () => { son.battants(); }],
    [28, () => { iface.dire(['c_venez']); son.regler({ mus: 1, grand: 1, derive: 0 }); son.reprendre(); }],
    [32, () => iface.dire(['c_lyon'])],
    [40, () => iface.dire(['c_petits'])],
    [50, () => { son.geante(); son.regler({ mus: 0.25 }); iface.dire(['c_tete', 1.6, 'g_croispas', 0.5, 'g_charge', 0.4, 'c_bien']); }],
    [T_ADIEU - 1, () => { son.regler({ mus: 1 }); iface.dire(['c_poste']); }],
  ];
  const T_MUR = 25.5, T_VILLE = 28.5, T_GEANTE = 51;
  // Le Gardien devient une photo de lui-même : il était le seul PNG de la pièce
  function figer() {
    if (!gardien || platDepuis) return;
    platDepuis = performance.now();
    iface.dire([], { vider: true }); son.plat();
    try { plat.material.map = photographier(ctx.renderer, gardien.group, 'gardien', { legende: false }); } catch (e) { console.warn('coco.png : photo manquée', e); }
    majTableau(); plat.material.needsUpdate = true; geante.material.map = plat.material.map; geante.material.needsUpdate = true;
    gardien.group.visible = false; gardien.group.userData.crowd = true;
    apres(1900, () => son.tombe());
    apres(3600, () => iface.dire(['c_jamais', 0.6, 'c_lui']));
  }
  let avale = 0;
  function finir(deja) { depuis = performance.now() - (deja ? 90_000 : 0); faitsFin = new Set(deja ? SCENE.map((_, i) => i) : []); lampesOn = deja ? 11 : 0; quartier = deja ? 9 : 0; if (deja) son.regler({ mus: 1, grand: 1, derive: 0, mach: 0.35 }); }
  function montrerFin() {
    iface.fin({ noms: s.joueurs.map(([, n]) => n), chutes: s.chutes[0] + s.chutes[1], duree: s.fin - s.debut, solo: s.solo, image, rejouer: () => envoyer('rejouer') });
  }
  // La flèche est une direction DANS LA PIÈCE, tournée selon le regard : elle
  // reste juste quand le porteur s'est retourné.
  function montrerSigne(k) {
    const rel = Math.PI - controls.yaw; // cap du regard, sens horaire depuis +u
    iface.signe(k === 'stop' ? null : DIR[k] * Math.PI / 2 - rel);
    son.signe();
  }
  function signer(k) {
    if (k === 'stop' || R.SYMBOLES.includes(k)) { envoyer('signe', { k }); return; }
    // la flèche touchée part dans le sens où LE GUIDE la voit
    const q = Math.round((Math.PI - controls.yaw) / (Math.PI / 2));
    const d = ((DIR[k] + q) % 4 + 4) % 4;
    envoyer('signe', { k: Object.keys(DIR).find((n) => DIR[n] === d) });
  }
  let copie = 0;
  async function inviter() {
    const lien = `${location.origin}/?coco=${code}`;
    try { if (navigator.share) await navigator.share({ title: 'coco.png', text: 'J’ai besoin de quelqu’un pour porter une noix de coco.', url: lien }); else { await navigator.clipboard.writeText(lien); copie = performance.now(); } }
    catch (e) { if (e?.name !== 'AbortError') copie = performance.now(); }
  }

  function sortir() {
    if (dehors) return;
    dehors = true;
    if (chute?.moi) ctx.rideFollow(null);
    chute = null; annuler(); clearInterval(attente);
    envoyer('sortir');
    ctx.dansCoco = false; state.rollDecor = 0; state.sanctuary = false; ctx.hideSelfBody = false; ctx.armsHold = null; U.uCoco.value = 0;
    if (photoDe != null) remotes.setCrowd(photoDe, false);
    iface?.detruire(); son?.arreter(); decor?.detruire(); decor = null;
    fosse?.detruire();
    for (const o of [coco, front, geante, photo, plat, gardien?.group, stagiaire?.group]) o?.removeFromParent();
    for (const it of inter) { const i = ctx.interactables.indexOf(it); if (i >= 0) ctx.interactables.splice(i, 1); }
    camera.far = avant.far; camera.updateProjectionMatrix();
    net.setWorldOffset(0);
    controls.teleport(avant.p.x, avant.p.y + 0.3, avant.p.z, avant.yaw);
    const u = new URL(location.href); u.searchParams.delete('coco'); history.replaceState(null, '', u);
    ui.toast('Retour à Lyon. Rien n’a changé.');
    surSortie?.();
  }

  net.on('coco', (m) => {
    if (dehors || (m.porte && !m.err)) return;
    if (m.err) { ui.toast(`🥥 ${m.err}`); if (!s) { dehors = true; clearInterval(attente); surSortie?.(); } return; }
    const premier = !s, ancien = s?.graine;
    s = m.s; moi = m.moi; code = s.code;
    if (premier) {
      avant.p.copy(controls.position); avant.yaw = controls.yaw;
      net.setWorldOffset(s.dx - ox);
      ctx.dansCoco = true;
      iface = creerCocoUi({ surSigne: signer, surSortir: sortir, surInviter: inviter, surRejouer: () => envoyer('rejouer') });
      son = creerSonCoco();
      surEntree?.();
      camera.far = 140; camera.updateProjectionMatrix();
    }
    if (premier || ancien !== s.graine) {
      // nouvelle partie : rien de l'ancienne ne doit survivre
      annuler(); iface.fermer(); if (chute?.moi) ctx.rideFollow(null); chute = null; fosse?.cacher();
      avale = platDepuis = 0; if (plat) plat.visible = false; if (gardien) { gardien.group.visible = true; gardien.group.userData.crowd = false; }
      armee = armeDit = legerDit = false; levierS = -1; n0 = 0; piste = []; iface.noir(false); iface.sang(0);
      kCoco = 0; penche = 0; rangVu = ''; tFin = 0; copies = 0; depuis = 0; lampesOn = s.phase === 'sas' ? 0 : 11;
      son.regler({ mus: 0.8, grand: 0, derive: 0, coco: 0, mach: 0.5 }); son.reprendre();
      construire(s); placer(s);
      if (s.phase === 'fini') finir(true);
    }
    if (m.ev) evenement(m.ev, s);
    decor.porte(s.phase !== 'sas');
    decor.barriere(!s.ouvert);
    decor.timide(s.phase !== 'coco' || s.timide); decor.renverser(s.effet === 'renverse'); decor.question(s.phase === 'choix'); iface.negatif(s.effet === 'negatif');
    if (!s.fosse && chute && !chute.corde && !chute.mort) { finChute(); annuler(); } // (l'autre est parti)
    if (s.phase === 'choix') decor.batirFond();
    const p = jePorte(), aide = s.chutes[s.tour] >= 3;
    // (sans porteur, personne ne voit les bonnes dalles : pas de repérage avant)
    decor.dalles.forEach((d, zone) => d.montrer(p ? (aide && zone === s.tour ? 'aide' : 'neutre') : porteur() != null ? 'guide' : 'neutre'));
    iface.barre(s.phase !== 'coco' || porteur() == null ? null : !p ? 'fleches' : s.tour === 1 && !s.ouvert ? 'symboles' : null);
    iface.inviter(!s.solo && s.joueurs.length < 2 && s.phase !== 'fini');
    majTableau();
  });
  const entrer = () => { if (!dehors) envoyer('entrer', code ? { code } : /^solo$/i.test(demande) ? { solo: 1 } : demande.length === 4 ? { code: demande } : {}); };
  net.on('hello', () => setTimeout(entrer, 300)); // (reconnexion : on revient dans le même local)
  entrer();
  attente = setInterval(() => { if (s || dehors) clearInterval(attente); else entrer(); }, 1500);

  const flechesClavier = { ArrowUp: 'avance', ArrowDown: 'recule', ArrowLeft: 'gauche', ArrowRight: 'droite', Digit0: 'stop', Numpad0: 'stop' };
  addEventListener('keydown', (e) => {
    if (dehors || !s || state.overlayOpen || porteur() == null || e.target?.tagName === 'INPUT') return;
    let k = null;
    if (!jePorte()) k = flechesClavier[e.code];
    else if (s.tour === 1 && !s.ouvert) { const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); k = m && R.SYMBOLES[m[1] - 1]; }
    if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) signer(k);
  }, { capture: true });

  function objectif() {
    const nb = s.joueurs.length;
    if (performance.now() - copie < 6000 && copie) return ['Lien copié', `Code du local : ${code}`];
    if (s.phase === 'sas') return !s.solo && nb < 2 ? ['Il manque un opérateur', `Local ${code}. Envoie l’invitation.`] : ['Les deux boutons, en même temps'];
    if (s.phase === 'choix') return performance.now() - avale < 12_000 && avale ? ['', ''] : ['Les deux boutons, en même temps'];
    if (s.phase === 'fini') return tFin < T_MUR + 8 ? ['', ''] : tFin < T_ADIEU + 4 ? ['Va voir au fond'] : ['Prends ton diplôme'];
    if (chute) return chute.moi || chute.corde || chute.mort ? ['', ''] : performance.now() - chute.t0 < R.FOSSE_MS.corde ? ['Cours au bord du trou', 'Il va falloir la corde'] : ['La corde, vite !', 'Au bord du trou'];
    if (nb < 2 && !s.solo) return ['Attends ton collègue', `Local ${code}`];
    if (s.effet === 'renverse') return ['Trouve l’interrupteur', 'Il est au plafond. Donc par terre.'];
    if (porteur() == null) return s.tour ? (s.solo ? ['Reprends Coco'] : ['À l’autre de porter Coco']) : ['Prenez Coco', 'Un seul porteur, l’autre guide'];
    const p = jePorte(), pu = p ? pos().u : remotes.getPos(porteur())?.z ?? 0;
    if (s.tour === 0) return p ? ['Suis ses flèches jusqu’au relais'] : ['Guide-le avec les flèches', 'Clair et coché : stable. Hachuré : non.'];
    if (!s.ouvert) return p ? [`Montre-lui le symbole : ${NOMS_SYM[s.sym] ?? '…'}`, 'Toi seul le vois'] : ['Tire le levier qu’il te montre', 'Mur de gauche'];
    if (pu < R.TIMIDE_U0) return p ? ['Suis ses flèches jusqu’au fond'] : ['Guide-le avec les flèches', 'Clair et coché : stable. Hachuré : non.'];
    if (pu < R.TIMIDE_U + 0.8) return ['Ne regardez pas la porte'];
    return ['Range Coco au froid'];
  }

  // ---- Lumière : une teinte par section de 7 m, qui s'allume avec un « clac »
  const TEINTES = [[0.86, 0.92, 1.0], [0.62, 0.66, 0.78], [0.92, 0.94, 0.98], [1.0, 0.94, 0.84], [0.95, 0.84, 0.86], [0.92, 0.72, 0.74], [0.80, 0.94, 0.74], [0.70, 0.84, 1.0], [0.58, 0.78, 1.0], [0.40, 0.44, 0.56], [0.34, 0.38, 0.52]];
  const lampe = new THREE.Color();
  function eclairer(dt, t, now) {
    let n = NB_LAMPES;
    if (s.phase === 'sas') n = 1;
    else if (s.phase === 'coco' && depuis) n = Math.max(1, Math.min(NB_LAMPES, 1 + Math.floor((now - depuis - 3000) / 420)));
    const fini = s.phase === 'fini';
    // fin : tout s'éteint, puis revient du fond vers l'entrée
    const eteint = (i) => fini && (tFin < 5.4 + (8 - i) * 0.3 || (i > 8 && tFin < T_VILLE));
    if (!fini && n > lampesOn) { if (lampesOn && depuis) son.lampe(); lampesOn = n; }
    if (fini) { const m = Math.max(0, Math.min(9, Math.floor((tFin - 5.4) / 0.3) + 1)); if (m > lampesOn && lampesOn < 9) { son.lampe(); lampesOn = m; } }
    const penombre = (fini && tFin > T_GEANTE - 1 && tFin < T_ADIEU - 1 ? 0.35 : 1) * (1 - 0.97 * Math.sin(Math.PI * decor.tour) ** 2); // on nous regarde d'en haut
    for (let i = 0; i < NB_LAMPES; i++) {
      const c = TEINTES[i];
      let k = fini ? (eteint(i) ? 0 : 1) : i < n ? 1 : 0.015;
      if (i >= 9 && !fini) k = 0;
      // zone B, Coco en mains : la lumière respire lentement (jamais de clignotement)
      if (!fini && s.tour === 1 && porteur() != null && (i === 4 || i === 5)) k *= 0.72 + 0.2 * Math.sin(t * 1.3);
      lampe.setRGB(c[0] * k * penombre, c[1] * k * penombre, c[2] * k * penombre);
      U.uLampes.value[i].lerp(lampe, Math.min(1, dt * (k < 0.02 && fini ? 14 : 7)));
    }
  }

  const v3 = new THREE.Vector3(), av = new THREE.Vector3();
  // (lue par arms.js APRÈS la caméra de l'image en cours : les mains ne traînent pas)
  const point = (x, y, z) => { camera.updateMatrixWorld(); v3.set(x, y, z).applyMatrix4(camera.matrixWorld); return [v3.x, v3.y, v3.z]; };
  const prise = {
    get l() { return point(-0.17, -0.42, -0.8); }, get r() { return point(0.17, -0.42, -0.8); },
    get axe() { v3.set(1, 0, 0).applyQuaternion(camera.quaternion); return [v3.x, v3.y, v3.z]; },
  };
  const lisse = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  ctx.updatables.push((dt) => {
    if (!s || dehors || !decor) return;
    const now = performance.now(), t = now / 1000;
    const fini = s.phase === 'fini';
    tFin = fini ? (now - depuis) / 1000 : 0;
    if (fini) SCENE.forEach(([q, f], i) => { if (tFin >= q && !faitsFin.has(i)) { faitsFin.add(i); f(); } });
    state.sanctuary = true;
    if (state.weaponEquipped) ctx.rangerArme?.();
    if (controls.flying) controls.setFlying?.(false);

    // ABSURDITÉ : suit l'avancée du PORTEUR, pour les deux joueurs
    const p = jePorte(), id = porteur(), n = s.chutes[0] + s.chutes[1];
    const pu = id == null ? 0 : p ? pos().u : remotes.getPos(id)?.z ?? 0;
    const enMains = s.phase === 'coco' && id != null;
    let but = enMains ? R.absurdite(s.tour, pu, n, p) : 0;
    if (p && s.chutes[s.tour] >= 3) but = Math.min(but, 0.72);
    if (p && pu > R.TIMIDE_U - 1) but = Math.min(but, 0.38); // au frais, ça se calme : on doit reconnaître les lieux
    kCoco += Math.sign(but - kCoco) * Math.min(Math.abs(but - kCoco), dt * (but > kCoco ? 0.3 : 0.9));
    U.uCoco.value = kCoco;
    const folie = enMains ? R.absurdite(s.tour, pu, n, true) : 0;
    if (!fini) son.regler({ derive: enMains ? folie : 0, coco: enMains ? folie * (p ? 1 : 0.55) : 0, mach: 0.5 + 0.3 * folie, mus: s.phase === 'coco' && depuis && now - depuis < 9000 || chute?.moi || s.phase === 'choix' ? 0 : 0.8 });
    son.maj();
    // le mobilier part au plafond pièce par pièce
    decor.maj(dt, enMains && s.tour === 1 && s.effet !== 'renverse' ? lisse((pu - 27) / 12) : 0);
    penche += ((enMains && s.tour === 1 && p ? folie : 0) - penche) * Math.min(1, dt * 0.8);
    state.rollDecor = penche * 0.09 * Math.sin(t * 0.55);
    decor.boutons.forEach((b) => { b.userData.t = Math.max(0, (b.userData.t ?? 0) - dt * 1.6); b.position.y = 1.03 - 0.07 * Math.min(1, b.userData.t * 2); });
    eclairer(dt, t, now);
    decor.fond(fini ? lisse((tFin - T_MUR) / 3.2) : 0, fini ? lisse((tFin - T_VILLE) / 7) : 0, t);
    if (fini && quartier < 7 && tFin > T_VILLE + quartier * 0.85) son.quartier(quartier++);
    const [a, b] = objectif();
    iface.but(a, b); iface.maj(now);

    // LES DALLES SE RÉVEILLENT quand le porteur arrive devant : il passe en premier
    if (enMains && !armee && pu > R.ZONES[s.tour] - 1.1 && pu < R.ZONES[s.tour] + 3) { armee = true; tArme = t; son.arme(); if (!armeDit) { armeDit = true; iface.dire(['g_arme']); } }
    decor.dalles.forEach((d, z) => { const la = z < s.tour || (z === s.tour && armee) || s.phase !== 'coco'; d.eclat(!la ? 0.5 : z === s.tour ? 1 + 1.1 * Math.exp(-(t - tArme) * 2.6) : 1); });

    // une note par dalle stable franchie : le porteur ENTEND qu'il est au bon endroit
    if (p) {
      const { u, v } = pos(), d = R.dalleEn(u, v), cle = d ? `${d.zone}|${d.rang}|${d.col}` : '';
      if (cle !== rangVu) { rangVu = cle; if (d && d.zone === s.tour && R.dalleSure(s.graine, d.zone, d.rang, d.col)) son.dalle(d.rang); }
    }

    const autre = ami();
    // LES LÈVRES suivent la voix enregistrée. Le Gardien ne change jamais de mine
    // (il trouve tout normal) ; le Stagiaire est ravi, sauf quand on tombe.
    if (iface.idParle !== idBouche) {
      idBouche = iface.idParle;
      const f = idBouche ? audio.signalVoix() : null;
      gardien?.visage?.parler(iface.quiParle === 'G' ? f : null);
      stagiaire?.visage?.parler(iface.quiParle === 'S' ? f : null);
    }
    stagiaire?.visage?.exprimer(chute ? 'surprise' : 'joie');
    // LE GARDIEN est toujours déjà arrivé (jamais sous vos yeux : il change de
    // poste quand on lui tourne le dos ou qu'on est loin)
    const devant = pos().u, poste = s.phase !== 'coco' || devant > R.TIMIDE_U + 1 ? [-4.6, 54.6, -0.9] : devant > R.TIMIDE_U0 ? [-5, 45.4, -1.2] : s.tour ? [-4.9, 27.4, -0.9] : [-4.2, 9.3, -Math.PI / 2 + 0.5];
    const poser = (a, [v, u, cap], clip) => {
      if (!a) return;
      const g = a.group, d2 = (g.position.x - controls.position.x) ** 2 + (g.position.z - controls.position.z) ** 2;
      g.position.set(ox + v, y0, u); g.rotation.y = cap; g.userData.clip = clip; g.userData.far = d2 > 900;
      a.animate(0, 0); g.updateMatrixWorld(true);
    };
    if (gardien && !platDepuis) {
      if (s.phase === 'sas') gardien.group.visible = false; else gardien.group.visible = true;
      const parle = iface.quiParle === 'G';
      // il regarde celui qui est là
      const g = fini ? [0.4, 54, 0] : poste, cap = Math.atan2(-(controls.position.x - ox - g[0]), -(controls.position.z - g[1]));
      poser(gardien, [g[0], g[1], fini || Math.hypot(controls.position.x - ox - g[0], devant - g[1]) < 9 ? cap : g[2]], parle ? 'talk2' : 'listen');
      if (fini && parle && iface.idParle === 'g_indis' && iface.resteParle < 0.12) figer();
    }
    if (platDepuis) { // la photo reste debout une seconde et demie, puis bascule
      const a = (now - platDepuis) / 1000, k = Math.min(1, Math.max(0, a - 1.45) / 0.5) ** 2;
      const g = gardien.group; plat.visible = tFin < T_MUR + 60;
      plat.position.set(g.position.x, y0 + 0.02 + 0.98 * Math.cos(k * 1.5533), g.position.z); plat.rotation.set(0, 0, 0); plat.rotateY(g.rotation.y); plat.rotateX(k * 1.5533);
      plat.position.x += Math.sin(g.rotation.y) * 0.98 * Math.sin(k * 1.5533); plat.position.z += Math.cos(g.rotation.y) * 0.98 * Math.sin(k * 1.5533);
      plat.updateMatrixWorld(true);
    }
    if (stagiaire) { // il marche DANS VOS PAS, jamais devant ; aux leviers, il va les tirer
      const g = stagiaire.group, moiP = pos(), der = piste.at(-1);
      if (!chute && (!der || Math.hypot(moiP.u - der.u, moiP.v - der.v) > 0.25)) { if (der && Math.hypot(moiP.u - der.u, moiP.v - der.v) > 4) piste = []; piste.push(moiP); if (piste.length > 40) piste.shift(); }
      let but, regard = null;
      const leviers = enMains && s.tour === 1 && !s.ouvert && devant > R.ZONES[1] + 1.2;
      if (s.phase === 'sas') but = { u: 3.4, v: 4.2 };
      else if (chute && !chute.mort) { but = { u: chute.c.u - R.DU / 2 - 0.45, v: chute.c.v }; regard = chute.c; }
      else if (leviers) { if (!legerDit) { legerDit = true; iface.dire(['s_leger']); } but = { u: levierS < 0 ? R.LEVIERS[1].u + 0.5 : R.LEVIERS[levierS].u, v: 4.75 }; regard = { u: but.u, v: 9 }; }
      else { let q = 0, k = piste.length - 1; for (; k > 0 && q < 2; k--) q += Math.hypot(piste[k].u - piste[k - 1].u, piste[k].v - piste[k - 1].v); but = q >= 2 ? piste[k] : { u: moiP.u - 2, v: moiP.v }; if (Math.hypot(but.u - moiP.u, but.v - moiP.v) < 1.2) but = null; }
      if (but && devant > R.TIMIDE_U0 + 3) but = { u: R.TIMIDE_U0 + 2.4, v: 3.6 }; // il attend là : la porte est assez timide comme ça
      stagiaire.p ??= { u: 3.4, v: 4.2 };
      const q = stagiaire.p; but ??= q;
      const d = Math.hypot(but.u - q.u, but.v - q.v), pas = d > 14 ? d : Math.min(d, dt * Math.min(5.6, 1.6 + d * 2.2));
      if (d > 1e-3) { const f = pas / d; q.u += (but.u - q.u) * f; q.v += (but.v - q.v) * f; }
      const vit = d > 14 ? 0 : pas / Math.max(dt, 1e-3), va = vit > 0.25 && d > 0.06, r = va ? but : regard ?? moiP;
      const cap = Math.atan2(-(r.v - q.v), -(r.u - q.u)); let dc = cap - g.rotation.y; dc = Math.atan2(Math.sin(dc), Math.cos(dc));
      g.rotation.y += dc * Math.min(1, dt * 9); g.position.set(ox + q.v, y0, q.u);
      g.userData.clip = va ? null : iface.quiParle === 'S' ? 'talk2' : 'listen2';
      if (va) stagiaire.pas = (stagiaire.pas ?? 0) + dt * vit; stagiaire.animate(stagiaire.pas ?? 0, va ? vit : 0); g.visible = devant < R.TIMIDE_U; g.updateMatrixWorld(true);
    }
    // LA FOSSE
    if (chute) {
      const age = (now - chute.t0) / 1000, k = chute.corde == null ? null : (now - chute.corde) / 1000;
      fosse.maj(t, age, k, chute.moi ? controls.pitch ?? camera.rotation.x : 0, chute.rate);
      if (chute.moi) {
        // on tombe en regardant le fond, on se relève FACE À LA PORTE ; on peut
        // tourner la tête, mais le tigre ramène le regard
        const tourne = age < CHUTE_S + 0.4, tient = !tourne && k == null && age > T_ATT - 0.5, e = lisse((age - 0.7) / 1.6);
        let ecart = Math.PI - (tourne ? chute.cap : controls.yaw); ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
        if (tourne) ctx.setLook?.(chute.cap + ecart * e, -0.6 + 0.64 * e);
        else if (tient) ctx.setLook?.(controls.yaw + ecart * Math.min(1, dt * 3.5), controls.pitch + ((chute.degats ? 0.2 : -0.03) - controls.pitch) * Math.min(1, dt * 4));
        const n2 = k != null ? chute.degats : R.MORSURES.filter((m) => age * 1000 > m).length;
        if (n2 > chute.degats) { chute.degats = n2; chute.coup = 1; son.mord(); iface.griffe(n2); }
        chute.coup *= Math.exp(-dt * 3.2);
        const reste = k == null ? 1 : 1 - lisse((k - 0.8) / 1.4);
        iface.sang(Math.min(1, chute.degats / R.MORSURES.length * 0.85 + chute.coup * 0.35) * reste);
      }
      // au bord, en baissant les yeux, on SE PENCHE : l'œil passe au-dessus du trou
      const ddx = ox + chute.c.v - camera.position.x, ddz = chute.c.u - camera.position.z, dd = Math.hypot(ddx, ddz);
      penchee += ((!chute.moi && dd < 3 && camera.rotation.x < -0.55 ? 1 : 0) - penchee) * Math.min(1, dt * 5);
      if (penchee > 0.01) { const a2 = lisse(penchee) * Math.max(0, dd - 0.35) / dd; camera.position.x += ddx * a2; camera.position.z += ddz * a2; camera.position.y -= 0.35 * lisse(penchee); }
 iface.cave(chute.moi && age > CHUTE_S);
      const une = (n, q, f) => { if (age > q && !chute.sons.has(n)) { chute.sons.add(n); f(); } };
      if (chute.moi) { une('sol', CHUTE_S, () => son.impact()); une('s1', CHUTE_S + 0.7, () => son.siffle()); une('porte', CHUTE_S + 0.5, () => son.grince()); une('s2', CHUTE_S + 2, () => son.siffle()); une('tigre', CHUTE_S + 1.7, () => son.grogne()); une('tigre2', T_ATT - 0.9, () => son.grogne(1.4)); if (chute.rate) une('tas', 6.2, () => son.tasDeCorde()); }
      else { une('loin', CHUTE_S, () => son.siffle()); une('loinT', T_ATT, () => son.grogne(0.6)); }
    } else iface.cave(false);

    // mains : autour de Coco quand on la porte, au repos (hors champ) sinon
    ctx.hideSelfBody = !p || !!chute;
    ctx.armsHold = p ? prise : null;

    // COCO : une image, donc très mince
    let lueur = 0.55;
    front.visible = false;
    if (p) { // devant soi, à deux mains, elle vous regarde
      camera.getWorldDirection(av);
      v3.copy(camera.position).addScaledVector(av, 0.85);
      coco.position.copy(v3); coco.position.y -= 0.36 + 0.012 * Math.sin(t * 5);
      coco.quaternion.copy(camera.quaternion); coco.scale.setScalar(0.36);
      if (s.tour === 1 && !s.ouvert && s.sym != null) {
        front.visible = true; const m = front.userData.cartes[s.sym]; if (front.material.map !== m) { front.material.map = m; front.material.needsUpdate = true; }
        front.position.copy(coco.position).addScaledVector(av, -0.04); front.position.y += 0.15; front.quaternion.copy(camera.quaternion); front.scale.setScalar(0.17);
        front.updateMatrixWorld(true);
      }
    } else if (id != null) {
      const g = remotes.getGroup(id);
      if (g) { coco.position.set(g.position.x - Math.sin(g.rotation.y) * 0.45, g.position.y + 1.2, g.position.z - Math.cos(g.rotation.y) * 0.45); coco.rotation.set(0, g.rotation.y, 0); }
      coco.scale.setScalar(0.5);
    } else if (s.coco.lieu === 'fosse' && chute) { // elle tombe à côté de vous
      const a = (now - chute.t0) / 1000, sol = a > CHUTE_S;
      coco.position.set(ox + chute.c.v - 0.55, y0 + chuteY(a) + (sol ? 0.3 : 1.35 + 0.15 * Math.sin(a * 6)), chute.c.u + (sol ? 1.25 : 0.62)); coco.rotation.set(0, Math.PI, sol ? 0.25 : a * 3); coco.scale.setScalar(0.5);
    } else if (fini && tFin > T_MUR) { // de retour, posée au bord de la maquette (personne ne demande comment)
      coco.position.set(ox - 3.6, y0 + 1.5 + 0.03 * Math.sin(t * 2), R.L + 1.9); coco.rotation.set(0, Math.PI + 0.35 + 0.2 * Math.sin(t), 0); coco.scale.setScalar(0.8);
    } else if (s.coco.lieu === 'gobelet') {
      const g = decor.gobelet.position;
      const av2 = avale ? lisse(((now - avale) / 1000 - 2.6) / 1.2) : 1; // le tiroir se referme
      decor.gobelet.position.z = R.RECEPTACLES[2].u - 0.12 + av2 * 1.1; coco.position.set(ox + g.x, y0 + g.y + 0.72 + 0.03 * Math.sin(t * 2), g.z); coco.rotation.set(0, Math.PI + 0.25 * Math.sin(t), 0); coco.scale.setScalar(0.85);
      lueur = av2 < 0.6 ? 0.8 : 0;
    } else {
      const q = R.SOCLES[s.tour];
      coco.position.set(ox + q.v, y0 + 1.75 + 0.06 * Math.sin(t * 1.6), q.u); coco.rotation.set(0, t * 0.9, 0); coco.scale.setScalar(1.05);
      lueur = s.phase === 'sas' ? 0 : depuis && now - depuis < 3400 ? 1.5 : 0.7;
    }
    coco.visible = s.phase !== 'sas' && !(s.coco.lieu === 'gobelet' && !(fini && tFin > T_MUR) && (!avale || now - avale > 3700));
    coco.updateMatrixWorld(true);
    const sp = U.uSpot.value; sp.set(coco.position.x - ox, coco.position.y - y0, coco.position.z, sp.w + (lueur - sp.w) * Math.min(1, dt * 5));

    // ON NOUS REGARDE : derrière la maquette, le Gardien en grand, toujours à plat
    geante.visible = fini && tFin > T_GEANTE - 0.5 && tFin < T_ADIEU;
    if (geante.visible) {
      const k = lisse((tFin - T_GEANTE) / 3) * (1 - lisse((tFin - T_ADIEU + 2.5) / 2));
geante.position.set(ox + 0.4 * Math.sin(t * 0.35), y0 - 7 + 8.6 * k, R.L + 8.1); geante.rotation.set(0, 0, 0); geante.rotateY(Math.PI); geante.rotateX(0.16 * k); geante.rotateZ(0.04 * Math.sin(t * 0.5) + (iface.quiParle === 'G' ? 0.035 * Math.sin(t * 9) : 0)); // il parle comme une marionnette de carton
      geante.updateMatrixWorld(true);
    }
    // les deux pions de la maquette bougent comme les joueurs
    if (fini) { decor.pion(0, pos()); const g = autre && remotes.getPos(autre[0]); decor.pion(1, g ? { u: g.z, v: g.x - ox } : s.solo ? { u: 9 + Math.sin(t * 0.4), v: 4 } : null); }

    // L'ami en PNG (vu du seul porteur, dans la seconde moitié)
    const g = p && s.tour === 1 && autre ? remotes.getGroup(autre[0]) : null;
    if (photoDe != null && (!g || photoDe !== autre[0])) { remotes.setCrowd(photoDe, false); photoDe = null; photo.visible = false; }
    if (g && kCoco > 0.4) {
      if (photoDe !== autre[0]) {
        photoDe = autre[0]; remotes.setCrowd(photoDe, true);
        photo.material.map?.dispose(); photo.material.map = photographier(ctx.renderer, remotes.getGroup(autre[0]), autre[1]); photo.material.needsUpdate = true;
      }
      photo.visible = true;
      photo.position.set(g.position.x, g.position.y + 0.98, g.position.z); photo.rotation.set(0, g.rotation.y + Math.PI, 0);
      photo.updateMatrixWorld(true);
    }

    // Seul : le Stagiaire guide
    if (s.solo && p) {
      const zone = s.tour, { u, v } = pos(), z0 = R.ZONES[zone];
      if (u > z0 - 2.6 && u < z0 + R.RANGS * R.DU && t > tStagiaire) { tStagiaire = t + 0.75; montrerSigne(R.conseil(s.graine, zone, u, v, s.ouvert)); }
    }
  });
  if (window.__game) window.__game.coco = { get gardien() { return gardien; }, get s() { return s; }, get moi() { return moi; }, get tFin() { return tFin; }, avancer(sec) { depuis -= sec * 1000; }, get chute() { return chute; }, get stagiaire() { return stagiaire; }, get k() { return kCoco; }, get son() { return son; }, envoyer, sortir, ox, y0, signer, R, controls };
}
