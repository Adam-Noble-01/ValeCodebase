# =============================================================================
# VALEVISION 3D MCP - TOOLS - A PROJECT'S PLANTS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__Vegetation__.py
# PURPOSE    : Read a project's planting as the app will draw it, and change it: the
#              library, palettes, paths, transparency, and the one record key they live in
# CREATED    : 04-Nov-2026
#
# DESCRIPTION:
# - WHAT A PATH DRAWS IS WORKED OUT BY THE APP'S OWN MODULES, in Node, not by a copy of its
#   sums (Na__ValeVisionMcp__VegetationSums__.mjs). A path saves rules and a seed, never its
#   plants, so that is the only way to say what it will look like without opening the page.
# - THE KEY IS WRITTEN WHOLE AND LAID OVER THE APP'S DEFAULTS FIRST, as Na__VegData__Normalise
#   does when the page reads it: every parameter present (Adam: "save all parameters"), and a
#   key this version does not know is kept.
# - A PATH'S PLANT SCALE MOVES ITS SPACING BY THE SAME RATIO, as Na__VegPath__SetPlantScale
#   does for the slider, unless spacing_mm is given too. Half size is the same bed, smaller.
# - EVERY ASSET A PALETTE NAMES IS PINNED, a plain copy of the library's file, as
#   Na__VegLib__PinAsset (plan, D14): a project keeps drawing what it was drawn with.
# - A CHANGE TO REAL DATA ASKS FOR confirm_real_data, and first asks the server whether its copy
#   is newer than this PC's: newer wins on a push, so a stale edit would overwrite someone's work.
#
# FRAMES:
# - Integer mm in three.js axes, Y up, as saved.
#
# =============================================================================

import copy
import json
import subprocess

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
from Na__ValeVisionMcp__Tools__Project__ import NA_TARGET_SCHEMA

NA_KEY = 'Vegetation__SceneData'
NA_SUMS_FILE = Na__Core.NA_HERE / 'Na__ValeVisionMcp__VegetationSums__.mjs'
NA_PATH_ADVANCED = {
    'rotation_variation_deg': 'Vegetation__PathAdvanced__RotationVariationDeg',
    'scale_variation_percent': 'Vegetation__PathAdvanced__ScaleVariationPercent',
    'height_variation_percent': 'Vegetation__PathAdvanced__HeightVariationPercent',
    'spacing_variation_percent': 'Vegetation__PathAdvanced__SpacingVariationPercent',
    'side_offset_mm': 'Vegetation__PathAdvanced__SideOffsetMm',
    'depth_across_mm': 'Vegetation__PathAdvanced__DepthAcrossMm',
    'height_fit_mm': 'Vegetation__PathAdvanced__HeightFitMm',
    'align_to_path': 'Vegetation__PathAdvanced__AlignToPath',
    'fit_last_plant': 'Vegetation__PathAdvanced__FitLastPlant'
}
NA_PATH_SCHEMA_ADVANCED = {
    'rotation_variation_deg': {'type': 'number'},
    'scale_variation_percent': {'type': 'number'},
    'height_variation_percent': {'type': 'number'},
    'spacing_variation_percent': {'type': 'number'},
    'side_offset_mm': {'type': 'number'},
    'depth_across_mm': {'type': 'number', 'description': 'Fit plants to a bed this deep. 0 is off.'},
    'height_fit_mm': {'type': 'number', 'description': 'Fit plants to this height. 0 is off.'},
    'align_to_path': {'type': 'boolean'},
    'fit_last_plant': {'type': 'boolean'}
}


NA_BRUSH_SCHEMA = {
    'palette_uid': {'type': 'string', 'description': 'Palette uid for the Brush Tool.'},
    'plant_scale': {'type': 'number', 'description': 'Whole-plant scale (0.10 to 3.00). Density and min_spacing_mm scale by the same ratio unless also given.'},
    'radius_mm': {'type': 'number', 'description': 'Brush radius in mm (200 to 4000; diameter is 2 x radius).'},
    'falloff_percent': {'type': 'number', 'minimum': 0, 'maximum': 100, 'description': 'Radial falloff 0..100: 0 is hard uniform disc, 35 is soft, 100 tapers smoothly from centre to edge.'},
    'density_per_square_m': {'type': 'number', 'minimum': 0.1, 'maximum': 20, 'description': 'Plants per square metre inside the full-density core.'},
    'min_spacing_mm': {'type': 'number', 'minimum': 100, 'maximum': 3000, 'description': 'Minimum distance between plants in mm.'},
    'rotation_variation_deg': {'type': 'number', 'minimum': 0, 'maximum': 180},
    'scale_variation_percent': {'type': 'number', 'minimum': 0, 'maximum': 40},
    'max_slope_deg': {'type': 'number', 'minimum': 0, 'maximum': 80},
    'same_height_only': {'type': 'boolean'},
    'same_height_mm': {'type': 'number', 'minimum': 0}
}

NA_MARK_SCHEMA = {
    'type': 'array',
    'items': {'type': 'number'},
    'minItems': 4,
    'maxItems': 4,
    'description': '[xMm, yMm, zMm, signedRadiusMm]: positive paints area, negative carves an erase cutout.'
}

