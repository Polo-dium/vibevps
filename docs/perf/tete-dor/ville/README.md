# Parc de la Tête d’Or dans Lyon 1:1

Référence `cfbf160`, carte `osm-data`, Chromium et SwiftShader, 640 × 360. Le banc charge toute la ville. Les vues de jour et de nuit partagent la même session pour chaque palier. Le test fige l’horloge et avance la simulation de huit pas par pose. Une paire se lit de gauche à droite, référence puis parc modifié. Les compteurs de scène incluent les ombres, les véhicules, les passants et le composeur. Les colonnes du parc isolent les nouveaux groupes et les barques, hors végétation et bâtiments regroupés dans les maillages communs.

```sh
# Vite et serveur lancés, carte présente
for p in moyen eleve
do
  node tools/banc-photos.mjs --serie --pas-fixe --frames=8 --size=640x360 --palier=$p --lieux=porte,aerien,serre,ile,lac,bellecour,leclerc --out=banc/$p
done
```

Les grandes serres et les petites verrières reprennent les emprises OSM. Le groupe de bronze de la place Leclerc est une évocation en primitives. Le contour de l’île provient du [chemin 8134041](https://www.openstreetmap.org/way/8134041) © contributeurs OpenStreetMap, ODbL. La passerelle est un choix de jeu, l’accès réel est souterrain.


## Moyen

| Vue | Appels avant → après | Triangles avant → après | Appels parc | Triangles parc |
|---|---:|---:|---:|---:|
| [porte-jour](moyen/porte-jour.jpg) | 135 → 139 | 1004604 → 1044739 | 6 | 49229 |
| [aerien-jour](moyen/aerien-jour.jpg) | 155 → 152 | 1197358 → 1237625 | 4 | 47728 |
| [serre-jour](moyen/serre-jour.jpg) | 174 → 175 | 1203778 → 1234224 | 3 | 46504 |
| [ile-jour](moyen/ile-jour.jpg) | 151 → 153 | 1100009 → 1140072 | 4 | 29109 |
| [lac-jour](moyen/lac-jour.jpg) | 110 → 108 | 913470 → 902148 | 2 | 5221 |
| [bellecour-jour](moyen/bellecour-jour.jpg) | 354 → 359 | 1612539 → 1623497 | 0 | 0 |
| [leclerc-jour](moyen/leclerc-jour.jpg) | 152 → 150 | 1130755 → 1168786 | 6 | 49229 |
| [recul-jour](moyen/recul-jour.jpg) | 128 → 136 | 969416 → 1023750 | 3 | 46504 |
| [porte-nuit](moyen/porte-nuit.jpg) | 94 → 100 | 809761 → 857954 | 5 | 39169 |
| [aerien-nuit](moyen/aerien-nuit.jpg) | 120 → 116 | 867548 → 886354 | 2 | 23888 |
| [serre-nuit](moyen/serre-nuit.jpg) | 107 → 110 | 859430 → 878869 | 2 | 23888 |
| [ile-nuit](moyen/ile-nuit.jpg) | 94 → 94 | 822271 → 848776 | 4 | 29109 |
| [lac-nuit](moyen/lac-nuit.jpg) | 81 → 80 | 656027 → 650837 | 2 | 5221 |
| [bellecour-nuit](moyen/bellecour-nuit.jpg) | 337 → 340 | 1181526 → 1200548 | 0 | 0 |
| [leclerc-nuit](moyen/leclerc-nuit.jpg) | 93 → 95 | 689457 → 724364 | 5 | 39169 |
| [recul-nuit](moyen/recul-nuit.jpg) | 89 → 93 | 775212 → 798176 | 2 | 23888 |

![Serres de nuit](moyen/serre-nuit.jpg)

![Île, depuis la berge](moyen/ile-jour.jpg)

## Eleve

| Vue | Appels avant → après | Triangles avant → après | Appels parc | Triangles parc |
|---|---:|---:|---:|---:|
| [porte-jour](eleve/porte-jour.jpg) | 485 → 477 | 2157914 → 2141195 | 6 | 112101 |
| [aerien-jour](eleve/aerien-jour.jpg) | 376 → 331 | 2018245 → 1421253 | 4 | 116496 |
| [serre-jour](eleve/serre-jour.jpg) | 611 → 604 | 1814165 → 1902696 | 3 | 115272 |
| [ile-jour](eleve/ile-jour.jpg) | 412 → 406 | 1195527 → 1278505 | 5 | 73554 |
| [lac-jour](eleve/lac-jour.jpg) | 408 → 402 | 1146580 → 1136966 | 2 | 7645 |
| [bellecour-jour](eleve/bellecour-jour.jpg) | 1300 → 1288 | 3074547 → 3048437 | 0 | 0 |
| [leclerc-jour](eleve/leclerc-jour.jpg) | 583 → 558 | 1825894 → 1891905 | 6 | 112101 |
| [porte-nuit](eleve/porte-nuit.jpg) | 465 → 457 | 1253250 → 1335195 | 5 | 89617 |
| [aerien-nuit](eleve/aerien-nuit.jpg) | 241 → 244 | 960960 → 1001000 | 3 | 60712 |
| [serre-nuit](eleve/serre-nuit.jpg) | 428 → 424 | 1226585 → 1273264 | 2 | 59488 |
| [ile-nuit](eleve/ile-nuit.jpg) | 372 → 365 | 984927 → 1054744 | 4 | 67133 |
| [lac-nuit](eleve/lac-nuit.jpg) | 367 → 361 | 874723 → 871109 | 2 | 7645 |
| [bellecour-nuit](eleve/bellecour-nuit.jpg) | 1186 → 1180 | 2535321 → 2528459 | 0 | 0 |
| [leclerc-nuit](eleve/leclerc-nuit.jpg) | 490 → 482 | 1304141 → 1384932 | 5 | 89617 |

![Serres de nuit](eleve/serre-nuit.jpg)

![Île, depuis la berge](eleve/ile-jour.jpg)

## Lecture des mesures

En Moyen, ajouter `,recul` à la fin de la liste des lieux avant le passage à la nuit. Le trajet est identique dans chaque paire. Les séquences ont été enregistrées avec le banc à pas fixe, puis les colonnes du parc ont été renommées pour les distinguer de celles de Confluence. Le premier essai sans cette dernière pose dans la référence donnait deux dépassements nocturnes. Les poses précédentes influencent le panorama et les objets visibles.

- **Moyen au parc** — maximum net de +8 appels et +54 334 triangles sur 14 paires. Pour les seuls groupes du parc, au plus 6 appels et 49 229 triangles.
- **Vitrage** — passe additive flottante sans profondeur, cible 480 × 270. En Moyen, 0,248 fragment par pixel de près, 0,059 en surplomb et 0,013 avec recul. La série Élevé a précédé l’instrumentation de cette passe. Voir le banc sectoriel pour les deux paliers.
- **Bellecour** — zéro appel direct du parc. Le total de la ville varie aussi entre deux lancements de la référence. Dans la dernière comparaison en Moyen, il augmente de 5 appels et 10 958 triangles le jour, de 3 appels et 19 022 triangles la nuit. L’égalité stricte du total en partie reste à confirmer. Les seuls compteurs du parc ne permettent pas de la déduire.
- **Limites** — résolution réduite, caméra après huit pas et trafic actif. Le panorama lointain peut être en cours de reconstruction. Aucun temps sur téléphone mesuré.

[Contrôle sectoriel complémentaire](secteurs.json) — 56 poses, tirages partagés identiques, aucun dépassement en Moyen. À Bellecour de jour en Moyen, 54 appels dans les deux cas, 185 932 puis 185 366 triangles. Les deux séries ne mesurent pas la même scène.
