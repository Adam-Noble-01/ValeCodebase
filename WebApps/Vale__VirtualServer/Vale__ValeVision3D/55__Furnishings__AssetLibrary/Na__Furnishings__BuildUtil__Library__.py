#!/usr/bin/env python3
# =============================================================================
# VALEVISION 3D - FURNISHINGS - BUILD UTIL FOR THE ASSET LIBRARY
# =============================================================================
#
# FILE       : Na__Furnishings__BuildUtil__Library__.py
# NAMESPACE  : Na__FurnLibTool
# MODULE     : System - Furnishings
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Keep the furnishings library in order: name and version the GLB pairs
#              SketchUp exported, write each asset's record, check every asset, write
#              the index the app reads
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Adam, 25-Nov-2026: "Ensure there is a furniture assets folder and a script for the
#   SketchUp Asset -> ValeVision Asset" and "use the same asset codes etc for the GLBs".
#   Plan of record: ValeVision__PLAN__FurnishingsSystem__.md at the app root, section 4.
# - USE:
#     python Na__Furnishings__BuildUtil__Library__.py names [--code 18_1001 ...] [--json]
#         every core library .skp this library takes: its Id, series, name and paths
#     python Na__Furnishings__BuildUtil__Library__.py convert <read.json> [--library DIR] [--json]
#         turn what the SketchUp exporter wrote (Na__ValeVisionMcp__FurnishingsSkpExporter__.rb,
#         or the vv3d_furnishings_import_skp tool) into named, versioned files and records.
#         GLBs the same as the latest version add nothing; different ones add the next
#         version (+0.0.1), and no older file is ever touched
#     python Na__Furnishings__BuildUtil__Library__.py thumbs [--library DIR]
#         the versions still without their card picture, as JSON, for the renderer
#     python Na__Furnishings__BuildUtil__Library__.py validate [--library DIR]
#         every asset and every version against the schema, the register and its own
#         files; exit 1 on any error
#     python Na__Furnishings__BuildUtil__Library__.py index [--check] [--library DIR]
#         write FurnishingsLibrary__Index__.json (--check: write nothing, exit 1 when the
#         index on disk is not the index it would write)
#     python Na__Furnishings__BuildUtil__Library__.py folders [--library DIR]
#         make every series folder, each with its one-line README, so git carries it
# - --library points every command at another library root (a scratch port, or one day a
#   TrueVision library). The register and the schema are always this folder's.
# - NOTHING LISTS A DIRECTORY on the server: an asset not in the index does not exist as
#   far as the app knows. The index is deterministic, so it only changes when the library does.
# - STANDARD LIBRARY ONLY. `.py` never pushes to the server.
#
# FRAMES:
# - A SketchUp read is integer millimetres in the component's own axes: x across, y front to
#   back (green), z up, from the insertion point. A GLB is metres, Y up, the same origin:
#   three = (su.x, su.z, -su.y). The bounds check converts once, in Na__FurnLibTool__SuToGlbBox.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
# - Added Sideboards, Heating and Fireside to NA__FURNLIB__ROOM_WORDS so card names in the
#   expanded Lounge and Fireside categories drop redundant leading series words.
#
# 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
# - Initial build.
#
# =============================================================================

import argparse
import glob
import hashlib
import json
import math
import os
import re
import shutil
import struct
import sys
import time


# -----------------------------------------------------------------------------
# REGION | Module Constants
# -----------------------------------------------------------------------------

NA__FURNLIB__ROOT      = os.path.dirname(os.path.abspath(__file__))
NA__FURNLIB__REGISTER  = "FurnishingsLibrary__Register__.json"
NA__FURNLIB__INDEX     = "FurnishingsLibrary__Index__.json"
NA__FURNLIB__SCHEMA    = "FurnishingsLibrary__Schema__AssetData__0.0.1__.json"
NA__FURNLIB__AUTHOR    = "Adam Noble - Noble Architecture"
NA__FURNLIB__FIRST     = "0.0.1"                                               # <-- Adam's rule: a new thing starts at 0.0.1 and steps by 0.0.1
NA__FURNLIB__TOLERANCE = 1.0                                                   # <-- mm: a GLB's bounds against SketchUp's
NA__FURNLIB__MONTHS    = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
NA__FURNLIB__SKIP_DIRS = ("00__Archive", "95__TEMP")                           # <-- Never sources, wherever they sit
NA__FURNLIB__DATA_FILE = re.compile(r"^(\d{2}_\d{4})__(.+)__AssetData__\.json$")
NA__FURNLIB__ROOM_WORDS = {"Lounge", "Bedroom", "Dining", "Bathroom", "Kitchen", "KitchenAppliance", "Laundry", "OutdoorLiving", "BarFurniture", "Lighting", "Sideboards", "Heating", "Fireside"}

# WHAT A PERSON CALLS THEM | A card name better than the one the file name gives. A
# conversion keeps whatever Asset__Name an asset already has, so renaming it there sticks.
NA__FURNLIB__NAMES = {
    "18_1001": "Tub Chair",
    "18_3012": "X-Frame Dining Table, 1400",
    "18_3013": "X-Frame Dining Table, 1800",
    "18_9002": "Wrought Iron Round Table and 4 Chairs, 1100",
}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading the Register and the Library
# -----------------------------------------------------------------------------

def Na__FurnLibTool__LoadJson(path):
    """A JSON document by its full path."""
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def Na__FurnLibTool__WriteText(path, text):
    """Write a text file with LF endings, only when it changes. True when it was written."""
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as handle:
            if handle.read() == text:
                return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    return True


def Na__FurnLibTool__Register():
    """The hand-kept register, always this folder's."""
    return Na__FurnLibTool__LoadJson(os.path.join(NA__FURNLIB__ROOT, NA__FURNLIB__REGISTER))


def Na__FurnLibTool__JsRound(value):
    """A number rounded as JavaScript's Math.round does, half up: Python's round() goes to the even number at a half."""
    return int(math.floor(float(value) + 0.5))


def Na__FurnLibTool__Today():
    """Today as DD-Mon-YYYY, the house's date, whatever the PC's locale."""
    now = time.localtime()
    return "%02d-%s-%04d" % (now.tm_mday, NA__FURNLIB__MONTHS[now.tm_mon - 1], now.tm_year)


