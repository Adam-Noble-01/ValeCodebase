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
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

import Na__LanternDesignerMcp__Server__Core__ as Na__Core

NA_STATE = Na__Core.Na__Keep('testing_server', {'processes': {}})
NA_SANDBOX_LEVELS = ('AppAdmin', 'Management', 'Employee', 'Affiliate')
NA_SMOKE_SCRIPT_GUESSES = (
    Path(r'd:\08__Cloud__Repo__AgentSkills__Private\63-vgh-lantern-designer-development-expert\vgh-lantern-designer-development-expert\scripts\lantern_test_server.py'),
    Path.home() / '.claude' / 'skills' / 'vgh-lantern-designer-development-expert' / 'scripts' / 'lantern_test_server.py',
)
NA_PROBE_SCRIPT_GUESSES = (
    Path(r'd:\08__Cloud__Repo__AgentSkills__Private\63-vgh-lantern-designer-development-expert\vgh-lantern-designer-development-expert\scripts\lantern_geometry_probe.cjs'),
    Path.home() / '.claude' / 'skills' / 'vgh-lantern-designer-development-expert' / 'scripts' / 'lantern_geometry_probe.cjs',
)
NA_DEVCHECKS_DIR = Na__Core.NA_APP_DIR / '60__Dev__WebBuildUtils'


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


def Na__Testing__SmokeScriptPath():
    env_path = os.environ.get('NA_LANTERN_TEST_SCRIPT')
    if env_path and Path(env_path).is_file():
        return Path(env_path)
    for guess in NA_SMOKE_SCRIPT_GUESSES:
        if guess.is_file():
            return guess
    return None


def Na__Testing__ProbeScriptPath():
    env_path = os.environ.get('NA_LANTERN_PROBE_SCRIPT')
    if env_path and Path(env_path).is_file():
        return Path(env_path)
    for guess in NA_PROBE_SCRIPT_GUESSES:
        if guess.is_file():
            return guess
    return None


