#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - TOOLS - HEADLESS EDGE SANDBOX & THUMBNAILS
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Tools__LiveApp__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Manage the isolated Detail Library sandbox testing server (port
#              8046), drive the real app in headless Edge via Playwright, test
#              casement kinematics & cross-section cuts, capture screenshots,
#              and bake 4:3 WebP studio thumbnails
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import Na__DetailLibraryMcp__Server__Core__ as Na__Core
from Na__DetailLibraryMcp__Server__Core__ import Na__Result__Data, Na__Tool, Na__ToolError

NA_GPU_ARGS    = ['--use-angle=d3d11', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu']
NA_SOFT_ARGS   = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
NA_STATUS_PATH = '/_testserver/api/status'
NA_ROUTE       = '/detail-library/'

NA_HIDE_OVERLAYS_SCRIPT = (
    "document.addEventListener('DOMContentLoaded', () => {"
    " const st = document.createElement('style');"
    " st.textContent = '[class*=ValeAppInstall], [id*=ValeAppInstall], .DetailLibrary__TestServer__Root { display: none !important; }';"
    " document.head.appendChild(st);"
    "});"
)

NA_STATE = Na__Core.Na__Keep('liveapp', {
    'server'     : None,
    'port'       : None,
    'log'        : None,
    'playwright' : None,
    'browser'    : None,
    'context'    : None,
    'page'       : None,
    'errors'     : []
})


# -----------------------------------------------------------------------------
# REGION | Sandbox Helpers
# -----------------------------------------------------------------------------

def Na__Sandbox__Dir(port: int) -> Path:
    return Na__Core.NA_AGENTS_DIR / f'port_{port}'


def Na__Sandbox__ObjectLibraryDir() -> Path:
    port = NA_STATE['port'] or Na__Core.NA_DEFAULT_PORT
    return Na__Sandbox__Dir(port) / 'Sandbox' / Na__Core.NA_APP_DIR.name / '10__ObjectLibrary__ValeStandards'


def Na__Sandbox__Status(port: int | None) -> dict | None:
    if not port:
        return None
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}{NA_STATUS_PATH}', timeout=4) as r:
            return json.loads(r.read().decode('utf-8'))
    except (urllib.error.URLError, OSError, ValueError):
        return None


def Na__Sandbox__Describe() -> dict:
    port = NA_STATE['port']
    st   = Na__Sandbox__Status(port)
    if not st:
        return {'running': False}
    return {
        'running'  : True,
        'port'     : port,
        'url'      : st['Server']['Url'],
        'mode'     : st['Server']['Mode'],
        'problems' : {k: len(st.get(k) or []) for k in ('NotDeployed', 'Missing', 'ServerErrors')}
    }


def Na__Sandbox__RequireRunning() -> tuple[int, dict]:
    port = NA_STATE['port']
    st   = Na__Sandbox__Status(port)
    if not st:
        raise Na__ToolError('Sandbox testing server is not running.', 'Call vvdl_sandbox_start first.')
    if not st.get('Sandbox'):
        raise Na__ToolError(f'Port {port} is serving real data; agents only sign in on sandbox data.')
    return int(port), st


def Na__Browser__Close() -> None:
    for key in ('page', 'context', 'browser'):
        obj = NA_STATE.get(key)
        if obj is not None:
            try:
                obj.close()
            except Exception:
                pass
            NA_STATE[key] = None
    pw = NA_STATE.get('playwright')
    if pw is not None:
        try:
            pw.stop()
        except Exception:
            pass
        NA_STATE['playwright'] = None


def _ensure_page(gpu: bool = True, width: int = 1440, height: int = 960):
    if NA_STATE['page'] is not None:
        try:
            NA_STATE['page'].set_viewport_size({'width': width, 'height': height})
            return NA_STATE['page']
        except Exception:
            Na__Browser__Close()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise Na__ToolError('Playwright is not installed in this Python environment.') from exc

    pw = sync_playwright().start()
    NA_STATE['playwright'] = pw
    args = NA_GPU_ARGS if gpu else NA_SOFT_ARGS
    try:
        browser = pw.chromium.launch(channel='msedge', headless=True, args=args)
    except Exception:
        browser = pw.chromium.launch(headless=True, args=args)

    context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block')
    context.add_init_script(NA_HIDE_OVERLAYS_SCRIPT)
    page = context.new_page()
    NA_STATE['errors'] = []
    def _on_console(msg) -> None:
        if msg.type != 'error':
            return
        loc_url = (msg.location or {}).get('url') or ''
        if loc_url.endswith('/ValeApps__DeployStamp__.json'):
            return
        NA_STATE['errors'].append(msg.text)

    page.on('pageerror', lambda e: NA_STATE['errors'].append(str(e)))
    page.on('console', _on_console)

    NA_STATE.update(browser=browser, context=context, page=page)
    return page


def _sign_in_fake_user(page, port: int, status: dict, level: str) -> None:
    sb = status['Sandbox']
    acc = next((a for a in sb['Accounts'] if a['Level'].lower() == level.lower()), None)
    if not acc:
        raise Na__ToolError(f"Unknown sandbox permission level '{level}'.")
    status_url = f'http://localhost:{port}{NA_STATUS_PATH}'
    page.goto(status_url, wait_until='domcontentloaded', timeout=15000)
    page.evaluate(
        """async ([loginUrl, email, password]) => {
            const res = await fetch(loginUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            return res.status;
        }""",
        [f'{NA_ROUTE}api/accounts/login', acc['Email'], sb['Password']]
    )

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Sandbox & Browser MCP Tools
# -----------------------------------------------------------------------------

@Na__Tool(
    'vvdl_sandbox_start',
    'Start Detail Library Sandbox Server',
    'Starts an isolated Detail Library testing server on port 8046 with fake users and a sandbox copy of 10__ObjectLibrary__ValeStandards.',
    {
        'port'  : {'type': 'integer', 'description': 'Default 8046. House ports 8020 and 8030-8033 are refused.'},
        'reset' : {'type': 'boolean', 'description': 'Reset sandbox data from the current mirror.'}
    }
)
def Na__Tool__SandboxStart(args: dict) -> dict:
    port = int(args.get('port') or Na__Core.NA_DEFAULT_PORT)
    if port in Na__Core.NA_FORBIDDEN_PORTS:
        raise Na__ToolError(f"Port {port} belongs to {Na__Core.NA_FORBIDDEN_PORTS[port]}.", 'Omit port to use 8046.')

    if NA_STATE['server'] is not None and NA_STATE['server'].poll() is None and NA_STATE['port'] == port:
        return Na__Result__Data({'alreadyRunning': True, 'sandbox': Na__Sandbox__Describe()})

    existing = Na__Sandbox__Status(port)
    if existing and existing.get('Sandbox'):
        NA_STATE['port'] = port
        return Na__Result__Data({'alreadyRunning': True, 'sandbox': Na__Sandbox__Describe()})

    work = Na__Sandbox__Dir(port)
    work.mkdir(parents=True, exist_ok=True)
    log_path = work / 'server.log'
    cmd = [
        sys.executable, '-B', str(Na__Core.NA_TEST_SERVER_FILE),
        '--port', str(port), '--no-browser', '--no-reload',
        '--sandbox-root', str(work / 'Sandbox')
    ]
    if args.get('reset'):
        cmd.append('--reset-sandbox')

    env = dict(os.environ, PYTHONUTF8='1')
    env.pop('VALE_ROOT', None)
    flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    with open(log_path, 'w', encoding='utf-8') as log_f:
        proc = subprocess.Popen(cmd, cwd=str(Na__Core.NA_APP_DIR), stdout=log_f, stderr=subprocess.STDOUT,
                                stdin=subprocess.DEVNULL, env=env, creationflags=flags)
    NA_STATE.update(server=proc, port=port, log=str(log_path))

    deadline = time.time() + 45.0
    while time.time() < deadline:
        if proc.poll() is not None:
            tail = log_path.read_text(encoding='utf-8', errors='replace')[-1500:]
            raise Na__ToolError(f'Testing server exited ({proc.poll()}):\n{tail}')
        if Na__Sandbox__Status(port):
            return Na__Result__Data({'started': True, 'sandbox': Na__Sandbox__Describe()})
        time.sleep(0.5)
    raise Na__ToolError('Testing server timed out starting.')


@Na__Tool(
    'vvdl_sandbox_stop',
    'Stop Detail Library Sandbox Server',
    'Closes headless Edge and stops the MCP sandbox testing server.'
)
def Na__Tool__SandboxStop(_args: dict) -> dict:
    Na__Browser__Close()
    proc = NA_STATE.get('server')
    stopped = False
    if proc is not None and proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
        stopped = True
    NA_STATE.update(server=None, port=None)
    return Na__Result__Data({'stopped': stopped})


@Na__Tool(
    'vvdl_open',
    'Open Detail Library in Headless Edge',
    'Opens the Gallery, Client Demos Manager, or a 3D detail (standard or custom demo) in headless Edge as AppAdmin, Management, Employee, Affiliate, or Client share link.',
    {
        'vale_id'   : {'type': 'string', 'description': 'Optional detail Vale__Id (e.g. 21_1001). Omit to open the Gallery.'},
        'demo_id'   : {'type': 'string', 'description': 'Optional saved Custom Demonstration ID (e.g. DMO-64616-...).'},
        'configure' : {'type': 'boolean', 'description': 'Open Custom Configurator Mode drawer immediately on 3D detail.'},
        'view'      : {'type': 'string', 'enum': ['details', 'demos'], 'description': 'Gallery tab when vale_id is omitted.'},
        'level'     : {'type': 'string', 'enum': ['AppAdmin', 'Management', 'Employee', 'Affiliate', 'Client']},
        'gpu'       : {'type': 'boolean', 'description': 'Default true (D3D11 ANGLE); false uses SwiftShader.'},
        'width'     : {'type': 'integer'},
        'height'    : {'type': 'integer'}
    }
)
def Na__Tool__Open(args: dict) -> dict:
    port, status = Na__Sandbox__RequireRunning()
    level     = args.get('level') or 'AppAdmin'
    vale_id   = (args.get('vale_id') or '').strip()
    demo_id   = (args.get('demo_id') or '').strip()
    configure = bool(args.get('configure'))
    view_tab  = (args.get('view') or '').strip()
    width     = int(args.get('width') or 1440)
    height    = int(args.get('height') or 960)
    gpu       = args.get('gpu', True)

    page = _ensure_page(gpu=gpu, width=width, height=height)
    NA_STATE['errors'].clear()

    if level == 'Client':
        target_detail = vale_id or '21_1001'
        _sign_in_fake_user(page, port, status, 'Employee')
        share_tok = page.evaluate(
            """async ([detailId, demoId]) => {
                const r = await fetch('/detail-library/api/shares/' + encodeURIComponent(detailId), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ demoId: demoId || '', label: 'MCP Client View', expiresDays: 1 })
                });
                const d = await r.json();
                return d.share ? d.share.token : null;
            }""",
            [target_detail, demo_id]
        )
        if not share_tok:
            raise Na__ToolError(f'Could not create client share link for {target_detail}.')
        page.context.clear_cookies()
        demo_q = f'&demo={demo_id}' if demo_id else ''
        url = f'http://localhost:{port}{NA_ROUTE}?detail={target_detail}{demo_q}&share={share_tok}'
    else:
        _sign_in_fake_user(page, port, status, level)
        if vale_id:
            parts = [f'detail={vale_id}']
            if demo_id:
                parts.append(f'demo={demo_id}')
            if configure:
                parts.append('configure=1')
            q = '?' + '&'.join(parts)
        elif view_tab == 'demos':
            q = '?view=demos'
        else:
            q = ''
        url = f'http://localhost:{port}{NA_ROUTE}{q}'

    NA_STATE['errors'].clear()
    page.goto(url, wait_until='domcontentloaded', timeout=45000)

    # Poll until __Na__DetailLibrary__McpBridge is ready (and meshCount > 0 if opening 3D detail)
    deadline = time.time() + 45.0
    bridge_state = None
    while time.time() < deadline:
        bridge_state = page.evaluate(
            "() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null"
        )
        if bridge_state is not None:
            if not vale_id and level != 'Client':
                break
            if (bridge_state.get('meshCount') or 0) > 0:
                break
        time.sleep(0.35)

    time.sleep(0.4)
    return Na__Result__Data({
        'opened'        : url,
        'level'         : level,
        'bridgeState'   : bridge_state,
        'browserErrors' : list(NA_STATE['errors'])
    })


@Na__Tool(
    'vvdl_close',
    'Close Headless Browser',
    'Closes the Playwright headless Edge instance while leaving the sandbox server available.'
)
def Na__Tool__Close(_args: dict) -> dict:
    Na__Browser__Close()
    return Na__Result__Data({'closed': True})


@Na__Tool(
    'vvdl_animate',
    'Set Casement Joint Angle or Exploded View',
    'Drives casement hinge/slide joints and/or the Exploded View factor on the open 3D detail.',
    {
        'joint_id'       : {'type': 'string', 'description': 'e.g. JNT-SIDE-CASEMENT or JNT-TOP-CASEMENT'},
        'angle_deg'      : {'type': 'number'},
        'explode_factor' : {'type': 'number', 'description': '0.0 (assembled) to 1.0 (fully exploded)'}
    }
)
def Na__Tool__Animate(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open first.')

    state = page.evaluate(
        """([jid, deg, exp]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (jid && typeof deg === 'number') b.setJointValue(jid, deg);
            if (typeof exp === 'number') b.setExplode(exp);
            return b.getState();
        }""",
        [args.get('joint_id'), args.get('angle_deg'), args.get('explode_factor')]
    )
    time.sleep(0.25)
    return Na__Result__Data({'state': state})


@Na__Tool(
    'vvdl_section_cut',
    'Control Live Capped Cross-Section Plane',
    'Enables, moves, flips, or disables the live X/Y/Z capped cross-section cut on the open 3D detail.',
    {
        'enabled'  : {'type': 'boolean'},
        'axis'     : {'type': 'string', 'enum': ['X', 'Y', 'Z']},
        'fraction' : {'type': 'number', 'description': '0.05 to 0.95 across detail bounds'},
        'flipped'  : {'type': 'boolean'}
    },
    required=['enabled']
)
def Na__Tool__SectionCut(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open first.')

    state = page.evaluate(
        """([enabled, axis, fraction, flipped]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            b.setSection(enabled, axis, fraction, flipped);
            return b.getState();
        }""",
        [args['enabled'], args.get('axis'), args.get('fraction'), args.get('flipped')]
    )
    time.sleep(0.25)
    return Na__Result__Data({'state': state})


@Na__Tool(
    'vvdl_screenshot',
    'Capture PNG Screenshot of Gallery or 3D Viewer',
    'Takes a PNG screenshot of the open Detail Library page, optionally writes it to save_path, and returns the image.',
    {
        'save_path'    : {'type': 'string', 'description': 'Optional absolute path to write the PNG.'},
        'return_image' : {'type': 'boolean', 'description': 'Default true.'}
    },
    read_only=True
)
def Na__Tool__Screenshot(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No page is open.', 'Call vvdl_open first.')

    png_bytes = page.screenshot(type='png')
    save_path = args.get('save_path')
    if save_path:
        dst = Path(save_path)
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(png_bytes)

    images = [(base64.b64encode(png_bytes).decode('ascii'), 'image/png')] if args.get('return_image', True) else None
    return Na__Result__Data({'savedPath': save_path, 'byteCount': len(png_bytes), 'errors': list(NA_STATE['errors'])}, images=images)


@Na__Tool(
    'vvdl_thumbnail_bake',
    'Bake 4:3 Studio WebP Thumbnail for Detail',
    'Opens vale_id in MaxEngine 3D Studio, poses joints/explode if requested, bakes the 4:3 WebP card thumbnail, and optionally promotes it to the real library.',
    {
        'vale_id'           : {'type': 'string'},
        'joint_id'          : {'type': 'string'},
        'angle_deg'         : {'type': 'number'},
        'promote_to_real'   : {'type': 'boolean', 'description': 'Copy baked WebP + ThumbnailUrl to real mirror (requires confirm_real_data: true).'},
        'confirm_real_data' : {'type': 'boolean'}
    },
    required=['vale_id']
)
def Na__Tool__ThumbnailBake(args: dict) -> dict:
    vale_id = str(args['vale_id']).strip()
    promote = bool(args.get('promote_to_real'))
    if promote and not args.get('confirm_real_data'):
        raise Na__ToolError('promote_to_real requires confirm_real_data: true.')

    Na__Tool__Open({'vale_id': vale_id, 'level': 'AppAdmin', 'width': 1280, 'height': 960})
    page = NA_STATE['page']
    if args.get('joint_id') and args.get('angle_deg') is not None:
        page.evaluate("([j, d]) => window.__Na__DetailLibrary__McpBridge.setJointValue(j, d)", [args['joint_id'], args['angle_deg']])
    time.sleep(0.35)

    thumb_url = page.evaluate("(id) => window.__Na__DetailLibrary__McpBridge.bakeThumbnail(id)", vale_id)
    if not thumb_url:
        raise Na__ToolError(f'Thumbnail bake returned empty URL for {vale_id}.')

    promoted_path = None
    if promote:
        sb_lib   = Na__Sandbox__ObjectLibraryDir()
        rel_sub  = thumb_url.split('10__ObjectLibrary__ValeStandards/', 1)[-1].split('?', 1)[0]
        sb_webp  = sb_lib / rel_sub
        real_lib = Na__Core.NA_OBJ_LIB_DIR
        dst_webp = real_lib / rel_sub
        if not sb_webp.is_file():
            raise Na__ToolError(f'Baked WebP not found in sandbox at {sb_webp}.')
        dst_webp.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(sb_webp, dst_webp)
        promoted_path = str(dst_webp)

        # Update ThumbnailUrl in real record + real MasterIndex
        idx_path = real_lib / 'ObjectLibrary__MasterIndex__.json'
        idx_doc  = json.loads(idx_path.read_text(encoding='utf-8'))
        for it in (idx_doc.get('ObjectLibrary__MasterIndex__Items') or []):
            if it.get('Item__ValeId') == vale_id:
                it['Item__ThumbnailUrl'] = thumb_url
                rel_dp = it.get('Item__DataPath') or it.get('Item__RecordPath')
                rec_path = real_lib / rel_dp
                if rec_path.is_file():
                    rdoc = json.loads(rec_path.read_text(encoding='utf-8'))
                    for k in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity'):
                        if isinstance(rdoc.get(k), dict):
                            rdoc[k]['Identity__ThumbnailUrl'] = thumb_url
                    Na__Core.Na__WriteHouseJson(rec_path, rdoc)
        Na__Core.Na__WriteHouseJson(idx_path, idx_doc)

    return Na__Result__Data({'ok': True, 'vale_id': vale_id, 'thumbnailUrl': thumb_url, 'promotedPath': promoted_path})


@Na__Tool(
    'vvdl_select_node',
    'Select Assembly Node & Set Focus Mode',
    'Selects a part or sub-assembly by Node__Uid or Vale__Id (e.g. CMP-CILL-01 or 20_1002), reveals it in the Left-to-Right Outliner, sets focus_mode (highlight, ghost, or isolate), and renders its 2D orthographic elevations in the Part Inspector.',
    {
        'node_or_vale_id' : {'type': 'string', 'description': 'Node__Uid (e.g. CMP-CILL-01) or RefValeId (e.g. 20_1002). Pass empty string to clear selection.'},
        'focus_mode'      : {'type': 'string', 'enum': ['highlight', 'ghost', 'isolate']},
        'open_outliner'   : {'type': 'boolean'}
    },
    required=['node_or_vale_id']
)
def Na__Tool__SelectNode(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open first.')
    selected = page.evaluate(
        """([target, mode, openOut]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (openOut) document.getElementById('naDlOutlinerDrawer').hidden = false;
            return b.selectNode(target || null, mode || null);
        }""",
        [args['node_or_vale_id'], args.get('focus_mode'), bool(args.get('open_outliner'))]
    )
    time.sleep(0.25)
    return Na__Result__Data({'selected': selected})


@Na__Tool(
    'vvdl_configure',
    'Configure Parametric Glaze Bars, Sizing & Finishes',
    'Applies Custom Configurator parameters (VerticalBars, HorizontalBars, GlazeBarPattern, GlazeBarWidthMm, OverallWidthMm, OverallHeightMm, FrameFinishMat, HardwareFinishMat) live on the open 3D detail.',
    {
        'parameters'  : {'type': 'object', 'description': 'Key-value patch for Configurator__Parameters.'},
        'open_drawer' : {'type': 'boolean', 'description': 'Show the Custom Configurator drawer in the 3D viewer.'}
    },
    required=['parameters']
)
def Na__Tool__Configure(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open with a configurable vale_id (e.g. 21_1001 or 21_1002) first.')

    snap = page.evaluate(
        """async ([patchObj, openDrawer]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (openDrawer) {
                const drw = document.getElementById('naDlConfiguratorDrawer');
                const out = document.getElementById('naDlOutlinerDrawer');
                if (drw) drw.hidden = false;
                if (out) out.hidden = true;
            }
            const cfg = await b.configure(patchObj || {});
            return { configurator: cfg, state: b.getState() };
        }""",
        [args.get('parameters') or {}, bool(args.get('open_drawer'))]
    )
    time.sleep(0.3)
    return Na__Result__Data(snap)


@Na__Tool(
    'vvdl_demo_save',
    'Save Custom Client Demonstration & Optional Share Link',
    'Saves the currently open Custom Configurator arrangement as a Client Demonstration with a baked 4:3 WebP thumbnail, and optionally creates a demo-scoped Client Share Link.',
    {
        'project_code'      : {'type': 'string', 'description': 'e.g. 64616'},
        'client_name'       : {'type': 'string', 'description': 'e.g. Mr & Mrs Garnett'},
        'title'             : {'type': 'string', 'description': 'Demonstration title'},
        'notes'             : {'type': 'string'},
        'demo_id'           : {'type': 'string', 'description': 'Pass an existing DMO-* ID to update in place; omit to mint a new ID.'},
        'create_share_link' : {'type': 'boolean', 'description': 'Also mint a revocable client share link bound to this demo.'}
    }
)
def Na__Tool__DemoSave(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No 3D detail page is open.', 'Open and configure a detail via vvdl_open and vvdl_configure first.')

    saved = page.evaluate(
        """async (opts) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            const st = b.getState();
            if (!st.activeValeId) throw new Error('Open a 3D detail before saving a demonstration.');
            const cfg = b.getConfigurator();

            // Capture 4:3 WebP directly via hidden canvas draw from #renderCanvas
            const srcCanvas = document.getElementById('renderCanvas');
            const off = document.createElement('canvas');
            off.width = 960;
            off.height = 720;
            const ctx = off.getContext('2d');
            ctx.fillStyle = '#f4f6f8';
            ctx.fillRect(0, 0, 960, 720);
            const sw = srcCanvas.width, sh = srcCanvas.height;
            const tAsp = 4 / 3, sAsp = sw / Math.max(1, sh);
            let cw = sw, ch = sh, cx = 0, cy = 0;
            if (sAsp > tAsp) { cw = Math.round(sh * tAsp); cx = Math.round((sw - cw) / 2); }
            else { ch = Math.round(sw / tAsp); cy = Math.round((sh - ch) / 2); }
            ctx.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, 960, 720);
            const dataUrl = off.toDataURL('image/webp', 0.90);

            const res = await fetch('api/demos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    demoId       : opts.demo_id || '',
                    baseValeId   : st.activeValeId,
                    projectCode  : opts.project_code || '',
                    clientName   : opts.client_name || '',
                    title        : opts.title || '',
                    notes        : opts.notes || '',
                    parameters   : cfg.parameters || {},
                    imageDataUrl : dataUrl
                })
            });
            const payload = await res.json();
            if (!res.ok || !payload.ok) throw new Error(payload.error || 'Failed to save demo');

            let share = null;
            if (opts.create_share_link) {
                const sRes = await fetch('api/shares/' + encodeURIComponent(st.activeValeId), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        demoId      : payload.demo.demoId,
                        label       : (opts.client_name || opts.project_code || payload.demo.demoId) + ' - Client Demo',
                        expiresDays : 30
                    })
                });
                const sData = await sRes.json();
                if (sData.ok) share = sData.share;
            }
            return { demo: payload.demo, share };
        }""",
        args
    )
    return Na__Result__Data(saved)


@Na__Tool(
    'vvdl_demo_list',
    'List Client & Custom Configuration Demonstrations',
    'Lists saved Custom Configuration Demonstrations from the running sandbox (or real 50__UserData__DetailLibrary when target="real").',
    {
        'target' : {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Default sandbox.'},
        'status' : {'type': 'string', 'enum': ['active', 'archived', 'all']}
    },
    read_only=True
)
def Na__Tool__DemoList(args: dict) -> dict:
    target = (args.get('target') or 'sandbox').lower()
    st_flt = (args.get('status') or 'all').lower()
    if target == 'real':
        demos_dir = Na__Core.NA_APP_DIR / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'
    else:
        port = NA_STATE['port'] or Na__Core.NA_DEFAULT_PORT
        demos_dir = Na__Sandbox__Dir(port) / 'Sandbox' / Na__Core.NA_APP_DIR.name / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'

    items = []
    if demos_dir.is_dir():
        for jf in sorted(demos_dir.glob('DMO-*__CustomDemo__.json')):
            doc = json.loads(jf.read_text(encoding='utf-8'))
            st = str(doc.get('CustomDemo__Record__Status') or 'Active')
            if st_flt != 'all' and st.lower() != st_flt:
                continue
            items.append({
                'demoId'      : doc.get('CustomDemo__Record__Id'),
                'baseValeId'  : doc.get('CustomDemo__Record__BaseValeId'),
                'projectCode' : doc.get('CustomDemo__Record__ProjectCode'),
                'clientName'  : doc.get('CustomDemo__Record__ClientName'),
                'title'       : doc.get('CustomDemo__Record__Title'),
                'status'      : st,
                'parameters'  : doc.get('CustomDemo__Record__Parameters') or {},
                'updatedIso'  : doc.get('CustomDemo__Record__UpdatedIso')
            })
    return Na__Result__Data({'target': target, 'count': len(items), 'demos': items})


@Na__Tool(
    'vvdl_demo_status',
    'Archive, Restore, Duplicate, or Delete a Sandbox Demonstration',
    'Runs archive, restore, duplicate, or delete (which also revokes linked shares) on a demonstration in the running sandbox.',
    {
        'demo_id' : {'type': 'string'},
        'action'  : {'type': 'string', 'enum': ['archive', 'restore', 'duplicate', 'delete']}
    },
    required=['demo_id', 'action']
)
def Na__Tool__DemoStatus(args: dict) -> dict:
    port, status = Na__Sandbox__RequireRunning()
    page = _ensure_page()
    _sign_in_fake_user(page, port, status, 'Management')
    res = page.evaluate(
        """async ([demoId, action]) => {
            const url = action === 'duplicate'
                ? ('api/demos/' + encodeURIComponent(demoId) + '/duplicate')
                : ('api/demos/' + encodeURIComponent(demoId) + '/status');
            const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action })
            });
            return await r.json();
        }""",
        [args['demo_id'], args['action']]
    )
    return Na__Result__Data(res)


@Na__Tool(
    'vvdl_ui_read',
    'Inspect Live UI, Configurator & Outliner State',
    'Reads visible Gallery/Demo cards, Custom Configurator state, Left-to-Right Assembly Outliner columns, kinematics sliders, and console errors from the open page.',
    read_only=True
)
def Na__Tool__UiRead(_args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No page is open.', 'Call vvdl_open first.')
    dom_info = page.evaluate(
        """() => ({
            url              : location.href,
            galleryVisible   : !document.getElementById('naDlGalleryRoot').hidden,
            viewerVisible    : !document.getElementById('naDlViewerRoot').hidden,
            cardCount        : document.querySelectorAll('.na-dl-card').length,
            demoCards        : document.querySelectorAll('[data-demo-id]').length,
            configuratorOpen : !document.getElementById('naDlConfiguratorDrawer').hidden,
            outlinerOpen     : !document.getElementById('naDlOutlinerDrawer').hidden,
            outlinerCols     : document.querySelectorAll('.na-dl-outliner__col').length,
            calloutPins      : document.querySelectorAll('.na-dl-callout-pin').length,
            bridge           : window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null
        })"""
    )
    dom_info['browserErrors'] = list(NA_STATE['errors'])
    return Na__Result__Data(dom_info)

# endregion -------------------------------------------------------------------
