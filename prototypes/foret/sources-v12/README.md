# Le val des Veilleurs · Sources modifiables de la V12

Ce projet reconstruit le prototype autonome de la [PR 163](https://github.com/Polo-dium/vibevps/pull/163). Il peut être déplacé seul. Le jeu principal et le VPS restent indépendants.

## Modifier le prototype

Depuis ce dossier, avec Node.js et npm (essai sous Node 24), installer les dépendances une fois.

```sh
npm ci
npm run dev
```

Ouvrir `dist/Veilleurs-V12.html` dans un navigateur. Enregistrer une modification puis actualiser la page. Le mode de développement reconstruit un fichier lisible. Quitter avec Ctrl+C. Pour contrôler le parcours puis fabriquer un HTML autonome compact, lancer les commandes suivantes.

```sh
npm test
npm run build
```

Le résultat est dans `dist/Veilleurs-V12.html`. Toute modification directe de ce fichier disparaît à la prochaine construction. La musique est intégrée à partir de `repit.base64` (MP3). Aucune dépendance réseau en jeu.

## Où intervenir

| Fichier | Responsabilité |
| --- | --- |
| [src/carte.js](src/carte.js) | Relief et lac dans `sol`, accès surélevé dans `ledgeY`, pointe du ponton dans `deck`, voûte dans `underVault`, cascade, murs, arbres et collisions |
| [src/mission.js](src/mission.js) | Fleur et Pistil-Pop dans `bloomAction` et `spray`, passage dans `protect`, araignées et graine dans `grove`, épreuve du premier Veilleur dans `wakeGuard` |
| [src/joueur.js](src/joueur.js) | Touches, interactions, soin, charge des autres Veilleurs, déclenchement du pacte dans `agir` |
| [src/boucle.js](src/boucle.js) | Ordre des mises à jour, validation du pacte, objectifs et boutons dans `avance`, caméra dans `anime` |
| [src/deplacement.js](src/deplacement.js) | Plongeon dans `canDive`, `bond` et `diveStep`, gravité, jardins, faille, vent et feu |
| [src/faune.js](src/faune.js) | Modèles, animations et positions des animaux |
| [src/rendu.js](src/rendu.js), [src/brume.js](src/brume.js) | Scène, matériaux, ciel et adaptations GLSL de Three.js r172 |
| [interface.html](interface.html) | Commandes tactiles, carnet et styles |

Les fichiers de `src` partagent le même contexte JavaScript. `construire.mjs` les assemble selon la liste `ordre` avant de lancer esbuild. Pour changer la position de la grotte, synchroniser le décor, les collisions et les seuils de mission. Isoler la brume lors d’un portage, car elle modifie les fragments GLSL partagés par Three.js.

## Mission et campagne

La variable `petals` suit les étapes de la fleur. Deux frappes après le jet l’étourdissent. La troisième action cueille la fleur et la quatrième assemble le Pistil-Pop. Le gardien de la tanière teste ensuite l’immobilité et l’absence de tir. Son pacte libère l’accès au lotus. La graine active les soins dans la rivière. Les trois éclats et le retour au seuil restent un objectif séparé.

La [PR 160](https://github.com/Polo-dium/vibevps/pull/160) décrit la suite en ville. La serre de la Tête d’Or et la coop de campagne restent à intégrer.

## Provenance et vérifications

La V12 compilée de référence est le fichier `prototypes/foret/Veilleurs-V12.html` au commit `d5566f76a68593df9a70686f21df64f13861fcce`. La reconstruction utilise aussi la V4 de la PR 158. Les sources originales complètes de la V12 étaient indisponibles. Certains noms locaux et commentaires ont donc été reconstitués, et certains blocs gardent des variables courtes. Le HTML d’origine est conservé dans la PR.

Le test Node utilise un rendu simulé et place le joueur aux points de contrôle. Il couvre la fleur, l’incantation, la graine et le plongeon, y compris l’impact et la remontée. Comparaison ponctuelle dans Chromium logiciel à 480 × 290 avec une horloge contrôlée. Les trois captures au départ, sur le ponton et en immersion étaient identiques à celles de la référence. La validation sur téléphone et le parcours complet en conditions réelles restent à faire.
