// ÉCRANS DES HÉLICOPTÈRES (Tigre, police) : dessinés dans une toile de 384 × 352. `e` = l'état donné à tableau().
const VERT = '#69f0ae', mono = (n, p = 700) => `${p} ${n}px ui-monospace, Menlo, monospace`;
const fond = (X) => { X.setTransform(1, 0, 0, 1, 0, 0); X.fillStyle = '#04100c'; X.fillRect(0, 0, 384, 352); X.textAlign = 'center'; X.textBaseline = 'middle'; };
export function assiette(X, e) { // écran du haut : horizon, échelle de cap, vitesse et hauteur
  fond(X); X.save(); X.beginPath(); X.rect(74, 52, 236, 250); X.clip(); X.translate(192, 177); X.rotate(e.roulis ?? 0); X.translate(0, (e.tangage ?? 0) * 260);
  X.fillStyle = '#2f78c4'; X.fillRect(-400, -700, 800, 700); X.fillStyle = '#7d5128'; X.fillRect(-400, 0, 800, 700); X.fillStyle = '#fff'; X.fillRect(-400, -1.5, 800, 3); X.font = mono(15);
  for (const d of [-40, -30, -20, -10, 10, 20, 30, 40]) { const y = -d * 4.54; X.fillRect(-30, y - 1, 60, 2); X.fillText(Math.abs(d), -46, y); } X.restore();
  X.strokeStyle = '#ffd34d'; X.lineWidth = 5; X.beginPath(); X.moveTo(130, 177); X.lineTo(166, 177); X.lineTo(174, 188); X.moveTo(254, 177); X.lineTo(218, 177); X.lineTo(210, 188); X.stroke(); X.fillStyle = '#ffd34d'; X.fillRect(189, 174, 6, 6);
  const cap = ((-(e.cap ?? 0) * 180) / Math.PI % 360 + 360) % 360; X.fillStyle = VERT; X.save(); X.beginPath(); X.rect(74, 0, 236, 48); X.clip(); X.font = mono(17);
  for (let a = Math.ceil((cap - 40) / 10) * 10; a < cap + 40; a += 10) { const x = 192 + (a - cap) * 3.4; X.fillRect(x - 1, 36, 2, 10); if (a % 30 === 0) X.fillText(({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' })[(a + 360) % 360] ?? String(((a + 360) % 360) / 10), x, 20); } X.restore(); X.beginPath(); X.moveTo(192, 48); X.lineTo(184, 58); X.lineTo(200, 58); X.fill();
  X.font = mono(27); X.fillText(Math.round((e.vitesse ?? 0) * 3.6), 37, 177); X.fillText(Math.round(e.alt ?? 0), 347, 177); X.font = mono(14, 500); X.fillText('KM/H', 37, 205); X.fillText('M SOL', 347, 205); X.font = mono(20); X.fillText(`CAP ${String(Math.round(cap) % 360).padStart(3, '0')}`, 192, 328);
}
/** écran du bas : rotor, couple, et trois lignes d'état [nom, état, bon] (l'armement du Tigre par défaut) */
export function machine(X, e, lignes = null) {
  fond(X); X.fillStyle = VERT; X.font = mono(18); X.fillText('ROTOR', 105, 26); X.fillText('COUPLE', 279, 26);
  for (const [x, k, chaud] of [[105, e.rotor ?? 0, 9], [279, e.gaz ?? 0, 0.93]]) { X.lineWidth = 17; X.strokeStyle = '#12382a'; X.beginPath(); X.arc(x, 118, 62, 2.4, 7.0); X.stroke(); X.strokeStyle = k > chaud ? '#ffb040' : VERT; X.beginPath(); X.arc(x, 118, 62, 2.4, 2.4 + 4.6 * Math.max(0, Math.min(1, k))); X.stroke(); X.fillStyle = VERT; X.font = mono(34); X.fillText(Math.round(k * 100), x, 120); }
  X.strokeStyle = '#1f6d4c'; X.lineWidth = 2; X.strokeRect(20, 206, 344, 128); X.textAlign = 'left'; X.font = mono(21);
  for (const [y, a, b, ok] of (lignes ?? [['CANON', 'PRÊT', true], ['ROQUETTES', e.bombe ? 'PRÊTES' : 'ATTENTE', e.bombe], ['MISSILES', e.missiles ?? 'GUIDÉS', true]]).map((l, i) => [232 + 38 * i, ...l])) { X.fillStyle = '#9fe9d3'; X.textAlign = 'left'; X.fillText(a, 34, y); X.textAlign = 'right'; X.fillStyle = ok ? VERT : '#ffb040'; X.fillText(b, 350, y); }
}
