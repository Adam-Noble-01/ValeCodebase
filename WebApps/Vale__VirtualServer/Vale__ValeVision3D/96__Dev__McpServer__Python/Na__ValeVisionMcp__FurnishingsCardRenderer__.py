#!/usr/bin/env python3
# =============================================================================
# VALEVISION 3D MCP - DRAW THE FURNISHINGS CARD PICTURES
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__FurnishingsCardRenderer__.py
# PURPOSE    : Draw every furnishings version still without its card picture, through the app's
#              own loader and PureEngine in headless Edge, and write each as its WebP
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Adam's answer 5 (25-Nov-2026): card pictures are drawn by ValeVision's own whitecard engine at
#   conversion. Plan of record: ValeVision__PLAN__FurnishingsSystem__.md, F05.
# - USE:
#     python Na__ValeVisionMcp__FurnishingsCardRenderer__.py [--library DIR] [--only 18_1001] [--redraw]
#   --redraw draws every version again (a new look for every card); without it only missing ones.
# - WHAT IT DRAWS COMES FROM THE BUILD UTIL (Na__Furnishings__BuildUtil__Library__.py thumbs): the
#   versions whose Version__ThumbnailFile is not there yet. It never touches a GLB or a record.
# - THE PAGE IS Na__ValeVisionMcp__FurnishingsCardRenderer__.mjs, served here on 127.0.0.1 at a free port (the
#   system picks, never a fixed one) with /app/ mapped to the app's root, /lib/ to the library, and the
#   app's own import map copied from index.html at run time, so nothing of the app is duplicated.
# - HEADLESS EDGE, SOFTWARE RENDERED: Playwright with channel msedge and SwiftShader (note 17 of the
#   vgh-valevision3d skill), about 5 s a card once the engine is warm.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1, MCP 1.2.1)
# - Initial build.
#
# =============================================================================

import argparse
import base64
import functools
import http.server
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
from pathlib import Path

NA_HERE       = Path(__file__).resolve().parent
NA_APP_DIR    = NA_HERE.parent
NA_LIBRARY    = NA_APP_DIR / '55__Furnishings__AssetLibrary'
NA_BUILD_UTIL = NA_LIBRARY / 'Na__Furnishings__BuildUtil__Library__.py'
NA_PAGE_MODULE = 'Na__ValeVisionMcp__FurnishingsCardRenderer__.mjs'
NA_PORT       = 0                                                       # <-- 0: a free port the system picks. A fixed one clashed with this job's own testing server on 8044
NA_FORBIDDEN  = {8020, 8030, 8031, 8032}
NA_SIZE       = (480, 360)                                              # <-- 4:3, plan section 4.1
NA_ARGS       = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


# -----------------------------------------------------------------------------
# REGION | The Page and Its Server
# -----------------------------------------------------------------------------

def Na__FurnCard__ImportMap():
    """The app's own import map, from index.html, its paths turned to /app/."""
    text = (NA_APP_DIR / 'index.html').read_text(encoding='utf-8')
    match = re.search(r'<script type="importmap">(.*?)</script>', text, re.S)
    if not match:
        raise SystemExit('index.html has no import map.')
    document = json.loads(match.group(1))
    for key, value in list(document.get('imports', {}).items()):
        if not re.match(r'^[a-z]+:|^/', value):
            document['imports'][key] = '/app/' + re.sub(r'^\./', '', value)
    return document


def Na__FurnCard__PageHtml():
    """The card page: a canvas, the import map and the page module."""
    return ('<!doctype html><html><head><meta charset="utf-8"><title>Furnishings card</title>'
            '<script type="importmap">%s</script>'
            '<style>html,body{margin:0;background:#fff;overflow:hidden}canvas{display:block}</style></head>'
            '<body><canvas id="renderCanvas"></canvas><script type="module" src="/mcp/%s"></script></body></html>'
            % (json.dumps(Na__FurnCard__ImportMap()), NA_PAGE_MODULE))


class Na__FurnCard__Handler(http.server.BaseHTTPRequestHandler):
    """Serves /card.html, /app/ (the app's root), /lib/ (the library) and /mcp/ (this folder)."""

    roots = {}

    def log_message(self, *_args):
        return

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path == '/favicon.ico':                                             # <-- The browser asks; an empty answer keeps the console clean
            self.send_response(204)
            self.end_headers()
            return None
        if path == '/card.html':
            return self.Na__Send(Na__FurnCard__PageHtml().encode('utf-8'), 'text/html; charset=utf-8')
        for prefix, root in self.roots.items():
            if path.startswith(prefix):
                rel = Path(*[part for part in path[len(prefix):].split('/') if part and part != '..'])
                full = (root / rel).resolve()
                if root.resolve() in full.parents and full.is_file():
                    kind = 'text/javascript' if full.suffix in ('.js', '.mjs') else ('model/gltf-binary' if full.suffix == '.glb' else (mimetypes.guess_type(str(full))[0] or 'application/octet-stream'))
                    return self.Na__Send(full.read_bytes(), kind)
        self.send_error(404)

    def Na__Send(self, body, kind):
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Drawing
# -----------------------------------------------------------------------------

