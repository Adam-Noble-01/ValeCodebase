#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - PYTHON SERVER - CORE
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Server__Core__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Shared paths, tool registry, result builders, house-style JSON
#              writer, VirtualServerManager gateway runner, and SketchUp 2027
#              TCP bridge client for the ValeVision Detail Library MCP server
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import ctypes
import glob
import importlib
import importlib.util
import json
import os
import re
import socket
import subprocess
import sys
import uuid
from pathlib import Path

NA_HERE              = Path(__file__).resolve().parent
NA_APP_DIR           = NA_HERE.parent
NA_MIRROR_DIR        = NA_APP_DIR.parent
NA_OBJ_LIB_DIR       = NA_APP_DIR / '10__ObjectLibrary__ValeStandards'
NA_API_CORE_FILE     = NA_MIRROR_DIR / 'Server__Api' / 'Api__ValeVision__DetailLibrary' / 'DetailLibrary__Api__Core__.py'
NA_BUILD_UTIL_FILE   = NA_APP_DIR / '60__Dev__WebBuildUtils' / 'DetailLibrary__BuildUtil__ObjectLibrary__.py'
NA_TEST_SERVER_FILE  = NA_APP_DIR / 'DetailLibrary__TestServer__LocalServer__.py'
NA_DEVLOG_FILE       = NA_APP_DIR / 'DetailLibrary__DEVLOG__.md'
NA_ENGINE_FILE       = NA_MIRROR_DIR.parent / 'Vale__VirtualServerManager' / 'VirtualServerManager__SyncEngine__.py'
NA_AGENTS_DIR        = Path(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')) / 'VVDL_SB'
NA_SU_PLUGINS_2027   = Path(os.environ.get('APPDATA') or '') / 'SketchUp' / 'SketchUp 2027' / 'SketchUp' / 'Plugins'
NA_SU_CONN_DIR       = NA_SU_PLUGINS_2027 / 'Na__SketchUpMcp__Modules__' / '91__UserConfig__LocalOnly' / 'Connections'

NA_DEFAULT_PORT      = 8046
NA_FORBIDDEN_PORTS   = {
    8020: 'the Server Manager',
    8030: 'the shared Vale dev server',
    8031: 'the Lantern Designer testing server',
    8032: 'the ValeVision 3D testing server',
    8033: 'Adam\'s Detail Library testing server'
}


# -----------------------------------------------------------------------------
# REGION | Errors and Results
# -----------------------------------------------------------------------------

class Na__ToolError(Exception):
    def __init__(self, message: str, hint: str = ''):
        super().__init__(message)
        self.na_message = message
        self.na_hint = hint


def Na__Result__Data(data: dict, images: list[tuple[str, str]] | None = None) -> dict:
    content = [{'type': 'text', 'text': json.dumps(data, indent=2, ensure_ascii=False)}]
    for img_b64, mime in (images or []):
        content.append({'type': 'image', 'data': img_b64, 'mimeType': mime})
    return {'content': content, 'isError': False}


def Na__Result__Error(message: str, hint: str = '') -> dict:
    text = message + ('\nWhat to do: ' + hint if hint else '')
    return {'content': [{'type': 'text', 'text': text}], 'isError': True}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Tool Registry
# -----------------------------------------------------------------------------

NA_TOOLS: dict[str, dict] = {}
NA_KEPT: dict[str, dict]  = {}
NA_NOTIFY_TOOLS_CHANGED   = None


def Na__Keep(name: str, default: dict) -> dict:
    return NA_KEPT.setdefault(name, default)


def Na__Tool(name: str, title: str, description: str, properties: dict | None = None,
             required: list[str] | None = None, read_only: bool = False, destructive: bool = False):
    def register(handler):
        NA_TOOLS[name] = {
            'definition': {
                'name'        : name,
                'title'       : title,
                'description' : description,
                'inputSchema' : {
                    'type'                 : 'object',
                    'properties'           : properties or {},
                    'required'             : required or [],
                    'additionalProperties' : False
                },
                'annotations' : {
                    'readOnlyHint'    : bool(read_only),
                    'destructiveHint' : bool(destructive),
                    'idempotentHint'  : bool(read_only),
                    'openWorldHint'   : False
                }
            },
            'handler': handler
        }
        return handler
    return register


def Na__Tool__CheckArguments(definition: dict, arguments: dict) -> None:
    if not isinstance(arguments, dict):
        raise Na__ToolError('Tool arguments must be a JSON object.')
    schema = definition.get('inputSchema') or {}
    props  = schema.get('properties') or {}
    for req in (schema.get('required') or []):
        if req not in arguments or arguments[req] is None:
            raise Na__ToolError(f"Missing required argument '{req}'.")
    unknown = [k for k in arguments if k not in props]
    if unknown:
        raise Na__ToolError(f"Unknown argument(s): {', '.join(unknown)}.", f"Allowed: {', '.join(sorted(props))}")


def Na__Tools__Reload() -> dict:
    before = set(NA_TOOLS)
    files  = sorted(p.stem for p in NA_HERE.glob('Na__DetailLibraryMcp__Tools__*.py'))
    saved  = dict(NA_TOOLS)
    NA_TOOLS.clear()
    try:
        for mod_name in files:
            if mod_name in sys.modules:
                importlib.reload(sys.modules[mod_name])
            else:
                importlib.import_module(mod_name)
    except Exception as exc:
        NA_TOOLS.clear()
        NA_TOOLS.update(saved)
        raise Na__ToolError(f'Tool reload failed ({type(exc).__name__}: {exc}). Previous tools kept.')
    if NA_NOTIFY_TOOLS_CHANGED:
        NA_NOTIFY_TOOLS_CHANGED()
    return {
        'tools'   : len(NA_TOOLS),
        'added'   : sorted(set(NA_TOOLS) - before),
        'removed' : sorted(before - set(NA_TOOLS)),
        'files'   : files
    }

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | App Version, House JSON, Server Engine & SketchUp Bridge
# -----------------------------------------------------------------------------

def Na__App__Version() -> str:
    try:
        for ln in NA_DEVLOG_FILE.read_text(encoding='utf-8').splitlines():
            m = re.match(r'## ValeVision Detail Library v(\S+)', ln)
            if m:
                return m.group(1)
    except Exception:
        pass
    return '0.1.0'


def _load_api_core():
    spec = importlib.util.spec_from_file_location('vvdl_api_core_shared', NA_API_CORE_FILE)
    mod  = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_API_CORE = None


def Na__FsPath(path: Path | str) -> Path:
    global _API_CORE
    if _API_CORE is None:
        _API_CORE = _load_api_core()
    return _API_CORE.fs_path(path)


def Na__ReadJson(path: Path) -> dict:
    fp = Na__FsPath(path)
    return json.loads(fp.read_text(encoding='utf-8'))


def Na__WriteHouseJson(path: Path, data: dict) -> None:
    global _API_CORE
    if _API_CORE is None:
        _API_CORE = _load_api_core()
    _API_CORE.write_json_atomic(path, data, house_style=True)


def Na__Engine__Run(args_list: list[str], timeout_s: int = 120) -> tuple[int, str]:
    if not NA_ENGINE_FILE.is_file():
        return 1, f'SyncEngine not found at {NA_ENGINE_FILE}'
    flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    proc = subprocess.run(
        [sys.executable, '-B', str(NA_ENGINE_FILE), *args_list],
        cwd=str(NA_ENGINE_FILE.parent),
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding='utf-8',
        errors='replace',
        timeout=timeout_s,
        creationflags=flags
    )
    out = ((proc.stdout or '') + (proc.stderr or '')).strip()
    return proc.returncode, out


def _pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if sys.platform == 'win32':
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x1000, False, int(pid))
        if not handle:
            return False
        try:
            code = ctypes.c_ulong()
            if not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return False
            return code.value == 259
        finally:
            kernel32.CloseHandle(handle)
    return False


