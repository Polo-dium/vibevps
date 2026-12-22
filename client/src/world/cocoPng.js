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
import { buildHuman } from './human.js';
import { batirDecor, toile, ecrire, dessinerSymbole, U, NB_LAMPES } from './cocoDecor.js';
import { creerCocoUi } from '../ui/cocoUi.js';
import { creerSonCoco } from '../cocoSon.js';

const G = 'Gardien', C = 'Coco', S = 'Le Stagiaire';
const DIR = { avance: 0, droite: 1, recule: 2, gauche: 3 }; // quarts de tour horaires, vus d'en haut face à +u
const NOMS_SYM = ['le triangle', 'le rond', 'les vagues', 'la croix'];
const REFUS = {
  serveur: [[C, 'Il fait 41 degrés là-dedans. Je suis une noix, pas une tarte.'], [G, 'Elle a refusé la baie. Tout le monde a une limite.']],
  corbeille: [[C, 'La corbeille ? J’ai un CDI.'], [G, 'Et les prud’hommes sont très à cheval sur les fruits.']],
};
const CHUTES = [
  [[C, 'C’est moi. Pardon.'], [G, 'Rien de cassé. Un mardi, à tout casser. Reposez-la doucement.']],
  [[C, 'Je crois que vous avez déplacé le mardi.'], [G, 'On fera sans. Le mercredi est prévenu.']],
  [[C, 'Je connais le sol, maintenant. On se tutoie.'], [G, 'Bon. Je souligne un peu les bonnes dalles. Ne le dites pas à la direction.']],
  [[C, 'Je note tout pour mon entretien annuel.'], [G, 'Elle a toujours de très bons entretiens.']],
  [[G, 'Un stagiaire l’a fait du premier coup, en 1998. On ne l’a jamais revu.']],
];
// Le Gardien meuble les silences (même réplique chez les deux, le serveur donne le numéro)
const BANAL = [
  ['Prenez votre temps. Lyon a de la batterie.', 'Moi, je fais les mots croisés. Onze lettres, « nécessaire et poilue ».', 'La nuit, elle ronfle un peu. On s’y fait.', 'La relève ? C’est moi aussi.', 'Vous avez signé le registre ? Vous l’aviez déjà signé. C’est bien.'],
  ['La chaise au plafond ? Oui. Elle est en pause.', 'Si votre collègue vous paraît plat, c’est normal. Il n’est pas chargé.', 'Je viens d’arriver par la porte. Laquelle ? Justement.', 'Ça sent le mardi. C’est bon signe.', 'Ne vous inquiétez pas, on fait ça tous les jours. Enfin, six jours.'],
];
const BAVARDAGE = [
  [[G, 'Oui, c’est une image. Un PNG. Elle a plus de responsabilités que moi.']],
  [[G, 'Avant elle, il y avait un GIF. Il bougeait trop. La Saône débordait.']],
  [[G, 'Celui qui la porte ne voit plus qu’elle. C’est l’autre qui a la carte. Parlez-vous.']],
  [[G, 'Son socle chauffe. Il lui faut du froid. Du vrai froid : mon café.']],
];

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

