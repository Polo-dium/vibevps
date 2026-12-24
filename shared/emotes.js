// EMOTES (24/12/2026, demande de Polo : « comme dans Fortnite… des actions, des doigts
// d'honneur ») — PUR, lu par le client et le serveur. Le RANG est le code réseau (champ
// `em` de l'état `s`, relayé en fin de ligne de `states`) : ajouter en FIN, ne jamais
// réordonner. `em` = rang + 16 × parité : refaire le même geste change le code, il
// repart du début chez les autres.
//   clip : capture Rocketbox (public/avatars/emo_f|m.glb, tools/rocketbox/emotes.mjs)
//   pose : geste écrit os par os (world/avatars.js)
//   duree : secondes, puis il s'arrête seul (0 = jusqu'à ce qu'on bouge)
export const EMOTES = [
  null,
  { id: 'salut', emoji: '👋', nom: 'Salut les gones', clip: 'salut', duree: 2.8 },
  { id: 'bravo', emoji: '👏', nom: 'Bravo', clip: 'bravo', duree: 4.4 },
  { id: 'rire', emoji: '😂', nom: 'Mort de rire', clip: 'rire', duree: 5.6 },
  { id: 'doigt', emoji: '🖕', nom: 'Doigt d’honneur', pose: 'doigt', duree: 3.2 },
  { id: 'montrer', emoji: '👉', nom: 'Là-bas !', pose: 'montrer', duree: 4 },
  { id: 'assis', emoji: '🧘', nom: 'Pause au sol', pose: 'assis', duree: 0 },
  { id: 'danse1', emoji: '🕺', nom: 'Danse de la quenelle', clip: 'danse1', duree: 0 },
  { id: 'danse2', emoji: '💃', nom: 'Déhanché des pentes', clip: 'danse2', duree: 0 },
  { id: 'danse3', emoji: '🤘', nom: 'Pogo de Gnafron', clip: 'danse3', duree: 0 },
];
export const EM_MAX = 31;
export const codeEmote = (id) => EMOTES.findIndex((e) => e?.id === id);
/** état réseau → emote (null = rien, ou geste d'un client plus récent) */
export const emoteDe = (em) => EMOTES[(em ?? 0) & 15] ?? null;
/** code à envoyer : `avant` = le dernier envoyé */
export const suivant = (rang, avant = 0) => rang | ((avant & 16) ^ 16);
/** valeur reçue du réseau, bornée (0 = rien) */
export const emValide = (v) => { const n = Math.floor(Number(v) || 0); return n > 0 && n <= EM_MAX && (n & 15) ? n : 0; };
