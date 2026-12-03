#!/usr/bin/env python3
"""Lower chest decals onto the suit surface while Blender evaluates the rig."""

from __future__ import annotations

import json
import math
import os
import statistics
import struct
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


LOGO_NODE = "Motor Lab Racing | Suit front"
BODY_OBJECT = "Mixamo Racer | seated and recolored"
RIG_OBJECT = "LippiRig"
CHEST_BONE = "RigSpine"
DROP_METRES = 0.012
CLEARANCE_METRES = 0.0015
FIT_MARKER = "motorLabChestLogoFit"
FIT_VERSION = {"dropMm": 12, "clearanceMm": 1.5}
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942


def read_glb(path: Path) -> tuple[dict, bytearray, list[tuple[int, bytes]]]:
    data = path.read_bytes()
    magic, version, total_length = struct.unpack_from("<III", data)
    if magic != 0x46546C67 or version != 2 or total_length != len(data):
        raise ValueError(f"Invalid GLB header: {path}")

    chunks = []
    cursor = 12
    while cursor < len(data):
        length, kind = struct.unpack_from("<II", data, cursor)
        cursor += 8
        chunks.append((kind, data[cursor:cursor + length]))
        cursor += length

    json_chunks = [payload for kind, payload in chunks if kind == JSON_CHUNK]
    bin_chunks = [payload for kind, payload in chunks if kind == BIN_CHUNK]
    if len(json_chunks) != 1 or len(bin_chunks) != 1:
        raise ValueError(f"Expected one JSON and one BIN chunk: {path}")
    document = json.loads(json_chunks[0].decode("utf-8").rstrip("\0 "))
    if len(document.get("buffers", [])) != 1:
        raise ValueError(f"Expected one embedded GLB buffer: {path}")
    return document, bytearray(bin_chunks[0]), chunks


def write_glb(path: Path, document: dict, binary: bytearray,
              original_chunks: list[tuple[int, bytes]]) -> None:
    document["buffers"][0]["byteLength"] = len(binary)
    json_data = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_data += b" " * ((-len(json_data)) % 4)
    bin_data = bytes(binary) + b"\0" * ((-len(binary)) % 4)

    chunks = []
    for kind, payload in original_chunks:
        if kind == JSON_CHUNK:
            payload = json_data
        elif kind == BIN_CHUNK:
            payload = bin_data
        chunks.append(struct.pack("<II", len(payload), kind) + payload)
    result = b"".join(chunks)
    result = struct.pack("<III", 0x46546C67, 2, 12 + len(result)) + result

    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name + ".", suffix=".tmp", delete=False) as tmp:
        temporary = Path(tmp.name)
        tmp.write(result)
    os.replace(temporary, path)


def find_node_index(document: dict, name: str) -> int:
    matches = [i for i, node in enumerate(document["nodes"]) if node.get("name") == name]
    if len(matches) != 1:
        raise ValueError(f"Expected one node named {name!r}; found {len(matches)}")
    return matches[0]


def accessor_data(document: dict, accessor_index: int, component_size: int,
                  components: int) -> tuple[dict, int, int]:
    accessor = document["accessors"][accessor_index]
    if "bufferView" not in accessor or "sparse" in accessor:
        raise ValueError(f"Unsupported accessor {accessor_index}")
    view = document["bufferViews"][accessor["bufferView"]]
    if view.get("buffer", 0) != 0:
        raise ValueError("Only the embedded GLB buffer is supported")
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    stride = view.get("byteStride", component_size * components)
    return accessor, start, stride


def assert_spine_bound(document: dict, binary: bytearray, node: dict) -> None:
    primitive = document["meshes"][node["mesh"]]["primitives"][0]
    attributes = primitive["attributes"]
    joints, joint_start, joint_stride = accessor_data(
        document, attributes["JOINTS_0"], 1, 4
    )
    weights, weight_start, weight_stride = accessor_data(
        document, attributes["WEIGHTS_0"], 4, 4
    )
    skin = document["skins"][node["skin"]]
    names = [document["nodes"][index].get("name", "") for index in skin["joints"]]
    if joints["componentType"] != 5121 or weights["componentType"] != 5126:
        raise ValueError("Chest decal must use unsigned-byte joints and float weights")
    if joints["count"] != weights["count"]:
        raise ValueError("Chest decal joint and weight counts differ")

    spine_indices = {i for i, name in enumerate(names) if name == CHEST_BONE}
    if len(spine_indices) != 1:
        raise ValueError(f"Skin must contain exactly one {CHEST_BONE} joint")
    spine_index = next(iter(spine_indices))
    for vertex in range(joints["count"]):
        total = 0.0
        for lane in range(4):
            joint = binary[joint_start + vertex * joint_stride + lane]
            weight = struct.unpack_from("<f", binary, weight_start + vertex * weight_stride + lane * 4)[0]
            if weight <= 1e-7:
                continue
            if joint != spine_index:
                raise ValueError(f"Chest decal vertex {vertex} is weighted outside {CHEST_BONE}")
            total += weight
        if not math.isclose(total, 1.0, abs_tol=1e-4):
            raise ValueError(f"Chest decal vertex {vertex} has non-unit skin weights: {total}")


