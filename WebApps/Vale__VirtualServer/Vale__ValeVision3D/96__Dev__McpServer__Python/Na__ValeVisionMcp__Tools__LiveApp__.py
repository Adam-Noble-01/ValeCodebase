# =============================================================================
# VALEVISION 3D MCP - TOOLS - THE REAL APP, HEADLESS, ON A SANDBOX
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__LiveApp__.py
# PURPOSE    : Run this server's own copy of the testing server, open the real app in it
#              in headless Edge as a fake user, move the camera, take pictures, measure
# CREATED    : 04-Nov-2026
#
# DESCRIPTION:
# - AGENTS NEVER SIGN IN ON REAL DATA (note 19, section 7.7). The app runs on a sandbox with
#   fake users: a generated register, a copy of the project's record, models falling through
#   to the mirror. Port 8042 and its own sandbox by default; Adam's 8032 and the other house
#   servers are refused.
# - THE ONE WAY ONTO THE LIVE SERVER (MCP 1.3.5, 15-Dec-2026) is vv3d_open target live: the
#   agent's own Vale account, signed in by a person in a window of their own (vv3d_live_signin),
#   with confirm_real_data. It lives in Tools__LiveCollab. An agent still never types a password.
# - THE PAGE NAMES ITS DRIVER. With an agent name set (vv3d_status agent_name) the address
#   carries ?vvActor=agent:<name>, so every other window on the project shows the agent's chip.
# - THE TESTING SERVER IS A CHILD OF THIS PROCESS, so it ends when the client closes this
#   server. An agent's shell is not involved, which is what used to kill detached ones.
# - THE BROWSER BELONGS TO THE ONE TOOL THREAD. Playwright's sync API is single threaded, and
#   every tool runs on that thread (Protocol's header).
# - HEADLESS FLAGS ARE THE ONES PROVEN IN note 17: swiftshader for pixels, the real card with
#   gpu: true. wait_for_function has hung here with the page perfectly well, so a plain loop
#   polls. The service worker is blocked, and the install card, which swallows clicks, hidden.
# - A NEW CONTEXT IS A NEW DEVICE. Nothing is remembered between opens, so a project's default
#   transparency is what shows, unless a tool has moved it.
#
# =============================================================================

