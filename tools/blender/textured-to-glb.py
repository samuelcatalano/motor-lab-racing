"""Importa um FBX, liga texturas aos materiais pelo nome, reduz imagens e exporta GLB.

Uso:
  blender --background --factory-startup --python textured-to-glb.py -- <entrada.fbx> <pasta_texturas> <saida.glb> <mapa.json> <textura_max_px> <proporcao_triangulos>

mapa.json: {"NomeDoMaterial": {"base": "arquivo.png", "rough": "...", "metal": "...", "normal": "..."}, "*": {...}}
Só lê a entrada e as texturas, e grava a saída.
"""
import json
import os
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
source, texture_dir, output, mapping_path = args[0], args[1], args[2], args[3]
tex_max = int(args[4])
keep_ratio = float(args[5])
with open(mapping_path, encoding='utf-8') as handle:
    mapping = json.load(handle)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=source, use_image_search=False)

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


def link_texture(tree, bsdf, image, socket, colorspace, via_normal=False):
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = load_image(image, colorspace)
    if via_normal:
        normal = tree.nodes.new('ShaderNodeNormalMap')
        tree.links.new(node.outputs['Color'], normal.inputs['Color'])
        tree.links.new(normal.outputs['Normal'], bsdf.inputs['Normal'])
    else:
        tree.links.new(node.outputs['Color'], bsdf.inputs[socket])


for material in bpy.data.materials:
    spec = mapping.get(material.name, mapping.get('*'))
    if not spec:
        continue
    material.use_nodes = True
    tree = material.node_tree
    bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = tree.nodes.new('ShaderNodeBsdfPrincipled')
        tree.links.new(bsdf.outputs['BSDF'], tree.nodes['Material Output'].inputs['Surface'])
    if 'base' in spec:
        link_texture(tree, bsdf, spec['base'], 'Base Color', 'sRGB')
    if 'rough' in spec:
        link_texture(tree, bsdf, spec['rough'], 'Roughness', 'Non-Color')
    if 'metal' in spec:
        link_texture(tree, bsdf, spec['metal'], 'Metallic', 'Non-Color')
    if 'normal' in spec:
        link_texture(tree, bsdf, spec['normal'], 'Normal', 'Non-Color', via_normal=True)
    print('TEXTURED', material.name)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if keep_ratio < 1.0:
    for mesh in meshes:
        modifier = mesh.modifiers.new('reduce', 'DECIMATE')
        modifier.decimate_type = 'COLLAPSE'
        modifier.ratio = keep_ratio
        bpy.context.view_layer.objects.active = mesh
        bpy.ops.object.modifier_apply(modifier=modifier.name)

tris = sum(len(p.vertices) - 2 for mesh in meshes for p in mesh.data.polygons)
print('MESHES', len(meshes), 'TRIANGLES', tris, 'IMAGES', len(bpy.data.images))
bpy.ops.export_scene.gltf(filepath=output, export_format='GLB', export_apply=True,
                          export_yup=True, export_materials='EXPORT')
print('EXPORTED', output, round(os.path.getsize(output) / 1e6, 2), 'MB')
