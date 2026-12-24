// LA FRAPPE DES MONTS D'OR (25/12/2026, idée de Polo : « à 25 éliminations d'affilée, des missiles partent des
// Monts d'Or jusqu'à l'arène, et ça fait une grosse explosion ») : le palier ultime des séries de l'arène.
// Règles et minutage, lus par le serveur (qui décide) et par le client (qui montre). Pur jeu d'arcade.
export const FRAPPE = {
  serie: 25,      // éliminations d'affilée, sans mourir
  annonce: 20,    // « plus que cinq »
  compte: 10000,  // compte à rebours, ms : rien ne l'arrête, pas même la mort de celui qui l'a lancée
  vol: 5200,      // durée de vol visible des missiles
  onde: 420,      // de l'impact aux dégâts (l'onde traverse la place)
  fin: 3600,      // de l'impact à la fin de la manche
  sursis: 10,     // à partir de cette série, la limite de score attend : on joue la frappe
  prolonge: 60000, // et le temps aussi, d'une minute au plus
};
// Modes sans frappe : séries inutiles (zombies), arme qui change (course) ou sans réapparition (2 contre 2)
export const frappePossible = (mode) => mode !== 'zombie' && mode !== 'course' && mode !== 'gunfight';
// Modes au score d'éliminations : la manche s'arrêtait à 20 ou 25, la frappe était hors d'atteinte
export const SURSIS = new Set(['ffa', 'tdm', 'sniper', 'confirme']);
// Où tombent les missiles [x, z, retard ms avant le dernier] ; le dernier, au pied de Louis XIV, est le gros
export const IMPACTS = [[-46, -30, 1500], [44, 26, 1150], [-34, 34, 800], [50, -28, 450], [0, 0, 0]];
