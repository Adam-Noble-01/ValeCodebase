# =============================================================================
# VALEVISION 3D MCP - TOOLS - LIVE COLLABORATION (AN AGENT WORKING BESIDE PEOPLE)
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Tools__LiveCollab__.py
# PURPOSE    : Name the agent, say what it is doing (the chip in every other window on the project),
#              read the project's live events, open a second window that watches the agent work,
#              and open the app on the live server as the agent's own Vale account
# CREATED    : 15-Dec-2026 (MCP 1.3.5), beside ValeVision3D v2.99.65's live collaboration (folder 73)
#
# DESCRIPTION:
# - Adam, 15-Dec-2026: "I want to add the same feature to ValeVision 3d but because its on a live
#   server the agent needs to have access like a user to make live server realtime file edits."
# - AN AGENT IS A USER WITH A NAME. vv3d_status agent_name names this server's agent (the session's
#   title). vv3d_open then puts ?vvActor=agent:<name> on the page's address, the page sends it on
#   every write, and every other window open on the project shows an orange chip with that name and
#   takes the agent's drawings, scenes and notes in as they are saved, with no reload.
# - PRESENCE. vv3d_presence says what the agent is doing and where (a sheet, a scene, a step of a
#   job). The drawing tools say it themselves before and after each call, so the chip is never
#   silent while drawings are being made. A window with Follow on goes where the focus says.
# - THE WATCHER. vv3d_watcher_open opens the same project in a second window as another fake user,
#   following the agent: the proof that a change shows live, and (headed: true) a real window on
#   this PC's screen for people to watch. The other tools reach it with window: "watcher".
# - THE LIVE SERVER, AS THE AGENT'S OWN ACCOUNT. The agent never sees a password and never types
#   one. vv3d_live_signin opens a real Edge window on this PC at the live site; the person signs in
#   there themselves as the agent's account; the session cookie alone is then kept on this PC,
#   protected by Windows for this Windows user (DPAPI), and vv3d_open target live uses it. The
#   server decides what the account may do, as for anyone. Ending it: Sign out for that account in
#   the Server Manager (tab 04), a password change, or vv3d_live_signin action forget.
# - EVERY SAVE ON A LIVE PAGE IS REAL, AT ONCE, FOR EVERYONE. vv3d_open target live needs
#   confirm_real_data, and only when the person has asked for work on the live project.
#
# =============================================================================

import ctypes
import json
import os
import re
import time
import urllib.parse
from pathlib import Path

import Na__ValeVisionMcp__Server__Core__ as Na__Core
import Na__ValeVisionMcp__Tools__LiveApp__ as Na__LiveApp
from Na__ValeVisionMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_AGENT = Na__Core.Na__Keep('agent', {'name': None, 'auto': True, 'job': {}})   # <-- Kept in Core: a reload of the tool files leaves the name as it was
NA_AGENT.setdefault('auto', True)
NA_AGENT.setdefault('job', {})
NA_NAME_RULE = re.compile(r'^[A-Za-z0-9_.-]{1,60}$')                            # <-- The server's AGENT_PATTERN, less its agent: prefix
NA_RECORD_CLIENT = '02__Src__AppModules/03__AppUtils/Na__AppUtils__LocalProjectMirror__.js'
NA_DOOR = '02__Src__AppModules/73__System__LiveCollaboration/Na__LiveCollab__.js'
NA_FOCUS_KEYS = ('sheet', 'drawing', 'scene', 'view', 'step', 'steps', 'title')   # <-- The server's FOCUS_KEYS
NA_SESSION_DIR = Path(os.path.expanduser('~')) / '.valevision3d-mcp'           # <-- Under the Windows profile: never in the repository, never synced
NA_TEST_SITE_RULE = re.compile(r'^http://localhost:\d{4,5}$')


# -----------------------------------------------------------------------------
# REGION | The Agent's Name
# -----------------------------------------------------------------------------

def Na__Agent__Name():
    return NA_AGENT.get('name') or None


def Na__Agent__SetName(text):
    """Keep a session title as an agent name the server takes: letters, digits, dots, dashes and underscores, at most 60."""
    name = re.sub(r'[^A-Za-z0-9_.-]+', '-', str(text or '').strip()).strip('-')[:60]
    if not NA_NAME_RULE.match(name):
        raise Na__ToolError('"%s" is no name for an agent.' % text, 'Give your session title, such as WORKER__Corrett__ValeDraftsman.')
    NA_AGENT['name'] = name
    return name


