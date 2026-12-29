// POLICE DE QUARTIER, les règles (28/12/2026, demande de Polo). PUR : lu par le serveur, qui décide de tout
// (server/src/policeQuartier.js), et par le client (world/policeQuartier.js). Dans un quartier TENU par un crew,
// la police prévient les membres connectés de ce crew quand quelqu'un d'un AUTRE crew y entre, y tague ou y fait
// une course ; et si l'un d'eux s'y fait tirer dessus par quelqu'un d'un autre crew, deux agents viennent l'aider.
// Un avantage du quartier, pas une punition : on les sème en s'éloignant, ils se calment dès qu'on range son arme,
// et ils ne tuent jamais. Un futur « vrai » système de police part d'ici.

/** quelqu'un de `crew` est-il un étranger là où règne `tenu` ? Sans crew d'un côté ou de l'autre : non */
export const etranger = (tenu, crew) => Boolean(tenu && crew && tenu !== crew);

export const VEILLE = {
  SEJOUR: 4000, // ms dans le quartier avant d'être « entré » (longer la frontière ne compte pas)
  OUBLI: 300_000, // la même personne n'est resignalée au même endroit qu'après
  GROUPE: 900, // on attend un peu, pour dire « trois personnes » en une fois
  SILENCE: 11_000, // au moins cela entre deux annonces à un même crew
  CADENCE: { entree: 60_000, course: 25_000, tag: 18_000 }, // et cela entre deux annonces du même genre au même endroit
  PERIME: 45_000, // une entrée qui a trop attendu n'intéresse plus personne
  PLAFOND: 80, // plus haut (m) : on survole, on n'entre pas
};
const POIDS = { entree: 1, course: 2, tag: 3 };
/** où : précis pour un tag ou une course, à 50 m près pour quelqu'un qui passe */
export const situer = (g, v) => (g === 'entree' ? Math.round(v / 50) * 50 : Math.round(v));

export function creerVeille() {
  const gens = new Map(), attente = new Map(), dernier = new Map();
  const v = {
    /** la position d'un joueur, deux fois par seconde : rend true quand il vient d'entrer chez un autre crew */
    passage(id, { q, tenu, crew }, now) {
      let g = gens.get(id); if (!g) gens.set(id, g = { q: null, t: now, dits: {} });
      if (g.q !== q) { g.q = q; g.t = now; }
      if (!q || !etranger(tenu, crew) || now - g.t < VEILLE.SEJOUR || now - (g.dits[q] ?? -Infinity) < VEILLE.OUBLI) return false;
      g.dits[q] = now; return true;
    },
    /** à dire au crew `tenu` : rangé, groupé avec ce qui attend déjà pour ce quartier */
    signaler({ tenu, q, g, qui, x, z }, now) {
      const cle = `${tenu}|${q}`; let a = attente.get(cle);
      if (!a) attente.set(cle, a = { tenu, q, g, qui: [], x, z, t: now });
      if (POIDS[g] >= POIDS[a.g]) Object.assign(a, { g, x, z });
      if (!a.qui.includes(qui)) a.qui.push(qui);
    },
    /** ce qui part maintenant : [{ tenu, m }] (`m` : le message `pol`) */
    releve(now) {
      const out = [];
      for (const [cle, a] of attente) {
        if (now - a.t < VEILLE.GROUPE) continue;
        if (a.g === 'entree' && now - a.t > VEILLE.PERIME) { attente.delete(cle); continue; }
        if (now - (dernier.get(a.tenu) ?? -Infinity) < VEILLE.SILENCE || now - (dernier.get(`${cle}|${a.g}`) ?? -Infinity) < VEILLE.CADENCE[a.g]) continue;
        attente.delete(cle); dernier.set(a.tenu, now); dernier.set(`${cle}|${a.g}`, now);
        out.push({ tenu: a.tenu, m: { t: 'pol', q: a.q, g: a.g, qui: a.qui.slice(0, 3), n: a.qui.length, x: situer(a.g, a.x), z: situer(a.g, a.z) } });
      }
      return out;
    },
    oublier(id) { gens.delete(id); },
  };
  return v;
}

export const RENFORT = {
  COUPS: 2, FENETRE: 9000, // il faut deux touches rapprochées : une balle perdue n'appelle personne
  REPOS: 100_000, // entre deux renforts pour la même victime, ou contre la même personne
  SOMMATION: 3000, // ms après l'appel : ils sont là, ils crient
  AVERTI: 4600, // un tir APRÈS cela, et ils répliquent
  CALME: 4500, // sans un tir pendant cela : c'est fini
  CADENCE: 1300, CHANCE: 0.42, DEGATS: 5, MAX: 30, // mollement
  PLANCHER: 25, // jamais sous ces PV : ils ne tuent pas
  LOIN: 60, // m : semés
  DUREE: 32_000,
};
export function creerRenforts() {
  const touches = new Map(), repos = new Map(), en = new Map(); let no = 0;
  return {
    en,
    /** une touche de `a` sur `v` : rend l'intervention si elle commence */
    coup({ v, a, crewV, crewA, tenu, x, z }, now) {
      if (tenu !== crewV || !etranger(crewV, crewA)) return null;
      const cle = `${v}|${a}`, L = (touches.get(cle) ?? []).filter((t) => now - t < RENFORT.FENETRE); L.push(now); touches.set(cle, L);
      if (L.length < RENFORT.COUPS || [...en.values()].some((i) => i.v === v || i.a === a)) return null;
      if (now - (repos.get(`v${v}`) ?? -Infinity) < RENFORT.REPOS || now - (repos.get(`a${a}`) ?? -Infinity) < RENFORT.REPOS) return null;
      repos.set(`v${v}`, now); repos.set(`a${a}`, now); touches.delete(cle);
      const i = { id: ++no, v, a, x, z, t0: now, prochain: now + RENFORT.AVERTI, tirs: 0, degats: 0 }; en.set(i.id, i); return i;
    },
    /** `dist` : l'agresseur au lieu de l'appel ; `tir` : son dernier tir ou coup ; `pv` : les siens. Rend null, { fin } ou { tir, touche } */
    suite(i, { dist, tir, pv, la = true }, now, hasard = Math.random()) {
      const age = now - i.t0, fini = (fin) => { en.delete(i.id); return { fin }; };
      if (!la || dist > RENFORT.LOIN) return fini('fuite');
      if (age > RENFORT.DUREE || (age > RENFORT.AVERTI + 900 && now - Math.max(tir, i.t0) > RENFORT.CALME)) return fini('apaise');
      if (now < i.prochain || tir < i.t0 + RENFORT.AVERTI) return null;
      i.prochain = now + RENFORT.CADENCE;
      const touche = hasard < RENFORT.CHANCE && i.degats + RENFORT.DEGATS <= RENFORT.MAX && pv - RENFORT.DEGATS >= RENFORT.PLANCHER;
      if (touche) i.degats += RENFORT.DEGATS;
      return { tir: i.tirs++ % 2, touche };
    },
    oublier(id) { for (const m of [touches, repos]) for (const k of m.keys()) if (k.slice(1) === id || k.split('|').includes(id)) m.delete(k); },
  };
}
