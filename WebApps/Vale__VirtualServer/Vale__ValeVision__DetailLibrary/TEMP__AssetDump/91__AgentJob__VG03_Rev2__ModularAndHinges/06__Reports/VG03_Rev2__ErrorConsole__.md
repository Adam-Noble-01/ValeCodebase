# VG03 Rev2 Quality Control Error Console

- **Role:** `VALIDATOR__DetailLibrary__QualityControl` (Read-Only)
- **QC Script:** `06__Reports/vg03_rev2_qc_gate.py`
- **Staging Library:** `StagingLibrary`
- **Date:** `01-Dec-2026`

## Gate V4: Client Model Safety (`sketchup_status`)

- **Check time:** `01-Dec-2026 18:06:28`
- **`pid 20288` (`Lebiest__DetailModel__0.1.0__`):** `live: true`, `selected: false` (`C:\01__ValeProjects\ValeProjects__2026\63855__Lebiest__DetailModel\02__SketchUp\Lebiest__DetailModel__0.1.0__.skp`). Never selected or touched (`select_pid` not used).
- **`pid 57064` (`Vale__DetailLibrary__FirstTestAsset__`):** `live: true`, `selected: true`, `modified: false`.
- **Gate V4 Result:** **PASS**

## Baseline QC Gate Run (`01-Dec-2026 18:09:49`, Pre-Upgrade StagingLibrary)

- **Summary:** `2/21 PASS`, `19 FAIL` (expected baseline failures prior to WORKER exports)

