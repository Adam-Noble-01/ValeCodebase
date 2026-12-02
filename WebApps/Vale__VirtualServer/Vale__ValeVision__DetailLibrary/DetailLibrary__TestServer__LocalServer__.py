#!/usr/bin/env python3
"""
=============================================================================
 VALEVISION DETAIL LIBRARY - TESTING SERVER (SANDBOX + FAKE USERS + OVERLAY)
=============================================================================

FILE       : DetailLibrary__TestServer__LocalServer__.py
AUTHOR     : Adam Noble - Noble Architecture
PURPOSE    : Run ValeVision Detail Library on this PC identically to
             app.valegardenhouses.com, wrapping Server__DeveloperTools/
             ValeDev__LocalServer__.py with sandbox data, fake users at every
             permission level, deploy sync-map checking, and the Testing Server
             overlay on port 8033 (or 8046+ for agent MCP sandboxes).
CREATED    : 01-Dec-2026

DEVELOPMENT LOG:
02-Dec-2026 - Version 1.0.2
- The status page reads the worker's cache name again after the app's own-PWA
  worker (Detail Library v0.7.2) moved it to NA__DL_SW__VERSION: it shows
  valedetaillibrary-shell-<version>, and still reads the old NA__DL_SW__CACHE
  line. It had shown "unreadable" (found by the sign-in WORKER).

02-Dec-2026 - Version 1.0.1
- The app's tab paths (/detail-library/details, /components, /products,
  /resources, /client-demo/<demo>: the routes file's AppPaths, served by
  ValeDev__LocalServer__.py 1.2.1) get the overlay, as the app's own folder does.

=============================================================================
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import mimetypes
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.request
import webbrowser
from pathlib import Path

from werkzeug.serving import WSGIRequestHandler, is_running_from_reloader, run_simple
from werkzeug.utils import send_file
from werkzeug.wrappers import Request, Response

sys.dont_write_bytecode = True


# -----------------------------------------------------------------------------
# REGION | Constants
# -----------------------------------------------------------------------------

NA__TESTSERVER__VERSION        = "1.0.2"
NA__TESTSERVER__APP_ROOT       = Path(__file__).resolve().parent
NA__TESTSERVER__ROOT           = NA__TESTSERVER__APP_ROOT.parent
NA__TESTSERVER__MANAGER        = NA__TESTSERVER__ROOT.parent / "Vale__VirtualServerManager"
NA__TESTSERVER__DIR            = NA__TESTSERVER__APP_ROOT / "80__Testing__LocalTestServer"
NA__TESTSERVER__CONFIG         = NA__TESTSERVER__DIR / "Na__TestServer__Config.json"
NA__TESTSERVER__DEV_SERVER     = NA__TESTSERVER__ROOT / "Server__DeveloperTools" / "ValeDev__LocalServer__.py"
NA__TESTSERVER__ENGINE         = NA__TESTSERVER__MANAGER / "VirtualServerManager__SyncEngine__.py"
NA__TESTSERVER__ROUTES         = NA__TESTSERVER__MANAGER / "01__AppData" / "VirtualServerManager__UrlRoutes__.json"
NA__TESTSERVER__SYNC_MAP       = NA__TESTSERVER__MANAGER / "01__AppData" / "VirtualServerManager__SyncMap__.json"
NA__TESTSERVER__DEVLOG         = NA__TESTSERVER__APP_ROOT / "DetailLibrary__DEVLOG__.md"
NA__TESTSERVER__SW             = NA__TESTSERVER__APP_ROOT / "DetailLibrary__Pwa__ServiceWorker__.js"
NA__TESTSERVER__PREFIX         = "/_testserver/"
NA__TESTSERVER__ASSET_NAME     = re.compile(r"^DetailLibrary__TestServer__[A-Za-z0-9_]+__\.(js|css)$")
NA__TESTSERVER__OVERLAY_JS     = "DetailLibrary__TestServer__Overlay__.js"
NA__TESTSERVER__OVERLAY_CSS    = "DetailLibrary__TestServer__Styles__Overlay__.css"
NA__TESTSERVER__MARKER         = "TestServer__Sandbox__.json"
NA__TESTSERVER__REGISTER       = Path("Server__UserAccountData") / "UserAccountData__ValeUsers__Register__.json"
NA__TESTSERVER__OBJ_LIBRARY    = "10__ObjectLibrary__ValeStandards"
NA__TESTSERVER__USER_DATA_DIRS = (
    "50__UserData__DetailLibrary",
    "50__UserData__DetailLibrary/UserData__ShareLinks",
    "50__UserData__DetailLibrary/UserData__CustomDemos",
    "50__UserData__DetailLibrary/UserData__CustomDemos/Thumbnails"
)
NA__TESTSERVER__LEVELS         = ("AppAdmin", "Management", "Employee", "Affiliate", "Client")
NA__TESTSERVER__HASH_METHOD    = "pbkdf2:sha256:600000"
NA__TESTSERVER__MONTHS         = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
NA__TESTSERVER__GIT_EVERY_S    = 30
NA__TESTSERVER__GIT_PATHS      = (".", "../Server__Api/Api__ValeVision__DetailLibrary", "../Server__Api/Api__Shared")
NA__TESTSERVER__STRIP_ON_PAGE  = ("HTTP_IF_NONE_MATCH", "HTTP_IF_MODIFIED_SINCE", "HTTP_RANGE", "HTTP_IF_RANGE")

# endregion ----------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Config & Helpers
# -----------------------------------------------------------------------------

def Na__TestServer__LoadConfig() -> dict:
    doc = json.loads(NA__TESTSERVER__CONFIG.read_text(encoding="utf-8"))
    return doc["DetailLibrary__TestServer__Config"]


def Na__TestServer__Require(cfg: dict, section: str, key: str):
    block = cfg.get("DetailLibrary__TestServer__Config__" + section)
    if not isinstance(block, dict) or key not in block:
        raise KeyError(f"{NA__TESTSERVER__CONFIG.name}: DetailLibrary__TestServer__Config__{section}.{key} is missing")
    return block[key]


def Na__TestServer__Today() -> str:
    t = time.localtime()
    return f"{t.tm_mday:02d}-{NA__TESTSERVER__MONTHS[t.tm_mon - 1]}-{t.tm_year}"


def Na__TestServer__Stamp() -> str:
    return Na__TestServer__Today() + time.strftime(" %H:%M:%S")


def Na__TestServer__LoadModule(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def Na__TestServer__Inside(path: Path, base: Path) -> bool:
    path, base = path.resolve(), base.resolve()
    return path == base or path.is_relative_to(base)

# endregion ----------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Sandbox Builder
# -----------------------------------------------------------------------------

def Na__Sandbox__Root(cfg: dict, override: str | None = None) -> Path:
    raw = os.path.expandvars(override or str(Na__TestServer__Require(cfg, "Sandbox", "RootPath")))
    if "%" in raw or "$" in raw:
        raise ValueError(f"Sandbox RootPath has an unknown environment variable: {raw}")
    root = Path(raw).resolve()
    repo = next((p for p in NA__TESTSERVER__APP_ROOT.parents if (p / ".git").exists()), NA__TESTSERVER__ROOT)
    if Na__TestServer__Inside(root, repo) or Na__TestServer__Inside(root, NA__TESTSERVER__ROOT):
        raise ValueError(f"Sandbox RootPath {root} must sit outside the repository and mirror")
    return root


def Na__Sandbox__WriteRegister(cfg: dict, root: Path) -> dict:
    from werkzeug.security import generate_password_hash
    domain = str(Na__TestServer__Require(cfg, "Sandbox", "AccountEmailDomain"))
    password = "Sandbox-" + secrets.token_hex(3)
    password_hash = generate_password_hash(password, method=NA__TESTSERVER__HASH_METHOD)
    today = Na__TestServer__Today()
    records, accounts = [], []
    for acc in Na__TestServer__Require(cfg, "Sandbox", "Accounts"):
        email = f"{acc['Email']}@{domain}"
        records.append({
            "ValeUser__UniqueCode"            : acc["Code"],
            "ValeUser__Name__First"           : acc["First"],
            "ValeUser__Name__Last"            : acc["Last"],
            "ValeUser__Email__Address"        : email,
            "ValeUser__Employee__Department"  : "Testing",
            "ValeUser__Employee__Role"        : "Sandbox test account",
            "ValeUser__Permission__Level"     : acc["Level"],
            "ValeUser__Employee__IsActive"    : True,
            "ValeUser__Account__CreatedDate"  : today,
            "ValeUser__Password__Hash"        : password_hash,
            "ValeUser__Password__IsTemporary" : False,
            "ValeUser__Password__SetDate"     : today,
            "ValeUser__Session__SignedOutDate": "",
            "ValeUser__Account__Note"         : "Detail Library testing server sandbox only.",
        })
        accounts.append({"Email": email, "Level": acc["Level"], "Code": acc["Code"], "Name": f"{acc['First']} {acc['Last']}"})

    register = root / NA__TESTSERVER__REGISTER
    register.parent.mkdir(parents=True, exist_ok=True)
    levels = [{"PermissionLevel__Rank": rank, "PermissionLevel__Code": code, "PermissionLevel__HasAccount": code != "Client"}
              for rank, code in enumerate(NA__TESTSERVER__LEVELS, 1)]
    register.write_text(json.dumps({
        "UserAccountData__ValeUsers__Note"            : "GENERATED by the Detail Library testing server for its sandbox.",
        "UserAccountData__ValeUsers__UpdatedDate"     : today,
        "UserAccountData__ValeUsers__PermissionLevels": levels,
        "UserAccountData__ValeUsers__Records"         : records,
    }, indent=4) + "\n", encoding="utf-8")
    return {"Password": password, "Accounts": accounts}


def Na__Sandbox__FsPath(p: Path) -> str:
    s = os.path.abspath(str(p))
    if os.name == "nt":
        if s.startswith("\\\\?\\"):
            return s
        if s.startswith("\\\\"):
            return "\\\\?\\UNC\\" + s[2:]
        return "\\\\?\\" + s
    return s


def Na__Sandbox__SyncObjectLibrary(root: Path) -> bool:
    src = NA__TESTSERVER__APP_ROOT / NA__TESTSERVER__OBJ_LIBRARY
    dst = root / NA__TESTSERVER__APP_ROOT.name / NA__TESTSERVER__OBJ_LIBRARY
    if not Path(Na__Sandbox__FsPath(src)).is_dir():
        return False
    src_idx = src / "ObjectLibrary__MasterIndex__.json"
    dst_idx = dst / "ObjectLibrary__MasterIndex__.json"
    fs_src_idx = Path(Na__Sandbox__FsPath(src_idx))
    fs_dst_idx = Path(Na__Sandbox__FsPath(dst_idx))
    needs_sync = not fs_dst_idx.is_file()
    if not needs_sync and fs_src_idx.is_file():
        try:
            st_src = fs_src_idx.stat()
            st_dst = fs_dst_idx.stat()
            needs_sync = st_src.st_mtime_ns > (st_dst.st_mtime_ns + 1_000_000)
        except OSError:
            needs_sync = True
    if not needs_sync:
        return False
    Path(Na__Sandbox__FsPath(dst.parent)).mkdir(parents=True, exist_ok=True)
    if Path(Na__Sandbox__FsPath(dst)).exists():
        shutil.rmtree(Na__Sandbox__FsPath(dst))
    shutil.copytree(Na__Sandbox__FsPath(src), Na__Sandbox__FsPath(dst))
    if fs_dst_idx.is_file():
        now_s = time.time()
        os.utime(Na__Sandbox__FsPath(dst_idx), (now_s, now_s))
    print(f"[TestServer] Synced ObjectLibrary from real mirror -> {dst}", flush=True)
    return True


def Na__Sandbox__Prepare(cfg: dict, reset: bool, override: str | None = None) -> dict:
    root = Na__Sandbox__Root(cfg, override)
    marker = root / NA__TESTSERVER__MARKER
    if reset and root.exists():
        if not marker.is_file():
            raise RuntimeError(f"{root} has no {NA__TESTSERVER__MARKER}: refusing to delete")
        shutil.rmtree(Na__Sandbox__FsPath(root))
        print(f"[TestServer] Sandbox reset: {root}")
    if not marker.is_file():
        if root.exists() and any(root.iterdir()):
            raise RuntimeError(f"{root} is not empty and has no {NA__TESTSERVER__MARKER}: choose another RootPath")
        root.mkdir(parents=True, exist_ok=True)
        state = Na__Sandbox__WriteRegister(cfg, root)
        state.update({"Created": Na__TestServer__Stamp(), "Note": "Detail Library testing server sandbox. Safe to delete."})
        marker.write_text(json.dumps(state, indent=4) + "\n", encoding="utf-8")
        print(f"[TestServer] Sandbox built: {root}")

    state = json.loads(marker.read_text(encoding="utf-8"))
    Na__Sandbox__SyncObjectLibrary(root)
    for folder in NA__TESTSERVER__USER_DATA_DIRS:
        (root / NA__TESTSERVER__APP_ROOT.name / folder).mkdir(parents=True, exist_ok=True)
    (root / "ActivityLedger").mkdir(exist_ok=True)
    (root / "tmp").mkdir(exist_ok=True)

    os.environ["VALE_ROOT"] = str(root)
    os.environ["VALE_ACTIVITY_DIR"] = str(root / "ActivityLedger")
    os.environ["TMP"] = os.environ["TEMP"] = str(root / "tmp")
    tempfile.tempdir = str(root / "tmp")

    state["Root"] = str(root)
    state["Details"] = list(Na__TestServer__Require(cfg, "Sandbox", "Details"))
    return state

# endregion ----------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Deploy Check
# -----------------------------------------------------------------------------

class Na__TestServer__DeployCheck:
    def __init__(self):
        self.engine = Na__TestServer__LoadModule("detaillibrary_testserver_syncengine", NA__TESTSERVER__ENGINE)
        cfg = self.engine.Na__Config__Load()
        self.rules = []
        for m in cfg["Mappings"]:
            if m.get("Kind") != "web" or not m.get("Enabled", True) or Path(m["Local"]).is_absolute():
                continue
            folder = str(m["Local"]).replace("\\", "/").strip("/")
            self.rules.append(("" if folder == "." else folder, self.engine.Na__Config__Rules(cfg, m)))
        self.rules.sort(key=lambda fr: -len(fr[0]))

    def Na__DeployCheck__Verdict(self, local: Path) -> str | None:
        try:
            rel_root = local.resolve().relative_to(NA__TESTSERVER__ROOT.resolve()).as_posix()
        except ValueError:
            return None
        hit = next(((f, r) for f, r in self.rules if f == "" or rel_root.startswith(f + "/")), None)
        if hit is None:
            return "its folder is in no sync mapping"
        folder, r = hit
        rel = rel_root[len(folder) + 1:] if folder else rel_root
        if folder == "" and "/" in rel:
            return "its folder is in no sync mapping"
        lane, excluded = self.engine.Na__Walk__Classify(rel, r)
        if lane == "userdata":
            return "it is in a user-data folder (collected server to PC only)"
        return "excluded by sync map" if excluded else None

# endregion ----------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Wrapped WSGI Application
# -----------------------------------------------------------------------------

class Na__TestServer__App:
    def __init__(self, cfg: dict, mode: str, port: int, sandbox: dict | None):
        self.cfg, self.mode, self.port, self.sandbox = cfg, mode, port, sandbox
        self.route        = "/" + str(Na__TestServer__Require(cfg, "Server", "AppRoute")).strip("/") + "/"
        self.start_detail = str(Na__TestServer__Require(cfg, "Server", "StartDetail")).strip()
        q                 = f"?detail={self.start_detail}" if self.start_detail else ""
        self.url          = f"http://{Na__TestServer__Require(cfg, 'Server', 'BrowserHost')}:{port}{self.route}{q}"
        self.keep         = int(Na__TestServer__Require(cfg, "Checks", "KeepEntries"))
        self.poll_ms      = int(Na__TestServer__Require(cfg, "Checks", "StatusPollMs"))
        self.expected     = set(Na__TestServer__Require(cfg, "Checks", "ExpectedMissing"))
        self.started      = Na__TestServer__Stamp()
        self.lock         = threading.Lock()
        self.lib_sync_lock = threading.Lock()
        self.last_lib_chk = 0.0
        self.lists        = {"NotDeployed": {}, "Missing": {}, "ServerErrors": {}}
        self.git          = None
        self.dev          = Na__TestServer__LoadModule("vale_dev_localserver", NA__TESTSERVER__DEV_SERVER)
        self.inner        = self.dev.Na__Dev__Server(NA__TESTSERVER__ROUTES)
        self.deploy, self.deploy_note = None, "off in config"
        if Na__TestServer__Require(cfg, "Checks", "DeployCheck") is True:
            try:
                self.deploy, self.deploy_note = Na__TestServer__DeployCheck(), "on: Server Manager sync map"
            except Exception as exc:
                self.deploy_note = f"off ({exc})"
        threading.Thread(target=self.Na__TestServer__GitLoop, daemon=True).start()

    def Na__TestServer__GitLoop(self):
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        def git(*args) -> str:
            return subprocess.run(["git", *args], cwd=NA__TESTSERVER__APP_ROOT, capture_output=True, text=True,
                                  timeout=20, creationflags=flags).stdout.strip()
        while True:
            try:
                changed = [ln for ln in git("status", "--porcelain", "--", *NA__TESTSERVER__GIT_PATHS).splitlines() if ln.strip()]
                self.git = {"Branch": git("rev-parse", "--abbrev-ref", "HEAD"), "Head": git("rev-parse", "--short", "HEAD"),
                            "Uncommitted": len(changed)}
            except Exception:
                self.git = None
            time.sleep(NA__TESTSERVER__GIT_EVERY_S)

    def Na__TestServer__Note(self, kind: str, path: str, detail: str) -> bool:
        key = path + "|" + detail
        with self.lock:
            entries = self.lists[kind]
            first = key not in entries
            entry = entries.pop(key, None) or {"Path": path, "Detail": detail, "Count": 0}
            entry["Count"] += 1
            entry["Last"] = time.strftime("%H:%M:%S")
            entries[key] = entry
            while len(entries) > self.keep:
                entries.pop(next(iter(entries)))
        return first

    def Na__TestServer__IsApi(self, path: str) -> bool:
        return any(a["api"] is not None and path.startswith(a["path"] + "/api/") for a in self.inner.apps)

    def Na__TestServer__IsTab(self, path: str) -> bool:
        """One of an app's AppPaths tabs (/detail-library/components): its page, the overlay included (1.0.1)."""
        return any(a.get("tabs") is not None and a["tabs"].match(path) for a in self.inner.apps)

    def Na__TestServer__LocalFile(self, path: str) -> Path | None:
        for a in self.inner.apps:
            if path.startswith(a["path"] + "/"):
                target = self.dev.Na__Dev__Under(a["target"], path[len(a["path"]) + 1:])
                if target is not None and target.is_dir():
                    target = target / a["entry"]
                return target if target is not None and target.is_file() else None
        target = self.dev.Na__Dev__Under(NA__TESTSERVER__ROOT, path)
        return target if target is not None and target.is_file() else None

    def __call__(self, environ, start_response):
        path = environ.get("PATH_INFO") or "/"
        method = environ.get("REQUEST_METHOD", "GET")
        if path.startswith(NA__TESTSERVER__PREFIX):
            return self.Na__TestServer__Own(Request(environ), path)(environ, start_response)

        is_api = self.Na__TestServer__IsApi(path)

        # Auto-sync sandbox ObjectLibrary whenever real 10__ObjectLibrary__ValeStandards MasterIndex is newer
        if self.sandbox is not None and (time.monotonic() - self.last_lib_chk) > 2.0:
            with self.lib_sync_lock:
                if (time.monotonic() - self.last_lib_chk) > 2.0:
                    self.last_lib_chk = time.monotonic()
                    try:
                        Na__Sandbox__SyncObjectLibrary(Path(self.sandbox["Root"]))
                    except Exception as exc:
                        print(f"[TestServer] ObjectLibrary auto-sync warning: {exc}", flush=True)

        # Serve sandbox ObjectLibrary static files (such as newly saved thumbnails) when present in sandbox
        if not is_api and method in ("GET", "HEAD") and self.sandbox is not None:
            lib_prefix = self.route + NA__TESTSERVER__OBJ_LIBRARY + "/"
            if path.startswith(lib_prefix) and not any(p.search(path) for p in self.dev.NA__DEV__DENY):
                rel = path[len(self.route):]
                sb_app = Path(self.sandbox["Root"]) / NA__TESTSERVER__APP_ROOT.name
                sb_file = self.dev.Na__Dev__Under(sb_app, rel)
                if sb_file:
                    sb_fs = Path(Na__Sandbox__FsPath(sb_file))
                    if sb_fs.is_file() and sb_fs.stat().st_size > 0:
                        mime = mimetypes.guess_type(sb_file.name)[0] or "application/octet-stream"
                        resp = send_file(str(sb_fs), environ, mimetype=mime, conditional=False, max_age=0)
                        resp.headers["Cache-Control"] = "no-store"
                        return resp(environ, start_response)

        if not is_api and method in ("GET", "HEAD") and self.deploy is not None:
            local = self.Na__TestServer__LocalFile(path)
            why = self.deploy.Na__DeployCheck__Verdict(local) if local is not None else None
            if why:
                if self.Na__TestServer__Note("NotDeployed", path, why):
                    print(f"[TestServer] NOT DEPLOYED  {path}  ({why})", flush=True)
                return Response(f"Not Found on server ({why}).\n", 404, mimetype="text/plain")(environ, start_response)

        if method == "GET" and (path in (self.route, self.route + "index.html") or self.Na__TestServer__IsTab(path)):
            return self.Na__TestServer__Page(environ)(environ, start_response)

        def capture(status, headers, exc_info=None):
            code = int(status.split(" ", 1)[0])
            if is_api and code >= 500:
                self.Na__TestServer__Note("ServerErrors", path, f"{method} answered {status}")
            elif not is_api and code == 404 and path not in self.expected:
                if any(p.search(path) for p in self.dev.NA__DEV__DENY):
                    self.Na__TestServer__Note("NotDeployed", path, "nginx deny rules")
                else:
                    self.Na__TestServer__Note("Missing", path, "404 Not Found")
            return start_response(status, headers, exc_info)

        return self.inner(environ, capture)

    def Na__TestServer__Page(self, environ) -> Response:
        env = {k: v for k, v in environ.items() if k not in NA__TESTSERVER__STRIP_ON_PAGE}
        resp = Response.from_app(self.inner, env, buffered=True)
        if resp.status_code != 200 or resp.mimetype != "text/html":
            return resp
        tags = ("\n    <!-- TESTING SERVER OVERLAY: injected at serve time, never in index.html -->\n"
                f'    <link rel="stylesheet" href="{NA__TESTSERVER__PREFIX}{NA__TESTSERVER__OVERLAY_CSS}">\n'
                f'    <script src="{NA__TESTSERVER__PREFIX}{NA__TESTSERVER__OVERLAY_JS}" data-mode="{self.mode}"'
                f' data-status-url="{NA__TESTSERVER__PREFIX}api/status" data-clear-url="{NA__TESTSERVER__PREFIX}api/clear"'
                f' data-poll-ms="{self.poll_ms}" data-keep="{self.keep}" data-api-base="{self.route}api/"></script>\n')
        html = resp.get_data(as_text=True)
        head = re.search(r"<head[^>]*>", html, re.I)
        html = html[:head.end()] + tags + html[head.end():] if head else tags + html
        resp.set_data(html)
        for h in ("ETag", "Last-Modified", "Accept-Ranges", "Content-Range"):
            resp.headers.pop(h, None)
        resp.headers["Cache-Control"] = "no-store"
        return resp

    def Na__TestServer__Own(self, req: Request, path: str) -> Response:
        name = path[len(NA__TESTSERVER__PREFIX):]
        if name == "api/status" and req.method == "GET":
            resp = Response(json.dumps(self.Na__TestServer__Status()), 200, mimetype="application/json")
            resp.headers["Cache-Control"] = "no-store"
            return resp
        if name == "api/clear" and req.method == "POST":
            with self.lock:
                for entries in self.lists.values():
                    entries.clear()
            return Response('{"ok": true}', 200, mimetype="application/json")
        if NA__TESTSERVER__ASSET_NAME.match(name) and (NA__TESTSERVER__DIR / name).is_file():
            resp = Response((NA__TESTSERVER__DIR / name).read_bytes(), 200,
                            mimetype="text/javascript" if name.endswith(".js") else "text/css")
            resp.headers["Cache-Control"] = "no-cache"
            return resp
        return Response("Not Found", 404, mimetype="text/plain")

    def Na__TestServer__Status(self) -> dict:
        try:
            with NA__TESTSERVER__DEVLOG.open(encoding="utf-8") as log:
                version = next(m.group(1) for m in (re.match(r"## ValeVision Detail Library v(\S+)", ln) for ln in log) if m)
        except Exception:
            version = "0.1.0"
        try:
            sw_text = NA__TESTSERVER__SW.read_text(encoding="utf-8")
            found = re.search(r"NA__DL_SW__VERSION\s*=\s*'([^']*)'", sw_text)              # <-- v0.7.2 on: one version, one place
            if found:
                sw = "valedetaillibrary-shell-" + found.group(1)
            else:
                sw = re.search(r"NA__DL_SW__CACHE\s*=\s*'([^']*)'", sw_text).group(1)      # <-- Before v0.7.2
        except Exception:
            sw = "unreadable"
        with self.lock:
            lists = {k: list(reversed(list(v.values()))) for k, v in self.lists.items()}
        sandbox = None
        if self.sandbox is not None:
            sandbox = {"Root": self.sandbox["Root"], "Password": self.sandbox["Password"],
                       "Accounts": self.sandbox["Accounts"], "Created": self.sandbox.get("Created", ""),
                       "Details": self.sandbox["Details"]}
        return {"Server": {"Mode": self.mode, "Port": self.port, "Url": self.url, "Started": self.started,
                           "Version": NA__TESTSERVER__VERSION, "DeployCheck": self.deploy_note,
                           "DataRoot": os.environ.get("VALE_ROOT", "")},
                "App": {"Version": version, "ServiceWorker": sw},
                "Git": self.git, "Sandbox": sandbox, **lists}


