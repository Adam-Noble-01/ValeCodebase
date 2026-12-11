# =============================================================================
# VALEVISION 3D MCP - TOOLS - A PROJECT'S ANNOTATIONS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__Annotations__.py
# PURPOSE    : Read a project's notes and drawn volumes as the app will show them, add, change,
#              push, pull, style and remove them, and say what the open page is showing
# CREATED    : 11-Dec-2026
#
# DESCRIPTION:
# - Adam, 11-Dec-2026: "build MCP tools as you go to be able to test and build objects yourself in
#   ValeVision 3d". The furnishings' tools (Na__ValeVisionMcp__Tools__Furnishings__.py) in the
#   same shape, for the Annotations system (02__Src__AppModules/18__System__Annotations).
# - EVERY SUM AND EVERY CHANGE IS THE APP'S OWN, run in Node (Na__ValeVisionMcp__AnnotationsSums__.mjs):
#   the key laid over the defaults, the next uid, a note, a volume, a style made tidy and a face
#   pushed or pulled. So a volume built here is exactly what the page's Draw Volume and Push/Pull
#   tools would save.
# - A CHANGE TO REAL DATA ASKS FOR confirm_real_data, and first asks the server whether its copy is
#   newer than this PC's: newer wins on a push.
# - WHO DID WHAT: an agent's write is noted against the API's own NA_SYSTEMS, as furnishings' are,
#   because Annotations__SceneData is in the core's NA_SCENE_ASSETS_KEYS.
# - THE PAGE'S OWN TOOLS are tried with vv3d_click, vv3d_mouse and vv3d_key: vv3d_annotations_live
#   says where the panel, the Draw Volume tool, Push/Pull, the measurements box and the sizes
#   written on a volume stand, so a click-through can be checked without a picture.
#
# FRAMES:
# - Every point is integer mm in three.js axes, Y up, as saved. A size is [X, Y, Z].
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
# - Initial build: vv3d_annotations_get, vv3d_annotations_edit and vv3d_annotations_live.
#
# =============================================================================

import json
import subprocess

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
from Na__ValeVisionMcp__Tools__Project__ import NA_TARGET_SCHEMA
from Na__ValeVisionMcp__Tools__Vegetation__ import Na__VegEdit__RefuseIfServerNewer

NA_KEY = 'Annotations__SceneData'
NA_SUMS_FILE = Na__Core.NA_HERE / 'Na__ValeVisionMcp__AnnotationsSums__.mjs'
NA_POINT_SCHEMA = {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3}
NA_STYLE_SCHEMA = {'type': 'object', 'description': 'Any of these; what is left out keeps its value.', 'properties': {
    'edge_colour': {'type': 'string', 'description': 'Six hex digits, such as #d9281c.'},
    'edge_line': {'type': 'string', 'enum': ['Solid', 'Dashed', 'Dotted']},
    'edge_width_px': {'type': 'number', 'minimum': 1, 'maximum': 6},
    'face_colour': {'type': 'string'},
    'face_opacity_percent': {'type': 'number', 'minimum': 0, 'maximum': 100, 'description': '0 is edges only.'}}}
NA_PUSH_SCHEMA = {'type': 'object', 'required': ['face', 'distance_mm'], 'properties': {
    'face': {'type': 'string', 'enum': ['Top', 'Bottom', 'Left', 'Right', 'Front', 'Back'],
             'description': 'Top is +Y, Right is +X, Front is +Z.'},
    'distance_mm': {'type': 'number', 'description': 'Out is positive, in is negative.'}}}


# -----------------------------------------------------------------------------
# REGION | The Sums
# -----------------------------------------------------------------------------