| Gate | Check | Result | Detail |
|---|---|---|---|
| V1 | V1.0_30_1013_exists | **FAIL** | Missing JSON for 30_1013 in StagingLibrary. |
| V1 | V1.0_30_1014_exists | **FAIL** | Missing JSON for 30_1014 in StagingLibrary. |
| V1 | V1.0_30_1015_exists | **FAIL** | Missing JSON for 30_1015 in StagingLibrary. |
| V1 | V1.0_30_1016_exists | **FAIL** | Missing JSON for 30_1016 in StagingLibrary. |
| V1 | V1.1_30_1013_plus_30_1014_envelope | **FAIL** | Cannot verify envelope because 30_1013/30_1014/30_1012 JSON is missing. |
| V1 | V1.2_30_1015_plus_30_1016_envelope | **FAIL** | Cannot verify envelope because 30_1015/30_1016/30_1002 JSON is missing. |
| V1 | V1.3_21_1001_hinge_split_and_rot001 | **FAIL** | 30_1013_in_OuterFrame=0 [], 30_1014_in_Leaf=0 [], legacy_30_1012=2, pivot=[535.5, 3.0, 1140.55], axis=[0.0, 0.0, -1.0], target=GRP-02-SIDEHUNGCASEMENTLE |
| V1 | V1.4_21_1002_hinge_split_and_rot001 | **FAIL** | 30_1015_in_OuterFrame=0 [], 30_1016_in_Leaf=0 [], legacy_30_1002=2, pivot=[1105.0, 3.0, 1579.0], axis=[-1.0, 0.0, 0.0], target=GRP-02-TOPHUNGCASEMENTLEA |
| V2 | V2.1_20_1005_rail_end_edges | **FAIL** | bounds_x=[-10.0..851.0], checked_X=[-10.0, 0.0, 851.0, 861.0] on D=9/65, bad_displayed_edges=2, sample=[(0.0, [0.0, 9.0, 92.17], [0.0, 9.0, 10.0]), (0.0, [0.0, 65.0, 10.0], [0.0, 65.0, 92.17])] |
| V2 | V2.1_20_1015_rail_end_edges | **FAIL** | bounds_x=[-10.0..851.0], checked_X=[-10.0, 0.0, 851.0, 861.0] on D=9/65, bad_displayed_edges=2, sample=[(0.0, [0.0, 9.0, 92.17], [0.0, 9.0, 10.0]), (0.0, [0.0, 65.0, 10.0], [0.0, 65.0, 92.17])] |
| V2 | V2.1_20_1016_rail_end_edges | **FAIL** | bounds_x=[-10.0..851.0], checked_X=[-10.0, 0.0, 851.0, 861.0] on D=9/65, bad_displayed_edges=2, sample=[(0.0, [0.0, 65.0, 12.9], [0.0, 65.0, 58.0]), (0.0, [0.0, 9.0, 58.0], [0.0, 9.0, 0.0])] |
| V2 | V2.2_20_1004_stile_x52_edges | **PASS** | butt_zone_bad=0, sightline_span_D9=923.07mm, sightline_span_D65=923.07mm |
| V2 | V2.2_20_1014_stile_x52_edges | **PASS** | butt_zone_bad=0, sightline_span_D9=923.07mm, sightline_span_D65=923.07mm |
| V2 | V2.3_20_1017_end_edges | **FAIL** | bounds_z=[-10.0..913.07], checked_Z=[-10.0, 0.0, 913.07, 923.07], bad_displayed_edges=22, sample=[(-10.0, [16.0, 9.0, -10.0], [10.0, 9.0, -10.0]), (-10.0, [10.0, 65.0, -10.0], [16.0, 65.0, -10.0]), (-10.0, [16.0, 65.0, -10.0], [16.0, 29.0, -10.0])] |
| V2 | V2.4_20_1010_end_edges | **FAIL** | bounds_x=[0..1000] (width=1000.0mm, expected 263.0), checked_X=[0.0, 263.0, 1000.0], bad_displayed_edges=40, sample=[(1000.0, [1000, 0, -7], [1000, 6, -7]), (0.0, [0, 6, -7], [0, 0, -7]), (1000.0, [1000, 0, 7], [1000, 6, 7])] |
| V3 | V3.1_20_1005_unbroken_861_rail | **FAIL** | span_x=861.0mm ([-10.0..851.0]), interior_X_200_to_650=[263.0, 265.0, 266.61, 267.31, 268.38, 269.74, 271.31, 273.0, 279.0, 280.69, 282.26, 283.62, 284.69, 285.39, 287.0, 289.0, 552.0, 554.0, 555.61, 556.31, 557.38, 558.74, 560.32, 562.0, 568.0, 569.68, 571.26, 572.62, 573.69, 574.39, 576.0, 578.0] |
| V3 | V3.1_20_1015_unbroken_861_rail | **FAIL** | span_x=861.0mm ([-10.0..851.0]), interior_X_200_to_650=[263.0, 265.0, 266.61, 267.31, 268.38, 269.74, 271.31, 273.0, 279.0, 280.69, 282.26, 283.62, 284.69, 285.39, 287.0, 289.0, 552.0, 554.0, 555.61, 556.31, 557.38, 558.74, 560.32, 562.0, 568.0, 569.68, 571.26, 572.62, 573.69, 574.39, 576.0, 578.0] |
| V3 | V3.1_20_1016_unbroken_861_rail | **FAIL** | span_x=861.0mm ([-10.0..851.0]), interior_X_200_to_650=[263.0, 265.0, 266.62, 267.32, 268.38, 269.74, 271.32, 273.0, 279.0, 280.68, 282.26, 283.62, 284.68, 285.38, 287.0, 289.0, 552.0, 554.0, 555.62, 556.32, 557.38, 558.74, 560.32, 562.0, 568.0, 569.68, 571.26, 572.62, 573.68, 574.38, 576.0, 578.0] |
| V3 | V3.2_20_1018_bounds | **FAIL** | Missing JSON for 20_1018 (ExteriorOvoloFrame10x15). |
| V3 | V3.3_21_1001_modular_no_overlap | **FAIL** | 20_1018_count=0, 20_1017_X=[(857.5, 883.5), (1146.5, 1172.5)], issues=['20_1018 count=0 (expected 3)', 'PRT-20_1014-01 (20_1014) world X=[532.50..594.50] breaches [<=584.5 or >=1445.5]', 'PRT-20_1004-01 (20_1004) world X=[1435.50..1497.50] breaches [<=584.5 or >=1445.5]', 'PRT-20_1005-01 (20_1005) world Z_min=1490.00 < 1500.0', 'PRT-20_1016-01 (20_1016) world Z_max=586.93 > 576.93', '20_1017 world X ranges=[(857.5, 883.5), (1146.5, 1172.5)], expected [(867.5, 873.5), (1156.5, 1162.5)]'] |
| V3 | V3.3_21_1002_modular_no_overlap | **FAIL** | 20_1018_count=0, 20_1017_X=[(857.5, 883.5), (1146.5, 1172.5)], issues=['20_1018 count=0 (expected 3)', 'PRT-20_1014-01 (20_1014) world X=[532.50..594.50] breaches [<=584.5 or >=1445.5]', 'PRT-20_1004-01 (20_1004) world X=[1435.50..1497.50] breaches [<=584.5 or >=1445.5]', 'PRT-20_1005-01 (20_1005) world Z_min=1490.00 < 1500.0', 'PRT-20_1016-01 (20_1016) world Z_max=586.93 > 576.93', '20_1017 world X ranges=[(857.5, 883.5), (1146.5, 1172.5)], expected [(867.5, 873.5), (1156.5, 1162.5)]'] |

