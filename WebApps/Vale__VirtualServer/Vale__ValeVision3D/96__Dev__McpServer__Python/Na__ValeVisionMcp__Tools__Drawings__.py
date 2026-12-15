# =============================================================================
# VALEVISION 3D MCP - TOOLS - THE DRAWING SET (LAYOUT EDITOR, PLANS, ELEVATIONS)
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__Drawings__.py
# PURPOSE    : Make a project's drawing set in the open sandbox page the way the app's own panels
#              make it: Layout Mode, Layout Editor sheets, viewports, sheet markup (text, leaders,
#              dimensions, vectors), floor plans and elevations with their scenes
# CREATED    : 26-Nov-2026 (64481 Telfer-Smith), ported from TrueVision's
#              Na__TrueVisionMcp__Tools__Drawings__.py of 18-Nov-2026
#
# DESCRIPTION:
# - Adam, 26-Nov-2026: "If you are lacking any MCP tools for operating ValeVision 3D Layout
#   Editor Check the skills related to TrueVision 3D Layout editor its basically the same app".
#   Before these, a sheet, a viewport or a drawing could only be made by clicking, or by a long
#   vv3d_eval script written afresh each time. Each tool here runs one function of
#   Na__ValeVisionMcp__PageDrawings__.js in the open page, which calls the app's own exports in
#   the order its panels call them, so the records come out exactly as a click makes them.
# - WRITES WHERE THE PAGE IS. The saves are the app's own (Na__LeModel__Save, Na__DrawData__Save).
#   On a sandbox page (the default) they land in the sandbox's copy, and vv3d_promote_to_real
#   makes the keys real when the person asks. On a live page (vv3d_open target live, MCP 1.3.5,
#   the agent's own account, confirm_real_data) they are real at once. vv3d_drawings only reads.
# - THE AGENT SAYS WHAT IT IS DOING (MCP 1.3.5). Each call that makes something posts the agent's
#   presence before and after, so every other window on the project shows the chip with a note, and
#   a window with Follow on goes to the sheet or scene just made.
# - PLANS AND ELEVATIONS NEED THE MODEL. They are framed from the loaded model, as the Dev menu
#   frames them. Their new scenes are Layout editor only unless layout_only is false, so a
#   drawing set never changes what a client's carousel shows.
# - A HOUSE STYLE IS COPIED, NEVER GUESSED. like: "64135__Washington/Sheet_001" reads that sheet
#   from the project's record on this PC (read only) and takes its paper, title block,
#   lineweights, margin notes and Drawn By; for a viewport, its scale, frame, styles and weights.
#
# =============================================================================

import Na__ValeVisionMcp__Server__Core__ as Na__Core
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_DRAW_JS = Na__Core.NA_HERE / 'Na__ValeVisionMcp__PageDrawings__.js'
NA_PROJECT_ARG = {'type': 'string', 'description': 'Optional guard: refused unless the open page holds this project.'}
NA_FRAME = {'type': 'object', 'description': 'Paper mm from the sheet\'s top left: {x, y, width, height}.',
            'properties': {'x': {'type': 'number'}, 'y': {'type': 'number'}, 'width': {'type': 'number'}, 'height': {'type': 'number'}}}
NA_XY = {'type': 'array', 'items': {'type': 'number'}, 'minItems': 2, 'maxItems': 2}


# -----------------------------------------------------------------------------
# REGION | Helpers
# -----------------------------------------------------------------------------

def Na__Draw__Page(project=None):
    """The open sandbox page, holding the project asked for."""
    page = Na__LiveApp.Na__Browser__RequirePage()
    opened = Na__LiveApp.NA_STATE['open'] or {}
    if project and Na__Core.Na__Project__Find(project).name != opened.get('project'):
        raise Na__ToolError('The open page holds %s, not %s.' % (opened.get('project'), project), 'vv3d_open the project first.')
    if opened.get('as') not in ('AppAdmin', 'Management', None):               # <-- Managers draw too (v2.99.11); an Employee needs a grant the sandbox does not make
        raise Na__ToolError('The open page is signed in as %s, and only a manager or an app admin authors drawings.' % opened.get('as'), 'vv3d_open the project as AppAdmin (the default) or Management.')
    return page


NA_DRAW_NOTES = {'layoutMode': 'Switching Layout Mode on', 'sheetCreate': 'Setting up the sheet', 'viewportAdd': 'Placing a view on the sheet',
                 'markupAdd': 'Adding notes and dimensions', 'planCreate': 'Making the floor plan', 'elevationCreate': 'Making the elevations',
                 'elevationEdit': 'Setting the elevation\'s ground cut', 'elevationFinish': 'Drawing the elevation\'s ground line and fades',
                 'sheetEdit': 'Adjusting the sheet', 'cutFills': 'Filling the cut walls', 'sheetShow': 'Opening the sheet'}