def Na__FurnLibTool__Stamp(seconds):
    """A file time as DD-Mon-YYYY HH:MM."""
    moment = time.localtime(seconds)
    return "%02d-%s-%04d %02d:%02d" % (moment.tm_mday, NA__FURNLIB__MONTHS[moment.tm_mon - 1], moment.tm_year, moment.tm_hour, moment.tm_min)


def Na__FurnLibTool__Sha256(path):
    """A file's SHA-256, read in blocks."""
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def Na__FurnLibTool__CategoryOf(register, series_code):
    """The category key a series belongs to, or None."""
    for row in register["FurnishingsLibrary__Register__Categories"]:
        if series_code in row["Category__Series"]:
            return row["Category__Key"]
    return None


def Na__FurnLibTool__SeriesFor(register, source_rel, code):
    """The series a source file belongs to: its folder holds it and its code starts with the prefix."""
    folder = source_rel.rsplit("/", 1)[0] if "/" in source_rel else ""
    for row in register["FurnishingsLibrary__Register__Series"]:
        if folder == row["Series__SourceFolder"] and code.startswith(row["Series__CodePrefix"]):
            return row
    return None


def Na__FurnLibTool__DataFiles(library):
    """Every AssetData file in a library: (path from its root, parsed or the error), in path order."""
    found = []
    for row in Na__FurnLibTool__Register()["FurnishingsLibrary__Register__Series"]:
        base = os.path.join(library, row["Series__Folder"])
        if not os.path.isdir(base):
            continue
        for name in sorted(os.listdir(base)):
            if not NA__FURNLIB__DATA_FILE.match(name):
                continue
            rel = row["Series__Folder"] + "/" + name
            try:
                found.append((rel, Na__FurnLibTool__LoadJson(os.path.join(library, rel))))
            except (OSError, ValueError) as error:
                found.append((rel, error))
    return found

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Names From the Core Library
# -----------------------------------------------------------------------------

def Na__FurnLibTool__SplitStem(file_name):
    """A .skp file name as (code, its name segments), the trailing __ and .skp dropped."""
    stem = file_name[:-4] if file_name.lower().endswith(".skp") else file_name
    segments = [part for part in stem.split("__") if part]
    if not segments or not re.match(r"^\d{2}_\d{4}$", segments[0]):
        raise ValueError("%s: does not start with a library code (18_1001__...)" % file_name)
    return segments[0], segments[1:]


def Na__FurnLibTool__NameFor(register, file_name):
    """{Name} for a source file: its segments after the code, less a size on the end."""
    code, segments = Na__FurnLibTool__SplitStem(file_name)
    size = re.compile(register["FurnishingsLibrary__Register__Naming"]["Naming__SizeSegmentPattern"])
    if len(segments) > 1 and size.search(segments[-1]):
        segments = segments[:-1]
    if not segments:
        raise ValueError("%s: has no name after its code" % file_name)
    return code, "__".join(segments)


def Na__FurnLibTool__Words(segment):
    """CamelCase and hyphens as plain words: TubChair gives Tub Chair, XFrame gives X Frame."""
    text = segment.replace("-", " ")
    text = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", text)
    text = re.sub(r"(?<=[A-Z])(?=[A-Z][a-z])", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def Na__FurnLibTool__CardName(code, name):
    """What a card calls an asset when nobody has named it: Type and Var left out, and a leading room
    word (Lounge, Bedroom...) too, as the category tab already says it. A noun (ModularSofa, Television) stays."""
    if code in NA__FURNLIB__NAMES:
        return NA__FURNLIB__NAMES[code]
    segments = name.split("__")
    if segments[0] in NA__FURNLIB__ROOM_WORDS and len(segments) > 1:
        segments = segments[1:]
    kept = [s for s in segments if not re.match(r"^(Type|Var)-\d+$", s)] or segments
    return ", ".join(Na__FurnLibTool__Words(s) for s in kept)


def Na__FurnLibTool__Keywords(register, name, category):
    """Search words: every word of the name, and the category's label."""
    words = []
    for segment in name.split("__"):
        if re.match(r"^(Type|Var)-\d+$", segment):
            continue
        for word in Na__FurnLibTool__Words(segment).lower().split(" "):
            if len(word) > 1 and word not in words:
                words.append(word)
    label = next((row["Category__Label"] for row in register["FurnishingsLibrary__Register__Categories"] if row["Category__Key"] == category), "")
    if label and label.lower() not in words:
        words.append(label.lower())
    return words


def Na__FurnLibTool__Files(stem, version, naming):
    """The three file names of one version of an asset whose stem is {Code}__{Name}."""
    code, name = stem.split("__", 1)
    values = {"Code": code, "Name": name, "Version": version}
    return (naming["Naming__MeshFile"].format(**values),
            naming["Naming__LineworkFile"].format(**values),
            naming["Naming__ThumbnailFile"].format(**values))


def Na__FurnLibTool__Sources(codes=None):
    """Every core library .skp this library takes, as rows. Electrical and Heating have no series, so they are not here."""
    register = Na__FurnLibTool__Register()
    root = register["FurnishingsLibrary__Register__Source"]["Source__Root"]
    naming = register["FurnishingsLibrary__Register__Naming"]
    rows = []
    for path in sorted(glob.glob(os.path.join(root, "**", "*.skp"), recursive=True)):
        rel = os.path.relpath(path, root).replace(os.sep, "/")
        if any(part.startswith(NA__FURNLIB__SKIP_DIRS) for part in rel.split("/")[:-1]):
            continue
        file_name = rel.split("/")[-1]
        try:
            code, name = Na__FurnLibTool__NameFor(register, file_name)
        except ValueError:
            continue
        if codes and code not in codes:
            continue
        series = Na__FurnLibTool__SeriesFor(register, rel, code)
        if series is None:
            continue
        stem = code + "__" + name
        mesh, line, thumb = Na__FurnLibTool__Files(stem, "0.0.10", naming)          # <-- The longest a version is likely to be
        longest = max(len(series["Series__Folder"] + "/" + f) for f in (mesh, line, thumb, "%s__AssetData__.json" % stem))
        rows.append({
            "code": code, "series": series["Series__Code"], "seriesFolder": series["Series__Folder"],
            "category": Na__FurnLibTool__CategoryOf(register, series["Series__Code"]),
            "name": name, "stem": stem, "cardName": Na__FurnLibTool__CardName(code, name),
            "source": rel, "sourcePath": path.replace(os.sep, "/"),
            "longestPath": longest, "pathOk": longest <= naming["Naming__MaxRelativePath"],
            "codeOk": bool(re.match(register["FurnishingsLibrary__Register__Numbering"]["Numbering__IdPattern"], code)),
        })
    return rows

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading a GLB
# -----------------------------------------------------------------------------

NA__FURNLIB__COMPONENTS = {5120: ("b", 1, 127.0), 5121: ("B", 1, 255.0), 5122: ("h", 2, 32767.0), 5123: ("H", 2, 65535.0), 5125: ("I", 4, None), 5126: ("f", 4, None)}
NA__FURNLIB__WIDTHS     = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def Na__FurnLibTool__GlbRead(path):
    """A GLB's JSON and binary chunks."""
    with open(path, "rb") as handle:
        data = handle.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67 or version != 2:
        raise ValueError("%s: is not a glTF 2.0 binary" % os.path.basename(path))
    offset, document, binary = 12, None, b""
    while offset < min(length, len(data)):
        size, kind = struct.unpack_from("<II", data, offset)
        chunk = data[offset + 8: offset + 8 + size]
        if kind == 0x4E4F534A:
            document = json.loads(chunk.decode("utf-8"))
        elif kind == 0x004E4942:
            binary = chunk
        offset += 8 + size
    if document is None:
        raise ValueError("%s: has no JSON chunk" % os.path.basename(path))
    return document, binary


def Na__FurnLibTool__Accessor(document, binary, index):
    """An accessor's values as tuples, normalised to 0..1 where it says so."""
    accessor = document["accessors"][index]
    view = document["bufferViews"][accessor["bufferView"]]
    letter, size, scale = NA__FURNLIB__COMPONENTS[accessor["componentType"]]
    width = NA__FURNLIB__WIDTHS[accessor["type"]]
    stride = view.get("byteStride") or size * width
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    unit = struct.Struct("<" + letter * width)
    values = []
    for i in range(accessor["count"]):
        item = unit.unpack_from(binary, start + i * stride)
        if accessor.get("normalized") and scale:
            item = tuple(v / scale for v in item)
        values.append(item)
    return values


def Na__FurnLibTool__Multiply(a, b):
    """Two 4x4 column-major matrices, a times b."""
    return [sum(a[r + 4 * k] * b[k + 4 * c] for k in range(4)) for c in range(4) for r in range(4)]


def Na__FurnLibTool__NodeMatrix(node):
    """A node's local matrix, from its matrix or its translation, rotation and scale."""
    if "matrix" in node:
        return list(node["matrix"])
    tx, ty, tz = node.get("translation", [0, 0, 0])
    qx, qy, qz, qw = node.get("rotation", [0, 0, 0, 1])
    sx, sy, sz = node.get("scale", [1, 1, 1])
    r = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * qw), 2 * (qx * qz - qy * qw),
         2 * (qx * qy - qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * qw),
         2 * (qx * qz + qy * qw), 2 * (qy * qz - qx * qw), 1 - 2 * (qx * qx + qy * qy)]
    return [r[0] * sx, r[1] * sx, r[2] * sx, 0, r[3] * sy, r[4] * sy, r[5] * sy, 0, r[6] * sz, r[7] * sz, r[8] * sz, 0, tx, ty, tz, 1]


