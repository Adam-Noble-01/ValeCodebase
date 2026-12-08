#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - SSOT PAYLOAD TESTS (STAMP, OPENER, LEAN, GLB, ACCESS)
# =============================================================================
#
# FILE       : DetailLibrary__BuildUtil__SsotPayload__Test__.py
# NAMESPACE  : DetailLibrary
# MODULE     : BuildUtil - Tests for the cross-app SSOT payload
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Prove, on a throwaway copy of the Object Library and the real
#              Flask app with sandbox accounts: the version stamp, the opener
#              filter, lean bundles, the GLB copy tool (content, idempotence,
#              stale refusal) and who may see Under Review details
# CREATED    : 08-Dec-2026
#
# DESCRIPTION:
# - Never touches the real mirror: copies its Object Library JSON (no .skp,
#   .dxf or pictures) into a temporary VALE_ROOT and points the API at it.
# - The sandbox starts with no GLB copies (08-Dec-2026, board POST 45 item 4):
#   the copy leaves the .glb files out, and any master that carries copy fields
#   (the real heavy parts since their copies) has them taken out again, as a
#   master with no copy has them, so the GLB checks run from the same start.
# - Exit 0 and "ALL PASS" when every check holds; the first failure raises.
# - --keep leaves the temporary VALE_ROOT for a manual look and prints it.
#
# =============================================================================

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import struct
import sys
import tempfile
from pathlib import Path

HERE      = Path(__file__).resolve().parent
APP_DIR   = HERE.parent
REAL_LIB  = APP_DIR / '10__ObjectLibrary__ValeStandards'
API_DIR   = APP_DIR.parent / 'Server__Api' / 'Api__ValeVision__DetailLibrary'
TEST_SRV  = APP_DIR / 'DetailLibrary__TestServer__LocalServer__.py'
VENT_ID   = '44_3001'
ETR_ONLY  = ['30_2051', '30_2052', '30_2053', '30_2054', '30_2055', '30_2056', '30_2002', '44_1002']
MAN_ONLY  = ['30_2061', '30_2062', '30_2063', '30_2064', '30_2065', '30_2066']

PASSED: list[str] = []


def check(cond: bool, label: str, detail: object = '') -> None:
    if not cond:
        raise AssertionError(f'FAIL {label}: {detail}')
    PASSED.append(label)
    print(f'  PASS {label}')


def _long(p: Path) -> str:
    s = os.path.abspath(str(p))
    return s if os.name != 'nt' or s.startswith('\\\\?\\') else '\\\\?\\' + s


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def _read_glb(path: Path) -> tuple[dict, bytes]:
    data = Path(_long(path)).read_bytes()
    magic, version, total = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67 and version == 2 and total == len(data), (magic, version, total, len(data))
    jlen, jtype = struct.unpack_from('<II', data, 12)
    gltf = json.loads(data[20:20 + jlen].decode('utf-8'))
    binary = b''
    if 20 + jlen < len(data):
        blen, _btype = struct.unpack_from('<II', data, 20 + jlen)
        binary = data[28 + jlen:28 + jlen + blen]
    return gltf, binary


def _accessor_floats(gltf: dict, binary: bytes, acc_idx: int) -> list[tuple]:
    acc = gltf['accessors'][acc_idx]
    view = gltf['bufferViews'][acc['bufferView']]
    width = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[acc['type']]
    fmt = '<' + 'f' * width
    out = []
    for i in range(acc['count']):
        out.append(struct.unpack_from(fmt, binary, view['byteOffset'] + i * 4 * width))
    return out


def make_sandbox(base: Path) -> Path:
    vale_root = base / 'VR'
    dst = vale_root / 'Vale__ValeVision__DetailLibrary' / '10__ObjectLibrary__ValeStandards'
    shutil.copytree(_long(REAL_LIB), _long(dst),
                    ignore=shutil.ignore_patterns('*.skp', '*.dxf', '*.dwg', '*.pdf', '*.webp', '*.png', '*.jpg', '*.glb'))
    return vale_root


GLB_COPY_SUMMARY = ('Geometry__VertexMeanMm', 'Geometry__BoundsMm', 'Geometry__VertexCount', 'Geometry__FaceCount')


