# =============================================================================
# VALEVISION 3D MCP - DEMONSTRATION - THE VALE DRAFTSMAN, WATCHED AS IT WORKS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Demo__ValeDraftsman__.py
# PURPOSE    : Show an agent taking a model to Vale's standard drawing and an A3 visual, a step at a
#              time, in a window people watch: the model, its views, the sheet, the dimensions, the
#              notes, the title block
# CREATED    : 15-Dec-2026 (the directors' demonstration)
#
# DESCRIPTION:
# - Adam, 15-Dec-2026: "a demo to "Wow" the directors showing them the agent starting from the model
#   and visually setting up the drawings at a fairly quick pace (maybe make it do it in like 4-5
#   Minutes) working through all the steps. i.e. model setup, drawing setup, dimensions,
#   annotations, titleblock filling out."
# - THE PACE. Adam asked first for four to five minutes, then on seeing it: "make it faster its too slow as a
#   demonstartion" (15-Dec-2026). The pauses were cut to about a third: about two minutes at --pace 1.
# - WHAT IT IS, HONESTLY. This runs the Vale Draftsman's own MCP tools, the ones an agent calls, in
#   the order the skill's notes give, with a pause after each so a room can follow. Nothing on the
#   screen is a recording or a mock-up: every view, viewport, dimension and note is made in the
#   real app as it is watched. What is fixed in advance is the pace and the wording of the notes
#   (--spec), which a draftsman would choose.
# - WHERE IT RUNS. On the MCP's own testing server, on a fresh sandbox copy of the project, with
#   fake users: no real record changes and nothing reaches the live server. The window people
#   watch is the sandbox's second window with Follow on, so it goes where the agent works, shows
#   the agent's chip, and captions each step.
# - NO CLIENT DETAILS IN THIS FILE. The repository is public: the project, the notes and the title
#   block's values come from the command line and the spec file, which is kept outside it.
#
# RUN:
#   python Na__ValeVisionMcp__Demo__ValeDraftsman__.py --project <library folder> --spec <file.json>
#   --pace 1.0     1 is about two minutes; 0.5 about a minute and a half; 2 about three and a half; 0 no pauses (a test)
#   --headless     no window on screen (a test); pictures still go to --shots
#   --shots <dir>  a picture of the watching window after every step
#   --hold-s 120   how long the finished drawing stays up before everything closes
#   --pictures <dir>  a picture of each finished sheet, paper only, once the drawing is done
#   --port 8049    the testing server's port (never 8020, 8030, 8031 or 8032)
#
# THE SPEC (JSON, every key optional):
#   { "sheet_name": "Concept", "front_azimuth_deg": null, "elevations": null,
#     "notes": [ { "text": "DOORS", "view": "plan", "part": "Doors" }, ... ],
#     "fields": { "Client": "", "SiteAddress": "", "DrawingNumber": "", "DrawnBy": "", "Status": "" },
#     "visual": { "scene": "Exterior", "name": "Visual 01" } }
#
# =============================================================================

import argparse
import atexit
import ctypes
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

NA_HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, NA_HERE)

import Na__ValeVisionMcp__Server__Core__ as Na__Core                       # noqa: E402

for _name in sorted(name[:-3] for name in os.listdir(NA_HERE) if name.startswith('Na__ValeVisionMcp__Tools__') and name.endswith('.py')):
    __import__(_name)                                                     # <-- Every tool file, as the server loads them

NA_FORBIDDEN_PORTS = (8020, 8030, 8031, 8032)
NA_VIEW_WORDS = {'front': 'the front elevation', 'left': 'the left elevation', 'right': 'the right elevation', 'rear': 'the rear elevation',
                 'plan': 'the floor plan', 'roof': 'the roof plan'}
