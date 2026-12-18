# =============================================================================
# VALE LANTERN DESIGNER MCP - DEMONSTRATION - AN UPSTAND IN SKETCHUP TO A VALE LANTERN ON IT
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Demo__UpstandToLantern__.py
# PURPOSE    : Show an agent working three programs as a person would: it finds and
#              measures a builders upstand drawn in SketchUp, designs the lantern for
#              it in the Lantern Designer a control at a time, then brings the
#              lantern into SketchUp and lifts it onto the upstand, and proves the fit
# CREATED    : 17-Dec-2026 (the directors' lantern demonstration)
#
# DESCRIPTION:
# - Adam, 17-Dec-2026: "launch a browser in the lantern designer test window and show the
#   building of the lantern and then after built shift focus back to sketchup and show ther
#   lantern being inserted and positioned onto the upstand in steps ... to make it look like
#   the agent is actively stepping through the processed efficienetly and visually".
# - WHAT IT IS, HONESTLY. Every number comes from the model: the upstand is found and
#   measured in the open SketchUp model through the Na SketchUp MCP bridge. The design is
#   made in the real Lantern Designer, in a real Edge window, by typing into its own
#   controls; the app saves it itself. The SketchUp build is the Lantern Designer MCP's own
#   export and import. What is fixed beforehand is the pace, the pitch and the roof form.
# - WHERE IT RUNS. The Lantern Designer runs on an agent testing server (sandbox data, a
#   demonstration project 99001__AgentDemo made fresh each run). The lantern goes into the
#   open SketchUp model, which is never saved. An earlier run's lantern (marked with the
#   NaLanternAgentDemo dictionary) is removed first, and nothing else is touched.
# - THE SKETCHUP HALF is Na__LanternDesignerMcp__Demo__SketchUpStage__.rb, loaded into
#   SketchUp at the start: the captions are an overlay, never geometry.
#
# RUN:
#   python Na__LanternDesignerMcp__Demo__UpstandToLantern__.py --model Meeting__AgenticAi
#   --pace 1.0      1 is about two and a half minutes; 0 no pauses (a test)
#   --headless      the Lantern Designer in a hidden browser (a rehearsal); SketchUp still moves
#   --no-focus      never bring a window to the front (a rehearsal while someone works)
#   --hold-s 20     how long the finished result stays up before the browser closes
#   --shots <dir>   a picture after every step;  --pictures <dir> the finished design and model
#   --port 8041     the Lantern testing server (never 8020, 8030, 8031 or 8032)
#   --measure-only  find and measure the upstand, print it, and stop
#   --cleanup-only  remove the captions from SketchUp and stop the testing server
#
# =============================================================================

import argparse
import atexit
import ctypes
import json
import math
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from ctypes import wintypes

NA_HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, NA_HERE)

import Na__LanternDesignerMcp__Server__Core__ as Na__Core                    # noqa: E402

for _name in sorted(name[:-3] for name in os.listdir(NA_HERE) if name.startswith('Na__LanternDesignerMcp__Tools__') and name.endswith('.py')):
    __import__(_name)                                                         # <-- Every tool file, as the server loads them

NA_STAGE_RB = os.path.join(NA_HERE, 'Na__LanternDesignerMcp__Demo__SketchUpStage__.rb').replace('\\', '/')
NA_FORBIDDEN_PORTS = (8020, 8030, 8031, 8032)
NA_DEMO_DIR = os.path.join(tempfile.gettempdir(), 'ValeLanternDemo__FixedRun')
NA_LOCK = os.path.join(NA_DEMO_DIR, 'runner.lock')
NA_TOTAL_STEPS = 19

# THE DESIGN LIMITS | the Lantern Designer's own control bounds (vgh_lantern_catalog): sizes outside them are held, said aloud
NA_LIMITS = {'length': (600, 12000), 'width': (600, 6000), 'height': (100, 400), 'wall': (90, 150)}

NA_SPEC_DEFAULTS = {
    'agent_name': 'Vale Lantern Agent',
    'project_code': '99001',
    'library_name': 'AgentDemo',
    'document_name': 'Roof Lantern',
    'lantern_title': 'Roof Lantern',
    'roof_form': 'Hipped Ridge',
    'pitch_degrees': 22.5,
}

