#!/usr/bin/env python3
# =============================================================================
# VALEVISION3D - GLOBAL VEGETATION PALETTES API (FLASK BLUEPRINT)
# =============================================================================
#
# FILE       : ValeVision3D__Api__VegetationPalettes__.py
# MODULE     : ValeVisionVegetationPalettesApi
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Read, save, update and retire permanent global vegetation palettes
#              and palette categories shared across every ValeVision 3D project
# CREATED    : 15-Dec-2026
#
# DESCRIPTION:
# - Adam, 15-Dec-2026: "Improve the way you make and save new palletes globally,
#   it seems that they arent saved globally? yo make a pallette and it stays
#   persitant to a project / session btu you cant save new palletts, managers and
#   admin users should be able to create and save periminant pallette types."
# - STORAGE: Vale__ValeVision3D/56__UserData__VegetationPalettes/VegetationPalettes__Global__.json.
#   Because the folder carries UserData, the sync engine collects it from the
#   server and never overwrites it on a code push, and nginx denies direct reads
#   so every read goes through this blueprint.
# - SEEDING: When the global file is absent on disk (for instance on a fresh
#   server), the first read seeds it automatically from the built-in baseline
#   53__Vegetation__AssetLibrary/VegetationLibrary__StandardPalettes__.json so
#   all existing standard palettes appear editable straight away.
# - PERMISSIONS:
#   - GET  /api/valevision/vegetation/palettes         signed-in staff (covered by guard)
#   - POST /api/valevision/vegetation/palettes/save    Management and AppAdmin only
#   - POST /api/valevision/vegetation/palettes/delete  Management and AppAdmin only
# - RETIREMENT: Deleting a global palette removes it from the active list and
#   records a snapshot in VegetationPalettes__Global__Retired so its VVP_NNNN
#   identifier is never reused and existing projects referencing StandardId keep
#   working cleanly.
# - CONCURRENCY: Every read-modify-write holds Na__Library__Locked on the global
#   file across gunicorn workers and writes atomically at 0664 via
#   vv_shared.write_text_atomic.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 15-Dec-2026 - Version 1.0.2 (ValeVision3D v2.99.57)
# - Merges any newly shipped standard palettes from VegetationLibrary__StandardPalettes__.json
#   into existing global palette files when absent from both active and retired lists, so new
#   library mixes reach live servers automatically without overwriting manager edits or reviving
#   retired palettes.
#
# 15-Dec-2026 - Version 1.0.1 (ValeVision3D v2.99.53)
# - Combined Small Shrubs and Medium Shrubs into a single Shrubs starter category
#   and mapped any legacy Small Shrubs / Medium Shrubs entries cleanly to Shrubs.
#
# 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.49)
# - Initial build: global vegetation palettes read, save/update and retire routes,
#   starter categories, custom category support, and Management+ permission gate.
#
# =============================================================================


# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import json
import os
import re
import traceback
from pathlib import Path

from flask import Blueprint, g, jsonify, request

import ValeVision3D__Api__Core__ as vv_shared
from ValeShared__Auth__ import Na__Auth__CurrentUser, Na__Auth__Require
from ValeShared__Library__ import Na__Library__Locked

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Configuration
# -----------------------------------------------------------------------------

VALEVISION_APP_DIR      = str(vv_shared.APP_DIR)
PALETTES_DIR            = os.path.join(VALEVISION_APP_DIR, '56__UserData__VegetationPalettes')
PALETTES_FILE_NAME      = 'VegetationPalettes__Global__.json'
STANDARD_SEED_PATH      = os.path.join(VALEVISION_APP_DIR, '53__Vegetation__AssetLibrary', 'VegetationLibrary__StandardPalettes__.json')
CODE_STANDARD_SEED_PATH = str(Path(__file__).resolve().parents[2] / 'Vale__ValeVision3D' / '53__Vegetation__AssetLibrary' / 'VegetationLibrary__StandardPalettes__.json')

