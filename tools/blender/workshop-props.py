"""Modela os objetos da oficina da garagem e exporta um GLB.

Uso (Blender headless):
  /opt/homebrew/bin/blender --background --factory-startup --python tools/blender/workshop-props.py -- public/assets/garage/workshop-props.glb

As coordenadas seguem o jogo (Three.js, Y para cima, Z para a frente do kart):
um ponto (x, y, z) do jogo vira (x, -z, y) no Blender. Assim as posições usadas em
garage-view.js continuam valendo, e o GLB sai alinhado com o resto da oficina.
"""
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def to_b(x, y, z):
    return Vector((x, -z, y))


def rot_z(angle):
    """Rotação em torno do eixo Z do jogo (no plano XY), como o `angle` de garage-view.js."""
    return Matrix.Rotation(-angle, 3, 'Y').to_4x4()


# ---- materiais (cores do jogo em sRGB, convertidas para linear)
def linear(hex_value):
    channels = [(hex_value >> s) & 255 for s in (16, 8, 0)]
    return tuple((c / 255) ** 2.2 for c in channels) + (1.0,)


MATERIALS = []


def material(name, hex_value, roughness=.6, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(hex_value)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    MATERIALS.append(mat)
    return len(MATERIALS) - 1


ENAMEL = material('enamel', 0x244367, .55, .10)
DARK = material('dark', 0x26374b, .62, .20)
STEEL = material('steel', 0x70808b, .38, .90)
CHROME = material('chrome', 0xa0a9ac, .22, 1.0)
YELLOW = material('yellow', 0xffd433, .48, .05)
RUBBER = material('rubber', 0x1d2024, .90, 0.0)
RED = material('extinguisher_red', 0xb92f26, .40, .05)
PLASTER = material('label', 0xa5a094, .85, 0.0)
CABINET = material('cabinet', 0x365879, .6, .2)

MESH = bmesh.new()


def merge(temp, slot, smooth):
    """Copia uma peça temporária para a malha final, com o material e o sombreado escolhidos."""
    mapping = {v: MESH.verts.new(v.co) for v in temp.verts}
    for face in temp.faces:
        new_face = MESH.faces.new([mapping[v] for v in face.verts])
        new_face.material_index = slot
        new_face.smooth = smooth
    temp.free()


def box(slot, center, size, bevel=.006, angle=0.0):
    """Caixa com cantos arredondados. `size` é (largura X, altura Y, profundidade Z) do jogo."""
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    offset = min(bevel, min(size) / 3)
    if offset > 0:
        bmesh.ops.bevel(temp, geom=list(temp.edges), offset=offset, segments=2, affect='EDGES')
    scale = Matrix.Diagonal(Vector((size[0], size[2], size[1], 1.0)))
    transform = Matrix.Translation(to_b(*center)) @ rot_z(angle) @ scale
    bmesh.ops.transform(temp, matrix=transform, verts=temp.verts)
    merge(temp, slot, smooth=False)


AXIS_ROTATION = {
    'y': Matrix.Identity(4),
    'x': Matrix.Rotation(math.pi / 2, 4, 'Y'),
    'z': Matrix.Rotation(math.pi / 2, 4, 'X'),
}


def cylinder(slot, center, radius, height, axis='y', top=None, segments=24):
    """Cilindro (ou cone, com `top`). Eixo 'y' vertical, 'x' e 'z' na horizontal, como no jogo."""
    temp = bmesh.new()
    bmesh.ops.create_cone(temp, cap_ends=True, cap_tris=False, segments=segments,
                          radius1=radius, radius2=radius if top is None else top, depth=height)
    transform = Matrix.Translation(to_b(*center)) @ AXIS_ROTATION[axis]
    bmesh.ops.transform(temp, matrix=transform, verts=temp.verts)
    merge(temp, slot, smooth=True)


def torus(slot, center, major, minor, axis='y', segments=28, sides=8):
    temp = bmesh.new()
    rings = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        row = []
        for j in range(sides):
            b = 2 * math.pi * j / sides
            radius = major + minor * math.cos(b)
            row.append(temp.verts.new((radius * math.cos(a), radius * math.sin(a), minor * math.sin(b))))
        rings.append(row)
    for i in range(segments):
        for j in range(sides):
            quad = [rings[i][j], rings[(i + 1) % segments][j],
                    rings[(i + 1) % segments][(j + 1) % sides], rings[i][(j + 1) % sides]]
            temp.faces.new(quad)
    rot = {'y': Matrix.Identity(4), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'),
           'z': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    bmesh.ops.transform(temp, matrix=Matrix.Translation(to_b(*center)) @ rot, verts=temp.verts)
    merge(temp, slot, smooth=True)


def tube(slot, points, radius, segments=10):
    """Mangueira ou cabo: segmentos cilíndricos com juntas esféricas, passando pelos pontos."""
    for start, end in zip(points, points[1:]):
        a, b = to_b(*start), to_b(*end)
        direction = b - a
        temp = bmesh.new()
        bmesh.ops.create_cone(temp, cap_ends=True, cap_tris=False, segments=segments,
                              radius1=radius, radius2=radius, depth=direction.length)
        rotation = direction.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.transform(temp, matrix=Matrix.Translation((a + b) / 2) @ rotation, verts=temp.verts)
        merge(temp, slot, smooth=True)
    for point in points:
        temp = bmesh.new()
        bmesh.ops.create_icosphere(temp, subdivisions=2, radius=radius)
        bmesh.ops.transform(temp, matrix=Matrix.Translation(to_b(*point)), verts=temp.verts)
        merge(temp, slot, smooth=True)


# ======================================================================
# Armário de ferramentas alto, com cinco gavetas e rodízios
# ======================================================================
def tool_cabinet(cx=5.25, cz=-2.53):
    box(DARK, (cx, .52, cz), (.72, .81, .55), .012)                # corpo
    box(STEEL, (cx, .955, cz), (.78, .057, .61), .008)             # tampo
    for k in range(5):
        y = .22 + k * .142
        box(CABINET, (cx, y, cz + .30), (.67, .114, .05), .006)    # frente da gaveta
        box(STEEL, (cx, y + .031, cz + .34), (.51, .023, .04), .004)  # puxador
    for x in (cx - .32, cx + .31):
        for z in (cz - .20, cz + .20):
            cylinder(RUBBER, (x, .05, z), .05, .035, axis='x')     # roda
            box(STEEL, (x, .105, z), (.05, .04, .06), .004)        # garfo


for build in (tool_cabinet,):
    build()

mesh = bpy.data.meshes.new('workshop_props')
MESH.to_mesh(mesh)
MESH.free()
for mat in MATERIALS:
    mesh.materials.append(mat)
obj = bpy.data.objects.new('workshop_props', mesh)
bpy.context.scene.collection.objects.link(obj)

bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True,
                          export_apply=True, export_yup=True, export_materials='EXPORT')
print('EXPORTED', OUT, 'faces', len(mesh.polygons))