def Na__Draw__Say(page, function, spec, answer):
    """The agent's own note for a drawing call (MCP 1.3.5): before it (answer None) what is being made, after it where the result is, so a
    window with Follow on goes there. Reading says nothing, and nothing here can fail a drawing."""
    note = NA_DRAW_NOTES.get(function)
    if not note:
        return None
    try:
        import Na__ValeVisionMcp__Tools__LiveCollab__ as Na__LiveCollab
        spec = spec or {}
        focus = {}
        if function == 'sheetCreate':
            note = 'Setting up sheet %s' % spec.get('name')
            sheet = ((answer or {}).get('sheet') or {}).get('id')
            if sheet:
                focus = {'sheet': sheet, 'view': 'sheet'}
        elif function in ('viewportAdd', 'markupAdd', 'sheetEdit', 'elevationFinish', 'cutFills'):
            focus = {'sheet': spec.get('sheet'), 'view': 'sheet'}
            if function == 'viewportAdd':
                note = 'Placing %s on the sheet' % (spec.get('name') or spec.get('drawing') or spec.get('scene') or 'a view')
            elif function == 'markupAdd':
                kinds = [item.get('kind') for item in spec.get('items') or []]
                words = [('%d dimension%s' % (kinds.count('dimension'), '' if kinds.count('dimension') == 1 else 's')) if 'dimension' in kinds else None,
                         ('%d note%s' % (kinds.count('leader') + kinds.count('text'), '' if kinds.count('leader') + kinds.count('text') == 1 else 's')) if ('leader' in kinds or 'text' in kinds) else None]
                words = [word for word in words if word]
                if words:
                    note = 'Adding ' + ' and '.join(words)
        elif function == 'planCreate':
            names = [row.get('name') for row in spec.get('plans') or [] if row.get('name')]
            if names:
                note = 'Making the plan: %s' % ', '.join(names)
            rows = (answer or {}).get('plans') or []
            if rows and rows[-1].get('sceneId'):
                focus = {'scene': rows[-1]['sceneId'], 'view': 'scene'}
        elif function == 'elevationCreate':
            names = [row.get('name') for row in spec.get('elevations') or [] if row.get('name')]
            if names:
                note = 'Making the elevation: %s' % ', '.join(names)
            rows = (answer or {}).get('elevations') or []
            if rows and rows[-1].get('sceneId'):
                focus = {'scene': rows[-1]['sceneId'], 'view': 'scene'}
        elif function == 'elevationEdit' and (answer or {}).get('sceneId'):
            focus = {'scene': answer['sceneId'], 'view': 'scene'}
        elif function == 'sheetShow':                                          # <-- Where the agent looks is where a follower should be
            if spec.get('leave'):
                note = 'Back to the 3D model'
                focus = {'view': '3d'} if answer is not None else {}
            elif answer is not None and (answer.get('sheet') or spec.get('sheet')):
                focus = {'sheet': answer.get('sheet') or spec.get('sheet'), 'view': 'sheet'}
        return Na__LiveCollab.Na__Presence__Auto(page, note, focus)
    except Exception:                                                          # <-- A note must never cost a drawing
        return None


def Na__Draw__Call(function, spec, project=None):
    """Run one function of window.Na__VvMcpDraw in the page, with the script problems it caused."""
    page = Na__Draw__Page(project)
    errors = Na__LiveApp.NA_STATE['errors']
    mark = len(errors)
    Na__LiveApp.Na__Browser__Helpers(page)                                      # <-- window.Na__VvMcp, for the tools that look afterwards
    Na__Draw__Say(page, function, spec, None)                                   # <-- The agent's chip in every other window: what is being made
    try:
        page.evaluate(NA_DRAW_JS.read_text(encoding='utf-8') + '\ntrue;')
        answer = page.evaluate('async ([name, spec]) => await window.Na__VvMcpDraw[name](spec)', [function, spec])
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:900])
    page.wait_for_timeout(400)
    answer = answer if isinstance(answer, dict) else {'value': answer}
    answer['scriptProblems'] = [row for row in errors[mark:] if 'favicon' not in row and 'DeployStamp' not in row][:10]
    Na__Draw__Say(page, function, spec, answer)                                 # <-- And where it now is: a following window goes there
    return answer


def Na__Draw__Like(like):
    """A sheet (and optionally one of its viewports) of another project, read from its record on this PC: "64135__Washington/Sheet_001[/Viewport_001]"."""
    parts = [part.strip() for part in str(like or '').split('/') if part.strip()]
    if len(parts) < 2:
        raise Na__ToolError('like needs a project and a sheet: "64135__Washington/Sheet_001" or "64135__Washington/Sheet_001/Viewport_002".')
    folder = Na__Core.Na__Project__Find(parts[0])
    record = Na__Core.Na__Project__Read(Na__Core.Na__Project__RecordPath(folder)) or {}
    sheets = (record.get('LayoutEditor__DrawingsData') or {}).get('LayoutEditor__DrawingsData__Sheets') or []
    sheet = next((row for row in sheets if row.get('Sheet__Id') == parts[1]), None) or next((row for row in sheets if row.get('Sheet__Name') == parts[1]), None)
    if not sheet:
        raise Na__ToolError('%s has no sheet %s.' % (folder.name, parts[1]), 'Its sheets: %s.' % (', '.join('%s %s' % (row.get('Sheet__Id'), row.get('Sheet__Name')) for row in sheets) or 'none'))
    viewport = None
    viewports = sheet.get('Sheet__Viewports') or []
    if len(parts) > 2:
        viewport = next((row for row in viewports if row.get('Viewport__Id') == parts[2] or row.get('Viewport__Name') == parts[2]), None)
        if not viewport:
            raise Na__ToolError('%s %s has no viewport %s.' % (folder.name, sheet.get('Sheet__Id'), parts[2]),
                                'Its viewports: %s.' % ', '.join('%s %s' % (row.get('Viewport__Id'), row.get('Viewport__Name')) for row in viewports))
    elif viewports:
        viewport = viewports[0]
    return folder, sheet, viewport


