#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - GLB COPY TOOL (COMPACT BINARY COPIES OF HEAVY PARTS)
# =============================================================================
#
# FILE       : DetailLibrary__BuildUtil__GlbCopies__.py
# NAMESPACE  : DetailLibrary
# MODULE     : BuildUtil - GLB Copies for Lean SSOT Bundles
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Make compact glTF binary (.glb) copies of the heavy parts of the
#              Object Library at publish time, so other Vale apps (first: the
#              Lantern Designer) load a lean bundle (?lean=1) instead of
#              megabytes of inline JSON arrays. The JSON stays the master.
# CREATED    : 08-Dec-2026
#
# DESCRIPTION:
# - PC-only (60__Dev__WebBuildUtils is excluded from VPS pushes); Adam's
#   ruling R18, 08-Dec-2026: binary copies made on the PC, JSON the master.
# - Per heavy product or component (JSON >= --threshold-kb, default 250;
#   profiles and assemblies never): <Base>__GlbMesh__.glb and
#   <Base>__GlbLines__.glb beside the JSON, and in its Geometry3d block:
#     Geometry__GlbMeshUrl, Geometry__GlbLinesUrl (relative to the Object
#     Library root), Geometry__GlbSha256 { Mesh, Lines, Source },
#     Geometry__GlbMaterials (DataLib key per mesh primitive, in order),
#     Geometry__VertexMeanMm, Geometry__BoundsMm, Geometry__VertexCount,
#     Geometry__FaceCount. Geometry__Mode is left as it is.
# - GLB CONTENT: three.js metres, Y up, converted exactly as
#   Na__DlCoords__SuMmToThreeMetres: (x, z, -y) / 1000; normals (nx, nz, -ny);
#   UVs raw. Hidden faces left out, as SceneBuilder draws them. The lines
#   copy keeps EVERY edge with its authored flags (soft, smooth, hidden,
#   displayed) in each primitive's extras: runtime contract v1.1 section 8.
# - Source is the sha256 of the canonical inline arrays, computed by the API's
#   own DetailLibrary__Api__SsotPayload__.geometry_source_sha256 (one home).
#   A GLB whose Source no longer matches is STALE: check reports it, copy
#   remakes it, and the API never serves it lean.
# - SAFETY: plans only unless --write; refuses the real mirror's Object
#   Library unless --real is also passed.
#
# USAGE:
#   python DetailLibrary__BuildUtil__GlbCopies__.py check --lib <ObjectLibraryRoot> [--only 30_2063,30_2065]
#   python DetailLibrary__BuildUtil__GlbCopies__.py copy  --lib <ObjectLibraryRoot> [--only ...] [--write] [--real]
#
# =============================================================================

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
import struct
import sys
from pathlib import Path

HERE      = Path(__file__).resolve().parent
APP_DIR   = HERE.parent
REAL_LIB  = APP_DIR / '10__ObjectLibrary__ValeStandards'
API_DIR   = APP_DIR.parent / 'Server__Api' / 'Api__ValeVision__DetailLibrary'
GENERATOR = 'ValeVision Detail Library GLB copy tool 0.0.2'

GLB_MAGIC        = 0x46546C67                                                    # <-- 'glTF'
GLB_CHUNK_JSON   = 0x4E4F534A
GLB_CHUNK_BIN    = 0x004E4942
MODE_LINES       = 1
MODE_TRIANGLES   = 4
CT_FLOAT         = 5126
CT_UINT16        = 5123
CT_UINT32        = 5125
TARGET_ARRAY     = 34962
TARGET_ELEMENTS  = 34963
DATA_SUFFIX      = re.compile(r'__[A-Za-z]+Data__\.json$')


