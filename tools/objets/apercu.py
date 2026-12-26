"""Vignettes, licence et fiche technique (triangles, matériaux, cotes) de quelques objets SimReady."""
import json, os, sys, urllib.request, urllib.parse
from pxr import Usd, UsdGeom, UsdShade
DEPOT = 'nvidia/simready-assets'; sortie = sys.argv[1]; os.makedirs(sortie, exist_ok=True)
VUS = '''bed_hospital_standard_a02 Xray_machine_buckyTable_a01 Xray_machine_buckyStand_a01 Xray_machine_XrayArmRack_a01 chair_hospital_a01 cart_computer_a01 device_otoscope_a01 container_system_sterilising_b01
construction_firstAidPoint_trolley_a01 equipment_rolling_tool_cabinet_a01 equipment_rolling_tool_chest_cabinet_combo_d01 equipment_diagnostic_cart_f01 equipment_liftTable_scissorMobile_a01 equipment_mechanic_tool_cart_g01 engineAssembly_v12_engine_a01
appliance_powerGenerator_taiwanese_a01 equipment_airCompressor_a01 climate_heater_dieselTorpedo_a01 climate_shopFan_floorAxial_a01 drum_steel_a01 fireProtection_extinguisher_portable_a01 crate_plywood_b01 furniture_workbench_standard_d01 cabinet_drum_flammable_a02 cart_luggage_platform_a01 facilityFurniture_lockerUnit_multiDoor_a01'''.split()
def lire(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'vibe-lyon'}), timeout=300).read()
D = json.loads(lire(f'https://huggingface.co/api/datasets/{DEPOT}')); sha = D['sha']; F = [s['rfilename'] for s in D['siblings']]
url = lambda f, d=DEPOT, s=sha: f'https://huggingface.co/datasets/{d}/resolve/{s}/' + urllib.parse.quote(f)
fiche = {}
for n in VUS:
    L = [f for f in F if f.startswith(n + '/')]
    v = [f for f in L if f.endswith('_thumbnail.png')] or [f for f in L if f.endswith('.usd.png')]
    if v: open(f'{sortie}/{n}.png', 'wb').write(lire(url(v[0])))
    if not fiche: open(f'{sortie}/LICENSE.txt', 'wb').write(lire(url(f'{n}/.metadata/LICENSE.txt')))
    U = [f for f in L if f.lower().endswith(('.usd', '.usda', '.usdc'))]; fiche[n] = {'usd': U}
    for f in U: p = f'/tmp/u/{f}'; os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(lire(url(f)))
    try:
        r = next((f for f in U if os.path.basename(f).startswith('sm_')), U[0]); st = Usd.Stage.Open(f'/tmp/u/{r}'); tri = 0; mats = {}
        for p in st.Traverse():
            if p.IsA(UsdGeom.Mesh): tri += sum(c - 2 for c in (UsdGeom.Mesh(p).GetFaceVertexCountsAttr().Get() or []))
            if p.IsA(UsdShade.Shader): s = UsdShade.Shader(p); mats[str(p.GetPath())] = [s.GetShaderId()] + [f'{i.GetBaseName()}={i.Get()}' for i in s.GetInputs()][:14]
        b = UsdGeom.BBoxCache(0, ['default', 'render']).ComputeWorldBound(st.GetPseudoRoot()).ComputeAlignedRange()
        fiche[n].update(racine=r, triangles=tri, axe=str(UsdGeom.GetStageUpAxis(st)), metres=UsdGeom.GetStageMetersPerUnit(st), cotes=[round(x, 3) for x in b.GetSize()] , mats=dict(list(mats.items())[:14]), nm=len(mats))
    except Exception as e: fiche[n]['erreur'] = str(e)[:300]
    print(n, fiche[n].get('triangles'), fiche[n].get('cotes'), fiche[n].get('erreur', ''))
for d in ('nvidia/PhysicalAI-SimReady-Warehouse-01', 'nvidia/simready-central-library'):
    try:
        E = json.loads(lire(f'https://huggingface.co/api/datasets/{d}')); G = [s['rfilename'] for s in E['siblings']]
        fiche['__' + d] = {'licence': (E.get('cardData') or {}).get('license'), 'verrou': E.get('gated'), 'n': len(G), 'chariots': [f for f in G if any(k in f.lower() for k in ('forklift', 'pallet_jack', 'palletjack', 'pickup', 'truck'))][:60], 'debut': G[:20]}
    except Exception as e: fiche['__' + d] = str(e)
json.dump(fiche, open(f'{sortie}/fiche.json', 'w'), indent=1, default=str)