KEY_PREFIX              = 'VegetationPalettes__Global__'
KEY_META                = KEY_PREFIX + 'Meta'
KEY_UPDATED             = KEY_PREFIX + 'UpdatedIso'
KEY_CATEGORIES          = KEY_PREFIX + 'Categories'
KEY_PALETTES            = KEY_PREFIX + 'Palettes'
KEY_RETIRED             = KEY_PREFIX + 'Retired'

WRITE_LEVEL             = 'Management'
DEFAULT_CATEGORIES      = [
    'Bedding Plants',
    'Shrubs',
    'Mixed Borders',
    'Hedges',
    'Topiary & Accents',
    'Trees',
    'Wall Vines',
]
LEGACY_SHRUB_CATEGORIES = frozenset({'small shrubs', 'medium shrubs'})
DEFAULT_CATEGORY        = 'Mixed Borders'

PALETTE_ID_PATTERN      = re.compile(r'^VVP_([0-9]{4,6})$')
ASSET_ID_PATTERN        = re.compile(r'^VVL_[0-9]{2}_[0-9]{4}$')
MAX_BODY_BYTES          = 256 * 1024
MAX_NAME_LENGTH         = 80
MAX_CATEGORY_LENGTH     = 48
MAX_DESCRIPTION_LENGTH  = 400
MAX_ITEMS_PER_PALETTE   = 60
MIN_PLANT_SCALE         = 0.10
MAX_PLANT_SCALE         = 3.00
MIN_SPACING_MM          = 100
MAX_SPACING_MM          = 6000
MIN_DENSITY             = 0.05
MAX_DENSITY             = 25.0
INDENT                  = '    '
UNREADABLE_ERRORS       = (json.JSONDecodeError, UnicodeDecodeError)

valevision_vegetation_palettes_api = Blueprint('valevision_vegetation_palettes_api', __name__)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | House-Style JSON Formatting
# -----------------------------------------------------------------------------

def _scalar(value):
    return json.dumps(value, ensure_ascii=False)


def _format_value(value, depth):
    if isinstance(value, dict):
        return _format_object(value, depth)
    if isinstance(value, list):
        return _format_array(value, depth)
    return _scalar(value)


def _format_object(obj, depth):
    if not obj:
        return '{}'
    pad   = INDENT * (depth + 1)
    width = max(len(_scalar(str(key))) for key in obj.keys())
    lines = []
    for key, value in obj.items():
        quoted = _scalar(str(key))
        lines.append(f'{pad}{quoted}{" " * (width - len(quoted))} : {_format_value(value, depth + 1)}')
    return '{\n' + ',\n'.join(lines) + '\n' + (INDENT * depth) + '}'


def _format_array(items, depth):
    if not items:
        return '[]'
    pad = INDENT * (depth + 1)
    return '[\n' + ',\n'.join(pad + _format_value(item, depth + 1) for item in items) + '\n' + (INDENT * depth) + ']'


def dump_house_style(document):
    blocks = [f'{INDENT}{_scalar(str(key))}: {_format_value(value, 1)}' for key, value in document.items()]
    return '{\n' + ',\n\n'.join(blocks) + '\n}\n'

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Reading, Seeding and Writing
# -----------------------------------------------------------------------------

def _palettes_path():
    return os.path.join(PALETTES_DIR, PALETTES_FILE_NAME)


def _seed_palettes_from_library():
    """Read the static baseline palettes so a fresh install or sandbox starts populated."""
    seed_path = STANDARD_SEED_PATH if os.path.isfile(STANDARD_SEED_PATH) else CODE_STANDARD_SEED_PATH
    if not os.path.isfile(seed_path):
        return []
    try:
        with open(seed_path, 'r', encoding='utf-8-sig') as handle:
            raw = json.load(handle)
        rows = raw.get('VegetationLibrary__StandardPalettes__Palettes') if isinstance(raw, dict) else []
        seeded = []
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict) or not row.get('Palette__Id'):
                continue
            item = dict(row)
            if not item.get('Palette__Category'):
                name_low = str(item.get('Palette__Name') or '').lower()
                if 'small' in name_low or 'medium' in name_low or 'shrub' in name_low:
                    item['Palette__Category'] = 'Shrubs'
                else:
                    item['Palette__Category'] = DEFAULT_CATEGORY
            seeded.append(item)
        return seeded
    except Exception:
        return []