def Na__FurnLibTool__GlbStats(path):
    """What a GLB holds: triangles, line segments, its bounds in metres, and what is wrong with its lines."""
    document, binary = Na__FurnLibTool__GlbRead(path)
    stats = {"triangles": 0, "segments": 0, "uncolouredLines": 0, "blackSegments": 0, "min": [math.inf] * 3, "max": [-math.inf] * 3}
    identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    scene = document.get("scenes", [{}])[document.get("scene", 0)] if document.get("scenes") else {"nodes": []}

    def grow(points, matrix):
        turned = any(abs(matrix[i] - identity[i]) > 1e-9 for i in (1, 2, 4, 6, 8, 9))
        if not turned:
            for x, y, z in points:
                p = (matrix[0] * x + matrix[12], matrix[5] * y + matrix[13], matrix[10] * z + matrix[14])
                for axis in range(3):
                    stats["min"][axis] = min(stats["min"][axis], p[axis])
                    stats["max"][axis] = max(stats["max"][axis], p[axis])
            return
        for x, y, z in points:
            p = (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
                 matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
                 matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14])
            for axis in range(3):
                stats["min"][axis] = min(stats["min"][axis], p[axis])
                stats["max"][axis] = max(stats["max"][axis], p[axis])

    def visit(index, parent):
        node = document["nodes"][index]
        matrix = Na__FurnLibTool__Multiply(parent, Na__FurnLibTool__NodeMatrix(node))
        if "mesh" in node:
            for primitive in document["meshes"][node["mesh"]]["primitives"]:
                attributes = primitive.get("attributes", {})
                if "POSITION" not in attributes:
                    continue
                mode = primitive.get("mode", 4)
                count = document["accessors"][primitive["indices"]]["count"] if "indices" in primitive else document["accessors"][attributes["POSITION"]]["count"]
                points = Na__FurnLibTool__Accessor(document, binary, attributes["POSITION"])
                grow(points, matrix)
                if mode == 4:
                    stats["triangles"] += count // 3
                elif mode == 1:
                    stats["segments"] += count // 2
                    if "COLOR_0" not in attributes:
                        stats["uncolouredLines"] += count // 2
                    else:
                        colours = Na__FurnLibTool__Accessor(document, binary, attributes["COLOR_0"])
                        stats["blackSegments"] += sum(1 for c in colours[::2] if max(c[:3]) <= 1e-6)
        for child in node.get("children", []):
            visit(child, matrix)

    for index in scene.get("nodes", []):
        visit(index, identity)
    return stats


def Na__FurnLibTool__NoLines():
    """The stats of a version with no linework file: nothing drawn, nothing wrong."""
    return {"triangles": 0, "segments": 0, "uncolouredLines": 0, "blackSegments": 0, "min": [math.inf] * 3, "max": [-math.inf] * 3}


def Na__FurnLibTool__SuToGlbBox(minimum_mm, maximum_mm):
    """SketchUp bounds in mm, as the box a GLB of them holds, in metres: three = (su.x, su.z, -su.y)."""
    return ([minimum_mm[0] / 1000.0, minimum_mm[2] / 1000.0, -maximum_mm[1] / 1000.0],
            [maximum_mm[0] / 1000.0, maximum_mm[2] / 1000.0, -minimum_mm[1] / 1000.0])


