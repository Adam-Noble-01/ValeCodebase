#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - TOOLS - INTERACTIVE ANNOTATIONS
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Tools__Annotations__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : List, add, edit and delete an assembly's annotation leaders
#              (DetailAssembly__Record__Callouts) in house-style JSON, and
#              drive the real annotation editor in headless Edge with real
#              mouse and key presses, so tests feel what a person feels
# CREATED    : 02-Dec-2026
#
# DESCRIPTION:
# - Data tools write the record file directly (sandbox by default; real only
#   with confirm_real_data), keeping every other key as it was. Rules match
#   02__Src__AppModules/42__Feature__InteractiveAnnotations/
#   Na__DetailLibrary__AnnotationModel__.js: numbers always 1..n in list
#   order, ids CAL-<n> one above the highest in the record, anchors and
#   offsets in SketchUp Z-up mm rounded to 0.1 mm.
# - vvdl_annotation_live presses the app's own UI through Playwright. The page
#   bridge (window.__Na__DetailLibrary__AnnotationsBridge) only says where
#   things are on screen; it never performs the action.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 02-Dec-2026 - 0.0.1
# - First version: vvdl_annotation_list, _add, _edit, _delete and _live (real
#   mouse and keys: add, select, drags, edit, visibility, renumber, delete,
#   undo, redo, Save Annotations, keys, draft restore and discard, reload).
#
# =============================================================================

from __future__ import annotations

import base64
import re
import time
from pathlib import Path

import Na__DetailLibraryMcp__Server__Core__ as Na__Core
import Na__DetailLibraryMcp__Tools__LibraryAndSu__ as Na__Lib
import Na__DetailLibraryMcp__Tools__LiveApp__ as Na__LiveApp
from Na__DetailLibraryMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError


# -----------------------------------------------------------------------------
# REGION | Constants and Record Helpers
# -----------------------------------------------------------------------------

NA_CALLOUT_KEYS = [
    'Callout__Id', 'Callout__Number', 'Callout__Title', 'Callout__Body',
    'Callout__AnchorSuMm', 'Callout__OffsetSuMm', 'Callout__TargetNodeUid', 'Callout__ClientVisible'
]
NA_DEFAULT_OFFSET = [0.0, -140.0, 110.0]
NA_TITLE_MAX      = 120
NA_BODY_MAX       = 2000
NA_BRIDGE         = 'window.__Na__DetailLibrary__AnnotationsBridge'


def _round_mm(v) -> float:
    n = round(float(v) * 10.0) / 10.0
    return 0.0 if n == 0 else n


def _tuple(raw, what: str) -> list[float]:
    if not isinstance(raw, (list, tuple)) or len(raw) != 3:
        raise Na__ToolError(f'{what} must be three numbers in mm, such as [600.0, 0.0, 400.0].')
    try:
        return [_round_mm(x) for x in raw]
    except (TypeError, ValueError) as exc:
        raise Na__ToolError(f'{what} must be three numbers in mm.') from exc


def _clean(raw, max_len: int, single_line: bool) -> str:
    s = '' if raw is None else str(raw)
    if single_line:
        s = re.sub(r'[\r\n\t]+', ' ', s)
    s = s.replace('\r\n', '\n').strip()
    return s[:max_len].strip()


def _id_number(cid) -> int:
    m = re.match(r'^CAL-(\d+)$', str(cid or ''))
    return int(m.group(1)) if m else 0


def _canonical(c: dict) -> dict:
    out = {k: c.get(k) for k in NA_CALLOUT_KEYS}
    for k, v in c.items():
        if k not in out:
            out[k] = v
    return out


def _renumber(items: list[dict]) -> None:
    for i, c in enumerate(items):
        c['Callout__Number'] = i + 1


