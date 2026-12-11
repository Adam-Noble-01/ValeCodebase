# =============================================================================
# VALEVISION 3D MCP - TOOLS - SCENE GROUPS, NEW 3D SCENES, CUTS AND SCENE CARDS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__Scenes__.py
# PURPOSE    : Sort a project's saved scenes into carousel groups, add 3D scenes made by
#              camera (a 3D plan, a 3D section), configure per-scene navigation mode and
#              advanced options (fly/walk mode, manual-doors-only, layout-editor-only,
#              opening scene), bind a section cut to a scene, and draw each card's picture
#              with the app's own thumbnail renderer
# CREATED    : 01-Dec-2026 (MCP 1.3.0)
# UPDATED    : 10-Dec-2026 (MCP 1.3.2 - opening_scene: the scene the model opens on, one per project)
#              11-Dec-2026 (MCP 1.3.4 - show_annotations: a scene shown without the notes and drawn volumes)
#
# DESCRIPTION:
# - Adam, 01-Dec-2026, on 64481 Telfer-Smith: "put the exterior scenes in a scene group for
#   Exterior 3D Views ... Add a "Sections & Plan" group and make 2 new scenes on a plan cut ...
#   A Cross Section ... both sections use 3d views not 2d." Done by hand that day ("You nailed
#   it"), then: "update the code / mcp / skills so you can also do it in the future."
# - THE RECORD IS THE APP'S OWN SHAPE. PresentationMode__SavedCameraScenes (groups, scenes,
#   Order restarting at 1 inside each group) and CrossSection__SceneData (a cut bound to a
#   scene by NAME, stamped with the scene id), as the Scenes panel and the Cross Sections tool
#   write them (Na__PresentationMode__SceneGroups__Data__.js, Na__CrossSectionView__SceneData.js).
#   Every other key, and every other scene, is left as the file has it.
# - A 3D CUT IS A NORMAL 3D SCENE WITH A BINDING. Activating the scene applies the cut, and
#   every scene without a binding clears it, so nothing leaks between cards.
# - THE CARD'S PICTURE IS THE APP'S OWN. vv3d_scene_thumbnails snaps the open page to the scene,
#   lets it settle, and calls Na__PresentationMode__Thumbnail__RenderCurrentViewportToWebp
#   through the page helpers, then files the WebP where the API's asset route files it:
#   <project>/ValeVision3D/Content__AnimationScenes__Thumbnails/<scene id>.webp, with
#   ThumbnailUrl and ThumbnailVersion on the scene. Agents never sign in on real data, so the
#   picture is drawn on the sandbox and filed on the PC, and a push takes it to the server.
# - ONE OPENING SCENE PER PROJECT (v2.99.33). opening_scene true writes
#   PresentationMode__Scene__OpeningScene on that scene and takes it off every other, as the
#   Scenes panel's Opening scene tick box does; the app's GetDefaultScene opens the model on
#   it (in Orbit, as every page load). Refused on a drawing card or a layout-editor-only scene.
#
# FRAMES:
# - Saved values are integer mm in three.js axes, Y up. frame "sketchup" takes SketchUp mm,
#   Z up, as vv3d_glb_region.py measures, and swaps once on the way in: three = (x, z, -y).
# - A cut keeps the side its normal points to. Its PositionMm is normal . point, in mm; a plan
#   cut is normal (0, -1, 0) and PositionMm = -height (Na__CrossSectionView__SystemLogic.js).
# - A camera's rotation is three.js Object3D.lookAt from position to target, as Euler XYZ in
#   radians. OrbitControls re-aims at the orbit target on every update, so the target is what
#   really decides where it looks; the rotation is kept consistent with it.
#
# =============================================================================

import base64
import copy
import datetime
import json
import math
import time
from pathlib import Path

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp

NA_SCENES_KEY      = 'PresentationMode__SavedCameraScenes'
NA_GROUPS          = 'PresentationMode__SavedCameraScenes__Groups'
NA_SCENES          = 'PresentationMode__SavedCameraScenes__Scenes'
NA_NAV_MODE_KEY    = 'PresentationMode__Scene__NavigationMode'                      # <-- 'fly' or 'walk'; absent means 'orbit'
NA_NAV_MODES       = ('orbit', 'fly', 'walk')
NA_MANUAL_DOORS_KEY = 'PresentationMode__Scene__ManualDoorsOnly'                    # <-- True suppresses Fly/Walk door proximity on scene arrival; absent means False
NA_LAYOUT_ONLY_KEY = 'PresentationMode__Scene__LayoutEditorOnly'                    # <-- True hides scene from viewer carousel; absent means False
NA_HIDE_NOTES_KEY  = 'PresentationMode__Scene__HideAnnotations'                    # <-- True: this scene is shown without the project's notes and drawn volumes; absent means shown
NA_OPENING_KEY     = 'PresentationMode__Scene__OpeningScene'                        # <-- True: the model opens on this scene; one per project, absent means False
NA_CUTS_KEY        = 'CrossSection__SceneData'
NA_CUTS_SCENES     = 'CrossSection__SceneData__Scenes'
NA_CUTS_DESCRIPTION = ('Per-scene ValeVision cross section bindings. Keyed by Presentation Mode scene NAME (stable across '
                       'SketchUp cloud re-syncs). Owned by ValeVision \u2014 the SketchUp cloud sync plugin must never write this object.')
NA_THUMBS_DIR      = Path('ValeVision3D') / 'Content__AnimationScenes__Thumbnails'   # <-- The API's APP_BUCKET / SCENE_THUMBS_DIR
NA_THUMBS_REL      = 'PresentationMode/Thumbnails/'                                 # <-- The app's relUrl for a card picture
NA_LABEL_MAX_CHARS = 12                                                             # <-- A phone card shows about 12 characters (valevision-scenes.md)
NA_TARGET_SCHEMA   = {'type': 'string', 'enum': ['real', 'sandbox'],
                      'description': 'sandbox (default): this server\'s copy on its testing server. real: the PC mirror, which a push sends to the live server.'}
