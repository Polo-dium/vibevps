"""Relief d'une image de façade redressée : normales et profondeur par MoGe-2 (MIT), par tuiles, sans carte graphique."""
import sys, time, numpy as np, torch
from pathlib import Path
from PIL import Image
from moge.model.v2 import MoGeModel
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
from huggingface_hub import HfApi
def modele():
    a = HfApi()
    for r in ('microsoft/moge-2-vitl-normal', 'Ruicheng/moge-2-vitl-normal', 'Ruicheng/moge-2-vitb-normal', 'Ruicheng/moge-2-vitl'):
        try:
            c = [x.commit_id for x in a.list_repo_commits(r)]; print(r, [(f.rfilename, f.size) for f in a.model_info(r, files_metadata=True).siblings], len(c), 'versions')
        except Exception as e: print(r, e); continue
        for v in c:  # le fichier model.pt a pu être déplacé : la plus récente version qui l'a encore
            if 'model.pt' in a.list_repo_files(r, revision=v):
                print('modèle', r, v); return MoGeModel.from_pretrained(r, revision=v).eval()
    raise SystemExit('aucun modèle')
m = modele()
im = np.asarray(Image.open(src).convert('RGB')); H, W = im.shape[:2]; T, P = 760, 440
ys = sorted({min(y, H - T) for y in range(0, H, P)}); xs = sorted({min(x, W - T) for x in range(0, W, P)}); n = 0
for y in ys:
    for x in xs:
        d = time.time(); t = torch.from_numpy(im[y:y + T, x:x + T].copy()).permute(2, 0, 1).float() / 255
        with torch.no_grad(): r = m.infer(t, fov_x=12.0, resolution_level=9, use_fp16=False)
        np.savez_compressed(out / f'{y}_{x}.npz', d=r['depth'].numpy().astype(np.float32), n=(r['normal'].numpy() * 127).round().astype(np.int8) if 'normal' in r else 0, m=r['mask'].numpy())
        n += 1; print(y, x, round(time.time() - d), 's', flush=True)
