#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - OBJECT LIBRARY BUILDER, COLUMNIFIER & INDEXER
# =============================================================================
#
# FILE       : DetailLibrary__BuildUtil__ObjectLibrary__.py
# NAMESPACE  : DetailLibrary
# MODULE     : BuildUtil - Object Library 2.1 Seed, Columnifier & Master Index
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Format JSON in Adam's strict columnified house style, seed the
#              initial Object Library 2.1 schemas, resources, window components,
#              hardware products, and separate Side-Hung (21_1001) and Top-Hung
#              (21_1002) Casement Window Detail Assemblies, and rebuild
#              ObjectLibrary__MasterIndex__.json
# CREATED    : 01-Dec-2026
#
# DESCRIPTION:
# - PC-only build and maintenance utility (60__Dev__WebBuildUtils is excluded
#   from VPS pushes by KindExcludes.web).
# - Also imported by the Detail Library MCP server (96__Dev__McpServer__Python)
#   and the Flask API (on PC) so every JSON written by tools or authoring stays
#   aligned to Adam's house style:
#     * 4-space indentation, UTF-8 without BOM, trailing newline;
#     * root keys hug the colon ("Block__Name": {);
#     * scalar keys and list-opening keys inside an object pad to longest + 1
#       space before ": ";
#     * one blank line between top-level root blocks.
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
from typing import Any


# -----------------------------------------------------------------------------
# REGION | Paths and Constants
# -----------------------------------------------------------------------------

APP_ROOT     = Path(__file__).resolve().parents[1]
LIB_ROOT     = APP_ROOT / '10__ObjectLibrary__ValeStandards'
SCHEMAS_DIR  = LIB_ROOT / '00__Schemas'
RES_DIR      = LIB_ROOT / '01__Resources'
CMP_DIR      = LIB_ROOT / '02__Components'
PRD_DIR      = LIB_ROOT / '03__Products'
ASM_DIR      = LIB_ROOT / '04__Assemblies'
FAM_DIR      = LIB_ROOT / '05__Families'
PRF_DIR      = LIB_ROOT / '06__Profiles'
INDEX_PATH   = LIB_ROOT / 'ObjectLibrary__MasterIndex__.json'
REGISTER_PATH = LIB_ROOT / 'ObjectLibrary__Register__SeriesAndShelves__.json'

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | House-Style Columnified JSON Writer
# -----------------------------------------------------------------------------

def is_inline_scalar_list(val: list) -> bool:
    if len(val) > 12:
        return False
    if not all(isinstance(x, (int, float, str, bool)) or x is None for x in val):
        return False
    rendered = '[' + ', '.join(json.dumps(x, ensure_ascii=False) for x in val) + ']'
    return len(rendered) <= 110


def is_compact_flat_dict(val: dict) -> bool:
    if not val or len(val) > 5:
        return False
    if not all(isinstance(v, (int, float, str, bool)) or v is None for v in val.values()):
        return False
    rendered = '{ ' + ', '.join(f'{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in val.items()) + ' }'
    return len(rendered) <= 120


def format_house_json(data: Any, indent: int = 0, is_root: bool = True) -> str:
    pad = ' ' * indent
    inner_pad = ' ' * (indent + 4)

    if isinstance(data, dict):
        if not data:
            return '{}'
        if not is_root and indent >= 8 and is_compact_flat_dict(data):
            return '{ ' + ', '.join(f'{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in data.items()) + ' }'

        keys = list(data.keys())
        # Root keys hug the colon; nested multi-line dict keys hug the colon; scalars and lists join the column
        aligned_keys = []
        for k in keys:
            v = data[k]
            if is_root:
                continue
            if isinstance(v, dict) and v and not (indent + 4 >= 8 and is_compact_flat_dict(v)):
                continue
            aligned_keys.append(k)

        col_width = max((len(json.dumps(k, ensure_ascii=False)) for k in aligned_keys), default=0)

        lines = ['{']
        for idx, k in enumerate(keys):
            v = data[k]
            k_str = json.dumps(k, ensure_ascii=False)
            comma = ',' if idx < len(keys) - 1 else ''
            v_str = format_house_json(v, indent + 4, is_root=False)

            if k in aligned_keys:
                gap = ' ' * max(1, col_width - len(k_str) + 1)
                line = f'{inner_pad}{k_str}{gap}: {v_str}{comma}'
            else:
                line = f'{inner_pad}{k_str}: {v_str}{comma}'

            lines.append(line)
            if is_root and idx < len(keys) - 1:
                lines.append('')
        lines.append(f'{pad}}}')
        return '\n'.join(lines)

    if isinstance(data, list):
        if not data:
            return '[]'
        if is_inline_scalar_list(data):
            return '[' + ', '.join(json.dumps(x, ensure_ascii=False) for x in data) + ']'
        lines = ['[']
        for idx, item in enumerate(data):
            comma = ',' if idx < len(data) - 1 else ''
            item_str = format_house_json(item, indent + 4, is_root=False)
            lines.append(f'{inner_pad}{item_str}{comma}')
        lines.append(f'{pad}]')
        return '\n'.join(lines)

    if isinstance(data, float):
        if math.isfinite(data) and abs(data - round(data, 4)) < 1e-9:
            rounded = round(data, 4)
            if rounded == int(rounded):
                return f'{int(rounded)}.0'
            return str(rounded)
    return json.dumps(data, ensure_ascii=False)


def fs_path(path: Path | str) -> Path:
    raw = str(path)
    if os.name != 'nt':
        return Path(raw)
    if raw.startswith('\\\\?\\'):
        return Path(raw)
    abs_str = os.path.abspath(raw)
    if len(abs_str) < 230:
        return Path(abs_str)
    if abs_str.startswith('\\\\'):
        return Path('\\\\?\\UNC\\' + abs_str[2:])
    return Path('\\\\?\\' + abs_str)


def strip_long_prefix(path: Path | str) -> Path:
    raw = str(path)
    if os.name == 'nt':
        if raw.startswith('\\\\?\\UNC\\'):
            return Path('\\\\' + raw[8:])
        if raw.startswith('\\\\?\\'):
            return Path(raw[4:])
    return Path(raw)


def walk_matching(root: Path, suffix: str) -> list[Path]:
    if not fs_path(root).is_dir():
        return []
    walk_root = os.path.abspath(str(strip_long_prefix(root)))
    if os.name == 'nt' and not walk_root.startswith('\\\\?\\'):
        walk_root = ('\\\\?\\UNC\\' + walk_root[2:]) if walk_root.startswith('\\\\') else ('\\\\?\\' + walk_root)
    hits: list[Path] = []
    for dirpath, _dirnames, filenames in os.walk(walk_root):
        for fn in filenames:
            if fn.endswith(suffix):
                hits.append(strip_long_prefix(os.path.join(dirpath, fn)))
    return sorted(hits)


def list_dir_matching(dir_path: Path, exts: tuple[str, ...]) -> list[Path]:
    fp = fs_path(dir_path)
    if not fp.is_dir():
        return []
    base = strip_long_prefix(dir_path)
    lowered = tuple(e.lower() for e in exts)
    hits: list[Path] = []
    for entry in os.listdir(str(fp)):
        if entry.lower().endswith(lowered):
            cand = base / entry
            if fs_path(cand).is_file():
                hits.append(cand)
    return sorted(hits)


def write_house_json(path: Path, doc: dict) -> None:
    fp = fs_path(path)
    fp.parent.mkdir(parents=True, exist_ok=True)
    text = format_house_json(doc, indent=0, is_root=True) + '\n'
    json.loads(text)                                                            # <-- Always prove valid JSON before touching disk
    fp.write_text(text, encoding='utf-8', newline='\n')

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Parametric Box / Rebated Profile Geometry Helper (SketchUp mm, Z-up)
# -----------------------------------------------------------------------------

