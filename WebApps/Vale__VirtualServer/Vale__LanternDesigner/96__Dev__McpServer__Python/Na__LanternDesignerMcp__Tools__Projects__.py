# =============================================================================
# VALE LANTERN DESIGNER MCP - TOOLS - PROJECTS AND LANTERN CONFIGURATION
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Tools__Projects__.py
# PURPOSE    : Status, catalog, project listing, reading, creating, and
#              configuring Lantern Designer projects in sandbox or real
#              Master Library storage.
# CREATED    : 25-Nov-2026
#
# =============================================================================

import json
from pathlib import Path

import Na__LanternDesignerMcp__Server__Core__ as Na__Core


# -----------------------------------------------------------------------------
# REGION | Status and Option Catalog
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_status',
    title='Lantern Designer Status',
    description='Report Lantern Designer version, app path, Node availability, library counts, and SketchUp bridge availability.',
    properties={},
    required=[],
    read_only=True,
)
def Na__Tool__Status(_args):
    real_folders = Na__Core.Na__Library__Folders(Na__Core.NA_LIBRARY_DIR)
    design_count = sum(1 for folder in real_folders.values() if Na__Core.Na__Design__Path(folder).is_file())
    su_bridge = Na__Core.Na__SketchUpBridge__Path()
    return Na__Core.Na__Result__Data({
        'appVersion': Na__Core.Na__App__Version(),
        'appDir': str(Na__Core.NA_APP_DIR),
        'libraryDir': str(Na__Core.NA_LIBRARY_DIR),
        'libraryProjects': len(real_folders),
        'lanternDesigns': design_count,
        'nodeAvailable': bool(Na__Core.Na__Node__Binary()),
        'sketchUpBridgeAvailable': su_bridge is not None,
        'sketchUpBridgePath': str(su_bridge) if su_bridge else None,
        'defaultTestPort': Na__Core.NA_DEFAULT_TEST_PORT,
        'forbiddenPorts': sorted(Na__Core.NA_FORBIDDEN_PORTS.keys()),
    })


@Na__Core.Na__Tool(
    name='vgh_lantern_catalog',
    title='Lantern Designer Option Catalog',
    description='Return the live Lantern Designer config options: roof forms, exterior finishes, joinery paints, glazing specs, cornices, glaze bar trims, size bases, set-out modes, and validation bounds.',
    properties={},
    required=[],
    read_only=True,
)
def Na__Tool__Catalog(_args):
    reply = Na__Core.Na__Node__Run({'action': 'catalog'})
    reply.pop('ok', None)
    return Na__Core.Na__Result__Data(reply)


@Na__Core.Na__Tool(
    name='vgh_lantern_reload_tools',
    title='Reload MCP Tool Modules',
    description='Reload every Na__LanternDesignerMcp__Tools__*.py file without restarting the MCP server.',
    properties={},
    required=[],
    read_only=False,
)
def Na__Tool__Reload(_args):
    return Na__Core.Na__Result__Data(Na__Core.Na__Tools__Reload())

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Project Listing and Inspection
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_project_list',
    title='List Lantern Projects',
    description='List projects in the sandbox or real Master Library, showing which have a Lantern Designer design and a brief summary of their lanterns.',
    properties={
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Which library to read (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'query': {'type': 'string', 'description': 'Optional substring filter matched against project id or project name.'},
        'designs_only': {'type': 'boolean', 'description': 'When true (default), list only projects that already have a Lantern design file.'},
        'limit': {'type': 'integer', 'description': 'Maximum entries to return (default: 40).'},
    },
    required=[],
    read_only=True,
)
def Na__Tool__ProjectList(args):
    target, lib_root = Na__Core.Na__Target__Resolve(args)
    query = str(args.get('query') or '').strip().lower()
    designs_only = args.get('designs_only', True) is not False
    limit = max(1, min(200, int(args.get('limit') or 40)))

    folders = Na__Core.Na__Library__Folders(lib_root)
    rows = []
    for project_id, folder in sorted(folders.items(), key=lambda kv: (kv[1].parent.name, kv[0]), reverse=True):
        design_path = Na__Core.Na__Design__Path(folder)
        has_design = design_path.is_file()
        if designs_only and not has_design:
            continue
        rec_path = folder / ('ProjectData__%s__.json' % project_id)
        try:
            rec = json.loads(rec_path.read_text(encoding='utf-8')) if rec_path.is_file() else {}
        except (OSError, ValueError):
            rec = {}
        display_name = rec.get('projectNameAlias') or rec.get('projectName') or project_id
        haystack = (project_id + ' ' + str(display_name)).lower()
        if query and query not in haystack:
            continue
        if has_design:
            try:
                design = json.loads(design_path.read_text(encoding='utf-8'))
                row = Na__Core.Na__Design__Summary(project_id, folder, design)
                row['hasDesign'] = True
            except (OSError, ValueError) as err:
                row = {'libraryId': project_id, 'hasDesign': True, 'error': str(err)}
        else:
            row = {
                'libraryId': project_id,
                'year': folder.parent.name.replace('ValeProjects__', ''),
                'projectCode': str(rec.get('projectCode') or project_id.split('__')[0]),
                'projectName': display_name,
                'projectType': rec.get('ProjectType') or '',
                'hasDesign': False,
            }
        rows.append(row)
        if len(rows) >= limit:
            break

    return Na__Core.Na__Result__Data({
        'target': target,
        'libraryDir': str(lib_root),
        'count': len(rows),
        'projects': rows,
    })