NA_POINT_SCHEMA    = {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3}
NA_SECTION_SCHEMA  = {'type': 'object', 'description': (
    'A cut bound to the scene. plan_height_mm: a plan cut at that height (three.js Y, the same as SketchUp Z), keeping what is below. '
    'Or point_mm and normal: an upright cut through that point, keeping the side the normal points to (in frame). '
    'clear: true binds "no cut" explicitly. remove: true takes the binding away.'),
    'properties': {'plan_height_mm': {'type': 'number'}, 'point_mm': NA_POINT_SCHEMA, 'normal': NA_POINT_SCHEMA,
                   'name': {'type': 'string'}, 'clear': {'type': 'boolean'}, 'remove': {'type': 'boolean'}}}


# -----------------------------------------------------------------------------
# REGION | Frames and Cameras
# -----------------------------------------------------------------------------

def Na__Scenes__ToThree(point, frame):
    """A point or direction in the call's frame, as three.js axes."""
    x, y, z = (float(value) for value in point)
    return [x, z, -y] if frame == 'sketchup' else [x, y, z]


def Na__Scenes__LookAtEuler(position, target):
    """three.js Object3D.lookAt for a camera (its -Z towards the target, Y up), as Euler XYZ radians."""
    zx, zy, zz = (position[i] - target[i] for i in range(3))
    length = math.sqrt(zx * zx + zy * zy + zz * zz)
    if length < 1.0:
        raise Na__ToolError('The camera and its target are the same point.', 'Give a target at least a few hundred mm away.')
    zx, zy, zz = zx / length, zy / length, zz / length
    xx, xy, xz = zz, 0.0, -zx                                                   # <-- up (0, 1, 0) x z
    side = math.sqrt(xx * xx + xz * xz)
    if side < 1e-9:                                                             # <-- Straight down or up: any heading will do
        xx, xy, xz = 1.0, 0.0, 0.0
    else:
        xx, xz = xx / side, xz / side
    yx, yy, yz = zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx
    m13 = max(-1.0, min(1.0, zx))
    rot_y = math.asin(m13)
    if abs(m13) < 0.9999999:
        rot_x, rot_z = math.atan2(-zy, zz), math.atan2(-yx, xx)
    else:
        rot_x, rot_z = math.atan2(yz, yy), 0.0
    return [round(value, 4) + 0.0 for value in (rot_x, rot_y, rot_z)]


def Na__Scenes__FovToLensMm(fov_deg):
    return int(round(12.0 / math.tan(math.radians(fov_deg) / 2.0)))            # <-- A 24 mm frame height, as the Scenes panel shows it

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Finding Groups and Scenes
# -----------------------------------------------------------------------------

def Na__Scenes__Block(record):
    block = record.get(NA_SCENES_KEY)
    if not isinstance(block, dict) or not isinstance(block.get(NA_SCENES), list):
        raise Na__ToolError('This project has no saved scenes yet.', 'A Cloud Sync from SketchUp, or the Scenes panel, makes the first.')
    block.setdefault(NA_GROUPS, [])
    return block


def Na__Scenes__FindGroup(block, wanted):
    text = str(wanted).strip()
    for group in block[NA_GROUPS]:
        if group.get('PresentationMode__Group__Id') == text:
            return group
    for group in block[NA_GROUPS]:
        if str(group.get('PresentationMode__Group__Name', '')).strip().lower() == text.lower():
            return group
    return None


def Na__Scenes__RequireGroup(block, wanted):
    group = Na__Scenes__FindGroup(block, wanted)
    if group is None:
        names = ', '.join('%s (%s)' % (g.get('PresentationMode__Group__Name'), g.get('PresentationMode__Group__Id')) for g in block[NA_GROUPS])
        raise Na__ToolError('No scene group called %s.' % wanted, 'Add it under groups first. There are: %s.' % names)
    return group


def Na__Scenes__FindScene(block, wanted):
    text = str(wanted).strip()
    scenes = block[NA_SCENES]
    for scene in scenes:
        if scene.get('PresentationMode__Scene__Id') == text:
            return scene
    exact = [scene for scene in scenes if scene.get('PresentationMode__Scene__Name') == text]
    if len(exact) == 1:
        return exact[0]
    low = [scene for scene in scenes if str(scene.get('PresentationMode__Scene__Name', '')).lower() == text.lower()]
    if len(low) == 1:
        return low[0]
    if len(exact) > 1 or len(low) > 1:
        raise Na__ToolError('Two scenes are called %s.' % text, 'Name it by its id: vv3d_scenes_get lists them.')
    return None


def Na__Scenes__RequireScene(block, wanted):
    scene = Na__Scenes__FindScene(block, wanted)
    if scene is None:
        raise Na__ToolError('No saved scene called %s.' % wanted, 'vv3d_scenes_get lists every scene with its id.')
    return scene


def Na__Scenes__NextId(items, key, prefix):
    used = set()
    for item in items:
        value = str(item.get(key) or '')
        if value.startswith(prefix):
            try:
                used.add(int(value[len(prefix):]))
            except ValueError:
                pass
    number = 1
    while number in used:
        number += 1
    return '%s%03d' % (prefix, number)


def Na__Scenes__InGroup(block, group_id):
    rows = [scene for scene in block[NA_SCENES] if scene.get('PresentationMode__Scene__GroupId') == group_id]
    return sorted(rows, key=lambda scene: (scene.get('PresentationMode__Scene__Order') or 999))


def Na__Scenes__ResolveNavMode(scene):
    mode = scene.get(NA_NAV_MODE_KEY)
    return mode if mode in ('fly', 'walk') else 'orbit'


