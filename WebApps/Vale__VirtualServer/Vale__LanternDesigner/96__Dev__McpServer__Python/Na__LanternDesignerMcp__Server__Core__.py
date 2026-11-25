# =============================================================================
# VALE LANTERN DESIGNER MCP - PYTHON SERVER - CORE
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Server__Core__.py
# PURPOSE    : Shared paths, tool registry, result builders, Master Library
#              read/write helpers (via ValeShared__Library__), Node engine
#              bridge, and SketchUp bridge discovery.
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - ONE GEOMETRY BRAIN. All schema validation, plan size basis syncing, finish
#   syncing, geometry solving, and SketchUp build payload generation run in the
#   shipped JavaScript modules through Na__LanternDesignerMcp__NodeRunner__Engine__.cjs.
# - THE MASTER LIBRARY IS WRITTEN AS THE API WRITES IT. Na__Library__WriteJson
#   and Na__Library__CreateProject from Api__Shared/ValeShared__Library__.py give
#   the same cross-process locks, _rev checks, revision history, and scaffold
#   folders as Api__LanternDesigner/wsgi.py.
# - TWO PLACES A DESIGN CAN BE: "sandbox" (an agent's copy under
#   %LOCALAPPDATA%\VghLantern__TestServer\Agents\port_<N>\Sandbox) and "real"
#   (the PC's Vale__Projects__MasterLibrary mirror). Writing to "real" always
#   requires confirm_real_data: true.
# - PC ONLY: *.py, *.cjs and 96__Dev__*/ never sync to the live server.
#
# =============================================================================

import calendar
import importlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path


# -----------------------------------------------------------------------------
# REGION | Where Things Are
# -----------------------------------------------------------------------------

NA_HERE                 = Path(__file__).resolve().parent
NA_APP_DIR              = NA_HERE.parent                                        # <-- Vale__LanternDesigner
NA_MIRROR_DIR           = NA_APP_DIR.parent                                     # <-- Vale__VirtualServer
NA_LIBRARY_DIR          = NA_MIRROR_DIR / 'Vale__Projects__MasterLibrary'
NA_SHARED_LIBRARY_FILE  = NA_MIRROR_DIR / 'Server__Api' / 'Api__Shared' / 'ValeShared__Library__.py'
NA_NODE_ENGINE_FILE     = NA_HERE / 'Na__LanternDesignerMcp__NodeRunner__Engine__.cjs'
NA_MAIN_CONFIG_FILE     = NA_APP_DIR / '02__Src__AppModules' / '02__AppData' / 'VghLantern__AppConfig__Main__.json'
NA_DEVLOG_FILE          = NA_APP_DIR / 'VghLantern__DEVLOG__.md'
NA_TEST_SERVER_FILE     = NA_APP_DIR / 'VghLantern__TestServer__LocalServer__.py'
NA_AGENTS_ROOT          = Path(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')) / 'VghLantern__TestServer' / 'Agents'
NA_DEFAULT_TEST_PORT    = 8039
NA_FORBIDDEN_PORTS      = {
    8020: 'the Server Manager',
    8030: 'the shared Vale dev server',
    8031: "Adam's Lantern Designer testing server",
    8032: "Adam's ValeVision testing server",
}

NA_LANTERN_DESIGN_DIR   = 'LanternDesigner/UserData__LanternDesign'
NA_LANTERN_PROJECT_TYPE = 'LanternDesign'
NA_META_KEY             = 'VghLantern__ProjectFile__Metadata'
NA_META_PREFIX          = 'VghLantern__ProjectFile__Metadata__'
NA_LANTERNS_KEY         = 'VghLantern__ProjectFile__Lanterns'
NA_STAMP_KEY            = 'VghLantern__ProjectFile__ServerStamp'
NA_STAMP_PREFIX         = 'VghLantern__ProjectFile__ServerStamp__'
NA_STAMP_NOTE           = (
    'Written by the Lantern Designer API or MCP server, never by the browser app: '
    'who made this design, who saved it last, each editing session and every status or name change.'
)
NA_TRACKED_FIELDS       = ('DocumentStatus', 'ProjectName', 'DocumentName', 'ClientName')
NA_SESSION_GAP_S        = 1800
NA_KEEP_SESSIONS        = 500
NA_KEEP_EVENTS          = 300
NA_KEEP_REVISIONS       = 20
NA_REVISION_EVERY_S     = 600
NA_NOT_A_PROJECT        = ('ExampleProject',)

NA_WRITER_CODE          = 'LanternMcp'
NA_WRITER_NAME          = 'Lantern Designer MCP'
NA_PROJECT_ID_RE        = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.-]{0,120}$')

