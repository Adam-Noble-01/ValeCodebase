# VG03 Rev 3 (`v0.5.0`) - Articulated Stays & Fasteners 3D Modeller Report

**Worker:** `WORKER__ArticulatedStaysFasteners__3dModeller`
**Date:** `02-Dec-2026`
**Target SketchUp Window:** `pid 117288` (`Vale__DetailLibrary__FirstTestAsset__Recovered__.skp`, port `8385`)
**Off-Limits Window:** `pid 20288` (`0` touches)

## 1. Static Lint (`su_lint.py`)

Command:
`python su_lint.py vg03_articulated_hardware_gen.rb`

Output:
`== 1 Ruby files, 0 candidates for NA001. 0 errors, 0 warnings, 0 info.`
(`0` em dashes, `0` en dashes, `0` non-ASCII bytes, LF line endings; base generators `vg03_hw_common.rb`, `vg03_casement_stays_gen.rb`, and `vg03_casement_fasteners_gen.rb` consumed strictly read-only with `0` edits.)

## 2. Full 24-Product Audit Table (`8` Standalone + `16` Articulated Sub-Parts)

All `24` records exported to `StagingLibrary/03__Products/30_1000__IronmongeryHardware/` with `.skp` (`SaveSkpSafe`), house-style `ProductData__.json` (`DetailLibrary__Api__Core__.write_json_atomic`), `Category__SubShelf: "DoorsWindows"`, `Identity__IsSubPart: false` on `30_1003..30_1018` and `Identity__IsSubPart: true` on `30_1061..30_1076`, and `ObjectLibrary__MasterIndex__.json` updated.

