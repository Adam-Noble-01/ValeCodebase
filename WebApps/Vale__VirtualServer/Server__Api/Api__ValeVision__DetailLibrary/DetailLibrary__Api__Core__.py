#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API CORE HELPERS
# =============================================================================
#
# FILE       : DetailLibrary__Api__Core__.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Shared filesystem paths, atomic house-style JSON writes, private
#              X-Accel-Redirect file streaming, and permission helpers for the
#              ValeVision Detail Library Flask service
# CREATED    : 01-Dec-2026
#
# DESCRIPTION:
# - Resolves VALE_ROOT (/srv/vale on the VPS, or WebApps/Vale__VirtualServer on
#   Adam's PC) and fences every path inside Vale__ValeVision__DetailLibrary.
# - Writes JSON atomically (0664 mode so www-data nginx can serve public files
#   and read internal files) in Adam's columnified house style.
# - Streams private source files (ServerData__SourceCadFiles/*.skp, *.dxf)
#   through X-Accel-Redirect: /_internal/... on nginx, or send_file locally.
#
# =============================================================================

from __future__ import annotations

import json
import math
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from flask import Response, send_file


# -----------------------------------------------------------------------------
# REGION | Paths and Constants
# -----------------------------------------------------------------------------

MIRROR_ROOT = Path(__file__).resolve().parents[2].resolve()


def vale_root() -> Path:
    return Path(os.environ.get('VALE_ROOT') or MIRROR_ROOT).resolve()


def app_dir() -> Path:
    return vale_root() / 'Vale__ValeVision__DetailLibrary'


def object_library_dir() -> Path:
    sandbox_ol = app_dir() / '10__ObjectLibrary__ValeStandards'
    if fs_path(sandbox_ol / 'ObjectLibrary__MasterIndex__.json').is_file():
        return sandbox_ol
    return MIRROR_ROOT / 'Vale__ValeVision__DetailLibrary' / '10__ObjectLibrary__ValeStandards'


def userdata_dir() -> Path:
    return app_dir() / '50__UserData__DetailLibrary'


def shares_dir() -> Path:
    return userdata_dir() / 'UserData__ShareLinks'


def demos_dir() -> Path:
    return userdata_dir() / 'UserData__CustomDemos'


VALE_ID_PATTERN   = re.compile(r'^(?:[0-9]{2}_[0-9]{4}|RES-[A-Z0-9-]+|CMP-[A-Z0-9-]+|PRD-[A-Z0-9-]+|PRF-[A-Z0-9-]+|ASM-[A-Z0-9-]+|FAM-[A-Z0-9-]+)$')
DEMO_ID_PATTERN   = re.compile(r'^DMO-[A-Z0-9_-]{3,48}$')
SAFE_FILE_PATTERN = re.compile(r'^[A-Za-z0-9_.\-]{1,180}$')

AUTHOR_LEVEL      = os.environ.get('VALEDETAILLIBRARY_AUTHOR_LEVEL') or 'Management'
SHARE_LEVEL       = 'Employee'
READ_LEVEL        = 'Affiliate'

# Keys stripped when answering a Client Share Link read
CLIENT_STRIP_IDENTITY_KEYS = ('Identity__ApprovedBy', 'Identity__Departments')

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Safety and Atomic House-Style JSON
# -----------------------------------------------------------------------------

def utc_iso() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z'


def today_uk() -> str:
    return datetime.now(timezone.utc).strftime('%d-%b-%Y')


def fs_path(path: Path | str) -> Path:
    """Return a Windows extended-length (\\\\?\\) Path when >= 230 chars so MAX_PATH never fails."""
    raw = str(path)
    if os.name != 'nt':
        return Path(raw)
    if raw.startswith('\\\\?\\'):
        return Path(raw)
    abs_str = os.path.abspath(raw)
    if len(abs_str) < 230:
        return Path(abs_str)
    if abs_str.startswith('\\\\'):
        return Path('\\\\?\\UNC\\' + abs_str[2:])
    return Path('\\\\?\\' + abs_str)


def strip_long_prefix(path: Path | str) -> Path:
    raw = str(path)
    if os.name == 'nt':
        if raw.startswith('\\\\?\\UNC\\'):
            return Path('\\\\' + raw[8:])
        if raw.startswith('\\\\?\\'):
            return Path(raw[4:])
    return Path(raw)


def walk_matching(root: Path, suffix: str) -> list[Path]:
    """Windows MAX_PATH-safe recursive walk returning logical Path objects ending with suffix."""
    if not fs_path(root).is_dir():
        return []
    walk_root = os.path.abspath(str(strip_long_prefix(root)))
    if os.name == 'nt' and not walk_root.startswith('\\\\?\\'):
        walk_root = ('\\\\?\\UNC\\' + walk_root[2:]) if walk_root.startswith('\\\\') else ('\\\\?\\' + walk_root)
    hits: list[Path] = []
    for dirpath, _dirnames, filenames in os.walk(walk_root):
        for fn in filenames:
            if fn.endswith(suffix):
                hits.append(strip_long_prefix(os.path.join(dirpath, fn)))
    return sorted(hits)


