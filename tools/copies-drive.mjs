// COPIES CHIFFRÉES DE LA BASE SUR GOOGLE DRIVE (server/src/copiesDrive.js). À lancer sur le serveur. Mode d'emploi : docs/COPIES-DRIVE.md
//   relier            autorise ce serveur, montre la phrase de secours, envoie une première copie et la relit
//   etat | liste      où on en est | les copies présentes sur le Drive
//   envoyer           envoie tout de suite la dernière copie du serveur
//   recuperer <nom>   reprend une copie du Drive (demande la phrase) ; ensuite tools/restaurer-base.mjs
//   ouvrir <fichier>  la même chose avec un fichier .coffre téléchargé à la main, sur n'importe quel ordinateur
//   couper            n'envoie plus rien (les copies du Drive restent)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { clePublique, nouvellePhrase, ouvrir } from '../server/src/coffre.js';
import { DROIT, FIN, cheminReglages, creerDrive, ecrireReglages, lireReglages } from '../server/src/copiesDrive.js';
import { dateDe } from '../shared/sauvegardeBase.js';

const data = process.env.LYON_DATA || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'data'), copies = path.join(data, 'sauvegardes'), [quoi = 'etat', arg] = process.argv.slice(2), RETOUR = 'http://127.0.0.1:53682';
const autres = process.env.FAUX_GOOGLE ? { google: { jeton: `${process.env.FAUX_GOOGLE}/token`, api: process.env.FAUX_GOOGLE } } : undefined; // (tests)
const lignes = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY }), file = [], attente = []; let cacher = false;
const ecrire = lignes._writeToOutput?.bind(lignes); lignes._writeToOutput = (s) => { if (!cacher) ecrire?.(s); }; lignes.on('line', (l) => (attente.length ? attente.shift()(l) : file.push(l)));
async function demander(q, secret = false) { process.stdout.write(q); cacher = secret; const l = file.length ? file.shift() : await new Promise((r) => attente.push(r)); cacher = false; if (secret) process.stdout.write('\n'); return l.trim(); }
const mourir = (m) => { console.error(`\n✖ ${m}`); process.exit(1); }, reglages = () => lireReglages(data) ?? mourir('Pas encore relié : node tools/copies-drive.mjs relier');
const derniere = () => fs.existsSync(copies) ? fs.readdirSync(copies).filter((n) => dateDe(n) != null).sort().at(-1) : null;
function ranger(coffre, nom, phrase, ou) { const gz = ouvrir(coffre, phrase); fs.mkdirSync(ou, { recursive: true, mode: 0o700 }); const f = path.join(ou, nom); fs.writeFileSync(f, gz, { mode: 0o600 }); return f; }