def Na__Agent__Describe():
    page = Na__LiveApp.NA_STATE.get('open') or {}
    return {'name': Na__Agent__Name(), 'onPage': page.get('actor'), 'autoPresence': NA_AGENT.get('auto') is not False,
            'job': NA_AGENT.get('job') or None,
            'note': None if Na__Agent__Name() else 'Unnamed: other windows show no chip. Call vv3d_status with agent_name before vv3d_open.'}

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Presence
# -----------------------------------------------------------------------------

NA_PLACE_KEYS = ('sheet', 'drawing', 'scene', 'view')                         # <-- The part of a focus that says where the agent is


def Na__Presence__Focus(focus):
    out = {}
    for key in NA_FOCUS_KEYS:
        value = (focus or {}).get(key)
        if isinstance(value, bool) or value is None or value == '':
            continue
        out[key] = value if isinstance(value, (int, float)) else str(value)[:160]
    return out


def Na__Presence__Post(page, note, focus=None, expires_ms=None):
    """Say what this page's driver is doing, through the page's own record client. Never raises: a note must not cost a drawing."""
    given = dict(focus or {})
    if NA_AGENT.get('placePage') != id(page):                                  # <-- A new page starts nowhere
        NA_AGENT.update(place={}, placePage=id(page))
    if any(given.get(key) for key in NA_PLACE_KEYS):                           # <-- A note that says where replaces the last place whole
        NA_AGENT['place'] = {key: given[key] for key in NA_PLACE_KEYS if given.get(key)}
    merged = dict(NA_AGENT.get('place') or {})                                 # <-- Where it last was, then the job's step, then this note's own
    merged.update(NA_AGENT.get('job') or {})
    merged.update(given)
    payload = {'note': str(note or '')[:300], 'focus': Na__Presence__Focus(merged)}
    if expires_ms:
        payload['expiresMs'] = int(expires_ms)
    try:
        answer = page.evaluate('async ([rel, payload]) => { const m = await import(new URL(rel, document.baseURI).href);'
                               ' return await m.Na__LocalMirror__Announce(payload); }', [NA_RECORD_CLIENT, payload])
    except Exception as error:
        return {'ok': False, 'error': str(error).splitlines()[0][:300]}
    return dict(answer or {}, said=payload)


def Na__Presence__Auto(page, note, focus=None):
    """What the drawing tools say for themselves. Only an agent's page speaks, and only while auto is on."""
    opened = Na__LiveApp.NA_STATE.get('open') or {}
    if NA_AGENT.get('auto') is False or not opened.get('actor'):
        return None
    return Na__Presence__Post(page, note, focus, 45000)


@Na__Tool('vv3d_presence', 'Say what the agent is doing on the project',
          'Shows a note on the agent\'s chip in every other window open on the project (people see who is at work and on what), and says where the work is, so a '
          'window with Follow on goes there: focus {sheet (id, name or drawing number), scene (id), view ("3d" goes back to the model), step, steps, title}. step, '
          'steps and title are a job\'s stages ("Step 3 of 9: Drawing setup") and are kept for the notes the drawing tools then write themselves, until changed or '
          'cleared with clear_job. auto: false stops the drawing tools writing their own notes. Needs an open page; the chip needs a name (vv3d_status agent_name, '
          'before vv3d_open).',
          {'note': {'type': 'string', 'description': 'A few words, as a person would say them: "Placing the front elevation".'},
           'focus': {'type': 'object', 'description': '{sheet, scene, view, step, steps, title}'},
           'expires_ms': {'type': 'integer', 'description': 'How long the note stays fresh. Default 45000.'},
           'auto': {'type': 'boolean'}, 'clear_job': {'type': 'boolean'}})
