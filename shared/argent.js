// L'ARGENT DU JEU (29/12/2026, demande de Polo : « un moyen de l'argent » pour l'armurerie, gagné aux courses et en
// patrouille, de mieux en mieux payé à mesure qu'on avance). Règles PURES, communes au client et au serveur
// (tools/test-argent.mjs). Le serveur seul écrit : server/src/argent.js (livre de comptes), server/src/patrouilles.js.
// De l'argent pour rire : il ne s'achète jamais, il ne sort jamais du jeu.
export const DEPART = 250; // en poche à la première partie
export const euros = (n, en = false) => (en ? `€${Math.round(n).toLocaleString('en-GB')}` : `${Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} €`);

// --- LE GRADE : ce qu'on a découvert (niveau d'XP) ET ce qu'on a volé ---------------------------------------------
export const niveauDe = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1; // (même calcul que client/src/progress.js)
export const GRADES = [
  { nom: 'Recrue', en: 'Recruit', niveau: 1, vols: 0, k: 1 }, { nom: 'Équipier', en: 'Wingman', niveau: 3, vols: 2, k: 2 },
  { nom: 'Chef de patrouille', en: 'Flight lead', niveau: 5, vols: 5, k: 4 }, { nom: 'Lieutenant', en: 'Lieutenant', niveau: 8, vols: 9, k: 8 },
  { nom: 'Capitaine', en: 'Captain', niveau: 11, vols: 14, k: 14 }, { nom: 'Commandant', en: 'Major', niveau: 15, vols: 20, k: 24 }, { nom: 'Légende de Bron', en: 'Legend of Bron', niveau: 20, vols: 28, k: 40 },
];
export function gradeDe(xp, vols) { const n = niveauDe(xp); let g = 0; GRADES.forEach((G, i) => { if (n >= G.niveau && vols >= G.vols) g = i; }); return g; }

// --- LES COURSES : arrivée, record personnel, podium ---------------------------------------------------------------
const C = (fini, record = fini, pause = 20) => ({ fini, record, pause });
export const COURSES = {
  'vtt-sarra': C(300), 'vtt-fourviere': C(300), 'vtt-pentes': C(300), 'ski-chamonix': C(250, 350, 25), wingsuit: C(400, 500, 25),
  'grand-prix': C(450), 'grand-prix-ciel': C(500), 'choulans-chrono': C(350), 'choulans-drift': C(300), 'cote-verdun': C(500, 600, 60), 'cote-verdun-moto': C(500, 600, 60),
  'route-alpes': C(900, 900, 120), 'route-alpes-moto': C(900, 900, 120), 'bellecour-chamonix': C(3000, 2500, 900), 'bellecour-chamonix-f1': C(3000, 2500, 600), 'bellecour-chamonix-moto': C(3000, 2500, 900),
  parkour: C(300), peche: C(120, 200), petanque: C(120, 150), 'shooting-range': C(100, 150), invasion: C(300, 300, 60), koth: C(150, 150, 60),
};
export const PODIUM = [1.0, 0.6, 0.4]; // part de `fini` en plus quand on entre dans les trois premiers en battant son record
const USURE = [1, 0.7, 0.5, 0.35, 0.25]; // la même course dans la journée paie de moins en moins, jamais rien
/** ce que rapporte une course ; `n` : fois déjà payées aujourd'hui, `rang` 0..2 ou −1, `niveau` d'XP */
export function primeCourse(id, { n = 0, record = false, rang = -1, niveau = 1 } = {}) {
  const c = COURSES[id]; if (!c) return 0; const k = 1 + Math.min(1.5, (niveau - 1) * 0.08);
  return Math.round((c.fini * (USURE[Math.min(n, USURE.length - 1)]) + (record ? c.record : 0) + (record && rang >= 0 && rang < 3 ? c.fini * PODIUM[rang] : 0)) * k / 5) * 5;
}
export const MISSION = 200; // une mission de rue rendue à son personnage