def _default_document():
    return {
        KEY_META: {
            'Meta__FileName'    : PALETTES_FILE_NAME,
            'Meta__Description' : (
                'Global permanent vegetation palettes shared across every ValeVision 3D project. '
                'Managed by Managers and App Admins through the Vegetation Palette Editor '
                '(ValeVision3D__Api__VegetationPalettes__.py).'
            ),
            'Meta__Version'     : '1.0.0',
            'Meta__Created'     : '15-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture',
        },
        KEY_UPDATED    : vv_shared.now_iso(),
        KEY_CATEGORIES : list(DEFAULT_CATEGORIES),
        KEY_PALETTES   : _seed_palettes_from_library(),
        KEY_RETIRED    : [],
    }


def _normalise_document(doc):
    """Ensure every expected top-level list exists without losing hand-edited fields."""
    if not isinstance(doc, dict):
        return _default_document()
    if not isinstance(doc.get(KEY_CATEGORIES), list):
        doc[KEY_CATEGORIES] = list(DEFAULT_CATEGORIES)
    if not isinstance(doc.get(KEY_PALETTES), list):
        doc[KEY_PALETTES] = []
    if not isinstance(doc.get(KEY_RETIRED), list):
        doc[KEY_RETIRED] = []
    for row in doc[KEY_PALETTES]:
        if isinstance(row, dict):
            cat = _clean_category(row.get('Palette__Category'))
            row['Palette__Category'] = cat or DEFAULT_CATEGORY
    _merge_new_standard_palettes(doc)
    return doc


def _merge_new_standard_palettes(doc):
    """Append newly shipped standard palettes that are neither active nor retired."""
    known_ids = set()
    for bucket in (doc.get(KEY_PALETTES) or [], doc.get(KEY_RETIRED) or []):
        for row in bucket:
            pid = row.get('Palette__Id') if isinstance(row, dict) else (row if isinstance(row, str) else '')
            if pid:
                known_ids.add(str(pid).strip())
    for standard in _seed_palettes_from_library():
        pid = str(standard.get('Palette__Id') or '').strip()
        if not pid or pid in known_ids:
            continue
        item = dict(standard)
        item['Palette__Category'] = _clean_category(item.get('Palette__Category')) or DEFAULT_CATEGORY
        doc[KEY_PALETTES].append(item)
        known_ids.add(pid)


def _read_document():
    """Read the global palettes JSON from disk, or return the seeded default when absent."""
    path = _palettes_path()
    try:
        with open(path, 'r', encoding='utf-8-sig') as handle:
            data = json.load(handle)
        return _normalise_document(data)
    except FileNotFoundError:
        return _default_document()


def _write_document(document):
    os.makedirs(PALETTES_DIR, exist_ok=True)
    document[KEY_UPDATED] = vv_shared.now_iso()
    vv_shared.write_text_atomic(_palettes_path(), dump_house_style(document))


def _all_categories(document):
    """Ordered unique list of starter + custom + in-use palette categories."""
    seen   = set()
    result = []
    def add(raw):
        clean = _clean_category(raw)
        if not clean:
            return
        key = clean.casefold()
        if key not in seen:
            seen.add(key)
            result.append(clean)
    for cat in document.get(KEY_CATEGORIES) or []:
        add(cat)
    for row in document.get(KEY_PALETTES) or []:
        if isinstance(row, dict):
            add(row.get('Palette__Category'))
    for cat in DEFAULT_CATEGORIES:
        add(cat)
    return result


def _next_palette_id(document):
    """Allocate the next unused VVP_NNNN id across active and retired palettes."""
    highest = 0
    for bucket in (document.get(KEY_PALETTES) or [], document.get(KEY_RETIRED) or []):
        for row in bucket:
            pid = row.get('Palette__Id') if isinstance(row, dict) else (row if isinstance(row, str) else '')
            match = PALETTE_ID_PATTERN.match(str(pid or ''))
            if match:
                highest = max(highest, int(match.group(1)))
    return f'VVP_{highest + 1:04d}'

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Validation and Cleaning
# -----------------------------------------------------------------------------

