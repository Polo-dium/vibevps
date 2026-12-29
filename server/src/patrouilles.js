// PATROUILLES PAYÉES (29/12/2026, idée de Polo : « un rendez-vous à telle heure… tu reviens te poser, t'as pas crashé
// l'avion »). Le serveur suit l'appareil d'après les états du joueur (ws.js) : il valide chaque point, le retour posé à
// Bron, et paie. Le client affiche. Règles : shared/argent.js.
import { q } from './db.js';
import { BRON, GRADES, TYPES, gradeDe, itineraire, rdvEnCours, soldePatrouille } from '../../shared/argent.js';
import { Y as Y_BRON } from '../../shared/bron.js';
import { verser, volsDe } from './argent.js';

const PERDU = 9000, POSE = 2500; // ms sans l'appareil = perdu ; ms immobile au sol = posé
/** `envoyer(playerId, message)` */
export function createPatrouilles({ envoyer, now = Date.now, payer = verser }) {
  const M = new Map(); // playerId → mission
  const instantane = (m) => ({ t: 'pat', type: m.type, L: m.L, i: m.i, k: Math.round(m.tenu / 100) / 10, etat: m.etat, fin: m.t0 + TYPES[m.type].duree * 1000, prime: soldePatrouille(m.type, m.grade, { rdv: !!m.rdv }), grade: m.grade, rdv: !!m.rdv });
  function commencer(id, type, xp) {
    if (!TYPES[type]) return { erreur: 'Patrouille inconnue.' }; if (M.has(id)) return { erreur: 'Tu es déjà en patrouille.' }; const t = now(), grade = gradeDe(xp, volsDe(id));
    const m = { type, grade, L: itineraire(type, grade, (Math.random() * 2 ** 32) >>> 0), i: 0, t0: t, tenu: 0, vu: t, etat: 'depart', rdv: rdvEnCours(t), pose: 0, p: null }; M.set(id, m); envoyer(id, instantane(m)); return { ok: true, ...instantane(m) };
  }
  function finir(id, motif, extra = {}) { const m = M.get(id); if (!m) return false; M.delete(id); envoyer(id, { t: 'pat', fini: motif, type: m.type, ...extra }); return true; }
  /** un état reçu : e = { p, veh, vjet, hp } */
  function etat(id, e) {
    const m = M.get(id); if (!m) return; const T = TYPES[m.type], t = now(), dedans = e.veh === 2 && e.vjet === T.vjet, dt = Math.min(400, t - (m.der ?? t)); m.der = t;
    if (t - m.t0 > T.duree * 1000) { finir(id, 'temps'); return; }
    if (!dedans) { if (m.etat !== 'depart' && t - m.vu > PERDU) finir(id, 'perdu'); return; }
    m.vu = t; const [x, y, z] = e.p, haut = y - Y_BRON;
    if (m.etat === 'depart') { if (haut > 25) { m.etat = 'vol'; envoyer(id, instantane(m)); } return; }
    if (m.etat === 'vol') {
      const l = T.lieux[m.L[m.i]], d = Math.hypot(x - l.x, z - l.z), la = d < T.r && (!T.haut || y < T.haut + 60);
      if (la) { m.tenu += dt; if (m.tenu >= T.tenir * 1000) { m.i++; m.tenu = 0; if (m.i >= m.L.length) m.etat = 'retour'; envoyer(id, instantane(m)); } else if (t - (m.dit ?? 0) > 900) { m.dit = t; envoyer(id, instantane(m)); } } else m.tenu = Math.max(0, m.tenu - dt * 0.5);
      return;
    }
    // retour : posé, immobile, à Bron
    const v = m.p && dt > 0 ? Math.hypot(x - m.p[0], z - m.p[2]) / (dt / 1000) : 99, pres = Math.hypot(x - BRON.x, z - BRON.z) < (m.type === 'police' ? BRON.r : BRON.piste); m.p = [x, y, z];
    m.pose = pres && haut < 4 && v < 1.5 ? m.pose + dt : 0;
    if (m.pose > POSE) {
      const ensemble = !!m.rdv && ([...M].some(([k, o]) => k !== id && o.type === m.type && o.rdv === m.rdv) || faits.some((f) => f.id !== id && f.type === m.type && f.rdv === m.rdv)); if (m.rdv) { faits.push({ id, type: m.type, rdv: m.rdv }); if (faits.length > 60) faits.shift(); }
      const gain = soldePatrouille(m.type, m.grade, { rdv: !!m.rdv, ensemble }), avant = m.grade, s = payer(id, gain, `patrouille:${m.type}`, t), g = gradeDe(q.playerProgress.get(id)?.xp ?? 0, volsDe(id)); q.addXp.run(60, id);
      finir(id, 'gagne', { gain, solde: s, rdv: !!m.rdv, ensemble, grade: g, monte: g > avant, nom: GRADES[g].nom });
    }
  }
  const faits = [];
  return { commencer, etat, abandonner: (id) => finir(id, 'abandon'), quitter: (id) => M.delete(id), reprendre: (id) => { const m = M.get(id); if (m) envoyer(id, instantane(m)); }, get missions() { return M; } };
}