import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import Na__ValeVisionMcp__Server__Core__ as Na__Core
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_GPU_ARGS = ['--use-angle=d3d11', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu']
NA_SOFT_ARGS = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
NA_HIDE_INSTALL_CARD = ("document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style');"
                        " st.textContent = '[class*=ValeAppInstall], [id*=ValeAppInstall] { display: none !important; }';"
                        " document.head.appendChild(st); });")
NA_START_WAIT_S = 120
NA_LOAD_WAIT_S = 300
NA_ROUTE = '/valevision/'
NA_STATUS_PATH = '/_testserver/api/status'

NA_PHONE = {'viewport': {'width': 390, 'height': 800}, 'is_mobile': True, 'has_touch': True,
            'user_agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}

NA_STATE = Na__Core.Na__Keep('liveapp', {'server': None, 'port': None, 'log': None, 'playwright': None, 'browser': None, 'context': None, 'page': None,
                                         'open': None, 'errors': []})     # <-- Kept in Core, so vv3d_reload_tools leaves the browser and the server running


# -----------------------------------------------------------------------------
# REGION | The Sandbox and Its Server
# -----------------------------------------------------------------------------

def Na__Sandbox__Dir(port):
    return Na__Core.NA_AGENTS_DIR / ('port_%d' % port)


def Na__Sandbox__Status(port):
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d%s' % (port, NA_STATUS_PATH), timeout=6) as answer:
            return json.loads(answer.read().decode('utf-8'))
    except (urllib.error.URLError, OSError, ValueError):
        return None


def Na__Sandbox__RequireRunning():
    port = NA_STATE['port']
    status = Na__Sandbox__Status(port) if port else None
    if not status:
        raise Na__ToolError('This server\'s testing server is not running.', 'Call vv3d_sandbox_start first.')
    if not status.get('Sandbox'):
        raise Na__ToolError('The server on port %d is on real data, and agents never sign in on real data.' % port)
    return port, status


def Na__Sandbox__Describe():
    port = NA_STATE['port']
    status = Na__Sandbox__Status(port) if port else None
    if not status:
        return {'running': False}
    sandbox = status.get('Sandbox') or {}
    return {'running': True, 'port': port, 'url': status['Server']['Url'], 'mode': status['Server']['Mode'],
            'projects': sandbox.get('Projects'), 'log': NA_STATE['log'],
            'problems': {name: len(status.get(name) or []) for name in ('NotDeployed', 'Missing', 'ServerErrors')}}


def Na__Sandbox__LibraryRoot():
    port = NA_STATE['port'] or Na__Core.NA_DEFAULT_PORT
    return Na__Sandbox__Dir(port) / 'Sandbox' / 'Vale__Projects__MasterLibrary'


def Na__Record__Locate(project, target):
    """(folder, record path) of a project, real or in this server's sandbox."""
    real = Na__Core.Na__Project__Find(project)
    if target != 'sandbox':
        return real, Na__Core.Na__Project__RecordPath(real)
    folder = Na__Sandbox__LibraryRoot() / real.parent.name / real.name
    path = Na__Core.Na__Project__RecordPath(folder)
    if not path.is_file():
        raise Na__ToolError('%s is not in the sandbox yet.' % real.name, 'Call vv3d_sandbox_load_project.')
    return folder, path


@Na__Tool('vv3d_sandbox_start', 'Start the testing server',
          'Starts this server\'s own copy of the ValeVision 3D testing server: the real app and API, fake users, sandbox data. It stops when this MCP server stops.',
          {'port': {'type': 'integer', 'description': 'Default 8042. The house ports 8020, 8030, 8031 and 8032 are refused.'},
           'reset': {'type': 'boolean', 'description': 'Rebuild the sandbox from nothing: its copies and its fake users go.'}})
def Na__Tool__SandboxStart(arguments):
    port = int(arguments.get('port') or Na__Core.NA_DEFAULT_PORT)
    if port in Na__Core.NA_FORBIDDEN_PORTS:
        raise Na__ToolError('Port %d is %s.' % (port, Na__Core.NA_FORBIDDEN_PORTS[port]), 'Agents run only their own copy: leave port out.')
    if NA_STATE['server'] is not None and NA_STATE['server'].poll() is None and NA_STATE['port'] == port:
        return Na__Result__Data({'alreadyRunning': True, 'sandbox': Na__Sandbox__Describe()})
    running = Na__Sandbox__Status(port)
    if running:
        if not running.get('Sandbox'):
            raise Na__ToolError('Something on port %d is serving real data.' % port, 'Choose another port.')
        NA_STATE['port'] = port                                                 # <-- Another copy of this server's, or one left running: use it
        return Na__Result__Data({'alreadyRunning': True, 'startedElsewhere': True, 'sandbox': Na__Sandbox__Describe()})
    work = Na__Sandbox__Dir(port)
    work.mkdir(parents=True, exist_ok=True)
    log_path = work / 'server.log'
    command = [sys.executable, '-B', str(Na__Core.NA_TEST_SERVER_FILE), '--port', str(port), '--no-browser', '--no-reload',
               '--sandbox-root', str(work / 'Sandbox')]
    if arguments.get('reset'):
        command.append('--reset-sandbox')
    environment = dict(os.environ, PYTHONUTF8='1')
    environment.pop('VALE_ROOT', None)                                          # <-- The testing server sets its own: never inherit this process's
    with open(log_path, 'w', encoding='utf-8') as log:
        process = subprocess.Popen(command, cwd=str(Na__Core.NA_APP_DIR), stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=environment)
    NA_STATE.update(server=process, port=port, log=str(log_path))
    deadline = time.time() + NA_START_WAIT_S
    while time.time() < deadline:
        if process.poll() is not None:
            tail = Path(log_path).read_text(encoding='utf-8', errors='replace')[-1500:]
            raise Na__ToolError('The testing server stopped as it started (exit %s). Its log:\n%s' % (process.poll(), tail))
        if Na__Sandbox__Status(port):
            return Na__Result__Data({'started': True, 'sandbox': Na__Sandbox__Describe()})
        time.sleep(1)
    raise Na__ToolError('The testing server did not answer within %d s.' % NA_START_WAIT_S, 'Its log: %s' % log_path)


@Na__Tool('vv3d_sandbox_stop', 'Stop the testing server',
          'Closes the browser and stops this server\'s testing server. The sandbox stays on disk for next time.')
def Na__Tool__SandboxStop(_arguments):
    Na__Browser__Close()
    process = NA_STATE['server']
    stopped = False
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            process.kill()
        stopped = True
    NA_STATE.update(server=None)
    return Na__Result__Data({'stopped': stopped})


@Na__Tool('vv3d_sandbox_load_project', 'Copy a project into the sandbox',
          'Copies a project\'s real record into the sandbox, over any copy already there, so it can be opened and changed with no risk to it. Only the record: models and pictures fall through to the mirror.',
          {'project': {'type': 'string'}}, required=['project'])
def Na__Tool__SandboxLoadProject(arguments):
    Na__Sandbox__RequireRunning()
    real = Na__Core.Na__Project__Find(arguments['project'])
    folder = Na__Sandbox__LibraryRoot() / real.parent.name / real.name
    folder.mkdir(parents=True, exist_ok=True)
    source = Na__Core.Na__Project__RecordPath(real)
    target = Na__Core.Na__Project__RecordPath(folder)
    shutil.copyfile(source, target)
    record = Na__Core.Na__Project__Read(target)
    return Na__Result__Data({'project': real.name, 'copied': str(target), 'rev': record.get('_rev', 0)})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Browser
# -----------------------------------------------------------------------------

def Na__Browser__Describe():
    return {'open': NA_STATE['page'] is not None, 'page': NA_STATE['open']}


def Na__Browser__Close():
    for extra in ('watcher', 'signin'):                                         # <-- A watching window or a sign-in window (Tools__LiveCollab): they go with the page
        held = NA_STATE.get(extra) or {}
        for part in ('context', 'browser'):
            if held.get(part) is not None:
                try:
                    held[part].close()
                except Exception:                                              # <-- Already gone
                    pass
        NA_STATE[extra] = None
    for name, method in (('context', 'close'), ('browser', 'close'), ('playwright', 'stop')):
        item = NA_STATE[name]
        if item is not None:
            try:
                getattr(item, method)()
            except Exception:                                                  # <-- Already gone: there is nothing to tell
                pass
    NA_STATE.update(playwright=None, browser=None, context=None, page=None, open=None, popups=[])


def Na__Browser__RequirePage(window=None):
    """The main page, or with window a page the app opened (window.open): "popup" is the newest, any other words the one whose title holds them."""
    if NA_STATE['page'] is None:
        raise Na__ToolError('No page is open.', 'Call vv3d_open.')
    if not window or str(window).strip().lower() == 'main':
        return NA_STATE['page']
    return Na__Browser__RequireWindow(window)[0]


NA_WINDOW_SCHEMA = {'type': 'string', 'description': 'A window the app opened (a popped-out panel): "popup" for the newest, or words from its title. Leave out for the main page. vv3d_page_state lists the windows.'}


def Na__Browser__IsWindow(window):
    return bool(window) and str(window).strip().lower() != 'main'


def Na__Browser__Popups():
    """The windows the app opened on this page that are still open, oldest first. A closed one is dropped."""
    popups = [page for page in NA_STATE.setdefault('popups', []) if not page.is_closed()]
    NA_STATE['popups'] = popups
    return popups


def Na__Browser__Title(page):
    try:
        return page.title()
    except Exception:
        return ''


def Na__Browser__Windows():
    """Every open window: the main page first, then the popups, each with its title and address."""
    rows = []
    if NA_STATE['page'] is not None and not NA_STATE['page'].is_closed():
        rows.append({'window': 'main', 'title': Na__Browser__Title(NA_STATE['page']), 'url': NA_STATE['page'].url[:200]})
    for page in Na__Browser__Popups():
        rows.append({'window': 'popup', 'title': Na__Browser__Title(page), 'url': page.url[:200]})
    watcher = (NA_STATE.get('watcher') or {}).get('page')                       # <-- The second window that watches the agent (vv3d_watcher_open)
    if watcher is not None and not watcher.is_closed():
        rows.append({'window': 'watcher', 'title': Na__Browser__Title(watcher), 'url': watcher.url[:200]})
    return rows


def Na__Browser__OnPopup(page):
    """A window the app opened: listened to as the main page is, so its script problems show in vv3d_page_state."""
    NA_STATE.setdefault('popups', []).append(page)
    tag = lambda: '[window %s] ' % (Na__Browser__Title(page) or 'popup')
    page.on('pageerror', lambda error: NA_STATE['errors'].append(tag() + 'script error: ' + str(error)[:400]))
    page.on('console', lambda message: NA_STATE['errors'].append(tag() + 'console.error: ' + message.text[:400]) if message.type == 'error' else None)
    page.on('response', lambda response: NA_STATE['errors'].append(tag() + 'HTTP %d: %s' % (response.status, response.url[:300])) if response.status >= 400 else None)


def Na__Browser__WaitStyled(page, limit_ms=10000):
    """Wait until every stylesheet link of the window has loaded (and its @imports). Returns the addresses still loading."""
    probe = """() => {
        const waiting = [];
        const walk = (sheet, href) => { let rules = []; try { rules = Array.from(sheet.cssRules || []); } catch (e) { return; }
            rules.forEach((rule) => { if (rule.type === 3) { if (!rule.styleSheet) waiting.push(rule.href || href); else walk(rule.styleSheet, rule.href); } }); };
        document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => { if (!link.sheet) waiting.push(link.href); else walk(link.sheet, link.href); });
        document.querySelectorAll('style').forEach((style) => { if (style.sheet) walk(style.sheet, 'inline style'); });
        return waiting;
    }"""
    deadline = time.time() + limit_ms / 1000.0
    waiting = []
    while True:
        try:
            waiting = page.evaluate(probe)
        except Exception as error:
            return ['the window did not answer: %s' % str(error).splitlines()[0][:200]]
        if not waiting or time.time() >= deadline:
            return waiting
        page.wait_for_timeout(100)


def Na__Browser__RequireWindow(window):
    """(page, about) for a window the app opened. about says which window and whether its stylesheets loaded."""
    if NA_STATE['page'] is None:
        raise Na__ToolError('No page is open.', 'Call vv3d_open.')
    popups = Na__Browser__Popups()
    words = str(window).strip()
    if words.lower() == 'watcher':                                              # <-- The second window that watches the agent: its own sign-in, its own model
        watcher = NA_STATE.get('watcher') or {}
        if watcher.get('page') is None or watcher['page'].is_closed():
            raise Na__ToolError('No watcher is open.', 'Call vv3d_watcher_open.')
        return watcher['page'], {'window': 'watcher', 'as': watcher.get('as')}
    if words.lower() == 'popup':
        found = popups[-1] if popups else None
    else:
        found = next((page for page in reversed(popups) if words.lower() in Na__Browser__Title(page).lower()), None)
    if found is None:
        open_now = ', '.join('%s "%s"' % (row['window'], row['title']) for row in Na__Browser__Windows()) or 'none'
        raise Na__ToolError('No open window matches "%s". Open now: %s.' % (words, open_now),
                            'Pop the panel out first, or leave window out for the main page.')
    waiting = Na__Browser__WaitStyled(found)
    about = {'window': 'popup', 'title': Na__Browser__Title(found)}
    if waiting:
        about['stylesheetsNotLoaded'] = waiting[:10]
        about['note'] = 'Some stylesheets had not loaded after 10 s: the window may look unstyled.'
    return found, about


def Na__Browser__Helpers(page):
    page.evaluate((Na__Core.NA_HERE / 'Na__ValeVisionMcp__PageHelpers__.js').read_text(encoding='utf-8') + '\ntrue;')


def Na__Browser__Call(expression, *values):
    """Call window.Na__VvMcp from Python. The values reach the page as a JSON string, so nothing needs quoting."""
    return Na__Browser__CallOn(Na__Browser__RequirePage(), expression, *values)


def Na__Browser__CallOn(page, expression, *values):
    """Na__Browser__Call on a given page: the main one or a window the app opened. Only DOM helpers (uiRead) mean anything in a window."""
    Na__Browser__Helpers(page)
    try:
        return page.evaluate('async ([call, values]) => { const NaCall = new Function("helpers", "values", "return helpers." + call + "(...values);");'
                             ' return await NaCall(window.Na__VvMcp, values); }', [expression, list(values)])
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:600])


