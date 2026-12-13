# Parc de la Tête d’Or

[Compteurs bruts](stats.json) · [Banc Playwright](../../../tools/banc-parc.mjs) · [Tests](../../../tools/test-tete-dor.mjs)

Le banc photographie deux secteurs OSM, celui du parc et une zone témoin à Bellecour. La même carte à l’échelle 1, les mêmes caméras, le même instant et les mêmes graines sont utilisés pour les deux versions. La colonne de gauche garde les trois immeubles génériques. À droite, les trois emprises sont remplacées et le parc est activé.

Les chiffres incluent le rendu Three.js des secteurs et la passe d’ombre du banc. Le terrain hors eau est aplani. Les lumières de jour et de nuit sont fixes. Les terrasses animées, le trafic, le réseau, le post-traitement et la vue lointaine de la ville complète sont exclus. Les chiffres ne mesurent donc pas la fréquence d’images en partie. Le niveau Élevé active la passe de matériaux et les ornements supplémentaires.

**Contrôles.** Le banc conserve 6 974 tirages au terme du bâti et 14 362 après les arbres dans chaque variante. À Bellecour, les quatre paires de JPEG sont identiques octet pour octet, sans appel du parc. Les totaux de la scène baissent de 74 triangles. Les caméras sont parcourues dans le même ordre avec une étape de 50 ms par vue. Le masquage des tuiles est périodique, donc comparer les colonnes d’une même ligne. Des éléments du fond peuvent rester visibles une étape après un déplacement.

**Vitrages.** Le compteur adapté de la revue de la PR #31 rend seulement les vitres dans une cible flottante de 480 × 270. Chaque fragment ajoute une unité, test de profondeur désactivé. La moyenne porte sur toute l’image, y compris les pixels vides. Le maximum indique le nombre de couches sur un même pixel. Les images du banc mesurent 704 × 396.

**Reproduction.** Fournir la carte OSM du projet dans `client/public/lyon-osm.json`, puis exécuter `node tools/rescale-osm.mjs --scale 1 --hscale 1`. Avec Playwright installé et le serveur Vite lancé par `npm run dev -w client`, exécuter `node tools/banc-parc.mjs /tmp/parc`. La variable `CHROME_BIN` sélectionne Chromium et `VITE_URL` l’adresse du serveur. Pour la ville complète, les poses de référence sont aussi disponibles dans `tools/banc-photos.mjs` via `--lieux=porte,serre,recul,ile,lac,bellecour`.