class Na__TestServer__BrokenApp:
    def __init__(self, tb: str):
        self.tb = tb

    def __call__(self, environ, start_response):
        text = ("<!DOCTYPE html><meta charset='utf-8'><title>Testing server load error</title>"
                "<body style='font-family:Consolas,monospace;margin:24px;color:#172b3a'>"
                "<h2>Detail Library testing server load error</h2><pre>"
                + self.tb.replace("&", "&amp;").replace("<", "&lt;") + "</pre></body>")
        return Response(text, 500, mimetype="text/html")(environ, start_response)


class Na__TestServer__RequestHandler(WSGIRequestHandler):
    def log_request(self, code="-", size="-"):
        if self.path.startswith(NA__TESTSERVER__PREFIX + "api/"):
            return
        status = str(code)
        if status.startswith(("2", "3")) and "/api/" not in self.path:
            return
        super().log_request(code, size)

# endregion ----------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Entry Point
# -----------------------------------------------------------------------------

def Na__TestServer__Probe(port: int):
    try:
        socket.create_connection(("127.0.0.1", port), timeout=1).close()
    except OSError:
        return None
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}{NA__TESTSERVER__PREFIX}api/status", timeout=4) as r:
            data = json.loads(r.read().decode("utf-8"))
        return data if isinstance(data.get("Server"), dict) else "other"
    except Exception:
        return "other"