## Gate V1 Leaf Check (`01-Dec-2026 18:24:17`, `30_1013..30_1016` Released)

- **Overall:** `6/6` Gate V1 leaf checks **PASS** (full suite `8/21 PASS`; `21_1001`, `21_1002`, and modular window components still awaiting `WORKER__ModularWindowPanel__3dModeller` export).

| Asset | Tris | Faces | Area (mm2) | Volume (mm3) | Bounds Min..Max (mm) | Material | Result |
|---|---|---|---|---|---|---|---|
| `30_1013` | 1032 | 310 | 14512.29 | 25018.61 | `[-6.0, -6.0, 0.0]..[6.0, 52.0, 100.0]` | `MAT613__Metal__Ironmongery__Bronze` | **PASS** |
| `30_1014` | 580 | 182 | 12410.73 | 21932.16 | `[-5.993, -5.998, 0.0]..[6.0, 52.0, 100.0]` | `MAT613__Metal__Ironmongery__Bronze` | **PASS** |
| `30_1013 + 30_1014` vs `30_1012` | 1612 vs 1612 | 492 vs 492 | 26923.02 vs 26923.02 | 46950.77 vs 46950.76 | `12.0 x 58.0 x 100.0` exact | `MAT613` | **PASS** |
| `30_1015` | 1032 | 310 | 14512.29 | 25018.61 | `[0.0, -6.0, -6.0]..[100.0, 52.0, 6.0]` | `MAT613__Metal__Ironmongery__Bronze` | **PASS** |
| `30_1016` | 580 | 182 | 12410.73 | 21932.16 | `[0.0, -5.998, -6.0]..[100.0, 52.0, 5.993]` | `MAT613__Metal__Ironmongery__Bronze` | **PASS** |
| `30_1015 + 30_1016` vs `30_1002` | 1612 vs 1612 | 492 vs 492 | 26923.02 vs 26923.02 | 46950.77 vs 46950.76 | `100.0 x 58.0 x 12.0` exact | `MAT613` | **PASS** |

## Final QC Gate Run (`01-Dec-2026 18:35:56`, Complete Rev2 StagingLibrary)

- **Gate V1, V2, V3 (`vg03_rev2_qc_gate.py`):** **`21/21 PASS`**, `0 FAIL`
- **Gate V4 (`sketchup_status`, no `select_pid`):** **PASS** (`pid 20288` `Lebiest__DetailModel__0.1.0__` `live: true`, `selected: false`, untouched; `pid 57064` `Vale__DetailLibrary__FirstTestAsset__` `live: true`, `selected: true`, `modified: true`)

