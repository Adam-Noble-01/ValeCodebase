#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API - CLIENT LINKS & REQUEST GUARD
# =============================================================================
#
# FILE       : DetailLibrary__Api__ClientLinks__.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Create, list, and revoke client share links for approved details,
#              validate tokens at the door, and guard every Detail Library read
#              so outsiders never reach internal library records or CAD/SKP files
# CREATED    : 01-Dec-2026
#
# DESCRIPTION:
# - Mirrors ValeVision 3D's 93__Feature__ClientLinks architecture:
#   * Token is 24 random URL-safe characters (secrets.token_urlsafe(18)).
#   * Links live in 50__UserData__DetailLibrary/UserData__ShareLinks/<id>__DetailShareLinks__.json
#     (git-ignored, nginx 404-shielded, collected server -> PC).
#   * Employees and up create links and revoke their own; Management and AppAdmin
#     view and revoke anyone's. Links are never deleted (RevokedIso is stamped).
#   * Client link opens ONLY CLIENT_READ_ENDPOINTS for the exact detail named by
#     the token (and its directly referenced Components/Products so the 3D scene
#     draws), never the full Gallery index and never ServerData__SourceCadFiles.
#
# =============================================================================

from __future__ import annotations

import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request

import DetailLibrary__Api__Core__ as dl_core
from ValeShared__Activity__ import Na__Activity__Record
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Ranks, Na__Auth__Require

detail_client_links_api = Blueprint('detail_client_links_api', __name__)


# -----------------------------------------------------------------------------
# REGION | Constants
# -----------------------------------------------------------------------------

ACTIVITY_APP            = 'ValeVision Detail Library'
SHARE_HEADER            = 'X-ValeDetail-Share'
CLIENT_COOKIE           = 'vale_vvdl_client'
CLIENT_COOKIE_TOKENS    = 8
CLIENT_COOKIE_MAX_AGE_S = 30 * 24 * 3600
TOKEN_BYTES             = 18
TOKEN_PATTERN           = re.compile(r'^[A-Za-z0-9_-]{16,64}$')
MAX_LABEL               = 120

OPEN_BLUEPRINTS         = ('vale_accounts', 'vale_activity')
OPEN_ENDPOINTS          = {
    'detail_library_api.health',
    'detail_client_links_api.client_link_door'
}
CLIENT_READ_ENDPOINTS   = {
    'detail_library_api.get_detail_bundle',
    'detail_library_api.get_datalib'
}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Share Register Helpers
# -----------------------------------------------------------------------------

def _share_file(vale_id: str):
    return dl_core.shares_dir() / f'{vale_id}__DetailShareLinks__.json'


def _load_shares(vale_id: str) -> dict:
    doc = dl_core.read_json_file(_share_file(vale_id))
    if not doc or not isinstance(doc.get('DetailShare__Links__Records'), list):
        return {
            'DetailShare__Links__DetailId' : vale_id,
            'DetailShare__Links__Updated'  : dl_core.utc_iso(),
            'DetailShare__Links__Records'  : []
        }
    return doc


def _save_shares(vale_id: str, doc: dict) -> None:
    doc['DetailShare__Links__Updated'] = dl_core.utc_iso()
    dl_core.write_json_atomic(_share_file(vale_id), doc, house_style=False)


def _is_link_live(rec: dict) -> bool:
    if not rec or rec.get('Share__RevokedIso'):
        return False
    exp = rec.get('Share__ExpiresIso')
    if exp:
        try:
            exp_dt = datetime.fromisoformat(exp.replace('Z', '+00:00'))
            if datetime.now(timezone.utc) >= exp_dt:
                return False
        except ValueError:
            return False
    return True


def is_share_record_live(rec: dict) -> bool:
    return _is_link_live(rec)


