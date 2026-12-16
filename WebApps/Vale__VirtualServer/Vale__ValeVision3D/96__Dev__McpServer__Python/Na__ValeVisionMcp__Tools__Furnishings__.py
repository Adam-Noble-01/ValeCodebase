# =============================================================================
# VALEVISION 3D MCP - TOOLS - A PROJECT'S FURNISHINGS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__Furnishings__.py
# PURPOSE    : Read a project's furnishings as the app will draw them, change them, and try Show
#              and Transparency on the open page
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Plan of record: ValeVision__PLAN__FurnishingsSystem__.md at the app root, section 5.5. The
#   people's tools (Na__ValeVisionMcp__Tools__Entourage__.py) in the same shape. The library's own
#   tools (vv3d_furnishings_library, vv3d_furnishings_import_skp) are the converter's, in
#   Na__ValeVisionMcp__Tools__FurnishingsLibrary__.py.
# - EVERY SUM AND EVERY CHANGE IS THE APP'S OWN, run in Node (Na__ValeVisionMcp__FurnishingsSums__.mjs):
#   laying the key over the defaults, the next uid, the turn rule, pinning, Update to Latest, and the
#   insertion point that puts a footprint's centre on a spot. So a piece placed here stands exactly
#   where the page would put it, and nothing here can drift from the page.
# - A SPOT IS GIVEN EITHER WAY: centre_mm, where the footprint's centre goes (what a person sees), or
#   position_mm, the insertion point as saved. A turn alone is about the footprint's centre, and
#   Replace keeps the centre and the turn, as on the page.
# - A CHANGE TO REAL DATA ASKS FOR confirm_real_data, and first asks the server whether its copy is
#   newer than this PC's: newer wins on a push.
# - WHO DID WHAT: an agent's write is noted against the API's own NA_SYSTEMS, as people's and plants'
#   are, because Furnishings__SceneData is in the core's NA_SCENE_ASSETS_KEYS.
#
# FRAMES:
# - Positions are integer mm in three.js axes, Y up, as saved. RotationDeg is about +Y,
#   counter-clockwise seen from above, one decimal, absent at 0. Pin sizes are SketchUp axes.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
# - Per-piece freeze-off visibility (hidden boolean) on vv3d_furnishings_get and
#   vv3d_furnishings_edit (add and change).
#
# 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
# - Initial build: vv3d_furnishings_get, vv3d_furnishings_edit and vv3d_furnishings_preview.
#
# =============================================================================

import json
import subprocess

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
from Na__ValeVisionMcp__Tools__Project__ import NA_TARGET_SCHEMA
from Na__ValeVisionMcp__Tools__Vegetation__ import Na__VegEdit__RefuseIfServerNewer

NA_KEY = 'Furnishings__SceneData'
NA_SUMS_FILE = Na__Core.NA_HERE / 'Na__ValeVisionMcp__FurnishingsSums__.mjs'
NA_SPOT_SCHEMA = {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3}


# -----------------------------------------------------------------------------
# REGION | The Sums
# -----------------------------------------------------------------------------

def Na__FurnSums__Run(scene_data, ops=None):
    """The app's own sums, in Node: the key laid over the defaults, any changes made, and where each piece stands."""
    payload = {'sceneData': scene_data, 'appDir': str(Na__Core.NA_APP_DIR), 'ops': ops}
    done = subprocess.run(['node', str(NA_SUMS_FILE)], input=json.dumps(payload), capture_output=True, text=True, encoding='utf-8', timeout=120)
    if done.returncode == 2:
        refusal = json.loads(done.stderr.strip().splitlines()[-1])
        raise Na__ToolError(refusal['error'], refusal.get('hint'))
    if done.returncode != 0:
        raise Na__ToolError('The furnishings sums failed: %s' % done.stderr.strip()[:800], 'Is Node 22 on the PATH?')
    return json.loads(done.stdout)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_furnishings_get', 'Read a project\'s furnishings',
          'The pieces as the app will draw them: whether furnishings are on, where viewers start (show, transparency), each pinned asset and whether the library has a newer version, '
          'and each piece\'s uid, asset, name, version, insertion point, turn, size, footprint centre and corners, which way its front faces, the height of its top, and whether its files are on disk.',
          {'project': {'type': 'string'}, 'target': NA_TARGET_SCHEMA},
          required=['project'], read_only=True)
