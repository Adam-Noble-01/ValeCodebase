# =============================================================================
# VALEVISION 3D MCP - TOOLS - THE VALE DRAFTSMAN (A VALE STANDARD DRAWING FROM A MODEL)
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__ValeDraftsman__.py
# PURPOSE    : Take any model open in ValeVision 3D (a whitecard or a Max Model) to Vale's standard
#              drawing: the views it needs, the sheet they sit on, the base dimensions, the notes
#              with their leaders, and a second A3 page with one showcase visual
# CREATED    : 15-Dec-2026 (the directors' demonstration)
#
# DESCRIPTION:
# - Adam, 15-Dec-2026: "Generally main elevation of front of orangery goes on the top left of the
#   page a plan view aligned directly underneath and a roof plan in the bottom right at 0.5 scale
#   of main plan, and atleast one other elevation to the top right and two if possible on the
#   paper space (stack second elevation under top row of elevations )". And: "Aim for A2 Drawing,
#   push up to A1 When necessary and down to A3 on tiny jobs", "then a second A3 Page with 1x
#   showcase visual".
# - THE LAYOUT IS SUMS, NOT JUDGEMENT. Na__ValeVisionMcp__PageDraftsman__.js measures the model in
#   the front elevation's own frame; Na__Draft__Solve lays the standard sheet out from those
#   numbers alone, so the same model always gives the same drawing. The smallest paper that holds
#   the views at 1:50 with enough of the house each side is the paper used.
# - NOTHING IS DRAWN HERE. Every plan, elevation, sheet, viewport, dimension and leader is made by
#   the drawing tools' own page calls (Na__ValeVisionMcp__Tools__Drawings__.py), which call the
#   app's exports in the order its panels call them, so the records are the ones a person makes.
# - EVERY TOOL CAN BE RUN AGAIN. A view, a sheet or a viewport already there is brought to the
#   spec, and a dimension or note this file wrote before is replaced, never doubled.
# - A JOB WITH A FIXED RUN IS NEVER DRAWN HERE TOOL BY TOOL. NA_DRAFT_FIXED_RUNS names it, and every
#   tool refuses it unless the demonstration runner started them (NA_VV3D_DRAFT_FIXED_RUN). Adam, after
#   an agent began drawing the Corrett job on the window he was showing: "it started drawing it, that
#   would have completely fucked up the meeting".
# - EVERY SURVEY IS KEPT in the temp folder (Na__Draft__KeepSurvey), so the skill's
#   vale_draftsman_pack.py layout can work the sheet out again with no browser.
# - THE NOTES ARE THE DRAFTSMAN'S. What a note says is design knowledge and comes from the agent;
#   this file only finds where on the paper it points and lays its text clear of the building,
#   the dimensions and every other note, by the app's own sum of where a leader's text lies.
#
# FRAMES:
# - u, w, y: mm in the front's own frame (along the front elevation, towards its viewer, height).
# - x, y, z: mm in three.js axes, Y up. Paper values are mm from the sheet's top left, y down.
#
# =============================================================================

import base64
import datetime
import json
import math
import os
import tempfile
import time

import Na__ValeVisionMcp__Server__Core__ as Na__Core
import Na__ValeVisionMcp__Tools__Drawings__ as Na__Drawings
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_DRAFT_JS = Na__Core.NA_HERE / 'Na__ValeVisionMcp__PageDraftsman__.js'
NA_PROJECT_ARG = Na__Drawings.NA_PROJECT_ARG

NA_DRAFT_NAMES = {'front': 'Front Elevation', 'left': 'Left Elevation', 'right': 'Right Elevation', 'rear': 'Rear Elevation',
                  'plan': 'Floor Plan', 'roof': 'Roof Plan'}
NA_DRAFT_TURNS = {'front': 0, 'right': -90, 'left': 90, 'rear': 180}            # <-- Added to the front's azimuth: where each elevation's viewer stands
NA_DRAFT_PAPERS = ('A3', 'A2', 'A1')                                           # <-- Smallest first: A2 is the aim, A1 when it must, A3 for a tiny job
NA_DRAFT_SCALES = (50, 100)
NA_DRAFT_CONTEXTS = (6000, 5000, 4000, 3000, 2500)                                   # <-- mm of the house and garden shown each side of the new building, widest first
NA_DRAFT_CONTEXTS_A1 = (2000, 1500)                                            # <-- Only on A1, before the scale is halved

NA_DRAFT_MARGIN_MM = 12.0                                                      # <-- Paper kept clear inside the drawing area
NA_DRAFT_GAP_X_MM = 25.0                                                       # <-- Between the left column and the right, where the notes sweep out to
NA_DRAFT_GAP_Y_MM = 10.0                                                       # <-- Between the elevations and the row under them, at the least
NA_DRAFT_GAP_Y_GROW_MM = 16.0                                                  # <-- Spare height goes into that gap first, up to this (Adam, 15-Dec-2026: "the plan is too close the the elevation")
NA_DRAFT_PLAN_SIDE_MM = 2000                                                  # <-- Model mm the plan shows right of the new building: its depth dimension and notes; the roof plan stands past it
NA_DRAFT_ROOF_CLEAR_MM = 12.0                                                  # <-- Paper kept each side of the roof plan's circle, at the least
NA_DRAFT_GAP_GROW_MM = 5.0                                                    # <-- Spare width goes into the middle gap first, up to this
NA_DRAFT_BESIDE_GAP_MM = 16.0
NA_DRAFT_BELOW_GROUND_MM = 400                                                 # <-- Model mm an elevation's frame runs below the floor (note 15d: room for the ground)
NA_DRAFT_ABOVE_TOP_MM = 300
# HOW CLOSELY THE SHEET IS PACKED | roomy first on each paper, then close, before a larger paper is taken. Adam, 15-Dec-2026, on an A1
# sheet with the views far apart: "Layout is too spare make it fit onto an A2 Vales drawings never have this much whitespace on 2d drawings".
# Then, the same day, on the close A2 sheet with the views pushed to the paper's edge and a wide gap down the middle: "its still a shit layout
# too much central whitespace , and no margin around the outside". So the views stand close to each other and the spare goes round the outside:
# the middle gaps grow very little, the side elevations stop a metre past the new building's front, and the plan shows the new building with
# 2 m each side, aligned under it, which leaves its row room for the roof plan without pushing the columns apart.
NA_DRAFT_FITS = ({'name': 'roomy', 'margin': 15.0, 'above': NA_DRAFT_ABOVE_TOP_MM, 'below': NA_DRAFT_BELOW_GROUND_MM, 'planBehind': 2500, 'planFront': 3000, 'sideFront': 1500},
                 {'name': 'close', 'margin': 12.0, 'above': 60, 'below': 200, 'planBehind': 1500, 'planFront': 2000, 'sideFront': 1000})
NA_DRAFT_ROOF_MARGIN_MM = 700                                                  # <-- Model mm of surroundings inside the roof plan's circle
NA_DRAFT_ROOF_LABEL_MM = 9.0
NA_DRAFT_DIM_CLEAR_MM = 8.0                                                    # <-- Paper mm a base dimension stands off whatever oversails the base

NA_DRAFT_STYLES_ELEVATION = {'baseImage': True, 'projectedLinework': True, 'profileLinework': True, 'glassOpaque': True, 'whitecard': True, 'hiddenLines': False,
                             'enhanceWhitecard': True, 'contextLayer': True, 'depthFog': True, 'vegetation': True, 'entourage': False}   # <-- As Adam's approved 64481 SK001
NA_DRAFT_STYLES_PLAN = dict(NA_DRAFT_STYLES_ELEVATION, vegetation=False)
NA_DRAFT_STYLES_VISUAL = {'baseImage': True, 'projectedLinework': False, 'profileLinework': False, 'glassOpaque': False, 'whitecard': True, 'hiddenLines': False,
                          'enhanceWhitecard': True, 'contextLayer': True, 'depthFog': True, 'vegetation': False, 'entourage': False}

NA_DRAFT_COPYRIGHT = ('THIS DRAWING, ITS DESIGN AND APPLICATION TO THE SITE, AND ITS COMPONENTS REMAINS THE PROPERTY\n'
                      'OF VALE GARDEN HOUSES LTD AND MAY NOT BE REPRODUCED IN ANY WAY WITHOUT PRIOR CONSENT.')   # <-- The line on Adam's approved 64481 SK001
NA_DRAFT_NOTE_SIZE_MM = 2.5
NA_DRAFT_INK = '#172b3a'

NA_DRAFT_FRONT_ARG = {'type': 'number', 'description': 'Where the front elevation\'s viewer stands: 180 at +Z, 90 at +X, 0 at -Z, 270 at -X. Left out: the Front '
                                                       'Elevation already made, else worked out from the model (the side the new building stands proud of the house).'}
NA_DRAFT_SIDES_ARG = {'type': 'array', 'items': {'type': 'string', 'enum': ['front', 'left', 'right', 'rear']},
                      'description': 'The elevations wanted, the front first. Left out: the front and each side the house does not cover, the side with the doors first.'}


# -----------------------------------------------------------------------------
# REGION | The Survey and the Front
# -----------------------------------------------------------------------------

# THE JOBS THAT HAVE A FIXED RUN | Adam, 15-Dec-2026, after an agent asked to draw Corrett began drawing it tool by tool on the
# window he was showing: "it started drawing it, that would have completely fucked up the meeting". For these jobs the Draftsman's
# tools answer only inside the fixed run (the demonstration runner sets NA_VV3D_DRAFT_FIXED_RUN), so no agent can draw them
# another way by mistake. Lifted only on Adam's word.
NA_DRAFT_FIXED_RUNS = {'64610__Corrett__InteriorModel': 'corrett'}


def Na__Draft__FixedRunGuard():
    import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
    project = str((Na__LiveApp.NA_STATE.get('open') or {}).get('project') or '')
    job = NA_DRAFT_FIXED_RUNS.get(project)
    if job and os.environ.get('NA_VV3D_DRAFT_FIXED_RUN') != '1':
        raise Na__ToolError('%s has a fixed run: it is never drawn tool by tool. Close this page (vv3d_close) and run the fixed run instead.' % project,
                            'In a shell: python "%%USERPROFILE%%\\.claude\\skills\\vgh-valevision3d\\scripts\\vale_draftsman_pack.py" start %s, then the same with wait. '
                            'The vgh-valevision3d skill\'s SKILL.md, top section.' % job)


def Na__Draft__Page(function, spec, project=None):
    """Run one function of window.Na__VvMcpDraft in the open page. It only reads."""
    page = Na__Drawings.Na__Draw__Page(project)
    try:
        page.evaluate(NA_DRAFT_JS.read_text(encoding='utf-8') + '\ntrue;')
        return page.evaluate('async ([name, spec]) => await window.Na__VvMcpDraft[name](spec)', [function, spec])
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:900])


def Na__Draft__FrontFromModel(survey):
    """The front, from a survey measured at azimuth 180 (u is X, w is Z): the side the new building stands proud of the house, else the side with the doors."""
    building, existing = survey['building'], survey.get('existing')
    if existing:
        proud = {180: building['w'][1] - existing['w'][1], 0: existing['w'][0] - building['w'][0],
                 90: building['u'][1] - existing['u'][1], 270: existing['u'][0] - building['u'][0]}
        best = max(proud, key=lambda key: proud[key])
        if proud[best] > 300:
            return best, 'the new building stands %d mm proud of the house on that side' % proud[best]
    doors = survey.get('doors')
    if doors:
        half_u = max(1.0, (building['u'][1] - building['u'][0]) / 2.0)
        half_w = max(1.0, (building['w'][1] - building['w'][0]) / 2.0)
        off_u = (((doors['u'][0] + doors['u'][1]) / 2.0) - ((building['u'][0] + building['u'][1]) / 2.0)) / half_u
        off_w = (((doors['w'][0] + doors['w'][1]) / 2.0) - ((building['w'][0] + building['w'][1]) / 2.0)) / half_w
        if max(abs(off_u), abs(off_w)) > 0.5:
            if abs(off_w) >= abs(off_u):
                return (180 if off_w > 0 else 0), 'the doors are on that side'
            return (90 if off_u > 0 else 270), 'the doors are on that side'
    return 180, 'nothing in the model says which side is the front: say front_azimuth_deg if this is wrong'


