# L'autoroute Bellecour – Chamonix

**Jouer.** Quai Jules-Courmont, à deux pas de Bellecour (repère 🏁 sur la carte), ou borne VOITURE de la salle d'arcade.
On choisit sa machine, le chrono part au premier mètre. Le GPS mène à l'autoroute par les quais, puis c'est tout droit
jusqu'à Chamonix. N'importe quelle voiture ou moto prise en ville peut aussi y rouler, sans chrono, dans les deux sens.

**Le trajet.** 221 km, le vrai tracé : A42 jusqu'à Pont-d'Ain, A40 « des Titans » (tunnel de Chamoise, viaducs de Nantua
et de Bellegarde, tunnel du Vuache), vallée de l'Arve, viaduc des Égratz, Route Blanche.

**Données.** IGN (BD TOPO, RGE ALTI, BD ORTHO), Licence Ouverte 2.0. Pour les refaire : action « Autoroute de Lyon à
Chamonix » (~20 min), puis recopier la branche `autoroute-data` dans `client/public/autoroute/`.

**Ce qui n'y est pas encore** : la circulation, les aires et les péages, les bretelles de sortie, les petites routes
sous les viaducs, le dévers des virages, les autres joueurs vus à la bonne vitesse en F1, des chapelles et calvaires
au bord de la route (idée de Polo).

## Durée à fond

Calculée par `tools/test-autoroute.mjs` (vraie physique, pilote qui freine avant les virages, du quai
Charles-de-Gaulle à Chamonix) : F1 35,7 min, hypersportive 49,8 min, coupé 66,6 min. Ajouter 1 à 2 minutes de quais
depuis Bellecour. Personne n'a encore fait le trajet entier dans le jeu.
