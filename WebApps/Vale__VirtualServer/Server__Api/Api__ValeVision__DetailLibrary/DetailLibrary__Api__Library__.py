#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API - OBJECT LIBRARY, BUNDLES & THUMBNAILS
# =============================================================================
#
# FILE       : DetailLibrary__Api__Library__.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Serve the Object Library 2.1 MasterIndex, hydrated 3D detail
#              bundles (Assembly + all referenced Components/Products/Resources
#              in one round-trip), Management+ authoring saves, 4:3 WebP
#              thumbnail saves, and gated Employee+ SketchUp/CAD source
#              downloads
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import base64
import hashlib
import json
import sys
from pathlib import Path

from flask import Blueprint, g, jsonify, request

import DetailLibrary__Api__Core__ as dl_core
import DetailLibrary__Api__SsotPayload__ as dl_ssot
from ValeShared__Activity__ import Na__Activity__Record
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Ranks, Na__Auth__Require

detail_library_api = Blueprint('detail_library_api', __name__)

ACTIVITY_APP = 'ValeVision Detail Library'


# -----------------------------------------------------------------------------
# REGION | Running Code Fingerprint (for /api/health)
# -----------------------------------------------------------------------------

def _api_code_fingerprint() -> str:
    """A short sha1 of this API's own .py files and Api__Shared's, as they are on disk now."""
    here = Path(__file__).resolve().parent
    digest = hashlib.sha1()
    for folder in (here, here.parent / 'Api__Shared'):
        for f in sorted(folder.glob('*.py')):
            try:
                digest.update(f.name.encode('utf-8') + b'\0' + f.read_bytes() + b'\0')
            except OSError:
                continue
    return digest.hexdigest()[:12]


_API_CODE_LOADED = _api_code_fingerprint()                                      # <-- The code this process started with
_API_STARTED_UTC = dl_core.utc_iso()

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Index Rebuild Helper
# -----------------------------------------------------------------------------

def _read_record_or_none(jf: Path) -> dict | None:
    """One record for the index, or None when it cannot be read this time (the index then keeps its last entry)."""
    try:
        doc = dl_core.read_json_file(jf)
    except (OSError, ValueError):
        return None
    return doc if isinstance(doc, dict) and doc else None