def Na__Draft__Survey(arguments, project=None):
    """The model measured in the front's own frame: (survey, {azimuthDeg, why})."""
    given = arguments.get('front_azimuth_deg')
    first = Na__Draft__Page('survey', {'frontAzimuthDeg': 180}, project)
    if isinstance(given, (int, float)):
        azimuth, why = float(given) % 360, 'given'
    else:
        made = next((row for row in first.get('elevations') or [] if row.get('name') == NA_DRAFT_NAMES['front']), None)
        if made and isinstance(made.get('azimuthDeg'), (int, float)):
            azimuth, why = float(made['azimuthDeg']) % 360, 'the Front Elevation already made'
        else:
            azimuth, why = Na__Draft__FrontFromModel(first)
    notes = []
    square = round(azimuth / 90.0) * 90 % 360
    if abs(azimuth - round(azimuth / 90.0) * 90) > 0.01:
        notes.append('The front is seen from %s degrees, which is not square to the model\'s axes: the elevations are true to it, and the plan is turned to the '
                     'nearest quarter turn, so it does not sit square under the front elevation.' % round(azimuth, 2))
    survey = first if azimuth == 180 else Na__Draft__Page('survey', {'frontAzimuthDeg': azimuth}, project)
    front = {'azimuthDeg': azimuth if azimuth != int(azimuth) else int(azimuth), 'why': why, 'planTurnDeg': int((180 - square) % 360), 'notes': notes}
    Na__Draft__KeepSurvey(survey, front, project)
    return survey, front


NA_DRAFT_SURVEYS_DIR = os.path.join(tempfile.gettempdir(), 'ValeDraftsman__Surveys')


def Na__Draft__KeepSurvey(survey, front, project=None):
    """Keeps the last survey of each project in the temp folder, so the layout can be tried again with no browser:
    the skill's vale_draftsman_pack.py layout reads it. A copy that cannot be written is let go."""
    name = project or ((getattr(Na__Core, 'NA_STATE', None) or {}).get('open') or {}).get('project') or 'open'
    try:
        os.makedirs(NA_DRAFT_SURVEYS_DIR, exist_ok=True)
        with open(os.path.join(NA_DRAFT_SURVEYS_DIR, '%s.json' % name), 'w', encoding='utf-8') as handle:
            json.dump({'project': name, 'savedAt': datetime.datetime.now().isoformat(timespec='seconds'), 'front': front, 'survey': survey}, handle)
    except (OSError, TypeError, ValueError):
        pass


def Na__Draft__Sides(survey):
    """The elevations a model can show, the front first, then each side the house does not cover, the side with the doors first."""
    building, existing, doors = survey['building'], survey.get('existing'), survey.get('doors')
    covered = {}
    for side in ('left', 'right', 'rear'):
        covered[side] = False
        if not existing:
            continue
        if side == 'rear':
            overlap = min(building['u'][1], existing['u'][1]) - max(building['u'][0], existing['u'][0])
            share = overlap / float(max(1, building['u'][1] - building['u'][0]))
            beyond = building['w'][0] - existing['w'][0]
        else:
            overlap = min(building['w'][1], existing['w'][1]) - max(building['w'][0], existing['w'][0])
            share = overlap / float(max(1, building['w'][1] - building['w'][0]))
            beyond = (building['u'][0] - existing['u'][0]) if side == 'left' else (existing['u'][1] - building['u'][1])
        covered[side] = share > 0.5 and beyond > 500
    first = 'left'
    if doors:
        first = 'left' if ((doors['u'][0] + doors['u'][1]) / 2.0) < ((building['u'][0] + building['u'][1]) / 2.0) else 'right'
    order = [first, 'right' if first == 'left' else 'left']
    sides = ['front'] + [side for side in order if not covered[side]]
    if not existing and len(sides) < 3:
        sides.append('rear')
    return sides, covered


def Na__Draft__Base(survey, given=None):
    """The base a builder sets out: the one given, else the level cut the three heights agree on, else the lowest, with what was found."""
    if isinstance(given, dict) and len(given.get('u') or []) == 2 and len(given.get('w') or []) == 2:
        return {'u': sorted(float(value) for value in given['u']), 'w': sorted(float(value) for value in given['w'])}, 'The base is the one given.'
    cuts = [cut for cut in (survey.get('base') or {}).get('cuts') or [] if cut.get('box')]
    if not cuts:
        box = survey['building']
        return {'u': list(box['u']), 'w': list(box['w'])}, 'No wall was cut just above the floor: the base is the building\'s own box, which takes in whatever oversails it.'
    first = cuts[0]['box']
    agree = all(abs(cut['box']['u'][0] - first['u'][0]) <= 5 and abs(cut['box']['u'][1] - first['u'][1]) <= 5
                and abs(cut['box']['w'][0] - first['w'][0]) <= 5 and abs(cut['box']['w'][1] - first['w'][1]) <= 5 for cut in cuts)
    note = None if agree else ('The walls measure differently at %s mm above the floor: the base is the lowest cut. Check it against the plan.'
                               % ', '.join(str(cut['heightMm'] - survey.get('floorMm', 0)) for cut in cuts))
    return {'u': list(first['u']), 'w': list(first['w'])}, note

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Layout: Paper, Scale and Where Each View Goes
# -----------------------------------------------------------------------------

def Na__Draft__TopIn(strips, low, high):
    """The highest point in a run between two positions, from the survey's strips."""
    if not strips:
        return None
    start, step, tops = strips['startMm'], strips['stepMm'], strips['top']
    first = max(0, int(math.floor((low - start) / float(step))))
    last = min(len(tops) - 1, int(math.floor((high - start) / float(step))))
    found = [tops[index] for index in range(first, last + 1) if tops[index] is not None]
    return max(found) if found else None


def Na__Draft__Round(value):
    return round(float(value), 1)


def Na__Draft__World(survey, u, w):
    """A point of the front's frame as three.js X and Z mm."""
    axes = survey['axes']
    return (u * axes['rightX']) + (w * axes['towardX']), (u * axes['rightZ']) + (w * axes['towardZ'])


def Na__Draft__Arrange(survey, front, paper, scale, context, sides, arrangement, fit=None):
    """One paper, scale and context, laid out: the views with their frames and pans, or None when it does not fit."""
    building, existing = survey['building'], survey.get('existing')
    fit = fit or NA_DRAFT_FITS[0]
    area = survey['papers'][paper]['drawing']
    heights = survey.get('heights') or {}
    whole_u = [min(building['u'][0], existing['u'][0]), max(building['u'][1], existing['u'][1])] if existing else list(building['u'])
    whole_w = [min(building['w'][0], existing['w'][0]), max(building['w'][1], existing['w'][1])] if existing else list(building['w'])

    # WHAT EACH VIEW SHOWS | model mm; no more than a metre past the end of the buildings, and never less than 2.5 m of setting
    left = min(context, max(2500, building['u'][0] - whole_u[0] + 1000))
    right = min(context, max(2500, whole_u[1] + 1000 - building['u'][1]))
    front_run = [building['u'][0] - left, building['u'][1] + right]
    plan_run = [building['w'][0] - min(context, fit['planBehind']), building['w'][1] + min(context, fit['planFront'])]   # <-- Behind: the wall it joins and the room beyond; in front: the garden and the dimension
    side_run = [building['w'][0] - min(context, max(2500, building['w'][0] - whole_w[0] + 1000)), building['w'][1] + min(context, fit['sideFront'])]

    tops = []
    for kind in ('building', 'existing'):
        rows = heights.get(kind) or {}
        tops.append(Na__Draft__TopIn(rows.get('u'), front_run[0], front_run[1]))
        if any(side in ('left', 'right') for side in sides):
            tops.append(Na__Draft__TopIn(rows.get('w'), side_run[0], side_run[1]))
    top = max([value for value in tops if value is not None] or [building['y'][1]])
    floor = survey.get('floorMm', 0)
    y_high, y_low = top + fit['above'], min(0, floor) - fit['below']

    s = float(scale)
    elevation_h = (y_high - y_low) / s
    front_w = (front_run[1] - front_run[0]) / s
    plan_h = (plan_run[1] - plan_run[0]) / s
    plan_u = [max(front_run[0], building['u'][0] - NA_DRAFT_PLAN_SIDE_MM), min(front_run[1], building['u'][1] + NA_DRAFT_PLAN_SIDE_MM)]   # <-- The new building, 2 m each side
    plan_w = (plan_u[1] - plan_u[0]) / s
    plan_off = (plan_u[0] - front_run[0]) / s                                   # <-- Paper from the front elevation's left edge: the plan sits directly under the building
    plan_end = plan_off + plan_w
    widths = {'left': (side_run[1] - side_run[0]) / s, 'right': (side_run[1] - side_run[0]) / s, 'rear': front_w}
    roof = survey.get('roofs') or building
    radius = ((math.hypot(roof['u'][1] - roof['u'][0], roof['w'][1] - roof['w'][0]) / 2.0) + NA_DRAFT_ROOF_MARGIN_MM) / (s * 2.0)
    bubble = (radius * 2.0) + NA_DRAFT_ROOF_LABEL_MM

    # THE COMPOSITION | the front and the plan in the left column; the other elevations and the roof plan to the right
    # Adam, 15-Dec-2026, on the first agent-drawn sheet, where the roof plan hung at the bottom right under the third elevation: "Id have moved the
    # roof plan here" (the middle of the sheet, right of the plan) "and then aeththetically centrered vertically things".
    gap_x, gap_y = NA_DRAFT_GAP_X_MM, NA_DRAFT_GAP_Y_MM
    lower_x = None
    if arrangement == 'stacked':
        column = widths[sides[0]]
        row_two = max(plan_h, elevation_h, bubble)
        lower_x = max(front_w + gap_x, plan_end + (radius * 2.0) + (2 * NA_DRAFT_ROOF_CLEAR_MM))   # <-- The third elevation moves right only as far as the roof plan needs
        width = max(front_w + gap_x + column, lower_x + widths[sides[1]])
    elif arrangement == 'one':
        column = max(widths[sides[0]], radius * 2.0)
        row_two = max(plan_h, bubble)
        width = front_w + gap_x + column
    else:                                                                       # <-- The front alone: every other side is against the house
        column = radius * 2.0
        row_two = max(plan_h, bubble)
        width = front_w + gap_x + column
    height = elevation_h + gap_y + row_two
    spare_x = area['width'] - (2 * fit['margin']) - width
    spare_y = area['height'] - (2 * fit['margin']) - height
    if spare_x < 0 or spare_y < 0:
        return None

    grow = min(spare_x, NA_DRAFT_GAP_GROW_MM)
    gap_x += grow
    if lower_x is not None:
        lower_x = max(lower_x, front_w + gap_x)
    grow_y = min(spare_y, NA_DRAFT_GAP_Y_GROW_MM)
    gap_y += grow_y
    x_left = area['x'] + fit['margin'] + ((spare_x - grow) / 2.0)
    y_top = area['y'] + fit['margin'] + ((spare_y - grow_y) / 2.0)         # <-- Centred on the drawing area, top to bottom
    x_right = x_left + front_w + gap_x
    y_two = y_top + elevation_h + gap_y
    bottom = y_two + row_two
    pan_y = -((y_high + y_low) / 2.0)
    turn = front['planTurnDeg']

    def frame(x, y, w, h):
        return {'x': Na__Draft__Round(x), 'y': Na__Draft__Round(y), 'width': Na__Draft__Round(w), 'height': Na__Draft__Round(h)}

    def plan_view(key, scale_of, centre_x, centre_y, w, h, u, w_mm, extra):
        wx, wz = Na__Draft__World(survey, u, w_mm)
        turned = turn in (90, 270)                                              # <-- The frame is laid out in its own axes and then turned on the paper
        rect = frame(centre_x - ((h if turned else w) / 2.0), centre_y - ((w if turned else h) / 2.0), h if turned else w, w if turned else h)
        return dict({'key': key, 'name': NA_DRAFT_NAMES[key], 'kind': 'plan', 'scale': scale_of, 'frameMm': rect, 'rotationDeg': turn,
                     'panMm': {'x': Na__Draft__Round(wx), 'y': Na__Draft__Round(wz)}, 'paperMm': frame(centre_x - (w / 2.0), centre_y - (h / 2.0), w, h)}, **extra)

    def elevation_view(key, x, y):
        run = front_run if key in ('front', 'rear') else side_run
        middle = (run[0] + run[1]) / 2.0
        along = middle if key in ('front', 'left') else -middle                 # <-- A right or rear elevation's picture runs the other way along the building
        w = front_w if key in ('front', 'rear') else widths[key]
        return {'key': key, 'name': NA_DRAFT_NAMES[key], 'kind': 'elevation', 'scale': scale, 'azimuthDeg': (front['azimuthDeg'] + NA_DRAFT_TURNS[key]) % 360,
                'frameMm': frame(x, y, w, elevation_h), 'paperMm': frame(x, y, w, elevation_h), 'panMm': {'x': Na__Draft__Round(along), 'y': Na__Draft__Round(pan_y)},
                'showsMm': {'along': [int(run[0]), int(run[1])], 'height': [int(y_low), int(y_high)]}}

    views = [elevation_view('front', x_left, y_top),
             plan_view('plan', scale, x_left + plan_off + (plan_w / 2.0), y_two + (plan_h / 2.0), plan_w, plan_h, (plan_u[0] + plan_u[1]) / 2.0, (plan_run[0] + plan_run[1]) / 2.0,
                       {'showsMm': {'along': [int(plan_u[0]), int(plan_u[1])], 'towards': [int(plan_run[0]), int(plan_run[1])]}})]
    roof_y = y_two + (row_two / 2.0) - (NA_DRAFT_ROOF_LABEL_MM / 2.0)           # <-- The circle and its label together sit at the middle of the lower row
    if arrangement == 'stacked':
        views.append(elevation_view(sides[0], x_right, y_top))
        views.append(elevation_view(sides[1], x_left + lower_x, y_two))
        roof_centre = [x_left + ((plan_end + lower_x) / 2.0), roof_y]           # <-- The middle of the sheet: half way between the plan and the third elevation
    elif arrangement == 'one':
        views.append(elevation_view(sides[0], x_right, y_top))
        roof_centre = [x_right + (column / 2.0), roof_y]                        # <-- Bottom right, under the second elevation
    else:
        roof_centre = [x_right + radius, roof_y]
    views.append(plan_view('roof', scale * 2, roof_centre[0], roof_centre[1], radius * 2.0, radius * 2.0,
                           (roof['u'][0] + roof['u'][1]) / 2.0, (roof['w'][0] + roof['w'][1]) / 2.0,
                           {'circleMm': {'centre': [Na__Draft__Round(roof_centre[0]), Na__Draft__Round(roof_centre[1])], 'radius': Na__Draft__Round(radius)}}))
    return {'paperSize': paper, 'scale': scale, 'contextMm': context, 'arrangement': arrangement, 'fit': fit['name'], 'elevations': ['front'] + list(sides),
            'drawingAreaMm': area, 'compositionMm': frame(x_left, y_top, width + grow, height), 'spareMm': {'width': Na__Draft__Round(spare_x), 'height': Na__Draft__Round(spare_y)},
            'views': views}