def Na__FurnLibTool__BoundsMiss(stats_list, minimum_mm, maximum_mm):
    """How far, in mm, the GLBs' joint bounds are from SketchUp's: the worst axis end."""
    low = [min(s["min"][axis] for s in stats_list) for axis in range(3)]
    high = [max(s["max"][axis] for s in stats_list) for axis in range(3)]
    want_low, want_high = Na__FurnLibTool__SuToGlbBox(minimum_mm, maximum_mm)
    return max(max(abs(low[a] - want_low[a]), abs(high[a] - want_high[a])) for a in range(3)) * 1000.0


def Na__FurnLibTool__ContentKey(path):
    """What makes two GLBs the same drawing: the binary chunk and the JSON without the asset block.
    The builder names nodes <name>_ID<persistent id>, and every export from a fresh window gives the
    instance a new id, so those numbers are left out too."""
    document, binary = Na__FurnLibTool__GlbRead(path)
    document = dict(document)
    document.pop("asset", None)
    text = re.sub(r"_ID\d+", "_ID", json.dumps(document, sort_keys=True, separators=(",", ":")))
    digest = hashlib.sha256(text.encode("utf-8"))
    digest.update(binary)
    return digest.hexdigest()

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Converting What SketchUp Exported
# -----------------------------------------------------------------------------

def Na__FurnLibTool__NextVersion(version):
    """Adam's rule: every step is +0.0.1."""
    major, minor, patch = (int(part) for part in version.split("."))
    return "%d.%d.%d" % (major, minor, patch + 1)


def Na__FurnLibTool__FindData(library, series_folder, code):
    """An asset's record in a library, by its code, or (None, None)."""
    for path in sorted(glob.glob(os.path.join(library, series_folder, "%s__*__AssetData__.json" % code))):
        return path, Na__FurnLibTool__LoadJson(path)
    return None, None


def Na__FurnLibTool__Convert(read_path, library):
    """Name, version and file what the exporter wrote. Returns (results, problems)."""
    register = Na__FurnLibTool__Register()
    naming = register["FurnishingsLibrary__Register__Naming"]
    source_root = register["FurnishingsLibrary__Register__Source"]["Source__Root"]
    read = Na__FurnLibTool__LoadJson(read_path)
    results, problems = [], []

    for row in read["Read__Rows"]:
        file_rel = row["file"]
        if not row.get("ok"):
            problems.append("%s: SketchUp could not export it - %s" % (file_rel, row.get("error")))
            continue
        try:
            code, name = Na__FurnLibTool__NameFor(register, file_rel.split("/")[-1])
        except ValueError as error:
            problems.append(str(error))
            continue
        series = Na__FurnLibTool__SeriesFor(register, file_rel, code)
        if series is None:
            problems.append("%s: is in no series of the register (Electrical and Heating are left out)" % file_rel)
            continue
        category = Na__FurnLibTool__CategoryOf(register, series["Series__Code"])
        source_path = os.path.join(source_root, file_rel)

        # THE BOUNDS | The pair must hold what SketchUp measured, or something was lost on the way.
        # No linework is right only when SketchUp has no hard visible edge (an upholstered piece)
        has_lines = bool(row.get("linework_glb"))
        try:
            mesh_stats = Na__FurnLibTool__GlbStats(row["mesh_glb"])
            line_stats = Na__FurnLibTool__GlbStats(row["linework_glb"]) if has_lines else Na__FurnLibTool__NoLines()
        except (OSError, ValueError, KeyError, struct.error) as error:
            problems.append("%s: its GLBs do not read - %s" % (file_rel, error))
            continue
        low = [Na__FurnLibTool__JsRound(v) for v in row["bounds_min_mm"]]               # <-- Half up, as the app rounds: -1557.5 and 1557.5 give 3115 across
        high = [Na__FurnLibTool__JsRound(v) for v in row["bounds_max_mm"]]
        miss = Na__FurnLibTool__BoundsMiss([mesh_stats, line_stats] if has_lines else [mesh_stats], row["bounds_min_mm"], row["bounds_max_mm"])
        if miss > NA__FURNLIB__TOLERANCE:
            problems.append("%s: its GLBs' bounds are %.1f mm from SketchUp's (over %.1f)" % (file_rel, miss, NA__FURNLIB__TOLERANCE))
            continue
        if mesh_stats["triangles"] <= 0 or (has_lines and line_stats["segments"] <= 0):
            problems.append("%s: the mesh has %d triangles and the linework %d lines" % (file_rel, mesh_stats["triangles"], line_stats["segments"]))
            continue
        if line_stats["uncolouredLines"] or line_stats["blackSegments"]:
            problems.append("%s: %d lines have no colour and %d are black (unpainted edges): paint them in the core library first" % (file_rel, line_stats["uncolouredLines"], line_stats["blackSegments"]))
            continue

        # THE VERSION | Byte for byte the same drawing as the latest adds nothing
        data_path, asset = Na__FurnLibTool__FindData(library, series["Series__Folder"], code)
        stem = asset["Asset__Identity"]["Identity__FileStem"] if asset else code + "__" + name
        version = NA__FURNLIB__FIRST
        if asset:
            latest = asset["Asset__Versions"][-1]
            try:
                old_lines = latest["Version__LineworkFile"]
                same = (Na__FurnLibTool__ContentKey(os.path.join(library, latest["Version__MeshFile"])) == Na__FurnLibTool__ContentKey(row["mesh_glb"]) and
                        bool(old_lines) == has_lines and
                        (not has_lines or Na__FurnLibTool__ContentKey(os.path.join(library, old_lines)) == Na__FurnLibTool__ContentKey(row["linework_glb"])))
            except (OSError, ValueError):
                same = False
            if same:
                results.append({"code": code, "status": "unchanged", "version": latest["Version__Number"], "dataFile": os.path.relpath(data_path, library).replace(os.sep, "/")})
                continue
            version = Na__FurnLibTool__NextVersion(latest["Version__Number"])

        mesh_name, line_name, thumb_name = Na__FurnLibTool__Files(stem, version, naming)
        folder = series["Series__Folder"]
        for rel in (folder + "/" + mesh_name, folder + "/" + line_name, folder + "/" + thumb_name):
            if len(rel) > naming["Naming__MaxRelativePath"]:
                problems.append("%s: %s is %d characters from the library, over %d" % (file_rel, rel.split("/")[-1], len(rel), naming["Naming__MaxRelativePath"]))
                break
        else:
            os.makedirs(os.path.join(library, folder), exist_ok=True)
            mesh_target = os.path.join(library, folder, mesh_name)
            line_target = os.path.join(library, folder, line_name)
            if os.path.exists(mesh_target) or os.path.exists(line_target):
                problems.append("%s: version %s's files are already there and are never overwritten" % (file_rel, version))
                continue
            shutil.copyfile(row["mesh_glb"], mesh_target)
            if has_lines:
                shutil.copyfile(row["linework_glb"], line_target)

            source_sha = Na__FurnLibTool__Sha256(source_path)
            size = {"Size__WidthMm": high[0] - low[0], "Size__DepthMm": high[1] - low[1], "Size__HeightMm": high[2] - low[2]}
            footprint = [Na__FurnLibTool__JsRound((row["bounds_min_mm"][0] + row["bounds_max_mm"][0]) / 2.0), Na__FurnLibTool__JsRound((row["bounds_min_mm"][1] + row["bounds_max_mm"][1]) / 2.0)]
            entry = {
                "Version__Number": version,
                "Version__Created": Na__FurnLibTool__Today(),
                "Version__MeshFile": folder + "/" + mesh_name,
                "Version__LineworkFile": (folder + "/" + line_name) if has_lines else None,
                "Version__ThumbnailFile": folder + "/" + thumb_name,
                "Version__MeshBytes": os.path.getsize(mesh_target),
                "Version__LineworkBytes": os.path.getsize(line_target) if has_lines else 0,
                "Version__Triangles": mesh_stats["triangles"],
                "Version__LineSegments": line_stats["segments"],
                "Version__SourceSha256": source_sha,
                "Version__GlbBuilderVersion": read.get("Read__GlbBuilderVersion", "unknown"),
                "Version__MaterialMode": read.get("Read__MaterialMode", "indexed_only"),
            }
            card = asset["Asset__Name"] if asset else Na__FurnLibTool__CardName(code, name)
            record = {
                "Asset__Id": code,
                "Asset__Name": card,
                "Asset__Description": "%s, %d x %d x %d mm (width, depth, height), from the core component library's %s." % (card, size["Size__WidthMm"], size["Size__DepthMm"], size["Size__HeightMm"], series["Series__SourceFolder"]),
                "Asset__Meta": {"Meta__Version": version, "Meta__Created": asset["Asset__Meta"]["Meta__Created"] if asset else Na__FurnLibTool__Today(), "Meta__Author": NA__FURNLIB__AUTHOR, "Meta__Status": asset["Asset__Meta"]["Meta__Status"] if asset else "Active"},
                "Asset__Identity": {"Identity__Code": code, "Identity__Set": code[:2], "Identity__Series": series["Series__Code"], "Identity__SeriesFolder": folder, "Identity__Category": category, "Identity__FileStem": stem},
                "Asset__Source": {"Source__SketchUpFile": file_rel, "Source__DefinitionName": row.get("definition_name") or file_rel.split("/")[-1][:-4], "Source__FileSha256": source_sha, "Source__FileModified": Na__FurnLibTool__Stamp(os.path.getmtime(source_path))},
                "Asset__Size": size,
                "Asset__Placement": {"Placement__BoundsMinMm": low, "Placement__BoundsMaxMm": high, "Placement__FootprintCentreMm": footprint},
                "Asset__Catalogue": {"Catalogue__Keywords": asset["Asset__Catalogue"]["Catalogue__Keywords"] if asset else Na__FurnLibTool__Keywords(register, name, category)},
                "Asset__Versions": (asset["Asset__Versions"] if asset else []) + [entry],
            }
            target = os.path.join(library, folder, "%s__AssetData__.json" % stem)
            Na__FurnLibTool__WriteText(target, json.dumps(record, indent=4, ensure_ascii=False) + "\n")
            results.append({"code": code, "status": "new version" if asset else "new asset", "version": version,
                            "dataFile": folder + "/" + os.path.basename(target), "meshFile": entry["Version__MeshFile"],
                            "lineworkFile": entry["Version__LineworkFile"], "thumbnailFile": entry["Version__ThumbnailFile"],
                            "triangles": entry["Version__Triangles"], "lineSegments": entry["Version__LineSegments"],
                            "sizeMm": [size["Size__WidthMm"], size["Size__DepthMm"], size["Size__HeightMm"]], "boundsMissMm": round(miss, 2)})
    return results, problems