// --- L'ARMURERIE ----------------------------------------------------------------------------------------------------
// Au départ : la kalachnikov et le pistolet. `id` = ce que l'inventaire du compte garde.
const arme = (a, prix, nom, en, emoji = '🔫') => ({ id: `weapon:${a}`, arme: a, prix, nom, en, emoji }), acc = (a, quoi, prix, nom, en, emoji) => ({ id: `acc:${a}:${quoi}`, sur: a, quoi, prix, nom, en, emoji });
export const CATALOGUE = [
  arme('akimbo', 4000, 'Les deux pistolets automatiques', 'Twin automatic pistols'), arme('mp5', 2500, 'La mitraillette', 'The submachine gun'), arme('famas', 4500, 'Le FAMAS', 'The FAMAS'), arme('m16', 5500, 'Le M16', 'The M16'),
  arme('m4', 6500, 'Le M4', 'The M4'), arme('kar98k', 7500, 'Le Kar98k', 'The Kar98k', '🎯'), arme('kar98ks', 14000, 'Le Kar98k à lunette', 'The scoped Kar98k', '🔭'),
  acc('pistolet', 'chargeur', 600, 'Pistolet : chargeur long, 33 coups', 'Pistol: long 33-round magazine', '📦'), acc('pistolet', 'auto', 3500, 'Pistolet : tir automatique', 'Pistol: full auto', '⚡'), acc('pistolet', 'silencieux', 900, 'Pistolet : silencieux', 'Pistol: silencer', '🤫'),
  ...[['ak', 'Kalachnikov', 'Kalashnikov', 1], ['mp5', 'Mitraillette', 'Submachine gun', 1], ['famas', 'FAMAS', 'FAMAS', 1.2], ['m16', 'M16', 'M16', 1.3], ['m4', 'M4', 'M4', 1.4]].flatMap(([a, nom, en, k]) => [
    acc(a, 'chargeur', Math.round(1200 * k), `${nom} : grand chargeur`, `${en}: large magazine`, '📦'), acc(a, 'optique', Math.round(1500 * k), `${nom} : point rouge`, `${en}: red dot`, '🔴'), acc(a, 'silencieux', Math.round(1800 * k), `${nom} : silencieux`, `${en}: silencer`, '🤫'), acc(a, 'poignee', Math.round(1000 * k), `${nom} : poignée avant`, `${en}: foregrip`, '✊')]),
];
export const ARTICLE = Object.fromEntries(CATALOGUE.map((a) => [a.id, a]));
export const GRATUITES = ['ak', 'pistolet']; // tout le monde les a
/** peut-on acheter ? (accessoire : seulement pour une arme qu'on a) ; rend null ou le motif du refus */
export function refus(id, solde, inventaire) {
  const a = ARTICLE[id]; if (!a) return 'Article inconnu.'; if (inventaire.includes(id)) return 'Tu l’as déjà.';
  if (a.sur && !GRATUITES.includes(a.sur) && !inventaire.includes(`weapon:${a.sur}`)) return 'Il te faut d’abord l’arme.';
  return solde < a.prix ? 'Il te manque de l’argent.' : null;
}
/** inventaire du compte → { arme : { chargeur: true… } } */
export function accessoires(inventaire) { const o = {}; for (const id of inventaire) { const a = ARTICLE[id]; if (a?.sur) (o[a.sur] ??= {})[a.quoi] = true; } return o; }

// --- LES PATROUILLES ------------------------------------------------------------------------------------------------
// `vjet` : l'appareil (1 Rafale, 3 hélicoptère de police) ; `r` : passer à moins de tant de mètres ; `tenir` : y rester
const LIEU = (nom, en, x, z) => ({ nom, en, x, z });
export const TYPES = {
  chasse: { nom: 'Patrouille de chasse', en: 'Fighter patrol', emoji: '✈️', vjet: 1, prime: 2500, r: 1300, tenir: 0, n: [4, 4, 5, 6, 6, 7, 8], duree: 20 * 60,
    lieux: [LIEU('le Mont Thou', 'Mont Thou', -1500, -10900), LIEU('Fourvière', 'Fourvière', -900, -500), LIEU('le lac de Miribel', 'Miribel lake', 9500, -7000), LIEU('Givors, au sud', 'Givors, to the south', -4600, 19000), LIEU('la Part-Dieu', 'Part-Dieu', 2100, -400), LIEU('les monts du Lyonnais', 'the Lyonnais hills', -15500, 4500), LIEU('la plaine de l’Est', 'the eastern plain', 17500, 5500), LIEU('le confluent', 'the confluence', -1100, 3600), LIEU('le val de Saône', 'the Saône valley', -2500, -17500)] },
  police: { nom: 'Patrouille de police', en: 'Police patrol', emoji: '🚁', vjet: 3, prime: 1500, r: 170, tenir: 8, haut: 320, n: [3, 3, 4, 4, 5, 5, 6], duree: 20 * 60,
    lieux: [LIEU('Bellecour', 'Bellecour', 0, 0), LIEU('la Part-Dieu', 'Part-Dieu', 2050, -350), LIEU('les Terreaux', 'Terreaux', 100, -1080), LIEU('la Croix-Rousse', 'Croix-Rousse', 0, -1930), LIEU('Saint-Jean', 'Saint-Jean', -340, -350), LIEU('le parc de la Tête d’Or', 'Tête d’Or park', 1650, -2200), LIEU('la Guillotière', 'Guillotière', 780, 330), LIEU('Perrache', 'Perrache', -430, 960), LIEU('la Confluence', 'Confluence', -1050, 1900)] },
};
export const BRON = { x: 8380, z: 3440, r: 420, piste: 1500 }; // l'aire de stationnement (hélicoptère), la piste (avion)
export const RDV = { pas: 30 * 60_000, marge: 4 * 60_000, k: 1.5, ensemble: 1.25 }; // à l'heure et à la demie
/** le rendez-vous en cours (ms de l'horloge), ou null ; et le prochain */
export const rdvEnCours = (t) => { const r = Math.round(t / RDV.pas) * RDV.pas; return Math.abs(t - r) <= RDV.marge ? r : null; };
export const prochainRdv = (t) => Math.ceil((t + 1) / RDV.pas) * RDV.pas;
/** l'itinéraire : tiré d'une graine, jamais deux fois le même lieu, sans zigzag inutile (le plus proche d'abord depuis Bron) */
export function itineraire(type, grade, graine) {
  const T = TYPES[type], L = T.lieux.map((l, i) => i); let h = (graine >>> 0) || 1; const hasard = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  const R = L.slice(0, T.n[grade] ?? T.n.at(-1)), out = []; let p = BRON; while (R.length) { R.sort((a, b) => Math.hypot(T.lieux[a].x - p.x, T.lieux[a].z - p.z) - Math.hypot(T.lieux[b].x - p.x, T.lieux[b].z - p.z)); const i = R.shift(); out.push(i); p = T.lieux[i]; } return out;
}
export const soldePatrouille = (type, grade, { rdv = false, ensemble = false } = {}) => Math.round(TYPES[type].prime * GRADES[grade].k * (rdv ? RDV.k : 1) * (ensemble ? RDV.ensemble : 1) / 50) * 50;