NA_PATCH_EDIT_SCHEMA = {
    'uid': {'type': 'string', 'description': 'Painted patch uid, such as S0001.'},
    'all': {'type': 'boolean', 'description': 'Apply this rule change to every saved painted patch.'},
    'name': {'type': 'string'},
    'palette_uid': {'type': 'string'},
    'plant_scale': {'type': 'number', 'description': 'Whole-plant scale (0.10 to 3.00). Density and min_spacing_mm follow unless also given.'},
    'density_per_square_m': {'type': 'number', 'minimum': 0.1, 'maximum': 20},
    'min_spacing_mm': {'type': 'number', 'minimum': 100, 'maximum': 3000},
    'falloff_percent': {'type': 'number', 'minimum': 0, 'maximum': 100},
    'rotation_variation_deg': {'type': 'number', 'minimum': 0, 'maximum': 180},
    'scale_variation_percent': {'type': 'number', 'minimum': 0, 'maximum': 40},
    'max_slope_deg': {'type': 'number', 'minimum': 0, 'maximum': 80},
    'same_height_only': {'type': 'boolean'},
    'same_height_mm': {'type': 'number', 'minimum': 0},
    'seed': {'type': 'integer'},
    'shade_index': {'type': 'integer', 'minimum': 0, 'maximum': 7, 'description': 'Muted green overlay shade slot 0..7 (Sage, Moss, Eucalyptus, Lichen, Pine, Willow, Olive, Fern).'},
    'marks_mm': {'type': 'array', 'items': NA_MARK_SCHEMA, 'description': 'Replace the patch footprint marks whole.'},
    'add_marks_mm': {'type': 'array', 'items': NA_MARK_SCHEMA, 'description': 'Append paint (+radius) or erase (-radius) marks to the patch.'},
    'repopulate': {'type': 'boolean', 'description': 'Repopulate the patch plants from its marks, rules and seed (default true when marks, seed or planting rules change).'},
    'delete': {'type': 'boolean', 'description': 'Delete this painted patch and all of its plants.'}
}

NA_NEW_PATCH_SCHEMA = {
    'marks_mm': {'type': 'array', 'items': NA_MARK_SCHEMA, 'minItems': 1, 'description': 'Initial painted discs [[xMm, yMm, zMm, +radiusMm], ...].'},
    'name': {'type': 'string'},
    'palette_uid': {'type': 'string'},
    'plant_scale': {'type': 'number'},
    'density_per_square_m': {'type': 'number', 'minimum': 0.1, 'maximum': 20},
    'min_spacing_mm': {'type': 'number', 'minimum': 100, 'maximum': 3000},
    'falloff_percent': {'type': 'number', 'minimum': 0, 'maximum': 100},
    'seed': {'type': 'integer'},
    'shade_index': {'type': 'integer', 'minimum': 0, 'maximum': 7},
    'repopulate': {'type': 'boolean', 'description': 'Generate plants for the new patch right away (default true).'}
}


# -----------------------------------------------------------------------------
# REGION | The Library
# -----------------------------------------------------------------------------

def Na__VegLibrary__Files():
    """Every asset in the library: {id: file}. An asset's file name starts with its id."""
    files = {}
    for path in sorted((Na__Core.NA_VEG_LIBRARY_DIR / '07__VegetationElements').glob('VVL_*.json')):
        files['_'.join(path.name.split('_')[:3])] = path
    return files


def Na__VegLibrary__GlobalPalettes():
    global_path = Na__Core.NA_APP_DIR / '56__UserData__VegetationPalettes' / 'VegetationPalettes__Global__.json'
    if global_path.is_file():
        doc = json.loads(global_path.read_text(encoding='utf-8-sig'))
        return (doc.get('VegetationPalettes__Global__Categories') or [],
                doc.get('VegetationPalettes__Global__Palettes') or [])
    seed_path = Na__Core.NA_VEG_LIBRARY_DIR / 'VegetationLibrary__StandardPalettes__.json'
    if seed_path.is_file():
        doc = json.loads(seed_path.read_text(encoding='utf-8-sig'))
        return ([], doc.get('VegetationLibrary__StandardPalettes__Palettes') or [])
    return ([], [])


@Na__Tool('vv3d_vegetation_library', 'List the plants and global palettes in the library',
          'Every asset that can be planted (id, name, category, measures at scale 1, clipped, description) plus asset categories, palette categories and permanent global palettes.', read_only=True)
def Na__Tool__VegetationLibrary(_arguments):
    rows = []
    for asset_id, path in Na__VegLibrary__Files().items():
        recipe = json.loads(path.read_text(encoding='utf-8-sig'))
        size = recipe['Asset__Size']
        place = recipe.get('Asset__Placement') or {}
        cat_block = recipe.get('Asset__Catalogue') or {}
        id_block = recipe.get('Asset__Identity') or {}
        category = cat_block.get('Catalogue__Category') or id_block.get('Identity__Type') or 'Shrubs'
        rows.append({'id': asset_id, 'name': recipe.get('Asset__Name'), 'category': category,
                     'measuresMm': {'width': size.get('Size__WidthMm'), 'depth': size.get('Size__DepthMm'), 'height': size.get('Size__HeightMm')},
                     'clipped': place.get('Placement__Clipped') is True, 'stretchesAlongPath': place.get('Placement__StretchAlongPath') is True,
                     'description': recipe.get('Asset__Description')})
    cfg_path = Na__Core.NA_APP_DIR / '02__Src__AppModules' / '24__System__Vegetation' / 'Na__Vegetation__AppConfig__.json'
    asset_order = []
    if cfg_path.is_file():
        cfg = json.loads(cfg_path.read_text(encoding='utf-8-sig'))
        asset_order = (cfg.get('Vegetation__Categories__Config') or {}).get('Vegetation__Categories__AssetOrder') or []
    palette_cats, global_palettes = Na__VegLibrary__GlobalPalettes()
    return Na__Result__Data({'assets': rows, 'assetCategories': asset_order,
                             'paletteCategories': palette_cats, 'globalPalettes': global_palettes})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Sums
# -----------------------------------------------------------------------------