// L'ami vu par le porteur : une photo détourée… avec le faux damier de transparence
function silhouette(nom, couleur) {
  return toile(384, 768, (g, w, h) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 32; j++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#c9c9c9'; g.fillRect(i * 24, j * 24, 24, 24); }
    g.lineJoin = g.lineCap = 'round';
    const corps = (bord) => {
      const t = (c, l) => { g.strokeStyle = bord ? '#fff' : c; g.lineWidth = l + (bord ? 26 : 0); };
      const seg = (c, l, ...p) => { t(c, l); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
      seg('#2f3a4c', 58, 160, 450, 150, 660); seg('#2f3a4c', 58, 226, 450, 236, 660);
      seg('#1c1c1e', 44, 140, 690, 112, 694); seg('#1c1c1e', 44, 246, 690, 274, 694);
      seg(couleur, 46, 130, 270, 74, 350, 60, 220); seg(couleur, 46, 256, 270, 316, 360, 300, 450);
      seg('#e2b48c', 40, 58, 200, 58, 186); seg('#e2b48c', 40, 298, 470, 298, 480);
      seg(couleur, 120, 193, 290, 193, 420);
      seg('#e2b48c', 46, 193, 200, 193, 232);
      t('#e2b48c', 0); g.fillStyle = bord ? '#fff' : '#e2b48c'; g.beginPath(); g.ellipse(193, 138, 64 + (bord ? 14 : 0), 76 + (bord ? 14 : 0), 0, 0, 7); g.fill();
    };
    corps(true); corps(false);
    g.fillStyle = '#3a2a1c'; g.beginPath(); g.ellipse(193, 92, 70, 46, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#fff'; for (const x of [168, 218]) { g.beginPath(); g.ellipse(x, 134, 13, 15, 0, 0, 7); g.fill(); }
    g.fillStyle = '#1a1a1a'; for (const x of [170, 220]) { g.beginPath(); g.arc(x, 136, 6, 0, 7); g.fill(); }
    g.strokeStyle = '#7a2a22'; g.lineWidth = 7; g.beginPath(); g.arc(193, 158, 24, 0.25, Math.PI - 0.25); g.stroke();
    // filigrane de banque d'images
    g.save(); g.translate(192, 380); g.rotate(-0.5); g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'center'; for (const y of [-230, 0, 230]) ecrire(g, 'APERÇU — NON ACHETÉ', 0, y, 420, 44); g.restore();
    g.fillStyle = '#1f2937'; g.fillRect(0, h - 58, w, 58); g.fillStyle = '#fff'; g.textAlign = 'center'; ecrire(g, `${nom}.png`, w / 2, h - 18, w - 30, 36);
  });
}

export async function startCoco(ctx, { net, ui, controls, camera, audio, remotes }) {
  const demande = (new URLSearchParams(location.search).get('coco') ?? '').trim();
  const { tex, image, manque } = await chargerCoco();
  const poche = makePocket(ctx, R.W, R.L + R.FOND);
  const { ox, y: y0 } = poche;

  let s = null, moi = null, decor = null, iface = null, son = null, code = '', plantage = 0, gardien = null;
  let coco = null, front = null, geante = null, photo = null, photoDe = null;
  let kCoco = 0, tStagiaire = 0, attente = 0, dehors = false, penche = 0, bavard = 0, rangVu = '';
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
  const annuler = () => { minuteurs.forEach(clearTimeout); minuteurs = []; plantage = 0; };
  const E = (u, v, r, label, action, when) => {
    const it = { x: ox + v, z: u, r, label, action, when: () => !!s && !dehors && !plantage && when() };
    inter.push(it); ctx.interactables.push(it);
  };
  const enJeu = () => s.phase !== 'fini';

  R.BOUTONS.forEach((b, i) => E(b.u, b.v, R.PORTEE - 0.3, 'E — Ne pas appuyer', () => { envoyer('bouton', { i }); audio.thud(); decor.boutons[i].userData.t = 1; }, () => s.phase === 'sas'));
  R.SOCLES.forEach((p, i) => E(p.u, p.v, R.PORTEE - 0.3, 'E — Prendre Coco (à deux mains)', () => envoyer('prendre'), () => s.phase === 'coco' && s.tour === i && s.coco.lieu === 'socle'));
  E(R.SOCLES[1].u, R.SOCLES[1].v, R.PORTEE - 0.3, 'E — Poser Coco au relais', () => envoyer('poser', { ou: 'relais' }), () => enJeu() && s.tour === 0 && jePorte());
  R.LEVIERS.forEach((l, i) => E(l.u, l.v, 1.75, `E — Tirer le levier : ${NOMS_SYM[i]}`, () => envoyer('levier', { i }), () => enJeu() && s.tour === 1 && !s.ouvert && porteur() != null && !jePorte()));
  for (const r of R.RECEPTACLES) E(r.u - 0.6, r.v, 1.9, 'E — Poser Coco là ?', () => envoyer('poser', { ou: r.id }), () => enJeu() && s.tour === 1 && jePorte());
  let copies = 0;
  E(8.4, 4, 1.7, 'E — Photocopier Coco', () => {
    audio.neonPop(0.5);
    iface.dire([[[C, 'C’est une copie. Elle n’a pas de CDI.'], [C, 'Encore une copie. Bientôt, on sera un service.'], [G, 'Vous venez d’inventer la dépendance circulaire. Arrêtez.']][Math.min(copies++, 2)]]);
  }, () => s.phase === 'coco' && !jePorte());
  E(8.1, -3.6, 1.7, 'E — Lire le registre', () => iface.registre(), () => s.phase === 'coco' && !jePorte());
  E(8.9, -4.4, 1.7, 'E — Parler au Gardien', () => iface.dire(BAVARDAGE[bavard++ % BAVARDAGE.length]), () => s.phase === 'coco' && s.tour === 0 && !jePorte());
  E(R.L + 1.1, 4.7, 2.1, 'E — Prendre son diplôme', () => montrerFin(), () => s.phase === 'fini' && tFin > 13);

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
    geante = plan(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, fog: false, side: THREE.DoubleSide })); geante.scale.setScalar(13); geante.visible = false;
    photo = plan(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })); photo.scale.set(0.98, 1.96, 1); photo.visible = false;
    gardien = buildHuman({ shirt: 0x4f7db3, pants: 0x3a4456, hair: 0x8d8d88, skin: 0xd9a680, fem: false, barbe: true, jupe: false, veste: true });
    gardien.group.userData.baseY = y0; // (animate repose le groupe à cette hauteur)
    gardien.group.traverse((o) => { o.frustumCulled = false; o.userData.noCull = true; });
    ctx.scene.add(gardien.group);
  }
  function placer(etat) {
    const rang = Math.max(0, etat.joueurs.findIndex(([id]) => id === moi));
    ctx.rangerArme?.();
    controls.teleport(ox + (rang ? 1.4 : -1.4), y0 + 1.75, 1.2, Math.PI);
    ctx.setLook?.(Math.PI, 0);
  }

  function evenement(ev, etat) {
    const par = etat.joueurs.find(([id]) => id === ev.par)?.[1] ?? 'Quelqu’un';
    const solo = etat.solo, vider = { vider: true };
    switch (ev.ev) {
      case 'arrivee':
        if (ev.par !== moi) { iface.dire([[G, etat.phase === 'sas' ? `Bonsoir, ${par}. Deux opérateurs, c’est le règlement. Posez vos affaires, ou pas.` : `Revoilà ${par}. On ne s’était pas inquiétés.`]]); audio.trainDoors(); }
        else if (solo) iface.dire([[S, 'Bonjour ! C’est mon premier jour. Appuyez sur un bouton, je tiens l’autre !']]);
        else if (etat.joueurs.length === 1) iface.dire([[G, 'Laboratoire municipal, bonsoir. Il faut deux opérateurs. Touchez « Inviter » et envoyez le lien.']]);
        else iface.dire([[G, 'Entrez. Un bouton chacun, en même temps. C’est écrit de ne pas appuyer, mais c’est pour les autres.']]);
        break;
      case 'depart': if (etat.phase !== 'fini') iface.dire([[G, 'Il manque un opérateur. Coco est retournée sur son socle. Elle a l’habitude des départs.']], vider); break;
      case 'bouton': if (ev.par === moi) iface.dire([[G, 'Presque. Les deux boutons, EN MÊME TEMPS. Comptez jusqu’à trois.']], vider); break;
      case 'porte':
        depuis = performance.now(); lampesOn = 0;
        son.coupure(); apres(500, () => audio.trainDoors());
        iface.dire([[null, '', 3400], [G, 'Voilà. C’est coco.png.'], [G, 'Une image de test, posée là en 1998. Depuis, tout Lyon s’appuie dessus. On n’a jamais su pourquoi.'],
          [C, 'Je ne suis pas un fruit de production. Je suis un fruit critique.'], [G, 'Son socle chauffe. Il faut la mettre au frais, au fond. Un la porte, l’autre regarde où il marche. Rien de particulier.']], vider);
        break;
      case 'refus':
        if (ev.motif === 'seul') { if (ev.par === moi) iface.dire([[C, 'Pas toute seule avec vous. Je ne vous connais pas.']], vider); }
        else if (ev.motif === 'echange') { if (ev.par === moi) iface.dire([[C, 'Encore vous ? Non. J’ai droit à l’autre.'], [G, 'C’est la convention collective. Changez de porteur.']], vider); }
        else { audio.thud(); iface.dire(REFUS[ev.motif] ?? [], vider); }
        break;
      case 'prise':
        audio.powerUp();
        if (ev.par === moi) iface.dire([[C, etat.tour ? 'Bonsoir. Regardez-moi bien : j’aurai quelque chose à vous montrer.' : 'Bonsoir. Vous allez me voir un peu partout. C’est normal, c’est la confiance.']], vider);
        else iface.dire([[G, etat.tour ? 'À vous la carte. Et les leviers, sur le mur de gauche. Votre collègue saura lequel, pas vous.' : `${par} va voir de moins en moins de sol et de plus en plus de Coco. Guidez avec les flèches.`]], vider);
        break;
      case 'chute': {
        const n = etat.chutes[0] + etat.chutes[1];
        decor.trou(ev.zone, ev.rang, ev.col);
        plantage = performance.now() + 60_000;
        audio.verre(0.8);
        apres(800, () => {
          const d = iface.planter();
          son.regler({ mus: 0 });
          iface.dire([[null, '', d], ...CHUTES[Math.min(n - 1, CHUTES.length - 1)]], vider);
          decor.trou(null);
          apres(d, () => { plantage = 0; });
        });
        if (ev.par === moi) apres(1300, () => { const p = R.SOCLES[s.tour]; controls.teleport(ox + p.v, y0 + 1.75, p.u - 1.9, Math.PI); ctx.setLook?.(Math.PI, 0); });
        break;
      }
      case 'relais': audio.reward(); iface.dire(solo ? [[S, 'Je prendrais bien le relais, mais je suis en pause. C’est écrit dans ma convention.'], [C, 'Il ira loin.']] : [[G, 'Relais. On change de porteur.'], [C, 'J’ai adoré. Au suivant.'], [G, 'À partir d’ici, le mobilier est un peu dépendant aussi. Rien de grave.']], vider); break;
      case 'levier':
        decor.leviers[ev.i].userData.t = 1; son.levier(false);
        iface.dire([[G, ['Ça, c’était le levier du jeudi. On en avait un d’avance.', 'Vous venez d’éteindre une quenelle. Le symbole a changé.', 'Non. Mais merci, ça le démangeait. Regardez le nouveau symbole.'][s.chutes[1] % 3 === 0 ? ev.i % 3 : 1]]], vider);
        break;
      case 'verrou': decor.leviers[ev.i].userData.t = 1; son.levier(true); iface.dire([[G, 'Contrôle visuel validé. Vous voyez, quand on se parle.'], [C, 'J’ai un très beau front.']], vider); break;
      case 'insouciant': iface.dire(ev.par === moi ? [[G, 'Vous, vous pouvez marcher dessus. Vous ne dépendez de rien. C’est un peu triste, d’ailleurs.']] : [[G, `${par} marche sur une dalle instable et tout va bien. Quand on ne porte personne, on marche où on veut.`]]); break;
      case 'gardien': iface.dire([[G, BANAL[etat.tour][ev.n % BANAL[etat.tour].length]]]); break;
      case 'signe':
        if (R.SYMBOLES.includes(ev.k)) { if (!jePorte()) { iface.symbole(R.SYMBOLES.indexOf(ev.k)); son.signe(); } }
        else if (jePorte() && ev.par !== moi) montrerSigne(ev.k);
        break;
      case 'gobelet': finir(false); break;
      case 'vote':
        if (ev.par === moi) iface.dire([[G, 'C’est noté. J’attends l’avis de l’autre opérateur.']], vider);
        else iface.vote(par, () => envoyer('rejouer'), () => envoyer('refuser'));
        break;
      case 'refusVote': if (ev.par !== moi) iface.dire([[G, `${par} préfère continuer. C’est rare.`]], vider); break;
      case 'rejouer': iface.dire([[G, 'On recommence ? Très bien. Bonsoir. Laboratoire municipal. Je ne vous ai jamais vus.']], vider); break;
      default:
    }
  }

  // ---- LA FIN, minutée depuis la pose (la même chez les deux) ----------------
  // noir et silence → « Café. Enfin. » → les lampes reviennent une à une → le mur
  // s'ouvre → Lyon en miniature s'allume, avec CE laboratoire et deux pions qui
  // bougent comme les joueurs → quelqu'un regarde d'en haut.
  const SCENE = [
    [0.05, () => { son.coupure(); son.regler({ mus: 0, coco: 0, mach: 0 }); kCoco = 0; iface.dire([], { vider: true }); }],
    [2.4, () => iface.dire([[C, 'Café. Enfin.']])],
    [5.2, () => { son.regler({ mach: 0.35 }); }],
    [8.6, () => iface.dire([[G, 'Voilà. Lyon a hésité quatre secondes. Personne n’a rien vu.']])],
    [12.2, () => { son.battants(); iface.dire([[G, 'Tant que vous êtes là, je vous montre où ça va.']]); }],
    [15.6, () => { son.regler({ mus: 1, grand: 1, derive: 0 }); son.reprendre(); }],
    [18.5, () => { ui.spawnConfetti(40); iface.dire([[G, 'Ça, c’est Lyon. La vraie, c’est l’autre. Ou l’inverse, il faudrait que je regarde.']]); }],
    [26, () => iface.dire([[G, 'Les deux petits, au bord ? C’est vous. Bougez, vous verrez. Ne leur faites pas signe.']])],
    [36, () => { son.geante(); son.regler({ mus: 0.25 }); }],
    [39, () => iface.dire([[C, 'Je vous vois très bien, d’ici.'], [G, 'Oui, bon. Ça aussi, c’est normal.']])],
    [46, () => { son.regler({ mus: 1 }); iface.dire([[G, 'Vos diplômes sont à l’imprimante. Bonne fin de lundi. Demain, c’est mercredi.']]); }],
  ];
  function finir(deja) { depuis = performance.now() - (deja ? 60_000 : 0); faitsFin = new Set(deja ? SCENE.map((_, i) => i) : []); lampesOn = deja ? 9 : 0; quartier = deja ? 9 : 0; if (deja) son.regler({ mus: 1, grand: 1, derive: 0, mach: 0.35 }); }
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
  async function inviter() {
    const lien = `${location.origin}/?coco=${code}`;
    try { if (navigator.share) await navigator.share({ title: 'coco.png', text: 'J’ai besoin de quelqu’un pour porter une noix de coco.', url: lien }); else { await navigator.clipboard.writeText(lien); iface.dire([[G, `Lien copié. Code du local : ${code}. Envoyez-le à quelqu’un de confiance, ou à quelqu’un.`]], { vider: true }); } }
    catch (e) { if (e?.name !== 'AbortError') iface.dire([[G, `Notez l’adresse : ${lien}`, 6000]], { vider: true }); }
  }

  function sortir() {
    if (dehors) return;
    dehors = true;
    annuler(); clearInterval(attente);
    envoyer('sortir');
    ctx.dansCoco = false; state.rollDecor = 0; state.sanctuary = false; ctx.hideSelfBody = false; ctx.armsHold = null; U.uCoco.value = 0;
    if (photoDe != null) remotes.setCrowd(photoDe, false);
    const a = ami(), h = a && remotes.getHuman(a[0]);
    if (h && !h.isAvatar) h.mesh.material.color.setScalar(1);
    iface?.detruire(); son?.arreter(); decor?.detruire(); decor = null;
    for (const o of [coco, front, geante, photo, gardien?.group]) o?.removeFromParent();
    for (const it of inter) { const i = ctx.interactables.indexOf(it); if (i >= 0) ctx.interactables.splice(i, 1); }
    camera.far = avant.far; camera.updateProjectionMatrix();
    net.setWorldOffset(0);
    controls.teleport(avant.p.x, avant.p.y + 0.3, avant.p.z, avant.yaw);
    const u = new URL(location.href); u.searchParams.delete('coco'); history.replaceState(null, '', u);
    ui.toast('Retour à Lyon. Rien n’a changé.');
  }

  net.on('coco', (m) => {
    if (dehors) return;
    if (m.err) { ui.toast(`🥥 ${m.err}`); if (!s) { dehors = true; clearInterval(attente); } return; }
    const premier = !s, ancien = s?.graine;
    s = m.s; moi = m.moi; code = s.code;
    if (premier) {
      avant.p.copy(controls.position); avant.yaw = controls.yaw;
      net.setWorldOffset(s.dx - ox);
      ctx.dansCoco = true;
      iface = creerCocoUi({ surSigne: signer, surSortir: sortir, surInviter: inviter, surRejouer: () => envoyer('rejouer') });
      son = creerSonCoco();
      camera.far = 140; camera.updateProjectionMatrix();
      if (manque) iface.dire([[G, 'coco.png est introuvable. Le jeu continue quand même. C’est vexant pour elle.']]);
    }
    if (premier || ancien !== s.graine) {
      // nouvelle partie : rien de l'ancienne ne doit survivre
      annuler(); iface.fermer(); iface.finPlante();
      kCoco = 0; penche = 0; rangVu = ''; tFin = 0; copies = 0; depuis = 0; lampesOn = s.phase === 'sas' ? 0 : 9;
      son.regler({ mus: 0.8, grand: 0, derive: 0, coco: 0, mach: 0.5 }); son.reprendre();
      construire(s); placer(s);
      if (s.phase === 'fini') finir(true);
    }
    if (m.ev) evenement(m.ev, s);
    decor.porte(s.phase !== 'sas');
    decor.barriere(!s.ouvert);
    const p = jePorte(), aide = s.chutes[s.tour] >= 3;
    // (sans porteur, personne ne voit les bonnes dalles : pas de repérage avant)
    decor.dalles.forEach((d, zone) => d.montrer(p ? (aide && zone === s.tour ? 'aide' : 'neutre') : porteur() != null ? 'guide' : 'neutre'));
    iface.barre(s.phase !== 'coco' || porteur() == null ? null : !p ? 'fleches' : s.tour === 1 && !s.ouvert ? 'symboles' : null);
    iface.inviter(!s.solo && s.joueurs.length < 2 && s.phase !== 'fini');
    const n = s.chutes[0] + s.chutes[1], bouge = porteur() != null, froid = s.phase === 'fini';
    decor.calendrier(froid ? 1 : 0);
    decor.tableau([
      ['GRAVITÉ', froid ? 'NORMALE' : s.tour && bouge ? 'PAR ENDROITS' : 'NORMALE', !froid && s.tour && bouge ? 1 : 0],
      ['SAÔNE', froid ? 'COULE' : bouge ? 'HÉSITE' : 'COULE', !froid && bouge ? 1 : 0],
      ['FEUX ROUGES', froid ? 'ROUGES' : s.tour ? 'PLUTÔT ROUGES' : 'ROUGES', !froid && s.tour ? 1 : 0],
      ['MARDI', froid ? 'ON FERA SANS' : n ? 'INTROUVABLE' : bouge ? 'EN RETARD' : 'DEMAIN', froid ? 1 : n ? 2 : bouge ? 1 : 0],
      ['QUENELLES', 'EXCELLENTES', 0],
      ['coco.png', froid ? '4 °C — CDI' : bouge ? 'EN MAINS' : s.phase === 'sas' ? '29 °C' : '31 °C — SOCLE CHAUD', froid || bouge ? 0 : 1],
    ], froid ? 'Lyon tient. Merci de ne pas demander sur quoi.' : 'Consigne : mettre coco.png au frais. Ne pas demander pourquoi.');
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
    const nb = s.joueurs.length, bout = R.ZONES[1] + R.RANGS * R.DU;
    if (s.phase === 'sas') return !s.solo && nb < 2 ? ['Il manque un opérateur', `Local ${code} — envoie le lien avec « Inviter »`] : ['Appuyez sur les deux boutons en même temps', s.solo ? 'Le Stagiaire tient l’autre' : 'Un chacun, à trois'];
    if (s.phase === 'fini') return tFin < 13 ? ['', ''] : tFin < 46 ? ['Lyon tient', 'Va voir au fond'] : ['Prends ton diplôme à l’imprimante', 'Ou reste un peu. Ou aussi.'];
    if (nb < 2 && !s.solo) return ['Attends ton collègue', `Local ${code}`];
    if (porteur() == null) return s.tour ? (s.solo ? ['Reprends Coco au relais', 'Le Stagiaire est en pause'] : ['L’autre prend Coco au relais', 'Chacun son tour']) : ['Prenez Coco sur son socle', 'Un seul porteur, l’autre guide'];
    const p = jePorte(), pu = p ? pos().u : remotes.getPos(porteur())?.z ?? 0;
    if (s.tour === 0) return p ? ['Suis les flèches jusqu’au relais', 'Tu ne vois pas quelles dalles tiennent'] : ['Guide ton collègue avec les flèches', '✓ cadre clair = stable     ✕ hachures = instable'];
    if (!s.ouvert) return p ? [`Montre le symbole : ${NOMS_SYM[s.sym] ?? '…'}`, 'Toi seul le vois, sur le front de Coco'] : ['Tire le levier que ton collègue te montre', 'Mur de gauche. Et guide-le jusqu’à la barrière.'];
    if (pu > bout) return p ? ['Trouve où ranger Coco', 'Au FROID…'] : ['Mène-le à l’endroit qui est FROID', 'Il ne sait pas devant quoi il se trouve'];
    return p ? ['Suis les flèches jusqu’au fond', 'Ne pose le pied que sur une dalle stable'] : ['Guide ton collègue avec les flèches', '✓ cadre clair = stable     ✕ hachures = instable'];
  }

  // ---- Lumière : une teinte par section de 7 m, qui s'allume avec un « clac »
  const TEINTES = [[0.86, 0.92, 1.0], [0.62, 0.66, 0.78], [0.92, 0.94, 0.98], [1.0, 0.94, 0.84], [0.95, 0.84, 0.86], [0.92, 0.72, 0.74], [0.58, 0.80, 1.0], [0.40, 0.44, 0.56], [0.34, 0.38, 0.52]];
  const lampe = new THREE.Color();
  function eclairer(dt, t, now) {
    let n = NB_LAMPES;
    if (s.phase === 'sas') n = 1;
    else if (s.phase === 'coco' && depuis) n = Math.max(1, Math.min(NB_LAMPES, 1 + Math.floor((now - depuis - 3000) / 420)));
    const fini = s.phase === 'fini';
    // fin : tout s'éteint, puis revient du fond vers l'entrée
    const eteint = (i) => fini && (tFin < 5.4 + (6 - i) * 0.42 || (i > 6 && tFin < 15));
    if (!fini && n > lampesOn) { if (lampesOn && depuis) son.lampe(); lampesOn = n; }
    if (fini) { const m = Math.max(0, Math.min(7, Math.floor((tFin - 5.4) / 0.42) + 1)); if (m > lampesOn && lampesOn < 7) { son.lampe(); lampesOn = m; } }
    const penombre = fini && tFin > 35 && tFin < 46 ? 0.35 : 1; // on nous regarde d'en haut
    for (let i = 0; i < NB_LAMPES; i++) {
      const c = TEINTES[i];
      let k = fini ? (eteint(i) ? 0 : 1) : i < n ? 1 : 0.015;
      if (i >= 7 && !fini) k = 0;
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
    kCoco += Math.sign(but - kCoco) * Math.min(Math.abs(but - kCoco), dt * (but > kCoco ? 0.3 : 0.9));
    U.uCoco.value = kCoco;
    const folie = enMains ? R.absurdite(s.tour, pu, n, true) : 0;
    if (!fini) son.regler({ derive: enMains ? folie : 0, coco: enMains ? folie * (p ? 1 : 0.55) : 0, mach: 0.5 + 0.3 * folie, mus: s.phase === 'coco' && depuis && now - depuis < 9000 ? 0 : plantage ? 0 : 0.8 });
    son.maj();
    // le mobilier part au plafond pièce par pièce
    decor.maj(dt, enMains && s.tour === 1 ? lisse((pu - 27) / 12) : 0);
    penche += ((enMains && s.tour === 1 && p ? folie : 0) - penche) * Math.min(1, dt * 0.8);
    state.rollDecor = penche * 0.09 * Math.sin(t * 0.55);
    decor.boutons.forEach((b) => { b.userData.t = Math.max(0, (b.userData.t ?? 0) - dt * 1.6); b.position.y = 1.03 - 0.07 * Math.min(1, b.userData.t * 2); });
    eclairer(dt, t, now);
    decor.fond(fini ? lisse((tFin - 12.2) / 3.2) : 0, fini ? lisse((tFin - 16) / 7) : 0, t);
    if (fini && quartier < 7 && tFin > 16 + quartier * 0.85) son.quartier(quartier++);
    const [a, b] = objectif();
    iface.but(a, b); iface.maj(now);

    // une note par dalle stable franchie : le porteur ENTEND qu'il est au bon endroit
    if (p) {
      const { u, v } = pos(), d = R.dalleEn(u, v), cle = d ? `${d.zone}|${d.rang}|${d.col}` : '';
      if (cle !== rangVu) { rangVu = cle; if (d && d.zone === s.tour && R.dalleSure(s.graine, d.zone, d.rang, d.col)) son.dalle(d.rang); }
    }

    // LE GARDIEN est toujours déjà arrivé
    const poste = fini ? (tFin < 9 ? [-5.2, 42.6, -0.9] : [-4.9, R.L + 2.4, -2.3]) : s.tour ? [-4.9, 27.4, -0.9] : [-4.2, 9.3, -Math.PI / 2 + 0.5];
    // (les gens sont éclairés par le soleil de Lyon, pas par nos lampes : appoint
    //  blanc la nuit au lieu de la lueur colorée des joueurs, et noir avec la pièce)
    const jour = 1.15 + 0.9 * (state.night ?? 0);
    const lumiereEn = (u) => jour * Math.max(0.04, U.uLampes.value[Math.max(0, Math.min(NB_LAMPES - 1, Math.floor(u / 7)))].g);
    const autre = ami(), corps = autre ? remotes.getHuman(autre[0]) : null;
    if (corps && !corps.isAvatar) { corps.mesh.material.emissive?.setScalar(0); corps.mesh.material.color.setScalar(lumiereEn(corps.group.position.z)); }
    gardien.mesh.material.color.setScalar(lumiereEn(poste[1]));
    gardien.animate?.(t * 1.2, 0);
    gardien.group.position.set(ox + poste[0], y0, poste[1]); gardien.group.rotation.y = poste[2];
    gardien.group.updateMatrixWorld(true);

    // mains : autour de Coco quand on la porte, au repos (hors champ) sinon
    ctx.hideSelfBody = !p;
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
    } else if (s.coco.lieu === 'gobelet') {
      const g = decor.gobelet.position;
      coco.position.set(ox + g.x, y0 + g.y + 0.72 + 0.03 * Math.sin(t * 2), g.z); coco.rotation.set(0, Math.PI + 0.25 * Math.sin(t), 0); coco.scale.setScalar(0.85);
      lueur = tFin < 6 ? 1.5 * lisse((tFin - 0.9) / 1.2) : 0.6;
    } else {
      const q = R.SOCLES[s.tour];
      coco.position.set(ox + q.v, y0 + 1.75 + 0.06 * Math.sin(t * 1.6), q.u); coco.rotation.set(0, t * 0.9, 0); coco.scale.setScalar(1.05);
      lueur = s.phase === 'sas' ? 0 : depuis && now - depuis < 3400 ? 1.5 : 0.7;
    }
    coco.visible = s.phase !== 'sas';
    coco.updateMatrixWorld(true);
    const sp = U.uSpot.value; sp.set(coco.position.x - ox, coco.position.y - y0, coco.position.z, sp.w + (lueur - sp.w) * Math.min(1, dt * 5));

    // ON NOUS REGARDE : au-dessus de la maquette, l'original penché sur la table
    geante.visible = fini && tFin > 35.5 && tFin < 47;
    if (geante.visible) {
      const k = lisse((tFin - 36) / 3) * (1 - lisse((tFin - 44.5) / 2));
      geante.position.set(ox + Math.sin(t * 0.35) * 0.5, y0 + 17 - 8.6 * k, R.L + 6.4); geante.rotation.set(0, 0, 0); geante.rotateY(Math.PI); geante.rotateX(0.62); geante.rotateZ(0.05 * Math.sin(t * 0.5));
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
        photo.material.map?.dispose(); photo.material.map = silhouette(autre[1], `#${(remotes.colorOf(photoDe) ?? 0x3f7fd0).toString(16).padStart(6, '0')}`); photo.material.needsUpdate = true;
      }
      photo.visible = true;
      photo.position.set(g.position.x, g.position.y + 0.98, g.position.z); photo.rotation.set(0, g.rotation.y + Math.PI, 0);
      photo.updateMatrixWorld(true);
    }

    // Seul : le Stagiaire guide
    if (s.solo && p && !plantage) {
      const zone = s.tour, { u, v } = pos(), z0 = R.ZONES[zone];
      if (u > z0 - 2.6 && u < z0 + R.RANGS * R.DU && t > tStagiaire) { tStagiaire = t + 0.75; montrerSigne(R.conseil(s.graine, zone, u, v, s.ouvert)); }
    }
  });
  if (window.__game) window.__game.coco = { get gardien() { return gardien; }, get s() { return s; }, get moi() { return moi; }, get tFin() { return tFin; }, avancer(sec) { depuis -= sec * 1000; }, get k() { return kCoco; }, get son() { return son; }, envoyer, sortir, ox, y0, signer, R, controls };
}
