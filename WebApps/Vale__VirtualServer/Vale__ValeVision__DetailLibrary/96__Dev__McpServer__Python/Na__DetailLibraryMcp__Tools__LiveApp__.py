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

def _fs_path(path: Path) -> Path:
    fn = getattr(Na__Core, 'Na__FsPath', None)
    if callable(fn):
        return fn(path)
    raw = os.path.abspath(str(path))
    if os.name == 'nt' and not raw.startswith('\\\\?\\'):
        return Path('\\\\?\\' + raw)
    return Path(raw)


def _rel_lib_url(raw_url: str) -> str:
    cleaned = str(raw_url or '').split('?', 1)[0].replace('\\', '/')
    if '10__ObjectLibrary__ValeStandards/' in cleaned:
        cleaned = cleaned.split('10__ObjectLibrary__ValeStandards/', 1)[-1]
    return cleaned.lstrip('/')


def _promote_baked_thumbnails_to_real(baked_rows: list[dict]) -> list[str]:
    """Copy baked WebP card & scene thumbnails from sandbox to real Object Library (Win32 long-path safe)."""
    if not baked_rows:
        return []

    sb_lib   = Na__Sandbox__ObjectLibraryDir()
    real_lib = Na__Core.NA_OBJ_LIB_DIR
    idx_path = real_lib / 'ObjectLibrary__MasterIndex__.json'
    idx_doc  = json.loads(_fs_path(idx_path).read_text(encoding='utf-8'))
    items_by_id = {
        str(it.get('Item__ValeId') or ''): it
        for it in (idx_doc.get('ObjectLibrary__MasterIndex__Items') or [])
    }

    promoted_paths: list[str] = []
    for row in baked_rows:
        vid        = str(row.get('vale_id') or '').strip()
        thumb_url  = row.get('thumbnailUrl')
        scene_urls = row.get('sceneUrls') or {}
        if not vid or not thumb_url:
            continue

        rel_sub  = _rel_lib_url(thumb_url)
        sb_webp  = sb_lib / rel_sub
        dst_webp = real_lib / rel_sub
        if not _fs_path(sb_webp).is_file():
            raise Na__ToolError(f'Baked WebP not found in sandbox at {sb_webp}.')

        _fs_path(dst_webp.parent).mkdir(parents=True, exist_ok=True)
        _fs_path(dst_webp).write_bytes(_fs_path(sb_webp).read_bytes())
        promoted_paths.append(str(dst_webp))

        # Copy any baked 16:10 carousel scene thumbnails too
        norm_scene_urls: dict[str, str] = {}
        for sid, surl in scene_urls.items():
            srel  = _rel_lib_url(surl)
            s_src = sb_lib / srel
            s_dst = real_lib / srel
            if _fs_path(s_src).is_file():
                _fs_path(s_dst.parent).mkdir(parents=True, exist_ok=True)
                _fs_path(s_dst).write_bytes(_fs_path(s_src).read_bytes())
                norm_scene_urls[sid] = srel

        # Remove any legacy exploded scene thumbnail in real Content__Thumbnails
        legacy_exp = dst_webp.parent / f'{vid}__Scene__SCN-EXPLODED__.webp'
        if _fs_path(legacy_exp).is_file():
            _fs_path(legacy_exp).unlink()

        it = items_by_id.get(vid)
        if it:
            it['Item__ThumbnailUrl'] = rel_sub
            rel_dp   = it.get('Item__DataPath') or it.get('Item__RecordPath')
            rec_path = real_lib / rel_dp if rel_dp else None
            if rec_path and _fs_path(rec_path).is_file():
                rdoc = json.loads(_fs_path(rec_path).read_text(encoding='utf-8'))
                local_thumb = f'Content__Thumbnails/{Path(rel_sub).name}'
                for k in ('DetailAssembly__Record__Identity', 'DetailAsset__Record__Identity', 'DetailFamily__Record__Identity'):
                    if isinstance(rdoc.get(k), dict):
                        rdoc[k]['Identity__ThumbnailUrl'] = local_thumb
                if norm_scene_urls and isinstance(rdoc.get('DetailAssembly__Record__Scenes'), list):
                    for sc in rdoc['DetailAssembly__Record__Scenes']:
                        if isinstance(sc, dict) and sc.get('Scene__Id') in norm_scene_urls:
                            sc['Scene__ThumbnailUrl'] = norm_scene_urls[sc['Scene__Id']]
                Na__Core.Na__WriteHouseJson(rec_path, rdoc)

    Na__Core.Na__WriteHouseJson(idx_path, idx_doc)
    return promoted_paths


def Na__Sandbox__Dir(port: int) -> Path:
    return Na__Core.NA_AGENTS_DIR / f'p{port}'


