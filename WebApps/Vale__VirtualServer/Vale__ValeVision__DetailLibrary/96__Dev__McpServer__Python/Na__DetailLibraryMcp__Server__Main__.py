#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - PYTHON SERVER - MAIN (STDIO ENTRY POINT)
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Server__Main__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Start the ValeVision Detail Library MCP server over stdio so AI
#              agents can inspect/author Object Library 2.1 standards, export
#              or reconstruct SketchUp 2027 models, drive the MaxEngine 3D
#              viewer in headless Edge, bake thumbnails, and sync via the
#              Vale Server Manager
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import sys
import threading

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import Na__DetailLibraryMcp__Server__Core__ as Na__Core              # noqa: E402
import Na__DetailLibraryMcp__Server__Protocol__ as Na__Protocol      # noqa: E402
import Na__DetailLibraryMcp__Tools__LiveApp__ as Na__LiveApp         # noqa: E402
import Na__DetailLibraryMcp__Tools__LibraryAndSu__                   # noqa: E402,F401
import Na__DetailLibraryMcp__Tools__Annotations__                    # noqa: E402,F401  (02-Dec-2026: interactive annotation tools)

NA_SERVER_VERSION = '1.0.0'
NA_SERVER_INFO = {
    'name'        : 'valedetaillibrary',
    'title'       : 'ValeVision Detail Library MCP',
    'version'     : NA_SERVER_VERSION,
    'description' : 'Inspect, author, test, SketchUp-bridge, and sync ValeVision Detail Library (Object Library 2.1).'
}
NA_INSTRUCTIONS = (
    'ValeVision Detail Library, Vale Garden Houses\' approved construction details and Object Library 2.1 viewer. '
    'Start with vvdl_status. Coordinates in Detail Library JSON follow SketchUp Z-up mm; the web app converts to Three.js Y-up metres at load time. '
    'Use target="sandbox" by default when testing edits, animations, section cuts, and thumbnails on port 8046 (vvdl_sandbox_start -> vvdl_open). '
    'Only pass confirm_real_data=true or dry_run=false when Adam explicitly asks to write to the real mirror or push to the server. '
    'For two-way SketchUp 2027 parity, use vvdl_sketchup_place (direct MAX_PATH-safe .skp placer with JSON fallback), vvdl_sketchup_export_part, vvdl_sketchup_export_profile, vvdl_sketchup_export_assembly, and vvdl_sketchup_build_from_library. '
    'Load the vgh-vale-detail-library skill before changing code or Object Library schemas.'
)


def _make_writer(binary_stdout):
    lock = threading.Lock()

    def write(message):
        data = (json.dumps(message, ensure_ascii=True, separators=(',', ':')) + '\n').encode('utf-8')
        with lock:
            binary_stdout.write(data)
            binary_stdout.flush()

    return write


def _make_logger(verbose: bool):
    def log(text: str):
        if verbose:
            sys.stderr.write(f'[valedetaillibrary-mcp] {text}\n')
            sys.stderr.flush()

    return log


def run_check() -> int:
    print(f'ValeVision Detail Library MCP {NA_SERVER_VERSION}: {len(Na__Core.NA_TOOLS)} tools')
    for name, tool in Na__Core.NA_TOOLS.items():
        print(f'  {name:<34} {tool["definition"]["title"]}')
    print(f'App version: {Na__Core.Na__App__Version()} at {Na__Core.NA_APP_DIR}')
    try:
        import playwright  # noqa: F401
        print('Playwright: found')
    except ImportError:
        print('Playwright: NOT found')
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description='ValeVision Detail Library MCP server (stdio).')
    parser.add_argument('--check', action='store_true', help='Print registered tools and environment status, then exit.')
    args = parser.parse_args()
    if args.check:
        return run_check()

    binary_stdout = sys.stdout.buffer
    sys.stdout = sys.stderr
    logger = _make_logger(os.environ.get('NA_VVDL_MCP_LOG') == '1')
    protocol = Na__Protocol.Na__McpProtocol(NA_SERVER_INFO, NA_INSTRUCTIONS, _make_writer(binary_stdout), logger)
    Na__Core.NA_NOTIFY_TOOLS_CHANGED = protocol.Na__McpProtocol__NotifyToolsChanged

    try:
        for raw_line in sys.stdin.buffer:
            line = raw_line.decode('utf-8', errors='replace').strip()
            if line:
                protocol.Na__McpProtocol__HandleLine(line)
    except KeyboardInterrupt:
        pass
    finally:
        try:
            protocol.Na__McpProtocol__RunOnToolThread(lambda: Na__LiveApp.Na__Tool__SandboxStop({}))
        except Exception:
            pass
        protocol.Na__McpProtocol__Shutdown()
    return 0


if __name__ == '__main__':
    sys.exit(main())