def Na__VegSums__Run(scene_data, repopulate_patch_uids=None):
    payload = {'sceneData': scene_data, 'appDir': str(Na__Core.NA_APP_DIR),
               'libraryFiles': {asset_id: str(path) for asset_id, path in Na__VegLibrary__Files().items()}}
    if repopulate_patch_uids:
        payload['repopulatePatchUids'] = list(repopulate_patch_uids)
    done = subprocess.run(['node', str(NA_SUMS_FILE)], input=json.dumps(payload), capture_output=True, text=True, encoding='utf-8', timeout=120)
    if done.returncode != 0:
        raise Na__ToolError('The plant sums failed: %s' % done.stderr.strip()[:800], 'Is Node 22 on the PATH?')
    return json.loads(done.stdout)


def Na__VegSums__Summary(sums):
    """Per path, per painted patch and overall: how many plants, of what, measuring what."""
    def ranges(plants):
        if not plants:
            return None
        sizes = [plant['measuresMm'] for plant in plants if plant['measuresMm']]
        return {name: [min(size[index] for size in sizes), max(size[index] for size in sizes)]
                for index, name in enumerate(('widthMm', 'depthMm', 'heightMm'))} if sizes else None

    def counts(plants):
        tally = {}
        for plant in plants:
            label = plant['assetName'] or plant['assetId']
            tally[label] = tally.get(label, 0) + 1
        return tally

    every = list(sums['plops'])
    paths = []
    for path in sums['paths']:
        every += path['plants']
        paths.append({'uid': path['uid'], 'name': path['name'], 'lengthMm': path['lengthMm'], 'spacingMm': path['spacingMm'],
                      'plantScale': path['plantScale'], 'plants': len(path['plants']), 'byAsset': counts(path['plants']), 'measures': ranges(path['plants'])})
    patches = []
    patch_uids = set()
    for patch in sums.get('patches') or []:
        patch_uids.add(patch['uid'])
        patches.append({
            'uid': patch['uid'], 'name': patch['name'],
            'shadeIndex': patch['shadeIndex'], 'shadeName': patch['shadeName'], 'shadeFill': patch['shadeFill'],
            'paletteUid': patch['paletteUid'], 'plantScale': patch['plantScale'],
            'densityPerSquareM': patch['densityPerSquareM'], 'minSpacingMm': patch['minSpacingMm'],
            'falloffPercent': patch['falloffPercent'], 'marksCount': patch['marksCount'],
            'plants': len(patch['plants']), 'byAsset': counts(patch['plants']), 'measures': ranges(patch['plants']),
            'boundsMm': patch['boundsMm']
        })
    single_count = sum(1 for p in sums['plops'] if not p.get('strokeUid'))
    patch_plant_count = sum(1 for p in sums['plops'] if p.get('strokeUid') in patch_uids)
    return {'totalPlants': len(every), 'byAsset': counts(every), 'measures': ranges(every),
            'paths': paths, 'patches': patches, 'paintedPatchPlants': patch_plant_count, 'singlePlants': single_count}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Reading
# -----------------------------------------------------------------------------

@Na__Tool('vv3d_vegetation_get', 'Read a project\'s planting',
          'The planting as the app will draw it: transparency, palettes, Brush Tool settings (radius, diameter, falloff, core radius, density, expected plants per stamp, spacing), every painted brush patch (uid, name, muted green shade, rules, marks count, plant count and bounds), each path\'s length, spacing, scale and how many plants of what, with what they really measure. With include_plants, every plant\'s position and size and each patch\'s marks_mm too.',
          {'project': {'type': 'string'}, 'target': NA_TARGET_SCHEMA, 'include_plants': {'type': 'boolean'}},
          required=['project'], read_only=True)
def Na__Tool__VegetationGet(arguments):
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], arguments.get('target') or 'real')
    record = Na__Core.Na__Project__Read(path)
    raw = record.get(NA_KEY)
    if not raw:
        return Na__Result__Data({'project': folder.name, 'vegetation': None, 'note': 'No key: this project has no vegetation. Dev Tools > Vegetation switches it on.'})
    sums = Na__VegSums__Run(raw)
    scene = sums['normalised']
    include_plants = arguments.get('include_plants') is True
    patches_out = []
    for row in sums.get('patches') or []:
        entry = {key: value for key, value in row.items() if key not in ('plants', 'marksMm')}
        entry['plantCount'] = len(row['plants'])
        if include_plants:
            entry['marksMm'] = row['marksMm']
        patches_out.append(entry)
    answer = {
        'project': folder.name,
        'rev': record.get('_rev', 0),
        'enabled': scene['Vegetation__SceneData__Enabled'],
        'showByDefault': scene['Vegetation__SceneData__ShowByDefault'],
        'defaultTransparencyPercent': scene['Vegetation__SceneData__DefaultTransparencyPercent'],
        'pinnedAssets': sorted(scene['Vegetation__SceneData__Assets']),
        'brush': sums.get('brush'),
        'patches': patches_out,
        'palettes': [{'uid': row['Vegetation__Palette__Uid'], 'name': row.get('Vegetation__Palette__Name'),
                      'items': [{'assetId': item['Vegetation__PaletteItem__AssetId'], 'weight': item.get('Vegetation__PaletteItem__Weight'),
                                 'plantScale': item.get('Vegetation__PaletteItem__PlantScale', 1)} for item in row.get('Vegetation__Palette__Items') or []]}
                     for row in scene['Vegetation__SceneData__Palettes']],
        'summary': Na__VegSums__Summary(sums)
    }
    if include_plants:
        answer['plants'] = {
            'paths': {row['uid']: row['plants'] for row in sums['paths']},
            'patches': {row['uid']: row['plants'] for row in sums.get('patches') or []},
            'singlePlants': [p for p in sums['plops'] if not p.get('strokeUid')]
        }
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Changing
# -----------------------------------------------------------------------------