def Na__Draw__SheetStyle(sheet):
    notes = sheet.get('Sheet__MarginNotes') or {}
    style = {'paperSize': sheet.get('Sheet__PaperSize'), 'orientation': sheet.get('Sheet__Orientation'), 'titleBlockStyle': sheet.get('Sheet__TitleBlockStyle'),
             'drawingType': 'siteplan' if sheet.get('Sheet__DrawingType') == 'siteplan' else 'architectural'}
    weights = sheet.get('Sheet__Lineweights') or {}
    if weights:
        style['lineweights'] = {'viewportPt': weights.get('ViewportPt'), 'dimensionPt': weights.get('DimensionPt')}
    if notes:
        style['marginNotes'] = {key: notes[source] for key, source in (('enabled', 'Enabled'), ('widthMm', 'WidthMm'), ('heading', 'Heading'), ('textSizeMm', 'TextSizeMm'),
                                                                        ('includeGeneral', 'IncludeGeneral'), ('groupHeadings', 'GroupHeadings')) if source in notes}
    drawn_by = (sheet.get('Sheet__Fields') or {}).get('Sheet__Fields__DrawnBy')
    if drawn_by:
        style['fields'] = {'DrawnBy': drawn_by}
    return style


def Na__Draw__ViewportStyle(viewport):
    frame = viewport.get('Viewport__FrameMm') or {}
    style = {'scaleDenominator': viewport.get('Viewport__ScaleDenominator'), 'styles': viewport.get('Viewport__Styles'),
             'compositeWeights': viewport.get('Viewport__CompositeWeights'), 'showScaleLabel': viewport.get('Viewport__ShowScaleLabel'),
             'markupMode': viewport.get('Viewport__MarkupMode')}
    if viewport.get('Viewport__ShowFrame') is False:
        style['showFrame'] = False
    if all(isinstance(frame.get(key), (int, float)) for key in ('X', 'Y', 'WidthMm', 'HeightMm')):
        style['frameMm'] = {key: round(float(frame[key]), 2) for key in ('X', 'Y', 'WidthMm', 'HeightMm')}
    return {key: value for key, value in style.items() if value is not None}


def Na__Draw__Frame(frame):
    if not frame:
        return None
    missing = [key for key in ('x', 'y', 'width', 'height') if not isinstance(frame.get(key), (int, float))]
    if missing:
        raise Na__ToolError('frame_mm needs x, y, width and height (paper mm); %s missing.' % ', '.join(missing))
    if frame['width'] <= 0 or frame['height'] <= 0:
        raise Na__ToolError('A viewport frame needs a width and a height above 0.')
    return {'X': float(frame['x']), 'Y': float(frame['y']), 'WidthMm': float(frame['width']), 'HeightMm': float(frame['height'])}


def Na__Draw__Camel(item):
    """A markup item from snake_case to the page's camelCase, nested rect_mm included."""
    out = {}
    for key, value in item.items():
        parts = key.split('_')
        name = parts[0] + ''.join(part[:1].upper() + part[1:] for part in parts[1:])
        if name == 'rectMm' and isinstance(value, dict):
            value = {'x': value.get('x'), 'y': value.get('y'), 'width': value.get('width'), 'height': value.get('height')}
        out[name] = value
    return out

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading, Layout Mode and Opening a Sheet
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_drawings', 'The drawing set the open page holds',
          'What the open page holds now, saved or not: Layout Mode (on, offered, editable), the pack\'s common fields, every Layout Editor sheet (number, document '
          'id, paper, title block, fields, layers, viewports with their drawing, scene, scale, frame, pan, styles and 3D zoom, and counts of text, leaders, '
          'dimensions and vectors), the floor plans and elevations (datum, cut, azimuth, scene), and the scene groups with the drawing scenes. self_check: '
          'also whether the drawing helpers\' imports still load (the first thing to run when the app has moved on).',
          {'self_check': {'type': 'boolean'}, 'project': NA_PROJECT_ARG}, read_only=True)
def Na__Tool__Drawings(arguments):
    answer = Na__Draw__Call('read', {}, arguments.get('project'))
    if arguments.get('self_check'):
        checked = Na__Draw__Call('selfCheck', {})
        answer['selfCheck'] = {'allOk': all(row.get('ok') for row in checked.values() if isinstance(row, dict)),
                               'modules': {key: value for key, value in checked.items() if isinstance(value, dict)}}
    return Na__Result__Data(answer)


@Na__Tool('vv3d_layout_mode', 'Switch a project\'s Layout Mode on or off',
          'Sets the project\'s Layout Mode (LayoutEditor__DrawingsData__LayoutModeEnabled, D65) as the Dev section\'s switch does, and saves the drawings '
          'block. The Drawings tab is offered only while it is on and a sheet exists; a client link never loads the editor either way. Sandbox pages only.',
          {'enabled': {'type': 'boolean'}, 'project': NA_PROJECT_ARG}, required=['enabled'], destructive=True)
def Na__Tool__LayoutMode(arguments):
    return Na__Result__Data(Na__Draw__Call('layoutMode', {'enabled': arguments['enabled'] is True}, arguments.get('project')))


@Na__Tool('vv3d_sheet_show', 'Open a sheet in the Layout Editor, or leave it',
          'Opens the Layout Editor on a sheet as a drawing tab\'s press does (Layout Mode must be on), so vv3d_screenshot can take the sheet; leave: true goes back to '
          'the 3D model. The first open of a session renders every viewport from the model: give it settle_ms (default 6000) before a picture.',
          {'sheet': {'type': 'string', 'description': 'Its id (Sheet_001), name or drawing number. Empty: the first sheet.'},
           'leave': {'type': 'boolean'}, 'settle_ms': {'type': 'integer'}, 'project': NA_PROJECT_ARG})