def Na__Draft__Solve(survey, front, arguments):
    """The standard sheet for a surveyed model: the smallest paper that holds it at 1:50 with enough setting, then the widest setting that paper allows."""
    asked = arguments.get('elevations')
    possible, covered = Na__Draft__Sides(survey)
    if asked:
        sides = [side for side in asked if side in NA_DRAFT_TURNS and side != 'front']
    else:
        sides = [side for side in possible if side != 'front']
    sides = sides[:2]
    papers = [arguments['paper_size']] if arguments.get('paper_size') else list(NA_DRAFT_PAPERS)
    scales = [int(arguments['scale'])] if arguments.get('scale') else list(NA_DRAFT_SCALES)
    for scale in scales:
        for paper in papers:
            if paper not in survey['papers']:
                raise Na__ToolError('paper_size is A3, A2 or A1.')
            contexts = [float(arguments['context_mm'])] if arguments.get('context_mm') else list(NA_DRAFT_CONTEXTS) + (list(NA_DRAFT_CONTEXTS_A1) if paper == 'A1' else [])
            for count in range(len(sides), -1, -1):
                if count < min(1, len(sides)):                                  # <-- At least one other elevation, where the model has one to show
                    continue
                if paper == 'A3' and count < len(sides) and not arguments.get('paper_size'):   # <-- A3 is for the tiny job that fits whole
                    continue
                arrangement = 'stacked' if count == 2 else ('one' if count == 1 else 'front')
                for fit in (NA_DRAFT_FITS[:1] if paper == 'A3' else NA_DRAFT_FITS):   # <-- A3 is only for the job that fits it with room
                    for context in contexts:
                        layout = Na__Draft__Arrange(survey, front, paper, scale, context, sides[:count], arrangement, fit)
                        if layout:
                            layout['sidesCovered'] = [side for side in covered if covered[side]]
                            layout['sidesLeftOut'] = sides[count:]
                            return layout
    raise Na__ToolError('The drawing does not fit %s at %s.' % (' or '.join(papers), ' or '.join('1:%d' % scale for scale in scales)),
                        'Give a smaller context_mm, fewer elevations, a larger paper_size or scale 100.')

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | A Sheet as It Stands: Its Views and the Paper Sums
# -----------------------------------------------------------------------------

def Na__Draft__SheetViews(sheet, project=None):
    """The Vale views a sheet holds, by key, each with what the paper sums need: (sheet summary, {key: view})."""
    held = Na__Drawings.Na__Draw__Call('read', {}, project)
    rows = held.get('sheets') or []
    found = next((row for row in rows if sheet in (row.get('id'), row.get('name'), row.get('number'))), None)
    if not found:
        raise Na__ToolError('No sheet is called %s.' % sheet, 'The sheets: %s. vv3d_draft_sheet makes the standard one.' % (', '.join('%s %s' % (row.get('id'), row.get('name')) for row in rows) or 'none'))
    plans = {row.get('FloorPlan__Id'): row for row in held.get('floorPlans') or []}
    elevations = {row.get('Elevation__Id'): row for row in held.get('elevations') or []}
    keys = {name: key for key, name in NA_DRAFT_NAMES.items()}
    views = {}
    for viewport in found.get('viewports') or []:
        drawing = viewport.get('drawingId')
        record = plans.get(drawing) or elevations.get(drawing)
        if not record:
            continue
        name = record.get('FloorPlan__Name') or record.get('Elevation__Name')
        key = keys.get(name)
        if not key or key in views:
            continue
        views[key] = {'key': key, 'name': name, 'viewport': viewport.get('id'), 'kind': 'plan' if drawing in plans else 'elevation', 'scale': viewport.get('scale'),
                      'frameMm': viewport.get('frameMm'), 'panMm': viewport.get('panMm') or {'X': 0, 'Y': 0}, 'rotationDeg': viewport.get('rotationDeg') or 0,
                      'azimuthDeg': record.get('Elevation__AzimuthDeg')}
    return found, views


def Na__Draft__ToPaper(view, x, y, z):
    """A model point (three.js mm) as paper mm in a view."""
    frame, pan, scale = view['frameMm'], view['panMm'], float(view['scale'])
    centre_x, centre_y = frame['X'] + (frame['WidthMm'] / 2.0), frame['Y'] + (frame['HeightMm'] / 2.0)
    if view['kind'] == 'plan':
        dx, dy = (x - pan['X']) / scale, (z - pan['Y']) / scale
        turn = math.radians(view.get('rotationDeg') or 0)                       # <-- Clockwise on the paper, about the middle of the frame
        return centre_x + (dx * math.cos(turn)) - (dy * math.sin(turn)), centre_y + (dx * math.sin(turn)) + (dy * math.cos(turn))
    azimuth = math.radians(view['azimuthDeg'])
    along = (x * -math.cos(azimuth)) + (z * -math.sin(azimuth))
    return centre_x + ((along - pan['X']) / scale), centre_y + ((-y - pan['Y']) / scale)


def Na__Draft__FramePoint(survey, view, u, w, y):
    """A point of the front's frame as paper mm in a view."""
    x, z = Na__Draft__World(survey, u, w)
    px, py = Na__Draft__ToPaper(view, x, y, z)
    return [round(px, 3), round(py, 3)]                                         # <-- To a thousandth: a dimension measures the paper, and a tenth of a mm at 1:50 is 5 mm of building


def Na__Draft__PaperBox(survey, view, box):
    """A box of the front's frame as the paper rectangle it covers in a view: [x0, y0, x1, y1]."""
    points = [Na__Draft__FramePoint(survey, view, u, w, y) for u in box['u'] for w in box['w'] for y in box.get('y', [0, 0])]
    return [min(p[0] for p in points), min(p[1] for p in points), max(p[0] for p in points), max(p[1] for p in points)]


NA_DRAFT_FADE_MM = 34.0                                                       # <-- An elevation's fade band (note 15d): the most a plan's band may be
NA_DRAFT_FADE_SHARE = 0.7                                                     # <-- A plan's band takes this share of the paper between its edge and the new building
NA_DRAFT_FADE_LEAST_MM = 8.0


def Na__Draft__Fade(points, angle, label):
    """A fade as note 15d draws one: no stroke, no fill, a white gradient from clear on the drawing's side to white at the frame."""
    return {'kind': 'shape', 'closed': True, 'stroked': False, 'fillColour': None, 'label': label, 'points': points,
            'gradient': {'Gradient__StartColour': '#ffffff', 'Gradient__StartOpacity': 0, 'Gradient__EndColour': '#ffffff', 'Gradient__EndOpacity': 1,
                         'Gradient__BlendPct': 30, 'Gradient__AngleDeg': angle}}