def _load_api_modules():
    """The API's own Core (house JSON, long paths) and SsotPayload (Source hash, GLB checks): one home each."""
    for p in (API_DIR, API_DIR.parent / 'Api__Shared'):
        if str(p) not in sys.path:
            sys.path.insert(0, str(p))
    mods = []
    for name in ('DetailLibrary__Api__Core__', 'DetailLibrary__Api__SsotPayload__'):
        if name in sys.modules:
            mods.append(sys.modules[name])
            continue
        spec = importlib.util.spec_from_file_location(name, API_DIR / f'{name}.py')
        mod = importlib.util.module_from_spec(spec)
        sys.modules[name] = mod
        spec.loader.exec_module(mod)
        mods.append(mod)
    return mods[0], mods[1]


dl_core, dl_ssot = _load_api_modules()


# -----------------------------------------------------------------------------
# REGION | GLB Writer (glTF 2.0 binary, no dependencies)
# -----------------------------------------------------------------------------

def _pad4(b: bytes, fill: bytes) -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


class _GlbBuffer:
    """One binary buffer with 4-byte aligned bufferViews and accessors."""

    def __init__(self) -> None:
        self.blob = bytearray()
        self.views: list[dict] = []
        self.accessors: list[dict] = []

    def add(self, payload: bytes, target: int, comp_type: int, count: int, acc_type: str,
            vmin: list | None = None, vmax: list | None = None) -> int:
        while len(self.blob) % 4:
            self.blob.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': len(payload), 'target': target})
        self.blob.extend(payload)
        acc = {'bufferView': len(self.views) - 1, 'componentType': comp_type, 'count': count, 'type': acc_type}
        if vmin is not None:
            acc['min'], acc['max'] = vmin, vmax
        self.accessors.append(acc)
        return len(self.accessors) - 1


def _write_glb(gltf: dict, buf: _GlbBuffer) -> bytes:
    gltf['bufferViews'] = buf.views
    gltf['accessors'] = buf.accessors
    gltf['buffers'] = [{'byteLength': len(buf.blob)}] if buf.blob else []
    if not buf.blob:
        gltf.pop('bufferViews')
        gltf.pop('accessors')
        gltf.pop('buffers')
    jbytes = _pad4(json.dumps(gltf, separators=(',', ':'), ensure_ascii=True).encode('utf-8'), b' ')
    bbytes = _pad4(bytes(buf.blob), b'\0')
    total = 12 + 8 + len(jbytes) + ((8 + len(bbytes)) if bbytes else 0)
    out = bytearray(struct.pack('<III', GLB_MAGIC, 2, total))
    out += struct.pack('<II', len(jbytes), GLB_CHUNK_JSON) + jbytes
    if bbytes:
        out += struct.pack('<II', len(bbytes), GLB_CHUNK_BIN) + bbytes
    return bytes(out)


def _su_to_three(p: list) -> tuple[float, float, float]:
    """Na__DlCoords__SuMmToThreeMetres: SketchUp mm Z up -> three.js metres Y up."""
    x = float(p[0]) if len(p) > 0 else 0.0
    y = float(p[1]) if len(p) > 1 else 0.0
    z = float(p[2]) if len(p) > 2 else 0.0
    return x * 0.001, z * 0.001, -y * 0.001


def _hex_to_linear_rgba(hex_str: str) -> list[float]:
    h = (hex_str or '#333333').lstrip('#')
    if len(h) != 6:
        h = '333333'
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 6))
    return out + [1.0]