def Na__Browser__ContextOptions(phone, width=None, height=None):
    if phone:
        return dict(NA_PHONE, service_workers='block')
    return {'viewport': {'width': int(width or 1600), 'height': int(height or 900)}, 'service_workers': 'block'}


def Na__Browser__WaitLoaded(page):
    deadline = time.time() + NA_LOAD_WAIT_S
    while time.time() < deadline:
        state = page.evaluate("(() => { const o = document.querySelector('.loading-overlay'); return o ? o.className : 'none'; })()")
        if 'hidden' in state or state == 'none':
            return True
        page.wait_for_timeout(500)
    return False


def Na__Browser__WatchLoad(page):
    """Notes every script file the page lost on the way, so a load that one lost file has stopped can be told from a slow one."""
    lost = []

    def note(request):
        address = request.url.split('?')[0]
        failure = request.failure or ''
        if address.endswith('.js') and 'ERR_ABORTED' not in failure:
            lost.append({'file': address.rsplit('/', 1)[-1], 'why': failure[:80]})
    page.on('requestfailed', note)
    return lost


def Na__Browser__GoAndWait(page, address, lost):
    """Go to the address and wait for the model. A page that lost one of its script files never finishes loading (after dozens of
    page loads in a few minutes Windows runs out of socket space: net::ERR_NO_BUFFER_SPACE), so that page is loaded once more.
    Returns (loaded, what was lost before the second load or None)."""
    probe = "(() => { const o = document.querySelector('.loading-overlay'); return o ? o.className : 'none'; })()"
    page.goto(address, wait_until='load', timeout=180000)
    deadline = time.time() + NA_LOAD_WAIT_S
    again = None
    while time.time() < deadline:
        state = page.evaluate(probe)
        if 'hidden' in state or state == 'none':
            return True, again
        if lost and again is None:
            again = list(lost)
            del lost[:]
            page.wait_for_timeout(4000)                                        # <-- The sockets need a moment to come back
            page.goto(address, wait_until='load', timeout=180000)
            deadline = time.time() + NA_LOAD_WAIT_S
            continue
        page.wait_for_timeout(500)
    return False, again


