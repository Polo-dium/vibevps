import { createInterlude } from './entractes.js';
import { interludeView } from '../ui/entractes.js';
import * as THREE from 'three';
import { pivotize, createMeleeAnimator } from './melee.js';
import { viewmodelK } from './fov.js';
import { state } from '../state.js';
import { IS_TOUCH } from './controls.js';
import { audio } from '../audio.js';
import { RECUL_CULASSE, rallongeChargeur } from './pistolet.js';
import { buildWeaponModel } from './weaponModels.js';
import { majPierre, poserPierre } from '../world/pierre.js';
import { pierreDe } from '../../../shared/sertissage.js';
import { createImpacts } from '../render/impacts.js';
import { CHAMBRE, RECHARGES, TAMBOUR, TUBE, geste, lire, tambour, transforme } from './recharges.js';
import { POMPE, pompeRecul, roquetteEcart, roquetteVisible, tubeLeve } from './gestes.js';
import { createBarrelHeat, muzzleOf } from './barrelHeat.js';
import { aUnModele, balle, habillerArme } from './armesGlb.js';
import { JOUABLES, createJeu } from './jeuCouteau.js';
import { COUP, INSPECTE, RECHARGE, TOUR, TOURS_RESEAU, codeGeste } from '../../../shared/gestes-reseau.js';
import { creerPaire } from './paire.js';

const RELOAD_TIME = 1.6;
const TRACER_SPEED = 260; // m/s (visuel)
const ROCKET_SPEED = 55; // m/s (la roquette du bazooka, bien visible)
const MAX_SHELLS = 36;
const MAX_ROCKETS = 10;

// `reload` = durée À SEC, celle de la partition de recharges.js (`duree` ; un
// test les compare) ; plus courte quand il restait des balles.
// L'arsenal, du marteau au bazooka. Les armes (sauf l'AK de départ) se
// ramassent sur la map (voir world/loot.js). `dmg` est une INDICATION envoyée
// au serveur, qui borne et rythme les dégâts : un tricheur n'y gagne rien.
// Barème « nerveux » : 5 balles d'AK au corps (4 à la tête, ×1,5 — voir
// onHitRemote dans main.js), 2 coups de pompe ou de marteau.
export const WEAPONS = {
  ak: {
    nom: 'AK-47', emoji: '🔫',
    fire: 0.1, mag: 30, reload: 1.5, range: 120, dmg: 30,
  },
  marteau: {
    nom: 'Marteau', emoji: '🔨',
    fire: 0.55, mag: 0, reload: 0, range: 4.4, dmg: 50, melee: true,
  },
  pompe: {
    nom: 'Fusil à pompe', emoji: '💥',
    // CARTOUCHE PAR CARTOUCHE (`roundReload` s chacune) ; vide, la première va dans
    // la chambre et coûte `chambre` s de plus. Tirer interrompt.
    fire: 0.95, mag: 6, reload: CHAMBRE + 5 * TUBE, roundReload: TUBE, chambre: CHAMBRE - TUBE, range: 34, dmg: 50, pellets: 6,
  },
  minigun: {
    nom: 'Minigun', emoji: '🌀',
    fire: 0.05, mag: 120, reload: 3.2, range: 100, dmg: 14,
  },
  bazooka: {
    nom: 'Bazooka', emoji: '🚀',
    fire: 1.8, mag: 1, reload: 2.6, range: 150, dmg: 55, rocket: true,
  },
  akimbo: {
    nom: 'Double pistolets', emoji: '🔫🔫',
    // La cadence de la minigun (0,05 s = 1200 coups/min), un TAMBOUR DE 50
    // SOUS CHAQUE pistolet (23/12/2026 ; mag = total affiché). Rechargement
    // rallongé (1,9 → 2,6 s) : 5 s de feu puis 2,6 s, le même rapport que
    // l'AK (3 s puis 1,5 s). Deux détentes indépendantes :
    // clic gauche = pistolet droit, clic droit (ou bouton TIR gauche en
    // tactile) = pistolet gauche ; les deux maintenues = tir alterné.
    fire: 0.05, mag: 100, magSide: 50, magPlus: 1.2, reload: 2.6, range: 70, dmg: 13, akimbo: true,
  },
  baton: {
    nom: 'Bâton de Guignol', emoji: '🏏',
    // La tavelle du théâtre : mêlée rapide, gagnée au castelet de Guignol.
    fire: 0.38, mag: 0, reload: 0, range: 4.2, dmg: 34, melee: true,
  },
  couteau: {
    nom: 'Couteau', emoji: '🔪',
    // Le mode « couteaux » de l'arène, et dans la poche de tout le monde en ville :
    // rapide, courte allonge, deux coups au corps.
    fire: 0.3, mag: 0, reload: 0, range: 3.8, dmg: 55, melee: true,
  },
  // Les mains libres, on joue avec (jeuCouteau.js) ; mêmes coups que le couteau
  papillon: { nom: 'Couteau papillon', emoji: '🦋', fire: 0.28, mag: 0, reload: 0, range: 3.7, dmg: 50, melee: true },
  karambit: { nom: 'Karambit', emoji: '🪝', fire: 0.28, mag: 0, reload: 0, range: 3.6, dmg: 50, melee: true },
  sniper: {
    nom: 'Fusil de précision', emoji: '🎯',
    // One-shot : MAINTENIR le tir met en joue (lunette ×6/×12, molette ou
    // bouton pour basculer), RELÂCHER déclenche le coup. Le serveur borne :
    // au-delà de 55 dégâts, 1,4 s minimum entre deux touches.
    fire: 1.5, mag: 5, reload: 2.3, range: 420, dmg: 100, sniper: true,
  },
  // --- Arsenal de l'arène (classes) ---------------------------------------
  mp5: { nom: 'MP5', emoji: '🔫', fire: 0.075, mag: 30, reload: 1.4, range: 60, dmg: 22 },        // mitraillette : cadence, courte portée
  m16: { nom: 'M16', emoji: '🔫', fire: 0.115, mag: 30, reload: 1.45, range: 150, dmg: 28 },       // précis, posé
  m4: { nom: 'M4', emoji: '🔫', fire: 0.085, mag: 30, reload: 1.3, range: 110, dmg: 25 },         // polyvalent
  famas: { nom: 'FAMAS', emoji: '🔫', fire: 0.065, mag: 25, reload: 1.45, range: 100, dmg: 21 },   // le clairon : très rapide, petit chargeur
  // Kar98k : plus vif que le gros fusil de précision. DEUX balles au corps,
  // UNE à la tête (`headKill`). Sans lunette : les 5 cartouches d'un coup
  // (lame-chargeur). Avec lunette ×2,5 / ×6 (`kar98ks`) : la lunette barre la
  // culasse, on recharge BALLE PAR BALLE (`roundReload` s par cartouche).
  kar98k: { nom: 'Kar98k', emoji: '🎯', fire: 0.95, mag: 5, reload: 1.65, range: 300, dmg: 55, headKill: true },
  kar98ks: { nom: 'Kar98k à lunette', emoji: '🔭', fire: 0.95, mag: 5, reload: 0.5, roundReload: 0.5, range: 380, dmg: 55,
    headKill: true, sniper: true, scope: [2.5, 6] },
  // PISTOLET DE DÉPART (pistolet.js) : un coup par pression ; chargeur long, tir automatique et silencieux s'achètent
  // PISTIL-POP (31/12/2026) : le pistolet de blague gagné dans la forêt (pistilPop.js, world/pistil.js) — il fait des fleurs, jamais de mal
  pistil: { nom: 'Pistil-Pop', emoji: '🌸', fire: 0.34, mag: 1, reload: 1, range: 45, dmg: 0, semi: true, fleur: true },
  pistolet: { nom: 'Pistolet', emoji: '🔫', fire: 0.13, mag: 17, magPlus: 33 / 17, reload: 1.15, range: 70, dmg: 24, semi: true },
  epee: { nom: 'Épée', emoji: '🗡️', fire: 0.5, mag: 0, reload: 0, range: 4.9, dmg: 55, melee: true },
  dagues: { nom: 'Doubles dagues', emoji: '🔪🔪', fire: 0.2, mag: 0, reload: 0, range: 3.7, dmg: 30, melee: true, dual: true },
  // Lance et bouclier : longue allonge ; tenu en main, le bouclier réduit
  // les balles reçues DE FACE (décidé par le serveur, voir ws.js)
  lance: { nom: 'Lance et bouclier', emoji: '🛡️', fire: 0.7, mag: 0, reload: 0, range: 6.3, dmg: 50, melee: true, shield: true },
};

// MANIEMENT, par arme : `spread` = dispersion de base (demi-angle, unités
// d'écran), `kick` = recul de la visée par coup (rad), `ads` = zoom de la
// visée à l'épaule (clic droit / bouton VISER ; absent = pas de visée).
// La dispersion grossit en rafale (échauffement), en courant, en l'air ;
// elle se resserre accroupi et à l'épaule. Le premier coup, posé, part droit.
const HANDLING = {
  // MANIEMENT « MW » (30/11/2026) — en plus de spread / kick / ads :
  //  adsT  = temps de mise à l'épaule (s)        so  = sortie de course → tir (s)
  //  mob   = vitesse de déplacement arme en main  rh  = part latérale du recul
  //  drift = côté vers lequel l'arme tire (−1 gauche … 1 droite), APPRENABLE
  //  fall  = [début, fin, plancher] de la perte de dégâts avec la distance (m)
  ak: { spread: 0.012, kick: 0.0115, ads: 1.35, adsT: 0.27, so: 0.2, mob: 0.95, rh: 0.55, drift: 0.28, fall: [30, 70, 0.75] },
  pompe: { spread: 0.0, kick: 0.05, ads: 1.2, adsT: 0.25, so: 0.2, mob: 0.97, rh: 0.3, drift: 0, fall: [8, 24, 0.35] },
  minigun: { spread: 0.024, kick: 0.0055, so: 0.3, mob: 0.82, rh: 0.8, drift: 0 },
  bazooka: { spread: 0.0, kick: 0.06, ads: 1.3, adsT: 0.35, so: 0.3, mob: 0.85 },
  akimbo: { spread: 0.022, kick: 0.006, so: 0.1, mob: 1.04, rh: 0.9, drift: 0, fall: [12, 35, 0.6] },
  sniper: { spread: 0.0, kick: 0.07, so: 0.3, mob: 0.88 },
  pistil: { spread: 0.012, kick: 0.01, ads: 1.12, adsT: 0.15, so: 0.09, mob: 1.05, rh: 0.3, drift: 0.05, fall: [45, 46, 1] },
  pistolet: { spread: 0.009, kick: 0.013, ads: 1.25, adsT: 0.15, so: 0.09, mob: 1.05, rh: 0.4, drift: 0.05, fall: [16, 45, 0.55] },
  mp5: { spread: 0.016, kick: 0.0062, ads: 1.25, adsT: 0.19, so: 0.11, mob: 1.05, rh: 0.7, drift: -0.18, fall: [14, 38, 0.6] },
  m16: { spread: 0.007, kick: 0.0105, ads: 1.5, adsT: 0.28, so: 0.2, mob: 0.95, rh: 0.3, drift: 0.1, fall: [45, 100, 0.8] },
  m4: { spread: 0.01, kick: 0.0085, ads: 1.4, adsT: 0.24, so: 0.17, mob: 0.98, rh: 0.4, drift: -0.22, fall: [32, 75, 0.72] },
  famas: { spread: 0.013, kick: 0.0078, ads: 1.35, adsT: 0.23, so: 0.16, mob: 1.0, rh: 0.6, drift: 0.2, fall: [28, 65, 0.7] },
  kar98k: { spread: 0.0, kick: 0.06, ads: 1.9, adsT: 0.3, so: 0.24, mob: 0.94 },
  kar98ks: { spread: 0.0, kick: 0.06, so: 0.26, mob: 0.92 },
};

// LIGNE DE MIRE par arme : [u, v] de la hausse puis [u, v] du guidon, relevés
// sur les modèles (u le long du canon, v la hauteur — voir weaponModels*.js).
// La visée à l'épaule amène cette ligne dans l'axe de l'œil.
// 5e valeur : distance RÉELLE de l'œil à la hausse (joue posée sur la crosse).
// La ligne passe 2 mm au-dessus de la pointe du guidon (il affleure sous le
// point visé sans le cacher) et par le haut du cran / le centre de l'œilleton.
const VISEE_FICHIER = { ak: [0.287, 0.0575, 0.7236, 0.0608, 0.36] }; // organes de visée du modèle en fichier (armesGlb.js)
export const SIGHTS = {
  // (œil à 42 cm de la hausse : joue sur la crosse, DERRIÈRE le couvercle de
  // culasse — à 30 cm il le surplombait de 1,5 cm et n'en voyait qu'une plaque)
  ak: [0.3635, 0.064, 0.6, 0.070, 0.42],
  m16: [0.07, 0.091, 0.682, 0.091, 0.09],
  m4: [0.09, 0.073, 0.2, 0.073, 0.22],     // axe du point rouge
  mp5: [0.045, 0.072, 0.5, 0.072, 0.11],
  pistolet: [0.207, 0.0545, 0.385, 0.0545, 0.44],
  famas: [-0.04, 0.118, 0.31, 0.118, 0.15],
  kar98k: [0.261, 0.048, 0.75, 0.032, 0.30],
};
// En visée, l'arme (et les mains, enfants du porte-arme) est AGRANDIE de
// ADS_SCALE autour de l'œil : l'image est celle d'une arme à taille réelle,
// joue sur la crosse, mais rien ne passe sous le plan proche de la caméra
// (0,1 m) — sans ça la hausse devait rester à 70 cm de l'œil.
const ADS_SCALE = 2;

