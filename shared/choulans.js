// Les tableaux du serveur retiennent MAX(score) par pilote.
export const TIME_ID = 'choulans-chrono';
export const DRIFT_ID = 'choulans-drift';
export const LIMIT_MS = 300000;

export function clock(ms) {
  return Math.floor(ms/60000)+'′'+((ms%60000)/1000).toFixed(3).padStart(6,'0')+'″';
}

export function scoreText(id, score) {
  if (id === TIME_ID) return clock(LIMIT_MS-score);
  if (id === DRIFT_ID) return Number(score).toLocaleString('fr-FR')+' pts';
  return String(score);
}