def Na__VegEdit__Palette(scene, spec):
    palettes = scene['Vegetation__SceneData__Palettes']
    uid = spec.get('uid')
    palette = next((row for row in palettes if row.get('Vegetation__Palette__Uid') == uid), None) if uid else None
    if palette is None:
        highest = 0
        for row in palettes:
            text = str(row.get('Vegetation__Palette__Uid', ''))
            if text.startswith('PAL') and text[3:].isdigit():
                highest = max(highest, int(text[3:]))
        palette = {'Vegetation__Palette__Uid': uid or 'PAL%04d' % (highest + 1), 'Vegetation__Palette__Name': spec.get('name') or 'Planting', 'Vegetation__Palette__Items': []}
        palettes.append(palette)
    if spec.get('name'):
        palette['Vegetation__Palette__Name'] = spec['name']
    if 'items' in spec:
        library = Na__VegLibrary__Files()
        items = []
        for item in spec['items']:
            asset_id = item['asset_id']
            if asset_id not in library and asset_id not in scene['Vegetation__SceneData__Assets']:
                raise Na__ToolError('There is no asset %s.' % asset_id, 'vv3d_vegetation_library lists them.')
            row = {'Vegetation__PaletteItem__AssetId': asset_id, 'Vegetation__PaletteItem__Weight': item.get('weight', 1)}
            if item.get('plant_scale') not in (None, 1):
                row['Vegetation__PaletteItem__PlantScale'] = item['plant_scale']
            items.append(row)
        palette['Vegetation__Palette__Items'] = items
    return palette['Vegetation__Palette__Uid']


def Na__VegEdit__PinNamed(scene):
    library = Na__VegLibrary__Files()
    pinned = scene['Vegetation__SceneData__Assets']
    named = {plop.get('Vegetation__Plop__AssetId') for plop in scene['Vegetation__SceneData__Plops']}
    for palette in scene['Vegetation__SceneData__Palettes']:
        named |= {item.get('Vegetation__PaletteItem__AssetId') for item in palette.get('Vegetation__Palette__Items') or []}
    added = []
    for asset_id in sorted(name for name in named if name):
        if asset_id not in pinned and asset_id in library:
            pinned[asset_id] = json.loads(library[asset_id].read_text(encoding='utf-8'))
            added.append(asset_id)
    return added


def Na__VegEdit__Path(scene, spec, limits):
    paths = scene['Vegetation__SceneData__Paths']
    uid = spec.get('uid')
    if spec.get('all'):
        targets = paths
    else:
        targets = [row for row in paths if row.get('Vegetation__Path__Uid') == uid]
        if not targets:
            raise Na__ToolError('There is no path %s.' % uid, 'It has: %s.' % ', '.join(row.get('Vegetation__Path__Uid', '?') for row in paths))
    for path in targets:
        if 'plant_scale' in spec:
            scale = float(spec['plant_scale'])
            if not limits['min'] <= scale <= limits['max']:
                raise Na__ToolError('A plant scale runs from %s to %s.' % (limits['min'], limits['max']))
            was = path.get('Vegetation__Path__PlantScale') or 1
            path['Vegetation__Path__PlantScale'] = scale
            path['Vegetation__Path__SpacingMm'] = int(round(path['Vegetation__Path__SpacingMm'] * scale / was))
        if 'spacing_mm' in spec:
            path['Vegetation__Path__SpacingMm'] = int(round(spec['spacing_mm']))
        if 'palette_uid' in spec:
            if not any(row.get('Vegetation__Palette__Uid') == spec['palette_uid'] for row in scene['Vegetation__SceneData__Palettes']):
                raise Na__ToolError('There is no palette %s.' % spec['palette_uid'])
            path['Vegetation__Path__PaletteUid'] = spec['palette_uid']
        if 'name' in spec:
            path['Vegetation__Path__Name'] = spec['name']
        if 'seed' in spec:
            path['Vegetation__Path__Seed'] = int(spec['seed'])
        if 'curved' in spec:
            path['Vegetation__Path__Curved'] = spec['curved'] is True
        if 'points_mm' in spec:
            path['Vegetation__Path__PointsMm'] = [[int(round(value)) for value in point] for point in spec['points_mm']]
        advanced = path.setdefault('Vegetation__Path__Advanced', {})
        for name, key in NA_PATH_ADVANCED.items():
            if name in spec:
                advanced[key] = spec[name]
        if 'spacing_mm' in spec and spec['spacing_mm'] < 200:
            raise Na__ToolError('Spacing has a floor of 200 mm: below it a slip makes thousands of plants.')


