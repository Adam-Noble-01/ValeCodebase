# =============================================================================
# VALE LANTERN DESIGNER MCP - PYTHON SERVER - MAIN (ENTRY POINT)
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Server__Main__.py
# PURPOSE    : Start the Vale Lantern Designer MCP server on stdio so an agent
#              can create projects, configure roof lanterns, solve geometry,
#              export v1.3.0 SketchUp build JSON payloads, smoke-test the
#              isolated testing server, and import into SketchUp 2027 via
#              Na__ValeLantern.
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Follows Na__ValeVisionMcp__Server__Main__.py and Na__SketchUpMcp__Server__Main__.py:
#   stdio JSON-RPC 2.0, zero pip dependencies, one file per job, Node runs the
#   real shipped JavaScript geometry brain and SketchUp encoders.
#
# USAGE (the client starts it; register in ~/.claude.json as "lanterndesigner"):
#   python Na__LanternDesignerMcp__Server__Main__.py [--check]
#   python Na__LanternDesignerMcp__Server__Main__.py --call <tool_name> '<json_args>'
#
# ENVIRONMENT:
#   NA_LANTERN_MCP_LOG   1 = log every call to stderr
#
# STDIO RULES: stdout carries only protocol messages (binary, UTF-8, "\n" framed,
# never a BOM); anything printed by mistake goes to stderr instead.
#
# PC ONLY: *.py, *.cjs and 96__Dev__*/ never sync to the live server.
#
# =============================================================================

import argparse
import json
import os
import sys
import threading

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import Na__LanternDesignerMcp__Server__Core__ as Na__Core                       # noqa: E402
import Na__LanternDesignerMcp__Server__Protocol__ as Na__Protocol               # noqa: E402
import Na__LanternDesignerMcp__Tools__Projects__                                # noqa: E402,F401
import Na__LanternDesignerMcp__Tools__GeometryAndExport__                       # noqa: E402,F401
import Na__LanternDesignerMcp__Tools__Testing__ as Na__Testing                  # noqa: E402

NA_SERVER_VERSION = '1.3.0'
NA_SERVER_INFO = {
    'name': 'lanterndesigner',
    'title': 'Vale Lantern Designer MCP',
    'version': NA_SERVER_VERSION,
    'description': 'Create, configure, solve, DevCheck, export, import, reload, audit, and finish reveals for Vale roof lanterns.',
}
NA_INSTRUCTIONS = (
    'Vale Lantern Designer MCP: roof lantern configurator and SketchUp build exporter. '
    'Start with vgh_lantern_status or vgh_lantern_catalog. All lengths are mm.\n'
    'Two storage targets: "sandbox" (isolated agent copy under %LOCALAPPDATA%\\VghLantern__TestServer\\Agents) '
    'and "real" (this PC\'s Vale__Projects__MasterLibrary mirror). Writing to "real" always requires confirm_real_data: true.\n'
    'Workflow: vgh_lantern_project_create -> vgh_lantern_lantern_configure -> vgh_lantern_solve -> '
    'vgh_lantern_export_sketchup -> vgh_lantern_sketchup_import (or vgh_lantern_sketchup_reload; pass whitecard_materials: true for MaxModels) -> '
    'vgh_lantern_sketchup_finish_reveal -> vgh_lantern_sketchup_audit.\n'
    'Run vgh_lantern_devchecks (plus optional run_probe: true) to verify all regression checks in one call.\n'
    'Every geometry solve and SketchUp payload runs through the real shipped JS modules in 02__Src__AppModules/.\n'
    'Never touch ports 8020, 8030, 8031 or 8032, never print sandbox passwords, and never save SketchUp models.'
)


# -----------------------------------------------------------------------------
# REGION | Stdio Plumbing
# -----------------------------------------------------------------------------

def Na__Main__MakeWriter(binary_stdout):
    lock = threading.Lock()

    def na_write(message):
        data = (json.dumps(message, ensure_ascii=True, separators=(',', ':')) + '\n').encode('utf-8')
        with lock:
            binary_stdout.write(data)
            binary_stdout.flush()

    return na_write


def Na__Main__MakeLogger(verbose):
    def na_log(text):
        if verbose:
            sys.stderr.write('[lanterndesigner-mcp] %s\n' % text)
            sys.stderr.flush()

    return na_log

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Check and Direct CLI Call Modes
# -----------------------------------------------------------------------------