# THE PAGE KIT | captions, the agent's chip and a visible pointer, added to the Lantern Designer page by the demonstration only
NA_PAGE_KIT = r"""
(() => {
  if (window.NaAgentDemo) return;
  const css = `
    .ValeAppInstall__Card { display: none !important; }
    #NaAgentDemo__Caption { position: fixed; left: 50%; transform: translateX(-50%); bottom: 26px; z-index: 2147483646;
      background: #172b3a; color: #fff; font-family: 'Segoe UI', Arial, sans-serif; border-left: 7px solid #e8881a;
      padding: 12px 28px 14px 22px; box-shadow: 0 10px 30px rgba(0,0,0,.30); min-width: 460px; max-width: 72vw; pointer-events: none; }
    #NaAgentDemo__Caption .na-s { color: #e8881a; font-weight: 700; font-size: 13px; letter-spacing: .08em; }
    #NaAgentDemo__Caption .na-t { font-weight: 700; font-size: 26px; margin-top: 2px; }
    #NaAgentDemo__Caption .na-n { color: #c8d6e0; font-size: 18px; margin-top: 4px; }
    #NaAgentDemo__Chip { position: fixed; top: 58px; right: 22px; z-index: 2147483646; background: #e8881a; color: #fff;
      font-family: 'Segoe UI', Arial, sans-serif; padding: 7px 16px 8px 34px; box-shadow: 0 6px 18px rgba(0,0,0,.25); pointer-events: none; }
    #NaAgentDemo__Chip::before { content: ''; position: absolute; left: 13px; top: 50%; width: 11px; height: 11px; margin-top: -5px;
      border-radius: 50%; background: #fff; animation: naAgentPulse 1.2s ease-in-out infinite; }
    #NaAgentDemo__Chip b { display: block; font-size: 16px; } #NaAgentDemo__Chip span { font-size: 12px; opacity: .92; }
    #NaAgentDemo__Pointer { position: fixed; left: -60px; top: -60px; width: 30px; height: 30px; z-index: 2147483647; pointer-events: none;
      transition-property: left, top; transition-timing-function: cubic-bezier(.45,.05,.35,1); filter: drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
    .NaAgentDemo__Ripple { position: fixed; z-index: 2147483645; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%;
      border: 3px solid #e8881a; pointer-events: none; animation: naAgentRipple .6s ease-out forwards; }
    .NaAgentDemo__Ring { position: fixed; z-index: 2147483644; border: 3px solid #e8881a; border-radius: 6px; pointer-events: none;
      box-shadow: 0 0 0 4px rgba(232,136,26,.18); transition: opacity .4s; }
    @keyframes naAgentPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(.6); } }
    @keyframes naAgentRipple { from { transform: scale(.4); opacity: 1; } to { transform: scale(3.2); opacity: 0; } }`;
  const ready = (fn) => (document.body ? fn() : document.addEventListener('DOMContentLoaded', fn));
  const el = (id, tag) => { let e = document.getElementById(id); if (!e) { e = document.createElement(tag || 'div'); e.id = id; document.body.appendChild(e); } return e; };
  ready(() => { const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style); });
  setInterval(() => { if (document.title && document.title.indexOf('Vale Lantern Agent') !== 0) document.title = 'Vale Lantern Agent - ' + document.title; }, 400);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
  let ptr = { x: window.innerWidth * 0.62, y: window.innerHeight * 0.55 };
  const api = {
    caption(step, total, title, note) {
      const c = el('NaAgentDemo__Caption');
      c.innerHTML = '<div class="na-s"></div><div class="na-t"></div><div class="na-n"></div>';
      c.querySelector('.na-s').textContent = total ? ('STEP ' + step + ' OF ' + total) : 'VALE LANTERN AGENT';
      c.querySelector('.na-t').textContent = title;
      c.querySelector('.na-n').textContent = note || '';
      return true;
    },
    chip(name, where) { const c = el('NaAgentDemo__Chip'); c.innerHTML = '<b></b><span></span>'; c.querySelector('b').textContent = name; c.querySelector('span').textContent = where; return true; },
    async move(x, y, ms) {
      const p = el('NaAgentDemo__Pointer');
      if (!p.innerHTML) p.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2 L3 20 L8 15.5 L11.5 22 L14.5 20.6 L11.2 14.2 L18 14 Z" fill="#172b3a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      p.style.transitionDuration = (ms || 0) + 'ms';
      p.style.left = (x - 3) + 'px'; p.style.top = (y - 2) + 'px'; ptr = { x, y };
      await sleep((ms || 0) + 30); return true;
    },
    ripple(x, y) { const r = document.createElement('div'); r.className = 'NaAgentDemo__Ripple'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); return true; },
    ring(b, ms) {
      const r = document.createElement('div'); r.className = 'NaAgentDemo__Ring';
      Object.assign(r.style, { left: (b.x - 5) + 'px', top: (b.y - 5) + 'px', width: (b.w + 10) + 'px', height: (b.h + 10) + 'px' });
      document.body.appendChild(r); setTimeout(() => { r.style.opacity = '0'; setTimeout(() => r.remove(), 450); }, ms || 1400); return true;
    },
    find(text, exact) {
      const leaves = Array.from(document.querySelectorAll('button, label, span, div, p, h1, h2, h3, h4, strong, b'))
        .filter((e) => e.getClientRects().length && (exact ? e.textContent.trim() === text : e.textContent.trim().indexOf(text) === 0) && !e.closest('#NaAgentDemo__Caption, #NaAgentDemo__Chip'));
      leaves.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length);
      return leaves[0] || null;
    },
    control(label) {
      const leaves = Array.from(document.querySelectorAll('body *')).filter((e) => e.children.length === 0 && e.textContent.trim() === label && e.getClientRects().length);
      for (const leaf of leaves) {
        let p = leaf;
        for (let i = 0; i < 7 && p; i += 1) {
          p = p.parentElement; if (!p) break;
          const nums = p.querySelectorAll('.VghLantern__ControlPanel__Numeric');
          if (nums.length > 1) break;
          if (nums.length === 1) {
            const s = p.querySelector('.VghLantern__ControlPanel__Slider');
            nums[0].setAttribute('data-na-demo', label + ':numeric'); if (s) s.setAttribute('data-na-demo', label + ':slider');
            const src = s || nums[0];
            return { numeric: box(nums[0]), slider: s ? box(s) : null, row: box(p), value: parseFloat(nums[0].value), min: parseFloat(src.min), max: parseFloat(src.max), step: parseFloat(src.step) || 1 };
          }
        }
      }
      return null;
    },
    async slide(label, target, ms) {
      const s = document.querySelector('[data-na-demo="' + label + ':slider"]'); if (!s) return false;
      const min = parseFloat(s.min), max = parseFloat(s.max), from = parseFloat(s.value);
      const goal = Math.max(min, Math.min(max, target)); const frames = Math.max(6, Math.round(ms / 90));
      const thumb = (v) => { const r = s.getBoundingClientRect(); return { x: r.left + 9 + (v - min) / (max - min) * (r.width - 18), y: r.top + r.height / 2 }; };
      const t0 = thumb(from); await api.move(t0.x, t0.y, 420); api.ripple(t0.x, t0.y);
      for (let i = 1; i <= frames; i += 1) {
        const f = i / frames; const e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        const v = from + (goal - from) * e; s.value = String(v); s.dispatchEvent(new Event('input', { bubbles: true }));
        const t = thumb(parseFloat(s.value)); api.move(t.x, t.y, 0); await sleep(ms / frames);
      }
      s.dispatchEvent(new Event('change', { bubbles: true })); return true;
    },
    pointerAt() { return ptr; },
  };
  window.NaAgentDemo = api;
})();
"""


# -----------------------------------------------------------------------------
# REGION | Windows on the Screen
# -----------------------------------------------------------------------------

try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)                            # <-- Real pixels, so a window lands on the right monitor
except (AttributeError, OSError):
    pass
NA_USER32 = ctypes.windll.user32
NA_KERNEL32 = ctypes.windll.kernel32


class NA_MONITORINFO(ctypes.Structure):
    _fields_ = [('cbSize', wintypes.DWORD), ('rcMonitor', wintypes.RECT), ('rcWork', wintypes.RECT), ('dwFlags', wintypes.DWORD)]


def Na__Windows__List(pid=None, title_part=None):
    """Visible top-level windows (hwnd, title), of one process or with a title containing title_part."""
    found = []
    proto = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def visit(hwnd, _param):
        if not NA_USER32.IsWindowVisible(hwnd) or NA_USER32.GetWindow(hwnd, 4):  # <-- 4 is GW_OWNER: trays and dialogs are owned
            return True
        length = NA_USER32.GetWindowTextLengthW(hwnd)
        text = ctypes.create_unicode_buffer(length + 1)
        NA_USER32.GetWindowTextW(hwnd, text, length + 1)
        owner = wintypes.DWORD()
        NA_USER32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if pid and owner.value != int(pid):
            return True
        if title_part and title_part.lower() not in text.value.lower():
            return True
        if text.value:
            found.append((hwnd, text.value))
        return True
    NA_USER32.EnumWindows(proto(visit), 0)
    return found


def Na__Windows__Front(hwnd, maximise=True):
    """Brings a window to the front. Windows lets a background process do so only with the foreground thread's input attached."""
    foreground = NA_USER32.GetForegroundWindow()
    their_thread = NA_USER32.GetWindowThreadProcessId(foreground, None)
    our_thread = NA_KERNEL32.GetCurrentThreadId()
    attached = bool(their_thread and their_thread != our_thread and NA_USER32.AttachThreadInput(our_thread, their_thread, True))
    NA_USER32.keybd_event(0x87, 0, 0, 0)                                      # <-- F24: a key nothing listens for, which counts as input
    NA_USER32.keybd_event(0x87, 0, 2, 0)
    if NA_USER32.IsIconic(hwnd):
        NA_USER32.ShowWindow(hwnd, 9)
    if maximise:
        NA_USER32.ShowWindow(hwnd, 3)
    NA_USER32.BringWindowToTop(hwnd)
    NA_USER32.SetForegroundWindow(hwnd)
    if attached:
        NA_USER32.AttachThreadInput(our_thread, their_thread, False)
    return NA_USER32.GetForegroundWindow() == hwnd


