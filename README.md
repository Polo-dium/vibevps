# Banc « arène sous la pluie » — ticket #16

Branche de données seulement (comme `osm-data`) : captures, mesures brutes et
scripts du banc pour la PR du ticket #16. Rien ici n'est déployé.

## Machine et réglages

- Chrome for Testing 158 headless, WebGL par ANGLE → **llvmpipe** (Mesa,
  LLVM 20, rendu LOGICIEL), Xeon 2,1 GHz, **2 cœurs**, pas de carte graphique.
- Fenêtre 1280×720, devicePixelRatio 1 → tampon 1280×720, pixelRatio 1.
- Palier Élevé imposé à la main (`lyon_quality=eleve`, `lyon_quality_manual=1`),
  rendu ciné actif (AO, bloom, étalonnage, MSAA).
- Résolution dynamique et coupure de l'AO FIGÉES pendant la mesure
  (`state.tournage = true`) : même échelle de rendu avant et après.
- Arène de Bellecour (orage permanent, `setRainFloor(0.85)`), pas de WebSocket :
  4 adversaires = mannequins injectés (`net.inject`, avatars Rocketbox, liseré
  adverse) aux mêmes places à chaque essai ; aucun vrai bot, aucune mort.

## Mesure

`node scripts/bench.mjs parcours <étiquette>` : chauffe = un passage complet
de 30 s (shaders, avatars, gouttes sur l'objectif accumulées), puis 2 passages
mesurés de 30 s sur le même trajet (caméra téléportée à chaque image d'après
l'horloge). Temps de trame = écart entre deux `requestAnimationFrame` (avec un
rendu logiciel, c'est le vrai coût de l'image). Deux lancements par version,
alternés (après, avant, après, avant), mesures regroupées.

| | images | médiane | 95e centile |
|---|---|---|---|
| avant (`8ed080f`) | 96 | 1 277 ms | 1 553 ms |
| après (`claude/arene-pluie-16`) | 108 | 1 118 ms | 1 411 ms |

Le compteur de FPS du HUD ment sous ~20 images/s (il cumule le `dt` plafonné à
50 ms) : ne pas s'y fier sur une machine aussi lente.

## Profil par poste (vue fixe, avant le correctif)

`mesures/profil-avant-*.json` — 8 s par réglage, ~7 images chacun (bruit ±5 %).
Ancien point de vue (-36, 0) face à l'est. Sans MSAA : −41 % ; sans post-
traitement (rendu direct) : −27 % ; sans transparents : −10 % ; sans ombres :
−7 % ; sans bloom : −5 % ; sans gouttes : −5 % ; sans AO ou sans étalonnage :
dans le bruit. MSAA ×2 : aucun gain sur llvmpipe.
Ce mode a besoin d'un accès temporaire au composeur (`get composer()` dans
l'API de post.js), retiré de la PR.

## Captures

Même point de vue (-20, 40) regard au sud, même heure forcée par l'arène,
HUD masqué. Pluie, grain et gouttes sont animés : des pixels changent partout
entre deux captures, seule la zone des adversaires est à comparer.
`zoom-loin.png` : adversaire à 43 m, pixels nettement rouges 25 → 51.