def build_mesh_glb(geom: dict, name: str) -> tuple[bytes, list[str]] | None:
    """Mesh GLB and its primitive material order, or None when nothing is visible."""
    verts = geom.get('Geometry__VerticesMm') or []
    norms = geom.get('Geometry__Normals') or []
    uvs   = geom.get('Geometry__Uvs') or []
    faces = geom.get('Geometry__Faces') or []
    if not verts or not faces:
        return None

    by_mat: dict[str, list[int]] = {}
    for fc in faces:
        if not isinstance(fc, dict) or fc.get('Face__IsHidden') is True:
            continue
        idxs = [int(i) for i in (fc.get('Face__Indices') or [])]
        if len(idxs) % 3 or any(i < 0 or i >= len(verts) for i in idxs):
            raise ValueError(f'{name}: a face is not a triangle list inside the vertex range')
        by_mat.setdefault(fc.get('Face__Material') or 'MAT001__Default', []).extend(idxs)
    if not by_mat:
        return None

    pos, nrm, uv = bytearray(), bytearray(), bytearray()
    lo, hi = [float('inf')] * 3, [float('-inf')] * 3
    for i, v in enumerate(verts):
        t = _su_to_three(v)
        pos += struct.pack('<fff', *t)
        f32 = struct.unpack('<fff', struct.pack('<fff', *t))
        lo = [min(a, b) for a, b in zip(lo, f32)]
        hi = [max(a, b) for a, b in zip(hi, f32)]
        n = norms[i] if i < len(norms) and isinstance(norms[i], list) and len(norms[i]) >= 3 else [0.0, 0.0, 1.0]
        nrm += struct.pack('<fff', float(n[0]), float(n[2]), -float(n[1]))
        u = uvs[i] if i < len(uvs) and isinstance(uvs[i], list) and len(uvs[i]) >= 2 else [0.0, 0.0]
        uv += struct.pack('<ff', float(u[0]), float(u[1]))

    buf = _GlbBuffer()
    a_pos = buf.add(bytes(pos), TARGET_ARRAY, CT_FLOAT, len(verts), 'VEC3', lo, hi)
    a_nrm = buf.add(bytes(nrm), TARGET_ARRAY, CT_FLOAT, len(verts), 'VEC3')
    a_uv  = buf.add(bytes(uv), TARGET_ARRAY, CT_FLOAT, len(verts), 'VEC2')

    big = len(verts) > 65535
    materials, prims = [], []
    for mat_name, idxs in by_mat.items():
        payload = struct.pack(f'<{len(idxs)}{"I" if big else "H"}', *idxs)
        a_idx = buf.add(payload, TARGET_ELEMENTS, CT_UINT32 if big else CT_UINT16, len(idxs), 'SCALAR')
        prims.append({'attributes': {'POSITION': a_pos, 'NORMAL': a_nrm, 'TEXCOORD_0': a_uv},
                      'indices': a_idx, 'material': len(materials), 'mode': MODE_TRIANGLES})
        materials.append({'name': mat_name, 'pbrMetallicRoughness': {'baseColorFactor': [0.8, 0.8, 0.8, 1.0],
                                                                     'metallicFactor': 0.0, 'roughnessFactor': 0.8}})
    gltf = {
        'asset'     : {'version': '2.0', 'generator': GENERATOR},
        'scene'     : 0,
        'scenes'    : [{'nodes': [0]}],
        'nodes'     : [{'mesh': 0, 'name': name}],
        'meshes'    : [{'name': name, 'primitives': prims}],
        'materials' : materials
    }
    return _write_glb(gltf, buf), [m['name'] for m in materials]


def _edge_flags(ed: dict) -> tuple[bool, bool, bool, bool]:
    """(IsSoft, IsSmooth, IsHidden, IsDisplayed) as authored in SketchUp; IsDisplayed defaults to True."""
    return (ed.get('Edge__IsSoft') is True, ed.get('Edge__IsSmooth') is True, ed.get('Edge__IsHidden') is True,
            ed.get('Edge__IsDisplayed') is not False)