def Na__SketchUp__ListWindows() -> list[dict]:
    if not NA_SU_CONN_DIR.is_dir():
        return []
    live = []
    for fpath in sorted(glob.glob(str(NA_SU_CONN_DIR / 'Na__SketchUpMcp__Connection__*.json'))):
        try:
            info = json.loads(Path(fpath).read_text(encoding='utf-8'))
            pid  = int(info.get('pid') or 0)
            port = int(info.get('port') or 0)
            if not _pid_alive(pid) or port <= 0:
                continue
            live.append({
                'pid'             : pid,
                'port'            : port,
                'token'           : info.get('token', ''),
                'sketchupVersion' : info.get('sketchup_version', ''),
                'startedAt'       : info.get('started_at', '')
            })
        except Exception:
            continue
    return live


def Na__SketchUp__BuildRubyRequest(token: str, ruby_code: str, transaction: bool = False) -> dict:
    return {
        'id'      : str(uuid.uuid4()),
        'token'   : token,
        'command' : 'ruby_eval',
        'params'  : {'code': ruby_code, 'transaction': bool(transaction)}
    }


def Na__SketchUp__CallRuby(ruby_code: str, pid: int | None = None, timeout_s: float = 60.0, transaction: bool = False) -> dict:
    windows = Na__SketchUp__ListWindows()
    if not windows:
        raise Na__ToolError(
            'No running SketchUp 2027 window with Na SketchUp MCP bridge was found.',
            'Open SketchUp 2027 (with Na Noble3d Modelling Tools and Na SketchUp MCP loaded) and try again.'
        )
    if pid is not None:
        chosen = next((w for w in windows if w['pid'] == int(pid)), None)
        if chosen is None:
            avail = ', '.join(str(w['pid']) for w in windows)
            raise Na__ToolError(
                f'SketchUp window with pid {pid} was not found among live bridge windows ({avail}).',
                'Call vvdl_status to inspect live SketchUp PIDs and pass a running pid.'
            )
    else:
        chosen = windows[-1]
    req = Na__SketchUp__BuildRubyRequest(chosen['token'], ruby_code, transaction=transaction)
    payload = (json.dumps(req, ensure_ascii=True) + '\n').encode('utf-8')
    with socket.create_connection(('127.0.0.1', chosen['port']), timeout=3.0) as sock:
        sock.settimeout(timeout_s)
        sock.sendall(payload)
        buf = b''
        while b'\n' not in buf:
            chunk = sock.recv(65536)
            if not chunk:
                break
            buf += chunk
    line = buf.split(b'\n', 1)[0].decode('utf-8', errors='replace')
    reply = json.loads(line) if line.strip() else {}
    if not reply.get('ok'):
        err = reply.get('error') or {}
        raise Na__ToolError(
            f"SketchUp bridge refused call: {err.get('message') or reply}",
            err.get('hint') or 'Run Reload Plugin Data in SketchUp if Component Editor Tools was updated.'
        )
    res = reply.get('result') or {}
    if isinstance(res, dict) and 'value' in res:
        return res['value']
    return res or reply

# endregion -------------------------------------------------------------------
