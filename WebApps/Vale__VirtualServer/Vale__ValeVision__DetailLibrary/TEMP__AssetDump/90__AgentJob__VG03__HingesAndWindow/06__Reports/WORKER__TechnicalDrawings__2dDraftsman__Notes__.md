# WORKER__TechnicalDrawings__2dDraftsman - Notes & Verification Log

Date: 01-Dec-2026
Job: `VG03` - Vale Hinges & Top-Hung Window Casement Maquette
Job Folder (`J`): `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__HingesAndWindow`

---

## 1. Phase 1 Milestone 1 - Standards, Assets & QR Audit

1. **Standards Read Completely:**
   - `noble-architecture-report-standard.md`
   - `floor-area-and-before-after-report-blueprint.md` (including visual inspection of approved exemplars `R01` and `R03`)
   - `validate_na_sheet.py` (all 9 HTML checks, PNG margin/gap/navy-border checks, and headless Edge `--browser` font verification)
2. **Bundled Assets Verified (`assets/`):**
   - `CommonFont-01__OpenSans__Light__.ttf` (130,804 bytes, weight `300`)
   - `CommonFont-01__OpenSans__Regular__.ttf` (130,832 bytes, weight `400`)
   - `CommonFont-01__OpenSans__SemiBold__.ttf` (130,760 bytes, weight `600`)
   - `NaBrandGraphic__CompanyLogo__w2048xh500px__.png` (127,547 bytes, `2048 x 500 px`, exact `4.096:1` aspect ratio)
3. **QR Code Index Audit (`q/index.json`):**
   - Checked both `D:\11_RefLib__StudioRepository__RemoteSystem\q\index.json` and `D:\11_RefLib__StudioRepository__RemoteSystem\NaWeb\q\index.json` (build `2026-11-30T23:06:25Z`).
   - `VG03` is **not present** in `q/index.json`.
   - Implemented the exact TrueVision fallback rule (Section 2 of `noble-architecture-report-standard.md`): omit the `56 mm` QR cell and expand `DRAWING TITLE` by `56 mm` (to `114 mm`, giving `370 mm` across the 9 fields + `40 mm` logo cell = `410 mm` exact). Optional QR support remains wired if `qr_svg` is ever supplied.

---

## 2. Reference Images Inspected (`01__ReferenceFiles\`)