def Na__Tool__Presence(arguments):
    page = Na__LiveApp.Na__Browser__RequirePage()
    if isinstance(arguments.get('auto'), bool):
        NA_AGENT['auto'] = arguments['auto']
    if arguments.get('clear_job'):
        NA_AGENT['job'] = {}
    focus = Na__Presence__Focus(arguments.get('focus'))
    job = dict(NA_AGENT.get('job') or {})
    for key in ('step', 'steps', 'title'):
        if key in focus:
            job[key] = focus[key]
    NA_AGENT['job'] = job
    answer = {'agent': Na__Agent__Describe()}
    if arguments.get('note') or focus:
        answer['presence'] = Na__Presence__Post(page, arguments.get('note') or '', focus, arguments.get('expires_ms') or 45000)
    return Na__Result__Data(answer)


@Na__Tool('vv3d_live_events', 'Who changed what on the project, and who is at work',
          'Reads the project\'s live events through the open page: every save since a number (who, which window, which keys or file), the agents and people heard '
          'from in the last two minutes with their notes, and what this page\'s own live collaboration holds (its feed, the chips it shows, what it has taken in, '
          'what it set aside). No since: the number to ask from next time. window: "watcher" reads the watching window instead.',
          {'since': {'type': 'integer'}, 'window': Na__LiveApp.NA_WINDOW_SCHEMA}, read_only=True)
def Na__Tool__LiveEvents(arguments):
    page = Na__LiveApp.Na__Browser__RequirePage(arguments.get('window'))
    try:
        answer = page.evaluate(
            'async ([client, door, since]) => {'
            ' const m = await import(new URL(client, document.baseURI).href);'
            ' const feed = await m.Na__LocalMirror__LiveEvents(since === null ? undefined : since, null);'
            ' let state = null;'
            ' try { const d = await import(new URL(door, document.baseURI).href); state = d.Na__LiveCollab__GetState(); } catch (error) { state = { error : String(error).slice(0, 200) }; }'
            ' return { feed, page : state }; }',
            [NA_RECORD_CLIENT, NA_DOOR, arguments.get('since') if isinstance(arguments.get('since'), int) else None])
    except Exception as error:
        raise Na__ToolError('The page answered: %s' % str(error).splitlines()[0][:600])
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Watcher: a Second Window That Follows the Agent
# -----------------------------------------------------------------------------

def Na__Watcher__Close():
    watcher = Na__LiveApp.NA_STATE.get('watcher')
    if not watcher:
        return False
    for name in ('context', 'browser'):
        item = watcher.get(name)
        if item is not None:
            try:
                item.close()
            except Exception:                                                  # <-- Already gone
                pass
    Na__LiveApp.NA_STATE['watcher'] = None
    return True


@Na__Tool('vv3d_watcher_open', 'Open a second window that watches the agent work',
          'Opens the project the agent has open in a second window on the sandbox, signed in as another fake user (default Management), with Follow on: it goes to '
          'each scene and sheet the agent works on and shows every save as it lands, with the agent\'s chip at the top and a caption of the step. headed: true is a '
          'real, maximised Edge window on this PC\'s screen, for people to watch; left out, it is headless, for vv3d_screenshot window "watcher", vv3d_eval, '
          'vv3d_ui_read and vv3d_live_events. Replaces a watcher already open; vv3d_open and vv3d_close close it. Sandbox pages only: on the live server the '
          'watcher is anyone\'s own browser, with &vvFollow=1 on the address.',
          {'as_level': {'type': 'string', 'enum': ['AppAdmin', 'Management'], 'description': 'Default Management: the least that sees live changes.'},
           'follow': {'description': 'true (default) follows any agent; a name follows that agent; false only watches.'},
           'headed': {'type': 'boolean'}, 'gpu': {'type': 'boolean', 'description': 'The real graphics card. Default true: a watcher is for looking at.'},
           'width': {'type': 'integer'}, 'height': {'type': 'integer'},
           'settle_ms': {'type': 'integer', 'description': 'Wait after the loading screen goes. Default 3000.'}})
