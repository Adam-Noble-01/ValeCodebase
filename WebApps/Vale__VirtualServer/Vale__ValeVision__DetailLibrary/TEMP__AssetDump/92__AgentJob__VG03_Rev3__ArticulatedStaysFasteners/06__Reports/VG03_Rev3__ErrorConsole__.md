# VG03 Rev 3 (`v0.5.0`) - Independent Read-Only QC Report

- **Validator:** `VALIDATOR__StaysFasteners__QualityControl`
- **Date:** `02-Dec-2026`
- **Overall Result:** **PASS** (Gate V1: `PASS`, Gate V2 (`pid 117288`): `PASS`, Gate V3: `PASS`; `0` defects found; `pid 20288` `0` touches)

## 1. Gate V1 - Generator Lint & Style (`PASS`)

Target: `08__Generators/vg03_articulated_hardware_gen.rb` (`63275` bytes, `1405` lines)

| Check | Result | Measured Value |
|---|---|---|
| `su_lint.py` errors | PASS | `0` (`1` Ruby file, `0` NA001 candidates) |
| `su_lint.py` warnings | PASS | `0` |
| `su_lint.py` info | PASS | `0` |
| Em dashes (`\u2014`) | PASS | `0` |
| En dashes (`\u2013`) | PASS | `0` |
| Non-ASCII bytes | PASS | `0` |
| CRLF line endings | PASS | `0` (LF-only) |

## 2. Gate V2 - Live SketchUp `pid 117288` Read-Only Check (`PASS`)

Target: `pid 117288`, port `8385`, model `Vale__DetailLibrary__FirstTestAsset__Recovered__.skp` (all queries strictly read-only via `su_bridge.py call --pid 117288`, `transaction: false`).

- **Bridge & Model State:**
  - `bridge_claim`: **IDLE** (`write_claim: null`, `read_claims: []`, `queue: []`)
  - `active_path`: **`[]`** (`active_context: []`)
  - `pid 20288` (`Lebiest__DetailModel__0.2.0__.skp`, port `8386`): **`0` touches**. Only passive `su_bridge.py status` (`ping`) ran across windows confirming `pid 20288` alive on port `8386`; `su_bridge.py call --pid 20288` and `sketchup_status(select_pid=...)` were never called, so `pid 20288` `model.modified?` was **NOT DIRECTLY QUERIED** (`0` touches preserved).

- **24-Definition Live Geometry Audit (`24/24` PASS, `0` FAIL):**
  - Definitions found (`match_count == 1`, `0` `#1` duplicates): `24/24`
  - Manifold solids (`non_manifold == []`, `zero_vol_solids == []`, `volume > 0`): `24/24`
  - Exact `[0.0, 0.0, 0.0]` mm `00__OriginPoint` (`origin_count == 1`, `origin_hidden == true`): `24/24`
  - Zero unpainted front faces / back faces / visible edges: `24/24` (`0 / 0 / 0` across all `24`)
  - Zero coplanar splits / hard curved edges (`<= 22.5` deg) / `ROT###` helpers / loose root geometry: `24/24` (`0 / 0 / 0 / 0` across all `24`)