def make_box_geometry_su_mm(
    x0: float, y0: float, z0: float,
    dx: float, dy: float, dz: float,
    face_mat: str,
    edge_mat: str = 'MTE102__LineColour__SoftBlack__L20',
    edge_hex: str = '#333333'
) -> tuple[dict, dict]:
    """Build clean 24-vertex normal-split Mesh3D + 12-edge + 3-view 2D projection in SketchUp mm (+Z up)."""
    x1, y1, z1 = round(x0 + dx, 2), round(y0 + dy, 2), round(z0 + dz, 2)

    quads = [
        # Front (-Y facing exterior, normal [0, -1, 0])
        ([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0.0, -1.0, 0.0]),
        # Back (+Y facing interior, normal [0, 1, 0])
        ([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0.0, 1.0, 0.0]),
        # Left (-X, normal [-1, 0, 0])
        ([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1.0, 0.0, 0.0]),
        # Right (+X, normal [1, 0, 0])
        ([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1.0, 0.0, 0.0]),
        # Top (+Z, normal [0, 0, 1])
        ([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0.0, 0.0, 1.0]),
        # Bottom (-Z, normal [0, 0, -1])
        ([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], [0.0, 0.0, -1.0]),
    ]

    vertices: list[list[float]] = []
    normals: list[list[float]] = []
    uvs: list[list[float]] = []
    faces: list[dict] = []

    for pts, nrm in quads:
        base = len(vertices)
        for p in pts:
            vertices.append([round(p[0], 2), round(p[1], 2), round(p[2], 2)])
            normals.append(nrm)
        # World-metre planar UVs so procedural grain tiles consistently across lengths
        span_u = max(0.01, math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 1000.0)
        span_v = max(0.01, math.hypot(pts[3][0] - pts[0][0], pts[3][2] - pts[0][2] if abs(nrm[2]) < 0.5 else pts[3][1] - pts[0][1]) / 1000.0)
        uvs.extend([[0.0, 0.0], [round(span_u, 4), 0.0], [round(span_u, 4), round(span_v, 4)], [0.0, round(span_v, 4)]])
        faces.append({
            'Face__Indices'  : [base, base + 1, base + 2, base, base + 2, base + 3],
            'Face__Material' : face_mat,
            'Face__IsHidden' : False
        })

    corners = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ]
    edge_pairs = [
        (0, 1), (1, 2), (2, 3), (3, 0),
        (4, 5), (5, 6), (6, 7), (7, 4),
        (0, 4), (1, 5), (2, 6), (3, 7)
    ]
    edges = []
    for a, b in edge_pairs:
        edges.append({
            'Edge__StartMm'     : corners[a],
            'Edge__EndMm'       : corners[b],
            'Edge__Material'    : edge_mat,
            'Edge__ColourHex'   : edge_hex,
            'Edge__IsSoft'      : False,
            'Edge__IsSmooth'    : False,
            'Edge__IsHidden'    : False,
            'Edge__IsDisplayed' : True
        })

    views_2d = {
        'Views2d__FrontElevation': {
            'View__Label'       : 'Front Elevation',
            'View__AxesNote'    : 'Screen X = +X, Screen Y = +Z',
            'View__BoundsMinMm' : [x0, z0],
            'View__BoundsMaxMm' : [x1, z1],
            'View__SegmentsMm'  : [
                [[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]
            ],
            'View__ArcsMm'      : []
        },
        'Views2d__RightElevation': {
            'View__Label'       : 'Right Elevation',
            'View__AxesNote'    : 'Screen X = +Y, Screen Y = +Z',
            'View__BoundsMinMm' : [y0, z0],
            'View__BoundsMaxMm' : [y1, z1],
            'View__SegmentsMm'  : [
                [[y0, z0], [y1, z0]], [[y1, z0], [y1, z1]], [[y1, z1], [y0, z1]], [[y0, z1], [y0, z0]]
            ],
            'View__ArcsMm'      : []
        },
        'Views2d__TopPlan': {
            'View__Label'       : 'Top Plan',
            'View__AxesNote'    : 'Screen X = +X, Screen Y = +Y',
            'View__BoundsMinMm' : [x0, y0],
            'View__BoundsMaxMm' : [x1, y1],
            'View__SegmentsMm'  : [
                [[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]
            ],
            'View__ArcsMm'      : []
        }
    }

    geom_3d = {
        'Geometry__Mode'        : 'InlineMesh3d',
        'Geometry__GlbMeshUrl'  : None,
        'Geometry__GlbLinesUrl' : None,
        'Geometry__VerticesMm'  : vertices,
        'Geometry__Normals'     : normals,
        'Geometry__Uvs'         : uvs,
        'Geometry__Faces'       : faces,
        'Geometry__Edges'       : edges
    }
    return geom_3d, views_2d


def merge_multi_box_geometry(boxes: list[dict]) -> tuple[dict, dict, list[float], list[float]]:
    """Combine multiple sub-boxes (for rebated stiles, moulded cills, multi-knuckle hinges) into one unified asset."""
    all_verts: list[list[float]] = []
    all_norms: list[list[float]] = []
    all_uvs: list[list[float]] = []
    all_faces: list[dict] = []
    all_edges: list[dict] = []

    front_segs, right_segs, top_segs = [], [], []
    min_pt = [1e9, 1e9, 1e9]
    max_pt = [-1e9, -1e9, -1e9]

    for b in boxes:
        g3, v2 = make_box_geometry_su_mm(
            b['x'], b['y'], b['z'], b['dx'], b['dy'], b['dz'],
            b['mat'], b.get('edge_mat', 'MTE102__LineColour__SoftBlack__L20'), b.get('edge_hex', '#333333')
        )
        offset = len(all_verts)
        all_verts.extend(g3['Geometry__VerticesMm'])
        all_norms.extend(g3['Geometry__Normals'])
        all_uvs.extend(g3['Geometry__Uvs'])
        for f in g3['Geometry__Faces']:
            all_faces.append({
                'Face__Indices'  : [idx + offset for idx in f['Face__Indices']],
                'Face__Material' : f['Face__Material'],
                'Face__IsHidden' : False
            })
        all_edges.extend(g3['Geometry__Edges'])
        front_segs.extend(v2['Views2d__FrontElevation']['View__SegmentsMm'])
        right_segs.extend(v2['Views2d__RightElevation']['View__SegmentsMm'])
        top_segs.extend(v2['Views2d__TopPlan']['View__SegmentsMm'])

        min_pt = [min(min_pt[0], b['x']), min(min_pt[1], b['y']), min(min_pt[2], b['z'])]
        max_pt = [max(max_pt[0], b['x'] + b['dx']), max(max_pt[1], b['y'] + b['dy']), max(max_pt[2], b['z'] + b['dz'])]

    views_2d = {
        'Views2d__FrontElevation': {
            'View__Label'       : 'Front Elevation',
            'View__AxesNote'    : 'Screen X = +X, Screen Y = +Z',
            'View__BoundsMinMm' : [round(min_pt[0], 2), round(min_pt[2], 2)],
            'View__BoundsMaxMm' : [round(max_pt[0], 2), round(max_pt[2], 2)],
            'View__SegmentsMm'  : front_segs,
            'View__ArcsMm'      : []
        },
        'Views2d__RightElevation': {
            'View__Label'       : 'Right Elevation',
            'View__AxesNote'    : 'Screen X = +Y, Screen Y = +Z',
            'View__BoundsMinMm' : [round(min_pt[1], 2), round(min_pt[2], 2)],
            'View__BoundsMaxMm' : [round(max_pt[1], 2), round(max_pt[2], 2)],
            'View__SegmentsMm'  : right_segs,
            'View__ArcsMm'      : []
        },
        'Views2d__TopPlan': {
            'View__Label'       : 'Top Plan',
            'View__AxesNote'    : 'Screen X = +X, Screen Y = +Y',
            'View__BoundsMinMm' : [round(min_pt[0], 2), round(min_pt[1], 2)],
            'View__BoundsMaxMm' : [round(max_pt[0], 2), round(max_pt[1], 2)],
            'View__SegmentsMm'  : top_segs,
            'View__ArcsMm'      : []
        }
    }

    geom_3d = {
        'Geometry__Mode'        : 'InlineMesh3d',
        'Geometry__GlbMeshUrl'  : None,
        'Geometry__GlbLinesUrl' : None,
        'Geometry__VerticesMm'  : all_verts,
        'Geometry__Normals'     : all_norms,
        'Geometry__Uvs'         : all_uvs,
        'Geometry__Faces'       : all_faces,
        'Geometry__Edges'       : all_edges
    }
    return geom_3d, views_2d, [round(v, 2) for v in min_pt], [round(v, 2) for v in max_pt]

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Seed Schemas, Register, Resources, Components, Products & Assemblies
# -----------------------------------------------------------------------------

def seed_schemas_and_register() -> None:
    write_house_json(REGISTER_PATH, {
        'ObjectLibrary__Register__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__Register__SeriesAndShelves__.json',
            'Meta__Description' : 'Canonical shelves, collection families, and Vale__Id series bands for ValeVision Detail Library (aligned with Object Library 2.1).',
            'Meta__Version'     : '0.0.1',
            'Meta__Created'     : '01-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture'
        },
        'ObjectLibrary__Register__Governance': {
            'Governance__States'        : ['Draft', 'Under Review', 'Approved Standard', 'Superseded'],
            'Governance__PublicStates'  : ['Approved Standard'],
            'Governance__StaffReadMin'  : 'Affiliate',
            'Governance__AuthorMin'     : 'Management'
        },
        'ObjectLibrary__Register__Shelves': [
            {'Shelf__Key': 'Columns',  'Shelf__Label': 'Columns & Entablatures', 'Shelf__ColourHex': '#d5e4f3', 'Shelf__Collections': ['Columns', 'Internal Columns', 'Pilasters', 'Entablatures']},
            {'Shelf__Key': 'Interior', 'Shelf__Label': 'Framework & Interior',   'Shelf__ColourHex': '#e6e1f2', 'Shelf__Collections': ['Framework', 'Misc Internal Joinery', 'Tie Bars and Lighting']},
            {'Shelf__Key': 'Openings', 'Shelf__Label': 'Doors, Windows & Gear',  'Shelf__ColourHex': '#f6edd9', 'Shelf__Collections': ['Doors and Windows', 'Ironmongery']},
            {'Shelf__Key': 'Roof',     'Shelf__Label': 'Roof, Lanterns & Eaves', 'Shelf__ColourHex': '#dcecde', 'Shelf__Collections': ['Roof Lantern', 'Roof Finials', 'Roof Crestings', 'Eaves and Gutters', 'Rainwater Goods']}
        ],
        'ObjectLibrary__Register__SeriesBands': [
            {'Band__Prefix': '10', 'Band__Tier': 'assembly',  'Band__Folder': '10_1000__ColumnAssemblies',     'Band__Description': 'Classical, Belton, Hardwick, Cragside, Stop Chamfer and Gothic column assemblies'},
            {'Band__Prefix': '11', 'Band__Tier': 'component', 'Band__Folder': '11_1000__ColumnParts',          'Band__Description': 'Column bases, shafts and capitals'},
            {'Band__Prefix': '14', 'Band__Tier': 'assembly',  'Band__Folder': '14_1000__EntablatureDetails',   'Band__Description': 'Architrave, frieze, cornice and gutter eaves details'},
            {'Band__Prefix': '20', 'Band__Tier': 'component', 'Band__Folder': '20_1000__WindowComponents',     'Band__Description': 'Window outer frame heads, cills, jambs, stiles, rails, glazing beads, gaskets and glass units'},
            {'Band__Prefix': '21', 'Band__Tier': 'assembly',  'Band__Folder': '21_1000__WindowArrangements',   'Band__Description': 'Approved window casement, sash and fixed-light construction detail maquettes'},
            {'Band__Prefix': '22', 'Band__Tier': 'family',    'Band__Folder': '22_1000__WindowFamilies',       'Band__Description': 'Complete window system families grouping related window assemblies'},
            {'Band__Prefix': '30', 'Band__Tier': 'product',   'Band__Folder': '30_1000__IronmongeryHardware',  'Band__Description': 'Butt hinges, top-hung stays, casement fasteners, handles, locks and shoot bolts'},
            {'Band__Prefix': '45', 'Band__Tier': 'component', 'Band__Folder': '45_2000__LanternGlazeBars',     'Band__Description': 'Lantern Designer glaze bars and extrusions'},
            {'Band__Prefix': '50', 'Band__Tier': 'product',   'Band__Folder': '50_1000__RoofFinialsCrestings', 'Band__Description': 'Cast and timber finials and ridge crestings'}
        ]
    })

    write_house_json(SCHEMAS_DIR / 'ObjectLibrary__Schema__UnifiedAsset__0.0.1__.json', {
        'DetailSchema__UnifiedAsset__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__Schema__UnifiedAsset__0.0.1__.json',
            'Meta__Description' : 'Schema contract for Component and Product unified JSON records exported from SketchUp Component Editor Tools or authored via MCP.',
            'Meta__Version'     : '0.0.1',
            'Meta__Created'     : '01-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture'
        },
        'DetailSchema__UnifiedAsset__RequiredBlocks': [
            'DetailAsset__Record__Meta',
            'DetailAsset__Record__Identity',
            'DetailAsset__Record__Specification',
            'DetailAsset__Record__OriginAndBounds',
            'DetailAsset__Record__Views2d',
            'DetailAsset__Record__Geometry3d',
            'DetailAsset__Record__SourceFiles'
        ]
    })

    write_house_json(SCHEMAS_DIR / 'ObjectLibrary__Schema__AssemblyDetail__0.0.1__.json', {
        'DetailSchema__AssemblyDetail__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__Schema__AssemblyDetail__0.0.1__.json',
            'Meta__Description' : 'Schema contract for Assembly Detail Maquettes (nested nodes, multi-axis kinematics, exploded view vectors, 3D callouts, and saved camera scenes).',
            'Meta__Version'     : '0.0.1',
            'Meta__Created'     : '01-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture'
        },
        'DetailSchema__AssemblyDetail__RequiredBlocks': [
            'DetailAssembly__Record__Meta',
            'DetailAssembly__Record__Identity',
            'DetailAssembly__Record__Nodes',
            'DetailAssembly__Record__Kinematics',
            'DetailAssembly__Record__Callouts',
            'DetailAssembly__Record__Scenes'
        ]
    })


