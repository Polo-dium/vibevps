#!/usr/bin/env python3
"""Un lot de morceaux Suno → les radios du jeu (client/public/radios + client/src/radios.js).

  python3 tools/sons/radios.py <dossier d'originaux>

Le titre est lu dans le nom du fichier (« 07 - Quai désert.mp3 », le numéro ne compte pas) et cherché dans TITRES (le
tableau de suivi de Polo : numéro, titre, station). Chaque morceau : silences de début et de fin coupés, volume ramené à
−15,5 LUFS (crêtes sous −1 dB), MP3 112 kb/s. Déjà dans le jeu = laissé tel quel (fichiers gardés un an par les navigateurs)."""
import json, re, subprocess, sys, unicodedata
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]; SORTIE = RACINE / 'client/public/radios'; JS = RACINE / 'client/src/radios.js'; CIBLE = -15.5
STATION = {
 'periph': "1 Périph de nuit|19 Tunnel sous Fourvière|20 Néons mouillés|21 Plein phare|22 Dernière sortie|23 Quai désert",
 'presquile': "2 Presqu'île|24 Métro D|25 Pentes|26 Appel manqué|27 Vitres baissées|28 Minuit Bellecour",
 'bouchon': "3 Le Bouchon|29 Nappe à carreaux|30 Quenelle swing|31 Le patron offre|32 Café froid|33 Mâchon du matin",
 'tournee': "4 Dernière tournée|34 Tabouret du fond|35 L'ardoise|36 Pluie sur le Rhône|37 Chaises sur les tables|38 Dernier métro raté",
 'dub': "5 Traboule Dub|39 Cour intérieure|40 Écho des pierres|41 Passage secret|42 Ska du Vieux Lyon|43 Sieste sur les quais",
 'garage': "6 Garage Fourvière|44 Contrôle technique|45 Bouchon sur l'A7|46 Répète à la cave|47 Feu orange|48 Ficelle en folie",
 'soleil': "7 Soleil Guillotière|49 Place du Pont|50 Mangue et piment|51 Balcon d'en face|52 Sono du quartier|53 Cousine au mariage",
 'hangar': "8 Hangar 69|11 Toit ouvert|12 Sucre brut|13 Confluence|14 Ligne acide|15 Charpente métallique|16 Dix mille ombres|17 Quatre heures du mat|18 Lever de rideau",
 'postale': "9 Carte postale|54 Mon scooter bleu|55 Le facteur est amoureux|56 Dimanche à la vogue|57 Téléphone en panne|58 Un été sans toi",
 'montblanc': "10 Route du Mont Blanc|60 Mer de Glace|62 Tempête au col|63 Le sommet reste pur",  # (59 et 61 : titres à relever dans le tableau)
}
def slug(t): return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()).strip('-')
def court(t): return slug(re.sub(r'\s*\((?:version|v)?\s*[ab]\)\s*$|\s+[-–—]\s*(?:version\s*)?[ab]$', '', t, flags=re.I)).replace('-', '')
TITRES = {court(x.split(' ', 1)[1]): (int(x.split(' ', 1)[0]), x.split(' ', 1)[1], s) for s, l in STATION.items() for x in l.split('|')}

def ff(*a): return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *map(str, a)], capture_output=True, text=True, check=True).stderr
COUPE = 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.4,areverse'
def mesure(f, filtre=''):
    r = ff('-i', f, '-af', (filtre + ',' if filtre else '') + 'loudnorm=print_format=json', '-f', 'null', '-'); d = json.loads(r[r.rindex('{'):r.rindex('}') + 1]); return float(d['input_i']), float(d['input_tp'])

inconnus = []
for f in sorted(Path(sys.argv[1]).glob('*.mp3')):
    t = TITRES.get(court(unicodedata.normalize('NFC', re.sub(r'^\s*\d+\s*[-–—._]\s*', '', f.stem))))
    if not t: inconnus.append(f.name); continue
    n, titre, st = t; sortie = SORTIE / f'{n:02d}-{slug(titre)}.mp3'
    if sortie.exists(): print('déjà là', sortie.name); continue
    i, tp = mesure(f, COUPE); gain = min(CIBLE - i, 12); lim = ',alimiter=limit=0.87:level=0:attack=5:release=60' if tp + gain > -1.2 else ''
    ff('-i', f, '-map', '0:a:0', '-map_metadata', '-1', '-af', f'{COUPE},volume={gain:.2f}dB{lim}', '-ar', 48000, '-ac', 2, '-c:a', 'libmp3lame', '-b:a', '112k', '-write_xing', 0, '-id3v2_version', 0, sortie)
    d = sortie.stat().st_size * 8 / 112000; j, tq = mesure(sortie)
    js = JS.read_text(); k = js.index(f"id: '{st}'"); fin = js.index('\n    ],', k); bloc = js[k:fin]; lignes = bloc.split('\n'); tete = [l for l in lignes if not l.startswith('      [')]; morceaux = [l for l in lignes if l.startswith('      [')] + [f'      [{json.dumps(titre, ensure_ascii=False)}, \'{sortie.name}\', {d:.1f}],']
    morceaux.sort(key=lambda l: int(re.search(r"'(\d+)-", l)[1])); JS.write_text(js[:k] + '\n'.join(tete + morceaux) + js[fin:])
    print(f'{sortie.name:34} {st:10} {d:6.1f} s  {i:6.1f} → {j:6.1f} LUFS, crête {tq:5.1f} dB')
if inconnus: print('TITRES INCONNUS :', inconnus); sys.exit(1)