def Na__Tool__SheetShow(arguments):
    answer = Na__Draw__Call('sheetShow', {'sheet': arguments.get('sheet'), 'leave': arguments.get('leave') is True}, arguments.get('project'))
    Na__LiveApp.Na__Browser__RequirePage().wait_for_timeout(int(arguments.get('settle_ms') or (500 if arguments.get('leave') else 6000)))
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Sheets, Viewports and Markup
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_sheet_create', 'Make a Layout Editor sheet',
          'Makes a sheet as the Sheet panel does (or brings the sheet of that name to the spec), sets its title block fields and margin notes, and saves as Save '
          'Sheets saves. like copies another project\'s sheet from its record on this PC: paper, orientation, title block, lineweights, margin notes and Drawn By; '
          'anything given here wins. Fields are the title block\'s: Title, DrawingNumber, Revision, Status, Phase, DrawnBy, Date, Client, SiteAddress (null '
          'restores the default); Client and SiteAddress are the whole pack\'s while a sheet is on Common (the default). Papers A4 to A1; title block modern '
          '(the Vale strip) or classic (the office scan). Sandbox pages only.',
          {'name': {'type': 'string', 'description': 'The sheet\'s tab name, such as Sketch Proposals.'},
           'like': {'type': 'string', 'description': 'A sheet to copy the style of: "64135__Washington/Sheet_001".'},
           'paper_size': {'type': 'string', 'enum': ['A4', 'A3', 'A2', 'A1']},
           'orientation': {'type': 'string', 'enum': ['landscape', 'portrait']},
           'title_block': {'type': 'string', 'enum': ['modern', 'classic']},
           'drawing_type': {'type': 'string', 'enum': ['architectural', 'siteplan']},
           'fields': {'type': 'object', 'description': '{Title: "Sketch Proposals", DrawingNumber: "SK001", Status: "FOR COMMENT", ...}'},
           'margin_notes': {'type': 'object', 'description': '{enabled, width_mm, heading, text_size_mm, include_general, group_headings}'},
           'lineweights': {'type': 'object', 'description': '{viewport_pt, dimension_pt}'},
           'if_exists': {'type': 'string', 'enum': ['reuse', 'new'], 'description': 'reuse (default) brings a sheet of that name to the spec; new always adds one.'},
           'project': NA_PROJECT_ARG},
          required=['name'], destructive=True)
def Na__Tool__SheetCreate(arguments):
    spec = {'name': arguments['name'], 'ifExists': arguments.get('if_exists') or 'reuse'}
    if arguments.get('like'):
        folder, sheet, _viewport = Na__Draw__Like(arguments['like'])
        spec.update(Na__Draw__SheetStyle(sheet))
        spec['styleFrom'] = '%s %s %s' % (folder.name, sheet.get('Sheet__Id'), sheet.get('Sheet__Name'))
    for key, target in (('paper_size', 'paperSize'), ('orientation', 'orientation'), ('title_block', 'titleBlockStyle'), ('drawing_type', 'drawingType')):
        if arguments.get(key):
            spec[target] = arguments[key]
    if arguments.get('fields'):
        spec['fields'] = dict(spec.get('fields') or {}, **arguments['fields'])
    notes = arguments.get('margin_notes')
    if notes:
        spec['marginNotes'] = dict(spec.get('marginNotes') or {}, **{target: notes[key] for key, target in (('enabled', 'enabled'), ('width_mm', 'widthMm'), ('heading', 'heading'),
                                                                                                          ('text_size_mm', 'textSizeMm'), ('include_general', 'includeGeneral'),
                                                                                                          ('group_headings', 'groupHeadings')) if key in notes})
    weights = arguments.get('lineweights')
    if weights:
        spec['lineweights'] = dict(spec.get('lineweights') or {}, **{target: weights[key] for key, target in (('viewport_pt', 'viewportPt'), ('dimension_pt', 'dimensionPt')) if key in weights})
    answer = Na__Draw__Call('sheetCreate', spec, arguments.get('project'))
    if spec.get('styleFrom'):
        answer['styleFrom'] = spec['styleFrom']
    return Na__Result__Data(answer)


