"""The PDF export waits for the terms library, proved with real clicks in headless Edge.

Roof vent documents round, 09-Dec-2026 (DATUM v1.28). The VALIDATOR saw "The standard terms
library could not be read" block an export from Preview and Send with every file served. The
fix: Preview and Send loads the library itself, and the export waits for it, the button busy.
This check opens Preview and Send and clicks Export PDF straight away, with the terms files
HELD by the check until it has looked at the button, in three cases:

1. Terms pages on: the button says it is busy and is disabled while the files are held; once
   they land the export runs, with no terms error.
2. Terms pages off: the export runs at once, files still held (it never waits).
3. Terms pages on and one file missing (404): busy while held; afterwards the export is
   blocked and the banner names the missing section.

The PDF writer is replaced in the page by a recorder, so nothing is downloaded. Run against
YOUR OWN testing server (sandbox data), never Adam's 8031:
    python -I -B 60__Dev__WebBuildUtils/VghLantern__DevCheck__ExportWaitsForTerms__.py [--port 8067]
Needs Python Playwright with Microsoft Edge. Exit code 0 when every check passes.
"""
import argparse
import asyncio
import sys

from playwright.async_api import async_playwright

ROUTE = '/lantern-designer/'
PROJECT = '3010__WalkersPalace'
TERMS_GLOB = '**/07__Data__TermsAndConditionsLibrary/**'
MISSING = 'VghLantern__Terms__02__Payment__.txt'
EXPORT = '[data-vghlantern-preview-action="exportPdf"]'
CASE_LIMIT_S = 150                                                  # <-- Inside the script: a stop from outside would orphan Edge

JS_READY = """() => {
    const s = window.VghLantern__AppCore__StateManager;
    return !!(s && s.VghLantern__StateManager__GetState().currentMode === 'LanternEditor' &&
              window.VghLantern__PdfWriter__Document && window.VghLantern__DocPreview__DocumentState);
}"""

JS_INSTRUMENT = """(termsOn) => {
    window.__t = { t0: performance.now(), writes: [], toasts: [] };
    const W = window.VghLantern__PdfWriter__Document;
    W.VghLantern__PdfWriter__Document__Write = async function(pages) {
        __t.writes.push({ at: Math.round(performance.now() - __t.t0), pages: (pages || []).length });
        return true;
    };
    const T = window.VghLantern__AppNotifications__Toast;
    if (T && T.VghLantern__Toast__Show) {
        const show = T.VghLantern__Toast__Show;
        T.VghLantern__Toast__Show = function(m, k) { __t.toasts.push(k + ': ' + m); return show.apply(this, arguments); };
    }
    const S = window.VghLantern__DocPreview__DocumentState;
    S.VghLantern__DocPreview__DocumentState__SetViewStatePartial({ ShowTermsPages: termsOn, ShowDrawingTermsPages: termsOn });
    return S.VghLantern__DocPreview__DocumentState__IncludesTermsPages();
}"""

JS_BUTTON = """(sel) => {
    const b = document.querySelector(sel);
    return b ? { text: b.textContent.trim(), disabled: b.disabled, busy: b.getAttribute('aria-busy') } : null;
}"""

JS_STATE = """() => ({
    writes: __t.writes, toasts: __t.toasts,
    banner: (document.body.innerText.match(/[^\\n]*terms library[^\\n]*/gi) || []).join(' | ')
})"""

RESULTS = []


def check(label, ok, detail=''):
    RESULTS.append(ok)
    print('%s  %s%s' % ('PASS' if ok else 'FAIL', label, ('  ' + detail) if detail else ''))


