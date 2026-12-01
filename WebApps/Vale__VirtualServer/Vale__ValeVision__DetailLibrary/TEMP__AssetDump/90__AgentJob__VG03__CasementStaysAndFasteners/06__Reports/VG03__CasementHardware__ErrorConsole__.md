# VG03 Casement Hardware Error Console and Quality Control Ledger

- **Job Code:** `VG03__CasementStaysAndFasteners` (ValeVision Detail Library: Casement Stays and Fasteners)
- **Job Folder (`J`):** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__CasementStaysAndFasteners`
- **Source CAD DXF:** `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\CAD__CasementStaysAndFasterners.dxf`
- **Target SketchUp Model:** `Vale__DetailLibrary__FirstTestAsset__.skp` (`pid 57064`, port `8385`, SketchUp Pro `27.0.267`, Ruby `3.4.9`, length unit `mm`)
- **Off-Limits SketchUp Window:** `pid 20288` (`Lebiest__DetailModel__0.1.0__`, port `8386`) strictly untouched
- **Maintained By:** `VALIDATOR__CasementHardware__QualityControl` (Independent QC Validator, CHECK ONLY)
- **Initialised:** `2026-12-01T17:47:32Z` (`01-Dec-2026`)
- **Last Updated:** `2026-12-01T17:47:32Z` (`01-Dec-2026`)

## 1. Governance and Strict QC Rules

1. **Read-Only Independence:** The Validator never creates or edits model geometry, never saves SketchUp, never switches `select_pid` away from `pid 57064`, never touches `pid 20288`, and never edits skills or LESSONS files.
2. **Unverifiable Equals FAIL:** Every claim, measurement, script result, CAD overlay, or visual render must be independently verified from primary source files or live read-only probes. Anything that cannot be verified is logged as `FAIL`.
3. **Waiver Authority:** A logged `FAIL` stands until the owning agent fixes it and passes re-verification, or Adam waives it in his own words.
4. **CAD Fidelity Proof Standard:** Clean 3D renders never prove CAD fidelity. Gate V4 requires a Red-over-Blue (3D orthographic silhouette over exact DXF linework) overlay visually inspected via `read_file` for every built asset, alongside crisp multi-angle renders from a disposable `save_copy`.
5. **Non-Obstructive Live Checks:** Never hold a write claim. Run Pro Solid Boolean collision checks on a disposable `save_copy`, or one small asset pair per call inside an aborted operation with a strict root-entity count and `persistent_id` assertion, so SketchUp never stalls and zero root leaks occur.
6. **House Style:** British English, plain words, zero em dashes, numbered lists and sections starting at `1`, orientations strictly `Front`, `Back`, `Left`, `Right`, `Top` (never compass directions), and dates formatted `01-Dec-2026`.
7. **Team Roster for FAIL Routing (via MANAGER):**
   - `ASSISTANT__CasementHardware__Researcher` (`02__Research`)
   - `WORKER__CasementStays__3dModeller` (Casement Stays `30_NNNN` + `VG03__Showcase__CasementStays` at `Y = -3500..-3900`)
   - `WORKER__CasementFasteners__3dModeller` (Casement Fasteners `30_NNNN` + `VG03__Showcase__CasementFasteners` at `Y = -4300..-4600`)

## 2. Mandatory Gate Matrix (V0 to V4)

| Gate | Scope and Mandatory Verification Criteria | Status | Last Checked (UTC) |
|---|---|---|---|
| **Gate V0: Baseline** | Strictly read-only baseline of `pid 57064` (`Vale__DetailLibrary__FirstTestAsset__.skp`): verify `selected_pid == 57064`, `active_context == []`, `bridge_claim` idle, exact top-level `model.entities` list and bounds, exact `root_persistent_ids`, `max_root_persistent_id`, `max_all_persistent_id`, full `ComponentDefinition` inventory, and full `Materials` inventory saved to `06__Reports\GateV0__BaselineSnapshot__.json`. | **PASS** | `2026-12-01T17:47:32Z` |
| **Gate V1: Spec & DXF Audit** | Independently verify Researcher's DXF extraction and MANAGER's `MasterSetOut v1.0` against raw `CAD__CasementStaysAndFasterners.dxf` dimensions, curves, and reference photos with zero contradictions; verify valid DataLib `v1.15.0` `MAT###`/`MTE###` names, valid unused `30_NNNN` product codes (against both `pid 57064` and Detail Library 2.1), slugs `<= 24` chars, and sound 3D mechanical clearances. | **PENDING** | Awaiting `MasterSetOut v1.0` |
| **Gate V2: Offline Ruby Lint & Unit Tests** | Independently run `su_lint.py` and SketchUp 2027 Ruby `3.4` syntax and offline geometry/unit tests on every generator script before any live write to `pid 57064`. | **PENDING** | Awaiting generator scripts |
| **Gate V3: Live 3D Audit** | Independently audit every built `30_NNNN` component definition and showcase group on `pid 57064`: `100%` `manifold? == true`, positive volume, `0.0 mm3` inter-subpart Pro Solid Boolean collision, `0` unpainted faces (front and back), `0` unpainted edges (`MTE102`), `0` coplanar split edges, `0` hard curved edges `> 22.5 deg`, hidden `00__OriginPoint` at `(0, 0, 0)`, valid `Na__DetailLibrary` attributes, `0` root leaks (strictly diffed against Gate V0 `root_persistent_ids` and `max_root_persistent_id`), and `vvdl_sketchup_audit` / `AuditForDetailLibrary` PASS (`ready_for_export == true`). | **PENDING** | Awaiting live 3D builds |
| **Gate V4: CAD Fidelity A/B & Multi-Angle Visual Proof** | Export or project exact orthographic silhouettes of every built 3D asset over exact DXF linework (Red 3D over Blue DXF) and capture crisp multi-angle renders from a disposable `save_copy`; visually inspect EVERY PNG via `read_file` to prove sub-mm CAD fidelity and true-to-photo sculptural quality. | **PENDING** | Awaiting Gate V3 PASS |