@Na__Tool('vv3d_open', 'Open a project in the real app',
          'Opens a project in headless Edge on the sandbox, signed in as a fake user, and waits for the model. Replaces any page already open. Say what level: an author (AppAdmin) has the dev rows, Client opens a real client link, Nobody gets the sign-in card. '
          'With an agent name set (vv3d_status agent_name) the page names the agent on every save, so other windows on the project show its chip. target live opens the '
          'project on the live server instead, as the agent\'s own Vale account (a person signs it in once with vv3d_live_signin): everything saved there is real, at '
          'once, for everyone, so it needs confirm_real_data and the person\'s word.',
          {'project': {'type': 'string'},
           'target': {'type': 'string', 'enum': ['sandbox', 'live'], 'description': 'Default sandbox. live: the live server, as the agent\'s own account.'},
           'confirm_real_data': {'type': 'boolean', 'description': 'Needed for target live, only when the person has asked for work on the live project.'},
           'as_level': {'type': 'string', 'enum': ['AppAdmin', 'Management', 'Employee', 'Affiliate', 'Client', 'Nobody'], 'description': 'Default AppAdmin.'},
           'width': {'type': 'integer', 'description': 'Default 1600.'},
           'height': {'type': 'integer', 'description': 'Default 900.'},
           'phone': {'type': 'boolean', 'description': 'A phone: touch, small, and <html data-na-device="phone">. width and height are then ignored.'},
           'gpu': {'type': 'boolean', 'description': 'The real graphics card, for a frame rate. Default swiftshader, for pixels.'},
           'settle_ms': {'type': 'integer', 'description': 'Wait after the loading screen goes. Default 4000.'}},
          required=['project'])