# Known locations of the SketchUp 3D Modeling skill bridge script (optional).
NA_SU_BRIDGE_GUESSES = (
    Path(r'd:\08__Cloud__Repo__AgentSkills__Private\10-mcp-sketchup-3d-modeling-expert\mcp-sketchup-3d-modeling-expert\scripts\su_bridge.py'),
    Path.home() / '.claude' / 'skills' / 'mcp-sketchup-3d-modeling-expert' / 'scripts' / 'su_bridge.py',
)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Results and Refusals
# -----------------------------------------------------------------------------

class Na__ToolError(Exception):
    """A tool saying no, in plain words: what went wrong and what to do next."""

    def __init__(self, message, hint=''):
        super().__init__(message)
        self.na_message = message
        self.na_hint = hint


def Na__Result__Data(data):
    return {
        'content': [{'type': 'text', 'text': json.dumps(data, indent=2, ensure_ascii=False)}],
        'isError': False,
    }


def Na__Result__Error(message, hint=''):
    text = message + ('\nWhat to do: ' + hint if hint else '')
    return {
        'content': [{'type': 'text', 'text': text}],
        'isError': True,
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tool Registry
# -----------------------------------------------------------------------------

NA_TOOLS = {}
NA_KEPT = {}
NA_NOTIFY_TOOLS_CHANGED = None


def Na__Keep(name, default):
    """Module state that survives a reload of the tool files."""
    return NA_KEPT.setdefault(name, default)


def Na__Tool(name, title, description, properties=None, required=None, read_only=False, destructive=False):
    """Register a tool handler in the global registry."""

    def register(handler):
        NA_TOOLS[name] = {
            'definition': {
                'name': name,
                'title': title,
                'description': description,
                'inputSchema': {
                    'type': 'object',
                    'properties': properties or {},
                    'required': required or [],
                    'additionalProperties': False,
                },
                'annotations': {
                    'title': title,
                    'readOnlyHint': read_only,
                    'destructiveHint': destructive,
                    'openWorldHint': False,
                },
            },
            'handler': handler,
        }
        return handler

    return register


def Na__Tool__CheckArguments(definition, arguments):
    schema = definition['inputSchema']
    for name in schema['required']:
        if name not in arguments:
            raise Na__ToolError('%s needs %s.' % (definition['name'], name), "See the tool's inputSchema.")
    for name in arguments:
        if name not in schema['properties']:
            raise Na__ToolError(
                '%s has no argument called %s.' % (definition['name'], name),
                'It takes: %s.' % ', '.join(sorted(schema['properties'])),
            )


def Na__Tools__Reload():
    """Reload every tool module and notify the client."""
    before = set(NA_TOOLS)
    files = sorted(path.stem for path in NA_HERE.glob('Na__LanternDesignerMcp__Tools__*.py'))
    saved = dict(NA_TOOLS)
    NA_TOOLS.clear()
    try:
        for name in files:
            if name in sys.modules:
                importlib.reload(sys.modules[name])
            else:
                importlib.import_module(name)
    except Exception as error:
        NA_TOOLS.clear()
        NA_TOOLS.update(saved)
        raise Na__ToolError(
            'The tools were left as they were: %s: %s' % (type(error).__name__, error),
            'Fix the file and call this again.',
        )
    if NA_NOTIFY_TOOLS_CHANGED:
        NA_NOTIFY_TOOLS_CHANGED()
    return {
        'tools': len(NA_TOOLS),
        'added': sorted(set(NA_TOOLS) - before),
        'removed': sorted(before - set(NA_TOOLS)),
        'files': files,
        'clientTold': bool(NA_NOTIFY_TOOLS_CHANGED),
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | App Metadata and Node Engine Runner
# -----------------------------------------------------------------------------

def Na__App__Version():
    try:
        cfg = json.loads(NA_MAIN_CONFIG_FILE.read_text(encoding='utf-8'))
        app_block = cfg.get('VghLantern__Application__Config') or {}
        ver = app_block.get('VghLantern__Application__Config__AppVersion')
        if ver:
            return str(ver)
    except (OSError, ValueError):
        pass
    return 'unknown'


def Na__Node__Binary():
    return shutil.which('node')


def Na__Node__Run(payload, timeout_s=60):
    """Execute one action in Na__LanternDesignerMcp__NodeRunner__Engine__.cjs."""
    node = Na__Node__Binary()
    if not node:
        raise Na__ToolError(
            'Node.js was not found on PATH.',
            'Install Node.js so Lantern Designer geometry and SketchUp export modules can run.',
        )
    if not NA_NODE_ENGINE_FILE.is_file():
        raise Na__ToolError(
            'Node engine file missing: %s' % NA_NODE_ENGINE_FILE,
            'Verify 96__Dev__McpServer__Python is intact.',
        )
    proc = subprocess.run(
        [node, str(NA_NODE_ENGINE_FILE)],
        input=json.dumps(payload, ensure_ascii=False),
        capture_output=True,
        text=True,
        encoding='utf-8',
        cwd=str(NA_APP_DIR),
        timeout=timeout_s,
    )
    stdout = (proc.stdout or '').strip()
    if not stdout:
        stderr = (proc.stderr or '').strip()[-1500:]
        raise Na__ToolError(
            'Lantern Designer Node engine returned no output (exit %s).' % proc.returncode,
            stderr or 'Check that Vale__LanternDesigner scripts are intact.',
        )
    try:
        reply = json.loads(stdout.splitlines()[-1])
    except ValueError as err:
        raise Na__ToolError(
            'Lantern Designer Node engine returned invalid JSON: %s' % err,
            (proc.stderr or stdout)[-1200:],
        )
    if not reply.get('ok'):
        raise Na__ToolError(
            str(reply.get('error') or 'Lantern Designer Node engine reported a failure.'),
            '\n'.join(reply.get('stack') or []) or (proc.stderr or '').strip()[-800:],
        )
    return reply

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Master Library and Sandbox Storage
# -----------------------------------------------------------------------------

NA_SHARED_LIBRARY = None


def Na__Library():
    """Load the API's own ValeShared__Library__ module against the real mirror."""
    global NA_SHARED_LIBRARY
    if NA_SHARED_LIBRARY is None:
        os.environ['VALE_ROOT'] = str(NA_MIRROR_DIR)
        spec = importlib.util.spec_from_file_location('na_lantern_shared_library', str(NA_SHARED_LIBRARY_FILE))
        module = importlib.util.module_from_spec(spec)
        sys.modules['na_lantern_shared_library'] = module
        spec.loader.exec_module(module)
        NA_SHARED_LIBRARY = module
    return NA_SHARED_LIBRARY


def Na__Target__Resolve(arguments):
    """Return (target_name, library_root_dir) for 'sandbox' or 'real'."""
    target = str(arguments.get('target') or 'sandbox').strip().lower()
    if target == 'real':
        return 'real', NA_LIBRARY_DIR
    if target == 'sandbox':
        port = int(arguments.get('sandbox_port') or NA_DEFAULT_TEST_PORT)
        root = NA_AGENTS_ROOT / ('port_%d' % port) / 'Sandbox' / 'Vale__Projects__MasterLibrary'
        root.mkdir(parents=True, exist_ok=True)
        return 'sandbox', root
    raise Na__ToolError('target must be "sandbox" or "real" (got %r).' % target)


def Na__Require__RealDataConfirmed(arguments, target):
    if target == 'real' and arguments.get('confirm_real_data') is not True:
        raise Na__ToolError(
            'This writes to the real Vale__Projects__MasterLibrary on this PC.',
            'Test on target "sandbox" first, or pass confirm_real_data: true when Adam has authorised creating or updating the real project.',
        )


def Na__Library__Folders(library_root):
    """Return {project_id: folder_path} for every valid project folder under library_root."""
    found = {}
    root = Path(library_root)
    if not root.is_dir():
        return found
    for year_dir in sorted(root.glob('ValeProjects__*')):
        if not year_dir.is_dir():
            continue
        for folder in sorted(year_dir.iterdir()):
            if not folder.is_dir():
                continue
            if any(token in folder.name for token in NA_NOT_A_PROJECT):
                continue
            if (folder / ('ProjectData__%s__.json' % folder.name)).is_file():
                found[folder.name] = folder
    return found


def Na__Design__Path(folder):
    return Path(folder) / NA_LANTERN_DESIGN_DIR / ('VghLantern__ProjectFile__%s__.json' % Path(folder).name)


def Na__Project__FindIn(library_root, project_id):
    """Resolve an exact or unambiguous partial project id within library_root."""
    text = str(project_id or '').strip().split('/')[-1]
    if not NA_PROJECT_ID_RE.match(text):
        raise Na__ToolError(
            '"%s" is not a valid project id.' % text,
            'Use the library folder name such as 64481__Telfer-Smith, or list projects with vgh_lantern_project_list.',
        )
    folders = Na__Library__Folders(library_root)
    if text in folders:
        return folders[text]
    wanted = text.lower()
    matches = sorted(name for name in folders if wanted in name.lower())
    if len(matches) == 1:
        return folders[matches[0]]
    hint = ('Did you mean: %s?' % ', '.join(matches[:8])) if matches else 'Run vgh_lantern_project_list to see available projects.'
    raise Na__ToolError('No project matching %r found.' % text, hint)


def Na__Project__CreateFolder(library_root, target, project_code, project_name, year=None):
    """Create a new Master Library project folder using ValeShared__Library__ rules."""
    lib = Na__Library()
    try:
        project_id = lib.Na__Library__NewProjectId(project_code, project_name)
    except ValueError as err:
        raise Na__ToolError(str(err), 'Pass a job number (for example "64481") and project name (for example "Telfer-Smith").')

    existing = Na__Library__Folders(library_root)
    if project_id in existing:
        return project_id, existing[project_id], False

    record = lib.Na__Library__NewRecord(project_code, project_name, NA_LANTERN_PROJECT_TYPE)
    year_str = str(year or time.strftime('%Y', time.gmtime()))
    if not re.match(r'^\d{4}$', year_str):
        raise Na__ToolError('year must be four digits (got %r).' % year_str)

    if target == 'real':
        try:
            folder = lib.Na__Library__CreateProject(project_id, record, NA_WRITER_CODE, year=year_str)
        except FileExistsError:
            folder = lib.Na__Library__Find(project_id)
            return project_id, folder, False
        except (OSError, ValueError) as err:
            raise Na__ToolError('Could not create library project: %s' % err)
        return project_id, folder, True

    # Sandbox project creation uses the exact same scaffold and record shape.
    folder = Path(library_root) / ('ValeProjects__%s' % year_str) / project_id
    folder.mkdir(parents=True, exist_ok=True)
    lib.Na__Library__Scaffold(folder)
    lib.Na__Library__WriteJson(
        folder / ('ProjectData__%s__.json' % project_id),
        record,
        user_code=NA_WRITER_CODE,
        project_folder=folder,
    )
    return project_id, folder, True


def Na__Utc(when=None):
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() if when is None else when))


