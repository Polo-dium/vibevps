#!/usr/bin/env bash
# Dans pytorch/pytorch:2.6.0-cuda12.4-cudnn9-devel : compile une fois pour toutes les extensions de Pixal3D (MIT) pour
# les cartes 3090 / A40 / A6000 (8.6) et 4090 / L4 / L40S (8.9). Résultat : /out/*.whl + /out/pixal3d.tar.gz
set -euxo pipefail
export TORCH_CUDA_ARCH_LIST='8.6;8.9' FORCE_CUDA=1 BUILD_TARGET=cuda MAX_JOBS=4 CMAKE_BUILD_PARALLEL_LEVEL=4
export NATTEN_CUDA_ARCH='8.6;8.9' NATTEN_WITH_CUDA=1 NATTEN_N_WORKERS=4
apt-get update -q && apt-get install -y -q git ninja-build g++ curl libjpeg-dev > /dev/null
pip install -q 'setuptools>=77' wheel ninja
mkdir -p /src /out && cd /src
prendre() { git clone -q https://github.com/$1.git && git -C ${1#*/} checkout -q $2 && git -C ${1#*/} submodule update -q --init --recursive; } # versions figées
prendre JeffreyXiang/CuMesh 12289e1062f0603f2f0d0771b02e1395d247f26f
prendre JeffreyXiang/FlexGEMM 6dd94a859c26ee8246888502eada3dd8ad85532e
prendre microsoft/TRELLIS.2 75fbf0183001ed9876c8dbb35de6b68552ee08bd
prendre TencentARC/Pixal3D f7cf38429b0bd264f1995f0f8743a88b1c728b94
prendre valeoai/NAF 37f2dfc180f2de53d98bd601109c0da0dd6b0f43
prendre microsoft/MoGe 7ff472ddecc2f05fa2efc5396337b3e0de5f7247
prendre EasternJournalist/utils3d-moge 62f09d58509485564e24d5d9f6aac9ee9ebc0c37
for d in FlexGEMM MoGe utils3d-moge CuMesh TRELLIS.2/o-voxel; do pip wheel --no-build-isolation --no-deps -w /out ./$d; done
pip wheel --no-deps -w /out https://github.com/LDYang694/Storages/releases/download/20260430/utils3d-0.0.2-py3-none-any.whl
curl -fsSL -o NAF/naf_release.pth https://github.com/valeoai/NAF/releases/download/model/naf_release.pth
pip wheel --no-build-isolation --no-deps -w /out natten==0.21.0
rm -rf Pixal3D/.git Pixal3D/assets NAF/.git NAF/assets
cp -r /outils/nvdiffrast Pixal3D/nvdiffrast
tar czf /out/pixal3d.tar.gz Pixal3D NAF
ls -la /out