def Na__FurnLibTool__MissingThumbs(library):
    """Every version without its card picture: what the renderer draws."""
    rows = []
    for rel, asset in Na__FurnLibTool__DataFiles(library):
        if isinstance(asset, Exception):
            continue
        for entry in asset["Asset__Versions"]:
            if not os.path.isfile(os.path.join(library, entry["Version__ThumbnailFile"])):
                rows.append({"code": asset["Asset__Id"], "version": entry["Version__Number"],
                             "mesh": os.path.join(library, entry["Version__MeshFile"]).replace(os.sep, "/"),
                             "linework": os.path.join(library, entry["Version__LineworkFile"]).replace(os.sep, "/") if entry["Version__LineworkFile"] else None,
                             "thumbnail": os.path.join(library, entry["Version__ThumbnailFile"]).replace(os.sep, "/"),
                             "sizeMm": [asset["Asset__Size"]["Size__WidthMm"], asset["Asset__Size"]["Size__DepthMm"], asset["Asset__Size"]["Size__HeightMm"]]})
    return rows

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | A Small JSON Schema Checker
# -----------------------------------------------------------------------------

def Na__FurnLibTool__Check(value, schema, path, errors):
    """Check value against the subset of draft 2020-12 the contract uses, as the entourage library's tool does."""
    kinds = schema.get("type")
    if kinds is not None:
        kinds = [kinds] if isinstance(kinds, str) else kinds
        tests = {
            "object": lambda v: isinstance(v, dict),
            "array": lambda v: isinstance(v, list),
            "string": lambda v: isinstance(v, str),
            "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
            "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
            "boolean": lambda v: isinstance(v, bool),
            "null": lambda v: v is None,
        }
        if not any(tests[kind](value) for kind in kinds):
            errors.append("%s: is %s, should be %s" % (path, type(value).__name__, " or ".join(kinds)))
            return
    if "enum" in schema and value not in schema["enum"]:
        errors.append("%s: %r is not one of %s" % (path, value, ", ".join(map(str, schema["enum"]))))
    if isinstance(value, str):
        if "pattern" in schema and not re.search(schema["pattern"], value):
            errors.append("%s: %r does not match %s" % (path, value, schema["pattern"]))
        if len(value) < schema.get("minLength", 0):
            errors.append("%s: is empty" % path)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errors.append("%s: %s is under %s" % (path, value, schema["minimum"]))
        if "exclusiveMinimum" in schema and value <= schema["exclusiveMinimum"]:
            errors.append("%s: %s must be over %s" % (path, value, schema["exclusiveMinimum"]))
    if isinstance(value, dict):
        for key in schema.get("required", []):
            if key not in value:
                errors.append("%s: has no %s" % (path, key))
        props = schema.get("properties", {})
        for key, item in value.items():
            if key in props:
                Na__FurnLibTool__Check(item, props[key], path + "." + key, errors)
            elif schema.get("additionalProperties") is False:
                errors.append("%s: %s is not a key it may have" % (path, key))
    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value):
            Na__FurnLibTool__Check(item, schema["items"], "%s[%d]" % (path, i), errors)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Validate