def strip_glb_copies(lib: Path, glbtool) -> list[str]:
    """Take the GLB copy fields back out of every sandbox master that carries them (the .glb files were never copied).

    A master with no copy has Geometry__GlbMeshUrl and Geometry__GlbLinesUrl null and no Geometry__GlbSha256,
    Geometry__GlbMaterials or copy summary (GLB_COPY_SUMMARY), so that is what is put back. Only the Geometry3d key
    lines change, through the GLB tool's own splice (which refuses unless the text parses back to the intended record).
    """
    stripped = []
    for path in sorted(Path(_long(lib)).rglob('*.json')):
        if not glbtool.DATA_SUFFIX.search(path.name):
            continue
        text = path.read_text(encoding='utf-8')
        if '"Geometry__GlbSha256"' not in text:
            continue
        doc = json.loads(text)
        geom = doc.get('DetailAsset__Record__Geometry3d')
        if not isinstance(geom, dict) or not isinstance(geom.get('Geometry__GlbSha256'), dict):
            continue
        bare = {}
        for k, v in geom.items():
            if k in ('Geometry__GlbMeshUrl', 'Geometry__GlbLinesUrl'):
                bare[k] = None
            elif not k.startswith('Geometry__Glb') and k not in GLB_COPY_SUMMARY:
                bare[k] = v
        doc['DetailAsset__Record__Geometry3d'] = bare
        path.write_text(glbtool.splice_geometry_fields(text, doc), encoding='utf-8', newline='')
        stripped.append(path.name)
    return stripped


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--keep', action='store_true')
    args = ap.parse_args()

    for p in (API_DIR, API_DIR.parent / 'Api__Shared', HERE):
        if str(p) not in sys.path:
            sys.path.insert(0, str(p))
    base = Path(tempfile.mkdtemp(prefix='vvdl_ssot_'))
    vale_root = make_sandbox(base)
    lib = vale_root / 'Vale__ValeVision__DetailLibrary' / '10__ObjectLibrary__ValeStandards'
    os.environ['VALE_ROOT'] = str(vale_root)
    os.environ['VALE_DEV'] = '1'
    print(f'sandbox VALE_ROOT {vale_root}')

    try:
        dl_core = _load('DetailLibrary__Api__Core__', API_DIR / 'DetailLibrary__Api__Core__.py')
        dl_ssot = _load('DetailLibrary__Api__SsotPayload__', API_DIR / 'DetailLibrary__Api__SsotPayload__.py')
        glbtool = _load('vvdl_glb_tool', HERE / 'DetailLibrary__BuildUtil__GlbCopies__.py')
        print(f'sandbox starts with no GLB copies: copy fields taken out of {len(strip_glb_copies(lib, glbtool))} masters')
        test_srv = _load('vvdl_ssot_test_srv', TEST_SRV)
        check(dl_core.object_library_dir().resolve() == lib.resolve(), 'API reads the sandbox library', dl_core.object_library_dir())

        idx = dl_core.read_json_file(lib / 'ObjectLibrary__MasterIndex__.json')
        items_by_id = {it['Item__ValeId']: it for it in idx['ObjectLibrary__MasterIndex__Items']}
        vent_rec_path = lib / items_by_id[VENT_ID]['Item__DataPath']

        # 1. The GLB fields change only the Geometry3d key lines (minimal git diff, the exporter's number spelling kept)
        probe = lib / items_by_id['30_2063']['Item__DataPath']
        before_txt = Path(_long(probe)).read_text(encoding='utf-8')

        # 2. GLB copy tool: plan, refuse real mirror, write, content, idempotence, stale
        rc = glbtool.main(['copy', '--lib', str(REAL_LIB), '--write'])
        check(rc == 2, 'GLB tool refuses to write the real mirror without --real')
        rc = glbtool.main(['copy', '--lib', str(lib), '--only', '30_2063'])
        doc_after_plan = dl_core.read_json_file(probe)
        check(rc == 0 and not isinstance(doc_after_plan['DetailAsset__Record__Geometry3d'].get('Geometry__GlbSha256'), dict),
              'GLB tool plans only without --write')
        rc = glbtool.main(['copy', '--lib', str(lib), '--write'])
        check(rc == 0, 'GLB tool copy --write over the whole sandbox library')
        rc = glbtool.main(['check', '--lib', str(lib)])
        check(rc == 0, 'GLB tool check: nothing stale straight after copy')

        import difflib
        after_txt = Path(_long(probe)).read_text(encoding='utf-8')
        changed = [l for l in difflib.unified_diff(before_txt.split('\n'), after_txt.split('\n'), lineterm='', n=0)
                   if l[:1] in '+-' and not l.startswith(('+++', '---'))]
        stray = [l for l in changed if not l[1:].startswith(('        "Geometry__', '            ', '        }', '        ]'))]
        check(changed and not stray and len(changed) < 60,
              'GLB write changes only the Geometry3d key lines (the exporter number spelling kept)', (len(changed), stray[:3]))
        doc = dl_core.read_json_file(probe)
        geom = doc['DetailAsset__Record__Geometry3d']
        check(geom['Geometry__Mode'] == 'InlineMesh3d', 'JSON master keeps Geometry__Mode InlineMesh3d', geom['Geometry__Mode'])
        check(dl_ssot.glb_pair_is_current(lib, geom), 'GLB pair hashes and Source current')
        gltf, binary = _read_glb(lib / geom['Geometry__GlbMeshUrl'])
        prims = gltf['meshes'][0]['primitives']
        check([gltf['materials'][p['material']]['name'] for p in prims] == geom['Geometry__GlbMaterials'],
              'mesh primitive materials in Geometry__GlbMaterials order')
        pos = _accessor_floats(gltf, binary, prims[0]['attributes']['POSITION'])
        verts = geom['Geometry__VerticesMm']
        worst = 0.0
        for v, p in zip(verts, pos):
            exp = (v[0] * 0.001, v[2] * 0.001, -v[1] * 0.001)
            worst = max(worst, max(abs(a - b) for a, b in zip(exp, p)))
        check(len(pos) == len(verts) and worst < 1e-6, 'GLB positions = SuMmToThreeMetres(vertices) within 0.001 mm', worst)
        visible = sum(len(f['Face__Indices']) for f in geom['Geometry__Faces'] if not f.get('Face__IsHidden'))
        check(sum(gltf['accessors'][p['indices']]['count'] for p in prims) == visible, 'GLB index count = visible face indices')
        mean = [round(sum(v[k] for v in verts) / len(verts), 3) for k in range(3)]
        check(geom['Geometry__VertexMeanMm'] == mean and geom['Geometry__VertexCount'] == len(verts), 'VertexMeanMm and VertexCount')
        lg, lbin = _read_glb(lib / geom['Geometry__GlbLinesUrl'])
        edges = geom['Geometry__Edges']
        lprims = lg['meshes'][0]['primitives']
        check(sum(lg['accessors'][p['attributes']['POSITION']]['count'] for p in lprims) == 2 * len(edges),
              'Lines GLB holds EVERY authored edge (contract v1.1 section 8)', len(edges))
        want = {}
        for e in edges:
            k = (e.get('Edge__IsSoft') is True, e.get('Edge__IsSmooth') is True, e.get('Edge__IsHidden') is True, e.get('Edge__IsDisplayed') is not False)
            want[k] = want.get(k, 0) + 2
        got = {}
        for p in lprims:
            x = p['extras']
            k = (x['IsSoft'], x['IsSmooth'], x['IsHidden'], x['IsDisplayed'])
            got[k] = got.get(k, 0) + lg['accessors'][p['attributes']['POSITION']]['count']
        check(got == want, 'Lines GLB keeps the soft, smooth, hidden and displayed flags edge for edge', (got, want))
        check(all('ColourHex' in m.get('extras', {}) for m in lg.get('materials', [])), 'Lines GLB materials carry ColourHex')

        mtime = os.stat(_long(probe)).st_mtime_ns
        rc = glbtool.main(['copy', '--lib', str(lib), '--write', '--only', '30_2063'])
        check(rc == 0 and os.stat(_long(probe)).st_mtime_ns == mtime, 'GLB tool is idempotent (current asset not rewritten)')

        # 3. Flask app with sandbox accounts
        cfg = test_srv.Na__TestServer__LoadConfig()
        creds = test_srv.Na__Sandbox__WriteRegister(cfg, vale_root)
        by_level = {a['Level']: a['Email'] for a in creds['Accounts']}
        wsgi = _load('vvdl_ssot_wsgi', API_DIR / 'wsgi.py')
        app = wsgi.create_app()

        def client_for(level: str | None):
            c = app.test_client()
            if level:
                r = c.post('/api/accounts/login', json={'email': by_level[level], 'password': creds['Password']})
                assert r.status_code == 200, r.get_data(as_text=True)
            return c

        emp, aff, adm = client_for('Employee'), client_for('Affiliate'), client_for('AppAdmin')

        # 4. Version stamp: manifest and bundle agree, same for full / lean / opener, changes with a part file
        r = emp.get('/api/ssot/manifest?include_under_review=1&series=44_')
        man = r.get_json()
        vent_item = next((i for i in man['items'] if i['valeId'] == VENT_ID), None)
        check(r.status_code == 200 and vent_item is not None, 'Employee manifest lists 44_3001 with include_under_review=1')
        st = vent_item['versionStamp']
        check(set(st) == {'ValeId', 'ContentSha256', 'ApprovedOn', 'Status', 'SchemaVersion'} and len(st['ContentSha256']) == 64,
              'manifest versionStamp has the five fields', st)
        check(st['SchemaVersion'].startswith('ObjectLibrary__Schema__AssemblyDetail'), 'stamp SchemaVersion read from the record', st['SchemaVersion'])
        full = emp.get(f'/api/library/bundle/{VENT_ID}')
        check(full.status_code == 200 and full.get_json()['versionStamp'] == st, 'bundle versionStamp = manifest versionStamp')
        lean_etr = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr&lean=1')
        check(lean_etr.get_json()['versionStamp'] == st, 'stamp identical for lean + opener bundles')

        # 5. Opener filter: no map yet -> Applied false; with the map -> excludes the other opener's parts
        jb = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr').get_json()
        has_map = dl_ssot.opener_asset_refs(dl_core.read_json_file(vent_rec_path)) is not None
        if not has_map:
            check(jb['opener'] == {'Requested': 'etr', 'Applied': False, 'Excluded': []}, 'opener filter reports Applied false without a map')
            rec = dl_core.read_json_file(vent_rec_path)
            all_assets = set(full.get_json()['assets'])
            rec['DetailAssembly__Record__Configurator']['Configurator__OpenerAssetRefs'] = {
                'common' : sorted(all_assets - set(ETR_ONLY) - set(MAN_ONLY)),
                'etr'    : ETR_ONLY,
                'manual' : MAN_ONLY
            }
            dl_core.write_json_atomic(vent_rec_path, rec, house_style=True)
            jb = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr').get_json()
        refs = dl_ssot.opener_asset_refs(dl_core.read_json_file(vent_rec_path))
        etr_ids, man_ids = set(refs['etr']), set(refs['manual'])
        check(jb['opener']['Applied'] is True and not (set(jb['assets']) & (man_ids - etr_ids - set(refs.get('common') or []))),
              'opener=etr drops the Manual-only parts', jb['opener'])
        jm = emp.get(f'/api/library/bundle/{VENT_ID}?opener=manual').get_json()
        check(not (set(jm['assets']) & (etr_ids - man_ids - set(refs.get('common') or []))) and set(jm['assets']) >= (man_ids & set(full.get_json()['assets'])),
              'opener=manual drops the ETR-only parts and keeps its own', jm['opener'])
        check(emp.get(f'/api/library/bundle/{VENT_ID}?opener=gas').status_code == 400, 'unknown opener is a 400')
        ro = emp.get(f'/api/library/bundle/{VENT_ID}?parts=record')
        rj = ro.get_json()
        check(ro.status_code == 200 and rj['assets'] == {} and rj['record'] and rj['versionStamp'] == emp.get(f'/api/library/bundle/{VENT_ID}').get_json()['versionStamp']
              and len(ro.get_data()) < 300000, 'parts=record: the record and stamp only, no assets', len(ro.get_data()))
        check(emp.get(f'/api/library/bundle/{VENT_ID}?parts=bits').status_code == 400, 'unknown parts value is a 400')
        check(aff.get(f'/api/library/bundle/{VENT_ID}?parts=record').status_code == 403, 'parts=record keeps the Under Review gate (Affiliate 403)')

        st1 = emp.get(f'/api/library/bundle/{VENT_ID}').get_json()['versionStamp']
        part = lib / items_by_id['44_2005']['Item__DataPath']
        part_doc = dl_core.read_json_file(part)
        part_doc['DetailAsset__Record__Meta']['Meta__Version'] = 'stamp-test'
        dl_core.write_json_atomic(part, part_doc, house_style=True)
        st2 = emp.get(f'/api/library/bundle/{VENT_ID}').get_json()['versionStamp']
        check(st2['ContentSha256'] != st1['ContentSha256'], 'stamp changes when one part file changes (44_2005)')
        st3 = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr').get_json()['versionStamp']
        check(st3 == st2, 'stamp the same for an opener bundle after the change')

        # 6. Lean: GLB assets lose their arrays, keep summaries, absolute URLs that resolve to the hashed files
        jl = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr&lean=1').get_json()
        lean_ids = jl['lean']['Assets']
        check(len(lean_ids) > 0, 'lean bundle swaps heavy parts for GLB copies', lean_ids)
        for aid in lean_ids:
            g = jl['assets'][aid]['DetailAsset__Record__Geometry3d']
            ok = (g['Geometry__Mode'] == 'GlbLean' and not any(k in g for k in dl_ssot.LEAN_STRIP_GEOMETRY)
                  and g['Geometry__GlbMeshUrl'].startswith(dl_ssot.BASE_STATIC_URL + '/') and 'Geometry__VertexMeanMm' in g)
            rel = g['Geometry__GlbMeshUrl'][len(dl_ssot.BASE_STATIC_URL) + 1:]
            ok = ok and dl_ssot.file_sha256(lib / rel) == g['Geometry__GlbSha256']['Mesh']
            check(ok, f'lean asset {aid}: no arrays, summaries kept, URL resolves to the hashed GLB')
        small = [a for a in jl['assets'] if a not in lean_ids]
        check(all('Geometry__VerticesMm' in (jl['assets'][a].get('DetailAsset__Record__Geometry3d') or {'Geometry__VerticesMm': 1}) for a in small),
              'parts without a GLB stay in full in a lean bundle')
        size_full = len(full.get_data())
        size_lean = len(emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr&lean=1').get_data())
        size_lean_m = len(emp.get(f'/api/library/bundle/{VENT_ID}?opener=manual&lean=1').get_data())
        glb_bytes = 0
        for aid in lean_ids:
            g = jl['assets'][aid]['DetailAsset__Record__Geometry3d']
            for k in ('Geometry__GlbMeshUrl', 'Geometry__GlbLinesUrl'):
                glb_bytes += os.stat(_long(lib / g[k][len(dl_ssot.BASE_STATIC_URL) + 1:])).st_size
        print(f'  SIZE 44_3001 full bundle {size_full / 1e6:.2f} MB | ETR lean {size_lean / 1e6:.2f} MB + its GLBs '
              f'{glb_bytes / 1e6:.2f} MB | Manual lean {size_lean_m / 1e6:.2f} MB')
        check(size_lean < size_full / 3, 'ETR lean bundle is under a third of the full bundle', (size_lean, size_full))

        # 6b. ?exclude= (runtime contract v1.3 section 10): the Lantern's D2 list, record never trimmed, stamp unchanged
        d2 = '45_,47_,44_1004'
        rx = emp.get(f'/api/library/bundle/{VENT_ID}?opener=etr&lean=1&exclude={d2}')
        jx = rx.get_json()
        gone = [a for a in jl['assets'] if a.startswith(('45_', '47_')) or a == '44_1004']
        check(rx.status_code == 200 and gone and jx['exclude']['Excluded'] == sorted(gone)
              and not set(gone) & set(jx['assets']) and set(jx['assets']) == set(jl['assets']) - set(gone),
              'exclude drops exactly the listed ids and prefixes, and nothing else', jx.get('exclude'))
        check(jx['exclude']['Requested'] == ['45_', '47_', '44_1004'], 'exclude reports what was asked')
        check(jx['record'] == jl['record'] and jx['versionStamp'] == jl['versionStamp'],
              'exclude never trims the record and leaves the versionStamp unchanged')
        check(jx['opener']['Applied'] is True and jx['lean']['Applied'], 'exclude works with opener and lean')
        size_x = len(rx.get_data())
        print(f'  SIZE 44_3001 ETR lean with the D2 exclude {size_x / 1e6:.2f} MB ({len(gone)} parts left out)')
        for bad in ('abc', '45', '45_12345', '45_,,x', '../45_'):
            check(emp.get(f'/api/library/bundle/{VENT_ID}?exclude={bad}').status_code == 400, f'bad exclude entry is a 400 ({bad})')
        je = emp.get(f'/api/library/bundle/{VENT_ID}?exclude=').get_json()
        check(je['exclude'] is None and set(je['assets']) == set(full.get_json()['assets']), 'an empty exclude changes nothing')
        jself = emp.get('/api/library/bundle/30_2063?exclude=30_').get_json()
        check('30_2063' in jself['assets'] and jself['exclude']['Excluded'] == [], 'a single part is never excluded from its own bundle')
        check(aff.get(f'/api/library/bundle/{VENT_ID}?exclude={d2}').status_code == 403, 'exclude keeps the Under Review gate (Affiliate 403)')

        # 7. Stale GLB: arrays edited after the copy -> served in full, check reports it, copy remakes it
        doc = dl_core.read_json_file(probe)
        doc['DetailAsset__Record__Geometry3d']['Geometry__VerticesMm'][0][0] += 0.5
        dl_core.write_json_atomic(probe, doc, house_style=True)
        jl2 = emp.get(f'/api/library/bundle/{VENT_ID}?opener=manual&lean=1').get_json()
        check('30_2063' not in jl2['lean']['Assets'] and 'Geometry__VerticesMm' in jl2['assets']['30_2063']['DetailAsset__Record__Geometry3d'],
              'a stale GLB is refused: the part goes in full')
        check(glbtool.main(['check', '--lib', str(lib), '--only', '30_2063']) == 1, 'GLB tool check exits 1 on a stale copy')
        check(glbtool.main(['copy', '--lib', str(lib), '--write', '--only', '30_2063']) == 0
              and glbtool.main(['check', '--lib', str(lib), '--only', '30_2063']) == 0, 'GLB tool copy remakes a stale copy')

        # 8. Access: Under Review for Employee and up only; include_under_review=0; clients never
        check(emp.get(f'/api/library/bundle/{VENT_ID}?include_under_review=0').status_code == 403,
              'include_under_review=0 refuses an Under Review bundle')
        check(aff.get(f'/api/library/bundle/{VENT_ID}?lean=1&opener=etr').status_code == 403, 'Affiliate cannot open an Under Review bundle')
        am = aff.get('/api/ssot/manifest?include_under_review=1').get_json()
        check(all(i['status'] == 'Approved Standard' for i in am['items']), 'Affiliate manifest never lists Under Review items')
        anon = app.test_client()
        check(anon.get(f'/api/library/bundle/{VENT_ID}?lean=1').status_code == 401, 'no sign-in, no share: 401')
        check(anon.get('/api/ssot/manifest').status_code == 401, 'manifest needs a sign-in')

        approved_id = '21_1001'
        r = adm.post(f'/api/library/{approved_id}/status', json={'status': 'Approved Standard'})
        check(r.status_code == 200, f'sandbox: {approved_id} set to Approved Standard by AppAdmin', r.get_data(as_text=True)[:200])
        r = emp.post(f'/api/shares/{approved_id}', json={'label': 'SSOT payload test'})
        token = (r.get_json() or {}).get('token') or ((r.get_json() or {}).get('share') or {}).get('token')
        check(r.status_code == 200 and token, 'Employee makes a client link on the Approved detail', r.get_data(as_text=True)[:200])
        cl = app.test_client()
        rc_ok = cl.get(f'/api/library/bundle/{approved_id}?share={token}&lean=1')
        check(rc_ok.status_code == 200 and rc_ok.get_json().get('clientMode') is True and rc_ok.get_json().get('versionStamp'),
              'client link opens its Approved detail (client mode, stamped)')
        check(cl.get(f'/api/library/bundle/{VENT_ID}?share={token}&lean=1&opener=etr').status_code == 401,
              'that client link cannot open the Under Review vent (401)')
        check(emp.post(f'/api/shares/{VENT_ID}', json={'label': 'x'}).status_code == 400, 'no client link can be made on an Under Review detail')
        shares = dl_core.shares_dir() / f'{VENT_ID}__DetailShareLinks__.json'
        dl_core.write_json_atomic(shares, {'DetailShare__Links__DetailId': VENT_ID, 'DetailShare__Links__Updated': dl_core.utc_iso(),
                                           'DetailShare__Links__Records': [{'Share__Token': token + 'Vent', 'Share__Label': 'old link'}]},
                                  house_style=False)
        for q in ('', '?lean=1', '?opener=etr&lean=1', '?include_under_review=1', '?parts=record', '?exclude=45_,47_'):
            url = f'/api/library/bundle/{VENT_ID}?share={token}Vent' + (('&' + q[1:]) if q else '')
            check(cl.get(url).status_code == 403,
                  f'a live client link on an Under Review detail is refused (403) {q or "(plain)"}')

        print(f'\nALL PASS ({len(PASSED)} checks)')
        return 0
    finally:
        if args.keep:
            print(f'kept {vale_root}')
        else:
            shutil.rmtree(_long(base), ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())
