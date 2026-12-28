// LES RADIOS DE VIBE LYON (22/12/2026) : neuf stations à l'antenne, une par style, avec les
// morceaux Suno de Polo (public/radios, 112 kb/s, tous ramenés à -15,5 LUFS).
// Module PUR (tools/test-radios.mjs). Chaque station tourne en boucle sur
// `Date.now()` : à un instant donné, tout le monde entend le même titre au
// même endroit, sans rien sur le réseau.
//
// Ajouter un titre : le MP3 dans public/radios (nom NOUVEAU : ces fichiers
// sont gardés un an par les navigateurs) + une ligne [titre, fichier, durée].
// Le rang des stations est un code réseau (`mus` = 4 + rang) : ajouter en FIN.
export const STATIONS = [
  {
    n: 1, id: 'periph', nom: "Périph de nuit", emoji: '🌃', genre: "synthwave",
    titres: [
      ["Périph de nuit", '01-periph-de-nuit.mp3', 184.9],
      ["Tunnel sous Fourvière", '19-tunnel-sous-fourviere.mp3', 178.2],
      ["Néons mouillés", '20-neons-mouilles.mp3', 177.6],
      ["Plein phare", '21-plein-phare.mp3', 183.6],
      ["Quai désert", '23-quai-desert.mp3', 192.7],
    ],
  },
  { // retirée des ondes (28/12/2026, demande de Polo : plus de rap). Le rang reste : c'est un code réseau.
    n: 2, id: 'presquile', nom: "Presqu'île", emoji: '🎤', genre: "hors antenne", titres: [],
  },
  {
    n: 3, id: 'bouchon', nom: "Le Bouchon", emoji: '🎻', genre: "jazz manouche",
    titres: [
      ["Nappe à carreaux", '29-nappe-a-carreaux.mp3', 162.3],
      ["Quenelle swing", '30-quenelle-swing.mp3', 114.8],
      ["Mâchon du matin", '33-machon-du-matin.mp3', 162.6],
    ],
  },
  {
    n: 4, id: 'tournee', nom: "Dernière tournée", emoji: '🥃', genre: "blues",
    titres: [
      ["L'ardoise", '35-l-ardoise.mp3', 214.8],
      ["Pluie sur le Rhône", '36-pluie-sur-le-rhone.mp3', 246.8],
      ["Chaises sur les tables", '37-chaises-sur-les-tables.mp3', 236.1],
      ["Dernier métro raté", '38-dernier-metro-rate.mp3', 204.3],
    ],
  },
  {
    n: 5, id: 'dub', nom: "Traboule Dub", emoji: '🌿', genre: "dub et ska",
    titres: [
      ["Traboule Dub", '05-traboule-dub.mp3', 189.6],
      ["Écho des pierres", '40-echo-des-pierres.mp3', 182.8],
      ["Passage secret", '41-passage-secret.mp3', 213.6],
      ["Ska du Vieux Lyon", '42-ska-du-vieux-lyon.mp3', 138.8],
      ["Sieste sur les quais", '43-sieste-sur-les-quais.mp3', 161.2],
    ],
  },
  {
    n: 6, id: 'garage', nom: "Garage Fourvière", emoji: '🎸', genre: "punk et rock",
    titres: [
      ["Garage Fourvière", '06-garage-fourviere.mp3', 119.9],
      ["Contrôle technique", '44-controle-technique.mp3', 148.8],
      ["Bouchon sur l'A7", '45-bouchon-sur-l-a7.mp3', 208.7],
      ["Répète à la cave", '46-repete-a-la-cave.mp3', 153.6],
      ["Feu orange", '47-feu-orange.mp3', 147.8],
      ["Ficelle en folie", '48-ficelle-en-folie.mp3', 169.2],
    ],
  },
  {
    n: 7, id: 'soleil', nom: "Soleil Guillotière", emoji: '🌞', genre: "musiques du soleil",
    titres: [
      ["Soleil Guillotière", '07-soleil-guillotiere.mp3', 210.9],
      ["Place du Pont", '49-place-du-pont.mp3', 197.2],
      ["Mangue et piment", '50-mangue-et-piment.mp3', 196.3],
      ["Balcon d'en face", '51-balcon-d-en-face.mp3', 228.3],
      ["Sono du quartier", '52-sono-du-quartier.mp3', 183.1],
      ["Cousine au mariage", '53-cousine-au-mariage.mp3', 271.8],
    ],
  },
  {
    n: 8, id: 'hangar', nom: "Hangar 69", emoji: '🏭', genre: "techno",
    titres: [
      ["Toit ouvert", '11-toit-ouvert.mp3', 217.4],
      ["Ligne acide", '14-ligne-acide.mp3', 198.4],
      ["Dix mille ombres", '16-dix-mille-ombres.mp3', 207.4],
      ["Lever de rideau", '18-lever-de-rideau.mp3', 204.2],
    ],
  },
  {
    n: 9, id: 'postale', nom: "Carte postale", emoji: '📮', genre: "yéyé et rétro",
    titres: [
      ["Carte postale", '09-carte-postale.mp3', 92.8],
      ["Mon scooter bleu", '54-mon-scooter-bleu.mp3', 187.6],
      ["Dimanche à la vogue", '56-dimanche-a-la-vogue.mp3', 166.0],
      ["Téléphone en panne", '57-telephone-en-panne.mp3', 201.5],
    ],
  },
  {
    n: 10, id: 'montblanc', nom: "Route du Mont Blanc", emoji: '🏔️', genre: "folk rock",
    titres: [
      ["Route du Mont Blanc", '10-route-du-mont-blanc.mp3', 194.9],
      ["Premiers lacets", '59-premiers-lacets.mp3', 123.6],
      ["Mer de Glace", '60-mer-de-glace.mp3', 233.1],
      ["Feu de chalet", '61-feu-de-chalet.mp3', 165.1],
      ["Tempête au col", '62-tempete-au-col.mp3', 182.4],
      ["Le sommet reste pur", '63-le-sommet-reste-pur.mp3', 221.4],
    ],
  },
];