def Na__VegEdit__Brush(scene, spec, limits):
    tools = scene.setdefault('Vegetation__SceneData__Tools', {})
    brush = tools.setdefault('Vegetation__Tools__Brush', {})
    if 'palette_uid' in spec:
        uid = spec['palette_uid']
        if uid and not any(row.get('Vegetation__Palette__Uid') == uid for row in scene['Vegetation__SceneData__Palettes']):
            raise Na__ToolError('There is no palette %s.' % uid)
        brush['Vegetation__Brush__PaletteUid'] = uid
    if 'plant_scale' in spec:
        scale = float(spec['plant_scale'])
        if not limits['min'] <= scale <= limits['max']:
            raise Na__ToolError('A plant scale runs from %s to %s.' % (limits['min'], limits['max']))
        was = float(brush.get('Vegetation__Brush__PlantScale') or 1)
        ratio = scale / (was if was > 0 else 1)
        brush['Vegetation__Brush__PlantScale'] = scale
        if 'density_per_square_m' not in spec and brush.get('Vegetation__Brush__DensityPerSquareM') is not None:
            brush['Vegetation__Brush__DensityPerSquareM'] = min(20.0, round(float(brush['Vegetation__Brush__DensityPerSquareM']) / (ratio * ratio), 1))
        if 'min_spacing_mm' not in spec and brush.get('Vegetation__Brush__MinSpacingMm') is not None:
            brush['Vegetation__Brush__MinSpacingMm'] = max(100, int(round(float(brush['Vegetation__Brush__MinSpacingMm']) * ratio)))
    if 'radius_mm' in spec:
        radius = int(round(float(spec['radius_mm'])))
        if not limits['radius_min'] <= radius <= limits['radius_max']:
            raise Na__ToolError('Brush radius_mm runs from %s to %s mm.' % (limits['radius_min'], limits['radius_max']))
        brush['Vegetation__Brush__RadiusMm'] = radius
    if 'falloff_percent' in spec:
        falloff = int(round(float(spec['falloff_percent'])))
        if not 0 <= falloff <= 100:
            raise Na__ToolError('Brush falloff_percent runs from 0 to 100.')
        brush['Vegetation__Brush__FalloffPercent'] = falloff
    if 'density_per_square_m' in spec:
        density = round(float(spec['density_per_square_m']), 2)
        if not 0.1 <= density <= 20.0:
            raise Na__ToolError('Brush density_per_square_m runs from 0.1 to 20.0.')
        brush['Vegetation__Brush__DensityPerSquareM'] = density
    if 'min_spacing_mm' in spec:
        spacing = int(round(float(spec['min_spacing_mm'])))
        if not 100 <= spacing <= 3000:
            raise Na__ToolError('Brush min_spacing_mm runs from 100 to 3000 mm.')
        brush['Vegetation__Brush__MinSpacingMm'] = spacing
    if 'rotation_variation_deg' in spec:
        val = int(round(float(spec['rotation_variation_deg'])))
        if not 0 <= val <= 180:
            raise Na__ToolError('Brush rotation_variation_deg runs from 0 to 180.')
        brush['Vegetation__Brush__RotationVariationDeg'] = val
    if 'scale_variation_percent' in spec:
        val = int(round(float(spec['scale_variation_percent'])))
        if not 0 <= val <= 40:
            raise Na__ToolError('Brush scale_variation_percent runs from 0 to 40.')
        brush['Vegetation__Brush__ScaleVariationPercent'] = val
    if 'max_slope_deg' in spec:
        val = int(round(float(spec['max_slope_deg'])))
        if not 0 <= val <= 80:
            raise Na__ToolError('Brush max_slope_deg runs from 0 to 80.')
        brush['Vegetation__Brush__MaxSlopeDeg'] = val
    if 'same_height_only' in spec:
        brush['Vegetation__Brush__SameHeightOnly'] = spec['same_height_only'] is True
    if 'same_height_mm' in spec:
        val = int(round(float(spec['same_height_mm'])))
        if val < 0:
            raise Na__ToolError('Brush same_height_mm cannot be negative.')
        brush['Vegetation__Brush__SameHeightMm'] = val


def Na__VegEdit__ToolDefaultsFrom(scene, uid):
    path = next((row for row in scene['Vegetation__SceneData__Paths'] if row.get('Vegetation__Path__Uid') == uid), None)
    if path is None:
        raise Na__ToolError('There is no path %s to take the tool\'s settings from.' % uid)
    own = ('Vegetation__Path__Uid', 'Vegetation__Path__Name', 'Vegetation__Path__PointsMm', 'Vegetation__Path__Seed')
    scene['Vegetation__SceneData__Tools']['Vegetation__Tools__Linear'] = {key: copy.deepcopy(value) for key, value in path.items() if key not in own}


def Na__VegEdit__NextStrokeUid(scene):
    highest = 0
    for row in scene.get('Vegetation__SceneData__Plops') or []:
        text = str(row.get('Vegetation__Plop__StrokeUid') or '')
        if text.startswith('S') and text[1:].isdigit():
            highest = max(highest, int(text[1:]))
    for row in scene.get('Vegetation__SceneData__Patches') or []:
        text = str(row.get('Vegetation__Patch__Uid') or '')
        if text.startswith('S') and text[1:].isdigit():
            highest = max(highest, int(text[1:]))
    return 'S%04d' % (highest + 1)


def Na__VegEdit__CleanMarks(marks):
    out = []
    for mark in marks or []:
        if not isinstance(mark, list) or len(mark) != 4:
            raise Na__ToolError('Each patch mark must be [xMm, yMm, zMm, signedRadiusMm].')
        out.append([int(round(float(v))) for v in mark])
    return out