def Na__Tool__Open(arguments):
    if arguments.get('target') == 'live':                                       # <-- The live server, as the agent's own account: Tools__LiveCollab holds it
        import Na__ValeVisionMcp__Tools__LiveCollab__ as Na__LiveCollab
        return Na__LiveCollab.Na__Open__Live(arguments)
    port, status = Na__Sandbox__RequireRunning()
    real = Na__Core.Na__Project__Find(arguments['project'])
    if not Na__Core.Na__Project__RecordPath(Na__Sandbox__LibraryRoot() / real.parent.name / real.name).is_file():
        raise Na__ToolError('%s is not in the sandbox yet.' % real.name, 'Call vv3d_sandbox_load_project.')
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise Na__ToolError('Opening the app needs Playwright.', 'pip install playwright; Edge is its channel msedge.')

    Na__Browser__Close()
    level = arguments.get('as_level') or 'AppAdmin'
    sandbox = status['Sandbox']
    accounts = {account['Level'].lower(): account for account in sandbox['Accounts']}
    base = 'http://localhost:%d%s' % (port, NA_ROUTE)
    query = '?project=' + urllib.parse.quote(real.name)
    agent = Na__Core.Na__Keep('agent', {}).get('name') if level not in ('Client', 'Nobody') else None
    actor = ('agent:' + agent) if agent else None                               # <-- The page names its driver on every save: other windows show the chip
    if actor:
        query += '&vvActor=' + urllib.parse.quote(actor)

    started = time.time()
    playwright = sync_playwright().start()
    browser = playwright.chromium.launch(channel='msedge', headless=True, args=NA_GPU_ARGS if arguments.get('gpu') else NA_SOFT_ARGS)
    context = browser.new_context(**Na__Browser__ContextOptions(arguments.get('phone') is True, arguments.get('width'), arguments.get('height')))
    NA_STATE.update(playwright=playwright, browser=browser, context=context, errors=[])
    page = context.new_page()
    NA_STATE['popups'] = []
    context.on('page', lambda opened: Na__Browser__OnPopup(opened) if opened is not page else None)    # <-- A window the app opens (a popped-out panel): the tools reach it with window
    page.add_init_script(NA_HIDE_INSTALL_CARD)
    page.on('pageerror', lambda error: NA_STATE['errors'].append('script error: ' + str(error)[:400]))
    page.on('console', lambda message: NA_STATE['errors'].append('console.error: ' + message.text[:400]) if message.type == 'error' else None)
    page.on('response', lambda response: NA_STATE['errors'].append('HTTP %d: %s' % (response.status, response.url[:300])) if response.status >= 400 else None)

    if level == 'Client':                                                      # <-- Made by a staff session of its own, opened by one that holds nothing
        staff = browser.new_context()
        staff.request.post(base + 'api/accounts/login', data={'email': accounts['employee']['Email'], 'password': sandbox['Password']})
        answer = staff.request.post(base + 'api/projects/' + urllib.parse.quote(real.name) + '/shares', data={'label': 'Mcp', 'expiresDays': 1})
        body = answer.json() if answer.status == 200 else {}
        link = body.get('link') or {}
        token = body.get('token') or link.get('ValeVision3DShare__Link__Token') or link.get('token')
        staff.close()
        if not token:
            raise Na__ToolError('No client link could be made: HTTP %s.' % answer.status)
        query += '&share=' + urllib.parse.quote(token)
    elif level != 'Nobody':
        answer = context.request.post(base + 'api/accounts/login', data={'email': accounts[level.lower()]['Email'], 'password': sandbox['Password']})
        if answer.status != 200:
            raise Na__ToolError('The sign-in as %s answered HTTP %s.' % (level, answer.status))

    loaded, lost = Na__Browser__GoAndWait(page, base + query, Na__Browser__WatchLoad(page))    # <-- Loaded once more when a script file was lost on the way
    page.wait_for_timeout(int(arguments.get('settle_ms') or 4000))
    NA_STATE.update(page=page, open={'project': real.name, 'as': level, 'url': base + (query if level != 'Client' else '?project=' + real.name + '&share=(hidden)'),
                                     'target': 'sandbox', 'actor': actor})
    answer = {'opened': NA_STATE['open'], 'loaded': loaded, 'seconds': round(time.time() - started, 1), 'scriptProblems': NA_STATE['errors'][:20]}
    if lost:
        answer['loadedAgainAfterLosing'] = lost[:5]
    if loaded:
        answer['camera'] = Na__Browser__Call('getCamera')
        answer['savedScenes'] = Na__Browser__Call('listScenes')
        answer['vegetation'] = Na__Browser__Call('vegetation')
        answer['entourage'] = Na__Browser__Call('entourage')
        answer['overlay'] = Na__Browser__Call('problems')
    return Na__Result__Data(answer)


