"""Contrôle du remplaçant : chaque pixel d'un dépliage retrouve sa position (python tools/image3d/test_uv.py)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import torch, nvdiffrast.torch as dr
N = 40
g = torch.stack(torch.meshgrid(torch.linspace(0.03, 0.97, N), torch.linspace(0.05, 0.9, N), indexing='xy'), -1).reshape(-1, 2)
i = torch.arange(N * N).view(N, N)
F = torch.cat([torch.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3), torch.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)]).int()
F[::2] = F[::2][:, [0, 2, 1]]  # les deux sens
S = 257
pos = torch.cat([g * 2 - 1, torch.zeros(N * N, 1), torch.ones(N * N, 1)], 1)[None]
rast, _ = dr.rasterize(dr.RasterizeCudaContext(), pos, F, resolution=[S, S])
hit = rast[0, ..., 3] > 0
uv = dr.interpolate(g[None], rast, F)[0][0]
yy, xx = torch.meshgrid(torch.arange(S), torch.arange(S), indexing='ij')
want = torch.stack([(xx + 0.5) / S, (yy + 0.5) / S], -1).float()
inside = (want[..., 0] > 0.031) & (want[..., 0] < 0.969) & (want[..., 1] > 0.051) & (want[..., 1] < 0.899)
assert bool((hit | ~inside).all()), 'trous'
err = float((uv - want)[hit].abs().max())
assert err < 1e-5, err
print('ok', int(hit.sum()), 'pixels, écart max', err)