| ValeId | DefinitionName | Kind | IsSubPart | Face Material | Solids | Volume (mm3) | 00__OriginPoint | Unpainted F/E | Hard Curved | Bounds Min (mm) | Bounds Max (mm) | .skp (KB) | JSON |
|---|---|---|---|---|---:|---:|:---:|:---:|:---:|---|---|---:|:---:|
| `30_1003` | `30_1003__Fastener__Spoon__LH` | Standalone | `false` | `MAT612` | 7 | 20353.64 | Yes | 0 / 0 | 0 | `[-55.208, -37.897, -83.122]` | `[33.0, 0.0, 27.0]` | 151.7 | Yes |
| `30_1004` | `30_1004__Stay__PegSpoon__10in` | Standalone | `false` | `MAT612` | 12 | 32671.28 | Yes | 0 / 0 | 0 | `[-22.5, -21.298, 0.0]` | `[265.447, 0.0, 35.468]` | 242.8 | Yes |
| `30_1013` | `30_1013__Stay__PegSpoon__12in` | Standalone | `false` | `MAT612` | 12 | 37857.55 | Yes | 0 / 0 | 0 | `[-22.5, -21.298, 0.0]` | `[316.247, 0.0, 35.468]` | 250.8 | Yes |
| `30_1014` | `30_1014__Stay__Sliding__10in` | Standalone | `false` | `MAT612` | 15 | 40879.77 | Yes | 0 / 0 | 0 | `[-247.502, -29.616, 0.0]` | `[23.501, 0.0, 46.309]` | 164.7 | Yes |
| `30_1015` | `30_1015__Stay__Sliding__12in` | Standalone | `false` | `MAT612` | 15 | 45150.63 | Yes | 0 / 0 | 0 | `[-298.302, -29.616, 0.0]` | `[23.501, 0.0, 46.309]` | 164.5 | Yes |
| `30_1016` | `30_1016__Fastener__Spoon__RH` | Standalone | `false` | `MAT612` | 7 | 20353.64 | Yes | 0 / 0 | 0 | `[-33.0, -37.897, -83.122]` | `[55.208, 0.0, 27.0]` | 149.4 | Yes |
| `30_1017` | `30_1017__Keep__Casement__Wedge` | Standalone | `false` | `MAT612` | 2 | 3826.70 | Yes | 0 / 0 | 0 | `[-8.0, -22.0, -28.0]` | `[8.0, 0.0, 28.0]` | 41.1 | Yes |
| `30_1018` | `30_1018__Fastener__NightVent__LH` | Standalone | `false` | `MAT615` | 6 | 22427.84 | Yes | 0 / 0 | 0 | `[-33.242, -52.143, -87.778]` | `[17.0, 0.0, 26.5]` | 219.3 | Yes |
| `30_1061` | `30_1061__StayPeg__SillPinUnit` | SubPart | `true` | `MAT612` | 2 | 3952.70 | Yes | 0 / 0 | 0 | `[-26.0, -8.0, 0.0]` | `[26.0, 8.0, 25.0]` | 37.6 | Yes |
| `30_1062` | `30_1062__StayPeg__ClevisBrkt` | SubPart | `true` | `MAT612` | 4 | 3372.19 | Yes | 0 / 0 | 0 | `[-22.5, -20.0, 6.5]` | `[22.5, 0.0, 19.5]` | 41.8 | Yes |
| `30_1063` | `30_1063__StayPeg__SwivelKnkl` | SubPart | `true` | `MAT612` | 2 | 1385.76 | Yes | 0 / 0 | 0 | `[-5.925, -7.45, -2.5]` | `[22.5, 7.45, 5.5]` | 33.1 | Yes |
| `30_1064` | `30_1064__StayPeg__Arm10in` | SubPart | `true` | `MAT612` | 1 | 20006.89 | Yes | 0 / 0 | 0 | `[-6.0, -8.298, -10.45]` | `[228.0, 8.298, 20.968]` | 147.1 | Yes |
| `30_1065` | `30_1065__StayPeg__Arm12in` | SubPart | `true` | `MAT612` | 1 | 25193.14 | Yes | 0 / 0 | 0 | `[-6.0, -8.298, -10.45]` | `[278.8, 8.298, 20.968]` | 156.0 | Yes |
| `30_1066` | `30_1066__StaySlide__RestPin` | SubPart | `true` | `MAT612` | 2 | 1443.31 | Yes | 0 / 0 | 0 | `[-15.002, -8.0, 0.0]` | `[15.002, 8.0, 11.285]` | 29.2 | Yes |
| `30_1067` | `30_1067__StaySlide__SaddleBse` | SubPart | `true` | `MAT612` | 2 | 4974.65 | Yes | 0 / 0 | 0 | `[-29.999, -9.0, 0.0]` | `[29.999, 9.0, 7.503]` | 26.3 | Yes |
| `30_1068` | `30_1068__StaySlide__SaddleSwv` | SubPart | `true` | `MAT612` | 3 | 5496.51 | Yes | 0 / 0 | 0 | `[-12.15, -9.5, 7.503]` | `[12.15, 9.5, 30.936]` | 26.0 | Yes |
| `30_1069` | `30_1069__StaySlide__Thumbwhl` | SubPart | `true` | `MAT612` | 2 | 3446.56 | Yes | 0 / 0 | 0 | `[-13.616, -13.616, 30.936]` | `[13.616, 13.616, 46.309]` | 79.2 | Yes |
| `30_1070` | `30_1070__StaySlide__ClevisBrk` | SubPart | `true` | `MAT612` | 4 | 4243.86 | Yes | 0 / 0 | 0 | `[-23.501, -23.017, 7.832]` | `[23.501, 0.0, 21.834]` | 40.7 | Yes |
| `30_1071` | `30_1071__StaySlide__Bar10in` | SubPart | `true` | `MAT612` | 2 | 21274.88 | Yes | 0 / 0 | 0 | `[-6.493, -6.0, 11.335]` | `[247.502, 6.0, 22.071]` | 33.3 | Yes |
| `30_1072` | `30_1072__StaySlide__Bar12in` | SubPart | `true` | `MAT612` | 2 | 25545.74 | Yes | 0 / 0 | 0 | `[-6.493, -6.0, 11.335]` | `[298.302, 6.0, 22.071]` | 33.0 | Yes |
| `30_1073` | `30_1073__FastenerSpn__BaseRH` | SubPart | `true` | `MAT612` | 2 | 4685.32 | Yes | 0 / 0 | 0 | `[-8.773, -19.35, -26.5]` | `[8.773, 0.0, 26.5]` | 29.1 | Yes |
| `30_1074` | `30_1074__FastenerSpn__HndlRH` | SubPart | `true` | `MAT612` | 3 | 10505.46 | Yes | 0 / 0 | 0 | `[-17.195, -37.897, -81.492]` | `[55.208, -6.35, 9.036]` | 131.9 | Yes |
| `30_1075` | `30_1075__FastenerNV__BaseRH` | SubPart | `true` | `MAT615` | 2 | 3060.14 | Yes | 0 / 0 | 0 | `[-8.773, -4.15, -26.5]` | `[8.773, 0.0, 26.5]` | 26.3 | Yes |
| `30_1076` | `30_1076__FastenerNV__HndlRH` | SubPart | `true` | `MAT615` | 2 | 15498.92 | Yes | 0 / 0 | 0 | `[-7.5, -52.143, -87.778]` | `[33.242, -4.2, 7.5]` | 173.7 | Yes |

