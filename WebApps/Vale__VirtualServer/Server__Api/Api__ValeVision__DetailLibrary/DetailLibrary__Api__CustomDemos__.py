#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API - CLIENT & CUSTOM CONFIGURATION DEMONSTRATIONS
# =============================================================================
#
# FILE       : DetailLibrary__Api__CustomDemos__.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Create, list, update, duplicate, archive/delete, and serve
#              project-specific Custom Configuration Demonstrations (glaze bar
#              arrangements, custom window dimensions, finishes, and baked 4:3
#              WebP thumbnails) stored in 50__UserData__DetailLibrary
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import base64
import re
import secrets
from pathlib import Path

from flask import Blueprint, jsonify, request

import DetailLibrary__Api__ClientLinks__ as dl_shares
import DetailLibrary__Api__Core__ as dl_core
from ValeShared__Activity__ import Na__Activity__Record
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Ranks, Na__Auth__Require

detail_custom_demos_api = Blueprint('detail_custom_demos_api', __name__)

ACTIVITY_APP = 'ValeVision Detail Library'
MAX_TEXT_LEN = 160


# -----------------------------------------------------------------------------
# REGION | Storage Helpers
# -----------------------------------------------------------------------------

def demo_file(demo_id: str) -> Path:
    return dl_core.demos_dir() / f'{demo_id}__CustomDemo__.json'


def demo_thumb_file(demo_id: str) -> Path:
    return dl_core.demos_dir() / 'Thumbnails' / f'{demo_id}__Thumbnail__.webp'


def load_demo(demo_id: str) -> dict | None:
    if not demo_id or not dl_core.DEMO_ID_PATTERN.match(demo_id):
        return None
    doc = dl_core.read_json_file(demo_file(demo_id))
    if not doc or doc.get('CustomDemo__Record__Id') != demo_id:
        return None
    return doc


def _can_manage_demo(user: dict | None, doc: dict) -> bool:
    if not user:
        return False
    ranks = Na__Auth__Ranks()
    if ranks.get(user.get('level'), 99) <= ranks.get('Management', 2):
        return True
    return bool(user.get('code') and user.get('code') == doc.get('CustomDemo__Record__CreatedByCode'))


def _mint_demo_id(project_code: str) -> str:
    clean_proj = re.sub(r'[^A-Z0-9]+', '-', str(project_code or '').upper()).strip('-')[:18]
    for _ in range(20):
        suffix = secrets.token_hex(2).upper()
        cand = f'DMO-{clean_proj}-{suffix}' if clean_proj else f'DMO-{secrets.token_hex(3).upper()}'
        if not demo_file(cand).exists():
            return cand
    return f'DMO-{secrets.token_hex(4).upper()}'


def _share_stats_for_detail(vale_id: str) -> dict[str, dict]:
    """Return { demo_id: { liveCount, totalCount, viewCount } } from the detail's share register."""
    out: dict[str, dict] = {}
    sfile = dl_core.shares_dir() / f'{vale_id}__DetailShareLinks__.json'
    sdoc = dl_core.read_json_file(sfile) or {}
    for rec in sdoc.get('DetailShare__Links__Records') or []:
        did = str(rec.get('Share__DemoId') or '').strip()
        if not did:
            continue
        bucket = out.setdefault(did, {'liveCount': 0, 'totalCount': 0, 'viewCount': 0})
        bucket['totalCount'] += 1
        bucket['viewCount'] += int(rec.get('Share__OpenCount') or 0)
        if dl_shares.is_share_record_live(rec):
            bucket['liveCount'] += 1
    return out


