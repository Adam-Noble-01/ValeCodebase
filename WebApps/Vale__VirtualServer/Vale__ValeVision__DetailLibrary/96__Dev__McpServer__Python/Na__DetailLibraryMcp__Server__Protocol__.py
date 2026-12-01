#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY MCP - PYTHON SERVER - STDIO PROTOCOL
# =============================================================================
#
# FILE       : Na__DetailLibraryMcp__Server__Protocol__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : JSON-RPC 2.0 Model Context Protocol over stdio (single worker
#              thread for Playwright thread safety, supporting legacy and modern
#              protocol versions)
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import concurrent.futures
import json
import time

import Na__DetailLibraryMcp__Server__Core__ as Na__Core

NA_LEGACY_VERSIONS  = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
NA_MODERN_VERSIONS  = ['2026-07-28']
NA_META_VERSION_KEY = 'io.modelcontextprotocol/protocolVersion'
NA_SERVER_INFO_KEY  = 'io.modelcontextprotocol/serverInfo'
NA_LIST_TTL_MS      = 300000


class Na__RpcError(Exception):
    def __init__(self, code: int, message: str, data=None):
        super().__init__(message)
        self.na_code = code
        self.na_message = message
        self.na_data = data


class Na__McpProtocol:
    def __init__(self, server_info: dict, instructions: str, writer, logger):
        self.na_server_info = server_info
        self.na_instructions = instructions
        self.na_write = writer
        self.na_log = logger
        self.na_executor = concurrent.futures.ThreadPoolExecutor(max_workers=1, thread_name_prefix='vvdl-tool')
        self.na_cancelled: set[str] = set()

    def Na__McpProtocol__HandleLine(self, line: str) -> None:
        try:
            message = json.loads(line)
        except ValueError:
            self.na_write({'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Parse error'}})
            return
        if isinstance(message, list):
            responses = [r for r in (self.na_handle_message(m) for m in message) if r is not None]
            if responses:
                self.na_write(responses)
            return
        resp = self.na_handle_message(message)
        if resp is not None:
            self.na_write(resp)

    def Na__McpProtocol__RunOnToolThread(self, work):
        return self.na_executor.submit(work).result(timeout=30)

    def Na__McpProtocol__NotifyToolsChanged(self) -> None:
        self.na_write({'jsonrpc': '2.0', 'method': 'notifications/tools/list_changed'})

    def Na__McpProtocol__Shutdown(self) -> None:
        self.na_executor.shutdown(wait=False, cancel_futures=True)

    def na_handle_message(self, message):
        if not isinstance(message, dict) or message.get('jsonrpc') != '2.0':
            return self.na_error(message.get('id') if isinstance(message, dict) else None, -32600, 'Invalid Request')
        method = message.get('method')
        if method is None:
            return None
        has_id = 'id' in message
        request_id = message.get('id')
        params = message.get('params') if isinstance(message.get('params'), dict) else {}

        try:
            modern = self.na_era(params)
            if method == 'tools/call' and has_id:
                self.na_executor.submit(self.na_run_tool_call, request_id, params, modern)
                return None
            result = self.na_dispatch(method, params)
        except Na__RpcError as err:
            return self.na_error(request_id, err.na_code, err.na_message, err.na_data) if has_id else None
        except Exception as err:
            self.na_log(f'Unhandled error in {method}: {err!r}')
            return self.na_error(request_id, -32603, f'Internal error: {err}') if has_id else None

        if not has_id:
            return None
        return {'jsonrpc': '2.0', 'id': request_id, 'result': self.na_decorate(method, result, modern)}

    def na_era(self, params: dict) -> bool:
        meta = params.get('_meta') if isinstance(params.get('_meta'), dict) else {}
        version = meta.get(NA_META_VERSION_KEY)
        if version is None or version in NA_LEGACY_VERSIONS:
            return False
        if version in NA_MODERN_VERSIONS:
            return True
        raise Na__RpcError(-32022, 'Unsupported protocol version',
                           {'supported': NA_MODERN_VERSIONS + NA_LEGACY_VERSIONS, 'requested': version})

    def na_dispatch(self, method: str, params: dict):
        if method == 'initialize':
            requested = params.get('protocolVersion')
            version = requested if requested in NA_LEGACY_VERSIONS else NA_LEGACY_VERSIONS[0]
            return {
                'protocolVersion' : version,
                'capabilities'    : {'tools': {'listChanged': True}},
                'serverInfo'      : self.na_server_info,
                'instructions'    : self.na_instructions
            }
        if method == 'server/discover':
            return {
                'supportedVersions' : NA_MODERN_VERSIONS,
                'capabilities'      : {'tools': {}},
                'instructions'      : self.na_instructions
            }
        if method in ('ping', 'logging/setLevel'):
            return {}
        if method == 'tools/list':
            return {'tools': [t['definition'] for t in Na__Core.NA_TOOLS.values()]}
        if method == 'resources/list':
            return {'resources': []}
        if method == 'resources/templates/list':
            return {'resourceTemplates': []}
        if method == 'prompts/list':
            return {'prompts': []}
        if method == 'notifications/cancelled':
            self.na_cancelled.add(str(params.get('requestId')))
            return None
        if method.startswith('notifications/'):
            return None
        raise Na__RpcError(-32601, 'Method not found')

    def na_decorate(self, method: str, result, modern: bool):
        if not modern or not isinstance(result, dict):
            return result
        out = dict(result)
        out['resultType'] = 'complete'
        meta = dict(out.get('_meta') or {})
        meta[NA_SERVER_INFO_KEY] = self.na_server_info
        out['_meta'] = meta
        if method in ('server/discover', 'tools/list'):
            out.update({'ttlMs': NA_LIST_TTL_MS, 'cacheScope': 'public'})
        return out

    def na_run_tool_call(self, request_id, params: dict, modern: bool) -> None:
        started = time.time()
        name = params.get('name', '')
        tool = Na__Core.NA_TOOLS.get(name)
        if tool is None:
            self.na_write(self.na_error(request_id, -32602, f'Unknown tool: {name}', {'available': sorted(Na__Core.NA_TOOLS)}))
            return
        arguments = params.get('arguments') or {}
        try:
            Na__Core.Na__Tool__CheckArguments(tool['definition'], arguments)
            result = tool['handler'](arguments)
        except Na__Core.Na__ToolError as err:
            result = Na__Core.Na__Result__Error(err.na_message, err.na_hint)
        except Exception as err:
            self.na_log(f'Tool {name} failed: {err!r}')
            result = Na__Core.Na__Result__Error(f'{name} failed: {err}')
        if str(request_id) in self.na_cancelled:
            self.na_cancelled.discard(str(request_id))
            return
        self.na_log(f'{name} completed in {(time.time() - started) * 1000.0:.0f} ms')
        self.na_write({'jsonrpc': '2.0', 'id': request_id, 'result': self.na_decorate('tools/call', result, modern)})

    def na_error(self, request_id, code: int, message: str, data=None) -> dict:
        err = {'code': code, 'message': message}
        if data is not None:
            err['data'] = data
        return {'jsonrpc': '2.0', 'id': request_id, 'error': err}