def Na__Draft__PlanFades(survey, view):
    """The plan's fades: each edge of its frame the house runs on past gets a band of white that fades into the page, as an elevation's cut
    ends do. Worked out from the house's box and what the plan shows, so the same model gives the same fades every time. A band runs only where
    the house crosses that edge, and stops short of the new building, so its dimensions and walls stay clear."""
    existing, building, shows = survey.get('existing'), survey['building'], view.get('showsMm') or {}
    if not existing or not shows.get('along') or not shows.get('towards'):
        return []
    frame, k = view['frameMm'], 1.0 / view['scale']
    (u0, u1), (w0, w1) = shows['along'], shows['towards']
    eu, ew, bu, bw = existing['u'], existing['w'], building['u'], building['w']
    over_u, over_w = (max(u0, eu[0]), min(u1, eu[1])), (max(w0, ew[0]), min(w1, ew[1]))
    if over_u[0] >= over_u[1] or over_w[0] >= over_w[1]:
        return []

    def x(u):
        return frame['x'] + (u - u0) * k

    def y(w):
        return frame['y'] + (w - w0) * k

    def depth(clear_mm):
        return max(NA_DRAFT_FADE_LEAST_MM, min(NA_DRAFT_FADE_MM, NA_DRAFT_FADE_SHARE * clear_mm))
    behind = ew[0] < bw[0]                                                     # <-- The house behind the new building, as on most jobs
    side_w = (over_w[0], min(over_w[1], bw[0])) if behind else (max(over_w[0], bw[1]), over_w[1])
    fades = []
    if ew[0] < w0:                                                              # <-- Runs on past the top (behind)
        d = depth((bw[0] - w0) * k)
        fades.append(Na__Draft__Fade([[x(over_u[0]) - 0.5, frame['y'] - 0.5], [x(over_u[1]) + 0.5, frame['y'] - 0.5],
                                      [x(over_u[1]) + 0.5, frame['y'] + d], [x(over_u[0]) - 0.5, frame['y'] + d]], 90, 'plan top fade'))
    if ew[1] > w1:                                                              # <-- Runs on past the bottom (in front)
        d, bottom = depth((w1 - bw[1]) * k), frame['y'] + frame['height']
        fades.append(Na__Draft__Fade([[x(over_u[0]) - 0.5, bottom - d], [x(over_u[1]) + 0.5, bottom - d],
                                      [x(over_u[1]) + 0.5, bottom + 0.5], [x(over_u[0]) - 0.5, bottom + 0.5]], 270, 'plan bottom fade'))
    if side_w[1] - side_w[0] > 3.0 / k:
        top, low = y(side_w[0]) - (0.5 if side_w[0] <= w0 else 0), y(side_w[1]) + (0.5 if side_w[1] >= w1 else 0)
        if eu[0] < u0:                                                          # <-- Runs on past the left
            d = depth((bu[0] - u0) * k)
            fades.append(Na__Draft__Fade([[frame['x'] - 0.5, top], [frame['x'] + d, top], [frame['x'] + d, low], [frame['x'] - 0.5, low]], 180, 'plan left fade'))
        if eu[1] > u1:                                                          # <-- Runs on past the right
            d, right = depth((u1 - bu[1]) * k), frame['x'] + frame['width']
            fades.append(Na__Draft__Fade([[right - d, top], [right + 0.5, top], [right + 0.5, low], [right - d, low]], 0, 'plan right fade'))
    return [dict(fade, points=[[Na__Draft__Round(p[0]), Na__Draft__Round(p[1])] for p in fade['points']]) for fade in fades]


def Na__Draft__OnFrameEdge(box, frame):
    """True when a shape lies inside a frame and touches one of its edges: what a fade laid at that frame looks like."""
    right, bottom = frame['x'] + frame['width'], frame['y'] + frame['height']
    inside = box[0] >= frame['x'] - 1.5 and box[1] >= frame['y'] - 1.5 and box[2] <= right + 1.5 and box[3] <= bottom + 1.5
    return inside and min(abs(box[0] - frame['x']), abs(box[1] - frame['y']), abs(box[2] - right), abs(box[3] - bottom)) <= 1.0


# THE GARDEN'S WHITEOUTS | Adam, 15-Dec-2026, on a plan's terrace lines stopped hard by its frame: "The garden lines, for unslightly things
# like that that arent relevent to presenting the scene just use whiteout hatches (white fill)". A fade is for a building that carries on.
NA_DRAFT_WHITEOUT_MM = 1.2                                                    # <-- A whiteout's width on the paper: a thin garden line and its soft edge
NA_DRAFT_WHITEOUT_JOIN_MM = 0.6                                               # <-- Paper between a line's end and another line, or the frame, that still counts as touching
NA_DRAFT_PLAN_CUT_MM = 1500                                                   # <-- Above the floor: what lies below it covers the garden on a floor plan


def Na__Draft__Clip(a, b, box):
    """The part of the segment a to b inside box [x0, y0, x1, y1], as (t0, t1) along it, or None (Liang and Barsky)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, a[0] - box[0]), (dx, box[2] - a[0]), (-dy, a[1] - box[1]), (dy, box[3] - a[1])):
        if p == 0:
            if q < 0:
                return None
            continue
        t = q / p
        if p < 0:
            if t > t1:
                return None
            t0 = max(t0, t)
        else:
            if t < t0:
                return None
            t1 = min(t1, t)
    return (t0, t1) if t1 > t0 else None


def Na__Draft__PlanWhiteouts(view, runs):
    """The whiteouts over a plan's garden: each run of a garden line the plan shows (Na__VvMcpDraft.gardenRuns) put on the paper and cut to the
    frame; the runs joined end to end into lines; every line the frame cuts, with all joined to it, covered by white bands with no stroke. A
    garden shape drawn whole inside the frame is kept: it is the cut ends that look untidy. A band stops where its run stopped against the house,
    the new building or a door's swing, so it never bites into them, and runs on past an open end and the frame."""
    frame, k = view['frameMm'], 1.0 / view['scale']
    u0, w0 = view['showsMm']['along'][0], view['showsMm']['towards'][0]
    box = (frame['x'], frame['y'], frame['x'] + frame['width'], frame['y'] + frame['height'])
    pieces, seen = [], set()
    for run in runs:
        a = (frame['x'] + (run['a'][0] - u0) * k, frame['y'] + (run['a'][1] - w0) * k)
        b = (frame['x'] + (run['b'][0] - u0) * k, frame['y'] + (run['b'][1] - w0) * k)
        cut = Na__Draft__Clip(a, b, box)
        if not cut:
            continue
        pa = (a[0] + (b[0] - a[0]) * cut[0], a[1] + (b[1] - a[1]) * cut[0])
        pb = (a[0] + (b[0] - a[0]) * cut[1], a[1] + (b[1] - a[1]) * cut[1])
        key = tuple(sorted([(round(pa[0], 1), round(pa[1], 1)), (round(pb[0], 1), round(pb[1], 1))]))
        if math.hypot(pb[0] - pa[0], pb[1] - pa[1]) < 0.3 or key in seen:     # <-- A line drawn at two heights is one line on a plan
            continue
        seen.add(key)
        pieces.append({'a': pa, 'b': pb, 'stopA': bool(run.get('coverA')) and cut[0] == 0.0, 'stopB': bool(run.get('coverB')) and cut[1] == 1.0})

    def apart(p, piece):
        (ax, ay), (bx, by) = piece['a'], piece['b']
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / ((dx * dx) + (dy * dy))))
        return math.hypot(p[0] - (ax + dx * t), p[1] - (ay + dy * t))
    parent = list(range(len(pieces)))

    def top(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, one in enumerate(pieces):
        for j in range(i + 1, len(pieces)):
            two = pieces[j]
            if min(apart(one['a'], two), apart(one['b'], two), apart(two['a'], one), apart(two['b'], one)) <= NA_DRAFT_WHITEOUT_JOIN_MM:
                parent[top(i)] = top(j)

    def on_frame(p):
        return min(abs(p[0] - box[0]), abs(p[0] - box[2]), abs(p[1] - box[1]), abs(p[1] - box[3])) <= NA_DRAFT_WHITEOUT_JOIN_MM
    cut_off = set(top(i) for i, piece in enumerate(pieces) if on_frame(piece['a']) or on_frame(piece['b']))
    half, whiteouts = NA_DRAFT_WHITEOUT_MM / 2.0, []
    for i, piece in enumerate(pieces):
        if top(i) not in cut_off:
            continue
        (ax, ay), (bx, by) = piece['a'], piece['b']
        length = math.hypot(bx - ax, by - ay)
        ux, uy = (bx - ax) / length, (by - ay) / length
        nx, ny = -uy * half, ux * half
        ea, eb = (0.0 if piece['stopA'] else half), (0.0 if piece['stopB'] else half)
        sx, sy, ex, ey = ax - ux * ea, ay - uy * ea, bx + ux * eb, by + uy * eb
        points = [[sx + nx, sy + ny], [ex + nx, ey + ny], [ex - nx, ey - ny], [sx - nx, sy - ny]]
        whiteouts.append({'kind': 'shape', 'closed': True, 'stroked': False, 'fillColour': '#ffffff', 'fillOpacity': 1, 'label': 'plan garden whiteout',
                          'points': [[round(p[0], 2), round(p[1], 2)] for p in points]})
    return whiteouts


def Na__Draft__IsPlanWhiteout(shape, frame):
    """True for a whiteout this file lays on a plan: a white four-cornered band with no stroke, no holes and no fade, inside the plan's frame."""
    right, bottom = frame['x'] + frame['width'], frame['y'] + frame['height']
    box = shape['box']
    inside = box[0] >= frame['x'] - 1.5 and box[1] >= frame['y'] - 1.5 and box[2] <= right + 1.5 and box[3] <= bottom + 1.5
    return (inside and shape['points'] == 4 and not shape['stroked'] and not shape['holes'] and not shape['gradient']
            and str(shape.get('fillColour') or '').lower() in ('#ffffff', '#fff', 'white'))


def Na__Draft__Delete(sheet, ids, project=None):
    if ids:
        Na__Drawings.Na__Draw__Call('sheetEdit', {'sheet': sheet, 'delete': list(ids)}, project)
    return list(ids)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: The Survey and the Views
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_draft_survey', 'Measure the open model for a Vale standard drawing, and say how its sheet would be laid out',
          'The first step of a Vale drawing, and it writes nothing. Measures the loaded model in the front elevation\'s own frame (u along the front, w towards its '
          'viewer, y up, mm): the new building (the MainBuildingModel__Proposed categories without furniture, decor and fixtures), the existing house, the doors, '
          'windows and roofs, the base as a level cut through the walls just above the floor (the size a builder sets out), and each part\'s box. Says which side '
          'is the front and why, which sides the house covers, and the sheet the standard gives: the paper (A2 the aim, A1 when it must, A3 for a tiny job), the '
          'scale, how much of the house is shown each side, and each view\'s frame on the paper. Lists the plans, elevations and 3D scenes already there. '
          'Needs the model loaded.',
          {'front_azimuth_deg': NA_DRAFT_FRONT_ARG, 'elevations': NA_DRAFT_SIDES_ARG,
           'paper_size': {'type': 'string', 'enum': ['A3', 'A2', 'A1']}, 'scale': {'type': 'integer', 'enum': [50, 100]},
           'context_mm': {'type': 'number', 'description': 'Model mm of the house and garden shown each side of the new building. Left out: the widest of 6000 to 2500 the paper holds.'},
           'project': NA_PROJECT_ARG}, read_only=True)
def Na__Tool__DraftSurvey(arguments):
    Na__Draft__FixedRunGuard()
    survey, front = Na__Draft__Survey(arguments, arguments.get('project'))
    sides, covered = Na__Draft__Sides(survey)
    base, base_note = Na__Draft__Base(survey)
    layout = Na__Draft__Solve(survey, front, arguments)
    return Na__Result__Data({
        'front': front, 'axes': survey['axes'],
        'building': survey['building'], 'existing': survey.get('existing'), 'floorMm': survey.get('floorMm'),
        'baseMm': {'u': base['u'], 'w': base['w'], 'width': base['u'][1] - base['u'][0], 'depth': base['w'][1] - base['w'][0], 'note': base_note,
                   'from': (survey.get('base') or {}).get('from')},
        'doors': survey.get('doors'), 'windows': survey.get('windows'), 'roofs': survey.get('roofs'),
        'parts': [{'name': part['name'], 'kind': part['kind'], 'structural': part.get('structural'), 'box': part.get('box')} for part in survey['parts'] if part.get('box')],
        'elevations': {'possible': sides, 'covered': [side for side in covered if covered[side]]},
        'layout': layout,
        'drawn': {'plans': survey.get('plans'), 'elevations': survey.get('elevations')},
        'scenes': survey.get('scenes')})


