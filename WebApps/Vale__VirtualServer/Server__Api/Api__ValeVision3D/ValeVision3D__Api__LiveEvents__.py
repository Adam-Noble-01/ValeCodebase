#!/usr/bin/env python3
# =============================================================================
# VALEVISION 3D - API - LIVE EVENTS (WHO CHANGED A PROJECT, AND WHO IS AT WORK)
# =============================================================================
#
# FILE       : ValeVision3D__Api__LiveEvents__.py
# MODULE     : ValeVision3D API Live Events
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Tell every open ValeVision 3D tab on a project, within a couple of
#              seconds, that the project changed and who changed it, and which
#              agents are at work in it, so nobody reloads to see an agent's work
# CREATED    : 15-Dec-2026
#
# DESCRIPTION:
# - WHY (Adam, 15-Dec-2026): "I want to add the same feature to ValeVision 3d but
#   because its on a live server the agent needs to have access like a user to
#   make live server realtime file edits". TrueVision 3D v2.190.23 did this on
#   Adam's own PC with one open event stream per project. This is ValeVision's,
#   for the live server, the PC's own server and the testing server alike.
# - A FEED THAT IS ASKED, NOT A STREAM HELD OPEN. Each API on the server runs
#   two plain gunicorn workers: a stream held open would take one of them for
#   as long as a tab is open, and two tabs would stop the app. So a tab asks
#   GET .../live?since=<seq> every couple of seconds while it is on screen and
#   is answered at once: the events after that number, and who is at work.
# - ONE SMALL FILE PER PROJECT, IN THE TEMP FOLDER. The two workers are two
#   processes, so what one hears the other must read: the last KEEP_EVENTS
#   events and the latest presence note of each actor are kept in
#   <temp>/Vale__LiveEvents/<this server's root>/ValeVision3D__LiveEvents__<id>__.json,
#   written under the shared cross-process lock (Na__Library__Locked) and read
#   without it (the write is an atomic replace). Nothing of a project is in it:
#   key names, a drawings fingerprint, who and when. It is never in the Projects
#   Master Library, so it is never synced, collected or pushed, and losing it
#   costs nothing: a tab that finds a new boot reads the record afresh (resync).
# - WHAT IS WRITTEN HERE ANNOUNCES ITSELF. The Projects blueprint calls
#   na_live_announce_project after a record write and na_live_announce_file
#   after a sibling file write; the placed-assets blueprint the same. Nothing
#   else needs to call anything.
# - WHO. The actor is the signed-in account (user:<its code>, with its name).
#   An agent signs in as an account too, and names itself in X-ValeVision-Actor
#   (agent:<name>); that header is only ever a label on a signed-in account's
#   own acts, so it grants nothing. X-ValeVision-Client is the writing window's
#   own id, so a tab never reacts to its own save.
# - PRESENCE. POST .../live/presence { note, focus, expiresMs } says "an agent
#   is working here" to every tab on the project. The latest note of each actor
#   is kept for PRESENCE_KEEP_S and sent with every answer, so a tab opened in
#   the middle of a job shows who is at work at once.
# - WHO MAY ASK. The people who use the Layout Editor (vv_shared.require_drawings:
#   Management and up, or a named grant). Never a client link: the route is in
#   no CLIENT_READ_ENDPOINTS, and carries its own decorator as well.
#
# ROUTES:
#   GET  /api/projects/<id>/live?since=<seq>&boot=<boot>   { ok, boot, seq, events, presence, resync }
#   POST /api/projects/<id>/live/presence                  { note, focus, expiresMs } -> { ok }
#   GET  /api/projects/<id>/live/drawings                  { ok, drawings, keysDigest, covers, keys }: the drawing keys as stored
#
# EVENTS (each one JSON object, keys in three stages, TrueVision's names):
#   ProjectChanged  LiveEvent__Envelope__Keys (top-level keys written or removed), __Drawings ({ savedIso, digest })
#   FileChanged     LiveEvent__Envelope__File (a sibling file's name)
#   Presence        LiveEvent__Envelope__Note, __Focus, __ExpiresMs (kept apart from the numbered events)
#   Every event:    __Seq (numbered events only), __Type, __Boot, __ProjectCode, __Actor, __Name, __UserCode,
#                   __ClientId, __Iso
#
# -----------------------------------------------------------------------------
#
# PORT NOTE:
# - Ported from   : TrueVision3D na-apps/ProjectVision__TrueVisionLiveEvents__Api__.py 1.1.1
#                   (TrueVision3D v2.190.28): the envelope, its key names, presence kept two minutes.
# - Parity        : diverged
# - Divergences   : asked, not streamed (two sync workers); kept in a file, not in memory (two
#                   processes); a sign-in at the drawings level instead of localhost only; the actor
#                   is the signed-in account, named by the server; no journal watch (the MCP says
#                   what it is doing itself); live/drawings answers the drawing keys in one read.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.65)
# - First build: the asked feed, presence, the drawing keys in one read, and the
#   two announce functions the write routes call.
#
# =============================================================================

# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import hashlib
import json
import os
import re
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from flask import Blueprint, jsonify, request

import ValeVision3D__Api__Core__ as vv_shared
from ValeShared__Auth__ import Na__Auth__CurrentUser
from ValeShared__Library__ import Na__Library__Locked

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Configuration
# -----------------------------------------------------------------------------

valevision_live_events_api = Blueprint('valevision_live_events_api', __name__)

CAPABILITY               = 'valevision-live-events'                               # <-- What GET /api/health could name; the page asks the feed itself
ACTOR_HEADER             = 'X-ValeVision-Actor'                                   # <-- agent:<name>: how a signed-in agent names itself
CLIENT_HEADER            = 'X-ValeVision-Client'                                  # <-- The writing window's own id: a tab ignores its own echo
KEEP_EVENTS              = 200                                                    # <-- Numbered events kept per project for a tab to catch up on
PRESENCE_KEEP_S          = 120                                                    # <-- An actor's latest note is sent to tabs this long after it was heard
PRESENCE_DEFAULT_MS      = 8000                                                   # <-- How long a note says it lasts when it does not say
PRESENCE_MAX_MS          = 600000
NOTE_LIMIT               = 300                                                    # <-- Characters of a presence note
KEY_LIMIT                = 200                                                    # <-- Keys named in one announcement
FOCUS_KEYS               = ('sheet', 'drawing', 'scene', 'view', 'step', 'steps', 'title')   # <-- What a presence note may say the agent is on
FOCUS_TEXT_LIMIT         = 160

AGENT_PATTERN            = re.compile(r'^agent:[A-Za-z0-9_.-]{1,60}$')
CLIENT_PATTERN           = re.compile(r'^[A-Za-z0-9_.-]{1,80}$')
KEY_PATTERN              = re.compile(r'^[A-Za-z0-9_]{1,120}$')

# WHERE THE FEED IS KEPT | One folder per server root, so a testing server and the PC's own
# server on one machine never read each other's events for the same project id.
EVENTS_DIR               = (Path(os.environ.get('VALEVISION3D_LIVE_EVENTS_DIR') or (Path(tempfile.gettempdir()) / 'Vale__LiveEvents'))
                            / hashlib.sha1(str(Path(vv_shared.VALE_ROOT).resolve()).encode('utf-8')).hexdigest()[:12])
_STATE_CACHE             = {}                                                     # <-- path -> ((mtime_ns, size), state): each worker's own, never trusted past the file's stamp

K                        = 'LiveEvent__Envelope__'                                # <-- Every envelope key starts with this

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Feed File
# -----------------------------------------------------------------------------

def _state_path(folder):
    return EVENTS_DIR / f'ValeVision3D__LiveEvents__{folder.name}__.json'


def _new_state():
    boot = datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S') + '-' + uuid.uuid4().hex[:6]
    return {'boot': boot, 'seq': 0, 'events': [], 'presence': {}}


def _read_state(path):
    """The feed as the file has it, or None when there is none yet. Cached on the file's stamp; a file being replaced this instant answers the last copy read."""
    try:
        stat = path.stat()
    except OSError:
        return None
    stamp = (stat.st_mtime_ns, stat.st_size)
    cached = _STATE_CACHE.get(path)
    if cached and cached[0] == stamp:
        return cached[1]
    try:
        state = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return cached[1] if cached else None
    if not isinstance(state, dict) or not isinstance(state.get('events'), list) or not isinstance(state.get('presence'), dict):
        return None
    _STATE_CACHE[path] = (stamp, state)
    return state


