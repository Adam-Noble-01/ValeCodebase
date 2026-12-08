#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API - SSOT PAYLOAD (STAMPS, OPENER FILTER, LEAN)
# =============================================================================
#
# FILE       : DetailLibrary__Api__SsotPayload__.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : What other Vale apps need to pull a detail from the Detail
#              Library (the single source of truth) without copying it: a
#              version stamp for every manifest item and bundle, the bundle's
#              opener filter (?opener=etr|manual) and lean bundles (?lean=1)
#              that send GLB copies instead of inline geometry arrays
# CREATED    : 08-Dec-2026
#
# DESCRIPTION:
# - CONTENT HASH: sha256 over "<ValeId>\0<sha256 of the file bytes>\n" lines,
#   sorted by ValeId, for the item's own record file and every asset in its
#   FULL hydration set, as they are on disk. The same for full, lean and any
#   opener; it changes when any part file changes. File hashes are cached per
#   (path, size, mtime), so a manifest reads each file once per process.
# - LEAN: an asset whose GLB pair exists and whose Geometry__GlbSha256.Source
#   still matches its inline arrays is sent without those arrays
#   (Geometry__Mode 'GlbLean'). Anything that fails a check is sent in full.
# - LIGHT ON THE SERVER: hashing and file reads only; the GLB copies are made
#   on the PC at publish time (60__Dev__WebBuildUtils GLB copy tool).
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 08-Dec-2026 - First version (Detail Library 0.7.15, roof vent SSOT job)
# - versionStamp, ?opener=, ?lean=1 for the Lantern Designer's roof vents.
# - ?exclude=<ValeIds or prefixes> (runtime contract v1.3 section 10).
#
# =============================================================================

from __future__ import annotations

import hashlib
import json
import re
import threading
from pathlib import Path

import DetailLibrary__Api__Core__ as dl_core

BASE_STATIC_URL      = '/detail-library/10__ObjectLibrary__ValeStandards'
OPENER_VALUES        = ('etr', 'manual')
LEAN_STRIP_GEOMETRY  = ('Geometry__VerticesMm', 'Geometry__Normals', 'Geometry__Uvs', 'Geometry__Faces', 'Geometry__Edges')
GLB_ARRAY_KEYS       = LEAN_STRIP_GEOMETRY                                      # <-- The arrays a GLB pair is made from (Source hash)
EXCLUDE_ENTRY        = re.compile(r'^\d{2}_\d{0,4}$')                           # <-- A ValeId (45_2031) or an id prefix (45_, 44_1)
EXCLUDE_MAX_ENTRIES  = 64
SCHEMA_SNIFF_BYTES   = 4096
SCHEMA_PATTERN       = re.compile(r'"Detail(?:Assembly|Asset|Family)__Record__Schema"\s*:\s*"([^"]+)"')

_cache_lock  = threading.Lock()
_file_hashes : dict[str, tuple[int, int, str]] = {}                             # <-- path -> (size, mtime_ns, sha256)
_record_refs : dict[str, tuple[int, int, list[str]]] = {}                       # <-- path -> (size, mtime_ns, refs)
_schemas     : dict[str, tuple[int, int, str]] = {}                             # <-- path -> (size, mtime_ns, schema)


# -----------------------------------------------------------------------------
# REGION | Cached File Facts
# -----------------------------------------------------------------------------

def _stat_key(path: Path) -> tuple[int, int] | None:
    try:
        st = dl_core.fs_path(path).stat()
    except OSError:
        return None
    return st.st_size, st.st_mtime_ns


def file_sha256(path: Path) -> str | None:
    """sha256 of a file's bytes, cached until its size or modified time changes."""
    key = _stat_key(path)
    if key is None:
        return None
    sp = str(path)
    with _cache_lock:
        hit = _file_hashes.get(sp)
        if hit and hit[0] == key[0] and hit[1] == key[1]:
            return hit[2]
    digest = hashlib.sha256()
    try:
        with open(dl_core.fs_path(path), 'rb') as fh:
            for chunk in iter(lambda: fh.read(1 << 20), b''):
                digest.update(chunk)
    except OSError:
        return None
    out = digest.hexdigest()
    with _cache_lock:
        _file_hashes[sp] = (key[0], key[1], out)
    return out


def record_schema(path: Path) -> str:
    """The record's schema string, read from the first few KB only (heavy asset files are megabytes)."""
    key = _stat_key(path)
    if key is None:
        return ''
    sp = str(path)
    with _cache_lock:
        hit = _schemas.get(sp)
        if hit and hit[0] == key[0] and hit[1] == key[1]:
            return hit[2]
    try:
        with open(dl_core.fs_path(path), 'rb') as fh:
            head = fh.read(SCHEMA_SNIFF_BYTES).decode('utf-8', errors='replace')
    except OSError:
        return ''
    m = SCHEMA_PATTERN.search(head)
    out = m.group(1) if m else ''
    with _cache_lock:
        _schemas[sp] = (key[0], key[1], out)
    return out