def _clean_text(raw, max_len):
    if not isinstance(raw, str):
        return ''
    text = re.sub(r'\s+', ' ', raw).strip()
    return text[:max_len]


def _clean_category(raw):
    text = _clean_text(raw, MAX_CATEGORY_LENGTH)
    if text.casefold() in LEGACY_SHRUB_CATEGORIES:
        return 'Shrubs'
    return text


def _clean_number(raw, low, high, default=None):
    if raw is None or raw == '' or isinstance(raw, bool):
        return default
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None
    if val != val:                                                           # <-- NaN
        return None
    return max(low, min(high, val))


def _validate_and_build_palette(raw, existing, user):
    """Validate incoming palette payload and return (clean_palette, error_message)."""
    if not isinstance(raw, dict):
        return None, 'Palette data must be a JSON object'

    name = _clean_text(raw.get('Palette__Name'), MAX_NAME_LENGTH)
    if not name:
        return None, 'A global palette needs a name'

    category = _clean_category(raw.get('Palette__Category')) or DEFAULT_CATEGORY
    description = _clean_text(raw.get('Palette__Description'), MAX_DESCRIPTION_LENGTH)

    plant_scale = _clean_number(raw.get('Palette__PlantScale'), MIN_PLANT_SCALE, MAX_PLANT_SCALE, 1.0)
    if plant_scale is None:
        return None, 'Palette plant scale must be a number'
    plant_scale = round(plant_scale, 2)

    spacing_mm = _clean_number(raw.get('Palette__SpacingMm'), MIN_SPACING_MM, MAX_SPACING_MM, 650)
    if spacing_mm is None:
        return None, 'Palette spacing must be a number in mm'
    spacing_mm = int(round(spacing_mm))

    brush_density = None
    if raw.get('Palette__BrushDensityPerSquareM') not in (None, ''):
        brush_density = _clean_number(raw.get('Palette__BrushDensityPerSquareM'), MIN_DENSITY, MAX_DENSITY)
        if brush_density is None:
            return None, 'Brush density must be a number'
        brush_density = round(brush_density, 2)

    brush_spacing = None
    if raw.get('Palette__BrushMinSpacingMm') not in (None, ''):
        brush_spacing = _clean_number(raw.get('Palette__BrushMinSpacingMm'), MIN_SPACING_MM, MAX_SPACING_MM)
        if brush_spacing is None:
            return None, 'Brush minimum spacing must be a number in mm'
        brush_spacing = int(round(brush_spacing))

    raw_items = raw.get('Palette__Items')
    if not isinstance(raw_items, list) or not raw_items:
        return None, 'A palette needs at least one plant'
    if len(raw_items) > MAX_ITEMS_PER_PALETTE:
        return None, f'A palette may hold at most {MAX_ITEMS_PER_PALETTE} plants'

    seen_assets = set()
    items       = []
    total_w     = 0.0
    for entry in raw_items:
        if not isinstance(entry, dict):
            return None, 'Each palette plant must be an object'
        asset_id = str(entry.get('Item__AssetId') or '').strip()
        if not ASSET_ID_PATTERN.match(asset_id):
            return None, f'Invalid plant asset id "{asset_id}"'
        if asset_id in seen_assets:
            continue
        seen_assets.add(asset_id)

        weight = _clean_number(entry.get('Item__Weight'), 0, 1000, 25)
        if weight is None:
            return None, f'Weight for {asset_id} must be a number'
        weight = int(round(weight))
        total_w += weight

        clean_item = {
            'Item__AssetId' : asset_id,
            'Item__Weight'  : weight,
        }
        if entry.get('Item__PlantScale') not in (None, ''):
            item_scale = _clean_number(entry.get('Item__PlantScale'), MIN_PLANT_SCALE, MAX_PLANT_SCALE)
            if item_scale is None:
                return None, f'Scale for {asset_id} must be a number'
            item_scale = round(item_scale, 2)
            if item_scale != 1.0:
                clean_item['Item__PlantScale'] = item_scale
        items.append(clean_item)

    if not items or total_w <= 0:
        return None, 'At least one plant in the palette must have a weight above 0'

    now_iso   = vv_shared.now_iso()
    user_name = (user.get('name') or user.get('code') or '') if isinstance(user, dict) else ''
    user_code = (user.get('code') or '') if isinstance(user, dict) else ''
    who       = f'{user_name} ({user_code})' if (user_name and user_code and user_name != user_code) else (user_name or user_code)

    clean = {
        'Palette__Id'         : existing['Palette__Id'] if existing else '',
        'Palette__Name'       : name,
        'Palette__Category'   : category,
    }
    if description:
        clean['Palette__Description'] = description
    clean['Palette__PlantScale'] = plant_scale
    clean['Palette__SpacingMm']  = spacing_mm
    if brush_density is not None:
        clean['Palette__BrushDensityPerSquareM'] = brush_density
    if brush_spacing is not None:
        clean['Palette__BrushMinSpacingMm'] = brush_spacing
    clean['Palette__Items'] = items

    if existing and existing.get('Palette__CreatedIso'):
        clean['Palette__CreatedIso'] = existing['Palette__CreatedIso']
    else:
        clean['Palette__CreatedIso'] = now_iso
    if existing and existing.get('Palette__CreatedBy'):
        clean['Palette__CreatedBy'] = existing['Palette__CreatedBy']
    elif who:
        clean['Palette__CreatedBy'] = who
    clean['Palette__UpdatedIso'] = now_iso
    if who:
        clean['Palette__UpdatedBy'] = who

    return clean, None