def Na__Draft__MakeViews(survey, front, keys, project=None):
    """Make the plans and elevations of those keys that are not there yet (one already there is kept as it is)."""
    made = {}
    whole_top = max(survey['building']['y'][1], (survey.get('existing') or {'y': [0, 0]})['y'][1])
    floor = survey.get('floorMm', 0)
    plans = []
    if 'plan' in keys:
        plans.append({'name': NA_DRAFT_NAMES['plan'], 'floorDatumMm': floor})
    if 'roof' in keys:                                                          # <-- A plan cut above everything looks down on the roofs
        plans.append({'name': NA_DRAFT_NAMES['roof'], 'floorDatumMm': floor, 'cutOffsetMm': int(whole_top - floor + 1000), 'viewDepthMm': int(whole_top - floor + 3000)})
    if plans:
        made['plans'] = Na__Drawings.Na__Draw__Call('planCreate', {'plans': plans}, project).get('plans')
    rows = [{'azimuthDeg': (front['azimuthDeg'] + NA_DRAFT_TURNS[key]) % 360, 'name': NA_DRAFT_NAMES[key], 'groundCut': True, 'planeInFront': True}
            for key in keys if key in NA_DRAFT_TURNS]
    if rows:
        made['elevations'] = Na__Drawings.Na__Draw__Call('elevationCreate', {'elevations': rows}, project).get('elevations')
    return made


@Na__Tool('vv3d_draft_views', 'Make the views a Vale standard drawing needs',
          'The second step. Switches the project\'s Layout Mode on, then makes what is not there yet, by name: the Floor Plan, the Roof Plan (a plan cut above '
          'every roof, so it looks down on them), the Front Elevation and each side elevation the house does not cover, every elevation with its ground cut at a '
          'plane just in front of the building (the house standard). Left and Right are the building\'s own, seen from its front, never compass directions. A '
          'view already there is kept as it is. views makes only those named (plan, roof, front, left, right, rear), for working a step at a time. Each new '
          'view\'s scene is Layout editor only, so a client\'s carousel never changes. Needs the model loaded. Saves the drawings.',
          {'front_azimuth_deg': NA_DRAFT_FRONT_ARG, 'elevations': NA_DRAFT_SIDES_ARG,
           'views': {'type': 'array', 'items': {'type': 'string', 'enum': ['plan', 'roof', 'front', 'left', 'right', 'rear']},
                     'description': 'Only these. Left out: the plan, the roof plan and every elevation the standard shows.'},
           'project': NA_PROJECT_ARG}, destructive=True)
def Na__Tool__DraftViews(arguments):
    Na__Draft__FixedRunGuard()
    project = arguments.get('project')
    survey, front = Na__Draft__Survey(arguments, project)
    possible, covered = Na__Draft__Sides(survey)
    sides = [side for side in (arguments.get('elevations') or possible) if side in NA_DRAFT_TURNS]
    wanted = arguments.get('views') or (['plan', 'roof'] + sides)
    mode = Na__Drawings.Na__Draw__Call('layoutMode', {'enabled': True}, project)
    made = Na__Draft__MakeViews(survey, front, wanted, project)
    return Na__Result__Data({'front': front, 'elevations': {'possible': possible, 'covered': [side for side in covered if covered[side]]},
                             'layoutMode': {key: mode.get(key) for key in ('before', 'after', 'saved') if key in mode}, 'made': made})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: The Sheet
# -----------------------------------------------------------------------------

def Na__Draft__Date():
    return datetime.date.today().strftime('%d %b %Y').lstrip('0')


@Na__Tool('vv3d_draft_sheet', 'Set up the Vale standard drawing sheet and place its views',
          'The third step. Lays the standard out from the model\'s own measurements and makes it: the front elevation top left, the floor plan directly under it '
          'with the front facing down the page (so the elevation projects up from the plan), the next elevation top right, a third under it where the paper has '
          'room, and the roof plan in the middle of the sheet beside the plan at half the plan\'s scale, in a circle, labelled with its scale. Elevations share one ground line. The paper is '
          'the smallest of A3, A2 and A1 that holds it at 1:50 with at least 2.5 m of the house each side (A2 is the aim; 1:100 only when A1 will not hold it); '
          'paper_size, scale and context_mm overrule. Viewports take the look of Adam\'s approved sheets: no frame line, no scale label, whitecard with linework '
          'and context. Then each elevation gets the house ground finish (a white block below the ground, a 1 pt ground line, fades where the house runs on: '
          'finish false leaves it), the plan\'s unfilled cut walls are filled, a garden line the plan\'s frame cuts is whited out and the plan fades where '
          'the house runs on past it, and the Vale ownership line is written above the title strip. fields fills the '
          'title block (Title defaults to CONCEPT, Date to today, Client to the project\'s own name; give SiteAddress, DrawingNumber, DrawnBy and Status). '
          'views places only those named, for working a step at a time. A view not made yet is made first. Run again, it brings the same sheet to the spec. '
          'Saves the sheets.',
          {'name': {'type': 'string', 'description': 'The sheet\'s tab name. Default Concept.'},
           'fields': {'type': 'object', 'description': '{Title, DrawingNumber, Revision, Status, Phase, DrawnBy, Date, Client, SiteAddress}'},
           'front_azimuth_deg': NA_DRAFT_FRONT_ARG, 'elevations': NA_DRAFT_SIDES_ARG,
           'paper_size': {'type': 'string', 'enum': ['A3', 'A2', 'A1']}, 'scale': {'type': 'integer', 'enum': [50, 100]},
           'context_mm': {'type': 'number', 'description': 'Model mm of the house and garden shown each side of the new building.'},
           'title_block': {'type': 'string', 'enum': ['modern', 'classic'], 'description': 'modern (default) is the Vale strip at the foot of the sheet.'},
           'views': {'type': 'array', 'items': {'type': 'string', 'enum': ['front', 'plan', 'left', 'right', 'rear', 'roof']},
                     'description': 'Place only these of the layout\'s views. Left out: all of them. An empty list makes the bare sheet with its title block.'},
           'finish': {'type': 'boolean', 'description': 'The elevations\' ground and fades, and the plan\'s garden whiteouts and fades. Default true.'},
           'fill_walls': {'type': 'boolean', 'description': 'Fill the plan\'s cut walls the app left unfilled. Default true.'},
           'ownership_note': {'type': 'boolean', 'description': 'The Vale ownership line above the title strip. Default true.'},
           'project': NA_PROJECT_ARG}, destructive=True)