def Na__Scenes__ApplyOptions(scene, spec, notes, block=None):
    """Apply per-scene navigation mode and advanced flags, omitting keys when at default.
    block: the scenes block, so opening_scene true can take the flag off every other scene."""
    applied = []
    label = scene.get('PresentationMode__Scene__Name') or scene.get('PresentationMode__Scene__Id')
    if 'navigation_mode' in spec and spec['navigation_mode'] is not None:
        mode = str(spec['navigation_mode']).strip().lower()
        if mode not in NA_NAV_MODES:
            raise Na__ToolError('navigation_mode must be orbit, fly, or walk (got %r).' % (spec['navigation_mode'],))
        if mode in ('fly', 'walk'):
            scene[NA_NAV_MODE_KEY] = mode
        else:
            scene.pop(NA_NAV_MODE_KEY, None)                                        # <-- Orbit is the absent key
        applied.append('navigation_mode=%s' % mode)
    if 'manual_doors_only' in spec and spec['manual_doors_only'] is not None:
        if not isinstance(spec['manual_doors_only'], bool):
            raise Na__ToolError('manual_doors_only must be true or false.')
        if spec['manual_doors_only']:
            scene[NA_MANUAL_DOORS_KEY] = True
        else:
            scene.pop(NA_MANUAL_DOORS_KEY, None)                                    # <-- Disabled by default: omit key
        applied.append('manual_doors_only=%s' % ('true' if spec['manual_doors_only'] else 'false'))
    if 'layout_editor_only' in spec and spec['layout_editor_only'] is not None:
        if not isinstance(spec['layout_editor_only'], bool):
            raise Na__ToolError('layout_editor_only must be true or false.')
        if spec['layout_editor_only']:
            scene[NA_LAYOUT_ONLY_KEY] = True
            if scene.pop(NA_OPENING_KEY, None) is not None:                        # <-- The viewer never opens on a scene it cannot see
                notes.append('%s: no longer the opening scene: it is layout editor only now' % label)
        else:
            scene.pop(NA_LAYOUT_ONLY_KEY, None)                                     # <-- Disabled by default: omit key
        applied.append('layout_editor_only=%s' % ('true' if spec['layout_editor_only'] else 'false'))
    if 'opening_scene' in spec and spec['opening_scene'] is not None:
        if not isinstance(spec['opening_scene'], bool):
            raise Na__ToolError('opening_scene must be true or false.')
        if spec['opening_scene']:
            if scene.get('PresentationMode__Scene__FloorPlanId') or scene.get('PresentationMode__Scene__ElevationId'):
                raise Na__ToolError('%s is a drawing card, and the model never opens on one.' % label, 'Pick a 3D scene.')
            if scene.get(NA_LAYOUT_ONLY_KEY):
                raise Na__ToolError('%s is layout editor only, and the model never opens on a scene the viewer cannot see.' % label,
                                    'Give layout_editor_only false in the same entry first.')
            scene[NA_OPENING_KEY] = True
            for other in (block or {}).get(NA_SCENES) or []:                       # <-- One opening scene per project, as the Scenes panel keeps it
                if other is not scene and other.pop(NA_OPENING_KEY, None) is not None:
                    notes.append('%s: no longer the opening scene' % (other.get('PresentationMode__Scene__Name') or other.get('PresentationMode__Scene__Id')))
        else:
            scene.pop(NA_OPENING_KEY, None)                                         # <-- Off by default: omit key
        applied.append('opening_scene=%s' % ('true' if spec['opening_scene'] else 'false'))
    if 'show_annotations' in spec and spec['show_annotations'] is not None:
        if not isinstance(spec['show_annotations'], bool):
            raise Na__ToolError('show_annotations must be true or false.')
        if spec['show_annotations']:
            scene.pop(NA_HIDE_NOTES_KEY, None)                                      # <-- Shown by default: omit key
        else:
            scene[NA_HIDE_NOTES_KEY] = True
        applied.append('show_annotations=%s' % ('true' if spec['show_annotations'] else 'false'))
    if applied:
        notes.append('%s: %s' % (label, ', '.join(applied)))
    return applied

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Cuts
# -----------------------------------------------------------------------------

def Na__Cuts__Block(record):
    block = copy.deepcopy(record.get(NA_CUTS_KEY)) if isinstance(record.get(NA_CUTS_KEY), dict) else None
    if not block:
        block = {'CrossSection__SceneData__Description': NA_CUTS_DESCRIPTION, 'CrossSection__SceneData__Version': 1, NA_CUTS_SCENES: {}}
    block.setdefault(NA_CUTS_SCENES, {})
    return block


def Na__Cuts__KeyFor(cuts, scene):
    """The binding's key: by scene id first, as the app finds it, then by name."""
    scene_id, name = scene.get('PresentationMode__Scene__Id'), scene.get('PresentationMode__Scene__Name')
    for key, entry in cuts[NA_CUTS_SCENES].items():
        if isinstance(entry, dict) and entry.get('CrossSection__SceneBinding__SceneId') == scene_id:
            return key
    return name if name in cuts[NA_CUTS_SCENES] else None


