// LA RIPOSTE LYONNAISE (29/12/2026, demande de Polo : « quand on tire sur les gens, en attendant les flics, des PNJ qui
// ont des armes de poing cachées… la police aura plus de puissance de feu… les hélicos… les chars, à la GTA »).
// Règles PURES (ni three.js, ni DOM, ni horloge) : tools/test-riposte.mjs. Le client les joue pour SON joueur
// (client/src/world/riposte.js) : rien sur le réseau, sauf les dégâts qu'il se déclare (`ouch`, bornés par le serveur).
//
// La CHALEUR monte avec ce qu'on fait, le NIVEAU la suit marche par marche :
//   1 les gones armés (et un costaud dans le dos)   2 la police municipale   3 les gendarmes
//   4 l'hélicoptère                                 5 les chars Leclerc
export const NIVEAUX = 5;
export const SEUIL = [0, 1, 4, 9, 16, 26]; // chaleur qu'il faut pour chaque niveau
export const DELITS = {
  passant: 0.55, // un passant touché : deux balles et la ville répond (une seule, perdue, ne déclenche rien)
  agent: 1.2, // un agent de la ronde de quartier
  touche: 0.06, // chaque balle qui porte sur un adversaire
  gone: 1.0, costaud: 1.0, police: 1.5, gendarme: 1.8, // mis hors de combat
  helico: 6, char: 4,
};
const PALIER_MIN = 14; // secondes au moins entre deux marches : chaque niveau a le temps d'exister
const POLICE_APRES = 38; // en attendant les flics… ils finissent par arriver, qu'on ait gagné ou non
const PERDU = 5; // secondes sans être vu avant qu'on te cherche seulement
export const OUBLI = [0, 11, 15, 19, 22, 26]; // puis tant de secondes par niveau à redescendre
export const LOIN = 170; // à cette distance du dernier endroit où l'on t'a vu, on t'oublie deux fois plus vite

/** l'état d'une recherche ; `tic` rend 'monte' | 'baisse' | 'fini' | null */
export function creerRecherche() {
  const R = {
    chaleur: 0, niveau: 0, depuis: 0, cache: 0, age: 0, vaincus: 0,
    /** il a fait quelque chose ; rend la chaleur ajoutée */
    delit(quoi, k = 1) {
      const c = (DELITS[quoi] ?? 0) * k; if (!c) return 0;
      R.chaleur = Math.min(SEUIL[NIVEAUX] + 6, R.chaleur + c); if (R.niveau) R.cache = 0; R.tiede = 0;
      if (['gone', 'costaud', 'police', 'gendarme', 'helico', 'char'].includes(quoi)) R.vaincus++;
      return c;
    },
    /** vu : quelqu'un le voit ; dist : distance du dernier endroit où on l'a vu */
    tic(dt, { vu = false, dist = 0 } = {}) {
      R.age += dt; R.depuis += dt;
      if (!R.niveau) { // une balle perdue s'oublie en vingt secondes
        if (R.chaleur >= SEUIL[1]) { R.niveau = 1; R.depuis = R.cache = 0; return 'monte'; }
        R.tiede = (R.tiede ?? 0) + dt; if (R.tiede > 20) R.chaleur = 0; return null;
      }
      R.cache = vu ? 0 : R.cache + dt * (dist > LOIN ? 2 : 1);
      if (R.niveau === 1 && R.depuis > POLICE_APRES && R.cache < PERDU) R.chaleur = Math.max(R.chaleur, SEUIL[2]);
      if (R.niveau < NIVEAUX && R.chaleur >= SEUIL[R.niveau + 1] && R.depuis > PALIER_MIN && R.cache < PERDU) { R.niveau++; R.depuis = R.cache = 0; return 'monte'; }
      if (R.cache > PERDU + OUBLI[R.niveau]) {
        R.niveau--; R.depuis = 0; R.cache = PERDU; R.chaleur = R.niveau ? SEUIL[R.niveau] : 0;
        if (!R.niveau) { R.finir(); return 'fini'; } return 'baisse';
      }
      return null;
    },
    /** part 0..1 du chemin vers l'oubli du niveau en cours (0 : on te voit) */
    get oubli() { return R.niveau ? Math.max(0, Math.min(1, (R.cache - PERDU) / OUBLI[R.niveau])) : 0; },
    get cherche() { return R.niveau > 0 && R.cache > PERDU; },
    finir() { Object.assign(R, { chaleur: 0, niveau: 0, depuis: 0, cache: 0, vaincus: 0, tiede: 0 }); },
  };
  return R;
}

/** combien de monde à la fois ; `corps` : ce que l'appareil peut animer (Bas 5, Moyen 7, Élevé 9) */
const VEUT = [
  { gone: 0, police: 0, gendarme: 0, helico: 0, char: 0 },
  { gone: 3, police: 0, gendarme: 0, helico: 0, char: 0 },
  { gone: 2, police: 4, gendarme: 0, helico: 0, char: 0 },
  { gone: 2, police: 2, gendarme: 4, helico: 0, char: 0 },
  { gone: 1, police: 1, gendarme: 5, helico: 1, char: 0 },
  { gone: 1, police: 0, gendarme: 5, helico: 1, char: 2 },
];
export function effectifs(niveau, corps = 9) {
  const Q = { ...VEUT[niveau] }; let n = Q.gone + Q.police + Q.gendarme;
  for (const k of ['police', 'gone', 'gendarme', 'gendarme', 'gone', 'gendarme']) if (n > corps && Q[k] > (k === 'gone' ? 1 : 0)) { const o = Math.min(n - corps, Q[k] - (k === 'gone' ? 1 : 0)); Q[k] -= o; n -= o; }
  if (corps < 6) Q.char = Math.min(1, Q.char); return Q;
}

