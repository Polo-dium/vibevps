// ACTE II, « LA FLEUR QUI CHANTE » (28/12/2026) : règles PURES (tools/test-fleur.mjs). Repère des Monts d'Or.
//   S.c (gardé avec l'histoire du fort) : 0 à commencer · 1 deux échos à écouter · 2 la fleur, sur le bloc de
//   Couzon · 3 un pétale à rapporter au laboratoire · 4 fini ; S.cE = échos entendus (1 | 2) ; S.cVu = le mot
//   de la fin du général.
export const ECHOS = [ // deux vrais lieux : le télégraphe de Chappe du mont Narcel et la croix Rampau
  { bit: 1, x: -986.6, z: 219.9, nom: ['Tour de Narcelle', 'Narcelle Tower'] },
  { bit: 2, x: 189.6, z: -3241.9, nom: ['Croix Rampau', 'Rampau Cross'] },
];
export const ENTEND = 360, SENT = 1500; // on tient l'écho ; on commence à l'entendre au loin (m, à plat : en vol aussi)

/** force du signal, de 0 (rien) à 1 (on le tient), d'après la distance à plat */
export const force = (d) => (d <= ENTEND ? 1 : d >= SENT ? 0 : 1 - (d - ENTEND) / (SENT - ENTEND));
/** l'écho pas encore entendu qu'on tient à cette place, ou null */
export const echoA = (x, z, deja) => ECHOS.find((e) => !(deja & e.bit) && Math.hypot(x - e.x, z - e.z) <= ENTEND) ?? null;
/** le plus proche des échos qui restent */
export const echoSuivant = (x, z, deja) => ECHOS.filter((e) => !(deja & e.bit)).sort((a, b) => Math.hypot(x - a.x, z - a.z) - Math.hypot(x - b.x, z - b.z))[0] ?? null;

// ---------- la fleur joue, on lui répond : quatre pétales, quatre notes (sol, la, si, ré : aucun mi)
export const NOTES = [ // couleur, forme et chiffre : jamais la couleur seule
  { hz: 392, nom: 'sol', couleur: '#ff5fa2', forme: '●' }, { hz: 440, nom: 'la', couleur: '#5fb4ff', forme: '▲' },
  { hz: 493.88, nom: 'si', couleur: '#ffd257', forme: '■' }, { hz: 587.33, nom: 'ré', couleur: '#67e08a', forme: '◆' },
];
export const AIRS = [[0, 2, 3], [3, 2, 1, 2], [0, 1, 2, 3, 2]];
export const nouvellePartie = () => ({ air: 0, k: 0, fautes: 0 });
/** une note jouée : 'suite' (bonne), 'bon' (air réussi), 'fini' (dernier air), 'faux' (l'air reprend du début) */
export function jouerNote(J, n) {
  const A = AIRS[J.air]; if (!A) return 'fini';
  if (A[J.k] !== n) { J.k = 0; J.fautes++; return 'faux'; }
  if (++J.k < A.length) return 'suite';
  J.k = 0; J.air++; return J.air >= AIRS.length ? 'fini' : 'bon';
}
/** instant (s) de chaque note quand la fleur montre un air ; elle ralentit si l'on s'est trompé */
export const rythme = (air, fautes = 0) => { const pas = Math.min(0.95, 0.62 + 0.11 * fautes); return AIRS[air].map((n, i) => ({ n, t: 0.5 + i * pas, d: pas * 0.86 })); };

// ---------- Coco déborde dans le Rafale : les cadrans comptent autrement, l'avion ne change pas
export const FOLIE = 26; // durée (s)
export const UNITES = [ // chacune est juste : une baguette fait 65 cm, un Vélo'v file à 15 km/h…
  { alt: ['BAGUETTES', 0.65], vit: ['VÉLO’V', 15 / 3.6] }, { alt: ['ROSETTES', 0.4], vit: ['PIGEONS', 70 / 3.6] }, { alt: ['CRAYONS', 165], vit: ['MAMIES', 3 / 3.6] },
];
export function cadrans(t, alt, vitesse) { // alt en mètres, vitesse en m/s
  const U = UNITES[Math.floor(Math.max(0, t) / 4) % UNITES.length];
  return { alt: Math.max(0, Math.round(alt / U.alt[1])), uAlt: U.alt[0], vit: Math.max(0, Math.round(vitesse / U.vit[1])), uVit: U.vit[0] };
}