def build_lines_glb(geom: dict, name: str) -> bytes:
    """Lines GLB: EVERY authored edge, one LINES primitive per (MTE key, colour hex, edge flags).

    Runtime contract v1.1 section 8: the authored flags survive (the drawings honour them). Each primitive's
    extras (three.js: geometry.userData) carry EdgeMaterial, ColourHex, IsSoft, IsSmooth, IsHidden, IsDisplayed;
    a host draws what SceneBuilder draws by skipping primitives that are soft, hidden or not displayed.
    """
    groups: dict[tuple, bytearray] = {}
    counts: dict[tuple, int] = {}
    bounds: dict[tuple, list] = {}
    for ed in geom.get('Geometry__Edges') or []:
        if not isinstance(ed, dict):
            continue
        key = (str(ed.get('Edge__Material') or 'MTE000__Default'), str(ed.get('Edge__ColourHex') or '#333333').lower()) \
            + _edge_flags(ed)
        dst = groups.setdefault(key, bytearray())
        bb = bounds.setdefault(key, [[float('inf')] * 3, [float('-inf')] * 3])
        for p in (ed.get('Edge__StartMm') or [0, 0, 0], ed.get('Edge__EndMm') or [0, 0, 0]):
            t = _su_to_three(p)
            dst += struct.pack('<fff', *t)
            f32 = struct.unpack('<fff', struct.pack('<fff', *t))
            bb[0] = [min(a, b) for a, b in zip(bb[0], f32)]
            bb[1] = [max(a, b) for a, b in zip(bb[1], f32)]
        counts[key] = counts.get(key, 0) + 2

    buf = _GlbBuffer()
    prims, materials, mat_index = [], [], {}
    for key in sorted(groups):
        mte, hexc, soft, smooth, hidden, shown = key
        if (mte, hexc) not in mat_index:
            mat_index[(mte, hexc)] = len(materials)
            materials.append({'name': mte, 'extras': {'ColourHex': hexc},
                              'pbrMetallicRoughness': {'baseColorFactor': _hex_to_linear_rgba(hexc)}})
        a_pos = buf.add(bytes(groups[key]), TARGET_ARRAY, CT_FLOAT, counts[key], 'VEC3', bounds[key][0], bounds[key][1])
        prims.append({'attributes': {'POSITION': a_pos}, 'material': mat_index[(mte, hexc)], 'mode': MODE_LINES,
                      'extras': {'EdgeMaterial': mte, 'ColourHex': hexc, 'IsSoft': soft, 'IsSmooth': smooth,
                                 'IsHidden': hidden, 'IsDisplayed': shown}})
    gltf = {'asset': {'version': '2.0', 'generator': GENERATOR}, 'scene': 0}
    if prims:
        gltf['scenes'] = [{'nodes': [0]}]
        gltf['nodes'] = [{'mesh': 0, 'name': name + '__Lines'}]
        gltf['meshes'] = [{'name': name + '__Lines', 'primitives': prims}]
        gltf['materials'] = materials
    else:
        gltf['scenes'] = [{'nodes': []}]
    return _write_glb(gltf, buf)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Per-Asset Copy
# -----------------------------------------------------------------------------

def _glb_base(json_path: Path) -> str:
    return DATA_SUFFIX.sub('', json_path.name) if DATA_SUFFIX.search(json_path.name) else json_path.stem


def _summary(geom: dict) -> dict:
    verts = geom.get('Geometry__VerticesMm') or []
    n = len(verts)
    sums, lo, hi = [0.0, 0.0, 0.0], [float('inf')] * 3, [float('-inf')] * 3
    for v in verts:
        for k in range(3):
            c = float(v[k]) if k < len(v) else 0.0
            sums[k] += c
            lo[k] = min(lo[k], c)
            hi[k] = max(hi[k], c)
    return {
        'Geometry__VertexMeanMm' : [round(s / n, 3) for s in sums] if n else [0.0, 0.0, 0.0],
        'Geometry__BoundsMm'     : {'MinMm': [round(c, 3) for c in lo], 'MaxMm': [round(c, 3) for c in hi]} if n else None,
        'Geometry__VertexCount'  : n,
        'Geometry__FaceCount'    : len(geom.get('Geometry__Faces') or [])
    }


def asset_state(json_path: Path, lib_root: Path, threshold_bytes: int) -> tuple[str, dict | None]:
    """('skip-...' | 'current' | 'stale' | 'missing', doc)."""
    if dl_core.fs_path(json_path).stat().st_size < threshold_bytes:
        return 'skip-small', None
    doc = dl_core.read_json_file(json_path)
    if not isinstance(doc, dict) or 'DetailAsset__Record__Profile2d' in doc:
        return 'skip-profile', None
    tier = ((doc.get('DetailAsset__Record__Identity') or {}).get('Identity__Tier') or '').lower()
    if tier not in ('product', 'component'):
        return 'skip-tier', None
    geom = doc.get('DetailAsset__Record__Geometry3d')
    if not isinstance(geom, dict) or not geom.get('Geometry__VerticesMm') or not geom.get('Geometry__Faces'):
        return 'skip-nogeometry', None
    if not isinstance(geom.get('Geometry__GlbSha256'), dict):
        return 'missing', doc
    return ('current' if dl_ssot.glb_pair_is_current(lib_root, geom) else 'stale'), doc


