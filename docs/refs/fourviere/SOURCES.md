# Fourvière : photos libres (Wikimedia Commons)

Domaine public ou CC0 seulement (le jeu sera vendu). Trouvées par `tools/photos/monuments.py` (branche `claude/photos-monuments`).

- Façade, haut (`11.jpg`) : Vassil, Public domain, <https://commons.wikimedia.org/wiki/File:ND_de_Fourvi%C3%A8re_Lyon_250709_07.jpg>
- Façade, arcs du sud (`8.jpg`) : Vassil, Public domain, <https://commons.wikimedia.org/wiki/File:ND_de_Fourvi%C3%A8re_Lyon_250709_08.jpg>
- Façade, arcs du nord (`9.jpg`), ange et lion : Vassil, Public domain, <https://commons.wikimedia.org/wiki/File:ND_de_Fourvi%C3%A8re_Lyon_250709_09.jpg>
- Relief du portail : Vassil, Public domain, <https://commons.wikimedia.org/wiki/File:ND_de_Fourvi%C3%A8re_Lyon_250709_10.jpg>
- `vierge.png` : Romainbehar, CC0, <https://commons.wikimedia.org/wiki/File:Lyon_5e_-_Chapelle_Saint-Thomas_-_Clocher_et_Vierge,_depuis_le_toit_de_la_basilique_Notre-Dame_de_Fourvi%C3%A8re_01.jpg>
- `saint-michel.png` : Romainbehar, CC0, <https://commons.wikimedia.org/wiki/File:Lyon_5e_-_Basilique_Notre-Dame_de_Fourvi%C3%A8re_-_Saint_Michel_terrassant_le_dragon_(Paul-%C3%89mile_Millefaut).jpg>

`tools/monuments/fourviere/` : `reperes.py` retrouve la caméra de chaque photo (points relevés à la main, façade plane),
`redresser.py` la remet à plat à 1 cm par pixel, `assembler.py` raccorde les trois.