async def run_case(pw, port, name, terms_on, missing):
    browser = await pw.chromium.launch(channel='msedge', headless=True)
    try:
        page = await browser.new_page(viewport={'width': 1600, 'height': 950})
        release = asyncio.Event()
        fetched = []

        async def hold(route):
            fetched.append(route.request.url.rsplit('/', 1)[-1])
            await release.wait()
            if missing and missing in route.request.url:
                await route.fulfill(status=404, body='gone')
            else:
                await route.continue_()

        await page.route(TERMS_GLOB, hold)
        await page.goto('http://localhost:%d%s?testserver_autosignin=AppAdmin&testserver_open_project=%s' % (port, ROUTE, PROJECT), wait_until='commit')
        print('   [%s] page opening' % name, flush=True)
        await page.wait_for_function(JS_READY, timeout=120000)
        print('   [%s] editor ready' % name, flush=True)
        includes = await page.evaluate(JS_INSTRUMENT, terms_on)

        print('\n== %s (terms pages %s, %s)' % (name, 'on' if includes else 'off', ('%s answers 404' % missing) if missing else 'every file served'))
        await page.get_by_role('button', name='Preview & Send').click()
        await page.locator(EXPORT).click(timeout=120000)                    # <-- A real click, as soon as the button can take one
        await asyncio.sleep(0.3)
        during = await page.evaluate(JS_BUTTON, EXPORT)
        state_held = await page.evaluate(JS_STATE)
        await asyncio.sleep(1.5)
        still = await page.evaluate(JS_STATE)
        print('   while the terms are held: button %s; writes %s; files asked for %d' % (during, still['writes'], len(fetched)))

        release.set()
        await asyncio.sleep(4)
        after = await page.evaluate(JS_STATE)
        button_after = await page.evaluate(JS_BUTTON, EXPORT)
        print('   after they land: writes %s; toasts %s; banner "%s"; button %s' % (after['writes'], after['toasts'], after['banner'][:200], button_after))
        return {'during': during, 'held': state_held, 'still': still, 'after': after, 'button_after': button_after, 'fetched': fetched}
    finally:
        try:
            await asyncio.wait_for(browser.close(), 20)                   # <-- A frozen page can hang the close; the driver's exit ends it then
        except Exception as close_error:
            print('   browser close did not finish: %s' % type(close_error).__name__, flush=True)


async def limited(pw, port, name, terms_on, missing):
    # The case is cancelled inside its time limit, so run_case's finally still
    # closes its Edge (board POST 50: timeouts outside the script left orphans).
    try:
        return await asyncio.wait_for(run_case(pw, port, name, terms_on, missing), CASE_LIMIT_S)
    except asyncio.TimeoutError:
        check('%s finished inside %d s' % (name, CASE_LIMIT_S), False)
        return None


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8067)
    args = ap.parse_args()
    if args.port in (8020, 8030, 8031, 8032, 8033):
        sys.exit('Refused: port %d is not an agent port.' % args.port)

    async with async_playwright() as pw:
        on = await limited(pw, args.port, 'TERMS ON', True, None)
        if on is None: return finish()
        check('terms on: the button is busy and disabled while the files are on their way',
              bool(on['during']) and on['during']['disabled'] and on['during']['busy'] == 'true' and 'Loading' in on['during']['text'],
              str(on['during']))
        check('terms on: nothing is written while they are held', not on['still']['writes'])
        check('terms on: once they land the export runs, with no terms error or blocked toast',
              len(on['after']['writes']) == 1 and not on['after']['toasts'] and 'could not be read' not in on['after']['banner'],
              '%s %s' % (on['after']['writes'], on['after']['toasts']))
        check('terms on: the button is back to Export PDF and enabled',
              bool(on['button_after']) and on['button_after']['text'] == 'Export PDF' and not on['button_after']['disabled'],
              str(on['button_after']))

        off = await limited(pw, args.port, 'TERMS OFF', False, None)
        if off is None: return finish()
        check('terms off: the export runs at once, the files still held (it never waits)',
              len(off['held']['writes']) == 1 and not (off['during'] or {}).get('busy'),
              '%s, button %s' % (off['held']['writes'], off['during']))

        gone = await limited(pw, args.port, 'ONE FILE MISSING', True, MISSING)
        if gone is None: return finish()
        check('missing: the button is busy while the files are on their way',
              bool(gone['during']) and gone['during']['disabled'] and 'Loading' in gone['during']['text'], str(gone['during']))
        check('missing: after the wait the export is blocked, nothing written',
              not gone['after']['writes'] and any('Resolve the errors' in t for t in gone['after']['toasts']),
              str(gone['after']['toasts']))
        check('missing: the banner says the library could not be read and names the section',
              'could not be read' in gone['after']['banner'] and 'Payment' in gone['after']['banner'], gone['after']['banner'][:220])

    finish()


def finish():
    failed = RESULTS.count(False)
    print('\n' + ('ALL CHECKS PASSED' if not failed else '%d CHECK(S) FAILED' % failed))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    asyncio.run(main())
