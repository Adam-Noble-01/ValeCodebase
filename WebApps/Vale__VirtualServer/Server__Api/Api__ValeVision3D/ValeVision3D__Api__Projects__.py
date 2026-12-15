#!/usr/bin/env python3
# =============================================================================
# VALEVISION 3D - API - PROJECTS (THE PROJECT RECORD, ITS FILES AND ASSETS)
# =============================================================================
#
# FILE       : ValeVision3D__Api__Projects__.py
# MODULE     : ValeVision3D API Projects
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Read and write a project's record and ValeVision 3D files in the Projects
#              Master Library, for the app at /valevision/ (nginx proxies /valevision/api/)
# CREATED    : 06-Oct-2026
#
# DESCRIPTION:
# - The project routes ValeVision 3D used on the old local server
#   (WebApps/ValeVisionGallery/server.py), now the one store of record: no R2, no
#   Worker, no GitHub Pages copy. The app calls them RELATIVE to its page
#   (fetch('api/projects/64135__Washington')), so the same code runs on the
#   server and on Adam's PC.
# - READS NEED A SIGN-IN OR A CLIENT LINK, WRITES NEED THE AUTHORING LEVEL.
#   Since 28-Oct-2026 a plain project link (/valevision/?project=<id>) is a staff
#   link: the routes below without a decorator read for any signed-in Vale
#   account. A client holding a live client link for THIS project
#   (/valevision/?project=<id>&share=<token>) reads only the three the client's
#   page makes: the record (less CLIENT_HIDDEN_KEYS), its location and the
#   drawings fingerprint. The guard that decides is
#   ValeVision3D__Api__ClientLinks__ (one before-request hook), not the routes.
#   Every write needs a signed-in user at vv_shared.AUTHOR_LEVEL (AppAdmin: the
#   people who see the Dev Tools menu); a client link never opens a write.
# - THE LAYOUT EDITOR'S WRITES TAKE vv_shared.DRAWINGS_LEVEL (Management, since
#   26-Nov-2026): the PATCH, the drawing notes and LayoutEditor/ assets. Below
#   AUTHOR_LEVEL the PATCH names only DRAWINGS_RECORD_KEYS, files/<name> only
#   the drawing notes, and assets no scene thumbnail; the whole-record POST
#   stays AUTHOR_LEVEL.
# - THE TWO RECORD WRITES TAKE THE WHOLE PATH AS THE PROJECT (resolve_project_exact).
#   Their rule is <path:token>, so a POST to a route this service does not have
#   lands here, and must never save over whichever project its last word names.
# - THE DRAWINGS SAVE GUARD (X-ValeVision-Drawings-Base) is kept exactly: a save
#   built on drawings that have since changed is refused with 409 and nothing
#   is written.
# - Every overwrite keeps the previous copy in <project>/ProjectData__Revisions/.
#
# ROUTES:
#   GET  /api/health
#   GET  /api/projects                                   every project (signed in)
#   GET  /api/projects/<id>                              the record, as stored
#   GET  /api/projects/<id>/location                     where its content is served from
#   POST /api/projects/<id>                              save the whole record (drawings guard)
#   PATCH /api/projects/<id>                             merge top-level keys into the record (drawings guard)
#   GET  /api/projects/<id>/drawings-fingerprint
#   GET|POST /api/projects/<id>/files/<name>             DrawingNotes / StatementDocs index
#   GET|POST /api/projects/<id>/drawing-notes            alias of files/ValeVision__DrawingNotes__.json
#   POST /api/projects/<id>/assets                       thumbnails, baked linework, snapshots
#   GET  /api/projects/<id>/userdata/<path>              a file the Layout Editor made
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 15-Dec-2026 - Version 1.3.4 (ValeVision3D v2.99.65)
# - Every write of the record and of the drawing notes is announced to the project's open tabs
#   (ValeVision3D__Api__LiveEvents__): the keys that changed, the drawings fingerprint, and who.
# - A merge that says which drawing keys it was built on (X-ValeVision-Drawing-Keys-Base, the digest
#   GET .../live/drawings answered) is refused when any of the four has changed since: the page reads
#   again, merges and writes again.
#
# 11-Dec-2026 - Version 1.3.3 (ValeVision3D v2.99.35)
# - A client link's read of the record also leaves out the annotations not ticked for clients
#   (na_client_copy in ValeVision3D__Api__SceneAssets__Logic__): staff still get it as stored.
#
# 27-Nov-2026 - Version 1.3.2 (ValeVision3D v2.99.14)
# - The Layout Editor routes take vv_shared.require_drawings: Management, or a named Layout Editor grant.
#
# 26-Nov-2026 - Version 1.3.1 (ValeVision3D v2.99.11)
# - Managers use the Layout Editor: the PATCH, drawing notes and assets take DRAWINGS_LEVEL,
#   held below AUTHOR_LEVEL to the drawing keys, the drawing notes and LayoutEditor/ paths.
#
# 05-Nov-2026 - ValeVision3D v2.89.0
# - A whole-key write of placed assets, by a sync or Remove All, is on the record of who did what.
#
# 04-Nov-2026 - Version 1.3.0
# - A client link's read of the record leaves out productionData, scheduleData and description
#   (CLIENT_HIDDEN_KEYS): staff still get it as stored, and the 3D page reads none of the three.
# - POST and PATCH of the record refuse a path that is not one project's, so /api/projects/<A>/<B>
#   answers 404 Project not found instead of writing to B. <year>/<id> still saves.
#
# 28-Oct-2026 - Version 1.2.1
# - Notes only: the open reads are guarded by ValeVision3D__Api__ClientLinks__ (a
#   sign-in, or a live client link for the project). No route changed.
#
# 09-Oct-2026 - Version 1.2.0
# - _send_private moved into the core library as vv_shared.send_private_file (unchanged), with its
#   sandbox list, nginx prefix and content types, for the page layouts blueprint to share.
#
# 06-Oct-2026 - Version 1.1.0
# - Saves, merges and notes writes hold Na__Library__Locked(path) across processes (two
#   gunicorn workers, and the Gallery writing the same records); the drawings guard and the
#   merge read now happen inside the same cross-process lock as the write.
#
# 06-Oct-2026 - Version 1.0.0
# - Ported from ValeVisionGallery/server.py's project routes for the VPS (Master Library, sign-in,
#   revisions beside the project, the Worker's asset route folded in).
#
# =============================================================================

# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import os
import re

from flask import Blueprint, jsonify, request

import ValeVision3D__Api__Core__ as vv_shared
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Require
from ValeShared__Library__ import (Na__Library__Conflict, Na__Library__ListProjects, Na__Library__Locked,
                                   Na__Library__ReadJson, Na__Library__WriteJson)
from ValeVision3D__Api__LiveEvents__ import na_live_announce_file, na_live_announce_project
from ValeVision3D__Api__SceneAssets__ import note_record_write as na_note_record_write
from ValeVision3D__Api__SceneAssets__Logic__ import na_client_copy

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Configuration
# -----------------------------------------------------------------------------

valevision_projects_api  = Blueprint('valevision_projects_api', __name__)

DRAWING_NOTES_FILE       = 'ValeVision__DrawingNotes__.json'
REQUIRED_RECORD_KEYS     = ('projectName', 'projectCode')                         # <-- A save without them would blank the Gallery's card
MERGE_UNSET_KEY          = '_unset'                                               # <-- PATCH: the keys to remove
CLIENT_HIDDEN_KEYS       = ('productionData', 'scheduleData', 'description')      # <-- The Gallery's production notes (names, critique, hours): never in a client link's copy of the record

# ASSET PATHS | The three families the app uploads, and where each lands in the project
ASSET_PATH_GUARD         = re.compile(r'^(PresentationMode/Thumbnails|LayoutEditor/(Linework|Snapshots))/[A-Za-z0-9_.-]+\.(webp|png|json)$')
ASSET_THUMBS_PREFIX      = 'PresentationMode/Thumbnails/'                         # <-- -> ValeVision3D/Content__AnimationScenes__Thumbnails/ (public)