def seed_resources() -> None:
    resources = [
        {
            'Resource__Id'       : 'RES-MAT-ACCOYA',
            'Resource__Group'    : 'Materials',
            'Resource__Name'     : 'Accoya Acetylated Joinery Timber',
            'Resource__Summary'  : 'Class 1 durable modified timber used across external Vale window frames, stiles, rails, and mouldings.',
            'Resource__MatCode'  : 'MAT542__Timber__Accoya',
            'Resource__SwatchHex': '#d6c09e',
            'Resource__Data'     : {'DensityKgM3': 510, 'DurabilityClass': 'EN 350 Class 1', 'MoistureMovement': 'Ultra-low'}
        },
        {
            'Resource__Id'       : 'RES-MAT-OAK',
            'Resource__Group'    : 'Materials',
            'Resource__Name'     : 'European Seasoned Hardwood Oak',
            'Resource__Summary'  : 'Weathered hardwood cill and threshold timber with natural tannin durability.',
            'Resource__MatCode'  : 'MAT543__Timber__EuropeanOak',
            'Resource__SwatchHex': '#ba9a72',
            'Resource__Data'     : {'DensityKgM3': 690, 'Application': 'Window cills and door thresholds'}
        },
        {
            'Resource__Id'       : 'RES-MAT-SAPELE',
            'Resource__Group'    : 'Materials',
            'Resource__Name'     : 'Sapele Structural Hardwood',
            'Resource__Summary'  : 'Select kiln-dried Sapele for structural lantern beams, internal joinery, and mouldings.',
            'Resource__MatCode'  : 'MAT541__Timber__Sapele',
            'Resource__SwatchHex': '#966246',
            'Resource__Data'     : {'DensityKgM3': 640, 'Application': 'Ring beams, hip/ridge rafters, internal trims'}
        },
        {
            'Resource__Id'       : 'RES-PRF-OVOLO-REBATE',
            'Resource__Group'    : 'Profiles',
            'Resource__Name'     : 'Vale Classical Ovolo & Rebate Moulding',
            'Resource__Summary'  : 'Internal sightline ovolo mould with 18mm glazing rebate and weather-seal groove.',
            'Resource__MatCode'  : None,
            'Resource__SwatchHex': '#172b3a',
            'Resource__Data'     : {'RebateDepthMm': 18, 'SightlineMouldMm': 14, 'CutterRef': 'VGH-CUT-OV14'}
        },
        {
            'Resource__Id'       : 'RES-FIN-VALE-WHITE',
            'Resource__Group'    : 'Paint Finishes',
            'Resource__Name'     : 'Vale White (Paint Card no.01)',
            'Resource__Summary'  : 'Three-coat factory spray micropore satin joinery finish in Vale White.',
            'Resource__MatCode'  : 'MAT310__Paint__ValeCard__ValeWhite',
            'Resource__SwatchHex': '#f4f2ec',
            'Resource__Data'     : {'PaintSystem': '3-coat waterborne micropore', 'SheenPercent': 30}
        },
        {
            'Resource__Id'       : 'RES-FIN-LICHEN',
            'Resource__Group'    : 'Paint Finishes',
            'Resource__Name'     : 'Vale Lichen Heritage Green',
            'Resource__Summary'  : 'Three-coat factory spray micropore satin joinery finish in Vale Lichen.',
            'Resource__MatCode'  : 'MAT311__Paint__ValeCard__Lichen',
            'Resource__SwatchHex': '#b8bcae',
            'Resource__Data'     : {'PaintSystem': '3-coat waterborne micropore', 'SheenPercent': 30}
        },
        {
            'Resource__Id'       : 'RES-FIN-BRASS-UNLACQUERED',
            'Resource__Group'    : 'Finishes',
            'Resource__Name'     : 'Solid Unlacquered Brass',
            'Resource__Summary'  : 'ValeSpec architectural brass finish for butt hinges, casement fasteners, and stays.',
            'Resource__MatCode'  : 'MAT612__Metal__Ironmongery__Brass',
            'Resource__SwatchHex': '#c0ae8a',
            'Resource__Data'     : {'Source': 'ValeSpec Hardware Library', 'Code': 'MAT612'}
        },
        {
            'Resource__Id'       : 'RES-SPC-DGU-24MM',
            'Resource__Group'    : 'Specifications',
            'Resource__Name'     : '24mm Argon Low-E Toughened Double Glazing Unit (4-16-4)',
            'Resource__Summary'  : '4mm toughened outer, 16mm warm-edge argon cavity, 4mm soft-coat Low-E toughened inner.',
            'Resource__MatCode'  : 'MAT101__Glass__ClearDefault',
            'Resource__SwatchHex': '#cadbe7',
            'Resource__Data'     : {'OverallThicknessMm': 24, 'CentrePaneUValue': 1.1, 'SpacerColour': 'Warm-edge black'}
        },
        {
            'Resource__Id'       : 'RES-SPC-EPDM-SEAL',
            'Resource__Group'    : 'Specifications',
            'Resource__Name'     : 'Flipper EPDM Perimeter Weather Seal',
            'Resource__Summary'  : 'Continuous acoustic and draught perimeter compression gasket seated in frame rebate groove.',
            'Resource__MatCode'  : 'MAT180__Seal__EpdmGasket__Black',
            'Resource__SwatchHex': '#222426',
            'Resource__Data'     : {'CompressionRangeMm': '2.0 to 4.5', 'ShoreHardness': '60A'}
        }
    ]

    write_house_json(RES_DIR / 'ObjectLibrary__Resources__CoreCatalogue__.json', {
        'ObjectLibrary__Resources__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__Resources__CoreCatalogue__.json',
            'Meta__Description' : 'Shared reusable Resource definitions (Materials, Profiles, Paint Finishes, Hardware Finishes, and Specifications).',
            'Meta__Version'     : '0.0.1',
            'Meta__Created'     : '01-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture'
        },
        'ObjectLibrary__Resources__Items': resources
    })


def write_unified_asset(
    folder_root: Path,
    series_folder: str,
    vale_id: str,
    slug: str,
    tier: str,
    name: str,
    collection: str,
    range_name: str,
    summary: str,
    res_ids: list[str],
    face_mat: str,
    edge_mat: str,
    boxes: list[dict],
    extra_spec: dict | None = None
) -> Path:
    geom_3d, views_2d, b_min, b_max = merge_multi_box_geometry(boxes)
    item_dir = folder_root / series_folder / f'{vale_id}__{slug}'
    (item_dir / 'Content__Thumbnails').mkdir(parents=True, exist_ok=True)
    (item_dir / 'ServerData__SourceCadFiles').mkdir(parents=True, exist_ok=True)

    kind_word = 'ComponentData' if tier == 'component' else 'ProductData'
    file_name = f'{vale_id}__{slug}__{kind_word}__.json'
    size_w = round(b_max[0] - b_min[0], 2)
    size_d = round(b_max[1] - b_min[1], 2)
    size_h = round(b_max[2] - b_min[2], 2)

    spec_block = {
        'Spec__Summary'        : summary,
        'Spec__GeometryNote'   : 'Representative clean joinery geometry seeded for platform verification; exact SketchUp workshop section replaces in Wave 6.',
        'Spec__ResourceIds'    : res_ids,
        'Spec__DefaultFaceMat' : face_mat,
        'Spec__DefaultEdgeMat' : edge_mat,
        'Spec__WidthMm'        : size_w,
        'Spec__DepthMm'        : size_d,
        'Spec__HeightMm'       : size_h
    }
    if extra_spec:
        spec_block.update(extra_spec)

    doc = {
        'DetailAsset__Record__Meta': {
            'Meta__FileName'      : file_name,
            'Meta__SchemaVersion' : 1,
            'Meta__Version'       : '0.0.1',
            'Meta__Created'       : '01-Dec-2026',
            'Meta__Author'        : 'Adam Noble - Noble Architecture'
        },
        'DetailAsset__Record__Identity': {
            'Identity__ValeId'       : vale_id,
            'Identity__Tier'         : tier,
            'Identity__Name'         : name,
            'Identity__Slug'         : slug,
            'Identity__Shelf'        : 'Openings',
            'Identity__Collection'   : collection,
            'Identity__Range'        : range_name,
            'Identity__Status'       : 'Approved Standard',
            'Identity__ApprovedBy'   : 'USR00000001',
            'Identity__ApprovedOn'   : '01-Dec-2026',
            'Identity__ThumbnailUrl' : None
        },
        'DetailAsset__Record__Specification': spec_block,
        'DetailAsset__Record__OriginAndBounds': {
            'Origin__MarkerName' : '00__OriginPoint',
            'Origin__Frame'      : 'SketchUpMm_ZUp',
            'Bounds__MinMm'      : b_min,
            'Bounds__MaxMm'      : b_max
        },
        'DetailAsset__Record__Views2d': views_2d,
        'DetailAsset__Record__Geometry3d': geom_3d,
        'DetailAsset__Record__SourceFiles': {
            'Source__FolderNote'   : 'ServerData__SourceCadFiles is 404-shielded from direct public URLs and Client Share Links; downloadable by signed-in Employees via API X-Accel-Redirect.',
            'Source__SketchUpFile' : f'ServerData__SourceCadFiles/{vale_id}__{slug}__.skp',
            'Source__Cad2dFile'    : f'ServerData__SourceCadFiles/{vale_id}__{slug}__.dxf'
        }
    }

    out_path = item_dir / file_name
    write_house_json(out_path, doc)
    return out_path