def Na__AnnSums__Run(scene_data, ops=None):
    """The app's own sums, in Node: the key laid over the defaults, any changes made, and what each note and volume is."""
    payload = {'sceneData': scene_data, 'appDir': str(Na__Core.NA_APP_DIR), 'ops': ops}
    done = subprocess.run(['node', str(NA_SUMS_FILE)], input=json.dumps(payload), capture_output=True, text=True, encoding='utf-8', timeout=120)
    if done.returncode == 2:
        refusal = json.loads(done.stderr.strip().splitlines()[-1])
        raise Na__ToolError(refusal['error'], refusal.get('hint'))
    if done.returncode != 0:
        raise Na__ToolError('The annotations sums failed: %s' % done.stderr.strip()[:800], 'Is Node 22 on the PATH?')
    return json.loads(done.stdout)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_annotations_get', 'Read a project\'s annotations',
          'The notes and drawn volumes as the app will show them: each note\'s uid, kind, title, words, the point it is pinned to and where its card stands; '
          'each volume\'s uid, name, two corners, size, style (edge colour, solid, dashed or dotted, width, face colour and opacity) and whether it is on the 5 mm world grid; '
          'which of them a client is sent; and the kinds of note and style presets on offer.',
          {'project': {'type': 'string'}, 'target': NA_TARGET_SCHEMA},
          required=['project'], read_only=True)
