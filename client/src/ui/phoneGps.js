// Téléphone : progression locale, par compte, sans données personnelles.
export const GPS_UNLOCK = 10;
export const GPS_NOTICE = "Marre de regarder ton téléphone ? Découvre les lunettes GPS : ton trajet directement sous les yeux !";
const key = (account) => 'vibevps_gps_v1:' + encodeURIComponent(String(account ?? 'guest'));
export function createGpsProgress(storage, getAccount) {
  let account, data;
  function load() {
    const next = key(getAccount());
    if (next === account) return;
    account = next;
    try {
      const raw = JSON.parse(storage.getItem(account) || '{}');
      data = { ids: Array.isArray(raw.ids) ? [...new Set(raw.ids.filter(x => typeof x === 'string'))].slice(0, GPS_UNLOCK) : [], glasses: raw.glasses === true };
    } catch { data = { ids: [], glasses: false }; }
    if (data.ids.length < GPS_UNLOCK) data.glasses = false;
  }
  function save() { try { storage.setItem(account, JSON.stringify(data)); } catch {} }
  function snapshot() { load(); return { count: data.ids.length, unlocked: data.ids.length >= GPS_UNLOCK, glasses: data.glasses }; }
  function record(id) {
    load();
    if (typeof id !== 'string' || !id || data.ids.includes(id) || data.ids.length >= GPS_UNLOCK) return false;
    data.ids.push(id); save();
    return data.ids.length === GPS_UNLOCK;
  }
  function setGlasses(on) {
    load();
    data.glasses = Boolean(on && data.ids.length >= GPS_UNLOCK);
    save(); return data.glasses;
  }
  return { snapshot, record, setGlasses };
}

// Taille de la carte : plein écran d'abord (demande de Polo, 17/12/2026),
// puis le dernier choix du joueur.
const TAILLE = 'lyon_carte_taille';
export function mapSize(storage) {
  return {
    get() { try { return storage.getItem(TAILLE) === 'telephone'; } catch { return false; } },
    set(small) { try { storage.setItem(TAILLE, small ? 'telephone' : 'plein'); } catch { /* plein */ } },
  };
}

// Seulement les catégories publiques explicites (pas de quêtes secrètes,
// objets à ramasser ou rumeurs). Les coordonnées inconnues restent floutées
// par la carte, comme dans la recherche normale.
export function activityCategory(poi) {
  const id = String(poi.id ?? '').toLowerCase();
  const nom = String(poi.nom ?? '').toLowerCase();
  if (/^(grand-prix|course|race|route-depart|valange|choulans|drift|sarra-)/.test(id) || /\b(course|grand prix|drift|valange cup)\b/.test(nom)) return 'Courses';
  if (/^(arcade|petanque|parkour|peche|stand|guignol|theatre|roue|concert|embarcadere|avion-rc|motoneiges|atelier-canuts)/.test(id)) return 'Loisirs';
  if (/^(cafe-|boutique-|bouchon$|marche-|peniches|sucre$)/.test(id)) return 'Sorties';
  if (/^(autoroute-|aeroport|ficelle|velov-|motos$|gare-|train-|remontee-)/.test(id)) return 'Mobilité';
  return null;
}

// Lieux par catégorie, du plus proche au plus loin (`ou` : position AFFICHÉE,
// floue tant que le lieu n'est pas découvert). Un même nom (les stations
// Vélo'v, les portes du Café des Gones) n'apparaît qu'une fois : le plus proche.
export function listActivities(pois, p, ou = (q) => q) {
  const d = (q) => { if (!p) return 0; const o = ou(q); return Math.hypot(o.x - p.x, o.z - p.z); };
  const groups = new Map(), vus = new Set();
  const tri = pois.filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z)).sort((a, b) => d(a) - d(b));
  for (const q of tri) {
    const c = activityCategory(q);
    if (!c || vus.has(c + q.nom)) continue;
    vus.add(c + q.nom);
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(q);
  }
  return new Map(['Loisirs', 'Sorties', 'Courses', 'Mobilité'].filter((c) => groups.has(c)).map((c) => [c, groups.get(c)]));
}