# -----------------------------------------------------------------------------

def Na__FurnLibTool__ValidateRegister(register, errors):
    """The register agrees with itself: one folder and one category per series."""
    series = register["FurnishingsLibrary__Register__Series"]
    codes = [row["Series__Code"] for row in series]
    if len(set(codes)) != len(codes):
        errors.append("Register: a series code appears twice")
    for row in series:
        if not row["Series__Folder"].startswith(row["Series__Code"] + "__"):
            errors.append("Register: series %s's folder should start %s__" % (row["Series__Code"], row["Series__Code"]))
        homes = [c["Category__Key"] for c in register["FurnishingsLibrary__Register__Categories"] if row["Series__Code"] in c["Category__Series"]]
        if len(homes) != 1:
            errors.append("Register: series %s is in %d categories, not 1" % (row["Series__Code"], len(homes)))
    for row in register["FurnishingsLibrary__Register__Categories"]:
        if not re.match(r"^[A-Z][A-Za-z0-9]*$", row["Category__Key"]):
            errors.append("Register: category key %s is not one CamelCase word" % row["Category__Key"])
        for code in row["Category__Series"]:
            if code not in codes:
                errors.append("Register: category %s names series %s, which is not in the register" % (row["Category__Key"], code))


def Na__FurnLibTool__Validate(library):
    """Every rule, every asset, every version: (errors, warnings, count)."""
    errors, warnings = [], []
    register = Na__FurnLibTool__Register()
    naming = register["FurnishingsLibrary__Register__Naming"]
    numbering = register["FurnishingsLibrary__Register__Numbering"]
    schema = Na__FurnLibTool__LoadJson(os.path.join(NA__FURNLIB__ROOT, NA__FURNLIB__SCHEMA))
    series_by_code = {row["Series__Code"]: row for row in register["FurnishingsLibrary__Register__Series"]}
    id_pattern = re.compile(numbering["Numbering__IdPattern"])
    version_pattern = re.compile(naming["Naming__Version"])
    retired = set(numbering["Numbering__RetiredIds"])
    Na__FurnLibTool__ValidateRegister(register, errors)

    for row in register["FurnishingsLibrary__Register__Series"]:
        if not os.path.isdir(os.path.join(library, row["Series__Folder"])):
            warnings.append("%s: the folder is not there: run folders" % row["Series__Folder"])

    seen, known_files = {}, set()
    files = Na__FurnLibTool__DataFiles(library)
    for rel, asset in files:
        where = rel.split("/")[-1]
        known_files.add(rel)
        if isinstance(asset, Exception):
            errors.append("%s: does not parse - %s" % (where, asset))
            continue
        before = len(errors)
        Na__FurnLibTool__Check(asset, schema, where, errors)
        if len(errors) > before:
            continue
        code, identity = asset["Asset__Id"], asset["Asset__Identity"]
        if code in seen:
            errors.append("%s: %s is also %s's Id" % (where, code, seen[code]))
        seen[code] = where
        if not id_pattern.match(code):
            errors.append("%s: %s breaks the Id pattern" % (where, code))
        if code in retired and asset["Asset__Meta"]["Meta__Status"] != "Retired":
            errors.append("%s: %s is a retired Id, and a retired Id is never reused" % (where, code))
        if identity["Identity__Code"] != code or identity["Identity__Set"] != code[:2]:
            errors.append("%s: Identity__Code and Identity__Set should be %s and %s" % (where, code, code[:2]))
        series = series_by_code.get(identity["Identity__Series"])
        if not series:
            errors.append("%s: series %s is not in the register" % (where, identity["Identity__Series"]))
            continue
        if identity["Identity__SeriesFolder"] != series["Series__Folder"] or rel.split("/")[0] != series["Series__Folder"]:
            errors.append("%s: should be in %s" % (where, series["Series__Folder"]))
        if not code.startswith(series["Series__CodePrefix"]):
            errors.append("%s: %s is not a %s code" % (where, code, series["Series__Code"]))
        if identity["Identity__Category"] != Na__FurnLibTool__CategoryOf(register, series["Series__Code"]):
            errors.append("%s: its category should be %s" % (where, Na__FurnLibTool__CategoryOf(register, series["Series__Code"])))
        stem = identity["Identity__FileStem"]
        if not stem.startswith(code + "__"):
            errors.append("%s: Identity__FileStem should start %s__" % (where, code))
        if where != naming["Naming__AssetDataFile"].format(Code=code, Name=stem.split("__", 1)[-1]):
            errors.append("%s: should be named %s__AssetData__.json" % (where, stem))
        source = asset["Asset__Source"]["Source__SketchUpFile"]
        if Na__FurnLibTool__SeriesFor(register, source, code) is not series:
            errors.append("%s: its source %s is not in series %s's source folder" % (where, source, series["Series__Code"]))

        # THE SIZE AND PLACEMENT | Integer mm, SketchUp axes, the extent of the bounds
        placement, size = asset["Asset__Placement"], asset["Asset__Size"]
        low, high = placement["Placement__BoundsMinMm"], placement["Placement__BoundsMaxMm"]
        if len(low) != 3 or len(high) != 3 or len(placement["Placement__FootprintCentreMm"]) != 2:
            errors.append("%s: the bounds are [x, y, z] and the footprint centre [x, y]" % where)
            continue
        if [size["Size__WidthMm"], size["Size__DepthMm"], size["Size__HeightMm"]] != [high[a] - low[a] for a in range(3)]:
            errors.append("%s: Asset__Size is not the extent of its bounds" % where)
        centre = placement["Placement__FootprintCentreMm"]
        if abs(centre[0] - (low[0] + high[0]) / 2.0) > 1 or abs(centre[1] - (low[1] + high[1]) / 2.0) > 1:
            errors.append("%s: the footprint centre is not the middle of its bounds" % where)

        # EVERY VERSION | Named by the rule, its files there and as recorded, and the latest as SketchUp measured
        versions = asset["Asset__Versions"]
        if not versions:
            errors.append("%s: has no version" % where)
            continue
        numbers = [entry["Version__Number"] for entry in versions]
        if asset["Asset__Meta"]["Meta__Version"] != numbers[-1]:
            errors.append("%s: Meta__Version should be the latest, %s" % (where, numbers[-1]))
        if any(not version_pattern.match(n) for n in numbers) or numbers != sorted(numbers, key=lambda n: tuple(int(p) for p in n.split("."))) or len(set(numbers)) != len(numbers):
            errors.append("%s: its versions are not in rising order, each once" % where)
        for position, entry in enumerate(versions):
            number = entry["Version__Number"]
            mesh_name, line_name, thumb_name = Na__FurnLibTool__Files(stem, number, naming)
            expected = {"Version__MeshFile": mesh_name, "Version__LineworkFile": line_name, "Version__ThumbnailFile": thumb_name}
            stats = []
            if entry["Version__LineworkFile"] is None:
                del expected["Version__LineworkFile"]                         # <-- No hard visible edge in SketchUp: no linework, and nothing in it
                if entry["Version__LineworkBytes"] != 0 or entry["Version__LineSegments"] != 0:
                    errors.append("%s %s: with no linework file its bytes and lines must be 0" % (where, number))
                stats.append(None)
            for key, name in expected.items():
                file_rel = entry[key]
                known_files.add(file_rel)
                if file_rel != series["Series__Folder"] + "/" + name:
                    errors.append("%s %s: %s should be %s/%s" % (where, number, key, series["Series__Folder"], name))
                if len(file_rel) > naming["Naming__MaxRelativePath"]:
                    errors.append("%s %s: %s is %d characters from the library, over %d" % (where, number, name, len(file_rel), naming["Naming__MaxRelativePath"]))
                full = os.path.join(library, file_rel)
                if not os.path.isfile(full):
                    errors.append("%s %s: %s is not there%s" % (where, number, name, " (run the card-picture renderer)" if key == "Version__ThumbnailFile" else ""))
                    continue
                if key == "Version__ThumbnailFile":
                    with open(full, "rb") as handle:
                        head = handle.read(12)
                    if head[:4] != b"RIFF" or head[8:12] != b"WEBP":
                        errors.append("%s %s: %s is not a WebP" % (where, number, name))
                    continue
                recorded = entry["Version__MeshBytes"] if key == "Version__MeshFile" else entry["Version__LineworkBytes"]
                if os.path.getsize(full) != recorded:
                    errors.append("%s %s: %s is %d bytes, recorded as %d" % (where, number, name, os.path.getsize(full), recorded))
                try:
                    read = Na__FurnLibTool__GlbStats(full)
                    if key == "Version__MeshFile":
                        stats.insert(0, read)
                    else:
                        stats.append(read)
                except (OSError, ValueError, KeyError, struct.error) as error:
                    errors.append("%s %s: %s does not read - %s" % (where, number, name, error))
            if len(stats) != 2 or stats[0] is None:
                continue
            mesh_stats, line_stats = stats[0], (stats[1] or Na__FurnLibTool__NoLines())
            if mesh_stats["triangles"] != entry["Version__Triangles"] or line_stats["segments"] != entry["Version__LineSegments"]:
                errors.append("%s %s: holds %d triangles and %d lines, recorded as %d and %d" % (where, number, mesh_stats["triangles"], line_stats["segments"], entry["Version__Triangles"], entry["Version__LineSegments"]))
            if mesh_stats["triangles"] <= 0 or (stats[1] is not None and line_stats["segments"] <= 0):
                errors.append("%s %s: a version needs triangles, and a linework file needs lines" % (where, number))
            if line_stats["uncolouredLines"] or line_stats["blackSegments"]:
                errors.append("%s %s: %d lines have no colour and %d are black" % (where, number, line_stats["uncolouredLines"], line_stats["blackSegments"]))
            if position == len(versions) - 1:
                miss = Na__FurnLibTool__BoundsMiss([s for s in stats if s is not None], low, high)
                if miss > NA__FURNLIB__TOLERANCE:
                    errors.append("%s %s: its GLBs' bounds are %.1f mm from Asset__Placement's" % (where, number, miss))

    # STRAYS | A file in a series folder that no record names is not in the library
    for row in register["FurnishingsLibrary__Register__Series"]:
        base = os.path.join(library, row["Series__Folder"])
        if not os.path.isdir(base):
            continue
        for name in sorted(os.listdir(base)):
            rel = row["Series__Folder"] + "/" + name
            if rel not in known_files and name != "README__%s__.md" % row["Series__Folder"]:
                warnings.append("%s: no record names it" % rel)

    # THE INDEX | Stale is a warning: `index` puts it right
    index_path = os.path.join(library, NA__FURNLIB__INDEX)
    if os.path.isfile(index_path):
        with open(index_path, encoding="utf-8") as handle:
            if handle.read() != Na__FurnLibTool__IndexText(library):
                warnings.append("%s: is out of date: run index" % NA__FURNLIB__INDEX)
    else:
        warnings.append("%s: is not there: run index" % NA__FURNLIB__INDEX)
    return errors, warnings, len(files)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Index
