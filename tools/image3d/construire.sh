#!/usr/bin/env bash
# Dans pytorch/pytorch:2.6.0-cuda12.4-cudnn9-devel : compile une fois pour toutes les extensions de Pixal3D (MIT) pour
# les cartes 3090 / A40 / A6000 (8.6) et 4090 / L4 / L40S (8.9). Résultat : /out/*.whl + /out/pixal3d.tar.gz
set -euxo pipefail
export TORCH_CUDA_ARCH_LIST='8.6;8.9' NATTEN_CUDA_ARCH='8.6;8.9' NATTEN_N_WORKERS=4 FORCE_CUDA=1 BUILD_TARGET=cuda MAX_JOBS=4
export NATTEN_WITH_CUDA=1
apt-get update -q && apt-get install -y -q git ninja-build g++ libjpeg-dev > /dev/null
pip install -q wheel setuptools ninja
mkdir -p /src /out && cd /src
git clone -q --recursive https://github.com/JeffreyXiang/CuMesh.git && git -C CuMesh rev-parse HEAD
git clone -q --recursive https://github.com/JeffreyXiang/FlexGEMM.git && git -C FlexGEMM rev-parse HEAD
git clone -q --recursive https://github.com/microsoft/TRELLIS.2.git && git -C TRELLIS.2 rev-parse HEAD
git clone -q https://github.com/TencentARC/Pixal3D.git && git -C Pixal3D rev-parse HEAD
git clone -q https://github.com/valeoai/NAF.git && git -C NAF rev-parse HEAD
for d in CuMesh FlexGEMM TRELLIS.2/o-voxel; do pip wheel --no-build-isolation --no-deps -w /out ./$d; done
pip wheel --no-build-isolation --no-deps -w /out natten==0.21.0
rm -rf Pixal3D/.git Pixal3D/assets NAF/.git NAF/assets
cp -r /outils/nvdiffrast Pixal3D/nvdiffrast
tar czf /out/pixal3d.tar.gz Pixal3D NAF
ls -la /out