def Na__Tool__WatcherOpen(arguments):
    Na__LiveApp.Na__Browser__RequirePage()
    opened = Na__LiveApp.NA_STATE['open'] or {}
    if opened.get('target') == 'live':
        raise Na__ToolError('The open page is on the live server, where nobody signs in as a fake user.',
                            'A watcher there is a person\'s own browser: the project\'s address with &vvFollow=1 on the end.')
    port, status = Na__LiveApp.Na__Sandbox__RequireRunning()
    Na__Watcher__Close()
    level = arguments.get('as_level') or 'Management'
    sandbox = status['Sandbox']
    accounts = {account['Level'].lower(): account for account in sandbox['Accounts']}
    base = 'http://localhost:%d%s' % (port, Na__LiveApp.NA_ROUTE)
    follow = arguments.get('follow', True)
    query = '?project=' + urllib.parse.quote(opened['project'])
    if follow is not False:
        query += '&vvFollow=' + (urllib.parse.quote(str(follow)) if isinstance(follow, str) and NA_NAME_RULE.match(follow) else '1')
    headed = arguments.get('headed') is True
    gpu = arguments.get('gpu') is not False
    started = time.time()
    browser = None
    if headed or gpu:                                                           # <-- Its own browser: a window on the screen, or the real graphics card
        browser = Na__LiveApp.NA_STATE['playwright'].chromium.launch(channel='msedge', headless=not headed,
                                                                     args=Na__LiveApp.NA_GPU_ARGS + (['--start-maximized'] if headed else []))
        options = {'no_viewport': True, 'service_workers': 'block'} if headed else Na__LiveApp.Na__Browser__ContextOptions(False, arguments.get('width'), arguments.get('height'))
        context = browser.new_context(**options)
    else:
        context = Na__LiveApp.NA_STATE['browser'].new_context(**Na__LiveApp.Na__Browser__ContextOptions(False, arguments.get('width'), arguments.get('height')))
    Na__LiveApp.NA_STATE['watcher'] = {'browser': browser, 'context': context, 'page': None, 'as': level, 'headed': headed}
    answer = context.request.post(base + 'api/accounts/login', data={'email': accounts[level.lower()]['Email'], 'password': sandbox['Password']})
    if answer.status != 200:
        Na__Watcher__Close()
        raise Na__ToolError('The watcher\'s sign-in as %s answered HTTP %s.' % (level, answer.status))
    page = context.new_page()
    page.add_init_script(Na__LiveApp.NA_HIDE_INSTALL_CARD)
    errors = Na__LiveApp.NA_STATE['errors']
    page.on('pageerror', lambda error: errors.append('[watcher] script error: ' + str(error)[:400]))
    page.on('console', lambda message: errors.append('[watcher] console.error: ' + message.text[:400]) if message.type == 'error' else None)
    loaded, lost = Na__LiveApp.Na__Browser__GoAndWait(page, base + query, Na__LiveApp.Na__Browser__WatchLoad(page))    # <-- Loaded once more when a script file was lost on the way
    page.wait_for_timeout(int(arguments.get('settle_ms') or 3000))
    Na__LiveApp.NA_STATE['watcher']['page'] = page
    state = None
    try:
        state = page.evaluate('async (door) => { const d = await import(new URL(door, document.baseURI).href); return d.Na__LiveCollab__GetState(); }', NA_DOOR)
    except Exception as error:
        state = {'error': str(error).splitlines()[0][:300]}
    return Na__Result__Data({'watcher': {'as': level, 'headed': headed, 'url': base + query, 'loaded': loaded, 'seconds': round(time.time() - started, 1),
                                         'loadedAgainAfterLosing': lost[:5] if lost else None},
                             'live': state, 'reachIt': 'window: "watcher" on vv3d_screenshot, vv3d_eval, vv3d_ui_read, vv3d_click and vv3d_live_events'})


@Na__Tool('vv3d_watcher_close', 'Close the watching window', 'Closes the second window. The agent\'s own page stays open.')
def Na__Tool__WatcherClose(_arguments):
    return Na__Result__Data({'closed': Na__Watcher__Close()})

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Agent's Own Session on the Live Server (kept by Windows, never read back to anyone)
# -----------------------------------------------------------------------------

class Na__Dpapi__Blob(ctypes.Structure):
    _fields_ = [('cbData', ctypes.c_ulong), ('pbData', ctypes.POINTER(ctypes.c_char))]


