# WORKER__ModularWindowPanel__3dModeller - Delivery Notes (01-Dec-2026)

## 1. Scope Completed

Upgraded `vg03_window_components_gen.rb`, rebuilt all modular casement window components and both window assemblies in SketchUp 2027 (`pid 57064`, `Vale__DetailLibrary__FirstTestAsset__`, port `8385`), verified `0.0 mm3` solid overlaps across all `109` solids in both `21_1001` and `21_1002`, and exported all updated components and assemblies into `91__AgentJob__VG03_Rev2__ModularAndHinges\StagingLibrary` (`10__ObjectLibrary__ValeStandards` untouched).

1. **Clean Modular Casement Window Panel Breakdown (Zero Baked Glazebar V-Notches):**
   - `20_1018__CasementLeaf__ExteriorOvoloFrame10x15`: New 1-pane `4`-sided analytically `45-deg` mitred `10.0 x 15.0 mm` exterior ovolo moulding frame (`s = 0..10 mm`, `D = 12.0..27.0 mm` extracted directly from DXF `C1_stile` `X in [55..65], D in [12..27]`, built with `C.add_mitred_frame_leg` around `pw = 263.0 mm, ph = 903.07 mm` with `x0 = -10.0, x1 = 273.0, z0 = -10.0, z1 = 913.07` and `00__OriginPoint` at `[0, 0, 0]`, placed `x3` at `[594.5, 0.0, 586.93]`, `[883.5, 0.0, 586.93]`, `[1172.5, 0.0, 586.93]`).
   - `20_1004__CasementLeaf__PanelStile65x56` and `20_1014__CasementLeaf__PanelStile65x56__SideHungPocketed`: Clean `52.0 x 56.0 mm` structural stile body (`X_local = 0.0..52.0, D = 9.0..65.0, Z_local = 0.0..1063.24`) with exact DXF `B2_br` weathered bottom foot (`Z_local = 0.0..58.0`) and `2x` `9.00 mm` double-let pockets on `20_1014` (`Z_local = 100.0..200.0` and `863.24..963.24`, `D = 9.0..55.0`).
   - `20_1005__CasementLeaf__HeadRail95x56` and `20_1015__CasementLeaf__HeadRail95x56__TopHungPocketed`: Clean `82.17 x 56.0 mm` upper head rail body (`B1_hr` above `z = -85.0` shifted to `Z_local = 0.0..82.17, D = 9.0..65.0, X_local = 0.0..861.0`), placed at `[584.5, 0.0, 1500.0]`, with `2x` `9.17 mm` double-let top pockets on `20_1015` (`X_local = 45.0..145.0` and `716.0..816.0`) and zero glazebar V-notches.
   - `20_1016__CasementLeaf__BottomRail70x56`: Clean `58.0 x 56.0 mm` weathered bottom rail body (`B2_br` below `576.93` shifted to `Z_local = 0.0..58.0, D = 9.0..65.0, X_local = 0.0..861.0`), placed at `[584.5, 0.0, 518.93]` with zero glazebar V-notches.
   - `20_1017__CasementLeaf__VerticalGlazebar26x56`: Clean `6.0 x 56.0 mm` modular vertical glazebar spine (`X_local = 0.0..6.0, D = 9.0..65.0, Z_local = 0.0..923.07`), placed at `[867.5, 0.0, 576.93]` and `[1156.5, 0.0, 576.93]`.
   - `20_1010__CasementLeaf__OvoloGlazeBar__Horizontal`: Clean `6.0 x 56.0 mm` modular horizontal glazebar spine (`X_local = 0.0..263.0, D = 9.0..65.0, Z_local = 0.0..6.0`, `MAT310__Paint__ValeCard__ValeWhite`) authored and exported with `.skp` master for full two-way SketchUp parity.

2. **Seamless Painted Sash Faces (Hidden Coplanar Butt-Joint Seams):**
   - `20_1004` and `20_1014`: Split inner `X_local == 52.0` Front (`D = 9.0`) and Back (`D = 65.0`) vertical edges at `Z_local = 58.0` and `Z_local = 981.07` via exact parametric `Edge#split`, hiding ONLY the top and bottom rail-mating edges (`z_mid < 58.0 - 0.05` or `z_mid > 981.07 + 0.05`, `23` hidden edges) while preserving crisp visible `3.0 mm` Front and `2.5 mm` Back quirk/rebate edges across `Z_local = 58.0..981.07`. Mirrored Right Stile (`scale_x = -1.0` at `X_world = 1497.5`) maps `X_local = 52.0` to `X_world = 1445.5 = 584.5 + 861.0` exact.
   - `20_1005`, `20_1015`, `20_1016`: All edges on Left (`X_local == 0.0`) and Right (`X_local == 861.0`) butt planes marked `edge.hidden = true` (`8`, `8`, and `42` hidden edges respectively).
   - `20_1017`: All edges on `Z_local == 0.0` and `Z_local == 923.07` marked `edge.hidden = true` (`8` hidden edges, `4` displayed vertical quirk edges).
   - `20_1010`: All edges on `X_local == 0.0` and `X_local == 263.0` marked `edge.hidden = true` (`8` hidden edges, `4` displayed horizontal quirk edges).

