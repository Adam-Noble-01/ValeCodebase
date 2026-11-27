#!/usr/bin/env python3
# =============================================================================
# VALEVISION3D API - LAYOUT EDITOR VIEWPORT CACHE - THE ROUTES
# =============================================================================
#
# FILE       : ValeVision3D__Api__ViewportCache__.py
# NAMESPACE  : valevision_viewport_cache_api
# MODULE     : API - Layout Editor Viewport Cache
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Keep what one machine worked out for a sheet's viewports (the pictures and the
#              projected linework) on the server, so the next person to open the sheet loads it
#              instead of computing it again
# CREATED    : 26-Nov-2026
#
# DESCRIPTION:
# - Adam, 26-Nov-2026: "Create a better Chaching system so when viewports in the drawing editor are
#   rendered by a machine there is a layout editor cache folder on the actual server they get saved
#   to so other users first loading dont have so much computation per page". Then: "Yes build it out
#   ... implement the robust caching strategy from your plan do step 1 first".
# - MEASURED ON 64481 Telfer-Smith's SK001 (Adam's RTX 5080, 32 cores): its four plan and elevation
#   viewports took about 23 s to work out on every machine that opened the sheet; from this cache they
#   are about 1.5 MB to fetch and under 0.2 s to unpack.
# - CONTENT-ADDRESSED. A file's name is a hash of everything that changes what it holds (the page
#   builds it: the drawing, the model's content stamp, the window, the styles, the picture size), so a
#   stale file is simply never asked for again, and the same picture serves every sheet and viewport
#   that wants it. Nothing in the project record points here: a cache file can be deleted at any time,
#   and the page then works it out once more.
# - SERVER DATA, NEVER SYNCED. The folder's ServerData__ name means nginx refuses it by URL (the
#   deny rule for UserData, UserConfig, ServerData and Revisions folders), so every read comes through
#   here behind the sign-in guard. The Server Manager's sync map excludes it, so a Collect never brings
#   it to the PC and a push never sends it.
# - WHO WRITES. Step 1 (26-Nov-2026): a sheet save (a manager's or an app admin's) stores the sheet's
#   viewports. Step 2: any Employee's machine that had to work a viewport out stores it, so only the
#   first person after a change waits. CACHE_WRITE_LEVEL decides, and a file already there is never
#   replaced except by a forced render from someone at vv_shared.DRAWINGS_LEVEL (?replace=1), which is
#   how a wrong picture is put right.
# - NOT IN THE ACTIVITY LEDGER, on purpose: a cache fill is the machine's work, not a person's change,
#   and a save stores a dozen of them.
# - TIDIED ON EVERY WRITE (step 3). A file read is touched, so its date says when it was last used.
#   Past CACHE_MAX_FOLDER_BYTES the least recently used files go until the folder is under
#   CACHE_PRUNE_TO_SHARE of it, and any file unused for CACHE_MAX_AGE_DAYS goes anyway.
#
# ROUTES (the last segment is fixed, note 14 section 3.2; the file is named in the query):
#   GET  /api/projects/<token>/viewport-cache/list                    every file's name, the folder's size
#   GET  /api/projects/<token>/viewport-cache/file?name=<name>        one file (nginx streams it on the server)
#   POST /api/projects/<token>/viewport-cache/file?name=<name>        store one (raw body); &replace=1 DRAWINGS_LEVEL only
#
# FILES:
#   <project>/ValeVision3D/ServerData__LayoutEditor__ViewportCache/ViewportCache__<Kind>__<32 hex>.<png|json>
#   Kind is Underlay, Fog or Plants (PNG pictures) or Linework (the projected linework block, JSON).
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 27-Nov-2026 - Version 0.0.4 (ValeVision3D v2.99.14)
# - A forced replace asks vv_shared.user_may_draw (Management, or a Layout Editor grant).
#
# 26-Nov-2026 - Version 0.0.3 (ValeVision3D v2.99.11)
# - A forced render's ?replace=1 is for vv_shared.DRAWINGS_LEVEL (Management), who now save sheets.
#
# 26-Nov-2026 - Version 0.0.2
# - Step 2: CACHE_WRITE_LEVEL is Employee, so a staff machine that had to work a viewport out stores it.
#
# 26-Nov-2026 - Version 0.0.1
# - The three routes, the name and content checks, and the least-recently-used tidy (step 1: admins store).
#
# =============================================================================


# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import json
import os
import re
import time

from flask import Blueprint, jsonify, request

import ValeVision3D__Api__Core__ as vv_shared
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Level, Na__Auth__Ranks, Na__Auth__Require

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Configuration
# -----------------------------------------------------------------------------

valevision_viewport_cache_api = Blueprint('valevision_viewport_cache_api', __name__)

CACHE_DIR                = 'ServerData__LayoutEditor__ViewportCache'               # <-- <project>/ValeVision3D/<this>: nginx denies ServerData folders by URL
CACHE_NAME               = re.compile(r'^ViewportCache__(Underlay|Fog|Plants|Linework)__[0-9a-f]{32}\.(png|json)$')
CACHE_KIND_EXTENSION     = {'Underlay': 'png', 'Fog': 'png', 'Plants': 'png', 'Linework': 'json'}
CACHE_WRITE_LEVEL        = os.environ.get('VALEVISION3D_CACHE_WRITE_LEVEL') or 'Employee'   # <-- Step 2: any Employee's machine fills a miss (the placed-assets level); an admin's save is step 1
CACHE_MAX_FILE_BYTES     = 32 * 1024 * 1024                                         # <-- One picture or one drawing's linework; a sheet's largest was 0.6 MB
CACHE_MAX_FOLDER_BYTES   = 256 * 1024 * 1024                                        # <-- Per project; past this the least recently used files go
CACHE_PRUNE_TO_SHARE     = 0.8                                                      # <-- A tidy stops once the folder is under this share of the most
CACHE_MAX_AGE_DAYS       = 120                                                      # <-- A file nobody has read for this long goes at the next write
CACHE_TOUCH_AFTER_S      = 24 * 60 * 60                                             # <-- A read marks a file used at most once a day
PNG_SIGNATURE            = b'\x89PNG\r\n\x1a\n'

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Helpers
# -----------------------------------------------------------------------------

def _cache_folder(token):
    """(the project's cache folder as a str, None) or (None, an error response). The folder may not exist yet."""
    folder = vv_shared.resolve_project(token)
    if not folder:
        return None, (jsonify({'error': f'Project not found: {token}'}), 404)
    cache = folder / vv_shared.APP_BUCKET / CACHE_DIR
    if not vv_shared.is_inside(cache, vv_shared.PROJECTS_ROOT):
        return None, (jsonify({'error': 'That project has no cache folder'}), 400)
    return str(cache), None


def _checked_name():
    """(the file name from ?name=, its kind, None) or (None, None, an error response)."""
    name = (request.args.get('name') or '').strip()
    match = CACHE_NAME.match(name)
    if not match:
        return None, None, (jsonify({'error': f'Not a viewport cache name: {name[:80]}'}), 400)
    kind, extension = match.group(1), match.group(2)
    if CACHE_KIND_EXTENSION[kind] != extension:
        return None, None, (jsonify({'error': f'{kind} is kept as .{CACHE_KIND_EXTENSION[kind]}, not .{extension}'}), 400)
    return name, kind, None


def _content_error(kind, data):
    """Why these bytes are not what a file of this kind holds, or None."""
    if not data:
        return 'Nothing was sent'
    if len(data) > CACHE_MAX_FILE_BYTES:
        return f'Too large for the viewport cache ({len(data)} bytes, {CACHE_MAX_FILE_BYTES} at most)'
    if CACHE_KIND_EXTENSION[kind] == 'png':
        return None if data[:8] == PNG_SIGNATURE else 'Not a PNG picture'
    try:
        block = json.loads(data.decode('utf-8'))
    except (UnicodeDecodeError, ValueError):
        return 'Not JSON'
    if not isinstance(block, dict) or not isinstance(block.get('Meta'), dict) or not isinstance(block.get('Classes'), dict):
        return 'Not a projected linework block (Meta and Classes)'
    return None