// Prises en main, par arme (repère du porte-arme, voir weaponModels.js) :
// main DROITE sur la poignée pistolet, index vers la détente (paume contre
// le flanc droit de la poignée : roulis ≈ −π/2) ; main GAUCHE sous le
// garde-main / la pompe, DEVANT la droite, paume vers le haut (roulis ≈ π).
// pos = point visé par le poing, rot = orientation du bras (voir arms.js).
// `tient` (arms.js) : la main se referme sur la poignée elle-même, `pos` est
// alors un point de l'AXE de la poignée ; `ref` = repère du trajet de la main
// gauche au rechargement par cartouches. Contrôle : tools/banc-mains.mjs.
// `fut` : hauteur du dessous du garde-main — la main gauche le porte dans la paume, doigts en travers (arms.js)
// Main libre d'une arme à une main : poing FERMÉ en garde, porté par la caméra (il ne suit pas les coups), l'avant-bras
// vient de l'épaule gauche. Sans `tient`, la main gardait la pose d'un garde-main et pendait en crochet dans le vide.
const GARDE = { pos: [-0.23, -0.24, -0.45], rot: [0.55, -0.25, 1.4], cam: true, tient: { axe: [0.9, 0.35, 0.12], dos: [-0.3, 0.5, 0.8], pose: 'manche:0.012:0', doigts: 'fist' } };
export const GRIPS = {
  ak: {
    r: { pos: [0, -0.083, -0.064], rot: [0.62, 0.42, -1.5], tient: { axe: [0, 0.95, -0.36], dos: [0.8, 0, 0.6], pose: 'poignee' } },
    l: { pos: [0, -0.085, -0.46], rot: [0.2, -0.3, 3.1], fut: -0.029 },
  },
  pompe: {
    r: { ref: [0.026, -0.072, -0.015], pos: [0, -0.058, 0.02], rot: [0.75, 0.62, -1.5], tient: { axe: [0, 0.95, -0.3], dos: [1, 0, 0.12], pose: 'poignee' } },
    l: { pos: [0, -0.09, -0.42], rot: [0.2, -0.3, 3.1], fut: -0.051 },
  },
  sniper: {
    r: { ref: [0.034, -0.1, -0.07], pos: [0, -0.088, -0.059], rot: [0.62, 0.42, -1.5], tient: { axe: [0, 0.95, -0.36], dos: [0.8, 0, 0.6], pose: 'poignee' } },
    l: { pos: [0, -0.075, -0.37], rot: [0.2, -0.3, 3.1], fut: -0.034 },
  },
  // Minigun : poing droit sur le bloc arrière, main gauche sous les canons
  // (sur la poignée de transport, l'avant-bras barrait tout l'écran)
  minigun: {
    r: { pos: [0.06, -0.04, 0.0], rot: [0.6, 0.3, -1.5] },
    l: { pos: [0, -0.1, -0.3], rot: [0.2, -0.3, 3.1], fut: -0.045 },
  },
  // Bazooka : deux poignées verticales sous le tube (gauche = l'avant)
  bazooka: {
    r: { pos: [0.02, -0.022, -0.086], rot: [0.62, 0.42, -1.5], tient: { axe: [0, 0.99, -0.12], dos: [0.8, 0, 0.6], pose: 'poignee' } },
    l: { long: true, pos: [0.02, -0.012, -0.43], rot: [0.78, -0.67, 1.5], tient: { axe: [0, 1, -0.06], dos: [-0.8, 0, -0.6], pose: 'manche:0.019:0' } },
  },
  // Manches (marteau, bâton) : tenus d'UNE main, poing fermé sur la poignée
  // gainée, arme dressée devant l'épaule (repos dans melee.js) ; la gauche en
  // garde, comme à l'épée
  marteau: {
    r: { pos: [-0.05, 0, -0.13], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, -1], dos: [1, -0.25, 0], pose: 'manche:0.0185:0.3' } },
    l: GARDE,
  },
  baton: {
    r: { pos: [0, -0.03, -0.05], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, -1], dos: [1, -0.25, 0], pose: 'manche:0.0185:0.3' } },
    l: GARDE,
  },
  // Couteau : poing droit sur le manche, main gauche en garde devant
  // Armes à une main : la gauche reste en GARDE sur la caméra (`cam`,
  // repère caméra) — elle ne suit pas les coups. `on` = pivot de la lame
  // (melee.js) : seule la main qui frappe bouge.
  couteau: {
    r: { pos: [0, -0.027, -0.03], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, -1], sabre: true, dos: [1, 0.3, 0], pose: 'manche:0.0165:0.8' } },
    l: GARDE,
  },
  papillon: {
    r: { pos: [0, 0, -0.012], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, -1], sabre: true, dos: [1, 0.3, 0], pose: 'manche:0.0145:0.8' } },
    l: GARDE,
  },
  // lame vers le petit doigt : le pouce regarde le joueur, l'index est dans l'anneau
  karambit: {
    r: { pos: [0, 0.002, 0.017], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, 1], fixe: true, dos: [1, -0.2, 0.12], pose: 'manche:0.0135:0' } },
    l: GARDE,
  },
  dagues: {
    r: { pos: [0.159, -0.024, -0.149], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0.12, 0.34, -0.933], sabre: true, dos: [1, 0.15, -0.07], pose: 'manche:0.0135:0.8' } },
    l: { pos: [-0.159, -0.024, -0.149], rot: [0.5, -0.3, 1.5], on: 'L', tient: { axe: [-0.12, 0.34, -0.933], sabre: true, dos: [-1, 0.15, -0.07], pose: 'manche:0.0135:0.8' } },
  },
  epee: {
    r: { pos: [0, 0.008, -0.013], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0.523, -0.853], sabre: true, dos: [1, 0.1, 0], pose: 'manche:0.021:0.8' } },
    l: GARDE,
  },
  lance: {
    r: { pos: [0.1, 0.02, -0.05], rot: [0.5, 0.3, -1.5], on: 'R', tient: { axe: [0, 0, -1], sabre: true, dos: [1, 0.92, 0.12], pose: 'manche:0.0145:0.9' } },
    l: { pos: [-0.385, -0.25, -0.325], rot: [0.9, -0.3, 0], tient: { axe: [0.94, 0, -0.34], dos: [0.3, 0.45, 0.84], pose: 'manche:0.014:0' } }, // le poing dans l'énarme, derrière le bouclier
  },
  // Akimbo : chaque main sur SON pistolet
  akimbo: {
    // (retour de Polo : mains à plat sur les pistolets, au lieu d'en serrer la poignée)
    r: { pos: [0.16, -0.055, -0.219], rot: [0.34, 0.12, -1.5], tient: { axe: [0, 0.98, -0.16], dos: [0.94, 0, 0.34], pose: 'poignee' } },
    l: { pos: [-0.16, -0.055, -0.219], rot: [0.34, -0.12, 1.5], tient: { axe: [0, 0.98, -0.16], dos: [-0.94, 0, 0.34], pose: 'poignee' } },
  },
};

// PISTOLET, tenu à deux mains : la gauche enveloppe la droite, un peu plus bas et devant
GRIPS.pistolet = {
  r: { pos: [0, -0.052, -0.217], rot: [0.34, 0.12, -1.5], tient: { axe: [0, 0.98, -0.2], dos: [0.94, 0, 0.34], pose: 'poignee' } },
  l: { pos: [-0.012, -0.068, -0.238], rot: [0.5, -0.5, 1.5], tient: { axe: [0, 0.98, -0.2], dos: [-0.8, 0, -0.6], pose: 'manche:0.026:0' } },
};

GRIPS.pistil = GRIPS.pistolet; // (même poignée, même tenue à deux mains)

// Mapping id ↔ petit entier pour la synchro réseau (voir netState() dans
// main.js et remotes.js) : indice+1, 0 réservé à « pas d'arme en main ».
// Ordre figé — ne jamais réordonner (casserait la compat avec les clients
// déjà connectés), n'ajouter qu'à la fin.
// Gestes à part (arms.js) : cartouche poussée par le dessus, roquette enfilée.
// Tous les autres rechargements sont dans recharges.js.
const RELOAD_KIND = { kar98ks: 'top', bazooka: 'roquette' };

export const WEAPON_IDS = ['ak', 'marteau', 'pompe', 'minigun', 'bazooka', 'akimbo', 'baton', 'sniper', 'couteau',
  'mp5', 'm16', 'm4', 'famas', 'kar98k', 'epee', 'dagues', 'lance', 'kar98ks', 'papillon', 'karambit', 'pistolet', 'pistil'];
// PRISES DE L'ARSENAL DE L'ARÈNE, relevées sur chaque modèle (weaponModels2.js) :
// main droite au milieu de la poignée pistolet (paume contre le flanc droit),
// main gauche SOUS le garde-main — ou sur la poignée avant du M4, sous le
// fût en bois du Kar98k, derrière le bouclier pour la lance.
const R_GRIP = [0.62, 0.42, -1.5], EN_MAIN = { axe: [0, 0.95, -0.36], dos: [0.8, 0, 0.6], pose: 'poignee' },
  L_UNDER = [0.2, -0.3, 3.1], L_VERT = [0.6, -0.3, 1.5];
Object.assign(GRIPS, {
  m16: { r: { pos: [0, -0.080, -0.036], rot: R_GRIP, tient: EN_MAIN }, l: { pos: [0, -0.083, -0.45], rot: L_UNDER, fut: -0.041 } },
  m4: { r: { pos: [0, -0.080, -0.036], rot: R_GRIP, tient: EN_MAIN }, l: { pos: [-0.014, -0.088, -0.39], rot: L_VERT } },
  mp5: { r: { pos: [0, -0.082, -0.048], rot: R_GRIP, tient: EN_MAIN }, l: { pos: [0, -0.089, -0.4], rot: L_UNDER, fut: -0.054 } },
  famas: { r: { pos: [0, -0.095, -0.055], rot: R_GRIP, tient: EN_MAIN }, l: { pos: [0, -0.094, -0.29], rot: L_UNDER, fut: -0.061 } },
  // crosse droite : le poing enserre le col de crosse, poignet moins cassé
  kar98k: { r: { ref: [0.03, -0.062, 0], pos: [0, -0.046, 0.02], rot: [0.75, 0.62, -1.5], tient: { axe: [0, 0.95, -0.3], dos: [1, 0, 0.12], pose: 'poignee' } }, l: { pos: [0, -0.074, -0.3], rot: L_UNDER, fut: -0.068 } },
});
GRIPS.kar98ks = GRIPS.kar98k;

// ARMURIER DE L'ARÈNE (07/12/2026) : accessoires débloqués aux éliminations
// (world/arenaMatch.js), camouflages, atout « mains rapides ».
//  optique : zoom ×1,15 à l'épaule + point rouge holographique (HUD)
//  poignee : −28 % de recul       chargeur : +50 % de balles, rechargement +12 %
//  silencieux : tir discret (pas de point rouge sur le radar adverse), −10 % portée
export const ATTACHMENTS = {
  optique: { nom: 'Optique point rouge', emoji: '🔴' },
  poignee: { nom: 'Poignée avant', emoji: '✊' },
  chargeur: { nom: 'Chargeur grande capacité', emoji: '📦' },
  silencieux: { nom: 'Silencieux', emoji: '🤫' },
};
// armes qui acceptent les accessoires (fusils d'assaut, mitraillette, pompe)
export const GUNSMITH_IDS = ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'kar98k', 'akimbo'];
const SILENCEABLE = new Set(['ak', 'm4', 'm16', 'famas', 'mp5', 'pistolet']);
export const CAMOS = {
  kaki: { nom: 'Kaki Croix-Rousse', color: 0x8f9a6a },
  gnafron: { nom: 'Rouge Gnafron', color: 0xc24a3a },
  neon: { nom: 'Néon Arcade', color: 0x3a4a5a, emissive: 0x18c8e0 },
  or: { nom: 'Gone d’or', color: 0xe6b04a, metal: true, emissive: 0x7a4c00 },
  // (mode zombies) sortie du four de la Mère Brazier — pas au menu
  gratine: { nom: 'Gratiné', color: 0xc8742e, emissive: 0xff5a14, menu: false },
};
let KIT = { perk: null, att: {}, camo: {} };
let ACHATS = {}; // accessoires achetés chez l'armurier (shared/argent.js `accessoires`) : en ville, pas dans l'arène