def Na__Tool__DraftSheet(arguments):
    Na__Draft__FixedRunGuard()
    project = arguments.get('project')
    name = (arguments.get('name') or 'Concept').strip()
    survey, front = Na__Draft__Survey(arguments, project)
    layout = Na__Draft__Solve(survey, front, arguments)
    wanted = arguments.get('views')                                             # <-- None places them all; an empty list makes the bare sheet
    placing = [view for view in layout['views'] if wanted is None or view['key'] in wanted]

    # THE VIEWS | whatever of them is not made yet
    have = set(row.get('name') for row in (survey.get('plans') or []) + (survey.get('elevations') or []))
    missing = [view['key'] for view in placing if view['name'] not in have]
    made = None
    if missing:
        Na__Drawings.Na__Draw__Call('layoutMode', {'enabled': True}, project)
        made = Na__Draft__MakeViews(survey, front, missing, project)

    # THE SHEET | its paper and title block; a sheet of that name is brought to the spec
    fields = {'Title': 'CONCEPT', 'Date': Na__Draft__Date()}
    fields.update(arguments.get('fields') or {})
    created = Na__Drawings.Na__Draw__Call('sheetCreate', {'name': name, 'ifExists': 'reuse', 'paperSize': layout['paperSize'], 'orientation': 'landscape',
                                                          'titleBlockStyle': arguments.get('title_block') or 'modern', 'fields': fields}, project)
    sheet = (created.get('sheet') or {}).get('id') or name
    answer = {'sheet': sheet, 'name': name, 'front': front, 'layout': layout, 'viewsMade': made, 'placed': [], 'problems': list(created.get('scriptProblems') or [])}

    # THE VIEWPORTS | each at its solved frame, scale and pan
    for view in placing:
        spec = {'sheet': sheet, 'drawing': view['name'], 'scale': view['scale'], 'ifExists': 'reuse', 'showFrame': False, 'showScaleLabel': False,
                'frameMm': Na__Drawings.Na__Draw__Frame(view['frameMm']), 'panMm': {'X': float(view['panMm']['x']), 'Y': float(view['panMm']['y'])},
                'styles': dict(NA_DRAFT_STYLES_PLAN if view['kind'] == 'plan' else NA_DRAFT_STYLES_ELEVATION)}
        if view['kind'] == 'plan':
            spec['rotationDeg'] = view['rotationDeg']
        placed = Na__Drawings.Na__Draw__Call('viewportAdd', spec, project)
        answer['placed'].append({'key': view['key'], 'viewport': (placed.get('viewport') or {}).get('id'), 'created': placed.get('created')})
        answer['problems'].extend(placed.get('scriptProblems') or [])
    ids = {row['key']: row['viewport'] for row in answer['placed']}

    # WHAT THIS TOOL WROTE BEFORE | taken away, so a second run replaces
    held = Na__Draft__Page('sheetItems', {'sheet': sheet}, project)
    area = layout['drawingAreaMm']
    roof = next((view for view in placing if view['key'] == 'roof'), None)
    stale = []
    if roof:
        centre, radius = roof['circleMm']['centre'], roof['circleMm']['radius']
        stale += [row['id'] for row in held['texts'] if str(row.get('text') or '').startswith('ROOF PLAN @')]
        for shape in held['shapes']:
            box = shape['box']
            inside = box[0] >= centre[0] - radius - 3 and box[2] <= centre[0] + radius + 3 and box[1] >= centre[1] - radius - 3 and box[3] <= centre[1] + radius + 3
            round_one = abs((box[2] - box[0]) - (2 * radius)) < 2.5 and abs((box[3] - box[1]) - (2 * radius)) < 2.5
            if inside and (shape['holes'] or (round_one and shape['points'] >= 8)):
                stale.append(shape['id'])
    if arguments.get('ownership_note') is not False:
        stale += [row['id'] for row in held['texts'] if str(row.get('text') or '').startswith('THIS DRAWING, ITS DESIGN')]
    answer['replaced'] = Na__Draft__Delete(sheet, stale, project)

    # THE ROOF PLAN'S CIRCLE, ITS LABEL AND THE OWNERSHIP LINE
    items = []
    if roof:
        centre, radius = roof['circleMm']['centre'], roof['circleMm']['radius']
        items.append({'kind': 'mask', 'rectMm': {'x': centre[0] - radius - 1, 'y': centre[1] - radius - 1, 'width': (radius * 2) + 2, 'height': (radius * 2) + 2},
                      'centre': centre, 'radiusMm': radius, 'label': 'roof plan mask'})
        items.append({'kind': 'circle', 'centre': centre, 'radiusMm': radius, 'strokePt': 0.5, 'strokeColour': NA_DRAFT_INK, 'label': 'roof plan circle'})
        items.append({'kind': 'text', 'at': [centre[0], Na__Draft__Round(centre[1] + radius + 5)], 'text': 'ROOF PLAN @ 1:%d' % roof['scale'], 'sizeMm': 3,
                      'fontWeight': 600, 'align': 'center', 'label': 'roof plan label'})
    if arguments.get('ownership_note') is not False:
        own_at, own_align = [Na__Draft__Round(area['x'] + area['width'] - 11), Na__Draft__Round(area['y'] + area['height'] - 10)], 'right'
        circle = next((view['circleMm'] for view in layout['views'] if view.get('circleMm')), None)
        low = max((view['paperMm']['y'] + view['paperMm']['height']) for view in layout['views'] if view['paperMm']['x'] + view['paperMm']['width'] > own_at[0] - 100)
        if circle and low > own_at[1] - 8:                                     # <-- A view reaches the bottom right corner (a closely packed sheet): the line goes under the roof plan
            own_at, own_align = [circle['centre'][0], own_at[1]], 'center'
        items.append({'kind': 'text', 'at': own_at, 'text': NA_DRAFT_COPYRIGHT, 'sizeMm': 1.8, 'align': own_align, 'label': 'ownership line'})
    if items:
        marked = Na__Drawings.Na__Draw__Call('markupAdd', {'sheet': sheet, 'items': items}, project)
        answer['marked'] = marked.get('made')
        answer['problems'].extend(marked.get('scriptProblems') or [])

    # THE HOUSE FINISH | each elevation's ground and fades, read off its own picture; then the plan's cut walls
    if arguments.get('finish') is not False:
        answer['finished'] = []
        for view in placing:
            if view['kind'] != 'elevation' or not ids.get(view['key']):
                continue
            try:
                done = Na__Drawings.Na__Draw__Call('elevationFinish', {'sheet': sheet, 'viewport': ids[view['key']], 'fades': 'auto'}, project)
                answer['finished'].append({'key': view['key'], 'made': done.get('made'), 'fades': done.get('fades'), 'warnings': done.get('warnings')})
            except Na__ToolError as error:
                answer['finished'].append({'key': view['key'], 'error': str(error)[:300]})
    if arguments.get('fill_walls') is not False and ids.get('plan'):
        try:
            filled = Na__Drawings.Na__Draw__Call('cutFills', {'sheet': sheet, 'viewport': ids['plan'], 'draw': True}, project)
            answer['wallFills'] = {'coverM2': filled.get('coverM2'), 'made': len(filled.get('made') or []), 'engine': filled.get('engine')}
        except Na__ToolError as error:
            answer['wallFills'] = {'error': str(error)[:300]}

    # THE PLAN'S WHITEOUTS AND FADES | a garden line the plan's frame cuts is covered by a whiteout (a white fill, no line), with every garden line
    # joined to it; then where the house runs on past the frame, that edge fades into the page as an elevation's cut ends do (note 15d). Laid last,
    # so they lie over the cut walls' fills. Adam, 15-Dec-2026, on a plan whose house walls stopped hard at its frame: "Make sure plan drawing also
    # get fades where cut off like the elevations do"; then, of the terrace lines left: "for unslightly things like that that arent relevent to
    # presenting the scene just use whiteout hatches (white fill)"
    plan = next((view for view in placing if view['key'] == 'plan'), None)
    if arguments.get('finish') is not False and plan and ids.get('plan'):
        held = Na__Draft__Page('sheetItems', {'sheet': sheet}, project)
        Na__Draft__Delete(sheet, [shape['id'] for shape in held['shapes'] if (shape['gradient'] and Na__Draft__OnFrameEdge(shape['box'], plan['frameMm']))
                                  or Na__Draft__IsPlanWhiteout(shape, plan['frameMm'])], project)
        items = []
        try:
            garden = Na__Draft__Page('gardenRuns', {'frontAzimuthDeg': front['azimuthDeg'], 'alongMm': plan['showsMm']['along'], 'towardsMm': plan['showsMm']['towards'],
                                                    'topMm': (survey.get('floorMm') or 0) + NA_DRAFT_PLAN_CUT_MM}, project)
            whiteouts = Na__Draft__PlanWhiteouts(plan, garden.get('runs') or [])
            items += whiteouts
            answer['planWhiteouts'] = {'garden': garden.get('garden'), 'lines': garden.get('segments'), 'runs': len(garden.get('runs') or []),
                                       'whiteouts': len(whiteouts), 'tookMs': garden.get('tookMs')}
        except Na__ToolError as error:
            answer['planWhiteouts'] = {'error': str(error)[:300]}
        items += Na__Draft__PlanFades(survey, plan)
        if items:
            marked = Na__Drawings.Na__Draw__Call('markupAdd', {'sheet': sheet, 'items': items}, project)
            answer['planFades'] = [row.get('label') for row in marked.get('made') or [] if 'fade' in str(row.get('label') or '')]
    answer['problems'] = answer['problems'][:10]
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: The Base Dimensions
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_draft_dimension', 'Dimension the base on a Vale drawing\'s plan',
          'The fourth step. A Vale concept drawing carries the base and nothing else: its width along the front and its depth up one side, on the floor plan, '
          'outside the building, with tick terminators. The base is the level cut through the walls just above the floor (what a builder sets out), never the '
          'box, which takes in the eaves. Each dimension is attached to the plan viewport, so it measures the model at the viewport\'s scale and stays true if '
          'the viewport is moved. tag (default BASE) follows the figure, as Vale write it: 4622MM (BASE); empty leaves the figure alone. depth_side says which '
          'side the depth runs up: auto takes the side away from the doors. The answer says what the base measured and warns when the walls measure differently '
          'at the three heights: look at the plan, and give base_frame_mm when the figure is not the building\'s own. Run again, it replaces the base dimensions '
          'it wrote. Saves the sheet.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'tag': {'type': 'string', 'description': 'Follows the figure in brackets. Default BASE.'},
           'depth_side': {'type': 'string', 'enum': ['auto', 'left', 'right']},
           'base_frame_mm': {'type': 'object', 'description': '{u: [left, right], w: [back, front]} in the front\'s own frame, as vv3d_draft_survey reports boxes: the '
                                                              'base to dimension, when the measured one is not the building\'s (a whitecard\'s proposal is one lump, '
                                                              'and can hold a terrace or garden walls as well).'},
           'front_azimuth_deg': NA_DRAFT_FRONT_ARG, 'project': NA_PROJECT_ARG},
          required=['sheet'], destructive=True)
def Na__Tool__DraftDimension(arguments):
    Na__Draft__FixedRunGuard()
    project = arguments.get('project')
    found, views = Na__Draft__SheetViews(arguments['sheet'], project)
    plan = views.get('plan')
    if not plan:
        raise Na__ToolError('%s has no Floor Plan viewport to dimension.' % found.get('id'), 'vv3d_draft_sheet places it.')
    survey, front = Na__Draft__Survey(arguments, project)
    base, base_note = Na__Draft__Base(survey, arguments.get('base_frame_mm'))
    building, doors = survey['building'], survey.get('doors')
    building = {'u': [min(building['u'][0], base['u'][0]), max(building['u'][1], base['u'][1])], 'w': [min(building['w'][0], base['w'][0]), max(building['w'][1], base['w'][1])]}
    side = arguments.get('depth_side') or 'auto'
    if side == 'auto':
        side = 'right'
        if doors and ((doors['u'][0] + doors['u'][1]) / 2.0) > ((building['u'][0] + building['u'][1]) / 2.0):
            side = 'left'
    tag = arguments.get('tag')
    suffix = 'MM' if tag == '' else 'MM (%s)' % (tag or 'BASE').strip().upper()
    scale = float(plan['scale'])

    # ALONG THE FRONT | from the base's left corner to its right, the line standing clear of whatever oversails the base in front
    front_start = Na__Draft__FramePoint(survey, plan, base['u'][0], base['w'][1], 0)
    front_end = Na__Draft__FramePoint(survey, plan, base['u'][1], base['w'][1], 0)
    front_off = ((building['w'][1] - base['w'][1]) / scale) + NA_DRAFT_DIM_CLEAR_MM
    # UP ONE SIDE | from the back of the base to its front
    at_u = base['u'][0] if side == 'left' else base['u'][1]
    over = (base['u'][0] - building['u'][0]) if side == 'left' else (building['u'][1] - base['u'][1])
    side_start = Na__Draft__FramePoint(survey, plan, at_u, base['w'][0], 0)
    side_end = Na__Draft__FramePoint(survey, plan, at_u, base['w'][1], 0)
    side_off = (over / scale) + NA_DRAFT_DIM_CLEAR_MM

    def offset(start, end, towards):
        """The app offsets a dimension to the left of its direction of travel (y down): signed so the line lands on the side asked for."""
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy) or 1.0
        normal = (-dy / length, dx / length)
        return 1.0 if ((normal[0] * towards[0]) + (normal[1] * towards[1])) >= 0 else -1.0

    def reading(start, end):
        """The two ends in the order the figure reads: left to right, or up the page (read from the right-hand side of the sheet)."""
        dx, dy = end[0] - start[0], end[1] - start[1]
        forwards = (dx >= 0) if abs(dx) >= abs(dy) else (dy <= 0)
        return (start, end) if forwards else (end, start)
    front_start, front_end = reading(front_start, front_end)
    side_start, side_end = reading(side_start, side_end)

    centre = Na__Draft__FramePoint(survey, plan, (base['u'][0] + base['u'][1]) / 2.0, (base['w'][0] + base['w'][1]) / 2.0, 0)
    front_mid = [(front_start[0] + front_end[0]) / 2.0, (front_start[1] + front_end[1]) / 2.0]
    side_mid = [(side_start[0] + side_end[0]) / 2.0, (side_start[1] + side_end[1]) / 2.0]
    items = [
        {'kind': 'dimension', 'start': front_start, 'end': front_end, 'viewport': plan['viewport'], 'orientation': 'aligned', 'unitsSuffix': suffix, 'terminator': 'tick',
         'offsetMm': Na__Draft__Round(front_off * offset(front_start, front_end, (front_mid[0] - centre[0], front_mid[1] - centre[1]))), 'label': 'base width'},
        {'kind': 'dimension', 'start': side_start, 'end': side_end, 'viewport': plan['viewport'], 'orientation': 'aligned', 'unitsSuffix': suffix, 'terminator': 'tick',
         'offsetMm': Na__Draft__Round(side_off * offset(side_start, side_end, (side_mid[0] - centre[0], side_mid[1] - centre[1]))), 'label': 'base depth'}]

    held = Na__Draft__Page('sheetItems', {'sheet': found['id']}, project)
    stale = [row['id'] for row in held['dimensions'] if row.get('viewportId') == plan['viewport'] and str(row.get('unitsSuffix') or '').upper().startswith('MM')]
    replaced = Na__Draft__Delete(found['id'], stale, project)
    marked = Na__Drawings.Na__Draw__Call('markupAdd', {'sheet': found['id'], 'items': items}, project)
    return Na__Result__Data({'sheet': found['id'], 'viewport': plan['viewport'], 'depthSide': side,
                             'baseMm': {'width': base['u'][1] - base['u'][0], 'depth': base['w'][1] - base['w'][0], 'u': base['u'], 'w': base['w'], 'note': base_note},
                             'dimensions': items, 'made': marked.get('made'), 'replaced': replaced, 'saved': marked.get('saved'),
                             'problems': (marked.get('scriptProblems') or [])[:10]})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: The Notes
# -----------------------------------------------------------------------------

def Na__Draft__NoteBox(anchor, side, text, size):
    """Where the app lays a note's text for an anchor (Na__LeLeadGeo__Head): justified on the edge nearest the tip, the first line level with the anchor."""
    lines = str(text).split('\n')
    width = max(len(line) for line in lines) * size * 0.66
    cap, line_mm = size * 0.72, size * 1.3
    block = cap + ((len(lines) - 1) * line_mm) + (size * 0.25)
    edge = anchor[0] + side
    left = edge if side > 0 else edge - width
    top = anchor[1] - (cap / 2.0)
    return [left - 1.0, top - 1.0, left + width + 1.0, top + block + 1.0]


def Na__Draft__Overlap(a, b):
    """The area two paper rectangles share, mm2."""
    width = min(a[2], b[2]) - max(a[0], b[0])
    height = min(a[3], b[3]) - max(a[1], b[1])
    return (width * height) if (width > 0 and height > 0) else 0.0


