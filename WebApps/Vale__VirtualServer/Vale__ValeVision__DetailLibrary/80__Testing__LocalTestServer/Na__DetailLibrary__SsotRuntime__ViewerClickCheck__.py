"""
=============================================================================
VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: VIEWER REAL-CLICK CHECK
=============================================================================

FILE     : Na__DetailLibrary__SsotRuntime__ViewerClickCheck__.py
PURPOSE  : Prove the Detail Library viewer, now a host adapter over the SSOT
           shared runtime, still opens and shuts its details with REAL mouse
           moves and clicks: 44_3001 with the ETR opener and with the Manual
           opener (the configurator's OpenerType), and the 21_1001 side-hung
           casement with its peg stay. Runs headless on an AGENT's own Detail
           Library sandbox (vvdl_sandbox_start port), signed in as the sandbox
           Employee. Reports each hover prompt, the joint angles and the clevis
           drift, and saves a screenshot per state.
HOW      : The page's own Kinematics module (the same URL, so the same module
           instance) lends its pick to find a screen point over each part; the
           mouse then moves and clicks there for real, and only where the canvas
           is the top element (no panel in the way).
USE      : python -I -B Na__DetailLibrary__SsotRuntime__ViewerClickCheck__.py --port 8053 --out <folder>
RULES    : Refuses the house ports (8020, 8030 to 8033, 8046). The sandbox
           password is read from the testing server's own status and is never
           printed, logged or written.
CREATED  : 08-Dec-2026 (Detail Library v0.7.16, the SSOT shared runtime)

=============================================================================
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

FORBIDDEN_PORTS = {8020, 8030, 8031, 8032, 8033, 8046}
KIN_URL = '/detail-library/02__Src__AppModules/25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js'
GPU_ARGS = ['--use-angle=d3d11', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu']


def sandbox_login(port):
    with urllib.request.urlopen('http://127.0.0.1:%d/_testserver/api/status' % port, timeout=8) as res:
        status = json.loads(res.read().decode('utf-8'))
    sandbox = status.get('Sandbox') or {}
    accounts = sandbox.get('Accounts') or []
    if not accounts or not sandbox.get('Password'):
        raise SystemExit('No sandbox accounts on port %d (is it a Detail Library sandbox?)' % port)
    pick = next((a for a in accounts if str(a.get('Level', '')).lower() == 'employee'), accounts[0])
    return pick['Email'], sandbox['Password'], pick.get('Level')


def snapshot(page):
    return page.evaluate('async (u) => (await import(u)).Na__DlKinematics__GetSnapshot()', KIN_URL)


def primary_angle(snap):
    j = [x for x in snap['joints'] if not x['isVirtual']]
    return j[0]['currentValue'] if j else None


def max_drift(snap):
    d = [m.get('clevisDriftMm') for m in snap['mechanisms'] if m.get('clevisDriftMm') is not None]
    return max(d) if d else None


def wait_still(page, min_s=1.0, max_s=20.0):
    """Wait at least min_s, then until every joint angle holds for three polls running."""
    start = time.time()
    last, same = None, 0
    while True:
        time.sleep(0.25)
        snap = snapshot(page)
        key = json.dumps([j['currentValue'] for j in snap['joints']]) + str(snap.get('explodeFactor'))
        same = same + 1 if key == last else 0
        last = key
        if (time.time() - start >= min_s and same >= 3) or time.time() - start > max_s:
            snap['settleS'] = round(time.time() - start, 1)
            return snap


def wait_ready(page, vale_id, timeout_s=90):
    end = time.time() + timeout_s
    while time.time() < end:
        st = page.evaluate('() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null')
        if st and st.get('activeValeId') == vale_id and st.get('meshCount', 0) > 0 and st.get('kinematics', {}).get('joints'):
            return st
        time.sleep(0.5)
    raise SystemExit('%s did not load in %ds' % (vale_id, timeout_s))


def find_points(page, uid_pattern):
    """Screen points whose pick is a part matching uid_pattern, with the canvas the top element there."""
    return page.evaluate('''async ([u, pat]) => {
        const K = await import(u);
        const re = new RegExp(pat, 'i');
        const canvas = document.querySelector('canvas');
        const out = [], seen = new Set();
        for (let y = 60; y < innerHeight - 60; y += 9) {
            for (let x = 20; x < innerWidth - 20; x += 9) {
                const n = K.Na__DlKinematics__PickNodeAtClient(x, y);
                if (!n || !re.test(n.uid)) continue;
                const top = document.elementFromPoint(x, y);
                if (top !== canvas) continue;
                if (seen.has(n.uid) && out.length > 40) continue;
                seen.add(n.uid);
                out.push({ x, y, uid : n.uid });
            }
        }
        return out;
    }''', [KIN_URL, uid_pattern])


def prompt_at(page, pt):
    page.mouse.move(pt['x'] - 25, pt['y'] - 25)
    page.mouse.move(pt['x'], pt['y'], steps=5)
    time.sleep(0.25)
    return page.evaluate('() => { const el = document.getElementById("naDlHoverPrompt"); return el && !el.hidden ? el.textContent : ""; }')


def pick_target(page, choices, tries=30):
    """choices: [(uid_pattern, prompt_pattern), ...] tried in order; the first point whose real hover prompt matches."""
    for uid_pattern, prompt_pattern in choices:
        pts = find_points(page, uid_pattern)
        for pt in pts[:tries] if len(pts) <= tries else pts[::max(1, len(pts) // tries)]:
            text = prompt_at(page, pt)
            if re.search(prompt_pattern, text or '', re.I):
                pt['prompt'] = text
                return pt
    return None


def toggled(a, b):
    """A casement or vent click: an open one shuts, a shut one opens."""
    return (a == 0) if (b is not None and b > 2) else (a is not None and a > 10)


def click(page, pt):
    page.mouse.move(pt['x'], pt['y'], steps=3)
    page.mouse.down()
    time.sleep(0.05)
    page.mouse.up()


def run_case(page, out, name, steps):
    """steps: list of (label, choices, expect) with expect(angle_after, angle_before) -> bool."""
    row = {'case': name, 'steps': [], 'pass': True}
    snap = wait_still(page)
    page.screenshot(path=os.path.join(out, 'Viewer__%s__0-Start.png' % name))
    row['startAngle'] = primary_angle(snap)
    for i, (label, choices, expect) in enumerate(steps, start=1):
        pt = pick_target(page, choices)
        st = {'step': label, 'target': pt}
        if not pt:
            st['error'] = 'no clickable point with that prompt'
            row['steps'].append(st)
            row['pass'] = False
            break
        before = primary_angle(snapshot(page))
        click(page, pt)
        snap = wait_still(page)
        ang = primary_angle(snap)
        st.update({'angleBefore': before, 'angleAfter': ang, 'driftMm': max_drift(snap), 'settleS': snap.get('settleS'),
                   'pegNumber': next((m.get('activePegNumber') for m in snap['mechanisms'] if m['type'] == 'PegStayLinkage'), None)})
        st['pass'] = bool(expect(ang, before) and (st['driftMm'] or 0) < 0.0005)
        row['pass'] = row['pass'] and st['pass']
        page.screenshot(path=os.path.join(out, 'Viewer__%s__%d-%s.png' % (name, i, re.sub(r'[^A-Za-z0-9]+', '', label))))
        row['steps'].append(st)
    return row


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8053)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()
    if args.port in FORBIDDEN_PORTS:
        raise SystemExit('Refused: port %d is a house server. Use your own sandbox.' % args.port)
    os.makedirs(args.out, exist_ok=True)

    email, password, level = sandbox_login(args.port)
    base = 'http://localhost:%d' % args.port
    results, errors = [], []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True, args=GPU_ARGS)
        ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
        resp = ctx.request.post(base + '/detail-library/api/accounts/login',
                                data=json.dumps({'email': email, 'password': password}),
                                headers={'Content-Type': 'application/json'})
        if resp.status != 200:
            raise SystemExit('Sandbox sign-in failed: HTTP %d' % resp.status)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        def on_console(m):
            if m.type != 'error':
                return
            url = (m.location or {}).get('url') or ''
            if url.endswith('/ValeApps__DeployStamp__.json') or url.endswith('/api/accounts/me'):
                return                                                          # <-- The same two benign misses the MCP ignores
            errors.append(m.text + ' @ ' + url)
        page.on('console', on_console)

        # 1. 44_3001, ETR opener, from inside (the detail's own ETR scene): the chain actuator toggles the vent
        page.goto(base + '/detail-library/?detail=44_3001')
        wait_ready(page, '44_3001')
        page.evaluate("() => window.__Na__DetailLibrary__McpBridge.selectScene('SCN-INT-ETR', false)")
        time.sleep(1.0)
        etr = [(r'CFG-RV-ETR', r'^Click ETR chain actuator')]
        results.append(run_case(page, args.out, '44_3001__Etr', [
            ('ETR actuator click', etr, toggled),
            ('ETR actuator click again', etr, toggled),
        ]))

        # 2. 44_3001, Manual opener (in-memory configurator), from its own winder scene: the winder, else the sash
        page.evaluate("(p) => window.__Na__DetailLibrary__McpBridge.configure(p)", {'OpenerType': 'manual'})
        time.sleep(1.0)
        page.evaluate("() => window.__Na__DetailLibrary__McpBridge.selectScene('SCN-INT-MANUAL', false)")
        time.sleep(1.0)
        manual = [(r'PRT-30_206', r'^Click brass screwjack winder'), (r'SASH', r'^Click roof vent sash to wind')]   # <-- The winder's own parts (30_2062 to 30_2066), else the sash
        results.append(run_case(page, args.out, '44_3001__Manual', [
            ('Winder click', manual, toggled),
            ('Winder click again', manual, toggled),
        ]))

        # 3. 21_1001 side-hung casement, from inside (the stays face the room): toggle, toggle, next peg, toggle
        page.goto(base + '/detail-library/?detail=21_1001')
        wait_ready(page, '21_1001')
        page.evaluate("() => window.__Na__DetailLibrary__McpBridge.selectScene('SCN-INT-STAYS', false)")
        time.sleep(1.0)
        casement = [(r'^(?!PRT-STAY|PRT-FASTENER)', r'casement')]
        stay = [(r'PRT-STAY', r'^Click peg stay')]
        results.append(run_case(page, args.out, '21_1001__Casement', [
            ('Casement click', casement, toggled),
            ('Casement click again', casement, toggled),
            ('Stay arm: next peg', stay, lambda a, b: a is not None and a != b),   # <-- The next notch, or shut after the last
            ('Casement click to finish', casement, toggled),
        ]))
        browser.close()

    report = {'port': args.port, 'signedInAs': level, 'results': results, 'pageErrors': errors[:10]}
    with open(os.path.join(args.out, 'Viewer__RealClicks__Results__.json'), 'w', encoding='utf-8') as fh:
        json.dump(report, fh, indent=2)
    for r in results:
        print('%-22s %s  start %s' % (r['case'], 'PASS' if r['pass'] else 'FAIL', r.get('startAngle')))
        for s in r['steps']:
            print('    %-30s %s  %s -> %s  drift %s  peg %s  prompt "%s"  uid %s %s' % (
                s['step'], 'ok ' if s.get('pass') else 'BAD', s.get('angleBefore'), s.get('angleAfter'), s.get('driftMm'),
                s.get('pegNumber'), (s.get('target') or {}).get('prompt', ''), (s.get('target') or {}).get('uid', ''),
                s.get('error', '')))
    print('Page errors: %d' % len(errors))
    ok = results and all(r['pass'] for r in results) and not errors
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