def Na__Windows__OntoMonitorOf(hwnd, reference_hwnd):
    """Moves a window onto the monitor another window is on, then maximises it there."""
    monitor = NA_USER32.MonitorFromWindow(reference_hwnd, 2)
    info = NA_MONITORINFO()
    info.cbSize = ctypes.sizeof(NA_MONITORINFO)
    if not NA_USER32.GetMonitorInfoW(monitor, ctypes.byref(info)):
        return False
    work = info.rcWork
    NA_USER32.ShowWindow(hwnd, 9)
    NA_USER32.MoveWindow(hwnd, work.left + 40, work.top + 40, max(800, work.right - work.left - 80), max(600, work.bottom - work.top - 80), True)
    NA_USER32.ShowWindow(hwnd, 3)
    return True


def Na__Screen__Grab(path, hwnd=None):
    """A picture of the monitor a window is on (the room's screen), or of the main monitor."""
    try:
        from PIL import ImageGrab
    except ImportError:
        return False
    box = None
    if hwnd:
        monitor = NA_USER32.MonitorFromWindow(hwnd, 2)
        info = NA_MONITORINFO()
        info.cbSize = ctypes.sizeof(NA_MONITORINFO)
        if NA_USER32.GetMonitorInfoW(monitor, ctypes.byref(info)):
            r = info.rcMonitor
            box = (r.left, r.top, r.right, r.bottom)
    try:
        image = ImageGrab.grab(bbox=box, all_screens=True)
        if image.size[0] > 1920:
            image = image.resize((1920, int(image.size[1] * 1920 / image.size[0])))
        image.save(path)
        return True
    except Exception:
        return False

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Run: Tools, SketchUp, the Browser, Steps
# -----------------------------------------------------------------------------

class Na__Demo__Failure(Exception):
    pass


def Na__Rb__Str(text):
    """A Ruby double-quoted literal of a Python string: JSON's escapes are Ruby's, and # is escaped so nothing interpolates."""
    return json.dumps(str(text)).replace('#', '\\#')


def Na__Rb__Json(value):
    return 'JSON.parse(%s)' % Na__Rb__Str(json.dumps(value))