def Na__Draft__PlaceNote(tip, text, size, subject, hard, soft, area, wanted_side):
    """The anchor for a note: its text clear of the building it points at, of every dimension and of every other note, as near the tip as that allows."""
    inside = subject and subject[0] <= tip[0] <= subject[2] and subject[1] <= tip[1] <= subject[3]
    middle = ((subject[0] + subject[2]) / 2.0) if subject else tip[0]
    prefer = wanted_side or (1 if tip[0] >= middle else -1)
    best = None
    for side in (prefer, -prefer):
        if wanted_side and side != wanted_side:
            continue
        for reach in (8, 14, 22, 32, 44, 58, 74):
            if inside:
                x = (subject[2] + reach) if side > 0 else (subject[0] - reach)  # <-- The text stands outside what it points at
            else:
                x = tip[0] + (side * (reach + 4))
            for rise in (-12, -20, -6, -30, 6, 12, -42, 20, 30, -56, 42):       # <-- Up and out first, as the hand drawings sweep
                anchor = [x, tip[1] + rise]
                box = Na__Draft__NoteBox(anchor, side, text, size)
                if box[0] < area['x'] + 3 or box[2] > area['x'] + area['width'] - 3 or box[1] < area['y'] + 3 or box[3] > area['y'] + area['height'] - 3:
                    continue
                clash = sum(Na__Draft__Overlap(box, other) for other in hard)
                score = math.hypot(anchor[0] - tip[0], anchor[1] - tip[1]) + (abs(rise) * 0.2) + (0 if side == prefer else 18)
                score += clash * 40.0
                score += sum(Na__Draft__Overlap(box, other) for other in soft) * 0.4
                if best is None or score < best['score']:
                    best = {'score': score, 'anchor': [Na__Draft__Round(anchor[0]), Na__Draft__Round(anchor[1])], 'side': side,
                            'box': [Na__Draft__Round(value) for value in box], 'clashMm2': Na__Draft__Round(clash)}
    return best


@Na__Tool('vv3d_draft_annotate', 'Write a Vale drawing\'s notes, each with its leader, clear of everything else',
          'The fifth step. Each note is {text, view, at_mm | at_frame_mm | part}: what it says (capitals; a line break as \\n), the view it sits on (front, left, '
          'right, rear, plan, roof) and the model point it points at: at_mm {x, y, z} in three.js mm, or at_frame_mm {u, w, y} in the front\'s own frame as '
          'vv3d_draft_survey reports it, or part (a word of a model category, such as Doors, Windows or Roofs: the middle of that part, with offset_mm {u, w, y} '
          'to move off it). The tool works out where that point is on the paper in that view and lays the text where the app will draw it clear of the building '
          'it points at, of every dimension and of every other note, sweeping up and out as Vale\'s hand drawings do. side (left or right) and anchor_mm '
          '[x, y] (paper) overrule. What a note says is the draftsman\'s: say only what is true of this model. Run again, a note with the same text is '
          'replaced. Answers each note\'s tip, anchor and text box, and clashMm2 when no clear place was found. Saves the sheet.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'notes': {'type': 'array', 'items': {'type': 'object', 'properties': {
               'text': {'type': 'string'}, 'view': {'type': 'string', 'enum': ['front', 'left', 'right', 'rear', 'plan', 'roof']},
               'at_mm': {'type': 'object', 'description': '{x, y, z} three.js mm.'}, 'at_frame_mm': {'type': 'object', 'description': '{u, w, y} mm in the front\'s frame.'},
               'part': {'type': 'string'}, 'offset_mm': {'type': 'object', 'description': '{u, w, y} from the part\'s middle.'},
               'side': {'type': 'string', 'enum': ['left', 'right']}, 'anchor_mm': Na__Drawings.NA_XY}}},
           'text_size_mm': {'type': 'number', 'description': 'Default 2.5, as the app\'s leaders.'},
           'front_azimuth_deg': NA_DRAFT_FRONT_ARG, 'project': NA_PROJECT_ARG},
          required=['sheet', 'notes'], destructive=True)
def Na__Tool__DraftAnnotate(arguments):
    Na__Draft__FixedRunGuard()
    project = arguments.get('project')
    found, views = Na__Draft__SheetViews(arguments['sheet'], project)
    survey, front = Na__Draft__Survey(arguments, project)
    size = float(arguments.get('text_size_mm') or NA_DRAFT_NOTE_SIZE_MM)
    area = survey['papers'].get(found.get('paperSize'), {}).get('drawing') or {'x': 5, 'y': 5, 'width': 10000, 'height': 10000}
    held = Na__Draft__Page('sheetItems', {'sheet': found['id']}, project)
    building, existing = survey['building'], survey.get('existing')
    base, _note = Na__Draft__Base(survey)

    # WHAT A NOTE'S TEXT MUST STAND CLEAR OF | each view's building, every dimension's band, every text and every other note
    def grown(box, by):
        return [box[0] - by, box[1] - by, box[2] + by, box[3] + by]
    subjects, hard, soft = {}, [], []
    for key, view in views.items():
        if view['kind'] == 'elevation':
            subjects[key] = grown(Na__Draft__PaperBox(survey, view, building), 2.0)
        elif key == 'roof':                                                     # <-- The roof plan's circle: its notes stand outside the ring
            frame = view['frameMm']
            subjects[key] = grown([frame['X'], frame['Y'], frame['X'] + frame['WidthMm'], frame['Y'] + frame['HeightMm']], 1.5)
        else:
            subjects[key] = grown(Na__Draft__PaperBox(survey, view, {'u': building['u'], 'w': building['w']}), 2.0)
        hard.append(subjects[key])
        if existing and key != 'roof':
            soft.append(Na__Draft__PaperBox(survey, view, existing if view['kind'] == 'elevation' else {'u': existing['u'], 'w': existing['w']}))
    for row in held['dimensions']:
        dx, dy = row['end'][0] - row['start'][0], row['end'][1] - row['start'][1]
        length = math.hypot(dx, dy) or 1.0
        nx, ny = (-dy / length) * row['offsetMm'], (dx / length) * row['offsetMm']
        xs = [row['start'][0], row['end'][0], row['start'][0] + nx, row['end'][0] + nx]
        ys = [row['start'][1], row['end'][1], row['start'][1] + ny, row['end'][1] + ny]
        hard.append([min(xs) - 5.0, min(ys) - 5.0, max(xs) + 5.0, max(ys) + 5.0])
    for row in held['texts']:
        lines = str(row.get('text') or '').split('\n')
        width = max(len(line) for line in lines) * float(row.get('sizeMm') or 3) * 0.66
        height = len(lines) * float(row.get('sizeMm') or 3) * 1.3
        left = row['at'][0] - (width if row.get('align') == 'right' else (width / 2.0 if row.get('align') == 'center' else 0))
        hard.append([left - 1, row['at'][1] - 1, left + width + 1, row['at'][1] + height + 1])
    texts = set(str(note.get('text') or '').strip().upper() for note in arguments['notes'])
    stale = [row['id'] for row in held['leaders'] if str(row.get('text') or '').strip().upper() in texts]
    hard += [row['box'] for row in held['leaders'] if row.get('box') and row['id'] not in stale]

    items, placed = [], []
    for index, note in enumerate(arguments['notes']):
        label = 'Note %d' % (index + 1)
        text = str(note.get('text') or '').strip()
        view = views.get(note.get('view'))
        if not text:
            raise Na__ToolError('%s has no text.' % label)
        if not view:
            raise Na__ToolError('%s: the sheet has no %s view.' % (label, note.get('view')), 'Its views: %s.' % ', '.join(sorted(views)))
        if isinstance(note.get('at_mm'), dict):
            point = note['at_mm']
            tip = [Na__Draft__Round(value) for value in Na__Draft__ToPaper(view, float(point.get('x', 0)), float(point.get('y', 0)), float(point.get('z', 0)))]
        else:
            if isinstance(note.get('at_frame_mm'), dict):
                at = {key: float(note['at_frame_mm'].get(key, 0)) for key in ('u', 'w', 'y')}
            elif note.get('part'):
                word = str(note['part']).lower()
                boxes = [part['box'] for part in survey['parts'] if part.get('box') and word in part['name'].lower()]
                if not boxes:
                    raise Na__ToolError('%s: no model category holds "%s".' % (label, note['part']),
                                        'The categories measured: %s.' % ', '.join(part['name'] for part in survey['parts'] if part.get('box')))
                at = {key: (min(box[key][0] for box in boxes) + max(box[key][1] for box in boxes)) / 2.0 for key in ('u', 'w', 'y')}
                move = note.get('offset_mm') or {}
                at = {key: at[key] + float(move.get(key, 0)) for key in at}
            else:
                raise Na__ToolError('%s needs at_mm {x, y, z}, at_frame_mm {u, w, y} or part.' % label)
            tip = Na__Draft__FramePoint(survey, view, at['u'], at['w'], at['y'])
        wanted = {'left': -1, 'right': 1}.get(note.get('side'))
        if note.get('anchor_mm'):
            anchor = [float(note['anchor_mm'][0]), float(note['anchor_mm'][1])]
            side = 1 if anchor[0] >= tip[0] else -1
            spot = {'anchor': anchor, 'side': side, 'box': [Na__Draft__Round(value) for value in Na__Draft__NoteBox(anchor, side, text, size)], 'clashMm2': None}
        else:
            spot = Na__Draft__PlaceNote(tip, text, size, subjects.get(view['key']), hard, soft, area, wanted)
            if not spot:
                raise Na__ToolError('%s ("%s") has nowhere on the sheet to stand.' % (label, text.split('\n')[0]), 'Give anchor_mm, or a shorter text.')
        hard.append(spot['box'])
        items.append({'kind': 'leader', 'type': 'text', 'tip': tip, 'anchor': spot['anchor'], 'text': text.upper(), 'textSizeMm': size, 'label': text.split('\n')[0][:40]})
        placed.append({'text': text.upper(), 'view': view['key'], 'tip': tip, 'anchor': spot['anchor'], 'textBox': spot['box'], 'clashMm2': spot.get('clashMm2')})

    replaced = Na__Draft__Delete(found['id'], stale, project)
    marked = Na__Drawings.Na__Draw__Call('markupAdd', {'sheet': found['id'], 'items': items}, project)
    return Na__Result__Data({'sheet': found['id'], 'notes': placed, 'made': marked.get('made'), 'replaced': replaced, 'saved': marked.get('saved'),
                             'problems': (marked.get('scriptProblems') or [])[:10]})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: The A3 Visual Page
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_draft_visual', 'Make a Vale A3 visual page: one 3D view, centred, with room round it',
          'The last step. Adam, 15-Dec-2026: "A3 Visuals , 3d visual centred with a nice amount of megative space margin and centred on the drawable space, 3d '
          'visuals always 1 per A3 Page unless instructed otherwise". Makes an A3 landscape sheet with the Vale strip and one 3D viewport of a scene, centred on '
          'the drawable area at aspect (default 16:9) with margin_mm (default 40) of clear paper each side, no frame line and no scale label, in the whitecard '
          'look of Adam\'s approved sheets. A scene is composed for a screen, so the tool then reads the picture and zooms and slides it until what is drawn '
          'fills the frame, centred; where the building runs off a side it stays against that side under a soft fade. scene is a 3D scene by id or name; left out, the first scene of the carousel\'s first group. One visual to a page: '
          'for another, call again with another name and scene. Run again, it brings the same page to the spec. Saves the sheet.',
          {'scene': {'type': 'string', 'description': 'A 3D scene by id (su_scene_1) or name (Exterior).'},
           'name': {'type': 'string', 'description': 'The sheet\'s tab name. Default Visual 01.'},
           'margin_mm': {'type': 'number'}, 'aspect': {'type': 'number', 'description': 'Width over height. Default 16 over 9.'},
           'fields': {'type': 'object', 'description': '{Title, DrawingNumber, Revision, Status, DrawnBy, Date}'},
           'image_zoom': {'type': 'number', 'description': 'Sets the picture\'s zoom yourself (1 is the scene as its camera frames it) and leaves the centring out.'},
           'centre': {'type': 'boolean', 'description': 'Default true: the picture is read, then zoomed and slid until what is drawn fills the frame, centred.'},
           'project': NA_PROJECT_ARG}, destructive=True)
