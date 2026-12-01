"""Separa só a borracha de cada composto (HARD, MEDIUM, SOFT) de um pacote de rodas e prepara pneus para as barreiras.

Uso (Blender headless):
  /opt/homebrew/bin/blender --background --factory-startup --python tools/blender/f1-tyres-prep.py -- <origem.glb> <saida.glb> <diametro_m>

- Mantém só os objetos cujo material começa com HARD_TYRE, MEDIUM_TYRE ou SOFT_TYRE; aros, freios e parafusos saem.
- A transformação (nós do GLB, centro, rotação e escala) é calculada a partir dos vértices no mundo e aplicada
  direto na malha, sem depender de bound_box nem de transform_apply (que falham em modo headless).
- Cada pneu fica com o eixo na vertical (Z do Blender, Y no GLB), centrado na origem e com o diâmetro pedido.
"""
import sys

import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
source, output, target_diameter = args[0], args[1], float(args[2])
COMPOUNDS = {'HARD_TYRE': 'HARD', 'MEDIUM_TYRE': 'MEDIUM', 'SOFT_TYRE': 'SOFT'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

keep = {}
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH':
        continue
    names = [s.material.name for s in obj.material_slots if s.material]
    key = next((COMPOUNDS[k] for k in COMPOUNDS for n in names if n.startswith(k)), None)
    if key and key not in keep:
        keep[key] = obj
    else:
        bpy.data.objects.remove(obj, do_unlink=True)
assert set(keep) == {'HARD', 'MEDIUM', 'SOFT'}, sorted(keep)

for key, obj in keep.items():
    world = obj.matrix_world.copy()
    points = [world @ v.co for v in obj.data.vertices]
    lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    size = hi - lo
    width_axis = min(range(3), key=lambda i: size[i])
    other = [size[i] for i in range(3) if i != width_axis]
    factor = target_diameter / max(other)
    # Largura -> Z do Blender (vira Y no GLB). Rotação que leva o eixo mais curto para Z.
    if width_axis == 0:
        rotation = Matrix.Rotation(1.5707963, 4, 'Y')
    elif width_axis == 1:
        rotation = Matrix.Rotation(1.5707963, 4, 'X')
    else:
        rotation = Matrix.Identity(4)
    centre = (lo + hi) / 2
    final = Matrix.Scale(factor, 4) @ rotation @ Matrix.Translation(-centre) @ world
    obj.data.transform(final)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    obj.data.update()
    obj.name = key
    pts = [v.co for v in obj.data.vertices]
    print('TYRE', key, 'size_blender', [round(max(p[i] for p in pts) - min(p[i] for p in pts), 3) for i in range(3)])

bpy.ops.object.select_all(action='DESELECT')
for obj in keep.values():
    obj.select_set(True)
bpy.context.view_layer.objects.active = keep['HARD']
bpy.ops.export_scene.gltf(filepath=output, export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('EXPORTED', output)
