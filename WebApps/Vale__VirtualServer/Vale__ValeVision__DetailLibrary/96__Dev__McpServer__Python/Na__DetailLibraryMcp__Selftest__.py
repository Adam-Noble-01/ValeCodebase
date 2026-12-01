#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - STDIO PROTOCOL & TOOL SELFTEST
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Selftest__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Spawn Na__DetailLibraryMcp__Server__Main__.py over real stdio
#              pipes and verify initialize, tools/list, vvdl_status,
#              vvdl_library_list, vvdl_library_get, and vvdl_validate
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAIN = HERE / 'Na__DetailLibraryMcp__Server__Main__.py'


def send_and_read(proc, msg: dict) -> dict:
    proc.stdin.write((json.dumps(msg) + '\n').encode('utf-8'))
    proc.stdin.flush()
    line = proc.stdout.readline().decode('utf-8')
    if not line:
        raise RuntimeError('MCP server closed stdout unexpectedly.')
    return json.loads(line)


def main() -> int:
    proc = subprocess.Popen(
        [sys.executable, '-B', str(MAIN)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )
    try:
        r_init = send_and_read(proc, {
            'jsonrpc' : '2.0',
            'id'      : 1,
            'method'  : 'initialize',
            'params'  : {'protocolVersion': '2025-06-18', 'clientInfo': {'name': 'selftest', 'version': '1.0'}}
        })
        assert r_init['result']['serverInfo']['name'] == 'valedetaillibrary', r_init

        r_list = send_and_read(proc, {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/list', 'params': {}})
        tools = [t['name'] for t in r_list['result']['tools']]
        assert len(tools) >= 28, f'Expected >=28 tools, got {len(tools)}: {tools}'
        for req_tool in ('vvdl_configure', 'vvdl_demo_save', 'vvdl_demo_list', 'vvdl_demo_status'):
            assert req_tool in tools, f'Missing tool {req_tool}'

        r_demos = send_and_read(proc, {
            'jsonrpc' : '2.0',
            'id'      : 21,
            'method'  : 'tools/call',
            'params'  : {'name': 'vvdl_demo_list', 'arguments': {'target': 'sandbox'}}
        })
        assert not r_demos['result']['isError'], r_demos

        r_status = send_and_read(proc, {
            'jsonrpc' : '2.0',
            'id'      : 3,
            'method'  : 'tools/call',
            'params'  : {'name': 'vvdl_status', 'arguments': {}}
        })
        assert not r_status['result']['isError'], r_status
        st_data = json.loads(r_status['result']['content'][0]['text'])
        assert st_data['objectLibraryItems'] >= 15, st_data

        r_get = send_and_read(proc, {
            'jsonrpc' : '2.0',
            'id'      : 4,
            'method'  : 'tools/call',
            'params'  : {'name': 'vvdl_library_get', 'arguments': {'vale_id': '21_1001'}}
        })
        assert not r_get['result']['isError'], r_get

        r_val = send_and_read(proc, {
            'jsonrpc' : '2.0',
            'id'      : 5,
            'method'  : 'tools/call',
            'params'  : {'name': 'vvdl_validate', 'arguments': {}}
        })
        val_data = json.loads(r_val['result']['content'][0]['text'])
        assert val_data['valid'] is True, val_data

        print(f'Selftest PASSED: {len(tools)} tools registered, ObjectLibrary valid ({st_data["objectLibraryItems"]} items).')
        return 0
    finally:
        proc.stdin.close()
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == '__main__':
    sys.exit(main())