def list_dir_matching(dir_path: Path, exts: tuple[str, ...]) -> list[Path]:
    """Windows MAX_PATH-safe single-folder scan returning sorted logical Path objects."""
    fp = fs_path(dir_path)
    if not fp.is_dir():
        return []
    base = strip_long_prefix(dir_path)
    lowered = tuple(e.lower() for e in exts)
    hits: list[Path] = []
    for entry in os.listdir(str(fp)):
        if entry.lower().endswith(lowered):
            cand = base / entry
            if fs_path(cand).is_file():
                hits.append(cand)
    return sorted(hits)


def is_inside(child: Path, parent: Path) -> bool:
    try:
        strip_long_prefix(child).resolve().relative_to(strip_long_prefix(parent).resolve())
        return True
    except ValueError:
        return False


def _is_inline_scalar_list(val: list) -> bool:
    if len(val) > 12:
        return False
    if not all(isinstance(x, (int, float, str, bool)) or x is None for x in val):
        return False
    rendered = '[' + ', '.join(json.dumps(x, ensure_ascii=False) for x in val) + ']'
    return len(rendered) <= 110


def _is_compact_flat_dict(val: dict) -> bool:
    if not val or len(val) > 5:
        return False
    if not all(isinstance(v, (int, float, str, bool)) or v is None for v in val.values()):
        return False
    rendered = '{ ' + ', '.join(f'{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in val.items()) + ' }'
    return len(rendered) <= 120


def format_house_json(data: Any, indent: int = 0, is_root: bool = True) -> str:
    pad = ' ' * indent
    inner_pad = ' ' * (indent + 4)

    if isinstance(data, dict):
        if not data:
            return '{}'
        if not is_root and indent >= 8 and _is_compact_flat_dict(data):
            return '{ ' + ', '.join(f'{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in data.items()) + ' }'

        keys = list(data.keys())
        aligned_keys = []
        for k in keys:
            v = data[k]
            if is_root:
                continue
            if isinstance(v, dict) and v and not (indent + 4 >= 8 and _is_compact_flat_dict(v)):
                continue
            aligned_keys.append(k)

        col_width = max((len(json.dumps(k, ensure_ascii=False)) for k in aligned_keys), default=0)
        lines = ['{']
        for idx, k in enumerate(keys):
            v = data[k]
            k_str = json.dumps(k, ensure_ascii=False)
            comma = ',' if idx < len(keys) - 1 else ''
            v_str = format_house_json(v, indent + 4, is_root=False)
            if k in aligned_keys:
                gap = ' ' * max(1, col_width - len(k_str) + 1)
                lines.append(f'{inner_pad}{k_str}{gap}: {v_str}{comma}')
            else:
                lines.append(f'{inner_pad}{k_str}: {v_str}{comma}')
            if is_root and idx < len(keys) - 1:
                lines.append('')
        lines.append(f'{pad}}}')
        return '\n'.join(lines)

    if isinstance(data, list):
        if not data:
            return '[]'
        if _is_inline_scalar_list(data):
            return '[' + ', '.join(json.dumps(x, ensure_ascii=False) for x in data) + ']'
        lines = ['[']
        for idx, item in enumerate(data):
            comma = ',' if idx < len(data) - 1 else ''
            lines.append(f'{inner_pad}{format_house_json(item, indent + 4, is_root=False)}{comma}')
        lines.append(f'{pad}]')
        return '\n'.join(lines)

    if isinstance(data, float) and math.isfinite(data) and abs(data - round(data, 4)) < 1e-9:
        rounded = round(data, 4)
        return f'{int(rounded)}.0' if rounded == int(rounded) else str(rounded)

    return json.dumps(data, ensure_ascii=False)


def write_bytes_atomic(path: Path, payload: bytes) -> None:
    target = fs_path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f'.{target.name}.', suffix='.tmp', dir=str(target.parent))
    tmp_path = fs_path(tmp_name)
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(payload)
        try:
            os.chmod(tmp_path, 0o664)                                           # <-- Readable by nginx www-data on Linux VPS
        except OSError:
            pass
        os.replace(tmp_path, target)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def write_json_atomic(path: Path, doc: dict, house_style: bool = True) -> None:
    if house_style:
        text = format_house_json(doc, indent=0, is_root=True) + '\n'
    else:
        text = json.dumps(doc, indent=4, ensure_ascii=False) + '\n'
    write_bytes_atomic(path, text.encode('utf-8'))


def read_json_file(path: Path) -> dict | None:
    fp = fs_path(path)
    if not fp.is_file():
        return None
    return json.loads(fp.read_text(encoding='utf-8'))


def send_private_file(file_path: Path, download_name: str | None = None) -> Response:
    root = vale_root()
    fp = fs_path(file_path)
    if not fp.is_file() or not (is_inside(file_path, root) or is_inside(file_path, MIRROR_ROOT)):
        return Response(json.dumps({'ok': False, 'error': 'file not found'}), status=404, mimetype='application/json')

    if os.environ.get('VALE_ACCEL_REDIRECT') == '1':
        rel = strip_long_prefix(file_path).resolve().relative_to(root).as_posix()
        resp = Response(b'', status=200)
        resp.headers['X-Accel-Redirect'] = f'/_internal/{rel}'
        resp.headers['Cache-Control'] = 'private, no-store'
        if download_name:
            resp.headers['Content-Disposition'] = f'attachment; filename="{download_name}"'
        return resp

    resp = send_file(str(fp), as_attachment=bool(download_name), download_name=download_name, conditional=True)
    resp.headers['Cache-Control'] = 'private, no-store'
    return resp

# endregion -------------------------------------------------------------------
