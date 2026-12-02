#!/usr/bin/env python3
"""Export all 24 VG03 Rev 3 hardware products (8 standalone + 16 articulated
sub-parts) from SketchUp pid 117288 to StagingLibrary, preserving rich metadata
and stamping Identity__IsSubPart and Category__SubShelf via write_json_atomic.
"""

from __future__ import annotations

import json
import os
import shutil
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

REAL_LIB = VALE_ROOT / 'Vale__ValeVision__DetailLibrary' / '10__ObjectLibrary__ValeStandards'
JOB_DIR = (
    VALE_ROOT
    / 'Vale__ValeVision__DetailLibrary'
    / 'TEMP__AssetDump'
    / '92__AgentJob__VG03_Rev3__ArticulatedStaysFasteners'
)
STAGING_LIB = JOB_DIR / 'StagingLibrary'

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


def su_ruby_eval(code: str) -> dict:
    guard = "raise 'WRONG MODEL' unless Sketchup.active_model.title.include?('Vale__DetailLibrary__FirstTestAsset')"
    full_code = guard + '\n' + code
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
            json.dumps({'code': full_code, 'transaction': False}),
        ],
        text=True,
    )
    reply = json.loads(raw)
    if not reply.get('ok'):
        raise RuntimeError(f'ruby_eval failed: {reply}')
    return reply['result'].get('value')


def export_batch_in_sketchup(ids_batch: list[str], is_sub_part: bool) -> list[dict]:
    staging_posix = STAGING_LIB.as_posix()
    ids_json = json.dumps(ids_batch)
    sub_flag = 'true' if is_sub_part else 'false'
    code = f"""
require 'json'
load 'D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/92__AgentJob__VG03_Rev3__ArticulatedStaysFasteners/08__Generators/vg03_articulated_hardware_gen.rb'
m = Sketchup.active_model
ids = JSON.parse('{ids_json}')
ids.map do |vid|
  defn = m.definitions.find {{ |d| !d.group? && !d.image? && d.name.start_with?(vid + '__') }}
  raise "Definition missing for #{{vid}}" unless defn
  params = {{
    'library_root'    => '{staging_posix}',
    'definition_name' => defn.name,
    'vale_id'         => vid,
    'tier'            => 'product',
    'shelf'           => 'Openings',
    'collection'      => 'Ironmongery',
    'is_sub_part'     => {sub_flag},
    'save_skp'        => true
  }}
  if {sub_flag}
    cat = Na__Vg03Hw::ArticulatedHardware.subpart_entry(vid)
    params['name']    = cat[:name]
    params['slug']    = cat[:slug]
    params['range']   = cat[:range]
    params['summary'] = cat[:summary]
    params['resource_ids'] = cat[:face_mat].include?('MAT612') ? ['RES-FIN-BRASS-UNLACQUERED'] : []
  end
  Na__ComponentEditorTools::Na__McpDetailLibrary.Na__ComponentEditorTools__ExportDetailAsset(params)
end
"""
    return su_ruby_eval(code)


def chunked(seq: list[str], size: int) -> list[list[str]]:
    return [seq[i : i + size] for i in range(0, len(seq), size)]


