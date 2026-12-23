"""python tools/export-gnm.py gnm_openxr_head.npz chemin/vers/tete-v4.bin.gzdata
Source https://huggingface.co/google/gnm-v4/resolve/main/v4_0/gnm_openxr_head.npz
Google GNM v4, Apache 2.0. Export modifié, sans base d'identités ni textures.
"""
import gzip
import hashlib
import sys
from pathlib import Path
import numpy as np

source, cible = map(Path, sys.argv[1:])
if hashlib.sha256(source.read_bytes()).hexdigest() != '92b12b276fa9612c529ff58ff68847691ba31ec3551f498f8f7e32a5dc544229':
    raise ValueError('Archive OpenXR v4 incorrecte')
m = np.load(source, allow_pickle=False)
groupes = dict(zip(m['vertex_group_names'], m['vertex_groups'].astype(bool)))
expressions = dict(zip(m['expression_names'], m['expression_basis']))
points = m['template_vertex_positions']
couleurs = np.zeros(len(points), dtype='u1')
for i, nom in enumerate(['upper_lip', 'lower_lip', 'mouth_sock', 'tongue', 'gums',
                         'teeth', 'scleras', 'irises', 'pupils'], 1):
    couleurs[groupes[nom]] = i
# Écarter la cornée transparente et la base du cou.
garde = (~groupes['eye_exteriors']) & (points[:, 1] > .125)
faces = m['triangles']
faces = (garde.cumsum() - 1)[faces[garde[faces].all(axis=1)]]
def duo(nom):
    return expressions[nom + '_l'] + expressions[nom + '_r']

# Le dernier triplet pilote le regard horizontal des deux globes.
regard = duo('eyes_look_left').copy()
regard[groupes['eye_interiors']] = [.003, 0, 0]
poses = [expressions['jaw_drop'], duo('eyes_closed'), duo('lip_corner_puller'),
         expressions['outer_brow_raiser_l'] + duo('inner_brow_raiser') * .6, regard]
# En-tête, positions (0,01 mm), régions, déplacements (0,3 mm), indices.
blocs = [np.array([4, garde.sum(), faces.size], dtype='<u4'),
         np.rint((points[garde] - [0, .25, 0]) * 100000).astype('<i2'),
         couleurs[garde]]
for pose in poses:
    blocs.append(np.rint(pose[garde] / .0003).clip(-127, 127).astype('i1'))
blocs.append(faces.astype('<u2'))
cible.write_bytes(gzip.compress(b''.join(b.tobytes() for b in blocs), mtime=0))
