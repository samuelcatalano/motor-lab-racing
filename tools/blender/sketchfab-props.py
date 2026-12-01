"""Prepara os modelos baixados do Sketchfab para a garagem.

Uso (Blender headless), um modelo por vez:
  /opt/homebrew/bin/blender --background --factory-startup --python tools/blender/sketchfab-props.py -- <origem.glb> <saida.glb> <largura_m|0> <proporcao_de_triangulos> <ancora: bbox|body>

- largura_m: escala uniforme para essa largura em X (0 mantém a escala original, que já está em metros).
- proporcao_de_triangulos: 1 mantém a malha; menor reduz com Decimate (COLLAPSE).
- ancora: 'bbox' centraliza a caixa; 'at:<x>,<y>' centraliza nesse ponto das coordenadas originais (ex.: o corpo do macaco).
  Não escolhemos a peça pelo tamanho da caixa: no macaco, o cabo tem caixa maior que o corpo.

Saída: GLB com a base no nível do piso (Z=0) e a frente em +Y do Blender, que vira +Z no jogo.
"""
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
source, output = args[0], args[1]
target_width = float(args[2])
keep_ratio = float(args[3])
anchor = args[4]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for mesh in meshes:
    mesh.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

def world_bounds(objects):
    # Usa os vértices, não o bound_box: em modo headless o bound_box pode estar desatualizado após join/transform.
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objects:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            lo = Vector((min(a, b) for a, b in zip(lo, w)))
            hi = Vector((max(a, b) for a, b in zip(hi, w)))
    return lo, hi


bpy.ops.object.select_all(action='DESELECT')
for mesh in meshes:
    mesh.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
prop = bpy.context.view_layer.objects.active
# Bake a translação herdada do GLB de origem: senão location é sobrescrita e a ancoragem erra.
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

if keep_ratio < 1.0:
    modifier = prop.modifiers.new('reduce', 'DECIMATE')
    modifier.decimate_type = 'COLLAPSE'
    modifier.ratio = keep_ratio
    bpy.ops.object.modifier_apply(modifier=modifier.name)

lo, hi = world_bounds([prop])
size = hi - lo
if target_width > 0:
    scale = target_width / size.x
    prop.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    lo, hi = world_bounds([prop])

if anchor.startswith('at:'):
    cx, cy = (float(v) for v in anchor[3:].split(','))
else:
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2

prop.location = (-cx, -cy, -lo.z)
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

lo, hi = world_bounds([prop])
tris = sum(len(p.vertices) - 2 for p in prop.data.polygons)
print('PREPARED', output.split('/')[-1], 'size', [round(v, 3) for v in (hi - lo)],
      'min', [round(v, 3) for v in lo], 'max', [round(v, 3) for v in hi], 'tris', tris)

for o in list(bpy.context.scene.objects):
    if o is not prop:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
prop.select_set(True)
bpy.context.view_layer.objects.active = prop
bpy.ops.export_scene.gltf(filepath=output, export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('EXPORTED', output)