def Na__VegEdit__Patch(scene, spec, limits, repopulate_uids):
    patches = scene.setdefault('Vegetation__SceneData__Patches', [])
    uid = spec.get('uid')
    if spec.get('all'):
        targets = list(patches)
    else:
        targets = [row for row in patches if row.get('Vegetation__Patch__Uid') == uid]
        if not targets:
            raise Na__ToolError('There is no painted patch %s.' % uid, 'It has: %s.' % ', '.join(row.get('Vegetation__Patch__Uid', '?') for row in patches))
    if spec.get('delete') is True:
        drop_uids = {row.get('Vegetation__Patch__Uid') for row in targets}
        scene['Vegetation__SceneData__Patches'] = [row for row in patches if row.get('Vegetation__Patch__Uid') not in drop_uids]
        scene['Vegetation__SceneData__Plops'] = [p for p in (scene.get('Vegetation__SceneData__Plops') or []) if p.get('Vegetation__Plop__StrokeUid') not in drop_uids]
        for drop_uid in drop_uids:
            repopulate_uids.discard(drop_uid)
        return

    repop_keys = ('palette_uid', 'plant_scale', 'density_per_square_m', 'min_spacing_mm', 'falloff_percent',
                  'rotation_variation_deg', 'scale_variation_percent', 'max_slope_deg', 'same_height_only',
                  'same_height_mm', 'seed', 'marks_mm', 'add_marks_mm')
    changed_rules = any(key in spec for key in repop_keys)
    want_repop = spec.get('repopulate') if 'repopulate' in spec else changed_rules

    for patch in targets:
        if 'name' in spec:
            patch['Vegetation__Patch__Name'] = str(spec['name']).strip() or patch.get('Vegetation__Patch__Name')
        if 'shade_index' in spec:
            patch['Vegetation__Patch__ShadeIndex'] = int(spec['shade_index']) % 8
        if 'palette_uid' in spec:
            pal_uid = spec['palette_uid']
            if pal_uid and not any(row.get('Vegetation__Palette__Uid') == pal_uid for row in scene['Vegetation__SceneData__Palettes']):
                raise Na__ToolError('There is no palette %s.' % pal_uid)
            patch['Vegetation__Patch__PaletteUid'] = pal_uid
        if 'plant_scale' in spec:
            scale = float(spec['plant_scale'])
            if not limits['min'] <= scale <= limits['max']:
                raise Na__ToolError('A plant scale runs from %s to %s.' % (limits['min'], limits['max']))
            was = float(patch.get('Vegetation__Patch__PlantScale') or 1)
            ratio = scale / (was if was > 0 else 1)
            patch['Vegetation__Patch__PlantScale'] = scale
            if 'density_per_square_m' not in spec and patch.get('Vegetation__Patch__DensityPerSquareM') is not None:
                patch['Vegetation__Patch__DensityPerSquareM'] = min(20.0, round(float(patch['Vegetation__Patch__DensityPerSquareM']) / (ratio * ratio), 1))
            if 'min_spacing_mm' not in spec and patch.get('Vegetation__Patch__MinSpacingMm') is not None:
                patch['Vegetation__Patch__MinSpacingMm'] = max(100, int(round(float(patch['Vegetation__Patch__MinSpacingMm']) * ratio)))
        if 'density_per_square_m' in spec:
            patch['Vegetation__Patch__DensityPerSquareM'] = round(float(spec['density_per_square_m']), 2)
        if 'min_spacing_mm' in spec:
            patch['Vegetation__Patch__MinSpacingMm'] = int(round(float(spec['min_spacing_mm'])))
        if 'falloff_percent' in spec:
            patch['Vegetation__Patch__FalloffPercent'] = int(round(float(spec['falloff_percent'])))
        if 'rotation_variation_deg' in spec:
            patch['Vegetation__Patch__RotationVariationDeg'] = int(round(float(spec['rotation_variation_deg'])))
        if 'scale_variation_percent' in spec:
            patch['Vegetation__Patch__ScaleVariationPercent'] = int(round(float(spec['scale_variation_percent'])))
        if 'max_slope_deg' in spec:
            patch['Vegetation__Patch__MaxSlopeDeg'] = int(round(float(spec['max_slope_deg'])))
        if 'same_height_only' in spec:
            patch['Vegetation__Patch__SameHeightOnly'] = spec['same_height_only'] is True
        if 'same_height_mm' in spec:
            patch['Vegetation__Patch__SameHeightMm'] = int(round(float(spec['same_height_mm'])))
        if 'seed' in spec:
            patch['Vegetation__Patch__Seed'] = int(spec['seed'])
        if 'marks_mm' in spec:
            patch['Vegetation__Patch__Marks'] = Na__VegEdit__CleanMarks(spec['marks_mm'])
        if 'add_marks_mm' in spec:
            patch.setdefault('Vegetation__Patch__Marks', []).extend(Na__VegEdit__CleanMarks(spec['add_marks_mm']))
        if want_repop:
            repopulate_uids.add(patch['Vegetation__Patch__Uid'])


def Na__VegEdit__NewPatch(scene, spec, limits, repopulate_uids):
    patches = scene.setdefault('Vegetation__SceneData__Patches', [])
    brush = (scene.get('Vegetation__SceneData__Tools') or {}).get('Vegetation__Tools__Brush') or {}
    uid = Na__VegEdit__NextStrokeUid(scene)
    num = int(uid[1:]) if uid[1:].isdigit() else (len(patches) + 1)
    pal_uid = spec.get('palette_uid') or brush.get('Vegetation__Brush__PaletteUid') or (
        scene['Vegetation__SceneData__Palettes'][0]['Vegetation__Palette__Uid'] if scene.get('Vegetation__SceneData__Palettes') else ''
    )
    if pal_uid and not any(row.get('Vegetation__Palette__Uid') == pal_uid for row in scene.get('Vegetation__SceneData__Palettes') or []):
        raise Na__ToolError('There is no palette %s.' % pal_uid)
    record = {
        'Vegetation__Patch__Uid': uid,
        'Vegetation__Patch__Name': (spec.get('name') or ('Patch %d' % num)).strip(),
        'Vegetation__Patch__ShadeIndex': int(spec['shade_index']) % 8 if 'shade_index' in spec else (max(0, num - 1) % 8),
        'Vegetation__Patch__Seed': int(spec.get('seed') or (num * 104729)),
        'Vegetation__Patch__PaletteUid': pal_uid,
        'Vegetation__Patch__PlantScale': float(spec.get('plant_scale', brush.get('Vegetation__Brush__PlantScale') or 1)),
        'Vegetation__Patch__DensityPerSquareM': float(spec.get('density_per_square_m', brush.get('Vegetation__Brush__DensityPerSquareM') or 0.9)),
        'Vegetation__Patch__MinSpacingMm': int(round(float(spec.get('min_spacing_mm', brush.get('Vegetation__Brush__MinSpacingMm') or 650)))),
        'Vegetation__Patch__FalloffPercent': int(round(float(spec.get('falloff_percent', brush.get('Vegetation__Brush__FalloffPercent', 35))))),
        'Vegetation__Patch__RotationVariationDeg': int(round(float(brush.get('Vegetation__Brush__RotationVariationDeg', 180)))),
        'Vegetation__Patch__ScaleVariationPercent': int(round(float(brush.get('Vegetation__Brush__ScaleVariationPercent', 10)))),
        'Vegetation__Patch__MaxSlopeDeg': int(round(float(brush.get('Vegetation__Brush__MaxSlopeDeg', 35)))),
        'Vegetation__Patch__SameHeightOnly': brush.get('Vegetation__Brush__SameHeightOnly', True) is True,
        'Vegetation__Patch__SameHeightMm': int(round(float(brush.get('Vegetation__Brush__SameHeightMm', 200)))),
        'Vegetation__Patch__Marks': Na__VegEdit__CleanMarks(spec['marks_mm'])
    }
    patches.append(record)
    if spec.get('repopulate', True) is True:
        repopulate_uids.add(uid)
    return uid


