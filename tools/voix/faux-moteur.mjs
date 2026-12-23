#!/usr/bin/env node
// Faux Pocket TTS pour les essais sans Internet : mêmes routes (/health, /tts), un
// son de 2 s envoyé en flux sur 0,6 s. Avec FAUX_SON=fichier.wav (24 kHz mono) il
// envoie ce fichier. Voir tools/test-voix-flux.mjs.
import http from 'node:http';
import fs from 'node:fs';
const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
const son = process.env.FAUX_SON ? fs.readFileSync(process.env.FAUX_SON).subarray(44) : (() => {
  const b = Buffer.alloc(96000);
  for (let i = 0; i < 48000; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 0.05) * Math.abs(Math.sin(i / 2400))), i * 2);
  return b;
})();
http.createServer(async (req, res) => {
  if (req.url === '/health') return res.end('{}');
  for await (const _ of req) { /* le formulaire */ }
  const t = Buffer.alloc(44);
  t.write('RIFF'); t.writeUInt32LE(0xffffffff, 4); t.write('WAVEfmt ', 8); t.writeUInt32LE(16, 16); t.writeUInt16LE(1, 20); t.writeUInt16LE(1, 22);
  t.writeUInt32LE(24000, 24); t.writeUInt32LE(48000, 28); t.writeUInt16LE(2, 32); t.writeUInt16LE(16, 34); t.write('data', 36); t.writeUInt32LE(0xffffffff, 40);
  res.write(t.subarray(0, 20)); res.write(t.subarray(20)); // en-tête coupé en deux, comme sur un vrai réseau
  const pas = 9601; // impair : un échantillon à cheval sur deux morceaux
  for (let o = 0; o < son.length; o += pas) { res.write(son.subarray(o, o + pas)); await new Promise((r) => setTimeout(r, 60)); }
  res.end();
}).listen(port, '127.0.0.1');
process.on('SIGTERM', () => process.exit(0));