def revoke_all_shares_for_demo(vale_id: str, demo_id: str, user_code: str = '') -> int:
    if not vale_id or not demo_id:
        return 0
    doc = _load_shares(vale_id)
    changed = 0
    now_iso = dl_core.utc_iso()
    for rec in doc.get('DetailShare__Links__Records') or []:
        if rec.get('Share__DemoId') == demo_id and not rec.get('Share__RevokedIso'):
            rec['Share__RevokedIso'] = now_iso
            rec['Share__RevokedByCode'] = user_code
            changed += 1
    if changed:
        _save_shares(vale_id, doc)
    return changed


def _candidate_tokens() -> list[str]:
    found: list[str] = []
    for raw in (
        request.headers.get(SHARE_HEADER, ''),
        request.args.get('share', ''),
        request.cookies.get(CLIENT_COOKIE, '')
    ):
        for part in str(raw or '').split(','):
            tok = part.strip()
            if tok and TOKEN_PATTERN.match(tok) and tok not in found:
                found.append(tok)
    return found


def find_live_share(vale_id: str, requested_demo_id: str | None = None) -> dict | None:
    if not vale_id or not dl_core.VALE_ID_PATTERN.match(vale_id):
        return None
    req_demo = (requested_demo_id if requested_demo_id is not None else (request.args.get('demo') or '')).strip()
    tokens = _candidate_tokens()
    if not tokens:
        return None
    doc = _load_shares(vale_id)
    for rec in doc.get('DetailShare__Links__Records') or []:
        stored = str(rec.get('Share__Token') or '')
        if not stored or not _is_link_live(rec):
            continue
        rec_demo = str(rec.get('Share__DemoId') or '').strip()
        if rec_demo != req_demo:
            continue
        for tok in tokens:
            if hmac.compare_digest(stored, tok):
                return rec
    return None

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Request Guard (Installed on the Flask App)
# -----------------------------------------------------------------------------

def install_guard(app) -> None:
    @app.before_request
    def _guard():
        if request.method not in ('GET', 'HEAD'):
            return None
        endpoint = request.endpoint or ''
        if not endpoint or endpoint == 'static':
            return None
        bp_name = endpoint.split('.', 1)[0]
        if bp_name in OPEN_BLUEPRINTS or endpoint in OPEN_ENDPOINTS:
            return None

        user = Na__Auth__CurrentUser()
        if user:
            if user.get('mustChangePassword'):
                return jsonify({'ok': False, 'error': 'mustChangePassword', 'mustChangePassword': True}), 403
            g.na_detail_access = 'staff'
            return None

        if endpoint in CLIENT_READ_ENDPOINTS:
            vale_id = (request.view_args or {}).get('vale_id') or request.args.get('detail') or ''
            share_rec = find_live_share(vale_id)
            if share_rec:
                g.na_detail_access = 'client'
                g.na_detail_share = share_rec
                return None

        return jsonify({'ok': False, 'signIn': True, 'error': 'sign-in required'}), 401

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Share Routes (List, Create, Revoke, Client Door)
# -----------------------------------------------------------------------------

@detail_client_links_api.get('/api/shares/<vale_id>')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def list_shares(vale_id: str):
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid detail id'}), 400
    demo_filter = request.args.get('demo')
    doc = _load_shares(vale_id)
    out = []
    for r in doc.get('DetailShare__Links__Records') or []:
        r_demo = str(r.get('Share__DemoId') or '')
        if demo_filter is not None and r_demo != demo_filter.strip():
            continue
        out.append({
            'token'       : r.get('Share__Token'),
            'demoId'      : r_demo or None,
            'label'       : r.get('Share__Label', ''),
            'createdIso'  : r.get('Share__CreatedIso'),
            'createdBy'   : r.get('Share__CreatedByName', ''),
            'createdCode' : r.get('Share__CreatedByCode', ''),
            'expiresIso'  : r.get('Share__ExpiresIso'),
            'revokedIso'  : r.get('Share__RevokedIso'),
            'openCount'   : int(r.get('Share__OpenCount') or 0),
            'lastOpenIso' : r.get('Share__LastOpenIso'),
            'isLive'      : _is_link_live(r)
        })
    return jsonify({'ok': True, 'detailId': vale_id, 'shares': out})


