// le vol à part, sur son propre fil (vol/scene.js)
import './page.js';
import { creerVol } from './scene.js';
let V = null; const dire = (m) => self.postMessage(m);
self.addEventListener('unhandledrejection', (e) => dire({ t: 'note', e: String(e.reason?.stack ?? e.reason).slice(0, 400) }));
self.onmessage = ({ data: m }) => {
  try {
    if (m.t === 'init') V = creerVol(m, dire); else if (m.t === 'regard') V?.regard(m.dx, m.dy); else if (m.t === 'poser') V?.poser(m.etat); else if (m.t === 'libre') V?.libre(); else if (m.t === 'vu') V?.vu(); else if (m.t === 'attacher') V?.attacher(m.etat); else if (m.t === 'taille') V?.taille(m); else if (m.t === 'fermer') { V?.fermer(); self.close(); }
  } catch (e) { dire({ t: 'erreur', e: String(e?.stack ?? e).slice(0, 600) }); }
};
