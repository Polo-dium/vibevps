"""Rastérisation d'un dépliage UV, et rien d'autre : ce que demande o_voxel.postprocess.to_glb.
Même convention de sortie que l'original : (u, v, z, numéro du triangle + 1), u et v = poids des sommets 0 et 1."""
import torch


class RasterizeCudaContext:
    def __init__(self, *_, **__):
        pass


def rasterize(_ctx, pos, tri, resolution, **__):
    h, w = resolution
    p = pos[0]
    dev = p.device
    xy = p[:, :2] / p[:, 3:4]
    s = torch.stack([(xy[:, 0] * 0.5 + 0.5) * w - 0.5, (xy[:, 1] * 0.5 + 0.5) * h - 0.5], 1).double()  # centre de pixel = entier
    t = tri.long()
    a, b, c = s[t[:, 0]], s[t[:, 1]], s[t[:, 2]]
    out = torch.zeros((h * w, 4), dtype=torch.float32, device=dev)
    mn = torch.minimum(torch.minimum(a, b), c).ceil().clamp(min=0).long()
    mx = torch.maximum(torch.maximum(a, b), c).floor().long()
    mx = torch.stack([mx[:, 0].clamp(max=w - 1), mx[:, 1].clamp(max=h - 1)], 1)
    size = (mx - mn + 1).clamp(min=0)
    n = size[:, 0] * size[:, 1]
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    order = torch.nonzero((n > 0) & (area.abs() > 1e-12)).flatten()
    budget, start = 8_000_000, 0
    cum = torch.cumsum(n[order], 0)
    while start < len(order):  # paquets de triangles, bornés en nombre de pixels à essayer
        base = cum[start - 1] if start else cum.new_zeros(())
        end = max(start + 1, int(torch.searchsorted(cum, base + budget, right=True)))
        f = order[start:end]
        k = n[f]
        who = torch.repeat_interleave(torch.arange(len(f), device=dev), k)
        rank = torch.arange(int(k.sum()), device=dev) - (torch.cumsum(k, 0) - k)[who]
        fw = f[who]
        px = mn[fw, 0] + rank % size[fw, 0]
        py = mn[fw, 1] + torch.div(rank, size[fw, 0], rounding_mode='floor')
        A, B, C, D = a[fw], b[fw], c[fw], area[fw]
        x, y = px.double(), py.double()
        u = ((B[:, 0] - x) * (C[:, 1] - y) - (B[:, 1] - y) * (C[:, 0] - x)) / D
        v = ((C[:, 0] - x) * (A[:, 1] - y) - (C[:, 1] - y) * (A[:, 0] - x)) / D
        ok = (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9)
        out[(py * w + px)[ok]] = torch.stack([u[ok].float(), v[ok].float(), torch.zeros_like(u[ok]).float(), (fw[ok] + 1).float()], 1)
        start = end
    return out.view(1, h, w, 4), None


def interpolate(attr, rast, tri, **__):
    r = rast[0]
    f = r[..., 3].round().long()
    hit = f > 0
    t = tri.long()[(f[hit] - 1)]
    a = attr[0]
    u, v = r[hit][:, 0:1], r[hit][:, 1:2]
    out = torch.zeros((*f.shape, a.shape[1]), dtype=a.dtype, device=a.device)
    out[hit] = a[t[:, 0]] * u + a[t[:, 1]] * v + a[t[:, 2]] * (1 - u - v)
    return out.unsqueeze(0), None