def Na__FurnCard__Jobs(library, only, redraw):
    """What to draw: the build util's list of versions without a picture, or every version on --redraw."""
    if redraw:
        jobs = []
        index = json.loads((library / 'FurnishingsLibrary__Index__.json').read_text(encoding='utf-8'))
        for row in index['FurnishingsLibrary__Index__Assets']:
            for version, files in row['Asset__Versions'].items():
                jobs.append({'code': row['Asset__Id'], 'version': version,
                             'mesh': str(library / files['Version__MeshFile']),
                             'linework': str(library / files['Version__LineworkFile']) if files['Version__LineworkFile'] else None,
                             'thumbnail': str(library / files['Version__ThumbnailFile'])})
    else:
        done = subprocess.run([sys.executable, str(NA_BUILD_UTIL), 'thumbs', '--library', str(library)], capture_output=True, text=True, encoding='utf-8', timeout=120)
        if done.returncode != 0:
            raise SystemExit('The build util could not list them: %s' % (done.stdout + done.stderr)[-600:])
        jobs = json.loads(done.stdout)
    return [job for job in jobs if not only or job['code'] in only]


def Na__FurnCard__Draw(library, jobs, port):
    """Serve the page, open headless Edge, draw every job. Returns one row per job."""
    if port in NA_FORBIDDEN:
        raise SystemExit('Port %d belongs to someone else.' % port)
    from playwright.sync_api import sync_playwright
    Na__FurnCard__Handler.roots = {'/app/': NA_APP_DIR, '/lib/': library, '/mcp/': NA_HERE}
    http.server.ThreadingHTTPServer.allow_reuse_address = False               # <-- On Windows reuse lets a second server bind a port in use, silently
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Na__FurnCard__Handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    rows, errors = [], []
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel='msedge', headless=True, args=NA_ARGS)
            try:
                page = browser.new_page(viewport={'width': NA_SIZE[0], 'height': NA_SIZE[1]})
                page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto('http://127.0.0.1:%d/card.html' % port)
                page.wait_for_function("document.documentElement.dataset.naFurnCardReady === '1'", timeout=60000)
                for job in jobs:
                    def to_url(path):
                        return '/lib/' + Path(path).resolve().relative_to(library.resolve()).as_posix()
                    try:
                        answer = page.evaluate('args => window.Na__FurnCard__Render(args)',
                                               {'mesh': to_url(job['mesh']), 'linework': to_url(job['linework']) if job.get('linework') else None,
                                                'width': NA_SIZE[0], 'height': NA_SIZE[1]})
                        data = base64.b64decode(answer['dataUrl'].split(',', 1)[1])
                        if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
                            raise ValueError('the browser did not encode a WebP')
                        Path(job['thumbnail']).write_bytes(data)
                        rows.append({'code': job['code'], 'version': job['version'], 'written': job['thumbnail'], 'bytes': len(data), 'frames': answer['frames']})
                    except Exception as error:                                 # noqa: BLE001 (one card failing must not lose the others)
                        rows.append({'code': job['code'], 'version': job['version'], 'error': str(error)[:400]})
            finally:
                browser.close()
    finally:
        server.shutdown()
    return rows, errors[:20]

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Main
# -----------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description='Draw the furnishings card pictures through the app\'s own engine.')
    parser.add_argument('--library', default=str(NA_LIBRARY))
    parser.add_argument('--only', action='append', default=[], help='only these codes')
    parser.add_argument('--redraw', action='store_true', help='draw every version again')
    parser.add_argument('--port', type=int, default=NA_PORT)
    args = parser.parse_args()
    library = Path(args.library).resolve()
    jobs = Na__FurnCard__Jobs(library, set(args.only), args.redraw)
    if not jobs:
        print(json.dumps({'drawn': 0, 'rows': [], 'note': 'every version has its picture'}))
        return 0
    rows, errors = Na__FurnCard__Draw(library, jobs, args.port)
    print(json.dumps({'drawn': sum(1 for row in rows if 'written' in row), 'failed': sum(1 for row in rows if 'error' in row), 'rows': rows, 'consoleErrors': errors}, indent=2))
    return 0 if all('written' in row for row in rows) else 1


if __name__ == '__main__':
    sys.exit(main())

# endregion -------------------------------------------------------------------