def copy_asset(json_path: Path, lib_root: Path, doc: dict, write: bool) -> dict:
    geom = doc['DetailAsset__Record__Geometry3d']
    base = _glb_base(json_path)
    built = build_mesh_glb(geom, base)
    if built is None:
        return {'Result': 'skip-novisiblefaces'}
    mesh_bytes, mat_order = built
    lines_bytes = build_lines_glb(geom, base)
    mesh_path  = json_path.parent / f'{base}__GlbMesh__.glb'
    lines_path = json_path.parent / f'{base}__GlbLines__.glb'
    fields = {
        'Geometry__GlbMeshUrl'  : mesh_path.relative_to(lib_root).as_posix(),
        'Geometry__GlbLinesUrl' : lines_path.relative_to(lib_root).as_posix(),
        'Geometry__GlbSha256'   : {
            'Mesh'   : hashlib.sha256(mesh_bytes).hexdigest(),
            'Lines'  : hashlib.sha256(lines_bytes).hexdigest(),
            'Source' : dl_ssot.geometry_source_sha256(geom)
        },
        'Geometry__GlbMaterials': mat_order
    }
    fields.update(_summary(geom))
    report = {'Result': 'planned', 'MeshBytes': len(mesh_bytes), 'LinesBytes': len(lines_bytes),
              'JsonBytes': dl_core.fs_path(json_path).stat().st_size, 'Primitives': len(mat_order)}
    if not write:
        return report

    dl_core.write_bytes_atomic(mesh_path, mesh_bytes)
    dl_core.write_bytes_atomic(lines_path, lines_bytes)
    new_geom = {}
    for k, v in geom.items():                                                   # <-- Keep the master's key order; the GLB fields where the URLs were
        if k in fields:
            if k == 'Geometry__GlbMeshUrl':
                new_geom.update(fields)
            continue
        new_geom[k] = v
    for k, v in fields.items():
        new_geom.setdefault(k, v)
    doc['DetailAsset__Record__Geometry3d'] = new_geom
    text = dl_core.fs_path(json_path).read_text(encoding='utf-8')
    dl_core.write_bytes_atomic(json_path, splice_geometry_fields(text, doc).encode('utf-8'))
    report['Result'] = 'written'
    return report


GEOM_KEY_LINE = re.compile(r'^        ("Geometry__\w+")\s*: ')