def _serialize_demo_summary(doc: dict, share_stats: dict | None = None, user: dict | None = None) -> dict:
    did = doc.get('CustomDemo__Record__Id', '')
    stats = (share_stats or {}).get(did) or {'liveCount': 0, 'totalCount': 0, 'viewCount': 0}
    has_thumb = demo_thumb_file(did).is_file()
    return {
        'demoId'        : did,
        'baseValeId'    : doc.get('CustomDemo__Record__BaseValeId', ''),
        'baseName'      : doc.get('CustomDemo__Record__BaseName', ''),
        'projectCode'   : doc.get('CustomDemo__Record__ProjectCode', ''),
        'clientName'    : doc.get('CustomDemo__Record__ClientName', ''),
        'title'         : doc.get('CustomDemo__Record__Title', ''),
        'notes'         : doc.get('CustomDemo__Record__Notes', ''),
        'status'        : doc.get('CustomDemo__Record__Status', 'Active'),
        'parameters'    : doc.get('CustomDemo__Record__Parameters') or {},
        'createdIso'    : doc.get('CustomDemo__Record__CreatedIso', ''),
        'updatedIso'    : doc.get('CustomDemo__Record__UpdatedIso', ''),
        'createdByName' : doc.get('CustomDemo__Record__CreatedByName', ''),
        'createdByCode' : doc.get('CustomDemo__Record__CreatedByCode', ''),
        'hasThumbnail'  : has_thumb,
        'thumbnailUrl'  : f'api/demos/{did}/thumbnail?t={doc.get("CustomDemo__Record__UpdatedIso", "")}' if has_thumb else None,
        'liveLinks'     : stats['liveCount'],
        'totalLinks'    : stats['totalCount'],
        'clientViews'   : stats['viewCount'],
        'canEdit'       : _can_manage_demo(user, doc)
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Routes
# -----------------------------------------------------------------------------

@detail_custom_demos_api.get('/api/demos')
@Na__Auth__Require(dl_core.READ_LEVEL)
def list_demos():
    user = Na__Auth__CurrentUser()
    ddir = dl_core.demos_dir()
    if not ddir.is_dir():
        return jsonify({'ok': True, 'demos': []})

    base_filter = (request.args.get('baseValeId') or '').strip()
    status_filter = (request.args.get('status') or '').strip().lower()

    raw_docs = []
    vale_ids_seen: set[str] = set()
    for jf in sorted(ddir.glob('DMO-*__CustomDemo__.json')):
        doc = dl_core.read_json_file(jf)
        if not doc or not doc.get('CustomDemo__Record__Id'):
            continue
        bvid = str(doc.get('CustomDemo__Record__BaseValeId') or '')
        if base_filter and bvid != base_filter:
            continue
        st = str(doc.get('CustomDemo__Record__Status') or 'Active')
        if status_filter and status_filter != 'all' and st.lower() != status_filter:
            continue
        raw_docs.append(doc)
        if bvid:
            vale_ids_seen.add(bvid)

    stats_by_demo: dict[str, dict] = {}
    for vid in vale_ids_seen:
        stats_by_demo.update(_share_stats_for_detail(vid))

    summaries = [_serialize_demo_summary(d, stats_by_demo, user) for d in raw_docs]
    summaries.sort(key=lambda x: x.get('updatedIso') or '', reverse=True)
    return jsonify({'ok': True, 'demos': summaries})


@detail_custom_demos_api.get('/api/demos/<demo_id>')
@Na__Auth__Require(dl_core.READ_LEVEL)
def get_demo(demo_id: str):
    doc = load_demo(demo_id)
    if not doc:
        return jsonify({'ok': False, 'error': f'Demonstration {demo_id} not found'}), 404
    user = Na__Auth__CurrentUser()
    stats = _share_stats_for_detail(doc.get('CustomDemo__Record__BaseValeId', ''))
    return jsonify({'ok': True, 'demo': _serialize_demo_summary(doc, stats, user)})


@detail_custom_demos_api.get('/api/demos/<demo_id>/thumbnail')
@Na__Auth__Require(dl_core.READ_LEVEL)
def get_demo_thumbnail(demo_id: str):
    if not dl_core.DEMO_ID_PATTERN.match(demo_id):
        return jsonify({'ok': False, 'error': 'invalid demo id'}), 400
    tfile = demo_thumb_file(demo_id)
    if not tfile.is_file():
        return jsonify({'ok': False, 'error': 'thumbnail not found'}), 404
    return dl_core.send_private_file(tfile)


@detail_custom_demos_api.post('/api/demos')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def upsert_demo():
    body = request.get_json(silent=True) or {}
    user = Na__Auth__CurrentUser() or {}

    requested_id = str(body.get('demoId') or '').strip()
    existing = load_demo(requested_id) if requested_id else None
    if requested_id and not existing:
        return jsonify({'ok': False, 'error': f'Demonstration {requested_id} not found'}), 404
    if existing and not _can_manage_demo(user, existing):
        return jsonify({'ok': False, 'error': 'Only the creator or Management may overwrite this demonstration. Use Save As New instead.'}), 403

    base_vale_id = str(body.get('baseValeId') or (existing or {}).get('CustomDemo__Record__BaseValeId') or '').strip()
    if not dl_core.VALE_ID_PATTERN.match(base_vale_id):
        return jsonify({'ok': False, 'error': 'invalid baseValeId'}), 400

    idx = dl_core.read_json_file(dl_core.object_library_dir() / 'ObjectLibrary__MasterIndex__.json') or {}
    base_item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == base_vale_id), None)
    if not base_item:
        return jsonify({'ok': False, 'error': f'Base standard {base_vale_id} not found'}), 404

    project_code = str(body.get('projectCode') if 'projectCode' in body else (existing or {}).get('CustomDemo__Record__ProjectCode', '')).strip()[:64]
    client_name  = str(body.get('clientName')  if 'clientName'  in body else (existing or {}).get('CustomDemo__Record__ClientName', '')).strip()[:MAX_TEXT_LEN]
    title        = str(body.get('title')       if 'title'       in body else (existing or {}).get('CustomDemo__Record__Title', '')).strip()[:MAX_TEXT_LEN]
    notes        = str(body.get('notes')       if 'notes'       in body else (existing or {}).get('CustomDemo__Record__Notes', '')).strip()[:600]
    params       = body.get('parameters') if isinstance(body.get('parameters'), dict) else ((existing or {}).get('CustomDemo__Record__Parameters') or {})

    if not title:
        title = f"{client_name or project_code or 'Custom'} - {base_item.get('Item__Name', base_vale_id)}"[:MAX_TEXT_LEN]

    demo_id = existing['CustomDemo__Record__Id'] if existing else _mint_demo_id(project_code)
    now_iso = dl_core.utc_iso()

    doc = {
        'CustomDemo__Record__Id'            : demo_id,
        'CustomDemo__Record__BaseValeId'    : base_vale_id,
        'CustomDemo__Record__BaseName'      : base_item.get('Item__Name', ''),
        'CustomDemo__Record__ProjectCode'   : project_code,
        'CustomDemo__Record__ClientName'    : client_name,
        'CustomDemo__Record__Title'         : title,
        'CustomDemo__Record__Notes'         : notes,
        'CustomDemo__Record__Status'        : (existing or {}).get('CustomDemo__Record__Status', 'Active'),
        'CustomDemo__Record__Parameters'    : params,
        'CustomDemo__Record__CreatedIso'    : (existing or {}).get('CustomDemo__Record__CreatedIso', now_iso),
        'CustomDemo__Record__UpdatedIso'    : now_iso,
        'CustomDemo__Record__CreatedByCode' : (existing or {}).get('CustomDemo__Record__CreatedByCode', user.get('code', '')),
        'CustomDemo__Record__CreatedByName' : (existing or {}).get('CustomDemo__Record__CreatedByName', user.get('name', ''))
    }
    dl_core.write_json_atomic(demo_file(demo_id), doc, house_style=True)

    # Optional 4:3 WebP (or PNG fallback) thumbnail data URL captured straight from the 3D configurator stage
    data_url = str(body.get('imageDataUrl') or '')
    if data_url.startswith('data:image/') and ',' in data_url:
        try:
            raw_bytes = base64.b64decode(data_url.split(',', 1)[1])
            if len(raw_bytes) <= 8 * 1024 * 1024:
                tpath = demo_thumb_file(demo_id)
                tpath.parent.mkdir(parents=True, exist_ok=True)
                tpath.write_bytes(raw_bytes)
        except Exception:
            pass

    try:
        Na__Activity__Record(ACTIVITY_APP, 'demo.save', f'Saved custom demo {demo_id} ({title})', project=project_code or base_vale_id)
    except Exception:
        pass

    stats = _share_stats_for_detail(base_vale_id)
    return jsonify({'ok': True, 'demo': _serialize_demo_summary(doc, stats, user)})


