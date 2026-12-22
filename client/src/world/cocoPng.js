// « DÉPENDANCE : coco.png » (22/12/2026, prototype demandé par Polo) — énigme
// coopérative à deux, ISOLÉE du jeu principal : adresse secrète `?coco`
// (rejoint quelqu'un qui attend, sinon ouvre un local), `?coco=CODE` (lien
// d'invitation), `?coco=solo` (le Stagiaire guide). Chargé à la demande.
// Le serveur décide (server/src/coco.js, règles shared/coco-regles.js) ; ici :
// décor (cocoDecor.js), interface (ui/cocoUi.js), et ce que chacun VOIT :
// le porteur de Coco ne voit plus que des noix de coco et son ami en PNG,
// l'autre voit les bonnes dalles et le guide à coups de flèches.
import * as THREE from 'three';
import * as R from '../../../shared/coco-regles.js';
import { state } from '../state.js';
import { makePocket } from './traboules.js';
import { buildHuman } from './human.js';
import { batirDecor, toile, ecrire, U } from './cocoDecor.js';
import { creerCocoUi } from '../ui/cocoUi.js';

const G = 'Gardien', C = 'Coco', S = 'Le Stagiaire';
const DIR = { avance: 0, droite: 1, recule: 2, gauche: 3 }; // quarts de tour horaires, vus d'en haut face à +u
const REFUS = {
  serveur: [[C, 'Il fait 41 degrés là-dedans. Je suis une noix, pas une tarte.'], [G, 'Elle a refusé la baie. Tout le monde a une limite.']],
  corbeille: [[C, 'La corbeille ? J’ai un CDI.'], [G, 'Et les prud’hommes sont très à cheval sur les fruits.']],
};
const CHUTES = [
  [[C, 'C’est moi. Pardon.'], [G, 'Rien de cassé ? Reposez-la. Doucement. Elle écoute.']],
  [[C, 'Je crois que vous avez déplacé le mardi.'], [G, 'On fera sans. Le mercredi est prévenu.']],
  [[C, 'Je connais le sol, maintenant. On se tutoie.'], [G, 'Bon. Je rallume un peu les bonnes dalles. Ne le dites pas à la direction.']],
  [[C, 'Je note tout pour mon entretien annuel.']],
  [[G, 'Un stagiaire l’a fait du premier coup, en 1998. On ne l’a jamais revu.']],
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
  const poche = makePocket(ctx, R.W, R.L);
  const { ox, y: y0 } = poche;

  let s = null, moi = null, decor = null, iface = null, code = '', plantage = 0, finVue = false, gardien = null, matCoco = null;
  let coco = null, photo = null, photoDe = null;
  let kCoco = 0, tStagiaire = 0, attente = 0, dehors = false, lumiere = 0, annonceA = 0;
  const avant = { p: controls.position.clone(), yaw: controls.yaw, far: camera.far };
  const inter = [];
  const envoyer = (a, plus = {}) => net.send({ t: 'coco', a, ...plus });
  const ami = () => s?.joueurs.find(([id]) => id !== moi) ?? null;
  const porteur = () => s?.coco.par ?? null;
  const jePorte = () => moi != null && porteur() === moi;
  const pos = () => ({ u: controls.position.z, v: controls.position.x - ox });
  const E = (u, v, r, label, action, when) => { const it = { x: ox + v, z: u, r, label, action, when: () => !!s && !dehors && s.phase !== 'fini' && !plantage && when() }; inter.push(it); ctx.interactables.push(it); };

  R.BOUTONS.forEach((b, i) => E(b.u, b.v, R.PORTEE - 0.3, 'E — Ne pas appuyer', () => { envoyer('bouton', { i }); audio.thud(); decor.boutons[i].userData.t = 1; }, () => s.phase === 'sas'));
  R.SOCLES.forEach((p, i) => E(p.u, p.v, R.PORTEE - 0.3, 'E — Prendre Coco (à deux mains)', () => envoyer('prendre'), () => s.phase === 'coco' && s.tour === i && s.coco.lieu === 'socle'));
  E(R.SOCLES[1].u, R.SOCLES[1].v, R.PORTEE - 0.3, 'E — Poser Coco au relais', () => envoyer('poser', { ou: 'relais' }), () => s.tour === 0 && jePorte());
  for (const r of R.RECEPTACLES) {
    E(r.u - 0.6, r.v, 1.9, 'E — Poser Coco là ?', () => envoyer('poser', { ou: r.id }), () => s.tour === 1 && jePorte());
  }
  let copies = 0;
  E(8.4, 4, 1.7, 'E — Photocopier Coco', () => {
    audio.neonPop(0.5);
    iface.dire([[[C, 'C’est une copie. Elle n’a pas de CDI.'], [C, 'Encore une copie. Bientôt, on sera un service.'], [G, 'Vous venez d’inventer la dépendance circulaire. Arrêtez.']][Math.min(copies++, 2)]]);
  }, () => s.phase === 'coco' && !jePorte());
  E(8.4, -4.2, 2, 'E — Parler au Gardien', () => {
    iface.dire([[[G, 'Oui, elle est en PNG, en plus. Elle a plus de responsabilités que moi.'], [G, 'Avant elle, il y avait un GIF. On n’en parle pas.'], [G, 'Celui qui la porte ne verra plus qu’elle. C’est l’autre qui a la carte. Parlez-vous.']][(copies + Math.floor(annonceA++)) % 3]]);
  }, () => s.phase === 'coco');

  function construire(etat) {
    decor?.detruire();
    decor = batirDecor(ctx, { graine: etat.graine, cocoTex: tex, y0, ox });
    decor.graine = etat.graine;
    ctx.scene.add(decor.groupe);
    if (!coco) {
      matCoco = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, fog: false });
      coco = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matCoco);
      coco.userData.noCull = true; coco.frustumCulled = false;
      photo = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.96), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }));
      photo.userData.noCull = true; photo.visible = false;
      ctx.scene.add(coco, photo);
      gardien = buildHuman({ shirt: 0x4f7db3, pants: 0x3a4456, hair: 0x8d8d88, skin: 0xd9a680, fem: false, barbe: true, jupe: false, veste: true });
      gardien.group.position.set(ox - 4.2, y0, 9.3);
      gardien.group.userData.baseY = y0; // (animate repose le groupe à cette hauteur)
      gardien.group.rotation.y = -Math.PI / 2 + 0.5;
      gardien.group.traverse((o) => { o.frustumCulled = false; o.userData.noCull = true; });
      gardien.shirtMat?.emissive?.setScalar(0);
      ctx.scene.add(gardien.group);
      gardien.group.updateMatrixWorld(true);
    }
  }
  function placer(etat) {
    const rang = Math.max(0, etat.joueurs.findIndex(([id]) => id === moi));
    ctx.rangerArme?.();
    controls.teleport(ox + (rang ? 1.4 : -1.4), y0 + 1.75, 1.2, Math.PI);
    ctx.setLook?.(Math.PI, 0);
  }

  function evenement(ev, etat) {
    const par = etat.joueurs.find(([id]) => id === ev.par)?.[1] ?? 'Quelqu’un';
    const solo = etat.solo;
    switch (ev.ev) {
      case 'arrivee':
        if (ev.par !== moi) { iface.dire([[G, `Ah, ${par}. Deux personnes. On va pouvoir faire une bêtise réglementaire.`]]); audio.trainDoors(); }
        else if (solo) iface.dire([[S, 'Bonjour ! C’est mon premier jour. Appuyez sur un bouton, je tiens l’autre !']]);
        else if (etat.joueurs.length === 1) iface.dire([[G, 'Il faut deux personnes. Touchez « Inviter » et envoyez le lien.'], [G, 'Je précise que je n’attends personne. J’attends, c’est tout.']]);
        break;
      case 'depart': iface.dire([[G, `Il manque quelqu’un. Coco est retournée sur son socle. Elle a l’habitude des départs.`]], { vider: true }); break;
      case 'bouton': if (ev.par === moi) iface.dire([[G, 'Presque. Les deux boutons, EN MÊME TEMPS. Comptez jusqu’à trois.']], { vider: true }); break;
      case 'porte':
        audio.trainDoors(); setTimeout(() => audio.neonPop(0.7), 500);
        iface.dire([[null, '', 2200], [G, 'C’est elle. C’est coco.png.'], [G, 'On ignore qui l’a mise là. Quand on l’enlève, Lyon s’éteint.'],
          [C, 'Je ne suis pas un fruit de production. Je suis un fruit critique.'], [G, 'Il faut la mettre au frais. Un la porte, l’autre regarde où il marche.']], { vider: true });
        break;
      case 'refus':
        if (ev.motif === 'seul') { if (ev.par === moi) iface.dire([[C, 'Pas toute seule avec vous. Je ne vous connais pas.']], { vider: true }); }
        else if (ev.motif === 'echange') { if (ev.par === moi) iface.dire([[C, 'Encore vous ? Non. J’ai droit à l’autre.'], [G, 'C’est la convention collective. Changez de porteur.']], { vider: true }); }
        else { audio.thud(); iface.dire(REFUS[ev.motif] ?? [], { vider: true }); }
        break;
      case 'prise':
        audio.powerUp();
        if (ev.par === moi) iface.dire([[C, etat.tour ? 'Ne regardez pas en l’air. Ni en bas. Le plafond a pris la place du sol.' : 'Voilà. Maintenant, vous me voyez partout. C’est normal, c’est la confiance.']], { vider: true });
        else iface.dire([[G, `${par} ne voit plus que des noix de coco. Guidez-le avec les flèches.`]], { vider: true });
        break;
      case 'chute': {
        const n = etat.chutes[0] + etat.chutes[1];
        decor.trou(ev.zone, ev.rang, ev.col);
        plantage = performance.now() + 900;
        audio.verre(0.8);
        const lignes = CHUTES[Math.min(n - 1, CHUTES.length - 1)];
        setTimeout(() => { if (!decor || dehors) return; const d = iface.planter(); plantage = performance.now() + d; iface.dire([[null, '', d], ...lignes], { vider: true }); decor.trou(null); }, 800);
        if (ev.par === moi) setTimeout(() => { if (dehors) return; const p = R.SOCLES[etat.tour]; controls.teleport(ox + p.v, y0 + 1.75, p.u - 1.9, Math.PI); ctx.setLook?.(Math.PI, 0); }, 1300);
        break;
      }
      case 'relais': audio.reward(); iface.dire(solo ? [[S, 'Je prendrais bien le relais, mais je suis en pause. C’est écrit dans ma convention.'], [C, 'Il ira loin.']] : [[G, 'Relais ! On change de porteur.'], [C, 'J’ai adoré. Au suivant.']], { vider: true }); break;
      case 'signe': if (jePorte() && ev.par !== moi) montrerSigne(ev.k); break;
      case 'gobelet':
        audio.trophy(); ui.spawnConfetti(60);
        iface.dire([[null, '', 900], [C, 'Café. Enfin.'], [G, 'Lyon ne s’est pas éteinte. Je note : ne plus jamais y toucher.']], { vider: true });
        setTimeout(() => { if (!dehors && s?.phase === 'fini') montrerFin(); }, 7500);
        break;
      case 'rejouer': iface.fermer(); finVue = false; placer(etat); iface.dire([[G, 'Encore ? Elle vient à peine de s’endormir.']], { vider: true }); break;
      default:
    }
  }
  function montrerFin() {
    if (finVue) return;
    finVue = true;
    iface.fin({ noms: s.joueurs.map(([, n]) => n), chutes: s.chutes[0] + s.chutes[1], duree: s.fin - s.debut, solo: s.solo, image, rejouer: () => envoyer('rejouer') });
  }
  // La flèche est une direction DANS LA PIÈCE, tournée selon le regard : elle
  // reste juste quand le porteur s'est retourné.
  function montrerSigne(k) {
    const rel = Math.PI - controls.yaw; // cap du regard, sens horaire depuis +u
    iface.signe(k === 'stop' ? null : DIR[k] * Math.PI / 2 - rel);
    audio.blip?.();
  }
  function signer(k) {
    if (k === 'stop') { envoyer('signe', { k }); return; }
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
    envoyer('sortir');
    ctx.dansCoco = false; state.rollDecor = 0; state.sanctuary = false; ctx.hideSelfBody = false; ctx.armsHold = null; U.uCoco.value = 0;
    if (photoDe != null) remotes.setCrowd(photoDe, false);
    iface?.detruire(); decor?.detruire(); decor = null;
    for (const o of [coco, photo, gardien?.group]) o?.removeFromParent();
    for (const it of inter) { const i = ctx.interactables.indexOf(it); if (i >= 0) ctx.interactables.splice(i, 1); }
    camera.far = avant.far; camera.updateProjectionMatrix();
    net.setWorldOffset(0);
    controls.teleport(avant.p.x, avant.p.y + 0.3, avant.p.z, avant.yaw);
    const u = new URL(location.href); u.searchParams.delete('coco'); history.replaceState(null, '', u);
    ui.toast('🥥 Retour à Lyon. Rien n’a changé. Enfin, sauf le mardi.');
  }

  net.on('coco', (m) => {
    if (dehors) return;
    if (m.err) { ui.toast(`🥥 ${m.err}`); if (!s) { dehors = true; } return; }
    const premier = !s, ancien = s?.graine;
    s = m.s; moi = m.moi; code = s.code;
    if (premier) {
      avant.p.copy(controls.position); avant.yaw = controls.yaw;
      net.setWorldOffset(s.dx - ox);
      ctx.dansCoco = true;
      iface = creerCocoUi({ surSigne: signer, surSortir: sortir, surInviter: inviter });
      camera.far = 140; camera.updateProjectionMatrix();
      if (manque) iface.dire([[G, 'coco.png est introuvable. Le jeu continue quand même. C’est vexant pour elle.']]);
    }
    if (premier || ancien !== s.graine) { construire(s); placer(s); }
    if (m.ev) evenement(m.ev, s);
    decor.porte(s.phase !== 'sas');
    const p = jePorte(), aide = s.chutes[s.tour] >= 3;
    // (sans porteur, personne ne voit les bonnes dalles : pas de repérage avant)
    decor.dalles.forEach((d) => d.montrer(p ? (aide ? 'aide' : 'neutre') : porteur() != null ? 'guide' : 'neutre'));
    iface.guide(porteur() != null && !p && s.phase === 'coco');
    iface.inviter(!s.solo && s.joueurs.length < 2);
    if (s.phase === 'fini' && premier) montrerFin();
  });
  const entrer = () => { if (!dehors) envoyer('entrer', code ? { code } : /^solo$/i.test(demande) ? { solo: 1 } : demande.length === 4 ? { code: demande } : {}); };
  net.on('hello', () => setTimeout(entrer, 300)); // (reconnexion : on revient dans le même local)
  entrer();
  attente = setInterval(() => { if (s || dehors) clearInterval(attente); else entrer(); }, 1500);

  const flechesClavier = { ArrowUp: 'avance', ArrowDown: 'recule', ArrowLeft: 'gauche', ArrowRight: 'droite', Digit0: 'stop', Numpad0: 'stop' };
  addEventListener('keydown', (e) => {
    const k = flechesClavier[e.code];
    if (!k || dehors || !s || state.overlayOpen || porteur() == null || jePorte() || e.target?.tagName === 'INPUT') return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) signer(k);
  }, { capture: true });

  function objectif() {
    const nb = s.joueurs.length;
    if (s.phase === 'sas') return !s.solo && nb < 2 ? ['Il manque quelqu’un', `Local ${code} — envoie le lien avec « Inviter »`] : ['Appuyez sur les deux boutons en même temps', s.solo ? 'Le Stagiaire tient l’autre' : 'Un chacun, à trois'];
    if (s.phase === 'fini') return ['Coco est au frais', 'Lyon tient encore'];
    if (nb < 2 && !s.solo) return ['Attendez votre collègue', `Local ${code}`];
    if (porteur() == null) return s.tour ? (s.solo ? ['Reprends Coco au relais', 'Le Stagiaire est en pause'] : ['L’autre prend Coco au relais', 'Chacun son tour']) : ['Prenez Coco sur son socle', 'Un seul porteur, l’autre guide'];
    const p = jePorte(), u = pos().u;
    if (p) return s.tour ? (u > R.ZONES[1] + R.RANGS * R.DU ? ['Trouve où ranger Coco', 'Au FROID…'] : ['Suis les flèches jusqu’au fond', 'Ne pose le pied que sur une dalle stable']) : ['Suis les flèches jusqu’au relais', 'Toi, tu ne vois que des noix de coco'];
    if (s.tour && (remotes.getPos(porteur())?.z ?? 0) > R.ZONES[1] + R.RANGS * R.DU) return ['Mène-le à l’endroit qui est FROID', 'Il ne sait pas devant quoi il se trouve'];
    return ['Guide ton collègue avec les flèches', 'Vert = dalle stable. Il ne la voit pas.'];
  }

  const v3 = new THREE.Vector3(), av = new THREE.Vector3();
  // (lue par arms.js APRÈS la caméra de l'image en cours : les mains ne traînent pas)
  const point = (x, y, z) => { camera.updateMatrixWorld(); v3.set(x, y, z).applyMatrix4(camera.matrixWorld); return [v3.x, v3.y, v3.z]; };
  const prise = {
    get l() { return point(-0.17, -0.42, -0.8); }, get r() { return point(0.17, -0.42, -0.8); },
    get axe() { v3.set(1, 0, 0).applyQuaternion(camera.quaternion); return [v3.x, v3.y, v3.z]; },
  };
  ctx.updatables.push((dt) => {
    if (!s || dehors || !decor) return;
    const now = performance.now(), t = now / 1000;
    if (plantage && now > plantage) plantage = 0;
    state.sanctuary = true;
    if (state.weaponEquipped) ctx.rangerArme?.();
    if (controls.flying) controls.setFlying?.(false);
    // contamination : le porteur finit par ne plus voir qu'elle
    const p = jePorte(), aide = s.chutes[s.tour] >= 3;
    const but = s.phase === 'coco' ? (p ? (aide ? 0.72 : 1) : porteur() != null ? 0.05 : 0) : 0;
    kCoco += Math.sign(but - kCoco) * Math.min(Math.abs(but - kCoco), dt * (but > kCoco ? 0.2 : 0.9));
    U.uCoco.value = kCoco;
    const flip = s.tour === 1 && s.phase === 'coco' && porteur() != null;
    lumiere += ((flip && p ? 1 : 0) - lumiere) * Math.min(1, dt * 0.8);
    state.rollDecor = lumiere * 0.09 * Math.sin(t * 0.55);
    decor.maj(dt, flip);
    decor.boutons.forEach((b) => { b.userData.t = Math.max(0, (b.userData.t ?? 0) - dt * 1.6); b.position.y = 1.03 - 0.07 * Math.min(1, b.userData.t * 2); });
    const [a, b] = objectif();
    iface.but(a, b); iface.maj(now);
    // les gens sont éclairés par le soleil de Lyon, pas par nos néons : appoint
    // blanc la nuit (au lieu de la lueur colorée des joueurs)
    const appoint = 0.05 + 0.3 * (state.night ?? 0);
    for (const h of [gardien, ami() ? remotes.getHuman(ami()[0]) : null]) if (h && !h.isAvatar) { h.mesh.material.emissive?.setScalar(0); h.mesh.material.color.setScalar(1 + appoint * 3); }
    gardien.animate?.(t * 1.2, 0);
    gardien.group.position.y = y0;
    gardien.group.updateMatrixWorld(true);

    // mains : autour de Coco quand on la porte, au repos (hors champ) sinon
    ctx.hideSelfBody = !p;
    ctx.armsHold = p ? prise : null;

    // Coco : une image, donc très mince
    const id = porteur();
    coco.visible = true;
    if (p) { // devant soi, à deux mains, elle vous regarde
      camera.getWorldDirection(av);
      v3.copy(camera.position).addScaledVector(av, 0.85);
      coco.position.copy(v3); coco.position.y -= 0.36 + 0.012 * Math.sin(t * 5);
      coco.quaternion.copy(camera.quaternion); coco.scale.setScalar(0.36);
    } else if (id != null) {
      const g = remotes.getGroup(id);
      if (g) { coco.position.set(g.position.x - Math.sin(g.rotation.y) * 0.45, g.position.y + 1.2, g.position.z - Math.cos(g.rotation.y) * 0.45); coco.rotation.set(0, g.rotation.y, 0); }
      coco.scale.setScalar(0.5);
    } else if (s.coco.lieu === 'gobelet') {
      const g = decor.gobelet.position;
      coco.position.set(ox + g.x, y0 + g.y + 0.72 + 0.03 * Math.sin(t * 2), g.z); coco.rotation.set(0, Math.PI + 0.25 * Math.sin(t), 0); coco.scale.setScalar(0.85);
    } else {
      const q = R.SOCLES[s.tour];
      coco.position.set(ox + q.v, y0 + 1.75 + 0.06 * Math.sin(t * 1.6), q.u); coco.rotation.set(0, t * 0.9, 0); coco.scale.setScalar(1.05);
    }
    coco.updateMatrixWorld(true);

    // L'ami en PNG (vu du seul porteur)
    const autre = ami(), g = p && autre ? remotes.getGroup(autre[0]) : null;
    if (photoDe != null && (!g || photoDe !== autre[0])) { remotes.setCrowd(photoDe, false); photoDe = null; photo.visible = false; }
    if (g && kCoco > 0.25) {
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
      const zone = s.tour, u = pos().u, z0 = R.ZONES[zone];
      if (u > z0 - 2.6 && u < z0 + R.RANGS * R.DU && t > tStagiaire) {
        tStagiaire = t + 0.75;
        const k = R.conseil(s.graine, zone, u, pos().v);
        montrerSigne(k);
      }
    }
  });
  if (window.__game) window.__game.coco = { get gardien() { return gardien; }, get s() { return s; }, get moi() { return moi; }, envoyer, sortir, ox, y0, signer, R, controls };
}
