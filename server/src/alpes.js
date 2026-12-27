// Les Alpes servies carreau par carreau : le paquet (37 Mo) reste sur le disque, on n'en lit que ce qu'on demande.
import fs from 'node:fs';
import path from 'node:path';
import { lireEntete } from '../../shared/alpes.js';

/** ouvre le paquet (rouvert s'il a changé) ; `dossiers` par ordre de préférence */
export function creerAlpes(dossiers) {
  let P = null, vu = 0;
  const paquet = () => {
    if (P && Date.now() - vu < 30000) return P; vu = Date.now();
    const f = dossiers.map((d) => path.join(d, 'alpes.pak')).find((x) => fs.existsSync(x)); if (!f) return (P = null);
    const s = fs.statSync(f); if (P && P.f === f && P.date === s.mtimeMs) return P;
    const fd = fs.openSync(f, 'r'), t = Buffer.alloc(8); fs.readSync(fd, t, 0, 8, 0); const e = Buffer.alloc(8 + t.readUInt32LE(4)); fs.readSync(fd, e, 0, e.length, 0);
    if (P) { const vieux = P.fd; setTimeout(() => fs.close(vieux, () => {}), 60000).unref(); }
    return (P = { f, fd, date: s.mtimeMs, J: lireEntete(e), version: `${Math.round(s.mtimeMs / 1000).toString(36)}${s.size.toString(36)}` });
  };
  return {
    paquet,
    monter(app) {
      app.get('/alpes/index.json', (req, res) => {
        const p = paquet(); res.setHeader('Cache-Control', 'no-cache'); if (!p) return res.status(404).end();
        res.json({ version: p.version, carreaux: p.J.idx.map(([, n]) => (n ? 1 : 0)).join('') });
      });
      app.get('/alpes/loin.bin', (req, res) => {
        const f = dossiers.map((d) => path.join(d, 'alpes-loin.bin')).find((x) => fs.existsSync(x)); if (!f) return res.status(404).end();
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.type('application/octet-stream').sendFile(f);
      });
      app.get(/^\/alpes\/t\/(\d+)_(\d+)\.bin$/, (req, res) => {
        const p = paquet(), i = +req.params[0], j = +req.params[1]; if (!p || i >= p.J.nx || j >= p.J.nz) return res.status(404).end();
        const [pos, n] = p.J.idx[j * p.J.nx + i]; if (!n) return res.status(404).end();
        const b = Buffer.alloc(n); fs.read(p.fd, b, 0, n, p.J.debut + pos, (e) => { if (e) return res.status(500).end(); res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); res.type('application/octet-stream').send(b); });
      });
    },
  };
}