| ValeId | Definition | Solids | Volume (mm3) | Origin (mm) | Unpainted (F/B/E) | Hard Curved | Face Mat |
|---|---|---:|---:|---|---|---|---|
| `30_1003` | `30_1003__Fastener__Spoon__LH` | 7 | 20353.64 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1004` | `30_1004__Stay__PegSpoon__10in` | 12 | 32671.28 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1013` | `30_1013__Stay__PegSpoon__12in` | 12 | 37857.55 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1014` | `30_1014__Stay__Sliding__10in` | 15 | 40879.77 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1015` | `30_1015__Stay__Sliding__12in` | 15 | 45150.63 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1016` | `30_1016__Fastener__Spoon__RH` | 7 | 20353.64 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1017` | `30_1017__Keep__Casement__Wedge` | 2 | 3826.70 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1018` | `30_1018__Fastener__NightVent__LH` | 6 | 22427.84 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT615` |
| `30_1061` | `30_1061__StayPeg__SillPinUnit` | 2 | 3952.70 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1062` | `30_1062__StayPeg__ClevisBrkt` | 4 | 3372.19 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1063` | `30_1063__StayPeg__SwivelKnkl` | 2 | 1385.76 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1064` | `30_1064__StayPeg__Arm10in` | 1 | 20006.89 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1065` | `30_1065__StayPeg__Arm12in` | 1 | 25193.14 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1066` | `30_1066__StaySlide__RestPin` | 2 | 1443.31 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1067` | `30_1067__StaySlide__SaddleBse` | 2 | 4974.65 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1068` | `30_1068__StaySlide__SaddleSwv` | 3 | 5496.51 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1069` | `30_1069__StaySlide__Thumbwhl` | 2 | 3446.56 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1070` | `30_1070__StaySlide__ClevisBrk` | 4 | 4243.86 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1071` | `30_1071__StaySlide__Bar10in` | 2 | 21274.88 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1072` | `30_1072__StaySlide__Bar12in` | 2 | 25545.74 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1073` | `30_1073__FastenerSpn__BaseRH` | 2 | 4685.32 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1074` | `30_1074__FastenerSpn__HndlRH` | 3 | 10505.46 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT612` |
| `30_1075` | `30_1075__FastenerNV__BaseRH` | 2 | 3060.14 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT615` |
| `30_1076` | `30_1076__FastenerNV__HndlRH` | 2 | 15498.92 | `[0.0, 0.0, 0.0]` | `0 / 0 / 0` | 0 | `MAT615` |

- **Multi-Angle Mesh Clearance (`18/18` checks PASS, `0` intersections):**
  - `30_1076` vs `30_1075` Base across `0, -15, -30, -45, -60, -90` deg: `0` intersections (`6/6` pass).
  - `30_1076` vs `30_1017` Wedge Keep (at `[-17.0, -14.0, -17.5]` mm) across `0, -15, -30, -45, -60, -90` deg: `0` intersections (`6/6` pass).
  - `30_1074` (at `Z = -1.63` mm) vs `30_1073` Base across `0, -15, -30, -45, -60, -90` deg: `0` intersections (`6/6` pass).

## 3. Gate V3 - StagingLibrary Export Integrity (`PASS`)

Target: `StagingLibrary/03__Products/30_1000__IronmongeryHardware/` (`24/24` PASS, `0` FAIL)

- `24/24` non-empty `.skp` files present in `ServerData__SourceCadFiles/` (`26620` to `256850` bytes) and linked via `DetailAsset__Record__SourceFiles.Source__SketchUpFile`.
- `24/24` valid `ProductData__.json` files containing all `7` required blocks from `ObjectLibrary__Schema__UnifiedAsset__0.0.1__.json`.
- `24/24` have `Geometry__VerticesMm > 0` (`456` to `12770`) and `Geometry__Faces > 0` (`82` to `3390`).
- `16/16` articulated sub-parts (`30_1061..30_1076`) have `Identity__IsSubPart == true`.
- `8/8` standalone products (`30_1003, 30_1004, 30_1013..30_1018`) have `Identity__IsSubPart == false` (`!= true`).
- `24/24` registered in `ObjectLibrary__MasterIndex__.json` with matching `Item__IsSubPart`, `Category__SubShelf == "DoorsWindows"`, and `Item__HasSkpSource == true`.

| ValeId | Product Folder | .skp (Bytes) | VerticesMm | Faces | IsSubPart | MasterIndex |
|---|---|---:|---:|---:|:---:|:---:|
| `30_1003` | `30_1003__Fastener__Spoon__LH` | 155381 | 5912 | 1801 | `false` | PASS |
| `30_1004` | `30_1004__Stay__PegSpoon__10in` | 248665 | 12180 | 3224 | `false` | PASS |
| `30_1013` | `30_1013__Stay__PegSpoon__12in` | 256850 | 12770 | 3390 | `false` | PASS |
| `30_1014` | `30_1014__Stay__Sliding__10in` | 168680 | 8674 | 1972 | `false` | PASS |
| `30_1015` | `30_1015__Stay__Sliding__12in` | 168475 | 8674 | 1972 | `false` | PASS |
| `30_1016` | `30_1016__Fastener__Spoon__RH` | 152967 | 5912 | 1801 | `false` | PASS |
| `30_1017` | `30_1017__Keep__Casement__Wedge` | 42092 | 1360 | 343 | `false` | PASS |
| `30_1018` | `30_1018__Fastener__NightVent__LH` | 224610 | 8756 | 2616 | `false` | PASS |
| `30_1061` | `30_1061__StayPeg__SillPinUnit` | 38467 | 1204 | 264 | `true` | PASS |
| `30_1062` | `30_1062__StayPeg__ClevisBrkt` | 42842 | 1256 | 250 | `true` | PASS |
| `30_1063` | `30_1063__StayPeg__SwivelKnkl` | 33872 | 974 | 183 | `true` | PASS |
| `30_1064` | `30_1064__StayPeg__Arm10in` | 150633 | 7690 | 2275 | `true` | PASS |
| `30_1065` | `30_1065__StayPeg__Arm12in` | 159719 | 8288 | 2445 | `true` | PASS |
| `30_1066` | `30_1066__StaySlide__RestPin` | 29902 | 760 | 156 | `true` | PASS |
| `30_1067` | `30_1067__StaySlide__SaddleBse` | 26974 | 644 | 130 | `true` | PASS |
| `30_1068` | `30_1068__StaySlide__SaddleSwv` | 26620 | 456 | 82 | `true` | PASS |
| `30_1069` | `30_1069__StaySlide__Thumbwhl` | 81100 | 4432 | 1084 | `true` | PASS |
| `30_1070` | `30_1070__StaySlide__ClevisBrk` | 41698 | 1236 | 246 | `true` | PASS |
| `30_1071` | `30_1071__StaySlide__Bar10in` | 34085 | 1146 | 274 | `true` | PASS |
| `30_1072` | `30_1072__StaySlide__Bar12in` | 33784 | 1146 | 274 | `true` | PASS |
| `30_1073` | `30_1073__FastenerSpn__BaseRH` | 29828 | 652 | 134 | `true` | PASS |
| `30_1074` | `30_1074__FastenerSpn__HndlRH` | 135029 | 5064 | 1609 | `true` | PASS |
| `30_1075` | `30_1075__FastenerNV__BaseRH` | 26958 | 556 | 110 | `true` | PASS |
| `30_1076` | `30_1076__FastenerNV__HndlRH` | 177896 | 6778 | 2135 | `true` | PASS |