def assembly_record_refs(record: dict | None) -> list[str]:
    """Every ValeId an assembly record pulls in: its nodes, configurator bar refs and extra refs."""
    if not isinstance(record, dict):
        return []
    nodes = record.get('DetailAssembly__Record__Nodes') or []
    refs = [n.get('Node__RefValeId') for n in nodes if isinstance(n, dict) and n.get('Node__RefValeId')]
    cfg = record.get('DetailAssembly__Record__Configurator') or {}
    if isinstance(cfg, dict):
        refs.extend([cfg.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg.get(k)])
        refs.extend([r for r in (cfg.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r])
    return [str(r) for r in refs]


def _cached_record_refs(path: Path) -> list[str]:
    key = _stat_key(path)
    if key is None:
        return []
    sp = str(path)
    with _cache_lock:
        hit = _record_refs.get(sp)
        if hit and hit[0] == key[0] and hit[1] == key[1]:
            return list(hit[2])
    refs = assembly_record_refs(dl_core.read_json_file(path))
    with _cache_lock:
        _record_refs[sp] = (key[0], key[1], refs)
    return list(refs)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Version Stamp
# -----------------------------------------------------------------------------

def hydration_closure(item: dict, items_by_id: dict, lib_root: Path, record: dict | None = None) -> dict[str, Path]:
    """ValeId -> record file for the item and everything its full bundle hydrates (any tier)."""
    out: dict[str, Path] = {}
    vid = str(item.get('Item__ValeId') or '')
    own = lib_root / str(item.get('Item__DataPath') or '')
    out[vid] = own
    tier = item.get('Item__Tier')

    def add_assembly_children(asm_item: dict, asm_path: Path, asm_record: dict | None) -> None:
        refs = set(asm_item.get('Item__UniqueRefs') or [])
        refs |= set(assembly_record_refs(asm_record) if asm_record is not None else _cached_record_refs(asm_path))
        for ref_id in sorted(refs):
            ref_entry = items_by_id.get(ref_id)
            if ref_entry and ref_id not in out:
                out[ref_id] = lib_root / str(ref_entry.get('Item__DataPath') or '')

    if tier == 'assembly':
        add_assembly_children(item, own, record)
    elif tier == 'family':
        for ref_id in item.get('Item__UniqueRefs') or []:
            ref_entry = items_by_id.get(ref_id)
            if not ref_entry or ref_id in out:
                continue
            child_path = lib_root / str(ref_entry.get('Item__DataPath') or '')
            out[ref_id] = child_path
            add_assembly_children(ref_entry, child_path, None)
    return out


def content_sha256(closure: dict[str, Path]) -> str:
    lines = []
    for vid in sorted(closure):
        fh = file_sha256(closure[vid]) or 'missing'
        lines.append(f'{vid}\0{fh}\n')
    return hashlib.sha256(''.join(lines).encode('utf-8')).hexdigest()


def version_stamp(item: dict, items_by_id: dict, lib_root: Path, record: dict | None = None) -> dict:
    """{ ValeId, ContentSha256, ApprovedOn, Status, SchemaVersion } (Lantern R16: a saved design records it)."""
    closure = hydration_closure(item, items_by_id, lib_root, record)
    own = closure.get(str(item.get('Item__ValeId') or ''))
    return {
        'ValeId'        : item.get('Item__ValeId') or '',
        'ContentSha256' : content_sha256(closure),
        'ApprovedOn'    : item.get('Item__ApprovedOn') or '',
        'Status'        : item.get('Item__Status') or '',
        'SchemaVersion' : record_schema(own) if own is not None else ''
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Opener Filter (?opener=etr|manual)
# -----------------------------------------------------------------------------

def opener_asset_refs(record: dict | None) -> dict | None:
    """Configurator__OpenerAssetRefs { common, etr, manual } from the assembly's configurator, or None."""
    if not isinstance(record, dict):
        return None
    cfg = record.get('DetailAssembly__Record__Configurator') or {}
    refs = cfg.get('Configurator__OpenerAssetRefs') if isinstance(cfg, dict) else None
    return refs if isinstance(refs, dict) else None


def apply_opener_filter(record: dict | None, assets: dict, opener: str) -> dict:
    """Drop assets listed only under the other opener(s). Returns the bundle's 'opener' report; mutates assets."""
    report = {'Requested': opener, 'Applied': False, 'Excluded': []}
    refs = opener_asset_refs(record)
    if refs is None:
        return report
    keep = {str(r) for r in (refs.get('common') or [])} | {str(r) for r in (refs.get(opener) or [])}
    other = set()
    for key, lst in refs.items():
        if key in ('common', opener) or not isinstance(lst, list):
            continue
        other |= {str(r) for r in lst}
    excluded = sorted(r for r in other - keep if r in assets)
    for r in excluded:
        assets.pop(r, None)
    report['Applied'] = True
    report['Excluded'] = excluded
    return report


def parse_exclude(raw: str | None) -> list[str] | None:
    """?exclude=45_,47_,44_1004 -> ['45_', '47_', '44_1004']; [] when absent or empty; None when any entry is bad."""
    entries = [e.strip() for e in (raw or '').split(',') if e.strip()]
    if len(entries) > EXCLUDE_MAX_ENTRIES or not all(EXCLUDE_ENTRY.match(e) for e in entries):
        return None
    return entries


def apply_exclude(assets: dict, entries: list[str], keep_id: str) -> dict:
    """Drop assets whose ValeId equals or starts with an entry (runtime contract v1.3 section 10). Returns the
    bundle's 'exclude' report; mutates assets. The detail's own record (keep_id) is never trimmed."""
    excluded = sorted(a for a in assets if a != keep_id and any(a.startswith(e) for e in entries))
    for a in excluded:
        assets.pop(a, None)
    return {'Requested': entries, 'Excluded': excluded}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Lean Bundles (?lean=1)
# -----------------------------------------------------------------------------

def geometry_source_sha256(geom: dict) -> str:
    """sha256 of the canonical inline arrays a GLB pair is made from (the GLB tool computes the same)."""
    canon = {k: geom.get(k) or [] for k in GLB_ARRAY_KEYS}
    payload = json.dumps(canon, separators=(',', ':'), sort_keys=True, ensure_ascii=True)
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()


def _static_url(rel: str) -> str:
    return f'{BASE_STATIC_URL}/{rel.lstrip("/")}'


def glb_pair_is_current(lib_root: Path, geom: dict) -> bool:
    """True when both GLB files exist inside the library, hash as recorded, and the arrays still match Source."""
    if not isinstance(geom, dict):
        return False
    hashes = geom.get('Geometry__GlbSha256')
    if not isinstance(hashes, dict):
        return False
    for url_key, hash_key in (('Geometry__GlbMeshUrl', 'Mesh'), ('Geometry__GlbLinesUrl', 'Lines')):
        rel = geom.get(url_key)
        if not isinstance(rel, str) or not rel or rel.startswith('/') or '..' in rel.replace('\\', '/').split('/'):
            return False
        path = lib_root / rel
        if not dl_core.is_inside(path, lib_root) or file_sha256(path) != hashes.get(hash_key):
            return False
    return geometry_source_sha256(geom) == hashes.get('Source')


def make_lean_asset(asset_doc: dict, lib_root: Path) -> dict | None:
    """A lean copy of one asset (no inline arrays, absolute GLB URLs), or None when it must go in full."""
    geom = asset_doc.get('DetailAsset__Record__Geometry3d') if isinstance(asset_doc, dict) else None
    if not isinstance(geom, dict) or not glb_pair_is_current(lib_root, geom):
        return None
    lean = dict(asset_doc)
    lgeom = {k: v for k, v in geom.items() if k not in LEAN_STRIP_GEOMETRY}
    lgeom['Geometry__Mode']        = 'GlbLean'
    lgeom['Geometry__GlbMeshUrl']  = _static_url(geom['Geometry__GlbMeshUrl'])
    lgeom['Geometry__GlbLinesUrl'] = _static_url(geom['Geometry__GlbLinesUrl'])
    lean['DetailAsset__Record__Geometry3d'] = lgeom
    views = asset_doc.get('DetailAsset__Record__Views2d')
    if isinstance(views, dict):
        lviews = {}
        for vk, vv in views.items():
            lviews[vk] = {k: v for k, v in vv.items() if k != 'View__SegmentsMm'} if isinstance(vv, dict) else vv
        lean['DetailAsset__Record__Views2d'] = lviews
    return lean


def apply_lean(assets: dict, lib_root: Path) -> dict:
    """Swap every asset that has a current GLB pair for its lean copy. Returns the bundle's 'lean' report."""
    done = []
    for aid in sorted(assets):
        lean = make_lean_asset(assets[aid], lib_root)
        if lean is not None:
            assets[aid] = lean
            done.append(aid)
    return {'Applied': True, 'Assets': done}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Query Flags
# -----------------------------------------------------------------------------

def flag_true(raw: str | None) -> bool:
    return (raw or '').strip().lower() in ('1', 'true', 'yes')


def flag_false(raw: str | None) -> bool:
    return (raw or '').strip().lower() in ('0', 'false', 'no')

# endregion -------------------------------------------------------------------
