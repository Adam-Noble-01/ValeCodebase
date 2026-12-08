#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - TOOLS - OBJECT LIBRARY, SKETCHUP & SERVER
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Tools__LibraryAndSu__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Object Library 2.1 read/upsert/validate tools, two-way SketchUp
#              2027 authoring/reconstruction tools, and VirtualServerManager
#              compare/push/collect wrappers
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import Na__DetailLibraryMcp__Server__Core__ as Na__Core
import Na__DetailLibraryMcp__Tools__LiveApp__ as Na__LiveApp
from Na__DetailLibraryMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError


# -----------------------------------------------------------------------------
# REGION | Helpers
# -----------------------------------------------------------------------------

def _fs_path(path: Path | str) -> Path:
    fn = getattr(Na__Core, 'Na__FsPath', None)
    if callable(fn):
        return fn(path)
    raw = str(path)
    if os.name != 'nt' or raw.startswith('\\\\?\\'):
        return Path(raw)
    abs_str = os.path.abspath(raw)
    if len(abs_str) < 230:
        return Path(abs_str)
    if abs_str.startswith('\\\\'):
        return Path('\\\\?\\UNC\\' + abs_str[2:])
    return Path('\\\\?\\' + abs_str)


def _read_json(path: Path) -> dict:
    return json.loads(_fs_path(path).read_text(encoding='utf-8'))


def _library_root_for(target: str) -> Path:
    if target == 'real':
        return Na__Core.NA_OBJ_LIB_DIR
    sb_lib = Na__LiveApp.Na__Sandbox__ObjectLibraryDir()
    if _fs_path(sb_lib).is_dir():
        return sb_lib
    return Na__Core.NA_OBJ_LIB_DIR


def _load_master_index(lib_root: Path) -> dict:
    p = lib_root / 'ObjectLibrary__MasterIndex__.json'
    if not _fs_path(p).is_file():
        raise Na__ToolError(f'ObjectLibrary__MasterIndex__.json not found under {lib_root}.')
    return _read_json(p)


def _dir_has_ext(dir_path: Path, exts: tuple[str, ...]) -> bool:
    fp = _fs_path(dir_path)
    if not fp.is_dir():
        return False
    lowered = tuple(e.lower() for e in exts)
    return any(p.name.lower().endswith(lowered) and p.is_file() for p in fp.iterdir())


def _today_uk() -> str:
    months = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
    t = time.localtime()
    return f'{t.tm_mday:02d}-{months[t.tm_mon - 1]}-{t.tm_year}'

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Status & Library Inspection Tools
# -----------------------------------------------------------------------------

@Na__Tool(
    'vvdl_status',
    'Detail Library Status',
    'Returns ValeVision Detail Library version, Object Library 2.1 tier counts, sandbox testing server status, open SketchUp 2027 windows, and Playwright readiness.',
    read_only=True
)
def Na__Tool__Status(_args: dict) -> dict:
    idx = _load_master_index(Na__Core.NA_OBJ_LIB_DIR)
    items = idx.get('ObjectLibrary__MasterIndex__Items') or []
    counts: dict[str, int] = {}
    for it in items:
        tier = str(it.get('Item__Tier') or 'unknown')
        counts[tier] = counts.get(tier, 0) + 1

    res_count = len(idx.get('ObjectLibrary__MasterIndex__Resources') or [])

    try:
        import playwright  # noqa: F401
        pw_ok = True
    except ImportError:
        pw_ok = False

    su_wins = [{'pid': w['pid'], 'port': w['port'], 'sketchupVersion': w['sketchupVersion']} for w in Na__Core.Na__SketchUp__ListWindows()]
    return Na__Result__Data({
        'appVersion'         : Na__Core.Na__App__Version(),
        'appDir'             : str(Na__Core.NA_APP_DIR),
        'objectLibraryItems' : len(items),
        'tierCounts'         : counts,
        'resourceCount'      : res_count,
        'sandbox'            : Na__LiveApp.Na__Sandbox__Describe(),
        'sketchupWindows'    : su_wins,
        'playwrightReady'    : pw_ok
    })