@Na__Core.Na__Tool(
    name='vgh_lantern_project_get',
    title='Get Lantern Project',
    description='Read a Lantern Designer project file (metadata, _rev, and lantern configurations). Projected 2D linework caches are omitted unless include_linework is true.',
    properties={
        'project': {'type': 'string', 'description': 'Library project id (e.g. 64481__Telfer-Smith) or unambiguous partial match.'},
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Which library to read (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'include_linework': {'type': 'boolean', 'description': 'Include large cached projected 2D linework arrays (default: false).'},
    },
    required=['project'],
    read_only=True,
)
def Na__Tool__ProjectGet(args):
    target, lib_root = Na__Core.Na__Target__Resolve(args)
    folder = Na__Core.Na__Project__FindIn(lib_root, args['project'])
    design_path = Na__Core.Na__Design__Path(folder)
    if not design_path.is_file():
        raise Na__Core.Na__ToolError(
            '%s exists in %s, but has no Lantern design yet.' % (folder.name, target),
            'Call vgh_lantern_project_create with project_id=%r to start its Lantern design.' % folder.name,
        )
    design = json.loads(design_path.read_text(encoding='utf-8'))
    if not args.get('include_linework'):
        cleaned = json.loads(json.dumps(design))
        for ltn in cleaned.get(Na__Core.NA_LANTERNS_KEY) or []:
            if isinstance(ltn, dict) and 'Lantern__ProjectedLinework__Data' in ltn:
                ltn['Lantern__ProjectedLinework__Data'] = {'_omitted': True}
        design = cleaned

    return Na__Core.Na__Result__Data({
        'target': target,
        'libraryId': folder.name,
        'designPath': str(design_path),
        'summary': Na__Core.Na__Design__Summary(folder.name, folder, design),
        'data': design,
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Project Creation and Lantern Configuration
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_project_create',
    title='Create Lantern Project',
    description='Create a new Lantern Designer design inside an existing Master Library project or create a brand new Master Library project folder first, seeded with one schema-normalised lantern.',
    properties={
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Where to create the project (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'confirm_real_data': {'type': 'boolean', 'description': 'Required (true) when target is "real".'},
        'project_id': {'type': 'string', 'description': 'Existing library project id (e.g. 64481__Telfer-Smith). Omit to create a new library project from code and name.'},
        'code': {'type': 'string', 'description': 'Job number when creating a new library project (e.g. "64481").'},
        'name': {'type': 'string', 'description': 'Library project name when creating a new library project (e.g. "Telfer-Smith").'},
        'project_name': {'type': 'string', 'description': 'Display project name inside Lantern Designer metadata (defaults to name or library record name).'},
        'document_name': {'type': 'string', 'description': 'Document title inside Lantern Designer metadata.'},
        'client_name': {'type': 'string', 'description': 'Client name stored in the design metadata (keep blank if not needed).'},
        'site_address': {'type': 'string', 'description': 'Site address stored in the design metadata.'},
        'lantern_title': {'type': 'string', 'description': 'Title for the seeded first lantern (e.g. "Orangery Roof Lantern").'},
        'year': {'type': 'string', 'description': 'Optional 4-digit year folder for new projects (defaults to current year).'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__ProjectCreate(args):
    target, lib_root = Na__Core.Na__Target__Resolve(args)
    Na__Core.Na__Require__RealDataConfirmed(args, target)

    created_folder = False
    if args.get('project_id'):
        folder = Na__Core.Na__Project__FindIn(lib_root, args['project_id'])
        project_id = folder.name
        rec_path = folder / ('ProjectData__%s__.json' % project_id)
        rec = json.loads(rec_path.read_text(encoding='utf-8')) if rec_path.is_file() else {}
        project_code = str(args.get('code') or rec.get('projectCode') or project_id.split('__')[0])
        display_name = str(args.get('project_name') or rec.get('projectNameAlias') or rec.get('projectName') or project_id)
    else:
        code = str(args.get('code') or '').strip()
        name = str(args.get('name') or '').strip()
        if not code or not name:
            raise Na__Core.Na__ToolError(
                'Provide either project_id (for an existing library project) or both code and name (to create a new one).',
                'Example: {"code": "64481", "name": "Telfer-Smith", "project_name": "Hollinwell Golf Club"}.',
            )
        project_id, folder, created_folder = Na__Core.Na__Project__CreateFolder(
            lib_root, target, code, name, year=args.get('year'),
        )
        project_code = code
        display_name = str(args.get('project_name') or name)

    built = Na__Core.Na__Node__Run({
        'action': 'create_project',
        'metadata': {
            'libraryId': project_id,
            'projectCode': project_code,
            'projectName': display_name,
            'documentName': str(args.get('document_name') or display_name),
            'clientName': str(args.get('client_name') or ''),
            'siteAddress': str(args.get('site_address') or ''),
            'documentStatus': 'Draft',
        },
        'lanternTitle': str(args.get('lantern_title') or 'Roof Lantern'),
    })
    design = built['projectData']
    design_path, write_res = Na__Core.Na__Design__Write(folder, design, is_create=True)
    design['_rev'] = write_res['rev']

    return Na__Core.Na__Result__Data({
        'target': target,
        'libraryId': project_id,
        'createdLibraryProject': created_folder,
        'designPath': str(design_path),
        'rev': write_res['rev'],
        'summary': Na__Core.Na__Design__Summary(project_id, folder, design),
    })


def Na__BuildLanternUpdates(args):
    """Map clean tool arguments onto the canonical VghLantern lantern schema blocks."""
    updates = {}

    def put(block, field, value):
        updates.setdefault(block, {})[field] = value

    # Identity
    if 'title' in args:
        put('Lantern__Identity__Config', 'Lantern__Identity__Config__Title', str(args['title']))
    if 'reference' in args:
        put('Lantern__Identity__Config', 'Lantern__Identity__Config__Reference', str(args['reference']))
    if 'quantity' in args:
        put('Lantern__Identity__Config', 'Lantern__Identity__Config__Quantity', int(args['quantity']))

    # Form
    if 'roof_form' in args:
        put('Lantern__Form__Config', 'Lantern__Form__Config__RoofForm', str(args['roof_form']))
    if 'plan_rotation_deg' in args:
        put('Lantern__Form__Config', 'Lantern__Form__Config__PlanRotationDeg', float(args['plan_rotation_deg']))

    # Dimensions & Plan Size Basis
    if 'size_basis' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__SizeBasis', str(args['size_basis']))
    if 'width_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__WidthMm', float(args['width_mm']))
    if 'depth_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__DepthMm', float(args['depth_mm']))
    if 'eaves_datum_width_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__EavesDatumWidthMm', float(args['eaves_datum_width_mm']))
    if 'eaves_datum_depth_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__EavesDatumDepthMm', float(args['eaves_datum_depth_mm']))
    if 'internal_upstand_width_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__InternalUpstandWidthMm', float(args['internal_upstand_width_mm']))
    if 'internal_upstand_depth_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__InternalUpstandDepthMm', float(args['internal_upstand_depth_mm']))
    if 'eaves_projection_mm' in args:
        put('Lantern__Dimensions__Config', 'Lantern__Dimensions__Config__EavesProjectionMm', float(args['eaves_projection_mm']))

    # Pitch
    if 'pitch_degrees' in args:
        put('Lantern__RoofPitch__Config', 'Lantern__RoofPitch__Config__PitchDegrees', float(args['pitch_degrees']))

    # Builders upstand and base frame
    if 'upstand_height_mm' in args:
        put('Lantern__BuildersUpstandAndBase__Config', 'Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm', float(args['upstand_height_mm']))
    if 'upstand_thickness_mm' in args:
        put('Lantern__BuildersUpstandAndBase__Config', 'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm', float(args['upstand_thickness_mm']))
    if 'frame_height_mm' in args:
        put('Lantern__BuildersUpstandAndBase__Config', 'Lantern__BuildersUpstandAndBase__Config__FrameHeightMm', float(args['frame_height_mm']))

    # Glaze bars
    if 'set_out_mode' in args:
        put('Lantern__GlazingBars__Config', 'Lantern__GlazingBars__Config__SetOutMode', str(args['set_out_mode']))
    if 'target_spacing_mm' in args:
        put('Lantern__GlazingBars__Config', 'Lantern__GlazingBars__Config__TargetSpacingMm', float(args['target_spacing_mm']))
    if 'trim_option_id' in args:
        put('Lantern__GlazingBars__Config', 'Lantern__GlazingBars__Config__TrimOptionId', str(args['trim_option_id']))
    if 'horizontal_transom_enabled' in args:
        put('Lantern__GlazingBars__Config', 'Lantern__GlazingBars__Config__HorizontalTransomEnabled', bool(args['horizontal_transom_enabled']))

    # Ridge and hips
    if 'ridge_type_key' in args:
        put('Lantern__RidgeAndHips__Config', 'Lantern__RidgeAndHips__Config__RidgeTypeKey', str(args['ridge_type_key']))
    if 'hip_type_key' in args:
        put('Lantern__RidgeAndHips__Config', 'Lantern__RidgeAndHips__Config__HipTypeKey', str(args['hip_type_key']))
    if 'ridge_depth_adjustment_mm' in args:
        put('Lantern__RidgeAndHips__Config', 'Lantern__RidgeAndHips__Config__RidgeDepthAdjustmentMm', float(args['ridge_depth_adjustment_mm']))
    if 'hip_depth_adjustment_mm' in args:
        put('Lantern__RidgeAndHips__Config', 'Lantern__RidgeAndHips__Config__HipDepthAdjustmentMm', float(args['hip_depth_adjustment_mm']))
    if 'ridge_capping_finish' in args:
        put('Lantern__RidgeAndHips__Config', 'Lantern__RidgeAndHips__Config__CappingFinish', str(args['ridge_capping_finish']))

    # Finials
    if 'finials_enabled' in args:
        put('Lantern__Finials__Config', 'Lantern__Finials__Config__Enabled', bool(args['finials_enabled']))
    if 'finial_component_id' in args:
        put('Lantern__Finials__Config', 'Lantern__Finials__Config__FinialComponentId', str(args['finial_component_id']))
    if 'finial_place_at_apex' in args:
        put('Lantern__Finials__Config', 'Lantern__Finials__Config__PlaceAtApex', bool(args['finial_place_at_apex']))

    # Interior joinery
    if 'cornice_option_id' in args:
        put('Lantern__InteriorJoinery__Config', 'Lantern__InteriorJoinery__Config__CorniceOptionId', str(args['cornice_option_id']))
    if 'cornice_height_offset_mm' in args:
        put('Lantern__InteriorJoinery__Config', 'Lantern__InteriorJoinery__Config__CorniceHeightOffsetMm', float(args['cornice_height_offset_mm']))
    if 'eaves_trim_enabled' in args:
        put('Lantern__InteriorJoinery__Config', 'Lantern__InteriorJoinery__Config__EavesTrimEnabled', bool(args['eaves_trim_enabled']))
    if 'cornice_packer_enabled' in args:
        put('Lantern__InteriorJoinery__Config', 'Lantern__InteriorJoinery__Config__CornicePackerEnabled', bool(args['cornice_packer_enabled']))

    # Finishes and glazing (macro writes sync consumers via JoineryFinishSync in Node)
    if 'frame_finish' in args:
        put('Lantern__FinishAndGlazing__Config', 'Lantern__FinishAndGlazing__Config__FrameFinish', str(args['frame_finish']))
    if 'cap_finish' in args:
        put('Lantern__GlazingBars__Config', 'Lantern__GlazingBars__Config__CapFinish', str(args['cap_finish']))
    if 'joinery_paint_finish' in args:
        put('Lantern__FinishAndGlazing__Config', 'Lantern__FinishAndGlazing__Config__JoineryPaintFinish', str(args['joinery_paint_finish']))
    if 'glazing_spec' in args:
        put('Lantern__FinishAndGlazing__Config', 'Lantern__FinishAndGlazing__Config__GlazingSpec', str(args['glazing_spec']))
    if 'glazing_tint' in args:
        put('Lantern__FinishAndGlazing__Config', 'Lantern__FinishAndGlazing__Config__GlazingTint', str(args['glazing_tint']))

    # Raw block overrides for advanced fields
    raw_blocks = args.get('raw_blocks')
    if isinstance(raw_blocks, dict):
        for block_key, fields in raw_blocks.items():
            if isinstance(fields, dict):
                for field_key, val in fields.items():
                    put(block_key, field_key, val)

    return updates