def Na__Tool__AnnotationsGet(arguments):
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], arguments.get('target') or 'real')
    record = Na__Core.Na__Project__Read(path)
    raw = record.get(NA_KEY)
    sums = Na__AnnSums__Run(raw or {})
    scene = sums['normalised']
    return Na__Result__Data({
        'project': folder.name,
        'rev': record.get('_rev', 0),
        'hasKey': raw is not None,
        'note': None if raw is not None else 'No key yet: annotations are on with nothing added. vv3d_annotations_edit adds the first.',
        'enabled': scene['Annotations__SceneData__Enabled'],
        'showByDefault': scene['Annotations__SceneData__ShowByDefault'],
        'notes': sums['notes'],
        'volumes': sums['volumes'],
        'clientIsSent': sums['client'],
        'kinds': sums['kinds'],
        'presets': sums['presets'],
        'gridMm': sums['gridMm']
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Changing
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_annotations_edit', 'Change a project\'s annotations',
          'Adds, changes and removes notes and drawn volumes, pushes or pulls a volume\'s face, and styles a volume (red dotted edges, see-through faces), then writes the record\'s Annotations__SceneData with a revision kept, as a save in the app does. '
          'A note is pinned to anchor_mm, a point of the model; its card stands at label_mm, 450 mm above by default. A volume is a box square to the world: give min_mm and max_mm, or corner_mm and size_mm. '
          'On target sandbox, try anything. On target real it needs confirm_real_data, and refuses if the server\'s copy is newer. dry_run says what would be saved and writes nothing. Find a point on the model with vv3d_probe_surface.',
          {'project': {'type': 'string'},
           'target': NA_TARGET_SCHEMA,
           'confirm_real_data': {'type': 'boolean'},
           'dry_run': {'type': 'boolean'},
           'show_by_default': {'type': 'boolean', 'description': 'Whether every viewer opens the project with annotations showing.'},
           'add_notes': {'type': 'array', 'description': 'New notes.',
                         'items': {'type': 'object', 'required': ['anchor_mm', 'text'], 'properties': {
                             'kind': {'type': 'string', 'description': 'A kind\'s key or label, such as StructuralNote. Default: GeneralNote. vv3d_annotations_get lists them.'},
                             'title': {'type': 'string'},
                             'text': {'type': 'string'},
                             'anchor_mm': dict(NA_POINT_SCHEMA, description='The point of the model the note is about.'),
                             'label_mm': dict(NA_POINT_SCHEMA, description='Where its card stands. Default: 450 mm above the anchor.'),
                             'client_visible': {'type': 'boolean', 'description': 'Default: the kind\'s own.'}}}},
           'change_notes': {'type': 'array', 'description': 'Notes already there, by uid.',
                            'items': {'type': 'object', 'required': ['uid'], 'properties': {
                                'uid': {'type': 'string'}, 'kind': {'type': 'string'}, 'title': {'type': 'string'}, 'text': {'type': 'string'},
                                'anchor_mm': NA_POINT_SCHEMA, 'label_mm': NA_POINT_SCHEMA, 'client_visible': {'type': 'boolean'}}}},
           'add_volumes': {'type': 'array', 'description': 'New volumes.',
                           'items': {'type': 'object', 'properties': {
                               'name': {'type': 'string'},
                               'min_mm': NA_POINT_SCHEMA, 'max_mm': NA_POINT_SCHEMA,
                               'corner_mm': dict(NA_POINT_SCHEMA, description='Or one corner, with size_mm.'),
                               'size_mm': dict(NA_POINT_SCHEMA, description='[X, Y, Z] from corner_mm. A side may be negative.'),
                               'preset': {'type': 'string', 'description': 'A style preset, such as Red Dotted.'},
                               'style': NA_STYLE_SCHEMA,
                               'client_visible': {'type': 'boolean'}}}},
           'change_volumes': {'type': 'array', 'description': 'Volumes already there, by uid.',
                              'items': {'type': 'object', 'required': ['uid'], 'properties': {
                                  'uid': {'type': 'string'}, 'name': {'type': 'string'},
                                  'min_mm': NA_POINT_SCHEMA, 'max_mm': NA_POINT_SCHEMA, 'corner_mm': NA_POINT_SCHEMA, 'size_mm': NA_POINT_SCHEMA,
                                  'push_pull': {'description': 'One push or a list of them, as the page\'s Push/Pull does.',
                                                'anyOf': [NA_PUSH_SCHEMA, {'type': 'array', 'items': NA_PUSH_SCHEMA}]},
                                  'preset': {'type': 'string'}, 'style': NA_STYLE_SCHEMA, 'client_visible': {'type': 'boolean'}}}},
           'remove': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Uids of notes (N0001) and volumes (V0001) to take out.'}},
          required=['project'], destructive=True)
def Na__Tool__AnnotationsEdit(arguments):
    target = arguments.get('target') or 'sandbox'
    dry_run = arguments.get('dry_run') is True
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], target)
    if target == 'real' and not dry_run:
        Na__Core.Na__Require__RealDataConfirmed(arguments)
        Na__VegEdit__RefuseIfServerNewer(folder)

    ops = {key: arguments[key] for key in ('show_by_default', 'add_notes', 'change_notes', 'add_volumes', 'change_volumes', 'remove') if key in arguments}
    if not ops:
        raise Na__ToolError('Nothing to change.', 'Give add_notes, change_notes, add_volumes, change_volumes, remove or show_by_default.')
    outcome = {}

    def change(current):
        before = Na__AnnSums__Run(current.get(NA_KEY) or {})
        after = Na__AnnSums__Run(current.get(NA_KEY) or {}, ops)
        outcome['made'] = after['made']
        outcome['counts'] = {'notes': [len(before['notes']), len(after['notes'])], 'volumes': [len(before['volumes']), len(after['volumes'])]}
        outcome['notes'] = after['notes']
        outcome['volumes'] = after['volumes']
        outcome['clientIsSent'] = after['client']
        return {NA_KEY: after['normalised']}, []

    if dry_run:
        change(Na__Core.Na__Project__Read(path))
        written = None
    else:
        written = Na__Core.Na__Record__Merge(folder, change)
    return Na__Result__Data({'project': folder.name, 'target': target, 'dryRun': dry_run, 'written': written, **outcome})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | What the Open Page Is Showing
# -----------------------------------------------------------------------------

