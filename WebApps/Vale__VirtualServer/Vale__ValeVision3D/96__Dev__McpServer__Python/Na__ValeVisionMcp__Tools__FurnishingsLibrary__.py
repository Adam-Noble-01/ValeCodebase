# =============================================================================
# VALEVISION 3D MCP - TOOLS - THE FURNISHINGS LIBRARY
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__FurnishingsLibrary__.py
# PURPOSE    : List the furnishings library, and port furniture into it from Adam's core
#              component library: SketchUp Asset -> ValeVision Asset in one call
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Adam, 25-Nov-2026: "the aim is in the future i can ask a agent to port a asset from my assets
#   library ... into ValeVision, so use the same asset codes etc for the GLBs". Plan of record:
#   ValeVision__PLAN__FurnishingsSystem__.md at the app root, sections 4 and 5.5.
# - A PORT IS FOUR STEPS, each the one home of its job:
#   1. SketchUp exports each component as the GLB Builder's own pair (Na__ValeVisionMcp__
#      FurnishingsSkpExporter__.rb, through the Na SketchUp MCP's bridge, su_bridge.py), in an
#      EMPTY window, inside an operation it aborts: the window ends as it began.
#   2. The library's build util names, versions and files them (Na__Furnishings__BuildUtil__Library__.py
#      convert): the same drawing as the latest version adds nothing, a changed one adds +0.0.1.
#   3. The card-picture renderer draws each new version through the app's own loader and PureEngine
#      (Na__ValeVisionMcp__FurnishingsCardRenderer__.py).
#   4. The build util writes the index and validates.
# - THE LIBRARY ROOT IS A SETTING (library): the app's 55__Furnishings__AssetLibrary by default, or a
#   scratch root for a trial port, or one day a TrueVision library. The register always comes from the app's.
#
# FRAMES:
# - A GLB is metres, Y up, origin at the component's insertion point. Sizes are integer mm in
#   SketchUp axes. Nothing here converts: the build util does, once.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1, MCP 1.2.1)
# - Initial build.
#
# =============================================================================

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_LIBRARY_DIR = Na__Core.NA_APP_DIR / '55__Furnishings__AssetLibrary'
NA_BUILD_UTIL = NA_LIBRARY_DIR / 'Na__Furnishings__BuildUtil__Library__.py'
NA_EXPORTER = Na__Core.NA_HERE / 'Na__ValeVisionMcp__FurnishingsSkpExporter__.rb'
NA_RENDERER = Na__Core.NA_HERE / 'Na__ValeVisionMcp__FurnishingsCardRenderer__.py'
NA_INDEX_FILE = 'FurnishingsLibrary__Index__.json'
NA_SU_BRIDGE = Na__Core.NA_APP_DIR.parents[3] / '08__Cloud__Repo__AgentSkills__Private' / '10-mcp-sketchup-3d-modeling-expert' / 'mcp-sketchup-3d-modeling-expert' / 'scripts' / 'su_bridge.py'
NA_LIBRARY_SCHEMA = {'type': 'string', 'description': 'The library root: the app\'s 55__Furnishings__AssetLibrary by default; a scratch folder for a trial port.'}


# -----------------------------------------------------------------------------
# REGION | The Build Util and the Bridge
# -----------------------------------------------------------------------------

def Na__FurnTool__Library(arguments):
    """The library root a call works on, made if it is a new scratch root."""
    root = Path(arguments.get('library') or NA_LIBRARY_DIR).resolve()
    if root != NA_LIBRARY_DIR.resolve():
        root.mkdir(parents=True, exist_ok=True)
    return root


def Na__FurnTool__Util(arguments, library, timeout=300):
    """Run the build util on a library: (exit code, its output)."""
    done = subprocess.run([sys.executable, str(NA_BUILD_UTIL)] + arguments + ['--library', str(library)], stdin=subprocess.DEVNULL,
                          capture_output=True, text=True, encoding='utf-8', timeout=timeout)
    return done.returncode, (done.stdout + done.stderr).strip()


