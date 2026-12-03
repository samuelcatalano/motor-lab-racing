#!/usr/bin/env python3
"""Copy the authored chest wordmark to the race kart and lower both logos."""

from __future__ import annotations

import copy
import hashlib
import json
import os
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RACE_PATH = ROOT / "public/assets/kart/m10-kart.glb"
GARAGE_PATH = ROOT / "public/assets/kart/m10-kart-garage.glb"
LOGO_NODE = "Motor Lab Racing | Suit front"
RIG_NODE = "LippiRig"
SUIT_MATERIAL = "Motor Lab Racing | Suit"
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
        raise ValueError(f"Expected a single embedded GLB buffer: {path}")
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

    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name + ".", suffix=".tmp", delete=False) as tmp:
        temporary = Path(tmp.name)
        tmp.write(result)
    os.replace(temporary, path)


def named_node(document: dict, name: str) -> tuple[int, dict]:
    matches = [(i, node) for i, node in enumerate(document["nodes"]) if node.get("name") == name]
    if len(matches) != 1:
        raise ValueError(f"Expected one node named {name!r}; found {len(matches)}")
    return matches[0]


def accessor_offset(document: dict, accessor_index: int) -> tuple[dict, int, int]:
    accessor = document["accessors"][accessor_index]
    if "bufferView" not in accessor or "sparse" in accessor:
        raise ValueError(f"Unsupported accessor {accessor_index}")
    view = document["bufferViews"][accessor["bufferView"]]
    if view.get("buffer", 0) != 0:
        raise ValueError("Only the embedded GLB buffer is supported")
    offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    stride = view.get("byteStride", 12)
    return accessor, offset, stride


def embedded_image_bytes(document: dict, binary: bytearray, material: dict) -> bytes:
    pbr = material.get("pbrMetallicRoughness", {})
    texture_index = pbr.get("baseColorTexture", {}).get("index")
    if texture_index is None:
        raise ValueError(f"Material {material.get('name')} has no base color texture")
    texture = document["textures"][texture_index]
    image_index = texture.get("source")
    if image_index is None:
        image_index = texture.get("extensions", {}).get("KHR_texture_basisu", {}).get("source")
    image = document["images"][image_index]
    view = document["bufferViews"][image["bufferView"]]
    start = view.get("byteOffset", 0)
    return bytes(binary[start:start + view["byteLength"]])


def find_suit_material(document: dict, binary: bytearray) -> int:
    candidates = [(i, material) for i, material in enumerate(document["materials"])
                  if material.get("name", "").startswith(SUIT_MATERIAL)]
    if len(candidates) != 1:
        raise ValueError(f"Expected one suit material; found {len(candidates)}")
    return candidates[0][0]


def skin_joint_names(document: dict, skin_index: int) -> list[str]:
    return [document["nodes"][node_index].get("name", f"node:{node_index}")
            for node_index in document["skins"][skin_index]["joints"]]


def rig_skin(document: dict) -> int:
    _, rig = named_node(document, RIG_NODE)
    spine_index = next((i for i, node in enumerate(document["nodes"])
                        if node.get("name") == "RigSpine"), None)
    for skin_index, skin in enumerate(document["skins"]):
        if spine_index in skin["joints"]:
            return skin_index
    raise ValueError(f"No skin is bound to {RIG_NODE} / RigSpine")


def remap_joint_indices(source_doc: dict, source_binary: bytearray,
                        target_doc: dict, target_binary: bytearray,
                        source_mesh: dict, target_mesh: dict,
                        source_skin_index: int, target_skin_index: int) -> None:
    source_primitive = source_mesh["primitives"][0]
    target_primitive = target_mesh["primitives"][0]
    source_attributes = source_primitive["attributes"]
    target_attributes = target_primitive["attributes"]
    if "JOINTS_0" not in source_attributes or "WEIGHTS_0" not in source_attributes:
        return

    source_names = skin_joint_names(source_doc, source_skin_index)
    target_names = skin_joint_names(target_doc, target_skin_index)
    target_index_by_name = {name: index for index, name in enumerate(target_names)}
    remap = {index: target_index_by_name[name]
             for index, name in enumerate(source_names) if name in target_index_by_name}

    source_joint = source_doc["accessors"][source_attributes["JOINTS_0"]]
    target_joint_index = target_attributes["JOINTS_0"]
    target_joint, joint_start, joint_stride = accessor_offset(target_doc, target_joint_index)
    weights_index = target_attributes["WEIGHTS_0"]
    weights, weight_start, weight_stride = accessor_offset(target_doc, weights_index)
    if source_joint["componentType"] not in (5121, 5123) or target_joint["type"] != "VEC4":
        raise ValueError("Unsupported JOINTS_0 accessor")
    joint_code, component_size = ("B", 1) if source_joint["componentType"] == 5121 else ("H", 2)
    joint_stride = target_doc["bufferViews"][target_joint["bufferView"]].get("byteStride", component_size * 4)
    weight_stride = target_doc["bufferViews"][weights["bufferView"]].get("byteStride", 16)
    if weights["componentType"] != 5126 or source_joint["count"] != weights["count"]:
        raise ValueError("Unsupported or mismatched skin weights")

    for vertex in range(source_joint["count"]):
        for lane in range(4):
            joint_offset = joint_start + vertex * joint_stride + lane * component_size
            joint_index = struct.unpack_from("<" + joint_code, target_binary, joint_offset)[0]
            weight = struct.unpack_from("<f", target_binary, weight_start + vertex * weight_stride + lane * 4)[0]
            if weight <= 1e-7:
                continue
            if joint_index not in remap:
                raise ValueError(f"Rig joint {joint_index} is missing from the race skin")
            struct.pack_into("<" + joint_code, target_binary, joint_offset, remap[joint_index])


