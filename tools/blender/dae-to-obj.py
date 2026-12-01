"""Converte um COLLADA (.dae) de triângulos ou polylist para OBJ, lendo só os dados do arquivo.

Uso:
  python3 -I dae-to-obj.py <entrada.dae> <saida.obj>

- Aplica <asset><unit meter="..."> para metros e exige Y_UP.
- Cada <input> usa o próprio offset; o índice de cada vértice vem de <p>.
- Polígonos com mais de 3 lados são triangulados em leque.
Não executa nada do pacote: só lê o XML e escreve texto.
"""
import sys
import xml.etree.ElementTree as ET

NS = {'c': 'http://www.collada.org/2005/11/COLLADASchema'}
source_path, output_path = sys.argv[1], sys.argv[2]

root = ET.parse(source_path).getroot()
unit_node = root.find('c:asset/c:unit', NS)
unit = float(unit_node.get('meter')) if unit_node is not None else 1.0
up_node = root.find('c:asset/c:up_axis', NS)
if (up_node.text if up_node is not None else 'Y_UP') != 'Y_UP':
    raise SystemExit('eixo diferente de Y_UP não suportado')

by_id = {element.get('id'): element for element in root.iter() if element.get('id')}


def read_floats(source_id):
    """Tuplas de um <source>: o float_array dividido pelo stride do accessor."""
    source = by_id[source_id.lstrip('#')]
    values = [float(v) for v in source.find('c:float_array', NS).text.split()]
    stride = int(source.find('c:technique_common/c:accessor', NS).get('stride'))
    assert len(values) % stride == 0, source_id
    return [tuple(values[i:i + stride]) for i in range(0, len(values), stride)]


def read_positions(ref):
    """VERTEX aponta para <vertices>, que aponta para a fonte POSITION."""
    element = by_id[ref.lstrip('#')]
    if element.tag.endswith('vertices'):
        for inp in element.findall('c:input', NS):
            if inp.get('semantic') == 'POSITION':
                return read_floats(inp.get('source'))
        raise SystemExit('<vertices> sem POSITION')
    return read_floats(ref)


mesh = root.find('.//c:library_geometries/c:geometry/c:mesh', NS)
prim = mesh.find('c:polylist', NS)
if prim is None:
    prim = mesh.find('c:triangles', NS)
if prim is None:
    raise SystemExit('nenhum polylist ou triangles encontrado')

all_inputs = prim.findall('c:input', NS)
stride = max(int(inp.get('offset')) for inp in all_inputs) + 1
wanted = {inp.get('semantic'): (inp.get('source'), int(inp.get('offset')))
          for inp in all_inputs if inp.get('semantic') in ('VERTEX', 'NORMAL', 'TEXCOORD')}

positions = read_positions(wanted['VERTEX'][0])
normals = read_floats(wanted['NORMAL'][0])
uvs = read_floats(wanted['TEXCOORD'][0])
print('SOURCES positions', len(positions), 'normals', len(normals), 'uvs', len(uvs))

if prim.tag.endswith('polylist'):
    counts = [int(v) for v in prim.find('c:vcount', NS).text.split()]
else:
    counts = [3] * int(prim.get('count'))
indices = [int(v) for v in prim.find('c:p', NS).text.split()]
assert len(indices) == sum(counts) * stride, ('p incompatível', len(indices), sum(counts) * stride)

corner_ids = {}
faces = []
cursor = 0
for count in counts:
    polygon = []
    for k in range(count):
        base = cursor + k * stride
        key = (indices[base + wanted['VERTEX'][1]],
               indices[base + wanted['TEXCOORD'][1]],
               indices[base + wanted['NORMAL'][1]])
        if key not in corner_ids:
            corner_ids[key] = len(corner_ids) + 1
        polygon.append(corner_ids[key])
    cursor += count * stride
    for k in range(1, count - 1):
        faces.append((polygon[0], polygon[k], polygon[k + 1]))

ordered = sorted(corner_ids.items(), key=lambda item: item[1])
with open(output_path, 'w', encoding='utf-8') as out:
    out.write('o extinguisher\n')
    for (vi, _, _), _ in ordered:
        x, y, z = positions[vi]
        out.write('v %.6f %.6f %.6f\n' % (x * unit, y * unit, z * unit))
    for (_, ti, _), _ in ordered:
        u, v = uvs[ti]
        out.write('vt %.6f %.6f\n' % (u, v))
    for (_, _, ni), _ in ordered:
        nx, ny, nz = normals[ni]
        out.write('vn %.6f %.6f %.6f\n' % (nx, ny, nz))
    for a, b, c in faces:
        out.write('f %d/%d/%d %d/%d/%d %d/%d/%d\n' % (a, a, a, b, b, b, c, c, c))

used = [positions[vi] for (vi, _, _), _ in ordered]
mins = [round(min(p[i] for p in used) * unit, 3) for i in range(3)]
maxs = [round(max(p[i] for p in used) * unit, 3) for i in range(3)]
print('OBJ', output_path.split('/')[-1], 'verts', len(ordered), 'tris', len(faces),
      'min_m', mins, 'max_m', maxs)