def Na__Tool__DraftVisual(arguments):
    Na__Draft__FixedRunGuard()
    project = arguments.get('project')
    survey = Na__Draft__Page('survey', {'frontAzimuthDeg': 180}, project)
    scenes = survey.get('scenes') or []
    if not scenes:
        raise Na__ToolError('The project has no 3D scene to show.', 'A whitecard brings its scenes from SketchUp; vv3d_scenes_edit adds one by camera.')
    wanted = arguments.get('scene')
    if wanted:
        scene = next((row for row in scenes if wanted in (row['id'], row['name'])), None)
        if not scene:
            raise Na__ToolError('No 3D scene is called %s.' % wanted, 'The scenes: %s.' % ', '.join('%s %s' % (row['id'], row['name']) for row in scenes[:20]))
    else:
        scene = next((row for row in scenes if not row.get('layoutOnly')), scenes[0])
    area = survey['papers']['A3']['drawing']
    margin = float(arguments.get('margin_mm') or 40.0)
    aspect = float(arguments.get('aspect') or (16.0 / 9.0))
    if not 0.4 <= aspect <= 4 or not 5 <= margin <= 120:
        raise Na__ToolError('aspect is width over height (0.4 to 4) and margin_mm is paper mm (5 to 120).')
    width = area['width'] - (2 * margin)
    height = width / aspect
    tallest = area['height'] - (2 * margin * 0.6)                               # <-- Never less than six tenths of the side margin above and below
    if height > tallest:
        height, width = tallest, tallest * aspect
    frame = {'x': Na__Draft__Round(area['x'] + ((area['width'] - width) / 2.0)), 'y': Na__Draft__Round(area['y'] + ((area['height'] - height) / 2.0)),
             'width': Na__Draft__Round(width), 'height': Na__Draft__Round(height)}
    name = (arguments.get('name') or 'Visual 01').strip()
    fields = {'Title': 'VISUAL', 'Date': Na__Draft__Date()}
    fields.update(arguments.get('fields') or {})
    Na__Drawings.Na__Draw__Call('layoutMode', {'enabled': True}, project)
    created = Na__Drawings.Na__Draw__Call('sheetCreate', {'name': name, 'ifExists': 'reuse', 'paperSize': 'A3', 'orientation': 'landscape', 'titleBlockStyle': 'modern',
                                                          'fields': fields}, project)
    sheet = (created.get('sheet') or {}).get('id') or name
    asked_zoom = arguments.get('image_zoom') if isinstance(arguments.get('image_zoom'), (int, float)) else None
    spec = {'sheet': sheet, 'scene': scene['id'], 'ifExists': 'reuse', 'showFrame': False, 'showScaleLabel': False, 'frameMm': Na__Drawings.Na__Draw__Frame(frame),
            'styles': dict(NA_DRAFT_STYLES_VISUAL), 'imageZoom': float(asked_zoom or 1), 'imageOffsetMm': {'X': 0.0, 'Y': 0.0}}
    placed = Na__Drawings.Na__Draw__Call('viewportAdd', spec, project)
    viewport = (placed.get('viewport') or {}).get('id')
    answer = {'sheet': sheet, 'name': name, 'scene': scene, 'frameMm': frame, 'drawingAreaMm': area,
              'marginsMm': {'side': Na__Draft__Round(frame['x'] - area['x']), 'topAndBottom': Na__Draft__Round(frame['y'] - area['y'])},
              'viewport': viewport, 'created': placed.get('created'),
              'problems': ((created.get('scriptProblems') or []) + (placed.get('scriptProblems') or []))[:10]}

    # THE PICTURE CENTRED | a scene is composed for a screen, so its subject rarely sits in the middle: the picture is read, then zoomed and slid until what
    # is drawn fills the frame, centred. Where the building runs off a side it stays against that side, under a fade, as an elevation's does (note 15d)
    held = Na__Draft__Page('sheetItems', {'sheet': sheet}, project)
    stale = [shape['id'] for shape in held['shapes'] if shape['gradient'] and abs((shape['box'][3] - shape['box'][1]) - frame['height']) < 3]
    answer['replaced'] = Na__Draft__Delete(sheet, stale, project)
    if arguments.get('centre') is False or asked_zoom:
        return Na__Result__Data(answer)
    Na__Drawings.Na__Draw__Call('sheetShow', {'sheet': sheet}, project)
    ink = Na__Draft__Page('inkBox', {'viewport': viewport}, project)
    answer['ink'] = ink
    if ink.get('empty'):
        answer['note'] = 'The picture came back blank, so it was left as the scene frames it.'
        return Na__Result__Data(answer)
    box, off = ink['box'], ink['runsOff']
    wide, tall = max(0.02, box['x1'] - box['x0']), max(0.02, box['y1'] - box['y0'])
    zoom = max(0.6, min(3.0, min(0.98 / wide, 0.96 / tall)))

    def start(low, high, size):
        """Where the ink starts along one side of the frame, as a fraction: against the side it runs off, else in the middle."""
        if low and not high:
            return 0.0
        if high and not low:
            return 1.0 - size
        return (1.0 - size) / 2.0
    offset = {'x': Na__Draft__Round(frame['width'] * (start(off['left'], off['right'], wide * zoom) - (zoom * box['x0']))),
              'y': Na__Draft__Round(frame['height'] * (start(off['top'], off['bottom'], tall * zoom) - (zoom * box['y0'])))}
    Na__Drawings.Na__Draw__Call('sheetEdit', {'sheet': sheet, 'viewports': [{'id': viewport, 'imageZoom': round(zoom, 3), 'imageOffsetMm': offset}]}, project)
    answer['centred'] = {'imageZoom': round(zoom, 3), 'imageOffsetMm': offset}
    fades = []
    for side, angle in (('left', 180), ('right', 0)):
        if not off[side]:
            continue
        x0 = (frame['x'] - 0.5) if side == 'left' else (frame['x'] + frame['width'] - 34.0)
        fades.append(Na__Draft__Fade([[x0, frame['y'] - 0.5], [x0 + 34.5, frame['y'] - 0.5], [x0 + 34.5, frame['y'] + frame['height'] + 0.5],
                                      [x0, frame['y'] + frame['height'] + 0.5]], angle, '%s fade' % side))
    if fades:
        marked = Na__Drawings.Na__Draw__Call('markupAdd', {'sheet': sheet, 'items': fades}, project)
        answer['fades'] = [row.get('label') for row in marked.get('made') or []]
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tools: A Picture of the Paper
# -----------------------------------------------------------------------------

def Na__Draft__CropPng(page, path, clip):
    """Cut a saved PNG to a box, in a blank page of the same browser. A capture taken with a clip draws a large viewport picture in two halves that do not meet
    (Chromium, seen 15-Dec-2026 at a 2600 px window), so the whole window is captured and cut here instead."""
    with open(path, 'rb') as handle:
        whole = base64.b64encode(handle.read()).decode('ascii')
    blank = page.context.new_page()
    try:
        cut = blank.evaluate('''async ([data, box]) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + data;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(box.width)); canvas.height = Math.max(1, Math.round(box.height));
            canvas.getContext('2d').drawImage(img, -Math.round(box.x), -Math.round(box.y));
            return canvas.toDataURL('image/png').split(',')[1];
        }''', [whole, clip])
    finally:
        blank.close()
    with open(path, 'wb') as handle:
        handle.write(base64.b64decode(cut))


@Na__Tool('vv3d_sheet_picture', 'Take a picture of a sheet\'s paper alone, large enough to check',
          'Opens the sheet in the Layout Editor, fits it to a window made large for the picture, and returns the paper alone (no panels) as a PNG: the way to '
          'look at a drawing you have made before saying it is done. width_px is the window\'s width (default 2600, so an A1 sheet shows about 2.4 px to the '
          'paper mm). region_mm {x, y, width, height} in paper mm takes just that part, for reading a dimension or a note. The first picture after a viewport '
          'is placed can catch it before its picture has drawn: settle_ms (default 4000) waits. The window goes back to its own size afterwards.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number. Left out: the sheet that is open.'},
           'width_px': {'type': 'integer', 'description': 'Default 2600; 1200 to 4200.'},
           'region_mm': {'type': 'object', 'description': '{x, y, width, height} in paper mm.'},
           'path': {'type': 'string'}, 'settle_ms': {'type': 'integer'}, 'return_image': {'type': 'boolean', 'description': 'Default true.'},
           'project': NA_PROJECT_ARG}, read_only=True)
def Na__Tool__SheetPicture(arguments):
    project = arguments.get('project')
    page = Na__Drawings.Na__Draw__Page(project)
    width = max(1200, min(4200, int(arguments.get('width_px') or 2600)))
    shown = Na__Drawings.Na__Draw__Call('sheetShow', {'sheet': arguments.get('sheet')}, project)
    before = page.viewport_size
    path = arguments.get('path') or os.path.join(tempfile.gettempdir(), 'na_vv3d_sheet_%d.png' % int(time.time() * 1000))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    try:
        page.set_viewport_size({'width': width, 'height': int(width * 0.62)})
        page.wait_for_timeout(400)
        box = Na__Draft__Page('paperBox', {'fit': True}, project)
        page.wait_for_timeout(int(arguments.get('settle_ms') or 4000))
        box = Na__Draft__Page('paperBox', {'fit': False}, project)
        clip = {'x': box['x'], 'y': box['y'], 'width': box['width'], 'height': box['height']}
        held = Na__Drawings.Na__Draw__Call('read', {}, project)
        sheet = next((row for row in held.get('sheets') or [] if arguments.get('sheet') in (None, row.get('id'), row.get('name'), row.get('number'))), None)
        long_mm, short_mm = {'A4': (297.0, 210.0), 'A3': (420.0, 297.0), 'A2': (594.0, 420.0), 'A1': (841.0, 594.0), 'A0': (1189.0, 841.0)}.get((sheet or {}).get('paperSize'), (0, 0))
        paper_w = short_mm if (sheet or {}).get('orientation') == 'portrait' else long_mm
        px_per_mm = (box['width'] / paper_w) if paper_w else None
        region = arguments.get('region_mm')
        if region:
            if not px_per_mm:
                raise Na__ToolError('The sheet\'s paper size could not be read, so a region cannot be cut.', 'Leave region_mm out for the whole paper.')
            clip = {'x': box['x'] + (float(region['x']) * px_per_mm), 'y': box['y'] + (float(region['y']) * px_per_mm),
                    'width': float(region['width']) * px_per_mm, 'height': float(region['height']) * px_per_mm}
        page.screenshot(path=path)
        Na__Draft__CropPng(page, path, clip)
    finally:
        if before:
            page.set_viewport_size(before)
            try:
                Na__Draft__Page('paperBox', {'fit': True}, project)
            except Na__ToolError:
                pass
    images = None
    if arguments.get('return_image') is not False:
        with open(path, 'rb') as handle:
            images = [base64.b64encode(handle.read()).decode('ascii')]
    return Na__Result__Data({'path': path, 'sheet': shown.get('sheet'), 'pixels': [int(clip['width']), int(clip['height'])], 'pxPerMm': round(px_per_mm, 3) if px_per_mm else None}, images=images)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
