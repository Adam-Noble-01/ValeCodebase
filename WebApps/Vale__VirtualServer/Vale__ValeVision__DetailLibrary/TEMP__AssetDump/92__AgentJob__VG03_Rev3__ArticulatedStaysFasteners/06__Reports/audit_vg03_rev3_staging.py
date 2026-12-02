#!/usr/bin/env python3
"""Comprehensive QC audit of all 24 VG03 Rev 3 exported hardware products
in StagingLibrary + SketchUp pid 117288 live audit + 21_1001/21_1002 state check.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

VALE_ROOT = Path(r'D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer')
sys.path.insert(0, str(VALE_ROOT / 'Server__Api' / 'Api__ValeVision__DetailLibrary'))

import DetailLibrary__Api__Core__ as dl_core  # noqa: E402

SU_BRIDGE = Path(
    r'D:\08__Cloud__Repo__AgentSkills__Private\10-mcp-sketchup-3d-modeling-expert'
    r'\mcp-sketchup-3d-modeling-expert\scripts\su_bridge.py'
)
TARGET_PID = '117288'

JOB_DIR = (
    VALE_ROOT
    / 'Vale__ValeVision__DetailLibrary'
    / 'TEMP__AssetDump'
    / '92__AgentJob__VG03_Rev3__ArticulatedStaysFasteners'
)
STAGING_LIB = JOB_DIR / 'StagingLibrary'
REPORTS_DIR = JOB_DIR / '06__Reports'

STANDALONE_IDS = [
    '30_1003',
    '30_1004',
    '30_1013',
    '30_1014',
    '30_1015',
    '30_1016',
    '30_1017',
    '30_1018',
]
SUBPART_IDS = [f'30_{n}' for n in range(1061, 1077)]
ALL_24_IDS = STANDALONE_IDS + SUBPART_IDS


def su_ruby_eval(code: str) -> dict:
    guard = "raise 'WRONG MODEL' unless Sketchup.active_model.title.include?('Vale__DetailLibrary__FirstTestAsset')"
    raw = subprocess.check_output(
        [
            sys.executable,
            str(SU_BRIDGE),
            'call',
            '--pid',
            TARGET_PID,
            '--timeout',
            '120',
            'ruby_eval',
            json.dumps({'code': guard + '\n' + code, 'transaction': False}),
        ],
        text=True,
    )
    reply = json.loads(raw)
    if not reply.get('ok'):
        raise RuntimeError(f'ruby_eval failed: {reply}')
    return reply['result'].get('value')


def main() -> int:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    all_ids_json = json.dumps(ALL_24_IDS)

    su_data = su_ruby_eval(
        f"""
require 'json'
load 'D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/92__AgentJob__VG03_Rev3__ArticulatedStaysFasteners/08__Generators/vg03_articulated_hardware_gen.rb'
m = Sketchup.active_model
ids = JSON.parse('{all_ids_json}')
audits = ids.map do |vid|
  d = m.definitions.find {{ |x| !x.group? && !x.image? && x.name.start_with?(vid + '__') }}
  raise "Missing defn #{{vid}}" unless d
  Na__Vg03Hw::Common.audit_definition(d).merge('vale_id' => vid)
end
clr = Na__Vg03Hw::ArticulatedHardware.verify_fastener_multi_angle_clearance(angles_deg: [0, 15, 30, 45, 60, 90])

asm_state = {{}}
['21_1001__WindowCasement__SideHungArrangement', '21_1002__WindowCasement__TopHungArrangement'].each do |aname|
  ad = m.definitions[aname]
  next unless ad
  coded = []
  rot_groups = []
  walk = lambda do |ents, pth|
    ents.each do |e|
      if e.is_a?(Sketchup::ComponentInstance)
        coded << {{ 'path' => pth + [e.name], 'definition' => e.definition.name }}
      elsif e.is_a?(Sketchup::Group)
        if e.name.start_with?('ROT')
          rot_groups << (pth + [e.name]).join('/')
        elsif e.name != '00__OriginPoint'
          walk.call(e.entities, pth + [e.name])
        end
      end
    end
  end
  walk.call(ad.entities, [])
  asm_state[aname] = {{
    'part_instance_count' => coded.length,
    'unique_definitions'  => coded.map {{ |x| x['definition'] }}.uniq.sort,
    'rot_helpers'         => rot_groups
  }}
