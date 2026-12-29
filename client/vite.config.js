import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

// liste de tout ce que le jeu peut charger, avec les poids : « Tout télécharger » (src/ui/telecharger.js)
const listeDesFichiers = () => {
  let sortie = 'dist';
  return {
    name: 'liste-des-fichiers', apply: 'build', configResolved: (c) => { sortie = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const L = [], voir = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name), r = '/' + path.relative(sortie, f).split(path.sep).join('/'); if (e.isDirectory()) { if (!/^\/(voix\/essais?|gnm|pano|clips)$/.test(r)) voir(f); } else if (!/\.(html|map|md|txt)$|^\/(fichiers|lyon-osm)\.json$|^\/(robots|favicon)/.test(r)) L.push([r, fs.statSync(f).size]); } };
      voir(sortie); fs.writeFileSync(path.join(sortie, 'fichiers.json'), JSON.stringify(L.sort((a, b) => (a[0] < b[0] ? -1 : 1))));
    },
  };
};

export default defineConfig({
  plugins: [listeDesFichiers(), { name: 'monde-isole', configureServer: (s) => { s.middlewares.use((q, r, suite) => { if (/[?&]iso=1/.test(q.url)) r.setHeader('Document-Isolation-Policy', 'isolate-and-credentialless'); suite(); }); } }], // (comme server/src/index.js)
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/alpes': 'http://localhost:3000', // (paquet découpé par le serveur : server/src/alpes.js)
      '/ws': { target: 'ws://localhost:3000', ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // pages construites : le jeu + le banc de destruction (/destruction.html,
      // prototype à part, rien n'est chargé par le jeu)
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        destruction: fileURLToPath(new URL('./destruction.html', import.meta.url)),
        labo: fileURLToPath(new URL('./labo.html', import.meta.url)),
        gnm: fileURLToPath(new URL('./gnm/index.html', import.meta.url)), // banc du portrait de Dédé
        essais: fileURLToPath(new URL('./essais.html', import.meta.url)),
        sons: fileURLToPath(new URL('./sons.html', import.meta.url)),
        voix: fileURLToPath(new URL('./voix.html', import.meta.url)),
      },
    },
  },
});