@detail_client_links_api.post('/api/shares/<vale_id>')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def create_share(vale_id: str):
    if not dl_core.VALE_ID_PATTERN.match(vale_id):
        return jsonify({'ok': False, 'error': 'invalid detail id'}), 400

    idx = dl_core.read_json_file(dl_core.object_library_dir() / 'ObjectLibrary__MasterIndex__.json') or {}
    item = next((x for x in (idx.get('ObjectLibrary__MasterIndex__Items') or []) if x.get('Item__ValeId') == vale_id), None)
    if not item:
        return jsonify({'ok': False, 'error': f'Detail {vale_id} not found'}), 404
    if item.get('Item__Status') != 'Approved Standard':
        return jsonify({'ok': False, 'error': 'Only Approved Standard details may be shared externally with clients.'}), 400

    body = request.get_json(silent=True) or {}
    demo_id = str(body.get('demoId') or '').strip()
    if demo_id:
        if not dl_core.DEMO_ID_PATTERN.match(demo_id):
            return jsonify({'ok': False, 'error': 'invalid demoId'}), 400
        dfile = dl_core.demos_dir() / f'{demo_id}__CustomDemo__.json'
        ddoc = dl_core.read_json_file(dfile)
        if not ddoc or ddoc.get('CustomDemo__Record__BaseValeId') != vale_id:
            return jsonify({'ok': False, 'error': f'Custom demonstration {demo_id} not found for {vale_id}'}), 404

    label = str(body.get('label') or '').strip()[:MAX_LABEL] or ('Custom Client Demo Link' if demo_id else 'Client Share Link')
    expires_days = int(body.get('expiresDays') or 0)
    expires_iso = None
    if expires_days > 0:
        expires_iso = (datetime.now(timezone.utc) + timedelta(days=min(expires_days, 3650))).strftime('%Y-%m-%dT%H:%M:%S.000Z')

    user = Na__Auth__CurrentUser() or {}
    token = secrets.token_urlsafe(TOKEN_BYTES)
    rec = {
        'Share__Token'         : token,
        'Share__DetailId'      : vale_id,
        'Share__DemoId'        : demo_id or None,
        'Share__Label'         : label,
        'Share__CreatedIso'    : dl_core.utc_iso(),
        'Share__CreatedByCode' : user.get('code', ''),
        'Share__CreatedByName' : user.get('name', ''),
        'Share__ExpiresIso'    : expires_iso,
        'Share__RevokedIso'    : None,
        'Share__RevokedByCode' : None,
        'Share__OpenCount'     : 0,
        'Share__LastOpenIso'   : None
    }

    doc = _load_shares(vale_id)
    doc['DetailShare__Links__Records'].insert(0, rec)
    _save_shares(vale_id, doc)

    try:
        Na__Activity__Record(ACTIVITY_APP, 'link.create', f'Created client link ({label})', project=demo_id or vale_id, link=token[:8])
    except Exception:
        pass

    demo_q = f'&demo={demo_id}' if demo_id else ''
    return jsonify({
        'ok'    : True,
        'share' : {
            'token'      : token,
            'demoId'     : demo_id or None,
            'label'      : label,
            'createdIso' : rec['Share__CreatedIso'],
            'createdBy'  : rec['Share__CreatedByName'],
            'expiresIso' : expires_iso,
            'isLive'     : True,
            'url'        : f'https://app.valegardenhouses.com/detail-library/?detail={vale_id}{demo_q}&share={token}'
        }
    })