def fit_asset(path: Path) -> str:
    document, binary, chunks = read_glb(path)
    node_index = find_node_index(document, LOGO_NODE)
    node = document["nodes"][node_index]
    marker = node.get("extras", {}).get(FIT_MARKER)
    if marker == FIT_VERSION:
        return f"{path.name}: already fitted"
    if any(abs(value) > 1e-7 for value in node.get("translation", [0.0, 0.0, 0.0])):
        raise ValueError(f"{path.name}: decal node must have zero translation before surface fitting")
    assert_spine_bound(document, binary, node)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    logo = next((obj for obj in bpy.context.scene.objects
                 if obj.type == "MESH" and obj.name == LOGO_NODE), None)
    body = next((obj for obj in bpy.context.scene.objects
                 if obj.type == "MESH" and obj.name == BODY_OBJECT), None)
    if not logo or not body:
        raise ValueError(f"{path.name}: could not find the chest decal and suit body")

    armature = logo.find_armature()
    spine = armature.pose.bones.get(CHEST_BONE) if armature else None
    if not armature or not spine or armature.name != RIG_OBJECT:
        raise ValueError(f"{path.name}: chest decal is not bound to the expected rig")

    skin_matrix = (armature.matrix_world @ spine.matrix @
                   spine.bone.matrix_local.inverted() @ logo.matrix_world)
    inverse_skin = skin_matrix.inverted()
    normal_matrix = skin_matrix.to_3x3().inverted().transposed()

    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated_body = body.evaluated_get(depsgraph)
    body_mesh = evaluated_body.to_mesh()
    body_bvh = BVHTree.FromPolygons(
        [vertex.co for vertex in body_mesh.vertices],
        [list(face.vertices) for face in body_mesh.polygons],
    )
    inverse_body = evaluated_body.matrix_world.inverted()
    body_normal_matrix = evaluated_body.matrix_world.to_3x3().inverted().transposed()

    fitted_positions = []
    vertical_movements = []
    normal_alignments = []
    for vertex in logo.data.vertices:
        original_world = skin_matrix @ vertex.co
        logo_normal = (normal_matrix @ vertex.normal).normalized()
        lowered = original_world + Vector((0.0, 0.0, -DROP_METRES))
        ray_origin = inverse_body @ (lowered + logo_normal * 0.05)
        ray_direction = (inverse_body.to_3x3() @ -logo_normal).normalized()
        hit = body_bvh.ray_cast(ray_origin, ray_direction, 0.10)
        if hit[0] is None:
            evaluated_body.to_mesh_clear()
            raise ValueError(f"{path.name}: chest surface ray missed at vertex {vertex.index}")

        surface_point, surface_normal, _face, _distance = hit
        surface_point_world = evaluated_body.matrix_world @ surface_point
        surface_normal_world = (body_normal_matrix @ surface_normal).normalized()
        alignment = surface_normal_world.dot(logo_normal)
        if alignment < 0.4:
            evaluated_body.to_mesh_clear()
            raise ValueError(f"{path.name}: decal ray hit a non-chest surface at vertex {vertex.index}")

        fitted_world = surface_point_world + logo_normal * CLEARANCE_METRES
        fitted_positions.append(inverse_skin @ fitted_world)
        vertical_movements.append(fitted_world.z - original_world.z)
        normal_alignments.append(alignment)

    evaluated_body.to_mesh_clear()

    primitive = document["meshes"][node["mesh"]]["primitives"][0]
    position_index = primitive["attributes"]["POSITION"]
    positions, start, stride = accessor_data(document, position_index, 4, 3)
    if positions["componentType"] != 5126 or positions["count"] != len(fitted_positions):
        raise ValueError(f"{path.name}: unsupported or mismatched decal positions")

    gltf_positions = []
    for vertex, point in enumerate(fitted_positions):
        # Blender converts the glTF Y-up coordinates to its Z-up mesh coordinates.
        x, y, z = point.x, point.z, -point.y
        gltf_positions.append((x, y, z))
        struct.pack_into("<fff", binary, start + vertex * stride, x, y, z)

    positions["min"] = [min(point[axis] for point in gltf_positions) for axis in range(3)]
    positions["max"] = [max(point[axis] for point in gltf_positions) for axis in range(3)]
    node.pop("translation", None)
    node.setdefault("extras", {})[FIT_MARKER] = FIT_VERSION
    write_glb(path, document, binary, chunks)

    return (
        f"{path.name}: lowered {statistics.median(vertical_movements) * 1000:.1f} mm median, "
        f"surface gap {CLEARANCE_METRES * 1000:.1f} mm, "
        f"normal alignment {statistics.median(normal_alignments):.2f} median"
    )


def main() -> None:
    paths = [Path(value).resolve() for value in sys.argv[sys.argv.index("--") + 1:]]
    if len(paths) != 2:
        raise SystemExit("Usage: blender --background --python fit-racer-chest-logo.py -- GARAGE.glb RACE.glb")
    for path in paths:
        print(f"[{fit_asset(path)}]")


if __name__ == "__main__":
    main()
