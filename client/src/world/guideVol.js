// GPS AÉRIEN (22/12/2026, demande de Polo) — PUR, testé par tools/test-guide-vol.mjs.
// En vol, suivre les rues n'a aucun sens : le guidage donne le cap direct. On
// bascule à plus de HAUT mètres au-dessus du sol LOCAL (jamais l'altitude : la
// colline de Fourvière n'est pas un vol), tenus TIENT secondes ; on revient aux
// rues sous BAS mètres. L'écart entre les deux seuils évite les va-et-vient, et
// `vol` (jetpack, avion, parachute, chute libre) écarte sauts, ponts et toits.
export const HAUT = 5, BAS = 2, TIENT = 0.5, POSE = 0.3;

export function creerBascule() {
  let aerien = false, depuis = 0;
  return {
    get aerien() { return aerien; },
    // h = pieds au-dessus du sol (m) ; rend true quand le mode vient de changer
    maj(vol, h, dt) {
      const veut = aerien ? h < BAS : vol && h > HAUT;
      depuis = veut ? depuis + dt : 0;
      if (depuis < (aerien ? POSE : TIENT)) return false;
      aerien = !aerien; depuis = 0;
      return true;
    },
    zero() { aerien = false; depuis = 0; },
  };
}

const m5 = (d) => (d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 5) * 5} m`);
// Distance à vol d'oiseau ; tout près, combien il reste à descendre ou monter
export function texteVol(d, dy) {
  const v = Math.round(Math.abs(dy) / 5) * 5;
  if (d >= 300 || v < 20) return `🕊 ${m5(d)}`;
  const vert = `${dy > 0 ? '↓' : '↑'} ${v} m`;
  return d < 30 ? vert : `${m5(d)} ${vert}`; // (court : le nom du lieu partage la ligne)
}
// Au-dessus du but mais encore loin du sol, on n'est pas arrivé
export const arrive = (d, dy, aerien, rayon) => d < rayon && (!aerien || Math.abs(dy) < 25);