/** arme d'un arrivant : le poing pour tout le monde, la kalachnikov, rare, seulement quand ça a vraiment chauffé */
export function armeDe(qui, niveau, alea = Math.random()) {
  if (qui === 'gone') return niveau >= 3 && alea < 0.22 ? 'ak' : 'poing';
  if (qui === 'gendarme') return alea < 0.3 && niveau >= 4 ? 'ak' : 'mp5';
  return 'poing';
}
export const PV = { gone: 70, costaud: 130, police: 95, gendarme: 135, helico: 900, char: 420 };
// dégâts d'une balle, balles par rafale, secondes entre deux balles, justesse
export const TIR = {
  poing: { dmg: 5, rafale: [2, 4], cadence: 0.42, juste: 0.5, portee: 55 },
  mp5: { dmg: 4, rafale: [4, 7], cadence: 0.12, juste: 0.36, portee: 60 },
  ak: { dmg: 7, rafale: [3, 5], cadence: 0.17, juste: 0.4, portee: 85 },
  bord: { dmg: 6, rafale: [5, 8], cadence: 0.14, juste: 0.24, portee: 130 }, // le tireur de l'hélicoptère
};
/** probabilité qu'une balle porte : distance, course du joueur, accroupi, au volant */
export function chance(arme, d, { vitesse = 0, accroupi = false, auVolant = false } = {}) {
  const T = typeof arme === 'string' ? TIR[arme] : arme; if (!T || d > T.portee) return 0; // (ou une arme décrite : fort/alerteRegles.js)
  let p = T.juste * (1 - 0.75 * (d / T.portee)); p *= 1 - 0.55 * Math.min(1, vitesse / 7); if (accroupi) p *= 0.75; if (auVolant) p *= 0.5; return Math.max(0.02, p);
}

/** Ce qu'on peut encaisser par seconde, tous tireurs confondus : dix tireurs ne tuent pas en une rafale. Les coups
 *  s'ajoutent et partent groupés (le serveur n'en prend qu'un toutes les 350 ms, 25 au plus). */
export function creerBourse() {
  let reste = 26, du = 0, t0 = -1, dernier = -1;
  return {
    prendre(dmg, t, niveau) { const max = 22 + niveau * 3, flux = 7 + niveau * 2.2; if (t0 >= 0) reste = Math.min(max, reste + (t - t0) * flux); t0 = t; const d = Math.min(dmg, reste); if (d <= 0.01) return 0; reste -= d; du += d; return d; },
    /** à envoyer maintenant (entier), ou 0 */
    sortir(t) { if (du < 1 || t - dernier < 0.4) return 0; const d = Math.min(25, Math.floor(du)); du -= d; dernier = t; return d; },
    vider() { du = 0; reste = 26; },
  };
}

/** RESTER PLANTÉ LÀ : au bout de `apres` secondes sans quitter un cercle de 7 m, quelqu'un arrive dans le dos */
export function creerSurplace({ rayon = 7, apres = 11 } = {}) {
  const S = { x: 0, z: 0, t: 0, tic(dt, x, z) { if (Math.hypot(x - S.x, z - S.z) > rayon) { S.x = x; S.z = z; S.t = 0; } S.t += dt; return S.t > apres; }, zero() { S.t = 0; } };
  return S;
}

/** SE DÉGAGER : la jauge monte à chaque appui (au plus 9 par seconde comptés), redescend toute seule. */
export function creerLutte(dur = 1) {
  const L = { k: 0, appuis: 0, dernier: -9, t: 0,
    appui(t) { if (t - L.dernier < 0.11) return L.k; L.dernier = t; L.appuis++; L.k = Math.min(1, L.k + 0.13 / dur); return L.k; },
    tic(dt) { L.t += dt; if (L.k < 1) L.k = Math.max(0, L.k - dt * 0.3); return L.k >= 1; } };
  return L;
}
// la bagarre, en secondes depuis la bousculade
export const BAGARRE = { chute: 0.55, poings: 1.25, pas: 0.92, poing: 5, desarme: 4.6, crosses: 6.1, pasCrosse: 0.95, crosse: 17, releve: 0.7 };

/** S'ABRITER : le meilleur des points proposés, ou null. `cache(p)` : de là, accroupi, le joueur ne me voit pas ;
 *  `depuis(p)` : le point à un pas (ou le même, debout) d'où je le vois, ou null. */
export function choisirAbri(points, moi, joueur, { cache, depuis, pris = [] }) {
  const L = points.map((p) => {
    const d = Math.hypot(p[0] - moi[0], p[1] - moi[1]), j = Math.hypot(p[0] - joueur[0], p[1] - joueur[1]);
    let s = d + Math.abs(j - 17) * 0.6; if (j < 7) s += 30; for (const q of pris) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2.2) s += 40; return [s, p];
  }).sort((a, b) => a[0] - b[0]);
  for (const [s, p] of L) { if (s > 60) break; if (!cache(p)) continue; const o = depuis(p); if (o) return { x: p[0], z: p[1], tx: o[0], tz: o[1], bas: o[0] === p[0] && o[1] === p[1] }; }
  return null;
}

/** dégâts d'un obus de char qui tombe à `d` mètres (le souffle s'entend de plus loin qu'il ne blesse) */
export const degatsObus = (d) => (d > 6.5 ? 0 : Math.round(25 * (1 - Math.max(0, d - 1.5) / 5.5)));