# -----------------------------------------------------------------------------

def Na__FurnLibTool__IndexText(library):
    """The index as it should be on disk: the categories, and what a card, a search and a pin need."""
    register = Na__FurnLibTool__Register()
    icon = register["FurnishingsLibrary__Register__CategoryIcon"]
    categories = [{"Category__Key": row["Category__Key"], "Category__Label": row["Category__Label"],
                   "Category__Icon": icon.format(Key=row["Category__Key"]), "Category__Series": row["Category__Series"]}
                  for row in register["FurnishingsLibrary__Register__Categories"]]
    rows = []
    files = [(rel, asset) for rel, asset in Na__FurnLibTool__DataFiles(library) if not isinstance(asset, Exception)]
    for rel, asset in sorted(files, key=lambda pair: pair[1]["Asset__Id"]):
        size = asset["Asset__Size"]
        rows.append({
            "Asset__Id": asset["Asset__Id"],
            "Asset__Name": asset["Asset__Name"],
            "Asset__Category": asset["Asset__Identity"]["Identity__Category"],
            "Asset__Series": asset["Asset__Identity"]["Identity__Series"],
            "Asset__Status": asset["Asset__Meta"]["Meta__Status"],
            "Asset__LatestVersion": asset["Asset__Meta"]["Meta__Version"],
            "Asset__DataFile": rel,
            "Asset__WidthMm": size["Size__WidthMm"],
            "Asset__DepthMm": size["Size__DepthMm"],
            "Asset__HeightMm": size["Size__HeightMm"],
            "Asset__FootprintCentreMm": asset["Asset__Placement"]["Placement__FootprintCentreMm"],
            "Asset__Keywords": asset["Asset__Catalogue"]["Catalogue__Keywords"],
            "Asset__Versions": {entry["Version__Number"]: {
                "Version__MeshFile": entry["Version__MeshFile"],
                "Version__LineworkFile": entry["Version__LineworkFile"],
                "Version__ThumbnailFile": entry["Version__ThumbnailFile"],
                "Version__MeshBytes": entry["Version__MeshBytes"],
                "Version__LineworkBytes": entry["Version__LineworkBytes"],
            } for entry in asset["Asset__Versions"]},
        })
    document = {
        "FurnishingsLibrary__Index__Meta": {
            "Meta__Description": "Generated by Na__Furnishings__BuildUtil__Library__.py index: never edit by hand. Nothing lists a directory on the server, so an asset not listed here does not exist as far as the app knows. Paths are from this library's root."
        },
        "FurnishingsLibrary__Index__Categories": categories,
        "FurnishingsLibrary__Index__Assets": rows,
    }
    return json.dumps(document, indent=4, ensure_ascii=False) + "\n"