export const BLANC = 1.6; // silence entre deux titres (s)
export const MUS_RADIO = 4; // codes `mus` 1 à 4 : anciennes boucles de l'enceinte
export const stationDe = (n) => STATIONS[n - 1] ?? null;
export const enAntenne = (n) => !!stationDe(n)?.titres.length;
/** la station d'après sur le poste, en sautant celles qui n'émettent plus */
export function stationApres(n) { do n = (n % STATIONS.length) + 1; while (!enAntenne(n)); return n; }

// Titre en cours d'une station : { titre, file, t (s), joue }
export function enOnde(n, now = Date.now()) {
  const st = stationDe(n);
  if (!st?.titres.length) return null; // (station retirée : silence, même demandée par un ancien client)
  let tour = 0;
  for (const x of st.titres) tour += x[2] + BLANC;
  // décalage par station : elles ne changent pas toutes de titre ensemble
  let u = (now / 1000 + n * 97) % tour;
  let i = 0;
  while (i < st.titres.length - 1 && u >= st.titres[i][2] + BLANC) { u -= st.titres[i][2] + BLANC; i++; }
  const [titre, file, duree] = st.titres[i];
  return { station: st, titre, file, t: u, duree, joue: u < duree - 0.25 };
}

// Hachage entier : la même voiture, le même café → la même station
export function hachage(a, b = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

// Station par défaut selon le lieu (colonne « Lieu dans le jeu » du tableau)
const VOITURE_JOUR = [1, 7, 6, 5, 9, 6, 7];
const VOITURE_NUIT = [1, 1, 7, 6, 1, 5];
const BAR_JOUR = [3, 9, 7, 5, 3];
const BAR_NUIT = [4, 3, 4, 5];
export function stationVoiture(graine, { nuit = false, montagne = false } = {}) {
  if (montagne) return 10;
  const l = nuit ? VOITURE_NUIT : VOITURE_JOUR;
  return l[graine % l.length];
}
export function stationBar(graine, nuit = false) {
  const l = nuit ? BAR_NUIT : BAR_JOUR;
  return l[graine % l.length];
}