def Na__Testing__EnsureStarted(port, reset_sandbox=False, no_reload=True):
    existing = Na__Testing__HttpStatus(port)
    if existing:
        return {
            'port': port,
            'alreadyRunning': True,
            'url': existing['Server']['Url'],
            'status': existing,
        }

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
    if reset_sandbox:
        cmd.append('--reset-sandbox')
    if no_reload is not False:
        cmd.append('--no-reload')

    flags = 0
    if os.name == 'nt':
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS

    log_handle = open(log_path, 'w', encoding='utf-8')
    try:
        proc = subprocess.Popen(
            cmd, cwd=str(Na__Core.NA_APP_DIR),
            stdout=log_handle, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
            creationflags=flags | (0x01000000 if os.name == 'nt' else 0),       # <-- CREATE_BREAKAWAY_FROM_JOB
            start_new_session=(os.name != 'nt'),
        )
    except OSError:
        proc = subprocess.Popen(
            cmd, cwd=str(Na__Core.NA_APP_DIR),
            stdout=log_handle, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
            creationflags=flags, start_new_session=(os.name != 'nt'),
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

    state_path = work_dir / 'state.json'
    state_path.write_text(json.dumps({
        'Pid': proc.pid,
        'Port': port,
        'Mode': status['Server'].get('Mode', 'sandbox'),
        'Log': str(log_path),
        'Started': time.strftime('%d-%b-%Y %H:%M:%S'),
    }, indent=1), encoding='utf-8')

    return {
        'port': port,
        'alreadyRunning': False,
        'pid': proc.pid,
        'url': status['Server']['Url'],
        'log': str(log_path),
        'status': status,
    }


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
    started = Na__Testing__EnsureStarted(
        port,
        reset_sandbox=bool(args.get('reset_sandbox')),
        no_reload=args.get('no_reload', True) is not False,
    )
    return Na__Core.Na__Result__Data(started)


@Na__Core.Na__Tool(
    name='vgh_lantern_test_smoke',
    title='Smoke-Test Isolated Lantern Testing Server',
    description='Run the headless pre-ship smoke check (overlay injection, static + ES module + worker crawl against the deploy check, API health, all 4 sandbox permission levels, and problem lists) on an agent port (default 8039). Refuses ports 8020, 8030, 8031, and 8032.',
    properties={
        'port': {'type': 'integer', 'description': 'Agent port to smoke-test (default: 8039).'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__TestSmoke(args):
    port = Na__Testing__CheckPort(args.get('port') or Na__Core.NA_DEFAULT_TEST_PORT, allow_adams_readonly=False)
    if Na__Testing__HttpStatus(port) is None:
        raise Na__Core.Na__ToolError(
            'Nothing answering as a Lantern testing server on port %d.' % port,
            'Start it first with vgh_lantern_test_start (or lantern_test_server.py start --port %d --hold).' % port,
        )
    script = Na__Testing__SmokeScriptPath()
    if script is None:
        raise Na__Core.Na__ToolError(
            'lantern_test_server.py was not found.',
            'Set NA_LANTERN_TEST_SCRIPT or ensure the vgh-lantern-designer-development-expert skill is installed.',
        )
    env = dict(os.environ)
    env['VGH_LANTERN_DIR'] = str(Na__Core.NA_APP_DIR)
    proc = subprocess.run(
        [sys.executable, '-B', str(script), 'smoke', '--port', str(port), '--json'],
        capture_output=True, text=True, encoding='utf-8', timeout=240, env=env,
    )
    raw = (proc.stdout or '').strip()
    try:
        report = json.loads(raw)
    except ValueError:
        raise Na__Core.Na__ToolError(
            'Smoke check exited %s without valid JSON output.' % proc.returncode,
            (proc.stderr or raw)[-1500:],
        )
    return Na__Core.Na__Result__Data(report)


@Na__Core.Na__Tool(
    name='vgh_lantern_test_open_admin',
    title='Open Testing Server Logged In as Sandbox Admin',
    description='Ensure the isolated sandbox Lantern Designer testing server is running on an agent port (default 8039) and open it in the browser signed in as sandbox AppAdmin (or another sandbox level) with a demo project and optional 3D viewport ready to test. Refuses ports 8020, 8030, 8031, 8032 and never runs in --real mode or exposes passwords.',
    properties={
        'port': {'type': 'integer', 'description': 'Agent port (default: 8039).'},
        'level': {'type': 'string', 'enum': list(NA_SANDBOX_LEVELS), 'description': 'Sandbox permission level to sign in as (default: AppAdmin).'},
        'project': {'type': 'string', 'description': 'Demo project libraryId to open immediately (e.g. 3010__WalkersPalace, or "first"; omit or pass "" to stay on LandingScreen).'},
        'show_3d': {'type': 'boolean', 'description': 'Open the 3D viewport automatically once the Lantern Editor loads (default: true).'},
        'open_browser': {'type': 'boolean', 'description': 'Launch the system browser to the ready URL (default: true).'},
        'reset_sandbox': {'type': 'boolean', 'description': 'Rebuild the sandbox before starting if not already running (default: false).'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__TestOpenAdmin(args):
    port = Na__Testing__CheckPort(args.get('port') or Na__Core.NA_DEFAULT_TEST_PORT, allow_adams_readonly=False)
    level = str(args.get('level') or 'AppAdmin').strip()
    if level not in NA_SANDBOX_LEVELS:
        raise Na__Core.Na__ToolError('level must be one of: %s.' % ', '.join(NA_SANDBOX_LEVELS))

    project = str(args.get('project') if 'project' in args else '3010__WalkersPalace').strip()
    show_3d = bool(args.get('show_3d', True))
    open_browser = bool(args.get('open_browser', True))

    started = Na__Testing__EnsureStarted(port, reset_sandbox=bool(args.get('reset_sandbox')), no_reload=True)
    status = started['status']
    mode = (status.get('Server') or {}).get('Mode', '')
    if mode != 'sandbox':
        raise Na__Core.Na__ToolError(
            'Refused: port %d is running in %r mode. Auto sign-in is only allowed on sandbox data.' % (port, mode),
            'Stop port %d and restart it in sandbox mode.' % port,
        )

    base_url = 'http://localhost:%d/lantern-designer/' % port
    query = {'testserver_autosignin': level}
    if project:
        query['testserver_open_project'] = project
    if show_3d:
        query['testserver_show_3d'] = '1'
    launch_url = base_url + '?' + urllib.parse.urlencode(query)

    opened = False
    if open_browser:
        opened = bool(webbrowser.open(launch_url, new=2))

    return Na__Core.Na__Result__Data({
        'port': port,
        'mode': mode,
        'level': level,
        'project': project or None,
        'show3d': show_3d,
        'url': base_url,
        'launchUrl': launch_url,
        'browserOpened': opened,
        'alreadyRunning': started.get('alreadyRunning', False),
        'appVersion': (status.get('App') or {}).get('Version'),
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
    state_path = Na__Core.NA_AGENTS_ROOT / ('port_%d' % port) / 'state.json'
    pid = None
    if proc is not None and proc.poll() is None:
        pid = proc.pid
    elif state_path.is_file():
        try:
            pid = json.loads(state_path.read_text(encoding='utf-8')).get('Pid')
        except (OSError, ValueError):
            pid = None
    if pid:
        if os.name == 'nt':
            subprocess.run(['taskkill', '/PID', str(pid), '/T', '/F'], capture_output=True)
        else:
            try:
                os.kill(int(pid), 15)
            except OSError:
                pass
    time.sleep(1.0)
    still_up = Na__Testing__HttpStatus(port) is not None
    if not still_up and state_path.is_file():
        try:
            state_path.unlink()
        except OSError:
            pass
    return Na__Core.Na__Result__Data({
        'port': port,
        'stopped': not still_up,
    })


@Na__Core.Na__Tool(
    name='vgh_lantern_devchecks',
    title='Run Lantern Designer DevChecks and Geometry Probe',
    description=(
        'Run all VghLantern__DevCheck__*.{cjs,mjs} regression scripts in 60__Dev__WebBuildUtils/ '
        '(or a named subset) and optionally run lantern_geometry_probe.cjs on custom dimensions, '
        'returning structured pass/fail counts, per-script timings, and failure excerpts.'
    ),
    properties={
        'filter': {'type': 'string', 'description': 'Optional case-insensitive substring filter on DevCheck filename (omit to run all).'},
        'run_probe': {'type': 'boolean', 'description': 'Also run lantern_geometry_probe.cjs --json (default: false).'},
        'width_mm': {'type': 'number', 'description': 'Probe width in mm (default: 2795).'},
        'depth_mm': {'type': 'number', 'description': 'Probe depth in mm (default: 2045).'},
        'pitch_degrees': {'type': 'number', 'description': 'Probe roof pitch in degrees (default: 29.5).'},
        'roof_form': {'type': 'string', 'enum': ['Hipped Ridge', 'Pyramid', 'Gable', 'Mono Pitch'], 'description': 'Probe roof form (default: Hipped Ridge).'},
    },
    required=[],
    read_only=True,
)
def Na__Tool__DevChecks(args):
    node = Na__Core.Na__Node__Binary()
    if not node:
        raise Na__Core.Na__ToolError('Node.js was not found on PATH.', 'Install Node.js to run Lantern Designer DevChecks.')
    if not NA_DEVCHECKS_DIR.is_dir():
        raise Na__Core.Na__ToolError('DevChecks folder missing: %s' % NA_DEVCHECKS_DIR)

    substr = str(args.get('filter') or '').strip().lower()
    candidates = sorted(
        p for p in NA_DEVCHECKS_DIR.iterdir()
        if p.is_file() and p.name.startswith('VghLantern__DevCheck__') and p.suffix in ('.cjs', '.mjs')
    )
    if substr:
        candidates = [p for p in candidates if substr in p.name.lower()]
    if not candidates:
        raise Na__Core.Na__ToolError('No DevCheck scripts matched filter %r.' % substr)

    t_all = time.monotonic()
    results = []
    passed = 0
    failed = 0
    for script in candidates:
        t0 = time.monotonic()
        try:
            proc = subprocess.run(
                [node, str(script)],
                capture_output=True, text=True, encoding='utf-8', errors='replace',
                cwd=str(Na__Core.NA_APP_DIR), timeout=120,
            )
            ok = (proc.returncode == 0)
            out = (proc.stdout or '').strip()
            err = (proc.stderr or '').strip()
            lines = [ln for ln in (out + '\n' + err).splitlines() if ln.strip()]
            entry = {
                'file': script.name,
                'ok': ok,
                'exitCode': proc.returncode,
                'durationMs': int((time.monotonic() - t0) * 1000),
                'summary': lines[-1] if lines else '',
            }
            if not ok:
                entry['tail'] = '\n'.join(lines[-15:])
        except subprocess.TimeoutExpired:
            ok = False
            entry = {
                'file': script.name,
                'ok': False,
                'exitCode': -1,
                'durationMs': int((time.monotonic() - t0) * 1000),
                'summary': 'Timed out after 120s',
            }
        if ok:
            passed += 1
        else:
            failed += 1
        results.append(entry)

    probe_out = None
    if args.get('run_probe') is True:
        probe_script = Na__Testing__ProbeScriptPath()
        if probe_script is None:
            raise Na__Core.Na__ToolError('lantern_geometry_probe.cjs was not found.')
        cmd = [
            node, str(probe_script),
            '--app', str(Na__Core.NA_APP_DIR),
            '--width', str(args.get('width_mm') or 2795),
            '--depth', str(args.get('depth_mm') or 2045),
            '--pitch', str(args.get('pitch_degrees') or 29.5),
            '--form', str(args.get('roof_form') or 'Hipped Ridge'),
            '--json',
        ]
        p_proc = subprocess.run(
            cmd, capture_output=True, text=True, encoding='utf-8', errors='replace',
            cwd=str(Na__Core.NA_APP_DIR), timeout=60,
        )
        if p_proc.returncode != 0:
            raise Na__Core.Na__ToolError(
                'lantern_geometry_probe.cjs failed (exit %s).' % p_proc.returncode,
                (p_proc.stderr or p_proc.stdout)[-1200:],
            )
        probe_out = json.loads((p_proc.stdout or '').strip())

    return Na__Core.Na__Result__Data({
        'ok': failed == 0,
        'appVersion': Na__Core.Na__App__Version(),
        'totalScripts': len(results),
        'passedCount': passed,
        'failedCount': failed,
        'durationMs': int((time.monotonic() - t_all) * 1000),
        'scripts': results,
        'probe': probe_out,
    })

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