def Na__Cuts__Bind(record, cuts, scene, spec, frame):
    """Write one scene's binding from a section spec. Returns a line saying what it is."""
    old_key = Na__Cuts__KeyFor(cuts, scene)
    if spec.get('remove'):
        if old_key:
            del cuts[NA_CUTS_SCENES][old_key]
        return 'no binding'
    config = record.get('CrossSection__Config') or {}
    sections = []
    if spec.get('clear'):
        said = 'bound to no cut'
    elif spec.get('plan_height_mm') is not None:
        height = float(spec['plan_height_mm'])
        sections.append({'CrossSection__Section__Name': spec.get('name') or 'Plan Section 1', 'CrossSection__Section__Mode': 'PLAN',
                         'CrossSection__Section__NormalXyz': [0, -1, 0], 'CrossSection__Section__PositionMm': round(-height, 2)})
        said = 'plan cut at %d mm, keeping what is below' % round(height)
    elif spec.get('point_mm') and spec.get('normal'):
        point = Na__Scenes__ToThree(spec['point_mm'], frame)
        normal = Na__Scenes__ToThree(spec['normal'], frame)
        length = math.sqrt(sum(value * value for value in normal))
        if length < 1e-9:
            raise Na__ToolError('A cut\'s normal cannot be zero.')
        normal = [round(value / length, 6) + 0.0 for value in normal]
        position = sum(normal[i] * point[i] for i in range(3))
        mode = 'PLAN' if abs(normal[1]) > 0.9 else 'UPRIGHT'
        sections.append({'CrossSection__Section__Name': spec.get('name') or ('Section ' + str(scene.get('PresentationMode__Scene__Name'))),
                         'CrossSection__Section__Mode': mode, 'CrossSection__Section__NormalXyz': normal,
                         'CrossSection__Section__PositionMm': round(position, 2)})
        said = '%s cut through %s mm (three.js), keeping the side towards %s' % (mode.lower(), [round(v) for v in point], normal)
    else:
        raise Na__ToolError('A section needs plan_height_mm, or point_mm with normal, or clear or remove.')
    for section in sections:
        section['CrossSection__Section__Enabled'] = True
        section['CrossSection__Section__GizmoVisible'] = False
    if old_key and old_key != scene.get('PresentationMode__Scene__Name'):
        del cuts[NA_CUTS_SCENES][old_key]                                       # <-- One entry per scene, filed under its name
    cuts[NA_CUTS_SCENES][scene['PresentationMode__Scene__Name']] = {
        'CrossSection__SceneBinding__SceneId': scene['PresentationMode__Scene__Id'],
        'CrossSection__SceneBinding__UpdatedIso': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'),
        'CrossSection__SceneBinding__GizmosVisible': False,
        'CrossSection__SceneBinding__SliceDepthM': None,
        'CrossSection__SceneBinding__FillColor': config.get('CrossSection__FillColor', '#f0f0f0'),
        'CrossSection__SceneBinding__LineColor': config.get('CrossSection__LineColor', '#323232'),
        'CrossSection__SceneBinding__LineWidthPx': config.get('CrossSection__LineWidthPx', 2),
        'CrossSection__SceneBinding__Sections': sections}
    return said


def Na__Cuts__Describe(cuts, scene):
    key = Na__Cuts__KeyFor(cuts, scene)
    if not key:
        return None
    rows = cuts[NA_CUTS_SCENES][key].get('CrossSection__SceneBinding__Sections') or []
    return [{'mode': row.get('CrossSection__Section__Mode'), 'normal': row.get('CrossSection__Section__NormalXyz'),
             'positionMm': row.get('CrossSection__Section__PositionMm')} for row in rows]

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading
# -----------------------------------------------------------------------------

def Na__Scenes__Summary(record, folder=None):
    block = Na__Scenes__Block(copy.deepcopy(record))
    cuts = Na__Cuts__Block(record)
    groups = []
    for group in sorted(block[NA_GROUPS], key=lambda g: g.get('PresentationMode__Group__Order') or 999):
        rows = []
        for scene in Na__Scenes__InGroup(block, group.get('PresentationMode__Group__Id')):
            camera = scene.get('PresentationMode__Scene__CameraPosition') or {}
            pos = camera.get('Camera__DefaultPos') or {}
            orbit = scene.get('PresentationMode__Scene__OrbitHelperCubePosition') or {}
            thumb = scene.get('PresentationMode__Scene__ThumbnailUrl')
            row = {'id': scene.get('PresentationMode__Scene__Id'), 'name': scene.get('PresentationMode__Scene__Name'),
                   'order': scene.get('PresentationMode__Scene__Order'),
                   'navigation_mode': Na__Scenes__ResolveNavMode(scene),
                   'manual_doors_only': scene.get(NA_MANUAL_DOORS_KEY) is True,
                   'position_mm': [pos.get('Camera__DefaultPos__PosX'), pos.get('Camera__DefaultPos__PosY'), pos.get('Camera__DefaultPos__PosZ')],
                   'target_mm': [orbit.get('OrbitHelperCube__Position__PosX'), orbit.get('OrbitHelperCube__Position__PosY'), orbit.get('OrbitHelperCube__Position__PosZ')],
                   'fov_deg': (camera.get('Camera__DefaultMisc') or {}).get('Camera__DefaultMisc__Fov'),
                   'thumbnail': thumb, 'cut': Na__Cuts__Describe(cuts, scene)}
            if folder is not None and thumb and thumb.startswith(NA_THUMBS_REL):
                row['thumbnailOnThisPc'] = (Path(folder) / NA_THUMBS_DIR / thumb[len(NA_THUMBS_REL):]).is_file()
            if scene.get(NA_LAYOUT_ONLY_KEY):
                row['layoutEditorOnly'] = True
            if scene.get(NA_OPENING_KEY) is True:
                row['openingScene'] = True
            if scene.get(NA_HIDE_NOTES_KEY) is True:
                row['annotationsHidden'] = True
            rows.append(row)
        groups.append({'id': group.get('PresentationMode__Group__Id'), 'name': group.get('PresentationMode__Group__Name'),
                       'order': group.get('PresentationMode__Group__Order'), 'enabled': group.get('PresentationMode__Group__Enabled') is True,
                       'scenes': rows})
    known = {g['id'] for g in groups}
    loose = [scene.get('PresentationMode__Scene__Name') for scene in block[NA_SCENES] if scene.get('PresentationMode__Scene__GroupId') not in known]
    opening = [scene.get('PresentationMode__Scene__Id') for scene in block[NA_SCENES] if scene.get(NA_OPENING_KEY) is True]
    return {'rev': record.get('_rev', 0), 'defaultSceneId': block.get('PresentationMode__SavedCameraScenes__DefaultSceneId'),
            'openingSceneId': opening[0] if opening else None,                  # <-- Ticked as the Opening scene: the app opens on it ahead of defaultSceneId
            'groups': groups, 'withoutAGroup': loose,
            'sectionToolOn': (record.get('CrossSection__Config') or {}).get('CrossSection__Enabled') is True}


