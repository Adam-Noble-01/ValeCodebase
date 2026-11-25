# =============================================================================
# VALE LANTERN DESIGNER MCP - TOOLS - LOCAL TESTING SERVER
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Tools__Testing__.py
# PURPOSE    : Start, inspect, smoke-test, clear, and stop an isolated agent
#              instance of VghLantern__TestServer__LocalServer__.py without
#              ever touching Adam's port 8031 or other house servers.
# CREATED    : 25-Nov-2026
#
# =============================================================================

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import Na__LanternDesignerMcp__Server__Core__ as Na__Core

NA_STATE = Na__Core.Na__Keep('testing_server', {'processes': {}})


# -----------------------------------------------------------------------------
# REGION | Helpers
# -----------------------------------------------------------------------------

def Na__Testing__CheckPort(port, allow_adams_readonly=False):
    port = int(port)
    if port in Na__Core.NA_FORBIDDEN_PORTS:
        if allow_adams_readonly and port == 8031:
            return port
        raise Na__Core.Na__ToolError(
            'Refused: port %d is %s.' % (port, Na__Core.NA_FORBIDDEN_PORTS[port]),
            'Use an agent port such as %d.' % Na__Core.NA_DEFAULT_TEST_PORT,
        )
    return port


def Na__Testing__HttpStatus(port):
    url = 'http://127.0.0.1:%d/_testserver/api/status' % int(port)
    try:
        with urllib.request.urlopen(url, timeout=5) as res:
            if res.status != 200:
                return None
            data = json.loads(res.read().decode('utf-8'))
            if isinstance(data, dict) and isinstance(data.get('Server'), dict):
                if isinstance(data.get('Sandbox'), dict):
                    data['Sandbox'].pop('Password', None)                       # <-- Never expose sandbox password
                return data
    except (urllib.error.URLError, OSError, ValueError):
        return None
    return None


def Na__Testing__ShutdownAll():
    """Stop any testing servers started by this MCP process on exit."""
    for port, proc in list(NA_STATE['processes'].items()):
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
            except OSError:
                pass
        NA_STATE['processes'].pop(port, None)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Testing Server Tools
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_test_status',
    title='Lantern Testing Server Status',
    description='Check whether a Lantern Designer testing server is running on the given port and return its redacted status (never prints sandbox passwords). Read-only inspection is allowed on Adam\'s port 8031 as well as agent ports.',
    properties={
        'port': {'type': 'integer', 'description': 'Port to inspect (default: 8039).'},
    },
    required=[],
    read_only=True,
)
def Na__Tool__TestStatus(args):
    port = Na__Testing__CheckPort(args.get('port') or Na__Core.NA_DEFAULT_TEST_PORT, allow_adams_readonly=True)
    status = Na__Testing__HttpStatus(port)
    return Na__Core.Na__Result__Data({
        'port': port,
        'running': status is not None,
        'status': status,
    })


@Na__Core.Na__Tool(
    name='vgh_lantern_test_start',
    title='Start Isolated Lantern Testing Server',
    description='Launch an isolated agent copy of VghLantern__TestServer__LocalServer__.py in sandbox mode (default port 8039). Refuses ports 8020, 8030, 8031, and 8032.',
    properties={
        'port': {'type': 'integer', 'description': 'Agent port (default: 8039).'},
        'reset_sandbox': {'type': 'boolean', 'description': 'Rebuild the sandbox copy from the Master Library before starting.'},
        'no_reload': {'type': 'boolean', 'description': 'Disable the file-watch auto-reloader (default: true).'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__TestStart(args):
    port = Na__Testing__CheckPort(args.get('port') or Na__Core.NA_DEFAULT_TEST_PORT, allow_adams_readonly=False)
    existing = Na__Testing__HttpStatus(port)
    if existing:
        return Na__Core.Na__Result__Data({
            'port': port,
            'alreadyRunning': True,
            'url': existing['Server']['Url'],
            'status': existing,
        })

    if not Na__Core.NA_TEST_SERVER_FILE.is_file():
        raise Na__Core.Na__ToolError('Testing server file missing: %s' % Na__Core.NA_TEST_SERVER_FILE)

    work_dir = Na__Core.NA_AGENTS_ROOT / ('port_%d' % port)
    work_dir.mkdir(parents=True, exist_ok=True)
    log_path = work_dir / 'server.log'
    sandbox_dir = work_dir / 'Sandbox'

    cmd = [
        sys.executable, '-B', str(Na__Core.NA_TEST_SERVER_FILE),
        '--port', str(port), '--no-browser',
        '--sandbox-root', str(sandbox_dir),
    ]
    if args.get('reset_sandbox'):
        cmd.append('--reset-sandbox')
    if args.get('no_reload', True) is not False:
        cmd.append('--no-reload')

    log_handle = open(log_path, 'w', encoding='utf-8')
    proc = subprocess.Popen(
        cmd, cwd=str(Na__Core.NA_APP_DIR),
        stdout=log_handle, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
    )
    NA_STATE['processes'][port] = proc

    deadline = time.time() + 90
    status = None
    while time.time() < deadline:
        if proc.poll() is not None:
            break
        status = Na__Testing__HttpStatus(port)
        if status:
            break
        time.sleep(1.0)

    log_handle.close()
    if not status:
        tail = log_path.read_text(encoding='utf-8', errors='replace')[-2000:] if log_path.is_file() else ''
        raise Na__Core.Na__ToolError('Testing server did not answer on port %d.' % port, tail)

    return Na__Core.Na__Result__Data({
        'port': port,
        'pid': proc.pid,
        'url': status['Server']['Url'],
        'log': str(log_path),
        'status': status,
    })


@Na__Core.Na__Tool(
    name='vgh_lantern_test_stop',
    title='Stop Isolated Lantern Testing Server',
    description='Stop an agent Lantern Designer testing server on the given port. Refuses ports 8020, 8030, 8031, and 8032.',
    properties={
        'port': {'type': 'integer', 'description': 'Agent port to stop (default: 8039).'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__TestStop(args):
    port = Na__Testing__CheckPort(args.get('port') or Na__Core.NA_DEFAULT_TEST_PORT, allow_adams_readonly=False)
    proc = NA_STATE['processes'].pop(port, None)
    if proc is not None and proc.poll() is None:
        if os.name == 'nt':
            subprocess.run(['taskkill', '/PID', str(proc.pid), '/T', '/F'], capture_output=True)
        else:
            proc.terminate()
    time.sleep(1.0)
    still_up = Na__Testing__HttpStatus(port) is not None
    return Na__Core.Na__Result__Data({
        'port': port,
        'stopped': not still_up,
    })

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