@Na__Tool('vv3d_close', 'Close the page', 'Closes the browser. The testing server keeps running.')
def Na__Tool__Close(_arguments):
    Na__Browser__Close()
    return Na__Result__Data({'closed': True})


@Na__Tool('vv3d_view', 'Move the camera',
          'Goes to a saved scene by name or id (part of a name will do), or sets the camera. Integer mm in three.js axes, Y up. No arguments: says where the camera is and lists the saved scenes.',
          {'scene': {'type': 'string'},
           'position_mm': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3},
           'target_mm': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 3, 'maxItems': 3},
           'fov_deg': {'type': 'number'},
           'settle_ms': {'type': 'integer', 'description': 'Wait for the view to refine. Default 2500.'}})
def Na__Tool__View(arguments):
    page = Na__Browser__RequirePage()
    if arguments.get('scene'):
        answer = Na__Browser__Call('gotoScene', arguments['scene'])
    elif arguments.get('position_mm') or arguments.get('target_mm') or arguments.get('fov_deg'):
        answer = Na__Browser__Call('setCamera', {key: arguments[key] for key in ('position_mm', 'target_mm', 'fov_deg') if key in arguments})
    else:
        return Na__Result__Data({'camera': Na__Browser__Call('getCamera'), 'savedScenes': Na__Browser__Call('listScenes')})
    page.wait_for_timeout(int(arguments.get('settle_ms') or 2500))
    return Na__Result__Data(answer)


