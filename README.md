# Banc « voitures » — branche de données de la PR voitures / drift

Rien ici n'est déployé : captures, mesures brutes et scripts du banc.

## Machine

Chrome headless, WebGL par ANGLE → **llvmpipe** (rendu logiciel), 2 cœurs, pas
de carte graphique. Les temps de trame absolus ne valent rien ; seuls les
écarts avant / après et les compteurs (draw calls, triangles) comptent.

## Concordance des voies (`scripts/city.mjs concord2`)

Un point tous les 2 m sur chaque voie du trafic ; une voiture de 4,4 × 1,76 m
(rectangle orienté) y est posée et testée contre les voitures garées
(rectangles orientés réels, parked.js) et les colliders hauts (> 1 m).

| | points de voie | dans une voiture garée | dans un obstacle haut |
|---|---|---|---|
| avant (voies à 1,45 m de l'axe, stationnement de prod) | 40 736 | 14,8 % | 6,7 % |
| après | 39 028 | **0,02 %** | 5,4 % |

Le stationnement (1 609 → 1 252 voitures) perd celles qui étaient garées sur la
chaussée d'une AUTRE rue. Les obstacles hauts restants : coins de façade
coupés aux carrefours (~45 %) et boîtes AABB des murs en biais.

## Rendu (`scripts/city.mjs perf`, rue avec stationnement, 960 × 540)

| | draw calls | triangles | trame médiane |
|---|---|---|---|
| Moyen avant | 655 | 1,57 M | 1 314 ms |
| Moyen après | 543 | 1,48 M | 1 319 ms |
| Élevé avant | – | – | 3 391 ms |
| Élevé après | – | – | 2 919 ms |

(Au palier Élevé, le compteur de draw calls n'est pas lisible par ce banc.)

## Conduite

`mesures/physique.txt` : essais Node scriptés de `stepCar` (60 i/s). Entrée en
glisse au frein à main, tenue en rond (~30° d'angle, la vitesse remonte aux
gaz), sortie quand on lâche, marche arrière, Vélo'v sans glisse, choc frontal.

`scripts/drive.mjs` : essai EN JEU dans la ville (Moyen, 1280 × 720) —
berline la plus proche, puis ligne droite la plus longue de l'aire la plus
dégagée, touches rejouées d'après le TEMPS DE JEU. Télémétrie dans
`mesures/drive-final.json` : 32 m/s, glisse jusqu'à −35° avec la vitesse
gardée, 96 traces de pneus, aucune erreur de page.

`scripts/gallery.mjs` attend une page de banc Vite (`_banc_voitures.html`,
non versionnée) qui rend les 5 modèles de carModels.js côte à côte.
