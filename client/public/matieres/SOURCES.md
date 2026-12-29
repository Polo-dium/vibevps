# Matières de près — provenance

Scans Poly Haven, licence CC0 (https://polyhaven.com/license), 1K, couleur
(`_diff`) et normales OpenGL (`_nor_gl`), réencodés en WebP (couleur 1024 px q82, normales réduites à 512 px q90) :

| fichier    | texture Poly Haven |
|------------|--------------------|
| asphalte_* | asphalt_02         |
| trottoir_* | asphalt_pit_lane   |
| sol_*      | gravelly_sand      |
| herbe_*    | forrest_ground_01  |
| sousbois_* | brown_mud_leaves_01 |
| enduit_*   | yellow_plaster     |
| pierre_*   | sandstone_cracks   |
| moellons_* | medieval_blocks_02 |
| ecorce_*   | bark_platanus (relief seul) |
| neige_n    | snow_field_aerial (R, G = pentes centrées et étirées ; B = nuance) |
| neigefoulee_n | snow_01 (même rangement : traces de pas du bourg) |

Repli maison (même nom de fichier) : `python3 tools/matieres/gen.py`.
