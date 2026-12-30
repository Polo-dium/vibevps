// L'AUTOROUTE : D'UNE PAGE À L'AUTRE EN ROULANT (28/12/2026). Lyon → « ciel » → Chamonix, comme les avions
// (versChamonix.js) : la page suivante se charge cachée (cadre.js) pendant qu'on roule ; prête, la machine y est reposée
// à la même abscisse, même écart, même cap, même vitesse. Rien ne presse : la route existe tout entière dans « ciel »,
// et la page de Lyon sait la dessiner aussi loin qu'on aille. Hors du cadre : la page change derrière un fondu.
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { voitureArrivee } from './voitureArrivee.js';
import { passable, teinteDe, DEUX_ROUES } from './machine.js';
import { EN } from '../i18n.js';

const CLE = 'lyon_autoroute', T_ = (fr, en) => (EN ? en : fr), PORTE = 'autoroute';
/** page ouverte en arrivant par la route (lu dès le chargement du module : voyage.js retire `arrivee` de l'adresse) */
export const PAR_LA_ROUTE = new URLSearchParams(globalThis.location?.search ?? '').get('arrivee') === PORTE;

export function createPassage(ctx, { controls }) {
  const A = ctx.autoroute, monde = A.monde, arrive = PAR_LA_ROUTE;
  const adresse = (vers) => { const q = new URLSearchParams(location.search); for (const k of ['cadre', 'ville', 'arrivee', 'raccord']) q.delete(k); if (vers !== 'lyon') q.set('ville', vers); q.set('arrivee', PORTE); return `?${q}`; };
  const V = voitureArrivee(ctx), S = { demande: null, pret: false, passe: 0, V, adresse };
  /** machine au volant qui peut changer de page (voiture de l'atelier ou moto) */
  const machine = () => { const v = controls.vehicle; return passable(v) ? v : null; };
  if (arrive) { ctx.alpes.charger(); A.charger(); try { const s = Number(JSON.parse(sessionStorage.getItem(CLE) ?? '{}').prevu); if (Number.isFinite(s)) A.prevu = s; } catch { /* rien */ } ctx.attendrePret = () => ['repos', 'charge'].includes(ctx.alpes.etat) || ['repos', 'charge'].includes(A.etat); }

  // ---------- état transmis
  const sensDe = (v) => ((v.vx ?? 0) * A.ici.tx + (v.vz ?? 0) * A.ici.tz >= 0 ? 1 : -1);
  function releve() {
    const v = machine(); if (!v || !A.sur) return null; const p = A.ici;
    return { porte: PORTE, s: A.s, d: A.d, vF: (v.vx ?? 0) * p.tx + (v.vz ?? 0) * p.tz, vL: -(v.vx ?? 0) * p.tz + (v.vz ?? 0) * p.tx, dh: v.heading - Math.atan2(-p.tx, -p.tz), type: v.kind, teinte: teinteDe(v), tp: v.thirdPerson !== false, chrono: ctx.chronoChamonix?.transmettre?.() ?? null, but: ctx.caps?.emporter() ?? null, date: Date.now() };
  }
  function poser(e) {
    const vF = e.vF ?? 0, av = Math.min(0.4, Math.max(0, (Date.now() - (e.date ?? Date.now())) / 1000)), s = Math.max(A.debut + 5, Math.min(A.fin - 5, e.s + vF * av)); A.immediat(s, vF < 0 ? -1 : 1);
    const q = A.point(s, e.d ?? 0, 1), p = q.p, vL = e.vL ?? 0;
    A.sousTerre = A.T.tunnel(s); A.sur = true; A.ici = p; // (dans un tunnel : posé sur la chaussée, pas sur la montagne)
    const car = V.entrer({ type: e.type ?? 'coupe', teinte: e.teinte, tp: e.tp }, { x: q.x, y: q.y, z: q.z, yaw: q.cap + (e.dh ?? 0), vx: p.tx * vF - p.tz * vL, vz: p.tz * vF + p.tx * vL, vF: Math.abs(vF) }); if (car && Math.abs(vF) > 15) car.longue = 1; if (e.chrono) ctx.chronoChamonix?.reprendre?.(e.chrono); ctx.caps?.reprendre(e.but); return car;
  }
  S.poser = poser; S.releve = releve;
  /** départ direct sur la route : { type, teinte, s, d, vF } */
  S.lancer = async (e) => { await Promise.all([A.charger(), ctx.alpes.charger()]); return poser({ d: 0, dh: 0, vF: 0, vL: 0, date: Date.now(), ...e }); };
  const avant = ctx.entreeCadre; ctx.entreeCadre = (e) => { if (e?.porte !== PORTE) { avant?.(e); return; } poser(e); };

  // ---------- fondu (page changée pour de bon)
  let voile = null; const fondre = (k, ms) => { voile ??= Object.assign(document.createElement('div'), { id: 'fondu-autoroute' }); voile.style.cssText = `position:fixed;inset:0;z-index:25;pointer-events:none;background:#0b0c0e;opacity:${k};transition:opacity ${ms}ms`; if (!voile.parentNode) document.body.append(voile); };
  if (arrive) {
    const r = new URLSearchParams(location.search); r.delete('arrivee'); if (!cadre.enAttente) {
      history.replaceState(null, '', `${location.pathname}${r.toString() ? `?${r}` : ''}${location.hash}`); let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE)); } catch { /* départ neuf */ }
      if (!(e?.date && Date.now() - e.date < 600000 && Number.isFinite(e.s))) e = { s: monde === 'chamonix' ? 1e9 : 9000, vF: 0 }; fondre(1, 0); let fait = false;
      ctx.updatables.push(() => { if (fait || A.etat !== 'pret' || ['repos', 'charge'].includes(ctx.alpes.etat)) { if (!fait && A.etat === 'echec') { fait = true; fondre(0, 600); } return; } fait = true; poser({ ...e, date: Date.now() }); setTimeout(() => fondre(0, 900), 300); });
    }
  }

  // ---------- passage
  const double = cadre.enCadre && (navigator.deviceMemory ?? 8) > 4; let t = 0, oubli = 0, dit = false, cible = null;
  cadre.sur('pret', (m) => { if (S.demande && (m.search ?? '') === adresse(S.demande)) S.pret = true; });
  /** quelle page vient ensuite ? { vers, demander, passer, force } — s, sens */
  S.prochain = (s, sens) => {
    const L = 4448, F = A.fin, M = A.massif ?? F - 14400;
    if (monde === 'lyon') return sens > 0 && s > A.debut + 250 ? { vers: 'ciel', passer: s > A.debut + 2200, force: s > A.debut + 5200 } : null;
    if (monde === 'chamonix') return sens < 0 && s < M + 4000 ? { vers: 'ciel', passer: s < M - 1500, force: s < M - 4500 } : null;
    return sens > 0 ? (s > F - 80000 ? { vers: 'chamonix', passer: s > M - 26000, force: s > M - 3000 } : null) : s < 62000 ? { vers: 'lyon', passer: s < L + 21000, force: s < L + 3500 } : null;
  };
  ctx.updatables.push((dt) => {
    if ((t += dt) < 0.25) return; const pas = t; t = 0; if (S.passe || A.etat !== 'pret' || state.tournage) return; const v = machine();
    if (!v || !A.sur) { if (S.demande && (oubli += pas) > 40) { S.demande = null; S.pret = false; oubli = 0; cadre.annuler(); } return; } oubli = 0;
    const vF = (v.vx ?? 0) * A.ici.tx + (v.vz ?? 0) * A.ici.tz; if (Math.abs(vF) < 6) return; const n = S.prochain(A.s, sensDe(v)); if (!n) return;
    if (!double) { if (n.force && !S.passe) { S.passe = 1; const e = releve(); try { sessionStorage.setItem(CLE, JSON.stringify(e)); sessionStorage.setItem('lyon_voyage', '1'); } catch { /* départ neuf */ } fondre(0, 0); requestAnimationFrame(() => fondre(1, 500)); setTimeout(() => { location.search = adresse(n.vers); }, 550); } return; }
    if (S.demande !== n.vers) { S.demande = cible = n.vers; S.pret = false; try { sessionStorage.setItem('lyon_voyage', '1'); sessionStorage.setItem(DEUX_ROUES, v.moto ? '1' : '0'); sessionStorage.setItem(CLE, JSON.stringify({ prevu: A.s + vF * 25 })); } catch { /* rien */ } if (n.vers !== 'ciel') ctx.alpes.alleger?.(); cadre.precharger(adresse(n.vers)); if (n.vers !== 'ciel' && !dit) { dit = true; ctx.notify?.(n.vers === 'chamonix' ? T_('🏔️ Chamonix se prépare au bout de la vallée. Quelques à-coups, c’est normal.', '🏔️ Chamonix is getting ready up the valley. A few hitches are normal.') : T_('🏙️ Lyon se prépare au bout de la plaine. Quelques à-coups, c’est normal.', '🏙️ Lyon is getting ready beyond the plain. A few hitches are normal.'), 6000); } }
    if (n.passer && S.pret && !A.sousTerre) { const e = releve(); if (e) { S.passe = 3; cadre.passer(e); } }
  });
  void cible;
  return S;
}