def Na__Dpapi__Run(function_name, data):
    """CryptProtectData or CryptUnprotectData for this Windows user: only this user on this PC can read it back."""
    if os.name != 'nt':
        raise Na__ToolError('The agent\'s live session is kept by Windows (DPAPI): this is not Windows.')
    buffer = ctypes.create_string_buffer(data, len(data))
    source = Na__Dpapi__Blob(len(data), ctypes.cast(buffer, ctypes.POINTER(ctypes.c_char)))
    out = Na__Dpapi__Blob()
    function = getattr(ctypes.windll.crypt32, function_name)
    if not function(ctypes.byref(source), None, None, None, None, 0, ctypes.byref(out)):
        raise Na__ToolError('Windows would not %s the agent\'s session.' % ('keep' if function_name == 'CryptProtectData' else 'give back'),
                            'It is kept for the Windows user who signed in: sign in again with vv3d_live_signin.')
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def Na__Live__Site():
    """The live site, or a sandbox standing in for it while this is being tested (localhost only, by the environment)."""
    test = (os.environ.get('NA_VV3D_MCP_LIVE_SITE') or '').strip().rstrip('/')
    if test:
        if not NA_TEST_SITE_RULE.match(test):
            raise Na__ToolError('NA_VV3D_MCP_LIVE_SITE may only name a localhost testing server, such as http://localhost:8047.')
        return test, True
    return Na__Core.NA_LIVE_SITE, False


def Na__Session__Paths(site):
    host = re.sub(r'[^A-Za-z0-9.-]+', '_', urllib.parse.urlparse(site).netloc)
    return NA_SESSION_DIR / ('AgentSession__%s__.bin' % host), NA_SESSION_DIR / ('AgentSession__%s__.json' % host)


def Na__Session__Store(site, storage_state, user):
    blob_path, note_path = Na__Session__Paths(site)
    NA_SESSION_DIR.mkdir(parents=True, exist_ok=True)
    blob_path.write_bytes(Na__Dpapi__Run('CryptProtectData', json.dumps(storage_state).encode('utf-8')))
    about = {'AgentSession__Site': site, 'AgentSession__UserCode': user.get('code'), 'AgentSession__UserName': user.get('name'),
             'AgentSession__UserLevel': user.get('level'), 'AgentSession__StoredIso': time.strftime('%Y-%m-%dT%H:%M:%S')}
    note_path.write_text(json.dumps(about, indent=4), encoding='utf-8')         # <-- Who and when only: nothing that signs anyone in
    return about