def Na__FurnTool__Bridge():
    """The Na SketchUp MCP's own client, loaded from its skill."""
    if not NA_SU_BRIDGE.is_file():
        raise Na__ToolError('su_bridge.py is not at %s.' % NA_SU_BRIDGE, 'It belongs to the mcp-sketchup-3d-modeling-expert skill.')
    spec = importlib.util.spec_from_file_location('na_su_bridge', NA_SU_BRIDGE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Library
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_furnishings_library', 'List the furniture in the library',
          'Every furnishings asset that can be placed: its Id (the core library code), card name, category, size in mm (width, depth, height), every version and its files. With sources true, also every core library .skp the library can take, ported or not, and the categories.',
          {'library': NA_LIBRARY_SCHEMA,
           'sources': {'type': 'boolean', 'description': 'Also list the core library files that could be ported, with whether each is in the library yet.'}},
          read_only=True)
def Na__Tool__FurnishingsLibrary(arguments):
    library = Path(arguments.get('library') or NA_LIBRARY_DIR).resolve()
    index_path = library / NA_INDEX_FILE
    if not index_path.is_file():
        raise Na__ToolError('There is no index at %s.' % index_path, 'Run vv3d_furnishings_import_skp, or the build util\'s index command.')
    index = json.loads(index_path.read_text(encoding='utf-8'))
    rows = [{'id': row['Asset__Id'], 'name': row['Asset__Name'], 'category': row['Asset__Category'], 'series': row['Asset__Series'],
             'status': row['Asset__Status'], 'latestVersion': row['Asset__LatestVersion'],
             'sizeMm': [row['Asset__WidthMm'], row['Asset__DepthMm'], row['Asset__HeightMm']],
             'versions': row['Asset__Versions'], 'dataFile': row['Asset__DataFile']}
            for row in index['FurnishingsLibrary__Index__Assets']]
    data = {'library': str(library), 'assets': rows,
            'categories': [{'key': c['Category__Key'], 'label': c['Category__Label'], 'series': c['Category__Series']} for c in index['FurnishingsLibrary__Index__Categories']]}
    if arguments.get('sources'):
        code, text = Na__FurnTool__Util(['names', '--json'], library)
        if code not in (0, 1):
            raise Na__ToolError('The build util could not list the core library (exit %s): %s' % (code, text[-600:]))
        ported = {row['id'] for row in rows}
        data['sources'] = [{'id': row['code'], 'name': row['cardName'], 'category': row['category'], 'source': row['source'], 'ported': row['code'] in ported}
                           for row in json.loads(text)]
    return Na__Result__Data(data)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Porting
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_furnishings_import_skp', 'Port furniture from the core component library',
          'SketchUp Asset -> ValeVision Asset. Give the core library codes (18_1001) or file names. Each component is exported by the GLB Builder\'s own engines in an EMPTY SketchUp 2027 window, inside an operation that is aborted, so the window ends as it began (the counts before and after are in the answer). The pair is named and versioned into the library (the same drawing as its latest version adds nothing; a changed one adds +0.0.1, and no older file is touched), its card picture drawn by the app\'s own engine, then the index written and the library validated. Refuses a window that holds anything. Pass pid when more than one SketchUp is running.',
          {'codes': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Core library codes, such as 18_1001.'},
           'files': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Or .skp file names in the core library.'},
           'library': NA_LIBRARY_SCHEMA,
           'pictures': {'type': 'boolean', 'description': 'Draw the card pictures (default true). False leaves them for a later run, and validate reports them missing.'},
           'pid': {'type': 'integer', 'description': 'Which SketchUp window, from sketchup_status: an empty one.'}})