@Na__Tool('vv3d_screenshot', 'Take a picture of the page',
          'Takes a picture of the open page and returns it. The app\'s panels are hidden unless hide_ui is false. Saved as a PNG too: at path if given, else in the temp folder. selector or clip takes just that part, and a small picture costs far less to look at.',
          {'path': {'type': 'string'},
           'hide_ui': {'type': 'boolean', 'description': 'Default true: the model alone.'},
           'selector': {'type': 'string', 'description': 'Only this element, such as #naVegetationAssetsPanel. Implies hide_ui false.'},
           'clip': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 4, 'maxItems': 4, 'description': '[x, y, width, height] in client pixels.'},
           'settle_ms': {'type': 'integer', 'description': 'Default 800.'},
           'return_image': {'type': 'boolean', 'description': 'Default true.'},
           'window': NA_WINDOW_SCHEMA})
def Na__Tool__Screenshot(arguments):
    about = None
    if Na__Browser__IsWindow(arguments.get('window')):
        page, about = Na__Browser__RequireWindow(arguments['window'])           # <-- Waits for the window's stylesheets; a window has no model to hide the panels from
    else:
        page = Na__Browser__RequirePage()
    hide = arguments.get('hide_ui') is not False and not arguments.get('selector') and about is None
    if hide:
        Na__Browser__Call('hideUi', True)
    page.wait_for_timeout(int(arguments.get('settle_ms') or 800))
    path = arguments.get('path') or os.path.join(tempfile.gettempdir(), 'na_vv3d_shot_%d.png' % int(time.time() * 1000))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    if arguments.get('selector'):
        target = page.locator(arguments['selector'])
        if target.count() != 1:
            raise Na__ToolError('%d things match that selector.' % target.count(), 'A picture of one thing: make it narrower.')
        target.screenshot(path=path)
    elif arguments.get('clip'):
        box = arguments['clip']
        page.screenshot(path=path, clip={'x': box[0], 'y': box[1], 'width': box[2], 'height': box[3]})
    else:
        page.screenshot(path=path)
    if hide:
        Na__Browser__Call('hideUi', False)
    images = None
    if arguments.get('return_image') is not False:
        with open(path, 'rb') as handle:
            images = [base64.b64encode(handle.read()).decode('ascii')]
    if about is not None:                                                       # <-- A window has no camera of its own
        return Na__Result__Data({'path': path, 'window': about}, images=images)
    return Na__Result__Data({'path': path, 'camera': Na__Browser__Call('getCamera')}, images=images)


@Na__Tool('vv3d_page_state', 'What the page sees',
          'The plants and people as the page holds them; what is open: the Tools & Settings sections unfolded, the Vegetation and Entourage panels '
          'with their open section, and the tool that has the model\'s clicks; what the testing server\'s overlay saw, and script errors so far.', read_only=True)
def Na__Tool__PageState(_arguments):
    Na__Browser__RequirePage()
    return Na__Result__Data({'page': NA_STATE['open'], 'vegetation': Na__Browser__Call('vegetation'), 'entourage': Na__Browser__Call('entourage'),
                             'open': Na__Browser__Call('panels'), 'overlay': Na__Browser__Call('problems'),
                             'scriptProblems': NA_STATE['errors'][-30:], 'sandbox': Na__Sandbox__Describe(),
                             'windows': Na__Browser__Windows()})                # <-- The main page and every window the app opened, by title: the words for window