def Na__UtcSeconds(text):
    try:
        return float(calendar.timegm(time.strptime(str(text), '%Y-%m-%dT%H:%M:%SZ')))
    except (TypeError, ValueError):
        return None


def Na__Stamp__New(who_code=NA_WRITER_CODE, who_name=NA_WRITER_NAME):
    utc = Na__Utc()
    who = {'Code': who_code, 'Name': who_name}
    return {
        NA_STAMP_PREFIX + 'Description': NA_STAMP_NOTE,
        NA_STAMP_PREFIX + 'CreatedBy': who,
        NA_STAMP_PREFIX + 'CreatedUtc': utc,
        NA_STAMP_PREFIX + 'SavedBy': who,
        NA_STAMP_PREFIX + 'SavedUtc': utc,
        NA_STAMP_PREFIX + 'EditSessions': [{'Code': who_code, 'Name': who_name, 'FromUtc': utc, 'ToUtc': utc, 'Saves': 1}],
        NA_STAMP_PREFIX + 'Events': [],
    }


def Na__Stamp__RecordEdit(stamp, old_meta, new_meta, who_code=NA_WRITER_CODE, who_name=NA_WRITER_NAME):
    now = time.time()
    utc = Na__Utc(now)
    who = {'Code': who_code, 'Name': who_name}
    stamp = dict(stamp) if isinstance(stamp, dict) else {}
    sessions = [dict(s) for s in (stamp.get(NA_STAMP_PREFIX + 'EditSessions') or []) if isinstance(s, dict)]
    events = [dict(e) for e in (stamp.get(NA_STAMP_PREFIX + 'Events') or []) if isinstance(e, dict)]

    last = sessions[-1] if sessions else None
    last_to = Na__UtcSeconds(last.get('ToUtc')) if last else None
    if last and last.get('Code') == who_code and last_to is not None and now - last_to <= NA_SESSION_GAP_S:
        last['ToUtc'] = utc
        last['Saves'] = int(last.get('Saves') or 0) + 1
        last['Name'] = who_name
    else:
        sessions.append({'Code': who_code, 'Name': who_name, 'FromUtc': utc, 'ToUtc': utc, 'Saves': 1})

    for field in NA_TRACKED_FIELDS:
        before = str((old_meta or {}).get(NA_META_PREFIX + field) or '').strip()
        after = str((new_meta or {}).get(NA_META_PREFIX + field) or '').strip()
        if field == 'DocumentStatus':
            before, after = before or 'Draft', after or 'Draft'
        if before == after:
            continue
        events.append({'Utc': utc, 'Code': who_code, 'Name': who_name, 'Field': field, 'From': before, 'To': after})

    stamp[NA_STAMP_PREFIX + 'Description'] = NA_STAMP_NOTE
    stamp[NA_STAMP_PREFIX + 'SavedBy'] = who
    stamp[NA_STAMP_PREFIX + 'SavedUtc'] = utc
    stamp[NA_STAMP_PREFIX + 'EditSessions'] = sessions[-NA_KEEP_SESSIONS:]
    stamp[NA_STAMP_PREFIX + 'Events'] = events[-NA_KEEP_EVENTS:]
    return stamp