class Na__Demo__Run:
    """One run: the Lantern Designer MCP's tools in this process, SketchUp through its bridge, the browser through Playwright."""

    def __init__(self, options, spec):
        self.options = options
        self.spec = spec
        self.failed = []
        self.notes = []
        self.started = time.time()
        self.step = 0
        self.where = 'working in SketchUp'
        self.bridge = None
        self.su = None
        self.su_pid = None
        self.su_hwnd = None
        self.edge_hwnd = None
        self.pw = None
        self.browser = None
        self.page = None
        self.page_ready = False

    # THE LANTERN DESIGNER MCP'S OWN TOOLS, called as the server calls them
    def call(self, tool, **arguments):
        entry = Na__Core.NA_TOOLS[tool]
        Na__Core.Na__Tool__CheckArguments(entry['definition'], arguments)
        try:
            result = entry['handler'](arguments)
        except Na__Core.Na__ToolError as error:
            raise Na__Demo__Failure('%s %s' % (error.na_message, error.na_hint))
        text = next((part['text'] for part in result['content'] if part['type'] == 'text'), '{}')
        if result.get('isError'):
            raise Na__Demo__Failure(text[:300])
        try:
            return json.loads(text)
        except ValueError:
            return {'text': text}

    # SKETCHUP | Ruby through the Na SketchUp MCP bridge; every call ends in JSON
    def ruby(self, code, timeout_s=60.0):
        try:
            reply = self.bridge.na_send(self.su, 'ruby_eval', {'code': code, 'transaction': False}, timeout_s=timeout_s)
        except (OSError, SystemExit) as error:
            raise Na__Demo__Failure('SketchUp did not answer: %s' % error)
        if not reply.get('ok'):
            raise Na__Demo__Failure('SketchUp: %s' % str(reply.get('error') or reply)[:300])
        value = (reply.get('result') or {}).get('value')
        if isinstance(value, str):
            try:
                return json.loads(value)
            except ValueError:
                return value
        return value

    def stage(self, expression, timeout_s=60.0):
        return self.ruby('(%s).to_json' % expression, timeout_s)

    def connect_sketchup(self):
        self.bridge = Na__Core.Na__SketchUpBridge__Load()
        wanted = (self.options.model or '').strip().lower()
        wanted = os.path.splitext(os.path.basename(wanted.replace('\\', '/')))[0] if wanted else ''
        live = []
        for info in self.bridge.na_connections():
            if self.options.sketchup_pid and int(info.get('pid', -1)) != int(self.options.sketchup_pid):
                continue
            ping = self.bridge.na_live(info)
            if ping:
                result = ping.get('result') or {}
                live.append((info, '%s %s' % (result.get('model_title') or '', result.get('model_path') or '')))
        if wanted:
            matches = [(info, title) for info, title in live if wanted in title.lower()]
        else:
            matches = live
        if not matches:
            names = '; '.join(title.strip() for _info, title in live) or 'none'
            raise Na__Demo__Failure('The model "%s" is not open in a SketchUp window with the bridge running (open: %s).' % (self.options.model or '', names))
        if len(matches) > 1:
            raise Na__Demo__Failure('More than one SketchUp window matches "%s": name the model more fully.' % (self.options.model or ''))
        self.su, title = matches[0]
        self.su_pid = int(self.su['pid'])
        windows = Na__Windows__List(pid=self.su_pid)
        main = [w for w in windows if 'SketchUp' in w[1]] or windows
        self.su_hwnd = main[0][0] if main else None
        self.ruby("load %s; true.to_json" % Na__Rb__Str(NA_STAGE_RB))
        return title.strip()

    # THE ROOM'S EYES | which window is in front, and the captions in both places
    def front(self, which):
        if self.options.no_focus:
            return
        hwnd = self.su_hwnd if which == 'sketchup' else self.edge_hwnd
        if hwnd:
            Na__Windows__Front(hwnd, maximise=True)

    def keep_in_front(self):
        """The program the room is watching, back in front if a notice, a dialog or a stray click has covered it."""
        if self.options.no_focus:
            return
        hwnd = self.edge_hwnd if self.where.endswith('Lantern Designer') else self.su_hwnd
        if hwnd and NA_USER32.IsWindow(hwnd) and NA_USER32.GetForegroundWindow() != hwnd:
            Na__Windows__Front(hwnd, maximise=False)

    def say(self, title, note):
        try:
            self.stage('Na__LanternAgentDemo.na_caption(%d, %d, %s, %s)' % (self.step, NA_TOTAL_STEPS, Na__Rb__Str(title), Na__Rb__Str(note)))
        except Na__Demo__Failure:
            pass
        if self.page:
            try:
                self.page.evaluate('([s, n, t, o, a, w]) => { NaAgentDemo.caption(s, n, t, o); NaAgentDemo.chip(a, w); }',
                                   [self.step, NA_TOTAL_STEPS, title, note, self.spec['agent_name'], self.where])
            except Exception:
                pass

    def set_where(self, where):
        self.where = where
        try:
            self.stage('Na__LanternAgentDemo.na_set(:where, %s)' % Na__Rb__Str(where))
        except Na__Demo__Failure:
            pass

    def pause(self, seconds):
        time.sleep(max(0.0, float(seconds) * float(self.options.pace)))

    def wait(self, seconds):
        """A wait for something already moving (an animation): never shortened by the pace below what it needs."""
        time.sleep(max(0.0, float(seconds)))

    def shot(self):
        if not self.options.shots:
            return
        path = os.path.join(self.options.shots, 'step_%02d.png' % self.step)
        if self.options.headless or self.options.no_focus:                  # <-- Nothing in front to grab: each program's own picture
            try:
                if self.where.endswith('Lantern Designer') and self.page:
                    self.page.screenshot(path=path)
                else:
                    self.stage('Na__LanternAgentDemo.na_picture(%s, 1600, 900)' % Na__Rb__Str(path.replace('\\', '/')))
                return
            except Exception:
                pass
        Na__Screen__Grab(path, self.su_hwnd)

    def do(self, title, note, action, pause_s=2.0):
        """One step: the caption, the work, a pause for the room, a picture when asked."""
        self.step += 1
        began = time.time()
        self.keep_in_front()
        self.say(title, note)
        outcome, error_text = None, None
        try:
            outcome = action()
        except Na__Demo__Failure as error:
            error_text = str(error)[:300]
        except Exception as error:                                              # <-- A browser or bridge fault is a failed step, never a crash
            error_text = '%s: %s' % (type(error).__name__, str(error)[:280])
        if error_text:
            self.failed.append('%d %s: %s' % (self.step, title, error_text))
        print('%5.0fs  step %2d of %d  %-30s %-52s %5.1fs %s' % (time.time() - self.started, self.step, NA_TOTAL_STEPS, title, note[:52], time.time() - began,
                                                                 ('FAILED: ' + error_text) if error_text else ''))
        sys.stdout.flush()
        self.pause(pause_s)
        self.shot()
        return outcome

    # THE BROWSER | a real Edge window, signed in to the testing server's sandbox as its AppAdmin
    def browser_open(self, url):
        from playwright.sync_api import sync_playwright
        self.pw = sync_playwright().start()
        args = ['--no-first-run', '--no-default-browser-check', '--disable-features=Translate,msEdgeTranslate', '--hide-crash-restore-bubble']
        if self.options.headless:
            self.browser = self.pw.chromium.launch(channel='msedge', headless=True, args=args + ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            context = self.browser.new_context(viewport={'width': 1600, 'height': 900})
        else:
            self.browser = self.pw.chromium.launch(channel='msedge', headless=False, args=args + ['--start-maximized'])
            context = self.browser.new_context(no_viewport=True)
        context.add_init_script(NA_PAGE_KIT)
        self.page = context.new_page()
        self.page.goto(url, wait_until='domcontentloaded', timeout=60000)
        if not self.options.headless:
            for _ in range(40):
                windows = Na__Windows__List(title_part='Vale Lantern Agent')
                if windows:
                    self.edge_hwnd = windows[0][0]
                    break
                time.sleep(0.25)
            if self.edge_hwnd and self.su_hwnd:
                Na__Windows__OntoMonitorOf(self.edge_hwnd, self.su_hwnd)
            self.front('browser')
        self.page.wait_for_selector('.VghLantern__ControlPanel__Numeric', state='visible', timeout=90000)
        self.page.wait_for_selector('button[data-vgh-action="toggle3d"]', state='visible', timeout=30000)
        time.sleep(1.5)                                                          # <-- The 3D view settles its first frame
        self.page_ready = True

    def pointer_to(self, box, ms=650, click=False):
        x, y = box['cx'], box['cy']
        self.page.evaluate('([x, y, ms]) => NaAgentDemo.move(x, y, ms)', [x, y, ms])
        if click:
            self.page.evaluate('([x, y]) => NaAgentDemo.ripple(x, y)', [x, y])
            self.page.mouse.click(x, y)

    def element_box(self, text, exact=True):
        found = self.page.evaluate("""([t, e]) => { const el = NaAgentDemo.find(t, e); if (!el) return null;
            el.scrollIntoView({ block: 'center', inline: 'nearest' });
            const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }""", [text, exact])
        if not found:
            raise Na__Demo__Failure('"%s" is not on the Lantern Designer page.' % text)
        return found

    def click_text(self, text, exact=True):
        box = self.element_box(text, exact)
        self.page.evaluate('(b) => NaAgentDemo.ring(b, 1300)', box)
        self.pointer_to(box, click=True)
        return box

    def control(self, label):
        found = self.page.evaluate('(l) => NaAgentDemo.control(l)', label)
        if not found:
            raise Na__Demo__Failure('The "%s" control is not showing in the Lantern Designer.' % label)
        return found

    def set_control(self, label, value, slide_ms=1400):
        """Drags the slider towards the value, then types the exact figure in its box, as a person would."""
        found = self.control(label)
        self.page.evaluate('(b) => NaAgentDemo.ring(b, 2600)', found['row'])
        if found.get('slider') and abs(float(found['value']) - float(value)) > 1e-6:
            self.page.evaluate('([l, v, ms]) => NaAgentDemo.slide(l, v, ms)', [label, value, slide_ms])
        found = self.control(label)
        self.pointer_to(found['numeric'], ms=420, click=True)
        box = self.page.locator('[data-na-demo="%s:numeric"]' % label)
        box.press('Control+A')
        text = ('%g' % value)
        box.press_sequentially(text, delay=95)
        box.press('Enter')
        time.sleep(0.5)
        shown = float(self.control(label)['value'])
        if abs(shown - float(value)) > 0.01:
            box.fill(text)
            box.press('Enter')
            time.sleep(0.4)
            shown = float(self.control(label)['value'])
        if abs(shown - float(value)) > 0.01:
            raise Na__Demo__Failure('%s shows %s, not %s.' % (label, shown, value))
        return shown

    def fit_3d(self):
        self.page.evaluate("""() => { const b = Array.from(document.querySelectorAll('button')).filter((e) => e.getClientRects().length && e.textContent.trim() === 'Fit');
            b.sort((a, c) => c.getBoundingClientRect().left - a.getBoundingClientRect().left); if (b[0]) b[0].click(); return b.length; }""")

    def close_browser(self):
        for thing in (self.browser,):
            try:
                if thing:
                    thing.close()
            except Exception:
                pass
        try:
            if self.pw:
                self.pw.stop()
        except Exception:
            pass
        self.browser = self.page = self.pw = None

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | One Run at a Time
# -----------------------------------------------------------------------------

def Na__Demo__Started(pid):
    """When a running process started (a Windows file time), or None when it has ended."""
    handle = NA_KERNEL32.OpenProcess(0x1000, False, int(pid))
    if not handle:
        return None
    try:
        code = ctypes.c_ulong()
        if not NA_KERNEL32.GetExitCodeProcess(handle, ctypes.byref(code)) or code.value != 259:
            return None
        times = [ctypes.c_ulonglong() for _ in range(4)]
        if not NA_KERNEL32.GetProcessTimes(handle, *[ctypes.byref(value) for value in times]):
            return None
        return times[0].value
    finally:
        NA_KERNEL32.CloseHandle(handle)


def Na__Demo__PortBusy(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(0.3)
        return probe.connect_ex(('127.0.0.1', int(port))) == 0


def Na__Demo__ReleaseLock():
    try:
        with open(NA_LOCK, encoding='utf-8') as handle:
            ours = json.load(handle).get('pid') == os.getpid()
        if ours:
            os.remove(NA_LOCK)
    except (OSError, ValueError):
        pass


def Na__Demo__OnlyRun(options):
    """Closes a run still going (with its browser), stops the testing server an earlier run left, then records this run."""
    try:
        with open(NA_LOCK, encoding='utf-8') as handle:
            held = json.load(handle)
    except (OSError, ValueError):
        held = None
    if held and held.get('pid') != os.getpid() and held.get('started') and Na__Demo__Started(held['pid']) == held['started']:
        subprocess.run(['taskkill', '/PID', str(int(held['pid'])), '/T', '/F'], capture_output=True)
        print('Closed the demonstration run still going (process %d) first.' % held['pid'])
        time.sleep(1.0)
    if held and held.get('port') and Na__Testing__Answering(held['port']):
        Na__Demo__StopServer(held['port'])
    os.makedirs(NA_DEMO_DIR, exist_ok=True)
    with open(NA_LOCK, 'w', encoding='utf-8') as handle:
        json.dump({'pid': os.getpid(), 'started': Na__Demo__Started(os.getpid()), 'port': options.port}, handle)
    atexit.register(Na__Demo__ReleaseLock)


def Na__Testing__Answering(port):
    import Na__LanternDesignerMcp__Tools__Testing__ as Testing
    return Testing.Na__Testing__HttpStatus(int(port)) is not None


def Na__Demo__StopServer(port):
    try:
        Na__Core.NA_TOOLS['vgh_lantern_test_stop']['handler']({'port': int(port)})
    except Exception:
        pass

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | The Demonstration
# -----------------------------------------------------------------------------

def Na__Demo__Held(value, limits, what, notes):
    low, high = limits
    held = min(max(value, low), high)
    if abs(held - value) > 0.01:
        notes.append('The upstand %s of %g mm is outside the Lantern Designer\'s %g to %g mm: the lantern is made at %g mm.' % (what, value, low, high, held))
    return held


def Na__Demo__Main():
    parser = argparse.ArgumentParser(description='An upstand in SketchUp to a Vale lantern on it, through the Lantern Designer, watched as it works.')
    parser.add_argument('--model', help='Words of the SketchUp model\'s name or path (the window that holds it is used).')
    parser.add_argument('--sketchup-pid', type=int, help='The SketchUp window\'s process, when the model name is not enough.')
    parser.add_argument('--spec', help='A JSON file overruling NA_SPEC_DEFAULTS (pitch, roof form, names).')
    parser.add_argument('--pace', type=float, default=1.0)
    parser.add_argument('--port', type=int, default=8041)
    parser.add_argument('--headless', action='store_true')
    parser.add_argument('--no-focus', action='store_true')
    parser.add_argument('--hold-s', type=float, default=20.0)   # <-- Adam, 17-Dec-2026: the overlay only 20 s after the finish
    parser.add_argument('--shots')
    parser.add_argument('--pictures')
    parser.add_argument('--measure-only', action='store_true')
    parser.add_argument('--cleanup-only', action='store_true')
    parser.add_argument('--spacing', type=float, help='Glaze bar target spacing in mm (300 to 800).')
    parser.add_argument('--vent', choices=['etr', 'winder', 'none'], help='Roof vent: ETR Vent or Manual Winder.')
    parser.add_argument('--vent-bays', type=int, choices=[1, 2, 3], default=2)
    parser.add_argument('--vents-per-side', type=int, choices=[1, 2], default=1)
    parser.add_argument('--vent-sides', choices=['both', 'front', 'back', 'left', 'right'], default='both')
    parser.add_argument('--finial', choices=['ball', 'spire', 'none'], help='Finials: Ball Finial or Spire Finial.')
    options = parser.parse_args()
    global NA_TOTAL_STEPS
    NA_TOTAL_STEPS = 19 + (1 if options.spacing else 0) + (1 if options.vent and options.vent != 'none' else 0) + (1 if options.finial and options.finial != 'none' else 0)
    if options.port in NA_FORBIDDEN_PORTS:
        parser.error('Port %d is one of Adam\'s own servers: choose another.' % options.port)
    spec = dict(NA_SPEC_DEFAULTS)
    if options.spec:
        with open(options.spec, encoding='utf-8') as handle:
            spec.update({key: value for key, value in json.load(handle).items() if not key.startswith('_')})
    run = Na__Demo__Run(options, spec)

    if options.cleanup_only:
        try:
            run.connect_sketchup()
            run.stage('Na__LanternAgentDemo.na_overlay_off')
            print('The captions are off in SketchUp.')
        except Na__Demo__Failure as error:
            print('SketchUp not reached: %s' % error)
        if Na__Testing__Answering(options.port):
            Na__Demo__StopServer(options.port)
            print('The testing server on port %d is stopped.' % options.port)
        return 0

    # THE STAGE | SketchUp's window and the model, the testing server, a fresh demonstration project
    print('Setting up: the SketchUp model, the Lantern Designer testing server on port %d, a fresh demonstration project.' % options.port)

    def timed(what, action):
        began = time.time()
        value = action()
        print('  %-34s %5.1fs' % (what, time.time() - began))
        return value
    try:
        title = timed('SketchUp model', run.connect_sketchup)
    except Na__Demo__Failure as error:
        print('CANNOT START: %s' % error)
        return 2
    print('  the model: %s (SketchUp process %d)' % (title, run.su_pid))
    first_look = run.stage('Na__LanternAgentDemo.na_find_upstand')               # <-- Before anything opens: no upstand, no show
    if options.measure_only:
        print('MEASURED ' + json.dumps(first_look))
        return 0 if first_look.get('found') else 2
    if not first_look.get('found'):
        print('CANNOT START: %s Draw the upstand in the model (a closed ring round the opening), then ask again.' % first_look.get('why'))
        return 2
    Na__Demo__OnlyRun(options)
    if options.shots:
        os.makedirs(options.shots, exist_ok=True)
    if options.pictures:
        os.makedirs(options.pictures, exist_ok=True)
    if Na__Demo__PortBusy(options.port):
        print('CANNOT START: port %d is in use by another program.' % options.port)
        return 2
    try:
        timed('vgh_lantern_test_start', lambda: run.call('vgh_lantern_test_start', port=options.port, reset_sandbox=True))
    except Na__Demo__Failure as error:
        print('CANNOT START: the Lantern Designer testing server did not start: %s' % error)
        return 2
    model_name = (title.split(' ')[0] if title else 'Demonstration').replace('__', ' ').replace('_', ' ').strip() or 'Demonstration'
    project_id = '%s__%s' % (spec['project_code'], spec['library_name'])
    sandbox_root = os.path.join(str(Na__Core.NA_AGENTS_ROOT), 'port_%d' % options.port, 'Sandbox', 'Vale__Projects__MasterLibrary')
    for year_dir in (os.path.join(sandbox_root, name) for name in (os.listdir(sandbox_root) if os.path.isdir(sandbox_root) else [])):
        stale = os.path.join(year_dir, project_id)
        if os.path.isdir(stale) and stale.startswith(str(Na__Core.NA_AGENTS_ROOT)):  # <-- Only the demonstration's own sandbox project
            shutil.rmtree(stale, ignore_errors=True)
    try:
        timed('vgh_lantern_project_create', lambda: run.call('vgh_lantern_project_create', target='sandbox', sandbox_port=options.port, code=spec['project_code'],
                                                              name=spec['library_name'], project_name=model_name, document_name=spec['document_name'],
                                                              lantern_title=spec['lantern_title']))
    except Na__Demo__Failure as error:
        print('CANNOT START: the demonstration project was not made: %s' % error)
        return 2
    stamp = time.strftime('%Y%m%d_%H%M%S')
    build_path = os.path.join(NA_DEMO_DIR, 'build_%s' % stamp, '%s__SketchUpBuild__.json' % project_id)
    os.makedirs(os.path.dirname(build_path), exist_ok=True)
    result = {'project': project_id, 'model': title, 'notes': run.notes}

    cleared = timed('an earlier run\'s lantern', lambda: run.stage('Na__LanternAgentDemo.na_clear_previous(%s)' % Na__Rb__Str('ValeLantern__%s__' % spec['project_code'])))
    if cleared.get('erased'):
        run.notes.append('The lantern an earlier demonstration run placed was removed first.')
    run.started = time.time()
    run.stage('Na__LanternAgentDemo.na_overlay_on(%s)' % Na__Rb__Str(spec['agent_name']))
    up = {}
    sizes = {}

    # 1. THE MODEL
    def look():
        run.front('sketchup')
        run.stage('Na__LanternAgentDemo.na_prepare')
        run.ruby("""b = Sketchup.active_model.bounds; mm = 25.4
                    pts = [[b.min.x*mm, b.min.y*mm, b.min.z*mm], [b.max.x*mm, b.max.y*mm, b.max.z*mm]]
                    Na__LanternAgentDemo.na_frame(pts, [-0.55, -1.0, 0.72], 1.0, 1.05).to_json""")
        run.wait(1.1)
    run.do('Reading the model', 'The job model, as the drawing office left it', look, pause_s=0.8)   # <-- Opening kept brisk (Adam, 17-Dec-2026: the dimensions part "feels too slow")

    # 2. FINDING THE UPSTAND
    def find():
        found = run.stage('Na__LanternAgentDemo.na_find_upstand')
        if not found.get('found'):
            raise Na__Demo__Failure(found.get('why') or 'No upstand found.')
        up.update(found)
        run.stage('Na__LanternAgentDemo.na_show_upstand(%s)' % Na__Rb__Json(up))
        corners = [[p[0], p[1], up['top']] for p in up['outer']] + [[p[0], p[1], up['base']] for p in up['outer']]
        run.stage('Na__LanternAgentDemo.na_frame(%s, [-0.5, -1.0, 0.9], 1.0, 1.45)' % Na__Rb__Json(corners))
        run.stage('Na__LanternAgentDemo.na_pulse(1.6)')
        run.wait(1.1)
    run.do('Finding the upstand', 'Searching every face for a level ring round an opening', find, pause_s=0.8)
    if not up.get('found'):
        print('STOPPED: no upstand was found in the model, so there is nothing to design a lantern for.')
        print('RESULT ' + json.dumps({'ok': False, 'failed': run.failed, 'seconds': round(time.time() - run.started), 'stopped': 'no upstand'}))
        run.stage('Na__LanternAgentDemo.na_overlay_off')
        Na__Demo__StopServer(options.port)
        return 1

    # 3. MEASURING IT | held to the Lantern Designer's limits, aloud when that changes anything
    sizes['length'] = round(Na__Demo__Held(up['length'], NA_LIMITS['length'], 'length', run.notes))
    sizes['width'] = round(Na__Demo__Held(up['width'], NA_LIMITS['width'], 'width', run.notes))
    sizes['height'] = round(Na__Demo__Held(up['height'], NA_LIMITS['height'], 'height', run.notes))
    sizes['wall'] = round(Na__Demo__Held(up['wall'], NA_LIMITS['wall'], 'wall', run.notes) / 5.0) * 5
    walls = up.get('walls') or [up['wall'], up['wall']]
    if up.get('wall_uneven'):
        run.notes.append('The upstand\'s walls differ, %d and %d mm: the lantern takes one thickness, %d mm.' % (round(walls[0]), round(walls[1]), sizes['wall']))
        wall_text = 'walls %d and %d mm' % (round(walls[0]), round(walls[1]))
    else:
        wall_text = '%d mm wall' % round(up['wall'])
    measured = 'Outside %d by %d mm, %d mm high, %s' % (round(up['length']), round(up['width']), round(up['height']), wall_text)

    def measure():
        run.stage('Na__LanternAgentDemo.na_reveal(4.0, 1.8)')                  # <-- Four dimensions in 1.8 s, not 4.4 (Adam, 17-Dec-2026)
        run.wait(2.0)
    run.do('Measuring the upstand', measured, measure, pause_s=1.2)
    result['upstand'] = {key: up[key] for key in ('length', 'width', 'height', 'wall', 'top', 'base', 'angle', 'centre')}
    for note in run.notes:
        print('      NOTE: ' + note)

    # 4. THE LANTERN DESIGNER
    url = 'http://localhost:%d/lantern-designer/?testserver_autosignin=AppAdmin&testserver_open_project=%s&testserver_show_3d=1' % (options.port, project_id)

    def open_designer():
        run.set_where('working in the Lantern Designer')
        run.browser_open(url)
        run.say('Opening the Lantern Designer', 'A new lantern design for this job, in Vale\'s own app')
        run.click_text('Isometric')
        run.fit_3d()
    run.do('Opening the Lantern Designer', 'A new lantern design for this job, in Vale\'s own app', open_designer, pause_s=2.0)

    browser_ok = run.page_ready
    # 5. SET OUT TO THE OUTSIDE OF THE UPSTAND
    if browser_ok:
        run.do('Setting out the lantern', 'Sized to the outside of the builders upstand', lambda: run.click_text('Exterior Upstand'), pause_s=2.0)

        def size(label, value):
            def action():
                run.set_control(label, value)
                run.fit_3d()
            return action
        run.do('Length', '%d mm, as measured in SketchUp' % sizes['length'], size('Length', sizes['length']), pause_s=1.6)
        run.do('Width', '%d mm, as measured in SketchUp' % sizes['width'], size('Width', sizes['width']), pause_s=1.6)
        run.do('Roof pitch', '%g degrees, Vale\'s standard' % spec['pitch_degrees'], size('Roof Pitch', spec['pitch_degrees']), pause_s=1.2)

        def open_upstand_section():
            run.click_text('Frame and Builders Upstand')
            time.sleep(0.8)
            run.set_control('Upstand Height', sizes['height'], slide_ms=900)
        run.do('Builders upstand', '%d mm high, as measured' % sizes['height'], open_upstand_section, pause_s=1.2)
        run.do('Upstand wall', '%d mm thick, as measured' % sizes['wall'], lambda: run.set_control('Upstand Thickness', sizes['wall'], slide_ms=900), pause_s=1.2)

        # THE REQUESTED OPTIONS | each set by the editor's own controls, so the app's own rules apply (vents re-set the bars)
        def open_section(title):
            run.click_text(title)
            time.sleep(0.9)

        def pick(text):
            run.click_text(text)
            time.sleep(0.7)
            refused = run.page.evaluate("""() => { const r = document.getElementById('VghLantern__Modal__Root');
                if (!r || !r.classList.contains('VghLantern__Modal__Overlay--visible')) return null;
                const t = r.innerText.replace(/\\s+/g, ' ').trim(); const b = r.querySelector('button:last-of-type'); if (b) b.click(); return t; }""")
            if refused:
                run.notes.append('The Lantern Designer refused "%s": %s' % (text, refused[:300]))
            return refused

        if options.spacing:
            spacing = Na__Demo__Held(float(options.spacing), (300, 800), 'glaze bar spacing', run.notes)

            def bars():
                open_section('Glaze Bars')
                run.set_control('Target Spacing', spacing, slide_ms=1000)
                run.fit_3d()
            run.do('Glaze bar spacing', '%g mm target, as asked; the app rounds to whole panes' % spacing, bars, pause_s=1.4)
        if options.vent and options.vent != 'none':
            vent_card = 'ETR Vent' if options.vent == 'etr' else 'Manual Winder'
            side_label = {'both': 'Both Sides', 'front': 'Front Only', 'back': 'Back Only', 'left': 'Left Only', 'right': 'Right Only'}[options.vent_sides]
            vent_note = '%s, %d bay%s, %d per side, %s' % (vent_card, options.vent_bays, '' if options.vent_bays == 1 else 's', options.vents_per_side, side_label.lower())

            def vents():
                open_section('Ventilation')
                for text in (vent_card, '%d Bay%s' % (options.vent_bays, '' if options.vent_bays == 1 else 's'), '%d Per Side' % options.vents_per_side, side_label):
                    if pick(text):
                        raise Na__Demo__Failure('The Lantern Designer would not take "%s" on this lantern.' % text)
                run.fit_3d()
            run.do('Roof vents', vent_note, vents, pause_s=1.6)
        if options.finial and options.finial != 'none':
            finial_card = 'Ball Finial' if options.finial == 'ball' else 'Spire Finial'

            def finials():
                open_section('Finials')
                pick(finial_card)
                run.fit_3d()
            run.do('Finials', '%ss on the ridge' % finial_card, finials, pause_s=1.4)
    else:
        for title_text in ('Setting out the lantern', 'Length', 'Width', 'Roof pitch', 'Builders upstand', 'Upstand wall'):
            run.do(title_text, 'The Lantern Designer did not open', lambda: None, pause_s=0)

    # 11. THE DESIGN CHECKED | the app's own validator and the solver's setting-out checks
    design = {}

    def check():
        deadline = time.time() + 15
        got = None
        while time.time() < deadline:
            got = run.call('vgh_lantern_project_get', project=project_id, target='sandbox', sandbox_port=options.port)
            brief = (got.get('summary') or got).get('lanterns', [{}])[0] if isinstance(got, dict) else {}
            if brief.get('widthMm') == sizes['length'] and brief.get('depthMm') == sizes['width'] and float(brief.get('pitchDegrees') or 0) == float(spec['pitch_degrees']):
                break
            time.sleep(1.0)
        solved = run.call('vgh_lantern_solve', project=project_id, target='sandbox', sandbox_port=options.port)
        design['solve'] = solved
        lantern = solved.get('solve') or solved
        checks = lantern.get('SettingOutChecks') or {}
        dims = (lantern.get('Configuration') or {})
        saved_ok = dims.get('WidthMm', sizes['length']) == sizes['length'] and dims.get('DepthMm', sizes['width']) == sizes['width']
        saved_ok = saved_ok and dims.get('SizeBasis', 'externalUpstand') == 'externalUpstand'
        if not saved_ok or dims.get('UpstandHeightMm', sizes['height']) != sizes['height'] or dims.get('UpstandThicknessMm', sizes['wall']) != sizes['wall']:
            run.call('vgh_lantern_lantern_configure', project=project_id, target='sandbox', sandbox_port=options.port, size_basis='externalUpstand',
                     width_mm=sizes['length'], depth_mm=sizes['width'], pitch_degrees=spec['pitch_degrees'], upstand_height_mm=sizes['height'],
                     upstand_thickness_mm=sizes['wall'], roof_form=spec['roof_form'])
            run.notes.append('The page\'s autosave had not caught up, so the measured sizes were written through the MCP.')
            lantern = (run.call('vgh_lantern_solve', project=project_id, target='sandbox', sandbox_port=options.port).get('solve') or {})
            checks = lantern.get('SettingOutChecks') or {}
        design['checks'] = '%s of %s' % (checks.get('Passed'), checks.get('Total'))
        design['warnings'] = len(lantern.get('Warnings') or [])
        design['bars'] = (lantern.get('GlazeBars') or {}).get('TotalBars')
        design['panes'] = len(lantern.get('GlazingPanels') or []) if isinstance(lantern.get('GlazingPanels'), list) else (lantern.get('GlazingPanels') or {}).get('Count')
        if run.page:
            run.click_text('Isometric')
            run.fit_3d()
            try:
                run.page.evaluate('(b) => NaAgentDemo.ring(b, 2600)', run.element_box('No issues', exact=False))
            except Na__Demo__Failure:
                pass
        run.say('Checking the design', 'Setting-out checks %s passed, %s warnings' % (design['checks'], design['warnings']))
        if checks.get('Passed') != checks.get('Total') or design['warnings']:
            raise Na__Demo__Failure('The solver reports setting-out checks %s and %s warnings.' % (design['checks'], design['warnings']))
    run.do('Checking the design', 'The Lantern Designer\'s own checks', check, pause_s=2.2)
    result['design'] = {key: design.get(key) for key in ('checks', 'warnings', 'bars', 'panes')}

    # 12. SAVED AND SENT
    build = {}

    def export():
        made = run.call('vgh_lantern_export_sketchup', project=project_id, target='sandbox', sandbox_port=options.port, output_path=build_path,
                        exported_by=spec['agent_name'])
        build.update(made)
        run.say('Sending it to SketchUp', 'The build file: %.1f MB, every part of the lantern' % (float(made.get('bytesWritten') or 0) / 1e6))
        if options.pictures and run.page:
            try:
                run.page.screenshot(path=os.path.join(options.pictures, 'LanternDesigner__Design.png'))
            except Exception:
                pass
    run.do('Sending it to SketchUp', 'Saved, then exported as the SketchUp build', export, pause_s=1.6)
    result['build'] = {'path': build.get('outputPath'), 'bytes': build.get('bytesWritten')}

    # 13. INTO SKETCHUP | built at the origin, as every import is, then set down at once beside the upstand, on its Front side
    placed = {}
    cx, cy = up['centre']
    rot = float(up['angle'])
    lift = float(up['top']) + 1400.0
    span = max(sizes['length'], sizes['width'])
    across = [-math.sin(math.radians(rot)), math.cos(math.radians(rot))]       # <-- Square to the upstand's long side
    if across[0] * -0.5 + across[1] * -1.0 < 0:                                 # <-- The side the camera looks from
        across = [-across[0], -across[1]]
    gap = span / 2.0 + sizes['width'] / 2.0 + 900.0
    sx, sy = cx + across[0] * gap, cy + across[1] * gap

    def bring_in():
        run.set_where('working in SketchUp')
        run.front('sketchup')
        run.stage('Na__LanternAgentDemo.na_set(:dims, [])')                     # <-- The orange outline stays as the target; the figures go
        frame = [[cx - span / 2 - 300, cy - span / 2 - 300, up['base']], [cx + span / 2 + 300, cy + span / 2 + 300, lift + 900],
                 [sx - span / 2 - 300, sy - span / 2 - 300, up['base']], [sx + span / 2 + 300, sy + span / 2 + 300, lift + 900]]
        run.stage('Na__LanternAgentDemo.na_frame(%s, [-0.45, -1.0, 0.62], 1.4, 1.02)' % Na__Rb__Json(frame))
        run.stage('Na__LanternAgentDemo.na_defs_snapshot')                       # <-- So na_mark can mark the part definitions this import makes
        made = run.call('vgh_lantern_sketchup_import', json_path=build_path, pid=run.su_pid, whitecard_materials=True)
        instance = (made.get('instances') or [{}])[0]
        placed['pid'] = instance.get('persistent_id')
        placed['definition'] = made.get('definition_name')
        if not placed['pid']:
            raise Na__Demo__Failure('The import did not report the lantern it placed.')
        run.stage('Na__LanternAgentDemo.na_fly(%d, %s, 0)' % (placed['pid'], Na__Rb__Json([[sx, sy, up['base'], 0], [sx, sy, up['base'], 0]])))
        label = '%s__01' % placed['definition']
        run.stage('Na__LanternAgentDemo.na_mark(%d, %s, %s)' % (placed['pid'], Na__Rb__Str(stamp), Na__Rb__Str(label)))
        placed['name'] = label
        run.say('Bringing the lantern into SketchUp', 'Built part by part from the Lantern Designer\'s file in %.0f s, beside the upstand' % float(made.get('elapsed_s') or 0))
    run.do('Bringing the lantern into SketchUp', 'Frame, glaze bars, glass and joinery, built part by part', bring_in, pause_s=1.8)
    have_lantern = bool(placed.get('pid'))

    def fly(keys, seconds):
        def action():
            if not have_lantern:
                raise Na__Demo__Failure('There is no lantern to move.')
            run.stage('Na__LanternAgentDemo.na_fly(%d, %s, %s)' % (placed['pid'], Na__Rb__Json(keys), seconds))
            run.wait(seconds + 0.25)
        return action
    run.do('Lifting it clear', 'Up, %d mm above the top of the upstand' % round(lift - up['top']), fly([[sx, sy, up['base'], 0], [sx, sy, lift, 0]], 2.6), pause_s=1.2)
    turn_note = 'Turned %.1f degrees, square to the upstand' % abs(rot) if abs(rot) > 0.05 else 'Already square to the upstand: its long side runs along red'
    run.do('Lining it up', turn_note, fly([[sx, sy, lift, 0], [sx, sy, lift, rot]], 2.2 if abs(rot) > 0.05 else 0.6), pause_s=1.4)
    run.do('Moving it over the upstand', 'To the centre of the upstand, %d, %d' % (round(cx), round(cy)), fly([[sx, sy, lift, rot], [cx, cy, lift, rot]], 3.2), pause_s=1.2)

    def set_down():
        fly([[cx, cy, lift, rot], [cx, cy, up['base'], rot]], 3.0)()
        run.stage('Na__LanternAgentDemo.na_settle(%d, %s, %s, %s, %s)' % (placed['pid'], cx, cy, up['base'], rot))
    run.do('Setting it down', 'Onto the upstand, its base on the deck at %d mm' % round(up['base']), set_down, pause_s=1.6)

    # 18. THE FIT, PROVED
    fit = {}

    def prove():
        if not have_lantern:
            raise Na__Demo__Failure('There is no lantern to check.')
        fit.update(run.stage('Na__LanternAgentDemo.na_check_fit(%d, %s)' % (placed['pid'], Na__Rb__Json(up))))
        corners = [[p[0], p[1], up['top']] for p in up['outer']] + [[cx, cy, up['top'] + 2400]]
        run.stage('Na__LanternAgentDemo.na_frame(%s, [-0.6, -1.0, 0.85], 1.4, 1.25)' % Na__Rb__Json(corners))
        run.say('Checking the fit', 'Its own upstand against the one in the model: within %.1f mm' % float(fit.get('worstMm') or 0))
        if not fit.get('ok'):
            raise Na__Demo__Failure('The lantern is out by %s mm: %s' % (fit.get('worstMm'), json.dumps(fit.get('off'))))
    run.do('Checking the fit', 'Its own upstand against the one in the model', prove, pause_s=3.0)
    result['fit'] = fit

    # 19. FINISHED | a slow turn round it, then rest on a three-quarter view
    def finish():
        distance = span * 1.6 + 3400.0
        start = -120.0
        run.stage('Na__LanternAgentDemo.na_orbit(%s, %s, %s, %s, %s, %s)' % (Na__Rb__Json([cx, cy, up['top'] + 300]), distance, distance * 0.5, start, 95.0, 8.0))
        run.wait(8.2)
    run.do('Finished', 'A Vale lantern on the upstand, designed and placed by the agent', finish, pause_s=0.5)

    took = time.time() - run.started
    if options.pictures:
        try:
            run.stage('Na__LanternAgentDemo.na_picture(%s)' % Na__Rb__Str(os.path.join(options.pictures, 'SketchUp__Model.png').replace('\\', '/')))
            Na__Screen__Grab(os.path.join(options.pictures, 'Screen__Finished.png'), run.su_hwnd)
        except Na__Demo__Failure:
            pass
    print('Done in %d min %02d s. %s' % (took // 60, took % 60, ('FAILED STEPS: ' + '; '.join(run.failed)) if run.failed else 'Every step ran.'))
    for note in run.notes:
        print('      NOTE: ' + note)
    result['options'] = {'spacing': options.spacing, 'vent': options.vent, 'ventBays': options.vent_bays if options.vent else None,
                         'ventsPerSide': options.vents_per_side if options.vent else None, 'ventSides': options.vent_sides if options.vent else None,
                         'finial': options.finial}
    result.update({'ok': not run.failed, 'failed': run.failed, 'seconds': round(took), 'sizes': sizes, 'pitch': spec['pitch_degrees'],
                   'lantern': placed, 'holdSeconds': options.hold_s, 'buildPath': build_path})
    print('RESULT ' + json.dumps(result))
    sys.stdout.flush()

    if options.hold_s > 0:
        print('The finished result stays up for %d s.' % options.hold_s)
        waited = 0.0
        while waited < options.hold_s:
            time.sleep(min(15.0, options.hold_s - waited))
            waited += 15.0
            run.say('Ready to check', 'A Vale lantern on the upstand, designed and placed by the agent')
    run.close_browser()
    try:
        run.stage('Na__LanternAgentDemo.na_overlay_off')
    except Na__Demo__Failure:
        pass
    Na__Demo__StopServer(options.port)
    return 1 if run.failed else 0

# endregion -------------------------------------------------------------------


if __name__ == '__main__':
    sys.exit(Na__Demo__Main())

# =============================================================================
# END OF FILE
# =============================================================================
