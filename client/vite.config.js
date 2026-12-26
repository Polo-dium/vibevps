import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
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
        sons: fileURLToPath(new URL('./sons.html', import.meta.url)),
        voix: fileURLToPath(new URL('./voix.html', import.meta.url)),
      },
    },
  },
});
