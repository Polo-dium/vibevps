// JETON GOOGLE : vérifie le jeton d'identité rendu par le bouton Google (JWT signé RS256) — sans dépendance.
// Contrôles demandés par Google : signature avec SES clés publiques, `aud` = notre jeu, `iss` = Google, `exp` pas passé.
import crypto from 'node:crypto';

const CLES = 'https://www.googleapis.com/oauth2/v3/certs', EMETTEURS = new Set(['accounts.google.com', 'https://accounts.google.com']);
let cache = { cles: [], fin: 0 };
async function clesGoogle(forcer) {
  if (!forcer && Date.now() < cache.fin) return cache.cles;
  const r = await fetch(CLES, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`clés Google : ${r.status}`);
  const age = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1]) || 3600;
  cache = { cles: (await r.json()).keys ?? [], fin: Date.now() + Math.min(age, 86400) * 1000 }; return cache.cles;
}
const lire = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/** → { sub, exp } ; lève une erreur si le jeton n'est pas pour nous */
export async function verifierJeton(jeton, client, { cles = clesGoogle, maintenant = Date.now() } = {}) {
  if (!client) throw new Error('connexion Google non configurée');
  if (typeof jeton !== 'string' || jeton.length > 6000) throw new Error('jeton illisible');
  const [t, c, s, reste] = jeton.split('.'); if (!t || !c || !s || reste !== undefined) throw new Error('jeton illisible');
  const tete = lire(t), corps = lire(c); if (tete.alg !== 'RS256' || typeof tete.kid !== 'string') throw new Error('signature non prise en charge');
  let jwk = (await cles(false)).find((k) => k.kid === tete.kid); jwk ??= (await cles(true)).find((k) => k.kid === tete.kid); // (Google change ses clés régulièrement)
  if (!jwk) throw new Error('clé inconnue');
  if (!crypto.verify('RSA-SHA256', Buffer.from(`${t}.${c}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw new Error('signature fausse');
  if (corps.aud !== client) throw new Error('jeton destiné à une autre application');
  if (!EMETTEURS.has(corps.iss)) throw new Error('émetteur inconnu');
  if (!(Number(corps.exp) * 1000 > maintenant)) throw new Error('jeton périmé');
  if (typeof corps.sub !== 'string' || !corps.sub) throw new Error('jeton sans compte');
  return { sub: corps.sub, exp: Number(corps.exp) * 1000 };
}