@Na__Tool('vv3d_viewport_add', 'Put a plan, elevation or 3D scene on a sheet',
          'Adds a viewport as the Viewport panel\'s Add does (the drawing\'s scene, its kind, the app\'s default frame, centred on the drawing), then the scale, frame, '
          'pan and styles asked for, and saves. drawing is a floor plan or elevation (id or name); scene is any scene (id or name, SketchUp\'s su_scene_N '
          'included). pan_mm is the drawing mm at the window\'s centre (Y down; on a plan X and Z of three.js, on an elevation along the plane and minus the '
          'height): given, it wins over centring. image_zoom and image_offset_mm crop a 3D picture. like copies another project\'s viewport. A drawing whose scene '
          'is not made yet is refused unless unlinked: true. A viewport of the same drawing (and name) on the sheet is brought to the spec unless if_exists is new. '
          'Sandbox pages only.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'drawing': {'type': 'string', 'description': 'A floor plan or elevation: FloorPlan_001, "Ground Floor Plan", Elevation_002...'},
           'scene': {'type': 'string', 'description': 'A scene by id or name: a 3D view, or a plan\'s or elevation\'s own scene.'},
           'scale': {'type': 'integer', 'description': 'The scale\'s denominator: 100 is 1:100.'},
           'frame_mm': NA_FRAME,
           'pan_mm': {'type': 'object', 'description': 'Drawing mm at the window\'s centre: {x, y}.', 'properties': {'x': {'type': 'number'}, 'y': {'type': 'number'}}},
           'name': {'type': 'string', 'description': 'The viewport\'s title. Empty: the drawing\'s name.'},
           'like': {'type': 'string', 'description': 'A viewport to copy the style of: "64135__Washington/Sheet_001/Viewport_002".'},
           'styles': {'type': 'object', 'description': 'Render switches: baseImage, projectedLinework, profileLinework, glassOpaque, whitecard, hiddenLines, enhanceWhitecard, contextLayer, depthFog, vegetation.'},
           'composite_weights': {'type': 'object', 'description': 'Such as {baseImage: 1.5, profileLinework: 1}.'},
           'model_layers': {'type': 'object', 'description': 'Categories to hide in this viewport only: {"ValeVision__LandscapeEnvironment": false}.'},
           'image_zoom': {'type': 'number', 'description': 'A 3D picture\'s zoom (1 is the whole scene in the frame).'},
           'image_offset_mm': {'type': 'object', 'description': 'A 3D picture\'s offset in paper mm: {x, y}.', 'properties': {'x': {'type': 'number'}, 'y': {'type': 'number'}}},
           'rotation_deg': {'type': 'number', 'description': 'Turns the whole viewport clockwise about the middle of its frame: 90 is a quarter turn, 0 puts it level again.'},
           'show_scale_label': {'type': 'boolean'}, 'show_frame': {'type': 'boolean'}, 'locked': {'type': 'boolean'},
           'unlinked': {'type': 'boolean', 'description': 'Allow a placeholder for a drawing with no scene yet: it draws once the drawing is linked.'},
           'centre': {'type': 'boolean', 'description': 'Centre the frame on the drawing. Default true for a new 2D viewport without pan_mm.'},
           'if_exists': {'type': 'string', 'enum': ['reuse', 'new']},
           'project': NA_PROJECT_ARG},
          required=['sheet'], destructive=True)
def Na__Tool__ViewportAdd(arguments):
    if not arguments.get('drawing') and not arguments.get('scene'):
        raise Na__ToolError('Say what the viewport shows.', 'Give drawing (a floor plan or elevation) or scene.')
    spec = {'sheet': arguments['sheet'], 'ifExists': arguments.get('if_exists') or 'reuse'}
    for key, target in (('drawing', 'drawing'), ('scene', 'scene'), ('scale', 'scale'), ('name', 'name'), ('styles', 'styles'), ('composite_weights', 'compositeWeights'),
                        ('model_layers', 'modelLayers'), ('show_scale_label', 'showScaleLabel'), ('show_frame', 'showFrame'), ('locked', 'locked'),
                        ('unlinked', 'unlinked'), ('centre', 'centre'), ('image_zoom', 'imageZoom'), ('rotation_deg', 'rotationDeg')):
        if arguments.get(key) is not None:
            spec[target] = arguments[key]
    if arguments.get('frame_mm'):
        spec['frameMm'] = Na__Draw__Frame(arguments['frame_mm'])
    if arguments.get('pan_mm'):
        spec['panMm'] = {'X': float(arguments['pan_mm']['x']), 'Y': float(arguments['pan_mm']['y'])}
    if arguments.get('image_offset_mm'):
        spec['imageOffsetMm'] = {'X': float(arguments['image_offset_mm']['x']), 'Y': float(arguments['image_offset_mm']['y'])}
    style_from = None
    if arguments.get('like'):
        folder, sheet, viewport = Na__Draw__Like(arguments['like'])
        if not viewport:
            raise Na__ToolError('%s %s has no viewport to copy.' % (folder.name, sheet.get('Sheet__Id')))
        spec['style'] = Na__Draw__ViewportStyle(viewport)
        style_from = '%s %s %s %s' % (folder.name, sheet.get('Sheet__Id'), viewport.get('Viewport__Id'), viewport.get('Viewport__Name') or '')
    answer = Na__Draw__Call('viewportAdd', spec, arguments.get('project'))
    if style_from:
        answer['styleFrom'] = style_from.strip()
    return Na__Result__Data(answer)


@Na__Tool('vv3d_sheet_markup', 'Put text, leaders, dimensions and vectors on a sheet',
          'Writes sheet markup in paper mm (from the sheet\'s top left, y down) as the editor\'s own tools write it, then saves. Each item has a kind: '
          'text {at, text, size_mm, align, font_weight, colour, rotation_deg}; leader {tip, anchor, text, text_size_mm, type (text or bubble), line_pt, '
          'line_colour, text_colour, endpoint_filled}; dimension {start, end, viewport (attaches it: measured at that viewport\'s scale), offset_mm, '
          'orientation (aligned, horizontal, vertical), override_text, units_suffix (what follows the figure: the app\'s own is " mm"), terminator (tick, arrow, dot), '
          'text_size_mm, round_up}; shape {points, closed, holes, stroke_pt, stroke_colour, '
          'fill_colour, fill_opacity, stroked, dash, gradient {Gradient__StartColour, Gradient__StartOpacity, Gradient__EndColour, Gradient__EndOpacity, '
          'Gradient__BlendPct, Gradient__AngleDeg} as the Gradient tool writes it (an elevation\'s fade: vv3d_elevation_finish makes the whole finish)}; circle {centre, radius_mm, stroke_pt, stroke_colour, fill_colour} as the Circle tool draws one; mask '
          '{rect_mm {x, y, width, height}, centre, radius_mm}: a paper-coloured frame with a round hole, which hides what lies under it outside the circle '
          '(a round detail over a 3D viewport). Unset values take the editor\'s setup defaults. clear: true removes every text, leader, dimension and vector on '
          'the sheet first, so a re-run replaces. Sandbox pages only.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'items': {'type': 'array', 'items': {'type': 'object', 'properties': {
               'kind': {'type': 'string', 'enum': ['text', 'leader', 'dimension', 'shape', 'circle', 'mask']}, 'label': {'type': 'string'},
               'at': NA_XY, 'tip': NA_XY, 'anchor': NA_XY, 'start': NA_XY, 'end': NA_XY, 'centre': NA_XY,
               'text': {'type': 'string'}, 'size_mm': {'type': 'number'}, 'text_size_mm': {'type': 'number'}, 'align': {'type': 'string'},
               'viewport': {'type': 'string'}, 'radius_mm': {'type': 'number'}, 'points': {'type': 'array'}, 'rect_mm': {'type': 'object'},
               'gradient': {'type': 'object', 'description': 'Shape__Gradient: its Gradient__ keys as the record holds them.'}}},
               'description': 'The items, in the order they are written.'},
           'clear': {'type': 'boolean'},
           'project': NA_PROJECT_ARG},
          required=['sheet', 'items'], destructive=True)