| Gate | Check | Result | Detail |
|---|---|---|---|
| V1 | V1.1_30_1013_material_and_mesh | **PASS** | spec_mat=MAT613__Metal__Ironmongery__Bronze, face_mats=['MAT613__Metal__Ironmongery__Bronze'], tris=1032, area=14512.29 |
| V1 | V1.1_30_1014_material_and_mesh | **PASS** | spec_mat=MAT613__Metal__Ironmongery__Bronze, face_mats=['MAT613__Metal__Ironmongery__Bronze'], tris=580, area=12410.73 |
| V1 | V1.1_30_1013_plus_30_1014_envelope | **PASS** | combined_min=[-6.0, -6.0, 0.0], combined_max=[6.0, 52.0, 100.0], dims=[12.0, 58.0, 100.0] vs 30_1012 [-6.0, -6.0, 0.0]..[6.0, 52.0, 100.0] |
| V1 | V1.2_30_1015_material_and_mesh | **PASS** | spec_mat=MAT613__Metal__Ironmongery__Bronze, face_mats=['MAT613__Metal__Ironmongery__Bronze'], tris=1032, area=14512.29 |
| V1 | V1.2_30_1016_material_and_mesh | **PASS** | spec_mat=MAT613__Metal__Ironmongery__Bronze, face_mats=['MAT613__Metal__Ironmongery__Bronze'], tris=580, area=12410.73 |
| V1 | V1.2_30_1015_plus_30_1016_envelope | **PASS** | combined_min=[0.0, -6.0, -6.0], combined_max=[100.0, 52.0, 6.0], dims=[100.0, 58.0, 12.0] vs 30_1002 [0.0, -6.0, -6.0]..[100.0, 52.0, 6.0] |
| V1 | V1.3_21_1001_hinge_split_and_rot001 | **PASS** | 30_1013_in_OuterFrame=2 [[535.5, 3.0, 618.93], [535.5, 3.0, 1382.17]], 30_1014_in_Leaf=2 [[535.5, 3.0, 618.93], [535.5, 3.0, 1382.17]], legacy_30_1012=0, pivot=[535.5, 3.0, 1140.55], axis=[0.0, 0.0, -1.0], target=GRP-02-SIDEHUNGCASEMENTLE |
| V1 | V1.4_21_1002_hinge_split_and_rot001 | **PASS** | 30_1015_in_OuterFrame=2 [[629.5, 3.0, 1579.0], [1300.5, 3.0, 1579.0]], 30_1016_in_Leaf=2 [[629.5, 3.0, 1579.0], [1300.5, 3.0, 1579.0]], legacy_30_1002=0, pivot=[1105.0, 3.0, 1579.0], axis=[-1.0, 0.0, 0.0], target=GRP-02-TOPHUNGCASEMENTLEA |
| V2 | V2.1_20_1005_rail_end_edges | **PASS** | bounds_x=[0.0..861.0], checked_X=[0.0, 861.0] on D=9/65, bad_displayed_edges=0 (0 across all D) |
| V2 | V2.1_20_1015_rail_end_edges | **PASS** | bounds_x=[0.0..861.0], checked_X=[0.0, 861.0] on D=9/65, bad_displayed_edges=0 (0 across all D) |
| V2 | V2.1_20_1016_rail_end_edges | **PASS** | bounds_x=[0.0..861.0], checked_X=[0.0, 861.0] on D=9/65, bad_displayed_edges=0 (0 across all D) |
| V2 | V2.2_20_1004_stile_x52_edges | **PASS** | butt_zone_bad=0, sightline_span_D9=923.07mm, sightline_span_D65=923.07mm |
| V2 | V2.2_20_1014_stile_x52_edges | **PASS** | butt_zone_bad=0, sightline_span_D9=923.07mm, sightline_span_D65=923.07mm |
| V2 | V2.3_20_1017_end_edges | **PASS** | bounds_z=[0.0..923.07], checked_Z=[0.0, 923.07], bad_displayed_edges=0 |
| V2 | V2.4_20_1010_end_edges | **PASS** | bounds_x=[0.0..263.0] (width=263.0mm, expected 263.0), checked_X=[0.0, 263.0], bad_displayed_edges=0 |
| V3 | V3.1_20_1005_unbroken_861_rail | **PASS** | span_x=861.0mm ([0.0..861.0]), interior_X_200_to_650=[] |
| V3 | V3.1_20_1015_unbroken_861_rail | **PASS** | span_x=861.0mm ([0.0..861.0]), interior_X_200_to_650=[] |
| V3 | V3.1_20_1016_unbroken_861_rail | **PASS** | span_x=861.0mm ([0.0..861.0]), interior_X_200_to_650=[] |
| V3 | V3.2_20_1018_bounds | **PASS** | verts_min=[-10.0, 12.0, -10.0], verts_max=[273.0, 27.0, 913.07], dims=[283.0, 15.0, 923.07], tris=144 |
| V3 | V3.3_21_1001_modular_no_overlap | **PASS** | 20_1018_count=3, 20_1017_X=[(867.5, 873.5), (1156.5, 1162.5)], issues=NONE |
| V3 | V3.3_21_1002_modular_no_overlap | **PASS** | 20_1018_count=3, 20_1017_X=[(867.5, 873.5), (1156.5, 1162.5)], issues=NONE |

### Advisory Notes (Outside Gates V1 to V4, Prior to Final Publish)

1. `StagingLibrary/ObjectLibrary__MasterIndex__.json` does not yet include entries for the 5 new IDs (`20_1018`, `30_1013`, `30_1014`, `30_1015`, `30_1016`).
2. `Content__Thumbnails/*.webp` files are not yet generated (`0` found) for the 5 new IDs (`20_1018`, `30_1013`, `30_1014`, `30_1015`, `30_1016`).