def _carry_forward_unscanned(lib_root: Path, items: list[dict]) -> list[str]:
    """Never forget an item whose record is still on disk.

    The index is rebuilt from scratch on every save, by whatever code the API process is running.
    On 08-Dec-2026 the live process was still the 03-Dec code (the 04-Dec push was never followed
    by a restart), which does not scan 06__Profiles: one annotation save on 44_3001 dropped all 38
    profiles from the live index and every swept member of the roof vent vanished. So an entry from
    the last index is kept when this scan produced neither its id nor its file and its record file
    is still on disk. A record deleted from disk still leaves the index.
    """
    prev = _read_record_or_none(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    seen_ids   = {it.get('Item__ValeId') for it in items}
    seen_paths = {it.get('Item__DataPath') for it in items}
    kept: list[str] = []
    for old in prev.get('ObjectLibrary__MasterIndex__Items') or []:
        if not isinstance(old, dict):
            continue
        vid, rel = old.get('Item__ValeId'), old.get('Item__DataPath')
        if not vid or not isinstance(rel, str) or not rel or vid in seen_ids or rel in seen_paths:
            continue
        rec = lib_root / rel
        if not dl_core.is_inside(rec, lib_root) or not dl_core.fs_path(rec).is_file():
            continue                                                            # <-- Deleted or moved on disk: it leaves the index
        items.append(old)
        seen_ids.add(vid)
        seen_paths.add(rel)
        kept.append(str(vid))
    if kept:
        print(f'[DetailLibrary] index rebuild kept {len(kept)} entries this code did not scan '
              f'(is the API restarted since its last push?): {", ".join(kept[:12])}', file=sys.stderr, flush=True)
    return kept


def _rebuild_master_index_inline() -> dict:
    lib_root = dl_core.object_library_dir()
    reg_path = lib_root / 'ObjectLibrary__Register__SeriesAndShelves__.json'
    res_path = lib_root / '01__Resources' / 'ObjectLibrary__Resources__CoreCatalogue__.json'
    register = dl_core.read_json_file(reg_path) or {}
    res_doc = dl_core.read_json_file(res_path) or {}
    resources = res_doc.get('ObjectLibrary__Resources__Items') or []

    items: list[dict] = []

    for sub, suffix in (
        ('02__Components', '__ComponentData__.json'),
        ('03__Products',   '__ProductData__.json'),
        ('06__Profiles',   '__ProfileData__.json'),
    ):
        is_profile = (sub == '06__Profiles')
        tier_dir = lib_root / sub
        for jf in dl_core.walk_matching(tier_dir, suffix):
            doc = _read_record_or_none(jf)
            if doc is None:
                continue                                                        # <-- Unreadable now: its last entry is kept below
            ident = doc.get('DetailAsset__Record__Identity') or {}
            spec = doc.get('DetailAsset__Record__Specification') or {}
            prof = doc.get('DetailAsset__Record__Profile2d') or {}
            pbounds = prof.get('Profile__BoundsMm') or {}
            rel_json = jf.relative_to(lib_root).as_posix()
            vid = str(ident.get('Identity__ValeId') or '')

            thumb_rel = None
            thumb_dir = jf.parent / 'Content__Thumbnails'
            thumbs = [
                t for t in (
                    dl_core.list_dir_matching(thumb_dir, ('.webp',))
                    + dl_core.list_dir_matching(thumb_dir, ('.png',))
                    + dl_core.list_dir_matching(thumb_dir, ('.svg',))
                )
                if '__Scene__' not in t.name
            ]
            if thumbs:
                pref = [t for t in thumbs if (vid and t.name == f'{vid}__Thumbnail__.webp') or t.name.endswith('__Thumbnail__.webp')]
                thumb_rel = (pref[0] if pref else thumbs[0]).relative_to(lib_root).as_posix()

            src_dir = jf.parent / 'ServerData__SourceCadFiles'
            has_skp = bool(dl_core.list_dir_matching(src_dir, ('.skp',)))
            has_cad = bool(dl_core.list_dir_matching(src_dir, ('.dxf', '.dwg')))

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
                kw_list = [str(ident.get('Identity__ValeId', '')).lower(), str(ident.get('Identity__Name', '')).lower(), str(ident.get('Identity__Collection', '')).lower()]

            items.append({
                'Item__ValeId'       : ident.get('Identity__ValeId'),
                'Item__Tier'         : ident.get('Identity__Tier') or ('profile' if is_profile else ('product' if sub == '03__Products' else 'component')),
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

    asm_dir = lib_root / '04__Assemblies'
    for jf in dl_core.walk_matching(asm_dir, '__AssemblyData__.json'):
        doc = _read_record_or_none(jf)
        if doc is None:
            continue
        ident = doc.get('DetailAssembly__Record__Identity') or {}
        nodes = doc.get('DetailAssembly__Record__Nodes') or []
        kin = doc.get('DetailAssembly__Record__Kinematics') or {}
        joints = [j for j in (kin.get('Kinematics__Joints') or []) if not j.get('Joint__IsVirtual')]
        rel_json = jf.relative_to(lib_root).as_posix()

        thumb_rel = None
        thumb_dir = jf.parent / 'Content__Thumbnails'
        thumbs = [
            t for t in (
                dl_core.list_dir_matching(thumb_dir, ('.webp',))
                + dl_core.list_dir_matching(thumb_dir, ('.png',))
                + dl_core.list_dir_matching(thumb_dir, ('.svg',))
            )
            if '__Scene__' not in t.name
        ]
        if thumbs:
            vid = str(ident.get('Identity__ValeId') or '')
            pref = [t for t in thumbs if (vid and t.name == f'{vid}__Thumbnail__.webp') or t.name.endswith('__Thumbnail__.webp')]
            thumb_rel = (pref[0] if pref else thumbs[0]).relative_to(lib_root).as_posix()

        src_dir = jf.parent / 'ServerData__SourceCadFiles'
        has_skp = bool(dl_core.list_dir_matching(src_dir, ('.skp',)))
        has_cad = bool(dl_core.list_dir_matching(src_dir, ('.dxf', '.dwg')))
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

    fam_dir = lib_root / '05__Families'
    for jf in dl_core.walk_matching(fam_dir, '__FamilyData__.json'):
        doc = _read_record_or_none(jf)
        if doc is None:
            continue
        ident = doc.get('DetailFamily__Record__Identity') or {}
        asms = doc.get('DetailFamily__Record__Assemblies') or []
        rel_json = jf.relative_to(lib_root).as_posix()
        fam_thumb = None
        fam_thumb_dir = jf.parent / 'Content__Thumbnails'
        fthumbs = (
            dl_core.list_dir_matching(fam_thumb_dir, ('.webp',))
            + dl_core.list_dir_matching(fam_thumb_dir, ('.svg',))
        )
        if fthumbs:
            fam_thumb = fthumbs[0].relative_to(lib_root).as_posix()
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
            'Item__Keywords'     : ['family']
        })

    _carry_forward_unscanned(lib_root, items)                                   # <-- Never forget a record still on disk

    index_doc = {
        'ObjectLibrary__MasterIndex__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__MasterIndex__.json',
            'Meta__Description' : 'Generated master lookup index for ValeVision Detail Library.',
            'Meta__Version'     : '0.0.1',
            'Meta__GeneratedOn' : dl_core.today_uk()
        },
        'ObjectLibrary__MasterIndex__Shelves'   : register.get('ObjectLibrary__Register__Shelves') or [],
        'ObjectLibrary__MasterIndex__Resources' : resources,
        'ObjectLibrary__MasterIndex__Items'     : items
    }
    dl_core.write_json_atomic(lib_root / 'ObjectLibrary__MasterIndex__.json', index_doc, house_style=True)
    return index_doc


def _user_is_manager_or_up(user: dict | None) -> bool:
    if not user:
        return False
    ranks = Na__Auth__Ranks()
    return ranks.get(user.get('level'), 99) <= ranks.get('Management', 2)


def _user_is_employee_or_up(user: dict | None) -> bool:
    if not user:
        return False
    ranks = Na__Auth__Ranks()
    return ranks.get(user.get('level'), 99) <= ranks.get('Employee', 3)


def _statuses_visible_to(user: dict | None) -> tuple:
    """Governance states a non-Manager may see (Adam, 03-Dec-2026: nothing is approved yet, all Under Review)."""
    if _user_is_employee_or_up(user):
        return ('Approved Standard', 'Under Review')
    return ('Approved Standard',)


def _count_active_demos() -> int:
    ddir = dl_core.demos_dir()
    if not ddir.is_dir():
        return 0
    count = 0
    for jf in ddir.glob('DMO-*__CustomDemo__.json'):
        doc = dl_core.read_json_file(jf) or {}
        if doc.get('CustomDemo__Record__Status', 'Active') == 'Active':
            count += 1
    return count


