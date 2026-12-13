# Lyon la nuit sur la Saône et le Rhône

| Passerelle du Palais de Justice · avant | Après |
|---|---|
| ![Avant](avant/justice-nuit.jpg) | ![Après](apres/justice-nuit.jpg) |

## En marchant sur le quai

Même orientation, lumière et météo. La caméra suit le quai par déplacements de 2 m. Les vagues continuent de bouger. Les positions des foyers restent fixes dans le monde. Trois images permettent de repérer des sauts grossiers, sans garantir la stabilité à toutes les fréquences d’affichage.

| Départ | 2 m | 4 m |
|---|---|---|
| ![Départ](apres/guillotiere-nuit.jpg) | ![2 m](apres/marche2-nuit.jpg) | ![4 m](apres/marche4-nuit.jpg) |

## Mesures au palier Moyen

[Avant](avant/stats.json) · [Après](apres/stats.json)

Les totaux incluent les ombres forcées et le composeur. Les deux dernières colonnes isolent le coût des reflets dans le rendu mesuré. Les ponts réutilisent leurs géométries. Le groupe de reflets est exclu de la capture panoramique. Les compteurs ne mesurent ni le coût par pixel des rubans superposés ni la fluidité sur téléphone.

| Vue | Appels avant → après | Triangles avant → après | Appels reflets | Triangles reflets |
|---|---:|---:|---:|---:|
| Passerelle du Palais de Justice · nuit | 292 → 293 | 1 051 181 → 1 062 891 | 1 | 11 710 |
| Pont Bonaparte · nuit | 260 → 256 | 1 220 994 → 1 223 036 | 1 | 11 710 |
| Rhône vers la Guillotière · nuit | 124 → 125 | 861 361 → 873 075 | 1 | 11 710 |
| Rhône à 2 m · nuit | 122 → 123 | 860 785 → 872 499 | 1 | 11 710 |
| Rhône à 4 m · nuit | 122 → 124 | 860 787 → 879 979 | 1 | 11 710 |
| Bellecour · nuit | 360 → 362 | 1 232 436 → 1 243 416 | 1 | 11 710 |
| Pont Pasteur · nuit | 135 → 142 | 760 155 → 778 357 | 1 | 11 710 |
| Passerelle du Palais de Justice · jour | 328 → 331 | 1 441 858 → 1 465 018 | 0 | 0 |
| Pont Bonaparte · jour | 325 → 314 | 1 603 191 → 1 585 663 | 0 | 0 |
| Rhône vers la Guillotière · jour | 183 → 187 | 1 199 577 → 1 200 345 | 0 | 0 |
| Bellecour · jour | 374 → 364 | 1 597 175 → 1 578 307 | 0 | 0 |
| Pont Pasteur · jour | 181 → 181 | 949 576 → 949 576 | 0 | 0 |
| Arches vues depuis la Saône · nuit | 229 → 232 | 1 170 548 → 1 174 218 | 1 | 11 710 |

Sur les 13 paires, les plus fortes hausses de la scène complète sont de **7 appels et 23 160 triangles**, sous les plafonds de 8 et 40 000. Les 5 855 rubans ajoutent directement **1 appel et 11 710 triangles la nuit**, zéro de jour. Les autres écarts comprennent des maillages animés. Au Palais de Justice en journée, les trois appels supplémentaires viennent tous de maillages animés par squelette.

### Pont Pasteur

De nuit, les appels passent de 135 à 142. Les trois appels de la Confluence sont présents des deux côtés. Les sept appels nets se répartissent entre un appel de reflets, trois de maillages animés par squelette et trois autres. Les lots restent à 19. Cela donne une piste pour l’écart de la PR précédente. Les anciennes captures ne ventilaient pas les appels par type d’objet, donc les quinze appels de l’époque restent inexpliqués.

## Reproduction

Comparer `041f018` et `2b16bfb` avec le script `tools/banc-photos.mjs` de `2b16bfb` dans les deux copies. Utiliser `lyon-osm.json` de `osm-data` au commit `3fa4d43b32cd5b00d361e2c85f554428cf9469f7` sous `client/public`. Démarrer le serveur du jeu et Vite. Les captures utilisent Chromium avec SwiftShader, sous ciel clair. Le mode à pas fixe fait avancer le jeu de 13 étapes de 50 ms par vue. Le serveur et le chargement des personnages restent asynchrones.