def Na__Tool__FurnishingsGet(arguments):
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], arguments.get('target') or 'real')
    record = Na__Core.Na__Project__Read(path)
    raw = record.get(NA_KEY)
    sums = Na__FurnSums__Run(raw or {})
    scene = sums['normalised']
    return Na__Result__Data({
        'project': folder.name,
        'rev': record.get('_rev', 0),
        'hasKey': raw is not None,
        'note': None if raw is not None else 'No key yet: furnishings are on (F08) with nothing placed. vv3d_furnishings_edit with add places the first piece.',
        'enabled': scene['Furnishings__SceneData__Enabled'],
        'showByDefault': scene['Furnishings__SceneData__ShowByDefault'],
        'defaultTransparencyPercent': scene['Furnishings__SceneData__DefaultTransparencyPercent'],
        'pins': sums['pins'],
        'items': sums['items']
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Changing
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_furnishings_edit', 'Change a project\'s furnishings',
          'Places, moves, turns, replaces and removes pieces, moves a pin to the library\'s newest version, and sets where viewers start, then writes the record\'s Furnishings__SceneData with a revision kept, as a save in the app does. '
          'Give a spot as centre_mm (where the footprint\'s centre goes) or position_mm (the insertion point as saved). A turn alone is about the footprint\'s centre; a replace keeps the centre and the turn. '
          'On target sandbox, try anything. On target real it needs confirm_real_data, and refuses if the server\'s copy is newer. dry_run says what would be drawn and writes nothing. Find a floor\'s level with vv3d_probe_surface.',
          {'project': {'type': 'string'},
           'target': NA_TARGET_SCHEMA,
           'confirm_real_data': {'type': 'boolean'},
           'dry_run': {'type': 'boolean'},
           'enabled': {'type': 'boolean', 'description': 'The Dev Tools switch. false takes every piece off the screen for everyone and keeps them in the record.'},
           'transparency_percent': {'type': 'number', 'minimum': 0, 'maximum': 90, 'description': 'Where every viewer opens the project.'},
           'show_by_default': {'type': 'boolean'},
           'add': {'type': 'array', 'description': 'New pieces.',
                   'items': {'type': 'object', 'required': ['asset_id'], 'properties': {
                       'asset_id': {'type': 'string', 'description': 'A library code, such as 18_1001. vv3d_furnishings_library lists them.'},
                       'centre_mm': dict(NA_SPOT_SCHEMA, description='Where the footprint\'s centre stands: integer mm, three.js axes, Y the floor\'s level.'),
                       'position_mm': dict(NA_SPOT_SCHEMA, description='Or the insertion point itself.'),
                       'rotation_deg': {'type': 'number', 'description': 'About +Y, counter-clockwise from above. 0 faces its front to +Z.'},
                       'hidden': {'type': 'boolean', 'description': 'Freeze off: faded ghost while Furnishings is open, hidden when closed.'}}}},
           'change': {'type': 'array', 'description': 'Pieces already placed, by uid.',
                      'items': {'type': 'object', 'required': ['uid'], 'properties': {
                          'uid': {'type': 'string'},
                          'asset_id': {'type': 'string', 'description': 'Replace it: it keeps its centre and turn unless a spot or turn is given too.'},
                          'centre_mm': NA_SPOT_SCHEMA, 'position_mm': NA_SPOT_SCHEMA,
                          'rotation_deg': {'type': 'number'},
                          'hidden': {'type': 'boolean', 'description': 'Freeze off (true) or unhide (false).'}}}},
           'remove': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Uids to take out.'},
           'update_to_latest': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Asset ids whose pin moves to the library\'s newest version (on the page this is an admin\'s button).'}},
          required=['project'], destructive=True)