def Na__Tool__SheetMarkup(arguments):
    items = [Na__Draw__Camel(item) for item in arguments['items']]
    for index, item in enumerate(items):
        if item.get('kind') not in ('text', 'leader', 'dimension', 'shape', 'circle', 'mask'):
            raise Na__ToolError('Item %d: kind is text, leader, dimension, shape, circle or mask.' % (index + 1))
    return Na__Result__Data(Na__Draw__Call('markupAdd', {'sheet': arguments['sheet'], 'items': items, 'clear': arguments.get('clear') is True}, arguments.get('project')))

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Plans and Elevations
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_plan_create', 'Make floor plans with their scenes',
          'Makes each floor plan as the Dev menu\'s Add Plan does (the record, then its scene framed from the loaded model) and saves the drawings block. A plan of '
          'that name already there keeps its record: a datum, cut or view depth given is set, a missing scene is made, and a changed one is re-framed. Datum is the '
          'floor level in model mm (three.js Y; GFFL 0); the cut is that far above it (the app\'s default 1200). A new plan\'s scene is Layout editor only (kept for '
          'sheets, out of the carousel) unless layout_only is false. Needs the model loaded. Sandbox pages only.',
          {'plans': {'type': 'array', 'items': {'type': 'object', 'properties': {'id': {'type': 'string'}, 'name': {'type': 'string'}, 'floor_datum_mm': {'type': 'number'},
                                                                                'cut_offset_mm': {'type': 'number'}, 'view_depth_mm': {'type': 'number'},
                                                                                'layout_only': {'type': 'boolean'}}}},
           'project': NA_PROJECT_ARG},
          required=['plans'], destructive=True)
def Na__Tool__PlanCreate(arguments):
    plans = []
    for row in arguments['plans']:
        if not row.get('name') and not row.get('id'):
            raise Na__ToolError('Each plan needs a name (or the id of one already there).')
        plans.append({key: row[source] for key, source in (('id', 'id'), ('name', 'name'), ('floorDatumMm', 'floor_datum_mm'), ('cutOffsetMm', 'cut_offset_mm'),
                                                            ('viewDepthMm', 'view_depth_mm'), ('layoutOnly', 'layout_only')) if row.get(source) is not None})
    return Na__Result__Data(Na__Draw__Call('planCreate', {'plans': plans}, arguments.get('project')))


@Na__Tool('vv3d_elevation_create', 'Make elevations or sections with their scenes',
          'Makes elevations as the Dev menu does (centred on the building, or on plane_origin_mm, each with its scene framed from the loaded model) and saves the '
          'drawings block. Azimuth 0 stands to the model\'s north (-Z in three.js, SketchUp\'s +Y) looking back at the building, 90 to +X, 180 to +Z. mode '
          'section makes a section: the plane cuts at plane_origin_mm and keeps what lies beyond it. ground_cut makes a new elevation cut the ground at its plane '
          '(white, with a ground line) and plane_in_front puts that plane clearance_mm in front of the building (vv3d_elevation_edit changes one already there). '
          'An elevation of that name already there is kept (its scene made if missing). A new one\'s scene is Layout editor only unless layout_only is false. '
          'Needs the model loaded. Sandbox pages only.',
          {'elevations': {'type': 'array', 'items': {'type': 'object', 'properties': {
               'azimuth_deg': {'type': 'number'}, 'name': {'type': 'string'}, 'view_depth_mm': {'type': 'number'},
               'mode': {'type': 'string', 'enum': ['elevation', 'section']},
               'plane_origin_mm': {'type': 'object', 'description': '{x, z}: three.js mm on the plan.', 'properties': {'x': {'type': 'number'}, 'z': {'type': 'number'}}},
               'ground_cut': {'type': 'boolean'}, 'plane_in_front': {'type': 'boolean'}, 'clearance_mm': {'type': 'number'},
               'layout_only': {'type': 'boolean'}}}},
           'project': NA_PROJECT_ARG},
          required=['elevations'], destructive=True)