```sh
node tools/banc-photos.mjs --heures=jour,nuit --lieux=justice,bonaparte,guillotiere,marche2,marche4,bellecour,pasteur --palier=moyen --size=960x540 --frames=13 --pas-fixe --out=banc
node tools/banc-photos.mjs --heures=nuit --lieux=arches --palier=moyen --size=960x540 --frames=13 --pas-fixe --out=arches
node --test tools/test-confluence.mjs tools/test-tile-batches.mjs tools/test-reflets.mjs
node tools/sonde-reflets.mjs
npm run build
```

La sonde utilise le palier Élevé sur une scène réduite avec un pont de pierre et une cible HDR flottante. Elle vérifie la finitude des valeurs, la baisse d’énergie sous la pluie ou le vent et l’identité des pixels au retour à la même pose à temps fixe. Elle nécessite Playwright et Vite. Les variables `CHROME_BIN` et `VITE_URL` permettent de choisir le navigateur et le serveur.

## Choix de rendu

- Les rubans suivent l’axe entre l’œil et chaque source. Le masque des berges, les rides et le temps sont ceux du matériau de l’eau. Les rubans sont désactivés au palier Bas.
- Les fenêtres sont échantillonnées par travée avec la graine de la façade. Les volets et l’occultation exacte par les bâtiments ne sont pas simulés. Chaque monument est représenté par cinq foyers. Le vent est estimé à partir du couvert et de l’heure du jeu.
- La pierre reçoit un dégradé ambré calé sur les piles, les passerelles ont une lumière plus froide. Il n’y a ni lumière dynamique supplémentaire ni seconde vue de la ville.

## Comparaisons

### Passerelle du Palais de Justice

| Avant | Après |
|---|---|
| ![Passerelle du Palais de Justice de jour avant](avant/justice-jour.jpg) | ![Passerelle du Palais de Justice de jour apres](apres/justice-jour.jpg) |

### Pont Bonaparte

| Avant | Après |
|---|---|
| ![Pont Bonaparte de nuit avant](avant/bonaparte-nuit.jpg) | ![Pont Bonaparte de nuit apres](apres/bonaparte-nuit.jpg) |
| ![Pont Bonaparte de jour avant](avant/bonaparte-jour.jpg) | ![Pont Bonaparte de jour apres](apres/bonaparte-jour.jpg) |

### Arches vues depuis la Saône

| Avant | Après |
|---|---|
| ![Arches vues depuis la Saône de nuit avant](avant/arches-nuit.jpg) | ![Arches vues depuis la Saône de nuit apres](apres/arches-nuit.jpg) |

### Rhône vers la Guillotière

| Avant | Après |
|---|---|
| ![Rhône vers la Guillotière de nuit avant](avant/guillotiere-nuit.jpg) | ![Rhône vers la Guillotière de nuit apres](apres/guillotiere-nuit.jpg) |
| ![Rhône vers la Guillotière de jour avant](avant/guillotiere-jour.jpg) | ![Rhône vers la Guillotière de jour apres](apres/guillotiere-jour.jpg) |

### Bellecour

| Avant | Après |
|---|---|
| ![Bellecour de nuit avant](avant/bellecour-nuit.jpg) | ![Bellecour de nuit apres](apres/bellecour-nuit.jpg) |
| ![Bellecour de jour avant](avant/bellecour-jour.jpg) | ![Bellecour de jour apres](apres/bellecour-jour.jpg) |

### Pont Pasteur

| Avant | Après |
|---|---|
| ![Pont Pasteur de nuit avant](avant/pasteur-nuit.jpg) | ![Pont Pasteur de nuit apres](apres/pasteur-nuit.jpg) |
| ![Pont Pasteur de jour avant](avant/pasteur-jour.jpg) | ![Pont Pasteur de jour apres](apres/pasteur-jour.jpg) |