## 3. Gate V0 Baseline Snapshot (`pid 57064`)

Raw machine-readable snapshot saved at: `06__Reports\GateV0__BaselineSnapshot__.json` (`23,888` bytes, captured `2026-12-01T17:47:32Z`).

### 3.1 Session, Model, and Bridge Claim Verification

| Check | Result | Recorded Baseline Evidence |
|---|---|---|
| `sketchup_status` | **PASS** | `connected: true`, `selected_pid: 57064`, port `8385`, SketchUp Pro `27.0.267`, Ruby `3.4.9`, `units: mm`, `api_self_test.unavailable_tools: []`. |
| Target Model Identity | **PASS** | `Vale__DetailLibrary__FirstTestAsset__` (`Vale__DetailLibrary__FirstTestAsset__.skp`), `modified: false`, `active_context: []`, `selection_count: 0`, `active_tool: SelectionTool`, `active_scene: null`, `layers: 1` (`Layer0` visible), `scenes: 0`. |
| Off-Limits Instance | **PASS** | `pid 20288` (`Lebiest__DetailModel__0.1.0__`, port `8386`) reported `selected: false` and completely untouched. |
| `bridge_claim(action="status")` | **PASS** | `pid 57064`: `write_claim: null`, `read_claims: []`, `queue: []` (idle, queue clear). |
| Root-Leak Baseline Anchors | **PASS** | `root_entity_count: 5`, `root_non_container_count: 0`, `root_persistent_ids: [41159, 3912208, 3912303, 3912304, 4158119]`, **`max_root_persistent_id: 4158119`**, **`max_all_persistent_id: 5493957`**. |
| Definition Totals | **PASS** | `265` total definitions: `30` `ComponentDefinitions`, `235` `Group` definitions, `0` `Image` definitions. |
| Material Totals | **PASS** | `32` materials: `23` `Colin_*` materials + `9` canonical `MAT###`/`MTE###` materials. |

### 3.2 Baseline Top-Level Root Entities (`model.entities`, Count = 5)