def Na__Tool__ElevationCreate(arguments):
    rows = []
    for row in arguments['elevations']:
        if not isinstance(row.get('azimuth_deg'), (int, float)):
            raise Na__ToolError('Each elevation needs azimuth_deg.', '0 looks from the model\'s north (-Z), 90 from +X, 180 from +Z.')
        out = {key: row[source] for key, source in (('azimuthDeg', 'azimuth_deg'), ('name', 'name'), ('viewDepthMm', 'view_depth_mm'), ('mode', 'mode'),
                                                    ('groundCut', 'ground_cut'), ('planeInFront', 'plane_in_front'), ('clearanceMm', 'clearance_mm'),
                                                    ('layoutOnly', 'layout_only')) if row.get(source) is not None}
        if row.get('plane_origin_mm'):
            out['planeOriginMm'] = {'x': float(row['plane_origin_mm']['x']), 'z': float(row['plane_origin_mm']['z'])}
        rows.append(out)
    return Na__Result__Data(Na__Draw__Call('elevationCreate', {'elevations': rows}, arguments.get('project')))


@Na__Tool('vv3d_sheet_edit', 'Change the leaders, dimensions, texts, viewports and fields already on a sheet',
          'Changes what is on a sheet by id, through the sheet model\'s own Update calls, then saves once. leaders [{id, tip, anchor, fill_colour (null takes the '
          'coloured backing off), text, text_size_mm, line_pt, line_style...}]; dimensions [{id, start, end, offset_mm, start_extension_mm, end_extension_mm, '
          'override_text...}]; texts [{id, at, text, size_mm, align...}]; viewports [{id, pan_mm {x, y}, frame_mm, image_zoom, image_offset_mm, styles}]; fields '
          '{Status: "FOR APPROVAL", Revision: "A", ...}; delete [ids]; order [{id, to: back, front, backward, forward}] within its layer. Points are paper mm from '
          'the sheet\'s top left, y down. vv3d_drawings lists the ids. Sandbox pages only.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'leaders': {'type': 'array', 'items': {'type': 'object'}}, 'dimensions': {'type': 'array', 'items': {'type': 'object'}},
           'texts': {'type': 'array', 'items': {'type': 'object'}}, 'viewports': {'type': 'array', 'items': {'type': 'object'}},
           'fields': {'type': 'object'}, 'delete': {'type': 'array', 'items': {'type': 'string'}},
           'order': {'type': 'array', 'items': {'type': 'object', 'properties': {'id': {'type': 'string'}, 'to': {'type': 'string', 'enum': ['back', 'front', 'backward', 'forward']}}}},
           'project': NA_PROJECT_ARG},
          required=['sheet'], destructive=True)
def Na__Tool__SheetEdit(arguments):
    spec = {'sheet': arguments['sheet']}
    for key in ('leaders', 'dimensions', 'texts', 'viewports'):
        if arguments.get(key):
            spec[key] = [Na__Draw__Camel(row) for row in arguments[key]]
    for key in ('fields', 'delete', 'order'):
        if arguments.get(key):
            spec[key] = arguments[key]
    if len(spec) == 1:
        raise Na__ToolError('Nothing to change.', 'Give leaders, dimensions, texts, viewports, fields, delete or order.')
    return Na__Result__Data(Na__Draw__Call('sheetEdit', spec, arguments.get('project')))


@Na__Tool('vv3d_cut_fills', 'Find the cut walls a plan viewport leaves unfilled, and fill them',
          'Measures a floor plan viewport\'s cut: every visible mesh in the categories cut at the plan\'s height (its own oriented segments, the non-zero rule) '
          'against the Cross Sections engine\'s fill, and lists each gap (paper box, area). The engine can walk a whole wall network as one self-crossing loop and '
          'read it as a hole, leaving those walls unfilled. draw: true makes each gap a filled vector with no stroke (fill_colour, default #A0A0A0), inset_mm '
          '(paper, default 0.15) inside the cut faces so the drawn lines stay, sent to the back of its layer (under masks and dashed lines), one save; replace '
          'takes earlier fills away first. all: true fills every cut wall, not only the gaps, so the plan reads in one grey. map: true lays a picture over the page (grey filled, red gaps, green filled but not cut) for vv3d_screenshot '
          'selector #naVvMcpCutFillMap; map false takes it away. exclude (default Glass|DoorPanel) leaves panes and door leaves unfilled. Sandbox pages only.',
          {'sheet': {'type': 'string'}, 'viewport': {'type': 'string', 'description': 'A plan viewport: its id or its drawing.'},
           'draw': {'type': 'boolean'}, 'fill_colour': {'type': 'string'}, 'inset_mm': {'type': 'number'}, 'cell_mm': {'type': 'number', 'description': 'Model mm per cell. Default 5.'},
           'min_area_mm2': {'type': 'number', 'description': 'Paper mm2: smaller gaps are left. Default 1.'},
           'categories': {'type': 'string', 'description': 'Regex over the model categories that count as cut. Default MainBuildingModel.'},
           'exclude': {'type': 'string'}, 'replace': {'type': 'array', 'items': {'type': 'string'}}, 'map': {'type': 'boolean'}, 'all': {'type': 'boolean'},
           'project': NA_PROJECT_ARG},
          required=['sheet', 'viewport'], destructive=True)
def Na__Tool__CutFills(arguments):
    spec = {'sheet': arguments['sheet'], 'viewport': arguments['viewport']}
    for key, target in (('draw', 'draw'), ('fill_colour', 'fillColour'), ('inset_mm', 'insetMm'), ('cell_mm', 'cellMm'), ('min_area_mm2', 'minAreaMm2'),
                        ('categories', 'categories'), ('exclude', 'exclude'), ('replace', 'replace'), ('map', 'map'), ('all', 'all')):
        if arguments.get(key) is not None:
            spec[target] = arguments[key]
    return Na__Result__Data(Na__Draw__Call('cutFills', spec, arguments.get('project')))