// REFLET QUI COURT SUR L'OR (07/12/2026) : un éclat chaud balaie l'arme
// de la crosse vers la bouche toutes les ~5 s (terme émissif ajouté au
// shader, en coordonnées du modèle ; l'heure est partagée par toutes les
// armes en or). Le patch d'origine (`gunGraze` de patina) est conservé.
const GOLD_T = { value: 0 };
function goldSheen(mat, orig) {
  const base = orig.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    base?.call(orig, shader, renderer);
    shader.uniforms.uGoldT = GOLD_T;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGoldP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGoldP = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGoldP;\nuniform float uGoldT;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float gs = -vGoldP.z + vGoldP.y * 0.7;          // le long de l'arme, un peu en biais
          float gx = mod(uGoldT * 0.5, 2.6) - 0.55;        // passage, puis pause
          float gb = clamp((gs - gx) / 0.035, -6.0, 6.0);  // (borné : pas de NaN dans le bloom)
          totalEmissiveRadiance += vec3(1.0, 0.8, 0.42) * exp(-gb * gb) * 0.55;
        }`);
  };
  mat.customProgramCacheKey = () => `${orig.customProgramCacheKey?.() ?? ''}|gunGold`;
}

export function createWeapon(camera, scene, shootables, {
  onAmmoChange, onShot, onRocketExplosion, onRocketFired, getGroundY, onWeaponChange, worldHit,
  onScope, onKick, surfaceAt, onBullet, onFleur, onGagDeath, interludeRandom, interludeJam,
}) {
  // Doubles pistolets : le HUD reçoit en plus l'état de CHAQUE arme
  // (4e argument { l, r, rl, rr, mag } — rl / rr = en rechargement)
  const tellAmmo = onAmmoChange;
  onAmmoChange = (a, r, sp) => tellAmmo(a, r, sp, sp?.akimbo ? akimboHud() : null);
  const interlude = createInterlude(interludeView(), () => onGagDeath?.(), interludeRandom, interludeJam, () => bangInFace());
  let waitRelease = false;
  const impacts = createImpacts(scene);
  // Porte-arme : un seul modèle visible à la fois, construits à la demande
  const holder = new THREE.Group();
  holder.visible = false;
  camera.add(holder);
  const models = {};
  const meleeAnim = createMeleeAnimator(camera);
  const jeu = createJeu({ son: (id) => audio.lameJouee?.(id) });
  let jeuK = 0; // l'arme se rapproche du centre le temps d'un tour
  let curId = 'ak';
  let spec = WEAPONS.ak;
  let ownedBackup = null; // l'arsenal du joueur, le temps d'une classe imposée (setLoadout)
  const owned = ['ak', 'pistolet', 'couteau', 'papillon', 'karambit']; // (les trois couteaux sont dans la poche de tout le monde)
  // LA PAIRE (28/12/2026, Polo : « que deux armes en main, mais celles qu'on veut ») : le bouton d'armes et la touche 2
  // n'alternent qu'entre ces deux-là ; en prendre une autre (roue, sac, ramassage) remplace celle qu'on tient.
  const PAIRE = 'lyon_paire';
  const paire = creerPaire((() => { try { return JSON.parse(localStorage.getItem(PAIRE)); } catch { return null; } })());
  let sertis = 0; // pierres des lames (shared/sertissage.js)
  const garderPaire = () => { try { localStorage.setItem(PAIRE, JSON.stringify(paire.ids)); } catch { /* plein */ } };
  function modelFor(id) {
    if (!models[id]) {
      models[id] = pivotize(id, poserPierre(buildWeaponModel(id), id), GRIPS[id]);
      majPierre(models[id], pierreDe(sertis, id));
      holder.add(models[id]);
      models[id].visible = false;
      // le modèle en fichier prend la place de l'arme modelée (armesGlb.js)
      if (aUnModele(id)) setTimeout(() => habillerArme(models[id], id, { apres: () => { rangerGeste(id); dressModel(id); if (curId === id) heatFx.attach(heats(id) ? models[id] : null); } }), 1500);
    }
    return models[id];
  }
  modelFor('ak').visible = true;
  holder.userData.grips = GRIPS.ak; // l'AK de départ n'appelle pas select()

  // Caractéristiques EFFECTIVES de l'arme en main (accessoires, atout)
  let ZPERK = { reload: 1, fire: 1 };
  let ZPAP = new Set(); // armes gratinées (four des zombies)
  const camoKeyOf = (id) => (ZPAP.has(id) ? 'gratine' : KIT.camo?.[id] ?? null);
  const attOf = (id) => ({ ...(GUNSMITH_IDS.includes(id) ? KIT.att?.[id] : null), ...(ownedBackup ? null : ACHATS[id]) });
  function effSpec(id) {
    const base = WEAPONS[id];
    const a = attOf(id);
    const out = { ...base };
    if (a.chargeur && base.mag && !base.melee) {
      const plus = base.magPlus ?? 1.5; // (les tambours sont déjà grands)
      out.mag = Math.round(base.mag * plus);
      if (base.magSide) out.magSide = Math.round(base.magSide * plus);
      out.reload = base.reload * 1.12;
    }
    if (a.silencieux && SILENCEABLE.has(id)) out.range = base.range * 0.9;
    if (a.auto && base.semi) { out.semi = false; out.fire = 0.06; }
    if (KIT.perk === 'mains') {
      out.reload = out.reload * 0.7;
      if (out.roundReload) out.roundReload *= 0.7;
      if (out.chambre) out.chambre *= 0.7;
    }
    // POTS du mode zombies (world/zpots.js) : rechargement, cadence
    if (ZPERK.reload !== 1 && !base.melee) {
      out.reload *= ZPERK.reload;
      if (out.roundReload) out.roundReload *= ZPERK.reload;
      if (out.chambre) out.chambre *= ZPERK.reload;
    }
    if (ZPERK.fire !== 1 && !base.melee && out.fire) out.fire *= ZPERK.fire;
    // gratinée : chargeur ×1,5 (les dégâts doublés sont comptés par le serveur)
    if (ZPAP.has(id) && base.mag && !base.melee) {
      out.mag = Math.round(out.mag * 1.5);
      if (out.magSide) out.magSide = Math.round(out.magSide * 1.5);
    }
    return out;
  }
  const sil = () => Boolean(attOf(curId).silencieux && SILENCEABLE.has(curId));
  // Silencieux (tube mat au bout du canon) et camouflage sur le modèle
  const silGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.17, 14);
  silGeo.rotateX(Math.PI / 2);
  const silMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.55, roughness: 0.55 });
  let silMesh = null;
  function dressModel(id) {
    const m = models[id];
    if (!m) return;
    // silencieux : un seul tube, porté par le porte-arme (même repère que l'éclair)
    if (!silMesh) {
      silMesh = new THREE.Mesh(silGeo, silMat);
      silMesh.position.set(FLASH_HOME.x, FLASH_HOME.y, FLASH_HOME.z - 0.06);
      holder.add(silMesh);
    }
    if (id === curId) { silMesh.visible = sil(); if (sil()) { const mz = muzzleInHolder(); if (mz) silMesh.position.set(mz.x, mz.y, mz.z - 0.07); else silMesh.position.set(FLASH_HOME.x, FLASH_HOME.y, FLASH_HOME.z - 0.06); } }
    if (id === 'pistolet') { // le chargeur long dépasse de la poignée
      const g = m.userData.mag?.group, long = Boolean(attOf(id).chargeur); if (g && long && !m.userData.rallonge) { const x = m.userData.rallonge = rallongeChargeur(); for (const c of [...x.children]) { c.userData.rallonge = true; g.add(c); } m.userData.mag.neuf?.removeFromParent(); m.userData.mag.neuf = null; }
      if (g) for (const c of g.children) if (c.userData.rallonge) c.visible = long;
    }
    const camo = CAMOS[camoKeyOf(id)] ?? null;
    if ((m.userData.camoKey ?? null) === camoKeyOf(id)) return;
    m.userData.camoKey = camoKeyOf(id);
    m.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      o.material = mats.map((mat) => {
        const orig = mat.userData.camoOrig ?? mat;
        if (!camo || orig.transparent || !orig.color || orig.isMeshBasicMaterial || orig.userData.sharp) return orig;
        const c = orig.clone();
        c.userData = { ...orig.userData, camoOrig: orig };
        // la teinte REMPLACE la couleur (bois et acier compris) ; la patine
        // cuite en couleurs de sommets et les textures restent dessous
        c.color.set(camo.color).multiplyScalar(camo.metal ? 1.25 : 1.1);
        if (orig.userData.photo) { c.map = null; if (camo.metal) c.metalnessMap = c.roughnessMap = null; } // (modèle en fichier : bois et acier sont dans la même image)
        if (c.map && !camo.metal) c.color.multiplyScalar(1.3);
        if (camo.metal && c.isMeshStandardMaterial) { c.metalness = 1; c.roughness = Math.min(c.roughness, 0.3); }
        if (camo.metal) goldSheen(c, orig);
        if (camo.emissive && c.emissive) { c.emissive = new THREE.Color(camo.emissive); c.emissiveIntensity = 0.35; }
        return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
  }

  // RECHARGEMENT (recharges.js : une partition par arme). Pièces mobiles du
  // modèle : le chargeur (`userData.mag`), le levier d'armement
  // (`userData.levier`), la pompe. Le chargeur PLEIN est une 2e copie de la même
  // géométrie : on le voit dans la main pendant que le vide est encore en place.
  const RL = { sc: null, t: -1, prec: -1, k: 0, debut: 0 }; // scène en cours, instant (s de la partition)
  const _bg = [0, 0, 0], _pivotNul = [0, 0, 0];
  const rlPose = [0, 0, 0, 0, 0, 0]; // pose de l'arme rendue par la partition
  const REP = { prise: null, roulis: 0, grab: _bg, pivot: _pivotNul, lev: null, course: 0, pompe: 0 };
  // Cartouches et lame-chargeur, montrées dans la main (jamais chez les autres)
  const objets = {};
  function objetMain(id) {
    if (objets[id]) return objets[id];
    const laiton = new THREE.MeshStandardMaterial({ color: 0xc9a043, metalness: 0.9, roughness: 0.35 });
    const g = objets[id] = new THREE.Group();
    const piece = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.noShadow = true; g.add(m); };
    if (id === 'pompe') { // cartouche de chasse : tube rouge, culot de laiton vers l'arrière
      piece(new THREE.CylinderGeometry(0.0115, 0.0115, 0.05, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb32a20, metalness: 0.05, roughness: 0.5 }), 0, 0, -0.008);
      piece(new THREE.CylinderGeometry(0.0122, 0.0122, 0.016, 14).rotateX(Math.PI / 2), laiton, 0, 0, 0.024);
    } else { // lame-chargeur du Kar98k : cinq cartouches sur leur clinquant
      const etui = new THREE.CylinderGeometry(0.0056, 0.006, 0.054, 10).rotateX(-Math.PI / 2);
      const balle = new THREE.ConeGeometry(0.005, 0.024, 10).rotateX(-Math.PI / 2);
      for (let n = 0; n < 5; n++) { piece(etui, laiton, 0, 0.0125 * n, 0); piece(balle, laiton, 0, 0.0125 * n, -0.039); }
      piece(new THREE.BoxGeometry(0.014, 0.066, 0.004), new THREE.MeshStandardMaterial({ color: 0x7d848c, metalness: 0.8, roughness: 0.4 }), 0, 0.025, 0.029);
    }
    g.visible = false;
    holder.add(g);
    return g;
  }
  // l'objet apporté par la main pour cette arme (chargeur plein ou cartouche)
  function neufDe(id) {
    const mag = models[id]?.userData.mag;
    if (!mag) return id === 'pompe' || id === 'kar98k' ? objetMain(id) : null;
    if (!mag.neuf) {
      mag.neuf = new THREE.Group();
      for (const c of mag.group.children) mag.neuf.add(new THREE.Mesh(c.geometry, c.material));
      mag.neuf.visible = false;
      models[id].add(mag.neuf);
    }
    return mag.neuf;
  }
  function poserObjet(o, pivot, v) {
    o.rotation.set(v[3], 0, v[4], 'ZYX'); // (rx puis rz, comme `transforme`)
    transforme([0, 0, 0], pivot, v, _mh);
    o.position.fromArray(_mh);
  }
  // Tout remettre en place (rechargement fini, coupé, arme changée)
  function rangerGeste(id) {
    const m = models[id];
    if (m?.userData.mag?.group && !WEAPONS[id].rocket) { m.userData.mag.group.position.set(0, 0, 0); m.userData.mag.group.rotation.set(0, 0, 0); m.userData.mag.group.visible = true; }
    if (m?.userData.mag?.neuf) m.userData.mag.neuf.visible = false;
    if (m?.userData.levier) m.userData.levier.position.z = 0;
    if (objets[id]) objets[id].visible = false;
    RL.sc = null; RL.t = RL.prec = -1;
    holder.userData.geste = null;
  }
  const _mh = [0, 0, 0];
  const _roq = [0, 0, 0];
  // Les pièces et la main à l'instant RL.t ; rend la pose de l'arme (ou null)
  function jouerGeste() {
    const m = models[curId], sc = RL.sc;
    if (!sc || RL.t < 0) return null;
    const mag = m.userData.mag, lev = m.userData.levier, prise = GRIPS[curId].l;
    REP.prise = prise.pos; REP.roulis = prise.rot[2];
    REP.grab = mag?.group ? (mag.grabA ??= mag.grab.toArray()) : sc.grab ?? _pivotNul;
    REP.pivot = mag?.group ? (mag.pivotA ??= mag.pivot.toArray()) : _pivotNul;
    REP.lev = sc.poignee ?? null; REP.course = sc.course ?? 0; REP.pompe = holder.userData.pompe ?? 0;
    const g = geste(sc, RL.t, REP);
    const o = neufDe(curId);
    if (mag?.group) {
      // le vide saute : une copie part dans le monde
      if (sc.saut && RL.prec < sc.saut.t && RL.t >= sc.saut.t) dropMag(mag.group, sc.saut.v, sc.saut.tour);
      mag.group.visible = !g.parti;
      if (g.vieux && !g.parti && RL.t < sc.saut.t) poserObjet(mag.group, REP.pivot, g.vieux);
      else { mag.group.position.set(0, 0, 0); mag.group.rotation.set(0, 0, 0); }
      if (g.vu && !o.visible) o.children.forEach((c, n) => { c.material = mag.group.children[n].material; }); // (camouflage du moment)
    }
    if (o) { o.visible = g.vu; if (g.vu) poserObjet(o, REP.pivot, g.neuf); }
    if (lev) lev.position.z = REP.course * g.levier;
    // bruits : chacun à son instant (hauteur suivie : atouts qui accélèrent)
    for (const [t, nom, vol = 1, h = 1] of sc.sons ?? []) if (RL.prec < t && RL.t >= t && globalThis.__reloadT == null) audio.geste?.(nom, vol, h * Math.min(1.35, RL.k || 1));
    RL.prec = RL.t;
    holder.userData.geste = g.main;
    return g;
  }
  // Chargeurs vides au sol : ils tombent, rebondissent, restent 6 s
  const droppedMags = []; // { obj, vel, spin, life, rest, flat }
  const MAX_DROPPED = 4;
  function dropMag(grp, v, tour) { // v, tour : vitesse et rotation (repère de l'arme)
    if (droppedMags.length >= MAX_DROPPED) scene.remove(droppedMags.shift().obj);
    holder.updateWorldMatrix(true, true);
    const obj = new THREE.Group();
    for (const c of grp.children) {
      const mm = new THREE.Mesh(c.geometry, c.material);
      mm.userData.noShadow = true;
      obj.add(mm);
    }
    grp.matrixWorld.decompose(obj.position, obj.quaternion, obj.scale);
    obj.scale.divideScalar(holder.scale.x || 1); // (à l'épaule le porte-arme est agrandi : ADS_SCALE)
    scene.add(obj);
    const vel = new THREE.Vector3(...v), force = vel.length();
    vel.transformDirection(holder.matrixWorld).multiplyScalar(force);
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1)));
    droppedMags.push({
      obj, vel, flat, life: 6, rest: false,
      spin: new THREE.Vector3(...tour).multiplyScalar(0.8 + Math.random() * 0.4),
    });
  }
  function updateDroppedMags(dt, groundY) {
    for (let i = droppedMags.length - 1; i >= 0; i--) {
      const d = droppedMags[i];
      d.life -= dt;
      if (d.life <= 0) { scene.remove(d.obj); droppedMags.splice(i, 1); continue; }
      if (d.rest) { d.obj.quaternion.slerp(d.flat, Math.min(1, dt * 10)); continue; }
      d.vel.y -= 17 * dt;
      d.obj.position.addScaledVector(d.vel, dt);
      d.obj.rotation.x += d.spin.x * dt;
      d.obj.rotation.y += d.spin.y * dt;
      d.obj.rotation.z += d.spin.z * dt;
      if (d.obj.position.y < groundY + 0.03 && d.vel.y < 0) {
        d.obj.position.y = groundY + 0.03;
        if (d.vel.y > -1.2) { d.rest = true; continue; } // il se couche sur le flanc
        d.vel.y *= -0.25; d.vel.x *= 0.4; d.vel.z *= 0.4;
        d.spin.multiplyScalar(0.4);
        audio.magDrop?.();
      }
    }
  }

  // FLASH DU TIR AU SOL (07/12/2026) : un disque additif chaud, devant les
  // pieds, le temps d'une image ou deux — le sol « s'éclaire » au coup de
  // feu sans vraie lumière (1 maillage réutilisé)
  const gfMat = new THREE.MeshBasicMaterial({
    map: (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })(),
    color: 0xffb35c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const gf = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gfMat);
  gf.rotation.x = -Math.PI / 2;
  gf.userData.noShadow = true;
  gf.frustumCulled = false;
  gf.visible = false;
  scene.add(gf);
  let gfT = 0;
  const _gfd = new THREE.Vector3();
  function groundFlash(muzzle) {
    if (spec.melee || spec.fleur || sil()) return;
    camera.getWorldDirection(_gfd);
    _gfd.y = 0;
    _gfd.normalize();
    const gy = getGroundY ? getGroundY() : muzzle.y - 1.5;
    if (muzzle.y - gy > 3) return; // (en l'air : rien au sol)
    gf.position.set(muzzle.x + _gfd.x * 1.1, gy + 0.04, muzzle.z + _gfd.z * 1.1);
    gf.scale.setScalar((spec.pellets || spec.sniper || spec.headKill ? 5.2 : 3.8) * (0.85 + Math.random() * 0.3));
    gfT = 0.07;
  }

  // CANON QUI CHAUFFE (barrelHeat.js) : `barrelT` monte à chaque tir,
  // retombe seul ; le bout du canon rougit puis fume quand on lâche
  const heatFx = createBarrelHeat(scene);
  let barrelT = 0;
  const heats = (id) => !WEAPONS[id]?.melee && !WEAPONS[id]?.fleur && !WEAPONS[id]?.akimbo && !WEAPONS[id]?.dual && !WEAPONS[id]?.rocket;
  heatFx.attach(models.ak); // (l'AK de départ n'appelle pas select())

  const raycaster = new THREE.Raycaster();
  raycaster.far = spec.range;

  let ammo = spec.mag;
  let reloading = 0;
  let cooldown = 0;
  let triggerDown = false;
  // Sources des détentes, recombinées à chaque image (voir update) :
  // souris (clic gauche / droit) et « ext » = manette et boutons tactiles.
  //  · arme normale : clic gauche / gâchette droite = tir, clic droit /
  //    gâchette gauche = visée
  //  · double pistolets : chaque main son pistolet — clic GAUCHE / gâchette
  //    gauche = pistolet gauche, clic DROIT / gâchette droite = pistolet droit
  let mouse0 = false, mouse2 = false;
  const ext = { r: false, l: false, ads: false };
  let sniperHeld = false;
  let pompeT = -1, pompeDouille = false, pompeSon = false; // fût du fusil à pompe : secondes depuis le coup, −1 = au repos
  let boltT = 0, swingSide = 1; // verrou du Kar98k en cours, main des dagues
  // INSPECTION (touche I) : l'arme tourne dans les mains — flanc, puis dessus
  const INSPECT = 2.8;
  let inspectT = 0, inspW = 0;
  let recoil = 0;
  let swing = 0; // coup de marteau en cours (1 → 0)
  // INERTIE de l'arme (elle traîne derrière les mouvements de la tête),
  // sortie de l'arme (1 → 0) et tassement à l'atterrissage (1 → 0)
  let swayYaw = 0, swayPitch = 0, lastYaw = null, lastPitch = 0;
  let drawT = 0, landT = 0, wasAir = false;
  let bobTime = 0;

  // Flash de bouche
  // (texture peinte : cœur blanc, langues de feu inégales, halo doux — un
  // carré uni se voyait comme un carré)
  const flashTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.translate(64, 64);
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, 64);
    halo.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    halo.addColorStop(0.5, 'rgba(255, 130, 40, 0.14)');
    halo.addColorStop(1, 'rgba(255, 110, 30, 0)');
    g.fillStyle = halo;
    g.fillRect(-64, -64, 128, 128);
    const LEN = [50, 26, 40, 22, 46, 30, 36]; // langues de longueurs inégales
    for (let i = 0; i < LEN.length; i++) {
      const a = (i / LEN.length) * Math.PI * 2 + 0.3, l = LEN[i];
      const gr = g.createLinearGradient(0, 0, Math.cos(a) * l, Math.sin(a) * l);
      gr.addColorStop(0, 'rgba(255, 244, 200, 1)');
      gr.addColorStop(0.45, 'rgba(255, 196, 96, 0.85)');
      gr.addColorStop(1, 'rgba(255, 120, 30, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(Math.cos(a + 1.57) * 7, Math.sin(a + 1.57) * 7);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.lineTo(Math.cos(a - 1.57) * 7, Math.sin(a - 1.57) * 7);
      g.closePath();
      g.fill();
    }
    const core = g.createRadialGradient(0, 0, 0, 0, 0, 20);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(1, 'rgba(255, 230, 160, 0)');
    g.fillStyle = core;
    g.fillRect(-20, -20, 40, 40);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.3),
    new THREE.MeshBasicMaterial({
      map: flashTex, transparent: true, opacity: 0,
      // (testé en profondeur : le canon et le guidon passent DEVANT l'éclair)
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  flash.renderOrder = 5;
  const FLASH_HOME = new THREE.Vector3(0.02, 0.013, -0.62);
  const _mzh = new THREE.Vector3();
  flash.position.copy(FLASH_HOME);
  holder.add(flash);
  let culT = 0, semiTire = false, semiTenu = 0; // pistolet : culasse, détente à relâcher entre deux balles
  let akimboSide = 1; // double pistolets : dernier canon parti (1 = droit)
  let triggerLeftDown = false; // détente du pistolet GAUCHE (akimbo)
  const akimboAmmo = { 1: 50, '-1': 50 }; // un tambour de 50 sous CHAQUE pistolet
  // CHAQUE pistolet se recharge SEUL (21/12/2026, demande de Polo) : vide,
  // il plonge hors champ, revient plein ~`reload` s plus tard ; l'autre
  // continue de tirer. `akimboRl[côté]` = temps restant, `akimboRlT` = durée.
  const akimboRl = { 1: 0, '-1': 0 };
  const akimboRlT = { 1: 1, '-1': 1 };
  const priseNue = (g) => ({ pos: [...g.pos], axe: [...g.tient.axe], dos: [...g.tient.dos] });
  const AKIMBO_BASE = { r: priseNue(GRIPS.akimbo.r), l: priseNue(GRIPS.akimbo.l) };
  const _aq = new THREE.Quaternion(), _ae = new THREE.Euler(), _av = new THREE.Vector3(), _ac = new THREE.Vector3();
  function refillAkimbo() {
    akimboAmmo[1] = akimboAmmo['-1'] = spec.magSide ?? 0;
    for (const g of Object.values(models.akimbo?.userData.sides ?? {})) if (g.userData.mag) g.userData.mag.group.visible = true;
    akimboRl[1] = akimboRl['-1'] = 0;
  }
  function akimboHud() {
    return { l: akimboAmmo['-1'], r: akimboAmmo[1], rl: akimboRl['-1'] > 0, rr: akimboRl[1] > 0, mag: spec.magSide };
  }
  function akimboReload(side, k = 1) {
    if (akimboRl[side] > 0 || akimboAmmo[side] >= spec.magSide) return false;
    akimboRl[side] = akimboRlT[side] = spec.reload * k;
    // le tambour vide tombe tout de suite ; le plein revient avec le pistolet
    const mag = models.akimbo?.userData.sides[side].userData.mag;
    if (mag?.group.visible) { dropMag(mag.group, [side * 0.2, 0.9, -1.5], [5, 0, side * 3]); mag.group.visible = false; }
    audio.geste?.('sort', 0.7, 0.9);
    return true;
  }
  // Fusil de précision : la mise en joue zoome la caméra et remplace
  // l'arme par la lunette (overlay via onScope).
  // Visée à l'épaule (toutes les armes à `ads`) : 0 → 1 lissé
  let adsDown = false, adsToggle = false, ads = 0, adsLin = 0;
  let adsBas = 0, adsV = 0; // arme descendue de l'œil pendant un rechargement (0 → 1), mise en joue VUE
  // COURSE : l'arme se couche en travers du corps quand on court sans tirer
  // (0 → 1) ; il faut `so` secondes pour la ramener avant de pouvoir tirer
  let sprintT = 0, sinceShot = 9, shotIdx = 0, reloadTotal = 1;
  // SPRINT TACTIQUE (0 → 1) : arme à la verticale dans la main droite ;
  // APPUI (0 → 1) : arme posée sur un rebord ou calée contre un angle de mur
  let tacT = 0, mountT = 0, gunDown = 0, lastZoom = 1;
  let hBack = 0;      // dérive latérale du recul, rendue peu à peu elle aussi
  let punch = 0;      // roulis de caméra à chaque coup (state.viewRoll, lu par controls.js)
  let heat = 0;       // échauffement de la rafale (0..1)
  let kickBack = 0;   // recul vertical cumulé, rendu peu à peu à la visée
  let spreadNow = 0;  // dispersion courante (lue par le réticule)
  const moveState = { moving: false, air: false, crouched: false, sprint: false, tac: false, mount: null };
  let aiming = false;
  let scopeZoom = 6; // ×6 ou ×12
  function setAiming(on) {
    if (aiming === on) return;
    aiming = on;
    holder.visible = state.weaponEquipped && !on;
    camera.zoom = on ? scopeZoom : 1;
    camera.updateProjectionMatrix();
    onScope?.(on ? scopeZoom : null);
  }

  // --- Aide à la visée ---
  // Les cibles vivantes (joueurs distants, PNJ) exposent
  // userData.aimPoint(out) → centre du torse (Vector3) ou null si hors jeu.
  // Deux effets discrets : les balles qui FRÔLENT une cible partent vers
  // elle (aimantation), et la visée ralentit quand le réticule passe dessus
  // (friction, lue par controls.js via state.aimFriction). Plus généreux en
  // tactile, jamais à travers un mur, jamais pour le fusil de précision.
  const AIM_CONE = IS_TOUCH ? 0.09 : 0.05; // demi-angle max (rad)
  const AIM_RADIUS = IS_TOUCH ? 1.1 : 0.75; // rattrapage latéral max (m)
  const _aimP = new THREE.Vector3();
  const _aimDir = new THREE.Vector3();
  const _aimBest = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  function findAimTarget(range, cone = AIM_CONE, radius = AIM_RADIUS) {
    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camFwd);
    let bestAng = Infinity;
    for (const m of shootables) {
      const p = m.userData.aimPoint?.(_aimP);
      if (!p) continue;
      // Point visé = le plus proche du rayon sur l'axe du corps (des genoux
      // au sommet du crâne) : on garde la hauteur choisie par le joueur,
      // un tir à hauteur de tête reste un tir à la tête.
      const t = _aimDir.subVectors(p, _camPos).dot(_camFwd);
      p.y = THREE.MathUtils.clamp(_camPos.y + _camFwd.y * t, p.y - 0.75, p.y + 0.55);
      _aimDir.subVectors(p, _camPos);
      const d = _aimDir.length();
      if (d < 0.4 || d > range) continue;
      _aimDir.divideScalar(d);
      const ang = Math.acos(Math.min(1, _aimDir.dot(_camFwd)));
      if (ang >= bestAng || ang > Math.min(cone, Math.atan2(radius, d))) continue;
      if (worldHit && worldHit(_camPos, _aimDir, d) < d - 0.4) continue; // derrière un mur
      bestAng = ang;
      _aimBest.copy(_aimDir);
    }
    return bestAng < Infinity ? _aimBest : null;
  }
  // Après setFromCamera : si le rayon central ne touche aucune cible avant
  // le premier mur, on le réoriente vers la cible la plus proche du réticule.
  function assistRay(range, cone, radius) {
    const hits = raycaster.intersectObjects(shootables, false);
    const wallD = worldHit
      ? worldHit(raycaster.ray.origin, raycaster.ray.direction, range)
      : Infinity;
    if (hits.length > 0 && hits[0].distance <= Math.min(wallD, range)) return;
    const dir = findAimTarget(range, cone, radius);
    if (dir) raycaster.ray.direction.copy(dir);
  }

  // --- Effets : traceurs et impacts (aussi utilisés pour les tirs des autres) ---
  const tracers = []; // { mesh, dir, remaining }
  const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 0.9);
  const tracerMat = new THREE.MeshBasicMaterial({
    color: 0xffe9a0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const aircraftTracerMat = new THREE.MeshBasicMaterial({
    color: 0xff2020, blending: THREE.AdditiveBlending, depthWrite: false,
  });

  const particles = []; // { mesh, vel, life, maxLife, baseScale }
  const particleGeo = new THREE.SphereGeometry(0.03, 5, 5);
  // Matériaux partagés (pas d'allocation ni de dispose par impact : le fondu
  // se fait par réduction d'échelle, l'additif rend ça invisible)
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sparkMats = [
    new THREE.MeshBasicMaterial({ color: 0xffc964, blending: THREE.AdditiveBlending, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0xff8a3d, blending: THREE.AdditiveBlending, depthWrite: false }),
  ];

  // Roquettes de bazooka en vol
  const rockets = []; // { mesh, dir, remaining, trailTimer, onImpact }
  let rocketBodyGeo = null, rocketNoseGeo = null, rocketFinGeo = null, rocketFlameGeo = null;
  const rocketBodyMat = new THREE.MeshLambertMaterial({ color: 0x7f8b75 });
  const rocketNoseMat = new THREE.MeshLambertMaterial({ color: 0x2f3630 });
  const rocketFireMat = new THREE.MeshBasicMaterial({
    color: 0xffb23e, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const rocketSmokeMat = new THREE.MeshBasicMaterial({
    color: 0x9b9d94, transparent: true, opacity: 0.72, depthWrite: false,
  });

  // Douilles éjectées
  const shells = []; // { mesh, vel, spin, life, bounces }
  const shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8);
  const shellMat = new THREE.MeshLambertMaterial({ color: 0xc9a227 });
  const shellRouge = new THREE.MeshLambertMaterial({ color: 0xa32a22 }); // cartouche de chasse
  // FENÊTRE D'ÉJECTION [x, y, z] et taille de la douille, par arme (repère du
  // porte-arme). Double pistolets : la culasse du pistolet qui vient de tirer.
  const EJECTION = { ak: [[0.02, 0.022, -0.24], 1], akimbo: [[0.018, 0.034, -0.27], 0.55], pompe: [[0.028, 0.014, -0.1], 1.25], mp5: [[0.03, 0, -0.2], 0.6], pistolet: [[0.018, 0.042, -0.265], 0.55] };
  const _ej = new THREE.Vector3(), _ejv = new THREE.Vector3();

  function spawnShell() {
    if (shells.length >= MAX_SHELLS) {
      const old = shells.shift();
      scene.remove(old.mesh);
    }
    const [at, taille] = EJECTION[curId] ?? [[0.05, -0.01, -0.2], 1];
    const vraie = spec.pellets ? null : balle(), mesh = vraie ? new THREE.Mesh(vraie.douille.geo, vraie.douille.mat) : new THREE.Mesh(shellGeo, spec.pellets ? shellRouge : shellMat); // (la douille de Polo)
    mesh.scale.setScalar(taille);
    _ej.fromArray(at);
    if (spec.akimbo) _ej.x += 0.16 * akimboSide;
    holder.updateWorldMatrix(true, false);
    holder.localToWorld(_ej);
    // l'arme est dessinée écrasée de k en x, y (fov.js) : la douille part de
    // là où l'on VOIT la culasse
    const k = viewmodelK() || 1;
    camera.worldToLocal(_ej); _ej.x *= k; _ej.y *= k; camera.localToWorld(_ej);
    mesh.position.copy(_ej);
    // toujours vers la droite de l'arme et vers le haut, comme de vraies douilles
    const vel = _ejv.set(1, 0, 0).applyQuaternion(camera.quaternion).clone()
      .multiplyScalar(1.3 + Math.random() * 0.7);
    vel.y += 1.9 + Math.random() * 0.7;
    vel.x += (Math.random() - 0.5) * 0.4;
    vel.z += (Math.random() - 0.5) * 0.4;
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    scene.add(mesh);
    shells.push({
      mesh, vel,
      spin: new THREE.Vector3(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7),
      life: 2.4,
      bounces: 0,
    });
  }

  function spawnTracer(a, b, aircraft = false) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const dist = dir.length();
    if (dist < 0.5) return;
    dir.normalize();
    const mesh = new THREE.Mesh(tracerGeo, aircraft ? aircraftTracerMat : tracerMat);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    scene.add(mesh);
    tracers.push({ mesh, dir, remaining: dist });
  }

  // Impact : étincelles, poussière et trou de balle (render/impacts.js).
  // `surfaceAt` (main.js) dit sur quoi la balle a tapé : normale du mur ou
  // du sol, tôle ou pierre ; rien = en l'air ou sur un personnage.
  function spawnImpact(point) {
    const p = Array.isArray(point) ? new THREE.Vector3(...point) : point;
    const surf = surfaceAt?.(p) ?? null;
    impacts.spawn(p, surf?.normal ?? null, surf?.kind);
  }

  // Explosion de roquette : gros noyau + large gerbe (mêmes matériaux partagés)
  function spawnExplosion(point) {
    const p = Array.isArray(point) ? new THREE.Vector3(...point) : point;
    const core = new THREE.Mesh(particleGeo, coreMat);
    core.position.copy(p);
    core.scale.setScalar(14);
    scene.add(core);
    particles.push({ mesh: core, vel: new THREE.Vector3(), life: 0.28, maxLife: 0.28, baseScale: 14 });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(particleGeo, sparkMats[i % 2]);
      m.position.copy(p);
      m.scale.setScalar(3);
      scene.add(m);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        Math.random() * 9 + 2,
        (Math.random() - 0.5) * 14
      );
      const life = 0.4 + Math.random() * 0.3;
      particles.push({ mesh: m, vel, life, maxLife: life, baseScale: 3 });
    }
    audio.explosion();
    navigator.vibrate?.(60);
  }

  function detonateRocket(point, onImpact) {
    onImpact?.();
    spawnExplosion(point);
    onRocketExplosion?.(point.clone?.() ?? point);
  }

  function fireRocket(from, to, onImpact = null) {
    if (!rocketBodyGeo) {
      rocketBodyGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.36, 8);
      rocketBodyGeo.rotateX(Math.PI / 2);
      rocketNoseGeo = new THREE.ConeGeometry(0.072, 0.19, 8);
      rocketNoseGeo.rotateX(-Math.PI / 2); // pointe vers -z
      rocketFinGeo = new THREE.ConeGeometry(0.14, 0.22, 4);
      rocketFinGeo.rotateX(Math.PI / 2);
      rocketFlameGeo = new THREE.SphereGeometry(0.055, 6, 4);
    }
    const dir = to.clone().sub(from);
    const dist = dir.length();
    if (dist < 1) { detonateRocket(to, onImpact); return; }
    dir.normalize();
    if (rockets.length >= MAX_ROCKETS) {
      const old = rockets.shift();
      scene.remove(old.mesh);
    }
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(rocketBodyGeo, rocketBodyMat);
    body.position.z = -0.015;
    mesh.add(body);
    const nose = new THREE.Mesh(rocketNoseGeo, rocketNoseMat);
    nose.position.z = -0.285;
    mesh.add(nose);
    const fins = new THREE.Mesh(rocketFinGeo, rocketNoseMat);
    fins.position.z = 0.19;
    mesh.add(fins);
    const flame = new THREE.Mesh(rocketFlameGeo, rocketFireMat);
    flame.position.z = 0.25;
    flame.scale.set(0.8, 0.8, 1.8);
    mesh.add(flame);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    scene.add(mesh);
    rockets.push({ mesh, dir, remaining: dist, trailTimer: 0, onImpact });
  }

  // --- Entrées ---
  window.addEventListener('mousedown', (e) => {
    if (IS_TOUCH) return;
    if (e.button === 0) mouse0 = true;
    if (e.button === 2) mouse2 = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (IS_TOUCH) return;
    if (e.button === 0) mouse0 = false;
    if (e.button === 2) mouse2 = false;
  });
  window.addEventListener('contextmenu', (e) => {
    if (spec.akimbo && state.weaponEquipped && state.pointerLocked) e.preventDefault();
  });
  window.addEventListener('keydown', (e) => {
    if (state.overlayOpen) return;
    // 1 / 2 : arme 1 / arme 2 dans l'arène (classe imposée) ; en ville,
    // sortir-ranger et arme suivante (inventaire ramassé). Molette : main.js
    if (e.code === 'Digit1') {
      if (ownedBackup && owned.length) { if (!state.weaponEquipped) toggle(true); select(owned[0]); } else toggle();
    }
    if (e.code === 'Digit2') {
      if (ownedBackup && owned.length > 1) {
        if (!state.weaponEquipped) toggle(true);
        select(curId === owned[1] ? owned[0] : owned[1]);
      } else if (!e.repeat) tenue2 = setTimeout(() => { tenue2 = 0; state.roueArmes?.ouvrir(); }, 260);
    }
    if (e.code === 'KeyR') reload();
    if (e.code === 'KeyI') inspecter();
  });
  // (la touche 2 agit au relâcher : maintenue, elle ouvre la roue des armes — ui/roueArmes.js)
  let tenue2 = 0;
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Digit2') return;
    if (tenue2) { clearTimeout(tenue2); tenue2 = 0; if (!state.overlayOpen) cycle(); } else state.roueArmes?.relacher();
  });
  // INSPECTER l'arme en main (touche I, ou la roue des armes relâchée en son centre) ; un couteau, on en joue
  function inspecter() {
    if (!state.weaponEquipped || reloading > 0 || aiming || interlude.blocked) return false;
    if (JOUABLES.has(curId)) { if (!jeu.actif) jeu.tirer(); return true; }
    inspectT = INSPECT; adsToggle = false; return true;
  }
  // Molette : arme suivante / précédente (main.js décide quand la molette
  // sert à autre chose : bombe de peinture, photo, construction, lunette)
  let wheelAt = 0;
  function wheelSwitch(dir) {
    const now = performance.now();
    if (now - wheelAt < 170 || owned.length < 2) return false; // (pavés tactiles : rafales d'événements)
    wheelAt = now;
    if (!state.weaponEquipped) { toggle(true); return true; }
    const l = permises(), j = l.indexOf(curId);
    select(l[(j + (dir > 0 ? 1 : l.length - 1)) % l.length], !state.trajetCalme);
    return true;
  }

  function cancelReload() {
    interlude.cancel();
    if (reloading > 0) {
      reloading = 0;
      rangerGeste(curId);
      onAmmoChange(ammo, false, spec);
    }
  }

  function reload() {
    if (interlude.blocked) return;
    if (spec.akimbo) {
      // touche Recharger : chaque pistolet entamé repart (le plus vide d'abord
      // si les deux le sont : l'autre suit 0,35 s après, jamais désarmé d'un coup)
      if (!state.weaponEquipped) return;
      const a = akimboAmmo[1] <= akimboAmmo['-1'] ? 1 : -1;
      const one = akimboReload(a, akimboAmmo[a] > 0 ? 0.8 : 1);
      if (akimboReload(-a, akimboAmmo[-a] > 0 ? 0.8 : 1) && one) { akimboRl[-a] += 0.35; akimboRlT[-a] += 0.35; }
      onAmmoChange(ammo, false, spec);
      return;
    }
    if (state.weaponEquipped && !spec.melee && reloading <= 0 && ammo < spec.mag) {
      // balle par balle : la durée dépend de ce qui manque
      // RECHARGEMENT TACTIQUE : chargeur pas encore vide (une balle reste
      // chambrée, pas de culasse à ramener) → 20 % plus court qu'à sec
      lancer();
      onAmmoChange(ammo, true, spec);
    }
  }
  // Début d'un rechargement : partition selon l'arme et selon qu'elle est vide
  let detenteLachee = false; // cartouche par cartouche : il faut un NOUVEL appui pour couper
  function lancer() {
    const vide = ammo <= 0, R = RECHARGES[curId];
    if (spec.roundReload) {
      reloading = spec.roundReload * (spec.mag - ammo) + (vide ? spec.chambre ?? 0 : 0);
      // (la pompe finit d'abord sa course si l'on recharge juste après un coup)
      if (pompeT >= 0) reloading += Math.max(0, POMPE.attente + POMPE.duree - pompeT);
      RL.debut = ammo;
    } else {
      RL.sc = R ? (vide ? R.vide : R.entame ?? R.vide) : null;
      reloading = spec.reload * (vide ? 1 : RL.sc ? RL.sc.duree / R.vide.duree : 0.8);
      if (!RL.sc) (spec.rocket ? audio.rechargeRoquette : audio.reload)(reloading);
    }
    RL.prec = -1;
    detenteLachee = false;
    reloadTotal = reloading; geRl++;
    interlude.start(curId);
  }

  // TRAJETS CALMES (train, télécabine : `state.trajetCalme`, main.js) : assis, on ne sort que ses couteaux
  const permises = () => (state.trajetCalme ? owned.filter((id) => JOUABLES.has(id)) : [...owned]);
  function toggle(force) {
    setAiming(false); // ranger/sortir l'arme désarme toujours la lunette
    const was = state.weaponEquipped;
    if (!was && state.driving) return; // au volant, au guidon, aux commandes : l'arme reste rangée (elle flottait devant la voiture)
    if (!was && (force ?? true) && state.trajetCalme && !JOUABLES.has(curId)) {
      const l = permises(), id = paire.ids.find((x) => l.includes(x)) ?? l[0]; if (!id) return;
      select(id, false); return;
    }
    state.weaponEquipped = force ?? !state.weaponEquipped;
    holder.visible = state.weaponEquipped;
    interlude.pause(!holder.visible);
    if (state.weaponEquipped && !was) drawT = 1; // l'arme remonte du bas de l'écran
    onAmmoChange(ammo, reloading > 0, spec);
  }

  // Équipe une arme possédée (ramassée : voir give)
  function select(id, garder = true) { // garder = false : la paire ne change pas
    if (!WEAPONS[id] || id === curId) return;
    if (!ownedBackup && garder) { paire.prendre(id); garderPaire(); }
    setAiming(false);
    interlude.hide();
    rangerGeste(curId); // rechargement interrompu : tout reprend sa place
    if (models[curId]?.userData.pompe) models[curId].userData.pompe.position.z = 0;
    pompeT = -1; pompeDouille = false; holder.userData.pompe = 0;
    modelFor(curId).visible = false;
    curId = id;
    spec = effSpec(id);
    modelFor(id).visible = true;
    dressModel(id);
    ammo = spec.mag;
    scopeZoom = (spec.scope ?? [6, 12])[0];
    refillAkimbo();
    reloading = 0;
    cooldown = 0;
    placeFlash();
    // Akimbo : chaque main sur SON pistolet (arms.js lit ces prises à la
    // place de ses prises fusil par défaut).
    holder.userData.grips = GRIPS[id] ?? null;
    holder.userData.pivots = models[id].userData.pivots ?? null; // lames (melee.js)
    holder.userData.reloadKind = RELOAD_KIND[id] ?? null; // geste de la main gauche (arms.js)
    barrelT *= 0.3; // (l'arme qu'on sort est plus froide)
    heatFx.attach(heats(id) ? models[id] : null);
    toggle(true);
    drawT = 1; // changement d'arme : la nouvelle sort du bas de l'écran
    cooldown = Math.max(cooldown, 0.22);
    if (!muet) onWeaponChange?.(spec);
    if (id === 'papillon') jeu.start('ouvre', id); // il s'ouvre d'un coup de poignet
  }

  // L'autre arme de la paire (en arène : la suivante de la classe imposée)
  function autre() {
    if (state.trajetCalme) { const l = permises(); return l.length > 1 ? l[(l.indexOf(curId) + 1) % l.length] : null; }
    if (ownedBackup) return owned.length > 1 ? owned[(owned.indexOf(curId) + 1) % owned.length] : null;
    return paire.autre(curId, owned);
  }
  function cycle() {
    if (!state.weaponEquipped) { toggle(true); return; }
    const n = autre();
    if (n) select(n, !state.trajetCalme);
  }

  // Ramassage d'une arme sur la map : ajoutée à l'inventaire et équipée
  function give(id, { equip = true } = {}) {
    if (!WEAPONS[id]) return;
    if (!owned.includes(id)) owned.push(id);
    if (!equip) return;
    if (id === curId) { ammo = spec.mag; refillAkimbo(); onAmmoChange(ammo, reloading > 0, spec); return; }
    select(id);
  }

  // ARSENAL IMPOSÉ (modes « snipers » / « couteaux » de l'arène) : la liste
  // remplace l'inventaire le temps de la manche, null le rend tel quel.
  function setLoadout(ids) {
    if (ids?.length) {
      if (!ownedBackup) ownedBackup = { owned: [...owned], cur: curId };
      owned.length = 0;
      owned.push(...ids.filter((id) => WEAPONS[id]));
      select(owned[0]);
    } else if (ownedBackup) {
      owned.length = 0;
      owned.push(...ownedBackup.owned);
      const back = owned.includes(ownedBackup.cur) ? ownedBackup.cur : owned[0];
      ownedBackup = null;
      select(back);
    }
  }

  /** au démarrage, l'inventaire rendu : la première arme de la paire est prête, mais rangée */
  function restaurer() {
    const id = paire.ids.find((x) => owned.includes(x)); if (!id || id === curId || state.weaponEquipped || ownedBackup) return;
    muet = true; select(id); muet = false; toggle(false);
  }
  let muet = false;
  /** l'arme passe dans d'autres mains (le coutelier) : elle quitte l'arsenal jusqu'à `rendre` */
  let confiee = null;
  function confier(id) {
    if (confiee || ownedBackup || !owned.includes(id) || owned.length < 2) return false;
    const rang = owned.indexOf(id); owned.splice(rang, 1); confiee = { id, rang };
    if (curId === id) { muet = true; select(owned.find((x) => paire.ids.includes(x)) ?? owned[0], false); muet = false; }
    toggle(false);
    return true;
  }
  function rendre({ enMain = true } = {}) {
    if (!confiee) return null;
    const { id, rang } = confiee, L = ownedBackup ? ownedBackup.owned : owned; confiee = null; // (parti dans l'arène entre-temps)
    if (!L.includes(id)) L.splice(Math.min(rang, L.length), 0, id);
    if (enMain && !ownedBackup) { if (curId === id) toggle(true); else select(id); }
    return id;
  }
  function equip(id) {
    if (!permises().includes(id)) return false;
    if (id === curId) toggle(true);
    else select(id);
    return true;
  }

  function shoot() {
    cooldown = spec.fire;
    recoil = 1;
    // Recul : la visée monte et dévie un peu ; la moitié revient toute seule
    const hd = HANDLING[curId];
    if (hd?.kick && onKick) {
      // RECUL À MOTIF : les 3 premières balles montent fort, puis l'arme
      // se stabilise et part de son côté (`drift`) en serpentant — toujours
      // pareil d'une rafale à l'autre, donc ça se compense à la main. Un
      // quart seulement est tiré au hasard.
      // (arme APPUYÉE : le support encaisse 60 % du recul)
      const k = hd.kick * (1 - 0.35 * ads) * (moveState.crouched ? 0.75 : 1) * (IS_TOUCH ? 0.45 : 1) * (1 - 0.6 * mountT) * (attOf(curId).poignee ? 0.72 : 1);
      const n = shotIdx++;
      const up = k * (n < 3 ? 1.3 : 0.82) * (0.92 + Math.random() * 0.16);
      const rh = hd.rh ?? 0.5;
      const side = k * rh * ((hd.drift ?? 0) * Math.min(1, n / 4) + Math.sin(n * 0.85 + curId.length) * 0.55 + (Math.random() - 0.5) * 0.5);
      onKick(up, side);
      kickBack += up * 0.6;
      hBack += side * 0.6;
      punch = (n % 2 ? 1 : -1) * Math.min(0.012, k * 0.55) * (1 - 0.5 * ads);
    }
    sinceShot = 0;
    navigator.vibrate?.(8); // retour haptique sur mobile
    if (state.rangeSession) state.rangeSession.shots += 1;

    // Double pistolets : le flash (donc le départ du traceur) part du canon
    // dont la détente a parlé — akimboSide est fixé par update().
    // Sinon il est reposé à la bouche à CHAQUE coup (21/12/2026) : posé
    // seulement au changement d'arme, il ne l'était jamais pour l'AK, l'arme
    // de départ — son éclair restait à FLASH_HOME, au-dessus du garde-main.
    if (spec.akimbo) flash.position.set(0.16 * akimboSide, 0.025, -0.47);
    else placeFlash();

    raycaster.far = spec.range;
    const muzzle = new THREE.Vector3();
    flash.getWorldPosition(muzzle);
    groundFlash(muzzle);

    // --- Marteau : un grand coup devant soi, pas de munitions ---
    if (spec.melee) {
      swing = 1;
      swingSide = -swingSide;
      meleeAnim.attack(curId, performance.now() / 1000); // geste varié, une seule main
      if (!audio.swingOf?.(curId)) audio.thud();
      raycaster.setFromCamera({ x: 0, y: 0 }, camera);
      assistRay(spec.range + 0.5, 0.4, 1.3); // un moulinet, ça ratisse large
      const hits = raycaster.intersectObjects(shootables, false);
      const wallD = worldHit
        ? worldHit(raycaster.ray.origin, raycaster.ray.direction, spec.range)
        : Infinity;
      if (hits.length > 0 && hits[0].distance <= wallD) {
        hits[0].object.userData.onHit?.(hits[0]);
        spawnImpact(hits[0].point);
        navigator.vibrate?.(24);
        if (curId === 'epee' || curId === 'dagues' || curId === 'lance') audio.bladeHit?.();
        onKick?.(0.006, (Math.random() - 0.5) * 0.012); // le choc remonte dans le bras
      } else if (wallD <= spec.range) {
        spawnImpact(raycaster.ray.at(wallD, new THREE.Vector3())); // toc, le mur
      }
      return;
    }

    if (spec.akimbo) {
      akimboAmmo[akimboSide] -= 1;
      ammo = akimboAmmo[1] + akimboAmmo['-1'];
      if (akimboAmmo[akimboSide] <= 0) akimboReload(akimboSide);
    } else if (!spec.fleur) { // (la fleur ne se vide jamais)
      ammo -= 1;
    }
    flash.material.opacity = spec.fleur ? 0 : 1;
    flash.rotation.z = Math.random() * Math.PI * 2;
    flash.scale.setScalar((0.75 + Math.random() * 0.5) * (spec.pellets || spec.sniper || spec.headKill ? 1.5 : 1) * (1 - 0.3 * ads) * (sil() ? 0.35 : 1));
    if (spec.rocket) audio.rocket();
    else if (spec.pellets) audio.shotgun();
    else if (!audio.shotOf?.(curId, sil() ? 0.38 : 1)) audio.gunshot();
    if (curId === 'pistolet') culT = 1; // la culasse recule et revient
    if (curId === 'kar98k' || curId === 'kar98ks') boltT = 1; // manœuvre du verrou après chaque coup
    if (curId === 'pompe') { // la douille sort quand on ramène la pompe ; dernier coup : en fin de rechargement
      pompeDouille = true;
      if (ammo > 0) { pompeT = 0; pompeSon = false; }
    } else if (!spec.rocket && !spec.fleur) spawnShell();
    onAmmoChange(ammo, false, spec);

    // --- Tir(s) : 1 rayon, ou une gerbe de plombs pour le fusil à pompe ---
    // Les rayons s'arrêtent au premier mur (worldHit) : pas de balle ni de
    // roquette qui traverse un immeuble.
    const nRays = spec.pellets ?? 1;
    const hitObjects = new Set(); // un seul onHit par cible et par tir
    let mainEnd = null;
    for (let k = 0; k < nRays; k++) {
      // Dispersion du coup principal (disque uniforme) ; plombs : gerbe fixe
      let off;
      if (k === 0) {
        const r = spreadNow * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
        off = { x: Math.cos(a) * r / camera.aspect, y: Math.sin(a) * r };
      } else {
        off = { x: (Math.random() - 0.5) * 0.16, y: (Math.random() - 0.5) * 0.12 };
      }
      raycaster.setFromCamera(off, camera);
      // Aimantation : toujours en tactile, sinon seulement pour un coup posé
      if (k === 0 && !spec.sniper && (IS_TOUCH || heat < 0.35)) assistRay(spec.range);
      const wallD = worldHit
        ? worldHit(raycaster.ray.origin, raycaster.ray.direction, spec.range)
        : Infinity;
      const hits = raycaster.intersectObjects(shootables, false);
      let end;
      let rocketImpact = null;
      if (hits.length > 0 && hits[0].distance <= wallD) {
        const hit = hits[0];
        end = hit.point.clone();
        if (spec.fleur) { mainEnd = end; onFleur?.(muzzle.toArray(), end.toArray(), hit.object); break; } // ni dégât ni délit
        if (!hitObjects.has(hit.object)) {
          hitObjects.add(hit.object);
          if (spec.rocket) rocketImpact = () => hit.object.userData.onHit?.(hit);
          else hit.object.userData.onHit?.(hit);
        }
        if (k < 3 && !spec.rocket) spawnImpact(hit.point);
      } else if (wallD <= spec.range) {
        end = raycaster.ray.at(wallD, new THREE.Vector3());
        if (k < 3 && !spec.rocket && !spec.fleur) spawnImpact(end);
      } else {
        end = raycaster.ray.at(spec.range, new THREE.Vector3());
      }
      if (spec.fleur) { mainEnd = end; onFleur?.(muzzle.toArray(), end.toArray(), null); break; }
      // (arène : la balle croise-t-elle un fût explosif avant de s'arrêter ?)
      onBullet?.(raycaster.ray.origin, raycaster.ray.direction, raycaster.ray.origin.distanceTo(end));
      if (k === 0) mainEnd = end;
      if (spec.rocket) { fireRocket(muzzle, end, rocketImpact); onRocketFired?.(muzzle.toArray(), end.toArray()); }
      else spawnTracer(muzzle.toArray(), end.toArray());
    }
    onShot?.(muzzle.toArray(), mainEnd.toArray(), sil() || Boolean(spec.fleur));
    heat = Math.min(1, heat + (spec.fire < 0.2 ? 0.2 : 0.5));
    barrelT = Math.min(1, barrelT + (spec.fire < 0.06 ? 0.018 : spec.fire < 0.2 ? 0.03 : 0.1));

    if (spec.akimbo) onAmmoChange(ammo, false, spec);
    else if (ammo <= 0) {
      // balle par balle : la durée dépend de ce qui manque
      lancer();
      onAmmoChange(0, true, spec);
    }
  }

  // CE QUE LES AUTRES VOIENT DE NOS MAINS (shared/gestes-reseau.js) : un code tant que le geste dure
  let geCle = '', geN = 0, geRl = 0;
  function diffuser() {
    let cle = '', genre = 0, d = 0; const ak = spec.akimbo && (akimboRl[1] > 0 || akimboRl['-1'] > 0);
    if (state.weaponEquipped) {
      if (reloading > 0) { cle = `r${geRl}`; genre = RECHARGE; d = reloadTotal * 10; }
      else if (ak) { cle = 'a'; genre = RECHARGE; d = Math.max(akimboRlT[1], akimboRlT['-1']) * 10; }
      else if (spec.melee && meleeAnim.busy) { const c = meleeAnim.coup; cle = `c${c.n}`; genre = COUP; d = c.rang; }
      else if (jeu.actif && TOURS_RESEAU[curId]) { cle = `t${jeu.numero}`; genre = TOUR; d = TOURS_RESEAU[curId].indexOf(jeu.tour); if (d < 0) cle = ''; }
      else if (inspectT > 0) { cle = 'i'; genre = INSPECTE; d = INSPECT * 10; }
    }
    if (cle !== geCle) { geCle = cle; if (cle) geN = (geN + 1) & 3; state.gesteArme = cle ? codeGeste(genre, d, geN) : 0; }
  }
  function update(dt, isMoving, move = null) {
    diffuser();
    if (move) Object.assign(moveState, move);
    if (spec.akimbo && state.weaponEquipped) {
      triggerDown = mouse2 || ext.r;
      triggerLeftDown = mouse0 || ext.l || ext.ads;
      adsDown = false;
    } else {
      triggerDown = mouse0 || ext.r;
      triggerLeftDown = ext.l;
      adsDown = mouse2 || ext.ads;
    }
    const blocked = interlude.blocked;
    if (blocked) waitRelease = true;
    else if (!triggerDown && !triggerLeftDown && !adsDown) waitRelease = false;
    if (waitRelease) triggerDown = triggerLeftDown = adsDown = adsToggle = false;
    interlude.tick(dt);
    // Visée à l'épaule, échauffement, recul rendu, dispersion courante
    const hd = HANDLING[curId];
    // (on peut recharger SANS quitter la visée : l'arme bascule à peine)
    const canAds = Boolean(hd?.ads) && state.weaponEquipped &&
      !state.overlayOpen && !state.tagMode && !state.driving;
    if (!canAds) adsToggle = false;
    const adsTarget = canAds && (adsDown || adsToggle) ? 1 : 0;
    if (adsLin !== adsTarget) {
      // mise à l'épaule en `adsT` secondes (propre à l'arme), départ et
      // arrivée adoucis ; on la quitte un peu plus vite qu'on n'y vient
      const rate = dt / ((hd?.adsT ?? 0.25) * (adsTarget ? 1 : 0.8) * (IS_TOUCH ? 0.8 : 1) * (KIT.perk === 'mains' ? 0.75 : 1));
      adsLin = adsTarget ? Math.min(1, adsLin + rate) : Math.max(0, adsLin - rate);
      ads = adsLin * adsLin * (3 - 2 * adsLin);
    }
    // COURSE → TIR : en pleine course sans tirer ni viser, l'arme se couche ;
    // la détente (ou la visée) la ramène en `so` secondes
    sinceShot += dt;
    if (sinceShot > 0.32) shotIdx = 0;
    const wantsGun = triggerDown || triggerLeftDown || adsTarget > 0 || sinceShot < 0.35;
    const sprinting = state.weaponEquipped && moveState.sprint && !wantsGun && reloading <= 0 &&
      !spec.melee && drawT <= 0 && !aiming && !state.driving;
    sprintT = sprinting
      ? Math.min(1, sprintT + dt / 0.24)
      : Math.max(0, sprintT - dt / ((hd?.so ?? 0.18) * (IS_TOUCH ? 0.6 : 1)));
    // Sprint tactique : il faut moitié plus de temps pour ramener l'arme
    tacT = sprinting && moveState.tac
      ? Math.min(1, tacT + dt / 0.22)
      : Math.max(0, tacT - dt / ((hd?.so ?? 0.18) * 1.5 * (IS_TOUCH ? 0.6 : 1)));
    gunDown = Math.max(sprintT, tacT);
    state.tacBlock = wantsGun || reloading > 0 || aiming;
    // Appui : seulement à l'épaule, contre le support trouvé par main.js
    mountT = moveState.mount && ads > 0.6
      ? Math.min(1, mountT + dt / 0.16)
      : Math.max(0, mountT - dt / 0.12);
    // Champ : zoom de la visée, léger élargissement en sprint tactique
    const zoomNow = (1 + ((hd?.ads ?? 1) * (attOf(curId).optique ? 1.15 : 1) - 1) * ads) * (1 - 0.06 * tacT * tacT * (3 - 2 * tacT));
    if (zoomNow !== lastZoom) {
      lastZoom = zoomNow;
      if (!aiming) { camera.zoom = zoomNow; camera.updateProjectionMatrix(); }
    }
    // Vitesse : mobilité de l'arme, visée à l'épaule, et on ralentit en tirant
    state.moveScale = (state.weaponEquipped ? hd?.mob ?? 1 : 1.04) * (1 - 0.42 * ads) * (sinceShot < 0.25 && !spec.melee ? 0.86 : 1);
    heat = Math.max(0, heat - dt * 2.6);
    if (onKick && (kickBack > 0 || hBack !== 0)) {
      const f = 1 - Math.exp(-7 * dt);
      const back = Math.min(kickBack, kickBack * f + 0.0004);
      const side = Math.abs(hBack) < 0.0003 ? hBack : hBack * f;
      kickBack -= back; hBack -= side;
      onKick(-back, -side);
    }
    punch *= Math.exp(-18 * dt);
    state.viewRoll = Math.abs(punch) > 0.0002 ? punch : 0;
    // À l'épaule, la balle part là où pointe la mire : il ne reste que le recul
    spreadNow = (hd?.spread ?? 0) * (1 + heat * 1.7) *
      (moveState.air ? 2.6 : moveState.moving ? 1.7 : 1) *
      (moveState.crouched ? 0.6 : 1) * (1 - 0.93 * ads) * (1 - 0.5 * mountT);
    flash.material.opacity = Math.max(0, flash.material.opacity - dt * 20); // un éclair : 50 ms
    recoil = Math.max(0, recoil - dt * 9);
    swing = Math.max(0, swing - dt * 3.2); // grand moulinet lisible

    // Traceurs en vol
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i];
      const step = TRACER_SPEED * dt;
      t.mesh.position.addScaledVector(t.dir, step);
      t.remaining -= step;
      if (t.remaining <= 0) {
        scene.remove(t.mesh);
        tracers.splice(i, 1);
      }
    }
    // Roquettes : projectile lisible + traînée dense de fumée et d'étincelles.
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      const step = Math.min(ROCKET_SPEED * dt, r.remaining);
      r.mesh.position.addScaledVector(r.dir, step);
      r.remaining -= step;
      r.trailTimer -= dt;
      if (r.trailTimer <= 0 && particles.length < 150) {
        r.trailTimer += 0.025;
        const smoke = new THREE.Mesh(particleGeo, rocketSmokeMat);
        smoke.position.copy(r.mesh.position).addScaledVector(r.dir, -0.18);
        smoke.position.x += (Math.random() - 0.5) * 0.05;
        smoke.position.y += (Math.random() - 0.5) * 0.05;
        smoke.position.z += (Math.random() - 0.5) * 0.05;
        smoke.scale.setScalar(4.6);
        scene.add(smoke);
        particles.push({
          mesh: smoke,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.45, (Math.random() - 0.5) * 0.4),
          life: 0.58, maxLife: 0.58, baseScale: 4.6, gravity: -0.7,
        });
        const spark = new THREE.Mesh(particleGeo, rocketFireMat);
        spark.position.copy(r.mesh.position).addScaledVector(r.dir, -0.22);
        spark.scale.setScalar(2.1);
        scene.add(spark);
        particles.push({
          mesh: spark, vel: r.dir.clone().multiplyScalar(-2.2),
          life: 0.18, maxLife: 0.18, baseScale: 2.1, gravity: 0,
        });
      }
      if (r.remaining <= 0) {
        const impact = r.mesh.position.clone();
        detonateRocket(impact, r.onImpact);
        scene.remove(r.mesh);
        rockets.splice(i, 1);
      }
    }
    // Douilles : chute, rebond métallique, disparition
    const groundY = getGroundY ? getGroundY() : 0;
    updateDroppedMags(dt, groundY);
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.life -= dt;
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
      if (s.mesh.position.y < groundY + 0.02 && s.vel.y < 0) {
        s.mesh.position.y = groundY + 0.02;
        s.vel.y *= -0.35;
        s.vel.x *= 0.55;
        s.vel.z *= 0.55;
        s.spin.multiplyScalar(0.5);
        s.bounces += 1;
        if (s.bounces > 3) s.vel.set(0, 0, 0);
      }
      if (s.life <= 0) {
        scene.remove(s.mesh);
        shells.splice(i, 1);
      }
    }

    impacts.update(dt);
    if (gfT > 0) { gfT -= dt; gf.visible = gfT > 0; gfMat.opacity = Math.max(0, gfT / 0.07) * (0.3 + 0.25 * (state.night ?? 0)); }
    // canon : refroidit (~10 s pour retomber), rougit, fume quand on a lâché
    barrelT = globalThis.__barrelT ?? Math.max(0, barrelT - dt * 0.1); // (?debug : chauffe imposée)
    heatFx.update(dt, state.weaponEquipped && !sil() ? barrelT : 0, sinceShot > 0.15, camera);
    GOLD_T.value = performance.now() / 1000;
    // Fumée et explosions (fondu par échelle : matériaux partagés)
    for (let i = particles.length - 1; i >= 0; i--) {
      const s = particles[i];
      s.life -= dt;
      s.vel.y -= (s.gravity ?? 12) * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.001, s.baseScale * (s.life / s.maxLife)));
      if (s.life <= 0) {
        scene.remove(s.mesh);
        particles.splice(i, 1);
      }
    }

    if (!state.weaponEquipped) return;

    if (spec.akimbo) {
      for (const side of [1, -1]) {
        if (akimboRl[side] <= 0) continue;
        const mi = akimboRlT[side] * (1 - TAMBOUR.plein), avant = akimboRl[side];
        akimboRl[side] -= dt;
        if (avant > mi && akimboRl[side] <= mi) { // (hors champ : le tambour plein s'enclenche)
          const mag = models[curId]?.userData.sides?.[side].userData.mag;
          if (mag) mag.group.visible = true;
          audio.geste?.('entre', 0.8, 0.85);
        }
        if (akimboRl[side] <= 0) {
          akimboRl[side] = 0;
          akimboAmmo[side] = spec.magSide;
          ammo = akimboAmmo[1] + akimboAmmo['-1'];
          onAmmoChange(ammo, false, spec);
        }
      }
      // le pistolet qui se recharge plonge sous l'écran, sa main avec lui, puis
      // remonte de biais (le tambour neuf vers l'œil) et se redresse
      const sides = models[curId]?.userData.sides;
      for (const side of [1, -1]) {
        const g = sides?.[side], key = side > 0 ? 'r' : 'l', base = AKIMBO_BASE[key], prise = GRIPS.akimbo[key];
        const p = side > 0 && globalThis.__akimboP != null ? globalThis.__akimboP // (banc : geste figé du pistolet droit)
          : akimboRl[side] > 0 ? 1 - akimboRl[side] / akimboRlT[side] : 1;
        const { bas, montre } = tambour(p);
        _aq.setFromEuler(_ae.set(-0.5 * bas + 0.32 * montre, 0, -side * 0.95 * montre, 'XYZ'));
        // (tourné autour de sa propre poignée)
        const t = [-side * 0.02 * montre, -0.42 * bas + 0.06 * montre, 0.1 * bas];
        _ac.set(side * 0.16, -0.05, -0.22);
        if (g) { g.quaternion.copy(_aq); g.position.copy(_av.copy(_ac).applyQuaternion(_aq)).negate().add(_ac); g.position.x += t[0]; g.position.y += t[1]; g.position.z += t[2]; }
        _av.fromArray(base.pos).sub(_ac).applyQuaternion(_aq).add(_ac);
        prise.pos[0] = _av.x + t[0]; prise.pos[1] = _av.y + t[1]; prise.pos[2] = _av.z + t[2];
        _av.fromArray(base.axe).applyQuaternion(_aq).toArray(prise.tient.axe);
        _av.fromArray(base.dos).applyQuaternion(_aq).toArray(prise.tient.dos);
      }
    }
    const wasReloading = reloading > 0;
    if (reloading > 0 && spec.roundReload) {
      // BALLE PAR BALLE : une cartouche de plus à chaque tranche de temps ;
      // tirer interrompt le rechargement s'il reste de quoi tirer
      reloading -= dt;
      const have = Math.min(spec.mag, spec.mag - Math.ceil(Math.max(0, reloading) / spec.roundReload));
      if (have > ammo) { ammo = have; if (!RECHARGES[curId]) audio.roundIn?.(); onAmmoChange(ammo, reloading > 0, spec); }
      if (!triggerDown) detenteLachee = true;
      if (reloading <= 0 || (triggerDown && detenteLachee && ammo > 0)) { reloading = 0; onAmmoChange(ammo, false, spec); }
    } else if (reloading > 0) {
      reloading -= dt;
      if (reloading <= 0) {
        ammo = spec.mag;
        refillAkimbo();
        onAmmoChange(ammo, false, spec);
      }
    }

    if (wasReloading && reloading <= 0) {
      rangerGeste(curId);
      interlude.finish(ammo === spec.mag);
      if (interlude.blocked) waitRelease = true;
    }

    // Friction de visée : réticule sur (ou tout près d') une cible → la
    // caméra tourne moins vite, le temps de la suivre.
    state.aimFriction = (state.weaponEquipped && !aiming && !state.driving &&
      !state.overlayOpen && findAimTarget(spec.range, AIM_CONE * 0.8)
      ? (IS_TOUCH ? 0.5 : 0.72)
      : 1) / (aiming ? 1 : camera.zoom || 1); // zoomé : la souris ralentit d'autant

    cooldown -= dt;
    const inputOk = IS_TOUCH || state.pointerLocked || state.gamepadActive;
    const freeToAct =
      !blocked && !interlude.blocked && inputOk && !state.overlayOpen && !state.tagMode && !state.sanctuary &&
      !state.photoMode && // en mode photo, le clic déclenche l'appareil
      Date.now() >= (state.duelLockUntil ?? 0); // gelé pendant le décompte de duel
    if (spec.sniper && state.weaponEquipped && (!IS_TOUCH || state.gamepadActive)) {
      // Fusil de précision, souris ou manette : clic droit / gâchette gauche
      // = lunette, clic gauche / gâchette droite = tir (lunette ou non).
      const want = adsDown && freeToAct && reloading <= 0;
      if (want !== aiming) setAiming(want);
      if (triggerDown && !sniperHeld && freeToAct && cooldown <= 0 && gunDown < 0.12 && reloading <= 0 && ammo > 0) shoot();
      sniperHeld = triggerDown;
    } else if (spec.sniper && state.weaponEquipped) {
      // Fusil de précision au tactile : MAINTENIR met en joue, RELÂCHER tire.
      if (triggerDown && !aiming && freeToAct &&
          cooldown <= 0 && gunDown < 0.12 && reloading <= 0 && ammo > 0) {
        setAiming(true);
      }
      if (aiming && !triggerDown) {
        setAiming(false);
        if (freeToAct && cooldown <= 0 && gunDown < 0.12 && reloading <= 0 && ammo > 0) shoot();
      }
      if (aiming && (!freeToAct || reloading > 0)) setAiming(false);
    } else if (spec.akimbo && state.weaponEquipped) {
      // Deux détentes indépendantes : chaque bouton vide SON pistolet.
      // Les deux maintenues ensemble : tir alterné droite/gauche.
      if (freeToAct && cooldown <= 0 && gunDown < 0.12 && reloading <= 0) {
        let side = 0;
        const can = (sd) => akimboAmmo[sd] > 0 && akimboRl[sd] <= 0;
        // (les deux tenues : on alterne, et si l'un recharge l'autre tire seul)
        if (triggerDown && triggerLeftDown) side = can(-akimboSide) ? -akimboSide : akimboSide;
        else if (triggerDown) side = 1;
        else if (triggerLeftDown) side = -1;
        if (side !== 0 && !can(side)) side = 0; // ce pistolet est vide ou se recharge
        if (side !== 0) {
          akimboSide = side;
          shoot();
        }
      }
    } else {
      // semi-automatique : une balle par pression ; au doigt, la garder posée retire tranquillement
      if (!triggerDown) semiTenu = 0; else if (spec.semi) semiTenu += dt;
      const semiOk = !spec.semi || !semiTire || (IS_TOUCH && !state.gamepadActive && semiTenu > 0.3);
      if (!triggerDown) semiTire = false;
      const canShoot = freeToAct && semiOk &&
        triggerDown && cooldown <= 0 && gunDown < 0.12 && reloading <= 0 && (spec.melee || ammo > 0);
      if (canShoot) { shoot(); semiTire = true; semiTenu = 0; }
    }

    // Animation : balancement de course + recul (+ moulinet de marteau)
    bobTime += dt * (isMoving ? 10 : 2);
    const bobX = Math.sin(bobTime) * (isMoving ? 0.01 : 0.002);
    const bobY = Math.abs(Math.cos(bobTime)) * (isMoving ? 0.008 : 0.002);
    // RECHARGEMENT : où en est la partition de l'arme (recharges.js) ?
    const rlFreeze = globalThis.__reloadT; // ?debug : rechargement figé à cette phase (banc d'essai)
    const R = RECHARGES[curId];
    if (rlFreeze != null && R) {
      RL.sc = globalThis.__reloadVide === false ? R.entame ?? R.premiere : R.vide ?? R.chambre;
      RL.t = rlFreeze * RL.sc.duree; RL.k = 1;
    } else if (reloading > 0 && R && spec.roundReload) {
      // cartouche par cartouche : laquelle, et à quel instant de son geste
      const rr = spec.roundReload, manque = spec.mag - RL.debut, vide = RL.debut <= 0;
      const reste = Math.min(manque, Math.ceil(reloading / rr - 1e-6)), n = manque - reste;
      const d = rr + (n === 0 && vide ? spec.chambre ?? 0 : 0);
      const sc = n === 0 && vide ? R.chambre : n === 0 || (n === 1 && vide) ? R.premiere : R.suite;
      if (RL.n !== n || RL.sc !== sc) { RL.n = n; RL.sc = sc; RL.prec = -1; }
      RL.k = sc.duree / d;
      RL.t = Math.max(0, d - (reloading - (reste - 1) * rr)) * RL.k;
    } else if (reloading > 0 && RL.sc) {
      RL.k = RL.sc.duree / (reloadTotal || 1);
      RL.t = (reloadTotal - reloading) * RL.k;
    }
    // RECHARGER EN VISANT : on garde le grossissement, mais l'arme quitte l'œil le
    // temps du geste (agrandie contre la joue, elle bouchait l'écran en basculant)
    // et y revient juste avant la fin
    const horsOeil = R && RL.t >= 0 && RL.sc && (rlFreeze != null || (reloading > 0 && (spec.roundReload || RL.sc.duree - RL.t > 0.2)));
    adsBas += ((horsOeil ? 1 : 0) - adsBas) * (1 - Math.exp(-dt * 16));
    adsV = ads * (1 - adsBas);
    const reloadDip = curId === 'bazooka' || R ? 0 : (1 - 0.65 * adsV) * (reloading > 0 ? Math.sin(Math.min(1, reloading / (spec.roundReload ? spec.reload || RELOAD_TIME : reloadTotal || 1)) * Math.PI) * 0.16 : 0);
    const swingArc = Math.sin(swing * Math.PI); // lève puis abat
    // Marteau : le bras remonte jusqu'EN HAUT de l'écran (grand moulinet)
    // avant de s'abattre. Akimbo : porte-arme centré, un pistolet par côté.
    // GESTES PROPRES À CHAQUE ARME (px/py/pz = décalage, ry/rz = lacet/roulis) :
    //  épée : taille en diagonale · dagues : estocs alternés · lance : coup
    //  d'estoc droit devant · Kar98k : verrou levé, tiré, repoussé ·
    //  rechargement des fusils : l'arme bascule sur le flanc, chargeur dehors
    let lift = spec.melee ? swingArc * 0.55 : swingArc * 0.1;
    let swingTilt = swingArc * (spec.melee ? 2.5 : 1.1);
    let px = 0, py = 0, pz = 0, ry = 0, rz = 0;
    // Armes blanches : seule la lame et son poing bougent (pivots de
    // melee.js) ; le porte-arme ne fait qu'un petit avancé du corps
    const lunge = meleeAnim.update(dt, holder.userData.pivots, curId);
    if (holder.userData.pivots) {
      lift = 0; swingTilt = 0;
      pz = -lunge * 0.035; ry = -lunge * 0.04;
    }
    // Mains libres : on joue avec le couteau (jeuCouteau.js) ; un coup, une visée, un panneau, et ça s'arrête
    holder.userData.jeu = JOUABLES.has(curId) && holder.userData.pivots
      ? jeu.update(dt, curId, holder.userData.pivots.R, GRIPS[curId].r, !triggerDown && !meleeAnim.busy && !state.overlayOpen && !state.tagMode && !(state.oneHandHold > 0)) : null;
    jeuK += ((holder.userData.jeu ? 1 : 0) - jeuK) * (1 - Math.exp(-dt * 7));
    px -= 0.09 * jeuK; py += 0.045 * jeuK; pz -= 0.02 * jeuK;
    // INSPECTION : coupée par le tir, la visée, le rechargement, la course
    if (inspectT > 0) {
      inspectT -= dt;
      if (triggerDown || adsTarget > 0 || reloading > 0 || moveState.sprint || !state.weaponEquipped) inspectT = 0;
    }
    inspW += ((inspectT > 0 ? 1 : 0) - inspW) * Math.min(1, dt * 7);
    if (inspW > 0.002) {
      const u = 1 - Math.max(0, inspectT) / INSPECT;
      const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      const flip = sm(0.38, 0.62, u); // 1re moitié : le flanc ; 2e : le dessus
      ry += inspW * (0.95 - 1.45 * flip);
      rz += inspW * (-0.3 + 1.15 * flip);
      px -= inspW * 0.13; py += inspW * (0.05 + 0.02 * Math.sin(u * Math.PI * 2)); pz += inspW * 0.1;
    }
    if (boltT > 0) {
      boltT = Math.max(0, boltT - dt / 0.85);
      const b = Math.sin(Math.min(1, (1 - boltT) * 1.25) * Math.PI); // lève – tire – repousse
      rz += b * 0.42; pz += b * 0.07; py -= b * 0.03;
      const lev = models[curId]?.userData.levier;
      if (lev && !RL.sc) lev.position.z = 0.075 * b; // la culasse suit
    }
    if (culT > 0) culT = Math.max(0, culT - dt / 0.085);
    if (curId === 'pistolet' && !RL.sc) { const lev = models.pistolet?.userData.levier; if (lev) lev.position.z = RECUL_CULASSE * (ammo <= 0 && culT < 0.6 ? 1 : Math.sin(Math.min(1, culT) * Math.PI)); }
    let reloadPitch = 0;
    // POMPE : ramenée puis repoussée par la main gauche (gestes.js)
    const fut = models[curId]?.userData.pompe;
    if (fut) {
      if (pompeT >= 0) {
        pompeT += dt;
        if (!pompeSon && pompeT >= POMPE.attente) { pompeSon = true; audio.pompe?.(); }
        if (pompeDouille && pompeT >= POMPE.attente + POMPE.douille) { pompeDouille = false; spawnShell(); }
        if (pompeT > POMPE.attente + POMPE.duree) pompeT = -1;
      }
      let k = globalThis.__pompeK ?? (pompeT >= 0 ? pompeRecul(pompeT) : 0); // (__pompeK : banc, pompe figée)
      if (RL.sc?.pompe && RL.t >= 0) { // chargement par la chambre : la partition tient la pompe
        k = lire(RL.sc.pompe, RL.t, 1)[0];
        if (pompeDouille && RL.t >= RL.sc.douille) { pompeDouille = false; spawnShell(); }
      }
      fut.position.z = POMPE.course * k;
      holder.userData.pompe = POMPE.course * k;
      const a = k * (1 - 0.75 * adsV);
      rz -= a * 0.15; reloadPitch += a * 0.1; ry += a * 0.05; pz += a * 0.03; px -= a * 0.02;
    }
    // LANCE-ROQUETTES : tube levé devant soi, la main y enfile une roquette
    const roqP = curId === 'bazooka' ? rlFreeze ?? (reloading > 0 ? 1 - reloading / (reloadTotal || 1) : -1) : -1;
    if (curId === 'bazooka') {
      const g = models.bazooka.userData.mag.group;
      g.visible = roquetteVisible(roqP);
      g.position.fromArray(roquetteEcart(roqP, _roq));
      // porté SUR l'épaule : tout le tube reculé, poignée arrière près du corps
      const k = roqP >= 0 ? 1 - tubeLeve(roqP).k : 1;
      pz += 0.17 * k * (1 - 0.55 * adsV); py += 0.03 * k * (1 - adsV); px += 0.015 * k * (1 - adsV);
    }
    const gst = RL.sc && RL.t >= 0 ? jouerGeste() : null;
    if (gst || rlPose.some((v) => Math.abs(v) > 1e-4)) {
      // (cartouche par cartouche, on peut couper à tout moment : la pose est amortie)
      const k = spec.roundReload ? 1 - Math.exp(-dt * 15) : gst ? 1 : 1 - Math.exp(-dt * 20);
      for (let n = 0; n < 6; n++) rlPose[n] += ((gst ? gst.pose[n] : 0) - rlPose[n]) * k;
      const a = 1 - 0.55 * adsV;
      rz += rlPose[0] * a; ry += rlPose[1] * a; reloadPitch += rlPose[2] * a;
      px += rlPose[3] * a; py += rlPose[4] * a; pz += rlPose[5] * a;
    }
    holder.userData.bascule = Math.min(1, Math.abs(rlPose[0])) * (1 - 0.55 * adsV); // (l'avant-bras droit reste tourné vers l'épaule)
    if (roqP >= 0) { const r = tubeLeve(roqP); reloadPitch = r.pitch; px += r.x * (1 - adsV); py += r.y; pz += r.z; ry += r.ry; }
    else if (reloadDip > 0 && !spec.melee) { rz += reloadDip * 2.6; ry -= reloadDip * 1.4; }
    // À l'épaule : l'arme vient dans l'axe de l'œil, le balancement se calme
    const calm = 1 - 0.95 * adsV;
    // VISÉE ALIGNÉE : à l'épaule, la ligne de mire (hausse → guidon) passe
    // PAR L'ŒIL et reste parallèle au regard — l'arme pique du nez de
    // l'angle qui met les deux organes de visée à la même hauteur, puis
    // descend de ce qu'il faut pour que la hausse soit dans l'axe. Sans
    // relevé de mire (SIGHTS) : ancienne pose, un peu sous l'œil.
    const sg = (models[curId]?.userData.fichier && VISEE_FICHIER[curId]) || SIGHTS[curId];
    let adsY = -0.165, adsZ = -0.35, adsPitch = 0, sc = 1;
    if (sg) {
      // hausse au point (0, 0, −œil) ; ligne hausse → guidon dans l'axe
      adsPitch = Math.atan2(sg[3] - sg[1], sg[2] - sg[0]);
      const c = Math.cos(adsPitch), s = Math.sin(adsPitch);
      adsY = -(sg[1] * c - sg[0] * s);
      adsZ = -sg[4] + sg[1] * s + sg[0] * c;
      sc = 1 + (ADS_SCALE - 1) * adsV;
    }
    // Inertie : l'arme garde un instant l'orientation d'avant (lacet et
    // tangage), surtout hanche ; presque rien à l'épaule
    const yawNow = camera.rotation.y, pitchNow = camera.rotation.x;
    if (lastYaw != null && dt > 0) {
      let dy = yawNow - lastYaw;
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      const dp = pitchNow - lastPitch;
      const ky = Math.max(-0.11, Math.min(0.11, -dy * 1.6));
      const kp = Math.max(-0.08, Math.min(0.08, -dp * 1.6));
      swayYaw += (ky - swayYaw) * (1 - Math.exp(-dt * 6));
      swayPitch += (kp - swayPitch) * (1 - Math.exp(-dt * 6));
      swayYaw *= Math.exp(-dt * 5); swayPitch *= Math.exp(-dt * 5);
    }
    lastYaw = yawNow; lastPitch = pitchNow;
    const sw = (1 - 0.85 * adsV) * (1 - 0.8 * mountT);
    ry += swayYaw * sw; px += swayYaw * 0.12 * sw;
    py += swayPitch * 0.1 * sw;
    // Atterrissage : l'arme et les mains plongent puis remontent
    if (wasAir && !moveState.air) landT = 1;
    wasAir = moveState.air;
    landT = Math.max(0, landT - dt * 3.2);
    const land = Math.sin(landT * Math.PI) * (1 - 0.7 * adsV);
    py -= land * 0.035; rz += land * 0.03;
    // Sortie de l'arme : elle remonte du bas, crosse d'abord, puis se cale
    drawT = Math.max(0, drawT - dt * 3.4);
    const dr = drawT * drawT * (3 - 2 * drawT);
    py -= dr * 0.32; rz -= dr * 0.5; ry += dr * 0.25;
    // Pose de course : canon couché vers la gauche, arme ramenée au corps,
    // balancement plus ample (une arme par main : elles s'abaissent seulement)
    const te = tacT * tacT * (3 - 2 * tacT);
    const sp = sprintT * sprintT * (3 - 2 * sprintT) * (1 - te);
    let spPitch = 0;
    // SPRINT TACTIQUE : canon vers le ciel, arme tenue par la seule main
    // droite contre l'épaule, qui pompe au rythme de la foulée (la main
    // gauche lâche le garde-main : holder.userData.oneHand, lu par arms.js)
    state.deuxArmes = Boolean(spec.akimbo || spec.dual); // (motoneige.js : aucune main libre pour le guidon)
    holder.userData.oneHand = spec.akimbo || spec.dual ? 0 : Math.max(te, state.oneHandHold ?? 0); // (motoneige : la gauche tient le guidon)
    if (te > 0) {
      const pump = Math.abs(Math.cos(bobTime * 1.15)) * 0.045 * te;
      if (spec.akimbo || spec.dual) { py -= 0.1 * te - pump; spPitch += 0.5 * te; }
      else { spPitch += 1.22 * te; px += 0.1 * te + Math.sin(bobTime * 1.15) * 0.012 * te; py += -0.05 * te + pump; pz -= 0.04 * te; rz -= 0.16 * te; ry += 0.12 * te; }
    }
    // APPUI : l'arme se cale (léger dévers vers le mur, ou posée sur le rebord)
    if (mountT > 0) {
      const side = moveState.mount === 'wall-l' ? 1 : moveState.mount === 'wall-r' ? -1 : 0;
      rz += side * 0.09 * mountT; py -= 0.004 * mountT;
    }
    if (sp > 0) {
      const runX = Math.sin(bobTime) * 0.022 * sp, runY = Math.abs(Math.cos(bobTime)) * 0.02 * sp;
      if (spec.akimbo || spec.dual) { py -= 0.07 * sp + runY; spPitch = -0.3 * sp; }
      else { ry += 0.62 * sp; rz += 0.3 * sp; px -= 0.1 * sp - runX; py -= 0.06 * sp + runY; pz += 0.05 * sp; spPitch = -0.16 * sp; }
    }
    // Phase du rechargement pour arms.js (main gauche au chargeur)
    holder.userData.reload = reloading > 0 && !spec.melee
      ? (spec.roundReload
        ? 1 - (reloading % spec.roundReload) / spec.roundReload
        : 1 - reloading / (reloadTotal || spec.reload || RELOAD_TIME))
      : -1;
    if (rlFreeze != null && !spec.melee) holder.userData.reload = rlFreeze;
    if (R) holder.userData.reload = -1; // (arms.js suit alors userData.geste)
    holder.position.set(
      (spec.akimbo || spec.dual ? 0 : 0.26 * (1 - adsV)) + bobX * calm + px,
      -0.24 + (adsY + 0.24) * adsV - bobY * calm - reloadDip + lift + py,
      -0.45 + (adsZ + 0.45) * adsV + recoil * 0.06 * (1 - 0.4 * adsV) + pz
    ).multiplyScalar(sc);
    holder.scale.setScalar(sc);
    holder.rotation.set(recoil * 0.09 * (1 - 0.6 * adsV) - adsPitch * adsV - reloadDip * 0.8 + reloadPitch - swingTilt + swayPitch * sw - dr * 0.9 + spPitch, ry, rz + punch * 2.5);
    if (reloading > 0) interlude.animate(holder, 1 - reloading / reloadTotal, sc);
    if (interlude.cutting) interlude.cutPose(holder, sc, muzzleInHolder());
    // le regard plonge dans le canon : champ resserré, rendu à la fin
    if (interlude.cutting) {
      cutZoom ??= camera.zoom;
      camera.zoom = cutZoom * (1 + 1.6 * interlude.cutPeer);
      camera.updateProjectionMatrix();
    } else if (cutZoom != null) {
      camera.zoom = cutZoom;
      cutZoom = null;
      camera.updateProjectionMatrix();
    }
  }
  let cutZoom = null;

  // Bouche de l'arme en main dans le repère du porte-arme (coupure « regarder
  // dans le canon » : c'est elle qu'on amène devant l'œil)
  function muzzleInHolder() {
    const m = models[curId];
    const mz = m && muzzleOf(m);
    if (!mz) return null;
    m.updateMatrix();
    return _mzh.copy(mz).applyMatrix4(m.matrix);
  }
  // Le coup part dans la figure : éclair face à l'œil, détonation, secousse
  function bangInFace() {
    const mz = muzzleInHolder();
    if (mz) flash.position.copy(mz);
    flash.rotation.set(0, Math.PI, Math.random() * Math.PI * 2); // le plan regarde la caméra
    flash.material.opacity = 1;
    flash.scale.setScalar(2.6);
    if (!audio.shotOf?.(curId, 1)) audio.gunshot();
    onKick?.(0.12, 0); // la tête part en arrière
    setTimeout(() => {
      flash.rotation.set(0, 0, 0);
      placeFlash();
    }, 400);
  }
  // Éclair DEVANT la bouche de l'arme en main (retour de Polo du 18/12/2026 :
  // à une position fixe, il tombait sur le guidon des armes longues)
  function placeFlash() {
    const mz = muzzleInHolder();
    if (mz && !sil()) flash.position.set(mz.x, mz.y, mz.z - 0.03);
    else {
      flash.position.copy(FLASH_HOME);
      if (sil()) { if (mz) flash.position.set(mz.x, mz.y, mz.z - 0.17); else flash.position.z -= 0.17; } // bouche du silencieux
    }
  }

  return {
    update,
    toggle,
    inspecter,
    restaurer,
    get arsenal() { return permises(); },
    get autreId() { return state.weaponEquipped ? autre() : curId; }, // ce que sort le bouton d'armes
    get paireIds() { return ownedBackup ? owned.slice(0, 2) : [...paire.ids]; },
    get jeu() { return jeu; },
    cancelReload,
    confier,
    rendre,
    get confiee() { return confiee?.id ?? null; },
    // pierres serties (entier `st`) : les modèles déjà faits changent tout de suite
    setPierres(st) { sertis = st | 0; for (const id in models) majPierre(models[id], pierreDe(sertis, id)); },
    pierreDe: (id) => pierreDe(sertis, id),
    reload,
    give,
    equip,
    setLoadout,
    get ownedIds() { return [...owned]; }, // (arène : caisse d'arme spéciale)
    cycle,
    // side 'r' (défaut) = détente principale, 'l' = pistolet gauche akimbo
    setTrigger(down, side = 'r') {
      if (state.tirTenu) { ext.r = ext.l = false; state.tirTenu(Boolean(down)); return; } // (canon du Tigre : world/equipage.js)
      if (state.tirAppui) { if (down && !ext.r) state.tirAppui(); ext.r = Boolean(down); return; } // (poste de tir d'une mission)
      if (side === 'l') ext.l = Boolean(down);
      else ext.r = Boolean(down);
    },
    // Lunette du fusil de précision : bascule ×6 ↔ ×12 (molette ou bouton)
    wheelSwitch,
    toggleScopeZoom() {
      const sc = spec.scope ?? [6, 12];
      scopeZoom = scopeZoom === sc[0] ? sc[1] : sc[0];
      if (aiming) {
        camera.zoom = scopeZoom;
        camera.updateProjectionMatrix();
        onScope?.(scopeZoom);
      }
      return scopeZoom;
    },
    get aiming() { return aiming; },
    // Visée à l'épaule : bouton VISER (tactile) = bascule
    toggleAds() { adsToggle = !adsToggle; return adsToggle; },
    setAds(down) { ext.ads = Boolean(down); }, // gâchette gauche de la manette
    get ads() { return ads; },
    // vrai quand on vise aux organes de visée (le réticule s'efface)
    get sightsUp() { return Boolean(SIGHTS[curId]) && adsV > 0.55 && state.weaponEquipped; },
    get canAds() { return Boolean(HANDLING[curId]?.ads); },
    // Dispersion courante (unités d'écran) : le réticule s'ouvre avec
    get spread() { return spreadNow; },
    get id() { return curId; },
    fx: { spawnTracer, spawnImpact, spawnExplosion },
    get ammo() { return ammo; },
    get spec() { return spec; },
    get inventory() {
      return owned.map((id) => ({ id, ...WEAPONS[id], equipped: id === curId && state.weaponEquipped }));
    },
    get damage() { return spec.dmg; },
    // Dégâts à cette distance : pleins jusqu'à `fall[0]` m, puis en baisse
    // régulière jusqu'au plancher `fall[2]` à `fall[1]` m
    damageAt(dist) {
      const f = HANDLING[curId]?.fall;
      if (!f || !(dist > f[0])) return spec.dmg;
      return Math.max(1, Math.round(spec.dmg * (1 - (1 - f[2]) * Math.min(1, (dist - f[0]) / (f[1] - f[0])))));
    },
    get sprintPose() { return sprintT; },
    get tacPose() { return tacT; },
    get adsAmount() { return ads; },
    get enJoue() { return adsV; }, // organes de visée devant l'œil (faux pendant un rechargement)
    // ARMURIER : accessoires / camouflages / atout (appliqué tout de suite à l'arme en main)
    setKit(kit) {
      KIT = { perk: kit?.perk ?? null, att: kit?.att ?? {}, camo: kit?.camo ?? {} };
      spec = effSpec(curId);
      ammo = Math.min(ammo, spec.mag);
      refillAkimbo();
      for (const id of Object.keys(models)) dressModel(id);
      onAmmoChange(ammo, reloading > 0, spec);
    },
    /** accessoires achetés : { arme: { chargeur, optique, poignee, silencieux, auto } } */
    setAchats(o) {
      ACHATS = o ?? {}; const plein = ammo === spec.mag; spec = effSpec(curId); ammo = plein ? spec.mag : Math.min(ammo, spec.mag); refillAkimbo();
      for (const id of Object.keys(models)) dressModel(id); onAmmoChange(ammo, reloading > 0, spec);
    },
    // armes gratinées au four des zombies (liste d'ids)
    setZUpgrades(ids) {
      const n = new Set(ids ?? []);
      if (n.size === ZPAP.size && [...n].every((x) => ZPAP.has(x))) return;
      const added = [...n].filter((x) => !ZPAP.has(x));
      ZPAP = n;
      for (const id of Object.keys(models)) dressModel(id);
      spec = effSpec(curId);
      if (added.includes(curId)) ammo = spec.mag; // ressort du four chargée
      ammo = Math.min(ammo, spec.mag);
      onAmmoChange(ammo, reloading > 0, spec);
    },
    // pots du mode zombies : { reload, fire } (multiplicateurs, 1 = rien)
    setZPerks(o) {
      const n = { reload: o?.reload ?? 1, fire: o?.fire ?? 1 };
      if (n.reload === ZPERK.reload && n.fire === ZPERK.fire) return;
      ZPERK = n;
      spec = effSpec(curId);
      onAmmoChange(ammo, reloading > 0, spec);
    },
    get optic() { return Boolean(attOf(curId).optique) && !spec.melee; },
    get silenced() { return sil(); },
    get mounted() { return mountT > 0.5; },
    get headKill() { return Boolean(spec.headKill); }, // une balle dans la tête suffit
    // Le porte-arme lui-même : les bras (arms.js) lisent sa position/rotation
    // en direct chaque frame pour rester parfaitement calés sur le recul,
    // le balancement de course et le coup de marteau — pas de resynchro à
    // maintenir en double.
    get holder() { return holder; },
  };
}

// Modèles détaillés (profils extrudés + PBR) : voir weaponModels.js
export { buildWeaponModel };