def _user_may_write():
    user = Na__Auth__CurrentUser()
    return bool(user) and not user.get('mustChangePassword') and vv_shared.user_at_level(WRITE_LEVEL)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Route Handlers
# -----------------------------------------------------------------------------

@valevision_vegetation_palettes_api.route('/api/valevision/vegetation/palettes', methods=['GET'])
def vegetation_palettes_read():
    """List global vegetation palettes and categories. Covered by the API sign-in guard."""
    try:
        document = _read_document()
    except UNREADABLE_ERRORS as error:
        message = vv_shared.unreadable_message(PALETTES_FILE_NAME, error)
        vv_shared.log(f'[VegetationPalettes] {message}')
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palettes could not be read: {type(error).__name__}'}), 500

    response = jsonify({
        'status'     : 'ok',
        'writable'   : _user_may_write(),
        'categories' : _all_categories(document),
        'palettes'   : document.get(KEY_PALETTES) or [],
        'updatedIso' : document.get(KEY_UPDATED) or '',
    })
    response.headers['Cache-Control'] = 'no-store'
    return response


@valevision_vegetation_palettes_api.route('/api/valevision/vegetation/palettes/save', methods=['POST'])
@Na__Auth__Require(WRITE_LEVEL)
def vegetation_palettes_save():
    """Create a new permanent global palette or update an existing one. Management and AppAdmin only."""
    if request.content_length is not None and request.content_length > MAX_BODY_BYTES:
        return jsonify({'error': 'The palette request is too large'}), 413

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400

    raw_palette = body.get('palette') if isinstance(body.get('palette'), dict) else body
    requested_id = str(raw_palette.get('Palette__Id') or '').strip()
    if requested_id and not PALETTE_ID_PATTERN.match(requested_id):
        return jsonify({'error': f'Invalid palette id "{requested_id}"'}), 400

    user = Na__Auth__CurrentUser()

    try:
        os.makedirs(PALETTES_DIR, exist_ok=True)
        with Na__Library__Locked(_palettes_path()):
            document = _read_document()
            palettes = document[KEY_PALETTES]
            existing_index = next(
                (idx for idx, row in enumerate(palettes) if isinstance(row, dict) and row.get('Palette__Id') == requested_id),
                -1
            ) if requested_id else -1
            existing = palettes[existing_index] if existing_index >= 0 else None

            clean, error = _validate_and_build_palette(raw_palette, existing, user)
            if error:
                return jsonify({'error': error}), 400

            created = existing is None
            if created:
                clean['Palette__Id'] = _next_palette_id(document)
                palettes.append(clean)
            else:
                palettes[existing_index] = clean

            # Keep categories list up to date if a manager typed a new group name
            categories = _all_categories(document)
            cat_clean  = clean['Palette__Category']
            if cat_clean and not any(c.casefold() == cat_clean.casefold() for c in categories):
                categories.append(cat_clean)
            document[KEY_CATEGORIES] = categories
            _write_document(document)
    except UNREADABLE_ERRORS as error:
        message = f'{vv_shared.unreadable_message(PALETTES_FILE_NAME, error)} - nothing was written'
        vv_shared.log(f'[VegetationPalettes] {message}')
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palette could not be saved: {type(error).__name__}'}), 500

    verb = 'Created' if created else 'Updated'
    g.na_vv3d_activity = {
        'action' : 'settings.save',
        'text'   : f'{verb} global vegetation palette {clean["Palette__Name"]}',
        'target' : clean['Palette__Id'],
        'detail' : {'Category': clean['Palette__Category'], 'Plants': len(clean['Palette__Items'])},
    }
    vv_shared.log(f'[VegetationPalettes] {verb} {clean["Palette__Id"]} ({clean["Palette__Name"]}) in {clean["Palette__Category"]}')
    return jsonify({
        'status'     : 'ok',
        'created'    : created,
        'palette'    : clean,
        'categories' : _all_categories(document),
        'palettes'   : document[KEY_PALETTES],
        'updatedIso' : document[KEY_UPDATED],
    })