@Na__Tool('vv3d_entourage_preview', 'Try people\'s transparency or show on the page',
          'Sets Show Entourage or Transparency on the open page only. Nothing is saved: to save them use vv3d_entourage_edit.',
          {'transparency_percent': {'type': 'number', 'minimum': 0, 'maximum': 100}, 'shown': {'type': 'boolean'},
           'settle_ms': {'type': 'integer', 'description': 'Default 1500.'}})
def Na__Tool__EntouragePreview(arguments):
    page = Na__Browser__RequirePage()
    answer = Na__Browser__Call('setEntourage', {key: arguments[key] for key in ('transparency_percent', 'shown') if key in arguments})
    page.wait_for_timeout(int(arguments.get('settle_ms') or 1500))
    return Na__Result__Data(answer)


@Na__Tool('vv3d_vegetation_preview', 'Try transparency, show or brush settings on the page',
          'Sets Show Vegetation, Transparency or live Brush Tool parameters (radius, falloff, density, plant scale, minimum spacing) on the open page only. Nothing is saved: to save them use vv3d_vegetation_edit.',
          {'transparency_percent': {'type': 'number', 'minimum': 0, 'maximum': 100}, 'shown': {'type': 'boolean'},
           'brush_radius_mm': {'type': 'number', 'minimum': 200, 'maximum': 4000},
           'brush_falloff_percent': {'type': 'number', 'minimum': 0, 'maximum': 100},
           'brush_density_per_square_m': {'type': 'number', 'minimum': 0.1, 'maximum': 20},
           'brush_plant_scale': {'type': 'number', 'minimum': 0.1, 'maximum': 3.0},
           'brush_min_spacing_mm': {'type': 'number', 'minimum': 100, 'maximum': 3000},
           'settle_ms': {'type': 'integer', 'description': 'Default 1500.'}})
def Na__Tool__VegetationPreview(arguments):
    page = Na__Browser__RequirePage()
    keys = ('transparency_percent', 'shown', 'brush_radius_mm', 'brush_falloff_percent', 'brush_density_per_square_m', 'brush_plant_scale', 'brush_min_spacing_mm')
    answer = Na__Browser__Call('setVegetation', {key: arguments[key] for key in keys if key in arguments})
    page.wait_for_timeout(int(arguments.get('settle_ms') or 1500))
    return Na__Result__Data(answer)


@Na__Tool('vv3d_probe_surface', 'Measure the model\'s surface',
          'The first real surface below a height at each plan spot, as a click would find it: its height, object and material. Spots are [x, z] in integer mm, three.js axes. Use it to find where a planting bed starts and stops. Needs vegetation switched on for the project.',
          {'spots_xz_mm': {'type': 'array', 'items': {'type': 'array', 'items': {'type': 'number'}, 'minItems': 2, 'maxItems': 2}, 'minItems': 1, 'maxItems': 2000},
           'from_height_mm': {'type': 'number', 'description': 'Look down from here. Default 20000.'}},
          required=['spots_xz_mm'], read_only=True)
def Na__Tool__ProbeSurface(arguments):
    return Na__Result__Data({'hits': Na__Browser__Call('probe', arguments['spots_xz_mm'], arguments.get('from_height_mm') or 20000)})


@Na__Tool('vv3d_eval', 'Run JavaScript in the page',
          'Runs an expression in the sandbox page and returns its value as JSON (a promise is awaited). The app\'s modules can be reached with await import(new URL("02__Src__AppModules/<path>", document.baseURI).href), which gives the instances the app itself uses. For anything no other tool covers. On a sandbox page nothing it does reaches real data; on a live page (vv3d_open target live) it acts as the agent\'s account, for real.',
          {'expression': {'type': 'string'}, 'window': NA_WINDOW_SCHEMA}, required=['expression'])
def Na__Tool__Eval(arguments):
    page = Na__Browser__RequirePage(arguments.get('window'))                   # <-- In a window: its document; the app's modules still import (same origin, the opener's base)
    try:
        value = page.evaluate('async (source) => { const NaRun = new (Object.getPrototypeOf(async function () {}).constructor)("return (" + source + ");"); return await NaRun(); }',
                              arguments['expression'])
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:800])
    return Na__Result__Data({'value': value})

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