def Na__FurnLibTool__WriteIndex(library, check):
    """Write the index, or with check only say whether the one on disk is current."""
    path = os.path.join(library, NA__FURNLIB__INDEX)
    text = Na__FurnLibTool__IndexText(library)
    current = None
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as handle:
            current = handle.read()
    if check:
        print("%s: %s" % (NA__FURNLIB__INDEX, "current" if current == text else "OUT OF DATE"))
        return 0 if current == text else 1
    Na__FurnLibTool__WriteText(path, text)
    print("%s: %d assets" % (NA__FURNLIB__INDEX, len(json.loads(text)["FurnishingsLibrary__Index__Assets"])))
    return 0

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Series Folders
# -----------------------------------------------------------------------------

def Na__FurnLibTool__Folders(library):
    """Make every series folder with its one-line README. Returns the folders made or changed."""
    made = []
    for row in Na__FurnLibTool__Register()["FurnishingsLibrary__Register__Series"]:
        folder = row["Series__Folder"]
        text = ("# %s\n\nFurnishings assets ported from the core component library's `%s`%s, by `vv3d_furnishings_import_skp`. "
                "Plan of record: `ValeVision__PLAN__FurnishingsSystem__.md` at the app root.\n") % (
                    folder, row["Series__SourceFolder"], (" (codes " + row["Series__CodePrefix"] + "xx)") if row["Series__CodePrefix"] else "")
        if Na__FurnLibTool__WriteText(os.path.join(library, folder, "README__%s__.md" % folder), text):
            made.append(folder)
    return made

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Main
# -----------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description="Keep the furnishings asset library in order.")
    commands = parser.add_subparsers(dest="command", required=True)
    names = commands.add_parser("names", help="every core library .skp this library takes")
    names.add_argument("--code", action="append", default=[], help="only these codes")
    names.add_argument("--json", action="store_true")
    convert = commands.add_parser("convert", help="name, version and file what SketchUp exported")
    convert.add_argument("read")
    convert.add_argument("--json", action="store_true")
    for name, text in (("thumbs", "the versions without a card picture, as JSON"), ("validate", "every asset against the schema, the register and its files"),
                       ("index", "write the index the app reads"), ("folders", "make every series folder with its README")):
        sub = commands.add_parser(name, help=text)
        if name == "index":
            sub.add_argument("--check", action="store_true", help="write nothing; exit 1 when it is out of date")
    for sub in commands.choices.values():
        sub.add_argument("--library", default=NA__FURNLIB__ROOT, help="another library root (a scratch port); the register stays this folder's")
    args = parser.parse_args()
    library = os.path.abspath(args.library)

    if args.command == "names":
        rows = Na__FurnLibTool__Sources(set(args.code) or None)
        if args.json:
            print(json.dumps(rows, indent=2))
        else:
            for row in rows:
                flag = "" if row["pathOk"] and row["codeOk"] else "  <-- " + ("path %d" % row["longestPath"] if not row["pathOk"] else "code")
                print("%s  %-17s %-32s %s%s" % (row["code"], row["category"], row["seriesFolder"], row["cardName"], flag))
            print("%d source file(s); longest path %d." % (len(rows), max([row["longestPath"] for row in rows] or [0])))
        return 0 if all(row["pathOk"] and row["codeOk"] for row in rows) else 1
    if args.command == "convert":
        results, problems = Na__FurnLibTool__Convert(args.read, library)
        if args.json:
            print(json.dumps({"results": results, "problems": problems}, indent=2))
        else:
            for row in results:
                print("%-12s %s  %s" % (row["status"], row["code"], row["version"]))
            for line in problems:
                print("PROBLEM  " + line)
        return 1 if problems else 0
    if args.command == "thumbs":
        print(json.dumps(Na__FurnLibTool__MissingThumbs(library), indent=2))
        return 0
    if args.command == "validate":
        errors, warnings, count = Na__FurnLibTool__Validate(library)
        for line in errors:
            print("ERROR   " + line)
        for line in warnings:
            print("WARNING " + line)
        print("%d asset(s): %d error(s), %d warning(s)." % (count, len(errors), len(warnings)))
        return 1 if errors else 0
    if args.command == "index":
        return Na__FurnLibTool__WriteIndex(library, args.check)
    made = Na__FurnLibTool__Folders(library)
    print("%d folder README(s) written: %s" % (len(made), ", ".join(made) or "none needed"))
    return 0


if __name__ == "__main__":
    sys.exit(main())

# endregion -------------------------------------------------------------------