def Na__Tool__FurnishingsImportSkp(arguments):
    library = Na__FurnTool__Library(arguments)
    codes = arguments.get('codes') or []
    files = set(arguments.get('files') or [])
    if not codes and not files:
        raise Na__ToolError('Name what to port: codes (18_1001) or files.')

    # 1. WHICH FILES | The build util knows every core library file and its series
    code, text = Na__FurnTool__Util(['names', '--json'] + [item for c in codes for item in ('--code', c)], library)
    if code not in (0, 1):
        raise Na__ToolError('The build util could not read the core library: %s' % text[-600:])
    sources = [row for row in json.loads(text) if (not files or row['source'].split('/')[-1] in files)]
    missing = sorted(set(codes) - {row['code'] for row in sources}) + sorted(files - {row['source'].split('/')[-1] for row in sources})
    if not sources:
        raise Na__ToolError('None of those is a core library file this library takes: %s.' % ', '.join(missing),
                            'vv3d_furnishings_library with sources true lists them. Electrical and Heating are left out on purpose.')
    source_root = json.loads((NA_LIBRARY_DIR / 'FurnishingsLibrary__Register__.json').read_text(encoding='utf-8'))['FurnishingsLibrary__Register__Source']['Source__Root']

    # 2. SKETCHUP | An empty window only, everything inside an aborted operation
    bridge = Na__FurnTool__Bridge()
    try:
        info = bridge.na_pick(arguments.get('pid'))
    except SystemExit as stop:
        raise Na__ToolError(str(stop), 'Open an empty SketchUp 2027 window and pass its pid (sketchup_status lists them).')
    staging = Path(tempfile.mkdtemp(prefix='Na__FurnExport__'))
    read_path = staging / 'Na__FurnishingsExport__Read__.json'
    forward = lambda value: Path(value).as_posix()
    ruby = 'load %s\nNa__FurnishingsSkpExporter.run(%s, %s, %s, %s)' % (
        json.dumps(forward(NA_EXPORTER)), json.dumps(source_root), json.dumps([row['source'] for row in sources]),
        json.dumps(forward(staging)), json.dumps(forward(read_path)))
    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False, 'operation_name': 'Export furnishings components'}, timeout_s=600.0)
    if not reply.get('ok') or not read_path.is_file():
        raise Na__ToolError('SketchUp could not export them: %s' % json.dumps(reply)[:900],
                            'The exporter refuses a window holding anything: open an empty one. Staging kept at %s.' % staging)
    read = json.loads(read_path.read_text(encoding='utf-8'))

    # 3. FILE THEM, DRAW THE NEW CARDS, INDEX AND VALIDATE
    steps = {}
    _code, steps['folders'] = Na__FurnTool__Util(['folders'], library)
    code_convert, text_convert = Na__FurnTool__Util(['convert', str(read_path), '--json'], library)
    try:
        converted = json.loads(text_convert[text_convert.index('{'):])
    except ValueError:
        raise Na__ToolError('The conversion failed: %s' % text_convert[-900:], 'Staging kept at %s.' % staging)
    if arguments.get('pictures', True):
        if NA_RENDERER.is_file():
            done = subprocess.run([sys.executable, str(NA_RENDERER), '--library', str(library)], stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding='utf-8', timeout=900)
            steps['pictures'] = (done.stdout + done.stderr).strip()[-1500:]
        else:
            steps['pictures'] = 'The card-picture renderer is not there yet: pictures left for a later run.'
    _code, steps['index'] = Na__FurnTool__Util(['index'], library)
    code_valid, steps['validate'] = Na__FurnTool__Util(['validate'], library)
    if code_convert == 0 and code_valid == 0:
        shutil.rmtree(staging, ignore_errors=True)
    else:
        steps['staging'] = str(staging)
    return Na__Result__Data({
        'library': str(library), 'window': bridge.na_title(bridge.na_live(info) or {}),
        'modelUnchanged': read.get('Read__ModelUnchanged'), 'modelBefore': read.get('Read__ModelBefore'), 'modelAfter': read.get('Read__ModelAfter'),
        'exportSeconds': read.get('Read__Seconds'), 'glbBuilderVersion': read.get('Read__GlbBuilderVersion'),
        'results': converted['results'], 'problems': converted['problems'] + ['not found: %s' % name for name in missing],
        'valid': code_valid == 0, 'steps': steps})

# endregion -------------------------------------------------------------------