@Na__Tool('vv3d_scenes_get', 'Read a project\'s scene groups and scenes',
          'Every carousel group (on or off) with its scenes in order: id, name, navigation_mode (orbit, fly, or walk), manual_doors_only, '
          'camera and orbit target in integer mm (three.js axes), FOV, card picture, and any section cut bound to the scene; openingSceneId '
          'is the scene ticked to open the model (null: it opens on defaultSceneId, or the first scene). Reads the record, no browser.',
          {'project': {'type': 'string'}, 'target': NA_TARGET_SCHEMA},
          required=['project'], read_only=True)
def Na__Tool__ScenesGet(arguments):
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], arguments.get('target') or 'real')
    return Na__Result__Data(dict({'project': folder.name, 'target': arguments.get('target') or 'real'},
                                 **Na__Scenes__Summary(Na__Core.Na__Project__Read(path), folder)))

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Editing
# -----------------------------------------------------------------------------

def Na__Scenes__RefuseIfServerNewer(folder):
    """Newer wins on a push: a change made under a newer server copy would be lost or lose it."""
    code, text, report = Na__Core.Na__Engine__Run(['compare', 'projects', '--scope', Na__Core.Na__Project__ScopeOf(folder)], timeout_s=180)
    if not report or not report.get('ok'):
        raise Na__ToolError('Could not ask the server about %s: %s' % (folder.name, text[-400:]), 'A gateway refusal is not retried: read it and tell the person.')
    counts = report['plans']['projects']['counts']
    if counts.get('shared_collect', 0) > 0:
        raise Na__ToolError('The server\'s copy of %s is newer than this PC\'s, and newer wins on a push.' % folder.name,
                            'Call vv3d_server_collect_project first, so this change is made on top of it.')