@detail_client_links_api.post('/api/shares/<vale_id>/<token>/revoke')
@Na__Auth__Require(dl_core.SHARE_LEVEL)
def revoke_share(vale_id: str, token: str):
    if not dl_core.VALE_ID_PATTERN.match(vale_id) or not TOKEN_PATTERN.match(token):
        return jsonify({'ok': False, 'error': 'invalid parameters'}), 400

    user = Na__Auth__CurrentUser() or {}
    ranks = Na__Auth__Ranks()
    user_rank = ranks.get(user.get('level'), 99)
    mgmt_rank = ranks.get('Management', 2)

    doc = _load_shares(vale_id)
    target = next((r for r in (doc.get('DetailShare__Links__Records') or []) if hmac.compare_digest(str(r.get('Share__Token') or ''), token)), None)
    if not target:
        return jsonify({'ok': False, 'error': 'share link not found'}), 404

    is_maker = bool(user.get('code')) and target.get('Share__CreatedByCode') == user.get('code')
    if not is_maker and user_rank > mgmt_rank:
        return jsonify({'ok': False, 'error': 'Only the link creator or Management may revoke this link.'}), 403

    if not target.get('Share__RevokedIso'):
        target['Share__RevokedIso'] = dl_core.utc_iso()
        target['Share__RevokedByCode'] = user.get('code', '')
        _save_shares(vale_id, doc)
        try:
            Na__Activity__Record(ACTIVITY_APP, 'link.revoke', f'Revoked client link ({target.get("Share__Label", "")})', project=vale_id, link=token[:8])
        except Exception:
            pass

    return jsonify({'ok': True, 'revokedIso': target['Share__RevokedIso']})


@detail_client_links_api.get('/api/client-link/<vale_id>')
def client_link_door(vale_id: str):
    share = (request.args.get('share') or '').strip()
    req_demo = (request.args.get('demo') or '').strip()
    count_view = request.args.get('view') == '1'
    cookie_path = '/detail-library/api/'

    if not dl_core.VALE_ID_PATTERN.match(vale_id) or not TOKEN_PATTERN.match(share):
        return jsonify({'ok': False, 'error': 'shareInvalid', 'message': 'This client link is invalid or has been switched off.'}), 404

    doc = _load_shares(vale_id)
    rec = next((r for r in (doc.get('DetailShare__Links__Records') or []) if hmac.compare_digest(str(r.get('Share__Token') or ''), share)), None)
    rec_demo = str((rec or {}).get('Share__DemoId') or '').strip()

    if not rec or not _is_link_live(rec) or rec_demo != req_demo:
        if count_view:
            try:
                Na__Activity__Record(ACTIVITY_APP, 'link.open-refused', 'Refused expired, mismatched, or revoked client link', project=req_demo or vale_id, link=share[:8], ok=False)
            except Exception:
                pass
        resp = jsonify({'ok': False, 'error': 'shareInvalid', 'message': 'This Vale Garden Houses detail link has expired or been revoked.'})
        resp.status_code = 404
        return resp

    if rec_demo:
        dfile = dl_core.demos_dir() / f'{rec_demo}__CustomDemo__.json'
        if not dfile.is_file():
            return jsonify({'ok': False, 'error': 'shareInvalid', 'message': 'This custom demonstration is no longer available.'}), 404

    if count_view:
        rec['Share__OpenCount'] = int(rec.get('Share__OpenCount') or 0) + 1
        rec['Share__LastOpenIso'] = dl_core.utc_iso()
        _save_shares(vale_id, doc)
        try:
            Na__Activity__Record(ACTIVITY_APP, 'link.open', f'Opened client detail link ({rec.get("Share__Label", "")})', project=rec_demo or vale_id, link=share[:8])
        except Exception:
            pass

    existing = [t for t in str(request.cookies.get(CLIENT_COOKIE) or '').split(',') if t and TOKEN_PATTERN.match(t) and t != share]
    merged = ','.join([share] + existing[:CLIENT_COOKIE_TOKENS - 1])

    resp = jsonify({
        'ok'       : True,
        'detailId' : vale_id,
        'demoId'   : rec_demo or None,
        'label'    : rec.get('Share__Label', '')
    })
    resp.set_cookie(
        CLIENT_COOKIE,
        merged,
        max_age=CLIENT_COOKIE_MAX_AGE_S,
        path=cookie_path,
        httponly=True,
        samesite='Lax',
        secure=(request.scheme == 'https')
    )
    return resp

# endregion -------------------------------------------------------------------
