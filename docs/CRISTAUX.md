# Les cristaux de Chamonix

Demande de Polo (23/12/2026) : « il faut pas négliger l'aspect grind : être fier d'avoir
fait un truc, pouvoir le montrer ». On cherche, on monte, on ouvre, on rapporte, on
fabrique, on porte. Même objet porté que le foulard des canuts : vu de tous, à Lyon aussi.

## Le parcours

1. **Voir.** Onze ou douze fours s'ouvrent chaque jour dans les parois, les mêmes pour
   tous (aucun réseau : `foursDuJour(jour)`). De loin, un éclat s'allume deux fois puis
   s'éteint. À la jumelle (🔭, Z), le tenir au centre une demi-seconde le repère : il va
   sur la carte (💎). Séraphine donne deux pistes par jour, dont une facile, sous une
   remontée du bourg.
2. **Monter.** À pied, à ski, en parapente, au jetpack. Le quartz fumé est plus haut que le
   cristal de roche, la fluorite et le gwindel tout en haut, dans le granite.
3. **Ouvrir.** Trois coups de burin : on frappe quand l'anneau touche le burin. Un coup à
   côté casse un cristal, jamais tous. La pointe sort dans la main, avec sa taille et son
   lieu ; elle peut être la plus belle du massif.
4. **Fabriquer.** Chez Séraphine, rue du Docteur-Paccard, à trente pas du départ : cinq
   pièces, du bracelet (3 cristaux de roche, un seul four bien ouvert) à la couronne (les
   quatre minéraux). À quatre fours par jour et deux coups justes sur trois, un joueur
   simulé finit la parure le dixième jour (`tools/test-cristaux.mjs`).
5. **Montrer.** La pièce se porte aussitôt. « Me regarder » fait le tour de soi. La vitrine
   de la boutique affiche les plus belles pointes avec le nom de qui les a trouvées ; la
   cape et la couronne sont annoncées à tous.

| Pièce | Roche | Fumé | Fluorite | Gwindel |
| --- | --- | --- | --- | --- |
| Bracelet | 3 | | | |
| Montre | 2 | 4 | | |
| Pendentif | 3 | | 3 | |
| Cape | 5 | 8 | 4 | |
| Couronne | 9 | 6 | 6 | 2 |

## Où c'est

| Fichier | Rôle |
| --- | --- |
| `shared/cristaux.js` | règles pures, communes au client et au serveur |
| `shared/cristaux-sites.js` | emplacements, générés par `tools/cristaux-sites.mjs` d'après le relief ; **l'ordre est un code** |
| `shared/cristaux-textes.js` | répliques de Séraphine, seule source |
| `server/src/cristaux.js` | trouvailles, bijoux, vitrine ; le stock se déduit (trouvé moins dépensé), il n'est écrit nulle part |
| `client/src/world/cristalModele.js` | pointes, octaèdres, gwindels, rocher fendu, matière |
| `client/src/world/cristaux.js` | fours du jour, éclats, repérage, vire praticable |
| `client/src/world/cristalliere.js` | la boutique et Séraphine |
| `client/src/world/bijoux.js` | les cinq pièces portées |
| `client/src/ui/cristaux.js` | ouverture d'un four, carnet, fabrication, tour de soi |

Le serveur refuse un four fermé, déjà vidé, ou un joueur qui n'est pas devant (position du
WebSocket, Chamonix décalé de 60 km), et tire lui-même la taille.

## Ce que dit Séraphine est vrai

Personnage et enseigne inventés. Les faits, avec leur source :

| Fait | Source |
| --- | --- |
| Four : fissure ouverte tapissée de cristaux ; formés il y a ~15 millions d'années à ~10 km de profondeur ; la radioactivité du granite fume le quartz ; la glace qui fond découvre de nouveaux fours | [Futura, portrait de J.-F. Charlet](https://www.futura-sciences.com/planete/actualites/alpes-regard-15-millions-annees-geologie-portrait-cristallier-98753/) |
| Fissures horizontales dans le massif du Mont-Blanc ; plus on monte, plus les quartz sont foncés ; massette, burin et tringle à crochet ; charte signée avec la mairie, compte rendu annuel ; Balmat cherchait des cristaux avant 1786 | [Lonely Planet, rencontre avec un cristallier](https://www.lonelyplanet.fr/article/rencontre-avec-un-cristallier-de-la-vallee-de-chamonix-mont-blanc) |
| Fours dans les veines de quartz ou tout près ; ni explosifs, ni machines, ni hélicoptère (circulaire de 1996) ; belles pièces proposées d'abord au musée (arrêté de 2009) ; gwindel torsadé en forme de peigne ; export vers Genève : boutons, tabatières, boucles de chaussures | [Chamonix, terre des cristalliers](https://en.chamonix.com/infos-et-services/espace-presse/chamonix-mont-blanc-terre-des-cristalliers) |
| Plus de cent cristalliers signataires avec la mairie ; déclaration chaque année, même sans trouvaille | [Club de minéralogie de Chamonix, AG 2024](https://www.mineralogie-chamonix.org/wp-content/uploads/2025/11/CR-AG-2024.pdf) |

Dans la vraie vie, la récolte est réglementée et la haute montagne dangereuse : Séraphine
le dit si on lui en parle.

## Voix, sons, bancs

- Voix : timbre de Josette. Texte changé dans `shared/cristaux-textes.js` et poussé sur
  `claude/cristaux` : l'action « Voix des cristaux » publie la branche `voix-cristaux`, à
  recopier dans `client/public/voix/cristaux/` sans les `ref_*`. Le test compare.
- Sons (CC0, `tools/sons/recuperer.py`) : `burin-0/1/2`, `four-ouvre`, `cristal`, `eclat`.
  Tous sur `/sons.html`, section 💎.
- `node --test tools/test-cristaux.mjs`
- `node tools/banc-cristaux.mjs 'vue=pieces' 'vue=four&mineral=1' 'vue=boutique&cam=…'` :
  modèles seuls (`client/banc-cristaux.html`).
- `node tools/banc-cristaux.mjs --jeu [--etapes=boutique,eclat,four,bijou,autres,nuit]` : le
  vrai jeu et son serveur, à Chamonix (`client/public/villes/chamonix.json` requis).