def copy_logo_mesh(source_doc: dict, source_binary: bytearray, source_node: dict,
                   target_doc: dict, target_binary: bytearray) -> tuple[int, bytearray]:
    source_mesh = source_doc["meshes"][source_node["mesh"]]
    source_primitive = source_mesh["primitives"][0]
    target_material_index = find_suit_material(target_doc, target_binary)
    source_material = source_doc["materials"][source_primitive["material"]]
    target_material = target_doc["materials"][target_material_index]
    if hashlib.sha256(embedded_image_bytes(source_doc, source_binary, source_material)).digest() != \
            hashlib.sha256(embedded_image_bytes(target_doc, target_binary, target_material)).digest():
        raise ValueError("Race and garage chest wordmark textures do not match")

    accessor_indices = set(source_primitive.get("attributes", {}).values())
    accessor_indices.add(source_primitive["indices"])
    view_map: dict[int, int] = {}
    accessor_map: dict[int, int] = {}
    for source_accessor_index in sorted(accessor_indices):
        source_accessor = source_doc["accessors"][source_accessor_index]
        source_view_index = source_accessor["bufferView"]
        if source_view_index not in view_map:
            source_view = source_doc["bufferViews"][source_view_index]
            source_start = source_view.get("byteOffset", 0)
            source_end = source_start + source_view["byteLength"]
            aligned_start = (len(target_binary) + 3) & ~3
            target_binary.extend(b"\0" * (aligned_start - len(target_binary)))
            target_binary.extend(source_binary[source_start:source_end])
            new_view = copy.deepcopy(source_view)
            new_view["buffer"] = 0
            new_view["byteOffset"] = aligned_start
            view_map[source_view_index] = len(target_doc["bufferViews"])
            target_doc["bufferViews"].append(new_view)

        new_accessor = copy.deepcopy(source_accessor)
        new_accessor["bufferView"] = view_map[source_view_index]
        accessor_map[source_accessor_index] = len(target_doc["accessors"])
        target_doc["accessors"].append(new_accessor)

    target_mesh = copy.deepcopy(source_mesh)
    target_mesh["name"] = LOGO_NODE
    for primitive in target_mesh["primitives"]:
        primitive["attributes"] = {
            semantic: accessor_map[index]
            for semantic, index in primitive["attributes"].items()
        }
        if "indices" in primitive:
            primitive["indices"] = accessor_map[primitive["indices"]]
        primitive["material"] = target_material_index
    target_mesh_index = len(target_doc["meshes"])
    target_doc["meshes"].append(target_mesh)

    target_node = copy.deepcopy(source_node)
    target_node["mesh"] = target_mesh_index
    target_skin_index = rig_skin(target_doc)
    source_skin_index = source_node["skin"]
    target_node["skin"] = target_skin_index
    target_node.pop("translation", None)
    remap_joint_indices(source_doc, source_binary, target_doc, target_binary,
                        source_mesh, target_mesh, source_skin_index, target_skin_index)
    target_node_index = len(target_doc["nodes"])
    target_doc["nodes"].append(target_node)
    _, rig = named_node(target_doc, RIG_NODE)
    rig.setdefault("children", []).append(target_node_index)
    return target_mesh_index, target_binary


def main() -> None:
    race_doc, race_binary, race_chunks = read_glb(RACE_PATH)
    garage_doc, garage_binary, garage_chunks = read_glb(GARAGE_PATH)
    _, garage_logo = named_node(garage_doc, LOGO_NODE)
    race_logo_matches = [(i, node) for i, node in enumerate(race_doc["nodes"])
                         if node.get("name") == LOGO_NODE]
    if race_logo_matches:
        if len(race_logo_matches) != 1:
            raise ValueError(f"Expected at most one race logo node; found {len(race_logo_matches)}")
        added = False
    else:
        _, race_binary = copy_logo_mesh(
            garage_doc, garage_binary, garage_logo, race_doc, race_binary
        )
        added = True

    if added:
        write_glb(RACE_PATH, race_doc, race_binary, race_chunks)
    print(f"Race chest logo copied from garage: {'yes' if added else 'already present'}")

    blender = shutil.which("blender")
    if not blender:
        raise RuntimeError("Blender is required to fit the logo to the suit chest")
    fit_script = ROOT / "scripts/fit-racer-chest-logo.py"
    result = subprocess.run(
        [blender, "--background", "--python", str(fit_script), "--",
         str(GARAGE_PATH), str(RACE_PATH)],
        capture_output=True, text=True, check=False,
    )
    if result.returncode:
        raise RuntimeError(result.stderr[-4000:] or result.stdout[-4000:])
    for line in result.stdout.splitlines():
        if line.startswith("[m10-kart"):
            print(line)


if __name__ == "__main__":
    main()