All 5 reference PNGs were read visually before drafting planning (zero dimensions invented; every numerical coordinate will come solely from the Researcher's verified SetOut JSON):

1. **`IMG_4511e328__Image__.png` (CAD "Hinges" Front Elevation):**
   - Left (green CAD linework): **Vale Decorative Urn Hinge** - 5-knuckle cylindrical barrel with narrow stepped washer/spacer joints between knuckles, plus symmetrical top and bottom turned urn finials (collar, flared neck, stepped rim, tapered urn body, cap, and rounded ball finial tip).
   - Right (magenta CAD linework): **Vale Standard (Regular) Hinge** - matching 5-knuckle cylindrical barrel with washer/spacer joints and clean cylindrical flat/stepped end caps.
2. **`IMG_7b736bcd__Image__.png` (CAD `WINDOW HEAD SECTION` & `WINDOW CILL & LOW WALL SECTION:`):**
   - Head section: `94 x 70 HEADBEAM`, internal `15 x 25 STAFF BEAD`, `95 x 56 HEAD RAIL`, `10 x 12 BEAD` clamping the DGU, exterior column/cornice shown in reference (**excluded on VG03 maquette per Adam's NO column rule**).
   - Cill & low wall section: `70 x 56 WINDOW BOTTOM RAIL`, `10 x 12 BEAD` + DGU, internal `15 x 25 STAFF BEAD`, `PAINTED HARDWOOD WINDOW CILL` with weathering slope and under-drip, `194 x 30 MDF WINDOWBOARD WITH BULLNOSE`, exterior `50mm SHAFT` / `82mm COLUMN BASE` shown in reference (**excluded on VG03 maquette per Adam's NO column rule**), sitting on contextual `300 OVERALL WALL MAKE-UP BY BUILDER` (`102mm` brickwork + `100mm` insulated cavity + `100mm` blockwork + cavity closer + DPC) and floor slab at `±0000` CFFL.
3. **`IMG_a0971d1f__Image__.png` (CAD Conservatory / Greenhouse Full Front Elevation):**
   - Symmetrical greenhouse front elevation with central gabled double doors flanked by 4 top-hung window bays each side on a low masonry wall.
   - Confirms each casement bay contains **2 vertical glazebars producing 3 vertical glazing panes** (directly informs our Sheet 03 note clarifying Adam's `Glazing Panesx2` vs `2 x glazebars` note).
4. **`IMG_a3903cb9__Image__.png` (CAD `Window Plan View` Horizontal Section):**
   - Left and right `44 x 94 FRAME UPRIGHT` profiles with interior `15 x 25 STAFF BEAD`.
   - Casement frame `65 x 56 PANEL STILE` left and right with `10 x 12 BEAD`.
   - Two intermediate `26 x 56 GLAZEBAR` profiles, each with paired `10 x 12 BEAD` stops, holding **3 double-glazed panes** (outer glass, spacer/seal, inner glass).
5. **`IMG_c4cca6e5__Image__.png` (Physical Photograph - Polished Brass Vale Urn Hinge at 180 deg flat on Calibration Mat):**
   - Shows the full folded-out leaf geometry, barrel-to-leaf knuckle alternation (knuckles 1, 3, 5 integral to Left leaf; knuckles 2, 4 integral to Right leaf, with 4 darker bronze/brass washers between knuckles), and **8 staggered countersunk screw holes** (4 per leaf in opposing zig-zag stagger).
   - Ready for Sheet 02 Photo-to-CAD Rectification Proof overlay once the Researcher delivers the `image_flatten` rectified photo and verified coordinates.

---

## 3. Chrome Module Built & Verified (`08__Generators\vg03_sheet_chrome.py`)

Built `J\08__Generators\vg03_sheet_chrome.py` implementing:
- Exact ISO A3 Landscape canvas at **`10.0 px/mm` = `4200 x 2970 px` (`254.0 DPI`)**.
- Exact `5.0 mm` (`50 px`) pure white outer margin, `410 x 274 mm` (`0.5 mm` `#172b3a`) outer drawing frame, `3.0 mm` (`30 px`) pure white clear gap, and `410 x 10 mm` (`0.25 mm` `#172b3a`) TrueVision Modern Title Block.
- Local base64 `@font-face` embedding of Open Sans `300` / `400` / `600` (zero `700`/`bold`), plus base64 official NA logo at exact `4.096:1` ratio (`311.3 x 76.0 px`).
- Exact 1:1 pixel-to-viewBox guarantee via `main_canvas_inner_width_px()` (`3062 px` with standard `94 mm` right notes column; `4002 px` full-width) so `10.0` SVG units = `1.000 mm` on printed ISO A3 paper with `0.00 mm` scale drift.
- Full CAD SVG drafting toolkit:
  - `ScaleTransform` (supports `5:1`, `4:1`, `2:1`, `1:1`, `1:2`, `1:5`, `1:10`, `1:20`, etc., Y-up CAD to Y-down SVG)
  - `svg_cad_defs` (timber, hardwood, MDF, brass, masonry, cavity, and DGU glass section hatches)
  - `svg_dim_h`, `svg_dim_v`, `svg_dim_chain_h`, `svg_dim_chain_v`, `svg_dim_angle` (`#9b3b3b` architectural dimensions with 45 deg diagonal ticks)
  - `svg_callout_leader`, `svg_section_line`, `svg_detail_bubble`, `svg_centreline`, `svg_edge_labels` (`FRONT/BACK/LEFT/RIGHT/TOP` only)
  - `svg_scale_bar` (true-scale alternating `#172b3a` / `#ffffff` metric bars in `mm` or `m`)
  - `embed_image_data_uri`, `html_notes_panel`, `html_schedule_table`, `html_status_pill`, single-source `Decimal ROUND_HALF_UP` formatters (`fmt_mm`, `fmt_deg`), and pre-render lint blocking em dashes, heavy font weights, and uppercase `M²`.

### Automated & Visual Validation Result
- Self-test output: `J\09__Sheets\_selftest\_selftest__VG03_ChromeCheck.html` & `.png`
- Command: `validate_na_sheet.py ... --paper A3 --browser --json`
- Result: **`PASS` (`ok: true`, `fails: []`, `warns: []`)**
  - Pixels: `4200 x 2970`, `254.0 DPI`, `pxPerMm: 10.0`, aspect `1.41414`
  - `declaredOpenSansWeights: ["300", "400", "600"]`
  - `browserLoadedOpenSansWeights: ["300", "400", "600"]`
- Visual inspection of `_selftest__VG03_ChromeCheck.png` via `read_file` confirmed crisp margins, exact 3 mm white gap, clean title block spacing, sharp CAD hatches, and true-scale metric bars.

---

## 4. Readiness for Phase 2 (Awaiting Researcher SetOut JSON)

Ready to build `J\08__Generators\vg03_render_2d_sheets.py` and render all 4 production ISO A3 Landscape sheets (`VG03_TD_01` through `VG03_TD_04`) the moment the Researcher's verified SetOut JSON and `image_flatten` rectified Ref 05 brass hinge photo land in `J\02__Research\`.

---

## 5. Phase 1 Milestone 2 - Production Technical CAD Drawing Pack (VG03_TD_01 to VG03_TD_04)

Date: 01-Dec-2026
Authoritative Spec Used: `03__Specs\VG03__MasterSetOut__v1.1__.json` (superseding v1.0 with Validator Gate V1b 0.00 mm arithmetic closure), `02__Research\DxfExtract__CadFilesDump__.json`, `02__Research\DxfExtract__GreenHouseExample__.json`, `03__Specs\UrnHinge__PhotoFlattenCalibration__.json`, `04__Captures\Ref04__UrnHinge__Flattened__150x100mm__.png`, `02__Research\ValeSpec__HingesAndIronmongery__Audit__.json`, and `02__Research\ObjectLibrary21__ExistingCatalogue__Audit__.json`.

### Generator Script Built
- `08__Generators\vg03_render_2d_sheets.py`
  - Loads all coordinates, DXF `LWPOLYLINE` bulge vertices (tessellated to `<= 0.2 mm` arc steps per Adam's VG03 exception), 32-point urn finial lathe profile, photo rectification bounds, projection schedules, and finish codes directly from the frozen JSONs (zero invented geometry).
  - Supports `--sheet 1..4` selective rerendering and renders all 4 sheets at exact `10.0 px/mm` (`4200 x 2970 px`, `254.0 DPI`) with 1:1 pixel-to-viewBox SVG fidelity.

### Production Sheets Rendered (`09__Sheets\`)
1. **`VG03_TD_01__Vale_Standard_Hinge.png` & `.html`** (`Sheet 01 of 04 | 1:1 / 3:1 @ ISO A3`):
   - `1:1` Closed Front Elevation (`104.20 mm` overall, `100.00 x 12.60 mm` barrel, 5 knuckles `19/18/18/18/19 mm`, 4x `2.00 mm` washers, `Ø10.69 x 2.10 mm` flat caps).
   - `1:1` Folded-Out Plan (`180 deg` flat, hero `4" x 6"` `150.0 x 100.0 mm` solid + `4"`, `5"`, `8"` dashed projection envelopes, fixed `28.0 mm` mortise band, expanding clear throat, 8 staggered CSK holes).
   - `3:1` Enlarged Cross-Section `A-A` (`Ø12.60` barrel, `4.0 mm` brass leaf, `1.0 mm` radial slot, `90 deg` CSK `Ø12.0` / `3.25 mm` cone + `0.75 mm` land / `Ø5.5` bore, dashed UK No. 10/12 screw).
   - ValeSpec 4-Projection Schedule (`4"`..`8"`, CAD-metric + imperial nominal + `8"` warning) & 6-Finish SSOT Schedule (`MAT612`..`MAT617`) + `TD01..TD06` notes.
2. **`VG03_TD_02__Vale_Urn_Hinge.png` & `.html`** (`Sheet 02 of 04 | 1:1 / 4:1 @ ISO A3`):
   - Three horizontally datum-aligned `1:1` views: Closed Front Elevation (`154.51 mm` exact DXF 32-pt finials), Folded-Out Plan (`4" x 6"` `150.0 x 100.0 mm`), and embedded `Ref 04` Flattened Photo-to-CAD Rectification Proof (`[-82..+82, -36..+136 mm]` with exact vector overlays).
   - Enlarged `4:1` Horizontal Turned Urn Finial 32-Point Lathe Profile (`0.2 mm` curve resolution, key diameters & heights, dashed Ref 04 physical sample `+4.52 mm` / `~31.8 mm` apex flagged for `Q2`).
   - 4-card Photo Calibration Telemetry Strip (`0.0 px` RMS, `100.73 mm` `0.73%` perspective proof, `0.381 mm` 0.5 mm grid RMS / `0.518 mm` 1 mm grid RMS, `+4.52 mm` finial delta) + 2-column `TD01..TD06` notes + `1:1` & `4:1` scale bars.
3. **`VG03_TD_03__TopHung_Window_Plan_Elevation.png` & `.html`** (`Sheet 03 of 04 | 1:10 / 1:5 / 1:2 @ ISO A3`):
   - `1:10` Front Elevation (`2,030 mm` symmetric maquette, `1,845 mm` height from `-190` Ext. GL to `+1,655` Headbeam top, `485.5 mm` stubs, two `44 x 94` uprights, `971 mm` clear bay, `2 x 26 mm` glazebars -> 3 equal `263 x 903.1 mm` glass panes flagged in `Q3`, 2x horizontal `100 mm` top brass hinges, contextual `650 mm` ext. / `460 mm` int. low wall, NO column, `A-A` & `B-B` cut lines).
   - `1:5` Full-Bay Horizontal Plan Section `B-B` assembled from exact DXF profiles (`44 | 65 | 263 | 26 | 263 | 26 | 263 | 65 | 44` = `1,059 mm`, `1,015 mm` CL-to-CL).
   - `1:2` Enlarged `Detail C` (`44 x 94` Upright + twin `R5.0` grooves + adjacent & central `15 x 25` staff beads + `65 x 56` Stile + `10 x 12` Bead + `20 mm` DGU) and `Detail D` (`26 x 56` Glazebar + twin `10 x 12` Beads + twin `4-12-4` DGU + Edgetech/Reddiseal/Technibond seals).
   - `1:10`, `1:5`, `1:2` scale bars, DXF Region D Glazing Build-Up Spec Box, `TD01..TD04` notes & Object Library 2.1 Code Map (`20_1001..20_1013`, `30_1002`).
4. **`VG03_TD_04__TopHung_Window_Vertical_Section.png` & `.html`** (`Sheet 04 of 04 | 1:10 / 1:2 @ ISO A3`):
   - `1:10` Full Vertical Section `A-A` (`-100.00 mm` DXF cill offset fixed, exact `0.00 mm` closure `518.93 + 68.00 + 903.07 + 92.17 + 2.83 = 1,585.00 mm`, contextual `302+25 mm` low wall & floor slab by others, NO column) + `45 deg` outward (`-Y`) opening casement ghost & circular swing arc around `ROT001__TopHinge (D=2.70, Z=1,583.5)`.
   - `1:2` `Detail 1` (Window Head `94 x 70`, `95 x 56` Head Rail, `15 x 25` Staff Bead, `10 x 12` Bead, `20 mm` DGU, mortised `4" x 4"` brass hinge showing exact `43.70 mm` embedment, `12.30 mm` clear rear timber margin, and local bridging note for the `R5.0` groove `D=30..40` at inner screw col `D=34.20`).
   - `1:2` `Detail 2` (`216 x 70` Painted Hardwood Cill with `5 deg` slope, tongue joint, mortar key & `R5.0` drip groove, `10 mm` aluminium packers, `194 x 30` MDF Bullnose Windowboard `R12.5` with `31 mm` overhang, `70 x 56` Bottom Rail with twin weatherseals, `15 x 25` Staff Bead, `10 x 12` Ovolo Bead & `20 mm` DGU).
   - Unified `0.00..94.00 mm` Depth Datum Table, `ROT001__TopHinge` Kinematics Spec Card, `TD01..TD07` notes & `1:10` / `1:2` scale bars.

### Mandatory Validation & Visual Review Gate
- `validate_na_sheet.py "<J>\09__Sheets" --paper A3 --browser`: **`PASS: 4/4 sheet(s) passed Noble Architecture A3 checks (0 FAIL, 0 WARN)`** — all 4 PNGs exact `4200 x 2970 px` (`254.0 DPI`), browser-verified Open Sans weights `['300', '400', '600']`, zero em dashes, zero compass words, lowercase SI units.
- Visual pixel-by-pixel inspection of all 4 PNGs via `read_file` across 3 passes caught and fixed the Sheet 03 elevation scale typo (`1:1` -> `1:10`) plus all label/scale-bar/leader nudges across Sheets 01 to 04. Zero overlaps or clipping remain.

---

## 6. Gate V2A Fix Pass (All 4 Zoom-Level Items Resolved & Re-Verified)

Date: 01-Dec-2026

1. **`V2A-F1` (Sheet 03 `DETAIL C` & `DETAIL D`):** Replaced closed 3-vertex open DXF glass polygons with true parallel `4.0 mm` rectangular glass strips (`D = 29..33` and `D = 45..49`) clipped cleanly to the vertical break lines.
2. **`V2A-F2` (Sheet 04 `DETAIL 2` & `SECTION A-A`):** Shifted `DETAIL 2` left (`sx0 = 1768`) so the far-right vertical red `30` windowboard thickness dim sits cleanly inside the panel with generous white margin; tucked `10 mm Packers` cleanly between `D = 245` skim face and `D = 276` extension line (zero crossing); raised `194.0 mm` dim to `Z = 525` and offset `70 Cill` cleanly into pure white space with halo; rotated `OPEN CASEMENT (+45° OUTWARD)` parallel (`-45 deg`) cleanly outboard in pure white space.
3. **`V2A-F3` (Sheet 02 `DETAIL A`):** Separated `Pin Cap Ø10.69` (`X = 1.9`) and `Waist Ø5.76` (`X = 9.6`) with `> 140 px` horizontal white gap below the urn neck.
4. **`V2A-F4` (Sheet 01 & Sheet 03):**
   - Sheet 01 `CLOSED FRONT ELEVATION`: offset `100.0` vertical dim (`label_dy = -195`) cleanly above black `A` section arrow.
   - Sheet 01 `SECTION A-A`: offset `1.0` radial slot label (`label_dx = 52`) right of diagonal red tick with short red extension tail.
   - Sheet 03 `DETAIL C`: routed `R5.0 Groove / Anti-capillary` cleanly below `Y = 0` so `94.0 Frame Depth` dim is 100% unobstructed.
   - Sheet 03 `SECTION B-B`: stepped lower vertical panel divider to `x = 2305` and moved `94.0 Frame` vertical dim cleanly OUTSIDE the Right `44 x 94` upright (zero glass-line crossing).
   - Sheet 03 `1. FRONT ELEVATION`: reordered SVG paint stack so `PANE 2 / 263 x 903.1 mm` and `CONTEXTUAL LOW WALL MASS BY OTHERS` opaque halos paint cleanly ABOVE dashed section line `A-A` (zero strike-through).
5. **Re-Verification:**
   - `validate_na_sheet.py "J\09__Sheets" --paper A3 --browser`: **`PASS: 4/4` (`0 FAIL`, `0 WARN`, `4200x2970`, `254.0 DPI`)**.
   - Inspected 6 native 1:1 zoomed crops via `read_file` confirming zero remaining overlaps, zero clipping, and true parallel rectangular glass panes.


---

## 7. Round 2 (Revision B) - 5 ISO A3 Technical CAD Sheets Complete

Date: 01-Dec-2026

### Authoritative Inputs
- **`03__Specs\VG03__MasterSetOut__v2.1__.json`** (superseding v2.0 with Validator Gate V1c proud-barrel zero-clash geometry for Top-Hung `21_1002` and Side-Hung `21_1001`).
- Frozen DXF & photo extracts (`DxfExtract__CadFilesDump__.json`, `DxfExtract__GreenHouseExample__.json`, `UrnHinge__PhotoFlattenCalibration__.json`, `Ref04__UrnHinge__Flattened__150x100mm__.png`).

### Revision B Deliverables (`Rev: Revision B | Status: FOR APPROVAL | Date: 01 Dec 2026 | Sheet 01 of 05 .. Sheet 05 of 05`)
1. **`VG03_TD_01__Vale_Standard_Hinge.png` & `.html`** (`Sheet 01 of 05`):
   - Retitled **`VALE STANDARD DOOR HINGE (VG_IRN0101 / 30_1001)`**.
   - Folded-out `1:1` plan and schedule lead with exact ValeSpec door projections: `4" (101.6 mm / 102 grid)`, `5" (127.0 mm)`, `6" (152.4 mm / 152 grid, hero)`, `8" (203.2 mm / 203 grid)` with net flat leaves (`43.5 / 56.2 / 68.9 / 94.3 mm`) and clear throats (`19.0 / 31.7 / 44.4 / 69.8 mm`).
   - Explicit **`DOOR HINGE FIXING: DOUBLE-CHOPPED`** (`4.0 mm` mortise routed/chiselled into BOTH outer door frame and door panel) shown on `SECTION A-A (3:1)` and `TD05`. Old top-hung window hinge note removed.
2. **`VG03_TD_02__Vale_Urn_Hinge.png` & `.html`** (`Sheet 02 of 05`):
   - Retitled **`VALE DECORATIVE URN DOOR HINGE (VG_IRN0102 / 30_1005)`**.
   - Folded-out `1:1` CAD plan updated to exact ValeSpec `4" x 6"` (`152.4 x 100.0 mm`, `68.9 mm` net leaf, `44.4 mm` clear throat), paired cleanly with the `150.0 x 100.0 mm` Ref 04 `image_flatten` photo calibration proof (`0.381 mm` RMS 8-hole set-out).
   - Resolved Q2: **APPROVED PER VALESPEC CAD / VECTORWORK** (`154.51 mm` overall, `27.25 mm` finial each end, `dia 13.44 mm` collar); Ref 04 `+4.52 mm` sample pip documented for reference only and NOT modelled. Double-chopped door fixing documented across all 4 projections (`30_1005, 30_1009..30_1011`).
3. **`VG03_TD_03__TopHung_Window_Plan_Elevation.png` & `.html`** (`Sheet 03 of 05`):
   - All Gate V2A fixes preserved (parallel `4.0 mm` rectangular DGU panes in `DETAIL C` & `DETAIL D`, zero clipping, opaque text halos above `A-A`).
   - Added subtle dashed `#2e6f96` UK top-hung opening triangle (`^`) pointing UP to the Head Rail mid-point.
   - Updated provisional top hinges to `51 mm` width (`2" x 2 5/8" TBC`) labelled **`PROVISIONAL 2x Top-Hung Hinges (2"x2 5/8" TBC) - Double-Let into Head Rail ONLY; Headbeam UNCHOPPED`**. Updated `TD01..TD04` and Code Map (referencing Sheet 05 twin `21_1001`).
4. **`VG03_TD_04__TopHung_Window_Vertical_Section.png` & `.html`** (`Sheet 04 of 05`):
   - Redrawn **`DETAIL 1 (1:2)`** to exact `v2.1` **DOUBLE-LET-INTO-CASEMENT-ONLY** proud-barrel joinery: `94 x 70` Headbeam underside (`Z = 1,585.00`) 100% flat and unchopped (`0.00 mm` mortise), `3.0 mm` surface-fixed frame leaf (`Z = 1,582..1,585`), `1.0 mm` fold gap, `3.0 mm` casement leaf seated inside `4.17 mm` double-let pocket cut ONLY into Head Rail (`Z = 1,578.0..1,582.17`), provisional `2" x 2 5/8"` (`dia 9.5 mm`) barrel proud of `D = 0.00` (`Pivot D = -4.75, Z = 1,581.5`, `+1.15 mm` headbeam corner clearance, `0.0 mm3` clash), leaf back edge `D = 28.60 mm` (`19.60 mm` embed, `36.40 mm` rear margin) stopping **`+1.40 mm` cleanly outboard of `R5.0` groove (`D = 30..40`)**.
   - Updated `SECTION A-A` pivot, ascending Unified Depth Datum Table, Kinematics Card, and `TD04..TD07`; all Gate V2A fixes on `DETAIL 2` & `SECTION A-A` preserved.
5. **`VG03_TD_05__SideHung_Window_Maquette.png` & `.html`** (`Sheet 05 of 05`, NEW):
   - `1:10` Front Elevation of Side-Hung Casement Maquette `21_1001` (`2,030 mm` symmetric framework, NO column, 3 equal `263 x 903.1 mm` panes), `2x` vertical provisional `4" x 4"` (`100 mm`) hinges on Left Hanging Stile (`Z = 1,432.17` & `668.93`, `763.24 mm` CL-to-CL), dashed `#2e6f96` UK Side-Hung opening triangle (`<`) pointing LEFT, provisional interior Fastener (`Z = 1,050.5`) & `250 mm` Stay (`Z = 545`) zones, and plan cut `C-C`.
   - `1:5` Full-Bay Horizontal Plan Section `C-C` (`44 | 65 | 263 | 26 | 263 | 26 | 263 | 65 | 44`) + local `+85 deg` outward Left Hanging Stile clearance check around `ROT001__SideHinge (-482.0, D = -5.5)`.
   - `1:2` **`DETAIL E`**: Left `44 x 94` Upright 100% flat & unchopped (`0.00 mm` mortise), `4.00 mm` double-let pocket cut ONLY into Left Hanging Stile (`X = 3.0..7.0`), provisional `4" x 4"` (`dia 11.0 mm`) proud barrel (`Pivot X = 3.5, D = -5.5`, `+1.02 mm` upright corner clearance, `35.5 mm` embed, `20.5 mm` rear margin), parallel `4 mm` DGU panes.
   - `1:2` **`DETAIL F`**: Right `44 x 94` Upright + `65 x 56` Right Opening Stile, `3.0 mm` opening clearance (`+0.63 mm` swing clearance), `15 x 25` staff bead stop, highlighted provisional interior Casement Fastener Zone (`D = 65..92`), parallel `4 mm` DGU panes.
   - `1:20` Complete unbroken `0 deg -> +85 deg` Outward Sweep Kinematics diagram (`965 mm` leaf sweep, axis `[0, 0, -1]`) + Right `NOTES` column (`TD01..TD06`, `ROT001__SideHinge` card, shared `20_1001..20_1013` reuse box per Lesson `L003`, and 4 vertically stacked true-scale metric bars `1:10`, `1:5`, `1:2`, `1:20`).

### Validation & 1:1 Pixel Inspection Gate
- `validate_na_sheet.py "J\09__Sheets" --paper A3 --browser`: **`PASS: 5/5 sheet(s) passed Noble Architecture A3 checks` (`0 FAIL, 0 WARN`, all `4200 x 2970 px`, `254.0 DPI`, Open Sans weights `['300', '400', '600']`)**.
- Inspected all 5 full PNGs plus 21 native 1:1 pixel zoom crops (`revB_crops` + `revB_crops_v2`) via `read_file`, catching and eliminating every micro-overlap (Sheet 01 top banner & `SECTION A-A` scale bar spacing, Sheet 02 top-left banner, Sheet 04 `DETAIL 1` internal timber dims & right divider margin, Sheet 05 `DETAIL F` 4 mm glass pane filter + leader routing, `SECTION C-C` & `1:20` arc label spacing, and vertically stacked 4x scale bars in Sheet 05 `NOTES` column). Zero visual or geometric issues remain.


---

## 8. Round 2 FINAL (Revision B) - 6-Sheet Pack Integrating Adam's Surveyed Casement Window Hinge

Date: 01-Dec-2026

### Authoritative Inputs
- **`03__Specs\VG03__MasterSetOut__v3.0__.json`** (integrating Adam's physically surveyed `104.0 x 100.0 x 4.0 mm`, `dia 12.0 mm` flush-back 5-knuckle bronze casement window hinge from `RGN_1375a5e4`).
- **`03__Specs\CasementWindowHinge__SurveyCalibration__.json`**, **`04__Captures\CasementHinge__Surveyed__Flattened__.png`**, and **`01__ReferenceFiles\02__SurveyedCasementHinge\IMG_7d740e66__Image__.png`**.

### Complete 6-Sheet Revision B Pack (`Rev: Revision B | Status: FOR APPROVAL | Date: 01 Dec 2026 | Sheet 01 of 06 .. Sheet 06 of 06`)
1. **`VG03_TD_01__Vale_Standard_Hinge.png` & `.html`** (`Sheet 01 of 06`): Bumped sheet counter to `01 of 06`; updated Section A-A & `TD05` cross-reference to `Sheets 04, 05 & 06`.
2. **`VG03_TD_02__Vale_Urn_Hinge.png` & `.html`** (`Sheet 02 of 06`): Bumped sheet counter to `02 of 06`.
3. **`VG03_TD_03__TopHung_Window_Plan_Elevation.png` & `.html`** (`Sheet 03 of 06`): Replaced provisional hinges with Adam's surveyed `104 x 100 x 4 mm`, `dia 12.0 mm` horizontal hinges (`30_1002`), updated `20_1015` Pocketed Head Rail (`9.17 mm` double-let) and `20_1014` Pocketed Left Stile notes in the Object Library 2.1 Code Map, referencing Sheet 06.
4. **`VG03_TD_04__TopHung_Window_Vertical_Section.png` & `.html`** (`Sheet 04 of 06`): Redrawn `DETAIL 1 (1:2)` with exact surveyed flush-back `104 x 100 x 4 mm`, `dia 12.0 mm` hinge (`30_1002`) seated at Pivot `(D = +3.0, Z = 1,579.0)` dead tangent to the unchopped `94 x 70` headbeam underside (`Z = 1,585.0`, `0.00 mm` chop, `0.0 mm3` clash) and casement front (`D = 9.0`); `4.0 mm` surface-fixed frame leaf + `4.0 mm` parallel fold space + `4.0 mm` casement leaf inside `9.17 mm` double-let pocket cut ONLY into Head Rail `20_1015` (`83.0 mm` solid timber remaining, `46.0 mm` embed, `10.0 mm` rear margin); amber workshop note to bridge `R5.0` groove at `D = 36.0 mm` inner screw col (`D = 45.0 mm` outer col clears `+5.0 mm`). Updated `SECTION A-A`, Depth Datum Table, Kinematics Card, and `TD04..TD07`.
5. **`VG03_TD_05__SideHung_Window_Maquette.png` & `.html`** (`Sheet 05 of 06`): Updated `1:10` Elevation, `1:5` `SECTION C-C`, `1:2` `DETAIL E`, `1:20` `+85 deg` sweep, and `NOTES` to exact surveyed `104 x 100 x 4 mm`, `dia 12.0 mm` vertical hinge (`30_1012`) at Pivot `(X = +6.0 rel bay / 535.5 maquette, D = +3.0)` dead tangent to flat unchopped Left `44 x 94` upright (`0.00 mm` chop, `0.0 mm3` clash); `9.00 mm` double-let pocket cut ONLY into Left Hanging Stile `20_1014` (`53.0 mm` solid timber remaining, `46.0 mm` embed, `10.0 mm` rear margin); `+85 deg` outward sweep clears Left upright `+3.00 mm` and Right opening upright `+1.00 mm`.
6. **`VG03_TD_06__Vale_Casement_Window_Hinge.png` & `.html`** (`Sheet 06 of 06`, NEW):
   - Top Band (`1:1`): View 1 Closed Front Elevation (`100.0 x 12.0 mm` flush-ended 5-knuckle barrel, ZERO proud pin caps, pin dimple on `K1` at `Z = 16.5`), View 2 Folded-Out Plan (`104.0 x 100.0 mm`, Left 2-knuckle `K2/K4`, Right 3-knuckle `K1/K3/K5`, `45.5 mm` net leaves, 8x staggered 1 mm grid CSK holes `X = +/-42 / +/-33, Z = 88/62/37/12`), View 3 Embedded `CasementHinge__Surveyed__Flattened__.png` Photo-to-CAD Proof showing Adam's `0..104 mm` `1:1` ruler unobstructed below live vector overlays (`104 x 100`, `dia 12` barrel, 8x CSK/bore).
   - Bottom Band: View 4 (`3:1`) End View & `90 deg` CSK Section (`4.0 mm` leaves, `dia 12.0` barrel tangent to `0.0 mm` swage flush flat back `0.005 mm` coplanarity, `65 deg` bevelled root on 2-knuckle leaf, `dia 12.0` CSK `3.0` cone + `1.0` land / `dia 6.0` bore) + View 5 (`3:1`) Closed `0 deg` Parallel Fold & Double-Let Stack (`4.0 + 4.0 gap + 4.0 = 12.0 mm` stack against unchopped `0.0 mm` frame, proving `0.0 mm3` barrel penetration) + 4-Card Survey Telemetry Strip + `TD01..TD06` Notes + `1:1` & `3:1` scale bars.

### Validation & 1:1 Pixel Inspection Gate
- `validate_na_sheet.py "J\09__Sheets" --paper A3 --browser`: **`PASS: 6/6 sheet(s) passed Noble Architecture A3 checks` (`0 FAIL, 0 WARN`, all `4200 x 2970 px`, `254.0 DPI`, Open Sans weights `['300', '400', '600']`)**.
- Inspected all updated full PNGs (`VG03_TD_03..06.png`) plus 12 native 1:1 zoom crops (`revB6_crops`), catching and fixing Sheet 06 top-left banner width, View 5 right banner margin, and View 4 bottom leader spacing (`180 px` clear gap). Zero overlaps, zero clipping, parallel `4 mm` rectangular DGU panes everywhere.


---

## 9. Gate V2-R2A Polish Pass (`V2R2A-F1`, `V2R2A-F2`, `V2R2A-W1` Closed)

Date: 01-Dec-2026

1. **`V2R2A-F1` (Sheet 01 `VG03_TD_01__Vale_Standard_Hinge.png`):** Shifted the Closed Elevation / Folded-Out Plan vertical divider to `x = 718` and tightened both `Flat Pin Cap` and `4x Bronze Washers` (`2.0 mm (Z=20/40/60/80)`) callout shelves cleanly inside the Closed Elevation panel (`~80 px` white air before grey divider, `~135 px` before orange dashed `8" Envelope`).
   - New SHA-256: `972ec6c427e7a930870c2688d4a9bdb9e4a6f67c718f7327251c6324dde089e9`
2. **`V2R2A-F2` (Sheet 05 `VG03_TD_05__SideHung_Window_Maquette.png`):**
   - Repositioned `2x Surveyed Hinges (30_1012)` into a clean opaque white-filled badge inside the unobstructed upper `PANE 1` zone with a short horizontal leader straight from the top hinge (ZERO crossing of the red `150` / `763.24 Hinge CL` dim chain or Left Adjacent Bay Stub mullions).
   - Repositioned both `PROVISIONAL Fastener Zone` and `PROVISIONAL 250 mm Stay` into clean opaque white-filled badges strictly inside the unobstructed `263 mm` Right Adjacent Pane (`X = 604..848`, zero mullion/glazing line crossings), and centred both `Adjacent Bay Stub (485.5 mm)` captions inside their respective clean adjacent panes.
   - New SHA-256: `3ac86ebf72cad2a10a19864c53ad5f5ca4700d5cd363cb214421c1ebf4702ef8`
3. **`V2R2A-W1` (Sheet 06 `VG03_TD_06__Vale_Casement_Window_Hinge.png`):** Extended the right red extension line of the bottom-right stagger dimension cleanly up to `R3`'s crosshair (`Z = 29.8` ref with `1.4 mm` gap, matching `L3` on the left) and updated the label to `9.0 Stagger`.
   - New SHA-256: `e6c7e6adfb9b0e0b69caf9d2d78de0fbf0c59c15475052e0c2e1db302e09011b`
4. **Verification:**
   - `validate_na_sheet.py "J\09__Sheets" --paper A3 --browser`: exit `0`, **`PASS: 6/6 (0 FAIL, 0 WARN)`** (`4200 x 2970 px`, `254.0 DPI`, Open Sans `['300', '400', '600']`).
   - Visually verified all 4 native 1:1 pixel zoom crops (`v2r2a_fix_crops`) via `read_file`: zero overlaps, zero text-on-line crossings, zero clipping.