def Na__Main__Check():
    print('Vale Lantern Designer MCP %s: %d tools' % (NA_SERVER_VERSION, len(Na__Core.NA_TOOLS)))
    for name, tool in Na__Core.NA_TOOLS.items():
        print('  %-32s %s' % (name, tool['definition']['title']))
    print('App version: %s at %s' % (Na__Core.Na__App__Version(), Na__Core.NA_APP_DIR))
    folders = Na__Core.Na__Library__Folders(Na__Core.NA_LIBRARY_DIR)
    designs = sum(1 for folder in folders.values() if Na__Core.Na__Design__Path(folder).is_file())
    print('Master Library projects: %d (%d with Lantern designs)' % (len(folders), designs))
    print('Node.js: %s' % (Na__Core.Na__Node__Binary() or 'NOT FOUND'))
    print('SketchUp bridge: %s' % (Na__Core.Na__SketchUpBridge__Path() or 'NOT FOUND'))
    try:
        cat = Na__Core.Na__Node__Run({'action': 'catalog'})
        print('Node engine catalog OK: app v%s, SketchUp payload schema v%s, %d roof forms, %d finishes' % (
            cat.get('appVersion'), cat.get('sketchUpSchemaVersion'),
            len(cat.get('roofForms') or []), len(cat.get('exteriorFinishes') or []),
        ))
    except Exception as err:
        print('Node engine check FAILED: %s' % err)
        return 1
    return 0


def Na__Main__CliCall(tool_name, raw_args):
    tool = Na__Core.NA_TOOLS.get(tool_name)
    if tool is None:
        sys.stderr.write('Unknown tool: %s\nAvailable: %s\n' % (tool_name, ', '.join(sorted(Na__Core.NA_TOOLS))))
        return 2
    try:
        arguments = json.loads(raw_args) if raw_args else {}
        Na__Core.Na__Tool__CheckArguments(tool['definition'], arguments)
        result = tool['handler'](arguments)
    except Na__Core.Na__ToolError as err:
        result = Na__Core.Na__Result__Error(err.na_message, err.na_hint)
    except Exception as err:
        result = Na__Core.Na__Result__Error('Unexpected error: %s' % err)
    for item in result.get('content') or []:
        if item.get('type') == 'text':
            print(item['text'])
    return 1 if result.get('isError') else 0

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Main Loop
# -----------------------------------------------------------------------------

def na_main():
    parser = argparse.ArgumentParser(description='Vale Lantern Designer MCP server (stdio).')
    parser.add_argument('--check', action='store_true', help='Print tools and environment diagnostics, then exit.')
    parser.add_argument('--call', nargs='+', metavar=('TOOL', 'JSON_ARGS'),
                        help='Run one tool directly from the terminal (optional JSON arguments string or @file.json).')
    arguments = parser.parse_args()

    if arguments.check:
        return Na__Main__Check()

    if arguments.call:
        tool_name = arguments.call[0]
        raw_args = arguments.call[1] if len(arguments.call) > 1 else '{}'
        if raw_args.startswith('@'):
            with open(raw_args[1:], encoding='utf-8') as handle:
                raw_args = handle.read()
        return Na__Main__CliCall(tool_name, raw_args)

    binary_stdout = sys.stdout.buffer
    sys.stdout = sys.stderr                                                     # <-- Protect JSON-RPC stdout from stray prints
    logger = Na__Main__MakeLogger(os.environ.get('NA_LANTERN_MCP_LOG') == '1')
    protocol = Na__Protocol.Na__McpProtocol(
        NA_SERVER_INFO, NA_INSTRUCTIONS, Na__Main__MakeWriter(binary_stdout), logger,
    )
    Na__Core.NA_NOTIFY_TOOLS_CHANGED = protocol.Na__McpProtocol__NotifyToolsChanged

    logger('Started (%d tools). Waiting for the client on stdin.' % len(Na__Core.NA_TOOLS))
    try:
        for raw_line in sys.stdin.buffer:
            line = raw_line.decode('utf-8', errors='replace').lstrip('\ufeff').strip()
            if line:
                protocol.Na__McpProtocol__HandleLine(line)
    except KeyboardInterrupt:
        pass
    finally:
        Na__Testing.Na__Testing__ShutdownAll()
        protocol.Na__McpProtocol__Shutdown()
        logger('stdin closed; exiting.')
    return 0


if __name__ == '__main__':
    sys.exit(na_main())

# =============================================================================
# END OF FILE
# =============================================================================