@detail_custom_demos_api.post('/api/demos/<demo_id>/duplicate')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def duplicate_demo(demo_id: str):
    src = load_demo(demo_id)
    if not src:
        return jsonify({'ok': False, 'error': 'Demonstration not found'}), 404
    user = Na__Auth__CurrentUser() or {}
    new_id = _mint_demo_id(src.get('CustomDemo__Record__ProjectCode', ''))
    now_iso = dl_core.utc_iso()

    clone = dict(src)
    clone['CustomDemo__Record__Id']            = new_id
    clone['CustomDemo__Record__Title']         = (str(src.get('CustomDemo__Record__Title', 'Demo')) + ' (Copy)')[:MAX_TEXT_LEN]
    clone['CustomDemo__Record__Status']        = 'Active'
    clone['CustomDemo__Record__CreatedIso']    = now_iso
    clone['CustomDemo__Record__UpdatedIso']    = now_iso
    clone['CustomDemo__Record__CreatedByCode'] = user.get('code', '')
    clone['CustomDemo__Record__CreatedByName'] = user.get('name', '')
    dl_core.write_json_atomic(demo_file(new_id), clone, house_style=True)

    src_thumb = demo_thumb_file(demo_id)
    if src_thumb.is_file():
        dst_thumb = demo_thumb_file(new_id)
        dst_thumb.parent.mkdir(parents=True, exist_ok=True)
        dst_thumb.write_bytes(src_thumb.read_bytes())

    return jsonify({'ok': True, 'demo': _serialize_demo_summary(clone, {}, user)})


