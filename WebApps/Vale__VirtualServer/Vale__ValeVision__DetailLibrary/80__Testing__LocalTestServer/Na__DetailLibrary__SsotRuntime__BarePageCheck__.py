"""
=============================================================================
VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: BARE PAGE CHECK (HEADLESS EDGE)
=============================================================================

FILE     : Na__DetailLibrary__SsotRuntime__BarePageCheck__.py
PURPOSE  : The contract's host-free proof, run headless: on an AGENT's own
           Lantern testing server (sandbox data), sign in as the sandbox
           Employee, open the bare host page (three mapped to the Lantern's own
           vendored r184), and with REAL mouse moves and clicks open and shut
           44_3001 for each opener and placement. Reports the joint angle, the
           clevis drift and the hover prompt, and saves a screenshot per state.
USE      : python Na__DetailLibrary__SsotRuntime__BarePageCheck__.py --port 8063 --out <folder>
           [--opener etr,manual] [--place front,back]
RULES    : Refuses the house ports (8020, 8030 to 8033, 8046). The sandbox
           password is read from the testing server's own status and is never
           printed, logged or written.
SERVING  : The testing server (like the live server) never serves an
           8?__Testing folder, and this page must never be deployed. So the
           page itself is handed to the browser from disk AT the testing
           server's own address (Playwright page.route); everything it loads
           (the runtime modules, the Lantern's three, the API, the GLBs) is
           fetched from the testing server as any host would.
CREATED  : 08-Dec-2026 (Detail Library v0.7.16, the SSOT shared runtime)

=============================================================================
"""

import argparse
import json
import os
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

FORBIDDEN_PORTS = {8020, 8030, 8031, 8032, 8033, 8046}
PAGE_PATH = '/detail-library/80__Testing__LocalTestServer/Na__DetailLibrary__SsotRuntime__BarePage__.html'
PAGE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Na__DetailLibrary__SsotRuntime__BarePage__.html')


def sandbox_login(port):
    """(email, password) of the sandbox Employee account (falls back to the first account)."""
    with urllib.request.urlopen('http://127.0.0.1:%d/_testserver/api/status' % port, timeout=8) as res:
        status = json.loads(res.read().decode('utf-8'))
    sandbox = status.get('Sandbox') or {}
    accounts = sandbox.get('Accounts') or []
    if not accounts or not sandbox.get('Password'):
        raise SystemExit('No sandbox accounts on port %d (is it a sandbox testing server?)' % port)
    pick = next((a for a in accounts if str(a.get('Level', '')).lower() == 'employee'), accounts[0])
    return pick['Email'], sandbox['Password'], pick.get('Level')


def wait_ready(page, timeout_s=120):
    end = time.time() + timeout_s
    while time.time() < end:
        st = page.evaluate('() => window.__DlSsotBare ? window.__DlSsotBare.Status : null')
        if st in ('ready', 'error'):
            return st
        time.sleep(0.5)
    return 'timeout'


def find_click_point(page, prefer_kinds):
    """A screen point whose raycast resolves to an action of a preferred kind (the opener first, then the sash).

    Each kind tries every part's bounding-box centre first, then an 8 px grid over the page: a small
    part (the Manual winder) can show only an edge whose centre is hidden behind the frame."""
    return page.evaluate('''(kinds) => {
        const b = window.__DlSsotBare;
        const uids = Array.from(b.Built.NodesByUid.values()).filter((e) => e.unitGroup).map((e) => e.uid);
        for (const kind of kinds) {
            for (const uid of uids) {
                const p = b.ScreenPointOf(uid);
                if (!p || p.x < 5 || p.y < 5 || p.x > innerWidth - 5 || p.y > innerHeight - 5) continue;
                const hit = b.PickAt(p.x, p.y);
                if (hit && hit.action === kind) return { x : p.x, y : p.y, uid : hit.uid, kind : kind, via : 'centre' };
            }
            for (let y = 40; y < innerHeight - 10; y += 8) {
                for (let x = 10; x < innerWidth - 10; x += 8) {
                    const hit = b.PickAt(x, y);
                    if (hit && hit.action === kind) return { x : x, y : y, uid : hit.uid, kind : kind, via : 'grid' };
                }
            }
        }
        return null;
    }''', prefer_kinds)