def _load_assembly(lib_root: Path, vale_id: str) -> tuple[Path, dict]:
    idx   = Na__Lib._load_master_index(lib_root)
    items = idx.get('ObjectLibrary__MasterIndex__Items') or []
    item  = next((it for it in items if it.get('Item__ValeId') == vale_id), None)
    if not item:
        raise Na__ToolError(f'No library item {vale_id} under {lib_root}.', 'Check the id with vvdl_library_list.')
    if item.get('Item__Tier') != 'assembly':
        raise Na__ToolError(f'{vale_id} is a {item.get("Item__Tier")}; annotations live on assemblies only.')
    rec_file = lib_root / (item.get('Item__DataPath') or item.get('Item__RecordPath'))
    if not Na__Lib._fs_path(rec_file).is_file():
        raise Na__ToolError(f'Record file missing: {rec_file}')
    return rec_file, Na__Lib._read_json(rec_file)


def _node_labels(doc: dict) -> dict[str, str]:
    return {
        n.get('Node__Uid'): (n.get('Node__Label') or n.get('Node__Uid'))
        for n in (doc.get('DetailAssembly__Record__Nodes') or []) if isinstance(n, dict) and n.get('Node__Uid')
    }


def _callouts(doc: dict) -> list[dict]:
    raw = doc.get('DetailAssembly__Record__Callouts')
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        raise Na__ToolError('DetailAssembly__Record__Callouts is not a list in this record.')
    items = sorted(enumerate(raw), key=lambda p: (int(p[1].get('Callout__Number') or 10**9), p[0]))
    return [dict(c) for _, c in items]


def _problems(items: list[dict], labels: dict[str, str]) -> list[str]:
    out, seen = [], set()
    for i, c in enumerate(items):
        at = f'Callout {i + 1}'
        cid = c.get('Callout__Id')
        if not cid:
            out.append(f'{at} has no Callout__Id.')
        elif cid in seen:
            out.append(f'{at} repeats id {cid}.')
        seen.add(cid)
        if c.get('Callout__Number') != i + 1:
            out.append(f'{at} is numbered {c.get("Callout__Number")}, expected {i + 1}.')
        for key in ('Callout__AnchorSuMm', 'Callout__OffsetSuMm'):
            v = c.get(key)
            if not (isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v)):
                out.append(f'{at} {key} is not three numbers in mm.')
        if not isinstance(c.get('Callout__ClientVisible'), bool):
            out.append(f'{at} Callout__ClientVisible is not true or false.')
        uid = c.get('Callout__TargetNodeUid')
        if uid and uid not in labels:
            out.append(f'{at} targets {uid}, which is not a node of this assembly.')
    return out


def _summary(items: list[dict], labels: dict[str, str]) -> list[dict]:
    return [{
        'id'            : c.get('Callout__Id'),
        'number'        : c.get('Callout__Number'),
        'title'         : c.get('Callout__Title'),
        'body'          : c.get('Callout__Body'),
        'anchorSuMm'    : c.get('Callout__AnchorSuMm'),
        'offsetSuMm'    : c.get('Callout__OffsetSuMm'),
        'targetNodeUid' : c.get('Callout__TargetNodeUid'),
        'targetLabel'   : labels.get(c.get('Callout__TargetNodeUid') or '', None),
        'clientVisible' : c.get('Callout__ClientVisible')
    } for c in items]


def _find(items: list[dict], args: dict) -> int:
    cid = (args.get('callout_id') or '').strip()
    num = args.get('number_of')
    if cid:
        for i, c in enumerate(items):
            if c.get('Callout__Id') == cid:
                return i
        raise Na__ToolError(f'No annotation {cid}.', 'List them with vvdl_annotation_list.')
    if num is not None:
        n = int(num)
        if 1 <= n <= len(items):
            return n - 1
        raise Na__ToolError(f'No annotation number {n} (there are {len(items)}).')
    raise Na__ToolError('Name the annotation by callout_id or number_of.')


def _write(rec_file: Path, doc: dict, items: list[dict]) -> None:
    _renumber(items)
    doc['DetailAssembly__Record__Callouts'] = [_canonical(c) for c in items]
    Na__Core.Na__WriteHouseJson(rec_file, doc)


def _target_of(args: dict) -> str:
    return args.get('target') or 'sandbox'

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Data Tools (Record File)
# -----------------------------------------------------------------------------

