// COFFRE (29/12/2026) : chiffre les copies de la base avant qu'elles quittent le serveur. Le serveur ne garde que de quoi
// FERMER (une clé publique) : ni lui, ni qui le volerait, ni Google ne peuvent rouvrir une copie. La clé qui ouvre se
// retrouve à partir de la PHRASE DE SECOURS, montrée une seule fois à Polo. Aucune dépendance : node:crypto.
//   fichier : 'VLB1' | clé éphémère X25519 (32) | iv (12) | sceau GCM (16) | données (AES-256-GCM)
import crypto from 'node:crypto';

const MAGIE = Buffer.from('VLB1'), ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', SEL = 'vibe-lyon-copies-v1', PRIV = Buffer.from('302e020100300506032b656e04220420', 'hex'), PUB = Buffer.from('302a300506032b656e032100', 'hex');
const privee = (b) => crypto.createPrivateKey({ key: Buffer.concat([PRIV, b]), format: 'der', type: 'pkcs8' }), publique = (b) => crypto.createPublicKey({ key: Buffer.concat([PUB, b]), format: 'der', type: 'spki' }), brute = (k) => k.export({ format: 'der', type: 'spki' }).subarray(-32);
/** 28 caractères sans 0 ni O, 1 ni I : 140 bits */
export const nouvellePhrase = () => Array.from({ length: 7 }, () => Array.from({ length: 4 }, () => ALPHA[crypto.randomInt(32)]).join('')).join('-');
export const normaliser = (p) => String(p).toUpperCase().replace(/[^0-9A-Z]/g, '');
const cleDe = (phrase) => privee(crypto.scryptSync(normaliser(phrase), SEL, 32, { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 28 }));
/** ce que le serveur garde (base64) */
export const clePublique = (phrase) => brute(crypto.createPublicKey(cleDe(phrase))).toString('base64');
const cleAes = (moi, autre, eph, dest) => Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: moi, publicKey: autre }), Buffer.concat([eph, dest]), 'vibe-lyon-coffre', 32));

export function fermer(donnees, pub64) {
  const dest = Buffer.from(pub64, 'base64'); if (dest.length !== 32) throw new Error('clé publique illisible');
  const e = crypto.generateKeyPairSync('x25519'), eph = brute(e.publicKey), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', cleAes(e.privateKey, publique(dest), eph, dest), iv); c.setAAD(MAGIE);
  const corps = c.update(donnees); c.final(); return Buffer.concat([MAGIE, eph, iv, c.getAuthTag(), corps]);
}
export function ouvrir(coffre, phrase) {
  if (coffre.length < 64 || !coffre.subarray(0, 4).equals(MAGIE)) throw new Error('ce fichier n’est pas une copie chiffrée du jeu');
  const eph = coffre.subarray(4, 36), k = cleDe(phrase), dest = brute(crypto.createPublicKey(k)), d = crypto.createDecipheriv('aes-256-gcm', cleAes(k, publique(eph), eph, dest), coffre.subarray(36, 48)); d.setAAD(MAGIE); d.setAuthTag(coffre.subarray(48, 64));
  try { return Buffer.concat([d.update(coffre.subarray(64)), d.final()]); } catch { throw new Error('mauvaise phrase de secours, ou fichier abîmé'); }
}