def _remove(path):
    try:
        os.remove(path)
        return True
    except OSError:
        return False


def _may_replace():
    return vv_shared.user_may_draw()                                             # <-- Whoever saves sheets: managers, app admins and granted people


def _entries(cache):
    """Every cache file in the folder: (path, name, bytes, last used)."""
    rows = []
    try:
        with os.scandir(cache) as listing:
            for entry in listing:
                if entry.is_file() and CACHE_NAME.match(entry.name):
                    info = entry.stat()
                    rows.append((entry.path, entry.name, info.st_size, info.st_mtime))
    except FileNotFoundError:
        pass
    return rows


def _tidy(cache, keep_name):
    """Step 3: files unused for CACHE_MAX_AGE_DAYS go; past CACHE_MAX_FOLDER_BYTES the least recently used go too."""
    rows = _entries(cache)
    now = time.time()
    removed = 0
    oldest_allowed = now - CACHE_MAX_AGE_DAYS * 24 * 60 * 60
    kept = []
    for path, name, size, used in rows:
        if name != keep_name and used < oldest_allowed:
            removed += 1 if _remove(path) else 0
        else:
            kept.append((path, name, size, used))
    total = sum(row[2] for row in kept)
    if total > CACHE_MAX_FOLDER_BYTES:
        target = CACHE_MAX_FOLDER_BYTES * CACHE_PRUNE_TO_SHARE
        for path, name, size, used in sorted(kept, key=lambda row: row[3]):
            if total <= target:
                break
            if name == keep_name:
                continue
            if _remove(path):
                total -= size
                removed += 1
    if removed:
        vv_shared.log(f' [ViewportCache] {os.path.basename(os.path.dirname(os.path.dirname(cache)))}: tidied {removed} file(s)')
    return removed

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Routes
# -----------------------------------------------------------------------------

@valevision_viewport_cache_api.get('/api/projects/<path:token>/viewport-cache/list')
def viewport_cache_list(token):
    cache, error = _cache_folder(token)
    if error:
        return error
    rows = _entries(cache)
    response = jsonify({'success': True, 'names': sorted(row[1] for row in rows), 'count': len(rows),
                        'bytes': sum(row[2] for row in rows), 'maxBytes': CACHE_MAX_FOLDER_BYTES})
    response.headers['Cache-Control'] = 'no-store'
    return response


@valevision_viewport_cache_api.get('/api/projects/<path:token>/viewport-cache/file')
def viewport_cache_read(token):
    cache, error = _cache_folder(token)
    if error:
        return error
    name, _kind, error = _checked_name()
    if error:
        return error
    path = os.path.join(cache, name)
    if not os.path.isfile(path):
        return jsonify({'error': f'Not in the viewport cache: {name}', 'missing': True}), 404
    try:
        if time.time() - os.path.getmtime(path) > CACHE_TOUCH_AFTER_S:
            os.utime(path, None)                                                  # <-- Used today: the tidy keeps what people open
    except OSError:
        pass
    return vv_shared.send_private_file(path)


@valevision_viewport_cache_api.post('/api/projects/<path:token>/viewport-cache/file')
@Na__Auth__Require(CACHE_WRITE_LEVEL)
def viewport_cache_write(token):
    cache, error = _cache_folder(token)
    if error:
        return error
    name, kind, error = _checked_name()
    if error:
        return error
    replace = request.args.get('replace') == '1'
    if replace and not _may_replace():
        return jsonify({'error': f'Only {vv_shared.DRAWINGS_LEVEL} and above, or a Layout Editor grant, may replace a cached file'}), 403
    path = os.path.join(cache, name)
    if os.path.isfile(path) and not replace:
        return jsonify({'success': True, 'name': name, 'exists': True})
    data = request.get_data(cache=False)
    problem = _content_error(kind, data)
    if problem:
        return jsonify({'error': problem}), 400
    vv_shared.write_bytes_atomic(path, data)
    removed = _tidy(cache, name)
    return jsonify({'success': True, 'name': name, 'bytes': len(data), 'replaced': replace, 'tidied': removed})

# endregion -------------------------------------------------------------------