# USER DATA | What a GET of userdata/<path> may send (the Layout Editor's own files)
USERDATA_EXTENSIONS      = ('.webp', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tif', '.tiff', '.json', '.pdf', '.svg',
                            '.md', '.txt', '.html', '.zip')                       # <-- Sent by vv_shared.send_private_file (HTML and SVG sandboxed)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Helpers
# -----------------------------------------------------------------------------

def _project_or_404(token, resolve=vv_shared.resolve_project):
    folder = resolve(token)
    if not folder:
        return None, (jsonify({'error': f'Project not found: {token}'}), 404)
    return folder, None


def _user_code():
    user = Na__Auth__CurrentUser()
    return (user or {}).get('code') or ''


def _changed_keys(before, after, removed=()):
    """The top-level keys a write changed, added or removed (the record's own _rev aside): what the live feed names."""
    before = before if isinstance(before, dict) else {}
    names = {key for key in after if key != '_rev' and before.get(key, _changed_keys) != after[key]}
    names.update(key for key in removed if key in before)
    names.update(key for key in before if key != '_rev' and key not in after)
    return sorted(names)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Health and the Project List
# -----------------------------------------------------------------------------

@valevision_projects_api.get('/api/health')
def health():
    return jsonify({'ok': True, 'status': 'ok', 'app': vv_shared.APP_NAME, 'service': vv_shared.SERVICE_NAME})


@valevision_projects_api.get('/api/projects')
@Na__Auth__Require('Affiliate')
def list_projects():
    """Every project in the library: id, name, code, year, shown or hidden. Client names, so signed in only."""
    out = []
    for pid, folder in Na__Library__ListProjects():
        rec = Na__Library__ReadJson(vv_shared.project_record_path(folder)) or {}
        out.append({
            'id'      : pid,
            'year'    : vv_shared.Na__Library__Year(folder),
            'code'    : rec.get('projectCode') or '',
            'name'    : rec.get('displayName') or rec.get('projectName') or pid,
            'enabled' : rec.get('enabled', True) is not False,
            'hasModel': bool(rec.get('valeVision_ModelUrls') or rec.get('valeVision_ModelUrl')
                             or rec.get('valeVision_ModelUrl_BaseMesh')),
        })
    return jsonify({'ok': True, 'projects': out})

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Project Record
# -----------------------------------------------------------------------------

@valevision_projects_api.get('/api/projects/<path:token>')
def get_project(token):
    """The project record, as stored (keys in the order they were written), never cached. The guard let this read in, so no sign-in means a client link: its copy goes without CLIENT_HIDDEN_KEYS and without the annotations not ticked for clients."""
    folder, missing = _project_or_404(token)
    if missing:
        return missing
    path = vv_shared.project_record_path(folder)
    if not path.is_file():
        return jsonify({'error': f'Project not found: {token}'}), 404
    if Na__Auth__CurrentUser():
        return vv_shared.send_json_file(str(path))
    return vv_shared.send_json_file(str(path), without=CLIENT_HIDDEN_KEYS, trim=na_client_copy)   # <-- A client link: no production notes, and no annotation kept for staff


@valevision_projects_api.get('/api/projects/<path:token>/location')
def project_location(token):
    """Where the project's content is served from: { id, year, folder, webBase, modelsUrl, scenesUrl, galleryUrl }."""
    folder, missing = _project_or_404(token)
    if missing:
        return missing
    response = jsonify({'ok': True, **vv_shared.project_summary(folder.name, folder)})
    response.headers['Cache-Control'] = 'no-store'
    return response