def splice_geometry_fields(text: str, doc: dict) -> str:
    """The asset text with ONLY the Geometry3d object's own key lines changed (minimal git diff).

    The exporter's number spelling (6.0e-06) is not the house writer's (6e-06), so a whole-file rewrite would touch
    thousands of array lines. Here every value that did not change keeps its original text; changed or new values
    are rendered by the house writer; the colon column is re-aligned as the house writer would. Refuses (raises)
    unless the result parses back to exactly `doc`.
    """
    lines = text.split('\n')
    try:
        g0 = lines.index('    "DetailAsset__Record__Geometry3d": {')
        g1 = next(i for i in range(g0 + 1, len(lines)) if lines[i] in ('    }', '    },'))
    except (ValueError, StopIteration):
        raise ValueError('Geometry3d block not in house layout: refusing to rewrite')
    old_geom = json.loads(text)['DetailAsset__Record__Geometry3d']
    starts = [i for i in range(g0 + 1, g1) if GEOM_KEY_LINE.match(lines[i])]
    old_text = {}
    for n, i in enumerate(starts):
        key = json.loads(GEOM_KEY_LINE.match(lines[i]).group(1))
        end = starts[n + 1] if n + 1 < len(starts) else g1
        chunk = lines[i:end]
        chunk[0] = chunk[0][GEOM_KEY_LINE.match(chunk[0]).end():]
        if chunk[-1].endswith(','):
            chunk[-1] = chunk[-1][:-1]
        old_text[key] = chunk
    new_geom = doc['DetailAsset__Record__Geometry3d']
    rendered = {}
    for k, v in new_geom.items():
        if k in old_text and k in old_geom and old_geom[k] == v:
            rendered[k] = old_text[k]
        else:
            rendered[k] = dl_core.format_house_json(v, 8, is_root=False).split('\n')
    aligned = [k for k, v in new_geom.items()
               if not (isinstance(v, dict) and v and not dl_core._is_compact_flat_dict(v))]
    col = max((len(json.dumps(k, ensure_ascii=False)) for k in aligned), default=0)
    body = []
    keys = list(new_geom)
    for n, k in enumerate(keys):
        k_str = json.dumps(k, ensure_ascii=False)
        gap = ' ' * max(1, col - len(k_str) + 1) if k in aligned else ''
        chunk = list(rendered[k])
        chunk[0] = f'        {k_str}{gap}: {chunk[0]}'
        if n < len(keys) - 1:
            chunk[-1] += ','
        body.extend(chunk)
    out = '\n'.join(lines[:g0 + 1] + body + lines[g1:])
    if json.loads(out) != doc:
        raise ValueError('spliced asset does not parse back to the intended record: refusing to write')
    return out

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Command Line
# -----------------------------------------------------------------------------

def _asset_files(lib_root: Path, only: set[str]) -> list[tuple[str, Path]]:
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    out = []
    for it in idx.get('ObjectLibrary__MasterIndex__Items') or []:
        vid = str(it.get('Item__ValeId') or '')
        if it.get('Item__Tier') not in ('product', 'component'):
            continue
        if only and vid not in only:
            continue
        p = lib_root / str(it.get('Item__DataPath') or '')
        if dl_core.fs_path(p).is_file():
            out.append((vid, p))
    return sorted(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description='GLB copies of heavy Object Library parts (JSON stays the master).')
    ap.add_argument('command', choices=('check', 'copy'))
    ap.add_argument('--lib', required=True, help='Object Library root (the folder holding ObjectLibrary__MasterIndex__.json)')
    ap.add_argument('--only', default='', help='Comma-separated ValeIds')
    ap.add_argument('--threshold-kb', type=int, default=250)
    ap.add_argument('--write', action='store_true', help='copy: write the GLBs and the JSON fields (default: plan only)')
    ap.add_argument('--real', action='store_true', help='Allow writing into the real mirror Object Library')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args(argv)

    lib_root = Path(args.lib).resolve()
    if args.command == 'copy' and args.write and lib_root == REAL_LIB.resolve() and not args.real:
        print('REFUSED: that is the real mirror Object Library. Pass --real only once the files are handed to you.')
        return 2
    only = {s.strip() for s in args.only.split(',') if s.strip()}
    rows, bad = [], 0
    for vid, path in _asset_files(lib_root, only):
        state, doc = asset_state(path, lib_root, args.threshold_kb * 1024)
        row = {'ValeId': vid, 'State': state}
        if args.command == 'copy' and state in ('missing', 'stale'):
            row.update(copy_asset(path, lib_root, doc, args.write))
        if args.command == 'check' and state == 'stale':
            bad += 1
        rows.append(row)
    if args.json:
        print(json.dumps({'ok': bad == 0, 'rows': rows}, indent=1))
    else:
        for r in rows:
            if r['State'].startswith('skip'):
                continue
            extra = ''
            if 'MeshBytes' in r:
                extra = f"  json {r['JsonBytes'] / 1e6:.2f} MB -> mesh {r['MeshBytes'] / 1e3:.0f} KB + lines {r['LinesBytes'] / 1e3:.0f} KB  [{r['Result']}]"
            print(f"{r['ValeId']}  {r['State']}{extra}")
        print(f"{len(rows)} assets looked at, {sum(1 for r in rows if not r['State'].startswith('skip'))} heavy, {bad} stale")
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())

# endregion -------------------------------------------------------------------