Les points sont relevés dans les données © [OpenStreetMap](https://www.openstreetmap.org/copyright). Les silhouettes et la passerelle sont des interprétations pour le jeu. Les tests parcourent chaque trajet de barque sur 215 secondes au pas de 125 ms et vérifient les coins de la coque et du sillage.

## Moyen

| Vue | Appels avant → après | Triangles avant → après | Parc seul, appels / triangles | Fragments par pixel / max |
|---|---:|---:|---:|---:|
| Porte depuis le boulevard · jour | 134 → 140 | 224649 → 270627 | 6 / 45204 | 0.00167 / 2 |
| Grandes serres · jour | 62 → 65 | 245009 → 293051 | 3 / 47360 | 0.28224 / 4 |
| Serres à 200 m · jour | 68 → 71 | 250192 → 293930 | 3 / 47360 | 0.01605 / 2 |
| Île depuis la rive · jour | 94 → 97 | 185076 → 198168 | 3 / 12560 | 0 / 0 |
| Barque et sillage · jour | 121 → 124 | 210031 → 239119 | 3 / 25632 | 0.00125 / 1 |
| Vue aérienne du lac · jour | 74 → 77 | 205303 → 213385 | 3 / 12560 | 0 / 0 |
| Bellecour · jour | 54 → 54 | 185987 → 185913 | 0 / 0 | 0 / 0 |
| Porte depuis le boulevard · nuit | 52 → 58 | 204886 → 251310 | 6 / 45204 | 0.00167 / 2 |
| Grandes serres · nuit | 38 → 41 | 234052 → 282540 | 3 / 47360 | 0.28224 / 4 |
| Serres à 200 m · nuit | 43 → 46 | 239219 → 283403 | 3 / 47360 | 0.01605 / 2 |
| Île depuis la rive · nuit | 26 → 29 | 168373 → 181911 | 3 / 12560 | 0 / 0 |
| Barque et sillage · nuit | 64 → 67 | 193138 → 222672 | 3 / 25632 | 0.00125 / 1 |
| Vue aérienne du lac · nuit | 74 → 77 | 205303 → 213385 | 3 / 12560 | 0 / 0 |
| Bellecour · nuit | 42 → 42 | 177711 → 177637 | 0 / 0 | 0 / 0 |

### Porte depuis le boulevard · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-porte-avant.jpg) | ![jour après](moyen-jour-porte-apres.jpg) |
| ![nuit avant](moyen-nuit-porte-avant.jpg) | ![nuit après](moyen-nuit-porte-apres.jpg) |

### Grandes serres · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-serre-avant.jpg) | ![jour après](moyen-jour-serre-apres.jpg) |
| ![nuit avant](moyen-nuit-serre-avant.jpg) | ![nuit après](moyen-nuit-serre-apres.jpg) |

### Serres à 200 m · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-recul-avant.jpg) | ![jour après](moyen-jour-recul-apres.jpg) |
| ![nuit avant](moyen-nuit-recul-avant.jpg) | ![nuit après](moyen-nuit-recul-apres.jpg) |

### Île depuis la rive · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-ile-avant.jpg) | ![jour après](moyen-jour-ile-apres.jpg) |
| ![nuit avant](moyen-nuit-ile-avant.jpg) | ![nuit après](moyen-nuit-ile-apres.jpg) |

### Barque et sillage · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-barques-avant.jpg) | ![jour après](moyen-jour-barques-apres.jpg) |
| ![nuit avant](moyen-nuit-barques-avant.jpg) | ![nuit après](moyen-nuit-barques-apres.jpg) |

### Vue aérienne du lac · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-lac-avant.jpg) | ![jour après](moyen-jour-lac-apres.jpg) |
| ![nuit avant](moyen-nuit-lac-avant.jpg) | ![nuit après](moyen-nuit-lac-apres.jpg) |

### Bellecour · Moyen

| Avant | Après |
|---|---|
| ![jour avant](moyen-jour-bellecour-avant.jpg) | ![jour après](moyen-jour-bellecour-apres.jpg) |
| ![nuit avant](moyen-nuit-bellecour-avant.jpg) | ![nuit après](moyen-nuit-bellecour-apres.jpg) |

## Élevé

| Vue | Appels avant → après | Triangles avant → après | Parc seul, appels / triangles | Fragments par pixel / max |
|---|---:|---:|---:|---:|
| Porte depuis le boulevard · jour | 135 → 141 | 256239 → 367161 | 6 / 110508 | 0.00166 / 2 |
| Grandes serres · jour | 62 → 65 | 261707 → 382893 | 3 / 120864 | 0.28236 / 4 |
| Serres à 200 m · jour | 68 → 71 | 271192 → 388074 | 3 / 120864 | 0.01599 / 2 |
| Île depuis la rive · jour | 94 → 97 | 198348 → 216252 | 3 / 17408 | 0 / 0 |
| Barque et sillage · jour | 121 → 124 | 244369 → 311129 | 3 / 63664 | 0.00123 / 1 |
| Vue aérienne du lac · jour | 74 → 77 | 210385 → 223315 | 3 / 17408 | 0 / 0 |
| Bellecour · jour | 56 → 56 | 208445 → 208371 | 0 / 0 | 0 / 0 |
| Porte depuis le boulevard · nuit | 52 → 58 | 218380 → 329784 | 6 / 110508 | 0.00166 / 2 |
| Grandes serres · nuit | 38 → 41 | 242638 → 364306 | 3 / 120864 | 0.28236 / 4 |
| Serres à 200 m · nuit | 43 → 46 | 252107 → 369471 | 3 / 120864 | 0.01599 / 2 |
| Île depuis la rive · nuit | 26 → 29 | 169813 → 188199 | 3 / 17408 | 0 / 0 |
| Barque et sillage · nuit | 64 → 67 | 215992 → 283234 | 3 / 63664 | 0.00123 / 1 |
| Vue aérienne du lac · nuit | 74 → 77 | 210385 → 223315 | 3 / 17408 | 0 / 0 |
| Bellecour · nuit | 42 → 42 | 185733 → 185659 | 0 / 0 | 0 / 0 |

### Porte depuis le boulevard · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-porte-avant.jpg) | ![jour après](eleve-jour-porte-apres.jpg) |
| ![nuit avant](eleve-nuit-porte-avant.jpg) | ![nuit après](eleve-nuit-porte-apres.jpg) |

### Grandes serres · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-serre-avant.jpg) | ![jour après](eleve-jour-serre-apres.jpg) |
| ![nuit avant](eleve-nuit-serre-avant.jpg) | ![nuit après](eleve-nuit-serre-apres.jpg) |

### Serres à 200 m · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-recul-avant.jpg) | ![jour après](eleve-jour-recul-apres.jpg) |
| ![nuit avant](eleve-nuit-recul-avant.jpg) | ![nuit après](eleve-nuit-recul-apres.jpg) |

### Île depuis la rive · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-ile-avant.jpg) | ![jour après](eleve-jour-ile-apres.jpg) |
| ![nuit avant](eleve-nuit-ile-avant.jpg) | ![nuit après](eleve-nuit-ile-apres.jpg) |

### Barque et sillage · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-barques-avant.jpg) | ![jour après](eleve-jour-barques-apres.jpg) |
| ![nuit avant](eleve-nuit-barques-avant.jpg) | ![nuit après](eleve-nuit-barques-apres.jpg) |

### Vue aérienne du lac · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-lac-avant.jpg) | ![jour après](eleve-jour-lac-apres.jpg) |
| ![nuit avant](eleve-nuit-lac-avant.jpg) | ![nuit après](eleve-nuit-lac-apres.jpg) |

### Bellecour · Élevé

| Avant | Après |
|---|---|
| ![jour avant](eleve-jour-bellecour-avant.jpg) | ![jour après](eleve-jour-bellecour-apres.jpg) |
| ![nuit avant](eleve-nuit-bellecour-avant.jpg) | ![nuit après](eleve-nuit-bellecour-apres.jpg) |
