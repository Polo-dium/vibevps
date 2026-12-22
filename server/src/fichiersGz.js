// Gros fichiers compressés UNE fois et gardés en mémoire (22/12/2026, test de
// charge) : la carte (5 Mo) était recompressée à chaque visite — vingt arrivées
// d'un coup occupaient un cœur entier et chacun attendait sa carte 7 s.
// Refait tout seul quand le fichier change (taille ou date).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { promisify } from 'node:util';

const gzip = promisify(zlib.gzip);
const cache = new Map(); // chemin → { cle, buf: Promise<Buffer> }

// Répond avec le fichier compressé et rend true ; false : à l'appelant de
// l'envoyer comme avant (client sans gzip, fichier absent, erreur).
export async function envoyerGz(req, res, file, type) {
  try {
    if (!req.acceptsEncodings('gzip')) return false;
    const st = await fs.promises.stat(file), cle = `${st.size}-${Math.floor(st.mtimeMs)}`;
    let c = cache.get(file);
    if (c?.cle !== cle) {
      c = { cle, buf: fs.promises.readFile(file).then((b) => gzip(b, { level: 9 })) };
      c.buf.catch(() => { if (cache.get(file) === c) cache.delete(file); });
      cache.set(file, c);
    }
    const buf = await c.buf;
    res.setHeader('ETag', `"${cle}-gz"`);
    res.setHeader('Vary', 'Accept-Encoding');
    res.type(type);
    if (req.fresh) { res.status(304).end(); return true; }
    res.setHeader('Content-Encoding', 'gzip'); // (compression() laisse passer ce qui l'est déjà)
    res.setHeader('Content-Length', buf.length);
    res.end(req.method === 'HEAD' ? undefined : buf);
    return true;
  } catch { return false; }
}