def Na__Tool__FurnishingsEdit(arguments):
    target = arguments.get('target') or 'sandbox'
    dry_run = arguments.get('dry_run') is True
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], target)
    if target == 'real' and not dry_run:
        Na__Core.Na__Require__RealDataConfirmed(arguments)
        Na__VegEdit__RefuseIfServerNewer(folder)

    ops = {key: arguments[key] for key in ('enabled', 'transparency_percent', 'show_by_default', 'add', 'change', 'remove', 'update_to_latest') if key in arguments}
    if not ops:
        raise Na__ToolError('Nothing to change.', 'Give add, change, remove, update_to_latest, enabled, show_by_default or transparency_percent.')
    outcome = {}

    def change(current):
        before = Na__FurnSums__Run(current.get(NA_KEY) or {})
        after = Na__FurnSums__Run(current.get(NA_KEY) or {}, ops)
        outcome['pinned'] = after['pinned']
        outcome['updated'] = after['updated']
        outcome['pieces'] = [len(before['items']), len(after['items'])]
        outcome['items'] = after['items']
        outcome['pins'] = after['pins']
        return {NA_KEY: after['normalised']}, []

    if dry_run:
        change(Na__Core.Na__Project__Read(path))
        written = None
    else:
        written = Na__Core.Na__Record__Merge(folder, change)
    return Na__Result__Data({'project': folder.name, 'target': target, 'dryRun': dry_run, 'written': written, **outcome})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Trying It on the Page
# -----------------------------------------------------------------------------

NA_PREVIEW_JS = r'''async (change) => {
    const base = './02__Src__AppModules/19__System__Furnishings/';
    const door = await import(base + 'Na__Furnishings__.js');
    const data = await import(base + '02__Core__Data/Na__Furnishings__SceneData__.js');
    if (!door.Na__Furnishings__IsActive()) {
        throw new Error('furnishings are not running on this page: off for the project, or nothing placed and this person is not staff');
    }
    await door.Na__Furnishings__EnsureStarted();
    const run = await import(base + '03__System__SceneLayer/Na__Furnishings__Runtime__.js');
    const show = document.getElementById('naFurnishingsShowToggle');
    const slider = document.getElementById('naFurnishingsTransparencySlider');
    if (change.shown !== undefined) {
        run.Na__FurnRun__SetShown(change.shown === true);
        if (show) show.checked = change.shown === true;
    }
    if (change.transparency_percent !== undefined) {
        run.Na__FurnRun__SetTransparency(change.transparency_percent);       // <-- At once, so the answer below already holds it
        if (slider) {
            slider.value = String(change.transparency_percent);
            slider.dispatchEvent(new Event('input', { bubbles : true }));   // <-- The readout follows; never the change event, which holds the value for a save
        }
    }
    const layer = run.Na__FurnRun__GetLayer();
    return { stats : layer ? layer.stats() : null, unsavedChanges : data.Na__FurnData__IsDirty(), stamp : door.Na__Furnishings__GetContentStamp() };
}'''


@Na__Tool('vv3d_furnishings_preview', 'Try furnishings\' transparency or show on the page',
          'Sets Show Furnishings or Transparency on the open page only, as the menu would for a look. Nothing is saved and nothing is marked to save: to save them use vv3d_furnishings_edit.',
          {'transparency_percent': {'type': 'number', 'minimum': 0, 'maximum': 90}, 'shown': {'type': 'boolean'},
           'settle_ms': {'type': 'integer', 'description': 'Default 1500.'}})
def Na__Tool__FurnishingsPreview(arguments):
    page = Na__LiveApp.Na__Browser__RequirePage()
    change = {key: arguments[key] for key in ('transparency_percent', 'shown') if key in arguments}
    try:
        answer = page.evaluate(NA_PREVIEW_JS, change)
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:600], 'vv3d_open the project first, as staff if nothing is placed yet.')
    page.wait_for_timeout(int(arguments.get('settle_ms') or 1500))
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