NA_SCENE_NAMES = {'front': 'Front Elevation', 'left': 'Left Elevation', 'right': 'Right Elevation', 'rear': 'Rear Elevation', 'plan': 'Floor Plan', 'roof': 'Roof Plan'}
# THE WATCHING WINDOW SHOWN A VIEW | the app's own go-to-scene, called in that window: at once, where Follow waits for its next look at the feed
NA_SHOW_SCENE = ("""(async (name) => {
    const base = '/valevision/02__Src__AppModules/21__System__PresentationMode/';
    const data = await import(base + 'Na__PresentationMode__ProjectJson__SceneData.js');
    const ui = await import(base + 'Na__PresentationMode__UI__SceneCarousel.js');
    if (!document.getElementById('naDraftsmanDemoStyle')) {
        const style = document.createElement('style');
        style.id = 'naDraftsmanDemoStyle';
        style.textContent = '#naPresentationCarousel { display: none !important; }';
        document.head.appendChild(style);
    }
    const scenes = data.Na__PresentationMode__ProjectJson__GetActiveConfig()['PresentationMode__SavedCameraScenes__Scenes'] || [];
    const scene = scenes.find((row) => row.PresentationMode__Scene__Name === name);
    if (!scene) return 'not here yet';
    return ui.Na__PresentationMode__UI__GoToSceneById(scene.PresentationMode__Scene__Id) ? 'shown' : 'not shown';
})(%s)""")
NA_FIELD_WORDS = {'Client': 'client', 'SiteAddress': 'site address', 'DrawingNumber': 'drawing number', 'DrawnBy': 'drawn by', 'Status': 'status',
                  'Revision': 'revision', 'Phase': 'phase', 'Title': 'title', 'Date': 'date'}


# -----------------------------------------------------------------------------
# REGION | Calling a Tool, and the Steps
# -----------------------------------------------------------------------------

class Na__Demo__Run:
    """One run: the tools called on this thread, the steps counted, the pictures kept."""

    def __init__(self, options):
        self.options = options
        self.steps = []
        self.failed = []
        self.started = time.time()
        self.step = 0
        self.total = 0

    def call(self, tool, **arguments):
        entry = Na__Core.NA_TOOLS[tool]
        Na__Core.Na__Tool__CheckArguments(entry['definition'], arguments)
        result = entry['handler'](arguments)
        text = next((part['text'] for part in result['content'] if part['type'] == 'text'), '{}')
        try:
            data = json.loads(text)
        except ValueError:
            data = {'text': text}
        if result.get('isError'):
            raise Na__Core.Na__ToolError(str(data)[:300], '')
        return data

    def pause(self, seconds):
        time.sleep(max(0.0, float(seconds) * float(self.options.pace)))

    def say(self, title, note, **focus):
        """The caption a watching window shows, and the note on the agent's chip."""
        focus = dict({'step': self.step, 'steps': self.total, 'title': title}, **focus)
        try:
            self.call('vv3d_presence', note=note, focus=focus, expires_ms=120000)
        except Na__Core.Na__ToolError as error:
            print('      (the caption was not shown: %s)' % str(error)[:120])

    def show_view(self, key, wait_s=0.0):
        """The watching window taken to one 2D view. True once it is on it; waits up to wait_s for the view to reach that window."""
        until = time.time() + wait_s
        while True:
            try:
                answer = self.call('vv3d_eval', window='watcher', expression=NA_SHOW_SCENE % json.dumps(NA_SCENE_NAMES[key]))
            except Na__Core.Na__ToolError:
                answer = None
            if isinstance(answer, dict) and answer.get('value') == 'shown':
                return True
            if time.time() >= until:
                return False
            time.sleep(0.4)

    def do(self, title, note, action, pause_s=5.0, focus=None):
        """One step: the caption, the work, a pause for the room, a picture when asked."""
        self.step += 1
        began = time.time()
        self.say(title, note, **(focus or {}))
        outcome, error_text = None, None
        try:
            outcome = action()
        except Na__Core.Na__ToolError as error:
            error_text = ('%s %s' % (getattr(error, 'na_message', error), getattr(error, 'na_hint', ''))).strip()[:300]
            self.failed.append('%d %s: %s' % (self.step, title, error_text))
        print('%5.0fs  step %2d of %d  %-26s %-44s %5.1fs %s' % (time.time() - self.started, self.step, self.total, title, note[:44], time.time() - began,
                                                                 ('FAILED: ' + error_text) if error_text else ''))
        self.pause(pause_s)
        if self.options.shots:
            try:
                self.call('vv3d_screenshot', window='watcher', hide_ui=False, return_image=False, settle_ms=300,
                          path=os.path.join(self.options.shots, 'step_%02d.png' % self.step))
            except Na__Core.Na__ToolError:
                pass
        return outcome

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Demonstration
# -----------------------------------------------------------------------------

NA_DEMO_LOCK = os.path.join(tempfile.gettempdir(), 'ValeDraftsman__FixedRun', 'runner.lock')   # <-- The run going now: its process and when it started


