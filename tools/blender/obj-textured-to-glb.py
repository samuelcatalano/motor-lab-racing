"""Importa um OBJ, liga texturas ao material único, reduz imagens e exporta GLB.

Uso:
  blender --background --factory-startup --python obj-textured-to-glb.py -- <entrada.obj> <pasta_texturas> <saida.glb> <mapa.json> <textura_max_px> <altura_m|0>

altura_m: escala uniforme para essa altura em Z (altura do objeto no Blender); 0 mantém a escala do OBJ.
mapa.json: {"*": {"base": "arquivo.jpg", "rough": "...", "metal": "...", "normal": "..."}}
Só lê a entrada e as texturas, e grava a saída.
"""
import json
import os
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
source, texture_dir, output, mapping_path = args[0], args[1], args[2], args[3]
tex_max = int(args[4])
target_height = float(args[5]) if len(args) > 5 else 0.0
with open(mapping_path, encoding='utf-8') as handle:
    spec = json.load(handle)['*']

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=source, forward_axis='NEGATIVE_Z', up_axis='Y')

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
# O importador de OBJ põe a conversão de eixos na rotação do objeto; aplicar antes de medir,
# senão dimensions (sem rotação) mede o eixo errado.
bpy.ops.object.select_all(action='DESELECT')
for mesh in meshes:
    mesh.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
if target_height > 0:
    factor = target_height / max(m.dimensions.z for m in meshes)
    bpy.ops.object.select_all(action='DESELECT')
    for mesh in meshes:
        mesh.select_set(True)
        mesh.scale = (factor, factor, factor)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
material = bpy.data.materials.new('extinguisher')
material.use_nodes = True
for mesh in meshes:
    mesh.data.materials.clear()
    mesh.data.materials.append(material)

tree = material.node_tree
bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
cache = {}


def load_image(name, colorspace):
    key = (name, colorspace)
    if key not in cache:
        image = bpy.data.images.load(os.path.join(texture_dir, name), check_existing=False)
        image.colorspace_settings.name = colorspace
        if max(image.size) > tex_max:
            scale = tex_max / max(image.size)
            image.scale(int(image.size[0] * scale), int(image.size[1] * scale))
        cache[key] = image
    return cache[key]


def link_texture(image, socket, colorspace, via_normal=False):
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = load_image(image, colorspace)
    if via_normal:
        normal = tree.nodes.new('ShaderNodeNormalMap')
        tree.links.new(node.outputs['Color'], normal.inputs['Color'])
        tree.links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])
    else:
        tree.links.new(node.outputs['Color'], bsdf.inputs[socket])


if 'base' in spec:
    link_texture(spec['base'], 'Base Color', 'sRGB')
if 'rough' in spec:
    link_texture(spec['rough'], 'Roughness', 'Non-Color')
if 'metal' in spec:
    link_texture(spec['metal'], 'Metallic', 'Non-Color')
if 'normal' in spec:
    link_texture(spec['normal'], 'Normal', 'Non-Color', via_normal=True)

tris = sum(len(p.vertices) - 2 for mesh in meshes for p in mesh.data.polygons)
print('MESHES', len(meshes), 'TRIANGLES', tris, 'IMAGES', len(bpy.data.images))
for mesh in meshes:
    print('DIMENSIONS', mesh.name, [round(v, 3) for v in mesh.dimensions])
bpy.ops.export_scene.gltf(filepath=output, export_format='GLB', export_apply=True,
                          export_yup=True, export_materials='EXPORT')
print('EXPORTED', output, round(os.path.getsize(output) / 1e6, 2), 'MB')