def Na__Session__About(site):
    blob_path, note_path = Na__Session__Paths(site)
    if not blob_path.is_file():
        return None
    try:
        return json.loads(note_path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {'AgentSession__Site': site}


def Na__Session__Load(site):
    blob_path, _note_path = Na__Session__Paths(site)
    if not blob_path.is_file():
        raise Na__ToolError('No sign-in is kept for an agent on %s.' % site,
                            'vv3d_live_signin opens a window on this PC for the person to sign in as the agent\'s account. The agent never sees the password.')
    return json.loads(Na__Dpapi__Run('CryptUnprotectData', blob_path.read_bytes()).decode('utf-8'))


def Na__Session__Who(context, base):
    """Who a browser context is signed in as on the site: the account's public details, or None."""
    answer = context.request.get(base + 'api/accounts/me')
    if answer.status != 200:
        return None, answer.status
    body = answer.json() or {}
    return (body.get('user') or None), answer.status


def Na__Signin__Close():
    held = Na__LiveApp.NA_STATE.get('signin')
    if not held:
        return False
    for name in ('context', 'browser'):
        try:
            held[name].close()
        except Exception:
            pass
    Na__LiveApp.NA_STATE['signin'] = None
    return True


@Na__Tool('vv3d_live_signin', 'Let a person sign the agent in on the live server',
          'The agent\'s way onto the live server as a Vale account of its own, without ever seeing a password. action start opens a real Edge window on this PC at '
          'the live site: the PERSON signs in there, as the account made for the agent in the Server Manager (Management level draws; the agent never types or '
          'reads the password). action finish then keeps that window\'s session on this PC, protected by Windows for this Windows user, and closes the window. '
          'action status says whether a session is kept, for whom, and whether the server still takes it. action forget removes it from this PC. The session ends '
          'for good when the account is signed out in the Server Manager, deactivated, or its password changed.',
          {'action': {'type': 'string', 'enum': ['start', 'finish', 'status', 'forget']}}, required=['action'])
def Na__Tool__LiveSignin(arguments):
    site, is_test = Na__Live__Site()
    base = site + Na__LiveApp.NA_ROUTE
    action = arguments['action']
    if action == 'status':
        about = Na__Session__About(site)
        answer = {'site': site, 'testSite': is_test or None, 'kept': about is not None, 'about': about, 'signInWindowOpen': bool(Na__LiveApp.NA_STATE.get('signin'))}
        if about is not None:
            playwright, started_here = Na__Playwright__Borrow()
            try:
                request = playwright.request.new_context(storage_state=Na__Session__Load(site))
                reply = request.get(base + 'api/accounts/me')
                user = (reply.json() or {}).get('user') if reply.status == 200 else None
                request.dispose()
                answer['serverTakesIt'] = reply.status == 200
                answer['signedInAs'] = {'name': user.get('name'), 'code': user.get('code'), 'level': user.get('level')} if user else None
            finally:
                if started_here:
                    playwright.stop()
        return Na__Result__Data(answer)
    if action == 'forget':
        Na__Signin__Close()
        removed = []
        for path in Na__Session__Paths(site):
            if path.is_file():
                path.unlink()
                removed.append(path.name)
        return Na__Result__Data({'site': site, 'removed': removed,
                                 'note': 'This PC no longer holds it. The account itself is still signed in on the server until signed out in the Server Manager.'})
    if action == 'start':
        Na__Signin__Close()
        if Na__LiveApp.NA_STATE['playwright'] is None:
            try:
                from playwright.sync_api import sync_playwright
            except ImportError:
                raise Na__ToolError('The sign-in window needs Playwright.', 'pip install playwright; Edge is its channel msedge.')
            Na__LiveApp.NA_STATE['playwright'] = sync_playwright().start()
        browser = Na__LiveApp.NA_STATE['playwright'].chromium.launch(channel='msedge', headless=False)
        context = browser.new_context(service_workers='block')
        page = context.new_page()
        Na__LiveApp.NA_STATE['signin'] = {'browser': browser, 'context': context, 'page': page, 'site': site}
        page.goto(base, wait_until='load', timeout=120000)
        return Na__Result__Data({'site': site, 'testSite': is_test or None, 'windowOpen': True,
                                 'askThePerson': 'An Edge window is open on this PC at %s. Please sign in there as the agent\'s own account, then say so. '
                                                 'The agent does not see or type the password.' % base,
                                 'then': 'vv3d_live_signin with action finish'})
    held = Na__LiveApp.NA_STATE.get('signin')                                   # <-- finish
    if not held or held.get('site') != site:
        raise Na__ToolError('No sign-in window is open.', 'vv3d_live_signin with action start, then the person signs in there.')
    try:
        user, status = Na__Session__Who(held['context'], base)
    except Exception as error:
        Na__Signin__Close()
        raise Na__ToolError('The sign-in window is gone: %s' % str(error).splitlines()[0][:200], 'Start again with action start.')
    if not user:
        raise Na__ToolError('Nobody is signed in in that window yet (the site answered HTTP %s).' % status,
                            'The window is still open: the person signs in there, then call finish again.')
    if user.get('mustChangePassword'):
        raise Na__ToolError('%s still has a temporary password.' % (user.get('name') or 'That account'),
                            'The person chooses its new password in that window first, then call finish again.')
    about = Na__Session__Store(site, held['context'].storage_state(), user)
    Na__Signin__Close()
    return Na__Result__Data({'site': site, 'testSite': is_test or None, 'kept': True,
                             'signedInAs': {'name': user.get('name'), 'code': user.get('code'), 'level': user.get('level')}, 'about': about,
                             'draws': user.get('levelRank', 99) <= 2,
                             'then': 'vv3d_status with agent_name, then vv3d_open with target live and confirm_real_data when the person has asked for work on the live project.'})


def Na__Playwright__Borrow():
    """(playwright, started here): the one already running, or one started for a moment."""
    if Na__LiveApp.NA_STATE['playwright'] is not None:
        return Na__LiveApp.NA_STATE['playwright'], False
    from playwright.sync_api import sync_playwright
    return sync_playwright().start(), True


def Na__Open__Live(arguments):
    """vv3d_open with target live: the real app on the live server, as the agent's own kept session."""
    if arguments.get('confirm_real_data') is not True:
        raise Na__ToolError('A page on the live server is real: everything saved from it is on the live project at once, for everyone.',
                            'Call again with confirm_real_data: true only when the person has asked for work on the live project. To try something, use the sandbox.')
    name = Na__Agent__Name()
    if not name:
        raise Na__ToolError('An agent on the live server says who it is first.', 'vv3d_status with agent_name (your session title), then vv3d_open again.')
    if arguments.get('as_level') or arguments.get('phone'):
        raise Na__ToolError('On the live server the agent is its own account at its own level, on a desktop page.', 'Leave as_level and phone out.')
    site, is_test = Na__Live__Site()
    base = site + Na__LiveApp.NA_ROUTE
    real = Na__Core.Na__Project__Find(arguments['project'])
    state = Na__Session__Load(site)
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise Na__ToolError('Opening the app needs Playwright.', 'pip install playwright; Edge is its channel msedge.')

    Na__LiveApp.Na__Browser__Close()
    started = time.time()
    playwright = sync_playwright().start()
    browser = playwright.chromium.launch(channel='msedge', headless=True, args=Na__LiveApp.NA_SOFT_ARGS if arguments.get('gpu') is False else Na__LiveApp.NA_GPU_ARGS)
    context = browser.new_context(storage_state=state, **Na__LiveApp.Na__Browser__ContextOptions(False, arguments.get('width'), arguments.get('height')))
    Na__LiveApp.NA_STATE.update(playwright=playwright, browser=browser, context=context, errors=[])
    user, status = Na__Session__Who(context, base)
    if not user:
        Na__LiveApp.Na__Browser__Close()
        raise Na__ToolError('%s no longer takes the agent\'s kept sign-in (HTTP %s).' % (site, status),
                            'It ends when the account is signed out in the Server Manager, deactivated or its password changed: vv3d_live_signin again.')
    if user.get('levelRank', 99) > 2:
        Na__LiveApp.Na__Browser__Close()
        raise Na__ToolError('%s is signed in at %s, which does not draw or see live changes.' % (user.get('name'), user.get('level')),
                            'The agent\'s account needs Management (or AppAdmin) in the Server Manager, tab 04.')
    page = context.new_page()
    Na__LiveApp.NA_STATE['popups'] = []
    context.on('page', lambda opened: Na__LiveApp.Na__Browser__OnPopup(opened) if opened is not page else None)
    page.add_init_script(Na__LiveApp.NA_HIDE_INSTALL_CARD)
    errors = Na__LiveApp.NA_STATE['errors']
    page.on('pageerror', lambda error: errors.append('script error: ' + str(error)[:400]))
    page.on('console', lambda message: errors.append('console.error: ' + message.text[:400]) if message.type == 'error' else None)
    page.on('response', lambda response: errors.append('HTTP %d: %s' % (response.status, response.url[:300])) if response.status >= 400 else None)
    actor = 'agent:' + name
    query = '?project=' + urllib.parse.quote(real.name) + '&vvActor=' + urllib.parse.quote(actor)
    loaded, lost = Na__LiveApp.Na__Browser__GoAndWait(page, base + query, Na__LiveApp.Na__Browser__WatchLoad(page))    # <-- Loaded once more when a script file was lost on the way
    page.wait_for_timeout(int(arguments.get('settle_ms') or 4000))
    Na__LiveApp.NA_STATE.update(page=page, open={'project': real.name, 'as': user.get('level'), 'url': base + query, 'target': 'live', 'actor': actor,
                                                 'who': user.get('name'), 'testSite': is_test or None})
    answer = {'opened': Na__LiveApp.NA_STATE['open'], 'loaded': loaded, 'seconds': round(time.time() - started, 1), 'scriptProblems': errors[:20],
              'real': 'This page is on the live server as %s. Every save from it is real, at once, for everyone.' % user.get('name')}
    if lost:
        answer['loadedAgainAfterLosing'] = lost[:5]
    if loaded:
        answer['camera'] = Na__LiveApp.Na__Browser__Call('getCamera')
        answer['savedScenes'] = Na__LiveApp.Na__Browser__Call('listScenes')
    return Na__Result__Data(answer)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