@Na__Core.Na__Tool(
    name='vgh_lantern_lantern_configure',
    title='Configure Lantern',
    description='Update an existing lantern in a project (or add a new one with add_new: true). Runs the real ProjectSchemaValidator, PlanSizeBasis sync, JoineryFinishSync, and SkeletonSolver, then saves atomically with _rev and revision history.',
    properties={
        'project': {'type': 'string', 'description': 'Library project id (e.g. 64481__Telfer-Smith).'},
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Which library to write (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'confirm_real_data': {'type': 'boolean', 'description': 'Required (true) when target is "real".'},
        'lantern_index': {'type': 'integer', 'description': 'Zero-based lantern index in the project schedule (default: 0).'},
        'add_new': {'type': 'boolean', 'description': 'Append a new seeded lantern and configure it (default: false).'},
        'title': {'type': 'string', 'description': 'Lantern title (e.g. "Orangery Roof Lantern").'},
        'reference': {'type': 'string', 'description': 'Lantern schedule reference (e.g. "RL01").'},
        'quantity': {'type': 'integer', 'description': 'Number of identical lanterns in the schedule (e.g. 3).'},
        'roof_form': {'type': 'string', 'enum': ['Hipped Ridge', 'Pyramid', 'Gable', 'Mono Pitch']},
        'plan_rotation_deg': {'type': 'number', 'description': 'Plan rotation angle in degrees (0, 90, 180, 270).'},
        'size_basis': {'type': 'string', 'enum': ['externalUpstand', 'eavesDatum', 'internalUpstand']},
        'width_mm': {'type': 'number', 'description': 'External builders upstand width (long axis, local +X) in mm.'},
        'depth_mm': {'type': 'number', 'description': 'External builders upstand depth (short axis, local +Y) in mm.'},
        'eaves_datum_width_mm': {'type': 'number', 'description': 'Eaves datum width (+X) in mm when size_basis is eavesDatum.'},
        'eaves_datum_depth_mm': {'type': 'number', 'description': 'Eaves datum depth (+Y) in mm when size_basis is eavesDatum.'},
        'internal_upstand_width_mm': {'type': 'number', 'description': 'Internal kerb width (+X) in mm when size_basis is internalUpstand.'},
        'internal_upstand_depth_mm': {'type': 'number', 'description': 'Internal kerb depth (+Y) in mm when size_basis is internalUpstand.'},
        'eaves_projection_mm': {'type': 'number', 'description': 'Eaves projection past builders upstand in mm.'},
        'pitch_degrees': {'type': 'number', 'description': 'Roof pitch in degrees (10 to 45).'},
        'upstand_height_mm': {'type': 'number', 'description': 'Builders upstand height in mm (100 to 400; standard 150).'},
        'upstand_thickness_mm': {'type': 'number', 'description': 'Builders upstand wall thickness in mm (90 to 150; standard 110).'},
        'frame_height_mm': {'type': 'number', 'description': 'Base frame height in mm (30 to 100; standard 75).'},
        'set_out_mode': {'type': 'string', 'enum': ['Mode01', 'Mode02']},
        'target_spacing_mm': {'type': 'number', 'description': 'Target glazing bar spacing in mm (200 to 900; standard 390 to 500).'},
        'trim_option_id': {'type': 'string', 'description': 'Glaze bar interior trim option id (e.g. "45_2031", "45_2032", "45_2033").'},
        'horizontal_transom_enabled': {'type': 'boolean'},
        'ridge_type_key': {'type': 'string', 'description': 'Ridge type key (e.g. "aluminiumCapped" or "leadedOnly").'},
        'hip_type_key': {'type': 'string', 'description': 'Hip type key (e.g. "hipBeam").'},
        'ridge_depth_adjustment_mm': {'type': 'number'},
        'hip_depth_adjustment_mm': {'type': 'number'},
        'ridge_capping_finish': {'type': 'string', 'description': 'Optional override for ridge capping finish (blank follows frame_finish).'},
        'finials_enabled': {'type': 'boolean'},
        'finial_component_id': {'type': 'string', 'description': 'Finial component id (e.g. "50_1001").'},
        'finial_place_at_apex': {'type': 'boolean'},
        'cornice_option_id': {'type': 'string', 'description': 'Interior cornice id (e.g. "49_1001" Wales cornice, or "" for none).'},
        'cornice_height_offset_mm': {'type': 'number'},
        'eaves_trim_enabled': {'type': 'boolean'},
        'cornice_packer_enabled': {'type': 'boolean'},
        'frame_finish': {'type': 'string', 'description': 'Exterior finish macro (e.g. "Anthracite Grey", "White Painted", "Lead"). Syncs cap_finish unless cap_finish is also passed.'},
        'cap_finish': {'type': 'string', 'description': 'Optional explicit glaze bar cap finish override.'},
        'joinery_paint_finish': {'type': 'string', 'description': 'Interior joinery paint macro (e.g. "Farrow and Ball Ammonite", "Neutral White"). Syncs trim, cornice, and eaves trim.'},
        'glazing_spec': {'type': 'string', 'description': 'Glazing specification from vgh_lantern_catalog.'},
        'glazing_tint': {'type': 'string', 'description': 'Glazing tint from vgh_lantern_catalog.'},
        'raw_blocks': {'type': 'object', 'description': 'Optional raw {BlockKey: {FieldKey: Value}} overrides.'},
    },
    required=['project'],
    read_only=False,
)
def Na__Tool__LanternConfigure(args):
    target, lib_root = Na__Core.Na__Target__Resolve(args)
    Na__Core.Na__Require__RealDataConfirmed(args, target)

    folder = Na__Core.Na__Project__FindIn(lib_root, args['project'])
    design_path = Na__Core.Na__Design__Path(folder)
    if not design_path.is_file():
        raise Na__Core.Na__ToolError(
            '%s has no Lantern design yet.' % folder.name,
            'Call vgh_lantern_project_create first.',
        )

    current = json.loads(design_path.read_text(encoding='utf-8'))
    expected_rev = int(current.get('_rev', 0) or 0)
    updates = Na__BuildLanternUpdates(args)

    add_new = args.get('add_new') is True
    lantern_index = int(args.get('lantern_index') or 0)

    patch = {
        'index': lantern_index,
        'addNew': add_new,
        'updates': updates,
    }
    if 'frame_finish' in args and 'cap_finish' not in args:
        patch['syncExteriorFinish'] = str(args['frame_finish'])
    if 'joinery_paint_finish' in args:
        patch['syncJoineryFinish'] = str(args['joinery_paint_finish'])

    norm = Na__Core.Na__Node__Run({
        'action': 'normalise_project',
        'projectData': current,
        'patchLantern': patch,
    })
    updated = norm['projectData']
    if add_new:
        lantern_index = len(updated.get(Na__Core.NA_LANTERNS_KEY) or []) - 1

    saved_path, write_res = Na__Core.Na__Design__Write(folder, updated, is_create=False, expected_rev=expected_rev)
    updated['_rev'] = write_res['rev']

    solved = Na__Core.Na__Node__Run({
        'action': 'solve',
        'projectData': updated,
        'lanternIndex': lantern_index,
    })

    return Na__Core.Na__Result__Data({
        'target': target,
        'libraryId': folder.name,
        'designPath': str(saved_path),
        'rev': write_res['rev'],
        'lanternIndex': lantern_index,
        'schemaNotes': norm.get('notes') or [],
        'solve': solved['summary'],
    })

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