def seed_window_components_and_products() -> None:
    # Outer window overall size: Width 900 mm (X: 0..900), Frame Depth 95 mm (Y: 0..95), Height 1200 mm (Z: 0..1200)
    paint_mat = 'MAT310__Paint__ValeCard__ValeWhite'
    oak_mat   = 'MAT543__Timber__EuropeanOak'
    glass_mat = 'MAT101__Glass__ClearDefault'
    seal_mat  = 'MAT180__Seal__EpdmGasket__Black'
    brass_mat = 'MAT612__Metal__Ironmongery__Brass'
    frame_edg = 'MTE102__LineColour__SoftBlack__L20'
    sash_edg  = 'MTE103__LineColour__DarkGrey__L40'

    # 20_1001: Rebated Outer Window Head Section (900 x 95 x 70 mm, with 18mm front casement rebate)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1001', 'WindowFrame__HeadSection', 'component',
        'Outer Window Frame Head Section', 'Doors and Windows', 'Casement Window Details',
        'Rebated 95x70mm Accoya window head section with internal upstand check rebate and drip mould.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE'],
        paint_mat, frame_edg,
        [
            {'x': 0, 'y': 0,  'z': 18, 'dx': 900, 'dy': 95, 'dz': 52, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 58, 'z': 0,  'dx': 900, 'dy': 37, 'dz': 18, 'mat': paint_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__Parameters': ['Length'], 'Spec__SectionProfileMm': '95 x 70'}
    )

    # 20_1002: Weathered Hardwood Oak Cill with Drip Nosing (980 x 145 x 72 mm; X -40..940 so 40mm horns each side, projecting -50mm forward)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1002', 'WindowFrame__HardwoodOakCill', 'component',
        'Weathered European Oak Window Cill', 'Doors and Windows', 'Casement Window Details',
        '145x72mm European Oak weathered cill section with 40mm stooling horns, anti-capillary throating, and internal upstand.',
        ['RES-MAT-OAK', 'RES-PRF-OVOLO-REBATE'],
        oak_mat, frame_edg,
        [
            {'x': 0, 'y': 0,  'z': 0,  'dx': 980, 'dy': 145, 'dz': 48, 'mat': oak_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 50, 'z': 48, 'dx': 980, 'dy': 95,  'dz': 12, 'mat': oak_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 108,'z': 60, 'dx': 980, 'dy': 37,  'dz': 12, 'mat': oak_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__Parameters': ['Length', 'HornProjectionMm'], 'Spec__SectionProfileMm': '145 x 72'}
    )

    # 20_1003: Rebated Outer Window Jamb Section (70 x 95 x 1070 mm)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1003', 'WindowFrame__JambSection', 'component',
        'Outer Window Frame Rebated Jamb', 'Doors and Windows', 'Casement Window Details',
        'Rebated 70x95mm Accoya outer window jamb housing the perimeter EPDM seal and hinge knuckle recess.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE'],
        paint_mat, frame_edg,
        [
            {'x': 0,  'y': 0,  'z': 0, 'dx': 52, 'dy': 95, 'dz': 1070, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': 52, 'y': 58, 'z': 0, 'dx': 18, 'dy': 37, 'dz': 1070, 'mat': paint_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__Parameters': ['Height'], 'Spec__SectionProfileMm': '70 x 95'}
    )

    # 20_1004: Casement Leaf Vertical Stile (68 x 56 x 1096 mm; sash outer span X: 55..845 = 790w, Z: 63..1159 = 1096h)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1004', 'CasementLeaf__VerticalStile', 'component',
        'Flush Casement Vertical Stile', 'Doors and Windows', 'Casement Window Details',
        '68x56mm mortised Accoya casement stile with classical internal ovolo sightline and 24mm DGU glazing rebate.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE'],
        paint_mat, sash_edg,
        [
            {'x': 0,  'y': 0,  'z': 0, 'dx': 52, 'dy': 56, 'dz': 1096, 'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'},
            {'x': 52, 'y': 0,  'z': 0, 'dx': 16, 'dy': 16, 'dz': 1096, 'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'}
        ],
        {'Spec__Parameters': ['Height'], 'Spec__SectionProfileMm': '68 x 56'}
    )

    # 20_1005: Casement Leaf Horizontal Rail (686 x 56 x 68 mm; tenoned between stiles)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1005', 'CasementLeaf__HorizontalRail', 'component',
        'Flush Casement Horizontal Rail', 'Doors and Windows', 'Casement Window Details',
        '68x56mm tenoned Accoya casement rail forming top and bottom members of the opening leaf.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE'],
        paint_mat, sash_edg,
        [
            {'x': 0, 'y': 0, 'z': 0, 'dx': 686, 'dy': 56, 'dz': 68, 'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'}
        ],
        {'Spec__Parameters': ['Width'], 'Spec__SectionProfileMm': '68 x 56'}
    )

    # 20_1006: Internal Glazing Bead Frame (686 x 16 x 992 mm perimeter bead)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1006', 'CasementLeaf__GlazingBeadPerimeter', 'component',
        'Mitred Ovolo Glazing Bead Perimeter', 'Doors and Windows', 'Casement Window Details',
        '16x16mm pinned Accoya internal glazing bead set retaining the 24mm sealed double-glazing unit.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE'],
        paint_mat, sash_edg,
        [
            {'x': 0,   'y': 0, 'z': 0,   'dx': 686, 'dy': 14, 'dz': 16,  'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'},
            {'x': 0,   'y': 0, 'z': 976, 'dx': 686, 'dy': 14, 'dz': 16,  'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'},
            {'x': 0,   'y': 0, 'z': 16,  'dx': 16,  'dy': 14, 'dz': 960, 'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'},
            {'x': 670, 'y': 0, 'z': 16,  'dx': 16,  'dy': 14, 'dz': 960, 'mat': paint_mat, 'edge_mat': sash_edg, 'edge_hex': '#666666'}
        ],
        {'Spec__Parameters': ['Width', 'Height'], 'Spec__SectionProfileMm': '16 x 14'}
    )

    # 20_1007: 24mm Double Glazed Unit (682 x 24 x 988 mm, RU/Window DGU)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1007', 'GlazingUnit__24mmDoubleGlazedPane', 'component',
        '24mm Low-E Argon Double Glazed Unit', 'Doors and Windows', 'Casement Window Details',
        '4-16-4 toughened Low-E argon-filled sealed unit with warm-edge black perimeter spacer bar.',
        ['RES-SPC-DGU-24MM'],
        glass_mat, sash_edg,
        [
            # Perimeter warm-edge spacer
            {'x': 0,   'y': 4, 'z': 0,   'dx': 682, 'dy': 16, 'dz': 10,  'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#444444'},
            {'x': 0,   'y': 4, 'z': 978, 'dx': 682, 'dy': 16, 'dz': 10,  'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#444444'},
            {'x': 0,   'y': 4, 'z': 10,  'dx': 10,  'dy': 16, 'dz': 968, 'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#444444'},
            {'x': 672, 'y': 4, 'z': 10,  'dx': 10,  'dy': 16, 'dz': 968, 'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#444444'},
            # Outer & Inner 4mm glass panes
            {'x': 0,   'y': 0,  'z': 0,  'dx': 682, 'dy': 4,  'dz': 988, 'mat': glass_mat, 'edge_mat': sash_edg, 'edge_hex': '#8899aa'},
            {'x': 0,   'y': 20, 'z': 0,  'dx': 682, 'dy': 4,  'dz': 988, 'mat': glass_mat, 'edge_mat': sash_edg, 'edge_hex': '#8899aa'}
        ],
        {'Spec__Parameters': ['Width', 'Height'], 'Spec__ThicknessMm': 24}
    )

    # 20_1008: Perimeter EPDM Compression Weather Seal
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1008', 'WeatherSeal__EpdmPerimeterGasket', 'component',
        'Perimeter EPDM Compression Gasket', 'Doors and Windows', 'Casement Window Details',
        'Continuous black EPDM acoustic and weather seal seated in the outer frame check rebate.',
        ['RES-SPC-EPDM-SEAL'],
        seal_mat, sash_edg,
        [
            {'x': 0,   'y': 0, 'z': 0,    'dx': 796, 'dy': 6, 'dz': 8,    'mat': seal_mat, 'edge_mat': sash_edg},
            {'x': 0,   'y': 0, 'z': 1094, 'dx': 796, 'dy': 6, 'dz': 8,    'mat': seal_mat, 'edge_mat': sash_edg},
            {'x': 0,   'y': 0, 'z': 8,    'dx': 8,   'dy': 6, 'dz': 1086, 'mat': seal_mat, 'edge_mat': sash_edg},
            {'x': 788, 'y': 0, 'z': 8,    'dx': 8,   'dy': 6, 'dz': 1086, 'mat': seal_mat, 'edge_mat': sash_edg}
        ],
        {'Spec__Parameters': ['PerimeterLengthMm']}
    )

    # 20_1009: Parametric Vertical Ovolo Astragal Glaze Bar + Duplex Spacer (Unit 1000mm Z, 22mm X centred -11..+11, 56mm Y)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1009', 'CasementLeaf__OvoloGlazeBar__Vertical', 'component',
        'Vertical Ovolo Astragal Glaze Bar & Duplex Spacer', 'Doors and Windows', 'Casement Window Details',
        '22mm Accoya double-sided ovolo/putty astragal vertical glaze bar with 18mm internal warm-edge duplex DGU spacer.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE', 'RES-SPC-EPDM-SEAL'],
        paint_mat, frame_edg,
        [
            # Exterior chamfered putty astragal nib + shoulder (Y: 0..16)
            {'x': -7,  'y': 0,  'z': 0, 'dx': 14, 'dy': 6,  'dz': 1000, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': -11, 'y': 6,  'z': 0, 'dx': 22, 'dy': 10, 'dz': 1000, 'mat': paint_mat, 'edge_mat': frame_edg},
            # Internal DGU warm-edge duplex spacer bar (Y: 16..40)
            {'x': -8,  'y': 16, 'z': 0, 'dx': 16, 'dy': 24, 'dz': 1000, 'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#333333'},
            # Interior stepped ovolo mould + nib (Y: 40..56)
            {'x': -11, 'y': 40, 'z': 0, 'dx': 22, 'dy': 10, 'dz': 1000, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': -6,  'y': 50, 'z': 0, 'dx': 12, 'dy': 6,  'dz': 1000, 'mat': paint_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__Parameters': ['BarWidthMm', 'ClearLengthMm'], 'Spec__SectionProfileMm': '22 x 56'}
    )

    # 20_1010: Parametric Horizontal Ovolo Astragal Glaze Bar + Duplex Spacer (Unit 1000mm X, 56mm Y, 22mm Z centred -11..+11)
    write_unified_asset(
        CMP_DIR, '20_1000__WindowComponents', '20_1010', 'CasementLeaf__OvoloGlazeBar__Horizontal', 'component',
        'Horizontal Ovolo Astragal Transom Bar & Duplex Spacer', 'Doors and Windows', 'Casement Window Details',
        '22mm Accoya double-sided ovolo/putty astragal horizontal glaze bar with 18mm internal warm-edge duplex DGU spacer.',
        ['RES-MAT-ACCOYA', 'RES-PRF-OVOLO-REBATE', 'RES-FIN-VALE-WHITE', 'RES-SPC-EPDM-SEAL'],
        paint_mat, frame_edg,
        [
            {'x': 0, 'y': 0,  'z': -7,  'dx': 1000, 'dy': 6,  'dz': 14, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 6,  'z': -11, 'dx': 1000, 'dy': 10, 'dz': 22, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 16, 'z': -8,  'dx': 1000, 'dy': 24, 'dz': 16, 'mat': seal_mat,  'edge_mat': sash_edg, 'edge_hex': '#333333'},
            {'x': 0, 'y': 40, 'z': -11, 'dx': 1000, 'dy': 10, 'dz': 22, 'mat': paint_mat, 'edge_mat': frame_edg},
            {'x': 0, 'y': 50, 'z': -6,  'dx': 1000, 'dy': 6,  'dz': 12, 'mat': paint_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__Parameters': ['BarWidthMm', 'ClearLengthMm'], 'Spec__SectionProfileMm': '22 x 56'}
    )

    # 30_1001: Product - 100mm Solid Brass Butt Hinge (Frame Leaf + Knuckle Barrel, Side-Hung)
    write_unified_asset(
        PRD_DIR, '30_1000__IronmongeryHardware', '30_1001', 'Hinge__100mmBrassButtHinge__Vertical', 'product',
        '100mm Solid Brass Washer-Knuckle Butt Hinge (Vertical)', 'Ironmongery', 'Hinges',
        'Heavy-duty 100x75x4mm solid brass washered butt hinge with projecting external knuckle pin for side-hung casements.',
        ['RES-FIN-BRASS-UNLACQUERED'],
        brass_mat, frame_edg,
        [
            # Knuckle barrel projecting at exterior face (centered around X=0..12, Y=-10..2, Z=0..100)
            {'x': -6, 'y': -10, 'z': 0,  'dx': 12, 'dy': 12, 'dz': 100, 'mat': brass_mat, 'edge_mat': frame_edg},
            # Recessed jamb leaf
            {'x': -4, 'y': 0,   'z': 2,  'dx': 4,  'dy': 36, 'dz': 96,  'mat': brass_mat, 'edge_mat': frame_edg},
            # Sash leaf
            {'x': 0,  'y': 0,   'z': 2,  'dx': 4,  'dy': 36, 'dz': 96,  'mat': brass_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__ProductCode': 'VG-IRN-0101', 'Spec__Supplier': 'ValeSpec Architectural Hardware'}
    )

    # 30_1002: Product - 100mm Solid Brass Top-Hung Butt Hinge (Horizontal Barrel)
    write_unified_asset(
        PRD_DIR, '30_1000__IronmongeryHardware', '30_1002', 'Hinge__100mmBrassButtHinge__Horizontal', 'product',
        '100mm Solid Brass Top-Hung Butt Hinge (Horizontal)', 'Ironmongery', 'Hinges',
        '100x75x4mm solid brass butt hinge oriented along the top rail knuckle axis for top-hung casement vents.',
        ['RES-FIN-BRASS-UNLACQUERED'],
        brass_mat, frame_edg,
        [
            {'x': 0, 'y': -10, 'z': -6, 'dx': 100, 'dy': 12, 'dz': 12, 'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 2, 'y': 0,   'z': 0,  'dx': 96,  'dy': 36, 'dz': 4,  'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 2, 'y': 0,   'z': -4, 'dx': 96,  'dy': 36, 'dz': 4,  'mat': brass_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__ProductCode': 'VG-IRN-0102', 'Spec__Supplier': 'ValeSpec Architectural Hardware'}
    )

    # 30_1003: Product - Vale Brass Casement Fastener Handle (Internal Side)
    write_unified_asset(
        PRD_DIR, '30_1000__IronmongeryHardware', '30_1003', 'Handle__BrassCasementFastener', 'product',
        'Vale Traditional Brass Casement Fastener & Mortice Plate', 'Ironmongery', 'Window Gear',
        'Cast solid brass pear-drop casement fastener and hook plate mounted on the internal face of the opening stile.',
        ['RES-FIN-BRASS-UNLACQUERED'],
        brass_mat, frame_edg,
        [
            {'x': 0,  'y': 0,  'z': 0,   'dx': 18, 'dy': 6,  'dz': 64,  'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 3,  'y': 6,  'z': 24,  'dx': 12, 'dy': 26, 'dz': 14,  'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 4,  'y': 24, 'z': -62, 'dx': 10, 'dy': 8,  'dz': 96,  'mat': brass_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__ProductCode': 'VG-IRN-0210', 'Spec__Supplier': 'ValeSpec Architectural Hardware'}
    )

    # 30_1004: Product - Brass Casement Stay Bar & Pins (Internal Cill Rail)
    write_unified_asset(
        PRD_DIR, '30_1000__IronmongeryHardware', '30_1004', 'Stay__BrassCasementStay250mm', 'product',
        '250mm Solid Brass Casement Stay & Dual Sill Pins', 'Ironmongery', 'Window Gear',
        'Traditional 250mm solid brass casement stay bar with two locking cill pins for secure night-vent and open positions.',
        ['RES-FIN-BRASS-UNLACQUERED'],
        brass_mat, frame_edg,
        [
            {'x': 0,   'y': 0,  'z': 0,  'dx': 36,  'dy': 8,  'dz': 16, 'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 12,  'y': 8,  'z': 3,  'dx': 250, 'dy': 6,  'dz': 10, 'mat': brass_mat, 'edge_mat': frame_edg},
            {'x': 160, 'y': -4, 'z': -8, 'dx': 14,  'dy': 18, 'dz': 20, 'mat': brass_mat, 'edge_mat': frame_edg}
        ],
        {'Spec__ProductCode': 'VG-IRN-0225', 'Spec__Supplier': 'ValeSpec Architectural Hardware'}
    )


def build_casement_configurator_schema(casement_parent_uid: str, default_height_mm: int = 1200) -> dict:
    return {
        'Configurator__Enabled'            : True,
        'Configurator__EngineType'         : 'CasementWindowParametric',
        'Configurator__CasementNodeUid'    : casement_parent_uid,
        'Configurator__VerticalBarRefId'   : '20_1009',
        'Configurator__HorizontalBarRefId' : '20_1010',
        'Configurator__Presets'            : [
            {'Preset__Id': 'none',           'Preset__Label': 'Single Clear Pane',     'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 0, 'HorizontalBars': 0}},
            {'Preset__Id': 'two_light',      'Preset__Label': '2-Light Mullion (1x2)', 'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 1, 'HorizontalBars': 0}},
            {'Preset__Id': 'cottage_4',      'Preset__Label': '4-Pane Cottage (2x2)',  'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 1, 'HorizontalBars': 1}},
            {'Preset__Id': 'georgian_6',     'Preset__Label': '6-Pane Georgian (2x3)', 'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 1, 'HorizontalBars': 2}},
            {'Preset__Id': 'regency_9',      'Preset__Label': '9-Pane Regency (3x3)',  'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 2}},
            {'Preset__Id': 'marginal',       'Preset__Label': 'Regency Marginal Bars', 'Preset__Params': {'GlazeBarPattern': 'marginal', 'VerticalBars': 2, 'HorizontalBars': 2, 'MarginalOffsetMm': 95}}
        ],
        'Configurator__Parameters'         : [
            {
                'Param__Key'     : 'GlazeBarPattern',
                'Param__Label'   : 'Glaze Bar Layout',
                'Param__Kind'    : 'select',
                'Param__Default' : 'grid',
                'Param__Options' : [
                    {'Value': 'grid',     'Label': 'Equal Georgian Grid'},
                    {'Value': 'marginal', 'Label': 'Marginal Border Bars'},
                    {'Value': 'transom',  'Label': 'Upper Transom Split (70%)'}
                ]
            },
            {'Param__Key': 'VerticalBars',     'Param__Label': 'Vertical Glaze Bars',   'Param__Kind': 'integer', 'Param__Min': 0,   'Param__Max': 4,    'Param__Step': 1,  'Param__Default': 0},
            {'Param__Key': 'HorizontalBars',   'Param__Label': 'Horizontal Glaze Bars', 'Param__Kind': 'integer', 'Param__Min': 0,   'Param__Max': 5,    'Param__Step': 1,  'Param__Default': 0},
            {'Param__Key': 'MarginalOffsetMm', 'Param__Label': 'Marginal Offset (mm)',  'Param__Kind': 'integer', 'Param__Min': 65,  'Param__Max': 150,  'Param__Step': 5,  'Param__Default': 95},
            {
                'Param__Key'     : 'GlazeBarWidthMm',
                'Param__Label'   : 'Astragal Bar Width',
                'Param__Kind'    : 'select_number',
                'Param__Default' : 22,
                'Param__Options' : [
                    {'Value': 18, 'Label': '18 mm Slender Lambs-Tongue'},
                    {'Value': 22, 'Label': '22 mm Standard Vale Ovolo'},
                    {'Value': 26, 'Label': '26 mm Structural Astragal'}
                ]
            },
            {'Param__Key': 'OverallWidthMm',   'Param__Label': 'Window Width (mm)',     'Param__Kind': 'integer', 'Param__Min': 550, 'Param__Max': 1400, 'Param__Step': 25, 'Param__Default': 900},
            {'Param__Key': 'OverallHeightMm',  'Param__Label': 'Window Height (mm)',    'Param__Kind': 'integer', 'Param__Min': 550, 'Param__Max': 1800, 'Param__Step': 25, 'Param__Default': default_height_mm},
            {
                'Param__Key'     : 'FrameFinishMat',
                'Param__Label'   : 'Joinery Paint / Stain',
                'Param__Kind'    : 'select',
                'Param__Default' : 'MAT310__Paint__ValeCard__ValeWhite',
                'Param__Options' : [
                    {'Value': 'MAT310__Paint__ValeCard__ValeWhite',      'Label': 'Vale White'},
                    {'Value': 'MAT311__Paint__ValeCard__Lichen',         'Label': 'Vale Lichen (Sage)'},
                    {'Value': 'MAT312__Paint__ValeCard__Anthracite',     'Label': 'Vale Anthracite'},
                    {'Value': 'MAT301__Paint__FarrowAndBall__Ammonite',  'Label': 'F&B Ammonite'},
                    {'Value': 'MAT303__Paint__FarrowAndBall__Mizzle',    'Label': 'F&B Mizzle'},
                    {'Value': 'MAT304__Paint__FarrowAndBall__DownPipe',  'Label': 'F&B Down Pipe'},
                    {'Value': 'MAT542__Timber__Accoya',                  'Label': 'Natural Accoya'},
                    {'Value': 'MAT541__Timber__Sapele',                  'Label': 'Stained Sapele'}
                ]
            },
            {
                'Param__Key'     : 'HardwareFinishMat',
                'Param__Label'   : 'Ironmongery Finish',
                'Param__Kind'    : 'select',
                'Param__Default' : 'MAT612__Metal__Ironmongery__Brass',
                'Param__Options' : [
                    {'Value': 'MAT612__Metal__Ironmongery__Brass',       'Label': 'Solid Brass'},
                    {'Value': 'MAT613__Metal__Ironmongery__Bronze',      'Label': 'Antique Bronze'},
                    {'Value': 'MAT614__Metal__Ironmongery__SatinNickel', 'Label': 'Satin Nickel'},
                    {'Value': 'MAT615__Metal__Ironmongery__Chrome',      'Label': 'Polished Chrome'}
                ]
            }
        ]
    }


def build_shared_outer_frame_nodes() -> list[dict]:
    return [
        {
            'Node__Uid'             : 'GRP-OUTER-FRAME',
            'Node__ParentUid'       : None,
            'Node__Kind'            : 'SubAssemblyGroup',
            'Node__Label'           : 'Outer Rebated Window Frame',
            'Node__PositionSuMm'    : [0.0, 0.0, 0.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 0.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-CILL-01',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1002',
            'Node__Label'           : 'Weathered Oak Cill',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [-40.0, -50.0, 0.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 0.0, -160.0]
        },
        {
            'Node__Uid'             : 'CMP-HEAD-01',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1001',
            'Node__Label'           : 'Outer Frame Head',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [0.0, 0.0, 1130.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 0.0, 160.0]
        },
        {
            'Node__Uid'             : 'CMP-JAMB-LEFT',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1003',
            'Node__Label'           : 'Left Rebated Frame Jamb',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [0.0, 0.0, 60.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [-160.0, 0.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-JAMB-RIGHT',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1003',
            'Node__Label'           : 'Right Rebated Frame Jamb',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [900.0, 0.0, 60.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [-1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [160.0, 0.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-GASKET-01',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1008',
            'Node__Label'           : 'Perimeter EPDM Weather Seal',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [52.0, 52.0, 58.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 110.0, 0.0]
        }
    ]


def build_shared_casement_leaf_children(group_uid: str) -> list[dict]:
    # Casement leaf local space: X: 0..790, Y: 0..56, Z: 0..1096 (placed at world [55, 0, 62])
    return [
        {
            'Node__Uid'             : 'CMP-SASH-STILE-LEFT',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1004',
            'Node__Label'           : 'Left Casement Stile',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [0.0, 0.0, 0.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [-90.0, -180.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-SASH-STILE-RIGHT',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1004',
            'Node__Label'           : 'Right Casement Stile',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [790.0, 0.0, 0.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [-1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [90.0, -180.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-SASH-RAIL-BOTTOM',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1005',
            'Node__Label'           : 'Bottom Casement Rail',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [52.0, 0.0, 0.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, -180.0, -80.0]
        },
        {
            'Node__Uid'             : 'CMP-SASH-RAIL-TOP',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1005',
            'Node__Label'           : 'Top Casement Rail',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [52.0, 0.0, 1028.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, -180.0, 80.0]
        },
        {
            'Node__Uid'             : 'CMP-DGU-01',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1007',
            'Node__Label'           : '24mm Low-E Double Glazed Unit',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [54.0, 16.0, 54.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, -310.0, 0.0]
        },
        {
            'Node__Uid'             : 'CMP-BEAD-01',
            'Node__ParentUid'       : group_uid,
            'Node__Kind'            : 'ComponentInstance',
            'Node__RefValeId'       : '20_1006',
            'Node__Label'           : 'Internal Ovolo Glazing Bead',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [52.0, 42.0, 52.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, -420.0, 0.0]
        }
    ]


def seed_window_assemblies_and_family() -> None:
    # -------------------------------------------------------------------------
    # SEPARATE GALLERY DETAIL 1: 21_1001 Side-Hung Casement Window Arrangement
    # -------------------------------------------------------------------------
    side_dir = ASM_DIR / '21_1000__WindowArrangements' / '21_1001__WindowCasement__SideHungArrangement'
    (side_dir / 'Content__Thumbnails').mkdir(parents=True, exist_ok=True)
    (side_dir / 'ServerData__SourceCadFiles').mkdir(parents=True, exist_ok=True)

    side_nodes = build_shared_outer_frame_nodes() + [
        # Butt hinges mounted on Left Jamb knuckle line (X=55, Y=-4, Z=210 and Z=940)
        {
            'Node__Uid'             : 'PRD-HINGE-TOP',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1001',
            'Node__Label'           : 'Top 100mm Brass Butt Hinge',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [55.0, 0.0, 940.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [-220.0, -90.0, 40.0]
        },
        {
            'Node__Uid'             : 'PRD-HINGE-BOTTOM',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1001',
            'Node__Label'           : 'Bottom 100mm Brass Butt Hinge',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [55.0, 0.0, 210.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [-220.0, -90.0, -40.0]
        },
        # Animated Side-Hung Casement Sub-Assembly
        {
            'Node__Uid'             : 'GRP-CASEMENT-SIDE',
            'Node__ParentUid'       : None,
            'Node__Kind'            : 'AnimatedSubAssembly',
            'Node__Label'           : 'Side-Hung Opening Casement Leaf',
            'Node__JointId'         : 'JNT-SIDE-CASEMENT',
            'Node__PositionSuMm'    : [55.0, 0.0, 62.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 0.0, 0.0]
        }
    ] + build_shared_casement_leaf_children('GRP-CASEMENT-SIDE') + [
        {
            'Node__Uid'             : 'PRD-FASTENER-01',
            'Node__ParentUid'       : 'GRP-CASEMENT-SIDE',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1003',
            'Node__Label'           : 'Brass Casement Fastener Handle',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [754.0, 56.0, 520.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [80.0, 160.0, 0.0]
        },
        {
            'Node__Uid'             : 'PRD-STAY-01',
            'Node__ParentUid'       : 'GRP-CASEMENT-SIDE',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1004',
            'Node__Label'           : '250mm Brass Casement Stay',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [260.0, 56.0, 18.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 190.0, -40.0]
        }
    ]

    side_doc = {
        'DetailAssembly__Record__Meta': {
            'Meta__FileName'      : '21_1001__WindowCasement__SideHungArrangement__AssemblyData__.json',
            'Meta__SchemaVersion' : 1,
            'Meta__Version'       : '0.0.1',
            'Meta__Created'       : '01-Dec-2026',
            'Meta__Author'        : 'Adam Noble - Noble Architecture'
        },
        'DetailAssembly__Record__Identity': {
            'Identity__ValeId'       : '21_1001',
            'Identity__Tier'         : 'assembly',
            'Identity__Name'         : 'Side-Hung Casement Window Arrangement',
            'Identity__Subtitle'     : 'Flush Accoya side-hung casement on 100mm brass butt hinges over European Oak cill',
            'Identity__Shelf'        : 'Openings',
            'Identity__Collection'   : 'Doors and Windows',
            'Identity__Range'        : 'Casement Window Details',
            'Identity__Departments'  : ['Concept', 'Technical', 'Production', 'Sales'],
            'Identity__Status'       : 'Approved Standard',
            'Identity__ApprovedBy'   : 'USR00000001',
            'Identity__ApprovedOn'   : '01-Dec-2026',
            'Identity__Keywords'     : ['window', 'casement', 'side hung', 'butt hinge', 'accoya', 'oak cill', 'stile'],
            'Identity__ThumbnailUrl' : '04__Assemblies/21_1000__WindowArrangements/21_1001__WindowCasement__SideHungArrangement/Content__Thumbnails/21_1001__Thumbnail__.webp' if (side_dir / 'Content__Thumbnails' / '21_1001__Thumbnail__.webp').is_file() else None
        },
        'DetailAssembly__Record__Configurator': build_casement_configurator_schema('GRP-CASEMENT-SIDE', 1200),
        'DetailAssembly__Record__Nodes': side_nodes,
        'DetailAssembly__Record__Kinematics': {
            'Kinematics__HoverPromptsEnabled' : True,
            'Kinematics__ExplodeEnabled'      : True,
            'Kinematics__ExplodeLabel'        : 'Explode Joinery & Glazing Build-Up',
            'Kinematics__Joints': [
                {
                    'Joint__Id'                : 'JNT-SIDE-CASEMENT',
                    'Joint__Label'             : 'Side-Hung Casement Opening',
                    'Joint__PromptLabel'       : 'Click casement to swing open or shut',
                    'Joint__Type'              : 'HingePivot',
                    'Joint__TargetNodeUid'     : 'GRP-CASEMENT-SIDE',
                    'Joint__PivotPointSuMm'    : [55.0, -4.0, 62.0],
                    'Joint__AxisSuVector'      : [0.0, 0.0, -1.0],
                    'Joint__MinAngleDeg'       : 0.0,
                    'Joint__MaxAngleDeg'       : 85.0,
                    'Joint__DefaultAngleDeg'   : 0.0,
                    'Joint__DurationMs'        : 650,
                    'Joint__ClientInteractive' : True
                }
            ]
        },
        'DetailAssembly__Record__Callouts': [],   # <-- 02-Dec-2026, Adam: "Remove all of the annotations from both the remaning"; authored in the app now
        'DetailAssembly__Record__Scenes': [
            {
                'Scene__Id'         : 'SCN-EXT-34',
                'Scene__Label'      : 'Exterior 3/4 View',
                'Scene__PositionMm' : [-980, 1080, 1780],
                'Scene__TargetMm'   : [450, 580, 0],
                'Scene__FovDeg'     : 32.0,
                'Scene__JointPoses' : {'JNT-SIDE-CASEMENT': 35.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-HINGE-DETAIL',
                'Scene__Label'      : 'Butt Hinge Detail',
                'Scene__PositionMm' : [-340, 980, 580],
                'Scene__TargetMm'   : [65, 960, 0],
                'Scene__FovDeg'     : 28.0,
                'Scene__JointPoses' : {'JNT-SIDE-CASEMENT': 50.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-INT-GEAR',
                'Scene__Label'      : 'Interior Hardware',
                'Scene__PositionMm' : [1180, 760, -1480],
                'Scene__TargetMm'   : [480, 480, -40],
                'Scene__FovDeg'     : 34.0,
                'Scene__JointPoses' : {'JNT-SIDE-CASEMENT': 20.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-EXPLODED',
                'Scene__Label'      : 'Exploded Build-Up',
                'Scene__PositionMm' : [-1250, 1180, 2150],
                'Scene__TargetMm'   : [450, 560, 80],
                'Scene__FovDeg'     : 34.0,
                'Scene__JointPoses' : {'JNT-SIDE-CASEMENT': 0.0},
                'Scene__Explode'    : 1.0
            }
        ],
        'DetailAssembly__Record__SourceFiles': {
            'Source__SketchUpFile' : 'ServerData__SourceCadFiles/21_1001__WindowCasement__SideHungArrangement__.skp',
            'Source__Cad2dFile'    : 'ServerData__SourceCadFiles/21_1001__WindowCasement__SideHungArrangement__.dxf'
        }
    }
    write_house_json(side_dir / '21_1001__WindowCasement__SideHungArrangement__AssemblyData__.json', side_doc)

    # -------------------------------------------------------------------------
    # SEPARATE GALLERY DETAIL 2: 21_1002 Top-Hung Casement Window Arrangement
    # -------------------------------------------------------------------------
    top_dir = ASM_DIR / '21_1000__WindowArrangements' / '21_1002__WindowCasement__TopHungArrangement'
    (top_dir / 'Content__Thumbnails').mkdir(parents=True, exist_ok=True)
    (top_dir / 'ServerData__SourceCadFiles').mkdir(parents=True, exist_ok=True)

    top_nodes = build_shared_outer_frame_nodes() + [
        # Top-Hung horizontal brass butt hinges along the top rail knuckle line (Z=1158, Y=-4, X=160 and X=640)
        {
            'Node__Uid'             : 'PRD-TOP-HINGE-LEFT',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1002',
            'Node__Label'           : 'Left Top-Hung 100mm Brass Hinge',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [160.0, 0.0, 1158.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [-40.0, -90.0, 210.0]
        },
        {
            'Node__Uid'             : 'PRD-TOP-HINGE-RIGHT',
            'Node__ParentUid'       : 'GRP-OUTER-FRAME',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1002',
            'Node__Label'           : 'Right Top-Hung 100mm Brass Hinge',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [640.0, 0.0, 1158.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [40.0, -90.0, 210.0]
        },
        # Animated Top-Hung Casement Sub-Assembly
        {
            'Node__Uid'             : 'GRP-CASEMENT-TOP',
            'Node__ParentUid'       : None,
            'Node__Kind'            : 'AnimatedSubAssembly',
            'Node__Label'           : 'Top-Hung Opening Casement Leaf',
            'Node__JointId'         : 'JNT-TOP-CASEMENT',
            'Node__PositionSuMm'    : [55.0, 0.0, 62.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 0.0, 0.0]
        }
    ] + build_shared_casement_leaf_children('GRP-CASEMENT-TOP') + [
        {
            'Node__Uid'             : 'PRD-STAY-CENTRE',
            'Node__ParentUid'       : 'GRP-CASEMENT-TOP',
            'Node__Kind'            : 'ProductInstance',
            'Node__RefValeId'       : '30_1004',
            'Node__Label'           : 'Centre 250mm Brass Casement Stay',
            'Node__Quantity'        : 1,
            'Node__PositionSuMm'    : [310.0, 56.0, 18.0],
            'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
            'Node__Scale'           : [1.0, 1.0, 1.0],
            'Node__ExplodeOffsetMm' : [0.0, 190.0, -60.0]
        }
    ]

    top_doc = {
        'DetailAssembly__Record__Meta': {
            'Meta__FileName'      : '21_1002__WindowCasement__TopHungArrangement__AssemblyData__.json',
            'Meta__SchemaVersion' : 1,
            'Meta__Version'       : '0.0.1',
            'Meta__Created'       : '01-Dec-2026',
            'Meta__Author'        : 'Adam Noble - Noble Architecture'
        },
        'DetailAssembly__Record__Identity': {
            'Identity__ValeId'       : '21_1002',
            'Identity__Tier'         : 'assembly',
            'Identity__Name'         : 'Top-Hung Casement Window Arrangement',
            'Identity__Subtitle'     : 'Flush Accoya top-hung outward-opening casement with top-rail brass hinges and stay',
            'Identity__Shelf'        : 'Openings',
            'Identity__Collection'   : 'Doors and Windows',
            'Identity__Range'        : 'Casement Window Details',
            'Identity__Departments'  : ['Concept', 'Technical', 'Production', 'Sales'],
            'Identity__Status'       : 'Approved Standard',
            'Identity__ApprovedBy'   : 'USR00000001',
            'Identity__ApprovedOn'   : '01-Dec-2026',
            'Identity__Keywords'     : ['window', 'casement', 'top hung', 'vent', 'butt hinge', 'accoya', 'oak cill'],
            'Identity__ThumbnailUrl' : '04__Assemblies/21_1000__WindowArrangements/21_1002__WindowCasement__TopHungArrangement/Content__Thumbnails/21_1002__Thumbnail__.webp' if (top_dir / 'Content__Thumbnails' / '21_1002__Thumbnail__.webp').is_file() else None
        },
        'DetailAssembly__Record__Configurator': build_casement_configurator_schema('GRP-CASEMENT-TOP', 1200),
        'DetailAssembly__Record__Nodes': top_nodes,
        'DetailAssembly__Record__Kinematics': {
            'Kinematics__HoverPromptsEnabled' : True,
            'Kinematics__ExplodeEnabled'      : True,
            'Kinematics__ExplodeLabel'        : 'Explode Joinery & Glazing Build-Up',
            'Kinematics__Joints': [
                {
                    'Joint__Id'                : 'JNT-TOP-CASEMENT',
                    'Joint__Label'             : 'Top-Hung Casement Vent Opening',
                    'Joint__PromptLabel'       : 'Click top-hung casement to tilt open or shut',
                    'Joint__Type'              : 'HingePivot',
                    'Joint__TargetNodeUid'     : 'GRP-CASEMENT-TOP',
                    'Joint__PivotPointSuMm'    : [450.0, -4.0, 1158.0],
                    'Joint__AxisSuVector'      : [-1.0, 0.0, 0.0],
                    'Joint__MinAngleDeg'       : 0.0,
                    'Joint__MaxAngleDeg'       : 45.0,
                    'Joint__DefaultAngleDeg'   : 0.0,
                    'Joint__DurationMs'        : 650,
                    'Joint__ClientInteractive' : True
                }
            ]
        },
        'DetailAssembly__Record__Callouts': [],   # <-- 02-Dec-2026, Adam: "Remove all of the annotations from both the remaning"; authored in the app now
        'DetailAssembly__Record__Scenes': [
            {
                'Scene__Id'         : 'SCN-TH-EXT',
                'Scene__Label'      : 'Exterior Tilt View',
                'Scene__PositionMm' : [1280, 960, 1740],
                'Scene__TargetMm'   : [450, 580, 0],
                'Scene__FovDeg'     : 32.0,
                'Scene__JointPoses' : {'JNT-TOP-CASEMENT': 30.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-TH-HEAD',
                'Scene__Label'      : 'Top Hinge & Drip Head',
                'Scene__PositionMm' : [-420, 1220, 740],
                'Scene__TargetMm'   : [260, 1140, 0],
                'Scene__FovDeg'     : 28.0,
                'Scene__JointPoses' : {'JNT-TOP-CASEMENT': 32.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-TH-EXPLODED',
                'Scene__Label'      : 'Exploded Build-Up',
                'Scene__PositionMm' : [-1250, 1180, 2150],
                'Scene__TargetMm'   : [450, 560, 80],
                'Scene__FovDeg'     : 34.0,
                'Scene__JointPoses' : {'JNT-TOP-CASEMENT': 0.0},
                'Scene__Explode'    : 1.0
            }
        ],
        'DetailAssembly__Record__SourceFiles': {
            'Source__SketchUpFile' : 'ServerData__SourceCadFiles/21_1002__WindowCasement__TopHungArrangement__.skp',
            'Source__Cad2dFile'    : 'ServerData__SourceCadFiles/21_1002__WindowCasement__TopHungArrangement__.dxf'
        }
    }
    write_house_json(top_dir / '21_1002__WindowCasement__TopHungArrangement__AssemblyData__.json', top_doc)

    # -------------------------------------------------------------------------
    # FAMILY 22_1001 (Traditional Flush Casement Window Family): REMOVED 02-Dec-2026.
    # Adam, 02-Dec-2026: "Remove this assembly its no longer required". The generator
    # no longer writes it; its folder is archived outside the library.
    # -------------------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Master Index Builder & Validator
# -----------------------------------------------------------------------------

def _pick_card_thumbnail_rel(thumb_dir: Path, root: Path, vale_id: str = '') -> str | None:
    """Pick the main 4:3 card thumbnail, preferring <ValeId>__Thumbnail__.webp and excluding *__Scene__*."""
    candidates = [
        t for t in (
            list_dir_matching(thumb_dir, ('.webp',))
            + list_dir_matching(thumb_dir, ('.png',))
            + list_dir_matching(thumb_dir, ('.svg',))
        )
        if '__Scene__' not in t.name
    ]
    if not candidates:
        return None
    preferred = [
        t for t in candidates
        if (vale_id and t.name == f'{vale_id}__Thumbnail__.webp') or t.name.endswith('__Thumbnail__.webp')
    ]
    chosen = preferred[0] if preferred else candidates[0]
    return chosen.relative_to(root).as_posix()


def build_master_index(lib_root: Path | None = None) -> dict:
    root = strip_long_prefix(lib_root).resolve() if lib_root is not None else LIB_ROOT
    reg_path = root / 'ObjectLibrary__Register__SeriesAndShelves__.json'
    res_path = root / '01__Resources' / 'ObjectLibrary__Resources__CoreCatalogue__.json'
    idx_path = root / 'ObjectLibrary__MasterIndex__.json'
    register = json.loads(fs_path(reg_path).read_text(encoding='utf-8')) if fs_path(reg_path).is_file() else {}
    res_doc = json.loads(fs_path(res_path).read_text(encoding='utf-8')) if fs_path(res_path).is_file() else {}
    resources = res_doc.get('ObjectLibrary__Resources__Items') or []

    items: list[dict] = []

    # Scan Components, Products & 2D Profiles
    for tier_root, suffix in (
        (root / '02__Components', '__ComponentData__.json'),
        (root / '03__Products',   '__ProductData__.json'),
        (root / '06__Profiles',   '__ProfileData__.json'),
    ):
        is_profile = (suffix == '__ProfileData__.json')
        for json_file in walk_matching(tier_root, suffix):
            doc = json.loads(fs_path(json_file).read_text(encoding='utf-8'))
            ident = doc.get('DetailAsset__Record__Identity') or {}
            spec = doc.get('DetailAsset__Record__Specification') or {}
            prof = doc.get('DetailAsset__Record__Profile2d') or {}
            pbounds = prof.get('Profile__BoundsMm') or {}
            rel_json = json_file.relative_to(root).as_posix()
            vid = str(ident.get('Identity__ValeId') or '')
            thumb_dir = json_file.parent / 'Content__Thumbnails'
            thumb_rel = _pick_card_thumbnail_rel(thumb_dir, root, vid)
            if not thumb_rel and ident.get('Identity__ThumbnailUrl'):
                raw_tu = str(ident['Identity__ThumbnailUrl'])
                thumb_rel = raw_tu if raw_tu.startswith(('02__', '03__', '04__', '05__', '06__')) else (json_file.parent / raw_tu).relative_to(root).as_posix()

            src_dir = json_file.parent / 'ServerData__SourceCadFiles'
            has_skp = bool(list_dir_matching(src_dir, ('.skp',)))
            has_cad = bool(list_dir_matching(src_dir, ('.dxf', '.dwg')))

            if is_profile:
                w_mm = spec.get('Spec__WidthMm', pbounds.get('WidthAcrossMm', 0))
                d_mm = spec.get('Spec__DepthMm', pbounds.get('DepthOutwardMm', 0))
                h_mm = spec.get('Spec__HeightMm', prof.get('Profile__ReferenceStubLengthMm', 300.0))
            else:
                w_mm = spec.get('Spec__WidthMm', 0)
                d_mm = spec.get('Spec__DepthMm', 0)
                h_mm = spec.get('Spec__HeightMm', 0)

            kw_list = ident.get('Identity__Keywords')
            if not isinstance(kw_list, list) or not kw_list:
                kw_list = [ident.get('Identity__ValeId', '').lower(), ident.get('Identity__Name', '').lower(), ident.get('Identity__Collection', '').lower()]

            items.append({
                'Item__ValeId'       : ident.get('Identity__ValeId'),
                'Item__Tier'         : ident.get('Identity__Tier') or ('profile' if is_profile else ('product' if suffix == '__ProductData__.json' else 'component')),
                'Item__Name'         : ident.get('Identity__Name'),
                'Item__Subtitle'     : spec.get('Spec__Summary') or ident.get('Identity__Summary', ''),
                'Item__Shelf'        : ident.get('Identity__Shelf', 'Roof' if is_profile else 'Openings'),
                'Item__Collection'   : ident.get('Identity__Collection', 'Roof Lantern' if is_profile else 'Other'),
                'Item__Range'        : ident.get('Identity__Range', ''),
                'Item__Status'       : ident.get('Identity__Status', 'Under Review'),
                'Item__ApprovedOn'   : ident.get('Identity__ApprovedOn'),
                'Item__DataPath'     : rel_json,
                'Item__ThumbnailUrl' : thumb_rel,
                'Item__SizeMm'       : [w_mm, d_mm, h_mm],
                'Item__ResourceIds'  : spec.get('Spec__ResourceIds') or [],
                'Item__PartCount'    : 1,
                'Item__JointCount'   : 0,
                'Item__IsSubPart'    : bool(ident.get('Identity__IsSubPart')),
                'Item__HasSkpSource' : has_skp,
                'Item__HasCadSource' : has_cad,
                'Item__Keywords'     : kw_list
            })

    # Scan Assemblies
    for json_file in walk_matching(root / '04__Assemblies', '__AssemblyData__.json'):
        doc = json.loads(fs_path(json_file).read_text(encoding='utf-8'))
        ident = doc.get('DetailAssembly__Record__Identity') or {}
        nodes = doc.get('DetailAssembly__Record__Nodes') or []
        kin = doc.get('DetailAssembly__Record__Kinematics') or {}
        joints = kin.get('Kinematics__Joints') or []
        rel_json = json_file.relative_to(root).as_posix()

        vid = str(ident.get('Identity__ValeId') or '')
        thumb_dir = json_file.parent / 'Content__Thumbnails'
        thumb_rel = _pick_card_thumbnail_rel(thumb_dir, root, vid)

        src_dir = json_file.parent / 'ServerData__SourceCadFiles'
        has_skp = bool(list_dir_matching(src_dir, ('.skp',)))
        has_cad = bool(list_dir_matching(src_dir, ('.dxf', '.dwg')))

        part_nodes = [n for n in nodes if n.get('Node__RefValeId')]
        cfg_blk = doc.get('DetailAssembly__Record__Configurator') or {}
        cfg_refs = [cfg_blk.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg_blk.get(k)]
        cfg_refs.extend([r for r in (cfg_blk.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r])
        items.append({
            'Item__ValeId'          : ident.get('Identity__ValeId'),
            'Item__Tier'            : 'assembly',
            'Item__Name'            : ident.get('Identity__Name'),
            'Item__Subtitle'        : ident.get('Identity__Subtitle', ''),
            'Item__Shelf'           : ident.get('Identity__Shelf', 'Openings'),
            'Item__Collection'      : ident.get('Identity__Collection', 'Doors and Windows'),
            'Item__Range'           : ident.get('Identity__Range', ''),
            'Item__Departments'     : ident.get('Identity__Departments') or [],
            'Item__Status'          : ident.get('Identity__Status', 'Draft'),
            'Item__ApprovedOn'      : ident.get('Identity__ApprovedOn'),
            'Item__DataPath'        : rel_json,
            'Item__ThumbnailUrl'    : thumb_rel,
            'Item__PartCount'       : sum(int(n.get('Node__Quantity') or 1) for n in part_nodes),
            'Item__UniqueRefs'      : sorted({n['Node__RefValeId'] for n in part_nodes} | set(cfg_refs)),
            'Item__JointCount'      : len(joints),
            'Item__HasExplode'      : bool(kin.get('Kinematics__ExplodeEnabled')),
            'Item__HasConfigurator' : bool(cfg_blk.get('Configurator__Enabled')),
            'Item__HasSkpSource'    : has_skp,
            'Item__HasCadSource'    : has_cad,
            'Item__Keywords'        : ident.get('Identity__Keywords') or []
        })

    # Scan Families
    for json_file in walk_matching(root / '05__Families', '__FamilyData__.json'):
        doc = json.loads(fs_path(json_file).read_text(encoding='utf-8'))
        ident = doc.get('DetailFamily__Record__Identity') or {}
        asms = doc.get('DetailFamily__Record__Assemblies') or []
        rel_json = json_file.relative_to(root).as_posix()
        fam_thumb = None
        fam_thumb_dir = json_file.parent / 'Content__Thumbnails'
        fthumbs = (
            list_dir_matching(fam_thumb_dir, ('.webp',))
            + list_dir_matching(fam_thumb_dir, ('.svg',))
        )
        if fthumbs:
            fam_thumb = fthumbs[0].relative_to(root).as_posix()
        items.append({
            'Item__ValeId'       : ident.get('Identity__ValeId'),
            'Item__Tier'         : 'family',
            'Item__Name'         : ident.get('Identity__Name'),
            'Item__Subtitle'     : ident.get('Identity__Subtitle', ''),
            'Item__Shelf'        : ident.get('Identity__Shelf', 'Openings'),
            'Item__Collection'   : ident.get('Identity__Collection', 'Doors and Windows'),
            'Item__Range'        : '',
            'Item__Status'       : ident.get('Identity__Status', 'Draft'),
            'Item__ApprovedOn'   : ident.get('Identity__ApprovedOn'),
            'Item__DataPath'     : rel_json,
            'Item__ThumbnailUrl' : fam_thumb,
            'Item__PartCount'    : len(asms),
            'Item__UniqueRefs'   : [a.get('Assembly__RefValeId') for a in asms if a.get('Assembly__RefValeId')],
            'Item__JointCount'   : 0,
            'Item__HasSkpSource' : False,
            'Item__HasCadSource' : False,
            'Item__Keywords'     : ['family', 'window']
        })

    index_doc = {
        'ObjectLibrary__MasterIndex__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__MasterIndex__.json',
            'Meta__Description' : 'Generated master lookup index for ValeVision Detail Library. Rebuild with DetailLibrary__BuildUtil__ObjectLibrary__.py index.',
            'Meta__Version'     : '0.0.1',
            'Meta__GeneratedOn' : '01-Dec-2026'
        },
        'ObjectLibrary__MasterIndex__Shelves'   : register.get('ObjectLibrary__Register__Shelves') or [],
        'ObjectLibrary__MasterIndex__Resources' : resources,
        'ObjectLibrary__MasterIndex__Items'     : items
    }
    write_house_json(idx_path, index_doc)
    return index_doc


def validate_object_library(lib_root: Path | None = None) -> tuple[bool, list[str]]:
    root = strip_long_prefix(lib_root).resolve() if lib_root is not None else LIB_ROOT
    idx_path = root / 'ObjectLibrary__MasterIndex__.json'
    errors: list[str] = []
    if not fs_path(idx_path).is_file():
        return False, ['ObjectLibrary__MasterIndex__.json is missing.']

    index_doc = json.loads(fs_path(idx_path).read_text(encoding='utf-8'))
    res_ids = {r['Resource__Id'] for r in index_doc.get('ObjectLibrary__MasterIndex__Resources') or []}
    items_by_id = {it['Item__ValeId']: it for it in index_doc.get('ObjectLibrary__MasterIndex__Items') or []}

    valid_node_kinds = {'SubAssemblyGroup', 'AnimatedSubAssembly', 'ComponentInstance', 'ProductInstance', 'ProfileSweepInstance'}
    valid_mech_types = {'PegStayLinkage', 'FastenerLatch', 'EtrChainActuatorLinkage', 'ManualScrewjackLinkage'}
    valid_cfg_types  = {'CasementWindowParametric', 'RainwaterSystemParametric', 'RoofVentParametric'}

    for vale_id, item in items_by_id.items():
        data_file = root / item['Item__DataPath']
        if not fs_path(data_file).is_file():
            errors.append(f'{vale_id}: missing data file {item["Item__DataPath"]}')
            continue
        for r_id in item.get('Item__ResourceIds') or []:
            if r_id not in res_ids:
                errors.append(f'{vale_id}: unknown Resource reference {r_id}')
        for ref_id in item.get('Item__UniqueRefs') or []:
            if ref_id not in items_by_id:
                errors.append(f'{vale_id}: broken child Vale__Id reference {ref_id}')

        tier = str(item.get('Item__Tier') or '').lower()
        if tier == 'profile':
            pdoc = json.loads(fs_path(data_file).read_text(encoding='utf-8'))
            prof = pdoc.get('DetailAsset__Record__Profile2d')
            if not isinstance(prof, dict):
                errors.append(f'{vale_id}: profile record missing DetailAsset__Record__Profile2d')
            else:
                regions = prof.get('Profile__Regions')
                if not isinstance(regions, list) or len(regions) == 0:
                    errors.append(f'{vale_id}: Profile2d must contain at least one Profile__Regions entry')
                else:
                    for r_idx, reg in enumerate(regions):
                        outer = reg.get('Region__OuterRingMm') if isinstance(reg, dict) else None
                        verts = reg.get('Region__VerticesMm') if isinstance(reg, dict) else None
                        tris  = reg.get('Region__Triangles') if isinstance(reg, dict) else None
                        if not isinstance(outer, list) or len(outer) < 3:
                            errors.append(f'{vale_id} region[{r_idx}]: Region__OuterRingMm needs >= 3 points')
                        if not isinstance(verts, list) or len(verts) < 3:
                            errors.append(f'{vale_id} region[{r_idx}]: Region__VerticesMm needs >= 3 points')
                        if not isinstance(tris, list) or len(tris) < 3 or len(tris) % 3 != 0:
                            errors.append(f'{vale_id} region[{r_idx}]: Region__Triangles must be a non-empty multiple of 3')
            g3d = pdoc.get('DetailAsset__Record__Geometry3d') or {}
            if not (g3d.get('Geometry__VerticesMm') or []):
                errors.append(f'{vale_id}: profile record missing reference 300mm Geometry3d vertices')

        elif tier == 'assembly':
            adoc = json.loads(fs_path(data_file).read_text(encoding='utf-8'))
            nodes = adoc.get('DetailAssembly__Record__Nodes') or []
            uid_set = {n.get('Node__Uid') for n in nodes if isinstance(n, dict) and n.get('Node__Uid')}
            for n in nodes:
                if not isinstance(n, dict):
                    continue
                nkind = n.get('Node__Kind')
                nuid  = n.get('Node__Uid') or '?'
                if nkind and nkind not in valid_node_kinds:
                    errors.append(f'{vale_id} ({nuid}): unsupported Node__Kind "{nkind}"')
                if nkind == 'ProfileSweepInstance':
                    ref = n.get('Node__RefValeId')
                    if not ref or ref not in items_by_id or items_by_id[ref].get('Item__Tier') != 'profile':
                        errors.append(f'{vale_id} ({nuid}): ProfileSweepInstance Node__RefValeId "{ref}" must resolve to a profile item')
                    swp = n.get('Node__Sweep')
                    if not isinstance(swp, dict):
                        errors.append(f'{vale_id} ({nuid}): ProfileSweepInstance missing Node__Sweep object')
                    else:
                        s_pt = swp.get('Sweep__StartSuMm')
                        e_pt = swp.get('Sweep__EndSuMm')
                        if not (isinstance(s_pt, list) and len(s_pt) == 3 and isinstance(e_pt, list) and len(e_pt) == 3):
                            errors.append(f'{vale_id} ({nuid}): Sweep__StartSuMm and Sweep__EndSuMm must be 3-element arrays')
                        else:
                            dx, dy, dz = float(e_pt[0]) - float(s_pt[0]), float(e_pt[1]) - float(s_pt[1]), float(e_pt[2]) - float(s_pt[2])
                            slen = math.sqrt(dx * dx + dy * dy + dz * dz)
                            if slen < 0.5:
                                errors.append(f'{vale_id} ({nuid}): degenerate sweep length {slen:.3f} mm (< 0.5 mm)')
                            else:
                                ax, ay, az = dx / slen, dy / slen, dz / slen
                                for pkey in ('Sweep__StartCutPlane', 'Sweep__EndCutPlane'):
                                    pl = swp.get(pkey)
                                    if isinstance(pl, dict):
                                        nv = pl.get('NormalSuVector')
                                        pt = pl.get('PointSuMm')
                                        if not (isinstance(pt, list) and len(pt) == 3 and isinstance(nv, list) and len(nv) == 3):
                                            errors.append(f'{vale_id} ({nuid}): {pkey} requires 3D PointSuMm and NormalSuVector')
                                        else:
                                            nlen = math.sqrt(float(nv[0]) ** 2 + float(nv[1]) ** 2 + float(nv[2]) ** 2)
                                            if nlen < 1e-6 or abs((ax * float(nv[0]) + ay * float(nv[1]) + az * float(nv[2])) / nlen) < 0.05:
                                                errors.append(f'{vale_id} ({nuid}): {pkey} normal is zero or nearly parallel to sweep axis (|denom| < 0.05)')

            mechs = ((adoc.get('DetailAssembly__Record__Kinematics') or {}).get('Kinematics__Mechanisms')) or []
            for m in mechs:
                if not isinstance(m, dict):
                    continue
                mtype = m.get('Mech__Type')
                mid   = m.get('Mech__Id') or mtype or '?'
                if mtype and mtype not in valid_mech_types:
                    errors.append(f'{vale_id} ({mid}): unsupported Mech__Type "{mtype}"')
                for ukey in ('Mech__MotorBodyNodeUid', 'Mech__SashBracketNodeUid', 'Mech__BaseGimbalNodeUid',
                             'Mech__SashClevisNodeUid', 'Mech__OuterBarrelNodeUid', 'Mech__ThreadedSpindleNodeUid'):
                    ref_uid = m.get(ukey)
                    if ref_uid and ref_uid not in uid_set:
                        errors.append(f'{vale_id} ({mid}): {ukey} "{ref_uid}" not found in Nodes')
                for link_uid in (m.get('Mech__ChainLinkNodeUids') or []):
                    if link_uid and link_uid not in uid_set:
                        errors.append(f'{vale_id} ({mid}): chain link uid "{link_uid}" not found in Nodes')

            cfg_blk = adoc.get('DetailAssembly__Record__Configurator') or {}
            etype   = cfg_blk.get('Configurator__EngineType')
            if etype and etype not in valid_cfg_types:
                errors.append(f'{vale_id}: unsupported Configurator__EngineType "{etype}"')

    return len(errors) == 0, errors

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | CLI Entrypoint
# -----------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description='Seed, index, and validate ValeVision Detail Library Object Library 2.1.')
    parser.add_argument('command', choices=['seed', 'index', 'validate'], nargs='?', default='index')
    parser.add_argument('--root', dest='root', default=None, help='Optional Object Library root directory (e.g. a sandbox copy).')
    args = parser.parse_args()
    target_root = Path(args.root).resolve() if args.root else None

    if args.command == 'seed':
        seed_schemas_and_register()
        seed_resources()
        seed_window_components_and_products()
        seed_window_assemblies_and_family()
        idx = build_master_index()
        ok, errs = validate_object_library()
        print(f'Seeded Object Library: {len(idx["ObjectLibrary__MasterIndex__Items"])} items, {len(idx["ObjectLibrary__MasterIndex__Resources"])} resources. Valid={ok}')
        for e in errs:
            print('  ERROR:', e)
        return 0 if ok else 1

    if args.command == 'index':
        idx = build_master_index(target_root)
        print(f'Indexed {len(idx["ObjectLibrary__MasterIndex__Items"])} items.')
        return 0

    ok, errs = validate_object_library(target_root)
    print(f'Validation: ok={ok} ({len(errs)} issues)')
    for e in errs:
        print('  ERROR:', e)
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