| # | Persistent ID | Type | Instance / Group Name | Definition Name | Visible | Layer | Bounds Min (mm) `[X, Y, Z]` | Bounds Max (mm) `[X, Y, Z]` | Size (mm) `[dX, dY, dZ]` |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `41159` | `ComponentInstance` | *(empty)* | `Colin` | `false` | `Layer0` | `[-923.8024, -1186.9960, -0.0845]` | `[218.3749, -44.8187, 1673.2252]` | `[1142.1773, 1142.1773, 1673.3097]` |
| 2 | `3912208` | `Group` | `VG03__Showcase__CasementHinges` | `Group133` | `true` | `Layer0` | `[-5.0, -3006.0, 48.0]` | `[952.0, -2948.0, 200.0]` | `[957.0, 58.0, 152.0]` |
| 3 | `3912303` | `ComponentInstance` | `STAGE__21_1002__TopHungCasementMaquette` | `21_1002__WindowCasement__TopHungArrangement` | `true` | `Layer0` | `[-5.0, 2478.0, -350.0]` | `[2030.0, 3040.0, 1655.0]` | `[2035.0, 562.0, 2005.0]` |
| 4 | `3912304` | `ComponentInstance` | `STAGE__21_1001__SideHungCasementMaquette` | `21_1001__WindowCasement__SideHungArrangement` | `true` | `Layer0` | `[2795.0, 2478.0, -350.0]` | `[4830.0, 3040.0, 1655.0]` | `[2035.0, 562.0, 2005.0]` |
| 5 | `4158119` | `Group` | `VG03__Showcase__DoorHinges` | `Group280` | `true` | `Layer0` | `[-50.8, -2606.72, 72.75]` | `[1001.6, -2193.7, 227.25]` | `[1052.4, 413.02, 154.5]` |

*Note on showcase spacing:* Existing showcases occupy `Y = -2606.72..-2193.70` (Door Hinges) and `Y = -3006.00..-2948.00` (Casement Hinges). Planned new showcases at `Y = -3500..-3900` (Casement Stays) and `Y = -4300..-4600` (Casement Fasteners) sit well clear of all existing baseline root geometry (`>= 494 mm` separation).

### 3.3 Baseline Existing ComponentDefinitions (Count = 30)

| # | Definition Name | Instances | Used Instances | Entities | Internal |
|---|---|---|---|---|---|
| 1 | `20_1001__WindowFrame__Headbeam94x70` | 2 | 2 | 2 | `false` |
| 2 | `20_1002__WindowFrame__HardwoodCill216x70` | 2 | 2 | 2 | `false` |
| 3 | `20_1003__WindowFrame__Upright44x94` | 4 | 4 | 135 | `false` |
| 4 | `20_1004__CasementLeaf__PanelStile65x56` | 3 | 3 | 2 | `false` |
| 5 | `20_1005__CasementLeaf__HeadRail95x56` | 1 | 1 | 2 | `false` |
| 6 | `20_1006__CasementLeaf__OvoloGlazingBead10x12` | 6 | 6 | 5 | `false` |
| 7 | `20_1007__GlazingUnit__20mmDgu4_12_4` | 6 | 6 | 7 | `false` |
| 8 | `20_1008__WeatherSeal__GlazingSealsPane` | 6 | 6 | 9 | `false` |
| 9 | `20_1011__WindowFrame__BullnoseStaffBead15x25` | 2 | 2 | 5 | `false` |
| 10 | `20_1012__WindowFrame__MdfWindowboard194x30` | 2 | 2 | 2 | `false` |
| 11 | `20_1013__Context__LowWallPackersAndFloorMass` | 2 | 2 | 4 | `false` |
| 12 | `20_1014__CasementLeaf__PanelStile65x56__SideHungPocketed` | 1 | 1 | 2 | `false` |
| 13 | `20_1015__CasementLeaf__HeadRail95x56__TopHungPocketed` | 1 | 1 | 2 | `false` |
| 14 | `20_1016__CasementLeaf__BottomRail70x56` | 2 | 2 | 2 | `false` |
| 15 | `20_1017__CasementLeaf__VerticalGlazebar26x56` | 4 | 4 | 2 | `false` |
| 16 | `21_1001__WindowCasement__SideHungArrangement` | 1 | 1 | 3 | `false` |
| 17 | `21_1002__WindowCasement__TopHungArrangement` | 1 | 1 | 3 | `false` |
| 18 | `30_1001__Hinge__ValeStandardDoorHinge__4x4` | 1 | 1 | 9 | `false` |
| 19 | `30_1002__Hinge__ValeCasementWindowHinge__Horizontal` | 3 | 3 | 12 | `false` |
| 20 | `30_1002__Showcase__FoldedOut` | 1 | 1 | 12 | `true` |
| 21 | `30_1005__Hinge__ValeUrnDoorHinge__4x6` | 1 | 1 | 9 | `false` |
| 22 | `30_1006__Hinge__ValeStandardDoorHinge__4x5` | 1 | 1 | 9 | `false` |
| 23 | `30_1007__Hinge__ValeStandardDoorHinge__4x6` | 1 | 1 | 9 | `false` |
| 24 | `30_1008__Hinge__ValeStandardDoorHinge__4x8` | 1 | 1 | 9 | `false` |
| 25 | `30_1009__Hinge__ValeUrnDoorHinge__4x4` | 1 | 1 | 9 | `false` |
| 26 | `30_1010__Hinge__ValeUrnDoorHinge__4x5` | 1 | 1 | 9 | `false` |
| 27 | `30_1011__Hinge__ValeUrnDoorHinge__4x8` | 1 | 1 | 9 | `false` |
| 28 | `30_1012__Hinge__ValeCasementWindowHinge__Vertical` | 3 | 3 | 12 | `false` |
| 29 | `30_1012__Showcase__FoldedOut` | 1 | 1 | 12 | `true` |
| 30 | `Colin` | 1 | 1 | 3275 | `false` |