3. **Articulated 2-Leaf Casement Hinges (`30_1013..30_1016`) in `21_1001` and `21_1002`:**
   - `21_1001__WindowCasement__SideHungArrangement`: `2x` `30_1013` (`FrameLeaf`) placed inside `OuterFrame` (`GRP-01-OUTERFRAME`) at `[535.5, 3.0, 1382.17]` and `[535.5, 3.0, 618.93]`, paired with `2x` `30_1014` (`CasementLeaf`) inside `SideHungCasementLeaf` (`GRP-02-SIDEHUNGCASEMENTLE`) at the identical `[535.5, 3.0, 1382.17]` and `[535.5, 3.0, 618.93]`. `ROT001__SideHinge` preserved at `[535.5, 3.0, 1140.55]`, axis `[0.0, 0.0, -1.0]`, max `85.0 deg`.
   - `21_1002__WindowCasement__TopHungArrangement`: `2x` `30_1015` (`FrameLeaf`) placed inside `OuterFrame` (`GRP-01-OUTERFRAME`) at `[629.5, 3.0, 1579.0]` and `[1300.5, 3.0, 1579.0]`, paired with `2x` `30_1016` (`CasementLeaf`) inside `TopHungCasementLeaf` (`GRP-02-TOPHUNGCASEMENTLEA`) at the identical `[629.5, 3.0, 1579.0]` and `[1300.5, 3.0, 1579.0]`. `ROT001__TopHinge` preserved at `[1105.0, 3.0, 1579.0]`, axis `[-1.0, 0.0, 0.0]`, max `45.0 deg`.

## 2. Verification Summary

| Check | Result |
|---|---|
| `su_lint.py vg03_window_components_gen.rb` | `0 errors, 0 warnings, 2 info` |
| SketchUp target window | `pid 57064` (`Vale__DetailLibrary__FirstTestAsset__`, port `8385`) only; `pid 20288` untouched; `.skp` unsaved per rule |
| Root entity leak check (`model.entities.length`) | `6` before, `6` after (`STAGE__21_1001__SideHungCasementMaquette` and `STAGE__21_1002__TopHungCasementMaquette` replaced in place) |
| Component manifold & material audit (`17` defs) | `17 / 17` `ok: true` (`0` non-manifold, `0` unpainted faces/edges, `0` coplanar splits, `0` hard curved edges) |
| `21_1001` solid Boolean overlap audit (`109` solids) | `66` bounding-box pairs tested, `max_overlap_mm3 = 0.0`, `total_overlap_mm3 = 0.0` |
| `21_1002` solid Boolean overlap audit (`109` solids) | `66` bounding-box pairs tested, `max_overlap_mm3 = 0.0`, `total_overlap_mm3 = 0.0` |
| `AuditForDetailLibrary` (`21_1001` & `21_1002`) | `ready_for_export: true`, `issues: []` on both |
| `StagingLibrary` `validate_object_library()` | `35` items indexed, `valid: True`, `0` errors, `0` em dashes, `.skp` + `.json` saved on all `8` parts and `2` assemblies |
| `10__ObjectLibrary__ValeStandards` git status | Clean (`0` modified/untracked files) |

## 3. Candidate Lessons & Multi-Agent Observations for MANAGER

1. **Windows `MAX_PATH` (`260` chars) on deep `StagingLibrary` paths in Ruby:** Paths inside `TEMP__AssetDump/91__AgentJob__.../StagingLibrary/04__Assemblies/...` exceed `300` characters. Always wrap Ruby `File.read`, `File.write`, and `File.file?` calls in `Na__McpDetailLibrary.Na__ComponentEditorTools__IoPath(path)` (`\\?\` prefix) when reading or post-processing deep staging records.
2. **Pass `'export_child_parts' => false` on `ExportDetailAssembly` when sibling workers export curated `30_NNNN` products:** `WalkAssemblyChildren` defaults to re-exporting every child `NN_NNNN` definition with generic `Doors and Windows` shelf/collection metadata, which would overwrite curated `Ironmongery` `ProductData__.json` metadata written by the hardware worker.
3. **Code-prefix collision note in `pid 57064`:** Another concurrent session (`stays-3d`) created definitions `30_1013__Stay__PegSpoon__12in`, `30_1014__Stay__Sliding__10in`, and `30_1015__Stay__Sliding__12in` in `pid 57064` alongside `30_1013..30_1016` Hinge leaf definitions. `vg03_window_components_gen.rb` resolves exact `30_1013__Hinge__...` names (requiring `__Hinge__` on prefix fallback) so `21_1001` and `21_1002` bind strictly to the hinge leaf definitions; the Manager may wish to re-index the casement stays above `30_1016` before merging stays into the catalogue.
4. **Parametric configurator follow-up note for web worker:** When `Na__DetailLibrary__ParametricBuilder__.js` derives non-default custom sizes/divisions, ensure `20_1018` (`ExteriorOvoloFrame10x15`) is included in `Na__DlParametric__JOINERY_ASSET_IDS` and cloned per divided pane alongside `20_1006`, `20_1007`, and `20_1008`, and update hinge/rail scaling hooks for `30_1013..30_1016` and `861.0 mm` rails (`584.5 mm` X origin, `1500.0 mm` head rail Z origin).
