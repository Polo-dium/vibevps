// Banc commun : Chrome headless (SwiftShader), connexion, entrée dans l'arène.
import { chromium } from 'playwright-core';

export const BASE = process.env.BASE ?? 'http://localhost:3000';
export const W = Number(process.env.W ?? 1280), H = Number(process.env.H ?? 720);

export async function launch() {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit',
      '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    ],
  });
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  return { browser, context };
}

// Joueur de banc enregistré une fois ; palier Élevé imposé « à la main »
// (pas de descente automatique), langue française.
export async function openGame(context, auth, { ws = false } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  if (!ws) {
    // Pas de serveur de jeu temps réel : pas de vrais bots qui tirent, de
    // mort ou de killcam au milieu de la mesure. Les adversaires sont des
    // mannequins injectés (net.inject), toujours aux mêmes places.
    await page.routeWebSocket(/\/ws$/, () => {});
  }
  await page.addInitScript((a) => {
    localStorage.setItem('vibevps_auth', JSON.stringify(a));
    localStorage.setItem('lyon_quality', a.__q ?? 'eleve');
    localStorage.setItem('lyon_quality_manual', '1');
    localStorage.setItem('lyon_lang', 'fr');
    localStorage.setItem('lyon_clips', '0');
    localStorage.setItem('lyon_tuto_done', '1');
    if (a.__phase != null) globalThis.__forcePhase = a.__phase;
  }, { ...auth, __q: process.env.Q ?? 'eleve', __phase: process.env.PHASE != null ? Number(process.env.PHASE) : null });
  await page.goto(`${BASE}/?debug${process.env.QS ?? ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#home-play', { state: 'visible', timeout: 120000 });
  await page.$eval('#home-play', (b) => b.click());
  await page.waitForFunction(() => window.__game?.hifi, null, { timeout: 600000, polling: 1000 });
  return page;
}

export async function enterArena(page) {
  await page.evaluate(() => {
    const g = window.__game;
    g.hifi.enter('arcade', 'Bellecour');
    g.state.tournage = true; // fige la résolution dynamique et l'AO (mesure à réglages constants)
  });
}