def Na__VegEdit__NewPath(scene, spec):
    tools = scene.get('Vegetation__SceneData__Tools', {}).get('Vegetation__Tools__Linear', {})
    path = copy.deepcopy(tools)
    highest = 0
    for row in scene['Vegetation__SceneData__Paths']:
        text = str(row.get('Vegetation__Path__Uid', ''))
        if text.startswith('P') and text[1:].isdigit():
            highest = max(highest, int(text[1:]))
    uid = 'P%04d' % (highest + 1)
    path.update({'Vegetation__Path__Uid': uid, 'Vegetation__Path__Name': spec.get('name') or 'Path %d' % (highest + 1),
                 'Vegetation__Path__PointsMm': [[int(round(value)) for value in point] for point in spec['points_mm']],
                 'Vegetation__Path__Seed': int(spec.get('seed') or (highest + 1) * 104729)})
    scene['Vegetation__SceneData__Paths'].append(path)
    return uid


@Na__Tool('vv3d_vegetation_edit', 'Change a project\'s planting',
          'Changes the planting and writes the record\'s Vegetation__SceneData, with a revision kept, as a save in the app does. On target sandbox, try anything. On target real it needs confirm_real_data, and refuses if the server\'s copy is newer. dry_run says what would be drawn and writes nothing.',
          {'project': {'type': 'string'},
           'target': NA_TARGET_SCHEMA,
           'confirm_real_data': {'type': 'boolean'},
           'dry_run': {'type': 'boolean'},
           'transparency_percent': {'type': 'number', 'minimum': 0, 'maximum': 100, 'description': 'Where every viewer opens the project. Staff also set it by moving the slider and saving.'},
           'show_by_default': {'type': 'boolean'},
           'palettes': {'type': 'array', 'description': 'Change or add palettes. A palette with items has them replaced whole.',
                        'items': {'type': 'object', 'properties': {
                            'uid': {'type': 'string'}, 'name': {'type': 'string'},
                            'items': {'type': 'array', 'items': {'type': 'object', 'required': ['asset_id'], 'properties': {
                                'asset_id': {'type': 'string'}, 'weight': {'type': 'number'},
                                'plant_scale': {'type': 'number', 'description': 'This plant\'s own scale, on top of the path\'s.'}}}}}}},
           'paths': {'type': 'array', 'description': 'Change existing paths, by uid, or all: true for every path.',
                     'items': {'type': 'object', 'properties': dict({
                         'uid': {'type': 'string'}, 'all': {'type': 'boolean'}, 'name': {'type': 'string'},
                         'plant_scale': {'type': 'number', 'description': 'The whole plant, 0.10 to 3.00. Spacing follows by the same ratio unless spacing_mm is given too.'},
                         'spacing_mm': {'type': 'number'}, 'palette_uid': {'type': 'string'}, 'seed': {'type': 'integer'}, 'curved': {'type': 'boolean'},
                         'points_mm': {'type': 'array', 'items': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3}}},
                         **NA_PATH_SCHEMA_ADVANCED)}},
           'new_paths': {'type': 'array', 'description': 'Add paths, starting from the Linear Tool\'s saved settings. Give points_mm, then change them through paths in a later call if need be.',
                         'items': {'type': 'object', 'required': ['points_mm'], 'properties': {
                             'points_mm': {'type': 'array', 'items': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3}},
                             'name': {'type': 'string'}, 'seed': {'type': 'integer'}}}},
           'brush': {'type': 'object', 'description': 'Change saved Brush Tool settings (radius_mm, falloff_percent, density_per_square_m, plant_scale, min_spacing_mm, palette_uid, slope and height guards).',
                     'properties': NA_BRUSH_SCHEMA},
           'patches': {'type': 'array', 'description': 'Edit or delete existing painted brush patches (by uid or all: true), with live deterministic plant repopulation.',
                       'items': {'type': 'object', 'properties': NA_PATCH_EDIT_SCHEMA}},
           'new_patches': {'type': 'array', 'description': 'Add new painted brush patches from signed-disc marks_mm, starting from Brush Tool defaults and repopulating plants.',
                           'items': {'type': 'object', 'required': ['marks_mm'], 'properties': NA_NEW_PATCH_SCHEMA}},
           'tool_defaults_from_path': {'type': 'string', 'description': 'A path\'s uid: the Linear Tool starts its next path from this one\'s scale, spacing, palette and rules, so a path someone draws later matches.'}},
          required=['project'], destructive=True)