def Na__Sandbox__ObjectLibraryDir() -> Path:
    port = NA_STATE['port'] or Na__Core.NA_DEFAULT_PORT
    st = Na__Sandbox__Status(port)
    if st and isinstance(st.get('Sandbox'), dict) and st['Sandbox'].get('Root'):
        return Path(st['Sandbox']['Root']) / Na__Core.NA_APP_DIR.name / '10__ObjectLibrary__ValeStandards'
    return Na__Sandbox__Dir(port) / 'S' / Na__Core.NA_APP_DIR.name / '10__ObjectLibrary__ValeStandards'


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
        if loc_url.endswith('/ValeApps__DeployStamp__.json') or loc_url.endswith('/api/accounts/me'):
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
        '--sandbox-root', str(work / 'S')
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
        'configure' : {'type': 'boolean', 'description': 'Open Custom Configurator Mode tab immediately on 3D detail.'},
        'view'      : {'type': 'string', 'enum': ['details', 'demos', 'components', 'products', 'resources'], 'description': 'Gallery tab when vale_id is omitted.'},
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
            q = 'client-demo'
        elif view_tab in ('details', 'components', 'products', 'resources'):
            q = view_tab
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
    'Set Casement Joint Angle, Peg Notch, Fastener Latch or Exploded View',
    'Drives casement hinge/slide joints, Peg Stay notches, Fastener handle latch / Night-Vent trickle pose, and/or the Exploded View factor on the open 3D detail.',
    {
        'joint_id'        : {'type': 'string', 'description': 'e.g. JNT-SIDE-CASEMENT, JNT-TOP-CASEMENT, or JNT-FASTENER-LATCH'},
        'angle_deg'       : {'type': 'number'},
        'peg_stop'        : {'type': 'integer', 'description': '0 (Shut) or 1..N to move smoothly to that Peg Stay notch'},
        'fastener_action' : {'type': 'string', 'enum': ['toggle', 'latch', 'unlatch', 'night_vent'], 'description': 'Operate the casement fastener or Night-Vent Slot 2'},
        'choreographed'   : {'type': 'boolean', 'description': 'Run full multi-stage fastener/stay choreography when setting angle_deg'},
        'explode_factor'  : {'type': 'number', 'description': '0.0 (assembled) to 1.0 (fully exploded)'}
    }
)
def Na__Tool__Animate(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open first.')

    needs_settle = bool(args.get('choreographed') or (args.get('peg_stop') is not None) or args.get('fastener_action'))

    page.evaluate(
        """([jid, deg, pegStop, fastAct, choreo, exp]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (typeof pegStop === 'number') {
                b.stepPegHole(pegStop);
            } else if (fastAct === 'night_vent') {
                b.triggerNightVent();
            } else if (fastAct === 'toggle') {
                b.toggleFastenerLatch();
            } else if (fastAct === 'unlatch') {
                b.setJointValue('JNT-FASTENER-LATCH', 90);
            } else if (fastAct === 'latch') {
                b.setJointValue('JNT-FASTENER-LATCH', 0);
            }
            if (jid && typeof deg === 'number') {
                if (choreo) b.choreographCasement(jid, deg, 420);
                else b.setJointValue(jid, deg);
            }
            if (typeof exp === 'number') b.setExplode(exp);
        }""",
        [
            args.get('joint_id'),
            args.get('angle_deg'),
            args.get('peg_stop'),
            args.get('fastener_action'),
            bool(args.get('choreographed')),
            args.get('explode_factor')
        ]
    )
    time.sleep(1.05 if needs_settle else 0.25)
    state = page.evaluate("() => window.__Na__DetailLibrary__McpBridge.getState()")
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


def _pose_and_bake_on_open_page(page, vale_id: str, tier: str, opts: dict) -> dict:
    """Pose joints (always explode=0 unless overridden), fit 4:3 studio frustum, and bake WebP thumbnail(s)."""
    width_px       = int(opts.get('width_px') or 1200)
    include_scenes = bool(opts.get('include_scenes')) and tier == 'assembly'
    explode_val    = float(opts['explode_factor']) if opts.get('explode_factor') is not None else 0.0
    side_open_deg  = float(opts.get('side_hung_open_deg') if opts.get('side_hung_open_deg') is not None else 21.0)
    top_open_deg   = float(opts.get('top_hung_open_deg') if opts.get('top_hung_open_deg') is not None else 13.5)

    res = page.evaluate(
        """async ([vid, tier, cfg, widthPx, includeScenes, explodeVal, sideDeg, topDeg]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');

            // 1. Always force assembled view (explode = 0.0) unless caller explicitly requested otherwise
            b.setExplode(explodeVal);

            // 2. Apply explicit joint poses or clean slightly-open default pose for window assemblies
            if (cfg.joint_poses && typeof cfg.joint_poses === 'object') {
                for (const [jid, deg] of Object.entries(cfg.joint_poses)) {
                    b.setJointValue(jid, Number(deg));
                }
            } else if (cfg.joint_id && cfg.angle_deg !== undefined && cfg.angle_deg !== null) {
                b.setJointValue(cfg.joint_id, Number(cfg.angle_deg));
            } else if (tier === 'assembly') {
                const st = b.getState();
                const joints = (st.kinematics && st.kinematics.joints) || [];
                const sideJ  = joints.find((j) => j.id === 'JNT-SIDE-CASEMENT');
                const topJ   = joints.find((j) => j.id === 'JNT-TOP-CASEMENT');
                const latchJ = joints.find((j) => j.id === 'JNT-FASTENER-LATCH');
                if (latchJ) b.setJointValue('JNT-FASTENER-LATCH', 90.0);
                if (sideJ) b.setJointValue('JNT-SIDE-CASEMENT', sideDeg);
                else if (topJ) b.setJointValue('JNT-TOP-CASEMENT', topDeg);
            }

            // 3. Apply studio camera framing (explicit camera pose, curated window-arrangement framing, or exact 4:3 frustum fit)
            if (Array.isArray(cfg.camera_position_mm) || Array.isArray(cfg.camera_target_mm)) {
                b.applyCameraScene({
                    Scene__PositionMm : cfg.camera_position_mm,
                    Scene__TargetMm   : cfg.camera_target_mm,
                    Scene__FovDeg     : Number.isFinite(cfg.fov_deg) ? cfg.fov_deg : 31.0
                });
            } else if (tier === 'assembly' && /^21_100[12]$/.test(vid) && !Array.isArray(cfg.camera_dir) && !Number.isFinite(cfg.padding)) {
                b.applyCameraScene({
                    Scene__PositionMm : [-290, 1340, 2720],
                    Scene__TargetMm   : [1015, 935, 10],
                    Scene__FovDeg     : Number.isFinite(cfg.fov_deg) ? cfg.fov_deg : 31.0
                });
            } else if (typeof b.frameForCardThumbnail === 'function') {
                const defaultDir = tier === 'assembly' ? [-0.46, 0.24, 0.855] : [-0.56, 0.48, 0.76];
                const defaultFov = tier === 'assembly' ? 30.0 : 28.0;
                const defaultPad = tier === 'assembly' ? 1.25 : 1.18;
                b.frameForCardThumbnail({
                    dir     : Array.isArray(cfg.camera_dir) ? cfg.camera_dir : defaultDir,
                    fovDeg  : Number.isFinite(cfg.fov_deg) ? cfg.fov_deg : defaultFov,
                    padding : Number.isFinite(cfg.padding) ? cfg.padding : defaultPad
                });
            } else {
                b.zoomExtents();
            }

            // Let PBR maps, HDRI environment & post-processing settle over two animation frames
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            await new Promise((r) => setTimeout(r, 160));

            const thumbUrl = await b.bakeThumbnail(vid, widthPx);
            let sceneRes = null;
            if (includeScenes && typeof b.bakeSceneThumbnails === 'function') {
                sceneRes = await b.bakeSceneThumbnails(420);
            }
            return {
                thumbnailUrl : thumbUrl,
                sceneUrls    : (sceneRes && sceneRes.urls) ? sceneRes.urls : {}
            };
        }""",
        [vale_id, tier, opts, width_px, include_scenes, explode_val, side_open_deg, top_open_deg]
    )
    return {
        'vale_id'      : vale_id,
        'tier'         : tier,
        'thumbnailUrl' : res.get('thumbnailUrl'),
        'sceneUrls'    : res.get('sceneUrls') or {}
    }


@Na__Tool(
    'vvdl_thumbnail_bake',
    'Bake 4:3 Studio WebP Thumbnail for Detail',
    'Opens vale_id in MaxEngine 3D Studio, poses joints cleanly (defaulting to regular assembled view with casements open slightly and explode=0), fits the 4:3 studio frustum, bakes a 1200x900 WebP card thumbnail (plus optional 16:10 scene thumbnails), and optionally promotes to the real library.',
    {
        'vale_id'            : {'type': 'string'},
        'joint_id'           : {'type': 'string'},
        'angle_deg'          : {'type': 'number'},
        'joint_poses'        : {'type': 'object', 'description': 'Optional map of {joint_id: deg}, e.g. {"JNT-SIDE-CASEMENT": 21, "JNT-FASTENER-LATCH": 90}.'},
        'explode_factor'     : {'type': 'number', 'description': 'Defaults to 0.0 (regular assembled view).'},
        'camera_dir'         : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Optional 3D studio camera direction [dx, dy, dz] for auto 4:3 framing.'},
        'camera_position_mm' : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Optional explicit Three.js mm camera position.'},
        'camera_target_mm'   : {'type': 'array', 'items': {'type': 'number'}, 'description': 'Optional explicit Three.js mm target.'},
        'fov_deg'            : {'type': 'number'},
        'padding'            : {'type': 'number', 'description': '4:3 frustum padding factor (default 1.15 assembly, 1.18 part).'},
        'width_px'           : {'type': 'integer', 'description': 'Output WebP width in px (default 1200 -> 1200x900 4:3).'},
        'include_scenes'     : {'type': 'boolean', 'description': 'Also bake 16:10 View Carousel scene thumbnails when vale_id is an assembly.'},
        'promote_to_real'    : {'type': 'boolean', 'description': 'Copy baked WebP + ThumbnailUrl to real mirror (requires confirm_real_data: true).'},
        'confirm_real_data'  : {'type': 'boolean'}
    },
    required=['vale_id']
)
def Na__Tool__ThumbnailBake(args: dict) -> dict:
    vale_id = str(args['vale_id']).strip()
    promote = bool(args.get('promote_to_real'))
    if promote and not args.get('confirm_real_data'):
        raise Na__ToolError('promote_to_real requires confirm_real_data: true.')

    Na__Tool__Open({'vale_id': vale_id, 'level': 'AppAdmin', 'width': 1440, 'height': 1080})
    page = NA_STATE['page']

    sb_lib   = Na__Sandbox__ObjectLibraryDir()
    idx_file = sb_lib / 'ObjectLibrary__MasterIndex__.json'
    tier     = 'assembly' if vale_id.startswith('21_') else ('product' if vale_id.startswith('30_') else 'component')
    if _fs_path(idx_file).is_file():
        idx_doc = json.loads(_fs_path(idx_file).read_text(encoding='utf-8'))
        hit = next((it for it in (idx_doc.get('ObjectLibrary__MasterIndex__Items') or []) if it.get('Item__ValeId') == vale_id), None)
        if hit and hit.get('Item__Tier'):
            tier = str(hit['Item__Tier']).lower()

    baked = _pose_and_bake_on_open_page(page, vale_id, tier, args)
    if not baked.get('thumbnailUrl'):
        raise Na__ToolError(f'Thumbnail bake returned empty URL for {vale_id}.')

    promoted = _promote_baked_thumbnails_to_real([baked]) if promote else []
    return Na__Result__Data({
        'ok'             : True,
        'vale_id'        : vale_id,
        'thumbnailUrl'   : baked['thumbnailUrl'],
        'sceneUrls'      : baked['sceneUrls'],
        'promotedPath'   : promoted[0] if promoted else None
    })


@Na__Tool(
    'vvdl_thumbnail_bake_batch',
    'Bake Gallery & Carousel Thumbnails in Batch',
    'Bakes crisp 1200x900 (4:3) MaxEngine studio WebP thumbnails across multiple or all Gallery items in a single warm headless Edge session (regular assembled views with casement windows open slightly, zero exploded views), optionally baking 16:10 View Carousel scene thumbnails and promoting to the real library.',
    {
        'tier'               : {'type': 'string', 'enum': ['all', 'assembly', 'component', 'product'], 'description': 'Tier filter when vale_ids is omitted (default all).'},
        'vale_ids'           : {'type': 'array', 'items': {'type': 'string'}, 'description': 'Optional explicit list of Vale__Ids to bake.'},
        'include_subparts'   : {'type': 'boolean', 'description': 'Include hidden sub-part components/products (default false).'},
        'include_scenes'     : {'type': 'boolean', 'description': 'Also bake 16:10 View Carousel scene thumbnails on assemblies (default true).'},
        'side_hung_open_deg' : {'type': 'number', 'description': 'Default slight open angle for side-hung casements (default 21.0 deg).'},
        'top_hung_open_deg'  : {'type': 'number', 'description': 'Default slight open angle for top-hung casements (default 13.5 deg).'},
        'width_px'           : {'type': 'integer', 'description': 'Output WebP width in px (default 1200 -> 1200x900 4:3).'},
        'promote_to_real'    : {'type': 'boolean', 'description': 'Promote all baked WebP files + MasterIndex to the real Object Library (requires confirm_real_data: true).'},
        'confirm_real_data'  : {'type': 'boolean'}
    }
)
def Na__Tool__ThumbnailBakeBatch(args: dict) -> dict:
    promote = bool(args.get('promote_to_real'))
    if promote and not args.get('confirm_real_data'):
        raise Na__ToolError('promote_to_real requires confirm_real_data: true.')

    Na__Sandbox__RequireRunning()
    sb_lib   = Na__Sandbox__ObjectLibraryDir()
    idx_file = sb_lib / 'ObjectLibrary__MasterIndex__.json'
    if not _fs_path(idx_file).is_file():
        raise Na__ToolError(f'MasterIndex missing in sandbox: {idx_file}')

    idx_doc  = json.loads(_fs_path(idx_file).read_text(encoding='utf-8'))
    all_rows = idx_doc.get('ObjectLibrary__MasterIndex__Items') or []

    explicit_ids = [str(x).strip() for x in (args.get('vale_ids') or []) if str(x).strip()]
    tier_flt     = str(args.get('tier') or 'all').strip().lower()
    inc_subparts = bool(args.get('include_subparts', False))

    targets: list[tuple[str, str]] = []
    if explicit_ids:
        by_id = {str(it.get('Item__ValeId') or ''): it for it in all_rows}
        for vid in explicit_ids:
            it = by_id.get(vid)
            if not it:
                raise Na__ToolError(f'Item {vid} not found in ObjectLibrary__MasterIndex__.json.')
            targets.append((vid, str(it.get('Item__Tier') or 'component').lower()))
    else:
        for it in all_rows:
            vid  = str(it.get('Item__ValeId') or '').strip()
            tier = str(it.get('Item__Tier') or '').strip().lower()
            if not vid or tier == 'family':
                continue
            if tier_flt != 'all' and tier != tier_flt:
                continue
            if not inc_subparts and bool(it.get('Item__IsSubPart')):
                continue
            targets.append((vid, tier))

    if not targets:
        return Na__Result__Data({'ok': True, 'bakedCount': 0, 'items': [], 'promotedCount': 0})

    # Boot warm studio viewer on first item, then switch details in-page without reloading MaxEngine
    first_vid, _ = targets[0]
    Na__Tool__Open({'vale_id': first_vid, 'level': 'AppAdmin', 'width': 1440, 'height': 1080})
    page = NA_STATE['page']

    opts = dict(args)
    if 'include_scenes' not in opts:
        opts['include_scenes'] = True

    baked_rows: list[dict] = []
    for idx_i, (vid, tier) in enumerate(targets):
        if idx_i > 0:
            page.evaluate(
                """async (targetId) => {
                    const b = window.__Na__DetailLibrary__McpBridge;
                    await b.openDetail(targetId, '', false);
                }""",
                vid
            )
            deadline = time.time() + 30.0
            while time.time() < deadline:
                st = page.evaluate("() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null")
                if st and st.get('activeValeId') == vid and (st.get('meshCount') or 0) > 0:
                    break
                time.sleep(0.15)
            time.sleep(0.15)

        row = _pose_and_bake_on_open_page(page, vid, tier, opts)
        if not row.get('thumbnailUrl'):
            raise Na__ToolError(f'Batch thumbnail bake returned empty URL for {vid}.')
        baked_rows.append(row)

    promoted = _promote_baked_thumbnails_to_real(baked_rows) if promote else []
    return Na__Result__Data({
        'ok'            : True,
        'bakedCount'    : len(baked_rows),
        'promotedCount' : len(promoted),
        'items'         : [
            {
                'vale_id'      : r['vale_id'],
                'tier'         : r['tier'],
                'thumbnailUrl' : r['thumbnailUrl'],
                'sceneCount'   : len(r.get('sceneUrls') or {})
            }
            for r in baked_rows
        ],
        'browserErrors' : list(NA_STATE['errors'])
    })


@Na__Tool(
    'vvdl_select_node',
    'Select Assembly Node & Set Focus Mode',
    'Selects a part or sub-assembly by Node__Uid or Vale__Id (e.g. CMP-CILL-01 or 20_1002), reveals it in the Assembly Outliner, sets focus_mode (highlight, ghost, or isolate), and renders its 2D orthographic elevations in the Part Inspector. open_outliner opens the Assembly Outliner docked on the stage (the headless page cannot show its pop-out window in a screenshot).',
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
            if (openOut && typeof b.outliner === 'function') b.outliner('open', { home : 'docked' });
            return b.selectNode(target || null, mode || null);
        }""",
        [args['node_or_vale_id'], args.get('focus_mode'), bool(args.get('open_outliner'))]
    )
    time.sleep(0.25)
    return Na__Result__Data({'selected': selected})


NA_OUTLINER_COMMANDS = {                                                      # <-- Tool word -> the page's Na__DlOutliner__Command name
    'state'      : 'state',
    'open'       : 'open',
    'close'      : 'close',
    'select'     : 'select',
    'step'       : 'step',
    'into'       : 'into',
    'out'        : 'out',
    'key'        : 'key',
    'search'     : 'search',
    'group_by'   : 'groupBy',
    'unfold_all' : 'unfoldAll',
    'fold_all'   : 'foldAll',
    'hide'       : 'hide',
    'show'       : 'show',
    'show_all'   : 'showAll',
    'frame'      : 'frame',
    'menu'       : 'menu',
    'close_menu' : 'closeMenu',
    'copy_text'  : 'copyText'
}


@Na__Tool(
    'vvdl_outliner',
    'Drive the Assembly Outliner (Tree, Arrow Keys, Hide, Copy Details)',
    'Drives the Assembly Outliner on the open detail as a person would, then returns what it shows (rows, selection, folds, hidden parts, pick only, audit issues, menu). Commands: state; open (home docked, the default here, or window); close; select (value: a Node__Uid or Vale ID, or a group id grp:...); step (value: rows, + down or - up); into (Right: unfold and step into the first part); out (Left: step out to the parent and fold it); key (value: a key name pressed in the tree, such as ArrowDown, H, I, G, F, *, Escape, ContextMenu; shift for Shift+H); search (value: words); group_by (value: tree, code, material or tier); unfold_all; fold_all; hide and show (value: a Node__Uid, or the selection); show_all; frame (value: a Node__Uid, or the selection); menu (the right-click menu at the selection); close_menu; copy_text (value: a Node__Uid or the selection; format: details, json, branch, valeId, uid, name or path) returns the exact text Copy Details puts on the clipboard. While the outliner is open, a click on a part in 3D selects it and never opens it, and anything moving stops.',
    {
        'command' : {'type': 'string', 'enum': list(NA_OUTLINER_COMMANDS.keys())},
        'value'   : {'type': 'string', 'description': 'The command\'s argument: a Node__Uid or Vale ID, a row count, a key name, search words or a group-by mode.'},
        'home'    : {'type': 'string', 'enum': ['docked', 'window'], 'description': 'open only: docked on the stage (default here) or its own pop-out window.'},
        'format'  : {'type': 'string', 'enum': ['details', 'json', 'branch', 'valeId', 'uid', 'name', 'path'], 'description': 'copy_text only.'},
        'shift'   : {'type': 'boolean', 'description': 'key only: hold Shift (Shift+H shows every part).'}
    },
    required=['command']
)
def Na__Tool__Outliner(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open first.')
    word  = args['command']
    cmd   = NA_OUTLINER_COMMANDS.get(word)
    if not cmd:
        raise Na__ToolError(f'Unknown outliner command: {word}', 'Use one of: ' + ', '.join(NA_OUTLINER_COMMANDS))
    value = args.get('value')
    if word == 'open':
        arg = {'home': args.get('home') or 'docked'}
    elif word == 'step':
        try:
            arg = int(value or 1)
        except ValueError as error:
            raise Na__ToolError(f'step needs a whole number of rows, not {value!r}.', 'Pass value "1", "-1" or "5".') from error
    elif word == 'key':
        arg = {'key': value or 'ArrowDown', 'shift': bool(args.get('shift'))}
    elif word == 'copy_text':
        arg = {'id': value or None, 'format': args.get('format') or 'details'}
    else:
        arg = value
    result = page.evaluate(
        """([cmd, arg]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b || typeof b.outliner !== 'function') throw new Error('The page has no Assembly Outliner bridge: reload it (vvdl_open).');
            return b.outliner(cmd, arg);
        }""",
        [cmd, arg]
    )
    time.sleep(0.15)
    if word == 'copy_text':
        return Na__Result__Data({'text': (result or {}).get('text', ''), 'browserErrors': list(NA_STATE['errors'])})
    return Na__Result__Data({'outliner': result, 'browserErrors': list(NA_STATE['errors'])})


@Na__Tool(
    'vvdl_configure',
    'Configure Parametric Roof Vent, Casement, Rainwater, Sizing & Finishes (Ephemeral Preview)',
    'Applies Custom Configurator parameters in memory on the open 3D detail: Roof Vents (VentBays 1/2/3, OverallVentWidthMm 475..1700, BarCentresMm, VentUpSlopeMm, TopRailWidthMm 79/82, OpenerType etr/manual, ShowSensorsAndControl, ExternalFinishMat, InternalFinishMat, HardwareFinishMat on 44_3001), Casement Windows (GlazeBarPattern, VerticalBars, HorizontalBars, MarginalOffsetMm, ShowStays, StayStyle, ShowFasteners, FastenerStyle, StaysFinishMat, HardwareFinishMat, FrameFinishMat, OverallWidthMm, OverallHeightMm on 21_1001/21_1002), or Cast Rainwater Systems (OverallHeightMm, PipeSize, HopperStyle, OffsetStyle, CillHeightMm, BracketStyle, BracketSpacingMm, BottomTermination, PaintFinishMat, BoltFinishMat on 53_1001). Never modifies the catalogue standard on disk; call vvdl_demo_save or vvdl_demo_update to commit a Client Demonstration.',
    {
        'parameters'  : {'type': 'object', 'description': 'Key-value patch for Configurator__Parameters (e.g. VentBays, OverallVentWidthMm, BarCentresMm, OpenerType, TopRailWidthMm, ExternalFinishMat, InternalFinishMat, HardwareFinishMat; 26 mm Vale Ovolo is sole casement astragal standard).'},
        'open_drawer' : {'type': 'boolean', 'description': 'Switch the Right full-height panel to the Configure tab.'}
    },
    required=['parameters']
)
def Na__Tool__Configure(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open with a configurable vale_id (e.g. 44_3001, 21_1001, 21_1002, or 53_1001) first.')

    snap = page.evaluate(
        """async ([patchObj, openDrawer]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (openDrawer && typeof b.setRightTab === 'function') {
                b.setRightTab('configure');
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
    'Commit or Update Custom Client Demonstration & Optional Share Link',
    'Commits the currently open Custom Configurator setup as a project Client Demonstration (DMO-*) with an un-exploded 1200x900 (4:3) WebP thumbnail in 50__UserData__DetailLibrary (leaving the base catalogue standard untouched), and optionally mints a demo-scoped Client Share Link.',
    {
        'project_code'      : {'type': 'string', 'description': 'e.g. 64616'},
        'client_name'       : {'type': 'string', 'description': 'e.g. Mr & Mrs Garnett'},
        'title'             : {'type': 'string', 'description': 'Demonstration title'},
        'notes'             : {'type': 'string'},
        'demo_id'           : {'type': 'string', 'description': 'Pass an existing DMO-* ID to update in place; omit to mint a new ID.'},
        'save_as_new'       : {'type': 'boolean', 'description': 'Force minting a new DMO-* ID even when an existing demo is open.'},
        'create_share_link' : {'type': 'boolean', 'description': 'Also mint a revocable client share link bound to this demo.'}
    }
)
def Na__Tool__DemoSave(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No 3D detail page is open.', 'Open and configure a detail via vvdl_open and vvdl_configure first.')

    req_demo_id = str(args.get('demo_id') or '').strip()
    if req_demo_id:
        cur_st = page.evaluate("() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null") or {}
        if cur_st.get('activeDemoId') != req_demo_id:
            # Open the target demo first while preserving the current configurator parameters
            cur_params = (cur_st.get('configurator') or {}).get('parameters') or {}
            base_id    = cur_st.get('activeValeId') or '21_1001'
            Na__Tool__Open({'vale_id': base_id, 'demo_id': req_demo_id, 'level': 'AppAdmin'})
            page = NA_STATE['page']
            if cur_params:
                page.evaluate("(p) => window.__Na__DetailLibrary__McpBridge.configure(p)", cur_params)
                time.sleep(0.25)

    saved = page.evaluate(
        """async (opts) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            const st = b.getState();
            if (!st.activeValeId) throw new Error('Open a 3D detail before saving a demonstration.');

            const saveAsNew = opts.save_as_new !== undefined
                ? Boolean(opts.save_as_new)
                : (!opts.demo_id && !st.activeDemoId);

            const demo = await b.saveDemo({
                saveAsNew      : saveAsNew,
                openShareAfter : false,
                projectCode    : opts.project_code,
                clientName     : opts.client_name,
                title          : opts.title,
                notes          : opts.notes
            });
            if (!demo || !demo.demoId) throw new Error('Failed to save custom demonstration.');

            let share = null;
            if (opts.create_share_link) {
                const sRes = await fetch('/detail-library/api/shares/' + encodeURIComponent(st.activeValeId), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        demoId      : demo.demoId,
                        label       : (opts.client_name || opts.project_code || demo.demoId) + ' - Client Demo',
                        expiresDays : 30
                    })
                });
                const sData = await sRes.json();
                if (sData.ok) share = sData.share;
            }
            return { demo, share };
        }""",
        args
    )
    return Na__Result__Data(saved)


@Na__Tool(
    'vvdl_demo_get',
    'Get Saved Client Demonstration Record',
    'Reads the full JSON record, parameters, and thumbnail status for a saved Client Demonstration (DMO-*) from sandbox or real 50__UserData__DetailLibrary.',
    {
        'demo_id' : {'type': 'string', 'description': 'Demonstration ID (e.g. DMO-64616-A1B2).'},
        'target'  : {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Default sandbox.'}
    },
    required=['demo_id'],
    read_only=True
)
def Na__Tool__DemoGet(args: dict) -> dict:
    demo_id = str(args['demo_id']).strip()
    target  = (args.get('target') or 'sandbox').lower()
    if target == 'real':
        demos_dir = Na__Core.NA_APP_DIR / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'
    else:
        demos_dir = Na__Sandbox__ObjectLibraryDir().parent / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'

    jf = demos_dir / f'{demo_id}__CustomDemo__.json'
    if not _fs_path(jf).is_file():
        raise Na__ToolError(f'Demonstration {demo_id} not found on target "{target}".')
    doc = json.loads(_fs_path(jf).read_text(encoding='utf-8'))
    tf  = demos_dir / 'Thumbnails' / f'{demo_id}__Thumbnail__.webp'
    return Na__Result__Data({
        'target'       : target,
        'demo_id'      : demo_id,
        'hasThumbnail' : _fs_path(tf).is_file(),
        'record'       : doc
    })


@Na__Tool(
    'vvdl_demo_update',
    'Edit & Re-Bake an Existing Client Demonstration',
    'Opens an existing Client Configuration Demonstration (DMO-*), applies updated configurator parameters and/or project metadata, poses a clean un-exploded studio view with the casement open slightly, and saves the updated record + fresh 1200x900 WebP thumbnail (leaving all live client share links bound to that demo active).',
    {
        'demo_id'      : {'type': 'string', 'description': 'Existing DMO-* ID to edit and save.'},
        'parameters'   : {'type': 'object', 'description': 'Optional key-value patch for Configurator__Parameters.'},
        'project_code' : {'type': 'string'},
        'client_name'  : {'type': 'string'},
        'title'        : {'type': 'string'},
        'notes'        : {'type': 'string'},
        'save_as_new'  : {'type': 'boolean', 'description': 'If true, duplicates into a new DMO-* record instead of overwriting.'}
    },
    required=['demo_id']
)
def Na__Tool__DemoUpdate(args: dict) -> dict:
    Na__Sandbox__RequireRunning()
    demo_id   = str(args['demo_id']).strip()
    demos_dir = Na__Sandbox__ObjectLibraryDir().parent / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'
    jf        = demos_dir / f'{demo_id}__CustomDemo__.json'
    if not _fs_path(jf).is_file():
        raise Na__ToolError(f'Demonstration {demo_id} not found in running sandbox.')

    doc     = json.loads(_fs_path(jf).read_text(encoding='utf-8'))
    base_id = str(doc.get('CustomDemo__Record__BaseValeId') or '21_1001')

    Na__Tool__Open({'vale_id': base_id, 'demo_id': demo_id, 'configure': True, 'level': 'AppAdmin', 'width': 1440, 'height': 1080})
    page = NA_STATE['page']

    updated = page.evaluate(
        """async ([opts, baseId]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (opts.parameters && typeof opts.parameters === 'object') {
                await b.configure(opts.parameters);
            }
            b.setExplode(0.0);
            const st     = b.getState();
            const joints = (st.kinematics && st.kinematics.joints) || [];
            if (joints.some((j) => j.id === 'JNT-FASTENER-LATCH')) b.setJointValue('JNT-FASTENER-LATCH', 90.0);
            if (joints.some((j) => j.id === 'JNT-SIDE-CASEMENT')) b.setJointValue('JNT-SIDE-CASEMENT', 22.0);
            else if (joints.some((j) => j.id === 'JNT-TOP-CASEMENT')) b.setJointValue('JNT-TOP-CASEMENT', 14.0);

            if (/^21_100[12]$/.test(baseId) && typeof b.frameForCardThumbnail === 'function') {
                b.frameForCardThumbnail({ dir : [-0.46, 0.24, 0.855], fovDeg : 30.0, padding : 1.22 });
            }
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            await new Promise((r) => setTimeout(r, 120));

            const demo = await b.saveDemo({
                saveAsNew      : Boolean(opts.save_as_new),
                openShareAfter : false,
                projectCode    : opts.project_code,
                clientName     : opts.client_name,
                title          : opts.title,
                notes          : opts.notes
            });
            return { demo, state : b.getState() };
        }""",
        [args, base_id]
    )
    return Na__Result__Data(updated)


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
        demos_dir = Na__Sandbox__ObjectLibraryDir().parent / '50__UserData__DetailLibrary' / 'UserData__CustomDemos'

    items = []
    if _fs_path(demos_dir).is_dir():
        for jf in sorted(_fs_path(demos_dir).glob('DMO-*__CustomDemo__.json')):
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


def _ensure_api_session(port: int, status: dict, level: str = 'Management'):
    """Ensure a signed-in page without clobbering an already-mounted 3D Viewer session."""
    page = _ensure_page()
    cur_url = page.url or ''
    if f'localhost:{port}{NA_ROUTE}' in cur_url or f'127.0.0.1:{port}{NA_ROUTE}' in cur_url:
        sb  = status['Sandbox']
        acc = next((a for a in sb['Accounts'] if a['Level'].lower() == level.lower()), None)
        if acc:
            page.evaluate(
                """async ([loginUrl, email, password]) => {
                    await fetch(loginUrl, {
                        method  : 'POST',
                        headers : { 'Content-Type': 'application/json' },
                        body    : JSON.stringify({ email, password })
                    });
                }""",
                [f'{NA_ROUTE}api/accounts/login', acc['Email'], sb['Password']]
            )
            return page
    _sign_in_fake_user(page, port, status, level)
    return page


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
    page = _ensure_api_session(port, status, 'Management')
    res = page.evaluate(
        """async ([demoId, action]) => {
            const url = action === 'duplicate'
                ? ('/detail-library/api/demos/' + encodeURIComponent(demoId) + '/duplicate')
                : ('/detail-library/api/demos/' + encodeURIComponent(demoId) + '/status');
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
    'vvdl_share_manage',
    'List, Create, or Revoke Client Share Links',
    'Manages revocable token-protected Client Share Links (?detail=<id>&demo=<demoId>&share=<token>) for an Approved Standard or a saved Client Demonstration in the running sandbox.',
    {
        'action'       : {'type': 'string', 'enum': ['list', 'create', 'revoke']},
        'vale_id'      : {'type': 'string', 'description': 'Base detail Vale__Id (e.g. 21_1001).'},
        'demo_id'      : {'type': 'string', 'description': 'Optional DMO-* ID to scope the link to a saved Client Demonstration.'},
        'token'        : {'type': 'string', 'description': 'Share token (required when action is revoke).'},
        'label'        : {'type': 'string', 'description': 'Recipient / reference label when creating a link.'},
        'expires_days' : {'type': 'integer', 'description': 'Expiry in days (default 30; pass 0 for no expiry).'}
    },
    required=['action', 'vale_id']
)
def Na__Tool__ShareManage(args: dict) -> dict:
    port, status = Na__Sandbox__RequireRunning()
    action  = str(args['action']).strip().lower()
    vale_id = str(args['vale_id']).strip()
    demo_id = str(args.get('demo_id') or '').strip()

    if action == 'revoke' and not args.get('token'):
        raise Na__ToolError('token is required when action is "revoke".')

    page = _ensure_api_session(port, status, 'Management')
    res = page.evaluate(
        """async ([act, vid, did, tok, lbl, expDays, portNum]) => {
            const base = '/detail-library/api/shares/' + encodeURIComponent(vid);
            if (act === 'list') {
                const r = await fetch(base + '?demo=' + encodeURIComponent(did || ''));
                return await r.json();
            }
            if (act === 'create') {
                const r = await fetch(base, {
                    method  : 'POST',
                    headers : { 'Content-Type' : 'application/json' },
                    body    : JSON.stringify({
                        demoId      : did || '',
                        label       : lbl || (did ? ('Client Demo ' + did) : 'Client Share Link'),
                        expiresDays : expDays
                    })
                });
                const d = await r.json();
                if (d && d.share && d.share.token) {
                    const demoPart = (d.share.demoId || did) ? ('&demo=' + encodeURIComponent(d.share.demoId || did)) : '';
                    d.sandboxUrl = 'http://localhost:' + portNum + '/detail-library/?detail=' + encodeURIComponent(vid) + demoPart + '&share=' + encodeURIComponent(d.share.token);
                }
                return d;
            }
            const r = await fetch(base + '/' + encodeURIComponent(tok) + '/revoke', { method : 'POST' });
            return await r.json();
        }""",
        [
            action,
            vale_id,
            demo_id,
            str(args.get('token') or ''),
            str(args.get('label') or ''),
            int(args['expires_days']) if args.get('expires_days') is not None else 30,
            port
        ]
    )
    return Na__Result__Data(res)


@Na__Tool(
    'vvdl_view_carousel',
    'Operate ValeVision 3D View Thumbnail Carousel',
    'Reads, selects, cycles (next/prev), or bakes 16:10 WebP thumbnails on the bottom-centred Presentation View Thumbnail Carousel (#naDlViewCarousel).',
    {
        'action'   : {'type': 'string', 'enum': ['state', 'select', 'next', 'prev', 'bake_scenes']},
        'scene_id' : {'type': 'string', 'description': 'Scene__Id when action="select" (e.g. SCN-EXT-34, SCN-INT-STAYS, SCN-HINGE-POCKET, SCN-INT-JOINERY).'},
        'animate'  : {'type': 'boolean', 'description': 'Animate smooth easeInOutCubic camera + casement flight (default false in headless automation).'}
    },
    required=['action']
)
def Na__Tool__ViewCarousel(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open with a vale_id first.')

    action  = str(args['action']).strip().lower()
    animate = bool(args.get('animate', False))
    res = page.evaluate(
        """async ([act, sceneId, anim]) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (act === 'select') {
                if (!sceneId) throw new Error('scene_id is required for action="select"');
                b.selectScene(sceneId, anim);
            } else if (act === 'next') {
                b.stepScene(1);
            } else if (act === 'prev') {
                b.stepScene(-1);
            } else if (act === 'bake_scenes') {
                const baked = await b.bakeSceneThumbnails(420);
                return { baked, carousel : b.getViewCarousel() };
            }
            return { carousel : b.getViewCarousel(), state : b.getState() };
        }""",
        [action, args.get('scene_id'), animate]
    )
    if animate or action in ('next', 'prev'):
        time.sleep(1.1)
    else:
        time.sleep(0.2)
    return Na__Result__Data(res)


@Na__Tool(
    'vvdl_panel_control',
    'Control Full-Height Side Panels, Tabs & Nested Accordions',
    'Switches Right panel tabs (actions | configure), folds/unfolds or resizes the Left (Settings & Tools) and Right full-height panels, and unfolds a single accordion section (auto-folding siblings).',
    {
        'right_tab'         : {'type': 'string', 'enum': ['actions', 'configure']},
        'left_folded'       : {'type': 'boolean'},
        'right_folded'      : {'type': 'boolean'},
        'left_width_px'     : {'type': 'integer'},
        'right_width_px'    : {'type': 'integer'},
        'accordion_group'   : {'type': 'string', 'enum': ['left', 'right_actions', 'right_configure']},
        'accordion_section' : {'type': 'string', 'description': 'Section ID to unfold (e.g. left_stage, left_section, left_authoring, act_kinematics, act_stays, cfg_presets, cfg_finishes, cfg_save_demo), or empty string to fold all.'}
    }
)
def Na__Tool__PanelControl(args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No detail page is open.', 'Call vvdl_open with a vale_id first.')

    res = page.evaluate(
        """(opts) => {
            const b = window.__Na__DetailLibrary__McpBridge;
            if (!b) throw new Error('MCP bridge not mounted');
            if (typeof opts.left_folded === 'boolean') b.setColumnFolded('left', opts.left_folded);
            if (typeof opts.right_folded === 'boolean') b.setColumnFolded('right', opts.right_folded);
            if (Number.isFinite(opts.left_width_px)) b.setColumnWidth('left', opts.left_width_px);
            if (Number.isFinite(opts.right_width_px)) b.setColumnWidth('right', opts.right_width_px);
            if (opts.right_tab) b.setRightTab(opts.right_tab);
            if (opts.accordion_group && typeof b.openAccordion === 'function') {
                b.openAccordion(opts.accordion_group, opts.accordion_section || null);
            }
            return b.getState();
        }""",
        args
    )
    time.sleep(0.2)
    return Na__Result__Data({'state': res})


@Na__Tool(
    'vvdl_ui_read',
    'Inspect Live UI, Configurator & Outliner State',
    'Reads visible Gallery/Demo cards, Custom Configurator state, the Assembly Outliner (open, docked or in its window, rows drawn), kinematics sliders, and console errors from the open page.',
    read_only=True
)
def Na__Tool__UiRead(_args: dict) -> dict:
    page = NA_STATE.get('page')
    if page is None:
        raise Na__ToolError('No page is open.', 'Call vvdl_open first.')
    dom_info = page.evaluate(
        """() => {
            const b  = window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null;
            const gr = document.getElementById('naDlGalleryRoot');
            const vr = document.getElementById('naDlViewerRoot');
            const cd = document.getElementById('naDlConfiguratorDrawer');
            const ot = b && b.outliner ? b.outliner : null;
            return {
                url              : location.href,
                galleryVisible   : gr ? !gr.hidden : false,
                viewerVisible    : vr ? !vr.hidden : false,
                cardCount        : document.querySelectorAll('.na-dl-card').length,
                demoCards        : document.querySelectorAll('[data-demo-id]').length,
                configuratorOpen : cd ? !cd.hidden : Boolean(b && b.activeRightTab === 'configure' && !b.rightFolded),
                outlinerOpen     : Boolean(ot && ot.open),
                outlinerHome     : ot ? ot.home : null,
                outlinerRows     : ot ? ot.domRows : 0,
                outlinerPickOnly : Boolean(ot && ot.pickOnly),
                calloutPins      : document.querySelectorAll('.na-dl-callout-pin').length,
                bridge           : b
            };
        }"""
    )
    dom_info['browserErrors'] = list(NA_STATE['errors'])
    return Na__Result__Data(dom_info)

# endregion -------------------------------------------------------------------