@valevision_vegetation_palettes_api.route('/api/valevision/vegetation/palettes/delete', methods=['POST'])
@Na__Auth__Require(WRITE_LEVEL)
def vegetation_palettes_delete():
    """Retire a global palette so its id is never reused. Management and AppAdmin only."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400

    palette_id = str(body.get('id') or body.get('Palette__Id') or '').strip()
    if not PALETTE_ID_PATTERN.match(palette_id):
        return jsonify({'error': f'Invalid palette id "{palette_id}"'}), 400

    user      = Na__Auth__CurrentUser()
    user_name = (user.get('name') or user.get('code') or '') if isinstance(user, dict) else ''

    try:
        os.makedirs(PALETTES_DIR, exist_ok=True)
        with Na__Library__Locked(_palettes_path()):
            document = _read_document()
            palettes = document[KEY_PALETTES]
            index = next(
                (idx for idx, row in enumerate(palettes) if isinstance(row, dict) and row.get('Palette__Id') == palette_id),
                -1
            )
            if index < 0:
                return jsonify({'error': f'Global palette {palette_id} was not found'}), 404
            removed = palettes.pop(index)
            archived = dict(removed)
            archived['Palette__RetiredIso'] = vv_shared.now_iso()
            if user_name:
                archived['Palette__RetiredBy'] = user_name
            document[KEY_RETIRED].append(archived)
            _write_document(document)
    except UNREADABLE_ERRORS as error:
        message = f'{vv_shared.unreadable_message(PALETTES_FILE_NAME, error)} - nothing was written'
        vv_shared.log(f'[VegetationPalettes] {message}')
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palette could not be removed: {type(error).__name__}'}), 500

    removed_name = removed.get('Palette__Name') or palette_id
    g.na_vv3d_activity = {
        'action' : 'settings.save',
        'text'   : f'Removed global vegetation palette {removed_name}',
        'target' : palette_id,
    }
    vv_shared.log(f'[VegetationPalettes] Retired {palette_id} ({removed_name})')
    return jsonify({
        'status'     : 'ok',
        'removed'    : palette_id,
        'categories' : _all_categories(document),
        'palettes'   : document[KEY_PALETTES],
        'updatedIso' : document[KEY_UPDATED],
    })

# endregion -------------------------------------------------------------------