*Pre-occupied `30_NNNN` codes in SKP:* `30_1001`, `30_1002`, `30_1005` to `30_1012` (note: `30_1003` and `30_1004` are also reserved in Detail Library 2.1; exact full catalogue availability will be independently verified at Gate V1).

### 3.4 Baseline Canonical Materials in Model (9 Canonical + 23 `Colin_*` = 32 Total)

| # | Material Name | RGBA | Alpha | Type |
|---|---|---|---|---|
| 1 | `MAT010__ModelingUtility__MatCap` | `[190, 190, 190, 255]` | `1.0` | `0` (Solid) |
| 2 | `MAT101__Glass__ClearDefault` | `[46, 48, 51, 255]` | `0.32` | `0` (Solid) |
| 3 | `MAT180__Seal__EpdmGasket__Black` | `[34, 36, 38, 255]` | `1.0` | `0` (Solid) |
| 4 | `MAT302__Paint__FarrowAndBall__Wevet` | `[238, 233, 231, 255]` | `1.0` | `0` (Solid) |
| 5 | `MAT310__Paint__ValeCard__ValeWhite` | `[244, 242, 236, 255]` | `1.0` | `0` (Solid) |
| 6 | `MAT612__Metal__Ironmongery__Brass` | `[192, 174, 138, 255]` | `1.0` | `0` (Solid) |
| 7 | `MAT613__Metal__Ironmongery__Bronze` | `[67, 61, 55, 255]` | `1.0` | `0` (Solid) |
| 8 | `MAT622__Metal__Extrusion__MillAluminium` | `[206, 211, 216, 255]` | `1.0` | `0` (Solid) |
| 9 | `MTE102__LineColour__SoftBlack__L20` | `[51, 51, 51, 255]` | `1.0` | `0` (Solid) |

*(Plus 23 default `Colin_*` scale-figure materials preserved in `GateV0__BaselineSnapshot__.json`.)*

## 4. Open FAIL and WARN Register

**Open Counts:** `0` FAIL, `0` WARN, `0` ADVISORY.

| Issue ID | Gate | Severity | Owner | Component or File | Independently Verified Evidence | Status | Resolution or Adam Waiver |
|---|---|---|---|---|---|---|---|
| *(None)* | - | - | - | - | Zero open FAILs or WARNs at Gate V0 Baseline. | - | - |

## 5. Gate Execution Audit Log

| Entry | Timestamp (UTC) | Gate | Outcome | Summary of Independent Verification |
|---|---|---|---|---|
| 1 | `2026-12-01T17:47:32Z` | **Gate V0: Baseline** | **PASS** | Verified `sketchup_status` (`selected_pid == 57064`, port `8385`, `Vale__DetailLibrary__FirstTestAsset__.skp`, SketchUp Pro `27.0.267`, Ruby `3.4.9`, `modified: false`, `active_context: []`, off-limits `pid 20288` untouched) and `bridge_claim(action="status")` (idle, queue `0`). Completed strictly read-only Ruby probe (`transaction: false`) capturing exact `5`-item root (`0` loose entities, `root_persistent_ids: [41159, 3912208, 3912303, 3912304, 4158119]`, `max_root_persistent_id: 4158119`, `max_all_persistent_id: 5493957`), `30` ComponentDefinitions (`265` total defs), and `32` Materials (`9` canonical `MAT###`/`MTE###` + `23` `Colin_*`). Saved raw snapshot to `06__Reports\GateV0__BaselineSnapshot__.json` and initialised Error Console. Zero baseline anomalies; ready for Gate V1 once `MasterSetOut v1.0` freezes. |