def Na__Scenes__ApplyEdit(record, arguments, notes):
    """The whole edit on a copy of the two blocks. Returns {key: new value}."""
    frame = arguments.get('frame') or 'three'
    work = copy.deepcopy(record)
    block = Na__Scenes__Block(work)
    cuts = Na__Cuts__Block(work)
    touched = set()

    # GROUPS | Make, rename, switch on or off, reorder
    for spec in arguments.get('groups') or []:
        group = Na__Scenes__FindGroup(block, spec.get('id') or spec['name'])
        if group is None:
            group = {'PresentationMode__Group__Id': spec.get('id') or Na__Scenes__NextId(block[NA_GROUPS], 'PresentationMode__Group__Id', 'Group_'),
                     'PresentationMode__Group__Name': spec['name'],
                     'PresentationMode__Group__Order': max([g.get('PresentationMode__Group__Order') or 0 for g in block[NA_GROUPS]] + [0]) + 1,
                     'PresentationMode__Group__Enabled': True}
            block[NA_GROUPS].append(group)
            notes.append('group %s made as %s' % (spec['name'], group['PresentationMode__Group__Id']))
        if spec.get('rename_to'):
            group['PresentationMode__Group__Name'] = spec['rename_to']
        if 'enabled' in spec:
            group['PresentationMode__Group__Enabled'] = spec['enabled'] is True
        if spec.get('order') is not None:
            group['PresentationMode__Group__Order'] = int(spec['order'])

    # ASSIGN | Scenes into a group, in the order given, ahead of any already there
    for spec in arguments.get('assign') or []:
        group = Na__Scenes__RequireGroup(block, spec['group'])
        group_id = group['PresentationMode__Group__Id']
        listed = [Na__Scenes__RequireScene(block, wanted) for wanted in spec['scenes']]
        for scene in listed:
            touched.add(scene.get('PresentationMode__Scene__GroupId'))
            scene['PresentationMode__Scene__GroupId'] = group_id
        rest = [scene for scene in Na__Scenes__InGroup(block, group_id) if scene not in listed]
        for order, scene in enumerate(listed + rest, start=1):
            scene['PresentationMode__Scene__Order'] = order
        if spec.get('switch_group_on', True) and not group.get('PresentationMode__Group__Enabled'):
            group['PresentationMode__Group__Enabled'] = True
            notes.append('group %s switched on: it now has scenes' % group['PresentationMode__Group__Name'])

    # NEW SCENES | A 3D scene made by camera; the same name again updates it in place
    for spec in arguments.get('new_scenes') or []:
        group = Na__Scenes__RequireGroup(block, spec['group'])
        position = [int(round(v)) for v in Na__Scenes__ToThree(spec['position_mm'], frame)]
        target = [int(round(v)) for v in Na__Scenes__ToThree(spec['target_mm'], frame)]
        fov = float(spec.get('fov_deg') or 45.0)
        if not 10.0 <= fov <= 120.0:
            raise Na__ToolError('fov_deg %s is outside 10 to 120.' % fov)
        rot = Na__Scenes__LookAtEuler(position, target)
        scene = Na__Scenes__FindScene(block, spec['name'])
        if scene is None:
            scene = {'PresentationMode__Scene__Id': spec.get('id') or Na__Scenes__NextId(block[NA_SCENES], 'PresentationMode__Scene__Id', 'Scene_'),
                     'PresentationMode__Scene__Name': spec['name'],
                     'PresentationMode__Scene__Order': len(Na__Scenes__InGroup(block, group['PresentationMode__Group__Id'])) + 1}
            block[NA_SCENES].append(scene)
            notes.append('scene %s made as %s' % (spec['name'], scene['PresentationMode__Scene__Id']))
        else:
            notes.append('scene %s (%s) updated in place' % (spec['name'], scene['PresentationMode__Scene__Id']))
        if scene.get('PresentationMode__Scene__GroupId') != group['PresentationMode__Group__Id']:
            touched.add(scene.get('PresentationMode__Scene__GroupId'))
            scene['PresentationMode__Scene__GroupId'] = group['PresentationMode__Group__Id']
            scene['PresentationMode__Scene__Order'] = len(Na__Scenes__InGroup(block, group['PresentationMode__Group__Id']))
        source = Na__Scenes__FindScene(block, spec['copy_layers_from']) if spec.get('copy_layers_from') else None
        if source is None:
            source = next((s for s in block[NA_SCENES] if s.get('PresentationMode__Scene__ModelLayerVisibility') and s is not scene), None)
        scene.update({
            'PresentationMode__Scene__CameraPosition': {
                'Camera__DefaultPos': {'Camera__DefaultPos__PosX': position[0], 'Camera__DefaultPos__PosY': position[1], 'Camera__DefaultPos__PosZ': position[2]},
                'Camera__DefaultRotation': {'Camera__DefaultRotation__RotX': rot[0], 'Camera__DefaultRotation__RotY': rot[1], 'Camera__DefaultRotation__RotZ': rot[2]},
                'Camera__DefaultMisc': {'Camera__DefaultMisc__Fov': round(fov, 4)}},
            'PresentationMode__Scene__OrbitHelperCubePosition': {
                'OrbitHelperCube__Position__Description': spec.get('description') or 'Scene orbit target position. Values are integer millimetres; convert to 3D units in code.',
                'OrbitHelperCube__Position__PosX': target[0], 'OrbitHelperCube__Position__PosY': target[1], 'OrbitHelperCube__Position__PosZ': target[2]},
            'PresentationMode__Scene__LensMm': Na__Scenes__FovToLensMm(fov),
            'PresentationMode__Scene__TransitionTimeToNextSceneMs': scene.get('PresentationMode__Scene__TransitionTimeToNextSceneMs', 1800),
            'PresentationMode__Scene__TransitionEasing': scene.get('PresentationMode__Scene__TransitionEasing', 'easeInOutCubic')})
        if source is not None:
            scene['PresentationMode__Scene__ModelLayerVisibility'] = copy.deepcopy(source['PresentationMode__Scene__ModelLayerVisibility'])
        if len(spec['name']) > NA_LABEL_MAX_CHARS:
            notes.append('warning: "%s" is %d characters and a phone card cuts at about %d' % (spec['name'], len(spec['name']), NA_LABEL_MAX_CHARS))
        if spec.get('section'):
            notes.append('%s: %s' % (spec['name'], Na__Cuts__Bind(work, cuts, scene, spec['section'], frame)))
        Na__Scenes__ApplyOptions(scene, spec, notes, block)
        if not group.get('PresentationMode__Group__Enabled'):
            group['PresentationMode__Group__Enabled'] = True
            notes.append('group %s switched on: it now has scenes' % group['PresentationMode__Group__Name'])

    # SCENE OPTIONS | Per-scene navigation mode and advanced flags on existing scenes
    for spec in arguments.get('scene_options') or []:
        targets = []
        if spec.get('scene'):
            targets.append(spec['scene'])
        if spec.get('scenes'):
            targets.extend(spec['scenes'])
        if not targets:
            raise Na__ToolError('Each scene_options entry needs scene or scenes.')
        if not any(key in spec and spec[key] is not None for key in ('navigation_mode', 'manual_doors_only', 'layout_editor_only', 'opening_scene', 'show_annotations')):
            raise Na__ToolError('Each scene_options entry needs at least one of navigation_mode, manual_doors_only, layout_editor_only, opening_scene, or show_annotations.')
        if spec.get('opening_scene') is True and len(targets) > 1:
            raise Na__ToolError('opening_scene true names one scene: the model opens on one.', 'Give it with scene, not scenes.')
        for wanted in targets:
            scene = Na__Scenes__RequireScene(block, wanted)
            Na__Scenes__ApplyOptions(scene, spec, notes, block)

    # CUTS ON EXISTING SCENES
    for spec in arguments.get('sections') or []:
        scene = Na__Scenes__RequireScene(block, spec['scene'])
        notes.append('%s: %s' % (scene['PresentationMode__Scene__Name'], Na__Cuts__Bind(work, cuts, scene, spec, frame)))

    # TIDY | Close the gaps left in groups a scene moved out of
    for group_id in touched:
        for order, scene in enumerate(Na__Scenes__InGroup(block, group_id), start=1):
            scene['PresentationMode__Scene__Order'] = order
    if not any(g.get('PresentationMode__Group__Enabled') for g in block[NA_GROUPS]):
        raise Na__ToolError('At least one scene group must stay on.', 'The Scenes panel refuses the same.')


    changed = {NA_SCENES_KEY: block}
    if cuts[NA_CUTS_SCENES] or NA_CUTS_KEY in record:
        changed[NA_CUTS_KEY] = cuts
    if any(cut for cut in cuts[NA_CUTS_SCENES].values()) and not (work.get('CrossSection__Config') or {}).get('CrossSection__Enabled'):
        notes.append('warning: CrossSection__Config is not switched on for this project, so its cuts will not apply: an author switches it on in Dev Tools')
    return changed