def Na__TestServer__OpenBrowserWhenUp(url: str, port: int) -> None:
    def run():
        for _ in range(150):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=0.5).close()
                break
            except OSError:
                time.sleep(0.2)
        webbrowser.open(url)
    threading.Thread(target=run, daemon=True).start()


def Na__TestServer__WatchFiles() -> list:
    files = [p for p in (NA__TESTSERVER__ROOT / "Server__Api").rglob("*.py") if "__pycache__" not in p.parts]
    return [str(p) for p in files + [NA__TESTSERVER__DEV_SERVER, NA__TESTSERVER__ENGINE, NA__TESTSERVER__CONFIG,
                                     NA__TESTSERVER__ROUTES, NA__TESTSERVER__SYNC_MAP] if p.is_file()]


def Na__TestServer__Main() -> int:
    ap = argparse.ArgumentParser(description="ValeVision Detail Library testing server")
    ap.add_argument("--real", action="store_true", help="use real PC mirror instead of sandbox")
    ap.add_argument("--reset-sandbox", action="store_true", help="delete and rebuild sandbox first")
    ap.add_argument("--port", type=int, default=None, help="override port (default 8033)")
    ap.add_argument("--no-browser", action="store_true", help="do not open default browser")
    ap.add_argument("--no-reload", action="store_true", help="disable .py auto-reloader")
    ap.add_argument("--sandbox-root", default=None, help="custom sandbox folder for agent sessions")
    a = ap.parse_args()

    child = is_running_from_reloader()
    try:
        cfg = Na__TestServer__LoadConfig()
        port = a.port or int(Na__TestServer__Require(cfg, "Server", "Port"))
        bind = str(Na__TestServer__Require(cfg, "Server", "BindHost"))
        route = "/" + str(Na__TestServer__Require(cfg, "Server", "AppRoute")).strip("/") + "/"
        start_detail = str(Na__TestServer__Require(cfg, "Server", "StartDetail")).strip()
        q = f"?detail={start_detail}" if start_detail else ""
        url = f"http://{Na__TestServer__Require(cfg, 'Server', 'BrowserHost')}:{port}{route}{q}"
        reload = (Na__TestServer__Require(cfg, "Server", "ReloadOnPythonChange") is True) and not a.no_reload
        mode = "real" if a.real else "sandbox"

        if not child:
            running = Na__TestServer__Probe(port)
            if isinstance(running, dict):
                print(f"Detail Library testing server already running at {url}")
                if not a.no_browser:
                    webbrowser.open(url)
                return 0
            if running == "other":
                print(f"Port {port} is already in use by another process.")
                return 1

        sandbox = None if a.real else Na__Sandbox__Prepare(cfg, reset=a.reset_sandbox and not child, override=a.sandbox_root)
        os.environ.setdefault("VALE_ROOT", str(NA__TESTSERVER__ROOT))
        if not os.environ.get("VALE_SECRET_KEY"):
            os.environ["VALE_DEV"] = "1"
    except Exception as exc:
        print(f"[TestServer] Could not start: {exc}")
        return 1

    if not child and not a.no_browser:
        Na__TestServer__OpenBrowserWhenUp(url, port)

    if reload and not child:
        app = Na__TestServer__BrokenApp("(reloader parent)")
    else:
        try:
            app = Na__TestServer__App(cfg, mode, port, sandbox)
            print(f"[TestServer] Ready: {url}  ({mode} data, deploy check {app.deploy_note})", flush=True)
        except Exception:
            tb = traceback.format_exc()
            print(tb, flush=True)
            if not reload:
                return 1
            app = Na__TestServer__BrokenApp(tb)

    try:
        run_simple(bind, port, app, threaded=True, use_reloader=reload, reloader_type="stat",
                   extra_files=Na__TestServer__WatchFiles() if reload else None,
                   request_handler=Na__TestServer__RequestHandler)
    except OSError as exc:
        print(f"[TestServer] Could not listen on {bind}:{port}: {exc}")
        return 1
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(Na__TestServer__Main())

# endregion ----------------------------------------------------