def main() -> int:
    real_idx = dl_core.read_json_file(REAL_LIB / 'ObjectLibrary__MasterIndex__.json') or {}
    real_items_by_id = {
        item['Item__ValeId']: item
        for item in real_idx.get('ObjectLibrary__MasterIndex__Items', [])
        if isinstance(item, dict) and 'Item__ValeId' in item
    }

    export_results: list[dict] = []

    print('Exporting 8 standalone hardware products in 2 batches...')
    for batch in chunked(STANDALONE_IDS, 4):
        res = export_batch_in_sketchup(batch, is_sub_part=False)
        export_results.extend(res)
        print('  Standalone batch done:', [r['vale_id'] for r in res])

    print('Exporting 16 articulated sub-parts in 4 batches...')
    for batch in chunked(SUBPART_IDS, 4):
        res = export_batch_in_sketchup(batch, is_sub_part=True)
        export_results.extend(res)
        print('  Sub-part batch done:', [r['vale_id'] for r in res])

    # Post-process all 24 ProductData__.json files + MasterIndex using write_json_atomic
    staging_idx_path = STAGING_LIB / 'ObjectLibrary__MasterIndex__.json'
    staging_idx = dl_core.read_json_file(staging_idx_path) or {}
    idx_items = staging_idx.get('ObjectLibrary__MasterIndex__Items', [])
    idx_by_id = {item['Item__ValeId']: item for item in idx_items if isinstance(item, dict) and 'Item__ValeId' in item}

    for res in export_results:
        vid = res['vale_id']
        json_path = Path(res['json_path'])
        doc = dl_core.read_json_file(json_path)
        if not doc:
            raise RuntimeError(f'Missing exported JSON at {json_path}')

        ident = doc.setdefault('DetailAsset__Record__Identity', {})
        spec = doc.setdefault('DetailAsset__Record__Specification', {})

        if vid in STANDALONE_IDS:
            # Merge curated catalogue metadata & copy existing thumbnail from REAL_LIB
            real_item = real_items_by_id.get(vid)
            if real_item and real_item.get('Item__DataPath'):
                real_json_path = REAL_LIB / real_item['Item__DataPath']
                real_doc = dl_core.read_json_file(real_json_path)
                if real_doc:
                    real_id_blk = real_doc.get('DetailAsset__Record__Identity', {})
                    real_sp_blk = real_doc.get('DetailAsset__Record__Specification', {})
                    for k in ('Identity__Name', 'Identity__Shelf', 'Identity__Collection', 'Identity__Range', 'Identity__ThumbnailUrl'):
                        if real_id_blk.get(k) is not None:
                            ident[k] = real_id_blk[k]
                    for k in ('Spec__Summary', 'Spec__GeometryNote', 'Spec__ResourceIds', 'Spec__Supplier', 'Spec__PatternRef', 'Spec__Handing', 'Spec__NominalSize'):
                        if k in real_sp_blk:
                            spec[k] = real_sp_blk[k]
                real_thumb_dir = real_json_path.parent / 'Content__Thumbnails'
                if dl_core.fs_path(real_thumb_dir).is_dir():
                    dst_thumb_dir = json_path.parent / 'Content__Thumbnails'
                    os.makedirs(dl_core.fs_path(dst_thumb_dir), exist_ok=True)
                    for fn in os.listdir(dl_core.fs_path(real_thumb_dir)):
                        shutil.copy2(dl_core.fs_path(real_thumb_dir / fn), dl_core.fs_path(dst_thumb_dir / fn))

            ident['Identity__IsSubPart'] = False
            ident['Category__SubShelf'] = 'DoorsWindows'
            dl_core.write_json_atomic(json_path, doc, house_style=True)

            if vid in idx_by_id:
                m_item = idx_by_id[vid]
                if real_item:
                    for k in ('Item__Name', 'Item__Subtitle', 'Item__Shelf', 'Item__Collection', 'Item__Range', 'Item__ThumbnailUrl', 'Item__ResourceIds', 'Item__Keywords'):
                        if k in real_item:
                            m_item[k] = real_item[k]
                m_item['Item__IsSubPart'] = False
                m_item['Category__SubShelf'] = 'DoorsWindows'
                m_item['Item__HasSkpSource'] = True
        else:
            # Articulated sub-part 30_1061..30_1076: stamp Identity__IsSubPart: True
            ident['Identity__IsSubPart'] = True
            ident['Category__SubShelf'] = 'DoorsWindows'
            dl_core.write_json_atomic(json_path, doc, house_style=True)

            if vid in idx_by_id:
                m_item = idx_by_id[vid]
                m_item['Item__IsSubPart'] = True
                m_item['Category__SubShelf'] = 'DoorsWindows'
                m_item['Item__HasSkpSource'] = True

    dl_core.write_json_atomic(staging_idx_path, staging_idx, house_style=True)
    print(f'Successfully exported and post-processed {len(export_results)} products.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