@Na__Tool('vv3d_elevation_edit', 'Change an elevation: its type, its ground cut and its plane',
          'Changes an elevation or section already there, through the record\'s own setters, and saves the drawings block. ground_cut: true makes an elevation '
          'cut at its plane (Elevation__FrontCut): the ground in front is taken away and its cut drawn white with a ground line, and it stays an elevation. '
          'plane: "front_of_building" moves the plane along the view to clear the building\'s front-most point by clearance_mm (the app\'s own sum, the Dev '
          'menu\'s In front of building; default 300), or {x, z} puts it through that point. mode elevation or section. Adam, 26-Nov-2026: "add cuts slightly '
          'forward of the building on each elevation". Needs the model loaded. Sandbox pages only.',
          {'elevation': {'type': 'string', 'description': 'Its id (Elevation_001) or name.'},
           'mode': {'type': 'string', 'enum': ['elevation', 'section']}, 'ground_cut': {'type': 'boolean'},
           'plane': {'description': '"front_of_building", or {x, z} in three.js mm.'}, 'clearance_mm': {'type': 'number'},
           'project': NA_PROJECT_ARG},
          required=['elevation'], destructive=True)
def Na__Tool__ElevationEdit(arguments):
    spec = {'elevation': arguments['elevation']}
    for key, target in (('mode', 'mode'), ('ground_cut', 'groundCut'), ('clearance_mm', 'clearanceMm')):
        if arguments.get(key) is not None:
            spec[target] = arguments[key]
    plane = arguments.get('plane')
    if plane is not None:
        if plane == 'front_of_building':
            spec['plane'] = plane
        elif isinstance(plane, dict) and isinstance(plane.get('x'), (int, float)) and isinstance(plane.get('z'), (int, float)):
            spec['plane'] = {'x': float(plane['x']), 'z': float(plane['z'])}
        else:
            raise Na__ToolError('plane is "front_of_building" or {x, z} in mm.')
    if len(spec) == 1:
        raise Na__ToolError('Nothing to change.', 'Give mode, ground_cut or plane.')
    return Na__Result__Data(Na__Draw__Call('elevationEdit', spec, arguments.get('project')))


NA_FINISH_FADES = ('auto', 'left', 'right', 'both', 'none')


@Na__Tool('vv3d_elevation_finish', 'Give an elevation on a sheet its ground and fades (the house standard)',
          'Draws Adam\'s elevation finish (skill note 15d) over an elevation or section viewport, read off its own picture: a white whiteout with no stroke from the '
          'ground down past the frame bottom, a 1 pt #333333 ground line on its top edge (each 1 mm column\'s lowest dark pixel, strays dropped, simplified), '
          'and a white gradient fade (opacity 0 to 1, blend 30, angle 180 left, 0 right, fade_width_mm wide, default 34.4) at each end the frame cuts the '
          'building off, in that order on the Vectors layer, the fades last, then one save. fades auto keeps the ends an earlier finish faded, else fades where '
          'the picture runs into the frame\'s side above the ground; left, right, both or none say. replace (default true) first takes away this viewport\'s '
          'earlier whiteouts, ground lines and fades, hand-drawn ones included, by their look. dry_run measures and says what it would draw and take away, '
          'writing nothing. Adam, 27-Nov-2026: "Its critical this is the standard accross all of my elevastions drawing draftsmen skills". Sandbox pages only.',
          {'sheet': {'type': 'string', 'description': 'The sheet: its id (Sheet_001), name or drawing number.'},
           'viewport': {'type': 'string', 'description': 'An elevation or section viewport: its id or its drawing.'},
           'fades': {'type': 'string', 'enum': list(NA_FINISH_FADES)},
           'fade_width_mm': {'type': 'number', 'description': 'Paper mm. Default 34.4, as Adam drew them on 64481 SK001.'},
           'replace': {'type': 'boolean'}, 'dry_run': {'type': 'boolean'},
           'darkness': {'type': 'number', 'description': 'A pixel darker than this (20 to 250, the mean of R, G, B) is ink. Default 120.'},
           'project': NA_PROJECT_ARG},
          required=['sheet', 'viewport'], destructive=True)
def Na__Tool__ElevationFinish(arguments):
    fades = arguments.get('fades', 'auto')
    if fades not in NA_FINISH_FADES:
        raise Na__ToolError('fades is auto, left, right, both or none.')
    width = arguments.get('fade_width_mm')
    if width is not None and (not isinstance(width, (int, float)) or not 5 <= width <= 120):
        raise Na__ToolError('fade_width_mm is paper mm, 5 to 120.', 'Adam\'s on 64481 SK001 are 34.4.')
    darkness = arguments.get('darkness')
    if darkness is not None and (not isinstance(darkness, (int, float)) or not 20 <= darkness <= 250):
        raise Na__ToolError('darkness is 20 to 250 (the default 120 reads the drawing\'s lines and leaves its grey fills).')
    spec = {'sheet': arguments['sheet'], 'viewport': arguments['viewport'], 'fades': fades}
    for key, target in (('fade_width_mm', 'fadeWidthMm'), ('replace', 'replace'), ('dry_run', 'dryRun'), ('darkness', 'darkness')):
        if arguments.get(key) is not None:
            spec[target] = arguments[key]
    return Na__Result__Data(Na__Draw__Call('elevationFinish', spec, arguments.get('project')))

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