def settle(page, seconds, max_s=40.0):
    """Wait at least `seconds`, then until the rig is still (SwiftShader draws slowly and the rig steps at most 24 ms a frame)."""
    start = time.time()
    while True:
        time.sleep(0.25)
        snap = page.evaluate('() => window.__DlSsotBare.Snapshot()')
        waited = time.time() - start
        if (waited >= seconds and not snap.get('moving')) or waited > max_s:
            snap['settleS'] = round(waited, 1)
            return snap


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8063)
    ap.add_argument('--out', required=True)
    ap.add_argument('--opener', default='etr,manual')
    ap.add_argument('--place', default='front,back')
    args = ap.parse_args()
    if args.port in FORBIDDEN_PORTS:
        raise SystemExit('Refused: port %d is a house server. Use your own testing server.' % args.port)
    os.makedirs(args.out, exist_ok=True)

    email, password, level = sandbox_login(args.port)
    base = 'http://localhost:%d' % args.port
    results = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
        with open(PAGE_FILE, 'rb') as fh:
            page_body = fh.read()
        ctx.route('**' + PAGE_PATH + '*', lambda route: route.fulfill(
            status=200, body=page_body, headers={'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}))
        resp = ctx.request.post(base + '/lantern-designer/api/accounts/login',
                                data=json.dumps({'email': email, 'password': password}),
                                headers={'Content-Type': 'application/json'})
        if resp.status != 200:
            raise SystemExit('Sandbox sign-in failed: HTTP %d' % resp.status)

        for opener in [o for o in args.opener.split(',') if o]:
            for place in [p for p in args.place.split(',') if p]:
                page = ctx.new_page()
                console_errors = []
                page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
                page.goto(base + PAGE_PATH + '?id=44_3001&opener=%s&place=%s' % (opener, place))
                st = wait_ready(page)
                row = {'opener': opener, 'place': place, 'status': st}
                if st != 'ready':
                    row['error'] = page.evaluate('() => window.__DlSsotBare && window.__DlSsotBare.Error')
                    row['consoleErrors'] = console_errors[:5]
                    results.append(row)
                    page.close()
                    continue

                info = page.evaluate('() => ({ three : window.__DlSsotBare.ThreeRevision, meshes : window.__DlSsotBare.Meshes, mechs : window.__DlSsotBare.Mechs, stamp : window.__DlSsotBare.Stamp })')
                row.update(info)
                shut0 = settle(page, 1.0)
                page.screenshot(path=os.path.join(args.out, 'BarePage__44_3001__%s__%s__1-Shut.png' % (opener, place)))

                kind = 'etr_actuator' if opener == 'etr' else 'manual_screwjack'
                target = find_click_point(page, [kind, 'casement'])
                row['clickTarget'] = target
                if not target:
                    row['error'] = 'no clickable point found'
                    results.append(row)
                    page.close()
                    continue

                # A real pointer: move (hover prompt), then press and release
                page.mouse.move(target['x'] - 30, target['y'] - 30)
                page.mouse.move(target['x'], target['y'], steps=6)
                time.sleep(0.3)
                row['hoverPrompt'] = page.evaluate('() => window.__DlSsotBare.PromptText()')
                page.mouse.click(target['x'], target['y'])
                opened = settle(page, 3.5)
                page.screenshot(path=os.path.join(args.out, 'BarePage__44_3001__%s__%s__2-Open.png' % (opener, place)))

                target2 = find_click_point(page, [kind, 'casement'])
                if target2:
                    page.mouse.move(target2['x'], target2['y'], steps=4)
                    page.mouse.click(target2['x'], target2['y'])
                shut1 = settle(page, 3.5)
                page.screenshot(path=os.path.join(args.out, 'BarePage__44_3001__%s__%s__3-ShutAgain.png' % (opener, place)))

                def joint(s):
                    j = [x for x in s['joints'] if not x['isVirtual']]
                    return j[0]['currentValue'] if j else None

                def drift(s):
                    d = [m['drift'] for m in s['mechanisms'] if m['drift'] is not None]
                    return max(d) if d else None

                row.update({
                    'openSettleS'  : opened.get('settleS'),
                    'shutSettleS'  : shut1.get('settleS'),
                    'shutAngle'    : joint(shut0),
                    'openAngle'    : joint(opened),
                    'openIsOpen'   : opened['open'],
                    'openDriftMm'  : drift(opened),
                    'shutAgain'    : joint(shut1),
                    'shutDriftMm'  : drift(shut1),
                    'consoleErrors': console_errors[:5]
                })
                row['pass'] = bool(
                    row['shutAngle'] == 0 and row['openIsOpen'] and row['openAngle'] and row['openAngle'] > 10
                    and row['shutAgain'] == 0 and (row['openDriftMm'] or 0) < 0.0005 and (row['shutDriftMm'] or 0) < 0.0005
                    and not console_errors
                )
                results.append(row)
                page.close()

        browser.close()

    out_json = os.path.join(args.out, 'BarePage__44_3001__Results__.json')
    with open(out_json, 'w', encoding='utf-8') as fh:
        json.dump({'port': args.port, 'signedInAs': level, 'results': results}, fh, indent=2)
    for r in results:
        print('%-6s %-5s %s  shut %s -> open %s (drift %s) -> shut %s  prompt "%s"  %s' % (
            r['opener'], r['place'], 'PASS' if r.get('pass') else 'FAIL', r.get('shutAngle'), r.get('openAngle'),
            r.get('openDriftMm'), r.get('shutAgain'), r.get('hoverPrompt', ''), r.get('error', '')))
    print('Results: ' + out_json)
    sys.exit(0 if results and all(r.get('pass') for r in results) else 1)


if __name__ == '__main__':
    main()
