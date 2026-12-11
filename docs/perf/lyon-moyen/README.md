# Lyon OSM · Qualité Moyenne

**Bellecour passe sous les 450 appels de jour et de nuit.** Les huit paires ont exactement le même nombre de triangles. Six paires ont des pixels décodés identiques. À Bellecour, les différences entre JPEG tiennent dans un rectangle de 50 × 18 pixels le jour et 40 × 18 la nuit. Aucune régression visible relevée sur ces vues.

| Vue | Appels avant | Après | Écart | Triangles avant | Après |
|---|---:|---:|---:|---:|---:|
| Bellecour · jour | 642 | 403 | −37,2 % | 1 680 779 | 1 680 779 |
| Carnot · jour | 671 | 491 | −26,8 % | 1 916 270 | 1 916 270 |
| Tête d’Or · jour | 222 | 123 | −44,6 % | 910 222 | 910 222 |
| Part-Dieu · jour | 299 | 172 | −42,5 % | 1 181 808 | 1 181 808 |
| Bellecour · nuit | 612 | 386 | −36,9 % | 1 278 442 | 1 278 442 |
| Carnot · nuit | 651 | 487 | −25,2 % | 1 520 377 | 1 520 377 |
| Tête d’Or · nuit | 204 | 107 | −47,5 % | 691 427 | 691 427 |
| Part-Dieu · nuit | 227 | 110 | −51,5 % | 899 404 | 899 404 |

[Mesures avant](avant/stats.json) · [Mesures après](apres/stats.json)

| Vue | Avant | Après |
|---|---|---|
| Bellecour · jour | ![Avant Bellecour · jour](avant/bellecour-jour.jpg) | ![Après Bellecour · jour](apres/bellecour-jour.jpg) |
| Carnot · jour | ![Avant Carnot · jour](avant/carnot-jour.jpg) | ![Après Carnot · jour](apres/carnot-jour.jpg) |
| Tête d’Or · jour | ![Avant Tête d’Or · jour](avant/tetedor-jour.jpg) | ![Après Tête d’Or · jour](apres/tetedor-jour.jpg) |
| Part-Dieu · jour | ![Avant Part-Dieu · jour](avant/partdieu-jour.jpg) | ![Après Part-Dieu · jour](apres/partdieu-jour.jpg) |
| Bellecour · nuit | ![Avant Bellecour · nuit](avant/bellecour-nuit.jpg) | ![Après Bellecour · nuit](apres/bellecour-nuit.jpg) |
| Carnot · nuit | ![Avant Carnot · nuit](avant/carnot-nuit.jpg) | ![Après Carnot · nuit](apres/carnot-nuit.jpg) |
| Tête d’Or · nuit | ![Avant Tête d’Or · nuit](avant/tetedor-nuit.jpg) | ![Après Tête d’Or · nuit](apres/tetedor-nuit.jpg) |
| Part-Dieu · nuit | ![Avant Part-Dieu · nuit](avant/partdieu-nuit.jpg) | ![Après Part-Dieu · nuit](apres/partdieu-nuit.jpg) |

## Regroupement du rendu OSM au palier Moyen

Suite à la demande d’Opus sur #27. Le pilote de quête reste indépendant.

- Un `THREE.BatchedMesh` par parent, matériau, ordre de rendu, réglages d’ombre et maillage source pour les grandes surfaces. Les bâtiments, bancs, stations Vélo’v, cabines et rayons de la grande roue et jets des fontaines gardent leurs géométries. Chaque jet conserve son animation.
- Chaque tuile garde son test de visibilité pour la caméra et les ombres. Le rendu reprend la visibilité courante, y compris les tranches temporaires de la ville lointaine, puis rétablit les objets d’origine. Les sommets des tuiles sont partagés via des vues typées.
- Aucun changement des distances, des lumières, de la génération aléatoire, des listes de collisions ni des cibles de tags. Aucun nouvel asset chargé par le jeu.
- Activation sur une ville construite en Moyen avec `WEBGL_multi_draw`. Sans extension, dans l’arène ou en quittant ce palier, le jeu utilise le rendu initial. Une ville chargée directement en Élevé conserve aussi son rendu d’origine.

## Mesure

Chromium 141 sous SwiftShader, 1 280 × 720, portée 850 m, météo claire, données OSM `3fa4d43b32cd5b00d361e2c85f554428cf9469f7`. Base du code `ac0386e`. Chaque paire est rendue consécutivement sur le même état du jeu en forçant la mise à jour des ombres. La première vue désactive les lots et la seconde les active. Le panorama distant déjà calculé est commun aux deux vues.

Le banc vérifie la position de la caméra et fixe uniquement l’horloge du jeu, pour laisser les images du navigateur avancer. La nuit est calée à 90 % du cycle car le soleil reste au-dessus de l’horizon pendant les premiers 80 %.

```sh
node --test tools/test-tile-batches.mjs
npm run build
# Serveur et Vite lancés avec npm run dev, carte locale comme indiqué dans tools/banc-photos.mjs
node tools/banc-photos.mjs --heures=jour,nuit --palier=moyen --lieux=bellecour,carnot,tetedor,partdieu --compare --frames=16 --out=banc
```

Le trafic et les personnages peuvent faire varier les chiffres entre les lancements. Les 16 images de stabilisation sont communes aux deux rendus. À Bellecour, un autre passage à 40 images de jour donnait 640 → 401 appels pour 1 691 389 triangles.

## Contrôles et limites

- Compilation Vite réussie, avec l’avertissement de taille du bundle principal. Les trois tests Node passent.
- Essai complémentaire à 480 × 270 en partant du palier Moyen. Dans l’arène, 165 appels et 433 053 triangles avec les deux réglages. Après retour en ville et passage en Élevé, 1 416 appels et 2 988 125 triangles dans les deux cas. Aucun lot soumis sur ces deux chemins.
- Les mesures concernent les commandes de rendu sur SwiftShader. Les FPS, la consommation mémoire et le chargement à froid sur un téléphone physique restent à mesurer. Les deux rendus utilisent la même session, donc la comparaison ne mesure pas le coût de création des lots au démarrage. Sur cette machine le banc indique 62 s de jour et 73 s de nuit, avec d’autres tests en parallèle.
- Test de sélection par rayon sur une tuile synthétique. Les interactions de jeu, les tags persistants et le déplacement continu entre tuiles restent à vérifier en partie.
