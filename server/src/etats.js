// POSITIONS DES JOUEURS SUR LE RÉSEAU (22/12/2026, test de charge) — PUR.
// C'est l'essentiel du travail du serveur quand il y a du monde. Trois règles :
//  - chaque ligne n'est écrite en texte qu'UNE fois par tick, puis recopiée
//    (elle était réécrite pour chaque destinataire : n² JSON.stringify) ;
//  - une ligne identique à la précédente n'est pas renvoyée (joueur immobile) ;
//  - les zéros de fin sont omis : le client lit chaque champ avec `?? 0`.
export const NEAR = 220; // plein débit en deçà, toutes les 2 s au-delà
const c2 = (v) => Math.round(v * 100) / 100, c3 = (v) => Math.round(v * 1000) / 1000;

export function ligneEtat(id, e) {
  const l = [
    id, c2(e.p[0]), c2(e.p[1]), c2(e.p[2]), c3(e.ry), e.m,
    e.veh ?? 0, c3(e.vry ?? 0),
    e.mus ?? 0, // enceinte portable, autoradio
    c3(e.vpx ?? 0), c3(e.vrz ?? 0), e.vjet ?? 0, // assiette de l'avion
    e.wpn ?? 0, // arme en main
    e.cr ?? 0, // accroupi
    e.pk ?? 0, // atouts (pied léger, fantôme)
    e.ln ?? 0, // penché
    e.eq ?? 0, // équipement visible (jetpack, parachute, pédalo)
    e.vt ?? 0, e.vc ?? 0, // modèle et teinte de la voiture conduite
    e.em ?? 0, // emote (shared/emotes.js)
  ];
  return texteLigne(l);
}
// Un NOUVEAU champ s'ajoute en FIN de ligne, 0 = absent
export function texteLigne(l) {
  let n = l.length;
  while (n > 6 && l[n - 1] === 0) n--;
  return JSON.stringify(n === l.length ? l : l.slice(0, n));
}

// Message destiné à qui se trouve en (x, z) : `lignes` = [{ x, z, frais, txt }]
export function messageZone(lignes, x, z, loin) {
  let s = '';
  for (let i = 0; i < lignes.length; i++) {
    const r = lignes[i];
    if (!loin) {
      if (!r.frais) continue;
      const dx = r.x - x, dz = r.z - z;
      if (dx * dx + dz * dz >= NEAR * NEAR) continue;
    }
    s += s ? ',' + r.txt : r.txt;
  }
  return s ? `{"t":"states","s":[${s}]}` : null;
}