@valevision_projects_api.post('/api/projects/<path:token>')
@Na__Auth__Require(vv_shared.AUTHOR_LEVEL)
def save_project(token):
    """
    Save the whole record. A save carrying X-ValeVision-Drawings-Base is refused
    with 409 { error, conflict, drawings } when the drawings block on disk is no
    longer the one its window loaded; nothing is written. The previous copy is
    kept as a revision; the answer carries the fingerprint now on disk.
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return jsonify({'error': 'No project data provided'}), 400
    missing_keys = [k for k in REQUIRED_RECORD_KEYS if not data.get(k)]
    if missing_keys:
        return jsonify({'error': f'Project data is missing {", ".join(missing_keys)}'}), 400
    folder, missing = _project_or_404(token, vv_shared.resolve_project_exact)
    if missing:
        return missing
    path = vv_shared.project_record_path(folder)

    with Na__Library__Locked(path):
        before = vv_shared.read_json_file(str(path))
        base_sent = request.headers.get(vv_shared.DRAWINGS_BASE_HEADER)
        if base_sent is not None:
            on_disk = vv_shared.drawings_fingerprint(before)
            if (base_sent.strip() or 'none') != (on_disk['digest'] or 'none'):
                vv_shared.log(f' [SAVE GUARD] Refused a drawings save for {folder.name}: the block on disk is not the one the window loaded')
                return jsonify({
                    'error'    : 'The drawings on the server are not the ones this window loaded: they were saved '
                                 'elsewhere since. Reload to pick them up before saving.',
                    'conflict' : True,
                    'drawings' : on_disk
                }), 409
        try:
            written = Na__Library__WriteJson(path, data, user_code=_user_code(), project_folder=folder)
        except Na__Library__Conflict as conflict:                                 # <-- Only when an expected _rev is sent (not used by this app yet)
            return jsonify({'error': 'The project changed on the server since it was loaded.', 'conflict': True,
                            'current': conflict.current}), 409

    na_live_announce_project(folder, _changed_keys(before, data), vv_shared.drawings_fingerprint(data))   # <-- The project's open tabs hear of it
    return jsonify({
        'success'  : True,
        'message'  : f'Project {folder.name} saved',
        'drawings' : vv_shared.drawings_fingerprint(data),
        'revision' : written.get('revision'),                                     # <-- The copy kept, inside the project
        'rev'      : written.get('rev')                                           # <-- The record's _rev now on the server
    })


@valevision_projects_api.patch('/api/projects/<path:token>')
@vv_shared.require_drawings
def merge_project_keys(token):
    """
    Merge top-level keys into the record AS IT IS ON THE SERVER, in one locked
    step: the body is { key: value, ..., "_unset": [names to remove] }; every
    other key - the Gallery's, the SketchUp sync's, another window's - stays
    exactly as the file has it. The drawings save guard applies as for a
    whole save. Below AUTHOR_LEVEL (a manager using the Layout Editor) the
    body may name only DRAWINGS_RECORD_KEYS, or nothing is written.
    """
    keys = request.get_json(silent=True)
    if not isinstance(keys, dict) or not keys:
        return jsonify({'error': 'Nothing to merge'}), 400
    unset = keys.pop(MERGE_UNSET_KEY, None) or []                                  # <-- Keys to remove, named in the same request
    if not isinstance(unset, list) or not all(isinstance(k, str) for k in unset):
        return jsonify({'error': f'{MERGE_UNSET_KEY} must be a list of key names'}), 400
    if not vv_shared.user_at_level(vv_shared.AUTHOR_LEVEL):
        outside = sorted({k for k in list(keys) + unset if k not in vv_shared.DRAWINGS_RECORD_KEYS})
        if outside:
            return jsonify({'error': f'Only an {vv_shared.AUTHOR_LEVEL} may change {", ".join(outside)}: '
                                     f'the Layout Editor saves drawings only'}), 403
    folder, missing = _project_or_404(token, vv_shared.resolve_project_exact)
    if missing:
        return missing
    path = vv_shared.project_record_path(folder)

    with Na__Library__Locked(path):
        current = vv_shared.read_json_file(str(path))
        if current is None:
            return jsonify({'error': f'The record of {folder.name} could not be read'}), 500
        base_sent = request.headers.get(vv_shared.DRAWINGS_BASE_HEADER)
        if base_sent is not None:
            on_disk = vv_shared.drawings_fingerprint(current)
            if (base_sent.strip() or 'none') != (on_disk['digest'] or 'none'):
                vv_shared.log(f' [SAVE GUARD] Refused a drawings merge for {folder.name}: the block on disk is not the one the window loaded')
                return jsonify({
                    'error'    : 'The drawings on the server are not the ones this window loaded: they were saved '
                                 'elsewhere since. Reload to pick them up before saving.',
                    'conflict' : True,
                    'drawings' : on_disk
                }), 409
        keys_base = request.headers.get(vv_shared.DRAWING_KEYS_BASE_HEADER)
        if keys_base is not None and keys_base.strip() != vv_shared.drawing_keys_digest(current):   # <-- A checked save: scenes, sections or the register moved between its read and this write
            return jsonify({
                'error'     : 'The project\'s drawings changed on the server while this save was being prepared.',
                'conflict'  : True,
                'keysMoved' : True,
                'drawings'  : vv_shared.drawings_fingerprint(current)
            }), 409
        merged = dict(current)
        merged.update(keys)
        for name in unset:
            merged.pop(name, None)
        written = Na__Library__WriteJson(path, merged, user_code=_user_code(), project_folder=folder)
        na_note_record_write(folder, current, merged, unset)                       # <-- A SketchUp sync or Remove All, on the record of who did what

    na_live_announce_project(folder, _changed_keys(current, merged, unset), vv_shared.drawings_fingerprint(merged))   # <-- The project's open tabs hear of it
    return jsonify({'success': True, 'message': f'Project {folder.name} updated', 'keys': sorted(keys), 'removed': sorted(unset),
                    'drawings': vv_shared.drawings_fingerprint(merged), 'revision': written.get('revision'),
                    'rev': written.get('rev')})


@valevision_projects_api.get('/api/projects/<path:token>/drawings-fingerprint')
def project_drawings_fingerprint(token):
    folder, missing = _project_or_404(token)
    if missing:
        return missing
    path = vv_shared.project_record_path(folder)
    response = jsonify({
        'status'   : 'ok',
        'folderId' : folder.name,
        'drawings' : vv_shared.drawings_fingerprint(vv_shared.read_json_file(str(path)))
    })
    response.headers['Cache-Control'] = 'no-store'
    return response

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Record's Sibling Files (Drawing Notes, Statement Index)
# -----------------------------------------------------------------------------

def _sibling_file(token, file_name, label):
    safe_name = vv_shared.sanitize_sibling_filename(file_name)
    if not safe_name:
        return jsonify({'error': f'Refused project file "{file_name}"'}), 400
    drawings = vv_shared.resolve_project_dir(folder_id=token)
    if not drawings:
        return jsonify({'error': f'Project not found: {token}'}), 404
    path = os.path.join(drawings, safe_name)

    if request.method == 'GET':
        if not os.path.isfile(path):
            return jsonify({'error': f'{safe_name} is not on the server yet', 'missing': True}), 404
        return vv_shared.send_json_file(path)

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'error': f'{label} must be a JSON object'}), 400
    with Na__Library__Locked(path):
        revision = vv_shared.keep_revision(path, _user_code())
        vv_shared.write_json_file(path, data)
    folder = vv_shared.resolve_project(token)
    if folder:
        na_live_announce_file(folder, safe_name)                                   # <-- The project's open tabs hear of it
    return jsonify({'success': True, 'message': f'{label} saved for {token}', 'revision': revision})


@valevision_projects_api.get('/api/projects/<path:token>/files/<name>')
def read_project_file(token, name):
    return _sibling_file(token, name, name)


@valevision_projects_api.post('/api/projects/<path:token>/files/<name>')
@vv_shared.require_drawings
def write_project_file(token, name):
    if name != DRAWING_NOTES_FILE and not vv_shared.user_at_level(vv_shared.AUTHOR_LEVEL):
        return jsonify({'error': f'Only an {vv_shared.AUTHOR_LEVEL} may write {name}'}), 403   # <-- A manager writes the specification, not the Statement Writer's index
    return _sibling_file(token, name, name)


@valevision_projects_api.get('/api/projects/<path:token>/drawing-notes')
def read_drawing_notes(token):
    return _sibling_file(token, DRAWING_NOTES_FILE, 'Drawing notes')


@valevision_projects_api.post('/api/projects/<path:token>/drawing-notes')
@vv_shared.require_drawings
def write_drawing_notes(token):
    return _sibling_file(token, DRAWING_NOTES_FILE, 'Drawing notes')

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Assets the App Makes, and the Files It Reads Back
# -----------------------------------------------------------------------------

@valevision_projects_api.post('/api/projects/<path:token>/assets')
@vv_shared.require_drawings
def save_project_asset(token):
    """
    One binary asset (multipart: path, file). Paths are the app's own, relative
    to the project: PresentationMode/Thumbnails/<f> lands in the public scene
    thumbnails bucket (AUTHOR_LEVEL only); LayoutEditor/{Linework,Snapshots}/<f>
    in the drawings user-data folder (DRAWINGS_LEVEL). Answers { success, path,
    url } - url is where to read it.
    """
    rel_path = (request.form.get('path') or '').strip()
    asset    = request.files.get('file')
    if not asset:
        return jsonify({'error': 'No asset file provided'}), 400
    if not ASSET_PATH_GUARD.match(rel_path):
        return jsonify({'error': f'Asset path not allowed: {rel_path}'}), 400
    if rel_path.startswith(ASSET_THUMBS_PREFIX) and not vv_shared.user_at_level(vv_shared.AUTHOR_LEVEL):
        return jsonify({'error': f'Only an {vv_shared.AUTHOR_LEVEL} may change a scene thumbnail'}), 403
    folder, missing = _project_or_404(token)
    if missing:
        return missing

    if rel_path.startswith(ASSET_THUMBS_PREFIX):
        dest = folder / vv_shared.APP_BUCKET / vv_shared.SCENE_THUMBS_DIR / rel_path[len(ASSET_THUMBS_PREFIX):]
        url  = vv_shared.project_web_base(folder) + f'{vv_shared.APP_BUCKET}/{vv_shared.SCENE_THUMBS_DIR}/{dest.name}'
    else:
        dest = folder / vv_shared.APP_BUCKET / vv_shared.DRAWINGS_DIR / rel_path
        url  = f'api/projects/{folder.name}/userdata/{rel_path}'
    if not vv_shared.is_inside(dest.parent, vv_shared.PROJECTS_ROOT):
        return jsonify({'error': f'Asset path not allowed: {rel_path}'}), 400
    vv_shared.write_bytes_atomic(str(dest), asset.read())
    return jsonify({'success': True, 'path': rel_path, 'url': url, 'message': f'Asset saved: {rel_path}'})


@valevision_projects_api.get('/api/projects/<path:token>/userdata/<path:rel_path>')
def read_project_userdata(token, rel_path):
    """A file the Layout Editor made (snapshots, baked linework, sheet images, published files)."""
    drawings = vv_shared.resolve_project_dir(folder_id=token)
    if not drawings:
        return jsonify({'error': f'Project not found: {token}'}), 404
    parts = [p for p in rel_path.replace('\\', '/').split('/') if p]
    if not parts or any(p in ('.', '..') or p.startswith('.') for p in parts) or not parts[-1].lower().endswith(USERDATA_EXTENSIONS):
        return jsonify({'error': 'Refused path'}), 400
    path = os.path.join(drawings, *parts)
    if not vv_shared.is_inside(path, drawings) or not os.path.isfile(path):
        return jsonify({'error': f'Not on the server: {rel_path}', 'missing': True}), 404
    return vv_shared.send_private_file(path)

# endregion -------------------------------------------------------------------