const ACTIONS = {
  async relier() {
    console.log('\n1. Dans la console Google Cloud, crée un identifiant OAuth « Application de bureau » (docs/COPIES-DRIVE.md).\n   Ce que tu tapes ici reste sur ce serveur.\n');
    const client = await demander('ID client : '), secret = await demander('Code secret du client (rien ne s’affiche) : ', true); if (!/\.apps\.googleusercontent\.com$/.test(client)) mourir('Cet ID client ne ressemble pas à ceux de Google (…apps.googleusercontent.com).');
    const verif = crypto.randomBytes(48).toString('base64url'), etat = crypto.randomBytes(16).toString('base64url'), url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: client, redirect_uri: RETOUR, response_type: 'code', scope: DROIT, code_challenge: crypto.createHash('sha256').update(verif).digest('base64url'), code_challenge_method: 'S256', state: etat, access_type: 'offline', prompt: 'consent' })}`;
    console.log(`\n2. Ouvre ce lien dans ton navigateur, choisis ton compte et accepte :\n\n${url}\n\n   À la fin, la page dira qu’elle est inaccessible : c’est normal. Copie l’adresse affichée en haut du navigateur.\n`);
    const colle = await demander('Adresse copiée : '); let p; try { p = new URL(colle).searchParams; } catch { mourir('Ce n’est pas une adresse.'); } if (p.get('error')) mourir(`Google dit : ${p.get('error')}`); if (p.get('state') !== etat) mourir('Cette adresse ne vient pas de ce lien-là : recommence.');
    const r = await fetch(autres?.google.jeton ?? 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: client, client_secret: secret, code: p.get('code') ?? '', code_verifier: verif, grant_type: 'authorization_code', redirect_uri: RETOUR }) }), j = await r.json().catch(() => ({})); if (!r.ok || !j.refresh_token) mourir(`Google refuse : ${j.error_description ?? j.error ?? r.status}`); if (!String(j.scope ?? DROIT).split(' ').includes(DROIT)) mourir('La case de l’accès à Drive n’a pas été cochée : recommence.');
    const phrase = nouvellePhrase(); console.log(`\n3. TA PHRASE DE SECOURS. Elle seule rouvre les copies. Elle ne sera plus jamais montrée et n’est pas gardée ici.\n   Range-la dans ton gestionnaire de mots de passe, pas sur ce serveur, pas dans une conversation.\n\n      ${phrase}\n`);
    let ok = false; for (let n = 0; n < 5 && !ok; n++) { ok = clePublique(await demander('Recopie-la pour vérifier : ')) === clePublique(phrase); if (!ok) console.log('   Ce n’est pas la même.'); } if (!ok) mourir('Rien n’a été changé.');
    const R = { client, secret, renouvellement: j.refresh_token, cle: clePublique(phrase), relie: Date.now() }, D = creerDrive(R, autres), nom = derniere();
    if (nom) { console.log('\n4. Première copie…'); const e = await D.envoyer(path.join(copies, nom)), f = (await D.liste()).find((x) => x.name === e.nom); if (!ouvrir(await D.telecharger(f.id), phrase).equals(fs.readFileSync(path.join(copies, nom)))) mourir('La copie relue n’est pas la bonne : rien n’a été changé.'); Object.assign(R, { dernier: nom, quand: Date.now() }); console.log(`   ✔ ${e.nom} envoyée, retéléchargée et rouverte.`); } else console.log('\n4. Aucune copie sur ce serveur pour l’instant : la première partira toute seule.');
    ecrireReglages(data, R); console.log('\n✔ C’est relié. Une copie chiffrée partira chaque jour, sans redémarrer le jeu.');
  },
  async etat() { const r = lireReglages(data); if (!r) { console.log('Pas relié. node tools/copies-drive.mjs relier'); return; } console.log(`Relié le ${new Date(r.relie).toLocaleString('fr-FR')}\nDernier envoi : ${r.quand ? `${r.dernier}, le ${new Date(r.quand).toLocaleString('fr-FR')}` : 'aucun'}\nDernière copie du serveur : ${derniere() ?? 'aucune'}${r.erreur ? `\nDernière erreur : ${r.erreur}` : ''}`); },
  async liste() { const L = await creerDrive(reglages(), autres).liste(); console.log(L.length ? L.map((f) => `${f.name}   ${(f.size / 1e6).toFixed(1)} Mo`).join('\n') : 'Aucune copie sur le Drive.'); },
  async envoyer() { const r = reglages(), nom = derniere() ?? mourir('Aucune copie sur ce serveur pour l’instant.'), e = await creerDrive(r, autres).envoyer(path.join(copies, nom)); ecrireReglages(data, { ...r, dernier: nom, quand: Date.now(), erreur: null }); console.log(`✔ ${e.nom} (${(e.octets / 1e6).toFixed(1)} Mo)`); },
  async recuperer() { const D = creerDrive(reglages(), autres), f = (await D.liste()).find((x) => x.name === arg || x.name === arg + FIN) ?? mourir(`Copie inconnue : ${arg ?? '(donne un nom, voir « liste »)'}`), c = await D.telecharger(f.id), nom = f.name.slice(0, -FIN.length); ranger(c, nom, await demander('Phrase de secours (rien ne s’affiche) : ', true), copies); console.log(`✔ Récupérée. Pour la remettre, jeu arrêté : node tools/restaurer-base.mjs ${nom}`); },
  async ouvrir() { if (!arg || !fs.existsSync(arg)) mourir('Donne le fichier .coffre.'); const f = ranger(fs.readFileSync(arg), path.basename(arg).replace(FIN, ''), await demander('Phrase de secours (rien ne s’affiche) : ', true), copies); console.log(`✔ Rouverte : ${f}\nPour la remettre, jeu arrêté : node tools/restaurer-base.mjs ${path.basename(f)}`); },
  async couper() { fs.rmSync(cheminReglages(data), { force: true }); console.log('✔ Plus rien ne partira. Retire aussi l’accès dans ton compte Google : myaccount.google.com/permissions'); },
};
try { await (ACTIONS[quoi] ?? (() => mourir(`Commandes : ${Object.keys(ACTIONS).join(', ')}`)))(); process.exit(0); } catch (e) { mourir(e.message); }
