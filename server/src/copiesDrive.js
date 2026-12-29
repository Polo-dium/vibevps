// COPIES DE LA BASE SUR LE DRIVE DE POLO (29/12/2026) : chaque copie du jour (sauvegardeBase.js) part chiffrée (coffre.js).
// Rien ne part tant que `node tools/copies-drive.mjs relier` n'a pas été fait sur le serveur (docs/COPIES-DRIVE.md).
// Droit demandé à Google : `drive.file`, les seuls fichiers créés par cet outil ; le reste du Drive lui est invisible.
// Réglages dans server/data/copies-drive.json (lisible par le seul compte du serveur, jamais versionné).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fermer } from './coffre.js';
import { aGarder, dateDe } from '../../shared/sauvegardeBase.js';

export const FIN = '.coffre', DOSSIER = 'Vibe Lyon - copies de la base', DROIT = 'https://www.googleapis.com/auth/drive.file';
const G = { jeton: 'https://oauth2.googleapis.com/token', api: 'https://www.googleapis.com' }, attendre = (ms) => new Promise((r) => setTimeout(r, ms));
export const cheminReglages = (data) => path.join(data, 'copies-drive.json');
export function lireReglages(data) { try { const r = JSON.parse(fs.readFileSync(cheminReglages(data), 'utf8')); return r.renouvellement && r.cle ? r : null; } catch { return null; } }
export function ecrireReglages(data, r) { const f = cheminReglages(data), t = `${f}.${process.pid}`; fs.writeFileSync(t, JSON.stringify(r, null, 2), { mode: 0o600 }); fs.renameSync(t, f); }

/** `google` : autres adresses (tests) */
export function creerDrive(reglages, { google = G } = {}) {
  let acces = null, fin = 0;
  async function jeton() {
    if (acces && Date.now() < fin) return acces; const r = await fetch(google.jeton, { method: 'POST', body: new URLSearchParams({ client_id: reglages.client, client_secret: reglages.secret, grant_type: 'refresh_token', refresh_token: reglages.renouvellement }), signal: AbortSignal.timeout(20_000) }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error === 'invalid_grant' ? 'Google a retiré l’autorisation : refaire « node tools/copies-drive.mjs relier »' : `Google refuse le jeton (${r.status} ${j.error ?? ''})`), { arefaire: j.error === 'invalid_grant' });
    acces = j.access_token; fin = Date.now() + Math.max(60, (j.expires_in ?? 3600) - 120) * 1000; return acces;
  }
  async function appel(url, o = {}, essais = 3) {
    for (let n = 0; ; n++) {
      let r, err; try { r = await fetch(url.startsWith('http') ? url : google.api + url, { ...o, headers: { ...o.headers, Authorization: `Bearer ${await jeton()}` }, signal: AbortSignal.timeout(o.temps ?? 30_000) }); } catch (e) { if (e.arefaire) throw e; err = e; }
      if (r?.ok) return r; const encore = err || r.status >= 500 || r.status === 429; if (!encore || n >= essais - 1) throw err ?? new Error(`Drive : ${r.status} ${(await r.text()).slice(0, 200)}`); await attendre(1000 * 2 ** n);
    }
  }
  const cherche = (q, champs) => `/drive/v3/files?${new URLSearchParams({ q, fields: `nextPageToken,files(${champs})`, pageSize: '200', spaces: 'drive' })}`;
  async function dossier() {
    if (reglages.dossier) { try { const j = await (await appel(`/drive/v3/files/${reglages.dossier}?fields=id,trashed`)).json(); if (!j.trashed) return j.id; } catch (e) { if (!/ 404 /.test(e.message)) throw e; } } // (jeté ou effacé : on en refait un)
    const j = await (await appel('/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DOSSIER, mimeType: 'application/vnd.google-apps.folder' }) })).json(); reglages.dossier = j.id; return j.id;
  }
  async function liste() { const d = await dossier(), L = []; let suite = ''; do { const j = await (await appel(cherche(`'${d}' in parents and trashed = false`, 'id,name,size') + (suite && `&pageToken=${encodeURIComponent(suite)}`))).json(); L.push(...j.files); suite = j.nextPageToken; } while (suite); return L.filter((f) => f.name.endsWith(FIN) && dateDe(f.name.slice(0, -FIN.length)) != null).sort((a, b) => (a.name < b.name ? 1 : -1)); }
  /** envoie une copie chiffrée, contrôle ce que Drive a reçu, puis seulement fait le ménage des plus vieilles */
  async function envoyer(fichier) {
    const nom = path.basename(fichier) + FIN, corps = fermer(await fs.promises.readFile(fichier), reglages.cle), md5 = crypto.createHash('md5').update(corps).digest('hex'), d = await dossier();
    let recu = null; for (let n = 0; !recu; n++) try { // (session neuve à chaque essai : une copie tient en un envoi)
      const s = await appel('/upload/drive/v3/files?uploadType=resumable&fields=id,md5Checksum', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(corps.length) }, body: JSON.stringify({ name: nom, parents: [d] }) });
      recu = await (await appel(s.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: corps, temps: 600_000 }, 1)).json();
    } catch (e) { if (e.arefaire || n >= 2) throw e; await attendre(2000 * 2 ** n); }
    if (recu.md5Checksum !== md5) { await appel(`/drive/v3/files/${recu.id}`, { method: 'DELETE' }).catch(() => {}); throw new Error('la copie reçue par Drive n’est pas la bonne'); }
    const L = await liste(), S = aGarder(L.map((f) => f.name.slice(0, -FIN.length))); for (const f of L) if (f.id !== recu.id && (f.name === nom || !S.has(f.name.slice(0, -FIN.length)))) await appel(`/drive/v3/files/${f.id}`, { method: 'DELETE' });
    return { nom, octets: corps.length };
  }
  const telecharger = async (id) => Buffer.from(await (await appel(`/drive/v3/files/${id}?alt=media`, { temps: 600_000 })).arrayBuffer());
  return { envoyer, liste, telecharger, jeton };
}

let enCours = false;
/** à appeler de temps en temps : envoie la dernière copie locale si Drive ne l'a pas. → true, false (rien à faire) ou lève */
export async function envoyerSiBesoin(data, dossierCopies, options) {
  const r = lireReglages(data); if (!r || enCours) return false; let l = []; try { l = fs.readdirSync(dossierCopies); } catch { return false; }
  const nom = l.filter((n) => dateDe(n) != null).sort().at(-1); if (!nom || r.dernier === nom || Date.now() - (r.essai ?? 0) < 3600_000) return false; enCours = true;
  const noter = (o) => { const x = lireReglages(data); if (x) ecrireReglages(data, { ...x, ...o }); }; // (relu : « relier » a pu passer entre-temps)
  try { noter({ essai: Date.now() }); const e = await creerDrive(r, options).envoyer(path.join(dossierCopies, nom)); noter({ dernier: nom, quand: Date.now(), dossier: r.dossier, erreur: null, essai: 0 }); console.log(`☁️ Copie de la base envoyée sur le Drive : ${e.nom} (${(e.octets / 1e6).toFixed(1)} Mo)`); return true; } catch (e) { noter({ erreur: e.message }); throw e; } finally { enCours = false; }
}
/** plus rien n'arrive sur le Drive depuis `jours` : le motif, sinon null */
export function enPanne(data, jours = 3, now = Date.now()) { const r = lireReglages(data); return r && now - (r.quand ?? r.relie ?? now) > jours * 86_400_000 ? r.erreur ?? 'aucun envoi réussi' : null; }
