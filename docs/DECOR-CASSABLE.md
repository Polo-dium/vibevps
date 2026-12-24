# Décor qui casse en voiture (plan, 23/12/2026)

Demande de Polo, d'après une vidéo : tout réagit quand on roule dedans. À faire
APRÈS les voix des passants. « Pas juste les arbres qui partent en volant » : ça
ralentit, ça plie, ça casse. Sans alourdir les petites machines.

## Ce que fait le jeu aujourd'hui
- `player/carCollide.js` teste trois cercles de la caisse contre des obstacles
  ANONYMES : rien ne dit si la boîte est un arbre, un panneau ou une chaise.
  `petit` (moins de 90 cm) est contourné avec 20 % d'élan perdu.
- Arbres, bancs, panneaux, feux, terrasses : des InstancedMesh (`lodInstances`).
  Moteur Jolt déjà livré (mode démolition), mais ~0,9 Mo à charger : inutile ici.
- `ColliderGrid.remove` retire un obstacle en temps constant.

## Ce qu'on ajoute
Un champ facultatif `casse: { sorte, im, i }` sur l'obstacle (sorte, maillage,
instance). Au choc, au-dessus du seuil : obstacle retiré, instance cachée, pièces
sorties d'une réserve fixe, élan rendu à la voiture selon la sorte.

| Sorte | Seuil | Élan perdu | Ce qu'on voit |
|---|---|---|---|
| Chaise, table, ardoise, corbeille, bac | 3 m/s | 2 à 5 % | vole, rebondit, se couche |
| Panneau, potelet, borne à vélo | 6 m/s | 8 % | plie à la base puis s'arrache |
| Feu, lampadaire, arrêt, Vélo'v | 10 m/s | 15 à 25 % | bascule, étincelles, s'éteint |
| Jeune arbre (moins de 9 m) | 11 m/s | 35 % | plie, tronc cassé en 2 ou 3, feuilles |
| Grand arbre | jamais | choc normal | tremble, pluie de feuilles |
| Mur, glissière en béton, immeuble | jamais | choc normal | éclats, poussière |

## Coût tenu
- 24 pièces en mouvement au plus (12 au palier Bas), dans les 40 m ; chute et
  rebond calculés à la main (`shared/arena-nade.js` fait déjà pareil), figées au
  repos, une seule instance par pièce.
- Tout revient en place hors de la vue, après 60 s. Rien sur le réseau : chacun
  casse son décor (les autres te voient passer au travers).
- Mesure de fluidité avant / après sur la tablette de Polo ; au-delà de 1 ms par
  image, on réduit les pièces.

## Ordre
1. Une rue à terrasses : chaises, tables, ardoises, corbeilles, panneaux.
2. Arbres et feux.
3. Passants qui sautent de côté, voitures heurtées qui glissent.

## La Choulans
Rien à changer tout de suite (Polo : « c'est déjà bien comme ça »).
- Les glissières en béton au milieu RESTENT et ne cassent pas. Pas d'effet élastique.
- Les panneaux arrêtent la voiture : ils passeront en « panneau » ci-dessus.
- La grosse boucle (2e droite) reste ouverte à l'intérieur : herbe, parking, arbres.
- Plus tard : remettre les murs qui manquent alors qu'ils existent en vrai, surtout
  après la boucle, « que du mur jusqu'en haut ». Relever les trous sur photos.
