import base from './vite.config.js';
const b = typeof base === 'function' ? base({ command: 'serve', mode: 'development' }) : base;
const proxy = JSON.parse(JSON.stringify(b.server?.proxy ?? {}).replaceAll('3000', '3070'));
export default { ...b, cacheDir: '/tmp/integ/.vite', server: { ...(b.server ?? {}), port: 5253, strictPort: true, host: true, proxy, fs: { strict: false } } };