def _write_state(path, state):
    path.parent.mkdir(parents=True, exist_ok=True)
    vv_shared.write_bytes_atomic(str(path), json.dumps(state, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


def _live_presence(state, now):
    """The presence notes still worth showing: each actor's latest, heard within PRESENCE_KEEP_S."""
    out = []
    for note in (state.get('presence') or {}).values():
        if isinstance(note, dict) and now - float(note.get('heard') or 0) <= PRESENCE_KEEP_S:
            out.append(note.get('envelope'))
    return [row for row in out if isinstance(row, dict)]

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Who Is Acting
# -----------------------------------------------------------------------------

def _actor():
    """(actor, name, user code, client id) of this request: the signed-in account, as an agent when it names itself one."""
    user    = Na__Auth__CurrentUser() or {}
    code    = str(user.get('code') or '')
    claimed = (request.headers.get(ACTOR_HEADER) or '').strip()
    client  = (request.headers.get(CLIENT_HEADER) or '').strip()
    client  = client if CLIENT_PATTERN.match(client) else ''
    if AGENT_PATTERN.match(claimed):
        return claimed, claimed[len('agent:'):], code, client
    return 'user:' + (code or 'unknown'), (user.get('name') or user.get('email') or 'Someone'), code, client


def _envelope(kind, folder, state, **extra):
    actor, name, code, client = _actor()
    envelope = {
        K + 'Type'        : kind,
        K + 'Boot'        : state['boot'],
        K + 'ProjectCode' : folder.name,
        K + 'Actor'       : actor,
        K + 'Name'        : name,
        K + 'UserCode'    : code,
        K + 'ClientId'    : client,
        K + 'Iso'         : vv_shared.now_iso(),
    }
    for key, value in extra.items():
        if value is not None:
            envelope[K + key] = value
    return envelope


def _announce(folder, kind, **extra):
    """Add one numbered event to a project's feed. Never raises: a save is never failed by its announcement."""
    try:
        path = _state_path(folder)
        with Na__Library__Locked(path):
            state = _read_state(path) or _new_state()
            state = {'boot': state['boot'], 'seq': int(state.get('seq') or 0) + 1,
                     'events': list(state.get('events') or []), 'presence': dict(state.get('presence') or {})}
            envelope = _envelope(kind, folder, state, **extra)
            envelope[K + 'Seq'] = state['seq']
            state['events'] = (state['events'] + [envelope])[-KEEP_EVENTS:]
            now = time.time()
            state['presence'] = {actor: note for actor, note in state['presence'].items()
                                 if isinstance(note, dict) and now - float(note.get('heard') or 0) <= PRESENCE_KEEP_S}
            _write_state(path, state)
        return envelope
    except Exception as error:                                                    # noqa: BLE001
        vv_shared.log(f' [LIVE] {kind} for {getattr(folder, "name", folder)} was not announced ({type(error).__name__}: {error})')
        return None


def na_live_announce_project(folder, keys, drawings=None):
    """A record write: which top-level keys were written or removed, and the drawings fingerprint now on disk."""
    names = sorted({str(key) for key in (keys or []) if KEY_PATTERN.match(str(key))})[:KEY_LIMIT]
    if not names:
        return None
    return _announce(folder, 'ProjectChanged', Keys=names, Drawings=drawings if isinstance(drawings, dict) else None)


def na_live_announce_file(folder, file_name):
    """A sibling file write (the drawing notes)."""
    return _announce(folder, 'FileChanged', File=str(file_name))

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Routes
# -----------------------------------------------------------------------------

def _folder_or_404(token):
    folder = vv_shared.resolve_project(token)
    if not folder:
        return None, (jsonify({'ok': False, 'error': f'Project not found: {token}'}), 404)
    return folder, None


def _no_store(payload, status=200):
    response = jsonify(payload)
    response.headers['Cache-Control'] = 'no-store'
    return response, status


@valevision_live_events_api.get('/api/projects/<path:token>/live')
@vv_shared.require_drawings
def live_events(token):
    """
    What happened on the project after event number ?since, and who is at work.
    A tab that has heard nothing yet leaves since out and is told the number to
    ask from. resync true: the events it missed are gone (another boot, or more
    than the feed keeps), so it reads the drawings afresh.
    """
    folder, missing = _folder_or_404(token)
    if missing:
        return missing
    state = _read_state(_state_path(folder))
    now   = time.time()
    if state is None:                                                              # <-- No feed yet, or the temp folder was cleared: a tab that had one reads afresh
        return _no_store({'ok': True, 'boot': None, 'seq': 0, 'events': [], 'presence': [], 'resync': bool((request.args.get('boot') or '').strip())})
    seq    = int(state.get('seq') or 0)
    events = state.get('events') or []
    answer = {'ok': True, 'boot': state.get('boot'), 'seq': seq, 'events': [], 'presence': _live_presence(state, now), 'resync': False}
    since_text = (request.args.get('since') or '').strip()
    if not since_text:
        return _no_store(answer)                                                   # <-- A first ask: start from here
    try:
        since = int(since_text)
    except ValueError:
        return jsonify({'ok': False, 'error': 'since must be a number'}), 400
    boot   = (request.args.get('boot') or '').strip()
    oldest = int(events[0].get(K + 'Seq') or 0) if events else seq + 1
    if (boot and boot != state.get('boot')) or since > seq or (since < seq and since + 1 < oldest):
        answer['resync'] = True                                                    # <-- Another boot, or a gap the feed no longer holds
        return _no_store(answer)
    answer['events'] = [row for row in events if int(row.get(K + 'Seq') or 0) > since]
    return _no_store(answer)


@valevision_live_events_api.post('/api/projects/<path:token>/live/presence')
@vv_shared.require_drawings
def live_presence(token):
    """Say what the signed-in actor is doing on the project: { note, focus { sheet, drawing, scene, view, step, steps, title }, expiresMs }."""
    folder, missing = _folder_or_404(token)
    if missing:
        return missing
    body = request.get_json(silent=True)
    body = body if isinstance(body, dict) else {}
    note = str(body.get('note') or '').strip()[:NOTE_LIMIT]
    try:
        expires = int(body.get('expiresMs') or PRESENCE_DEFAULT_MS)
    except (TypeError, ValueError):
        expires = PRESENCE_DEFAULT_MS
    expires = max(1000, min(PRESENCE_MAX_MS, expires))
    focus_in = body.get('focus') if isinstance(body.get('focus'), dict) else {}
    focus = {}
    for name in FOCUS_KEYS:
        value = focus_in.get(name)
        if isinstance(value, bool) or value is None:
            continue
        if isinstance(value, (int, float)):
            focus[name] = value
        elif isinstance(value, str) and value.strip():
            focus[name] = value.strip()[:FOCUS_TEXT_LIMIT]
    try:
        path = _state_path(folder)
        with Na__Library__Locked(path):
            state = _read_state(path) or _new_state()
            state = {'boot': state['boot'], 'seq': int(state.get('seq') or 0),
                     'events': list(state.get('events') or []), 'presence': dict(state.get('presence') or {})}
            envelope = _envelope('Presence', folder, state, Note=note, Focus=focus or None, ExpiresMs=expires)
            now = time.time()
            state['presence'] = {actor: row for actor, row in state['presence'].items()
                                 if isinstance(row, dict) and now - float(row.get('heard') or 0) <= PRESENCE_KEEP_S}
            state['presence'][envelope[K + 'Actor']] = {'heard': now, 'envelope': envelope}
            _write_state(path, state)
    except OSError as error:
        vv_shared.log(f' [LIVE] presence for {folder.name} was not kept ({type(error).__name__}: {error})')
        return jsonify({'ok': False, 'error': 'the presence note could not be kept'}), 500
    return _no_store({'ok': True, 'actor': envelope[K + 'Actor'], 'name': envelope[K + 'Name']})


@valevision_live_events_api.get('/api/projects/<path:token>/live/drawings')
@vv_shared.require_drawings
def live_drawings(token):
    """
    The drawing keys of the record as stored (vv_shared.DRAWINGS_RECORD_KEYS) with the
    drawings fingerprint and the keys digest of the same read: what a tab takes in when
    the feed says the drawings changed, and what its save reads, merges with and is
    checked against.
    """
    folder, missing = _folder_or_404(token)
    if missing:
        return missing
    record = vv_shared.read_json_file(str(vv_shared.project_record_path(folder)))
    if record is None:
        return jsonify({'ok': False, 'error': f'The record of {folder.name} could not be read'}), 500
    keys = {name: record[name] for name in sorted(vv_shared.DRAWINGS_RECORD_KEYS) if name in record}
    return _no_store({
        'ok'         : True,
        'folderId'   : folder.name,
        'drawings'   : vv_shared.drawings_fingerprint(record),
        'keysDigest' : vv_shared.drawing_keys_digest(record),                      # <-- Sent back with the write this read is for (DRAWING_KEYS_BASE_HEADER)
        'covers'     : sorted(vv_shared.DRAWINGS_RECORD_KEYS),                     # <-- The keys this answer speaks for, present or not
        'keys'       : keys
    })

# endregion -------------------------------------------------------------------