## 3. Multi-Angle Fastener Clearance Proof (`0, -15, -30, -45, -60, -90 deg` around `+Y`)

Without an upper entry relief, the square `-X_local` upper corner of Slot 1 (`(-7.5, -10.5)`) grazed the tapered `30_1017` wedge spur (`-0.022 mm` at `28 deg`). We added a crisp `1.65 x 3.75 mm` (`23.75 deg > 22.5 deg`) upper entry relief chamfer on the jamb-facing (`-X_local`) lips of Slot 1 & Slot 2 on `30_1076`'s `SUB__LockingBody`. Pure-Ruby 3D Moller segment-vs-triangle mesh intersection + dense shank surface sampling across `0..-90 deg`:

- **`30_1076` vs (`30_1075` Base + `30_1017` Wedge Keep at `MountPlaneOuterX = -17.0, MountCenterY = -14.0, MountCenterZ = -17.5`):**
  - `0 deg`: `0` intersections, `slot_z_clear_mm = +1.375 mm`, `slot_y_clear_mm = +0.635 mm`
  - `-15 deg`: `0` intersections, `slot_z_clear_mm = +1.874 mm`, `slot_y_clear_mm = +0.707 mm`
  - `-30 deg`: `0` intersections, `slot_z_clear_mm = +1.702 mm`, `slot_y_clear_mm = +0.792 mm`
  - `-45 deg`: `0` intersections, `slot_z_clear_mm = +2.981 mm`, `slot_y_clear_mm = +2.507 mm`
  - `-60 deg`: `0` intersections (body completely clear of spur X-Z envelope)
  - `-90 deg`: `0` intersections (body completely clear of spur X-Z envelope)
- **`30_1074` (at `Z = -1.63`) vs `30_1073` Base (`R = 3.10 mm` trunnion inside `R = 3.25 mm` bore):**
  - `0, -15, -30, -45, -60, -90 deg`: `0` intersections, `+0.150 mm` radial trunnion clearance, `+0.150 mm` axial saddle clearance.

## 4. State of `21_1001` & `21_1002` in `pid 117288` (Left Untouched)

Both `21_1001__WindowCasement__SideHungArrangement` and `21_1002__WindowCasement__TopHungArrangement` in `pid 117288` already carry the post-Rev2 renamed hinge leaf definitions (`30_1051` / `30_1052` in `21_1001`, `30_1053` / `30_1054` in `21_1002`) and pocketed timber definitions (`20_1014`..`20_1018`). Per instructions, both assemblies and `10__ObjectLibrary__ValeStandards` were left untouched so MANAGER can wire the articulated hardware nodes cleanly in `EnrichSketchUpAssemblies__.py` and `ParametricBuilder__.js`.

## 5. Safety Confirmation

- `bridge_claim` on `pid 117288` (`owner: hw-artic-3d`) is **released** (`write_claim: null`, queue `0`).
- `pid 117288` (`Vale__DetailLibrary__FirstTestAsset__Recovered__.skp`) is **unsaved** with `active_path == []`.
- `pid 20288` (`Lebiest__DetailModel__0.2.0__.skp`) had **`0` touches**.
