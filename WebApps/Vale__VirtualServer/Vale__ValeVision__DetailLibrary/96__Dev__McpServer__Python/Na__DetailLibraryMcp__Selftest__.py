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
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 02-Dec-2026 - Interactive annotations
# - tools/list must hold the five vvdl_annotation_* tools; an annotation
#   round trip (add, insert at a number, edit with reorder, delete, the three
#   refusals) runs on a temporary copy of 21_1001 and must end byte-identical
#   to the record it started from; the Node tests of the annotation model
#   run when node is on PATH.
#
# =============================================================================

from __future__ import annotations

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAIN = HERE / 'Na__DetailLibraryMcp__Server__Main__.py'


def _load_mod(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod  = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def run_regression_checks() -> None:
    """Verify fixes for SketchUp TCP bridge protocol, assembly hydration, and Windows MAX_PATH."""
    sys.path.insert(0, str(HERE))
    core = _load_mod('vvdl_selftest_core', HERE / 'Na__DetailLibraryMcp__Server__Core__.py')

    # 1. SketchUp bridge protocol check: must use 'command': 'ruby_eval' (never 'tool')
    req = core.Na__SketchUp__BuildRubyRequest('tok-123', '1 + 1', transaction=False)
    assert req.get('command') == 'ruby_eval', req
    assert 'tool' not in req, req
    assert req['params'] == {'code': '1 + 1', 'transaction': False}, req

    # 2. Windows MAX_PATH (>285 chars) across Api Core, BuildUtil, and TestServer static serving
    api_core   = _load_mod('vvdl_selftest_api_core', core.NA_API_CORE_FILE)
    build_util = _load_mod('vvdl_selftest_build_util', core.NA_BUILD_UTIL_FILE)
    test_srv   = _load_mod('vvdl_selftest_test_srv', core.NA_TEST_SERVER_FILE)

    tmp_base = Path(tempfile.mkdtemp(prefix='vvdl_selftest_lp_'))
    try:
        deep_vale_root = (
            tmp_base
            / 'DetailLibrary__TestServer__VeryDeepSandboxRoot'
            / 'Agents__port_8049__LongNestedCopy'
            / 'Sandbox'
        )
        deep_lib = deep_vale_root / 'Vale__ValeVision__DetailLibrary' / '10__ObjectLibrary__ValeStandards'
        long_slug = 'Context__LowWallPackersAndFloorMassWithVeryLongComponentSlug'
        cmp_dir = deep_lib / '02__Components' / '20_1000__WindowComponents' / f'20_1099__{long_slug}'
        cmp_json = cmp_dir / f'20_1099__{long_slug}__ComponentData__.json'
        cmp_skp  = cmp_dir / 'ServerData__SourceCadFiles' / f'20_1099__{long_slug}__.skp'
        assert len(str(cmp_json)) > 285, f'Expected >285-char test path, got {len(str(cmp_json))}'

        api_core.write_json_atomic(cmp_json, {
            'DetailAsset__Record__Identity': {
                'Identity__ValeId'     : '20_1099',
                'Identity__Tier'       : 'component',
                'Identity__Name'       : 'Long Path Test Component',
                'Identity__Shelf'      : 'Openings',
                'Identity__Collection' : 'Doors and Windows',
                'Identity__Status'     : 'Draft'
            },
            'DetailAsset__Record__Specification': {
                'Spec__Summary'     : 'Long-path smoke test',
                'Spec__ResourceIds' : [],
                'Spec__WidthMm'     : 100.0,
                'Spec__DepthMm'     : 50.0,
                'Spec__HeightMm'    : 20.0
            }
        }, house_style=True)
        api_core.write_bytes_atomic(cmp_skp, b'SKP_LONG_PATH_STUB')

        asm_dir  = deep_lib / '04__Assemblies' / '21_1000__WindowArrangements' / '21_1099__LongPathTestAssembly'
        asm_json = asm_dir / '21_1099__LongPathTestAssembly__AssemblyData__.json'
        api_core.write_json_atomic(asm_json, {
            'DetailAssembly__Record__Identity': {
                'Identity__ValeId'      : '21_1099',
                'Identity__Tier'        : 'assembly',
                'Identity__Name'        : 'Long Path Test Assembly',
                'Identity__Shelf'       : 'Openings',
                'Identity__Collection'  : 'Doors and Windows',
                'Identity__Departments' : ['Technical'],
                'Identity__Status'      : 'Draft'
            },
            'DetailAssembly__Record__Nodes': [
                {'Node__Id': 'N1', 'Node__RefValeId': '20_1099', 'Node__Quantity': 1}
            ],
            'DetailAssembly__Record__Kinematics': {
                'Kinematics__ExplodeEnabled' : True,
                'Kinematics__Joints'         : []
            }
        }, house_style=True)

        read_back = api_core.read_json_file(cmp_json)
        assert read_back and read_back['DetailAsset__Record__Identity']['Identity__ValeId'] == '20_1099'

        idx = build_util.build_master_index(deep_lib)
        by_id = {it['Item__ValeId']: it for it in idx['ObjectLibrary__MasterIndex__Items']}
        assert '20_1099' in by_id and by_id['20_1099']['Item__HasSkpSource'] is True, by_id
        assert '21_1099' in by_id and by_id['21_1099']['Item__UniqueRefs'] == ['20_1099'], by_id

        ok_val, errs = build_util.validate_object_library(deep_lib)
        assert ok_val and not errs, errs

        # 3. Verify TestServer static serving handles >285-char sandbox paths and 404-shields ServerData
        import threading
        import time
        from werkzeug.test import Client
        dev_mod = test_srv.Na__TestServer__LoadModule('vvdl_selftest_dev', test_srv.NA__TESTSERVER__DEV_SERVER)
        cfg     = test_srv.Na__TestServer__LoadConfig()
        class _StubInner:
            apps = []
            def __call__(self, env, sr):
                sr('404 Not Found', [('Content-Type', 'text/plain')])
                return [b'Not Found']

        app     = object.__new__(test_srv.Na__TestServer__App)
        app.route         = '/detail-library/'
        app.sandbox       = {'Root': str(deep_vale_root), 'Accounts': [], 'Password': 'x', 'Details': ['21_1099']}
        app.dev           = dev_mod
        app.inner         = _StubInner()
        app.deploy        = None
        app.expected      = set()
        app.keep          = 50
        app.lock          = threading.Lock()
        app.lib_sync_lock = threading.Lock()
        app.last_lib_chk  = time.monotonic() + 3600.0
        app.lists         = {'NotDeployed': {}, 'Missing': {}, 'ServerErrors': {}}
        client  = Client(app)
        rel_cmp = cmp_json.relative_to(deep_lib).as_posix()
        rel_skp = cmp_skp.relative_to(deep_lib).as_posix()
        r_ok = client.get(f'/detail-library/10__ObjectLibrary__ValeStandards/{rel_cmp}')
        assert r_ok.status_code == 200 and '20_1099' in r_ok.get_data(as_text=True), r_ok.status_code
        r_ok.close()
        r_deny = client.get(f'/detail-library/10__ObjectLibrary__ValeStandards/{rel_skp}')
        assert r_deny.status_code == 404, r_deny.status_code
        r_deny.close()

        # 4. Verify Flask API bundle hydration recovers child parts even if MasterIndex UniqueRefs is stale,
        #    and handles >285-char paths for both component records and sourceFiles badges
        prev_vale_root = os.environ.get('VALE_ROOT')
        prev_vale_dev  = os.environ.get('VALE_DEV')
        try:
            os.environ['VALE_ROOT'] = str(deep_vale_root)
            os.environ['VALE_DEV']  = '1'
            sb_creds = test_srv.Na__Sandbox__WriteRegister(cfg, deep_vale_root)
            # Corrupt 21_1099 Item__UniqueRefs on disk to simulate a stale index entry
            idx_file = deep_lib / 'ObjectLibrary__MasterIndex__.json'
            stale_idx = api_core.read_json_file(idx_file)
            for it in stale_idx['ObjectLibrary__MasterIndex__Items']:
                if it['Item__ValeId'] == '21_1099':
                    it['Item__UniqueRefs'] = []
            api_core.write_json_atomic(idx_file, stale_idx, house_style=True)

            api_dir = core.NA_API_CORE_FILE.parent
            for p in (api_dir, api_dir.parent / 'Api__Shared'):
                if str(p) not in sys.path:
                    sys.path.insert(0, str(p))
            wsgi_mod = _load_mod('vvdl_selftest_wsgi', api_dir / 'wsgi.py')
            fclient  = wsgi_mod.create_app().test_client()
            admin_email = sb_creds['Accounts'][0]['Email']
            r_login = fclient.post('/api/accounts/login', json={'email': admin_email, 'password': sb_creds['Password']})
            assert r_login.status_code == 200, r_login.get_data(as_text=True)

            r_asm = fclient.get('/api/library/bundle/21_1099')
            assert r_asm.status_code == 200, r_asm.get_data(as_text=True)
            asm_bundle = r_asm.get_json()
            assert '20_1099' in (asm_bundle.get('assets') or {}), asm_bundle

            r_cmp = fclient.get('/api/library/bundle/20_1099')
            assert r_cmp.status_code == 200, r_cmp.get_data(as_text=True)
            cmp_bundle = r_cmp.get_json()
            assert any(sf['ext'] == 'skp' for sf in (cmp_bundle.get('sourceFiles') or [])), cmp_bundle

            r_dl = fclient.get(f'/api/library/20_1099/source-download/{cmp_skp.name}')
            assert r_dl.status_code == 200 and r_dl.get_data() == b'SKP_LONG_PATH_STUB', r_dl.status_code
            r_dl.close()

            # 5. Catalogue Immutability Guard: reject synthetic CFG-* nodes / __CFG asset refs on standard saves,
            #    and preserve canonical Nodes untouched during browser authoring saves (allowGraphWrite=False)
            r_bad_cfg = fclient.post('/api/library/item/21_1099', json={
                'record': {
                    'DetailAssembly__Record__Identity': {'Identity__ValeId': '21_1099', 'Identity__Status': 'Approved Standard'},
                    'DetailAssembly__Record__Nodes'   : [{'Node__Uid': 'CFG-SPINE-01', 'Node__RefValeId': '20_1099__CFG', 'Node__Quantity': 1}]
                }
            })
            assert r_bad_cfg.status_code == 400, r_bad_cfg.get_data(as_text=True)

            r_safe_status = fclient.post('/api/library/item/21_1099', json={
                'allowGraphWrite' : False,
                'record'          : {
                    'DetailAssembly__Record__Identity' : {'Identity__ValeId': '21_1099', 'Identity__Status': 'Approved Standard'},
                    'DetailAssembly__Record__Nodes'    : []
                }
            })
            assert r_safe_status.status_code == 200, r_safe_status.get_data(as_text=True)
            saved_asm = api_core.read_json_file(asm_json)
            assert len(saved_asm['DetailAssembly__Record__Nodes']) == 1, saved_asm
            assert saved_asm['DetailAssembly__Record__Identity']['Identity__Status'] == 'Approved Standard', saved_asm
        finally:
            if prev_vale_root is None:
                os.environ.pop('VALE_ROOT', None)
            else:
                os.environ['VALE_ROOT'] = prev_vale_root
            if prev_vale_dev is None:
                os.environ.pop('VALE_DEV', None)
            else:
                os.environ['VALE_DEV'] = prev_vale_dev
    finally:
        shutil.rmtree(test_srv.Na__Sandbox__FsPath(tmp_base), ignore_errors=True)


def run_annotation_checks() -> str:
    """Annotation data tools on a temporary copy of 21_1001 (never sandbox or real), then the model's Node tests."""
    sys.path.insert(0, str(HERE))
    import Na__DetailLibraryMcp__Server__Core__ as core_mod                 # noqa: E402
    import Na__DetailLibraryMcp__Tools__LibraryAndSu__ as lib_mod           # noqa: E402
    import Na__DetailLibraryMcp__Tools__Annotations__ as anno_mod           # noqa: E402

    src_root = core_mod.NA_OBJ_LIB_DIR
    idx      = json.loads((src_root / 'ObjectLibrary__MasterIndex__.json').read_text(encoding='utf-8'))
    item     = next(it for it in idx['ObjectLibrary__MasterIndex__Items'] if it['Item__ValeId'] == '21_1001')
    rel      = item['Item__DataPath']
    original = (src_root / rel).read_bytes()

    tmp_root = Path(tempfile.mkdtemp(prefix='vvdl_selftest_anno_'))
    saved = (lib_mod._require_write_target, lib_mod._library_root_for)
    try:
        (tmp_root / rel).parent.mkdir(parents=True, exist_ok=True)
        (tmp_root / rel).write_bytes(original)
        (tmp_root / 'ObjectLibrary__MasterIndex__.json').write_text(
            json.dumps({'ObjectLibrary__MasterIndex__Items': [item]}), encoding='utf-8')

        def real_guard(args: dict):
            if (args.get('target') or 'sandbox') == 'real' and not args.get('confirm_real_data'):
                return saved[0](args)                                           # <-- The real refusal, unchanged
            return tmp_root

        lib_mod._require_write_target = real_guard
        lib_mod._library_root_for     = lambda _target: tmp_root

        def call(handler, args: dict) -> dict:
            res = handler(args)
            assert not res.get('isError'), res
            return json.loads(res['content'][0]['text'])

        def refused(handler, args: dict) -> None:
            try:
                handler(args)
            except core_mod.Na__ToolError:
                return
            raise AssertionError(f'expected a refusal for {args}')

        node_uid = next(n['Node__Uid'] for n in json.loads(original.decode('utf-8'))['DetailAssembly__Record__Nodes'] if n.get('Node__RefValeId'))
        base = {'vale_id': '21_1001'}
        assert call(anno_mod.Na__Tool__AnnotationList, base)['count'] == 0
        a1 = call(anno_mod.Na__Tool__AnnotationAdd, {**base, 'title': 'Head', 'anchor_su_mm': [700.04, 10, 1500], 'target_node_uid': node_uid})
        assert a1['added'] == 'CAL-1' and a1['items'][0]['anchorSuMm'] == [700.0, 10.0, 1500.0], a1
        a2 = call(anno_mod.Na__Tool__AnnotationAdd, {**base, 'title': 'Cill', 'anchor_su_mm': [700, 10, 50], 'client_visible': False, 'number': 1})
        assert [i['id'] for i in a2['items']] == ['CAL-2', 'CAL-1'] and [i['number'] for i in a2['items']] == [1, 2], a2
        e1 = call(anno_mod.Na__Tool__AnnotationEdit, {**base, 'number_of': 2, 'title': 'Head 95 x 56', 'number': 1})
        assert [i['title'] for i in e1['items']] == ['Head 95 x 56', 'Cill'], e1
        refused(anno_mod.Na__Tool__AnnotationAdd, {**base, 'title': 'Bad', 'anchor_su_mm': [1, 2]})
        refused(anno_mod.Na__Tool__AnnotationAdd, {**base, 'title': 'Bad', 'anchor_su_mm': [1, 2, 3], 'target_node_uid': 'NOPE'})
        refused(anno_mod.Na__Tool__AnnotationAdd, {**base, 'title': 'Bad', 'anchor_su_mm': [1, 2, 3], 'target': 'real'})
        listed = call(anno_mod.Na__Tool__AnnotationList, base)
        assert listed['problems'] == [] and listed['count'] == 2, listed
        call(anno_mod.Na__Tool__AnnotationDelete, {**base, 'callout_id': 'CAL-2'})
        call(anno_mod.Na__Tool__AnnotationDelete, {**base, 'number_of': 1})
        assert (tmp_root / rel).read_bytes() == original, 'annotation round trip did not end byte-identical'
    finally:
        lib_mod._require_write_target, lib_mod._library_root_for = saved
        shutil.rmtree(tmp_root, ignore_errors=True)

    node = shutil.which('node')
    if not node:
        return 'annotation tools round trip passed (node not on PATH: model tests skipped)'
    test_file = HERE.parent / '81__Testing__NodeUnitTests' / 'Na__DetailLibrary__AnnotationModel__Test__.mjs'
    run = subprocess.run([node, '--test', str(test_file)], capture_output=True, text=True, timeout=120)
    assert run.returncode == 0, run.stdout[-2000:] + run.stderr[-1000:]
    passed = next((ln.split()[-1] for ln in run.stdout.splitlines() if ln.startswith('# pass')), '?')
    return f'annotation tools round trip passed, {passed} annotation model tests passed'


def run_sketchup_place_checks(tool_defs: dict[str, dict]) -> str:
    """Verify vvdl_sketchup_place schema, real >260-328 char MAX_PATH .skp resolution via Na__FsPath, and offline Ruby dispatch."""
    sys.path.insert(0, str(HERE))
    import Na__DetailLibraryMcp__Server__Core__ as core_mod         # noqa: E402
    import Na__DetailLibraryMcp__Tools__LibraryAndSu__ as lib_mod   # noqa: E402

    # 1. Schema verification from live tools/list
    place_def = tool_defs.get('vvdl_sketchup_place')
    assert place_def is not None, 'vvdl_sketchup_place missing from tools/list'
    schema = place_def.get('inputSchema') or {}
    props  = schema.get('properties') or {}
    assert schema.get('required') == ['vale_id'], schema
    expected_props = {
        'vale_id', 'source', 'position', 'positions', 'rotation_z',
        'x_axis', 'z_axis', 'scale', 'parent_id', 'tag', 'name', 'pid', 'target'
    }
    assert expected_props.issubset(set(props)), f'Missing schema props: {expected_props - set(props)}'
    assert props['source'].get('enum') == ['auto', 'skp', 'json'], props['source']
    assert props['target'].get('enum') == ['real', 'sandbox'], props['target']
    assert props['positions'].get('type') == 'array', props['positions']

    # 2. Real >260-char MAX_PATH .skp resolution via Na__FsPath (52_1006, 47_1001, 49_1021)
    resolved_summary = []
    for vid, min_len in (('52_1006', 260), ('47_1001', 310), ('49_1021', 320)):
        info = lib_mod.Na__ResolveLibraryPathsForPlace(vid, target='real')
        assert info['vale_id'] == vid, info
        assert info['json_exists'] is True, info
        assert info['skp_exists'] is True and info['skp_path'], info
        assert info['skp_path_len'] >= min_len, f'Expected {vid} skp path >= {min_len} chars, got {info["skp_path_len"]}: {info["skp_path"]}'
        io_skp = core_mod.Na__FsPath(info['skp_path'])
        assert io_skp.is_file(), f'Na__FsPath could not stat {info["skp_path"]}'
        assert io_skp.stat().st_size > 0, f'Empty .skp file at {info["skp_path"]}'
        resolved_summary.append(f'{vid}({info["skp_path_len"]}c)')

    # 3. Offline Ruby dispatch check (stub Na__SketchUp__CallRuby; never touches live SketchUp)
    captured = {}
    orig_call_ruby = core_mod.Na__SketchUp__CallRuby
    try:
        def _fake_call_ruby(ruby_code: str, pid=None, timeout_s=60.0, transaction=False):
            captured['ruby'] = ruby_code
            captured['pid']  = pid
            return {
                'ok'                    : True,
                'vale_id'               : '49_1021',
                'source_used'           : 'skp',
                'staged_via_short_path' : True,
                'definition_name'       : '49_1021__ValeRoofLantern__InteriorJoinery__12mmPly__CornicePacker__',
                'reused_definition'     : False,
                'instances'             : [{'persistent_id': 1, 'entity_id': 2, 'name': 'Test', 'tag': 'Na__Roof', 'bounds_mm': None}]
            }

        core_mod.Na__SketchUp__CallRuby = _fake_call_ruby
        res = lib_mod.Na__Tool__SketchUpPlace({
            'vale_id'   : '49_1021',
            'source'    : 'auto',
            'positions' : [{'position': [0, 0, 500], 'rotation_z': 90, 'name': 'Test'}],
            'tag'       : 'Na__Roof',
            'target'    : 'real'
        })
        assert not res.get('isError'), res
        body = json.loads(res['content'][0]['text'])
        assert body['ok'] is True and body['staged_via_short_path'] is True, body
        assert 'Na__ComponentEditorTools::Na__McpDetailLibrary.place_from_library(params)' in captured['ruby'], captured
        assert '49_1021__ValeRoofLantern__InteriorJoinery__12mmPly__CornicePacker__.skp' in captured['ruby'], captured
    finally:
        core_mod.Na__SketchUp__CallRuby = orig_call_ruby

    return f'vvdl_sketchup_place verified ({", ".join(resolved_summary)})'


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
        tool_defs = {t['name']: t for t in r_list['result']['tools']}
        tools = list(tool_defs.keys())
        assert len(tools) >= 40, f'Expected >=40 tools, got {len(tools)}: {tools}'
        for req_tool in ('vvdl_configure', 'vvdl_demo_save', 'vvdl_demo_get', 'vvdl_demo_update',
                         'vvdl_demo_list', 'vvdl_demo_status', 'vvdl_share_manage',
                         'vvdl_view_carousel', 'vvdl_panel_control', 'vvdl_thumbnail_bake_batch',
                         'vvdl_annotation_list', 'vvdl_annotation_add', 'vvdl_annotation_edit',
                         'vvdl_annotation_delete', 'vvdl_annotation_live', 'vvdl_sketchup_place'):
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

        run_regression_checks()
        place_words = run_sketchup_place_checks(tool_defs)
        anno_words  = run_annotation_checks()

        print(f'Selftest PASSED: {len(tools)} tools registered, ObjectLibrary valid ({st_data["objectLibraryItems"]} items), bridge/hydration/MAX_PATH regressions passed, {place_words}, {anno_words}.')
        return 0
    finally:
        proc.stdin.close()
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == '__main__':
    sys.exit(main())
