# =============================================================================
# VALEVISION 3D MCP - SELF TEST
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__Selftest__.py
# PURPOSE    : Start the server on stdio and check the protocol and every refusal
# CREATED    : 04-Nov-2026
#
# DESCRIPTION:
# - TOUCHES NO REAL DATA AND NO SERVER. Everything it asks to write is refused before any
#   write, and that refusal is what it checks. A check that a refusal is still there is the
#   point: these are what stand between a slip and the live server.
# - Reads the library, so it needs this PC's mirror. Opens no browser and no ssh, but for
#   one engine check with no connection.
#
# USAGE: python Na__ValeVisionMcp__Selftest__.py     Exit 0 when every check passes.
#
# =============================================================================

import json
import os
import subprocess
import sys

NA_MAIN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Na__ValeVisionMcp__Server__Main__.py')
NA_RESULTS = []


def Na__Check(label, passed, detail=''):
    NA_RESULTS.append(passed)
    print('%-4s %s%s' % ('ok' if passed else 'FAIL', label, ('   ' + str(detail)[:200]) if (detail and not passed) else ''))


class Na__Client:
    def __init__(self):
        environment = dict(os.environ, PYTHONUTF8='1')
        self.process = subprocess.Popen([sys.executable, '-B', NA_MAIN], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=environment)
        self.next_id = 0
        self.notifications = []

    def request(self, method, params=None):
        self.next_id += 1
        self.process.stdin.write((json.dumps({'jsonrpc': '2.0', 'id': self.next_id, 'method': method, 'params': params or {}}) + '\n').encode('utf-8'))
        self.process.stdin.flush()
        while True:
            message = json.loads(self.process.stdout.readline())
            if message.get('id') == self.next_id:
                return message
            if message.get('method'):
                self.notifications.append(message['method'])

    def tool(self, name, arguments=None):
        return self.request('tools/call', {'name': name, 'arguments': arguments or {}})

    def close(self):
        self.process.stdin.close()
        self.process.wait(timeout=30)


def Na__Refused(answer):
    result = answer.get('result') or {}
    return result.get('isError') is True, (result.get('content') or [{}])[0].get('text', '')