NA_TARGET_PROPS = {
    'target'            : {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Default sandbox. Real only when Adam asks.'},
    'confirm_real_data' : {'type': 'boolean', 'description': 'Required with target real.'}
}


@Na__Tool(
    'vvdl_annotation_list',
    'List an Assembly\'s Annotations',
    'Lists DetailAssembly__Record__Callouts of an assembly: number, words, anchor and offset (SketchUp Z-up mm), target part and its label, client visibility, plus any rule problems.',
    {
        'vale_id' : {'type': 'string', 'description': 'Assembly Vale__Id, such as 21_1001.'},
        'target'  : {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Default sandbox (read only either way).'}
    },
    required=['vale_id'],
    read_only=True
)
def Na__Tool__AnnotationList(args: dict) -> dict:
    lib_root = Na__Lib._library_root_for(_target_of(args))
    rec_file, doc = _load_assembly(lib_root, str(args['vale_id']).strip())
    raw    = doc.get('DetailAssembly__Record__Callouts') or []
    labels = _node_labels(doc)
    return Na__Result__Data({
        'vale_id'  : args['vale_id'],
        'target'   : _target_of(args),
        'record'   : str(rec_file),
        'count'    : len(raw),
        'items'    : _summary(raw, labels),
        'problems' : _problems(raw, labels)
    })


@Na__Tool(
    'vvdl_annotation_add',
    'Add an Annotation Leader',
    'Adds one annotation to an assembly: anchor on a part (SketchUp Z-up mm), the bubble offset from it, title, body and client visibility. Numbers renumber 1..n.',
    {
        'vale_id'         : {'type': 'string'},
        'title'           : {'type': 'string'},
        'anchor_su_mm'    : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Anchor point [x, y, z] in SketchUp mm (the closed, rest pose).'},
        'body'            : {'type': 'string'},
        'offset_su_mm'    : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Bubble offset from the anchor; default [0, -140, 110].'},
        'target_node_uid' : {'type': 'string', 'description': 'Node__Uid of the part the anchor sits on (checked against the nodes).'},
        'client_visible'  : {'type': 'boolean', 'description': 'Default true: shown on client links.'},
        'number'          : {'type': 'integer', 'description': 'Insert at this number; default last.'},
        **NA_TARGET_PROPS
    },
    required=['vale_id', 'title', 'anchor_su_mm']
)
def Na__Tool__AnnotationAdd(args: dict) -> dict:
    lib_root = Na__Lib._require_write_target(args)
    rec_file, doc = _load_assembly(lib_root, str(args['vale_id']).strip())
    items  = _callouts(doc)
    labels = _node_labels(doc)
    uid = (args.get('target_node_uid') or '').strip() or None
    if uid and uid not in labels:
        raise Na__ToolError(f'{uid} is not a node of {args["vale_id"]}.', 'Pick a Node__Uid from vvdl_library_get or vvdl_select_node.')
    title = _clean(args.get('title'), NA_TITLE_MAX, True) or 'Detail Note'
    next_num = max([_id_number(c.get('Callout__Id')) for c in items] + [0]) + 1
    rec = {
        'Callout__Id'            : f'CAL-{next_num}',
        'Callout__Number'        : 0,
        'Callout__Title'         : title,
        'Callout__Body'          : _clean(args.get('body'), NA_BODY_MAX, False),
        'Callout__AnchorSuMm'    : _tuple(args.get('anchor_su_mm'), 'anchor_su_mm'),
        'Callout__OffsetSuMm'    : _tuple(args.get('offset_su_mm'), 'offset_su_mm') if args.get('offset_su_mm') is not None else list(NA_DEFAULT_OFFSET),
        'Callout__TargetNodeUid' : uid,
        'Callout__ClientVisible' : args.get('client_visible') is not False
    }
    pos = len(items)
    if args.get('number') is not None:
        pos = max(0, min(len(items), int(args['number']) - 1))
    items.insert(pos, rec)
    _write(rec_file, doc, items)
    return Na__Result__Data({'ok': True, 'added': rec['Callout__Id'], 'number': pos + 1, 'target': _target_of(args),
                             'items': _summary(doc['DetailAssembly__Record__Callouts'], labels)})


@Na__Tool(
    'vvdl_annotation_edit',
    'Edit an Annotation Leader',
    'Changes one annotation (by callout_id or number_of): words, anchor, offset, target part, client visibility, or its number (reorders, everything renumbers).',
    {
        'vale_id'         : {'type': 'string'},
        'callout_id'      : {'type': 'string', 'description': 'Such as CAL-3.'},
        'number_of'       : {'type': 'integer', 'description': 'Or the annotation\'s current number.'},
        'title'           : {'type': 'string'},
        'body'            : {'type': 'string'},
        'anchor_su_mm'    : {'type': 'array', 'items': {'type': 'number'}},
        'offset_su_mm'    : {'type': 'array', 'items': {'type': 'number'}},
        'target_node_uid' : {'type': 'string', 'description': 'A Node__Uid, or "" for no target.'},
        'client_visible'  : {'type': 'boolean'},
        'number'          : {'type': 'integer', 'description': 'Move it to this number.'},
        **NA_TARGET_PROPS
    },
    required=['vale_id']
)
def Na__Tool__AnnotationEdit(args: dict) -> dict:
    lib_root = Na__Lib._require_write_target(args)
    rec_file, doc = _load_assembly(lib_root, str(args['vale_id']).strip())
    items  = _callouts(doc)
    labels = _node_labels(doc)
    at     = _find(items, args)
    c      = items[at]
    before = dict(c)
    if args.get('title') is not None:
        c['Callout__Title'] = _clean(args['title'], NA_TITLE_MAX, True) or c.get('Callout__Title') or 'Detail Note'
    if args.get('body') is not None:
        c['Callout__Body'] = _clean(args['body'], NA_BODY_MAX, False)
    if args.get('anchor_su_mm') is not None:
        c['Callout__AnchorSuMm'] = _tuple(args['anchor_su_mm'], 'anchor_su_mm')
    if args.get('offset_su_mm') is not None:
        c['Callout__OffsetSuMm'] = _tuple(args['offset_su_mm'], 'offset_su_mm')
    if args.get('target_node_uid') is not None:
        uid = str(args['target_node_uid']).strip() or None
        if uid and uid not in labels:
            raise Na__ToolError(f'{uid} is not a node of {args["vale_id"]}.')
        c['Callout__TargetNodeUid'] = uid
    if args.get('client_visible') is not None:
        c['Callout__ClientVisible'] = bool(args['client_visible'])
    if args.get('number') is not None:
        items.pop(at)
        items.insert(max(0, min(len(items), int(args['number']) - 1)), c)
    _write(rec_file, doc, items)
    changed = sorted(k for k in NA_CALLOUT_KEYS if before.get(k) != c.get(k))
    return Na__Result__Data({'ok': True, 'edited': c['Callout__Id'], 'changed': changed, 'target': _target_of(args),
                             'items': _summary(doc['DetailAssembly__Record__Callouts'], labels)})


@Na__Tool(
    'vvdl_annotation_delete',
    'Delete an Annotation Leader',
    'Deletes one annotation (by callout_id or number_of); the rest renumber 1..n.',
    {
        'vale_id'    : {'type': 'string'},
        'callout_id' : {'type': 'string'},
        'number_of'  : {'type': 'integer'},
        **NA_TARGET_PROPS
    },
    required=['vale_id'],
    destructive=True
)
def Na__Tool__AnnotationDelete(args: dict) -> dict:
    lib_root = Na__Lib._require_write_target(args)
    rec_file, doc = _load_assembly(lib_root, str(args['vale_id']).strip())
    items  = _callouts(doc)
    labels = _node_labels(doc)
    gone   = items.pop(_find(items, args))
    _write(rec_file, doc, items)
    return Na__Result__Data({'ok': True, 'deleted': gone.get('Callout__Id'), 'title': gone.get('Callout__Title'),
                             'target': _target_of(args), 'items': _summary(doc['DetailAssembly__Record__Callouts'], labels)})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Live Driver (Real Mouse and Keys in Headless Edge)
# -----------------------------------------------------------------------------

def _page():
    page = Na__LiveApp.NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No page is open.', 'Call vvdl_sandbox_start, then vvdl_open with an assembly as AppAdmin or Management.')
    ok = page.evaluate(f'() => Boolean({NA_BRIDGE})')
    if not ok:
        raise Na__ToolError('The annotation editor is not loaded on this page.', 'Open an assembly in the 3D viewer (vvdl_open vale_id=21_1001).')
    return page


def _state(page) -> dict:
    return page.evaluate(f'() => {NA_BRIDGE}.getState()')


def _item(page, callout) -> dict:
    st = _state(page)
    key = str(callout).strip() if callout is not None else ''
    if not key:
        if st.get('selectedId'):
            key = st['selectedId']
        else:
            raise Na__ToolError('Name the annotation (callout: "CAL-3" or 3).')
    for it in st.get('items') or []:
        if it['id'] == key or str(it['number']) == key:
            return it
    raise Na__ToolError(f'No annotation {key} on screen.', 'Read action state for the ids and numbers.')


def _centre(box: dict) -> tuple[float, float]:
    return box['x'] + box['w'] * 0.5, box['y'] + box['h'] * 0.5


def _settle(page, ms: int = 220) -> None:
    page.wait_for_timeout(ms)


def _part_pixel(page, part) -> dict:
    px = page.evaluate(f'(p) => {NA_BRIDGE}.partPixel(p)', str(part))
    if not px:
        raise Na__ToolError(f'Part {part} is not visible on screen.', 'Use a Node__Uid, Node__RefValeId or label from action state, or orbit to it.')
    return px


def _glide(page, x0: float, y0: float, x1: float, y1: float, steps: int = 14) -> None:
    page.mouse.move(x0, y0)
    page.mouse.down()
    page.mouse.move(x0 + (x1 - x0) * 0.15, y0 + (y1 - y0) * 0.15, steps=3)
    page.mouse.move(x1, y1, steps=steps)
    _settle(page, 90)
    page.mouse.up()


def _covered_by(page, x: float, y: float, cid: str, sel: str = '.na-dl-anno-bubble', attr: str = 'annoId') -> str:
    return page.evaluate(
        """([x, y, id, sel, attr]) => {
            const el = document.elementFromPoint(x, y);
            const hit = el && el.closest(sel);
            if (hit && hit.dataset[attr] === id) return '';
            return el ? (el.id ? '#' + el.id : (el.className && el.className.baseVal === undefined ? '.' + String(el.className).split(' ')[0] : el.tagName)) : 'nothing';
        }""",
        [x, y, cid, sel, attr]
    )


def _select(page, callout) -> dict:
    it = _item(page, callout)
    if not it['screen']['visible']:
        raise Na__ToolError(f'Annotation {it["number"]} is off screen.')
    x, y = _centre(it['screen']['bubble'])
    cover = _covered_by(page, x, y, it['id'])
    if cover:
        raise Na__ToolError(f'Annotation {it["number"]}\'s bubble is covered by {cover}; a person could not click it.',
                            'Move the bubble (vvdl_annotation_edit offset_su_mm) or the camera first.')
    if _state(page).get('selectedId') != it['id']:
        page.mouse.click(x, y)
        _settle(page, 480)                                                  # <-- Longer than the double-click window
    return _item(page, it['id'])


def _type_into_focused(page, text: str) -> None:
    page.keyboard.press('Control+A')
    page.keyboard.type(text, delay=8)


def _wait_editing(page, timeout_s: float = 3.0) -> dict:
    end = time.time() + timeout_s
    while time.time() < end:
        st = _state(page)
        if st.get('editingId') and st.get('editingFocused'):
            return st
        _settle(page, 80)
    raise Na__ToolError('The title field did not open.')


def _wait_saved(page, timeout_s: float = 15.0) -> dict:
    end = time.time() + timeout_s
    st = _state(page)
    while time.time() < end:
        st = _state(page)
        if st['save']['state'] == 'error' or (st['save']['state'] != 'saving' and not st['dirty']):
            return st
        _settle(page, 150)
    return st


@Na__Tool(
    'vvdl_annotation_live',
    'Drive the Annotation Editor (Real Mouse and Keys)',
    'Presses the real annotation UI in headless Edge, as a person would. Actions: state, arm (key N), add (hover a part, click, type the title, Enter; cancel: true presses Esc instead), '
    'select (click the bubble), deselect (click empty space), drag_bubble (dx, dy px), drag_anchor (onto to_part, or dx, dy px), edit (double-click, type, Enter; body in the card), '
    'toggle_visible (the card\'s client button), renumber (the card\'s up and down to number), delete (Delete key), undo (Ctrl+Z), redo (Ctrl+Y), '
    'save (click Save Annotations and wait), press (any keys, such as Control+s or Escape), restore_draft and discard_draft (the bar\'s draft offer), '
    'reload (reload the page and read back; unsaved edits come back as a draft offer).',
    {
        'action'      : {'type': 'string', 'enum': ['state', 'arm', 'add', 'select', 'deselect', 'drag_bubble', 'drag_anchor', 'edit',
                                                    'toggle_visible', 'renumber', 'delete', 'undo', 'redo', 'save', 'press',
                                                    'restore_draft', 'discard_draft', 'reload']},
        'callout'     : {'type': 'string', 'description': 'CAL-3 or its number; default the selected one.'},
        'part'        : {'type': 'string', 'description': 'add: the part to click (Node__Uid, Node__RefValeId or label).'},
        'to_part'     : {'type': 'string', 'description': 'drag_anchor: the part to drop the anchor on.'},
        'title'       : {'type': 'string'},
        'body'        : {'type': 'string'},
        'number'      : {'type': 'integer', 'description': 'renumber: the new number.'},
        'dx'          : {'type': 'number', 'description': 'Screen pixels to drag right.'},
        'dy'          : {'type': 'number', 'description': 'Screen pixels to drag down.'},
        'cancel'      : {'type': 'boolean', 'description': 'add: press Esc instead of Enter (nothing must be left behind).'},
        'keys'        : {'type': 'string', 'description': 'press: Playwright key names, such as Control+s, Escape or Tab.'},
        'save_path'   : {'type': 'string', 'description': 'Write a PNG of the page after the action.'},
        'return_image': {'type': 'boolean', 'description': 'Return the PNG too (default false).'}
    },
    required=['action']
)
def Na__Tool__AnnotationLive(args: dict) -> dict:
    page   = _page()
    action = args['action']
    note   = ''

    if action == 'state':
        pass

    elif action == 'arm':
        page.keyboard.press('n')
        _settle(page)

    elif action == 'add':
        if not args.get('part'):
            raise Na__ToolError('add needs part (a Node__Uid, Node__RefValeId or label).')
        if not _state(page).get('armed'):
            page.keyboard.press('n')
            _settle(page)
        if not _state(page).get('armed'):
            raise Na__ToolError('The add tool did not arm.', 'Read action state: editable and readOnlyReason.')
        px = _part_pixel(page, args['part'])
        page.mouse.move(px['x'] - 30, px['y'] - 20)
        page.mouse.move(px['x'], px['y'], steps=10)
        _settle(page, 160)
        page.mouse.down()
        page.mouse.up()
        _wait_editing(page)
        if args.get('cancel'):
            if args.get('title'):
                _type_into_focused(page, str(args['title']))
            page.keyboard.press('Escape')
            note = 'Esc pressed: the new annotation must be gone.'
        else:
            if args.get('title'):
                _type_into_focused(page, str(args['title']))
            page.keyboard.press('Enter')
            _settle(page)
            if args.get('body') is not None:
                body_el = page.locator('.na-dl-anno-card__body')
                body_el.click()
                _type_into_focused(page, str(args['body']))
                page.keyboard.press('Tab')
                _settle(page)

    elif action == 'select':
        _select(page, args.get('callout'))

    elif action == 'deselect':
        px = page.evaluate(f'() => {NA_BRIDGE}.emptyPixel()')
        if not px:
            raise Na__ToolError('No empty spot on the stage to click.')
        page.mouse.click(px['x'], px['y'])
        _settle(page)

    elif action == 'drag_bubble':
        it = _select(page, args.get('callout'))
        x, y = _centre(it['screen']['bubble'])
        _glide(page, x, y, x + float(args.get('dx') or 0), y + float(args.get('dy') or 0))
        _settle(page)

    elif action == 'drag_anchor':
        it = _select(page, args.get('callout'))
        ax, ay = it['screen']['anchor']['x'], it['screen']['anchor']['y']
        cover = _covered_by(page, ax, ay, it['id'], '.na-dl-anno-anchor', 'annoAnchorId')
        if cover:
            raise Na__ToolError(f'Annotation {it["number"]}\'s anchor is covered by {cover}.')
        if args.get('to_part'):
            px = _part_pixel(page, args['to_part'])
            tx, ty = px['x'], px['y']
        else:
            tx, ty = ax + float(args.get('dx') or 0), ay + float(args.get('dy') or 0)
        _glide(page, ax, ay, tx, ty, steps=18)
        _settle(page)

    elif action == 'edit':
        it = _select(page, args.get('callout'))
        if args.get('title') is not None:
            x, y = _centre(it['screen']['bubble'])
            page.mouse.dblclick(x, y)
            _wait_editing(page)
            _type_into_focused(page, str(args['title']))
            page.keyboard.press('Enter')
            _settle(page)
        if args.get('body') is not None:
            body_el = page.locator('.na-dl-anno-card__body')
            body_el.click()
            _type_into_focused(page, str(args['body']))
            page.keyboard.press('Tab')
            _settle(page)

    elif action == 'toggle_visible':
        _select(page, args.get('callout'))
        page.locator('.na-dl-anno-card__visible').click()
        _settle(page)

    elif action == 'renumber':
        it = _select(page, args.get('callout'))
        want = int(args.get('number') or it['number'])
        for _ in range(abs(want - it['number'])):
            sel = '.na-dl-anno-card__later' if want > it['number'] else '.na-dl-anno-card__earlier'
            page.locator(sel).click()
            _settle(page, 120)

    elif action == 'delete':
        _select(page, args.get('callout'))
        page.keyboard.press('Delete')
        _settle(page)

    elif action == 'undo':
        page.keyboard.press('Control+z')
        _settle(page)

    elif action == 'redo':
        page.keyboard.press('Control+y')
        _settle(page)

    elif action == 'save':
        btn = page.locator('.na-dl-anno-bar__save')
        if not btn.is_visible():
            raise Na__ToolError('Save Annotations is not on screen (nothing to save, or not editable).', 'Read action state: dirty, editable.')
        btn.click()
        st = _wait_saved(page)
        note = f'save state {st["save"]["state"]}'

    elif action == 'press':
        if not args.get('keys'):
            raise Na__ToolError('press needs keys, such as Control+s.')
        page.keyboard.press(str(args['keys']))
        _settle(page, 300)

    elif action in ('restore_draft', 'discard_draft'):
        sel = '.na-dl-anno-bar__restore' if action == 'restore_draft' else '.na-dl-anno-bar__discard'
        el = page.locator(sel)
        if not el.is_visible():
            raise Na__ToolError('No draft is on offer.', 'A draft is offered when a detail reopens with unsaved annotation edits.')
        el.click()
        _settle(page)

    elif action == 'reload':
        def _leave(d) -> None:
            try:
                d.accept()                                                  # <-- The leaving warning: a person chose Leave
            except Exception:
                pass                                                        # <-- Already handled by Playwright's own default
        page.once('dialog', _leave)
        page.reload(wait_until='domcontentloaded', timeout=45000)
        end = time.time() + 45.0
        while time.time() < end:
            ready = page.evaluate(
                f"() => Boolean({NA_BRIDGE}) && window.__Na__DetailLibrary__McpBridge && window.__Na__DetailLibrary__McpBridge.getState().meshCount > 0"
            )
            if ready:
                break
            _settle(page, 350)
        _settle(page, 600)

    state  = _state(page)
    images = None
    shot   = None
    if args.get('save_path') or args.get('return_image'):
        png = page.screenshot(type='png')
        if args.get('save_path'):
            shot = Path(args['save_path'])
            shot.parent.mkdir(parents=True, exist_ok=True)
            shot.write_bytes(png)
        if args.get('return_image'):
            images = [(base64.b64encode(png).decode('ascii'), 'image/png')]
    return Na__Result__Data({
        'action'        : action,
        'note'          : note,
        'state'         : state,
        'savedPath'     : str(shot) if shot else None,
        'browserErrors' : list(Na__LiveApp.NA_STATE.get('errors') or [])
    }, images=images)

# endregion -------------------------------------------------------------------
