import test from 'node:test'; import assert from 'node:assert/strict';
Object.assign(globalThis, { window: {}, location: { search: '' }, document: { body: null }, addEventListener() {} }); Object.defineProperty(globalThis, 'navigator', { value: { userAgent: '', webdriver: false }, configurable: true });
const { deduire } = await import('../client/src/player/entree.js');
const UA = { win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', android: 'Mozilla/5.0 (Linux; Android 16; SM-F966B)', dex: 'Mozilla/5.0 (X11; Linux x86_64)', ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' };
test('doigt ou souris au chargement', () => {
  const d = (o) => { const r = deduire({ grossier: false, touche: false, fin: false, memo: false, ua: UA.win, ...o }); return `${r.tactile ? 'T' : '-'}${r.mobile ? 'M' : '-'}${r.doigt ? 'D' : '-'}`; };
  assert.equal(d({ fin: true }), '---', 'PC ordinaire'); assert.equal(d({ fin: true, touche: true }), 'T--', 'PC à écran tactile : souris, budget de PC');
  assert.equal(d({ grossier: true, touche: true, ua: UA.android }), 'TMD', 'téléphone'); assert.equal(d({ grossier: true, touche: true, ua: UA.ipad }), 'TMD', 'iPad');
  assert.equal(d({ fin: true, touche: true, ua: UA.dex }), 'TMD', 'DeX : budget de téléphone, la première souris basculera'); assert.equal(d({ fin: true, touche: true, ua: UA.dex, memo: true }), 'TM-', 'DeX, la fois suivante');
});
