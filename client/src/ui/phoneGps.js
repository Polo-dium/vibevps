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

// Seulement les catégories publiques explicites (pas de quêtes secrètes,
// objets à ramasser ou rumeurs). Les coordonnées inconnues restent floutées
// par la carte, comme dans la recherche normale.
export function activityCategory(poi) {
  const id = String(poi.id ?? '').toLowerCase();
  const nom = String(poi.nom ?? '').toLowerCase();
  if (/^(grand-prix|course|race|valange|choulans|drift|sarra-)/.test(id) || /\b(course|grand prix|drift|valange cup)\b/.test(nom)) return 'Courses';
  if (/^(arcade|petanque|parkour|peche|stand|guignol|theatre|roue|concert|lac-loisirs)/.test(id)) return 'Loisirs';
  if (/^(cafe-|bouchon|marche-|peniches)/.test(id)) return 'Sorties';
  if (/^(aeroport|ficelle-|velov-|gare-)/.test(id)) return 'Mobilité';
  return null;
}
