import base from './vite.config.js';
export default { ...base, cacheDir: '/tmp/vite-decor', server: { port: 5203, strictPort: true, hmr: false, fs: { allow: ['/'] }, proxy: { '/api': 'http://localhost:3000', '/ws': { target: 'ws://localhost:3000', ws: true } } } };
