// LE COUTELIER SERTIT TES CRISTAUX (28/12/2026, demande de Polo) : au comptoir on choisit une lame et une pierre ; Monsieur
// Fillon prend l'arme, part dans son arrière-boutique (vraie porte), on entend l'atelier, il revient et te la rend.
// Le serveur débite AVANT qu'il parte (server/src/cristaux.js) : si l'on s'en va, ou si la page se ferme, la pierre est
// déjà sur la lame et l'arme revient toute seule. Seulement une parure. L'armurier pourra reprendre `confier` tel quel.
//   K : l'atelier de la salle (boutiques.js) ; repère : x à droite vu de la rue, z négatif vers le fond
import { state } from '../state.js';
import { EN } from '../i18n.js';
import { audio } from '../audio.js';
import { ouvrirChoix } from '../ui/choix.js';
import { MINERAUX } from '../../../shared/cristaux.js';
import { LAMES, PRIX, pierreDe, rangLame } from '../../../shared/sertissage.js';
import { buildWeaponModel } from '../player/weaponModels.js';
import { majPierre, poserPierre } from './pierre.js';

const VITESSE = 1.65, TRAVAIL = 2.7, PERLES = ['⚪', '🟤', '🌸', '🌀'];
const T = (f, e) => (EN ? e : f);
/** `poste` = [x, z] du vendeur, `porte` = { x, z, feuille (groupe qui pivote), lueur (matière de la lucarne) } */
export function creerSertissage(K, vendeur, { poste, porte, comptoir, rattrape }) { // (rattrape : phrase si l'on sort avant la fin ; l'armurière)
  const { ctx, THREE, O, salle } = K; let etapes = [], paquet = null, ouvre = 0, bruit = 0;
  const corps = () => vendeur.userData.avatar?.group ?? vendeur, carnet = () => ctx.carnetCristaux;
  const cap0 = vendeur.rotation.y;

  // --- la lame, à plat sur ses deux mains ---------------------------------------------------------------------
  const MAINS = { r: [0.17, 0.99, -0.27, -0.55, 0.05, -0.83, 0.83, 0, -0.55], l: [-0.17, 0.99, -0.27, 0.55, 0.05, -0.83, -0.83, 0, -0.55], prise: 0.25 };
  function porter(id, mineral) {
    if (paquet) { paquet.removeFromParent(); paquet = null; }
    corps().userData.mains = id ? MAINS : null; if (!id) return;
    const m = poserPierre(buildWeaponModel(id), id); majPierre(m, mineral); m.rotation.set(0, 0, 0);
    const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), I = new THREE.Group(); m.position.sub(c); I.add(m); I.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ');
    paquet = new THREE.Group(); paquet.add(I); paquet.position.set(0, 1.03, -0.36); paquet.traverse((o) => { o.userData.noShadow = true; o.frustumCulled = false; }); corps().add(paquet);
  }

  // --- ses pas ------------------------------------------------------------------------------------------------
  const tourner = (yaw, dt, k = 7) => { const g = corps(), d = Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)); g.rotation.y += d * Math.min(1, dt * k); return Math.abs(d) < 0.12; };
  const marcher = (points) => { const P = points.map((p) => [...p]); return (dt) => {
    const g = corps(); if (!P.length) { g.userData.allure = 0; return true; }
    const [x, z] = P[0], dx = x - g.position.x, dz = z - g.position.z, d = Math.hypot(dx, dz), droit = d < 0.02 || tourner(Math.atan2(-dx, -dz), dt, 9), pas = VITESSE * dt * (droit ? 1 : 0.45);
    if (d <= pas) { g.position.x = x; g.position.z = z; P.shift(); return false; }
    g.position.x += (dx / d) * pas; g.position.z += (dz / d) * pas; g.userData.allure = VITESSE * 2.6; return false;
  }; };
  const attendre = (s, f) => (dt) => { f?.(dt); return (s -= dt) <= 0; };
  const faire = (f) => () => { f(); return true; };
  const seuil = [porte.x, porte.z + 0.55], cache = [porte.x + 0.32, porte.z - 0.78];

  function rendre(ici) { // l'arme revient, où que l'on soit
    if (!O.confiee) return; const id = O.confiee.id; O.confiee = null;
    if (ici) { ctx.lames.rendre(); setTimeout(() => { if (state.weaponEquipped) ctx.lames.inspecter(); }, 900); return; }
    ctx.lames.rendre({ enMain: false }); if (rattrape) { K.notify?.(rattrape(id), 6000); return; }
    const l = LAMES[rangLame(id)]; K.notify?.(T(`🔪 Monsieur Fillon t’a rattrapé : ${l.nom.toLowerCase()} est dans ta poche, la pierre en place.`, `🔪 Mr Fillon caught up with you: ${l.en.toLowerCase()} is back in your pocket, stone in place.`), 7000);
  }
  function remettre() { const g = corps(); etapes = []; porter(null); g.visible = true; g.userData.allure = 0; g.position.x = poste[0]; g.position.z = poste[1]; g.rotation.y = cap0; ouvre = 0; O.occupe = false; }

  /** l'arme part avec lui ; `mineral` : ce qu'elle portera en revenant */
  function confier(id, mineral, avant) {
    if (!ctx.lames.confier(id)) return false;
    O.occupe = true; O.confiee = { id }; K.dire('prise');
    const main = [comptoir[0], poste[1] + 0.1];
    etapes = [marcher([main]), (dt) => tourner(cap0, dt), faire(() => { porter(id, avant); audio.geste?.('cartouche', 0.4, 0.8); }), attendre(0.5),
      marcher([[main[0], poste[1]], seuil]), faire(() => { ouvre = 1; }), attendre(0.25), marcher([[porte.x, porte.z - 0.4], cache]), faire(() => { corps().visible = false; ouvre = 0; porter(id, mineral); bruit = 0.7; }),
      attendre(TRAVAIL, (dt) => { if ((bruit -= dt) > 0) return; const r = Math.random(); audio.sertir(r < 0.28 ? 1 : 0, 0.9); bruit = r < 0.28 ? 0.75 : 0.24 + Math.random() * 0.3; }), faire(() => audio.sertir(2)), attendre(0.5),
      faire(() => { corps().visible = true; ouvre = 1; }), marcher([[porte.x, porte.z - 0.4], seuil]), faire(() => { ouvre = 0; }), marcher([[main[0], poste[1]], main]), (dt) => tourner(cap0, dt),
      faire(() => { audio.cristal(0.5); K.dire('rendu'); }), attendre(0.7), faire(() => { porter(null); rendre(true); O.occupe = false; }), attendre(1.2), marcher([poste]), (dt) => tourner(cap0, dt), faire(remettre)];
    return true;
  }

  // --- le comptoir : quelle lame, quelle pierre ---------------------------------------------------------------
  let demande = false;
  async function ouvrir() {
    if (O.occupe || demande || state.overlayOpen) return; const C = carnet(); if (!C || !state.auth) return;
    demande = true; await C.lire(); demande = false; if (O.occupe || state.overlayOpen || ctx.boutiqueIci !== O) return;
    const { stock, st } = C.etat, a = ctx.lames.miennes, nomP = (k) => (EN ? MINERAUX[k].en : MINERAUX[k].nom);
    if (!stock.some((n) => n >= PRIX)) { K.dire('vide'); return; }
    ouvrirChoix({
      titre: T('💎 Quelle lame faire sertir ?', '💎 Which blade shall I set?'), texte: T('Une pierre par lame. Elle se voit, elle ne coupe pas mieux.', 'One stone per blade. It shows, it doesn’t cut any better.'), annuler: T('Je garde mes cristaux', 'I’ll keep my crystals'),
      options: LAMES.filter((l) => a.includes(l.id)).map((l) => { const m = pierreDe(st, l.id); return { label: `${l.emoji} ${EN ? l.en : l.nom}${m >= 0 ? `  ·  ${PERLES[m]} ${nomP(m)}` : ''}`, action: () => pierre(l, m, stock) }; }),
    });
  }
  function pierre(l, avant, stock) {
    const k = MINERAUX.map((_, i) => i).filter((i) => stock[i] >= PRIX && i !== avant);
    if (!k.length) { K.dire('vide'); return; }
    ouvrirChoix({
      titre: T('💎 Et quel cristal ?', '💎 And which crystal?'), texte: avant >= 0 ? T('L’ancienne pierre sera perdue.', 'The old stone will be lost.') : T('Il en prend un dans ton stock.', 'He takes one from your stock.'), annuler: T('Finalement, non', 'Actually, no'),
      options: k.map((i) => ({ label: `${PERLES[i]} ${EN ? MINERAUX[i].en : MINERAUX[i].nom}  ·  ${T('tu en as', 'you have')} ${stock[i]}`, action: () => valider(l, i, avant) })),
    });
  }
  async function valider(l, mineral, avant) {
    if (O.occupe || demande) return; demande = true;
    try { // la pierre d'abord (serveur), l'arme ensuite : jamais de cristal perdu, jamais d'arme perdue
      const r = await carnet().sertir(rangLame(l.id), mineral); if (r?.xpGain) setTimeout(() => K.notify?.(`💎 +${r.xpGain} XP`, 3000), 1500);
      if (ctx.boutiqueIci !== O || !confier(l.id, mineral, avant)) K.notify?.(T(`💎 ${l.nom} : la pierre est en place.`, `💎 ${l.en}: the stone is set.`), 5000);
    } catch (e) { K.notify?.(`💎 ${/^(Il te|Cette|Lame)/.test(e?.message ?? '') ? e.message : T('L’atelier ne répond pas. Ton cristal est toujours à toi.', 'The workshop isn’t answering. The crystal is still yours.')}`, 6000); }
    demande = false;
  }

  return { ouvrir, confier, get occupe() { return O.occupe; }, etapes: () => etapes.length,
    animer(dt) {
      dt = Math.min(dt, 0.1); const f = porte.feuille; f.rotation.y += (ouvre * 1.75 - f.rotation.y) * Math.min(1, dt * 6);
      if (porte.lueur) porte.lueur.color.setScalar(O.occupe && !corps().visible ? 1.25 + 0.35 * Math.random() : 1);
      if (O.confiee && ctx.boutiqueIci !== O) { rendre(false); remettre(); return; }
      if (etapes.length && etapes[0](dt) && etapes.length) etapes.shift();
    } };
}