def Na__Design__Write(folder, design, is_create=False, expected_rev=None):
    """Atomically write a Lantern design JSON with lock, ServerStamp, and _rev."""
    lib = Na__Library()
    path = Na__Design__Path(folder)
    with lib.Na__Library__Locked(path):
        current = lib.Na__Library__ReadJson(path) if path.is_file() else None
        if is_create and current is not None:
            raise Na__ToolError(
                '%s already has a Lantern design.' % Path(folder).name,
                'Use vgh_lantern_lantern_configure to edit it, or vgh_lantern_project_get to inspect it.',
            )
        to_write = dict(design)
        to_write.pop('_rev', None)
        meta = to_write.get(NA_META_KEY)
        if not isinstance(meta, dict):
            meta = to_write[NA_META_KEY] = {}
        meta[NA_META_PREFIX + 'LibraryId'] = Path(folder).name

        if current is None:
            to_write[NA_STAMP_KEY] = Na__Stamp__New()
            res = lib.Na__Library__WriteJson(
                path, to_write, user_code=NA_WRITER_CODE, project_folder=Path(folder),
                keep_revisions=NA_KEEP_REVISIONS, revision_every_s=NA_REVISION_EVERY_S,
            )
        else:
            old_meta = current.get(NA_META_KEY) if isinstance(current.get(NA_META_KEY), dict) else {}
            old_stamp = current.get(NA_STAMP_KEY) if isinstance(current.get(NA_STAMP_KEY), dict) else {}
            to_write[NA_STAMP_KEY] = Na__Stamp__RecordEdit(old_stamp, old_meta, meta)
            try:
                res = lib.Na__Library__WriteJson(
                    path, to_write, user_code=NA_WRITER_CODE, project_folder=Path(folder),
                    expected_rev=expected_rev,
                    keep_revisions=NA_KEEP_REVISIONS, revision_every_s=NA_REVISION_EVERY_S,
                )
            except lib.Na__Library__Conflict as conflict:
                raise Na__ToolError(
                    'Design %s was modified concurrently (now _rev %s).' % (Path(folder).name, conflict.current.get('_rev', 0)),
                    'Re-read the project with vgh_lantern_project_get and retry.',
                )
        return path, res