def _strip_for_client(bundle: dict) -> dict:
    """Remove internal staff fields, non-client callouts, and source file paths for Client Share Links."""
    record = json.loads(json.dumps(bundle.get('record') or {}))
    for blk_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
        if isinstance(record.get(blk_key), dict):
            for k in dl_core.CLIENT_STRIP_IDENTITY_KEYS:
                record[blk_key].pop(k, None)
    record.pop('DetailAssembly__Record__SourceFiles', None)
    record.pop('DetailAsset__Record__SourceFiles', None)

    if isinstance(record.get('DetailAssembly__Record__Callouts'), list):
        record['DetailAssembly__Record__Callouts'] = [
            c for c in record['DetailAssembly__Record__Callouts'] if c.get('Callout__ClientVisible') is True
        ]

    assets = {}
    for aid, adoc in (bundle.get('assets') or {}).items():
        acopy = json.loads(json.dumps(adoc))
        acopy.pop('DetailAsset__Record__SourceFiles', None)
        if isinstance(acopy.get('DetailAsset__Record__Specification'), dict):
            acopy['DetailAsset__Record__Specification'].pop('Spec__Supplier', None)
            acopy['DetailAsset__Record__Specification'].pop('Spec__Cost', None)
        assets[aid] = acopy

    return {
        'ok'           : True,
        'clientMode'   : True,
        'detailId'     : bundle.get('detailId'),
        'tier'         : bundle.get('tier'),
        'customDemo'   : bundle.get('customDemo'),
        'versionStamp' : bundle.get('versionStamp'),
        'opener'       : bundle.get('opener'),
        'exclude'      : bundle.get('exclude'),
        'lean'         : bundle.get('lean'),
        'record'       : record,
        'assets'       : assets,
        'resources'    : []
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Routes
# -----------------------------------------------------------------------------

@detail_library_api.get('/api/health')
def health():
    on_disk = _api_code_fingerprint()
    return jsonify({
        'ok'            : True,
        'status'        : 'healthy',
        'app'           : 'ValeVision Detail Library',
        'service'       : 'vale@ValeVision__DetailLibrary',
        'startedUtc'    : _API_STARTED_UTC,
        'codeLoaded'    : _API_CODE_LOADED,
        'codeOnDisk'    : on_disk,
        'restartNeeded' : on_disk != _API_CODE_LOADED                           # <-- True: a push changed the API, the service still runs the old code
    })


@detail_library_api.get('/api/datalib/<kind>')
def get_datalib(kind: str):
    """Serves local SketchUp DataLib SSOT on Adam's PC when present so newly added MAT/MTE codes work before GitHub push."""
    mapping = {
        'materials' : 'Na__DataLib__CoreIndex__Materials__.json',
        'edges'     : 'Na__DataLib__CoreIndex__EdgeMaterials__.json',
        'tags'      : 'Na__DataLib__CoreIndex__Tags__.json'
    }
    fname = mapping.get(kind.lower())
    if not fname:
        return jsonify({'ok': False, 'error': 'unknown datalib kind'}), 400

    appdata = Path(os_appdata) / 'SketchUp' / 'SketchUp 2027' / 'SketchUp' / 'Plugins' / 'Na__Common__DataLib__CoreSuEntityStandards' / fname if (os_appdata := __import__('os').environ.get('APPDATA')) else None
    if appdata and appdata.is_file():
        return jsonify(json.loads(appdata.read_text(encoding='utf-8')))

    return jsonify({'ok': False, 'fallbackToGitHub': True}), 404


@detail_library_api.get('/api/library/index')
@Na__Auth__Require(dl_core.READ_LEVEL)
def get_library_index():
    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json')
    if not idx:
        idx = _rebuild_master_index_inline()

    user = Na__Auth__CurrentUser()
    can_see_drafts = _user_is_manager_or_up(user)

    items = idx.get('ObjectLibrary__MasterIndex__Items') or []
    if not can_see_drafts:
        visible = _statuses_visible_to(user)
        items = [it for it in items if it.get('Item__Status') in visible]

    return jsonify({
        'ok'           : True,
        'canAuthor'    : can_see_drafts,
        'canConfigure' : _user_is_employee_or_up(user),
        'demoCount'    : _count_active_demos(),
        'shelves'      : idx.get('ObjectLibrary__MasterIndex__Shelves') or [],
        'resources'    : idx.get('ObjectLibrary__MasterIndex__Resources') or [],
        'items'        : items
    })


@detail_library_api.get('/api/ssot/manifest')
@Na__Auth__Require(dl_core.READ_LEVEL)
def get_ssot_manifest():
    """Zero-compute Cross-App SSOT discovery manifest pointing consumer apps at static nginx JSON & WebP URLs."""
    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json')
    if not idx:
        idx = _rebuild_master_index_inline()

    user = Na__Auth__CurrentUser()
    raw_inc = (request.args.get('include_under_review') or '0').strip().lower()
    want_under_review = raw_inc in ('1', 'true', 'yes')
    allow_under_review = bool(want_under_review and _user_is_employee_or_up(user))
    allowed_statuses = ('Approved Standard', 'Under Review') if allow_under_review else ('Approved Standard',)

    raw_tiers  = [t.strip().lower() for t in (request.args.get('tier') or '').split(',') if t.strip()]
    raw_series = [s.strip().lower() for s in (request.args.get('series') or '').split(',') if s.strip()]
    raw_shelf  = [s.strip().lower() for s in (request.args.get('shelf') or '').split(',') if s.strip()]
    raw_coll   = [c.strip().lower() for c in (request.args.get('collection') or '').split(',') if c.strip()]

    # Expand 'roof' <-> 'roofing & glazing' shelf synonym so cross-app queries match both
    shelf_filter = set(raw_shelf)
    if 'roof' in shelf_filter or 'roofing & glazing' in shelf_filter:
        shelf_filter.update({'roof', 'roofing & glazing'})

    base_static = dl_ssot.BASE_STATIC_URL
    manifest_items = []
    all_items   = idx.get('ObjectLibrary__MasterIndex__Items') or []
    items_by_id = {it.get('Item__ValeId'): it for it in all_items if isinstance(it, dict)}

    if not raw_tiers or any(t != 'resource' for t in raw_tiers):
        for it in (idx.get('ObjectLibrary__MasterIndex__Items') or []):
            status = it.get('Item__Status') or 'Draft'
            if status not in allowed_statuses:
                continue

            tier = str(it.get('Item__Tier') or '').lower()
            if raw_tiers and tier not in raw_tiers:
                continue

            it_shelf = str(it.get('Item__Shelf') or '').strip().lower()
            if shelf_filter and it_shelf not in shelf_filter:
                continue

            it_coll = str(it.get('Item__Collection') or '').strip().lower()
            if raw_coll and it_coll not in raw_coll:
                continue

            vid       = str(it.get('Item__ValeId') or '')
            data_path = str(it.get('Item__DataPath') or '').lstrip('/')
            parts_dp  = data_path.split('/')
            series_dir = parts_dp[1] if len(parts_dp) >= 3 else ''
            folder_seg = parts_dp[2] if len(parts_dp) >= 4 else ''
            slug       = folder_seg[len(vid) + 2:] if folder_seg.startswith(f'{vid}__') else folder_seg

            if raw_series:
                vid_low = vid.lower()
                ser_low = series_dir.lower()
                if not any(vid_low.startswith(p) or ser_low.startswith(p) for p in raw_series):
                    continue

            thumb_rel = str(it.get('Item__ThumbnailUrl') or '').lstrip('/')
            manifest_items.append({
                'valeId'       : vid,
                'slug'         : slug,
                'name'         : it.get('Item__Name') or vid,
                'subtitle'     : it.get('Item__Subtitle') or '',
                'tier'         : tier,
                'series'       : series_dir,
                'shelf'        : it.get('Item__Shelf') or '',
                'collection'   : it.get('Item__Collection') or '',
                'range'        : it.get('Item__Range') or '',
                'status'       : status,
                'isSubPart'    : bool(it.get('Item__IsSubPart')),
                'sizeMm'       : it.get('Item__SizeMm'),
                'updatedDate'  : it.get('Item__ApprovedOn') or '',
                'dataUrl'      : f'{base_static}/{data_path}' if data_path else None,
                'thumbnailUrl' : f'{base_static}/{thumb_rel}' if thumb_rel else None,
                'versionStamp' : dl_ssot.version_stamp(it, items_by_id, lib_root)  # <-- Lantern R16: what a saved design records
            })

    include_resources = (not raw_tiers) or ('resource' in raw_tiers)
    resources_out = (idx.get('ObjectLibrary__MasterIndex__Resources') or []) if include_resources else []

    return jsonify({
        'ok'                 : True,
        'catalogSchema'      : 'ObjectLibrary__SsotManifest__1.0.0',
        'generatedDate'      : (idx.get('ObjectLibrary__MasterIndex__Meta') or {}).get('Meta__GeneratedOn') or dl_core.today_uk(),
        'includeUnderReview' : allow_under_review,
        'baseStaticUrl'      : base_static,
        'datalibUrls'        : {
            'materials'     : '/detail-library/api/datalib/materials',
            'edgeMaterials' : '/detail-library/api/datalib/edges',
            'tags'          : '/detail-library/api/datalib/tags'
        },
        'resources'          : resources_out,
        'count'              : len(manifest_items),
        'items'              : manifest_items
    })


@detail_library_api.get('/api/library/bundle/<vale_id>')
def get_detail_bundle(vale_id: str):
    """Returns a complete hydrated 3D bundle (Assembly/Component/Product/Family + all referenced assets & resources)."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    items_by_id = {it['Item__ValeId']: it for it in (idx.get('ObjectLibrary__MasterIndex__Items') or [])}
    item = items_by_id.get(vale_id)
    if not item:
        return jsonify({'ok': False, 'error': f'Detail {vale_id} not found'}), 404

    is_client = getattr(g, 'na_detail_access', '') == 'client'
    user = Na__Auth__CurrentUser()

    # SSOT payload options (Lantern Designer roof vents, 08-Dec-2026): ?opener=etr|manual, ?lean=1,
    # ?include_under_review=0 (a consumer asking for Approved Standard only; staff default unchanged)
    opener_param = (request.args.get('opener') or '').strip().lower()
    if opener_param and opener_param not in dl_ssot.OPENER_VALUES:
        return jsonify({'ok': False, 'error': f'opener must be one of {", ".join(dl_ssot.OPENER_VALUES)}'}), 400
    want_lean = dl_ssot.flag_true(request.args.get('lean'))
    exclude_param = dl_ssot.parse_exclude(request.args.get('exclude'))
    if exclude_param is None:
        return jsonify({'ok': False, 'error': 'exclude must be a comma list of ValeIds or id prefixes (45_, 44_1004)'}), 400
    parts_param = (request.args.get('parts') or 'all').strip().lower()
    if parts_param not in ('all', 'record'):
        return jsonify({'ok': False, 'error': 'parts must be all or record'}), 400
    if dl_ssot.flag_false(request.args.get('include_under_review')) and item.get('Item__Status') != 'Approved Standard':
        return jsonify({'ok': False, 'error': 'This detail is not an Approved Standard (include_under_review=0).'}), 403

    if item.get('Item__Status') != 'Approved Standard':
        # Clients see only Approved Standard; staff see what their level allows (Under Review from Employee up).
        if is_client or (not _user_is_manager_or_up(user) and item.get('Item__Status') not in _statuses_visible_to(user)):
            return jsonify({'ok': False, 'error': 'This detail is not yet approved for viewing.'}), 403

    # Optional project-specific Custom Demonstration (?demo=DMO-...)
    demo_param = (request.args.get('demo') or '').strip()
    custom_demo = None
    if demo_param:
        if not dl_core.DEMO_ID_PATTERN.match(demo_param):
            return jsonify({'ok': False, 'error': 'invalid demo id'}), 400
        dfile = dl_core.demos_dir() / f'{demo_param}__CustomDemo__.json'
        ddoc = dl_core.read_json_file(dfile)
        if not ddoc or ddoc.get('CustomDemo__Record__BaseValeId') != vale_id:
            return jsonify({'ok': False, 'error': f'Custom demonstration {demo_param} not found'}), 404
        if is_client:
            custom_demo = {
                'demoId'     : ddoc.get('CustomDemo__Record__Id'),
                'title'      : ddoc.get('CustomDemo__Record__Title', ''),
                'clientName' : ddoc.get('CustomDemo__Record__ClientName', ''),
                'parameters' : ddoc.get('CustomDemo__Record__Parameters') or {}
            }
        else:
            custom_demo = {
                'demoId'        : ddoc.get('CustomDemo__Record__Id'),
                'baseValeId'    : ddoc.get('CustomDemo__Record__BaseValeId', ''),
                'projectCode'   : ddoc.get('CustomDemo__Record__ProjectCode', ''),
                'clientName'    : ddoc.get('CustomDemo__Record__ClientName', ''),
                'title'         : ddoc.get('CustomDemo__Record__Title', ''),
                'notes'         : ddoc.get('CustomDemo__Record__Notes', ''),
                'status'        : ddoc.get('CustomDemo__Record__Status', 'Active'),
                'parameters'    : ddoc.get('CustomDemo__Record__Parameters') or {},
                'createdByName' : ddoc.get('CustomDemo__Record__CreatedByName', '')
            }

    data_file = lib_root / item['Item__DataPath']
    record = dl_core.read_json_file(data_file)
    if not record:
        return jsonify({'ok': False, 'error': 'record data missing'}), 404

    assets: dict[str, dict] = {}
    tier = item.get('Item__Tier')

    if parts_param == 'record':
        # Record only (?parts=record): a consumer that needs the rules at boot (the Lantern reads
        # Configurator__SetOutRules) without the parts. Same gates as the full bundle; stamp over the full set.
        rec_only = {
            'ok'           : True,
            'clientMode'   : False,
            'detailId'     : vale_id,
            'tier'         : tier,
            'customDemo'   : custom_demo,
            'parts'        : 'record',
            'itemMeta'     : item,
            'versionStamp' : dl_ssot.version_stamp(item, items_by_id, lib_root, record if tier == 'assembly' else None),
            'opener'       : None,
            'exclude'      : None,
            'lean'         : None,
            'record'       : record,
            'assets'       : {},
            'resources'    : [],
            'sourceFiles'  : []
        }
        return jsonify(_strip_for_client(rec_only) if is_client else rec_only)

    if tier in ('component', 'product', 'profile'):
        assets[vale_id] = record
    elif tier == 'assembly':
        nodes = record.get('DetailAssembly__Record__Nodes') or []
        node_refs = [n.get('Node__RefValeId') for n in nodes if isinstance(n, dict) and n.get('Node__RefValeId')]
        cfg_blk = record.get('DetailAssembly__Record__Configurator') or {}
        extra_refs = [cfg_blk.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg_blk.get(k)]
        extra_refs.extend([r for r in (cfg_blk.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r])
        for ref_id in sorted(set(item.get('Item__UniqueRefs') or []) | set(node_refs) | set(extra_refs)):
            ref_entry = items_by_id.get(ref_id)
            if ref_entry:
                ref_doc = dl_core.read_json_file(lib_root / ref_entry['Item__DataPath'])
                if ref_doc:
                    assets[ref_id] = ref_doc
    elif tier == 'family':
        # Hydrate first assembly or list child assemblies
        child_asms = {}
        for ref_id in item.get('Item__UniqueRefs') or []:
            ref_entry = items_by_id.get(ref_id)
            if ref_entry:
                child_doc = dl_core.read_json_file(lib_root / ref_entry['Item__DataPath'])
                if child_doc:
                    child_asms[ref_id] = child_doc
                    child_nodes = child_doc.get('DetailAssembly__Record__Nodes') or []
                    child_node_refs = [n.get('Node__RefValeId') for n in child_nodes if isinstance(n, dict) and n.get('Node__RefValeId')]
                    child_cfg = child_doc.get('DetailAssembly__Record__Configurator') or {}
                    child_extra = [r for r in (child_cfg.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r]
                    for sub_ref in sorted(set(ref_entry.get('Item__UniqueRefs') or []) | set(child_node_refs) | set(child_extra)):
                        sub_entry = items_by_id.get(sub_ref)
                        if sub_entry and sub_ref not in assets:
                            sub_doc = dl_core.read_json_file(lib_root / sub_entry['Item__DataPath'])
                            if sub_doc:
                                assets[sub_ref] = sub_doc
        record['_HydratedAssemblies'] = child_asms

    # Collect listed source files on disk (for staff UI badges)
    source_files = []
    src_dir = data_file.parent / 'ServerData__SourceCadFiles'
    if not is_client:
        for sf in dl_core.list_dir_matching(src_dir, ('.skp', '.dxf', '.dwg', '.pdf')):
            source_files.append({
                'fileName' : sf.name,
                'ext'      : sf.suffix.lower().lstrip('.'),
                'bytes'    : dl_core.fs_path(sf).stat().st_size
            })

    stamp = dl_ssot.version_stamp(item, items_by_id, lib_root, record if tier == 'assembly' else None)
    opener_report  = dl_ssot.apply_opener_filter(record, assets, opener_param) if opener_param else None
    exclude_report = dl_ssot.apply_exclude(assets, exclude_param, vale_id) if exclude_param else None
    lean_report    = dl_ssot.apply_lean(assets, lib_root) if want_lean else None

    bundle = {
        'ok'           : True,
        'clientMode'   : False,
        'detailId'     : vale_id,
        'tier'         : tier,
        'customDemo'   : custom_demo,
        'itemMeta'     : item,
        'versionStamp' : stamp,
        'opener'       : opener_report,
        'exclude'      : exclude_report,
        'lean'         : lean_report,
        'record'       : record,
        'assets'       : assets,
        'resources'    : idx.get('ObjectLibrary__MasterIndex__Resources') or [],
        'sourceFiles'  : source_files
    }

    if is_client:
        return jsonify(_strip_for_client(bundle))

    return jsonify(bundle)


@detail_library_api.post('/api/library/item/<vale_id>')
@Na__Auth__Require(dl_core.AUTHOR_LEVEL)
def save_library_item(vale_id: str):
    """Management / AppAdmin authoring update for an Assembly, Component, or Product record."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    all_items = idx.get('ObjectLibrary__MasterIndex__Items') or []
    items_by_id = {x.get('Item__ValeId'): x for x in all_items if x.get('Item__ValeId')}
    item = items_by_id.get(vale_id)
    if not item:
        return jsonify({'ok': False, 'error': f'Item {vale_id} not found'}), 404

    payload = request.get_json(silent=True) or {}
    new_record = payload.get('record')
    if not isinstance(new_record, dict):
        return jsonify({'ok': False, 'error': 'missing record object'}), 400

    data_file = lib_root / item['Item__DataPath']
    if not dl_core.is_inside(data_file, lib_root):
        return jsonify({'ok': False, 'error': 'unsafe path'}), 400

    # CATALOGUE IMMUTABILITY GUARD (Adam, 02-Dec-2026):
    # Never allow derived Custom Configurator nodes (CFG-*) or transient stretched asset IDs (__CFG)
    # to overwrite canonical Object Library standards on disk.
    incoming_nodes = new_record.get('DetailAssembly__Record__Nodes')
    if isinstance(incoming_nodes, list):
        for n in incoming_nodes:
            if not isinstance(n, dict):
                continue
            uid = str(n.get('Node__Uid') or '')
            ref = str(n.get('Node__RefValeId') or '')
            if uid.startswith('CFG-') or '__CFG' in ref or (ref and ref not in items_by_id):
                return jsonify({
                    'ok'    : False,
                    'error' : 'Cannot save derived Custom Configurator geometry over a catalogue standard. Commit as a Client Demonstration instead.'
                }), 400

    allow_graph_write = bool(payload.get('allowGraphWrite'))
    existing_doc = dl_core.read_json_file(data_file) or {}

    if existing_doc and not allow_graph_write:
        # Browser authoring saves update ONLY governance status, callouts, and non-exploded scenes;
        # canonical Nodes, Kinematics, Configurator, Geometry3d, and SourceFiles stay untouched.
        merged_doc = json.loads(json.dumps(existing_doc))
        for ident_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
            if isinstance(merged_doc.get(ident_key), dict) and isinstance(new_record.get(ident_key), dict):
                new_status = new_record[ident_key].get('Identity__Status')
                if new_status in ('Draft', 'Under Review', 'Approved Standard', 'Superseded'):
                    merged_doc[ident_key]['Identity__Status'] = new_status
        if 'DetailAssembly__Record__Callouts' in new_record and isinstance(new_record['DetailAssembly__Record__Callouts'], list):
            merged_doc['DetailAssembly__Record__Callouts'] = [
                c for c in new_record['DetailAssembly__Record__Callouts']
                if isinstance(c, dict) and not str(c.get('Callout__TargetNodeUid') or '').startswith('CFG-')
            ]
        if 'DetailAssembly__Record__Scenes' in new_record and isinstance(new_record['DetailAssembly__Record__Scenes'], list):
            merged_doc['DetailAssembly__Record__Scenes'] = [
                sc for sc in new_record['DetailAssembly__Record__Scenes']
                if isinstance(sc, dict)
                and sc.get('Scene__Id') != 'SCN-EXPLODED'
                and float(sc.get('Scene__Explode') or 0.0) <= 0.005
            ]
        doc_to_write = merged_doc
    else:
        doc_to_write = json.loads(json.dumps(new_record))

    user = Na__Auth__CurrentUser() or {}
    for ident_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
        if isinstance(doc_to_write.get(ident_key), dict):
            ident = doc_to_write[ident_key]
            if ident.get('Identity__Status') == 'Approved Standard' and not ident.get('Identity__ApprovedOn'):
                ident['Identity__ApprovedBy'] = user.get('code', 'USR00000001')
                ident['Identity__ApprovedOn'] = dl_core.today_uk()

    doc_to_write.pop('_HydratedAssemblies', None)
    dl_core.write_json_atomic(data_file, doc_to_write, house_style=True)
    updated_idx = _rebuild_master_index_inline()

    try:
        Na__Activity__Record(ACTIVITY_APP, 'detail.save', f'Saved detail record {vale_id}', project=vale_id)
    except Exception:
        pass

    updated_item = next((x for x in (updated_idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    return jsonify({'ok': True, 'detailId': vale_id, 'itemMeta': updated_item})


@detail_library_api.post('/api/library/upsert')
@Na__Auth__Require(dl_core.AUTHOR_LEVEL)
def upsert_library_item():
    """Management / AppAdmin create-or-update endpoint supporting Components, Products, 2D Profiles, Assemblies, and Families."""
    payload = request.get_json(silent=True) or {}
    vale_id = str(payload.get('valeId') or payload.get('vale_id') or '').strip()
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id'}), 400

    record = payload.get('record')
    if not isinstance(record, dict):
        return jsonify({'ok': False, 'error': 'missing record object'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    items_by_id = {x.get('Item__ValeId'): x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId')}
    existing = items_by_id.get(vale_id)

    tier_map = {
        'component' : ('02__Components', 'ComponentData__.json', '20_1000__WindowComponents'),
        'product'   : ('03__Products',   'ProductData__.json',   '30_1000__IronmongeryHardware'),
        'profile'   : ('06__Profiles',   'ProfileData__.json',   '44_2000__RoofVentProfiles'),
        'assembly'  : ('04__Assemblies', 'AssemblyData__.json',  '44_3000__RoofVentAssemblies'),
        'family'    : ('05__Families',   'FamilyData__.json',    '22_1000__WindowFamilies'),
    }

    if existing and existing.get('Item__DataPath'):
        data_file = lib_root / existing['Item__DataPath']
    else:
        tier = str(payload.get('tier') or '').strip().lower()
        if tier not in tier_map:
            return jsonify({'ok': False, 'error': 'unknown tier (expected component, product, profile, assembly, or family)'}), 400
        tier_dir, suffix, default_series = tier_map[tier]
        series = str(payload.get('seriesFolder') or payload.get('series_folder') or default_series).strip()
        slug   = str(payload.get('slug') or 'DetailElement').strip()
        if not dl_core.SAFE_FILE_PATTERN.match(series) or not dl_core.SAFE_FILE_PATTERN.match(slug):
            return jsonify({'ok': False, 'error': 'invalid series_folder or slug'}), 400
        folder = f'{vale_id}__{slug}'
        data_file = lib_root / tier_dir / series / folder / f'{folder}__{suffix}'

    if not dl_core.is_inside(data_file, lib_root):
        return jsonify({'ok': False, 'error': 'unsafe path'}), 400

    incoming_nodes = record.get('DetailAssembly__Record__Nodes')
    if isinstance(incoming_nodes, list):
        for n in incoming_nodes:
            if not isinstance(n, dict):
                continue
            uid = str(n.get('Node__Uid') or '')
            ref = str(n.get('Node__RefValeId') or '')
            if uid.startswith('CFG-') or '__CFG' in ref:
                return jsonify({'ok': False, 'error': 'Cannot upsert transient CFG-* configurator nodes to disk.'}), 400

    doc_to_write = json.loads(json.dumps(record))
    doc_to_write.pop('_HydratedAssemblies', None)
    for ident_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
        if isinstance(doc_to_write.get(ident_key), dict):
            doc_to_write[ident_key].setdefault('Identity__Status', 'Under Review')

    dl_core.write_json_atomic(data_file, doc_to_write, house_style=True)
    updated_idx = _rebuild_master_index_inline()
    updated_item = next((x for x in (updated_idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    return jsonify({'ok': True, 'detailId': vale_id, 'itemMeta': updated_item})


@detail_library_api.post('/api/library/<vale_id>/status')
@Na__Auth__Require(dl_core.AUTHOR_LEVEL)
def set_approval_status(vale_id: str):
    """Management / AppAdmin governance status transition across Components, Products, Profiles, Assemblies, and Families."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id'}), 400

    body = request.get_json(silent=True) or {}
    new_status = str(body.get('status') or '').strip()
    if new_status not in ('Draft', 'Under Review', 'Approved Standard', 'Superseded'):
        return jsonify({'ok': False, 'error': 'invalid governance status'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    if not item:
        return jsonify({'ok': False, 'error': f'Item {vale_id} not found'}), 404

    data_file = lib_root / item['Item__DataPath']
    if not dl_core.is_inside(data_file, lib_root):
        return jsonify({'ok': False, 'error': 'unsafe path'}), 400

    doc = dl_core.read_json_file(data_file)
    if not doc:
        return jsonify({'ok': False, 'error': 'record data missing'}), 404

    user = Na__Auth__CurrentUser() or {}
    for ident_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
        if isinstance(doc.get(ident_key), dict):
            doc[ident_key]['Identity__Status'] = new_status
            if new_status == 'Approved Standard':
                doc[ident_key]['Identity__ApprovedBy'] = user.get('code', 'USR00000001')
                doc[ident_key]['Identity__ApprovedOn'] = dl_core.today_uk()

    dl_core.write_json_atomic(data_file, doc, house_style=True)
    updated_idx = _rebuild_master_index_inline()
    updated_item = next((x for x in (updated_idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    return jsonify({'ok': True, 'detailId': vale_id, 'status': new_status, 'itemMeta': updated_item})


@detail_library_api.post('/api/library/<vale_id>/thumbnail')
@Na__Auth__Require(dl_core.AUTHOR_LEVEL)
def save_detail_thumbnail(vale_id: str):
    """Saves a 4:3 WebP (or PNG) Gallery thumbnail captured from the 3D Viewer."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    if not item:
        return jsonify({'ok': False, 'error': f'Item {vale_id} not found'}), 404

    body = request.get_json(silent=True) or {}
    data_url = str(body.get('dataUrl') or '')
    if not data_url.startswith('data:image/'):
        return jsonify({'ok': False, 'error': 'expected data:image/webp;base64,... or png'}), 400

    header, b64 = data_url.split(',', 1)
    ext = 'webp' if 'webp' in header else 'png'
    raw_bytes = base64.b64decode(b64)
    if len(raw_bytes) > 8 * 1024 * 1024:
        return jsonify({'ok': False, 'error': 'thumbnail exceeds 8 MB limit'}), 413

    data_file = lib_root / item['Item__DataPath']
    thumb_dir = data_file.parent / 'Content__Thumbnails'
    thumb_file = thumb_dir / f'{vale_id}__Thumbnail__.{ext}'
    if not dl_core.is_inside(thumb_file, lib_root):
        return jsonify({'ok': False, 'error': 'unsafe thumbnail path'}), 400

    dl_core.write_bytes_atomic(thumb_file, raw_bytes)

    doc = dl_core.read_json_file(data_file) or {}
    rel_local = f'Content__Thumbnails/{thumb_file.name}'
    for ident_key in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity'):
        if isinstance(doc.get(ident_key), dict):
            doc[ident_key]['Identity__ThumbnailUrl'] = rel_local
    dl_core.write_json_atomic(data_file, doc, house_style=True)

    updated_idx = _rebuild_master_index_inline()
    updated_item = next((x for x in (updated_idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)

    try:
        Na__Activity__Record(ACTIVITY_APP, 'detail.thumbnail', f'Saved 3D card thumbnail for {vale_id}', project=vale_id)
    except Exception:
        pass

    return jsonify({
        'ok'           : True,
        'detailId'     : vale_id,
        'thumbnailUrl' : updated_item.get('Item__ThumbnailUrl') if updated_item else None
    })


@detail_library_api.post('/api/library/<vale_id>/scene-thumbnail/<scene_id>')
@Na__Auth__Require(dl_core.AUTHOR_LEVEL)
def save_scene_thumbnail(vale_id: str, scene_id: str):
    """Saves a 16:10 WebP View Carousel thumbnail for one saved scene on an Assembly."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id) or not dl_core.SAFE_FILE_PATTERN.match(scene_id):
        return jsonify({'ok': False, 'error': 'invalid Vale__Id or Scene__Id'}), 400
    if scene_id.upper() == 'SCN-EXPLODED':
        return jsonify({'ok': False, 'error': 'Exploded preset scene thumbnails are not permitted on catalogue standards.'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    if not item:
        return jsonify({'ok': False, 'error': f'Item {vale_id} not found'}), 404

    body = request.get_json(silent=True) or {}
    data_url = str(body.get('dataUrl') or '')
    if not data_url.startswith('data:image/'):
        return jsonify({'ok': False, 'error': 'expected data:image/webp;base64,... or png'}), 400

    header, b64 = data_url.split(',', 1)
    ext = 'webp' if 'webp' in header else 'png'
    raw_bytes = base64.b64decode(b64)
    if len(raw_bytes) > 4 * 1024 * 1024:
        return jsonify({'ok': False, 'error': 'scene thumbnail exceeds 4 MB limit'}), 413

    data_file = lib_root / item['Item__DataPath']
    thumb_dir = data_file.parent / 'Content__Thumbnails'
    thumb_file = thumb_dir / f'{vale_id}__Scene__{scene_id}__.{ext}'
    if not dl_core.is_inside(thumb_file, lib_root):
        return jsonify({'ok': False, 'error': 'unsafe scene thumbnail path'}), 400

    dl_core.write_bytes_atomic(thumb_file, raw_bytes)
    rel_lib = thumb_file.relative_to(lib_root).as_posix()

    doc = dl_core.read_json_file(data_file) or {}
    scenes = doc.get('DetailAssembly__Record__Scenes') or []
    matched = False
    for sc in scenes:
        if isinstance(sc, dict) and sc.get('Scene__Id') == scene_id:
            sc['Scene__ThumbnailUrl'] = rel_lib
            matched = True
            break

    if matched:
        dl_core.write_json_atomic(data_file, doc, house_style=True)

    return jsonify({
        'ok'           : True,
        'detailId'     : vale_id,
        'sceneId'      : scene_id,
        'matchedScene' : matched,
        'thumbnailUrl' : rel_lib
    })


@detail_library_api.get('/api/library/<vale_id>/source-download/<filename>')
@Na__Auth__Require('Employee')
def download_source_cad_file(vale_id: str, filename: str):
    """Employee+ gated download of .skp / .dxf / .dwg files stored in ServerData__SourceCadFiles/."""
    if not dl_core.VALE_ID_PATTERN.match(vale_id) or not dl_core.SAFE_FILE_PATTERN.match(filename):
        return jsonify({'ok': False, 'error': 'invalid download request'}), 400

    lib_root = dl_core.object_library_dir()
    idx = dl_core.read_json_file(lib_root / 'ObjectLibrary__MasterIndex__.json') or {}
    item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    if not item:
        return jsonify({'ok': False, 'error': f'Item {vale_id} not found'}), 404

    data_file = lib_root / item['Item__DataPath']
    target = data_file.parent / 'ServerData__SourceCadFiles' / filename
    if not dl_core.is_inside(target, data_file.parent / 'ServerData__SourceCadFiles') or not dl_core.fs_path(target).is_file():
        return jsonify({'ok': False, 'error': 'source file not yet uploaded for this item'}), 404

    try:
        Na__Activity__Record(ACTIVITY_APP, 'source.download', f'Downloaded source file {filename}', project=vale_id, detail=filename)
    except Exception:
        pass

    return dl_core.send_private_file(target, download_name=filename)

# endregion -------------------------------------------------------------------