def na_main():
    client = Na__Client()

    # THE PROTOCOL
    answer = client.request('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'selftest', 'version': '1'}})['result']
    Na__Check('initialize answers the version asked', answer['protocolVersion'] == '2025-06-18')
    Na__Check('initialize names the server', answer['serverInfo']['name'] == 'valevision3d')
    Na__Check('initialize carries instructions', 'vv3d_status' in answer['instructions'])
    Na__Check('an unknown version gets the newest legacy one',
              client.request('initialize', {'protocolVersion': '1999-01-01'})['result']['protocolVersion'] == '2025-11-25')
    Na__Check('ping', client.request('ping').get('result') == {})
    Na__Check('an unknown method is -32601', client.request('no/such')['error']['code'] == -32601)
    Na__Check('server/discover', '2026-07-28' in client.request('server/discover')['result']['supportedVersions'])
    modern = client.request('tools/list', {'_meta': {'io.modelcontextprotocol/protocolVersion': '2026-07-28'}})['result']
    Na__Check('a modern request is marked complete', modern.get('resultType') == 'complete')
    Na__Check('an unsupported modern version is -32022',
              client.request('tools/list', {'_meta': {'io.modelcontextprotocol/protocolVersion': '1999-01-01'}})['error']['code'] == -32022)

    tools = client.request('tools/list')['result']['tools']
    names = {tool['name'] for tool in tools}
    Na__Check('every tool is named vv3d_', all(name.startswith('vv3d_') for name in names), names)
    Na__Check('every tool says what it does', all(len(tool['description']) > 20 for tool in tools))
    Na__Check('every required argument is in its schema',
              all(set(tool['inputSchema']['required']) <= set(tool['inputSchema']['properties']) for tool in tools))
    Na__Check('an unknown tool is -32602', client.tool('vv3d_nothing')['error']['code'] == -32602)

    # READING
    listed = json.loads(client.tool('vv3d_project_list', {'limit': 3})['result']['content'][0]['text'])
    Na__Check('the library lists projects', listed['count'] > 0)
    assets = json.loads(client.tool('vv3d_vegetation_library')['result']['content'][0]['text'])['assets']
    Na__Check('the plant library lists assets with sizes', len(assets) > 0 and all(row['measuresMm']['height'] for row in assets))
    furnishings = json.loads(client.tool('vv3d_furnishings_library', {'sources': True})['result']['content'][0]['text'])
    Na__Check('the furnishings library lists assets with sizes and versions',
              len(furnishings['assets']) > 0 and all(min(row['sizeMm']) > 0 and row['versions'] for row in furnishings['assets']), len(furnishings['assets']))
    Na__Check('the furnishings library has its twelve categories', len(furnishings['categories']) == 12, len(furnishings['categories']))
    Na__Check('the core library sources are listed, ported ones marked',
              len(furnishings['sources']) > 100 and any(row['ported'] for row in furnishings['sources']), len(furnishings['sources']))
    refused, text = Na__Refused(client.tool('vv3d_furnishings_import_skp', {}))
    Na__Check('a port naming nothing is refused', refused and 'codes' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_furnishings_import_skp', {'codes': ['17_8001']}))
    Na__Check('a port of a service (Electrical) is refused before SketchUp', refused and 'left out' in text, text)

    # THE REFUSALS
    refused, _text = Na__Refused(client.tool('vv3d_project_list', {'nonsense': 1}))
    Na__Check('an unknown argument is refused', refused)
    refused, _text = Na__Refused(client.tool('vv3d_project_get', {}))
    Na__Check('a missing argument is refused', refused)
    refused, text = Na__Refused(client.tool('vv3d_project_get', {'project': '../../etc'}))
    Na__Check('a path is not a project', refused and 'not a project id' in text, text)
    refused, _text = Na__Refused(client.tool('vv3d_project_get', {'project': 'NoSuchProject__Anywhere'}))
    Na__Check('an unknown project is refused', refused)
    for port in (8020, 8030, 8031, 8032):
        refused, text = Na__Refused(client.tool('vv3d_sandbox_start', {'port': port}))
        Na__Check('port %d is refused' % port, refused and 'Agents run only their own copy' in text, text)
    project = listed['projects'][0]['id']
    refused, text = Na__Refused(client.tool('vv3d_vegetation_edit', {'project': project, 'target': 'real', 'transparency_percent': 1}))
    Na__Check('a real edit without confirm_real_data is refused', refused and 'confirm_real_data' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_furnishings_edit', {'project': project, 'target': 'real', 'remove': ['F9999']}))
    Na__Check('a real furnishings edit without confirm_real_data is refused', refused and 'confirm_real_data' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_furnishings_edit', {'project': project, 'target': 'real', 'dry_run': True}))
    Na__Check('a furnishings edit with nothing to change is refused', refused and 'Nothing to change' in text, text)
    furn_dry = json.loads(client.tool('vv3d_furnishings_edit', {
        'project': project, 'target': 'real', 'dry_run': True,
        'add': [{'asset_id': furnishings['assets'][0]['id'], 'centre_mm': [0, 0, 0], 'hidden': True}]}
    )['result']['content'][0]['text'])
    Na__Check('a dry run furnishings edit records hidden true on a frozen piece and writes nothing',
              furn_dry['written'] is None and len(furn_dry['items']) >= 1 and furn_dry['items'][-1].get('hidden') is True, furn_dry['items'][-1:])
    refused, text = Na__Refused(client.tool('vv3d_annotations_edit', {'project': project, 'target': 'real', 'remove': ['V9999']}))   # <-- Annotations: MCP 1.3.3
    Na__Check('a real annotations edit without confirm_real_data is refused', refused and 'confirm_real_data' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_annotations_edit', {'project': project, 'target': 'real', 'dry_run': True}))
    Na__Check('an annotations edit with nothing to change is refused', refused and 'Nothing to change' in text, text)
    nib = {'corner_mm': [0, 0, 0], 'size_mm': [300, 2400, 300], 'preset': 'Red Dotted', 'name': 'Selftest nib'}
    tried = json.loads(client.tool('vv3d_annotations_edit', {'project': project, 'target': 'real', 'dry_run': True, 'add_volumes': [nib],
                                                             'add_notes': [{'kind': 'StructuralNote', 'text': 'Selftest', 'anchor_mm': [0, 2400, 0]}]})['result']['content'][0]['text'])
    made = [row for row in tried['volumes'] if row['uid'] in tried['made']]
    Na__Check('a dry run annotations edit draws a red dotted 300 mm nib on the grid and writes nothing',
              tried['written'] is None and len(made) == 1 and made[0]['sizeMm'] == [300, 2400, 300] and made[0]['onGrid']
              and made[0]['style']['Annotations__Style__EdgeLine'] == 'Dotted' and made[0]['style']['Annotations__Style__EdgeColour'] == '#d9281c', made)
    refused, text = Na__Refused(client.tool('vv3d_annotations_edit', {'project': project, 'target': 'real', 'dry_run': True, 'add_volumes': [dict(nib, size_mm=[300, 2, 300])]}))
    Na__Check('a volume thinner than the least size is refused', refused and 'thinner' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_promote_to_real', {'project': project}))
    Na__Check('a promote without confirm_real_data is refused', refused and 'confirm_real_data' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_scenes_edit', {'project': project, 'target': 'real', 'groups': [{'name': 'Selftest'}]}))   # <-- Scenes: MCP 1.3.0
    Na__Check('a real scenes edit without confirm_real_data is refused', refused and 'confirm_real_data' in text, text)
    scene_project, first_scene = None, None
    all_projects = json.loads(client.tool('vv3d_project_list', {'limit': 50})['result']['content'][0]['text'])['projects']
    for candidate in all_projects:
        probe = client.tool('vv3d_scenes_get', {'project': candidate['id'], 'target': 'real'})
        if probe['result'].get('isError'):
            continue
        scenes_read = json.loads(probe['result']['content'][0]['text'])
        found_scene = next((row for group in scenes_read.get('groups') or [] for row in group.get('scenes') or []), None)
        if found_scene is not None:
            scene_project, first_scene = candidate['id'], found_scene
            break
    Na__Check('vv3d_scenes_get reports navigation_mode and manual_doors_only',
              first_scene is not None and first_scene.get('navigation_mode') in ('orbit', 'fly', 'walk') and isinstance(first_scene.get('manual_doors_only'), bool), first_scene)
    if scene_project and first_scene is not None:
        dry_opt = json.loads(client.tool('vv3d_scenes_edit', {
            'project': scene_project, 'target': 'real', 'dry_run': True,
            'scene_options': [{'scene': first_scene['id'], 'navigation_mode': 'fly', 'manual_doors_only': True}]}
        )['result']['content'][0]['text'])
        dry_row = next((row for group in dry_opt.get('groups') or [] for row in group.get('scenes') or [] if row['id'] == first_scene['id']), None)
        Na__Check('vv3d_scenes_edit dry_run applies fly mode and manual_doors_only',
                  dry_opt.get('dryRun') is True and dry_row is not None and dry_row.get('navigation_mode') == 'fly' and dry_row.get('manual_doors_only') is True, dry_row)
        dry_reset = json.loads(client.tool('vv3d_scenes_edit', {
            'project': scene_project, 'target': 'real', 'dry_run': True,
            'scene_options': [{'scene': first_scene['id'], 'navigation_mode': 'orbit', 'manual_doors_only': False}]}
        )['result']['content'][0]['text'])
        reset_row = next((row for group in dry_reset.get('groups') or [] for row in group.get('scenes') or [] if row['id'] == first_scene['id']), None)
        Na__Check('vv3d_scenes_edit dry_run resets orbit and manual_doors_only false',
                  reset_row is not None and reset_row.get('navigation_mode') == 'orbit' and reset_row.get('manual_doors_only') is False, reset_row)
        refused, text = Na__Refused(client.tool('vv3d_scenes_edit', {'project': scene_project, 'target': 'real', 'dry_run': True, 'scene_options': [{'scene': first_scene['id']}]}))
        Na__Check('scene_options with no option is refused', refused and 'at least one' in text, text)
        refused, text = Na__Refused(client.tool('vv3d_scenes_edit', {'project': scene_project, 'target': 'real', 'dry_run': True, 'scene_options': [{'navigation_mode': 'fly'}]}))
        Na__Check('scene_options with no scene is refused', refused and 'scene or scenes' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_scene_thumbnails', {'project': project, 'scenes': ['x']}))
    Na__Check('scene cards with no page are refused', refused and 'vv3d_open' in text, text)
    for name, arguments in (('vv3d_screenshot', {}), ('vv3d_view', {}), ('vv3d_eval', {'expression': '1'}), ('vv3d_probe_surface', {'spots_xz_mm': [[0, 0]]})):
        refused, text = Na__Refused(client.tool(name, arguments))
        Na__Check('%s with no page is refused' % name, refused and 'vv3d_open' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_open', {'project': project}))
    Na__Check('opening with no testing server is refused', refused and 'vv3d_sandbox_start' in text, text)

    # TESTING AS A PERSON WOULD
    for name, arguments in (('vv3d_mouse', {'action': 'move', 'x': 1, 'y': 1}), ('vv3d_touch', {'action': 'tap', 'x': 1, 'y': 1}),   # <-- vv3d_touch: MCP 1.2.5
                            ('vv3d_key', {'key': 'Escape'}), ('vv3d_click', {'selector': 'body'}),
                            ('vv3d_ui_read', {}), ('vv3d_world_to_screen', {'at_mm': [0, 0, 0]}), ('vv3d_run_module', {'file': NA_MAIN})):
        refused, text = Na__Refused(client.tool(name, arguments))
        Na__Check('%s with no page is refused' % name, refused and 'vv3d_open' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_level_walk', {'project': project}))
    Na__Check('a level walk with no testing server is refused', refused and 'vv3d_sandbox_start' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_api_call', {'method': 'GET', 'path': 'projects'}))
    Na__Check('an API call with no testing server is refused', refused and 'vv3d_sandbox_start' in text, text)

    # THE DRAWING SET (MCP 1.2.2): every tool needs an open sandbox page, and the bad specs are refused before the page is asked
    for name, arguments in (('vv3d_drawings', {}), ('vv3d_layout_mode', {'enabled': True}), ('vv3d_sheet_show', {}),
                            ('vv3d_sheet_create', {'name': 'Selftest'}), ('vv3d_viewport_add', {'sheet': 'Sheet_001', 'scene': 'su_scene_1'}),
                            ('vv3d_sheet_markup', {'sheet': 'Sheet_001', 'items': [{'kind': 'text', 'at': [10, 10], 'text': 'Selftest'}]}),
                            ('vv3d_plan_create', {'plans': [{'name': 'Selftest Plan'}]}), ('vv3d_elevation_create', {'elevations': [{'azimuth_deg': 180}]}),
                            ('vv3d_sheet_edit', {'sheet': 'Sheet_001', 'fields': {'Status': 'FOR APPROVAL'}}),          # <-- MCP 1.2.3
                            ('vv3d_cut_fills', {'sheet': 'Sheet_001', 'viewport': 'Viewport_003'}),
                            ('vv3d_elevation_edit', {'elevation': 'Elevation_001', 'ground_cut': True, 'plane': 'front_of_building'}),
                            ('vv3d_elevation_finish', {'sheet': 'Sheet_001', 'viewport': 'Viewport_001', 'dry_run': True})):   # <-- MCP 1.2.4
        refused, text = Na__Refused(client.tool(name, arguments))
        Na__Check('%s with no page is refused' % name, refused and 'vv3d_open' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_viewport_add', {'sheet': 'Sheet_001'}))
    Na__Check('a viewport that shows nothing is refused', refused and 'Say what the viewport shows' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_sheet_markup', {'sheet': 'Sheet_001', 'items': [{'kind': 'sticker'}]}))
    Na__Check('a markup item of no known kind is refused', refused and 'kind is' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_create', {'elevations': [{'name': 'Unaimed'}]}))
    Na__Check('an elevation with no azimuth is refused', refused and 'azimuth_deg' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_sheet_edit', {'sheet': 'Sheet_001'}))
    Na__Check('a sheet edit with nothing to change is refused', refused and 'Nothing to change' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_edit', {'elevation': 'Elevation_001'}))
    Na__Check('an elevation edit with nothing to change is refused', refused and 'Nothing to change' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_edit', {'elevation': 'Elevation_001', 'plane': 'behind_it'}))
    Na__Check('an elevation plane that is neither in front nor a point is refused', refused and 'front_of_building' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_finish', {'sheet': 'Sheet_001', 'viewport': 'Viewport_001', 'fades': 'middle'}))
    Na__Check('an elevation finish with no known fades is refused', refused and 'fades is auto' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_finish', {'sheet': 'Sheet_001', 'viewport': 'Viewport_001', 'fade_width_mm': 400}))
    Na__Check('a fade wider than 120 mm is refused', refused and 'fade_width_mm' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_elevation_finish', {'sheet': 'Sheet_001', 'viewport': 'Viewport_001', 'darkness': 255}))
    Na__Check('an ink darkness that reads white as ink is refused', refused and 'darkness' in text, text)

    # WHO PLACED WHAT
    refused, text = Na__Refused(client.tool('vv3d_scene_changes', {'project': project, 'system': 'Entourage', 'target': 'real', 'action': 'approve'}))
    Na__Check('approving on real data is refused', refused and 'person' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_scene_changes', {'project': project, 'system': 'Entourage', 'target': 'real', 'action': 'revert'}))
    Na__Check('putting back on real data is refused', refused and 'person' in text, text)
    read = client.tool('vv3d_scene_changes', {'project': project, 'target': 'real'})
    Na__Check('who placed what can be read', not read['result']['isError'] and 'Entourage' in read['result']['content'][0]['text'], read)

    # THE WORKSHOP
    readme = os.path.join(os.path.dirname(NA_MAIN), 'README__ValeVisionMcp__.md')
    before = open(readme, 'rb').read()
    refused, text = Na__Refused(client.tool('vv3d_patch_file', {'file': readme, 'edits': [{'old': 'no such words anywhere in this file', 'new': 'x'}]}))
    Na__Check('a missing anchor is refused, and says nothing was written', refused and 'Nothing was written' in text, text)
    answer = client.tool('vv3d_patch_file', {'file': readme, 'edits': [{'old': '# 96__Dev__McpServer__Python', 'new': '# 96__Dev__McpServer__Python'}], 'dry_run': True})
    Na__Check('a dry run says what it would do', not answer['result']['isError'] and 'wouldWrite' in answer['result']['content'][0]['text'], answer)
    Na__Check('neither touched the file', open(readme, 'rb').read() == before)
    library = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(NA_MAIN))), 'Vale__Projects__MasterLibrary', 'x.json')
    refused, text = Na__Refused(client.tool('vv3d_patch_file', {'file': library, 'edits': [{'old': 'a', 'new': 'b'}]}))
    Na__Check('the project library is refused', refused and 'client or account data' in text, text)
    refused, text = Na__Refused(client.tool('vv3d_patch_file', {'file': os.path.abspath(os.sep + 'Windows' + os.sep + 'win.ini'), 'edits': [{'old': 'a', 'new': 'b'}]}))
    Na__Check('a file outside the app is refused', refused and 'Only the app' in text, text)
    found = json.loads(client.tool('vv3d_consumers', {'name': 'Entourage__SceneData__Figures'})['result']['content'][0]['text'])
    Na__Check('consumers finds a key in the app and the API', found['areas']['app'] and found['areas']['api'], found['files'])
    answer = json.loads(client.tool('vv3d_reload_tools')['result']['content'][0]['text'])
    Na__Check('reload reads the tools again', answer['tools'] == len(names) and answer['clientTold'] is True, answer)
    Na__Check('and tells the client', 'notifications/tools/list_changed' in client.notifications, client.notifications)
    Na__Check('the list still answers after a reload', len(client.request('tools/list')['result']['tools']) == len(names))
    Na__Check('initialize says the list can change', client.request('initialize', {'protocolVersion': '2025-06-18'})['result']['capabilities']['tools']['listChanged'] is True)
    client.close()

    failed = NA_RESULTS.count(False)
    print('\n%d checks, %d failed.' % (len(NA_RESULTS), failed))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(na_main())

# =============================================================================
# END OF FILE
# =============================================================================