def Na__Tool__VegetationEdit(arguments):
    target = arguments.get('target') or 'sandbox'
    dry_run = arguments.get('dry_run') is True
    folder, path = Na__LiveApp.Na__Record__Locate(arguments['project'], target)
    if target == 'real' and not dry_run:
        Na__Core.Na__Require__RealDataConfirmed(arguments)
        Na__VegEdit__RefuseIfServerNewer(folder)

    config = json.loads(Na__Core.NA_VEG_CONFIG_FILE.read_text(encoding='utf-8'))
    dev = config.get('Vegetation__DevTools__Config') or {}
    limits = {
        'min': dev.get('Vegetation__DevTools__PlantScaleMin', 0.1),
        'max': dev.get('Vegetation__DevTools__PlantScaleMax', 3.0),
        'radius_min': dev.get('Vegetation__DevTools__BrushRadiusMinMm', 200),
        'radius_max': dev.get('Vegetation__DevTools__BrushRadiusMaxMm', 4000)
    }
    outcome = {}

    def change(current):
        raw = current.get(NA_KEY)
        if not raw:
            raise Na__ToolError('This project has no vegetation.', 'An author switches it on in Dev Tools > Vegetation.')
        before = Na__VegSums__Run(raw)
        scene = copy.deepcopy(before['normalised'])
        if 'transparency_percent' in arguments:
            scene['Vegetation__SceneData__DefaultTransparencyPercent'] = arguments['transparency_percent']
        if 'show_by_default' in arguments:
            scene['Vegetation__SceneData__ShowByDefault'] = arguments['show_by_default'] is True
        for spec in arguments.get('palettes') or []:
            Na__VegEdit__Palette(scene, spec)
        for spec in arguments.get('paths') or []:
            Na__VegEdit__Path(scene, spec, limits)
        for spec in arguments.get('new_paths') or []:
            Na__VegEdit__NewPath(scene, spec)
        if arguments.get('brush'):
            Na__VegEdit__Brush(scene, arguments['brush'], limits)
        repopulate_uids = set()
        for spec in arguments.get('patches') or []:
            Na__VegEdit__Patch(scene, spec, limits, repopulate_uids)
        for spec in arguments.get('new_patches') or []:
            Na__VegEdit__NewPatch(scene, spec, limits, repopulate_uids)
        if arguments.get('tool_defaults_from_path'):
            Na__VegEdit__ToolDefaultsFrom(scene, arguments['tool_defaults_from_path'])
        outcome['pinned'] = Na__VegEdit__PinNamed(scene)
        after = Na__VegSums__Run(scene, repopulate_uids)
        outcome['before'] = Na__VegSums__Summary(before)
        outcome['after'] = Na__VegSums__Summary(after)
        outcome['brush'] = {'before': before.get('brush'), 'after': after.get('brush')}
        outcome['transparency'] = [before['normalised']['Vegetation__SceneData__DefaultTransparencyPercent'],
                                   after['normalised']['Vegetation__SceneData__DefaultTransparencyPercent']]
        return {NA_KEY: after['normalised']}, []

    if dry_run:
        change(Na__Core.Na__Project__Read(path))
        written = None
    else:
        written = Na__Core.Na__Record__Merge(folder, change)
    return Na__Result__Data({'project': folder.name, 'target': target, 'dryRun': dry_run, 'written': written, **outcome})


def Na__VegEdit__RefuseIfServerNewer(folder):
    scope = Na__Core.Na__Project__ScopeOf(folder)
    code, text, report = Na__Core.Na__Engine__Run(['compare', 'projects', '--scope', scope], timeout_s=180)
    if code != 0 or not report or not report.get('ok'):
        raise Na__ToolError('Could not ask the server about %s: %s' % (folder.name, text[-400:]), 'A gateway refusal is not retried: read it and tell the person.')
    counts = report['plans']['projects']['counts']
    if counts.get('shared_collect', 0) > 0:
        raise Na__ToolError('The server\'s copy of %s is newer than this PC\'s, and newer wins on a push.' % folder.name,
                            'Call vv3d_server_collect_project first, so this change is made on top of it.')


@Na__Tool('vv3d_promote_to_real', 'Copy a sandbox key to the real record',
          'Copies named top-level keys from the sandbox record into the real one on this PC, with a revision kept. Only keys that changed in the sandbox and that the person asked for. Refuses if the server\'s copy is newer. Then vv3d_server_push_project sends it.',
          {'project': {'type': 'string'}, 'keys': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Default Vegetation__SceneData.'},
           'confirm_real_data': {'type': 'boolean'}},
          required=['project'], destructive=True)
def Na__Tool__PromoteToReal(arguments):
    Na__Core.Na__Require__RealDataConfirmed(arguments)
    keys = arguments.get('keys') or [NA_KEY]
    if '_rev' in keys:
        raise Na__ToolError('_rev belongs to the writer.')
    _sandbox_folder, sandbox_path = Na__LiveApp.Na__Record__Locate(arguments['project'], 'sandbox')
    folder, _real_path = Na__LiveApp.Na__Record__Locate(arguments['project'], 'real')
    Na__VegEdit__RefuseIfServerNewer(folder)
    sandbox = Na__Core.Na__Project__Read(sandbox_path)
    missing = [key for key in keys if key not in sandbox]
    if missing:
        raise Na__ToolError('The sandbox record has no %s.' % ', '.join(missing))
    written = Na__Core.Na__Record__Merge(folder, lambda current: ({key: sandbox[key] for key in keys}, []))
    return Na__Result__Data({'project': folder.name, 'keys': keys, 'written': written})

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