def Na__Design__Summary(project_id, folder, design):
    meta = design.get(NA_META_KEY) if isinstance(design.get(NA_META_KEY), dict) else {}
    lanterns = design.get(NA_LANTERNS_KEY) if isinstance(design.get(NA_LANTERNS_KEY), list) else []
    lantern_briefs = []
    for idx, ltn in enumerate(lanterns):
        ic = ltn.get('Lantern__Identity__Config') or {}
        fc = ltn.get('Lantern__Form__Config') or {}
        dc = ltn.get('Lantern__Dimensions__Config') or {}
        pc = ltn.get('Lantern__RoofPitch__Config') or {}
        lantern_briefs.append({
            'index': idx,
            'id': ic.get('Lantern__Identity__Config__Id', ''),
            'title': ic.get('Lantern__Identity__Config__Title', ''),
            'reference': ic.get('Lantern__Identity__Config__Reference', ''),
            'quantity': ic.get('Lantern__Identity__Config__Quantity', 1),
            'roofForm': fc.get('Lantern__Form__Config__RoofForm', ''),
            'widthMm': dc.get('Lantern__Dimensions__Config__WidthMm'),
            'depthMm': dc.get('Lantern__Dimensions__Config__DepthMm'),
            'pitchDegrees': pc.get('Lantern__RoofPitch__Config__PitchDegrees'),
        })
    return {
        'libraryId': project_id,
        'year': Path(folder).parent.name.replace('ValeProjects__', ''),
        'projectCode': meta.get(NA_META_PREFIX + 'ProjectCode', ''),
        'projectName': meta.get(NA_META_PREFIX + 'ProjectName', ''),
        'documentName': meta.get(NA_META_PREFIX + 'DocumentName', ''),
        'status': meta.get(NA_META_PREFIX + 'DocumentStatus', 'Draft'),
        'dateModified': meta.get(NA_META_PREFIX + 'DateModified', ''),
        'rev': int(design.get('_rev', 0) or 0),
        'lanternCount': len(lanterns),
        'lanterns': lantern_briefs,
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | SketchUp Bridge Discovery (optional live import helper)
# -----------------------------------------------------------------------------

NA_SU_BRIDGE_MOD = None


def Na__SketchUpBridge__Path():
    env_path = os.environ.get('NA_SU_BRIDGE_PATH')
    if env_path and Path(env_path).is_file():
        return Path(env_path)
    for guess in NA_SU_BRIDGE_GUESSES:
        if guess.is_file():
            return guess
    return None


def Na__SketchUpBridge__Load():
    global NA_SU_BRIDGE_MOD
    if NA_SU_BRIDGE_MOD is not None:
        return NA_SU_BRIDGE_MOD
    path = Na__SketchUpBridge__Path()
    if path is None:
        raise Na__ToolError(
            'SketchUp bridge module su_bridge.py was not found.',
            'Set NA_SU_BRIDGE_PATH or ensure the 10-mcp-sketchup-3d-modeling-expert skill is installed.',
        )
    spec = importlib.util.spec_from_file_location('na_lantern_su_bridge', str(path))
    mod = importlib.util.module_from_spec(spec)
    sys.modules['na_lantern_su_bridge'] = mod
    spec.loader.exec_module(mod)
    NA_SU_BRIDGE_MOD = mod
    return mod

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