NA_LIVE_JS = r'''async (change) => {
    const base = './02__Src__AppModules/18__System__Annotations/';
    const door = await import(base + 'Na__Annotations__.js');
    if (!door.Na__Annotations__IsActive()) {
        throw new Error('annotations are not running on this page: off for the project, or nothing added and this person is not staff');
    }
    await door.Na__Annotations__EnsureStarted();
    const data = await import(base + '02__Core__Data/Na__Annotations__SceneData__.js');
    const run  = await import(base + '03__System__SceneLayer/Na__Annotations__Runtime__.js');
    const show = document.getElementById('naAnnotationsShowToggle');
    if (change.shown !== undefined) {
        run.Na__AnnRun__SetShown(change.shown === true);
        if (show) show.checked = change.shown === true;                       // <-- Never the change event, which holds the value for a save
    }

    // THE PANEL | Opened on a section when asked, and only read otherwise: it loads staff's code
    let panel = null;
    if (change.open_section || change.select_note !== undefined || change.select_volume !== undefined || document.getElementById('naAnnotationsHubPanel')) {
        const module = await import(base + '10__Ui__Panels/Na__Annotations__Panel__.js');
        if (change.open_section) {
            const menu = document.getElementById('naAnnotationsPanel');
            if (menu) menu.classList.add('is-open');                          // <-- As unfolding the menu section does: the panel follows the fold
            await module.Na__AnnPanel__Open(run.Na__AnnRun__GetContext(), change.open_section);
        }
        if (change.select_note !== undefined) module.Na__AnnPanel__SelectNote(change.select_note);
        if (change.select_volume !== undefined) module.Na__AnnPanel__SelectVolume(change.select_volume);
        panel = module.Na__AnnPanel__Status();
    }

    const layer = run.Na__AnnRun__GetLayer();
    const notes = run.Na__AnnRun__GetNotes();
    const vcb   = document.getElementById('naAnnotationsVcb');
    const scene = run.Na__AnnRun__GetSceneData();
    return {
        shown          : run.Na__AnnRun__IsShown(),
        volumes        : layer ? layer.stats() : null,
        boxesMm        : layer ? layer.boxes() : [],
        notes          : notes ? notes.stats() : null,
        inRecord       : scene ? { notes : scene.Annotations__SceneData__Notes.length, volumes : scene.Annotations__SceneData__Volumes.length } : null,
        panel,
        measurements   : vcb && !vcb.hidden ? { label : vcb.querySelector('.na-ann-vcb__label').textContent, value : vcb.querySelector('.na-ann-vcb__value').textContent, hint : vcb.querySelector('.na-ann-vcb__hint').textContent } : null,
        unsavedChanges : data.Na__AnnData__IsDirty(),
        work           : (() => { const work = data.Na__AnnData__Work(); return { me : work.me, isAdmin : work.isAdmin, owners : work.summary ? Object.keys(work.summary.Owners || {}).length : null }; })(),
        stamp          : door.Na__Annotations__GetContentStamp()
    };
}'''


@Na__Tool('vv3d_annotations_live', 'Say what the open page shows of the annotations',
          'On the open page: how many volumes and notes are drawn and where each note card is on the screen, each volume\'s box in mm, whether there are unsaved changes, and, once the Annotations panel is open, '
          'which section is up, what is picked, where the Draw Volume and Push/Pull tools stand (the click reached, the live size, what has been typed), what the measurements box says and the sizes written on the volume. '
          'open_section opens the staff panel on notes, modelling, project or changes; select_note and select_volume pick one; shown sets Show Annotations for a look. Nothing is saved. '
          'Try the tools themselves with vv3d_click, vv3d_mouse and vv3d_key, and find where a point is on the screen with vv3d_world_to_screen.',
          {'open_section': {'type': 'string', 'enum': ['notes', 'modelling', 'project', 'changes']},
           'select_note': {'type': 'string', 'description': 'A note\'s uid, or empty for none.'},
           'select_volume': {'type': 'string', 'description': 'A volume\'s uid, or empty for none.'},
           'shown': {'type': 'boolean'},
           'settle_ms': {'type': 'integer', 'description': 'Default 300.'}})
def Na__Tool__AnnotationsLive(arguments):
    page = Na__LiveApp.Na__Browser__RequirePage()
    change = {key: arguments[key] for key in ('open_section', 'select_note', 'select_volume', 'shown') if key in arguments}
    try:
        answer = page.evaluate(NA_LIVE_JS, change)
        if change:
            page.wait_for_timeout(int(arguments.get('settle_ms') or 300))
            answer = page.evaluate(NA_LIVE_JS, {})
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:600], 'vv3d_open the project first, as staff if nothing has been added yet.')
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
