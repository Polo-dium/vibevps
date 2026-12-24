# L'aiguille du Midi, la wingsuit et les saisons de Chamonix

Demandes de Polo du 23/12/2026 : « rajouter une wingsuit », « mettre l'aiguille »,
« le petit musée […] avec les alpinistes qui ont fait l'histoire de la vallée »,
« une terrasse avec un beau point de vue », « une version été où il n'y aura plus
de neige en bas ». Le bâti du jeu est un dessin original, d'après la disposition
des lieux ; aucun plan, aucune photo, aucun texte n'est recopié.

## Le site réel, et ce qu'on en a gardé

| Réel | Source | Dans le jeu |
| --- | --- | --- |
| Piton central, 3 842 m, terrasse sommitale | [1], [2] | terrasse à y = 3 842 |
| Gare haute du téléphérique à 3 777 m, sur le piton nord (3 795 m) | [2] | quai, musée et passerelle à y = 3 777, gendarme à 3 795 |
| Passerelle entre les deux pitons | [2] | 31 m au-dessus du vide |
| Ascenseur de 65 m dans le piton central (3 777 → 3 842 m) | [2] | 65 m en 9 s |
| Salle consacrée à l'alpinisme | [3] | salle de 16 × 11 m, huit panneaux |
| Cabine de verre au-dessus du vide | [1], [3] | petit balcon de verre au sud (dessin à nous) |
| Tunnel vers l'arête et la Vallée Blanche | [1] | balcon autour du piton jusqu'à la neige |

Emplacements : emprises OSM autour de (1390, 5009) et bout de la ligne « TPH
Aiguille du Midi ». Le relief du jeu (RGE ALTI ramené à une grille de 20 m)
culmine à 3 782 m ici : les 60 derniers mètres sont ajoutés en rocher.

## Les textes de la salle (`client/src/world/museeTextes.js`)

- **1786, Balmat et Paccard** : première ascension le 8 août 1786 ; récit de
  Balmat qui minimise le docteur ; Saussure au sommet le 3 août 1787 avec
  Balmat ; récompense promise par Saussure — [4], [5].
- **1808, Marie Paradis** : 14 juillet 1808, servante, avec Balmat, bivouac aux
  Grands Mulets, épuisement, surnom, rafraîchissements — [6]. (La date de 1809
  se lit aussi : c'est celle de son récit.)
- **1821, la Compagnie des guides**, plus ancienne au monde ; Sylviane Tavernier,
  première femme admise en 1985 — [5].
- **1838, Henriette d'Angeville** : 4 septembre, départ à 2 h, sommet à 13 h 15,
  Joseph-Marie Couttet, cinq autres guides et six porteurs, dernière course à
  65 ans — [7] ; félicitations de Marie Paradis — [6].
- **1876, Isabella Straton et Jean Charlet** : première hivernale en janvier avec
  Sylvain Couttet, mariage en novembre, Argentière — [8].
- **1890, Joseph Vallot** : trois jours et trois nuits au sommet en 1887, cabane à
  4 362 m montée par environ 110 guides et porteurs en huit jours, 34e et
  dernière ascension en 1920 — [9].
- **1950, les grands guides** : Armand Charlet, 100 fois l'aiguille Verte par 14
  itinéraires dont 7 nouveaux — [10] ; Lachenal, Terray et Rébuffat à
  l'Annapurna — [5].
- **1955, l'aiguille et son câble** : première ascension le 4 août 1818 — [1] ;
  ancien téléphérique 1909-1927 jamais achevé, actuel construit de 1951 à 1955,
  ascenseur de 65 m — [2] ; second tronçon de 2 867 m sans pylône, record de
  hauteur pendant une vingtaine d'années — [1].

Le tracé rouge de la maquette (montagne de la Côte, Grands Mulets, Grand
Plateau) est approché à la main : à ne pas prendre pour un relevé.

Sources consultées le 23/12/2026 :
[1] en.wikipedia.org/wiki/Aiguille_du_Midi ·
[2] fr.wikipedia.org/wiki/Aiguille_du_Midi ·
[3] en.chamonix.com (page Aiguille du Midi) ·
[4] en.wikipedia.org/wiki/Jacques_Balmat ·
[5] en.chamonix.com/our-inspirations/mont-blanc-mountaineering ·
[6] en.wikipedia.org/wiki/Marie_Paradis ·
[7] en.wikipedia.org/wiki/Henriette_d'Angeville ·
[8] en.wikipedia.org/wiki/Isabella_Charlet-Straton ·
[9] fr.wikipedia.org/wiki/Joseph_Vallot ·
[10] fr.wikipedia.org/wiki/Armand_Charlet

## Refaire les photos

`node tools/banc-cham.mjs --url=http://localhost:5173 --out=/tmp/cham
[--saison=ete] [--vues=terrasse,musee1,aile2]` (serveur et Vite lancés, données
`client/public/villes/chamonix.json`).