def Na__Demo__Started(pid):
    """When a running process started (a Windows file time), or None when it has ended. With its pid it names one process for
    certain: a pid is used again once its process ends, its start time is not. Asked of Windows directly, in a few microseconds:
    the PowerShell process lists this used before took about three seconds each, before the window could open."""
    kernel = ctypes.windll.kernel32
    handle = kernel.OpenProcess(0x1000, False, int(pid))                        # <-- PROCESS_QUERY_LIMITED_INFORMATION
    if not handle:
        return None
    try:
        code = ctypes.c_ulong()
        if not kernel.GetExitCodeProcess(handle, ctypes.byref(code)) or code.value != 259:   # <-- 259 is STILL_ACTIVE
            return None
        times = [ctypes.c_ulonglong() for _ in range(4)]
        if not kernel.GetProcessTimes(handle, *[ctypes.byref(value) for value in times]):
            return None
        return times[0].value
    finally:
        kernel.CloseHandle(handle)


def Na__Demo__PortBusy(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(0.3)
        return probe.connect_ex(('127.0.0.1', int(port))) == 0


def Na__Demo__ReleaseLock():
    try:
        with open(NA_DEMO_LOCK, encoding='utf-8') as handle:
            ours = json.load(handle).get('pid') == os.getpid()
        if ours:                                                                # <-- Closed first: Windows will not remove a file still open
            os.remove(NA_DEMO_LOCK)
    except (OSError, ValueError):
        pass


def Na__Demo__OnlyRun(options):
    """One demonstration at a time. Two at once wrote one sandbox copy from two places, and the room's window showed the clash notice
    (15-Dec-2026). So a run closes the run still going, with its windows and its testing server (its children), records itself, and
    then needs its port free."""
    try:
        with open(NA_DEMO_LOCK, encoding='utf-8') as handle:
            held = json.load(handle)
    except (OSError, ValueError):
        held = None
    if held and held.get('pid') != os.getpid() and held.get('started') and Na__Demo__Started(held['pid']) == held['started']:
        subprocess.run(['taskkill', '/PID', str(int(held['pid'])), '/T', '/F'], capture_output=True)
        print('Closed the demonstration run still going (process %d) first.' % held['pid'])
        time.sleep(1.0)                                                         # <-- Its testing server lets go of its port
    os.makedirs(os.path.dirname(NA_DEMO_LOCK), exist_ok=True)
    with open(NA_DEMO_LOCK, 'w', encoding='utf-8') as handle:
        json.dump({'pid': os.getpid(), 'started': Na__Demo__Started(os.getpid()), 'port': options.port}, handle)
    atexit.register(Na__Demo__ReleaseLock)
    if Na__Demo__PortBusy(options.port):
        sys.exit('Port %d is in use by another program: give --port another free port.' % options.port)


def Na__Demo__Main():
    parser = argparse.ArgumentParser(description='The Vale Draftsman, watched as it works: a model to Vale\'s standard drawing and an A3 visual on the testing server.')
    parser.add_argument('--project', required=True, help='The project\'s library folder name.')
    parser.add_argument('--spec', help='A JSON file: the notes, the title block values, the sheet name, the visual\'s scene.')
    parser.add_argument('--pace', type=float, default=1.0, help='Multiplies every pause: 1 is about two minutes, 2 about three.')
    parser.add_argument('--port', type=int, default=8049)
    parser.add_argument('--headless', action='store_true', help='No window on screen.')
    parser.add_argument('--shots', help='A folder for a picture of the watching window after every step.')
    parser.add_argument('--hold-s', type=float, default=120.0, help='How long the finished drawing stays up.')
    parser.add_argument('--pictures', help='A folder for a picture of each finished sheet, paper only.')
    parser.add_argument('--agent-name', default='Vale Draftsman')
    parser.add_argument('--keep-server', action='store_true', help='Leave the testing server running at the end.')
    parser.add_argument('--no-load', action='store_true', help='Use the sandbox copy already there (a test).')
    options = parser.parse_args()
    if options.port in NA_FORBIDDEN_PORTS:
        parser.error('Port %d is one of Adam\'s own servers: choose another.' % options.port)
    os.environ['NA_VV3D_DRAFT_FIXED_RUN'] = '1'                                 # <-- The Draftsman's tools answer for a job with a fixed run only here
    Na__Demo__OnlyRun(options)
    spec = {}
    if options.spec:
        with open(options.spec, 'r', encoding='utf-8') as handle:
            spec = json.load(handle)
    if options.shots:
        os.makedirs(options.shots, exist_ok=True)
    run = Na__Demo__Run(options)
    sheet_name = spec.get('sheet_name') or 'Concept'
    common = {key: spec[key] for key in ('front_azimuth_deg', 'elevations', 'paper_size', 'scale', 'context_mm') if spec.get(key) is not None}
    notes = spec.get('notes') or []
    fields = {key: value for key, value in (spec.get('fields') or {}).items() if value}
    visual = spec.get('visual') or {}

    # THE STAGE | a fresh copy on the testing server, the agent's own page, and the window people watch
    print('Setting up: the testing server on port %d, a fresh copy of %s, the agent\'s page and the watching window.' % (options.port, options.project))
    def stage(what, **arguments):                                              # <-- Each piece of the setting up timed, so a slow start shows where it went
        began = time.time()
        run.call(what, **arguments)
        print('  %-26s %5.1fs' % (what, time.time() - began))
    stage('vv3d_status', agent_name=options.agent_name)
    stage('vv3d_sandbox_start', port=options.port)
    if not options.no_load:
        stage('vv3d_sandbox_load_project', project=options.project)
    stage('vv3d_open', project=options.project, gpu=True, as_level='Management')
    stage('vv3d_watcher_open', headed=not options.headless, follow=True)
    try:                                                                       # <-- The editor's files fetched now, so the first sheet opens without the wait
        run.call('vv3d_eval', window='watcher', expression="import('/valevision/02__Src__AppModules/51__System__LayoutEditor/01__Core__Loader/Na__LayoutEditor__Loader__.js')"
                                                           ".then((m) => m.Na__LeLoad__Require({quiet: true})).then(() => 'ready', (e) => 'not ready: ' + e.message)")
    except Na__Core.Na__ToolError:
        pass

    # WHAT THE DRAWING WILL HOLD | measured first, so the steps can be counted
    survey = run.call('vv3d_draft_survey', **common)
    layout = survey['layout']
    elevations = [key for key in layout['elevations']]
    views = [view['key'] for view in layout['views']]
    run.total = 1 + 1 + 1 + len(views) + 1 + len(notes) + (1 if fields else 0) + 1 + 1
    run.started = time.time()
    print('The drawing: %s at 1:%d, %s. The front is seen from %s (%s).' % (layout['paperSize'], layout['scale'], ', '.join(NA_VIEW_WORDS[key] for key in views),
                                                                           survey['front']['azimuthDeg'], survey['front']['why']))

    # 1. THE MODEL
    base = survey['baseMm']
    run.do('Reading the model', 'Measuring the building: base %s by %s mm' % (base['width'], base['depth']), lambda: run.pause(0), pause_s=2.5, focus={'view': '3d'})

    # 2. THE VIEWS | every elevation, the plan and the roof plan cut in one call, then the watching window taken through
    # each one quickly. Adam, 15-Dec-2026: "Speed up the initial scene creation as that bit is boring, then slightly slow
    # down the drawing steps as those are interesting to watch", and then: "still have it animate through the views so it
    # looks like its physically setting them up, just do it quickly". The window is driven here, not by Follow, which
    # would run a look at the feed behind; the focus stays on the model so Follow leaves it be.
    run.call('vv3d_presence', auto=False)

    def cut_and_tour():
        run.call('vv3d_draft_views', views=elevations + ['plan', 'roof'], **common)
        for index, key in enumerate(elevations + ['plan', 'roof']):
            run.say('Setting up the views', NA_SCENE_NAMES[key], view='3d')
            if run.show_view(key, wait_s=10.0 if index == 0 else 2.0):
                run.pause(1.6)
    run.do('Setting up the views', 'Cutting %d elevations, the plan and the roof plan' % len(elevations), cut_and_tour, pause_s=0.3, focus={'view': '3d'})
    run.call('vv3d_presence', auto=True)

    # 3. THE SHEET | the paper and its title strip, then each view at its place
    run.do('Setting up the drawing', 'A new %s sheet at 1:%d' % (layout['paperSize'], layout['scale']),
           lambda: run.call('vv3d_draft_sheet', name=sheet_name, views=[], **common), pause_s=3, focus={'sheet': sheet_name})
    for key in views:
        run.do('Setting up the drawing', 'Placing %s' % NA_VIEW_WORDS[key],
               lambda key=key: run.call('vv3d_draft_sheet', name=sheet_name, views=[key], ownership_note=False, **common), pause_s=4, focus={'sheet': sheet_name})

    # 4. THE DIMENSIONS
    run.do('Dimensions', 'The base: %s by %s mm' % (base['width'], base['depth']),
           lambda: run.call('vv3d_draft_dimension', sheet=sheet_name, **{key: common[key] for key in ('front_azimuth_deg',) if key in common}), pause_s=6, focus={'sheet': sheet_name})

    # 5. THE NOTES | one at a time, each laid clear of the last
    for note in notes:
        words = str(note.get('text') or '').replace('\n', ' ')
        run.do('Annotations', words.capitalize()[:44],
               lambda note=note: run.call('vv3d_draft_annotate', sheet=sheet_name, notes=[note], **{key: common[key] for key in ('front_azimuth_deg',) if key in common}),
               pause_s=3, focus={'sheet': sheet_name})

    # 6. THE TITLE BLOCK | filled a cell at a time
    if fields:
        def fill():
            for key, value in fields.items():
                run.say('Title block', 'Filling in the %s' % NA_FIELD_WORDS.get(key, key), sheet=sheet_name)
                run.call('vv3d_sheet_edit', sheet=sheet_name, fields={key: value})
                run.pause(1.5)
        run.do('Title block', 'Filling in the title block', fill, pause_s=2, focus={'sheet': sheet_name})

    # 7. THE A3 VISUAL | one view, centred, with room round it
    visual_name = visual.get('name') or 'Visual 01'
    visual_arguments = {'name': visual_name}
    if visual.get('scene'):
        visual_arguments['scene'] = visual['scene']
    if fields:
        visual_arguments['fields'] = {key: value for key, value in fields.items() if key in ('Client', 'SiteAddress', 'DrawnBy', 'Status')}
    run.do('A3 visual', 'One showcase view, centred on the page', lambda: run.call('vv3d_draft_visual', **visual_arguments), pause_s=8, focus={'sheet': visual_name})

    # 8. THE DRAWING, FINISHED
    run.do('Ready to check', 'The drawing and its visual are ready to check', lambda: run.call('vv3d_sheet_show', sheet=sheet_name), pause_s=3, focus={'sheet': sheet_name})

    took = time.time() - run.started
    print('Done in %d min %02d s. %s' % (took // 60, took % 60, ('FAILED STEPS: ' + '; '.join(run.failed)) if run.failed else 'Every step ran.'))
    print('RESULT ' + json.dumps({'ok': not run.failed, 'failed': run.failed, 'seconds': round(took), 'project': options.project, 'sheet': sheet_name,   # <-- One line a launcher reads
                                  'paper': layout['paperSize'], 'scale': layout['scale'], 'views': [NA_VIEW_WORDS[key] for key in views],
                                  'baseMm': [base['width'], base['depth']], 'notes': len(notes), 'titleBlock': sorted(fields), 'visual': visual_name,
                                  'holdSeconds': options.hold_s}))
    sys.stdout.flush()
    if options.pictures:
        os.makedirs(options.pictures, exist_ok=True)
        for sheet, stem in ((visual_name, 'Sheet__Visual'), (sheet_name, 'Sheet__Drawing')):   # <-- The drawing last, so the agent's page ends on it
            try:
                run.call('vv3d_sheet_picture', sheet=sheet, path=os.path.join(options.pictures, stem + '.png'), return_image=False, settle_ms=8000)
            except Na__Core.Na__ToolError as error:
                print('      (no picture of %s: %s)' % (sheet, str(error)[:160]))
    if options.hold_s > 0:
        print('The finished drawing stays up for %d s.' % options.hold_s)
        waited = 0.0
        while waited < options.hold_s:                                         # <-- The caption is kept fresh while the room looks
            time.sleep(min(20.0, options.hold_s - waited))
            waited += 20.0
            run.say('Ready to check', 'The drawing and its visual are ready to check', sheet=sheet_name)
    for tool in ('vv3d_watcher_close', 'vv3d_close'):
        try:
            run.call(tool)
        except Na__Core.Na__ToolError:
            pass
    if not options.keep_server:
        try:
            run.call('vv3d_sandbox_stop')
        except Na__Core.Na__ToolError:
            pass
    return 1 if run.failed else 0

# endregion -------------------------------------------------------------------


if __name__ == '__main__':
    sys.exit(Na__Demo__Main())

# =============================================================================
# END OF FILE
# =============================================================================