@detail_custom_demos_api.post('/api/demos/<demo_id>/status')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def set_demo_status(demo_id: str):
    doc = load_demo(demo_id)
    if not doc:
        return jsonify({'ok': False, 'error': 'Demonstration not found'}), 404
    user = Na__Auth__CurrentUser() or {}
    if not _can_manage_demo(user, doc):
        return jsonify({'ok': False, 'error': 'Not permitted to modify this demonstration.'}), 403

    body = request.get_json(silent=True) or {}
    action = str(body.get('action') or '').strip().lower()
    if action == 'delete':
        # Revoke any live client share links bound to this demo before deleting
        bvid = doc.get('CustomDemo__Record__BaseValeId', '')
        if bvid:
            dl_shares.revoke_all_shares_for_demo(bvid, demo_id, user.get('code', ''))
        demo_file(demo_id).unlink(missing_ok=True)
        demo_thumb_file(demo_id).unlink(missing_ok=True)
        return jsonify({'ok': True, 'deleted': demo_id})

    new_status = 'Archived' if action == 'archive' else 'Active'
    doc['CustomDemo__Record__Status']     = new_status
    doc['CustomDemo__Record__UpdatedIso'] = dl_core.utc_iso()
    dl_core.write_json_atomic(demo_file(demo_id), doc, house_style=True)

    stats = _share_stats_for_detail(doc.get('CustomDemo__Record__BaseValeId', ''))
    return jsonify({'ok': True, 'demo': _serialize_demo_summary(doc, stats, user)})

# endregion -------------------------------------------------------------------