@Na__Tool('vv3d_scenes_edit', 'Group scenes, add 3D scenes, set per-scene options and bind cuts',
          'Changes a project\'s carousel: groups (make, rename, switch on or off, reorder), assign (scenes into a group, in the order given, '
          'renumbered 1..n), new_scenes (a 3D scene by camera position and target, such as a 3D plan from above or a 3D section, with an optional '
          'section cut and per-scene options), scene_options (set navigation_mode orbit/fly/walk, manual_doors_only to require manual door press '
          'in Fly/Walk on transition, layout_editor_only, or opening_scene on existing scenes: opening_scene true makes the model open on that '
          'scene, one per project, taking it off any other), sections (bind or take away a cut on an existing scene). Writes '
          'PresentationMode__SavedCameraScenes and CrossSection__SceneData with a revision kept, as the Scenes panel does; nothing else. Sandbox '
          'by default; real needs confirm_real_data and refuses if the server\'s copy is newer. dry_run says what would change. Then vv3d_open, '
          'vv3d_view and vv3d_screenshot to look, and vv3d_scene_thumbnails for the cards.',
          {'project': {'type': 'string'}, 'target': NA_TARGET_SCHEMA, 'confirm_real_data': {'type': 'boolean'}, 'dry_run': {'type': 'boolean'},
           'frame': {'type': 'string', 'enum': ['three', 'sketchup'], 'description': 'Frame of every point and normal given. three (default): integer mm, Y up. sketchup: SketchUp mm, Z up, as vv3d_glb_region.py measures.'},
           'groups': {'type': 'array', 'items': {'type': 'object', 'required': ['name'], 'properties': {
               'id': {'type': 'string'}, 'name': {'type': 'string', 'description': 'Matched by id, then by name (any case); made if neither matches.'},
               'rename_to': {'type': 'string'}, 'enabled': {'type': 'boolean'}, 'order': {'type': 'integer'}}}},
           'assign': {'type': 'array', 'items': {'type': 'object', 'required': ['group', 'scenes'], 'properties': {
               'group': {'type': 'string', 'description': 'Group id or name.'},
               'scenes': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Scene ids or names, in the order the cards should run.'},
               'switch_group_on': {'type': 'boolean', 'description': 'Default true.'}}}},
           'new_scenes': {'type': 'array', 'items': {'type': 'object', 'required': ['name', 'group', 'position_mm', 'target_mm'], 'properties': {
               'name': {'type': 'string', 'description': 'The card label: about 12 characters fit a phone.'},
               'group': {'type': 'string'}, 'id': {'type': 'string', 'description': 'Default the next free Scene_NNN.'},
               'position_mm': NA_POINT_SCHEMA, 'target_mm': NA_POINT_SCHEMA, 'fov_deg': {'type': 'number', 'description': 'Vertical, default 45.'},
               'copy_layers_from': {'type': 'string', 'description': 'A scene whose model layer switches this one copies. Default the first scene that has them.'},
               'description': {'type': 'string', 'description': 'Kept with the orbit target, for whoever reads the record.'},
               'navigation_mode': {'type': 'string', 'enum': ['orbit', 'fly', 'walk'], 'description': 'Arrival navigation mode: orbit (default, omits key), fly, or walk.'},
               'manual_doors_only': {'type': 'boolean', 'description': 'When true, doors require manual press in Fly/Walk on transition (default false, omits key).'},
               'layout_editor_only': {'type': 'boolean', 'description': 'When true, hides the scene from the viewer carousel (default false, omits key).'},
               'opening_scene': {'type': 'boolean', 'description': 'When true, the model opens on this scene when it loads (in Orbit), one per project: any other scene loses it (default false, omits key).'},
               'show_annotations': {'type': 'boolean', 'description': 'False shows this scene clean: the project\'s notes and drawn volumes are hidden while it is the scene on show (writes PresentationMode__Scene__HideAnnotations). True, the default, shows them (omits key).'},
               'section': NA_SECTION_SCHEMA}}},
           'scene_options': {'type': 'array', 'description': 'Set navigation_mode, manual_doors_only, layout_editor_only, or opening_scene on existing scenes (one via scene, or several via scenes; opening_scene true takes one).',
                             'items': {'type': 'object', 'properties': {
                                 'scene': {'type': 'string', 'description': 'One scene id or name.'},
                                 'scenes': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Several scene ids or names to update together.'},
                                 'navigation_mode': {'type': 'string', 'enum': ['orbit', 'fly', 'walk'], 'description': 'Arrival navigation mode: orbit (default, omits key), fly, or walk.'},
                                 'manual_doors_only': {'type': 'boolean', 'description': 'When true, doors require manual press in Fly/Walk on transition (default false, omits key).'},
                                 'layout_editor_only': {'type': 'boolean', 'description': 'When true, hides the scene from the viewer carousel (default false, omits key).'},
                                 'opening_scene': {'type': 'boolean', 'description': 'When true, the model opens on this scene when it loads (in Orbit), one per project: any other scene loses it. False takes it off (omits key).'},
                                 'show_annotations': {'type': 'boolean', 'description': 'False shows this scene clean: the project\'s notes and drawn volumes are hidden while it is the scene on show (writes PresentationMode__Scene__HideAnnotations). True, the default, shows them (omits key).'}}}},
           'sections': {'type': 'array', 'items': dict(NA_SECTION_SCHEMA, required=['scene'],
                                                       properties=dict(NA_SECTION_SCHEMA['properties'], scene={'type': 'string'}))}},
          required=['project'], destructive=True)
def Na__Tool__ScenesEdit(arguments):
    target = arguments.get('target') or 'sandbox'
    dry_run = arguments.get('dry_run') is True
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], target)
    if target == 'real' and not dry_run:
        Na__Core.Na__Require__RealDataConfirmed(arguments)
        Na__Scenes__RefuseIfServerNewer(folder)
    notes = []
    if dry_run:
        current = Na__Core.Na__Project__Read(path)
        changed = Na__Scenes__ApplyEdit(current, arguments, notes)
        after, written = dict(current, **changed), None
    else:
        holder = {}

        def change(current):
            holder['changed'] = Na__Scenes__ApplyEdit(current, arguments, notes)
            return holder['changed'], []

        written = Na__Core.Na__Record__Merge(folder, change)
        after = Na__Core.Na__Project__Read(path)
    return Na__Result__Data(dict({'project': folder.name, 'target': target, 'dryRun': dry_run, 'written': written, 'notes': notes},
                                 **Na__Scenes__Summary(after, folder)))

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Scene Cards
# -----------------------------------------------------------------------------