@Na__Tool(
    'vvdl_library_list',
    'List Object Library 2.1 Items',
    'Lists indexed items in 10__ObjectLibrary__ValeStandards filtered by tier, shelf, status, or search query.',
    {
        'target' : {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Default real (or sandbox when running).'},
        'tier'   : {'type': 'string', 'enum': ['all', 'resource', 'component', 'product', 'profile', 'assembly', 'family']},
        'shelf'  : {'type': 'string'},
        'status' : {'type': 'string'},
        'query'  : {'type': 'string'}
    },
    read_only=True
)
def Na__Tool__LibraryList(args: dict) -> dict:
    lib_root = _library_root_for(args.get('target') or 'real')
    tier     = (args.get('tier') or 'all').lower()
    shelf    = (args.get('shelf') or '').strip().lower()
    status   = (args.get('status') or '').strip().lower()
    query    = (args.get('query') or '').strip().lower()

    results = []
    if tier in ('all', 'resource'):
        res_path = lib_root / '01__Resources' / 'ObjectLibrary__Resources__CoreCatalogue__.json'
        if _fs_path(res_path).is_file():
            rdoc = _read_json(res_path)
            for r in (rdoc.get('ObjectLibrary__Resources__Items') or rdoc.get('ObjectLibrary__Resources__Records') or rdoc.get('Resources__Catalogue__Items') or []):
                hay = f"{r.get('Resource__Id', '')} {r.get('Resource__ValeId', '')} {r.get('Resource__Name', '')} {r.get('Resource__Group', '')}".lower()
                if query and query not in hay:
                    continue
                if tier == 'resource':
                    results.append(r)

    if tier != 'resource':
        idx = _load_master_index(lib_root)
        for it in (idx.get('ObjectLibrary__MasterIndex__Items') or []):
            if tier != 'all' and str(it.get('Item__Tier') or '').lower() != tier:
                continue
            if shelf and str(it.get('Item__Shelf') or '').lower() != shelf:
                continue
            if status and str(it.get('Item__Status') or '').lower() != status:
                continue
            if query:
                hay = json.dumps(it, ensure_ascii=False).lower()
                if query not in hay:
                    continue
            results.append(it)

    return Na__Result__Data({'target': args.get('target') or 'real', 'count': len(results), 'items': results})


@Na__Tool(
    'vvdl_library_get',
    'Get Object Library Record',
    'Reads the full JSON record for any Vale__Id (such as 21_1001, 21_1002, 20_1001, 30_1001, or RES-MAT-ACCOYA).',
    {
        'vale_id' : {'type': 'string', 'description': 'Vale__Id of the resource, component, product, assembly, or family.'},
        'target'  : {'type': 'string', 'enum': ['sandbox', 'real']}
    },
    required=['vale_id'],
    read_only=True
)
def Na__Tool__LibraryGet(args: dict) -> dict:
    vale_id  = str(args['vale_id']).strip()
    lib_root = _library_root_for(args.get('target') or 'real')

    if vale_id.startswith('RES-'):
        idx = _load_master_index(lib_root)
        hit = next((r for r in (idx.get('ObjectLibrary__MasterIndex__Resources') or []) if r.get('Resource__Id') == vale_id), None)
        if not hit:
            raise Na__ToolError(f'Resource {vale_id} not found.')
        return Na__Result__Data({'vale_id': vale_id, 'tier': 'resource', 'record': hit})

    idx = _load_master_index(lib_root)
    hit = next((it for it in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if it.get('Item__ValeId') == vale_id), None)
    if not hit:
        raise Na__ToolError(f'Item {vale_id} not found in ObjectLibrary__MasterIndex__.json.')
    rel_data = hit.get('Item__DataPath') or hit.get('Item__RecordPath')
    rec_file = lib_root / rel_data
    if not _fs_path(rec_file).is_file():
        raise Na__ToolError(f'Record file missing on disk: {rec_file}')
    return Na__Result__Data({
        'vale_id'     : vale_id,
        'index_entry' : hit,
        'record_path' : str(rec_file),
        'record'      : _read_json(rec_file)
    })


@Na__Tool(
    'vvdl_validate',
    'Validate Object Library & App Syntax',
    'Runs DetailLibrary__BuildUtil__ObjectLibrary__.py validate to verify schemas, cross-references, and house-style JSON.',
    {
        'target' : {'type': 'string', 'enum': ['sandbox', 'real']}
    },
    read_only=True
)
def Na__Tool__Validate(args: dict) -> dict:
    target = args.get('target') or 'real'
    lib_root = _library_root_for(target)
    cmd = [sys.executable, '-B', str(Na__Core.NA_BUILD_UTIL_FILE), 'validate']
    if target == 'sandbox':
        cmd.extend(['--root', str(lib_root)])
    flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    proc = subprocess.run(
        cmd,
        cwd=str(Na__Core.NA_APP_DIR),
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding='utf-8',
        timeout=30,
        creationflags=flags
    )
    return Na__Result__Data({
        'target'   : target,
        'root'     : str(lib_root),
        'valid'    : proc.returncode == 0,
        'exitCode' : proc.returncode,
        'output'   : ((proc.stdout or '') + (proc.stderr or '')).strip()
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Upsert Tools (Columnified House JSON)
# -----------------------------------------------------------------------------

def _require_write_target(args: dict) -> Path:
    target = args.get('target') or 'sandbox'
    if target == 'real':
        if not args.get('confirm_real_data'):
            raise Na__ToolError(
                'Writing to the real mirror requires confirm_real_data: true.',
                'Test on target: "sandbox" first, or pass confirm_real_data: true when Adam has asked to save to the real library.'
            )
        return Na__Core.NA_OBJ_LIB_DIR
    sb_lib = Na__LiveApp.Na__Sandbox__ObjectLibraryDir()
    if not _fs_path(sb_lib).is_dir():
        raise Na__ToolError('Sandbox Object Library is not prepared yet.', 'Call vvdl_sandbox_start first, or write to real with confirm_real_data: true.')
    return sb_lib


def _default_series_for(vale_id: str, tier: str) -> str:
    vid = vale_id.strip()
    t   = tier.lower()
    if vid.startswith('44_3') or (t == 'assembly' and vid.startswith('44_')):
        return '44_3000__RoofVentAssemblies'
    if vid.startswith('44_2') or (t == 'profile' and vid.startswith(('44_', 'PRF-'))):
        return '44_2000__RoofVentProfiles'
    if vid.startswith('44_'):
        return '44_1000__RoofVentComponents'
    if vid.startswith('45_2') or (t == 'profile' and vid.startswith('45_')):
        return '45_2000__LanternGlazeBars'
    if vid.startswith('45_'):
        return '45_1000__LanternGlazeBarComponents'
    if vid.startswith('46_'):
        return '46_1000__LanternBaseFrame'
    if vid.startswith('47_2') or (t == 'profile' and vid.startswith('47_')):
        return '47_2000__LanternRidgeProfiles'
    if vid.startswith('47_'):
        return '47_1000__LanternRidgeComponents'
    if vid.startswith('48_'):
        return '48_2000__LanternHipProfiles'
    if vid.startswith('49_'):
        return '49_1000__LanternInternalTrims'
    if vid.startswith('50_'):
        return '50_1000__RoofFinialsCrestings'
    if vid.startswith('52_'):
        return '52_1000__RainwaterComponents'
    if vid.startswith('53_'):
        return '53_1000__RainwaterAssemblies'
    if t == 'product' or vid.startswith(('30_', 'PRD-')):
        return '30_1000__IronmongeryHardware'
    if t == 'assembly' or vid.startswith(('21_', 'ASM-')):
        return '21_1000__WindowArrangements'
    if t == 'profile':
        return '44_2000__RoofVentProfiles'
    return '20_1000__WindowComponents'


@Na__Tool(
    'vvdl_asset_upsert',
    'Create or Update Detail Asset (Component / Product / Profile)',
    'Writes a Component, Product, or 2D Profile record in columnified house-style JSON and updates ObjectLibrary__MasterIndex__.json.',
    {
        'vale_id'           : {'type': 'string'},
        'tier'              : {'type': 'string', 'enum': ['component', 'product', 'profile']},
        'series_folder'     : {'type': 'string'},
        'slug'              : {'type': 'string'},
        'record'            : {'type': 'object', 'description': 'Full or partial DetailAsset__Record__* dictionary.'},
        'target'            : {'type': 'string', 'enum': ['sandbox', 'real']},
        'confirm_real_data' : {'type': 'boolean'}
    },
    required=['vale_id', 'record']
)
def Na__Tool__AssetUpsert(args: dict) -> dict:
    lib_root = _require_write_target(args)
    vale_id  = str(args['vale_id']).strip()
    idx      = _load_master_index(lib_root)
    items    = idx.get('ObjectLibrary__MasterIndex__Items') or []
    existing = next((it for it in items if it.get('Item__ValeId') == vale_id), None)

    if existing:
        rel_path = existing.get('Item__DataPath') or existing.get('Item__RecordPath')
        rec_file = lib_root / rel_path
        cur_doc  = _read_json(rec_file) if _fs_path(rec_file).is_file() else {}
        cur_doc.update(args['record'])
        doc = cur_doc
        tier = str(existing.get('Item__Tier') or args.get('tier') or 'component').lower()
    else:
        default_tier = 'profile' if vale_id.startswith(('PRF-', '44_2', '45_2', '46_1', '47_2', '48_2', '49_1')) else ('product' if vale_id.startswith(('30_', '50_', 'PRD-')) else 'component')
        tier = (args.get('tier') or default_tier).lower()
        slug = (args.get('slug') or 'DetailElement').strip()
        series = (args.get('series_folder') or _default_series_for(vale_id, tier)).strip()
        tier_dir = '06__Profiles' if tier == 'profile' else ('03__Products' if tier == 'product' else '02__Components')
        suffix   = 'ProfileData__.json' if tier == 'profile' else ('ProductData__.json' if tier == 'product' else 'ComponentData__.json')
        folder   = f'{vale_id}__{slug}'
        rel_path = f'{tier_dir}/{series}/{folder}/{folder}__{suffix}'
        rec_file = lib_root / rel_path
        doc      = args['record']

    Na__Core.Na__WriteHouseJson(rec_file, doc)
    ident   = doc.get('DetailAsset__Record__Identity') or {}
    spec    = doc.get('DetailAsset__Record__Specification') or {}
    prof    = doc.get('DetailAsset__Record__Profile2d') or {}
    pbounds = prof.get('Profile__BoundsMm') or {}
    src_dir = rec_file.parent / 'ServerData__SourceCadFiles'
    thumb_val = ident.get('Identity__ThumbnailUrl') or (existing.get('Item__ThumbnailUrl') if existing else None)
    eff_tier  = ident.get('Identity__Tier') or tier
    size_mm = [
        spec.get('Spec__WidthMm', pbounds.get('WidthAcrossMm', 0)),
        spec.get('Spec__DepthMm', pbounds.get('DepthOutwardMm', 0)),
        spec.get('Spec__HeightMm', prof.get('Profile__ReferenceStubLengthMm', 300.0) if eff_tier == 'profile' else 0)
    ]
    entry = {
        'Item__ValeId'       : vale_id,
        'Item__Tier'         : eff_tier,
        'Item__Name'         : ident.get('Identity__Name') or vale_id,
        'Item__Subtitle'     : spec.get('Spec__Summary') or ident.get('Identity__Summary') or '',
        'Item__Shelf'        : ident.get('Identity__Shelf') or ('Roof' if eff_tier == 'profile' or vale_id.startswith(('44_', '45_', '46_', '47_', '48_', '49_', '50_', '52_')) else 'Openings'),
        'Item__Collection'   : ident.get('Identity__Collection') or ('Roof Lantern' if eff_tier == 'profile' or vale_id.startswith(('44_', '45_', '46_', '47_', '48_', '49_')) else 'Doors and Windows'),
        'Item__Range'        : ident.get('Identity__Range') or ('Vale Roof System Opening Vents' if vale_id.startswith('44_') else 'Casement Window Details'),
        'Item__Status'       : ident.get('Identity__Status') or 'Under Review',
        'Item__ApprovedOn'   : ident.get('Identity__ApprovedOn') or _today_uk(),
        'Item__DataPath'     : rel_path,
        'Item__ThumbnailUrl' : thumb_val,
        'Item__SizeMm'       : size_mm,
        'Item__ResourceIds'  : spec.get('Spec__ResourceIds') or [],
        'Item__PartCount'    : 1,
        'Item__JointCount'   : 0,
        'Item__IsSubPart'    : bool(ident.get('Identity__IsSubPart')),
        'Item__HasSkpSource' : _dir_has_ext(src_dir, ('.skp',)),
        'Item__HasCadSource' : _dir_has_ext(src_dir, ('.dxf', '.dwg')),
        'Item__Keywords'     : ident.get('Identity__Keywords') or [vale_id.lower(), str(ident.get('Identity__Name') or '').lower()]
    }
    if existing:
        existing.update(entry)
    else:
        items.append(entry)
    idx['ObjectLibrary__MasterIndex__Items'] = items
    Na__Core.Na__WriteHouseJson(lib_root / 'ObjectLibrary__MasterIndex__.json', idx)
    return Na__Result__Data({'ok': True, 'vale_id': vale_id, 'record_path': rel_path, 'target': args.get('target') or 'sandbox'})


@Na__Tool(
    'vvdl_assembly_upsert',
    'Create or Update Detail Assembly',
    'Writes or merges a DetailAssembly__Record__* JSON file (Nodes, Kinematics, Callouts, Scenes) in house-style JSON and updates MasterIndex.',
    {
        'vale_id'           : {'type': 'string'},
        'series_folder'     : {'type': 'string'},
        'slug'              : {'type': 'string'},
        'record'            : {'type': 'object'},
        'target'            : {'type': 'string', 'enum': ['sandbox', 'real']},
        'confirm_real_data' : {'type': 'boolean'}
    },
    required=['vale_id', 'record']
)
def Na__Tool__AssemblyUpsert(args: dict) -> dict:
    lib_root = _require_write_target(args)
    vale_id  = str(args['vale_id']).strip()
    idx      = _load_master_index(lib_root)
    items    = idx.get('ObjectLibrary__MasterIndex__Items') or []
    existing = next((it for it in items if it.get('Item__ValeId') == vale_id), None)

    if existing:
        rel_path = existing.get('Item__DataPath') or existing.get('Item__RecordPath')
        rec_file = lib_root / rel_path
        cur_doc  = _read_json(rec_file) if _fs_path(rec_file).is_file() else {}
        cur_doc.update(args['record'])
        doc = cur_doc
    else:
        slug     = (args.get('slug') or 'DetailAssembly').strip()
        series   = (args.get('series_folder') or _default_series_for(vale_id, 'assembly')).strip()
        folder   = f'{vale_id}__{slug}'
        rel_path = f'04__Assemblies/{series}/{folder}/{folder}__AssemblyData__.json'
        rec_file = lib_root / rel_path
        doc      = args['record']

    Na__Core.Na__WriteHouseJson(rec_file, doc)
    ident      = doc.get('DetailAssembly__Record__Identity') or {}
    nodes      = doc.get('DetailAssembly__Record__Nodes') or []
    kin        = doc.get('DetailAssembly__Record__Kinematics') or {}
    joints     = [j for j in (kin.get('Kinematics__Joints') or []) if not j.get('Joint__IsVirtual')]
    part_nodes = [n for n in nodes if isinstance(n, dict) and n.get('Node__RefValeId')]
    cfg_blk    = doc.get('DetailAssembly__Record__Configurator') or {}
    cfg_refs   = [cfg_blk.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg_blk.get(k)]
    cfg_refs.extend([r for r in (cfg_blk.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r])
    src_dir    = rec_file.parent / 'ServerData__SourceCadFiles'
    thumb_val  = ident.get('Identity__ThumbnailUrl') or (existing.get('Item__ThumbnailUrl') if existing else None)
    entry = {
        'Item__ValeId'          : vale_id,
        'Item__Tier'            : 'assembly',
        'Item__Name'            : ident.get('Identity__Name') or vale_id,
        'Item__Subtitle'        : ident.get('Identity__Subtitle') or '',
        'Item__Shelf'           : ident.get('Identity__Shelf') or ('Roof' if vale_id.startswith(('44_', '53_')) else 'Openings'),
        'Item__Collection'      : ident.get('Identity__Collection') or ('Roof Lantern' if vale_id.startswith('44_') else 'Doors and Windows'),
        'Item__Range'           : ident.get('Identity__Range') or ('Vale Roof System Opening Vents' if vale_id.startswith('44_') else 'Casement Window Details'),
        'Item__Departments'     : ident.get('Identity__Departments') or [],
        'Item__Status'          : ident.get('Identity__Status') or 'Under Review',
        'Item__ApprovedOn'      : ident.get('Identity__ApprovedOn') or _today_uk(),
        'Item__DataPath'        : rel_path,
        'Item__ThumbnailUrl'    : thumb_val,
        'Item__PartCount'       : sum(int(n.get('Node__Quantity') or 1) for n in part_nodes),
        'Item__UniqueRefs'      : sorted({n['Node__RefValeId'] for n in part_nodes} | set(cfg_refs)),
        'Item__JointCount'      : len(joints),
        'Item__HasExplode'      : bool(kin.get('Kinematics__ExplodeEnabled')),
        'Item__HasConfigurator' : bool(cfg_blk.get('Configurator__Enabled')),
        'Item__HasSkpSource'    : _dir_has_ext(src_dir, ('.skp',)),
        'Item__HasCadSource'    : _dir_has_ext(src_dir, ('.dxf', '.dwg')),
        'Item__Keywords'        : ident.get('Identity__Keywords') or [vale_id.lower()]
    }
    if existing:
        existing.update(entry)
    else:
        items.append(entry)
    idx['ObjectLibrary__MasterIndex__Items'] = items
    Na__Core.Na__WriteHouseJson(lib_root / 'ObjectLibrary__MasterIndex__.json', idx)
    return Na__Result__Data({'ok': True, 'vale_id': vale_id, 'record_path': rel_path, 'target': args.get('target') or 'sandbox'})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Two-Way SketchUp 2027 Bridge Tools
# -----------------------------------------------------------------------------

@Na__Tool(
    'vvdl_sketchup_audit',
    'Pre-Flight Audit of SketchUp Selection/Definition for Detail Library',
    'Read-only check of a SketchUp 2027 component or assembly before exporting: inspects 00__OriginPoint markers, NN_NNNN part codes, mirrored instances, ROT### hinge vectors and swing directions, MAT### face materials, and MTE### edge colours.',
    {
        'instance_id'     : {'type': 'integer'},
        'definition_name' : {'type': 'string'},
        'pid'             : {'type': 'integer'}
    },
    read_only=True
)
def Na__Tool__SketchUpAudit(args: dict) -> dict:
    payload = {k: v for k, v in args.items() if k != 'pid' and v is not None}
    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__AuditForDetailLibrary(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'))
    return Na__Result__Data({'sketchupAudit': res})


@Na__Tool(
    'vvdl_sketchup_export_part',
    'Export SketchUp Component/Product to Detail Library',
    'Calls Na__ComponentEditorTools::Na__McpDetailLibrary inside a live SketchUp 2027 window to export a component/product to house-style DetailAsset JSON + co-located .skp (defaults to status "Under Review").',
    {
        'vale_id'           : {'type': 'string'},
        'tier'              : {'type': 'string', 'enum': ['component', 'product']},
        'instance_id'       : {'type': 'integer'},
        'definition_name'   : {'type': 'string'},
        'slug'              : {'type': 'string'},
        'name'              : {'type': 'string'},
        'series_folder'     : {'type': 'string'},
        'shelf'             : {'type': 'string'},
        'collection'        : {'type': 'string'},
        'range'             : {'type': 'string'},
        'summary'           : {'type': 'string'},
        'geometry_note'     : {'type': 'string'},
        'resource_ids'      : {'type': 'array', 'items': {'type': 'string'}},
        'keywords'          : {'type': 'array', 'items': {'type': 'string'}},
        'status'            : {'type': 'string', 'description': 'Governance status (defaults to Under Review).'},
        'is_sub_part'       : {'type': 'boolean'},
        'save_skp'          : {'type': 'boolean'},
        'pid'               : {'type': 'integer', 'description': 'Optional SketchUp process ID.'},
        'target'            : {'type': 'string', 'enum': ['sandbox', 'real']},
        'confirm_real_data' : {'type': 'boolean'}
    }
)
def Na__Tool__SketchUpExportPart(args: dict) -> dict:
    lib_root = _require_write_target(args)
    payload  = {k: v for k, v in args.items() if k not in ('pid', 'target', 'confirm_real_data') and v is not None}
    payload['library_root'] = str(lib_root).replace('\\', '/')
    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ExportDetailAsset(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'))
    return Na__Result__Data({'sketchupExport': res})


@Na__Tool(
    'vvdl_sketchup_export_profile',
    'Export SketchUp 2D Cross-Section Profile to Detail Library (06__Profiles)',
    'Exports a flat Z=0 cross-section face or vertical +Z extruded profile anchored at 00__OriginPoint (03 - Datum) into 06__Profiles/<Series>/<ValeId>__<Slug>__ProfileData__.json with CCW outer loops, CW inner chamber holes, ear-clipped triangles, 300mm +Z Geometry3d stub, Views2d__TopPlan, Lantern Na__Asset__Plan2D__Top compatibility, and co-located .skp.',
    {
        'vale_id'           : {'type': 'string'},
        'instance_id'       : {'type': 'integer'},
        'definition_name'   : {'type': 'string'},
        'slug'              : {'type': 'string'},
        'name'              : {'type': 'string'},
        'series_folder'     : {'type': 'string'},
        'shelf'             : {'type': 'string'},
        'collection'        : {'type': 'string'},
        'range'             : {'type': 'string'},
        'summary'           : {'type': 'string'},
        'geometry_note'     : {'type': 'string'},
        'resource_ids'      : {'type': 'array', 'items': {'type': 'string'}},
        'keywords'          : {'type': 'array', 'items': {'type': 'string'}},
        'slot_tag'          : {'type': 'string'},
        'slot_tags'         : {'type': 'object'},
        'default_face_mat'  : {'type': 'string'},
        'default_edge_mat'  : {'type': 'string'},
        'reference_stub_mm' : {'type': 'number'},
        'status'            : {'type': 'string', 'description': 'Governance status (defaults to Under Review).'},
        'is_sub_part'       : {'type': 'boolean'},
        'save_skp'          : {'type': 'boolean'},
        'pid'               : {'type': 'integer', 'description': 'Optional SketchUp process ID.'},
        'target'            : {'type': 'string', 'enum': ['sandbox', 'real']},
        'confirm_real_data' : {'type': 'boolean'}
    }
)
def Na__Tool__SketchUpExportProfile(args: dict) -> dict:
    lib_root = _require_write_target(args)
    payload  = {k: v for k, v in args.items() if k not in ('pid', 'target', 'confirm_real_data') and v is not None}
    payload['library_root'] = str(lib_root).replace('\\', '/')
    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ExportDetailProfile(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'))
    return Na__Result__Data({'sketchupProfileExport': res})


@Na__Tool(
    'vvdl_sketchup_export_assembly',
    'Export SketchUp Assembly to Detail Library',
    'Exports a parent SketchUp assembly container (decomposing discrete child parts, swept 06__Profiles members, transforms, and ROT### hinge axes) into DetailAssembly JSON + co-located .skp.',
    {
        'vale_id'           : {'type': 'string'},
        'instance_id'       : {'type': 'integer'},
        'definition_name'   : {'type': 'string'},
        'slug'              : {'type': 'string'},
        'name'              : {'type': 'string'},
        'series_folder'     : {'type': 'string'},
        'shelf'             : {'type': 'string'},
        'collection'        : {'type': 'string'},
        'range'             : {'type': 'string'},
        'subtitle'          : {'type': 'string'},
        'keywords'          : {'type': 'array', 'items': {'type': 'string'}},
        'status'            : {'type': 'string', 'description': 'Governance status (defaults to Under Review).'},
        'save_skp'          : {'type': 'boolean'},
        'pid'               : {'type': 'integer'},
        'target'            : {'type': 'string', 'enum': ['sandbox', 'real']},
        'confirm_real_data' : {'type': 'boolean'}
    }
)
def Na__Tool__SketchUpExportAssembly(args: dict) -> dict:
    lib_root = _require_write_target(args)
    payload  = {k: v for k, v in args.items() if k not in ('pid', 'target', 'confirm_real_data') and v is not None}
    payload['library_root'] = str(lib_root).replace('\\', '/')
    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ExportDetailAssembly(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'), timeout_s=120.0)
    return Na__Result__Data({'sketchupAssemblyExport': res})


@Na__Tool(
    'vvdl_sketchup_build_from_library',
    'Reconstruct Detail Library Asset or Assembly in SketchUp',
    'Two-way parity tool: reads any Vale__Id from Detail Library and reconstructs editable SketchUp ComponentDefinitions, MAT/MTE materials, styled edges, ROT### hinge helpers, and nested instances in one undo step.',
    {
        'vale_id'         : {'type': 'string', 'description': 'Vale__Id to reconstruct in SketchUp (e.g. 21_1001, 21_1002, 20_1001).'},
        'target'          : {'type': 'string', 'enum': ['sandbox', 'real']},
        'place_in_model'  : {'type': 'boolean'},
        'save_source_skp' : {'type': 'boolean'},
        'origin_mm'       : {'type': 'array', 'items': {'type': 'number'}},
        'pid'             : {'type': 'integer'}
    },
    required=['vale_id']
)
def Na__Tool__SketchUpBuildFromLibrary(args: dict) -> dict:
    lib_root = _library_root_for(args.get('target') or 'real')
    payload  = {
        'library_root'    : str(lib_root).replace('\\', '/'),
        'vale_id'         : str(args['vale_id']).strip(),
        'place_in_model'  : args.get('place_in_model', True),
        'save_source_skp' : args.get('save_source_skp', False)
    }
    if 'origin_mm' in args:
        payload['origin_mm'] = args['origin_mm']
    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ImportDetailToSketchUp(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'), timeout_s=120.0)
    return Na__Result__Data({'sketchupImport': res})


def Na__ResolveLibraryPathsForPlace(vale_id: str, target: str = 'real') -> dict:
    """Resolve a Vale__Id to its JSON record and co-located .skp via Windows MAX_PATH-safe Na__FsPath."""
    clean_id = str(vale_id or '').strip()
    if not clean_id:
        raise Na__ToolError('vale_id is required.')
    eff_target = (target or 'real').strip().lower()
    if eff_target not in ('real', 'sandbox'):
        raise Na__ToolError(f"Invalid target '{eff_target}'.", 'Use "real" or "sandbox".')

    lib_root = _library_root_for(eff_target)
    idx      = _load_master_index(lib_root)
    hit      = next((it for it in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if it.get('Item__ValeId') == clean_id), None)
    if not hit:
        raise Na__ToolError(
            f"Item '{clean_id}' not found in ObjectLibrary__MasterIndex__.json.",
            'Call vvdl_library_list to inspect indexed Vale__Ids.'
        )

    rel_data = hit.get('Item__DataPath') or hit.get('Item__RecordPath')
    if not rel_data:
        raise Na__ToolError(f"MasterIndex entry for '{clean_id}' has no Item__DataPath.")

    json_path = lib_root / rel_data
    if not _fs_path(json_path).is_file():
        raise Na__ToolError(f"Record JSON missing on disk for '{clean_id}': {json_path}")

    record_dir = json_path.parent
    src_dir    = record_dir / 'ServerData__SourceCadFiles'
    skp_path: Path | None = None

    # 1. Check Source__SketchUpFile declared in the record JSON
    rec_doc   = _read_json(json_path)
    src_block = rec_doc.get('DetailAsset__Record__SourceFiles') or rec_doc.get('DetailAssembly__Record__SourceFiles') or {}
    rel_skp   = str(src_block.get('Source__SketchUpFile') or '').strip()
    if rel_skp:
        cand = record_dir / rel_skp
        if _fs_path(cand).is_file():
            skp_path = cand

    # 2. Scan ServerData__SourceCadFiles/*.skp via Na__FsPath (\\?\) for >260..330+ char paths
    if skp_path is None:
        io_src_dir = _fs_path(src_dir)
        if io_src_dir.is_dir():
            skp_names = sorted(
                (p.name for p in io_src_dir.iterdir() if p.name.lower().endswith('.skp') and p.is_file()),
                key=lambda s: s.lower()
            )
            chosen_name = next(
                (n for n in skp_names if n.startswith(f'{clean_id}__') or n.startswith(record_dir.name)),
                skp_names[0] if skp_names else None
            )
            if chosen_name:
                cand = src_dir / chosen_name
                if _fs_path(cand).is_file():
                    skp_path = cand

    skp_exists      = bool(skp_path and _fs_path(skp_path).is_file())
    skp_str         = str(skp_path) if skp_exists else None
    definition_name = skp_path.stem if skp_exists else f'{record_dir.name}__'

    return {
        'vale_id'         : clean_id,
        'target'          : eff_target,
        'library_root'    : str(lib_root),
        'index_entry'     : hit,
        'json_path'       : str(json_path),
        'json_exists'     : True,
        'source_dir'      : str(src_dir),
        'skp_path'        : skp_str,
        'skp_exists'      : skp_exists,
        'skp_path_len'    : len(skp_str) if skp_str else 0,
        'definition_name' : definition_name
    }


@Na__Tool(
    'vvdl_sketchup_place',
    'Place Detail Library Asset or Assembly Directly Into SketchUp',
    'Places any Detail Library component, product, profile, or assembly directly into SketchUp 2027 in ONE undo step. Resolves >260-330+ char Windows MAX_PATH .skp files via Na__FsPath (\\\\?\\), stages a short temp copy (<80 chars) for SketchUp definitions.load, reuses already-loaded definitions, supports multi-placement in one call, parent_id nesting, orthonormal frames, scale, and tag assignment, and falls back to JSON rebuild when requested or when no .skp exists.',
    {
        'vale_id'    : {'type': 'string', 'description': 'Vale__Id to place in SketchUp (e.g. "52_1006", "47_1001", "49_1021").'},
        'source'     : {'type': 'string', 'enum': ['auto', 'skp', 'json'], 'description': 'Default "auto" (loads .skp if available, else JSON rebuild); "skp" requires co-located .skp; "json" forces JSON rebuild.'},
        'position'   : {'type': 'array', 'items': {'type': 'number'}, 'description': 'World placement position [x, y, z] in mm (default [0, 0, 0]).'},
        'positions'  : {
            'type'        : 'array',
            'description' : 'Optional list of placement dicts {position, rotation_z, x_axis, z_axis, scale, name, tag} to place multiple instances (e.g. 5x brackets) in ONE undo step.',
            'items'       : {
                'type'       : 'object',
                'properties' : {
                    'position'   : {'type': 'array', 'items': {'type': 'number'}},
                    'rotation_z' : {'type': 'number'},
                    'x_axis'     : {'type': 'array', 'items': {'type': 'number'}},
                    'z_axis'     : {'type': 'array', 'items': {'type': 'number'}},
                    'scale'      : {'type': 'number'},
                    'name'       : {'type': 'string'},
                    'tag'        : {'type': 'string'}
                }
            }
        },
        'rotation_z' : {'type': 'number', 'description': 'Rotation around local Z axis in degrees (default 0).'},
        'x_axis'     : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Optional 3D vector [x, y, z] defining local X axis (orthogonalised against z_axis).'},
        'z_axis'     : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Optional 3D vector [x, y, z] defining local Z axis (default [0, 0, 1]).'},
        'scale'      : {'type': 'number', 'description': 'Uniform scale factor (default 1.0).'},
        'parent_id'  : {'type': 'integer', 'description': 'Optional persistent_id of a parent Group or ComponentInstance to place inside (defaults to model.entities).'},
        'tag'        : {'type': 'string', 'description': 'Optional SketchUp tag (layer) name; created if missing and assigned to placed instances.'},
        'name'       : {'type': 'string', 'description': 'Optional instance name (defaults to component definition name).'},
        'pid'        : {'type': 'integer', 'description': 'Optional SketchUp process ID (from vvdl_status).'},
        'target'     : {'type': 'string', 'enum': ['real', 'sandbox'], 'description': 'Read-only library lookup target (default "real").'}
    },
    required=['vale_id']
)
def Na__Tool__SketchUpPlace(args: dict) -> dict:
    vale_id = str(args['vale_id']).strip()
    source  = (args.get('source') or 'auto').strip().lower()
    if source not in ('auto', 'skp', 'json'):
        raise Na__ToolError(f"Invalid source '{source}'.", 'Use "auto", "skp", or "json".')

    target   = (args.get('target') or 'real').strip().lower()
    resolved = Na__ResolveLibraryPathsForPlace(vale_id, target=target)

    if source == 'skp' and not resolved['skp_exists']:
        raise Na__ToolError(
            f"No source .skp file found for '{vale_id}' under {resolved['source_dir']}.",
            'Pass source: "auto" or source: "json" to rebuild from JSON instead.'
        )

    payload: dict = {
        'vale_id'         : vale_id,
        'source'          : source,
        'library_root'    : resolved['library_root'].replace('\\', '/'),
        'json_path'       : resolved['json_path'].replace('\\', '/'),
        'definition_name' : resolved['definition_name'],
    }
    if resolved['skp_path']:
        payload['skp_path'] = resolved['skp_path'].replace('\\', '/')

    for key in ('position', 'positions', 'rotation_z', 'x_axis', 'z_axis', 'scale', 'parent_id', 'tag', 'name'):
        if key in args and args[key] is not None:
            payload[key] = args[key]

    ruby = (
        "require 'json'; "
        f"params = JSON.parse({json.dumps(json.dumps(payload))}); "
        "Na__ComponentEditorTools::Na__McpDetailLibrary.place_from_library(params)"
    )
    res = Na__Core.Na__SketchUp__CallRuby(ruby, pid=args.get('pid'), timeout_s=120.0)
    return Na__Result__Data(res if isinstance(res, dict) else {'sketchupPlace': res})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Server Sync Wrappers & Reload
# -----------------------------------------------------------------------------

@Na__Tool(
    'vvdl_server_compare',
    'Compare Detail Library With Live Vale Server',
    'Runs VirtualServerManager SyncEngine compare for detaillibrary and server-api/Api__ValeVision__DetailLibrary (read-only).',
    read_only=True
)
def Na__Tool__ServerCompare(_args: dict) -> dict:
    c1, t1 = Na__Core.Na__Engine__Run(['compare', 'detaillibrary'])
    c2, t2 = Na__Core.Na__Engine__Run(['compare', 'server-api', '--scope', 'Api__ValeVision__DetailLibrary'])
    return Na__Result__Data({'webExit': c1, 'webOutput': t1, 'apiExit': c2, 'apiOutput': t2})


@Na__Tool(
    'vvdl_server_push',
    'Push Detail Library to Vale Server',
    'Runs SyncEngine push for detaillibrary and/or server-api/Api__ValeVision__DetailLibrary. Defaults to dry_run: true (plan only); passes --yes only when dry_run is false.',
    {
        'mapping' : {'type': 'string', 'enum': ['detaillibrary', 'server-api', 'web-detaillibrary', 'api-detaillibrary', 'both']},
        'dry_run' : {'type': 'boolean', 'description': 'Defaults to true. Set false only when Adam explicitly asks to push.'}
    }
)
def Na__Tool__ServerPush(args: dict) -> dict:
    dry_run = args.get('dry_run', True)
    raw_map = (args.get('mapping') or 'both').strip().lower()
    specs: list[tuple[str, list[str]]] = []
    if raw_map in ('both', 'detaillibrary', 'web-detaillibrary'):
        specs.append(('detaillibrary', ['push', 'detaillibrary']))
    if raw_map in ('both', 'server-api', 'api-detaillibrary'):
        specs.append(('server-api:Api__ValeVision__DetailLibrary', ['push', 'server-api', '--scope', 'Api__ValeVision__DetailLibrary']))
    outputs = {}
    for label, cmd in specs:
        if not dry_run:
            cmd.append('--yes')
        code, txt = Na__Core.Na__Engine__Run(cmd, timeout_s=180)
        outputs[label] = {'exitCode': code, 'dryRun': dry_run, 'output': txt}
    return Na__Result__Data(outputs)


@Na__Tool(
    'vvdl_server_collect',
    'Collect Detail Library UserData From Vale Server',
    'Runs SyncEngine collect for detaillibrary (50__UserData__DetailLibrary demos and share links server to PC). Defaults to dry_run: true (plan only); passes --yes only when dry_run is false.',
    {
        'dry_run' : {'type': 'boolean'}
    }
)
def Na__Tool__ServerCollect(args: dict) -> dict:
    dry_run = args.get('dry_run', True)
    cmd = ['collect', 'detaillibrary']
    if not dry_run:
        cmd.append('--yes')
    code, txt = Na__Core.Na__Engine__Run(cmd, timeout_s=180)
    return Na__Result__Data({'exitCode': code, 'dryRun': dry_run, 'output': txt})


@Na__Tool(
    'vvdl_reload_tools',
    'Hot-Reload Detail Library MCP Tools',
    'Reloads all Na__DetailLibraryMcp__Tools__*.py modules while keeping any active sandbox server and headless browser alive.'
)
def Na__Tool__ReloadTools(_args: dict) -> dict:
    return Na__Result__Data(Na__Core.Na__Tools__Reload())

# endregion -------------------------------------------------------------------
