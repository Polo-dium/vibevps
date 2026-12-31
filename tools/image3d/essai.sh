#!/usr/bin/env bash
# Dans l'image d'exécution (celle du GPU loué) : tout s'installe et s'importe, sans carte graphique ni poids.
set -euxo pipefail
cd /tmp && tar xzf /out/pixal3d.tar.gz
time pip install -q --no-cache-dir -r /outils/exigences.txt
pip install -q --no-cache-dir --no-deps /out/*.whl
pip list 2>/dev/null | grep -i -E "torch|natten|cumesh|flex|voxel|transformers|moge|utils3d|triton|pillow|numpy" || true
python /outils/test_uv.py
cd Pixal3D && ATTN_BACKEND=sdpa SPARSE_ATTN_BACKEND=sdpa python - <<'P'
import torch, cumesh, flex_gemm, o_voxel, natten, trimesh
print('cartes compilées', torch.cuda.get_arch_list(), 'cuda', torch.version.cuda)
import inference
from pixal3d.pipelines import Pixal3DImageTo3DPipeline
from pixal3d.trainers.flow_matching.mixins.image_conditioned_proj import DinoV3ProjFeatureExtractor
from moge.model.v2 import MoGeModel
import sys; sys.path.insert(0, '/tmp/NAF')
m = torch.hub.load('/tmp/NAF', 'naf', source='local', pretrained=False); print(m.load_state_dict(torch.load('/tmp/NAF/naf_release.pth', map_location='cpu')))
print('IMPORTS OK')
P
python - <<'P'
from huggingface_hub import HfApi
a = HfApi(); T = 0
for r in ['TencentARC/Pixal3D', 'camenduru/dinov3-vitl16-pretrain-lvd1689m', 'Ruicheng/moge-2-vitl', 'briaai/RMBG-2.0', 'ZhengPeng7/BiRefNet']:
    try:
        i = a.model_info(r, files_metadata=True); s = sum(f.size or 0 for f in i.siblings); print(r, 'gated', i.gated, i.sha, f'{s/1e9:.1f} Go', (i.card_data or {}).get('license')); T += s
        if r.startswith('Tencent'):
            for f in i.siblings: print('   ', f.rfilename, f'{(f.size or 0)/1e9:.2f}')
    except Exception as e: print(r, type(e).__name__, str(e)[:200])
import urllib.request
try: print(urllib.request.urlopen('https://huggingface.co/TencentARC/Pixal3D/raw/main/pipeline.json').read().decode()[:4000])
except Exception as e: print(e)
P