def Na__Thumbs__WaitStill(page, settle_ms):
    """A snap is instant, but the model refines and the fog settles over a few frames: wait for the camera to hold, then settle."""
    last, still_since, deadline = None, None, time.time() + 20
    while time.time() < deadline:
        now = Na__LiveApp.Na__Browser__Call('getCamera')
        key = json.dumps(now)
        if key == last:
            still_since = still_since or time.time()
            if time.time() - still_since > 0.6:
                break
        else:
            last, still_since = key, None
        page.wait_for_timeout(200)
    page.wait_for_timeout(int(settle_ms))


@Na__Tool('vv3d_scene_thumbnails', 'Draw scene card pictures',
          'For each scene: snaps the open page to it (its cut applies), lets it settle, and draws the card picture with the app\'s own thumbnail '
          'renderer, as Update Scene in the Scenes panel does. Files the WebP as <project>/ValeVision3D/Content__AnimationScenes__Thumbnails/<scene id>.webp '
          'and sets the scene\'s ThumbnailUrl and ThumbnailVersion. The page is the sandbox (vv3d_open first, gpu: true is quick). target sandbox (default) '
          'files it in the sandbox; real files it on the PC with confirm_real_data, refuses if the server\'s copy is newer or if the real scene\'s camera '
          'differs from the one drawn, and vv3d_server_push_project then sends record and pictures. Returns where each picture is, to look at.',
          {'project': {'type': 'string'}, 'scenes': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Scene ids or names. Or give group.'},
           'group': {'type': 'string', 'description': 'Every scene in this group (id or name).'},
           'target': NA_TARGET_SCHEMA, 'confirm_real_data': {'type': 'boolean'},
           'width_px': {'type': 'integer', 'description': 'Default 480, the app\'s own.'},
           'settle_ms': {'type': 'integer', 'description': 'Wait after the camera holds still. Default 2500.'},
           'only_missing': {'type': 'boolean', 'description': 'Skip scenes that already have a card picture.'}},
          required=['project'], destructive=True)
def Na__Tool__SceneThumbnails(arguments):
    target = arguments.get('target') or 'sandbox'
    page = Na__LiveApp.Na__Browser__RequirePage()
    opened = (Na__LiveApp.NA_STATE.get('open') or {}).get('project')
    sandbox_folder, sandbox_path = Na__LiveApp.Na__Record__Locate(arguments['project'], 'sandbox')
    if opened != sandbox_folder.name:
        raise Na__ToolError('The open page is %s, not %s.' % (opened, sandbox_folder.name), 'vv3d_open the project first.')
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], target)
    if target == 'real':
        Na__Core.Na__Require__RealDataConfirmed(arguments)
        Na__Scenes__RefuseIfServerNewer(folder)
    drawn_block = Na__Scenes__Block(Na__Core.Na__Project__Read(sandbox_path))
    filed_block = Na__Scenes__Block(Na__Core.Na__Project__Read(path))
    if arguments.get('group'):
        wanted = [s['PresentationMode__Scene__Id'] for s in Na__Scenes__InGroup(filed_block, Na__Scenes__RequireGroup(filed_block, arguments['group'])['PresentationMode__Group__Id'])]
    else:
        wanted = [Na__Scenes__RequireScene(filed_block, name)['PresentationMode__Scene__Id'] for name in arguments.get('scenes') or []]
    if not wanted:
        raise Na__ToolError('Name the scenes, or a group.')

    pictures, skipped = [], []
    for scene_id in wanted:
        filed = Na__Scenes__RequireScene(filed_block, scene_id)
        drawn = Na__Scenes__FindScene(drawn_block, scene_id)
        if arguments.get('only_missing') and filed.get('PresentationMode__Scene__ThumbnailUrl'):
            skipped.append({'id': scene_id, 'why': 'has a picture already'})
            continue
        if drawn is None:
            raise Na__ToolError('%s is not in the sandbox copy the page shows.' % scene_id, 'vv3d_sandbox_load_project, then vv3d_open again.')
        if target == 'real' and drawn.get('PresentationMode__Scene__CameraPosition') != filed.get('PresentationMode__Scene__CameraPosition'):
            raise Na__ToolError('%s has a different camera in the sandbox than on the real record, so its picture would not match.' % scene_id,
                                'vv3d_sandbox_load_project and vv3d_open again, or make the same edit on both.')
        Na__LiveApp.Na__Browser__Call('gotoScene', scene_id)
        Na__Thumbs__WaitStill(page, arguments.get('settle_ms') or 2500)
        made = Na__LiveApp.Na__Browser__Call('thumbnailWebp', int(arguments.get('width_px') or 480))
        out = Path(folder) / NA_THUMBS_DIR / ('%s.webp' % scene_id)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(base64.b64decode(made['base64']))
        pictures.append({'id': scene_id, 'name': filed.get('PresentationMode__Scene__Name'), 'file': str(out), 'bytes': made['bytes'],
                         'version': int(time.time() * 1000)})

    if pictures:
        stamps = {row['id']: row['version'] for row in pictures}

        def change(current):
            block = copy.deepcopy(current[NA_SCENES_KEY])
            for scene in block[NA_SCENES]:
                if scene.get('PresentationMode__Scene__Id') in stamps:
                    scene['PresentationMode__Scene__ThumbnailUrl'] = NA_THUMBS_REL + scene['PresentationMode__Scene__Id'] + '.webp'
                    scene['PresentationMode__Scene__ThumbnailVersion'] = stamps[scene['PresentationMode__Scene__Id']]
            return {NA_SCENES_KEY: block}, []

        written = Na__Core.Na__Record__Merge(folder, change)
    else:
        written = None
    return Na__Result__Data({'project': folder.name, 'target': target, 'pictures': pictures, 'skipped': skipped, 'written': written,
                             'next': 'Look at each file. Real: vv3d_server_push_project sends the record and the pictures.' if target == 'real' else
                                     'Look at each file. To make it real: the same vv3d_scenes_edit on target real, then this with target real.'})

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