end

{{
  'title'           => m.title,
  'path'            => m.path,
  'modified'        => m.modified?,
  'active_path_len' => (m.active_path || []).length,
  'audits'          => audits,
  'clearance'       => clr,
  'assemblies'      => asm_state
}}
"""
    )

    idx_doc = dl_core.read_json_file(STAGING_LIB / 'ObjectLibrary__MasterIndex__.json') or {}
    idx_by_id = {
        item['Item__ValeId']: item
        for item in idx_doc.get('ObjectLibrary__MasterIndex__Items', [])
        if isinstance(item, dict) and 'Item__ValeId' in item
    }

    rows = []
    all_ok = True
    for aud in su_data['audits']:
        vid = aud['vale_id']
        dname = aud['definition']
        prod_dir = STAGING_LIB / '03__Products' / '30_1000__IronmongeryHardware' / dname
        json_file = prod_dir / f'{dname}__ProductData__.json'
        skp_file = prod_dir / 'ServerData__SourceCadFiles' / f'{dname}__.skp'

        has_json = dl_core.fs_path(json_file).is_file()
        has_skp = dl_core.fs_path(skp_file).is_file()
        skp_kb = round(dl_core.fs_path(skp_file).stat().st_size / 1024.0, 1) if has_skp else 0.0

        pdoc = dl_core.read_json_file(json_file) if has_json else {}
        ident = (pdoc or {}).get('DetailAsset__Record__Identity', {})
        spec = (pdoc or {}).get('DetailAsset__Record__Specification', {})
        ob = (pdoc or {}).get('DetailAsset__Record__OriginAndBounds', {})

        expected_sub = vid in SUBPART_IDS
        actual_sub = bool(ident.get('Identity__IsSubPart', False))
        sub_shelf = ident.get('Category__SubShelf')
        in_master_idx = vid in idx_by_id and bool(idx_by_id[vid].get('Item__IsSubPart', False)) == expected_sub

        row_ok = (
            aud['ok']
            and has_json
            and has_skp
            and skp_kb > 1.0
            and (actual_sub == expected_sub)
            and (sub_shelf == 'DoorsWindows')
            and in_master_idx
        )
        if not row_ok:
            all_ok = False

        rows.append(
            {
                'vale_id': vid,
                'definition': dname,
                'kind': 'SubPart' if expected_sub else 'Standalone',
                'is_sub_part': actual_sub,
                'sub_shelf': sub_shelf,
                'face_mat': spec.get('Spec__DefaultFaceMat'),
                'solid_count': aud['solid_count'],
                'volume_mm3': aud['total_volume_mm3'],
                'origin_marker': aud['has_origin_marker'],
                'unpainted_faces': aud['unpainted_faces'],
                'unpainted_edges': aud['unpainted_edges'],
                'hard_curved_edges': aud['hard_curved_edges'],
                'bounds_min_mm': ob.get('Bounds__MinMm'),
                'bounds_max_mm': ob.get('Bounds__MaxMm'),
                'has_json': has_json,
                'has_skp': has_skp,
                'skp_kb': skp_kb,
                'in_master_index': in_master_idx,
                'ok': row_ok,
            }
        )

    out_report = {
        'ok': all_ok and su_data['clearance']['ok'] and su_data['active_path_len'] == 0,
        'sketchup_title': su_data['title'],
        'sketchup_active_path_len': su_data['active_path_len'],
        'total_products_audited': len(rows),
        'rows': rows,
        'multi_angle_clearance': su_data['clearance'],
        'assemblies_in_pid_117288': su_data['assemblies'],
    }

    report_json_path = REPORTS_DIR / 'VG03_Rev3__HardwareAudit__.json'
    dl_core.write_json_atomic(report_json_path, out_report, house_style=False)
    print(f'Audit complete: ok={out_report["ok"]}, total={len(rows)} -> {report_json_path}')
    for r in rows:
        print(
            f"{r['vale_id']} | {r['definition']:36s} | solids={r['solid_count']:2d} | "
            f"vol={r['volume_mm3']:9.2f} | sub={str(r['is_sub_part']):5s} | "
            f"skp={r['skp_kb']:6.1f}KB | ok={r['ok']}"
        )
    return 0 if out_report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
