// APPELS ENTRE MEMBRES D'UN CREW (28/12/2026, idée de Polo : « appeler les membres de son quartier quand ils sont pas dans
// le rayon du chat de proximité »). Le serveur ne porte que la SONNERIE et la composition de l'appel ; la voix passe de
// navigateur à navigateur par les liaisons déjà ouvertes (client/src/player/voice.js). On n'appelle que son propre crew.
// Messages `tel` { a } : client → liste | appel { to: id | 'crew' } | ok | non | fin | rejoint { to } ;
// serveur → liste { l } | sonne { n, de, nom, crew } | etat { n, dans, sonne } | info { m, nom } | fini { n, m } | rejoint { de, nom }.
export const SONNE_MS = 25000, MAX_APPEL = 8;

export function creerTelephone({ players, crewOf, sendTo, now = Date.now }) {
  const appels = new Map(), ou = new Map(); let suivant = 1; // appels : n → { n, dans:Set, sonne:Map(id → échéance) } ; ou : id → n
  const nom = (id) => players.get(id)?.name ?? '?', dire = (id, o) => { const e = players.get(id); if (e) sendTo(e, { t: 'tel', ...o }); };
  const etat = (A) => { const o = { a: 'etat', n: A.n, dans: [...A.dans].map((i) => [i, nom(i)]), sonne: [...A.sonne.keys()].map((i) => [i, nom(i)]) }; for (const i of A.dans) dire(i, o); };
  const crew = (id) => { const e = players.get(id); return e ? crewOf(e.playerId) : null; };
  function voir(A, m) { // l'appel tient-il encore ?
    if (A.dans.size > 1 || (A.dans.size === 1 && A.sonne.size)) return etat(A);
    for (const i of A.sonne.keys()) { ou.delete(i); dire(i, { a: 'fini', n: A.n, m: 'raccroche' }); }
    for (const i of A.dans) { ou.delete(i); dire(i, { a: 'fini', n: A.n, m }); } appels.delete(A.n);
  }
  function sortir(id, m) {
    const A = appels.get(ou.get(id)); if (!A) return; ou.delete(id);
    if (A.sonne.delete(id)) { for (const i of A.dans) dire(i, { a: 'info', m, nom: nom(id) }); return voir(A, m); }
    A.dans.delete(id); if (A.dans.size > 1) for (const i of A.dans) dire(i, { a: 'info', m: 'parti', nom: nom(id) }); voir(A, m);
  }
  function recevoir(id, msg) {
    const e = players.get(id); if (!e) return; const t = now(), a = msg.a;
    if (a === 'liste') {
      if (t - (e.telListe ?? 0) < 700) return; e.telListe = t; const c = crew(id), l = [];
      if (c) for (const [pid] of players) if (pid !== id && crew(pid) === c) l.push([pid, nom(pid), ou.has(pid) ? 1 : 0]);
      return dire(id, { a: 'liste', l: l.slice(0, 60) });
    }
    if (a === 'appel') {
      if (t - (e.telAppel ?? 0) < 1500) return; e.telAppel = t; const c = crew(id); if (!c) return dire(id, { a: 'info', m: 'sanscrew' });
      let A = appels.get(ou.get(id)); if (A?.sonne.has(id)) return; // (son propre téléphone sonne : il répond d'abord)
      const cibles = (msg.to === 'crew' ? [...players.keys()] : [String(msg.to ?? '')]).filter((p) => p !== id && players.has(p) && crew(p) === c), libres = cibles.filter((p) => !ou.has(p));
      if (!libres.length) return dire(id, { a: 'info', m: cibles.length ? 'occupe' : 'absent', nom: cibles.length === 1 ? nom(cibles[0]) : undefined });
      if (!A) { A = { n: suivant++, dans: new Set([id]), sonne: new Map() }; appels.set(A.n, A); ou.set(id, A.n); }
      for (const p of libres) { if (A.dans.size + A.sonne.size >= MAX_APPEL) break; A.sonne.set(p, t + SONNE_MS); ou.set(p, A.n); dire(p, { a: 'sonne', n: A.n, de: id, nom: e.name, crew: libres.length > 1 ? 1 : undefined }); }
      return etat(A);
    }
    const A = appels.get(ou.get(id)); if (!A) return;
    if (a === 'ok' && A.sonne.delete(id)) { A.dans.add(id); return etat(A); }
    if (a === 'non' && A.sonne.has(id)) return sortir(id, 'refuse');
    if (a === 'fin') return sortir(id, 'raccroche');
    if (a === 'rejoint' && A.dans.has(id)) { const p = String(msg.to ?? ''); if (A.dans.has(p) && p !== id && t - (e.telRej ?? 0) > 3000) { e.telRej = t; dire(p, { a: 'rejoint', de: id, nom: e.name }); } }
  }
  return {
    recevoir, parti: (id) => sortir(id, 'parti'), appels, enAppel: (id) => ou.has(id),
    tick() { const t = now(); for (const A of [...appels.values()]) for (const [i, fin] of [...A.sonne]) if (t >= fin) { dire(i, { a: 'fini', n: A.n, m: 'manque' }); sortir(i, 'absent'); } },
  };
}
